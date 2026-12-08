// CSRF protection — double-submit cookie pattern (agreed interface).
//
//   GET  /api/auth/csrf  -> sets a NON-httpOnly cookie `paksafar_csrf` and
//                           returns { ok: true, csrfToken }.
//   Client sends the token back as the `x-csrf-token` header on every
//   POST / PUT / PATCH / DELETE (see client/src/lib/api.js).
//   csrfProtection validates header === cookie value for state-changing
//   requests, skipping GET / HEAD / OPTIONS and the /api/auth/csrf endpoint
//   itself.
//
// WIRING (Agent A owns the top-level middleware wiring in server/index.js):
//   const { csrfProtection } = require('./src/lib/csrf');
//   app.use(csrfProtection);   // AFTER express.json(), BEFORE the routes.
// The GET /api/auth/csrf route handler itself lives in server/index.js
// (auth section) and calls getCsrfToken below.
//
// NOTE: auth here is a Bearer JWT (not a cookie), so CSRF is defence in
// depth. No cookie-parser dependency: the cookie is parsed by hand.
const crypto = require('crypto');

const CSRF_COOKIE = 'paksafar_csrf';
const CSRF_HEADER = 'x-csrf-token';

function parseCookies(req) {
  const out = {};
  const header = req.headers && req.headers.cookie;
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    const name = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (name) out[name] = decodeURIComponent(value);
  }
  return out;
}

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

// GET /api/auth/csrf handler: issue (or rotate) the token.
function getCsrfToken(req, res) {
  const token = newToken();
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false, // the client JS must read it to send the header
    sameSite: 'lax',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
    secure: process.env.NODE_ENV === 'production',
  });
  res.json({ ok: true, csrfToken: token });
}

function tokensMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (!a || !b) return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// Middleware: enforce the double-submit check on state-changing requests.
function csrfProtection(req, res, next) {
  const method = (req.method || '').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();
  if (req.path === '/api/auth/csrf') return next();
  const header = req.headers[CSRF_HEADER];
  const cookie = parseCookies(req)[CSRF_COOKIE];
  if (!tokensMatch(header, cookie)) {
    return res.status(403).json({ ok: false, error: 'CSRF token missing or invalid. Please refresh and try again.' });
  }
  next();
}

module.exports = { CSRF_COOKIE, CSRF_HEADER, getCsrfToken, csrfProtection, parseCookies };
