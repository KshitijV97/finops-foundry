# S-17: Anomaly detection on staged financial data

status: ready
depends: [S-04]
context:
  - CLAUDE.md
  - packages/core/src/connector.ts
  - supabase/migrations/20270105000000_core.sql
  - supabase/migrations/20270110000000_sync_runner.sql
docs:
  - docs/architecture.md
  - packages/insights/README.md

## Why
Posting item 4 (anomaly detection), PRD R16. Deterministic detection first, so the agent explains findings rather than inventing them.

## Acceptance criteria
- [ ] New package `@atc/insights` with pure functions over `StagedRecord[]` returning `Finding { rule, severity, entity, sourceIds, evidence }`
- [ ] Rules: duplicate bills (same vendor, amount, date within 3 days); vendor amount outliers (robust z-score on median/MAD, min 6 history points); round-number bills over a threshold; invoices dated in the future or on a closed period; deleted transactions in a closed period
- [ ] Each rule has positive and negative synthetic fixtures; thresholds are config
- [ ] Migration adds `insight_findings` (RLS read for viewers, written by service role) and findings are upserted idempotently per (rule, source ids)

## Out of scope
- LLM explanations (S-18)
- Alerts/notifications

## Outcome
