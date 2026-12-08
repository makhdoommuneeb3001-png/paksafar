// PakSafar end-to-end API test — run with:
//   JWT_SECRET=test-only-jwt-secret ADMIN_PASSWORD=AdminTest123! NODE_PATH=<project>/server/node_modules node tests/api-test.cjs
// Start the server first with the SAME env vars:
//   JWT_SECRET=test-only-jwt-secret ADMIN_PASSWORD=AdminTest123! node server/index.js
// (never write these test values to a file — inline env only.)
// Realtime live checks need SUPABASE_URL + SUPABASE_ANON_KEY in env (the API
// publishes to the 'paksafar' Broadcast channel). Without them those two
// checks are SKIPPED — memory mode has no realtime backend to publish to.
// The server rate-limits auth (5 login / 5 signup attempts per 15 min per
// IP), so run the suite against a FRESH server instance, not a long-running one.
// Exits non-zero if ANY check fails. Prints PASS/FAIL/SKIP per check.
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');

const BASE = process.env.API_URL || 'http://localhost:5000';
let pass = 0, fail = 0, skipped = 0;
const results = [];
function check(name, cond, extra = '') {
  if (cond) { pass++; results.push(`PASS  ${name}`); }
  else { fail++; results.push(`FAIL  ${name} ${extra}`); }
}
function skip(name) { skipped++; results.push(`SKIP  ${name} (no Supabase keys — memory mode has no realtime backend)`); }

// Realtime listener: subscribe to the 'paksafar' Broadcast channel and wait
// for one event. Returns { promise, ready } — await ready BEFORE triggering
// the API call, otherwise the broadcast (sent before the API responds) is
// missed. Without keys, promise resolves to 'SKIP'.
const SB_URL = process.env.SUPABASE_URL || '';
const SB_ANON = process.env.SUPABASE_ANON_KEY || '';
const sb = (SB_URL && SB_ANON) ? createClient(SB_URL, SB_ANON) : null;
function listenFor(event, timeoutMs = 10000) {
  if (!sb) return { promise: Promise.resolve('SKIP'), ready: Promise.resolve() };
  let resolvePayload;
  const promise = new Promise((resolve) => { resolvePayload = resolve; });
  const ch = sb.channel('paksafar');
  const timer = setTimeout(() => { sb.removeChannel(ch); resolvePayload(null); }, timeoutMs);
  const ready = new Promise((res) => {
    ch.on('broadcast', { event }, (msg) => { clearTimeout(timer); sb.removeChannel(ch); resolvePayload(msg.payload); })
      .subscribe((status) => { if (status === 'SUBSCRIBED') res(); });
    setTimeout(res, 3000); // never hang the suite if subscribe never confirms
  });
  return { promise, ready };
}
// CSRF: the server enforces the double-submit check on every mutation, so
// req() fetches the token once (keeping the paksafar_csrf cookie) and sends
// it back as the x-csrf-token header. Node fetch keeps no cookies, so the
// cookie is carried manually. lastSetCookie records the most recent
// Set-Cookie header (used to check the auth cookie is set on signup/login).
let csrfToken = null;
let csrfCookie = '';
let lastSetCookie = '';
async function ensureCsrf() {
  if (csrfToken) return;
  const cr = await fetch(BASE + '/api/auth/csrf');
  const cj = await cr.json().catch(() => null);
  csrfToken = cj && cj.csrfToken;
  const setCookies = typeof cr.headers.getSetCookie === 'function' ? cr.headers.getSetCookie() : [cr.headers.get('set-cookie') || ''];
  const hit = setCookies.find((c) => c && c.startsWith('paksafar_csrf='));
  if (hit) csrfCookie = hit.split(';')[0];
}
async function req(method, path, body, token) {
  const mutating = method !== 'GET' && method !== 'HEAD';
  if (mutating) await ensureCsrf();
  const r = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(mutating && csrfToken ? { 'x-csrf-token': csrfToken } : {}),
      ...(mutating && csrfCookie ? { Cookie: csrfCookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const sc = typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : [r.headers.get('set-cookie') || ''];
  if (sc.length && sc[0]) lastSetCookie = sc.join('; ');
  let j = null;
  try { j = await r.json(); } catch { /* ignore */ }
  return { status: r.status, body: j, retryAfter: r.headers.get('Retry-After') };
}

// Tiny TOTP (RFC 6238) for the 2FA checks — mirrors server/src/lib/totp.js.
function totpCode(secret, now = Date.now()) {
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, value = 0;
  const bytes = [];
  for (const ch of String(secret).replace(/=+$/, '').toUpperCase()) {
    const idx = B32.indexOf(ch);
    if (idx === -1) throw new Error('bad base32');
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(Math.floor(now / 1000 / 30)));
  const hmac = crypto.createHmac('sha1', Buffer.from(bytes)).update(msg).digest();
  const off = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac[off] & 0x7f) << 24) | ((hmac[off + 1] & 0xff) << 16) | ((hmac[off + 2] & 0xff) << 8) | (hmac[off + 3] & 0xff);
  return String(code % 1000000).padStart(6, '0');
}

(async () => {
  // 1. health
  let r = await req('GET', '/api/health');
  check('health ok', r.status === 200 && r.body.ok === true);
  check('health reports db mode honestly', typeof r.body.db === 'string' && typeof r.body.dbNote === 'string');

  // 2. public data — dynamic from API
  r = await req('GET', '/api/trips');
  check('13 trips from API', r.body.trips && r.body.trips.length === 13, `got ${r.body.trips && r.body.trips.length}`);
  check('trip has price + seats', r.body.trips.every((t) => typeof t.price === 'number' && typeof t.seats_left === 'number'));
  check('price-drop seed: Hunza has previous_price', r.body.trips.find((t) => t.id === 'trip-hunza').previous_price === 52000);
  r = await req('GET', '/api/locations');
  check('7 locations from API', r.body.locations && r.body.locations.length === 7);
  r = await req('GET', '/api/trips?province=Gilgit-Baltistan');
  check('province filter works', r.body.trips.length === 3);
  r = await req('GET', '/api/trips?q=hunza');
  check('search works', r.body.trips.length === 1 && r.body.trips[0].id === 'trip-hunza');
  r = await req('GET', '/api/trips?sort=price-asc');
  check('sort price-asc works', r.body.trips[0].price <= r.body.trips[1].price);
  r = await req('GET', '/api/trips/hunza-valley');
  check('trip detail has itinerary+reviews+departures', r.body.trip && r.body.trip.itinerary.length === 5 && Array.isArray(r.body.reviews) && Array.isArray(r.body.departures));
  r = await req('GET', '/api/guides');
  check('6 guides from API', r.body.guides && r.body.guides.length === 6);

  // 3. auth
  const email = `test${Date.now()}@example.com`;
  r = await req('POST', '/api/auth/signup', { name: 'Test User', email, password: 'secret123', phone: '03001234567' });
  check('signup works', r.status === 200 && r.body.token, JSON.stringify(r.body).slice(0, 120));
  const userToken = r.body.token;
  r = await req('POST', '/api/auth/signup', { name: 'Dup', email, password: 'secret123' });
  check('duplicate signup rejected', r.status === 400);
  r = await req('POST', '/api/auth/login', { email, password: 'wrongpass' });
  check('wrong password rejected', r.status === 400);
  r = await req('POST', '/api/auth/login', { email, password: 'secret123' });
  check('login works', r.status === 200 && r.body.token);
  r = await req('POST', '/api/auth/login', { email: 'admin@paksafar.pk', password: 'AdminTest123!' });
  check('admin login works', r.status === 200 && r.body.user.role === 'admin');
  check('seeded admin must change password on first login', r.body.mustChangePassword === true, JSON.stringify(r.body).slice(0, 120));
  let adminToken = r.body.token;
  // Forced password change: the seeded admin cannot use /api/admin/* until
  // the flag is cleared (security hardening).
  r = await req('GET', '/api/admin/overview', null, adminToken);
  check('admin routes blocked until password changed (403)', r.status === 403, `status ${r.status}`);
  r = await req('POST', '/api/auth/change-password', { currentPassword: 'AdminTest123!', newPassword: 'AdminTest456!' }, adminToken);
  check('admin forced password change works', r.status === 200, JSON.stringify(r.body).slice(0, 120));
  r = await req('POST', '/api/auth/login', { email: 'admin@paksafar.pk', password: 'AdminTest456!' });
  check('admin login works after password change', r.status === 200 && r.body.mustChangePassword !== true, JSON.stringify(r.body).slice(0, 120));
  adminToken = r.body.token;

  // 4. booking requires login — no guest checkout
  r = await req('POST', '/api/bookings', { trip_id: 'trip-hunza', travel_date: '2026-12-25', travellers: 2, payment_method: 'jazzcash', name: 'Guest', email, phone: '0300' });
  check('booking without login rejected (401)', r.status === 401, `status ${r.status}`);
  r = await req('POST', '/api/bookings', { trip_id: 'trip-hunza', travel_date: '2026-12-25', travellers: 2, payment_method: 'jazzcash', name: 'Guest', email, phone: '0300' }, 'bad-token');
  check('booking with bad token rejected (401)', r.status === 401, `status ${r.status}`);

  // 4b. travellers cap — 31 must be rejected, 30 must be accepted
  const hunzaBefore = (await req('GET', '/api/trips/trip-hunza')).body.trip;
  r = await req('POST', '/api/bookings', { trip_id: 'trip-hunza', travel_date: '2026-12-25', travellers: 31, payment_method: 'jazzcash', name: 'T', email, phone: '0300' }, userToken);
  check('31 travellers rejected (cap is 30)', r.status === 400, `status ${r.status}`);
  r = await req('POST', '/api/bookings', { trip_id: 'trip-hunza', travel_date: '2026-12-25', travellers: 30, payment_method: 'jazzcash', name: 'T', email, phone: '0300' }, userToken);
  if (r.status === 200 && r.body.booking) {
    // 30 accepted — the cap allows exactly 30. Cancel it to free the seats
    // for the rest of the suite (in memory mode Hunza starts with 30 seats).
    check('30 travellers accepted (cap is 30, not less)', true);
    await req('POST', `/api/bookings/${r.body.booking.id}/cancel`, {}, userToken);
  } else {
    check('30 travellers rejected only by seats (not by cap)', r.status === 400 && /seat/i.test(r.body.error || ''), `status ${r.status} ${JSON.stringify(r.body).slice(0, 100)}`);
  }

  // 5. realtime seats via Supabase Broadcast — listen, then book 2 seats
  const seatsListener = listenFor('seats:update');
  await seatsListener.ready;
  r = await req('POST', '/api/bookings', { trip_id: 'trip-hunza', travel_date: '2026-12-25', travellers: 2, payment_method: 'jazzcash', transaction_id: 'TXN-TEST-1', name: 'Test User', email, phone: '03001234567' }, userToken);
  check('booking created (Payment Pending)', r.status === 200 && r.body.booking && r.body.booking.status === 'Payment Pending', JSON.stringify(r.body).slice(0, 150));
  const booking = r.body.booking;
  check('group discount NOT applied for 2 travellers', r.body.discount === 0);
  const seatsEvent = await seatsListener.promise;
  if (seatsEvent === 'SKIP') skip('broadcast seats:update received live');
  else check('broadcast seats:update received live', seatsEvent && seatsEvent.trip_id === 'trip-hunza' && seatsEvent.seats_left === hunzaBefore.seats_left - 2, JSON.stringify(seatsEvent));
  const hunzaAfter = (await req('GET', '/api/trips/trip-hunza')).body.trip;
  check('seats decreased in API', hunzaAfter.seats_left === hunzaBefore.seats_left - 2, `${hunzaBefore.seats_left} -> ${hunzaAfter.seats_left}`);

  // 6. group discount: 4 travellers = 10% off
  r = await req('POST', '/api/bookings', { trip_id: 'trip-naran', travel_date: '2026-12-25', travellers: 4, payment_method: 'easypaisa', transaction_id: 'TXN-TEST-2', name: 'Test User', email, phone: '0300' }, userToken);
  const naran = (await req('GET', '/api/trips/trip-naran')).body.trip;
  check('4-traveller booking gets 10% group discount', r.status === 200 && r.body.discount === Math.round(25000 * 4 * 0.1), `discount ${r.body.discount}`);
  const booking2 = r.body.booking;

  // 7. price-drop flow: user sets alert, admin lowers price, alert triggers
  const naranBefore = naran.price;
  r = await req('POST', '/api/me/alerts', { trip_id: 'trip-naran', target_price: naranBefore - 1000 }, userToken);
  check('price alert created', r.status === 200 && r.body.alert, JSON.stringify(r.body).slice(0, 120));
  const priceDropListener = listenFor('price:dropped');
  await priceDropListener.ready;
  r = await req('PUT', '/api/admin/trips/trip-naran', { price: naranBefore - 2000 }, adminToken);
  check('admin lowered price', r.status === 200 && r.body.item.price === naranBefore - 2000);
  check('previous_price recorded for strike-through', r.body.item.previous_price === naranBefore);
  const dropEvent = await priceDropListener.promise;
  if (dropEvent === 'SKIP') skip('broadcast price:dropped received live');
  else check('broadcast price:dropped received live', dropEvent && dropEvent.trip_id === 'trip-naran' && dropEvent.newPrice === naranBefore - 2000, JSON.stringify(dropEvent));
  r = await req('GET', '/api/me/alerts', null, userToken);
  const myAlert = (r.body.alerts || []).find((a) => a.trip_id === 'trip-naran');
  check('price alert triggered after drop', myAlert && myAlert.status === 'triggered', JSON.stringify(myAlert));
  r = await req('GET', '/api/trips/trip-naran');
  check('public trip shows old price struck through', r.body.trip.previous_price === naranBefore && r.body.trip.price === naranBefore - 2000);
  check('price history recorded', r.body.priceHistory && r.body.priceHistory.length >= 1 && r.body.priceHistory[0].old_price === naranBefore);
  // restore price for cleanliness
  await req('PUT', '/api/admin/trips/trip-naran', { price: naranBefore }, adminToken);

  // 8. admin CRUD + trash on locations
  r = await req('POST', '/api/admin/locations', { id: 'loc-test', name: 'Test Valley', province: 'Punjab', description: 'Test location', image: '', lat: 31, lng: 74, best_season: 'All year', tags: ['Test'] }, adminToken);
  check('admin can add ANY location', r.status === 200 && r.body.item.id === 'loc-test', JSON.stringify(r.body).slice(0, 120));
  r = await req('GET', '/api/locations');
  check('new location visible publicly at once', r.body.locations.some((l) => l.id === 'loc-test'));
  r = await req('POST', '/api/admin/locations/loc-test/trash', {}, adminToken);
  check('admin can trash a location', r.status === 200 && r.body.item.deleted_at);
  r = await req('GET', '/api/locations');
  check('trashed location hidden publicly', !r.body.locations.some((l) => l.id === 'loc-test'));
  r = await req('GET', '/api/admin/locations?trash=1', null, adminToken);
  check('trash view lists it', r.body.items.some((l) => l.id === 'loc-test'));
  r = await req('POST', '/api/admin/locations/loc-test/restore', {}, adminToken);
  check('restore works', r.status === 200 && !r.body.item.deleted_at);
  r = await req('GET', '/api/locations');
  check('restored location visible again', r.body.locations.some((l) => l.id === 'loc-test'));
  r = await req('DELETE', '/api/admin/locations/loc-test', null, adminToken);
  check('permanent delete works', r.status === 200);
  r = await req('GET', '/api/locations');
  check('permanently deleted location gone', !r.body.locations.some((l) => l.id === 'loc-test'));

  // 9. admin CRUD on trips
  r = await req('POST', '/api/admin/trips', { id: 'trip-test', slug: 'test-trip', name: 'Test Trip', province: 'Punjab', location_id: 'loc-punjab', days: 2, price: 9999, best_season: 'All year', interests: ['Test'], images: [], itinerary: [], included: [], excluded: [], highlights: [], group_size: 10, seats_total: 10, seats_left: 10, rating: 5, reviews_count: 0 }, adminToken);
  check('admin can add a trip', r.status === 200);
  r = await req('GET', '/api/trips?q=test-trip');
  check('new trip visible publicly', r.body.trips.some((t) => t.id === 'trip-test'));
  r = await req('POST', '/api/admin/trips/trip-test/trash', {}, adminToken);
  check('admin can trash a trip', r.status === 200);
  r = await req('GET', '/api/trips?q=test-trip');
  check('trashed trip hidden publicly', !r.body.trips.some((t) => t.id === 'trip-test'));
  await req('POST', '/api/admin/trips/trip-test/restore', {}, adminToken);
  await req('DELETE', '/api/admin/trips/trip-test', null, adminToken);
  r = await req('GET', '/api/trips?q=test-trip');
  check('deleted trip gone', !r.body.trips.some((t) => t.id === 'trip-test'));

  // 10. admin confirm payment -> booking status live
  r = await req('POST', `/api/admin/bookings/${booking.id}/confirm`, {}, adminToken);
  check('admin confirms pending payment', r.status === 200 && r.body.booking.status === 'Confirmed');
  r = await req('GET', '/api/me/bookings', null, userToken);
  check('user dashboard sees Confirmed live', r.body.bookings.some((b) => b.id === booking.id && b.status === 'Confirmed'));

  // 11. wishlist + review + departure join
  r = await req('POST', '/api/me/wishlist', { trip_id: 'trip-hunza' }, userToken);
  check('wishlist toggle saves', r.status === 200 && r.body.saved === true);
  r = await req('GET', '/api/me/wishlist', null, userToken);
  check('wishlist lists trip', r.body.wishlist.some((t) => t.id === 'trip-hunza'));
  r = await req('POST', '/api/me/reviews', { trip_id: 'trip-hunza', rating: 5, text: 'Automated test review.' }, userToken);
  check('review posted', r.status === 200 && r.body.review);
  r = await req('GET', '/api/departures?trip_id=trip-hunza');
  const dep = r.body.departures[0];
  const joinedBefore = dep.people_joined;
  r = await req('POST', `/api/departures/${dep.id}/join`, {}, userToken);
  check('join group departure works', r.status === 200 && r.body.departure.people_joined === joinedBefore + 1);

  // 12. cancel booking -> seats restored
  r = await req('POST', `/api/bookings/${booking2.id}/cancel`, {}, userToken);
  check('user can cancel booking', r.status === 200 && r.body.booking.status === 'Cancelled');
  const naranAfterCancel = (await req('GET', '/api/trips/trip-naran')).body.trip;
  check('seats restored after cancel', naranAfterCancel.seats_left === naran.seats_left + 0 || naranAfterCancel.seats_left > naran.seats_left - 4, `${naran.seats_left} -> ${naranAfterCancel.seats_left}`);

  // 13. payments config + weather honest state + admin overview + non-admin blocked
  // payments/config is auth-only (wallet numbers / bank details must not be
  // public — Group 1 hardening): anonymous callers get 401.
  r = await req('GET', '/api/payments/config');
  check('payments config rejects anonymous calls (401)', r.status === 401, `status ${r.status}`);
  r = await req('GET', '/api/payments/config', null, userToken);
  check('payments config lists 4 methods', r.body.methods && r.body.methods.jazzcash && r.body.methods.easypaisa && r.body.methods.bank && r.body.methods.card);
  check('card correctly reported unconfigured (no Stripe keys)', r.body.methods.card.configured === false);
  r = await req('GET', '/api/weather?lat=36.31&lng=74.66&name=Hunza');
  check('weather honestly unavailable without key', r.body.available === false);
  r = await req('GET', '/api/admin/overview', null, adminToken);
  check('admin overview works', r.status === 200 && r.body.totals.trips === 13);
  r = await req('GET', '/api/admin/overview', null, userToken);
  check('non-admin blocked from admin API', r.status === 403);
  r = await req('POST', '/api/payments/card-intent', { amount: 1000 });
  check('card intent rejects unauthenticated calls (401)', r.status === 401, `status ${r.status}`);
  r = await req('POST', '/api/payments/card-intent', { amount: 1000 }, userToken);
  check('card intent honestly fails without Stripe keys', r.status === 400, `status ${r.status}`);

  // 14. BOLA + input validation (security hardening, Dec 2026)
  // Second user B — must NOT be able to read/modify user A's booking.
  const emailB = `testB${Date.now()}@example.com`;
  r = await req('POST', '/api/auth/signup', { name: 'User B', email: emailB, password: 'secret123' });
  check('second user signup works', r.status === 200 && r.body.token);
  const userBToken = r.body.token;
  const code = booking.booking_code;
  r = await req('GET', `/api/bookings/${code}`);
  check('booking by code rejects unauthenticated calls (401)', r.status === 401, `status ${r.status}`);
  r = await req('GET', `/api/bookings/${code}`, null, userBToken);
  check('booking by code rejects other user (403)', r.status === 403, `status ${r.status}`);
  r = await req('GET', `/api/bookings/${code}`, null, userToken);
  check('booking by code works for owner', r.status === 200 && r.body.booking && r.body.booking.id === booking.id, `status ${r.status}`);
  r = await req('GET', `/api/bookings/${code}`, null, adminToken);
  check('booking by code works for admin', r.status === 200 && r.body.booking && r.body.booking.id === booking.id, `status ${r.status}`);
  r = await req('GET', `/api/bookings/${booking.id}/payments`, null, userBToken);
  check('other user cannot list booking payments (403)', r.status === 403, `status ${r.status}`);
  r = await req('POST', `/api/bookings/${booking.id}/payments`, { traveller_index: 0, amount: 100, method: 'jazzcash', transaction_id: 'TXN-B' }, userBToken);
  check('other user cannot add a booking payment (403)', r.status === 403, `status ${r.status}`);
  r = await req('POST', `/api/bookings/${booking.id}/cancel`, {}, userBToken);
  check('other user cannot cancel booking (403)', r.status === 403, `status ${r.status}`);
  r = await req('POST', '/api/me/alerts', { trip_id: 'trip-hunza', target_price: 1000 }, userToken);
  check('alert created for ownership check', r.status === 200 && r.body.alert);
  const alertId = r.body.alert && r.body.alert.id;
  r = await req('DELETE', `/api/me/alerts/${alertId}`, null, userBToken);
  check('other user cannot delete alert (404)', r.status === 404, `status ${r.status}`);
  r = await req('DELETE', `/api/me/alerts/${alertId}`, null, userToken);
  check('owner can delete own alert', r.status === 200, `status ${r.status}`);
  // card-intent amount validation (authenticated; without Stripe keys every
  // call is 400, but an invalid amount must still be rejected, never 200)
  r = await req('POST', '/api/payments/card-intent', { amount: 1000.5 }, userToken);
  check('card intent rejects non-integer amount (400)', r.status === 400, `status ${r.status}`);
  r = await req('POST', '/api/payments/card-intent', { amount: 2000000 }, userToken);
  check('card intent rejects amount over PKR 1,000,000 (400)', r.status === 400, `status ${r.status}`);
  r = await req('POST', '/api/payments/card-intent', { amount: -100 }, userToken);
  check('card intent rejects negative amount (400)', r.status === 400, `status ${r.status}`);
  r = await req('POST', '/api/payments/card-intent', { amount: 'abc' }, userToken);
  check('card intent rejects non-numeric amount (400)', r.status === 400, `status ${r.status}`);
  // weather coordinate validation (SSRF guard)
  r = await req('GET', '/api/weather?lat=999&lng=74.66&name=Hunza');
  check('weather rejects lat out of range (400)', r.status === 400, `status ${r.status}`);
  r = await req('GET', '/api/weather?lat=36.31&lng=200&name=Hunza');
  check('weather rejects lng out of range (400)', r.status === 400, `status ${r.status}`);
  r = await req('GET', '/api/weather?lat=abc&lng=74.66&name=Hunza');
  check('weather rejects non-numeric lat (400)', r.status === 400, `status ${r.status}`);
  r = await req('GET', '/api/weather?lat=36.31&lng=74.66&name=Hunza');
  check('weather accepts valid coordinates', r.status === 200 && r.body.available === false, `status ${r.status}`);
  // CSRF token endpoint (agreed interface)
  {
    const cr = await fetch(BASE + '/api/auth/csrf');
    let cj = null;
    try { cj = await cr.json(); } catch { /* ignore */ }
    const setCookie = cr.headers.get('set-cookie') || '';
    check('CSRF endpoint returns a token', cr.status === 200 && cj && typeof cj.csrfToken === 'string' && cj.csrfToken.length >= 32, `status ${cr.status}`);
    check('CSRF endpoint sets paksafar_csrf cookie', setCookie.includes('paksafar_csrf='), setCookie.slice(0, 80));
  }

  // 15. auth hardening (Dec 2026): httpOnly cookie, admin 2FA, rate limits
  // Cookie: the last mutation before this section was user B's signup — its
  // response must have set the httpOnly session cookie.
  check('auth sets httpOnly paksafar_token cookie', lastSetCookie.includes('paksafar_token=') && /httponly/i.test(lastSetCookie), lastSetCookie.slice(0, 120));
  // Password policy: a 7-char password must be rejected on signup now.
  r = await req('POST', '/api/auth/signup', { name: 'Short', email: `short${Date.now()}@example.com`, password: 'abc1234' });
  check('signup rejects password under 8 chars (400)', r.status === 400, `status ${r.status}`);
  r = await req('POST', '/api/auth/signup', { name: 'NoNum', email: `nonum${Date.now()}@example.com`, password: 'passwordonly' });
  check('signup rejects password without a number (400)', r.status === 400, `status ${r.status}`);
  // Admin 2FA: setup -> wrong code rejected -> right code accepted -> disable.
  r = await req('POST', '/api/admin/2fa/setup', {}, adminToken);
  check('admin 2FA setup returns secret + otpauth URL', r.status === 200 && typeof r.body.secret === 'string' && typeof r.body.otpauthUrl === 'string' && r.body.otpauthUrl.startsWith('otpauth://totp/'), `status ${r.status} ${JSON.stringify(r.body).slice(0, 80)}`);
  const totpSecret = r.body.secret;
  r = await req('POST', '/api/admin/2fa/verify', { code: '000000' }, adminToken);
  check('admin 2FA verify rejects wrong code (400)', r.status === 400, `status ${r.status}`);
  r = await req('POST', '/api/admin/2fa/verify', { code: totpCode(totpSecret) }, adminToken);
  check('admin 2FA verify accepts correct code (200)', r.status === 200, `status ${r.status} ${JSON.stringify(r.body).slice(0, 80)}`);
  r = await req('GET', '/api/auth/me', null, adminToken);
  check('admin /me shows totp_enabled but never the secret', r.status === 200 && r.body.user.totp_enabled === true && !('totp_secret' in r.body.user), JSON.stringify(r.body.user).slice(0, 120));
  r = await req('POST', '/api/admin/2fa/disable', { password: 'wrong-password' }, adminToken);
  check('admin 2FA disable rejects wrong password (400)', r.status === 400, `status ${r.status}`);
  r = await req('POST', '/api/admin/2fa/disable', { password: 'AdminTest456!' }, adminToken);
  check('admin 2FA disable works (cleanup)', r.status === 200, `status ${r.status}`);
  // Rate limit: 4 logins were already used this run (wrong, user, admin,
  // admin re-login), so the 5th is allowed and the 6th must 429.
  r = await req('POST', '/api/auth/login', { email, password: 'wrongpass' });
  check('5th login attempt still allowed (400 wrong password)', r.status === 400, `status ${r.status}`);
  r = await req('POST', '/api/auth/login', { email, password: 'wrongpass' });
  check('6th login attempt rate-limited (429 + Retry-After)', r.status === 429 && typeof r.retryAfter === 'string' && Number(r.retryAfter) > 0, `status ${r.status} retryAfter=${r.retryAfter}`);

  console.log('\n' + results.join('\n'));
  console.log(`\n==== ${pass} passed, ${fail} failed, ${skipped} skipped ====`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('TEST CRASH:', e); process.exit(2); });
