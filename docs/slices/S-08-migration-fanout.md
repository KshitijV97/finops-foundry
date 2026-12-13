# S-08: Migration fan-out across instances

status: done
depends: [S-06]
context:
  - CLAUDE.md
  - .github/workflows/migrate-fanout.yml
  - infra/instances.json
docs:
  - docs/runbook-onboarding.md

## Why
PRD R7.

## Acceptance criteria
- [x] Workflow builds a matrix from infra/instances.json
- [x] Each job links the project and runs `supabase db push`
- [x] Fan-out runs only after the test job passes; one failing instance does not stop others
- [ ] ~~Verified with two sandbox instances~~ moved to S-09 (needs real projects and a human)

## Out of scope
- Rollbacks

## Outcome
- Matrix built by `buildMigrationMatrix` (`packages/provisioner/src/migration-matrix.ts`) with
  validation; CLI `pnpm -s migration-matrix`.
- Workflow hardened: runs only on successful CI for pushes from this repo, checks out the tested
  sha, read-only token, per-instance concurrency, no expression interpolation in scripts,
  missing-secret check, dry-run preview before `db push`, step summary.
- Contract test on the workflow YAML; docs in runbook ("Rolling out an update") and architecture.
- Two-sandbox verification moved to S-09.
