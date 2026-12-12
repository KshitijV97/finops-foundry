# Architecture (technical documentation)

## Shape
```
clients/<slug>.yaml ──► provisioner ──► GitHub repo (from template)
                                     ├► Supabase project (ca-central-1)
                                     ├► Vercel project (env wired)
                                     └► infra/instances.json ──► migration fan-out (CI)

QuickBooks Online ──► qbo-connector ──► sync-runner (S-04) ──► staged_records ──► instance app
      ▲   webhooks ──► verify ──► SyncCoalescer ──► runSync (S-05)
      └── write-back only via writeback_requests + owner approval
```
One codebase, one instance per client (ADR-0002). Every unit is a package with a port-based
API, so it can be tested alone with fakes and swapped without touching the others.

## Packages
| Package | Responsibility | Public API |
|---|---|---|
| `@atc/core` | Contracts shared by all units | `Connector`, `SyncCursor`, `StagedRecord`, `AuditSink`, `MemoryAuditSink`, `jsonLogger`, `redact`, `Result` |
| `@atc/qbo-connector` | QuickBooks Online | `QboConnector`, `authorizationUrl`, `exchangeCode`, `getValidAccessToken`, `TokenStore`, `verifyWebhookSignature`, `parseWebhook`, `createQboWebhookHandler`, `CdcTrigger` |
| `@atc/sync-runner` | Run a connector and persist results | `runSync`, `SyncStore`, `MemorySyncStore`, `SupabaseSyncStore`, `SupabaseVaultTokenStore`, `SupabaseAuditSink`, `SyncCoalescer`, `expireCursor` |
| `@atc/provisioner` | Client onboarding | `loadClientConfig`, `buildPlan`, `executePlan`, ports `GitHubPort`, `SupabasePort`, `VercelPort`, `SecretSink`, `InstanceRegistry` |

## QuickBooks connector
- **Auth:** OAuth 2.0 authorization code. Access tokens last about an hour; refresh tokens rotate,
  so every refresh persists the new one (`getValidAccessToken`). Refresh happens 5 minutes before expiry.
- **Sync:** first run pages through `query` (1000 rows/page) per entity; later runs call `cdc`
  with `changedSince` and mark `status: "Deleted"` records as deletions. QBO's CDC window is
  limited (about 30 days), so `runSync` with `maxCursorAgeMs: QBO_CDC_MAX_AGE_MS` falls back to a
  full load when the stored cursor is older than that (S-04).
- **Resilience:** 429/5xx retried with exponential backoff; API minor version pinned (`75`).
- **Webhooks:** HMAC-SHA256 of the raw body with the verifier token, compared in constant time.
  Webhooks only signal change; data always comes from a CDC pull.
  `createQboWebhookHandler` (framework-agnostic) returns 401 on a bad or missing signature, 400 on
  malformed JSON, and otherwise 200 right away. It requests one pull per accepted realm through
  the `CdcTrigger` port and does not wait for it. The `background` promise goes to the host's
  `waitUntil`. Production trigger: `SyncCoalescer` (no overlapping runs; a burst costs at most one
  extra pull; ADR-0010).
- **Entities:** `DEFAULT_ENTITIES` in `config.ts`; adding one is config, not code.

## Sync runner (S-04)
`runSync` resolves the cursor (newest `ok` run's `next_cursor`), opens a `sync_runs` row, pulls,
upserts `staged_records` in chunks, then closes the row `ok` with `next_cursor`, or `failed`
with error text (truncated to 2000 chars). The cursor only advances after the records are stored
(ADR-0009), so a failure is retried by the next run without losing data. Runs are audited as
`sync.run.started|completed|failed`. Runs use a server-side service-role client. Runs for the same
connector are serialised by `SyncCoalescer` (S-05, ADR-0010). See
`packages/sync-runner/README.md`.

## Provisioner
`buildPlan` is pure (config → ordered steps). `executePlan` runs steps through ports, passes
outputs forward (Supabase URL/anon key → Vercel env), stops on first failure and audits each
step. Each port method is an idempotent *ensure*, so recovery is "run it again".
Generated database passwords go to a `SecretSink`, never to logs.

## Data model (per instance)
See `supabase/migrations/20270105000000_core.sql`.
- `members` (role: owner/advisor/viewer) and `is_member(min_role)` drive all RLS policies.
- `audit_log` is append-only: no update/delete policy and a trigger that raises on both.
- `sync_runs` (`cursor_since` = start, `next_cursor` = resume point), `staged_records` (PK
  connector+entity+source_id, so upserts are idempotent).
- `vault_secret_get`/`vault_secret_set`: service-role-only RPCs over Supabase Vault; writes audited
  (`20270110000000_sync_runner.sql`).
- `writeback_requests`: pending until an owner approves (ADR-0003).
- Triggers copy changes to `members` and `writeback_requests` into `audit_log`.

## Secrets
- Platform tokens (GitHub, Supabase, Vercel): CI secrets / local `.env`, never committed.
- QBO OAuth tokens: Supabase Vault in each instance via `SupabaseVaultTokenStore` (S-04, ADR-0009).
  Never in tables, never logged; only `service_role` can call the Vault RPCs.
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
