const MAX_TRACKED_IPS = 2000;
const buckets = new Map();

function pruneBuckets(now, windowMs) {
  for (const [k, v] of buckets) {
    if (now - v.start >= windowMs) {
      buckets.delete(k);
    }
  }
  // If still above capacity, evict lowest-traffic non-blocked entries first so active abusers remain pinned
  while (buckets.size > MAX_TRACKED_IPS) {
    let victimKey = null;
    for (const [k, v] of buckets) {
      if (!v.blocked) {
        victimKey = k;
        break;
      }
    }
    const keyToDelete = victimKey ?? buckets.keys().next().value;
    if (keyToDelete === undefined) break;
    buckets.delete(keyToDelete);
  }
}

export function checkRateLimit(req, keyPrefix = 'api', maxPerMin = 60, windowMs = 60_000) {
  const trustProxy = Boolean(process.env.VERCEL);
  const fwd = trustProxy
    ? String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim()
    : '';
  const ip = fwd || req.socket?.remoteAddress || '127.0.0.1';
  const key = `${keyPrefix}:${ip}`;
  const now = Date.now();

  const rec = buckets.get(key);
  if (!rec || now - rec.start >= windowMs) {
    if (buckets.has(key)) buckets.delete(key);
    buckets.set(key, { start: now, count: 1, blocked: false });
    if (buckets.size > MAX_TRACKED_IPS) {
      pruneBuckets(now, windowMs);
    }
    return false;
  }

  rec.count += 1;
  if (rec.count > maxPerMin) {
    rec.blocked = true;
  }
  buckets.delete(key);
  buckets.set(key, rec);
  return rec.blocked;
}
