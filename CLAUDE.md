# CLAUDE.md

Reference implementation for posting ON-1279: a shared QuickBooks Online connector and
one-command client provisioning on GitHub + Supabase + Vercel. Demo uses synthetic data only.

## How work happens here (the factory)
Work is done one **slice** at a time, mechanically. Run `/factory-next`. Do not freelance.
1. A slice is a file in `docs/slices/` with acceptance criteria and a `context:` list.
2. Read ONLY the files in the slice's `context:` list plus this file. Do not explore the repo.
3. Write failing tests from the acceptance criteria first, then the code.
4. `pnpm verify:quiet` must print `VERIFY OK`. The Stop hook enforces this.
5. If you made an architectural choice, add an ADR (`/adr`). Update the slice `status:`.
6. One commit per slice, Conventional Commits, ending with the slice id: `feat(qbo): ... [S-04]`.

## Rules
- Never call real APIs in tests. Use fixtures in `packages/*/test/fixtures` (ADR-0004).
- Never run `pnpm provision ... --apply`; a human does that.
- Never read `.env*` or `.provision-state/`. Never log tokens or personal data.
- Every package exposes its public API from `src/index.ts`; import across packages only through it.
- New source system = new package implementing `Connector` from `@atc/core` (ADR-0003).
- Canadian region (`ca-central-1`) only (ADR-0008).

## Map
- `packages/core`: Connector contract, audit sink, JSON logger, Result type
- `packages/qbo-connector`: OAuth, token refresh, full + CDC sync, webhook verification
- `packages/provisioner`: client YAML -> plan -> idempotent execution (Supabase, Vercel, registry)
- `packages/sync-runner`: run a connector, persist to Supabase, Vault tokens, webhook coalescing
- `apps/instance`: the client-facing Next.js app, one deploy per client (ADR-0011)
- `supabase/`: schema (RLS, append-only audit log) + pgTAP tests
- `docs/adr`, `docs/prd`, `docs/slices`: decisions, requirements, work queue

## Commands
`pnpm verify:quiet` (gates, terse) · `pnpm test` · `pnpm e2e` (Playwright smoke, builds the app) · `pnpm provision clients/demo-construction.yaml` (dry run)
