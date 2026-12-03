// PakSafar API server — Express + Socket.io + Supabase (or seeded store).
// Data layer: ./src/lib/store.js (Supabase when keys are set, else in-memory).
// Auth: JWT + bcrypt, users in the data layer.

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const express = require('express');
const cors = require('cors');
const { db } = require('./src/lib/store');
const { broadcast, notifyUser } = require('./src/lib/realtime');
const { signToken, hashPassword, checkPassword, authRequired, optionalAuth, adminRequired } = require('./src/lib/auth');

const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

const PORT = process.env.PORT || 5000;
const MAX_TRAVELLERS = 30; // the old 8-person cap must NEVER come back
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@paksafar.pk';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin123!';

// ---------- helpers ----------
const ok = (res, data) => res.json({ ok: true, ...data });
const fail = (res, code, msg) => res.status(code).json({ ok: false, error: msg });
const slugify = (s) => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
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

// Realtime: Supabase Realtime Broadcast (see ./src/lib/realtime.js).
// broadcast() / notifyUser() are awaited at the call sites so a serverless
// invocation does not freeze before the event leaves.

// ---------- startup: ensure admin exists ----------
async function ensureAdmin() {
  try {
    const users = await db.users.list();
    const existing = users.find((u) => u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
    if (!existing) {
      await db.users.create({
        id: 'user-admin', name: 'PakSafar Admin', email: ADMIN_EMAIL,
        password_hash: await hashPassword(ADMIN_PASSWORD), phone: '',
        role: 'admin', wishlist: [], blocked: false,
      });
      console.log('[seed] admin account created:', ADMIN_EMAIL, '(change the password after first login)');
    }
  } catch (e) { console.error('[seed] admin check failed:', e.message); }
}

// ---------- health ----------
app.get('/api/health', (req, res) => {
  res.json({
    ok: true, service: 'paksafar-api', db: db.mode, dbNote: db.modeNote,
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

app.get('/api/payments/config', (req, res) => {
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
    trips = trips.map((t) => applyReviewStats(t, stats));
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
    trips = trips.map((t) => applyReviewStats(t, stats));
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
    trip = applyReviewStats(trip, stats);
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
app.get('/api/weather', async (req, res) => {
  const { lat, lng, name } = req.query;
  const key = process.env.OPENWEATHER_API_KEY;
  if (!key) return res.json({ ok: true, available: false, reason: 'Weather service not configured yet — no API key. Showing season info instead.' });
  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lng}&units=metric&appid=${key}`;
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
    if (password.length < 6) return fail(res, 400, 'Password must be at least 6 characters.');
    if (!/^\S+@\S+\.\S+$/.test(email)) return fail(res, 400, 'Please enter a valid email address.');
    const users = await db.users.list();
    if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) return fail(res, 400, 'An account with this email already exists. Try logging in.');
    const user = await db.users.create({ id: db.uid('user'), name: name.trim(), email: email.trim().toLowerCase(), password_hash: await hashPassword(password), phone: phone || '', role: 'user', wishlist: [], blocked: false });
    ok(res, { token: signToken(user), user: publicUser(user) });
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
    ok(res, { token: signToken(user), user: publicUser(user) });
  } catch (e) { fail(res, 500, e.message); }
});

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
    if (!newPassword || newPassword.length < 6) return fail(res, 400, 'New password must be at least 6 characters.');
    const user = await db.users.get(req.user.id);
    if (!(await checkPassword(currentPassword || '', user.password_hash))) return fail(res, 400, 'Current password is wrong.');
    await db.users.update(user.id, { password_hash: await hashPassword(newPassword) });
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
    ok(res, { bookings });
  } catch (e) { fail(res, 500, e.message); }
});
app.put('/api/me/profile', authRequired, async (req, res) => {
  try {
    const { name, phone } = req.body || {};
    const user = await db.users.update(req.user.id, { ...(name ? { name } : {}), ...(phone !== undefined ? { phone } : {}) });
    ok(res, { user: publicUser(user) });
  } catch (e) { fail(res, 500, e.message); }
});

// ---------- bookings (optionalAuth: logged-in users get the booking linked to their account) ----------
app.post('/api/bookings', optionalAuth, async (req, res) => {
  try {
    const { trip_id, travel_date, travellers, guide_id, payment_method, transaction_id, name, email, phone, promo_code } = req.body || {};
    if (!trip_id) return fail(res, 400, 'Trip is required.');
    if (!travel_date) return fail(res, 400, 'Please pick a travel date.');
    const n = Number(travellers);
    if (!n || n < 1) return fail(res, 400, 'At least 1 traveller is required.');
    if (n > MAX_TRAVELLERS) return fail(res, 400, `Maximum ${MAX_TRAVELLERS} travellers per booking. For larger groups, please contact us.`);
    const trip = await db.trips.get(trip_id);
    if (!trip || trip.deleted_at) return fail(res, 404, 'Trip not found.');
    if (trip.seats_left < n) return fail(res, 400, `Only ${trip.seats_left} seat(s) left on this trip.`);
    if (!['jazzcash', 'easypaisa', 'bank', 'card'].includes(payment_method)) return fail(res, 400, 'Please choose a payment method.');
    if (payment_method === 'card' && !process.env.STRIPE_SECRET_KEY) return fail(res, 400, 'Card payment is not set up yet (Stripe keys missing). Please use JazzCash, Easypaisa or bank transfer.');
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
    const booking = await db.bookings.create({
      id: db.uid('bk'), booking_code: bookingCode(),
      user_id: req.user ? req.user.id : null, trip_id: trip.id, trip_name: trip.name,
      trip_image: (trip.images || [])[0] || '', travel_date, travellers: n, guide_id: guide_id || '',
      amount, discount, payment_method, transaction_id: transaction_id || '',
      status: payment_method === 'card' ? 'Confirmed' : 'Payment Pending',
      traveller_name: name || '', traveller_email: email || '', traveller_phone: phone || '',
    });
    const updatedTrip = await db.trips.update(trip.id, { seats_left: trip.seats_left - n });
    await broadcast('seats:update', { trip_id: trip.id, seats_left: updatedTrip.seats_left });
    await broadcast('booking:created', { booking });
    ok(res, { booking, trip: updatedTrip, amount, discount, subtotal });
  } catch (e) { fail(res, 500, e.message); }
});

app.get('/api/bookings/:code', async (req, res) => {
  try {
    const bookings = await db.bookings.list();
    const b = bookings.find((x) => x.booking_code === req.params.code);
    if (!b) return fail(res, 404, 'Booking not found.');
    const trip = await db.trips.get(b.trip_id);
    ok(res, { booking: b, trip });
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
app.post('/api/payments/card-intent', async (req, res) => {
  try {
    const { amount } = req.body || {};
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) return fail(res, 400, 'Card payment is not set up yet (Stripe test keys missing).');
    if (!amount || amount < 50) return fail(res, 400, 'Invalid amount.');
    const params = new URLSearchParams({ amount: String(Math.round(amount * 100)), currency: 'pkr', 'payment_method_types[]': 'card' });
    const r = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: params,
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
    const [trips, bookings, users, reviews] = await Promise.all([db.trips.list(), db.bookings.list(), db.users.list(), db.reviews.list()]);
    const revenue = bookings.filter((b) => b.status === 'Confirmed').reduce((s, b) => s + (b.amount || 0), 0);
    const pending = bookings.filter((b) => b.status === 'Payment Pending').length;
    ok(res, { totals: { trips: trips.length, bookings: bookings.length, users: users.length, reviews: reviews.length, revenue, pendingPayments: pending }, recentBookings: bookings.slice(0, 8) });
  } catch (e) { fail(res, 500, e.message); }
});

app.get('/api/admin/:collection', adminRequired, async (req, res) => {
  try {
    const col = getCollection(req.params.collection);
    if (!col) return fail(res, 404, 'Unknown collection.');
    const includeDeleted = req.query.trash === '1';
    const items = await col.list(includeDeleted);
    ok(res, { items: includeDeleted ? items.filter((i) => i.deleted_at) : items });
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
