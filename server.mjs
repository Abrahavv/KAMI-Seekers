import { createKamiServer } from './lib/appServer.mjs';

const PORT = Number(process.env.PORT || 3000);
const server = createKamiServer();

server.listen(PORT, () => {
  console.log(`KAMI Proxy API running at http://localhost:${PORT}`);
});
