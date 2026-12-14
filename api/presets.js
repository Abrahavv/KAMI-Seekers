import { JUDGE_PRESETS, COINGECKO_API_URL, ASSET_BY_MINT } from '../lib/catalog.mjs';
import { fetchLiveSolanaMarket } from '../lib/coingecko.mjs';
import { checkRateLimit } from '../lib/rateLimit.mjs';
import { applyApiHeaders } from '../lib/httpSecurity.mjs';

export default async function handler(req, res) {
  applyApiHeaders(res, 'public, max-age=30, s-maxage=45, stale-while-revalidate=90');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method Not Allowed. Use GET /api/presets' }));
    return;
  }

  if (checkRateLimit(req, 'presets', 60)) {
    res.statusCode = 429;
    res.setHeader('Retry-After', '60');
    res.end(JSON.stringify({ error: 'Rate limit exceeded. Please wait a moment.' }));
    return;
  }

  let liveByMint = {};
  let spotByRef = {};
  try {
    const live = await fetchLiveSolanaMarket();
    liveByMint = live.onchainByMint || {};
    spotByRef = live.spot || {};
  } catch {}

  const enrichedPresets = JUDGE_PRESETS.map((p) => {
    const cat = ASSET_BY_MINT[p.query] || null;
    const oc = liveByMint[p.query] || null;
    const sp = cat?.refId ? spotByRef[cat.refId] : null;
    return {
      ...p,
      imageUrl: oc?.imageUrl || cat?.fallbackIcon || null,
      priceUsd: oc?.dexPriceUsd ?? sp?.usd ?? null,
      change24hPct: sp?.usd_24h_change != null
        ? Number(Number(sp.usd_24h_change).toFixed(2))
        : (oc?.topPool?.priceChange24h ?? null),
      reserveUsd: oc?.totalReserveUsd ?? null
    };
  });

  res.statusCode = 200;
  res.end(JSON.stringify({
    presets: enrichedPresets,
    coingeckoApiUrl: COINGECKO_API_URL,
    attribution: 'Data powered by CoinGecko API'
  }));
}
