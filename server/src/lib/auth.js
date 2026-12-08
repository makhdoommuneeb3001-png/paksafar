// JWT + bcrypt auth helpers. Users live in the data layer (Supabase users
// table when configured, seeded in-memory store otherwise).
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

// JWT_SECRET is env-only — there is NO hardcoded fallback. In production the
// server refuses to start without it (fail closed). In dev/test a random
// ephemeral secret is generated per process, so sessions never survive a
// restart and no fixed secret is ever baked into the code.
const JWT_SECRET = (() => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('[auth] JWT_SECRET is not set — refusing to start in production. Set JWT_SECRET in the environment.');
  }
  const ephemeral = crypto.randomBytes(32).toString('hex');
  console.warn('[auth] WARNING: JWT_SECRET is not set — using a random ephemeral secret for this process only. Sessions will not survive a restart. Set JWT_SECRET in production.');
  return ephemeral;
})();

// bcrypt cost for NEW hashes (12). checkPassword still accepts older
// cost-10 hashes — bcrypt.compare reads the cost from the hash itself.
const BCRYPT_COST = 12;

function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email, role: user.role, name: user.name, purpose: 'session' }, JWT_SECRET, { expiresIn: '7d' });
}
function verifyToken(token) {
  const payload = jwt.verify(token, JWT_SECRET);
  // A 2FA temp token is NOT a session: it must never pass authRequired.
  if (payload.purpose === '2fa') throw new Error('Not a session token.');
  return payload;
}
// Short-lived token for the second step of admin 2FA login (5 minutes).
// It proves the password step passed; it grants no API access on its own.
function sign2faToken(user) {
  return jwt.sign({ id: user.id, email: user.email, purpose: '2fa' }, JWT_SECRET, { expiresIn: '5m' });
}
function verify2faToken(token) {
  const payload = jwt.verify(token, JWT_SECRET);
  if (payload.purpose !== '2fa') throw new Error('Not a 2FA token.');
  return payload;
}
async function hashPassword(pw) { return bcrypt.hash(pw, BCRYPT_COST); }
async function checkPassword(pw, hash) { return bcrypt.compare(pw, hash); }

// Password policy (signup + change-password): min 8 chars, at least one
// letter and one number. Returns an error string, or null when the password
// passes.
function passwordPolicyError(pw) {
  if (typeof pw !== 'string' || pw.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Za-z]/.test(pw)) return 'Password must contain at least one letter.';
  if (!/[0-9]/.test(pw)) return 'Password must contain at least one number.';
  return null;
}

// ---- httpOnly session cookie (the client never touches the token itself) ----
const AUTH_COOKIE = 'paksafar_token';
function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'Lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days, matches the JWT expiry
  });
}
function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'Lax', path: '/' });
}
// Cookie first; the Bearer header stays as a fallback during the transition
// from localStorage tokens to cookies.
function readAuthToken(req) {
  if (req.cookies && req.cookies[AUTH_COOKIE]) return req.cookies[AUTH_COOKIE];
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) return h.slice(7);
  return null;
}

function authRequired(req, res, next) {
  const token = readAuthToken(req);
  if (!token) return res.status(401).json({ error: 'Please log in first.' });
  try { req.user = verifyToken(token); next(); }
  catch { return res.status(401).json({ error: 'Session expired — please log in again.' }); }
}
async function adminRequired(req, res, next) {
  authRequired(req, res, async () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only.' });
    // Forced password change: a seeded admin (or any admin with the flag)
    // cannot use ANY admin route until the password is changed. The role
    // above comes from the verified JWT; the flag comes from the user row.
    try {
      const { db } = require('./store');
      const u = await db.users.get(req.user.id);
      if (u && u.must_change_password) return res.status(403).json({ error: 'Please change your password first.' });
    } catch (e) { /* store lookup failed — do not block admin routes on a store error */ }
    next();
  });
}

module.exports = {
  signToken, verifyToken, sign2faToken, verify2faToken,
  hashPassword, checkPassword, passwordPolicyError, BCRYPT_COST,
  setAuthCookie, clearAuthCookie, authRequired, adminRequired, AUTH_COOKIE,
};
