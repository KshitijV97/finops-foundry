import {
  type AuditEvent,
  type AuditSink,
  type StagedRecord,
  type SyncCursor,
  redact,
} from "@atc/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CompleteRunInput, OpenRunInput, SyncStore } from "./store.js";

/**
 * Supabase adapters for one client instance (ADR-0002). They need a **service-role** client
 * created server-side: `sync_runs`/`staged_records` have read-only RLS policies, and the
 * Vault RPCs are only executable by `service_role`. Never ship that key to a browser.
 */

interface PgError {
  message: string;
}

function check<T>(op: string, res: { data: T; error: PgError | null }): T {
  if (res.error) throw new Error(`${op} failed: ${res.error.message}`);
  return res.data;
}

export interface SupabaseSyncStoreOptions {
  /** Rows per upsert request; keeps full loads under PostgREST body limits. */
  chunkSize?: number;
}

export class SupabaseSyncStore implements SyncStore {
  private readonly chunkSize: number;

  constructor(
    private readonly db: SupabaseClient,
    private readonly now: () => Date = () => new Date(),
    options: SupabaseSyncStoreOptions = {},
  ) {
    this.chunkSize = options.chunkSize ?? 500;
  }

  async lastCursor(connector: string): Promise<SyncCursor> {
    const row = check(
      "sync_runs.lastCursor",
      await this.db
        .from("sync_runs")
        .select("next_cursor")
        .eq("connector", connector)
        .eq("status", "ok")
        .order("finished_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ) as { next_cursor: string | null } | null;
    return { since: row?.next_cursor ?? null };
  }

  async openRun(input: OpenRunInput): Promise<number> {
    const row = check(
      "sync_runs.open",
      await this.db
        .from("sync_runs")
        .insert({
          connector: input.connector,
          mode: input.mode,
          cursor_since: input.cursorSince,
          started_at: this.now().toISOString(),
          status: "running",
        })
        .select("id")
        .single(),
    ) as { id: number };
    return row.id;
  }

  async upsertRecords(runId: number, connector: string, records: StagedRecord[]): Promise<void> {
    for (let i = 0; i < records.length; i += this.chunkSize) {
      const rows = records.slice(i, i + this.chunkSize).map((r) => ({
        connector,
        entity: r.entity,
        source_id: r.sourceId,
        updated_at: r.updatedAt || null,
        deleted: r.deleted,
        payload: r.payload,
        sync_run_id: runId,
      }));
      check(
        "staged_records.upsert",
        await this.db
          .from("staged_records")
          .upsert(rows, { onConflict: "connector,entity,source_id" }),
      );
    }
  }

  async completeRun(runId: number, input: CompleteRunInput): Promise<void> {
    check(
      "sync_runs.complete",
      await this.db
        .from("sync_runs")
        .update({
          status: "ok",
          finished_at: this.now().toISOString(),
          record_count: input.recordCount,
          next_cursor: input.nextCursor.since,
        })
        .eq("id", runId),
    );
  }

  async failRun(runId: number, error: string): Promise<void> {
    check(
      "sync_runs.fail",
      await this.db
        .from("sync_runs")
        .update({ status: "failed", finished_at: this.now().toISOString(), error })
        .eq("id", runId),
    );
  }
}

const SECRET_NAME = /^[a-z0-9_]{1,64}$/;

/**
 * Stores a JSON secret (e.g. QBO OAuth tokens) in Supabase Vault through the
 * `vault_secret_get` / `vault_secret_set` RPCs (migration 20270110000000_sync_runner.sql).
 * Implements the QBO connector's `TokenStore` when `T = QboTokens`.
 * Error messages never include the secret value.
 */
export class SupabaseVaultTokenStore<T = unknown> {
  constructor(
    private readonly db: SupabaseClient,
    readonly secretName = "qbo_tokens",
  ) {
    if (!SECRET_NAME.test(secretName)) {
      throw new Error("vault secret name must match [a-z0-9_]{1,64}");
    }
  }

  async load(): Promise<T | null> {
    const res = await this.db.rpc("vault_secret_get", { secret_name: this.secretName });
    if (res.error) {
      throw new Error(`vault load failed for ${this.secretName}: ${res.error.message}`);
    }
    if (res.data === null || res.data === undefined) return null;
    try {
      return JSON.parse(res.data as string) as T;
    } catch {
      throw new Error(`vault secret ${this.secretName} is not valid JSON`);
    }
  }

  async save(value: T): Promise<void> {
    const res = await this.db.rpc("vault_secret_set", {
      secret_name: this.secretName,
      secret_value: JSON.stringify(value),
    });
    if (res.error) {
      throw new Error(`vault save failed for ${this.secretName}: ${res.error.message}`);
    }
  }
}

/**
 * Production `AuditSink`: inserts into the append-only `audit_log` table (PRD R8).
 * `record` is synchronous by contract, so writes run in the background; call `flush()`
 * before the process/request ends. It returns the writes that failed (and clears them).
 */
export class SupabaseAuditSink implements AuditSink {
  private pending: Promise<Error | null>[] = [];

  constructor(private readonly db: SupabaseClient) {}

  record(event: Omit<AuditEvent, "at">): void {
    const write = Promise.resolve(
      this.db.from("audit_log").insert({
        actor: event.actor,
        action: event.action,
        target: event.target,
        detail: redact(event.detail ?? {}),
      }),
    ).then(
      (res) =>
        res.error
          ? new Error(`audit_log insert failed for ${event.action}: ${res.error.message}`)
          : null,
      (e: unknown) => new Error(`audit_log insert failed for ${event.action}: ${String(e)}`),
    );
    this.pending.push(write);
  }

  async flush(): Promise<Error[]> {
    const pending = this.pending;
    this.pending = [];
    return (await Promise.all(pending)).filter((e): e is Error => e !== null);
  }
}
