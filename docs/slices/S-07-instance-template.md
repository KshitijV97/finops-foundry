# S-07: Instance template app

status: done
depends: [S-04]
context:
  - CLAUDE.md
  - supabase/migrations/20270105000000_core.sql
docs:
  - docs/runbook-onboarding.md

## Why
PRD R6.

## Acceptance criteria
- [x] ~~Separate repo `atc-instance-template` marked as GitHub template~~ Replaced by ADR-0011: one shared Next.js app in `apps/instance`, deployed by each client's Vercel project
- [x] Supabase Auth login; table of staged Invoices and last sync time
- [x] Connect QuickBooks button using qbo-connector authorizationUrl
- [x] Playwright smoke test: login page renders

## Out of scope
- Dashboards beyond one table

## Outcome
`apps/instance` (Next.js 15) provides magic-link login, a staged-invoices table with the last sync time,
owner-only Connect QuickBooks (OAuth state cookie, tokens in Vault, first sync after the response) and
the S-05 webhook route. The provisioner now deploys this app per client instead of creating repos
(ADR-0011). It has 5 Playwright smoke tests and 13 unit tests.

