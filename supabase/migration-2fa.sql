-- PakSafar — admin 2FA (TOTP) + forced password change.
-- Run once in the Supabase SQL Editor (Dashboard -> SQL Editor).
-- Adds the columns the auth hardening needs on the users table.
-- Until this runs, the store's drift handling drops the unknown columns on
-- write (with a warning in the logs), so 2FA setup and the forced-change
-- flag will NOT persist in Supabase — run the migration before enabling 2FA.

alter table users add column if not exists totp_secret text;
alter table users add column if not exists totp_enabled boolean not null default false;
alter table users add column if not exists must_change_password boolean not null default false;
