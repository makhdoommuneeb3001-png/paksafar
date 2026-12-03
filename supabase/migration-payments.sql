-- PakSafar — payments table (per-person split payments)
-- Sir's requirement (2026-12-03): a booking's payment must be recorded PER
-- PERSON against that person's share, and the backend must REJECT any payment
-- larger than the person's remaining share (strict). Total paid can never
-- exceed the booking total.
--
-- Run once in the Supabase SQL Editor (Dashboard → SQL Editor → New query),
-- or via the /pg/query endpoint with the service_role key.
-- Safe to re-run: CREATE TABLE IF NOT EXISTS + IF NOT EXISTS indexes.
-- RLS: the API uses the SERVICE ROLE key server-side, which bypasses RLS,
-- so no policies are needed for the app to work (same as the other tables).

create table if not exists payments (
  id text primary key,
  booking_id text references bookings(id) on delete cascade,
  booking_code text default '',
  traveller_index int not null default 0,   -- 0-based: which traveller of the booking paid
  traveller_name text default '',
  amount int not null,                      -- PKR, must be > 0 and <= that traveller's remaining share
  method text not null default 'jazzcash',  -- jazzcash | easypaisa | bank | card
  transaction_id text default '',
  status text not null default 'pending',   -- pending | verified | rejected
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);
create index if not exists payments_booking_idx on payments (booking_id);
create index if not exists payments_status_idx on payments (status);
