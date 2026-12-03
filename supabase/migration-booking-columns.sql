-- PakSafar — missing columns found by the Sir's-round audit (2026-12-03)
-- The server code sends these fields on every write, but the original schema
-- never created the columns, so every booking create (and any trip create
-- that includes a description) fails on live Supabase with:
--   "Could not find the 'traveller_email' column of 'bookings' in the schema cache"
-- Run once in the Supabase SQL Editor (Dashboard → SQL Editor → New query).
-- Safe to re-run: ADD COLUMN IF NOT EXISTS.
-- Until this runs, the API retries writes without the missing columns
-- (see server/src/lib/store.js) so bookings still work — but the booker's
-- name/email/phone are then only in the users table, not on the booking row.

alter table bookings add column if not exists traveller_name text default '';
alter table bookings add column if not exists traveller_email text default '';
alter table bookings add column if not exists traveller_phone text default '';
alter table trips add column if not exists description text default '';
