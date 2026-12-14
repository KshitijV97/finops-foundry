# PRD: Full posting scope, phases 1–4 (ON-1279)

- Owner: Kshitij Vengurlekar
- Status: draft
- Scope: everything in the posting beyond MVP1 (`mvp1-demo.md` covers phases 2–3 core)

## Mapping from posting to work
| Posting item | Phase | Requirements | Slices |
|---|---|---|---|
| 1. Review codebase and database; consolidate under one domain | 1 | R9–R12 | S-10, S-11, S-12, S-13 |
| 2. Shared QuickBooks module | 2 | R1–R4 (MVP1) | S-02 to S-05 |
| 2. Research further integrations | 2 | R13 | S-14 |
| 3. Onboarding automation and CI/CD | 3 | R5, R7 (MVP1), R14, R20 | S-06, S-08, S-15, S-21, S-22, S-27 |
| 4. AI agents (month-end close, anomaly detection) | 4 | R15–R17, R21, R22 | S-16, S-17, S-18, S-23–S-26, S-28–S-31 |
| 5. Product recommendations | 4 | R18–R19 | S-19, S-20 |
| Security and data governance | all | R8 + per slice | every slice |

## Requirements
| ID | Requirement | Slice |
|---|---|---|
| R9 | One read-only security baseline (RLS, grants, `search_path`) runs against any instance and in CI | S-10 |
| R10 | Written review of the existing platform with ranked, evidenced recommendations | S-11 |
| R11 | Every instance is served at a hostname under the company domain, set by provisioning | S-12 |
| R12 | Live instances are registered so migrations roll out to them | S-13 |
| R13 | Ranked research on payroll, banking and job-costing integrations | S-14 |
| R14 | Onboarding time is measured against the manual baseline | S-15, S-22 |
| R15 | All LLM calls go through an audited, redacting gateway with a budget | S-16, S-25 |
| R16 | Deterministic anomaly findings on staged data | S-17, S-28 |
| R17 | Month-end close assistant cites its sources and only proposes write-backs | S-18, S-26, S-29, S-30 |
| R18 | Privacy-safe usage and feedback capture | S-19 |
| R19 | Competitive review and final recommendations | S-20 |
| R20 | Daily scheduled sync keeps tokens alive; stale or failed syncs alert the operator | S-21, S-27 |
| R21 | The model server runs in Canada on our infrastructure, defined as code | S-23 |
| R22 | Findings, settings and the close checklist are usable in the client app | S-24, S-31 |

## Status values
`ready` slices can be picked by `/factory-next`. `needs-input` slices list what a human must
provide under "Needs from a human before starting"; switch to `ready` once it is provided.

## Assumptions to confirm
- AI features use synthetic data until the privacy steps in ADR-0006 are done.
- Anomaly detection is rules-based first; the LLM explains and prioritises, it does not detect.
- The hosted Supabase and Vercel setup stays. Self-hosting remains a non-goal unless an ADR changes it.

## Success metrics
- Onboarding time reduced against the founder's manual baseline (S-15).
- Security baseline passes on every registered instance (S-10, S-13).
- Close agent passes at least 80% of its evaluation scenarios, with zero uncited checklist items (S-18).
