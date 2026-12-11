-- pgTAP tests for S-04 (sync runner storage + Vault token RPCs). Run with: supabase test db
begin;
select plan(9);

select has_column('public', 'sync_runs', 'next_cursor', 'sync_runs stores the next cursor');

-- Only the server-side service role can touch Vault secrets.
select ok(
  not has_function_privilege('anon', 'public.vault_secret_get(text)', 'execute'),
  'anon cannot read vault secrets'
);
select ok(
  not has_function_privilege('authenticated', 'public.vault_secret_get(text)', 'execute'),
  'signed-in users cannot read vault secrets'
);
select ok(
  not has_function_privilege('authenticated', 'public.vault_secret_set(text, text)', 'execute'),
  'signed-in users cannot write vault secrets'
);
select ok(
  has_function_privilege('service_role', 'public.vault_secret_set(text, text)', 'execute'),
  'service_role can write vault secrets'
);

-- Round trip, then overwrite in place (one secret per name, no duplicates).
select public.vault_secret_set('pgtap_tokens', '{"v":1}');
select public.vault_secret_set('pgtap_tokens', '{"v":2}');
select is(public.vault_secret_get('pgtap_tokens'), '{"v":2}', 'set then get returns latest value');
select is(
  (select count(*) from vault.secrets where name = 'pgtap_tokens')::int, 1,
  'updating a secret does not duplicate it'
);

select throws_ok(
  $$ select public.vault_secret_set('Bad Name;', 'x') $$,
  'invalid secret name',
  'secret names are validated'
);

-- Writes are audited, without the secret value.
select ok(
  (select count(*) = 2 and bool_and(detail::text not like '%"v"%')
   from public.audit_log where action = 'vault.secret.set' and target = 'pgtap_tokens'),
  'vault writes are audited without the value'
);

select * from finish();
rollback;
