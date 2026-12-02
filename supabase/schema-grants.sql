-- PakSafar — Grants for Supabase roles
-- Run this in the Supabase SQL Editor AFTER the 3 schema parts + schema-rls.sql.
-- Why: tables made by raw SQL have no permissions by default. RLS policies
-- alone are not enough — the roles also need the table-level GRANT, otherwise
-- even public reads fail with "permission denied for table".
-- Safe by design: anon/authenticated only get SELECT on the public tables,
-- and RLS policies still decide which rows they can see. All writes stay
-- with the server (service role) only.

grant usage on schema public to anon, authenticated, service_role;

-- Public tables: anyone may read (RLS policies still filter the rows)
grant select on locations, trips, guides, reviews, price_history, group_departures
  to anon, authenticated;

-- Server (service role): full access on every table
grant all on all tables in schema public to service_role;

-- Future tables created later: same grants automatically
alter default privileges in schema public grant all on tables to service_role;
