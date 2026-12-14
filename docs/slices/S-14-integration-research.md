# S-14: Research and rank payroll, banking and job-costing integrations

status: ready
depends: []
context:
  - CLAUDE.md
  - packages/core/src/connector.ts
  - docs/adr/0003-connector-contract.md
  - docs/adr/0008-canadian-data-residency.md
  - docs/slices/_template.md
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

## Implementation notes
- **No invented facts.** Every factual cell needs a source you actually fetched in this session (use the web
  fetch tool on the vendor's developer docs, pricing or partner pages). If a page will not load or does not say,
  write `Unknown (ask vendor)` and add the question to the "Questions for vendors" section. Never guess a URL.
- Starting candidates (check each still exists; replace any that don't):
  - Payroll: Wagepoint, Payworks, ADP Canada (Workforce Now), Ceridian/Dayforce, Humi, QuickBooks Payroll (Canada).
  - Banking: Flinks, Plaid (Canada coverage), Inverite, direct bank feeds via QBO, Canada's consumer-driven banking framework (status only).
  - Job costing: Procore, Buildertrend, JobTread, Knowify, Jobber, Autodesk Construction Cloud.
- Weights (state them in the doc): API quality and auth 25, Canadian SMB construction adoption 20, Canadian data
  residency 15, partner/pricing friction 15, sandbox 10, `Connector` fit (pull + cursor + health) 10, write-back 5.
  Score 0–5 per criterion; show the weighted total.
- Document layout: Summary (top 2 with one-line reasons) → Method and weights → one table per category →
  scoring table → risks → Questions for vendors → Sources (link + "accessed YYYY-MM-DD").
- The new slice for the top pick: `docs/slices/S-<next free number>-<vendor>-connector.md` from `_template.md`,
  `status: needs-input` (it will need sandbox credentials), with acceptance criteria mirroring S-02/S-03:
  OAuth or API-key auth, full + incremental pull, fixtures, `health()`.
- No code changes in this slice. `pnpm verify:quiet` must still print `VERIFY OK`.

## Out of scope
- Building any connector
- Contacting vendors

## Outcome
