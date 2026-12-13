// Rate limiting — shared store when configured, in-memory fallback otherwise.
//
// Budgets (per IP), unchanged from the security hardening:
//   login          5 attempts / 15 min   (/api/auth/login)
//   login/2fa      5 attempts / 15 min   (/api/auth/login/2fa)
//   signup         5 attempts / 15 min
//   bookings+pay   30 requests / min     (/api/bookings, /api/payments)
//   admin          60 requests / min     (/api/admin/*)
//
// Why a shared store: on Vercel each serverless instance keeps its own
// in-memory counters, so a brute-force spread across instances never hits
// 429. With UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN set, counters
// live in one Upstash Redis (free tier, REST API — no TCP connection, works
// in serverless). Without them, behaviour is exactly the old in-memory one.

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL || '';
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || '';
const sharedStoreEnabled = Boolean(UPSTASH_URL && UPSTASH_TOKEN);

// One HTTP round-trip per check: INCR the counter, set expiry only if the
// key has none (NX), read remaining TTL for the Retry-After header.
async function sharedHit(key, windowMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 500);
  try {
    const res = await fetch(`${UPSTASH_URL.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${UPSTASH_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', key],
        ['PEXPIRE', key, String(windowMs), 'NX'],
        ['PTTL', key],
      ]),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    // Upstash /pipeline returns a bare JSON array: [{"result":1},...]
    const results = Array.isArray(data) ? data : data && data.result;
    if (!Array.isArray(results) || results.length < 3) return null;
    const count = Number(results[0] && results[0].result);
    const ttlMs = Number(results[2] && results[2].result);
    if (!Number.isFinite(count)) return null;
    return { count, retryAfterSec: Math.max(1, Math.ceil((Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : windowMs) / 1000)) };
  } catch {
    return null; // network/timeout — caller fails open
  } finally {
    clearTimeout(timer);
  }
}

function createRateLimiter({ windowMs, max, message, scope }) {
  const hits = new Map(); // in-memory fallback: ip -> { count, resetTime }
  return (req, res, next) => {
    const ip = req.ip || (req.connection && req.connection.remoteAddress) || 'unknown';
    if (sharedStoreEnabled) {
      const key = `paksafar:rl:${scope}:${ip}`;
      sharedHit(key, windowMs).then((hit) => {
        if (!hit) return next(); // store unreachable — fail open, do not block login
        if (hit.count > max) {
          res.set('Retry-After', String(hit.retryAfterSec));
          return res.status(429).json({ ok: false, error: message || `Too many requests — please try again in ${hit.retryAfterSec} seconds.` });
        }
        next();
      }).catch(() => next());
      return;
    }
    const now = Date.now();
    let entry = hits.get(ip);
    if (!entry || now > entry.resetTime) {
      entry = { count: 0, resetTime: now + windowMs };
      hits.set(ip, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetTime - now) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ ok: false, error: message || `Too many requests — please try again in ${retryAfter} seconds.` });
    }
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (now > v.resetTime) hits.delete(k);
    }
    next();
  };
}

const authLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, max: 5, scope: 'login',
  message: 'Too many login attempts — please try again in 15 minutes.',
});
const auth2faLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, max: 5, scope: 'login2fa',
  message: 'Too many verification attempts — please try again in 15 minutes.',
});
const authSignupLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, max: 5, scope: 'signup',
  message: 'Too many signup attempts — please try again in 15 minutes.',
});
const bookingLimiter = createRateLimiter({
  windowMs: 60 * 1000, max: 30, scope: 'booking',
  message: 'Too many booking requests — please slow down and try again shortly.',
});
const adminLimiter = createRateLimiter({
  windowMs: 60 * 1000, max: 60, scope: 'admin',
  message: 'Too many admin requests — please slow down and try again shortly.',
});

module.exports = { createRateLimiter, authLoginLimiter, auth2faLimiter, authSignupLimiter, bookingLimiter, adminLimiter };
