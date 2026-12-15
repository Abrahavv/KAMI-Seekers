export const MAX_JSON_BODY_BYTES = 16 * 1024; // 16 KB strict payload cap

export function applyApiHeaders(res, cacheControl = 'no-store') {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', cacheControl);
}

export function sanitizeHttpsImageUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512 || trimmed.includes('missing')) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function parseRequestUrl(req) {
  const raw = String(req.url || '/');
  const rawPath = raw.split('?')[0];
  let decodedPath = rawPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    const err = new Error('Malformed URL encoding');
    err.statusCode = 400;
    throw err;
  }
  if (
    raw.includes('\0') ||
    decodedPath.includes('\0') ||
    decodedPath.includes('\\') ||
    /(^|\/)\.\.(\/|$)/.test(decodedPath) ||
    /(^|[\\/])(%2e|\.)(%2e|\.)([\\/]|$)/i.test(rawPath)
  ) {
    const err = new Error('Forbidden path');
    err.statusCode = 403;
    throw err;
  }
  try {
    return new URL(raw, `http://${req.headers?.host || 'localhost'}`);
  } catch {
    const err = new Error('Malformed request URL');
    err.statusCode = 400;
    throw err;
  }
}

export async function readBoundedJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    const serialized = JSON.stringify(req.body);
    if (Buffer.byteLength(serialized, 'utf8') > MAX_JSON_BODY_BYTES) {
      const err = new Error('Payload Too Large (max 16 KB)');
      err.statusCode = 413;
      throw err;
    }
    return req.body;
  }

  return new Promise((resolve, reject) => {
    let totalBytes = 0;
    const chunks = [];
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      totalBytes += buf.length;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        aborted = true;
        req.pause?.();
        const err = new Error('Payload Too Large (max 16 KB)');
        err.statusCode = 413;
        reject(err);
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (aborted) return;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          const err = new Error('Expected a JSON object body');
          err.statusCode = 400;
          reject(err);
          return;
        }
        resolve(parsed);
      } catch {
        const err = new Error('Malformed JSON body');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', () => {
      if (aborted) return;
      const err = new Error('Failed to read request body');
      err.statusCode = 400;
      reject(err);
    });
  });
}

export function sendSanitizedError(res, err, fallback5xxMessage = 'Upstream market data unavailable') {
  const code = Number(err?.statusCode);
  const safeClientCode = [400, 403, 404, 405, 413, 429].includes(code) ? code : 502;
  res.statusCode = safeClientCode;
  const message = safeClientCode < 500
    ? String(err?.message || 'Invalid request').slice(0, 180)
    : fallback5xxMessage;
  res.end(JSON.stringify({ error: message }));
}
