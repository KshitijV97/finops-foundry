# ADR-0002: One instance per client, one codebase

- Status: accepted, amended by ADR-0011 (one shared app instead of a repo per client)
- Date: 2026-11-26

## Context
The founder sells a tailored instance per client. Today each instance is hand-built, so updates must be copied by hand and copies drift. Scale target: about 100 clients.

## Considered options
1. Instance per client, forked code: current state. Maximum flexibility, unmaintainable past a handful.
2. Instance per client, one codebase: separate GitHub repo (from a template), Supabase project and Vercel project per client; differences live only in `clients/<slug>.yaml`. Strong data isolation, fan-out deploys.
3. Multi-tenant single app with RLS by tenant_id: cheapest, one deploy, but one bad policy leaks books across clients, and it changes what the founder sells.

## Decision
Instance per client with one codebase. Per-client differences are config (modules, QBO environment), never forks. Customisation beyond config is a feature flag in the shared code.

## Consequences
Isolation is easy to explain to clients and auditors. Costs scale with clients (Supabase free tier allows 2 projects; Pro is per project). Migrations must fan out to N databases (S-08). Revisit multi-tenant if client count passes ~100 or per-project cost dominates.
