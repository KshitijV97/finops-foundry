# S-03: QuickBooks full and CDC sync

status: done
depends: [S-02]
context:
  - CLAUDE.md
  - packages/core/src/connector.ts
  - packages/qbo-connector/src/connector.ts
  - packages/qbo-connector/test/connector.test.ts
docs:
  - docs/architecture.md

## Why
PRD R2, R8.

## Acceptance criteria
- [x] Null cursor triggers paged full load per entity
- [x] Non-null cursor uses CDC and flags deleted records
- [x] 429/5xx retried with backoff
- [x] Each pull writes one audit event
- [x] health() never throws

## Out of scope
- Persisting results (S-04)

## Outcome
Done against recorded fixtures.
