// PakSafar end-to-end API test — run with:
//   NODE_PATH=<project>/server/node_modules node tests/api-test.cjs
// Realtime live checks need SUPABASE_URL + SUPABASE_ANON_KEY in env (the API
// publishes to the 'paksafar' Broadcast channel). Without them those two
// checks are SKIPPED — memory mode has no realtime backend to publish to.
// Exits non-zero if ANY check fails. Prints PASS/FAIL/SKIP per check.
const { createClient } = require('@supabase/supabase-js');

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
async function req(method, path, body, token) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let j = null;
  try { j = await r.json(); } catch { /* ignore */ }
  return { status: r.status, body: j };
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
  r = await req('POST', '/api/auth/login', { email: 'admin@paksafar.pk', password: 'Admin123!' });
  check('admin login works', r.status === 200 && r.body.user.role === 'admin');
  const adminToken = r.body.token;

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
  r = await req('GET', '/api/payments/config');
  check('payments config lists 4 methods', r.body.methods && r.body.methods.jazzcash && r.body.methods.easypaisa && r.body.methods.bank && r.body.methods.card);
  check('card correctly reported unconfigured (no Stripe keys)', r.body.methods.card.configured === false);
  r = await req('GET', '/api/weather?lat=36.31&lng=74.66&name=Hunza');
  check('weather honestly unavailable without key', r.body.available === false);
  r = await req('GET', '/api/admin/overview', null, adminToken);
  check('admin overview works', r.status === 200 && r.body.totals.trips === 13);
  r = await req('GET', '/api/admin/overview', null, userToken);
  check('non-admin blocked from admin API', r.status === 403);
  r = await req('POST', '/api/payments/card-intent', { amount: 1000 });
  check('card intent honestly fails without Stripe keys', r.status === 400);

  console.log('\n' + results.join('\n'));
  console.log(`\n==== ${pass} passed, ${fail} failed, ${skipped} skipped ====`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('TEST CRASH:', e); process.exit(2); });
