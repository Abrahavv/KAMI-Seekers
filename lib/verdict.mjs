import { cgGet, withSingleflightCache, resolveMintFromPoolAddress } from './coingecko.mjs';
import { runPreSwapTokenCheck, isValidSolanaAddress } from './preSwapCheck.mjs';
import {
  ASSET_BY_MINT,
  COINGECKO_API_URL,
  findCatalogAssetByKeyword,
  USDC_MINT,
  GLDX_MINT,
  SKR_MINT
} from './catalog.mjs';
import {
  computeExactAmmExit,
  computeSafeOrderCap,
  buildSlippageLadder,
  centsToUsdFormatted,
  computeVerdictDigest,
  buildCanonicalMemo
} from './riskMath.mjs';

const BASE58_ANYWHERE_RE = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;
const POOL_URL_RE = /(?:dexscreener\.com\/solana\/|geckoterminal\.com\/solana\/pools\/)([1-9A-HJ-NP-Za-km-z]{32,44})/i;
const RISK_DEMO_TTL_MS = 5 * 60_000;
const MAX_QUERY_LEN = 512;

function formatUsd(n) {
  if (!Number.isFinite(n) || n <= 0) return '$0';
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${Math.round(n)}`;
}

function mkHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export function validateAuditAmount(rawAmount) {
  if (rawAmount === undefined || rawAmount === null || rawAmount === '') return 100;
  const str = String(rawAmount).trim();
  if (!/^\d+$/.test(str)) {
    throw mkHttpError(400, 'Invalid amount parameter: expected positive integer USD (1 to 100000)');
  }
  const parsed = Number(str);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100_000) {
    throw mkHttpError(400, 'Invalid amount parameter: expected integer USD between 1 and 100000');
  }
  return parsed;
}

async function resolveLiveRiskDemoMint() {
  return withSingleflightCache('kami:risk-demo-mint', RISK_DEMO_TTL_MS, async () => {
    try {
      const res = await cgGet('/onchain/networks/solana/new_pools?page=1');
      const pools = Array.isArray(res.data?.data) ? res.data.data : [];
      for (const p of pools) {
        const reserve = Number(p.attributes?.reserve_in_usd || 0);
        const baseId = p.relationships?.base_token?.data?.id || '';
        const mint = baseId.replace(/^solana_/, '');
        if (isValidSolanaAddress(mint) && reserve > 200 && reserve < 35_000) {
          return { mint };
        }
      }
      for (const p of pools) {
        const baseId = p.relationships?.base_token?.data?.id || '';
        const mint = baseId.replace(/^solana_/, '');
        if (isValidSolanaAddress(mint)) return { mint };
      }
    } catch {}
    return { mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' };
  });
}

async function searchSolanaMintByText(query) {
  const clean = String(query || '').trim();
  if (!clean) return null;
  const res = await cgGet(`/onchain/search/pools?query=${encodeURIComponent(clean)}&network=solana`);
  const pools = Array.isArray(res.data?.data) ? res.data.data : [];
  if (pools.length === 0) return null;

  pools.sort((a, b) => Number(b.attributes?.reserve_in_usd || 0) - Number(a.attributes?.reserve_in_usd || 0));
  for (const p of pools) {
    const baseId = p.relationships?.base_token?.data?.id || '';
    const quoteId = p.relationships?.quote_token?.data?.id || '';
    const baseMint = baseId.replace(/^solana_/, '');
    const quoteMint = quoteId.replace(/^solana_/, '');
    const qLower = clean.toLowerCase();
    const poolName = String(p.attributes?.name || '').toLowerCase();
    const parts = poolName.split('/').map((s) => s.trim());
    if (parts[1] && parts[1] === qLower && isValidSolanaAddress(quoteMint)) {
      return quoteMint;
    }
    if (isValidSolanaAddress(baseMint)) return baseMint;
  }
  return null;
}

export async function resolveQueryToMint(rawQuery) {
  const input = String(rawQuery || '').trim();
  if (!input) {
    throw mkHttpError(400, 'Missing query: enter a token name, paste a link, or scan a QR code');
  }
  if (input.length > MAX_QUERY_LEN) {
    throw mkHttpError(400, `Query exceeds maximum length of ${MAX_QUERY_LEN} characters`);
  }

  if (input.toLowerCase() === 'risk-demo') {
    const demo = await resolveLiveRiskDemoMint();
    return { mint: demo.mint, source: 'risk-demo' };
  }

  // 1. Explicit DexScreener / GeckoTerminal pool URL -> resolve pool's target mint first!
  const poolUrlMatch = input.match(POOL_URL_RE);
  if (poolUrlMatch && isValidSolanaAddress(poolUrlMatch[1])) {
    const resolved = await resolveMintFromPoolAddress(poolUrlMatch[1]);
    if (resolved?.mint && isValidSolanaAddress(resolved.mint)) {
      return { mint: resolved.mint, source: 'pool-url' };
    }
    return { mint: poolUrlMatch[1], source: 'extracted-url' };
  }

  // 2. Exact Solana Base58 address
  if (isValidSolanaAddress(input)) {
    return { mint: input, source: 'mint' };
  }

  // 3. Human keyword ("gold", "oro", "dollar", "skr", etc.)
  const keywordMatch = findCatalogAssetByKeyword(input);
  if (keywordMatch) {
    return { mint: keywordMatch.mint, source: 'catalog' };
  }

  // 4. Extract Base58 address from shared WhatsApp/X/Pump.fun/Solscan/Birdeye URL
  const candidates = input.match(BASE58_ANYWHERE_RE) || [];
  for (const c of candidates) {
    if (c.length >= 32 && c.length <= 44 && isValidSolanaAddress(c)) {
      return { mint: c, source: 'extracted-url' };
    }
  }

  // 5. Live CoinGecko Onchain Search
  const searchedMint = await searchSolanaMintByText(input);
  if (searchedMint) {
    return { mint: searchedMint, source: 'coingecko-search' };
  }

  throw mkHttpError(404, `No Solana token found for "${input.slice(0, 48)}"`);
}

/**
 * Pure deterministic scoring & fail-closed risk gate over live CoinGecko telemetry
 * and exact BigInt constant-product AMM execution costs. Zero synthetic score floors.
 */
export function evaluateDeterministicVerdict(report, amountUsd) {
  const execReserve = report.liquidity.executableReserveUsd || 0;
  const execution = computeExactAmmExit(amountUsd, execReserve);
  const reasons = [];

  // FAIL-CLOSED GATES (missing security feed, honeypot, missing/zero price, or dead pool < $1,000)
  let veto = false;
  let vetoCode = null;

  if (report.authority.isHoneypot) {
    veto = true;
    vetoCode = 'VETO_HONEYPOT';
    reasons.push('Honeypot flag active on CoinGecko Security feed');
  } else if (!report.infoAvailable) {
    veto = true;
    vetoCode = 'VETO_MISSING_SECURITY_FEED';
    reasons.push('Security feed unavailable — fail-closed protection active');
  } else if (report.priceUsd == null || !Number.isFinite(report.priceUsd) || report.priceUsd <= 0) {
    veto = true;
    vetoCode = 'VETO_NO_VALID_PRICE';
    reasons.push('Missing or zero live token price — fail-closed protection active');
  } else if (execReserve < 1_000) {
    veto = true;
    vetoCode = 'VETO_DEAD_POOL';
    reasons.push(`Dead or near-empty pool (${formatUsd(execReserve)} executable depth)`);
  }

  if (veto) {
    const vetoScore = vetoCode === 'VETO_HONEYPOT' ? 5 : vetoCode === 'VETO_DEAD_POOL' ? 10 : 15;
    return {
      score: vetoScore,
      tier: 'RED',
      veto: true,
      vetoCode,
      reasons,
      execution
    };
  }

  let score = 100;

  // 1. Contract Authorities (regulated issuers like Circle/xStocks legally retain compliance keys;
  //    unregulated SPL tokens with active mint/freeze keys receive full security deductions)
  if (!report.isRegulatedIssuer) {
    if (report.authority.mintAuthority) {
      score -= 22;
      reasons.push('Mint authority active (unlimited supply dilution risk)');
    }
    if (report.authority.freezeAuthority) {
      score -= 25;
      reasons.push('Freeze authority active (creator can lock user tokens)');
    }
  }

  // 2. Executable single-pool liquidity & exact BigInt AMM slippage + LP fee
  if (execReserve < 10_000) {
    score -= 35;
    reasons.push(`Tiny executable pool (${formatUsd(execReserve)})`);
  } else if (execReserve < 100_000) {
    score -= 20;
    reasons.push(`Thin executable pool (${formatUsd(execReserve)})`);
  } else if (execReserve < 500_000) {
    score -= 6;
  }

  // Slippage deduction from exact BigInt bps (beyond the 30 bps LP fee)
  if (execution.slippageBps >= 500) {
    score -= 22;
    reasons.push(`Severe AMM slippage (${(execution.slippageBps / 100).toFixed(2)}%) on $${amountUsd}`);
  } else if (execution.slippageBps >= 150) {
    score -= 10;
    reasons.push(`Elevated AMM slippage (${(execution.slippageBps / 100).toFixed(2)}%) on $${amountUsd}`);
  }

  // 3. Holder concentration (unregulated SPL tokens; regulated RWA omnibus vaults hold custody onchain)
  const top10 = report.holders.top10Pct;
  if (!report.isRegulatedIssuer && top10 != null) {
    if (top10 >= 65) {
      score -= 20;
      reasons.push(`Top 10 wallets control ${top10.toFixed(0)}% of supply`);
    } else if (top10 >= 45) {
      score -= 10;
      reasons.push(`Concentrated holders (Top 10: ${top10.toFixed(0)}%)`);
    }
  }

  // 4. Pool age
  const ageDays = report.poolAge.days;
  if (ageDays != null) {
    if (ageDays < 3) {
      score -= 18;
      reasons.push(`Unseasoned pool (${ageDays}d old)`);
    } else if (ageDays < 14) {
      score -= 8;
    }
  }

  // 5. Heavy sell pressure
  if (report.sellPressure.tradesAnalyzed >= 5 && report.sellPressure.sellPct >= 72) {
    score -= 8;
    reasons.push(`Heavy sell pressure (${report.sellPressure.sellPct}% recent sells)`);
  }

  score = Math.max(5, Math.min(100, Math.round(score)));
  const tier = score >= 75 ? 'GREEN' : score >= 45 ? 'YELLOW' : 'RED';

  return {
    score,
    tier,
    veto: false,
    vetoCode: null,
    reasons,
    execution
  };
}

function buildHumanAnswers(report, amountUsd, verdictInfo) {
  const catalog = ASSET_BY_MINT[report.mint] || null;
  const execReserve = report.liquidity.executableReserveUsd || 0;
  const { execution, veto, vetoCode } = verdictInfo;
  const top10 = report.holders.top10Pct;
  const ageDays = report.poolAge.days;

  // 1. Is it real or a trap?
  let safetyStatus = 'GOOD';
  let safetyText = 'Verified contract: mint and freeze authorities are not threatening your funds.';
  if (vetoCode === 'VETO_HONEYPOT') {
    safetyStatus = 'RISK';
    safetyText = 'FAIL-CLOSED VETO: Flagged as a honeypot on CoinGecko. Do not buy.';
  } else if (vetoCode === 'VETO_MISSING_SECURITY_FEED') {
    safetyStatus = 'RISK';
    safetyText = 'FAIL-CLOSED VETO: Contract security telemetry unavailable. Blocked for safety.';
  } else if (!report.isRegulatedIssuer && (report.authority.freezeAuthority || report.authority.mintAuthority)) {
    safetyStatus = 'RISK';
    const perms = [
      report.authority.freezeAuthority ? 'freeze your balance' : null,
      report.authority.mintAuthority ? 'mint new supply' : null
    ].filter(Boolean).join(' and ');
    const conc = top10 != null ? ` Top 10 wallets hold ${top10.toFixed(0)}%.` : '';
    safetyText = `Warning: creator can ${perms}.${conc}`;
  } else if (!report.isRegulatedIssuer && top10 != null && top10 >= 50) {
    safetyStatus = 'WARN';
    safetyText = `Concentrated supply: top 10 wallets control ${top10.toFixed(0)}% of tokens.`;
  } else if (catalog?.regulatedIssuer) {
    safetyStatus = 'GOOD';
    safetyText = `Regulated ${catalog.category} issued by ${catalog.issuer}. Verified Solana mint.`;
  } else if (ageDays != null && ageDays < 7) {
    safetyStatus = 'WARN';
    safetyText = `Young pool (${ageDays}d old). Verify contract before sizing up.`;
  }

  // 2. Can I withdraw $X? (Explicit BigInt LP Fee + x*y=k Slippage disclosure)
  const netStr = centsToUsdFormatted(execution.netOutCents);
  const costStr = centsToUsdFormatted(execution.totalCostCents);
  const slipPct = (execution.slippageBps / 100).toFixed(2);
  let exitStatus = 'GOOD';
  let exitText = `Instant exit: ~$${amountUsd} returns ${netStr} net (${costStr} total: 0.30% LP fee + ${slipPct}% slippage on ${formatUsd(execReserve)} pool).`;

  if (veto || execReserve < 10_000 || execution.slippageBps >= 300) {
    exitStatus = 'RISK';
    exitText = execReserve < 1_000
      ? `FAIL-CLOSED VETO: Only ${formatUsd(execReserve)} in active pool depth. You cannot exit $${amountUsd} safely.`
      : `Exit trap: $${amountUsd} returns only ${netStr} (${costStr} lost: 0.30% LP fee + ${slipPct}% AMM impact on ${formatUsd(execReserve)} pool).`;
  } else if (execReserve < 100_000 || execution.slippageBps >= 100) {
    exitStatus = 'WARN';
    exitText = `Moderate depth (${formatUsd(execReserve)}): $${amountUsd} returns ${netStr} net (0.30% LP fee + ${slipPct}% slippage).`;
  }

  // 3. Is the price fair today?
  let priceStatus = 'GOOD';
  const chg = Number(report.change24hPct || 0);
  const absChg = Math.abs(chg);
  let priceText = `Steady market (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}% in 24h) with ${report.sellPressure.buyPct}% buy flow.`;

  if (vetoCode === 'VETO_NO_VALID_PRICE') {
    priceStatus = 'RISK';
    priceText = 'FAIL-CLOSED VETO: No valid live DEX price available on CoinGecko.';
  } else if (report.mint === USDC_MINT && report.priceUsd != null) {
    const devPct = Math.abs(report.priceUsd - 1) * 100;
    priceStatus = devPct <= 0.5 ? 'GOOD' : 'WARN';
    priceText = devPct <= 0.5
      ? `Exact $1.00 peg today ($${report.priceUsd.toFixed(4)}) with deep institutional depth.`
      : `Peg drift detected today ($${report.priceUsd.toFixed(4)} vs $1.00 reference).`;
  } else if (absChg >= 25) {
    priceStatus = 'WARN';
    priceText = `High 24h volatility (${chg >= 0 ? '+' : ''}${chg.toFixed(1)}%) · ${report.sellPressure.sellPct}% recent trades are sells.`;
  } else if (report.sellPressure.tradesAnalyzed >= 5 && report.sellPressure.sellPct >= 68) {
    priceStatus = 'WARN';
    priceText = `Elevated selling pressure (${report.sellPressure.sellPct}% of recent trades are sells).`;
  }

  return [
    { id: 'safety', question: 'Is it real or a trap?', status: safetyStatus, text: safetyText },
    { id: 'exit', question: `Can I withdraw $${amountUsd}?`, status: exitStatus, text: exitText },
    { id: 'price', question: 'Is the price fair today?', status: priceStatus, text: priceText }
  ];
}

function chooseAlternativeMint(report) {
  const hay = `${report.name || ''} ${report.symbol || ''}`.toLowerCase();
  if (/gold|xau|oro|gld/.test(hay) && report.mint !== GLDX_MINT) {
    return { mint: GLDX_MINT, reason: 'Regulated tokenized gold on Solana with live verified depth' };
  }
  if (/skr|seeker|mobile/.test(hay) && report.mint !== SKR_MINT) {
    return { mint: SKR_MINT, reason: 'Official Solana Mobile ecosystem token' };
  }
  if (report.mint !== USDC_MINT) {
    return { mint: USDC_MINT, reason: 'Deepest digital dollar liquidity on Solana with instant exit' };
  }
  return null;
}

function buildJupiterSwapUrl(mint) {
  if (mint === USDC_MINT) {
    return `https://jup.ag/swap/So11111111111111111111111111111111111111112-${USDC_MINT}`;
  }
  return `https://jup.ag/swap/${USDC_MINT}-${mint}`;
}

async function evaluateMintCore(mint, amountUsd) {
  const report = await runPreSwapTokenCheck(mint);
  const verdictInfo = evaluateDeterministicVerdict(report, amountUsd);
  const answers = buildHumanAnswers(report, amountUsd, verdictInfo);
  const { execution } = verdictInfo;

  const digest = computeVerdictDigest({
    mint: report.mint,
    score: verdictInfo.score,
    tier: verdictInfo.tier,
    amountCents: execution.inCents,
    netOutCents: execution.netOutCents,
    veto: verdictInfo.veto
  });

  const memoText = buildCanonicalMemo({
    symbol: report.symbol,
    mint: report.mint,
    score: verdictInfo.score,
    tier: verdictInfo.tier,
    amountUsd,
    digest
  });

  return { report, verdictInfo, answers, digest, memoText };
}

export async function runKamiAudit(rawQuery, rawAmount = 100) {
  const amountUsd = validateAuditAmount(rawAmount);
  let { mint, source } = await resolveQueryToMint(rawQuery);

  let core;
  try {
    core = await evaluateMintCore(mint, amountUsd);
  } catch (err) {
    // If a pasted bare Base58 address was actually a Solana pool address rather than a token mint, resolve it!
    if (err?.statusCode === 404 && (source === 'mint' || source === 'extracted-url')) {
      const poolLookup = await resolveMintFromPoolAddress(mint);
      if (poolLookup?.mint && poolLookup.mint !== mint) {
        mint = poolLookup.mint;
        source = 'pool-address';
        core = await evaluateMintCore(mint, amountUsd);
      } else {
        throw err;
      }
    } else {
      throw err;
    }
  }

  const { report, verdictInfo, answers, digest, memoText } = core;
  const { execution } = verdictInfo;
  const execReserve = report.liquidity.executableReserveUsd || 0;
  const { sMaxUsd } = computeSafeOrderCap(execReserve, verdictInfo.veto);
  const slippageLadder = buildSlippageLadder(execReserve, verdictInfo.veto);

  // Live 0-divergence Safe Alternative: computed with the exact same live engine (zero hardcoded scores!)
  let safeAlternative = null;
  if (verdictInfo.score < 60) {
    const candidate = chooseAlternativeMint(report);
    if (candidate) {
      try {
        const altCore = await evaluateMintCore(candidate.mint, amountUsd);
        if (altCore.verdictInfo.score >= 75 && !altCore.verdictInfo.veto) {
          safeAlternative = {
            mint: altCore.report.mint,
            symbol: altCore.report.symbol,
            name: altCore.report.name,
            score: altCore.verdictInfo.score,
            tier: altCore.verdictInfo.tier,
            priceUsd: altCore.report.priceUsd,
            netOutUsd: altCore.verdictInfo.execution.netOutUsd,
            jupiterUrl: buildJupiterSwapUrl(altCore.report.mint),
            reason: candidate.reason
          };
        }
      } catch {}
    }
  }

  return {
    asOfTs: report.asOfTs,
    resolvedFrom: source,
    amountUsd,
    mint: report.mint,
    symbol: report.symbol,
    name: report.name,
    categoryBadge: report.categoryBadge,
    imageUrl: report.imageUrl,
    priceUsd: report.priceUsd,
    change24hPct: report.change24hPct,
    sparkline7d: report.sparkline7d || null,
    score: verdictInfo.score,
    tier: verdictInfo.tier,
    veto: verdictInfo.veto,
    vetoCode: verdictInfo.vetoCode,
    answers,
    safeAlternative,
    safeCapUsd: sMaxUsd,
    slippageLadder,
    recentTrades: report.recentTrades || [],
    execution: {
      inUsd: execution.inUsd,
      netOutUsd: execution.netOutUsd,
      lpFeeUsd: execution.lpFeeUsd,
      slippageUsd: execution.slippageUsd,
      totalCostUsd: execution.totalCostUsd,
      lpFeeBps: execution.lpFeeBps,
      slippageBps: execution.slippageBps,
      totalCostBps: execution.totalCostBps
    },
    attestation: {
      digest,
      memoText
    },
    metrics: {
      executableReserveUsd: report.liquidity.executableReserveUsd,
      liquidityUsd: report.liquidity.totalTopPoolsUsd,
      volume24hUsd: report.liquidity.volume24hUsd,
      poolAgeLabel: report.poolAge.label,
      mintAuthority: report.authority.mintAuthLabel,
      freezeAuthority: report.authority.freezeAuthLabel,
      isHoneypot: report.authority.isHoneypot,
      holdersCount: report.holders.count,
      top10Pct: report.holders.top10Pct,
      buyPct: report.sellPressure.buyPct,
      sellPct: report.sellPressure.sellPct,
      gtScore: report.gtScore
    },
    links: {
      jupiter: buildJupiterSwapUrl(report.mint),
      solscan: report.solscanUrl,
      geckoTerminal: report.geckoTerminalUrl,
      coingecko: report.coingeckoUrl,
      coingeckoApi: COINGECKO_API_URL
    },
    attribution: 'Data powered by CoinGecko API'
  };
}
