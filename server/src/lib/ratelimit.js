// In-memory per-IP rate limiting.
//
// One counter map per server instance: on Vercel each function instance
// keeps its own counters (good enough for abuse control, not a global
// quota). 429 responses carry a Retry-After header in seconds.
//
// Budgets (per IP):
//   login          5 attempts / 15 min   (shared by /api/auth/login)
//   login/2fa      5 attempts / 15 min   (its own budget — the 6-digit code
//                                          is a different credential from
//                                          the password, and a 2FA login
//                                          must not be blocked by the
//                                          password-step budget)
//   signup         5 attempts / 15 min
//   bookings+pay   30 requests / min     (/api/bookings, /api/payments)
//   admin          60 requests / min     (/api/admin/*)
function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map(); // ip -> { count, resetTime }
  return (req, res, next) => {
    const key = req.ip || (req.connection && req.connection.remoteAddress) || 'unknown';
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || now > entry.resetTime) {
      entry = { count: 0, resetTime: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetTime - now) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ ok: false, error: message || `Too many requests — please try again in ${retryAfter} seconds.` });
    }
    // Opportunistic cleanup so the map cannot grow without bound.
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (now > v.resetTime) hits.delete(k);
    }
    next();
  };
}

const authLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, max: 5,
  message: 'Too many login attempts — please try again in 15 minutes.',
});
const auth2faLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, max: 5,
  message: 'Too many verification attempts — please try again in 15 minutes.',
});
const authSignupLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, max: 5,
  message: 'Too many signup attempts — please try again in 15 minutes.',
});
const bookingLimiter = createRateLimiter({
  windowMs: 60 * 1000, max: 30,
  message: 'Too many booking requests — please slow down and try again shortly.',
});
const adminLimiter = createRateLimiter({
  windowMs: 60 * 1000, max: 60,
  message: 'Too many admin requests — please slow down and try again shortly.',
});

module.exports = { createRateLimiter, authLoginLimiter, auth2faLimiter, authSignupLimiter, bookingLimiter, adminLimiter };
