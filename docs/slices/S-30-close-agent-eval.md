# S-30: Evaluation set for the close agent

status: ready
depends: [S-29, S-25]
context:
  - CLAUDE.md
  - docs/recipes.md
  - packages/close-agent/src/index.ts
  - packages/close-agent/src/data.ts
  - packages/llm-gateway/src/index.ts
docs:
  - packages/close-agent/README.md

## Why
PRD R17 and posting phase 4 ("assessment of the agent"). A fixed set of synthetic month-end scenarios
measures whether the agent finds what it should, with the fake provider in CI and the real model by hand.

## Acceptance criteria
- [ ] At least 10 scenarios in `packages/close-agent/eval/scenarios/*.json`, each with synthetic records, findings, period, and `expect: { mustCite: string[], mustNotCite?: string[] }`
- [ ] `pnpm eval:close` runs every scenario and prints a pass-rate table; exit code 0 when all pass
- [ ] Default provider: a scripted fake that answers with the expected citations (checks the pipeline and the tools return those ids); with `EVAL_PROVIDER=real` it uses `gatewayConfigFromEnv` (S-25) and is run by a human
- [ ] A Vitest test runs the eval with the fake provider so CI keeps it green

## Implementation notes
- Scenarios to cover: overdue AR over 90 days; AP due this week; duplicate bill; vendor outlier; uncategorized
  expense; stale sync (> 24 h); invoice back-dated into a closed period; deletion after close; a clean month
  (expect no high-severity citations); mixed (three issues at once).
- Script: `packages/close-agent/eval/run.ts`, root script `"eval:close": "tsx packages/close-agent/eval/run.ts"`.
- Scoring: a scenario passes when every `mustCite` id is cited by a kept item and no `mustNotCite` id is cited.
- Never write real model output to the repo; the real run prints the table only.

## Out of scope
- Tuning prompts for a specific model

## Outcome
