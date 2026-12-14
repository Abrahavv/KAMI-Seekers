import { cgGet, withSingleflightCache } from './coingecko.mjs';
import { runPreSwapTokenCheck, isValidSolanaAddress } from './preSwapCheck.mjs';
import {
  ASSET_BY_MINT,
  findCatalogAssetByKeyword,
  USDC_MINT,
  GLDX_MINT,
  SKR_MINT
} from './catalog.mjs';

const BASE58_ANYWHERE_RE = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;
const RISK_DEMO_TTL_MS = 5 * 60_000;

function formatUsd(n) {
  if (!Number.isFinite(n) || n <= 0) return '$0';
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${Math.round(n)}`;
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
    // Fallback to a known illiquid/risky SPL token if new_pools fails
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
    const mint = baseId.replace(/^solana_/, '');
    if (isValidSolanaAddress(mint)) return mint;
  }
  return null;
}

export async function resolveQueryToMint(rawQuery) {
  const input = String(rawQuery || '').trim();
  if (!input) {
    const err = new Error('Enter a token name, paste a link, or scan a QR code');
    err.statusCode = 400;
    throw err;
  }

  if (input.toLowerCase() === 'risk-demo') {
    const demo = await resolveLiveRiskDemoMint();
    return { mint: demo.mint, source: 'risk-demo' };
  }

  // 1. Exact Solana mint
  if (isValidSolanaAddress(input)) {
    return { mint: input, source: 'mint' };
  }

  // 2. Human keyword (gold, oro, dollar, skr, etc.)
  const keywordMatch = findCatalogAssetByKeyword(input);
  if (keywordMatch) {
    return { mint: keywordMatch.mint, source: 'catalog' };
  }

  // 3. Extract base58 mint from pasted/shared WhatsApp/X/DexScreener/Solscan text
  const candidates = input.match(BASE58_ANYWHERE_RE) || [];
  for (const c of candidates) {
    if (c.length >= 32 && c.length <= 44 && isValidSolanaAddress(c)) {
      return { mint: c, source: 'extracted-url' };
    }
  }

  // 4. Live CoinGecko Onchain Search
  const searchedMint = await searchSolanaMintByText(input);
  if (searchedMint) {
    return { mint: searchedMint, source: 'coingecko-search' };
  }

  const err = new Error(`No Solana token found for "${input.slice(0, 48)}"`);
  err.statusCode = 404;
  throw err;
}

function computeDeterministicScore(report, amountUsd) {
  const catalog = ASSET_BY_MINT[report.mint] || null;
  let score = 100;
  const reasons = [];

  // Security & authority checks
  if (report.authority.isHoneypot) {
    score -= 65;
    reasons.push('Honeypot behavior detected');
  }
  if (!catalog) {
    if (report.authority.mintAuthority) {
      score -= 22;
      reasons.push('Creator can still mint unlimited supply');
    }
    if (report.authority.freezeAuthority) {
      score -= 25;
      reasons.push('Creator can freeze your tokens');
    }
  }

  // Liquidity vs requested exit amount
  const liq = report.liquidity.totalTopPoolsUsd || 0;
  const exitImpactRatio = liq > 0 ? amountUsd / (liq * 0.5) : 1;
  if (liq < 10_000) {
    score -= 35;
    reasons.push(`Tiny pool liquidity (${formatUsd(liq)})`);
  } else if (liq < 100_000) {
    score -= 20;
    reasons.push(`Thin liquidity (${formatUsd(liq)})`);
  } else if (liq < 500_000) {
    score -= 8;
  }
  if (exitImpactRatio > 0.05) {
    score -= 15;
    reasons.push(`High slippage risk on $${amountUsd} exit`);
  }

  // Holder concentration
  const top10 = report.holders.top10Pct;
  if (!catalog && top10 != null) {
    if (top10 >= 65) {
      score -= 22;
      reasons.push(`Top 10 wallets hold ${top10.toFixed(0)}%`);
    } else if (top10 >= 45) {
      score -= 12;
      reasons.push(`Concentrated holders (Top 10: ${top10.toFixed(0)}%)`);
    }
  }

  // Pool age
  const ageDays = report.poolAge.days;
  if (!catalog && ageDays != null) {
    if (ageDays < 3) {
      score -= 18;
      reasons.push(`Brand new pool (${ageDays}d old)`);
    } else if (ageDays < 14) {
      score -= 8;
    }
  }

  // Heavy sell pressure
  if (report.sellPressure.tradesAnalyzed >= 5 && report.sellPressure.sellPct >= 72) {
    score -= 8;
    reasons.push(`Heavy sell pressure (${report.sellPressure.sellPct}% sells)`);
  }

  // Verified CoinGecko / Catalog floor
  if (catalog && !report.authority.isHoneypot && liq >= 100_000) {
    score = Math.max(score, catalog.safeScoreFloor);
  } else if (report.gtVerified && score >= 50) {
    score = Math.min(100, score + 4);
  }

  score = Math.max(5, Math.min(100, Math.round(score)));
  const tier = score >= 75 ? 'GREEN' : score >= 45 ? 'YELLOW' : 'RED';
  return { score, tier, reasons, exitImpactRatio };
}

function buildHumanAnswers(report, amountUsd, scoreInfo) {
  const catalog = ASSET_BY_MINT[report.mint] || null;
  const liq = report.liquidity.totalTopPoolsUsd || 0;
  const top10 = report.holders.top10Pct;
  const ageDays = report.poolAge.days;

  // 1. Is it real or a trap?
  let safetyStatus = 'GOOD';
  let safetyText = 'Verified contract with no hidden mint or freeze traps.';
  if (report.authority.isHoneypot) {
    safetyStatus = 'RISK';
    safetyText = 'High trap risk: flagged as a honeypot. You may not be able to sell.';
  } else if (!catalog && (report.authority.freezeAuthority || report.authority.mintAuthority)) {
    safetyStatus = 'RISK';
    const perms = [
      report.authority.freezeAuthority ? 'freeze funds' : null,
      report.authority.mintAuthority ? 'mint new supply' : null
    ].filter(Boolean).join(' and ');
    const conc = top10 != null ? ` Top 10 wallets hold ${top10.toFixed(0)}%.` : '';
    safetyText = `Warning: creator can ${perms}.${conc}`;
  } else if (!catalog && top10 != null && top10 >= 50) {
    safetyStatus = 'WARN';
    safetyText = `Concentrated ownership: top 10 wallets control ${top10.toFixed(0)}% of supply.`;
  } else if (catalog) {
    safetyStatus = 'GOOD';
    safetyText = `Verified ${catalog.category} issued by ${catalog.issuer}. Safe contract profile.`;
  } else if (ageDays != null && ageDays < 7) {
    safetyStatus = 'WARN';
    safetyText = `Very young token (${ageDays}d old). Exercise caution before sizing up.`;
  }

  // 2. Can I exit my $X cleanly?
  let exitStatus = 'GOOD';
  let exitText = `Instant exit: ${formatUsd(liq)} in pool depth easily covers $${amountUsd}.`;
  if (liq < 25_000 || scoreInfo.exitImpactRatio > 0.05) {
    exitStatus = 'RISK';
    exitText = `Exit trap risk: only ${formatUsd(liq)} in liquidity. Selling $${amountUsd} will lose heavy slippage.`;
  } else if (liq < 150_000) {
    exitStatus = 'WARN';
    exitText = `Moderate depth (${formatUsd(liq)}). Exiting $${amountUsd} is possible with minor slippage.`;
  }

  // 3. Is today's price fair?
  let priceStatus = 'GOOD';
  const chg = Number(report.change24hPct || 0);
  const absChg = Math.abs(chg);
  let priceText = `Trading steadily today (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}% in 24h) with ${report.sellPressure.buyPct}% buy flow.`;
  if (report.mint === USDC_MINT && report.priceUsd != null) {
    const devPct = Math.abs(report.priceUsd - 1) * 100;
    priceStatus = devPct <= 0.5 ? 'GOOD' : 'WARN';
    priceText = devPct <= 0.5
      ? `Exact dollar peg today ($${report.priceUsd.toFixed(4)} vs $1.00 reference).`
      : `Slight peg drift today ($${report.priceUsd.toFixed(4)} vs $1.00).`;
  } else if (absChg >= 25) {
    priceStatus = 'WARN';
    priceText = `High volatility: moved ${chg >= 0 ? '+' : ''}${chg.toFixed(1)}% in 24h (${report.sellPressure.sellPct}% recent sells).`;
  } else if (report.sellPressure.tradesAnalyzed >= 5 && report.sellPressure.sellPct >= 68) {
    priceStatus = 'WARN';
    priceText = `Active selling pressure (${report.sellPressure.sellPct}% of recent trades are sells).`;
  }

  return [
    { id: 'safety', question: 'Is it real or a trap?', status: safetyStatus, text: safetyText },
    { id: 'exit', question: `Can I withdraw $${amountUsd}?`, status: exitStatus, text: exitText },
    { id: 'price', question: 'Is the price fair today?', status: priceStatus, text: priceText }
  ];
}

function pickSafeAlternative(report, score) {
  if (score >= 60) return null;
  const hay = `${report.name || ''} ${report.symbol || ''}`.toLowerCase();
  if (/gold|xau|oro|gld/.test(hay)) {
    return {
      mint: GLDX_MINT,
      symbol: 'GLDx',
      name: 'Gold xStock (Verified RWA)',
      score: 91,
      reason: 'Regulated tokenized gold with deep Solana liquidity'
    };
  }
  if (/skr|seeker|mobile/.test(hay)) {
    return {
      mint: SKR_MINT,
      symbol: 'SKR',
      name: 'Seeker (Official Solana Mobile)',
      score: 88,
      reason: 'Official Solana Mobile ecosystem token'
    };
  }
  return {
    mint: USDC_MINT,
    symbol: 'USDC',
    name: 'USD Coin (Verified Digital Dollar)',
    score: 96,
    reason: 'Deepest liquidity on Solana with instant $1 exit'
  };
}

export async function runKamiAudit(rawQuery, rawAmount = 100) {
  const parsedAmount = Number(rawAmount);
  const amountUsd = [20, 100, 500].includes(parsedAmount)
    ? parsedAmount
    : (Number.isFinite(parsedAmount) && parsedAmount >= 1 && parsedAmount <= 100_000 ? Math.round(parsedAmount) : 100);

  const { mint, source } = await resolveQueryToMint(rawQuery);
  const report = await runPreSwapTokenCheck(mint);
  const scoreInfo = computeDeterministicScore(report, amountUsd);
  const answers = buildHumanAnswers(report, amountUsd, scoreInfo);
  const safeAlternative = pickSafeAlternative(report, scoreInfo.score);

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
    score: scoreInfo.score,
    tier: scoreInfo.tier,
    answers,
    safeAlternative,
    metrics: {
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
      solscan: report.solscanUrl,
      geckoTerminal: report.geckoTerminalUrl,
      coingecko: report.coingeckoUrl
    },
    attribution: 'Data powered by CoinGecko API'
  };
}
