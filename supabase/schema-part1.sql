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
  group_size int default 30,
  seats_total int default 30,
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
