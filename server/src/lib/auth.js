// JWT + bcrypt auth helpers. Users live in the data layer (Supabase users
// table when configured, seeded in-memory store otherwise).
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me-in-production';

function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
}
function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}
async function hashPassword(pw) { return bcrypt.hash(pw, 10); }
async function checkPassword(pw, hash) { return bcrypt.compare(pw, hash); }

function authRequired(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please log in first.' });
  try { req.user = verifyToken(token); next(); }
  catch { return res.status(401).json({ error: 'Session expired — please log in again.' }); }
}
// Parses the token when present, never blocks when absent (guest checkout).
// Without this, bookings made while logged in were not linked to the user.
function optionalAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (token) { try { req.user = verifyToken(token); } catch { /* ignore bad token for guests */ } }
  next();
}
function adminRequired(req, res, next) {
  authRequired(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only.' });
    next();
  });
}

module.exports = { signToken, verifyToken, hashPassword, checkPassword, authRequired, optionalAuth, adminRequired };
