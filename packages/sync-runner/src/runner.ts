import {
  type AuditSink,
  type Connector,
  type Logger,
  type Result,
  type SyncCursor,
  err,
  ok,
  silentLogger,
} from "@atc/core";
import type { SyncMode, SyncStore } from "./store.js";

/** Longest error text stored in `sync_runs.error` and audit detail. */
export const MAX_ERROR_LENGTH = 2000;

export interface RunSyncDeps {
  connector: Connector;
  store: SyncStore;
  audit: AuditSink;
  /** Instance identifier for audit/log context, e.g. "client:acme-construction". */
  target: string;
  logger?: Logger;
  now?: () => Date;
  /** Override the stored cursor, e.g. `{ since: null }` to force a full reload. */
  cursor?: SyncCursor;
  /**
   * Force a full load when the stored cursor is an ISO timestamp older than this many ms.
   * QBO keeps roughly 30 days of change history, so use `QBO_CDC_MAX_AGE_MS` for QBO.
   */
  maxCursorAgeMs?: number;
}

/** QBO Change Data Capture only looks back about 30 days; stay a day inside that. */
export const QBO_CDC_MAX_AGE_MS = 29 * 24 * 60 * 60 * 1000;

/** Returns `{ since: null }` (full load) when a timestamp cursor is too old for incremental sync. */
export function expireCursor(cursor: SyncCursor, now: Date, maxAgeMs?: number): SyncCursor {
  if (maxAgeMs === undefined || cursor.since === null) return cursor;
  const at = Date.parse(cursor.since);
  if (Number.isNaN(at)) return cursor;
  return now.getTime() - at > maxAgeMs ? { since: null } : cursor;
}

export interface SyncRunSummary {
  runId: number;
  mode: SyncMode;
  recordCount: number;
  nextCursor: SyncCursor;
}

const errorText = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).slice(0, MAX_ERROR_LENGTH);

/**
 * Runs one sync for one connector (S-04, PRD R3/R8):
 * resolve cursor → open `sync_runs` row → pull → upsert `staged_records` → close row.
 *
 * The cursor only advances when `completeRun` runs, i.e. after the records are stored, so a
 * crash or failed write makes the next run re-pull the same window instead of losing data.
 * Never throws: failures come back as `{ ok: false }` and the run row is marked `failed`.
 */
export async function runSync(deps: RunSyncDeps): Promise<Result<SyncRunSummary, Error>> {
  const { connector, store, audit, target } = deps;
  const log = deps.logger ?? silentLogger;
  const name = connector.name;
  const now = deps.now ?? (() => new Date());

  let runId: number;
  let mode: SyncMode;
  let cursor: SyncCursor;
  try {
    cursor = deps.cursor ?? expireCursor(await store.lastCursor(name), now(), deps.maxCursorAgeMs);
    mode = cursor.since === null ? "full" : "cdc";
    runId = await store.openRun({ connector: name, mode, cursorSince: cursor.since });
  } catch (e) {
    log.log("error", "sync.run.open_failed", { connector: name, target, error: errorText(e) });
    return err(new Error(errorText(e)));
  }

  audit.record({
    actor: "system",
    action: "sync.run.started",
    target,
    detail: { runId, connector: name, mode, since: cursor.since },
  });
  log.log("info", "sync.run.started", { runId, connector: name, mode, target });

  try {
    const batch = await connector.pull(cursor);
    await store.upsertRecords(runId, name, batch.records);
    await store.completeRun(runId, {
      recordCount: batch.records.length,
      nextCursor: batch.nextCursor,
    });

    const summary: SyncRunSummary = {
      runId,
      mode,
      recordCount: batch.records.length,
      nextCursor: batch.nextCursor,
    };
    audit.record({
      actor: "system",
      action: "sync.run.completed",
      target,
      detail: { ...summary, connector: name, nextCursor: batch.nextCursor.since },
    });
    log.log("info", "sync.run.completed", { runId, connector: name, mode, target });
    return ok(summary);
  } catch (e) {
    const message = errorText(e);
    try {
      await store.failRun(runId, message);
    } catch (closeError) {
      // The row stays `running`; the stale-sync alert (latest ok run > 24 h) still fires.
      log.log("error", "sync.run.close_failed", { runId, error: errorText(closeError) });
    }
    audit.record({
      actor: "system",
      action: "sync.run.failed",
      target,
      detail: { runId, connector: name, mode, error: message },
    });
    log.log("error", "sync.run.failed", { runId, connector: name, target, error: message });
    return err(new Error(message));
  }
}
