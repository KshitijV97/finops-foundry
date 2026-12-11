# S-04: Persist sync runs to Supabase

status: done
depends: [S-03]
context:
  - CLAUDE.md
  - packages/core/src/connector.ts
  - supabase/migrations/20270105000000_core.sql
docs:
  - docs/architecture.md
  - docs/runbook-onboarding.md

## Why
PRD R3, R8.

## Acceptance criteria
- [x] New package `@atc/sync-runner`: runs a Connector, upserts records into `staged_records`, opens/closes a `sync_runs` row, stores next cursor
- [x] Storage behind a `SyncStore` port with in-memory fake for tests
- [x] A Supabase implementation using supabase-js, unit-tested with a fake client
- [x] `SupabaseVaultTokenStore` implements TokenStore via Vault RPC
- [x] Failed runs set status failed with error text

## Out of scope
- Scheduling (use Supabase cron later)

## Outcome
`@atc/sync-runner` ships `runSync`, the `SyncStore` port (memory + Supabase), `SupabaseVaultTokenStore`
and `SupabaseAuditSink`. Migration adds `sync_runs.next_cursor` and service-role-only Vault RPCs
(pgTAP-tested). The cursor advances only after persisting (ADR-0009). Stale cursors (>29 days) force a full load.

