# S-26: Firm close notes and owner-approved change proposals

status: ready
depends: [S-29]
context:
  - CLAUDE.md
  - docs/recipes.md
  - docs/adr/0003-connector-contract.md
  - packages/close-agent/src/index.ts
  - packages/close-agent/src/data.ts
  - supabase/migrations/20270105000000_core.sql
docs:
  - packages/close-agent/README.md
  - docs/architecture.md

## Why
PRD R17. The checklist should use the firm's own close procedure wording, and any change the agent
suggests must become a pending `writeback_requests` row an owner approves (ADR-0003). The agent never
writes to QuickBooks.

## Acceptance criteria
- [ ] Migration adds `close_notes (id, title, body_md, updated_at)`: advisors read and write, audited by trigger (recipe R3, pgTAP)
- [ ] `retrieveNotes(notes, query, k = 3)`: deterministic keyword scoring (lowercased word overlap, title words weighted ×2), tested with fixture notes; the top notes are added to the system prompt under "Firm procedures"
- [ ] New tool `propose_change({ entity, sourceId, change, reason })`: does not write directly; it returns a proposal, and after the run `runCloseAgent` inserts each proposal as `writeback_requests` with `status = 'pending'`, `requested_by = 'agent:close'`
- [ ] A test proves no code path in `@atc/close-agent` calls the QuickBooks connector or any `fetch`

## Implementation notes
- Proposals must cite: `sourceId` must be in the run's citable set, else the proposal is rejected and listed in `rejected`.
- `ProposalStore { add(p): Promise<void> }` with Memory and Supabase versions (`writeback_requests` insert via service role).
- `payload` of the write-back row: `{ entity, sourceId, change, reason, period }`.
- The "no fetch" test: read the package's source files and assert none contains `fetch(` or imports `@atc/qbo-connector`.

## Out of scope
- Applying approved write-backs to QuickBooks
- Embeddings or vector search

## Outcome
