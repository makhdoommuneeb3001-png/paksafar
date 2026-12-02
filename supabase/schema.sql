-- PakSafar — Supabase schema (Postgres)
-- Run this in the Supabase SQL editor (Dashboard → SQL Editor → New query).
-- Free tier is enough for this project.
-- All tables use soft-delete via `deleted_at` (NULL = live, timestamp = in trash).
-- The API uses the SERVICE ROLE key server-side, so RLS is not required for
-- the app to work; enable RLS + policies later if the client ever talks to
-- Supabase directly.

create extension if not exists pgcrypto;

-- ============ LOCATIONS (provinces / regions / destinations) ============
create table if not exists locations (
  id text primary key,
  name text not null,
  province text not null,
  description text default '',
  image text default '',
  lat double precision,
  lng double precision,
  best_season text default '',
  tags jsonb default '[]'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);

-- ============ TRIPS ============
create table if not exists trips (
  id text primary key,
  slug text unique not null,
  name text not null,
  location_id text references locations(id),
  province text not null,
  days int not null default 1,
  price int not null,                 -- current price in PKR (per person)
  previous_price int,                 -- set when price drops: old price shown struck-through
  rating numeric(3,1) default 4.5,
  reviews_count int default 0,
  best_season text default '',
  interests jsonb default '[]'::jsonb,
  images jsonb default '[]'::jsonb,
  itinerary jsonb default '[]'::jsonb, -- [{day, title, activities: []}]
  included jsonb default '[]'::jsonb,
  excluded jsonb default '[]'::jsonb,
  highlights jsonb default '[]'::jsonb,
  group_size int default 12,
  seats_total int default 20,
  seats_left int default 20,
  road_status text default '',
  culture_tips jsonb default '[]'::jsonb,
  emergency jsonb default '{}'::jsonb, -- {hospital, police, helpline}
  faqs jsonb default '[]'::jsonb,       -- [{q, a}]
  free_cancellation boolean default true,
  pickup text default '',
  languages jsonb default '["Urdu","English"]'::jsonb,
  deal_of_week boolean default false,
  coordinates jsonb default '{}'::jsonb, -- {lat, lng}
  stops jsonb default '[]'::jsonb,       -- [{name, lat, lng}]
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);
create index if not exists trips_province_idx on trips (province);
create index if not exists trips_price_idx on trips (price);

-- ============ PRICE HISTORY (price-drop tracking) ============
create table if not exists price_history (
  id text primary key,
  trip_id text references trips(id) on delete cascade,
  old_price int not null,
  new_price int not null,
  changed_at timestamptz default now()
);
create index if not exists price_history_trip_idx on price_history (trip_id);

-- ============ USERS ============
create table if not exists users (
  id text primary key,
  name text not null,
  email text unique not null,
  password_hash text not null,
  phone text default '',
  role text default 'user',           -- 'user' or 'admin'
  wishlist jsonb default '[]'::jsonb, -- [trip_id]
  blocked boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);

-- ============ BOOKINGS ============
create table if not exists bookings (
  id text primary key,
  booking_code text unique not null,
  user_id text references users(id),
  trip_id text references trips(id),
  trip_name text default '',
  trip_image text default '',
  travel_date date,
  travellers int not null default 1,
  guide_id text,
  amount int not null,                -- total PKR actually charged
  discount int default 0,             -- PKR discount applied (group discount etc.)
  payment_method text default '',     -- jazzcash | easypaisa | bank | card
  transaction_id text default '',
  status text default 'Payment Pending', -- 'Payment Pending' | 'Confirmed' | 'Cancelled'
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);
create index if not exists bookings_user_idx on bookings (user_id);
create index if not exists bookings_trip_idx on bookings (trip_id);

-- ============ REVIEWS ============
create table if not exists reviews (
  id text primary key,
  trip_id text references trips(id) on delete cascade,
  user_id text references users(id),
  user_name text default 'Traveller',
  rating int not null default 5,
  text text default '',
  photos jsonb default '[]'::jsonb,
  approved boolean default true,
  created_at timestamptz default now(),
  deleted_at timestamptz
);
create index if not exists reviews_trip_idx on reviews (trip_id);

-- ============ GUIDES ============
create table if not exists guides (
  id text primary key,
  name text not null,
  photo text default '',
  region text default '',
  languages jsonb default '["Urdu","English"]'::jsonb,
  rating numeric(3,1) default 4.8,
  rate_per_day int default 5000,      -- PKR per day
  verified boolean default true,
  bio text default '',
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);

-- ============ PROMO CODES ============
create table if not exists promo_codes (
  id text primary key,
  code text unique not null,
  discount_pct int not null default 10,
  expiry date,
  usage_count int default 0,
  active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);

-- ============ PRICE ALERTS ============
create table if not exists price_alerts (
  id text primary key,
  user_id text references users(id),
  trip_id text references trips(id),
  target_price int not null,
  status text default 'active',      -- 'active' | 'triggered'
  created_at timestamptz default now(),
  deleted_at timestamptz
);

-- ============ GROUP DEPARTURES (Trip Buddy) ============
create table if not exists group_departures (
  id text primary key,
  trip_id text references trips(id) on delete cascade,
  travel_date date,
  people_joined int default 1,
  max_size int default 12,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);
