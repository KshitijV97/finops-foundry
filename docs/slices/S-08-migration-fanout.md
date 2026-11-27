# S-08: Migration fan-out across instances

status: ready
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
- [ ] Workflow builds a matrix from infra/instances.json
- [ ] Each job links the project and runs `supabase db push`
- [ ] Fan-out runs only after the test job passes; one failing instance does not stop others
- [ ] Verified with two sandbox instances

## Out of scope
- Rollbacks

## Outcome

