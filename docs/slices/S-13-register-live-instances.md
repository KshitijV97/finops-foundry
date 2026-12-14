# S-13: Bring the live instances under the registry

status: needs-input
depends: [S-08, S-12]
context:
  - CLAUDE.md
  - infra/instances.json
  - .github/workflows/migrate-fanout.yml
  - docs/slices/S-08-migration-fanout.md
docs:
  - docs/runbook-onboarding.md

## Why
PRD R12. Today `infra/instances.json` is empty, so the 3 live clients receive no rolled-out updates.

## Needs from a human before starting
- Slugs, display names and Supabase project refs for the 3 live instances
- Decision on whether existing instances keep their repos or move to the shared app (ADR-0011)

## Acceptance criteria
- [ ] One `clients/<slug>.yaml` per live instance (no client data, only slug, display name, region, modules)
- [ ] `infra/instances.json` lists them. A test asserts every registry entry has a client YAML, and every client YAML is in the registry **except synthetic demo clients** (display name ends in `(synthetic)`, see `packages/provisioner/test/client-configs.test.ts`)
- [ ] A documented, per-instance adoption checklist: baseline (S-10) passes, schema diff against `supabase/migrations` is empty or reconciled by a migration, DB password secret exists
- [ ] Fan-out supports an `enabled: false` flag so an instance can be registered before it is adopted; a test covers that it is skipped

## Out of scope
- Changing live schemas without a reconciled migration
- Data migration between instances

## Outcome
