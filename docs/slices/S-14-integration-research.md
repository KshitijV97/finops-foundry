# S-14: Research and prioritise the next integrations

status: ready
depends: []
context:
  - CLAUDE.md
  - packages/core/src/connector.ts
  - docs/adr/0003-connector-contract.md
docs:
  - docs/research/integrations.md

## Why
Posting item 2 (research and prioritise payroll, banking, job costing), PRD R13.

## Acceptance criteria
- [ ] `docs/research/integrations.md` compares at least 3 candidates each for payroll, banking and job costing used by Canadian construction SMBs
- [ ] Per candidate: API availability and auth (OAuth/webhooks/CDC equivalent), Canadian data residency, pricing/partner requirements, sandbox availability, write-back support, and fit to the `Connector` contract
- [ ] A weighted scoring table with the weights stated, and a ranked recommendation of the next two connectors
- [ ] Each source cited with a link and access date; unknowns marked as questions for the vendor
- [ ] For the top pick: a ready slice file for its connector package

## Out of scope
- Building any connector
- Signing partner agreements

## Outcome
