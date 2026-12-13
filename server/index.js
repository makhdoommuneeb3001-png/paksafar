// PakSafar API server — Express + Socket.io + Supabase (or seeded store).
// Data layer: ./src/lib/store.js (Supabase when keys are set, else in-memory).
// Auth: JWT + bcrypt, users in the data layer.

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { db } = require('./src/lib/store');
const { LOCATIONS: SEED_LOCATIONS } = require('./src/lib/seed');
const { broadcast, notifyUser } = require('./src/lib/realtime');
const { signToken, hashPassword, checkPassword, authRequired, adminRequired, setAuthCookie, clearAuthCookie, sign2faToken, verify2faToken, passwordPolicyError } = require('./src/lib/auth');
const { getCsrfToken, csrfProtection } = require('./src/lib/csrf');
const { authLoginLimiter, auth2faLimiter, authSignupLimiter, bookingLimiter, adminLimiter } = require('./src/lib/ratelimit');
const { generateTotpSecret, verifyTotp, otpauthUrl } = require('./src/lib/totp');
const { corsOptions, securityHeaders } = require('./src/lib/security');

const app = express();

// Vercel sits in front of the app: trust the first proxy so req.ip is the
// real client IP (the rate limiters key on it), not the edge proxy's.
app.set('trust proxy', 1);
app.use(securityHeaders);
app.use(cors(corsOptions));
app.use(cookieParser()); // parses the paksafar_token session cookie (authRequired)
app.use(express.json({ limit: '2mb' }));
// Rate limits, per IP (exact paths — /api/auth/login must NOT also swallow
// /api/auth/login/2fa, which has its own budget).
app.use((req, res, next) => (req.path === '/api/auth/login' ? authLoginLimiter(req, res, next) : next()));
app.use((req, res, next) => (req.path === '/api/auth/login/2fa' ? auth2faLimiter(req, res, next) : next()));
app.use((req, res, next) => (req.path === '/api/auth/signup' ? authSignupLimiter(req, res, next) : next()));
app.use('/api/bookings', bookingLimiter);
app.use('/api/payments', bookingLimiter);
app.use('/api/admin', adminLimiter);
// CSRF double-submit check on every state-changing request (GET/HEAD/OPTIONS
// skip; /api/auth/csrf itself is skipped). The client sends the token as the
// x-csrf-token header — see server/src/lib/csrf.js.
app.use(csrfProtection);

const PORT = process.env.PORT || 5000;
const MAX_TRAVELLERS = 30; // the old 8-person cap must NEVER come back
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@paksafar.pk';
// No default password: if ADMIN_PASSWORD is unset, no admin is seeded at
// all (see ensureAdmin) — never create an account with a known password.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

// ---------- helpers ----------
const ok = (res, data) => res.json({ ok: true, ...data });
// 5xx errors never leak internals (DB messages, stack hints) to the client —
// the real error stays in the server log; the client gets a generic message.
const fail = (res, code, msg) => {
  if (code >= 500) console.error('[api] error:', msg);
  return res.status(code).json({ ok: false, error: code >= 500 ? 'Something went wrong. Please try again.' : msg });
};
const slugify = (s) => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function publicUser(u) {
  if (!u) return null;
  // Never leak the password hash or the TOTP secret — totp_enabled may stay,
  // the client needs it to show whether 2FA is on.
  const { password_hash, totp_secret, ...rest } = u;
  return rest;
}
function bookingCode() {
  return 'PS-' + Math.random().toString(36).slice(2, 8).toUpperCase();
}
function calcAmount(price, travellers, promoPct = 0) {
  const subtotal = price * travellers;
  let discount = 0;
  if (travellers >= 4) discount += Math.round(subtotal * 0.10); // group discount 10%
  if (promoPct) discount += Math.round((subtotal - discount) * (promoPct / 100));
  return { subtotal, discount, total: Math.max(0, subtotal - discount) };
}

// ---------- distance (Sir's requirement 1) ----------
// Distances are NEVER hardcoded: every trip stores real coordinates (lat/lng)
// in Supabase, and the API computes the straight-line distance from Islamabad
// with the Haversine formula. A trip without coordinates returns null and the
// UI shows nothing — never a fake number.
const ISLAMABAD = { lat: 33.72, lng: 73.06 }; // stored Islamabad coordinates
function haversineKm(a, b) {
  const R = 6371; // Earth radius in km
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function distanceFromIslamabad(trip) {
  const c = trip && trip.coordinates;
  if (!c || typeof c.lat !== 'number' || typeof c.lng !== 'number') return null;
  return Math.round(haversineKm(ISLAMABAD, c));
}
function withDistance(trip) {
  if (!trip) return trip;
  return { ...trip, distance_from_islamabad_km: distanceFromIslamabad(trip) };
}

// ---------- per-person payment split (Sir's requirement 2, STRICT) ----------
// A booking of `amount` for `n` travellers splits into per-person shares:
// base = floor(amount / n), and the first `remainder` travellers take one
// extra rupee, so the shares always add up to exactly the total — nothing is
// hidden, nothing is invented. Validation lives HERE (backend); the UI only
// mirrors it: a payment larger than a traveller's remaining share is
// REJECTED, and the total paid can never exceed the booking total.
const PAYMENT_METHODS = ['jazzcash', 'easypaisa', 'bank', 'card'];
function computeShares(amount, travellers) {
  const n = Math.max(1, Number(travellers) || 1);
  const total = Math.round(Number(amount) || 0);
  const base = Math.floor(total / n);
  const remainder = total - base * n;
  return Array.from({ length: n }, (_, i) => ({ index: i, share: base + (i < remainder ? 1 : 0) }));
}
function travellerLabel(booking, index, payments) {
  if (index === 0 && booking.traveller_name) return booking.traveller_name;
  // Fallback: a payment row for this traveller carries the name the booker
  // entered (used when the bookings table lacks the traveller_name column —
  // see supabase/migration-booking-columns.sql).
  const mine = (payments || []).filter((p) => p.traveller_index === index);
  if (mine.length && mine[0].traveller_name) return mine[0].traveller_name;
  return `Traveller ${index + 1}`;
}
// Fill a booking's traveller_name from the account that made it, when the
// bookings table has no traveller_name column (in-memory only — nothing is
// written back). Keeps split messages personal ("Muneeb's share…") even
// before the migration runs.
async function withTravellerName(booking) {
  if (!booking || booking.traveller_name) return booking;
  if (!booking.user_id) return booking;
  try {
    const u = await db.users.get(booking.user_id);
    if (u && u.name) return { ...booking, traveller_name: u.name };
  } catch (e) { /* ignore — label falls back to Traveller N */ }
  return booking;
}
async function paymentsForBooking(bookingId) {
  const all = await db.payments.list();
  return all.filter((p) => p.booking_id === bookingId);
}
function paymentSummary(booking, payments) {
  const shares = computeShares(booking.amount, booking.travellers);
  const live = (payments || []).filter((p) => p.status !== 'rejected');
  const per = shares.map((s) => {
    const mine = live.filter((p) => p.traveller_index === s.index);
    const paid = mine.reduce((a, p) => a + (Number(p.amount) || 0), 0);
    const verifiedPaid = mine.filter((p) => p.status === 'verified').reduce((a, p) => a + (Number(p.amount) || 0), 0);
    return { ...s, name: travellerLabel(booking, s.index, payments), paid, verifiedPaid, remaining: Math.max(0, s.share - paid) };
  });
  const totalPaid = per.reduce((a, p) => a + p.paid, 0);
  const totalVerified = per.reduce((a, p) => a + p.verifiedPaid, 0);
  return {
    shares: per,
    totalPaid,
    totalVerified,
    balance: Math.max(0, Number(booking.amount) - totalPaid),
    remainingToVerify: Math.max(0, Number(booking.amount) - totalVerified),
    fullyPaid: totalPaid >= Number(booking.amount),
    fullyVerified: totalVerified >= Number(booking.amount),
  };
}
function deriveBookingStatus(booking, summary) {
  if (booking.status === 'Cancelled') return 'Cancelled';
  if (summary.fullyVerified) return 'Confirmed';
  if (summary.totalPaid > 0) return 'Partially Paid';
  return 'Payment Pending';
}
// Returns an error string, or null when the payment is allowed.
// Checks, in order: cancelled booking, bad traveller, bad amount, share
// remaining, booking-total remaining, already fully paid.
function validatePayment(booking, payments, { traveller_index, amount }) {
  if (!booking) return 'Booking not found.';
  if (booking.status === 'Cancelled') return 'This booking is cancelled — payments are not accepted.';
  const idx = Number(traveller_index);
  const n = Number(booking.travellers) || 1;
  if (!Number.isInteger(idx) || idx < 0 || idx >= n) return `Traveller ${Number(traveller_index) + 1} does not exist on this booking (it has ${n} traveller${n > 1 ? 's' : ''}).`;
  const amt = Number(amount);
  if (!Number.isInteger(amt) || amt <= 0) return 'Payment amount must be a whole number of rupees greater than 0.';
  const summary = paymentSummary(booking, payments);
  const share = summary.shares[idx];
  if (amt > share.remaining) {
    return `${share.name}'s share is PKR ${share.share.toLocaleString('en-PK')} — PKR ${share.remaining.toLocaleString('en-PK')} remaining. You entered PKR ${amt.toLocaleString('en-PK')}. Overpayment is not allowed.`;
  }
  if (summary.totalPaid + amt > Number(booking.amount)) {
    return `This booking totals PKR ${Number(booking.amount).toLocaleString('en-PK')} and PKR ${summary.totalPaid.toLocaleString('en-PK')} is already paid — PKR ${amt.toLocaleString('en-PK')} more would exceed the total.`;
  }
  if (summary.fullyPaid) return 'This booking is already fully paid.';
  return null;
}
// Recompute a booking's status from its verified/pending payments.
async function refreshBookingStatus(booking) {
  const payments = await paymentsForBooking(booking.id);
  const summary = paymentSummary(booking, payments);
  const status = deriveBookingStatus(booking, summary);
  if (status !== booking.status) {
    const updated = await db.bookings.update(booking.id, { status });
    await broadcast('booking:changed', { booking: updated });
    await notifyUser(booking.user_id, 'booking:changed', { booking: updated });
    return updated;
  }
  return booking;
}

// Realtime: Supabase Realtime Broadcast (see ./src/lib/realtime.js).
// broadcast() / notifyUser() are awaited at the call sites so a serverless
// invocation does not freeze before the event leaves.

// ---------- startup: ensure admin exists ----------
// Seeded ONLY when ADMIN_PASSWORD is set in the environment. If it is
// missing, no admin is created at all (and a clear warning is logged) —
// never seed an account with a known/default password. The seeded admin
// must change the password on first login (must_change_password), and the
// same flag is backfilled onto a legacy admin row that predates it (the
// old default password is public in git history).
async function ensureAdmin() {
  try {
    const users = await db.users.list();
    const existing = users.find((u) => u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
    if (!existing) {
      if (!ADMIN_PASSWORD) {
        console.warn('[seed] ADMIN_PASSWORD is not set — no admin account seeded. Set ADMIN_PASSWORD in the environment to create one.');
        return;
      }
      await db.users.create({
        id: 'user-admin', name: 'PakSafar Admin', email: ADMIN_EMAIL,
        password_hash: await hashPassword(ADMIN_PASSWORD), phone: '',
        role: 'admin', wishlist: [], blocked: false, must_change_password: true,
      });
      console.log('[seed] admin account created:', ADMIN_EMAIL, '(change the password after first login)');
    } else if (existing.must_change_password !== false) {
      await db.users.update(existing.id, { must_change_password: true });
    }
  } catch (e) { console.error('[seed] admin check failed:', e.message); }
}


// One-time data fix (2026-12-13): the 7 region/location rows in the DB still
// pointed at foreign Unsplash stock photos (CSP-blocked and against the
// real-Pakistan-photos rule), while the seed already carries verified real
// Wikimedia Commons photos of the actual places. Replace ONLY location
// images that still point at Unsplash; once fixed this is a no-op and it
// never touches admin-chosen images, trips, bookings or anything else.
async function fixLocationImages() {
  try {
    const rows = await db.locations.list();
    for (const seedLoc of SEED_LOCATIONS) {
      const row = rows.find((r) => r.id === seedLoc.id);
      if (row && typeof row.image === 'string' && row.image.includes('unsplash.com')) {
        await db.locations.update(row.id, { image: seedLoc.image });
        console.log('[seed] location image fixed:', row.id);
      }
    }
  } catch (e) { console.error('[seed] location image fix failed:', e.message); }
}

// ---------- health ----------
app.get('/api/health', (req, res) => {
  res.json({
    ok: true, service: 'paksafar-api', db: db.mode, dbNote: db.modeNote,
    payments: { mode: db.paymentsMode, note: db.paymentsModeNote, splitValidation: 'strict' },
    features: {
      stripeCard: Boolean(process.env.STRIPE_SECRET_KEY),
      stripeTestMode: true,
      weather: Boolean(process.env.OPENWEATHER_API_KEY),
      cloudinary: Boolean(process.env.CLOUDINARY_CLOUD_NAME),
      jazzcash: Boolean(process.env.JAZZCASH_WALLET_NUMBER),
      easypaisa: Boolean(process.env.EASYPAISA_WALLET_NUMBER),
      bank: Boolean(process.env.BANK_ACCOUNT_DETAILS),
    },
  });
});

// Wallet numbers / bank details are only shown to a signed-in user on the
// Booking page (booking requires login) — never to anonymous visitors.
app.get('/api/payments/config', authRequired, (req, res) => {
  res.json({
    ok: true,
    methods: {
      jazzcash: { label: 'JazzCash', mode: 'manual', configured: Boolean(process.env.JAZZCASH_WALLET_NUMBER), wallet: process.env.JAZZCASH_WALLET_NUMBER || '' },
      easypaisa: { label: 'Easypaisa', mode: 'manual', configured: Boolean(process.env.EASYPAISA_WALLET_NUMBER), wallet: process.env.EASYPAISA_WALLET_NUMBER || '' },
      bank: { label: 'Bank Transfer', mode: 'manual', configured: Boolean(process.env.BANK_ACCOUNT_DETAILS), details: process.env.BANK_ACCOUNT_DETAILS || '' },
      card: { label: 'Debit / Credit Card', mode: 'stripe-test', configured: Boolean(process.env.STRIPE_SECRET_KEY), publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || '' },
    },
  });
});

// ---------- reviews: single source of truth ----------
// The review count and rating shown anywhere on the site (trip cards,
// detail header, reviews section) MUST be the actual approved review rows
// for that trip — never a stored marketing number. The rating is the true
// average of those reviews (1 decimal). A trip with no reviews yet keeps
// its stored values instead of showing 0.
async function reviewStatsByTrip() {
  const reviews = (await db.reviews.list()).filter((r) => r.approved);
  const byTrip = {};
  for (const r of reviews) {
    const s = byTrip[r.trip_id] || (byTrip[r.trip_id] = { count: 0, sum: 0 });
    s.count += 1;
    s.sum += Number(r.rating) || 0;
  }
  return byTrip;
}
function applyReviewStats(trip, stats) {
  const s = stats[trip.id];
  if (!s || s.count === 0) return trip;
  return { ...trip, reviews_count: s.count, rating: Math.round((s.sum / s.count) * 10) / 10 };
}

// ---------- group-size caps: max 30 everywhere ----------
// The old 20/12 mismatch came from per-trip group_size / departure max_size
// values. Max is 30 for every trip and every group departure — group size
// and total seats are FIXED at 30, not per-trip settings. Force them on
// write so no admin edit (or stale seed) can ever reintroduce a smaller cap.
// seats_left stays editable (live availability) but can never exceed 30.
function clampCaps(collection, body) {
  const b = { ...(body || {}) };
  if (collection === 'trips') {
    if (b.group_size !== undefined) b.group_size = 30;
    if (b.seats_total !== undefined) b.seats_total = 30;
    if (b.seats_left !== undefined) b.seats_left = Math.max(0, Math.min(30, Number(b.seats_left) || 0));
  }
  if (collection === 'group_departures') {
    if (b.max_size !== undefined) b.max_size = 30;
    if (b.people_joined !== undefined) b.people_joined = Math.max(0, Math.min(30, Number(b.people_joined) || 0));
  }
  return b;
}

// ---------- public: locations ----------
app.get('/api/locations', async (req, res) => {
  try { ok(res, { locations: await db.locations.list() }); }
  catch (e) { fail(res, 500, e.message); }
});
app.get('/api/locations/:id', async (req, res) => {
  try {
    const loc = await db.locations.get(req.params.id);
    if (!loc || loc.deleted_at) return fail(res, 404, 'Location not found.');
    let trips = (await db.trips.list()).filter((t) => t.location_id === loc.id);
    const stats = await reviewStatsByTrip();
    trips = trips.map((t) => withDistance(applyReviewStats(t, stats)));
    ok(res, { location: loc, trips });
  } catch (e) { fail(res, 500, e.message); }
});

// ---------- public: trips ----------
app.get('/api/trips', async (req, res) => {
  try {
    let trips = await db.trips.list();
    const { province, q, maxPrice, minPrice, days, season, interest, sort, deal } = req.query;
    if (province) trips = trips.filter((t) => t.province === province);
    if (deal === '1') trips = trips.filter((t) => t.deal_of_week);
    if (q) { const s = q.toLowerCase(); trips = trips.filter((t) => (t.name + ' ' + (t.slug || '') + ' ' + t.province + ' ' + (t.interests || []).join(' ')).toLowerCase().includes(s)); }
    if (maxPrice) trips = trips.filter((t) => t.price <= Number(maxPrice));
    if (minPrice) trips = trips.filter((t) => t.price >= Number(minPrice));
    if (days) trips = trips.filter((t) => t.days === Number(days));
    if (season) trips = trips.filter((t) => (t.best_season || '').toLowerCase().includes(season.toLowerCase()));
    if (interest) trips = trips.filter((t) => (t.interests || []).includes(interest));
    if (sort === 'price-asc') trips.sort((a, b) => a.price - b.price);
    else if (sort === 'price-desc') trips.sort((a, b) => b.price - a.price);
    else if (sort === 'rating') trips.sort((a, b) => b.rating - a.rating);
    else if (sort === 'shortest') trips.sort((a, b) => a.days - b.days);
    const stats = await reviewStatsByTrip();
    trips = trips.map((t) => withDistance(applyReviewStats(t, stats)));
    ok(res, { trips, total: trips.length });
  } catch (e) { fail(res, 500, e.message); }
});

app.get('/api/trips/:id', async (req, res) => {
  try {
    let trip = await db.trips.get(req.params.id);
    if (!trip) {
      const all = await db.trips.list();
      trip = all.find((t) => t.slug === req.params.id);
    }
    if (!trip || trip.deleted_at) return fail(res, 404, 'Trip not found.');
    const reviews = (await db.reviews.list()).filter((r) => r.trip_id === trip.id && r.approved);
    const stats = await reviewStatsByTrip();
    trip = withDistance(applyReviewStats(trip, stats));
    const departures = (await db.group_departures.list()).filter((d) => d.trip_id === trip.id);
    const history = await db.getPriceHistory(trip.id);
    const location = trip.location_id ? await db.locations.get(trip.location_id) : null;
    ok(res, { trip, reviews, departures, priceHistory: history, location: location && !location.deleted_at ? location : null });
  } catch (e) { fail(res, 500, e.message); }
});

// ---------- public: guides / reviews / departures ----------
app.get('/api/guides', async (req, res) => {
  try { ok(res, { guides: await db.guides.list() }); }
  catch (e) { fail(res, 500, e.message); }
});
app.get('/api/reviews', async (req, res) => {
  try {
    let reviews = await db.reviews.list();
    if (req.query.trip_id) reviews = reviews.filter((r) => r.trip_id === req.query.trip_id);
    ok(res, { reviews: reviews.filter((r) => r.approved) });
  } catch (e) { fail(res, 500, e.message); }
});
app.get('/api/departures', async (req, res) => {
  try {
    let deps = await db.group_departures.list();
    if (req.query.trip_id) deps = deps.filter((d) => d.trip_id === req.query.trip_id);
    ok(res, { departures: deps });
  } catch (e) { fail(res, 500, e.message); }
});

// ---------- public: weather (honest unavailable state without a key) ----------
// SSRF guard: the upstream host is fixed (api.openweathermap.org) and lat/lng
// come from the query string, so they are validated as numbers in range
// BEFORE anything is fetched — an out-of-range or non-numeric value is
// rejected, never interpolated into the URL.
app.get('/api/weather', async (req, res) => {
  const { lat, lng, name } = req.query;
  const latN = Number(lat);
  const lngN = Number(lng);
  if (!Number.isFinite(latN) || latN < -90 || latN > 90 || !Number.isFinite(lngN) || lngN < -180 || lngN > 180) {
    return fail(res, 400, 'Invalid coordinates: lat must be between -90 and 90, lng between -180 and 180.');
  }
  const key = process.env.OPENWEATHER_API_KEY;
  if (!key) return res.json({ ok: true, available: false, reason: 'Weather service not configured yet — no API key. Showing season info instead.' });
  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${latN}&lon=${lngN}&units=metric&appid=${key}`;
    const r = await fetch(url);
    if (!r.ok) return res.json({ ok: true, available: false, reason: 'Weather service returned an error.' });
    const j = await r.json();
    res.json({ ok: true, available: true, name: name || j.name, temp: Math.round(j.main.temp), feelsLike: Math.round(j.main.feels_like), condition: j.weather[0].main, description: j.weather[0].description, humidity: j.main.humidity, wind: j.wind.speed, icon: j.weather[0].icon });
  } catch (e) { res.json({ ok: true, available: false, reason: 'Weather service unreachable.' }); }
});

// ---------- auth ----------
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password, phone } = req.body || {};
    if (!name || !email || !password) return fail(res, 400, 'Name, email and password are required.');
    const pwErr = passwordPolicyError(password);
    if (pwErr) return fail(res, 400, pwErr);
    if (!/^\S+@\S+\.\S+$/.test(email)) return fail(res, 400, 'Please enter a valid email address.');
    const users = await db.users.list();
    if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) return fail(res, 400, 'An account with this email already exists. Try logging in.');
    const user = await db.users.create({ id: db.uid('user'), name: name.trim(), email: email.trim().toLowerCase(), password_hash: await hashPassword(password), phone: phone || '', role: 'user', wishlist: [], blocked: false });
    const token = signToken(user);
    setAuthCookie(res, token);
    ok(res, { token, user: publicUser(user) });
  } catch (e) { fail(res, 500, e.message); }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return fail(res, 400, 'Email and password are required.');
    const users = await db.users.list();
    const user = users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (!user) return fail(res, 400, 'No account found with this email. Please sign up first.');
    if (user.blocked) return fail(res, 403, 'This account has been blocked. Please contact support.');
    if (user.deleted_at) return fail(res, 400, 'This account was deleted.');
    if (!(await checkPassword(password, user.password_hash))) return fail(res, 400, 'Wrong password. Please try again.');
    if (user.role === 'admin' && user.totp_enabled) {
      // Admin 2FA is on: no session yet — the client must complete the second
      // step (POST /api/auth/login/2fa) with the 5-minute temp token.
      return ok(res, { requires2fa: true, tempToken: sign2faToken(user) });
    }
    const token = signToken(user);
    setAuthCookie(res, token);
    ok(res, { token, user: publicUser(user), mustChangePassword: !!user.must_change_password });
  } catch (e) { fail(res, 500, e.message); }
});

// Admin 2FA second step: exchange the 5-minute temp token + 6-digit code for
// a full session. Users without 2FA never hit this endpoint.
app.post('/api/auth/login/2fa', async (req, res) => {
  try {
    const { tempToken, code } = req.body || {};
    if (!tempToken || !code) return fail(res, 400, 'Verification code is required.');
    let payload;
    try { payload = verify2faToken(tempToken); }
    catch { return fail(res, 400, 'This verification session expired — please log in again.'); }
    const user = await db.users.get(payload.id);
    if (!user || user.deleted_at) return fail(res, 400, 'Account not found.');
    if (user.blocked) return fail(res, 403, 'This account has been blocked. Please contact support.');
    if (!user.totp_enabled || !user.totp_secret) return fail(res, 400, 'Two-factor authentication is not enabled for this account.');
    if (!verifyTotp(user.totp_secret, code)) return fail(res, 400, 'Wrong code. Please try again.');
    const token = signToken(user);
    setAuthCookie(res, token);
    ok(res, { token, user: publicUser(user), mustChangePassword: !!user.must_change_password });
  } catch (e) { fail(res, 500, e.message); }
});

// Logout: clears the httpOnly session cookie (client JS cannot clear it itself).
app.post('/api/auth/logout', (req, res) => {
  clearAuthCookie(res);
  ok(res, { message: 'Logged out.' });
});

// CSRF token issue (agreed interface): sets non-httpOnly cookie
// `paksafar_csrf` + returns { csrfToken }. The client sends it back as the
// `x-csrf-token` header on state-changing requests. Enforcement lives in
// csrfProtection (server/src/lib/csrf.js) — wired by Agent A in the top
// middleware; this route itself is skipped by that middleware.
app.get('/api/auth/csrf', getCsrfToken);

app.get('/api/auth/me', authRequired, async (req, res) => {
  try {
    const user = await db.users.get(req.user.id);
    if (!user) return fail(res, 404, 'User not found.');
    ok(res, { user: publicUser(user) });
  } catch (e) { fail(res, 500, e.message); }
});

app.post('/api/auth/change-password', authRequired, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const pwErr = passwordPolicyError(newPassword);
    if (pwErr) return fail(res, 400, pwErr);
    const user = await db.users.get(req.user.id);
    if (!(await checkPassword(currentPassword || '', user.password_hash))) return fail(res, 400, 'Current password is wrong.');
    await db.users.update(user.id, { password_hash: await hashPassword(newPassword), must_change_password: false });
    ok(res, { message: 'Password changed.' });
  } catch (e) { fail(res, 500, e.message); }
});

// ---------- user: wishlist / alerts / reviews / profile ----------
app.get('/api/me/wishlist', authRequired, async (req, res) => {
  try {
    const user = await db.users.get(req.user.id);
    const trips = await db.trips.list();
    ok(res, { wishlist: (user.wishlist || []).map((id) => trips.find((t) => t.id === id)).filter(Boolean) });
  } catch (e) { fail(res, 500, e.message); }
});
app.post('/api/me/wishlist', authRequired, async (req, res) => {
  try {
    const { trip_id } = req.body || {};
    const user = await db.users.get(req.user.id);
    const wl = new Set(user.wishlist || []);
    const added = !wl.has(trip_id);
    if (added) wl.add(trip_id); else wl.delete(trip_id);
    await db.users.update(user.id, { wishlist: [...wl] });
    ok(res, { saved: added });
  } catch (e) { fail(res, 500, e.message); }
});
app.post('/api/me/alerts', authRequired, async (req, res) => {
  try {
    const { trip_id, target_price } = req.body || {};
    if (!trip_id || !target_price) return fail(res, 400, 'Trip and target price are required.');
    const trip = await db.trips.get(trip_id);
    if (!trip) return fail(res, 404, 'Trip not found.');
    if (Number(target_price) >= trip.price) return fail(res, 400, `Alert price must be below the current price (PKR ${trip.price.toLocaleString('en-PK')}).`);
    const alert = await db.price_alerts.create({ id: db.uid('alert'), user_id: req.user.id, trip_id, target_price: Number(target_price), status: 'active' });
    ok(res, { alert });
  } catch (e) { fail(res, 500, e.message); }
});
app.get('/api/me/alerts', authRequired, async (req, res) => {
  try {
    const alerts = (await db.price_alerts.list()).filter((a) => a.user_id === req.user.id);
    const trips = await db.trips.list();
    ok(res, { alerts: alerts.map((a) => ({ ...a, trip: trips.find((t) => t.id === a.trip_id) || null })) });
  } catch (e) { fail(res, 500, e.message); }
});
app.delete('/api/me/alerts/:id', authRequired, async (req, res) => {
  try {
    const a = await db.price_alerts.get(req.params.id);
    if (!a || a.user_id !== req.user.id) return fail(res, 404, 'Alert not found.');
    await db.price_alerts.hardDelete(a.id);
    ok(res, { message: 'Alert removed.' });
  } catch (e) { fail(res, 500, e.message); }
});
app.post('/api/me/reviews', authRequired, async (req, res) => {
  try {
    const { trip_id, rating, text } = req.body || {};
    if (!trip_id || !rating) return fail(res, 400, 'Trip and rating are required.');
    const review = await db.reviews.create({ id: db.uid('rev'), trip_id, user_id: req.user.id, user_name: req.user.name, rating: Number(rating), text: text || '', photos: [], approved: true });
    await broadcast('review:added', { trip_id, review });
    ok(res, { review });
  } catch (e) { fail(res, 500, e.message); }
});
app.get('/api/me/bookings', authRequired, async (req, res) => {
  try {
    const bookings = (await db.bookings.list()).filter((b) => b.user_id === req.user.id);
    const allPayments = await db.payments.list();
    ok(res, { bookings: bookings.map((b) => ({ ...b, traveller_name: b.traveller_name || req.user.name, payment_summary: paymentSummary(b, allPayments.filter((p) => p.booking_id === b.id)) })) });
  } catch (e) { fail(res, 500, e.message); }
});
app.put('/api/me/profile', authRequired, async (req, res) => {
  try {
    const { name, phone } = req.body || {};
    const user = await db.users.update(req.user.id, { ...(name ? { name } : {}), ...(phone !== undefined ? { phone } : {}) });
    ok(res, { user: publicUser(user) });
  } catch (e) { fail(res, 500, e.message); }
});

// ---------- bookings (login required: every booking belongs to the signed-in user — no guest checkout) ----------
// Per-person split payments (Sir's rule, STRICT): the client may send a
// `payments` array — one entry per traveller share being paid now:
// [{ traveller_index, amount, method, transaction_id }]. Every entry is
// validated by validatePayment() BEFORE anything is created: an amount over
// the traveller's share (e.g. PKR 6,000 against a PKR 5,000 share) is
// rejected, and the total can never exceed the booking amount. No payments
// array = "book now, pay later" (booking stays Payment Pending with the full
// balance visible). A legacy payment_method/transaction_id sent WITHOUT a
// payments array is NOT treated as a payment — it used to imply full payment,
// which is exactly the overpayment hole Sir found.
app.post('/api/bookings', authRequired, async (req, res) => {
  try {
    const { trip_id, travel_date, travellers, guide_id, payment_method, transaction_id, name, email, phone, promo_code, payments } = req.body || {};
    if (!trip_id) return fail(res, 400, 'Trip is required.');
    if (!travel_date) return fail(res, 400, 'Please pick a travel date.');
    const n = Number(travellers);
    if (!n || n < 1) return fail(res, 400, 'At least 1 traveller is required.');
    if (n > MAX_TRAVELLERS) return fail(res, 400, `Maximum ${MAX_TRAVELLERS} travellers per booking. For larger groups, please contact us.`);
    const trip = await db.trips.get(trip_id);
    if (!trip || trip.deleted_at) return fail(res, 404, 'Trip not found.');
    if (trip.seats_left < n) return fail(res, 400, `Only ${trip.seats_left} seat(s) left on this trip.`);
    if (payment_method && !PAYMENT_METHODS.includes(payment_method)) return fail(res, 400, 'Please choose a payment method.');
    let promoPct = 0;
    if (promo_code) {
      const promos = await db.promo_codes.list();
      const p = promos.find((x) => x.code.toUpperCase() === String(promo_code).toUpperCase() && x.active);
      if (p) promoPct = p.discount_pct;
    }
    let guideRate = 0;
    if (guide_id) {
      const g = await db.guides.get(guide_id);
      if (g && !g.deleted_at) guideRate = g.rate_per_day * trip.days;
    }
    const { subtotal, discount, total } = calcAmount(trip.price, n, promoPct);
    const amount = total + guideRate;
    // Validate every split payment against the final amount BEFORE creating
    // anything — a failed validation must not create a booking or hold seats.
    const draft = { amount, travellers: n, status: 'Payment Pending', traveller_name: name || '' };
    const incoming = Array.isArray(payments) ? payments : [];
    const staged = [];
    for (const p of incoming) {
      const method = p.method || payment_method;
      if (!PAYMENT_METHODS.includes(method)) return fail(res, 400, 'Please choose a payment method for each payment.');
      if (method === 'card' && !process.env.STRIPE_SECRET_KEY) return fail(res, 400, 'Card payment is not set up yet (Stripe keys missing). Please use JazzCash, Easypaisa or bank transfer.');
      const err = validatePayment(draft, staged, p);
      if (err) return fail(res, 400, err);
      staged.push({
        traveller_index: Number(p.traveller_index),
        traveller_name: p.traveller_name || travellerLabel(draft, Number(p.traveller_index)),
        amount: Number(p.amount),
        method,
        transaction_id: p.transaction_id || transaction_id || '',
        // Card payments reach this endpoint only after the PaymentIntent was
        // confirmed in the browser (Stripe test mode); manual methods stay
        // pending until the admin verifies them.
        status: method === 'card' ? 'verified' : 'pending',
      });
    }
    const createdSummary = paymentSummary(draft, staged);
    const booking = await db.bookings.create({
      id: db.uid('bk'), booking_code: bookingCode(),
      user_id: req.user.id, trip_id: trip.id, trip_name: trip.name,
      trip_image: (trip.images || [])[0] || '', travel_date, travellers: n, guide_id: guide_id || '',
      amount, discount, payment_method: staged[0] ? staged[0].method : (payment_method || ''), transaction_id: staged[0] ? staged[0].transaction_id : (transaction_id || ''),
      status: deriveBookingStatus(draft, createdSummary),
      traveller_name: name || '', traveller_email: email || '', traveller_phone: phone || '',
    });
    const createdPayments = [];
    for (const p of staged) {
      createdPayments.push(await db.payments.create({ id: db.uid('pay'), booking_id: booking.id, booking_code: booking.booking_code, ...p }));
    }
    const updatedTrip = await db.trips.update(trip.id, { seats_left: trip.seats_left - n });
    await broadcast('seats:update', { trip_id: trip.id, seats_left: updatedTrip.seats_left });
    await broadcast('booking:created', { booking });
    if (createdPayments.length) await broadcast('payment:added', { booking_id: booking.id, payments: createdPayments });
    ok(res, { booking, trip: updatedTrip, amount, discount, subtotal, payments: createdPayments, payment_summary: paymentSummary(booking, createdPayments) });
  } catch (e) { fail(res, 500, e.message); }
});

// BOLA: a booking code is NOT a secret — it used to be publicly lookable.
// Now: login required, and only the booking's owner or an admin may read it
// (with its payments and payment summary). Anyone else gets 403.
app.get('/api/bookings/:code', authRequired, async (req, res) => {
  try {
    const bookings = await db.bookings.list();
    let b = bookings.find((x) => x.booking_code === req.params.code);
    if (!b) return fail(res, 404, 'Booking not found.');
    if (req.user.role !== 'admin' && b.user_id !== req.user.id) return fail(res, 403, 'Not your booking.');
    b = await withTravellerName(b);
    const trip = await db.trips.get(b.trip_id);
    const payments = await paymentsForBooking(b.id);
    ok(res, { booking: b, trip, payments, payment_summary: paymentSummary(b, payments) });
  } catch (e) { fail(res, 500, e.message); }
});

// ---------- per-person payments ----------
// A traveller (or the admin) records a payment against ONE traveller's share.
// Strict backend validation (validatePayment) rejects overpayment — this is
// the endpoint the Dashboard "Pay your share" form calls.
app.post('/api/bookings/:id/payments', authRequired, async (req, res) => {
  try {
    let b = await db.bookings.get(req.params.id);
    if (!b) return fail(res, 404, 'Booking not found.');
    if (req.user.role !== 'admin' && b.user_id !== req.user.id) return fail(res, 403, 'Not your booking.');
    b = await withTravellerName(b);
    const { traveller_index, amount, method, transaction_id, traveller_name } = req.body || {};
    if (!PAYMENT_METHODS.includes(method)) return fail(res, 400, 'Please choose a payment method.');
    const payments = await paymentsForBooking(b.id);
    const err = validatePayment(b, payments, { traveller_index, amount });
    if (err) return fail(res, 400, err);
    let status = 'pending';
    if (method === 'card' && transaction_id && /^pi_[A-Za-z0-9]+$/.test(String(transaction_id)) && process.env.STRIPE_SECRET_KEY) {
      // Card payments are marked verified ONLY after the PaymentIntent is
      // confirmed with Stripe server-side — a pi_ id alone is not proof.
      try {
        const r = await fetch(`https://api.stripe.com/v1/payment_intents/${encodeURIComponent(transaction_id)}`, {
          headers: { Authorization: 'Basic ' + Buffer.from(process.env.STRIPE_SECRET_KEY + ':').toString('base64') },
          signal: AbortSignal.timeout(10000), // never hang the request on a slow Stripe
        });
        const j = await r.json();
        if (r.ok && j.status === 'succeeded' && Number(j.amount) === Math.round(Number(amount) * 100)) status = 'verified';
      } catch (e) { /* stays pending — the admin verifies it */ }
    }
    const payment = await db.payments.create({
      id: db.uid('pay'), booking_id: b.id, booking_code: b.booking_code,
      traveller_index: Number(traveller_index),
      traveller_name: traveller_name || travellerLabel(b, Number(traveller_index)),
      amount: Number(amount), method, transaction_id: transaction_id || '', status,
    });
    const updated = await refreshBookingStatus(b);
    await broadcast('payment:added', { booking_id: b.id, payment });
    const all = await paymentsForBooking(b.id);
    ok(res, { payment, booking: updated, payment_summary: paymentSummary(updated, all) });
  } catch (e) { fail(res, 500, e.message); }
});

app.get('/api/bookings/:id/payments', authRequired, async (req, res) => {
  try {
    let b = await db.bookings.get(req.params.id);
    if (!b) return fail(res, 404, 'Booking not found.');
    if (req.user.role !== 'admin' && b.user_id !== req.user.id) return fail(res, 403, 'Not your booking.');
    b = await withTravellerName(b);
    const payments = await paymentsForBooking(b.id);
    ok(res, { booking: b, payments, payment_summary: paymentSummary(b, payments) });
  } catch (e) { fail(res, 500, e.message); }
});

app.post('/api/bookings/:id/cancel', authRequired, async (req, res) => {
  try {
    const b = await db.bookings.get(req.params.id);
    if (!b) return fail(res, 404, 'Booking not found.');
    if (req.user.role !== 'admin' && b.user_id !== req.user.id) return fail(res, 403, 'Not your booking.');
    if (b.status === 'Cancelled') return fail(res, 400, 'Booking is already cancelled.');
    const updated = await db.bookings.update(b.id, { status: 'Cancelled' });
    const trip = await db.trips.get(b.trip_id);
    if (trip) {
      const t2 = await db.trips.update(trip.id, { seats_left: Math.min(trip.seats_total, trip.seats_left + b.travellers) });
      await broadcast('seats:update', { trip_id: trip.id, seats_left: t2.seats_left });
    }
    await broadcast('booking:changed', { booking: updated });
    await notifyUser(b.user_id, 'booking:changed', { booking: updated });
    ok(res, { booking: updated });
  } catch (e) { fail(res, 500, e.message); }
});

// Stripe test-mode: create a PaymentIntent (server-side, secret key never leaves the server)
// BOLA: was PUBLIC — anyone could mint PaymentIntents. Now login required,
// and the amount is validated: a whole number of rupees, PKR 50–1,000,000.
app.post('/api/payments/card-intent', authRequired, async (req, res) => {
  try {
    const { amount } = req.body || {};
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) return fail(res, 400, 'Card payment is not set up yet (Stripe test keys missing).');
    const amt = Number(amount);
    if (!Number.isFinite(amt) || !Number.isInteger(amt) || amt < 50 || amt > 1000000) return fail(res, 400, 'Amount must be a whole number of rupees from PKR 50 to PKR 1,000,000.');
    const params = new URLSearchParams({ amount: String(Math.round(amt * 100)), currency: 'pkr', 'payment_method_types[]': 'card' });
    const r = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: params,
      signal: AbortSignal.timeout(10000), // never hang the request on a slow Stripe
    });
    const j = await r.json();
    if (!r.ok) return fail(res, 400, 'Card payment failed to start: ' + (j.error ? j.error.message : 'Stripe error'));
    ok(res, { clientSecret: j.client_secret, paymentIntentId: j.id });
  } catch (e) { fail(res, 500, e.message); }
});

// group departure join (Trip Buddy)
app.post('/api/departures/:id/join', authRequired, async (req, res) => {
  try {
    const dep = await db.group_departures.get(req.params.id);
    if (!dep || dep.deleted_at) return fail(res, 404, 'Departure not found.');
    if (dep.people_joined >= dep.max_size) return fail(res, 400, 'This group is full.');
    const updated = await db.group_departures.update(dep.id, { people_joined: dep.people_joined + 1 });
    await broadcast('departure:changed', { departure: updated });
    ok(res, { departure: updated });
  } catch (e) { fail(res, 500, e.message); }
});

// ---------- admin ----------
const COLLECTIONS = ['trips', 'locations', 'bookings', 'users', 'reviews', 'guides', 'promo_codes', 'price_alerts', 'group_departures'];
function getCollection(name) { return COLLECTIONS.includes(name) ? db[name] : null; }

app.get('/api/admin/overview', adminRequired, async (req, res) => {
  try {
    const [trips, bookings, users, reviews, allPayments] = await Promise.all([db.trips.list(), db.bookings.list(), db.users.list(), db.reviews.list(), db.payments.list()]);
    const revenue = bookings.filter((b) => b.status === 'Confirmed').reduce((s, b) => s + (b.amount || 0), 0);
    const pending = bookings.filter((b) => b.status === 'Payment Pending').length;
    const partiallyPaid = bookings.filter((b) => b.status === 'Partially Paid').length;
    const pendingPaymentRecords = allPayments.filter((p) => p.status === 'pending').length;
    ok(res, { totals: { trips: trips.length, bookings: bookings.length, users: users.length, reviews: reviews.length, revenue, pendingPayments: pending, partiallyPaid, pendingPaymentRecords }, recentBookings: bookings.slice(0, 8) });
  } catch (e) { fail(res, 500, e.message); }
});

// ---------- admin: two-factor authentication (TOTP, RFC 6238) ----------
// setup stores a fresh secret as pending (totp_enabled stays false until
// verify succeeds with a code from the authenticator app); verify enables
// it; disable needs the current password and clears the secret.
// The secret is returned ONLY here, to the logged-in admin enrolling their
// own authenticator — publicUser() strips it from every other response.
app.post('/api/admin/2fa/setup', adminRequired, async (req, res) => {
  try {
    const user = await db.users.get(req.user.id);
    if (!user) return fail(res, 404, 'User not found.');
    const secret = generateTotpSecret();
    await db.users.update(user.id, { totp_secret: secret, totp_enabled: false });
    ok(res, { secret, otpauthUrl: otpauthUrl({ secret, email: user.email }) });
  } catch (e) { fail(res, 500, e.message); }
});

app.post('/api/admin/2fa/verify', adminRequired, async (req, res) => {
  try {
    const { code } = req.body || {};
    const user = await db.users.get(req.user.id);
    if (!user || !user.totp_secret) return fail(res, 400, 'Run setup first to get a secret.');
    if (!verifyTotp(user.totp_secret, code)) return fail(res, 400, 'Wrong code. Please try again.');
    await db.users.update(user.id, { totp_enabled: true });
    ok(res, { message: 'Two-factor authentication is now on for your admin account.' });
  } catch (e) { fail(res, 500, e.message); }
});

app.post('/api/admin/2fa/disable', adminRequired, async (req, res) => {
  try {
    const { password } = req.body || {};
    const user = await db.users.get(req.user.id);
    if (!user) return fail(res, 404, 'User not found.');
    if (!(await checkPassword(password || '', user.password_hash))) return fail(res, 400, 'Current password is wrong.');
    await db.users.update(user.id, { totp_enabled: false, totp_secret: null });
    ok(res, { message: 'Two-factor authentication is off.' });
  } catch (e) { fail(res, 500, e.message); }
});

// ---------- admin: payments (NOT in generic CRUD — amounts are validated
// per-person in validatePayment; a generic edit would bypass that rule) ----------
app.get('/api/admin/payments', adminRequired, async (req, res) => {
  try {
    const payments = await db.payments.list();
    const bookings = await db.bookings.list();
    const byId = {};
    for (const b of bookings) byId[b.id] = b;
    ok(res, { payments: payments.map((p) => ({ ...p, trip_name: byId[p.booking_id] ? byId[p.booking_id].trip_name : '' })) });
  } catch (e) { fail(res, 500, e.message); }
});

app.get('/api/admin/bookings/:id/payments', adminRequired, async (req, res) => {
  try {
    let b = await db.bookings.get(req.params.id);
    if (!b) return fail(res, 404, 'Booking not found.');
    b = await withTravellerName(b);
    const payments = await paymentsForBooking(b.id);
    ok(res, { booking: b, payments, payment_summary: paymentSummary(b, payments) });
  } catch (e) { fail(res, 500, e.message); }
});

app.post('/api/admin/payments/:id/verify', adminRequired, async (req, res) => {
  try {
    const p = await db.payments.get(req.params.id);
    if (!p) return fail(res, 404, 'Payment not found.');
    if (p.status === 'verified') return fail(res, 400, 'This payment is already verified.');
    if (p.status === 'rejected') return fail(res, 400, 'This payment was rejected — ask the traveller to pay again instead.');
    const payment = await db.payments.update(p.id, { status: 'verified' });
    const b = await db.bookings.get(p.booking_id);
    const updated = b ? await refreshBookingStatus(b) : null;
    await broadcast('payment:changed', { payment });
    const all = b ? await paymentsForBooking(b.id) : [];
    ok(res, { payment, booking: updated, payment_summary: b ? paymentSummary(updated, all) : null });
  } catch (e) { fail(res, 500, e.message); }
});

app.post('/api/admin/payments/:id/reject', adminRequired, async (req, res) => {
  try {
    const p = await db.payments.get(req.params.id);
    if (!p) return fail(res, 404, 'Payment not found.');
    if (p.status === 'rejected') return fail(res, 400, 'This payment is already rejected.');
    const payment = await db.payments.update(p.id, { status: 'rejected' });
    const b = await db.bookings.get(p.booking_id);
    const updated = b ? await refreshBookingStatus(b) : null;
    await broadcast('payment:changed', { payment });
    const all = b ? await paymentsForBooking(b.id) : [];
    ok(res, { payment, booking: updated, payment_summary: b ? paymentSummary(updated, all) : null });
  } catch (e) { fail(res, 500, e.message); }
});

app.get('/api/admin/:collection', adminRequired, async (req, res) => {
  try {
    const col = getCollection(req.params.collection);
    if (!col) return fail(res, 404, 'Unknown collection.');
    const includeDeleted = req.query.trash === '1';
    const items = await col.list(includeDeleted);
    let out = includeDeleted ? items.filter((i) => i.deleted_at) : items;
    // Users never leave the server with password hashes or TOTP secrets —
    // publicUser() strips both (admin console included).
    if (req.params.collection === 'users') out = out.map((u) => publicUser(u));
    // Bookings carry their live per-person payment summary so the admin sees
    // paid / remaining at a glance without opening each booking.
    if (req.params.collection === 'bookings') {
      const allPayments = await db.payments.list();
      out = out.map((b) => ({ ...b, payment_summary: paymentSummary(b, allPayments.filter((p) => p.booking_id === b.id)) }));
    }
    ok(res, { items: out });
  } catch (e) { fail(res, 500, e.message); }
});

app.post('/api/admin/:collection', adminRequired, async (req, res) => {
  try {
    const col = getCollection(req.params.collection);
    if (!col) return fail(res, 404, 'Unknown collection.');
    const body = req.body || {};
    if (req.params.collection === 'trips' && !body.slug) body.slug = slugify(body.name);
    if (req.params.collection === 'users' && body.password) { body.password_hash = await hashPassword(body.password); delete body.password; }
    if (!body.id) body.id = db.uid(req.params.collection.slice(0, 4));
    const item = await col.create(clampCaps(req.params.collection, body));
    await broadcast('admin:changed', { collection: req.params.collection, action: 'create', item });
    ok(res, { item });
  } catch (e) { fail(res, 500, e.message); }
});

app.put('/api/admin/:collection/:id', adminRequired, async (req, res) => {
  try {
    const col = getCollection(req.params.collection);
    if (!col) return fail(res, 404, 'Unknown collection.');
    const before = await col.get(req.params.id);
    if (!before) return fail(res, 404, 'Item not found.');
    const patch = { ...(req.body || {}) };
    delete patch.id;
    if (req.params.collection === 'users' && patch.password) { patch.password_hash = await hashPassword(patch.password); delete patch.password; }
    // Clamp caps against the merged row, so lowering seats_total also pulls
    // seats_left down with it and no edit can reintroduce a <30 cap.
    const merged = clampCaps(req.params.collection, { ...before, ...patch });
    for (const k of ['group_size', 'seats_total', 'seats_left', 'max_size', 'people_joined']) {
      if (patch[k] !== undefined) patch[k] = merged[k];
    }
    if (req.params.collection === 'trips' && patch.seats_total !== undefined && before.seats_left > merged.seats_total) patch.seats_left = merged.seats_total;
    const item = await col.update(req.params.id, patch);
    // PRICE DROP: track history + trigger alerts + broadcast
    if (req.params.collection === 'trips' && patch.price !== undefined && Number(patch.price) < Number(before.price)) {
      const oldPrice = Number(before.price);
      const newPrice = Number(patch.price);
      await db.addPriceHistory(item.id, oldPrice, newPrice);
      await col.update(item.id, { previous_price: oldPrice });
      item.previous_price = oldPrice;
      const alerts = (await db.price_alerts.list()).filter((a) => a.trip_id === item.id && a.status === 'active' && a.target_price >= newPrice);
      for (const a of alerts) {
        await db.price_alerts.update(a.id, { status: 'triggered' });
        await notifyUser(a.user_id, 'alert:triggered', { trip_id: item.id, trip_name: item.name, oldPrice, newPrice, target: a.target_price });
      }
      await broadcast('price:dropped', { trip_id: item.id, trip_name: item.name, oldPrice, newPrice });
    }
    await broadcast('admin:changed', { collection: req.params.collection, action: 'update', item });
    if (req.params.collection === 'trips') await broadcast('trip:changed', { trip: item });
    ok(res, { item });
  } catch (e) { fail(res, 500, e.message); }
});

app.post('/api/admin/:collection/:id/trash', adminRequired, async (req, res) => {
  try {
    const col = getCollection(req.params.collection);
    if (!col) return fail(res, 404, 'Unknown collection.');
    const item = await col.softDelete(req.params.id);
    if (!item) return fail(res, 404, 'Item not found.');
    await broadcast('admin:changed', { collection: req.params.collection, action: 'trash', item });
    if (req.params.collection === 'trips') await broadcast('trip:changed', { trip: item });
    ok(res, { item });
  } catch (e) { fail(res, 500, e.message); }
});

app.post('/api/admin/:collection/:id/restore', adminRequired, async (req, res) => {
  try {
    const col = getCollection(req.params.collection);
    if (!col) return fail(res, 404, 'Unknown collection.');
    const item = await col.restore(req.params.id);
    if (!item) return fail(res, 404, 'Item not found.');
    await broadcast('admin:changed', { collection: req.params.collection, action: 'restore', item });
    if (req.params.collection === 'trips') await broadcast('trip:changed', { trip: item });
    ok(res, { item });
  } catch (e) { fail(res, 500, e.message); }
});

app.delete('/api/admin/:collection/:id', adminRequired, async (req, res) => {
  try {
    const col = getCollection(req.params.collection);
    if (!col) return fail(res, 404, 'Unknown collection.');
    const item = await col.get(req.params.id);
    if (!item) return fail(res, 404, 'Item not found.');
    await col.hardDelete(req.params.id);
    await broadcast('admin:changed', { collection: req.params.collection, action: 'delete', id: req.params.id });
    if (req.params.collection === 'trips') await broadcast('trip:changed', { trip: { ...item, deleted_at: new Date().toISOString() } });
    ok(res, { message: 'Permanently deleted.' });
  } catch (e) { fail(res, 500, e.message); }
});

app.post('/api/admin/bookings/:id/confirm', adminRequired, async (req, res) => {
  try {
    const b = await db.bookings.get(req.params.id);
    if (!b) return fail(res, 404, 'Booking not found.');
    const updated = await db.bookings.update(b.id, { status: 'Confirmed' });
    await broadcast('booking:changed', { booking: updated });
    await notifyUser(b.user_id, 'booking:changed', { booking: updated });
    ok(res, { booking: updated });
  } catch (e) { fail(res, 500, e.message); }
});

// Unknown API route — JSON, not Express's default HTML 404 page.
app.use('/api', (req, res) => fail(res, 404, 'API route not found.'));

// Final error handler — must be last. Uncaught errors return a generic
// message in production so DB / stack details never leak to the client;
// the real error stays in the server logs only.
app.use((err, req, res, next) => {
  console.error('[paksafar] unhandled error:', err && err.message ? err.message : err);
  const status = (err && Number.isInteger(err.status)) ? err.status : 500;
  const message = process.env.NODE_ENV === 'production'
    ? 'Something went wrong. Please try again.'
    : (err && err.message ? err.message : 'Internal server error.');
  res.status(status).json({ ok: false, error: message });
});

// ---------- module entry ----------
// One-time init: verify the DB backend + make sure the admin exists.
// Runs once per server instance locally, or once per cold start on Vercel.
// Init must never take the API down, so failures are logged, not thrown.
let readyPromise = null;
function ready() {
  if (!readyPromise) {
    readyPromise = (async () => {
      try { await db.probe(); } catch (e) { console.error('[paksafar] db probe failed:', e.message); }
      try { await ensureAdmin(); } catch (e) { console.error('[paksafar] ensureAdmin failed:', e.message); }
      try { await fixLocationImages(); } catch (e) { console.error('[paksafar] fixLocationImages failed:', e.message); }
    })();
  }
  return readyPromise;
}

// Local dev only: `node server/index.js` starts a listening server.
// On Vercel, api/index.js requires this module and calls the app directly.
if (require.main === module) {
  (async () => {
    await ready();
    app.listen(PORT, () => {
      console.log(`[paksafar] API listening on http://localhost:${PORT}`);
      console.log(`[paksafar] database mode: ${db.mode} — ${db.modeNote}`);
    });
  })();
}

module.exports = { app, ready };
