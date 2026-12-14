import crypto from 'node:crypto';

export const BPS_SCALE = 10_000n;
export const SOLANA_AMM_LP_FEE_BPS = 30n; // 0.30% standard Solana AMM LP fee
export const SAFE_CAP_POOL_BPS = 100n; // 1.00% of active pool reserve => <= 1.96% x*y=k price impact
export const LADDER_AMOUNTS_USD = Object.freeze([20, 100, 500, 2500]);

/**
 * Converts a finite positive USD number/string into exact integer cents as BigInt.
 */
export function usdToCentsBigInt(value) {
  if (typeof value === 'bigint') return value >= 0n ? value : 0n;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0n;
  const fixed = num.toFixed(2);
  const [wholeStr, fracStr = '00'] = fixed.split('.');
  const whole = BigInt(wholeStr || '0');
  const frac = BigInt((fracStr + '00').slice(0, 2));
  return whole * 100n + frac;
}

export function centsToUsdNumber(cents) {
  const c = typeof cents === 'bigint' ? cents : 0n;
  const sign = c < 0n ? '-' : '';
  const abs = c < 0n ? -c : c;
  const whole = abs / 100n;
  const rem = abs % 100n;
  return Number(`${sign}${whole}.${rem.toString().padStart(2, '0')}`);
}

export function centsToUsdFormatted(cents) {
  const c = typeof cents === 'bigint' ? cents : 0n;
  const sign = c < 0n ? '-' : '';
  const abs = c < 0n ? -c : c;
  const whole = abs / 100n;
  const rem = abs % 100n;
  return `${sign}$${whole.toString()}.${rem.toString().padStart(2, '0')}`;
}

/**
 * Exact BigInt Mandatory Safe Order Cap (S_max = 1.00% of executable pool reserve).
 * Bounds constant-product AMM price impact to <= 1.96% per single trade.
 */
export function computeSafeOrderCap(executablePoolReserveUsd, veto = false) {
  if (veto) {
    return { sMaxCents: 0n, sMaxUsd: 0 };
  }
  const poolCents = usdToCentsBigInt(executablePoolReserveUsd);
  const sMaxCents = (poolCents * SAFE_CAP_POOL_BPS) / BPS_SCALE;
  return {
    sMaxCents,
    sMaxUsd: centsToUsdNumber(sMaxCents)
  };
}

/**
 * Exact BigInt constant-product (x * y = k) single-pool exit model with 30 bps LP fee.
 */
export function computeExactAmmExit(amountUsd, executablePoolReserveUsd) {
  const inCents = usdToCentsBigInt(amountUsd);
  const poolCents = usdToCentsBigInt(executablePoolReserveUsd);
  const sideReserveCents = poolCents / 2n;

  if (inCents <= 0n) {
    return {
      inCents: 0n,
      netOutCents: 0n,
      lpFeeCents: 0n,
      slippageCents: 0n,
      totalCostCents: 0n,
      lpFeeBps: Number(SOLANA_AMM_LP_FEE_BPS),
      slippageBps: 0,
      totalCostBps: 0,
      inUsd: 0,
      netOutUsd: 0,
      lpFeeUsd: 0,
      slippageUsd: 0,
      totalCostUsd: 0
    };
  }

  if (sideReserveCents <= 0n) {
    return {
      inCents,
      netOutCents: 0n,
      lpFeeCents: 0n,
      slippageCents: inCents,
      totalCostCents: inCents,
      lpFeeBps: Number(SOLANA_AMM_LP_FEE_BPS),
      slippageBps: 10_000,
      totalCostBps: 10_000,
      inUsd: centsToUsdNumber(inCents),
      netOutUsd: 0,
      lpFeeUsd: 0,
      slippageUsd: centsToUsdNumber(inCents),
      totalCostUsd: centsToUsdNumber(inCents)
    };
  }

  const afterFeeCents = (inCents * (BPS_SCALE - SOLANA_AMM_LP_FEE_BPS)) / BPS_SCALE;
  const lpFeeCents = inCents - afterFeeCents;

  const netOutCents = (sideReserveCents * afterFeeCents) / (sideReserveCents + afterFeeCents);
  const slippageCents = afterFeeCents > netOutCents ? afterFeeCents - netOutCents : 0n;
  const totalCostCents = inCents > netOutCents ? inCents - netOutCents : 0n;

  const slippageBps = afterFeeCents > 0n
    ? Number((slippageCents * BPS_SCALE) / afterFeeCents)
    : 10_000;
  const totalCostBps = Number((totalCostCents * BPS_SCALE) / inCents);

  return {
    inCents,
    netOutCents,
    lpFeeCents,
    slippageCents,
    totalCostCents,
    lpFeeBps: Number(SOLANA_AMM_LP_FEE_BPS),
    slippageBps: Math.min(10_000, Math.max(0, slippageBps)),
    totalCostBps: Math.min(10_000, Math.max(0, totalCostBps)),
    inUsd: centsToUsdNumber(inCents),
    netOutUsd: centsToUsdNumber(netOutCents),
    lpFeeUsd: centsToUsdNumber(lpFeeCents),
    slippageUsd: centsToUsdNumber(slippageCents),
    totalCostUsd: centsToUsdNumber(totalCostCents)
  };
}

/**
 * Builds the 4-step BigInt Slippage & Fee Ladder ($20, $100, $500, $2,500) vs S_max.
 */
export function buildSlippageLadder(executablePoolReserveUsd, veto = false) {
  const { sMaxCents } = computeSafeOrderCap(executablePoolReserveUsd, veto);
  return LADDER_AMOUNTS_USD.map((amt) => {
    const ex = computeExactAmmExit(amt, veto ? 0 : executablePoolReserveUsd);
    let status = 'SAFE';
    if (veto || ex.netOutCents <= 0n) {
      status = 'VETO';
    } else if (ex.inCents > sMaxCents) {
      status = ex.slippageBps >= 500 ? 'OVER_CAP' : 'WARN';
    } else if (ex.slippageBps >= 150) {
      status = 'WARN';
    }
    return {
      inUsd: ex.inUsd,
      netOutUsd: ex.netOutUsd,
      lpFeeUsd: ex.lpFeeUsd,
      slippageUsd: ex.slippageUsd,
      totalCostUsd: ex.totalCostUsd,
      lpFeeBps: ex.lpFeeBps,
      slippageBps: ex.slippageBps,
      totalCostBps: ex.totalCostBps,
      status
    };
  });
}

export function sanitizeMemoSymbol(rawSymbol, maxLen = 10) {
  const cleaned = String(rawSymbol || '')
    .replace(/[^A-Za-z0-9._-]/g, '')
    .slice(0, maxLen);
  return cleaned || 'TOKEN';
}

export function computeVerdictDigest({ mint, score, tier, amountCents, netOutCents, veto }) {
  const canonical = `KAMIv1:${mint}:${score}:${tier}:${amountCents.toString()}:${netOutCents.toString()}:${veto ? 1 : 0}`;
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 12);
}

export function buildCanonicalMemo({ symbol, mint, score, tier, amountUsd, digest }) {
  const safeSym = sanitizeMemoSymbol(symbol, 10);
  const shortMint = String(mint || '').replace(/[^1-9A-HJ-NP-Za-km-z]/g, '').slice(0, 8);
  return `KAMI|v1|${safeSym}|${score}/100|${tier}|$${amountUsd}|${shortMint}|${digest}`;
}
