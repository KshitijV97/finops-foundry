# S-17: Deterministic anomaly rules over staged records

status: ready
depends: [S-04]
context:
  - CLAUDE.md
  - docs/recipes.md
  - packages/core/src/connector.ts
  - packages/qbo-connector/test/fixtures/query-invoice.json
  - packages/qbo-connector/test/fixtures/cdc.json
docs:
  - packages/insights/README.md
  - docs/architecture.md

## Why
Posting item 4 (anomaly detection), PRD R16. Deterministic detection first, so the agent explains
findings rather than inventing them. Storage and scheduling are S-28 and S-21.

## Acceptance criteria
- [ ] New package `@atc/insights` (recipe R1) with pure functions over `StagedRecord[]` returning `Finding[]`
- [ ] Rules: duplicate bills; vendor amount outliers (robust z-score on median/MAD, min 6 history points); round-number bills over a threshold; invoices dated in the future or back-dated into a closed period; transactions deleted after the books were closed
- [ ] Each rule has positive and negative synthetic fixtures; thresholds come from config with defaults
- [ ] Every finding has a stable `fingerprint` (rule + sorted source ids) so re-detection is idempotent

## Implementation notes
**Types (`src/types.ts`)**
```ts
export type RuleId = "duplicate-bill" | "vendor-amount-outlier" | "round-number-bill"
  | "invoice-date" | "deleted-after-close";
export interface Finding {
  rule: RuleId; severity: "low" | "medium" | "high"; entity: string; sourceIds: string[];
  fingerprint: string; summary: string; evidence: Record<string, unknown>;
}
export interface InsightConfig {
  today: string;                 // YYYY-MM-DD, injected
  booksClosedThrough?: string;   // YYYY-MM-DD; rules needing it are skipped when absent
  duplicateWindowDays: number;   // 3
  outlierZ: number;              // 3.5
  outlierMinHistory: number;     // 6
  roundNumberMin: number;        // 1000
}
export const DEFAULT_CONFIG: Omit<InsightConfig, "today">;
```
**QBO payload fields used** (read defensively, skip records missing them): Bill → `payload.VendorRef.value`,
`payload.VendorRef.name`, `payload.TotalAmt` (number), `payload.TxnDate` (YYYY-MM-DD). Invoice → `payload.TxnDate`.
Use `record.updatedAt` for "when it changed". Ignore `deleted` records except in the deleted rule.

**Rules (`src/rules/*.ts`, one file each, plus `src/detect.ts` with `detectAll(records, config): Finding[]`)**
- duplicate-bill (high): same vendor id, same `TotalAmt` to the cent, `TxnDate`s within `duplicateWindowDays`,
  different `sourceId`. Group connected pairs; one finding per group.
- vendor-amount-outlier (medium): per vendor with ≥ `outlierMinHistory` bills, `z = 0.6745 * (x − median) / MAD`;
  flag `|z| > outlierZ`. Skip vendors whose MAD is 0. Evidence: median, MAD, z (2 decimals).
- round-number-bill (low): `TotalAmt ≥ roundNumberMin` and `TotalAmt % 100 === 0`.
- invoice-date: `TxnDate > today` → medium "future-dated". If `booksClosedThrough` is set: `TxnDate ≤ closedThrough`
  and `updatedAt` date `> closedThrough` → high "changed after close".
- deleted-after-close (high): `deleted === true`, `booksClosedThrough` set, `updatedAt` date `> closedThrough`.
  QBO's deleted stub usually has no `TxnDate`: put `txnDate: payload.TxnDate ?? "unknown"` in evidence. Don't guess.
- `fingerprint = \`${rule}:${[...sourceIds].sort().join(",")}\``; `entity` is the QBO entity name.
- Output sorted by severity (high first), then fingerprint, so tests can compare exact arrays.

**Fixtures**: `test/fixtures/bills.ts` and `invoices.ts` export small builder functions
(`bill({ id, vendor, amount, date, updatedAt })`) returning `StagedRecord`s with synthetic names ending in "(synthetic)".

**Tests (write first)**: per rule, one positive and one negative case (e.g. duplicate 4 days apart → none; 5 history
points → no outlier; 999.00 → not round; no `booksClosedThrough` → closed-period rules silent); fingerprint is stable
when the input order changes; `detectAll` on an empty array → `[]`.

## Out of scope
- Storage, migrations, scheduling (S-28, S-21)
- ML models

## Outcome
