# S-06: One-command provisioning

status: done
depends: [S-01]
context:
  - CLAUDE.md
  - packages/provisioner/src/plan.ts
  - packages/provisioner/src/executor.ts
docs:
  - docs/runbook-onboarding.md

## Why
PRD R5, R8.

## Acceptance criteria
- [x] Client YAML validated; non-Canadian regions rejected
- [x] Pure plan, dry run by default
- [x] Idempotent ensure-adapters for GitHub, Supabase, Vercel
- [x] Stops on first failure, audits every step
- [x] Instance recorded in infra/instances.json

## Out of scope
- Live run (S-09)

## Outcome
Done with fakes and adapter tests.
