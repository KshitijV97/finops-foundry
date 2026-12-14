# S-21: Daily scheduled sync, anomaly run and stale-data alerts

status: ready
depends: [S-07, S-28]
context:
  - CLAUDE.md
  - docs/recipes.md
  - docs/adr/0010-coalesce-webhook-syncs-in-process.md
  - apps/instance/lib/server/qbo.ts
  - apps/instance/lib/env.ts
  - apps/instance/lib/routes.ts
  - apps/instance/app/api/qbo/webhook/route.ts
  - packages/insights/src/index.ts
docs:
  - docs/architecture.md
  - docs/runbook-onboarding.md

## Why
PRD R20. Today a sync only runs on a webhook or a first connect. A quiet client's QuickBooks refresh
token expires after about 100 days unused, a missed webhook goes unnoticed, and nobody is told when
data is stale. ADR-0010 promised "a scheduled sync and a stale-sync alert".

## Acceptance criteria
- [ ] `apps/instance/vercel.json` schedules `GET /api/cron/daily` once a day (Vercel Cron; daily fits the free plan)
- [ ] The route requires `Authorization: Bearer <CRON_SECRET>` (constant-time compare); missing secret config → 503, wrong token → 401; the path is added to the public paths so middleware does not redirect it
- [ ] It runs one QBO sync (reusing the existing sync code, through the coalescer), then `detectAndStore` (S-28), and returns a JSON summary without secrets
- [ ] An alert is sent when the latest ok sync is older than 24 h or the sync failed or `health()` is unhealthy (expired token): POST `{ "text": … }` to `ALERT_WEBHOOK_URL` (works with Slack, Mattermost and ntfy); skipped silently when unset; every alert audited as `alert.sent`
- [ ] Pure helpers unit-tested: `isAuthorizedCron(header, secret)`, `staleness(lastOkAt, now, maxHours)`, `alertText(...)`

## Implementation notes
- `apps/instance/vercel.json`: `{ "crons": [{ "path": "/api/cron/daily", "schedule": "17 7 * * *" }] }` (07:17 UTC).
- `lib/server/qbo.ts`: export `syncNow(origin)` that loads stored tokens and awaits `syncTrigger(origin).requestSync(realmId)`; return `{ skipped: "not connected" }`
  when no tokens are stored.
- `lib/server/alerts.ts`: `sendAlert({ kind, text }, deps)` with injected `fetch`; text starts with the instance slug,
  never contains tokens, emails or amounts. Kinds: `sync_failed`, `stale`, `token_unhealthy`.
- `lib/env.ts`: `CRON_SECRET` (required by the cron route only, read lazily), `ALERT_WEBHOOK_URL` (optional).
- Route: `app/api/cron/daily/route.ts` with `export const maxDuration = 60` and `dynamic = "force-dynamic"`.
- Tests: `apps/instance/test/cron.test.ts` for the pure helpers and alert payload; no network.
- List the new env vars in the Outcome (a human adds them to `.env.example`); S-27 wires them in provisioning.

## Out of scope
- Paging/on-call tooling, more than one schedule per day

## Outcome
