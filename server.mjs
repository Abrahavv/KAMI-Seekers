import http from 'node:http';
import auditHandler from './api/audit.js';
import presetsHandler from './api/presets.js';

const PORT = Number(process.env.PORT || 3000);

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  } catch {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Bad Request' }));
    return;
  }

  const p = url.pathname;
  try {
    if (p === '/api/audit' || p === '/api/audit.js') {
      await auditHandler(req, res);
      return;
    }
    if (p === '/api/presets' || p === '/api/presets.js') {
      await presetsHandler(req, res);
      return;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({
      service: 'KAMI Proxy API',
      status: 'ok',
      endpoints: ['/api/audit?q=gold&amount=100', '/api/presets'],
      attribution: 'Data powered by CoinGecko API'
    }));
  } catch {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Internal Server Error' }));
    }
  }
});

server.listen(PORT, () => {
  console.log(`KAMI Proxy API running at http://localhost:${PORT}`);
});
