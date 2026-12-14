# S-31: Month-end close page

status: ready
depends: [S-24, S-26, S-27, S-25]
context:
  - CLAUDE.md
  - docs/recipes.md
  - apps/instance/lib/env.ts
  - apps/instance/lib/server/supabase.ts
  - packages/close-agent/src/index.ts
  - packages/llm-gateway/src/index.ts
  - apps/instance/e2e/smoke.spec.ts
docs:
  - docs/runbook-onboarding.md
  - docs/architecture.md

## Why
PRD R22, posting item 4. Advisors run the close assistant for a month and read the cited checklist;
proposals go to the owner for approval.

## Acceptance criteria
- [ ] `/close` (advisors and owners) lists past `close_runs` with their items; each citation links to the record or finding it names
- [ ] "Run close for <month>" (month picker, default previous month) starts a run server-side with `after()`; the page shows "running" until the run row appears; the gateway is built from `gatewayConfigFromEnv` with the budget store; missing `LLM_*` config → a clear message, no crash
- [ ] Pending proposals (`writeback_requests` with `requested_by = 'agent:close'`) are listed; owners can approve or reject (status update through the user's client, RLS policy `wb_approve`)
- [ ] `/close/notes` lets advisors add and edit close procedure notes (S-26 table)
- [ ] Pure helpers unit-tested; the smoke test checks the signed-out redirect for `/close`

## Implementation notes
- The run needs the service role (to read staged data and write `close_runs`): do it only in server code
  under `lib/server/close.ts`, after checking the caller's role from `members`.
- The redaction name list: customer and vendor display names from staged records (`CustomerRef.name`, `VendorRef.name`).
- Audit `close.run.requested` with the user id and month.

## Out of scope
- Applying approved write-backs to QuickBooks
- Streaming the agent's progress

## Outcome
