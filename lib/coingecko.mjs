import fs from 'node:fs';
import path from 'node:path';
import { ASSETS, SOL_MINT, USDC_MINT } from './catalog.mjs';
import { sanitizeHttpsImageUrl } from './httpSecurity.mjs';

const PRO_REST_BASE = 'https://pro-api.coingecko.com/api/v3';
const PUBLIC_REST_BASE = 'https://api.coingecko.com/api/v3';
const FETCH_TIMEOUT_MS = 10_000;
const MAX_CACHE_ENTRIES = 300;
const MAX_RETRY_ATTEMPTS = 2;
export const MULTI_TOKEN_BATCH_LIMIT = 30;

const LIVE_TTL_MS = 45_000;
const POOL_LOOKUP_TTL_MS = 5 * 60_000;

const cache = new Map();
const inflight = new Map();
let memoizedDiskKey = null;

function getServerApiKey() {
  if (process.env.COINGECKO_API_KEY) return process.env.COINGECKO_API_KEY.trim();
  if (memoizedDiskKey !== null) return memoizedDiskKey;
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    const raw = fs.readFileSync(envPath, 'utf8');
    const match = raw.match(/^COINGECKO_API_KEY=(.+)$/m);
    memoizedDiskKey = match ? match[1].trim().replace(/^['"]|['"]$/g, '') : '';
  } catch {
    memoizedDiskKey = '';
  }
  return memoizedDiskKey;
}

function setBoundedCache(key, value) {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, { ts: Date.now(), value });
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function chunkArray(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function fetchJsonWithBackoff(url, headers = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        headers: { accept: 'application/json', ...headers },
        signal: controller.signal
      });

      if (res.status === 429 || (res.status >= 500 && res.status <= 504)) {
        lastErr = new Error(`CoinGecko upstream HTTP ${res.status}`);
        if (attempt < MAX_RETRY_ATTEMPTS) {
          const retryAfterSec = Number(res.headers.get('retry-after'));
          const baseDelay = Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.min(4000, retryAfterSec * 1000)
            : 350 * (2 ** attempt);
          const jitter = Math.floor(Math.random() * 150);
          await sleep(baseDelay + jitter);
          continue;
        }
        throw lastErr;
      }

      if (!res.ok) {
        const httpErr = new Error(`CoinGecko upstream HTTP ${res.status}`);
        httpErr.upstreamStatus = res.status;
        throw httpErr;
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_RETRY_ATTEMPTS && (err.name === 'AbortError' || /fetch failed|ECONNRESET/i.test(err.message))) {
        await sleep(300 * (2 ** attempt));
        continue;
      }
      throw lastErr;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error('CoinGecko request failed');
}

export async function cgGet(apiPath) {
  const apiKey = getServerApiKey();
  const usePro = Boolean(apiKey && !apiKey.includes('your_analyst_key'));
  const base = usePro ? PRO_REST_BASE : PUBLIC_REST_BASE;
  const headers = usePro ? { 'x-cg-pro-api-key': apiKey } : {};
  const data = await fetchJsonWithBackoff(`${base}${apiPath}`, headers);
  return { data, plan: usePro ? 'analyst-pro' : 'public-fallback' };
}

export function withSingleflightCache(key, ttlMs, loader) {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && now - hit.ts < ttlMs) {
    cache.delete(key);
    cache.set(key, hit);
    return Promise.resolve({
      ...hit.value,
      cached: true,
      cacheAgeSec: Math.max(0, Math.round((now - hit.ts) / 1000))
    });
  }
  if (inflight.has(key)) return inflight.get(key);

  const p = (async () => {
    try {
      const value = await loader();
      setBoundedCache(key, value);
      return { ...value, cached: false, cacheAgeSec: 0 };
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, p);
  return p;
}

export function getCacheStats() {
  return { entries: cache.size, maxEntries: MAX_CACHE_ENTRIES, inflight: inflight.size };
}

export function normalizeOnchainMulti(onchainPayloads) {
  const poolMap = new Map();
  const byMint = {};

  for (const onchain of onchainPayloads) {
    for (const p of onchain?.included || []) {
      poolMap.set(p.id, {
        name: p.attributes?.name || null,
        address: p.attributes?.address || null,
        reserveUsd: Number(p.attributes?.reserve_in_usd || 0),
        vol24hUsd: Number(p.attributes?.volume_usd?.h24 || 0),
        priceChange24h: Number(p.attributes?.price_change_percentage?.h24 || 0)
      });
    }
    for (const t of onchain?.data || []) {
      const a = t.attributes || {};
      const topPoolIds = Array.isArray(t.relationships?.top_pools?.data)
        ? t.relationships.top_pools.data.map((d) => d?.id).filter(Boolean)
        : [];
      let bestPool = null;
      for (const pid of topPoolIds) {
        const candidate = poolMap.get(pid);
        if (candidate && (!bestPool || candidate.reserveUsd > bestPool.reserveUsd)) {
          bestPool = candidate;
        }
      }
      const totalReserveUsd = Number(a.total_reserve_in_usd || 0);
      const topPoolReserveUsd = bestPool ? bestPool.reserveUsd : 0;
      const executableReserveUsd = topPoolReserveUsd > 0
        ? Math.min(topPoolReserveUsd, totalReserveUsd > 0 ? totalReserveUsd : topPoolReserveUsd)
        : 0;

      byMint[a.address] = {
        address: a.address,
        symbol: a.symbol,
        name: a.name,
        cgId: a.coingecko_coin_id || null,
        imageUrl: sanitizeHttpsImageUrl(a.image_url),
        dexPriceUsd: a.price_usd != null ? Number(a.price_usd) : null,
        totalReserveUsd,
        executableReserveUsd,
        volume24hUsd: Number(a.volume_usd?.h24 || 0),
        fdvUsd: a.fdv_usd != null ? Number(a.fdv_usd) : null,
        topPool: bestPool
      };
    }
  }
  return byMint;
}

export async function fetchChunkedTokensMulti(mints) {
  const unique = [...new Set(mints.filter(Boolean))];
  if (unique.length === 0) return {};
  const batches = chunkArray(unique, MULTI_TOKEN_BATCH_LIMIT);
  const responses = await Promise.all(
    batches.map((batch) =>
      cgGet(`/onchain/networks/solana/tokens/multi/${encodeURIComponent(batch.join(','))}?include=top_pools`)
    )
  );
  return normalizeOnchainMulti(responses.map((r) => r.data));
}

export async function fetchLiveSolanaMarket() {
  const allMints = [...new Set(ASSETS.map((a) => a.mint))];
  const mintBatches = chunkArray(allMints, MULTI_TOKEN_BATCH_LIMIT);
  const refIds = [...new Set(ASSETS.map((a) => a.refId).filter(Boolean))].join(',');

  return withSingleflightCache('live:solana-catalog', LIVE_TTL_MS, async () => {
    const t0 = Date.now();
    const [spotRes, ...batchResponses] = await Promise.all([
      cgGet(`/simple/price?ids=${encodeURIComponent(refIds)}&vs_currencies=usd&include_24hr_change=true`),
      ...mintBatches.map((batch) =>
        cgGet(`/onchain/networks/solana/tokens/multi/${encodeURIComponent(batch.join(','))}?include=top_pools`)
      )
    ]);

    return {
      asOfTs: Date.now(),
      latencyMs: Date.now() - t0,
      plan: batchResponses[0]?.plan || spotRes.plan,
      spot: spotRes.data || {},
      onchainByMint: normalizeOnchainMulti(batchResponses.map((r) => r.data))
    };
  });
}

/**
 * Resolves a Solana DEX pool address (e.g. from DexScreener or GeckoTerminal /pools/ URLs)
 * into the underlying target token mint address.
 */
export async function resolveMintFromPoolAddress(poolAddress) {
  return withSingleflightCache(`pool-lookup:${poolAddress}`, POOL_LOOKUP_TTL_MS, async () => {
    try {
      const res = await cgGet(`/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}`);
      const rel = res.data?.data?.relationships || {};
      const baseMint = String(rel.base_token?.data?.id || '').replace(/^solana_/, '');
      const quoteMint = String(rel.quote_token?.data?.id || '').replace(/^solana_/, '');

      // If base is SOL or USDC and quote is another SPL token, return the non-quote target token
      if ((baseMint === SOL_MINT || baseMint === USDC_MINT) && quoteMint && quoteMint !== SOL_MINT && quoteMint !== USDC_MINT) {
        return { mint: quoteMint };
      }
      return { mint: baseMint || quoteMint || null };
    } catch {
      return { mint: null };
    }
  });
}
