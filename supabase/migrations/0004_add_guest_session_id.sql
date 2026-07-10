-- Safe to run whether or not you already executed the original schema.sql.
-- Correlates a guest booking with the browser session that created it, so it
-- can be claimed once the guest registers a passkey and completes the
-- native-to-web session transfer (see app/api/bookings/claim-guest).

alter table bookings add column if not exists guest_session_id uuid;

create index if not exists bookings_guest_session_id_idx on bookings(guest_session_id);
