import crypto from 'node:crypto';

export const BPS_SCALE = 10_000n;
export const SOLANA_AMM_LP_FEE_BPS = 30n; // Conservative 0.30% (30 bps) Solana CPMM LP fee
export const SAFE_CAP_POOL_BPS = 100n; // 1.00% of executable pool reserve => <= 1.96% x*y=k price impact
export const LADDER_AMOUNTS_USD = Object.freeze([20, 100, 500, 2500]);
export const ANTI_IMPULSE_HOLD_MS = 3000;

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_MAP = new Map([...BASE58_ALPHABET].map((ch, idx) => [ch, BigInt(idx)]));

const EPHEMERAL_BOOT_SECRET = crypto.randomBytes(32).toString('hex');

function getAttestSecret() {
  const envSecret = String(process.env.KAMI_ATTEST_SECRET || process.env.COINGECKO_API_KEY || '').trim();
  return envSecret.length >= 12 ? `kami-hmac:${envSecret}` : `kami-hmac:${EPHEMERAL_BOOT_SECRET}`;
}

/**
 * True Base58 decoder verifying exact 32-byte Solana Ed25519 / PublicKey length.
 * Rejects regex-passing invalid strings (e.g. 44 'z's = 33 bytes or 32 '1's != 32 if short).
 */
export function isValidSolanaAddress(addr) {
  if (typeof addr !== 'string') return false;
  const trimmed = addr.trim();
  if (trimmed.length < 32 || trimmed.length > 44) return false;

  let leadingZeros = 0;
  let seenNonOne = false;
  let acc = 0n;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    const digit = BASE58_MAP.get(ch);
    if (digit === undefined) return false;
    if (!seenNonOne && ch === '1') {
      leadingZeros++;
    } else {
      seenNonOne = true;
    }
    acc = acc * 58n + digit;
  }

  let suffixBytes = 0;
  if (acc > 0n) {
    const hexLen = acc.toString(16).length;
    suffixBytes = (hexLen + (hexLen % 2)) / 2;
  }
  return leadingZeros + suffixBytes === 32;
}

/**
 * Exact decimal string -> signed BigInt cents parser with half-away-from-zero rounding.
 * Eliminates IEEE-754 Number.toFixed(2) rounding drift (e.g. "1.005" -> 101n).
 */
export function usdToSignedCentsBigInt(value) {
  if (typeof value === 'bigint') return value;
  if (value === null || value === undefined) return 0n;

  let raw;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value === 0) return 0n;
    // Use 8 fractional digits to recover clean decimal representation before exact string rounding
    raw = Math.abs(value) < 1e15 ? value.toFixed(8) : value.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 8 });
  } else {
    raw = String(value).trim();
  }
  if (!raw) return 0n;

  // Handle scientific notation if present (e.g. "1.5e-2")
  if (/[eE]/.test(raw)) {
    const asNum = Number(raw);
    if (!Number.isFinite(asNum) || asNum === 0) return 0n;
    raw = asNum.toFixed(8);
  }

  const match = raw.match(/^([+-])?(\d+)(?:\.(\d*))?$/);
  if (!match) return 0n;

  const neg = match[1] === '-';
  const whole = BigInt(match[2] || '0');
  const frac = (match[3] || '') + '000';
  const cents = BigInt(frac.slice(0, 2));
  const roundUp = Number(frac[2]) >= 5 ? 1n : 0n;
  const total = whole * 100n + cents + roundUp;
  return neg && total > 0n ? -total : total;
}

/**
 * Converts a positive USD number/string into exact non-negative integer cents as BigInt.
 */
export function usdToCentsBigInt(value) {
  if (typeof value === 'bigint') return value >= 0n ? value : 0n;
  const signed = usdToSignedCentsBigInt(value);
  return signed > 0n ? signed : 0n;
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
 * Exact BigInt constant-product (x * y = k) single-pool exit model with conservative 30 bps CPMM LP fee.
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

/**
 * Computes realized log-return volatility from 4-hour OHLCV closes and scales
 * horizon volatility across 24H (6 bars), 72H (18 bars), and 7D (42 bars) by sqrt(Delta t).
 */
export function computeTimeframeMetrics(chronologicalCloses, candleHours = 4) {
  const valid = Array.isArray(chronologicalCloses)
    ? chronologicalCloses.filter((p) => Number.isFinite(p) && p > 0)
    : [];
  if (valid.length < 2) return null;

  const logReturns = [];
  for (let i = 1; i < valid.length; i++) {
    logReturns.push(Math.log(valid[i] / valid[i - 1]));
  }

  const mean = logReturns.reduce((s, r) => s + r, 0) / logReturns.length;
  const variance = logReturns.length > 1
    ? logReturns.reduce((s, r) => s + ((r - mean) ** 2), 0) / (logReturns.length - 1)
    : 0;
  const sigmaPerBar = Math.sqrt(Math.max(0, variance));

  const barsPerDay = Math.max(1, Math.round(24 / candleHours)); // 6 bars for 4h candles
  const specs = [
    { key: '24H', hours: 24, bars: barsPerDay },
    { key: '72H', hours: 72, bars: barsPerDay * 3 },
    { key: '7D', hours: 168, bars: barsPerDay * 7 }
  ];

  const horizons = {};
  for (const spec of specs) {
    const slice = valid.slice(-Math.min(valid.length, spec.bars + 1));
    const first = slice[0];
    const last = slice[slice.length - 1];
    const changePct = first > 0 ? Number((((last - first) / first) * 100).toFixed(2)) : 0;
    const low = Math.min(...slice);
    const high = Math.max(...slice);

    // Exact sqrt(Delta t) horizon volatility scaling from base bar sigma
    const sigmaHorizon = sigmaPerBar * Math.sqrt(spec.bars);
    const volBps = Math.round(sigmaHorizon * 10_000);
    const volPct = Number((volBps / 100).toFixed(2));

    horizons[spec.key] = {
      timeframe: spec.key,
      hours: spec.hours,
      barsCount: spec.bars,
      sqrtScaleVs24h: Number(Math.sqrt(spec.hours / 24).toFixed(4)),
      volBps,
      volPct,
      changePct,
      low,
      high,
      prices: slice
    };
  }

  return {
    candleHours,
    sigmaBarBps: Math.round(sigmaPerBar * 10_000),
    horizons
  };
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

/**
 * Cryptographic HMAC-SHA256 Anti-Impulse Hold Challenge (enforces >= 3,000 ms elapsed server-side).
 */
export function issueHoldChallenge(mint, amountUsd, issuedAtMs = Date.now()) {
  const ts = Math.trunc(Number(issuedAtMs));
  const payload = `KAMI_HOLD_V1:${mint}:${amountUsd}:${ts}`;
  const sig = crypto.createHmac('sha256', getAttestSecret()).update(payload).digest('hex').slice(0, 32);
  return {
    token: `${ts}.${sig}`,
    minHoldMs: ANTI_IMPULSE_HOLD_MS
  };
}

export function verifyHoldChallenge(token, mint, amountUsd, nowMs = Date.now()) {
  if (typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, reason: 'Missing server Anti-Impulse hold challenge token' };
  }
  const [tsStr, sig] = token.split('.');
  if (!/^\d{10,15}$/.test(tsStr || '') || typeof sig !== 'string' || sig.length !== 32) {
    return { valid: false, reason: 'Malformed Anti-Impulse hold challenge token' };
  }
  const issuedAtMs = Number(tsStr);
  const expectedPayload = `KAMI_HOLD_V1:${mint}:${amountUsd}:${issuedAtMs}`;
  const expectedSig = crypto.createHmac('sha256', getAttestSecret()).update(expectedPayload).digest('hex').slice(0, 32);

  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Invalid Anti-Impulse hold challenge signature' };
  }

  const elapsedMs = nowMs - issuedAtMs;
  // Allow 120ms timer jitter on a 3,000ms physical hold; expire challenge after 15 minutes
  if (elapsedMs < ANTI_IMPULSE_HOLD_MS - 120) {
    return {
      valid: false,
      reason: `3-second Anti-Impulse Hold not elapsed on server (${Math.max(0, elapsedMs)}ms < ${ANTI_IMPULSE_HOLD_MS}ms)`
    };
  }
  if (elapsedMs > 15 * 60_000) {
    return { valid: false, reason: 'Anti-Impulse hold challenge expired; re-audit token first' };
  }
  return { valid: true, elapsedMs };
}
