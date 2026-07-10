-- Google Calendar access now goes through Auth0 Token Vault instead of a
-- self-managed token store, so this table is no longer needed.

drop table if exists calendar_connections;
