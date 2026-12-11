-- S-04: persist sync runs and keep QBO OAuth tokens in Supabase Vault.

-- `cursor_since` = cursor a run started from; `next_cursor` = where the next run resumes.
-- Only set when a run finishes ok, after its records are stored, so failures never skip data.
alter table public.sync_runs add column next_cursor text;
create index sync_runs_latest_ok on public.sync_runs (connector, finished_at desc)
  where status = 'ok';

-- Vault access for the sync runner (SupabaseVaultTokenStore). Secrets are encrypted at rest by
-- Vault and never stored in public tables. Only service_role (server-side) may call these.
create extension if not exists supabase_vault with schema vault;

create or replace function public.vault_secret_get(secret_name text)
returns text language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret from vault.decrypted_secrets s where s.name = secret_name;
$$;

create or replace function public.vault_secret_set(secret_name text, secret_value text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  existing uuid;
begin
  if secret_name !~ '^[a-z0-9_]{1,64}$' then
    raise exception 'invalid secret name';
  end if;
  select s.id into existing from vault.secrets s where s.name = secret_name;
  if existing is null then
    perform vault.create_secret(secret_value, secret_name);
  else
    perform vault.update_secret(existing, secret_value);
  end if;
  -- Audit the write (PRD R8), never the value.
  insert into public.audit_log (actor, action, target, detail)
  values (coalesce(auth.uid()::text, 'system'), 'vault.secret.set', secret_name, '{}');
end;
$$;

revoke all on function public.vault_secret_get(text) from public, anon, authenticated;
revoke all on function public.vault_secret_set(text, text) from public, anon, authenticated;
grant execute on function public.vault_secret_get(text) to service_role;
grant execute on function public.vault_secret_set(text, text) to service_role;
