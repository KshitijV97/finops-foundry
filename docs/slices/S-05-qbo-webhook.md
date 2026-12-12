# S-05: QuickBooks webhook endpoint

status: done
depends: [S-04]
context:
  - CLAUDE.md
  - packages/qbo-connector/src/webhook.ts
docs:
  - docs/architecture.md

## Why
PRD R4.

## Acceptance criteria
- [x] Handler function (framework-agnostic) verifies `intuit-signature` and returns 401 on mismatch
- [x] Valid payload triggers one CDC pull per realm via the sync runner port
- [x] Handler responds within 3 s (pull is queued, not awaited)

## Out of scope
- Hosting the handler (S-07 wires it into the template app)

## Outcome
`createQboWebhookHandler` in `@atc/qbo-connector` verifies the signature, then requests one pull per
realm without waiting and exposes `background` for `waitUntil`. `SyncCoalescer` in `@atc/sync-runner`
serialises runs per realm and collapses bursts (ADR-0010). An end-to-end test covers webhook → runSync → sync_runs.

