-- Safe to run whether or not you already executed the original schema.sql.
-- Adds org-awareness so the B2B app (v0-hotel-booking-site-b2b) can share
-- this same bookings table.

alter table bookings add column if not exists org_id text;
alter table bookings add column if not exists booked_by_sub text;

create index if not exists bookings_org_id_idx on bookings(org_id);
