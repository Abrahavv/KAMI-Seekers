import { JUDGE_PRESETS, COINGECKO_API_URL } from '../lib/catalog.mjs';
import { checkRateLimit } from '../lib/rateLimit.mjs';
import { applyApiHeaders } from '../lib/httpSecurity.mjs';

export default async function handler(req, res) {
  applyApiHeaders(res, 'public, max-age=60, s-maxage=300');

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

  res.statusCode = 200;
  res.end(JSON.stringify({
    presets: JUDGE_PRESETS,
    coingeckoApiUrl: COINGECKO_API_URL,
    attribution: 'Data powered by CoinGecko API'
  }));
}
