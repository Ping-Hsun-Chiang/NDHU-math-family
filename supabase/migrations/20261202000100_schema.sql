-- Extensions and the internal schema.
--
-- `private` holds trigger functions and helpers; it is not exposed by the API.

create extension if not exists pg_trgm with schema extensions;
-- Used to send feedback notification emails (asynchronous HTTP from the database).
create extension if not exists pg_net with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

comment on schema private is 'Internal helpers and trigger functions. Not exposed through the API.';
