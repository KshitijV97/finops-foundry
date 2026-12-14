# atc-platform-blueprint

A working reference implementation for an SMB finance platform that runs one instance per
client on **GitHub + Supabase + Vercel**:

- **One QuickBooks Online connector** shared by every instance: OAuth with rotating refresh
  tokens, paged first load, incremental Change Data Capture with deletions, retry/backoff,
  signed webhooks.
- **One-command onboarding:** `pnpm provision clients/<client>.yaml` plans (dry run) and then
  creates a Canadian-region Supabase project and a Vercel project that deploys the shared
  client app (`apps/instance`), idempotently. One merge updates every client (ADR-0011).
- **Auditable by default:** append-only audit log, RLS on every table, structured redacted logs.
- **Built by a mechanical AI software factory:** slices, ADRs, hooks and gates for Claude Code / OpenCode.

All data in this repo is synthetic.

## Quick start
```bash
pnpm install
pnpm verify                                         # lint + typecheck + tests (no network)
pnpm e2e                                            # build the client app + Playwright smoke
pnpm provision clients/demo-construction.yaml       # dry-run plan
```

## Demo
Live sandbox run (S-09): steps and results table in [docs/demo-s09.md](docs/demo-s09.md).
Recording: *to be added after the live run*.

## Docs
| | |
|---|---|
| Product | [PRD MVP1](docs/prd/mvp1-demo.md) · [PRD phases 1–4](docs/prd/phases-1-4.md) |
| Technical | [Architecture](docs/architecture.md) · [ADRs](docs/adr/README.md) |
| Functional | [Onboarding runbook](docs/runbook-onboarding.md) · [Demo checklist](docs/demo-s09.md) |
| How it's built | [Software factory](docs/factory.md) · [Run it with OpenCode](docs/opencode-handover.md) · [Recipes](docs/recipes.md) · [Slices](docs/slices/) · [CLAUDE.md](CLAUDE.md) |

## Layout
```
packages/core            contracts: Connector, audit, logger
packages/qbo-connector   QuickBooks Online
packages/sync-runner     persist syncs, Vault tokens, webhook coalescing
packages/provisioner     client YAML → Supabase + Vercel (deploys apps/instance)
apps/instance            client-facing Next.js app, one deploy per client
supabase/                schema, RLS, pgTAP tests
clients/                 one YAML per client
infra/instances.json     registry used by migration fan-out
.claude/                 factory commands and hooks
```

## Status
MVP1 (phases 2 and 3) in progress. Phases 1 and 4 and the product work are planned as slices S-10 to S-20
(see [PRD phases 1–4](docs/prd/phases-1-4.md)). See the slice queue for what's done and next.
