# S-29: Close agent loop, citation validator and stored runs

status: ready
depends: [S-16, S-18, S-28]
context:
  - CLAUDE.md
  - docs/recipes.md
  - packages/llm-gateway/src/index.ts
  - packages/llm-gateway/src/types.ts
  - packages/llm-gateway/src/fake.ts
  - packages/close-agent/src/index.ts
  - packages/close-agent/src/data.ts
  - packages/insights/src/index.ts
  - supabase/tests/sync_runner.test.sql
docs:
  - packages/close-agent/README.md
  - docs/architecture.md

## Why
PRD R17. Turn tool results into a month-end checklist where every item cites what it is based on.
Items that cite nothing, or cite ids no tool returned, are rejected.

## Acceptance criteria
- [ ] `runCloseAgent({ gateway, data, period, maxSteps })` runs a tool-use loop through `@atc/llm-gateway` (max 8 steps by default) and returns `{ items, rejected, steps }`
- [ ] The final answer must be JSON `{ "items": [{ "title", "detail", "citations": ["Invoice:1001", "finding:..."] }] }`; invalid JSON gets one retry with the parse error, then the run fails with an error Result
- [ ] Validator keeps only items whose citations are non-empty and all present in the `citable` ids returned by tools during this run
- [ ] Migration adds `close_runs` (period, model, items jsonb, rejected_count, created_at); advisors read, service role writes (recipe R3, pgTAP)
- [ ] `loadCloseData(...)` builds `CloseData` from the S-28 reader/stores and the latest ok `sync_runs` row; `CloseRunStore` saves a run; both have Memory and Supabase versions

## Implementation notes
- System prompt (constant in `src/prompt.ts`): role = month-end close assistant for a Canadian SMB; use tools
  before answering; every item must cite ids exactly as tools returned them; never propose changes to the books
  (that is S-26); answer with JSON only, no prose.
- Loop: `messages = [{ role: "user", content: "Prepare the month-end close checklist for <period>." }]`. While the
  response has `toolCalls` and `steps < maxSteps`: run each tool from `CLOSE_TOOLS` by name (unknown tool → tool
  message `{"error":"unknown tool"}`), append the assistant message and one `tool` message per call
  (`JSON.stringify(result.data)`), collect `result.citable` into a `Set`. Hitting `maxSteps` → error Result.
- Strip a surrounding Markdown code fence before `JSON.parse`.
- Tests use `FakeProvider` with scripted responses: (1) tool call → final JSON with valid citations → kept;
  (2) item citing an id no tool returned → rejected; (3) item with empty citations → rejected; (4) invalid JSON then
  valid → ok with 1 retry; (5) invalid twice → error; (6) unknown tool name → handled; (7) maxSteps → error.

## Out of scope
- Eval set (S-30), notes and proposals (S-26), UI (S-24)

## Outcome
