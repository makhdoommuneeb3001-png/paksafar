-- PakSafar — Row Level Security (RLS) for Supabase
-- Run this AFTER schema-part1.sql, schema-part2.sql and schema-part3.sql
-- (Dashboard → SQL Editor → New query → paste → Run).
-- The API uses the SERVICE ROLE key server-side, which bypasses RLS, so the
-- app keeps working exactly as before. RLS protects the tables from direct
-- client access: the public can only READ trips/locations/guides/reviews,
-- and only the server (service role) can write anything.

-- ============ ENABLE RLS ON ALL TABLES ============
alter table locations enable row level security;
alter table trips enable row level security;
alter table price_history enable row level security;
alter table users enable row level security;
alter table bookings enable row level security;
alter table reviews enable row level security;
alter table guides enable row level security;
alter table promo_codes enable row level security;
alter table price_alerts enable row level security;
alter table group_departures enable row level security;
alter table payments enable row level security; -- created by migration-payments.sql; was missing (added 2026-12-09)

-- ============ SERVICE ROLE: full access on every table (explicit) ============
drop policy if exists "service full access" on locations;
create policy "service full access" on locations for all to service_role using (true) with check (true);
drop policy if exists "service full access" on trips;
create policy "service full access" on trips for all to service_role using (true) with check (true);
drop policy if exists "service full access" on price_history;
create policy "service full access" on price_history for all to service_role using (true) with check (true);
drop policy if exists "service full access" on users;
create policy "service full access" on users for all to service_role using (true) with check (true);
drop policy if exists "service full access" on bookings;
create policy "service full access" on bookings for all to service_role using (true) with check (true);
drop policy if exists "service full access" on reviews;
create policy "service full access" on reviews for all to service_role using (true) with check (true);
drop policy if exists "service full access" on guides;
create policy "service full access" on guides for all to service_role using (true) with check (true);
drop policy if exists "service full access" on promo_codes;
create policy "service full access" on promo_codes for all to service_role using (true) with check (true);
drop policy if exists "service full access" on price_alerts;
create policy "service full access" on price_alerts for all to service_role using (true) with check (true);
drop policy if exists "service full access" on group_departures;
create policy "service full access" on group_departures for all to service_role using (true) with check (true);
drop policy if exists "service full access" on payments;
create policy "service full access" on payments for all to service_role using (true) with check (true);

-- ============ PUBLIC READ (anyone can read public content, nothing else) ============
drop policy if exists "public read" on locations;
create policy "public read" on locations for select to anon, authenticated using (true);
drop policy if exists "public read" on trips;
create policy "public read" on trips for select to anon, authenticated using (true);
drop policy if exists "public read" on guides;
create policy "public read" on guides for select to anon, authenticated using (true);
drop policy if exists "public read" on price_history;
create policy "public read" on price_history for select to anon, authenticated using (true);
drop policy if exists "public read" on group_departures;
create policy "public read" on group_departures for select to anon, authenticated using (true);
-- reviews: only approved ones are publicly readable
drop policy if exists "public read approved" on reviews;
create policy "public read approved" on reviews for select to anon, authenticated using (approved = true);
