# S-02: QuickBooks OAuth and token refresh

status: done
depends: [S-01]
context:
  - CLAUDE.md
  - packages/qbo-connector/src/oauth.ts
  - packages/qbo-connector/test/oauth.test.ts
docs:
  - docs/architecture.md

## Why
PRD R1.

## Acceptance criteria
- [x] Authorization URL carries scope, redirect and state
- [x] Code exchange computes absolute expiries
- [x] Token refreshed 5 minutes before expiry and rotated refresh token persisted
- [x] Expired refresh token raises a 'reconnect' error

## Out of scope
- Vault-backed TokenStore (S-04)

## Outcome
Done; TokenStore is an interface with an in-memory test implementation.
