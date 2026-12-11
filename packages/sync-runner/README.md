# @atc/sync-runner

Runs a `Connector` (from `@atc/core`) and stores what it returns in the client's Supabase
instance. Slice S-04; PRD R3 and R8.

## What it does (functional)
Each sync:
1. Works out where the last successful sync stopped (the *cursor*).
2. Opens a row in `sync_runs` marked `running`.
3. Pulls changes from the source system (everything on the first run, only changes after that).
4. Saves the records into `staged_records`. Re-sending a record updates it, so there are no duplicates.
5. Marks the run `ok` with the record count and the new cursor, or `failed` with the error text.

If anything fails, the cursor does not move, so the next run picks up the same changes again.
Nothing is lost. Every start, success and failure is written to the audit log.

## API (technical)
| Export | Purpose |
|---|---|
| `runSync(deps)` | One sync. Returns `Result<SyncRunSummary, Error>` and never throws. |
| `SyncStore` | Storage port: `lastCursor`, `openRun`, `upsertRecords`, `completeRun`, `failRun`. |
| `MemorySyncStore` | In-memory fake for tests (`failOpen`, `failNextUpsert` inject failures). |
| `SupabaseSyncStore` | `SyncStore` on `sync_runs` and `staged_records` via supabase-js. Upserts in chunks of 500. |
| `SupabaseVaultTokenStore<T>` | JSON secret in Supabase Vault. With `T = QboTokens` it is the QBO `TokenStore`. |
| `SupabaseAuditSink` | `AuditSink` that inserts into `audit_log`. Call `flush()` before the request ends. |
| `expireCursor`, `QBO_CDC_MAX_AGE_MS` | Fall back to a full load when a timestamp cursor is older than the QBO CDC window. |

### Wiring for one instance (server-side only)
```ts
import { createClient } from "@supabase/supabase-js";
import { QboConnector, type QboTokens } from "@atc/qbo-connector";
import {
  QBO_CDC_MAX_AGE_MS, SupabaseAuditSink, SupabaseSyncStore, SupabaseVaultTokenStore, runSync,
} from "@atc/sync-runner";

const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const audit = new SupabaseAuditSink(db);
const connector = new QboConnector({
  config, fetch, audit, target: "client:acme",
  tokens: new SupabaseVaultTokenStore<QboTokens>(db),
});
const result = await runSync({
  connector, audit, target: "client:acme",
  store: new SupabaseSyncStore(db),
  maxCursorAgeMs: QBO_CDC_MAX_AGE_MS,
});
const auditFailures = await audit.flush();
```

### Security
- Use a **service-role** client, and only on the server. `sync_runs` and `staged_records` only
  have read policies for members. The Vault RPCs `vault_secret_get` and `vault_secret_set` can
  only be called by `service_role` (migration `20270110000000_sync_runner.sql`).
- Tokens are stored in Vault, encrypted at rest, and never in a table. Error messages and audit
  entries never include the secret value. Audit `detail` is passed through `redact()`.
- Secret names must match `[a-z0-9_]{1,64}`. Both the client and the SQL function check this.

### Not handled here
- Scheduling: that comes later with Supabase cron.
- Two runs of the same connector at once: callers must not overlap runs. S-05's webhook should
  queue a run, not start a second one alongside.
- A run row left `running` because the process died is caught by the stale-sync alert (latest
  `ok` run older than 24 h).

## Tests
`pnpm test packages/sync-runner`: the runner uses the memory store, and the Supabase adapters
use a fake supabase-js client (`test/fake-supabase.ts`). The SQL side is covered by
`supabase/tests/sync_runner.test.sql` (pgTAP, run in CI).
