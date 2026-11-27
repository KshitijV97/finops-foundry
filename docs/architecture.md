# Architecture (technical documentation)

## Shape
```
clients/<slug>.yaml ──► provisioner ──► GitHub repo (from template)
                                     ├► Supabase project (ca-central-1)
                                     ├► Vercel project (env wired)
                                     └► infra/instances.json ──► migration fan-out (CI)

QuickBooks Online ──► qbo-connector ──► sync-runner (S-04) ──► staged_records ──► instance app
      ▲   webhooks ──► verify + queue CDC pull (S-05)
      └── write-back only via writeback_requests + owner approval
```
One codebase, one instance per client (ADR-0002). Every unit is a package with a port-based
API, so it can be tested alone with fakes and swapped without touching the others.

## Packages
| Package | Responsibility | Public API |
|---|---|---|
| `@atc/core` | Contracts shared by all units | `Connector`, `SyncCursor`, `StagedRecord`, `AuditSink`, `MemoryAuditSink`, `jsonLogger`, `redact`, `Result` |
| `@atc/qbo-connector` | QuickBooks Online | `QboConnector`, `authorizationUrl`, `exchangeCode`, `getValidAccessToken`, `TokenStore`, `verifyWebhookSignature`, `parseWebhook` |
| `@atc/provisioner` | Client onboarding | `loadClientConfig`, `buildPlan`, `executePlan`, ports `GitHubPort`, `SupabasePort`, `VercelPort`, `SecretSink`, `InstanceRegistry` |

## QuickBooks connector
- **Auth:** OAuth 2.0 authorization code. Access tokens last about an hour; refresh tokens rotate,
  so every refresh persists the new one (`getValidAccessToken`). Refresh happens 5 minutes before expiry.
- **Sync:** first run pages through `query` (1000 rows/page) per entity; later runs call `cdc`
  with `changedSince` and mark `status: "Deleted"` records as deletions. QBO's CDC window is
  limited (about 30 days), so a cursor older than that should fall back to a full load (S-04).
- **Resilience:** 429/5xx retried with exponential backoff; API minor version pinned (`75`).
- **Webhooks:** HMAC-SHA256 of the raw body with the verifier token, compared in constant time.
  Webhooks only signal change; data always comes from a CDC pull.
- **Entities:** `DEFAULT_ENTITIES` in `config.ts`; adding one is config, not code.

## Provisioner
`buildPlan` is pure (config → ordered steps). `executePlan` runs steps through ports, passes
outputs forward (Supabase URL/anon key → Vercel env), stops on first failure and audits each
step. Each port method is an idempotent *ensure*, so recovery is "run it again".
Generated database passwords go to a `SecretSink`, never to logs.

## Data model (per instance)
See `supabase/migrations/20270105000000_core.sql`.
- `members` (role: owner/advisor/viewer) and `is_member(min_role)` drive all RLS policies.
- `audit_log` is append-only: no update/delete policy and a trigger that raises on both.
- `sync_runs`, `staged_records` (PK connector+entity+source_id, so upserts are idempotent).
- `writeback_requests`: pending until an owner approves (ADR-0003).
- Triggers copy changes to `members` and `writeback_requests` into `audit_log`.

## Secrets
- Platform tokens (GitHub, Supabase, Vercel): CI secrets / local `.env`, never committed.
- QBO OAuth tokens: Supabase Vault in each instance (S-04). Never in tables, never logged.
- `redact()` masks token/secret/password/SIN/account-number keys in every log line.
- `scripts/check-secrets.mjs` runs on pre-commit.

## Observability
Structured JSON logs (one line per event) from every unit, readable by Vercel and Supabase log
views today and by an OpenTelemetry collector later. Alert conditions are business-level:
latest `sync_runs` older than 24 h, `health()` unhealthy (expired token), failed provision step.

## Testing
| Layer | Tool | Where |
|---|---|---|
| Unit + contract | Vitest, recorded fixtures, fake fetch | `packages/*/test` |
| Adapter | Vitest with routed fake fetch | `packages/provisioner/test/adapters.test.ts` |
| Database / RLS | pgTAP via `supabase test db` | `supabase/tests` |
| Smoke | Playwright (S-07) | template repo |

## Portability
Everything platform-specific sits behind a port: moving off Vercel or GitHub means one new
adapter. Supabase is open-source Postgres, so the schema and RLS move to any Postgres with
`auth.uid()` replaced. Post-MVP1: OpenTofu, self-hosted Supabase, OpenTelemetry backend.
