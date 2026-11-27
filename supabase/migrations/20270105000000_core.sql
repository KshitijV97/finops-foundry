-- Core schema for every client instance (one Supabase project per client, ADR-0002).
-- Applied to all instances by the migration fan-out workflow.

-- Who can see the client's data inside their own instance.
create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'advisor', 'viewer')),
  created_at timestamptz not null default now()
);
alter table public.members enable row level security;

create or replace function public.is_member(min_role text default 'viewer')
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.members m
    where m.user_id = auth.uid()
      and case min_role
            when 'viewer' then true
            when 'advisor' then m.role in ('advisor', 'owner')
            when 'owner' then m.role = 'owner'
          end
  );
$$;

create policy members_read on public.members for select using (public.is_member('viewer'));
create policy members_admin on public.members for all using (public.is_member('owner'));

-- Append-only audit log: no update/delete policies, and a trigger blocks both.
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  target text not null,
  detail jsonb not null default '{}'
);
alter table public.audit_log enable row level security;
create policy audit_read on public.audit_log for select using (public.is_member('advisor'));

create or replace function public.audit_log_immutable() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end;
$$;
create trigger audit_log_no_update before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();

-- Sync bookkeeping for alerting ("data stale > 24h") and lineage.
create table public.sync_runs (
  id bigint generated always as identity primary key,
  connector text not null,
  mode text not null check (mode in ('full', 'cdc')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  record_count integer,
  status text not null default 'running' check (status in ('running', 'ok', 'failed')),
  error text,
  cursor_since text
);
alter table public.sync_runs enable row level security;
create policy sync_runs_read on public.sync_runs for select using (public.is_member('viewer'));

-- Raw staged records from any connector; dashboards read typed views built on top.
create table public.staged_records (
  connector text not null,
  entity text not null,
  source_id text not null,
  updated_at timestamptz,
  deleted boolean not null default false,
  payload jsonb not null,
  sync_run_id bigint references public.sync_runs (id),
  primary key (connector, entity, source_id)
);
alter table public.staged_records enable row level security;
create policy staged_read on public.staged_records for select using (public.is_member('viewer'));

-- Write-backs to QuickBooks wait here for human approval (ADR-0003).
create table public.writeback_requests (
  id bigint generated always as identity primary key,
  connector text not null,
  entity text not null,
  payload jsonb not null,
  requested_by text not null,
  approved_by uuid references auth.users (id),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'applied', 'failed')),
  created_at timestamptz not null default now()
);
alter table public.writeback_requests enable row level security;
create policy wb_read on public.writeback_requests for select using (public.is_member('advisor'));
create policy wb_approve on public.writeback_requests for update using (public.is_member('owner'));

-- Every change to these tables lands in audit_log automatically.
create or replace function public.audit_row_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (actor, action, target, detail)
  values (
    coalesce(auth.uid()::text, 'system'),
    lower(tg_table_name || '.' || tg_op),
    tg_table_name,
    jsonb_build_object('new', to_jsonb(new), 'old', to_jsonb(old))
  );
  return coalesce(new, old);
end;
$$;
create trigger audit_members after insert or update or delete on public.members
  for each row execute function public.audit_row_change();
create trigger audit_writebacks after insert or update on public.writeback_requests
  for each row execute function public.audit_row_change();

-- QuickBooks OAuth tokens live in Supabase Vault (encrypted at rest), never in tables.
-- See docs/architecture.md#secrets.
