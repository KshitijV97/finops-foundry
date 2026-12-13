# Architecture (technical documentation)

## Shape
```
clients/<slug>.yaml ──► provisioner ──► Supabase project (ca-central-1)
                                     ├► Vercel project ──deploys──► apps/instance (this repo)
                                     ├► Vercel env (Supabase keys, QBO app settings)
                                     └► infra/instances.json ──► migration fan-out (CI)

QuickBooks Online ──► qbo-connector ──► sync-runner (S-04) ──► staged_records ──► instance app
      ▲   webhooks ──► verify ──► SyncCoalescer ──► runSync (S-05)
      └── write-back only via writeback_requests + owner approval
```
One codebase, one instance per client (ADR-0002): one shared app in `apps/instance`,
deployed by a separate Vercel project per client with its own Supabase project (ADR-0011). Every unit is a package with a port-based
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

## Instance app (`apps/instance`, S-07)
Next.js 15 (App Router), deployed once per client. See `apps/instance/README.md`.
- **Auth:** Supabase magic links, invited users only (`shouldCreateUser: false`). Middleware
  refreshes the session and sends signed-out visitors to `/login`. Only `/login`,
  `/auth/callback` and `/api/qbo/webhook` are public.
- **Data:** pages query as the signed-in user, so RLS decides visibility. Server code that
  writes (sync, Vault, audit) uses the service-role client in `lib/server/`.
- **QBO:** `/api/qbo/connect` (owners only, CSRF `state` cookie) → Intuit →
  `/api/qbo/callback` (state check, tokens to Vault, first sync after the response).
  `/api/qbo/webhook` runs the S-05 handler and uses `after()` for the pull.

## Provisioner
`buildPlan` is pure (config → ordered steps): Supabase project, Vercel project linked to
`APP_REPO` at `apps/instance`, Vercel env, registry entry. No GitHub repo is created (ADR-0011). `executePlan` runs steps through ports, passes
outputs forward (Supabase URL/anon key → Vercel env), stops on first failure and audits each
step. Each port method is an idempotent *ensure*, so recovery is "run it again".
Generated database passwords go to a `SecretSink`, never to logs.

## Migration fan-out (S-08)
`.github/workflows/migrate-fanout.yml` runs after CI succeeds on a push to `main` (or by manual
dispatch). The matrix comes from `buildMigrationMatrix` in `@atc/provisioner`
(`pnpm -s migration-matrix infra/instances.json`), which validates slugs (kebab-case) and
Supabase refs (20 lowercase letters) and rejects duplicates, so registry data never reaches a
shell unchecked. Each instance is one job (`fail-fast: false`) with a per-slug concurrency group,
so two rollouts never race on one database. Matrix values reach `run:` steps only through `env:`
(no `${{ }}` interpolation in scripts), the workflow token is read-only, and the commit checked
out is the one CI tested (`workflow_run.head_sha`). Per-instance DB passwords are GitHub secrets
named `DB_PASSWORD_<SLUG>` (`dbPasswordSecretName`). Jobs run `supabase link`, `db push
--dry-run`, then `db push`. `packages/provisioner/test/migrate-workflow.test.ts` asserts these
properties against the YAML so they cannot silently regress.
Because Vercel deploys before migrations apply, migrations must be backward compatible
(expand/contract); there is no automated rollback.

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

## Security baseline (S-10, ADR-0012)
`scripts/baseline/checks.mjs` holds four schema-wide catalog queries, each returning one row per
violation (`object`, `detail`):
- RLS on every `public` table
- no `anon`-executable function except the allow-list (`is_member(text)`)
- `search_path` set on every security definer function
- no insert/update/delete/truncate grant to `anon`

Extension-owned objects are skipped. `pnpm baseline:gen` renders
`supabase/tests/baseline.test.sql`: each rule passes on the migrated schema, then a fixture
breaks it inside the test transaction and the query must report it. A unit test fails if the
generated file is stale. `scripts/baseline-report.mjs` (`pnpm baseline:report`) runs the same SQL
through `pg` in one `read only` transaction that is always rolled back, and prints a table.
Migration `20270115000000_security_baseline.sql` revokes Supabase's default `anon` grants and
everyone's TRUNCATE, for existing and future objects.

## Secrets
- Platform tokens (GitHub, Supabase, Vercel): CI secrets / local `.env`, never committed.
- QBO OAuth tokens: Supabase Vault in each instance via `SupabaseVaultTokenStore` (S-04, ADR-0009).
  Never in tables, never logged; only `service_role` can call the Vault RPCs.
- `redact()` masks token/secret/password/SIN/account-number keys in every log line.
- `scripts/check-secrets.mjs` runs on pre-commit.
- `anon` has no write grants and calls no function except `is_member` (ADR-0012).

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
| Smoke | Playwright (S-07) | `apps/instance/e2e`, `pnpm e2e`, CI job `e2e` |

## Portability
Everything platform-specific sits behind a port: moving off Vercel or GitHub means one new
adapter. Supabase is open-source Postgres, so the schema and RLS move to any Postgres with
`auth.uid()` replaced. Post-MVP1: OpenTofu, self-hosted Supabase, OpenTelemetry backend.
