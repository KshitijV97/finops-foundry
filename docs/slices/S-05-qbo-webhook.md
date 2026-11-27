# S-05: QuickBooks webhook endpoint

status: ready
depends: [S-04]
context:
  - CLAUDE.md
  - packages/qbo-connector/src/webhook.ts
docs:
  - docs/architecture.md

## Why
PRD R4.

## Acceptance criteria
- [ ] Handler function (framework-agnostic) verifies `intuit-signature` and returns 401 on mismatch
- [ ] Valid payload triggers one CDC pull per realm via the sync runner port
- [ ] Handler responds within 3 s (pull is queued, not awaited)

## Out of scope
- Hosting the handler (S-07 wires it into the template app)

## Outcome

