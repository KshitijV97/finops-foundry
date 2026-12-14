# S-28: Store findings and instance settings

status: ready
depends: [S-17]
context:
  - CLAUDE.md
  - docs/recipes.md
  - packages/insights/src/index.ts
  - packages/insights/src/types.ts
  - packages/sync-runner/src/store.ts
  - packages/sync-runner/src/supabase.ts
  - supabase/migrations/20270105000000_core.sql
  - supabase/tests/sync_runner.test.sql
docs:
  - packages/insights/README.md
  - docs/architecture.md

## Why
PRD R16. Findings must persist across runs, be readable by members, and be re-detected idempotently.
The closed-books date is a per-instance setting an owner controls.

## Acceptance criteria
- [ ] Migration adds `insight_findings` and `instance_settings` with RLS (recipe R3); pgTAP covers policies and that `anon` sees nothing
- [ ] `FindingStore` port with Memory and Supabase implementations; `upsertFindings` is idempotent on `fingerprint`
- [ ] `StagedRecordReader` port loads staged records (paged, 1000 rows) by connector and entities
- [ ] `SettingsStore.booksClosedThrough()` reads `instance_settings` key `books_closed_through`
- [ ] `detectAndStore(deps)` = load records → `detectAll` → upsert → audit `insights.detected` with counts per rule

## Implementation notes
**Migration**
```sql
create table public.insight_findings (
  id bigint generated always as identity primary key,
  fingerprint text not null unique,
  rule text not null, severity text not null check (severity in ('low','medium','high')),
  entity text not null, source_ids text[] not null, summary text not null,
  evidence jsonb not null default '{}',
  first_seen timestamptz not null default now(), last_seen timestamptz not null default now(),
  resolved_at timestamptz
);
-- RLS: select for is_member('viewer'); update for is_member('advisor'); no insert/delete policies (service role writes).
-- RLS cannot limit columns, so also: revoke update on public.insight_findings from authenticated;
--   grant update (resolved_at) on public.insight_findings to authenticated;
create table public.instance_settings (
  key text primary key, value jsonb not null, updated_at timestamptz not null default now()
);
-- RLS: select for is_member('viewer'); insert/update/delete for is_member('owner').
```
Add `create trigger audit_settings after insert or update or delete on public.instance_settings for each row execute function public.audit_row_change();` so settings changes are audited.
Value shape for the date: `{"date": "2026-11-30"}`.

**Stores (`src/store.ts`, `src/supabase.ts`)**
- `FindingStore { upsertFindings(findings: Finding[], now: Date): Promise<void> }`. Supabase:
  `upsert(rows, { onConflict: "fingerprint" })` with `last_seen = now`; never overwrite `first_seen` or `resolved_at`
  (send only the columns you mean to set).
- `StagedRecordReader { list(connector: string, entities: string[]): Promise<StagedRecord[]> }` reading
  `staged_records` with `.range(from, from + 999)` until a short page; map columns to `StagedRecord`.
- `SettingsStore { booksClosedThrough(): Promise<string | undefined> }`.
- Unit-test the Supabase classes with a small fake client object (recipe R4), not the network.

**`detectAndStore`**
```ts
export async function detectAndStore(deps: {
  reader: StagedRecordReader; findings: FindingStore; settings: SettingsStore;
  audit: AuditSink; target: string; now: () => Date; config?: Partial<InsightConfig>;
}): Promise<Result<{ count: number; byRule: Record<string, number> }, Error>>
```
Entities: `["Bill", "Invoice"]`, connector `"quickbooks-online"` (the QBO connector's `name`). `today` = `now()` as YYYY-MM-DD (UTC).

## Out of scope
- Scheduling (S-21), UI (S-24)

## Outcome
