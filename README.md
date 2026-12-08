# PakSafar — Pakistan, One Trip at a Time 🇵🇰

A trip planning + booking website for Pakistan only — modelled on Tripora, rebuilt for Pakistani travellers: PKR pricing, JazzCash/Easypaisa payments, verified local guides, live seats and prices.

**Live site:** https://paksafar.vercel.app/

## Stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite) + Tailwind CSS + JavaScript, GSAP animations |
| Backend | Node.js + Express, served as Vercel serverless functions (`api/index.js`) — real-time via Supabase Realtime Broadcast |
| Database | **Supabase** (Postgres, free tier) — with a built-in seeded store as fallback |
| Auth | JWT + bcrypt (users stored in Supabase) |
| Maps | Leaflet + OpenStreetMap |
| Weather | OpenWeather API (free tier) |
| Payments | JazzCash / Easypaisa / Bank Transfer (manual) + Card via Stripe (test mode) |
| PDF | jsPDF itinerary downloads |

## Project layout

```
project/
├── client/            # React + Vite frontend (deploy to Vercel)
├── server/            # Express API — runs locally via `node index.js`, live as Vercel serverless via `api/index.js`
├── api/index.js        # Vercel serverless entry (exports the Express app)
├── supabase/schema.sql# Supabase tables — run once in the SQL editor
├── tests/api-test.cjs # End-to-end API test suite (58 checks)
├── .env.example       # Every env var, explained
└── vercel.json        # Vercel deploy config
```

## Run locally

```bash
# 1. copy env and fill in your keys (or leave empty for the seeded demo store)
cp .env.example .env

# 2. install + start the API (port 5000)
cd server && npm install && node index.js

# 3. in a second terminal, start the frontend (port 5173)
cd client && npm install && npm run dev
```

Open http://localhost:5173. Admin login: `admin@paksafar.pk` / the `ADMIN_PASSWORD` you set in env (change the password after first login).

## Supabase setup (free)

1. Create a free project at https://supabase.com/dashboard
2. In the SQL editor, run `supabase/schema.sql` (creates locations, trips, bookings, users, reviews, guides, promo_codes, price_alerts, price_history, group_departures — all with soft-delete `deleted_at` for the trash feature).
3. Paste into `.env` (server) and Vercel env vars:
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`
4. Restart the server — `/api/health` will report `"db": "supabase"`.

Until Supabase keys are set, the server runs on a built-in seeded store (13 real trips, 7 locations, 6 guides) so the whole site works end-to-end. The health endpoint always reports which mode is active — it never pretends Supabase is connected when it is not.

## Deployment

### Frontend + backend — Vercel (free, Hobby)
Both run on the same Vercel project — the frontend is the Vite build, the API is `api/index.js` (the Express app as a serverless function, same origin so no CORS issues).
1. Import this repo / folder as a Vite project (root: `project/`, output: `client/dist`).
2. Set the env vars on the Vercel project (server: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`; client: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` — anon key only).
3. `VITE_API_URL` stays empty — the frontend calls `/api/...` on the same origin.
4. Deploy. `/api/health` must report `"db": "supabase"` (never `"memory"` in production).

## Payments — what is live vs test

| Method | Status |
|---|---|
| JazzCash | Manual / sandbox — traveller pays to the wallet number, enters the transaction ID; booking stays **Payment Pending** until the admin confirms it. |
| Easypaisa | Same manual flow as JazzCash. |
| Bank Transfer | Same manual flow. |
| Card (Stripe) | **Test mode code is wired** (PaymentIntent + Stripe Elements). It only activates when `STRIPE_SECRET_KEY` + `STRIPE_PUBLISHABLE_KEY` (test keys) are set. Without keys the card option is shown as unavailable — never faked. Test card: 4242 4242 4242 4242. |

## Features

- **Dynamic content** — every trip, location, price and itinerary comes from the database via the API. No hardcoded trips in the frontend.
- **Real-time** — Supabase Realtime Broadcast: seat changes, price drops, booking-status changes and admin edits; the public site updates without refresh. (No Socket.io — serverless functions can't hold persistent connections.)
- **Price drops** — price history is tracked; a lowered price shows the old price struck through + a “Price Dropped” badge, and users with alerts are notified live.
- **Price-drop alerts** — set a target price on any trip; get notified when it falls below it.
- **Admin dashboard** — full CRUD for trips, locations, bookings, users, reviews, guides, promos, group departures and alerts, **with trash** (soft-delete → restore → permanent delete). Add any location, delete anything.
- **Travellers selector** — up to **30 people** everywhere (+/- buttons and typed number). The old 8-person cap is gone, enforced on both client and server.
- **Pricing placement** — price is prominent right under the title on cards and at the top of the sticky booking card on detail pages.
- **Smart Trip Planner** — province, days, travellers, budget, style, interests → a day-by-day plan with a PKR budget breakdown and a “Make it cheaper” option.
- **Trip Buddy** — join a group departure and split the cost; per-person price updates live.
- **Guide marketplace** — verified local guides with PKR per-day rates.
- **Urdu / English toggle** — main UI text translated, RTL layout for Urdu.
- **Budget calculator** — sliders for travellers, hotel class, days → live PKR total + per-person split.
- **Live weather** — OpenWeather per destination; honest “unavailable” state without a key (never fake weather).
- **Responsive** — verified at 320 / 360 / 390 / 540 / 720 / 768 / 1024 / 1280 / 1440 / 1920 / 2560 px (see `tests/`).

## Tests

```bash
# API end-to-end (58 checks: auth, bookings, caps, discounts, price drops,
# alerts, admin CRUD + trash, realtime broadcast events, payments honesty)
# The 2 realtime live checks need SUPABASE_URL + SUPABASE_ANON_KEY in env;
# without them they are SKIPPED (memory mode has no realtime backend).
cd project && NODE_PATH=$PWD/server/node_modules node tests/api-test.cjs
```

Responsive checks: `node /tmp/responsive-test/test.js` (needs a stock Chromium; the Hatch build requires a WebGL policy file).

## Admin credentials (change after first login)

- Email: `admin@paksafar.pk`
- Password: the `ADMIN_PASSWORD` from env (never commit a real password)
