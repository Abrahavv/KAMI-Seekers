import { runKamiAudit } from '../lib/verdict.mjs';
import { checkRateLimit } from '../lib/rateLimit.mjs';
import { applyApiHeaders, parseRequestUrl, sendSanitizedError } from '../lib/httpSecurity.mjs';

export default async function handler(req, res) {
  applyApiHeaders(res, 'public, max-age=0, s-maxage=20, stale-while-revalidate=60');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method Not Allowed. Use GET /api/audit?q=...&amount=100' }));
    return;
  }

  if (checkRateLimit(req, 'audit', 45)) {
    res.statusCode = 429;
    res.setHeader('Retry-After', '60');
    res.end(JSON.stringify({ error: 'Rate limit exceeded. Please wait a moment.' }));
    return;
  }

  try {
    const url = parseRequestUrl(req);
    const q = (url.searchParams.get('q') || url.searchParams.get('mint') || '').trim();
    const amountParam = url.searchParams.get('amount');

    if (!q) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: 'Missing query parameter ?q=<mint|url|name>' }));
      return;
    }

    const verdict = await runKamiAudit(q, amountParam ?? 100);
    res.statusCode = 200;
    res.end(JSON.stringify(verdict));
  } catch (err) {
    sendSanitizedError(res, err, 'CoinGecko audit service temporarily unavailable');
  }
}
