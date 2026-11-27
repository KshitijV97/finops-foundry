# ADR-0008: Canadian data residency by default

- Status: accepted
- Date: 2026-11-26

## Context
Clients are Canadian SMBs; financial and payroll data is personal information under PIPEDA. Keeping data in Canada removes most cross-border questions.

## Considered options
1. Default regions anywhere: cheapest, raises disclosure duties.
2. Supabase `ca-central-1` for every instance, enforced by the config schema; Vercel functions pinned to a Canadian region where the plan allows.

## Decision
`region` in client config only accepts `ca-central-1`. No SIN or bank account numbers are ingested in MVP1. Exceptions need a new ADR.

## Consequences
Data at rest stays in Canada. LLM calls remain the main transfer, handled by ADR-0006.
