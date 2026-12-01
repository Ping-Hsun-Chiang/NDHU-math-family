-- Extensions and internal schema.
--
-- `private` holds trigger functions and internal helpers. It is NOT exposed by
-- PostgREST (only `public` is), so nothing in it can be called as an RPC.

create extension if not exists pg_trgm with schema extensions;

create schema if not exists private;

revoke all on schema private from public;
-- RLS policies evaluated as anon / authenticated may call selected helpers here.
grant usage on schema private to anon, authenticated;

comment on schema private is 'Internal helpers and trigger functions. Not exposed through the API.';
