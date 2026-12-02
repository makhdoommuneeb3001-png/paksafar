# PakSafar — Pakistan, One Trip at a Time 🇵🇰

A trip planning + booking website for Pakistan only — modelled on Tripora, rebuilt for Pakistani travellers: PKR pricing, JazzCash/Easypaisa payments, verified local guides, live seats and prices.

**Live site:** _(deploy pending — see “Deployment” below)_

## Stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite) + Tailwind CSS + JavaScript, GSAP animations |
| Backend | Node.js + Express + Socket.io (real-time) |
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
├── server/            # Express API + Socket.io (deploy to Render)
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

Open http://localhost:5173. Admin login: `admin@paksafar.pk` / `Admin123!` (change the password after first login).

## Supabase setup (free)

1. Create a free project at https://supabase.com/dashboard
2. In the SQL editor, run `supabase/schema.sql` (creates locations, trips, bookings, users, reviews, guides, promo_codes, price_alerts, price_history, group_departures — all with soft-delete `deleted_at` for the trash feature).
3. Paste into `.env` (server) and Vercel env vars:
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`
4. Restart the server — `/api/health` will report `"db": "supabase"`.

Until Supabase keys are set, the server runs on a built-in seeded store (13 real trips, 7 locations, 6 guides) so the whole site works end-to-end. The health endpoint always reports which mode is active — it never pretends Supabase is connected when it is not.

## Deployment

### Frontend — Vercel (free)
1. Connect your Vercel account (see below).
2. Import this repo / folder as a Vite project (root: `project/`, output: `client/dist`).
3. Set env var `VITE_API_URL` to your deployed backend URL.
4. Deploy.

### Backend — Render (free)
1. Create a free Render web service from `project/server`.
2. Start command: `node index.js`. Set all env vars from `.env.example`.
3. Point `VITE_API_URL` at the Render URL.

## Payments — what is live vs test

| Method | Status |
|---|---|
| JazzCash | Manual / sandbox — traveller pays to the wallet number, enters the transaction ID; booking stays **Payment Pending** until the admin confirms it. |
| Easypaisa | Same manual flow as JazzCash. |
| Bank Transfer | Same manual flow. |
| Card (Stripe) | **Test mode code is wired** (PaymentIntent + Stripe Elements). It only activates when `STRIPE_SECRET_KEY` + `STRIPE_PUBLISHABLE_KEY` (test keys) are set. Without keys the card option is shown as unavailable — never faked. Test card: 4242 4242 4242 4242. |

## Features

- **Dynamic content** — every trip, location, price and itinerary comes from the database via the API. No hardcoded trips in the frontend.
- **Real-time** — Socket.io broadcasts seat changes, price drops, booking-status changes and admin edits; the public site updates without refresh.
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
# alerts, admin CRUD + trash, realtime socket events, payments honesty)
cd project && NODE_PATH=$PWD/client/node_modules node tests/api-test.cjs
```

Responsive checks: `node /tmp/responsive-test/test.js` (needs a stock Chromium; the Hatch build requires a WebGL policy file).

## Admin credentials (change after first login)

- Email: `admin@paksafar.pk`
- Password: `Admin123!` (or `ADMIN_PASSWORD` from env)
