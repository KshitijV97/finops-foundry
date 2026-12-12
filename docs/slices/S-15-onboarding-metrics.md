# S-15: Measure onboarding time against the manual baseline

status: needs-input
depends: [S-06]
context:
  - CLAUDE.md
  - packages/provisioner/src/executor.ts
  - packages/provisioner/test/provisioner.test.ts
docs:
  - docs/metrics/onboarding.md
  - docs/runbook-onboarding.md

## Why
Posting outcome 'measurable reduction in time to onboard', PRD R14.

## Needs from a human before starting
- The founder's estimate of today's manual onboarding, step by step (minutes per step)

## Acceptance criteria
- [ ] `executePlan` records start/end per step (injected clock) and returns total and per-step durations; tested with a fake clock
- [ ] `--apply` appends one JSON line per run to `.provision-state/timings.jsonl` (gitignored) and prints a summary table
- [ ] `docs/metrics/onboarding.md` holds the manual baseline per step and a table comparing it with measured runs, including human steps (QBO consent, DNS) timed separately
- [ ] Summary distinguishes machine time from waiting-on-human time

## Out of scope
- Dashboards for the metric
- Timing QBO first sync (reported by `sync_runs`)

## Outcome
