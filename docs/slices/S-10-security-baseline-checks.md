# S-10: Reusable security baseline checks for any instance

status: ready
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
- [ ] `supabase/tests/baseline.test.sql` asserts, schema-wide (not per named table): RLS enabled on every `public` table; no `public` function executable by `anon` unless allow-listed; every `security definer` function sets `search_path`; no table grants `insert/update/delete` to `anon`
- [ ] The checks pass on this repo's schema and fail on a fixture migration that breaks each rule (one negative case per rule)
- [ ] `scripts/baseline-report.mjs` runs the same SQL against a connection string from the environment and prints a pass/fail table, read-only (`set transaction read only`)
- [ ] Runbook section explains how the founder runs it against an existing instance

## Out of scope
- Fixing findings in existing instances (S-11 recommends, a human decides)
- Performance checks (S-11)

## Outcome
