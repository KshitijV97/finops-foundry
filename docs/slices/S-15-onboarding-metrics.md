# S-15: Time every provisioning run

status: ready
depends: [S-12]
context:
  - CLAUDE.md
  - docs/recipes.md
  - packages/provisioner/src/executor.ts
  - packages/provisioner/src/cli.ts
  - packages/provisioner/test/provisioner.test.ts
  - packages/provisioner/test/fakes.ts
docs:
  - docs/runbook-onboarding.md
  - docs/architecture.md

## Why
Posting outcome "measurable reduction in time to onboard", PRD R14. This slice adds the
measurement; the comparison report with the founder's manual baseline is S-22.

## Acceptance criteria
- [ ] `executePlan` records start and end per step with the injected clock and returns per-step and total durations; tested with a fake clock
- [ ] `--apply` appends one JSON line per run to `.provision-state/timings.jsonl` (already gitignored) and prints a summary table
- [ ] Skipped steps have no duration; a failed step's duration is still recorded

## Implementation notes
- `StepResult` gains `durationMs?: number` (absent for `skipped`). `ExecuteReport` keeps `durationMs` (total).
- Measure with `opts.now()` before and after each `runStep`; use a fake clock in tests that advances by a fixed
  amount per call (e.g. 1000 ms), then assert exact numbers.
- New pure function in `executor.ts`: `export function timingLine(cfg: ClientConfig, report: ExecuteReport, at: Date): string`
  returning one JSON line: `{ "at": ISO, "slug", "ok", "totalMs", "steps": [{ "kind", "status", "ms" }] }`.
  No secrets, no hostnames beyond the slug. Unit-test it.
- `cli.ts` after apply: `appendFile(".provision-state/timings.jsonl", timingLine(...) + "\n")` (create the folder
  with `mkdir -p` semantics), then print a table: step, status, seconds (1 decimal), and the total.
- Never read existing files in `.provision-state/` (CLAUDE.md rule); only append.

## Out of scope
- Timing human steps (DNS, QBO consent): the operator records those in S-22
- Dashboards

## Outcome
