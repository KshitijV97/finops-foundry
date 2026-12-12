# S-19: Privacy-safe usage and feedback capture

status: ready
depends: [S-07]
context:
  - CLAUDE.md
  - supabase/migrations/20270105000000_core.sql
  - docs/slices/S-07-instance-template.md
docs:
  - docs/architecture.md
  - docs/runbook-onboarding.md

## Why
Posting item 5 (recommend improvements from client feedback and usage), PRD R18.

## Acceptance criteria
- [ ] Migration adds `usage_events` (event name, page, member role, timestamp; no free text, no record contents) and `feedback` (rating 1-5, optional comment) with RLS: members insert their own, advisors read
- [ ] Template app records page views and key actions through one helper; a test asserts the helper rejects fields outside the allow-list
- [ ] A SQL view gives weekly active members and top features per instance
- [ ] Retention: events older than 13 months are deleted by a scheduled function, tested in pgTAP

## Out of scope
- Third-party analytics scripts
- Cross-instance aggregation (done offline in S-20)

## Outcome
