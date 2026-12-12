# S-18: AI ATC month-end close assistant prototype

status: ready
depends: [S-16, S-17]
context:
  - CLAUDE.md
  - docs/adr/0006-llm-gateway.md
  - docs/slices/S-16-llm-gateway.md
  - docs/slices/S-17-anomaly-detection.md
docs:
  - docs/architecture.md
  - packages/close-agent/README.md
  - docs/runbook-onboarding.md

## Why
Posting item 4 (AI ATC, month-end close support), PRD R17.

## Acceptance criteria
- [ ] New package `@atc/close-agent`: a tool-use loop through `@atc/llm-gateway` with read-only tools (`list_findings`, `ar_aging`, `ap_aging`, `unreconciled_accounts`, `sync_status`) over staged data
- [ ] Produces a month-end close checklist with each item citing the records/findings it is based on; items without a citation are rejected by a validator
- [ ] Retrieval over the firm's close procedure notes (markdown in the instance) to tailor checklist wording; tested with fixture notes
- [ ] Any suggested change becomes a `writeback_requests` row (pending, needs owner approval); the agent has no tool that writes to the source system
- [ ] An evaluation set of at least 10 synthetic month-end scenarios with expected findings; `pnpm eval:close` reports pass rate with the fake provider in CI and the real provider manually

## Out of scope
- Chat UI (the instance app embeds it later)
- Autonomous write-back

## Outcome
