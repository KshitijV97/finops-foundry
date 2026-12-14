# S-10: Reusable security baseline checks for any instance

status: done
depends: []
context:
  - CLAUDE.md
  - supabase/migrations/20270105000000_core.sql
  - supabase/tests/rls.test.sql
docs:
  - docs/architecture.md
  - docs/runbook-onboarding.md

## Why
PRD R9. The review of existing instances (S-11) needs a repeatable, objective check, not opinion. The same checks then guard every new instance.

## Acceptance criteria
- [x] `supabase/tests/baseline.test.sql` asserts, schema-wide (not per named table): RLS enabled on every `public` table; no `public` function executable by `anon` unless allow-listed; every `security definer` function sets `search_path`; no table grants `insert/update/delete` to `anon`
- [x] The checks pass on this repo's schema and fail on a fixture migration that breaks each rule (one negative case per rule)
- [x] `scripts/baseline-report.mjs` runs the same SQL against a connection string from the environment and prints a pass/fail table, read-only (`set transaction read only`)
- [x] Runbook section explains how the founder runs it against an existing instance

## Out of scope
- Fixing findings in existing instances (S-11 recommends, a human decides)
- Performance checks (S-11)

## Outcome
- Checks: `scripts/baseline/checks.mjs` (single source) → generated `supabase/tests/baseline.test.sql`
  (4 positive + 4 negative assertions) and `scripts/baseline-report.mjs` (`pnpm baseline:report`).
- Running the checks on this repo's own schema found real issues from Supabase default grants:
  `anon` could insert/update/delete/truncate all 5 tables and execute 2 trigger functions.
  Fixed by `20270115000000_security_baseline.sql` (ADR-0012); `is_member` is allow-listed.
- Verified locally on Postgres 16 with Supabase-like roles and default privileges:
  - before the migration: 2 checks fail; after: all pass
  - every fixture is caught
  - anon RLS reads, the Vault RPCs and triggers still work
  - new objects get the safe defaults
  - the report exits 0 / 1 / 2 as documented
  - the generated pgTAP file runs with all 8 assertions ok
  The CI `database` job runs it on real Supabase.
- Runbook "Checking an instance's security"; architecture section.
