# S-09: Live sandbox demo and metrics

status: needs-input
depends: [S-05, S-07, S-08]
context:
  - CLAUDE.md
  - docs/prd/mvp1-demo.md
docs:
  - README.md
  - docs/demo-s09.md

## Why
PRD Success metrics.

## Needs from a human
- Run `docs/demo-s09.md` and send back its Results table (section 5) and the recording link

## Acceptance criteria
- [ ] Human runs `--apply` for two synthetic clients; wall-clock recorded
- [ ] Sandbox company connected and synced
- [ ] Migration fan-out verified against the two sandbox instances (moved from S-08)
- [ ] 3-minute screen recording linked from README

## Out of scope
- Anything new

## Outcome
Prepared (agent side):
- Operator checklist `docs/demo-s09.md` (setup, timed runs, fan-out verification, sync and
  webhook checks, recording shot list, results table).
- Second synthetic client `clients/demo-retail.yaml`; `client-configs.test.ts` validates every
  client file (slug = filename, Canada, sandbox, synthetic name, standard 4-step plan).
- Runbook fix: the database is set up by the fan-out, so "DB secret + commit registry" now comes
  before inviting the owner and connecting QuickBooks (both need the schema). Corrected where
  the DB password is stored.
- PRD R5 no longer says a repo is created (ADR-0011).

Waiting on: the Results table and recording link. Then tick the criteria and fill the README
Demo section.
