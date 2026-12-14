-- S-10: bring the schema in line with the security baseline (scripts/baseline/checks.mjs).
-- Supabase's default privileges grant every new public table and function to `anon` (anyone
-- holding the public anon key). RLS already blocks those rows, but the baseline asks for a second
-- wall: anon gets no write grants and no functions it does not need.

-- Tables: anon never writes. TRUNCATE bypasses RLS, so signed-in users lose it too.
revoke insert, update, delete, truncate on all tables in schema public from anon;
revoke truncate on all tables in schema public from authenticated;
alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon;
alter default privileges in schema public revoke truncate on tables from authenticated;

-- Functions: not executable by default. Trigger functions need no EXECUTE grant to fire.
-- PUBLIC's EXECUTE is a built-in *global* default, which a per-schema revoke cannot remove;
-- Supabase's anon grant is per-schema. Both apply to objects later migrations create.
revoke execute on all functions in schema public from public, anon;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;

-- RLS policies call is_member() as the querying role, so every API role keeps it
-- (allow-listed in the baseline; for anon it always returns false).
grant execute on function public.is_member(text) to anon, authenticated, service_role;
