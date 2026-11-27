# S-04: Persist sync runs to Supabase

status: ready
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
- [ ] New package `@atc/sync-runner`: runs a Connector, upserts records into `staged_records`, opens/closes a `sync_runs` row, stores next cursor
- [ ] Storage behind a `SyncStore` port with in-memory fake for tests
- [ ] A Supabase implementation using supabase-js, unit-tested with a fake client
- [ ] `SupabaseVaultTokenStore` implements TokenStore via Vault RPC
- [ ] Failed runs set status failed with error text

## Out of scope
- Scheduling (use Supabase cron later)

## Outcome

