# PRD: MVP1 demo for ON-1279 (one-week build)

- Owner: Kshitij Vengurlekar
- Status: in progress
- Scope: posting phases 2 (QuickBooks module) and 3 (onboarding automation + CI/CD)

## Problem
Each new client instance of the platform is set up by hand across GitHub, Supabase and Vercel,
QuickBooks integration code is not shared, and improvements are copied between instances manually.

## Goal
Show, on the founder's own stack, that:
1. A new client instance can be created with **one command** in minutes, not hours.
2. **One QuickBooks connector** serves every instance, with incremental sync and safe token handling.
3. **One migration** rolls out to every instance automatically, gated by tests.

## Users
- **Founder (operator):** runs provisioning, approves write-backs, wants plain-English status.
- **Client owner (end user):** sees their books in their own instance; never sees another client's data.

## Requirements (MVP1)
| ID | Requirement | Slice |
|---|---|---|
| R1 | Connect a QBO sandbox company via OAuth 2.0; tokens refresh automatically and rotated refresh tokens are saved | S-02 |
| R2 | First sync loads Accounts, Customers, Vendors, Invoices, Bills; later syncs use CDC and capture deletions | S-03 |
| R3 | Synced records land in `staged_records` with a `sync_runs` entry per run | S-04 |
| R4 | QBO webhooks are signature-verified and trigger a CDC pull | S-05 |
| R5 | `pnpm provision clients/<slug>.yaml` shows a dry-run plan; `--apply` creates a Supabase project (ca-central-1) and a Vercel project for the shared app (ADR-0011) and wires env vars; re-runs are safe | S-06 |
| R6 | Instance template app shows synced data behind Supabase Auth + RLS | S-07 |
| R7 | A merged migration is applied to every registered instance by CI | S-08 |
| R8 | Every sync, provisioning step and write-back request is in an append-only audit log | S-03, S-04, S-06 |

## Non-goals (MVP1)
Payroll/bank/job-costing connectors, AI agent, multi-tenancy, self-hosting, OpenTofu, real client data.

## Success metrics
- Onboarding time: hand process (founder's estimate) vs `--apply` wall-clock, shown in the demo.
- Test suite under 5 s, zero network calls.
- A second instance provisioned from the same template with zero code changes.

## Compliance notes
Synthetic data only. Canadian region enforced (ADR-0008). LLM use deferred to phase 4 behind a gateway (ADR-0006).

## One-week plan
| Day | Slices | Output |
|---|---|---|
| 1 | S-01 to S-03, S-06 (done in scaffold) | Repo, factory, connector + provisioner core with tests |
| 2 | S-04 | Sync persisted to Supabase locally |
| 3 | S-07 | Template app on Vercel showing staged data |
| 4 | S-05 | Webhook endpoint |
| 5 | S-08 | Migration fan-out across 2 instances |
| 6 | S-09 | Live sandbox run, timings, 3-minute demo video |
| 7 | Buffer, README polish, outreach message to founder |
