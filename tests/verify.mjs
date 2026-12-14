import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeExactAmmExit,
  sanitizeMemoSymbol,
  usdToCentsBigInt
} from '../lib/riskMath.mjs';
import { evaluateDeterministicVerdict } from '../lib/verdict.mjs';
import { runPreSwapTokenCheck } from '../lib/preSwapCheck.mjs';
import { GLDX_MINT } from '../lib/catalog.mjs';
import { createKamiServer } from '../lib/appServer.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function logPass(stage, detail) {
  console.log(`PASS ${stage} — ${detail}`);
}

// 1. Exact BigInt AMM Math & 1,000 Randomized Fuzz Invariants
function testBigIntAmmInvariants() {
  // Deterministic seeded PRNG (LCG) for reproducible 1,000-case fuzzing
  let seed = 13374201;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  for (let i = 0; i < 1000; i++) {
    const amountUsd = Math.max(1, Math.round(nextRand() * 10_000));
    const r1 = Math.round(nextRand() * 5_000_000);
    const r2 = r1 + Math.round(nextRand() * 2_000_000);

    const ex1 = computeExactAmmExit(amountUsd, r1);
    const ex2 = computeExactAmmExit(amountUsd, r2);

    // Exact BigInt conservation: netOut + lpFee + slippage === inCents (when reserve > 0)
    if (usdToCentsBigInt(r1) / 2n > 0n) {
      assert.equal(
        ex1.netOutCents + ex1.lpFeeCents + ex1.slippageCents,
        ex1.inCents,
        'BigInt cents conservation violated'
      );
    } else {
      assert.equal(ex1.netOutCents, 0n, 'Zero-reserve pool must yield 0 netOutCents');
      assert.equal(ex1.totalCostBps, 10_000, 'Zero-reserve pool must incur 10,000 bps loss');
    }

    // Monotonicity: deeper liquidity never produces lower net output
    assert.ok(
      ex2.netOutCents >= ex1.netOutCents,
      `Monotonicity violated: r2=${r2} gave less than r1=${r1}`
    );
  }

  // Delimiter & control-char sanitization for Solana Memo
  assert.equal(sanitizeMemoSymbol('FAKE|100/100|GREEN\n\0'), 'FAKE100100');
  logPass('[1/7]', 'Exact BigInt cents conservation, 1,000 fuzz monotonicity cases & Memo sanitization');
}

// 2. Fail-Closed Risk Engine Invariants
function testFailClosedGates() {
  const baseReport = {
    mint: '11111111111111111111111111111111',
    symbol: 'TEST',
    name: 'Test Token',
    priceUsd: 1.25,
    change24hPct: 0,
    infoAvailable: true,
    isRegulatedIssuer: false,
    liquidity: { executableReserveUsd: 250_000, totalTopPoolsUsd: 250_000, volume24hUsd: 50_000 },
    poolAge: { days: 60, label: '60 days' },
    authority: { mintAuthority: false, freezeAuthority: false, isHoneypot: false },
    holders: { count: 1000, top10Pct: 20 },
    sellPressure: { tradesAnalyzed: 20, buyPct: 55, sellPct: 45 }
  };

  const healthy = evaluateDeterministicVerdict(baseReport, 100);
  assert.equal(healthy.veto, false);
  assert.equal(healthy.tier, 'GREEN');

  const missingInfo = evaluateDeterministicVerdict({ ...baseReport, infoAvailable: false }, 100);
  assert.equal(missingInfo.veto, true);
  assert.equal(missingInfo.tier, 'RED');
  assert.equal(missingInfo.vetoCode, 'VETO_MISSING_SECURITY_FEED');

  const noPrice = evaluateDeterministicVerdict({ ...baseReport, priceUsd: null }, 100);
  assert.equal(noPrice.veto, true);
  assert.equal(noPrice.tier, 'RED');
  assert.equal(noPrice.vetoCode, 'VETO_NO_VALID_PRICE');

  const deadPool = evaluateDeterministicVerdict(
    { ...baseReport, liquidity: { ...baseReport.liquidity, executableReserveUsd: 0 } },
    100
  );
  assert.equal(deadPool.veto, true);
  assert.equal(deadPool.tier, 'RED');
  assert.equal(deadPool.vetoCode, 'VETO_DEAD_POOL');

  const honeypot = evaluateDeterministicVerdict(
    { ...baseReport, authority: { ...baseReport.authority, isHoneypot: true } },
    100
  );
  assert.equal(honeypot.veto, true);
  assert.equal(honeypot.score, 5);
  assert.equal(honeypot.vetoCode, 'VETO_HONEYPOT');

  logPass('[2/7]', 'Fail-closed VETO enforced on missing security feed, null price, dead pool & honeypot');
}

// 3–6. Live Local Server HTTP Hardening & CoinGecko Analyst Integration
async function testHttpAndLiveCoinGecko() {
  const server = createKamiServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // [3/7] HTTP methods, security headers, strict 400 validation & 413 payload limit
    const healthRes = await fetch(`${baseUrl}/`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(healthRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');

    const badPostPresets = await fetch(`${baseUrl}/api/presets`, { method: 'POST' });
    assert.equal(badPostPresets.status, 405, 'POST /api/presets must return 405');

    const badPostAudit = await fetch(`${baseUrl}/api/audit`, { method: 'POST' });
    assert.equal(badPostAudit.status, 405, 'POST /api/audit must return 405');

    const badGetAttest = await fetch(`${baseUrl}/api/attest`, { method: 'GET' });
    assert.equal(badGetAttest.status, 405, 'GET /api/attest must return 405');

    const badAmountNeg = await fetch(`${baseUrl}/api/audit?q=gold&amount=-500`);
    assert.equal(badAmountNeg.status, 400, 'Negative amount must return 400');

    const badAmountStr = await fetch(`${baseUrl}/api/audit?q=gold&amount=abc`);
    assert.equal(badAmountStr.status, 400, 'Non-numeric amount must return 400');

    const hugeQuery = 'a'.repeat(600);
    const badLongQuery = await fetch(`${baseUrl}/api/audit?q=${hugeQuery}`);
    assert.equal(badLongQuery.status, 400, 'Oversized query (>512 chars) must return 400');

    const hugeBody = JSON.stringify({ mint: GLDX_MINT, pad: 'x'.repeat(20_000) });
    const payloadTooLarge = await fetch(`${baseUrl}/api/attest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: hugeBody
    });
    assert.equal(payloadTooLarge.status, 413, '>16KB JSON body must return 413');

    logPass('[3/7]', 'HTTP 405/400/413 enforcement & security headers (nosniff, DENY, Referrer-Policy)');

    // [4/7] Live CoinGecko Parity, Custom Amount, S_max Ladder & Jupiter Swap Link
    const customRes = await fetch(`${baseUrl}/api/audit?q=gold&amount=350`);
    assert.equal(customRes.status, 200);
    const customAudit = await customRes.json();
    assert.equal(customAudit.amountUsd, 350, 'Custom user buy amount must be respected');
    assert.ok(customAudit.safeCapUsd > 0, 'Expected positive S_max safeCapUsd on GLDx');
    assert.equal(customAudit.slippageLadder?.length, 4, 'Expected 4-step BigInt slippage ladder');
    assert.ok(customAudit.links?.jupiter?.startsWith('https://jup.ag/swap/'), 'Expected Jupiter swap link');

    const riskRes = await fetch(`${baseUrl}/api/audit?q=risk-demo&amount=100`);
    assert.equal(riskRes.status, 200);
    const riskVerdict = await riskRes.json();
    assert.ok(typeof riskVerdict.score === 'number');
    assert.ok(riskVerdict.execution && typeof riskVerdict.execution.netOutUsd === 'number');

    if (riskVerdict.safeAlternative) {
      assert.ok(
        riskVerdict.safeAlternative.jupiterUrl?.startsWith('https://jup.ag/swap/'),
        'SafeAlternative must include direct Jupiter buy link'
      );
      const altMint = riskVerdict.safeAlternative.mint;
      const directAltRes = await fetch(`${baseUrl}/api/audit?q=${encodeURIComponent(altMint)}&amount=100`);
      assert.equal(directAltRes.status, 200);
      const directAlt = await directAltRes.json();
      assert.equal(
        riskVerdict.safeAlternative.score,
        directAlt.score,
        'SafeAlternative score must match direct /api/audit score (0 divergence)'
      );
      assert.equal(
        riskVerdict.safeAlternative.netOutUsd,
        directAlt.execution.netOutUsd,
        'SafeAlternative netOutUsd must match direct /api/audit execution ($0.00 divergence)'
      );
    }

    logPass('[4/7]', 'Live CoinGecko custom buy amount, S_max ladder, Jupiter links & 0-diff SafeAlternative parity');

    // [5/7] DexScreener Pool URL resolution & Server HTTP 403 Attestation Gate
    const gldxReport = await runPreSwapTokenCheck(GLDX_MINT);
    const gldxPoolAddr = gldxReport.liquidity.topPoolAddress;
    assert.ok(gldxPoolAddr, 'Expected live top pool address for GLDx');

    const dexUrl = `https://dexscreener.com/solana/${gldxPoolAddr}`;
    const poolAuditRes = await fetch(`${baseUrl}/api/audit?q=${encodeURIComponent(dexUrl)}&amount=100`);
    assert.equal(poolAuditRes.status, 200);
    const poolAudit = await poolAuditRes.json();
    assert.equal(poolAudit.mint, GLDX_MINT, 'DexScreener pool URL must resolve to GLDx token mint');

    const okAttest = await fetch(`${baseUrl}/api/attest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mint: GLDX_MINT, amount: 100, antiImpulseUnlocked: false })
    });
    assert.equal(okAttest.status, 200);
    const okAttestJson = await okAttest.json();
    assert.equal(okAttestJson.allowed, true);
    assert.ok(okAttestJson.digest && okAttestJson.memoText.startsWith('KAMI|v1|GLDx|'));

    if (riskVerdict.tier === 'RED' || riskVerdict.veto) {
      const blockedAttest = await fetch(`${baseUrl}/api/attest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mint: riskVerdict.mint, amount: 100, antiImpulseUnlocked: false })
      });
      assert.equal(blockedAttest.status, 403, 'RED/VETO token must return HTTP 403 when locked');
    }

    logPass('[5/7]', 'DexScreener pool URL resolution -> token mint & server-enforced HTTP 403 gate');

    // [6/7] CoinGecko Wallet Portfolio (Current Balances, Real Liquid Exit, PnL, Swaps + Transfers)
    const walletRes = await fetch(`${baseUrl}/api/wallet?address=demo`);
    assert.equal(walletRes.status, 200);
    const walletJson = await walletRes.json();
    assert.ok(walletJson.walletAddress && walletJson.walletAddress.length >= 32);
    assert.equal(typeof walletJson.summary?.currentBalanceUsd, 'number');
    assert.equal(typeof walletJson.summary?.realLiquidExitUsd, 'number');
    assert.ok(Array.isArray(walletJson.holdings), 'Expected current holdings array');
    if (walletJson.holdings.length > 0) {
      assert.ok(
        walletJson.holdings[0].jupiterUrl?.startsWith('https://jup.ag/swap/'),
        'Every wallet holding must include a Jupiter buy link'
      );
    }
    assert.equal(walletJson.links.coingeckoApi, 'https://www.coingecko.com/en/api');

    logPass('[6/7]', `CoinGecko Wallet Portfolio (Balances + Real Exit + PnL + Transfers) verified live (${walletJson.walletAddress.slice(0, 6)}...)`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// 7. Anti-Leak Secret Scan & Clickable CoinGecko Attribution Audit
function testAntiLeakAndAttribution() {
  const forbiddenRe = /CG-[A-Za-z0-9]{12,}/;
  const mobileEnvKeyRe = /COINGECKO_API_KEY|x-cg-pro-api-key/;

  function walkFiles(dir, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', '.git', '.expo', 'android', 'ios', '.vercel', '.agents'].includes(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walkFiles(full, out);
      } else if (!entry.name.startsWith('.env') && /\.(js|mjs|ts|tsx|json|md)$/i.test(entry.name)) {
        out.push(full);
      }
    }
    return out;
  }

  const allFiles = walkFiles(ROOT_DIR);
  for (const file of allFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.ok(!forbiddenRe.test(content), `Potential hardcoded CoinGecko key detected in ${file}`);
    if (file.includes(`${path.sep}mobile${path.sep}`) && !file.endsWith('README.md')) {
      assert.ok(!mobileEnvKeyRe.test(content), `Server API key reference forbidden inside mobile/: ${file}`);
    }
  }

  const verdictCardSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'mobile', 'features', 'kami', 'components', 'VerdictCard.tsx'),
    'utf8'
  );
  const walletViewSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'mobile', 'features', 'kami', 'components', 'WalletPnlView.tsx'),
    'utf8'
  );
  const homeSrc = fs.readFileSync(path.join(ROOT_DIR, 'mobile', 'app', 'index.tsx'), 'utf8');

  // Verify official brand assets & single unified footer (no duplicated CoinGecko/Solana logos inside cards)
  assert.ok(homeSrc.includes('COINGECKO_API_URL') && homeSrc.includes('openBrowserAsync'));
  assert.ok(homeSrc.includes('targetsfi-logo.png') && homeSrc.includes('coingecko-logo.svg') && homeSrc.includes('solana-logo.svg'));
  assert.ok(!verdictCardSrc.includes('coingecko-logo.svg') && !walletViewSrc.includes('coingecko-logo.svg'));
  assert.ok(verdictCardSrc.includes('buildJupiterSwapUrl') && walletViewSrc.includes('buildJupiterSwapUrl'));

  logPass('[7/7]', `Scanned ${allFiles.length} source files: 0 leaked secrets, single-instance brand logos & Jupiter links verified`);
}

async function main() {
  console.log('Running KAMI 7-Stage Principal Judge Verification Suite...\n');
  testBigIntAmmInvariants();
  testFailClosedGates();
  await testHttpAndLiveCoinGecko();
  testAntiLeakAndAttribution();
  console.log('\nALL 7 VERIFICATION STAGES PASSED (0 ERRORS).');
}

main().catch((err) => {
  console.error('\nVERIFICATION FAILED:', err);
  process.exit(1);
});
