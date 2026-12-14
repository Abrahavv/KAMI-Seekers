import http from 'node:http';
import healthHandler from './api/health.js';
import auditHandler from './api/audit.js';
import presetsHandler from './api/presets.js';
import attestHandler from './api/attest.js';
import walletHandler from './api/wallet.js';
import { applyApiHeaders, parseRequestUrl, sendSanitizedError } from './lib/httpSecurity.mjs';

const PORT = Number(process.env.PORT || 3000);

export function createKamiServer() {
  return http.createServer(async (req, res) => {
    applyApiHeaders(res, 'no-store');

    let url;
    try {
      url = parseRequestUrl(req);
    } catch (err) {
      sendSanitizedError(res, err, 'Bad Request');
      return;
    }

    const p = url.pathname;
    try {
      if (p === '/' || p === '/api/health' || p === '/api/health.js') {
        await healthHandler(req, res);
        return;
      }
      if (p === '/api/audit' || p === '/api/audit.js') {
        await auditHandler(req, res);
        return;
      }
      if (p === '/api/presets' || p === '/api/presets.js') {
        await presetsHandler(req, res);
        return;
      }
      if (p === '/api/attest' || p === '/api/attest.js') {
        await attestHandler(req, res);
        return;
      }
      if (p === '/api/wallet' || p === '/api/wallet.js') {
        await walletHandler(req, res);
        return;
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'Endpoint not found' }));
    } catch {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: 'Internal Server Error' }));
      }
    }
  });
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('server.mjs')) {
  const server = createKamiServer();
  server.listen(PORT, () => {
    console.log(`KAMI Proxy API running at http://localhost:${PORT}`);
  });
}
