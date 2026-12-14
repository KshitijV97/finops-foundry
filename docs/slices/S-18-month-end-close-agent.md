# S-18: Close agent read-only tools over staged data

status: ready
depends: [S-17]
context:
  - CLAUDE.md
  - docs/recipes.md
  - packages/core/src/connector.ts
  - packages/insights/src/types.ts
  - packages/insights/test/fixtures/bills.ts
  - packages/insights/test/fixtures/invoices.ts
docs:
  - packages/close-agent/README.md

## Why
Posting item 4 (AI ATC, month-end close support), PRD R17. The agent may only look at data through
deterministic, read-only tools, so every checklist item can cite real records. The loop is S-29.

## Acceptance criteria
- [ ] New package `@atc/close-agent` (recipe R1; depends on `@atc/core` and `@atc/insights`)
- [ ] Tools `list_findings`, `ar_aging`, `ap_aging`, `uncategorized_lines`, `sync_status`, each a pure function over an in-memory `CloseData` plus a JSON-Schema `ToolSpec`-shaped description
- [ ] Every tool result lists the ids it is based on (`citable: string[]`), used later to validate citations
- [ ] No tool can write anything: the package has no Supabase or fetch dependency

## Implementation notes
**Data (`src/data.ts`)**
```ts
export interface CloseData {
  records: StagedRecord[];          // Bill + Invoice + Account staged records
  findings: Finding[];              // from @atc/insights
  lastOkSyncAt: string | null;      // ISO
  now: string;                      // ISO, injected
}
export interface ToolResult { data: unknown; citable: string[] }  // ids: "Invoice:1001", "finding:<fingerprint>"
export interface CloseTool {
  name: string; description: string; parameters: Record<string, unknown>;  // JSON Schema
  run(args: Record<string, unknown>, data: CloseData): ToolResult;
}
export const CLOSE_TOOLS: CloseTool[];
```
Citable id format: `<Entity>:<sourceId>` for records, `finding:<fingerprint>` for findings.

**Tools (`src/tools/*.ts`)**
- `list_findings({ severity?: "low"|"medium"|"high" })` → findings (unresolved), filtered.
- `ar_aging({ asOf: "YYYY-MM-DD" })` → buckets `current`, `1-30`, `31-60`, `61-90`, `90+` by days past
  `payload.DueDate`, summing `payload.Balance` of non-deleted Invoices with `Balance > 0`; each bucket lists its ids.
- `ap_aging({ asOf })` → same over Bills.
- `uncategorized_lines()` → Bills with any `payload.Line[].AccountBasedExpenseLineDetail.AccountRef.name` matching
  `/uncategori[sz]ed|ask my accountant/i`; returns bill id, line amount, account name.
- `sync_status()` → `{ lastOkSyncAt, hoursSince, stale: hoursSince > 24 }`, citable `[]`.
- Validate args by hand (missing/invalid `asOf` → `data: { error: "asOf must be YYYY-MM-DD" }`, citable `[]`); never throw.

**Tests (write first)**: aging buckets with boundary days (0, 1, 30, 31, 90, 91); deleted and zero-balance invoices
excluded; uncategorized matches both spellings; findings filter; bad args → error object; every tool's `parameters` is a
JSON Schema object with `type: "object"`.

## Out of scope
- The LLM loop, storage, eval (S-29, S-30); notes and proposals (S-26)

## Outcome
