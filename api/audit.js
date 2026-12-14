import { runKamiAudit } from '../lib/verdict.mjs';
import { checkRateLimit } from '../lib/rateLimit.mjs';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=20, stale-while-revalidate=60');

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

  let url;
  try {
    url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  } catch {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Malformed request URL' }));
    return;
  }

  const q = (url.searchParams.get('q') || url.searchParams.get('mint') || '').trim();
  const amount = url.searchParams.get('amount') || '100';

  if (!q) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Missing query parameter ?q=<mint|url|name>' }));
    return;
  }

  try {
    const verdict = await runKamiAudit(q, amount);
    res.statusCode = 200;
    res.end(JSON.stringify(verdict));
  } catch (err) {
    const status = err?.statusCode === 400 || err?.statusCode === 404 ? err.statusCode : 502;
    res.statusCode = status;
    res.end(JSON.stringify({ error: err?.message || 'Audit failed' }));
  }
}
