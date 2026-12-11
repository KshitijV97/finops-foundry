import type { StagedRecord, SyncCursor } from "@atc/core";

export type SyncMode = "full" | "cdc";

export interface OpenRunInput {
  connector: string;
  mode: SyncMode;
  /** Cursor the run starts from (null for a full load). */
  cursorSince: string | null;
}

export interface CompleteRunInput {
  recordCount: number;
  /** Where the next run resumes. Only stored once the records are persisted. */
  nextCursor: SyncCursor;
}

/**
 * Storage port for sync bookkeeping and staged data (S-04).
 * Production: `SupabaseSyncStore` (`sync_runs` + `staged_records`). Tests: `MemorySyncStore`.
 * A new storage backend implements this interface; `runSync` does not change.
 */
export interface SyncStore {
  /** Cursor to resume from: `next_cursor` of the newest successful run, or `{ since: null }`. */
  lastCursor(connector: string): Promise<SyncCursor>;
  /** Inserts a `running` row and returns its id. */
  openRun(input: OpenRunInput): Promise<number>;
  /** Idempotent upsert keyed on (connector, entity, sourceId); tags rows with the run id. */
  upsertRecords(runId: number, connector: string, records: StagedRecord[]): Promise<void>;
  completeRun(runId: number, input: CompleteRunInput): Promise<void>;
  failRun(runId: number, error: string): Promise<void>;
}

export interface MemoryRun {
  id: number;
  connector: string;
  mode: SyncMode;
  startedAt: string;
  finishedAt: string | null;
  status: "running" | "ok" | "failed";
  recordCount: number | null;
  cursorSince: string | null;
  nextCursor: string | null;
  error: string | null;
}

export interface MemoryRecord extends StagedRecord {
  connector: string;
  syncRunId: number;
}

/** In-memory `SyncStore` for tests. Set `failOpen` / `failNextUpsert` to inject failures. */
export class MemorySyncStore implements SyncStore {
  readonly runs: MemoryRun[] = [];
  readonly records = new Map<string, MemoryRecord>();
  failOpen: Error | null = null;
  failNextUpsert: Error | null = null;

  constructor(private readonly now: () => Date = () => new Date()) {}

  async lastCursor(connector: string): Promise<SyncCursor> {
    const ok = this.runs.filter((r) => r.connector === connector && r.status === "ok");
    return { since: ok.at(-1)?.nextCursor ?? null };
  }

  async openRun(input: OpenRunInput): Promise<number> {
    if (this.failOpen) throw this.failOpen;
    const id = this.runs.length + 1;
    this.runs.push({
      id,
      ...input,
      startedAt: this.now().toISOString(),
      finishedAt: null,
      status: "running",
      recordCount: null,
      nextCursor: null,
      error: null,
    });
    return id;
  }

  async upsertRecords(runId: number, connector: string, records: StagedRecord[]): Promise<void> {
    const failure = this.failNextUpsert;
    if (failure) {
      this.failNextUpsert = null;
      throw failure;
    }
    for (const r of records) {
      this.records.set(`${connector}|${r.entity}|${r.sourceId}`, {
        ...r,
        connector,
        syncRunId: runId,
      });
    }
  }

  async completeRun(runId: number, input: CompleteRunInput): Promise<void> {
    Object.assign(this.run(runId), {
      status: "ok",
      finishedAt: this.now().toISOString(),
      recordCount: input.recordCount,
      nextCursor: input.nextCursor.since,
    });
  }

  async failRun(runId: number, error: string): Promise<void> {
    Object.assign(this.run(runId), {
      status: "failed",
      finishedAt: this.now().toISOString(),
      error,
    });
  }

  private run(id: number): MemoryRun {
    const run = this.runs.find((r) => r.id === id);
    if (!run) throw new Error(`unknown sync run ${id}`);
    return run;
  }
}
