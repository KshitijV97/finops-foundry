# S-07: Instance template app

status: ready
depends: [S-04]
context:
  - CLAUDE.md
  - supabase/migrations/20270105000000_core.sql
docs:
  - docs/runbook-onboarding.md

## Why
PRD R6.

## Acceptance criteria
- [ ] Separate repo `atc-instance-template` (Next.js) marked as GitHub template
- [ ] Supabase Auth login; table of staged Invoices and last sync time
- [ ] Connect QuickBooks button using qbo-connector authorizationUrl
- [ ] Playwright smoke test: login page renders

## Out of scope
- Dashboards beyond one table

## Outcome

