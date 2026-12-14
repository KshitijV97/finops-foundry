# S-22: Onboarding time report: manual baseline vs measured

status: needs-input
depends: [S-15, S-09]
context:
  - CLAUDE.md
  - docs/demo-s09.md
docs:
  - docs/metrics/onboarding.md

## Why
Posting outcome "measurable reduction in time to onboard", PRD R14.

## Needs from a human before starting
- The founder's estimate of today's manual onboarding, step by step (minutes per step)
- The S-09 Results table (measured `--apply` times and human-step stopwatch times)
- Lines copied from `.provision-state/timings.jsonl` for the runs to include (the agent may not read that folder)

## Acceptance criteria
- [ ] `docs/metrics/onboarding.md` holds the manual baseline per step and a table comparing it with measured runs
- [ ] Machine time (provisioner) and waiting-on-human time (DNS, Intuit portal, QBO consent, invites) are shown separately
- [ ] A one-paragraph conclusion with the reduction in minutes and percent, and the method's limits

## Out of scope
- New code

## Outcome
