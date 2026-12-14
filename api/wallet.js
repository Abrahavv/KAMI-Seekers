import { runKamiWalletPnl } from '../lib/walletPnl.mjs';
import { checkRateLimit } from '../lib/rateLimit.mjs';
import { applyApiHeaders, parseRequestUrl, sendSanitizedError } from '../lib/httpSecurity.mjs';

export default async function handler(req, res) {
  applyApiHeaders(res, 'public, max-age=0, s-maxage=30, stale-while-revalidate=60');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method Not Allowed. Use GET /api/wallet?address=<pubkey|demo>' }));
    return;
  }

  if (checkRateLimit(req, 'wallet', 30)) {
    res.statusCode = 429;
    res.setHeader('Retry-After', '60');
    res.end(JSON.stringify({ error: 'Rate limit exceeded. Please wait a moment.' }));
    return;
  }

  try {
    const url = parseRequestUrl(req);
    const address = (url.searchParams.get('address') || url.searchParams.get('wallet') || '').trim();
    const report = await runKamiWalletPnl(address);
    res.statusCode = 200;
    res.end(JSON.stringify(report));
  } catch (err) {
    sendSanitizedError(res, err, 'CoinGecko Wallet PnL service temporarily unavailable');
  }
}
