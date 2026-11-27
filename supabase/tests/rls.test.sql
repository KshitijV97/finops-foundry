-- pgTAP tests. Run with: supabase test db
begin;
select plan(5);

select ok(
  (select bool_and(rowsecurity) from pg_tables
   where schemaname = 'public'
     and tablename in ('members','audit_log','sync_runs','staged_records','writeback_requests')),
  'RLS is enabled on every public table'
);

-- An anonymous caller sees nothing.
set local role anon;
select is((select count(*) from public.staged_records)::int, 0, 'anon cannot read staged records');
select is((select count(*) from public.audit_log)::int, 0, 'anon cannot read audit log');
reset role;

-- The audit log cannot be rewritten, even by the table owner.
insert into public.audit_log (actor, action, target) values ('test', 'test.inserted', 'unit');
select throws_ok(
  $$ update public.audit_log set actor = 'tampered' $$,
  'audit_log is append-only',
  'audit_log rejects updates'
);
select throws_ok(
  $$ delete from public.audit_log $$,
  'audit_log is append-only',
  'audit_log rejects deletes'
);

select * from finish();
rollback;
