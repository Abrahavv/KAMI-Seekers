import { applyApiHeaders } from '../lib/httpSecurity.mjs';
import { COINGECKO_API_URL } from '../lib/catalog.mjs';

export default async function handler(req, res) {
  applyApiHeaders(res, 'public, max-age=30, s-maxage=60');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method Not Allowed. Use GET /' }));
    return;
  }

  res.statusCode = 200;
  res.end(JSON.stringify({
    service: 'KAMI Proxy API',
    status: 'ok',
    endpoints: [
      'GET /api/audit?q=gold&amount=100',
      'GET /api/presets',
      'GET /api/wallet?address=demo',
      'POST /api/attest'
    ],
    coingeckoApiUrl: COINGECKO_API_URL,
    attribution: 'Data powered by CoinGecko API'
  }));
}
