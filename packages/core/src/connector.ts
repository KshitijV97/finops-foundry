/**
 * The contract every source-system connector implements (ADR-0003).
 * QuickBooks Online is the first; payroll, banking and job costing plug in later
 * without changes to the platform.
 */
export interface SyncCursor {
  /** Opaque per-connector position, e.g. last change timestamp. */
  since: string | null;
}

export interface StagedRecord {
  entity: string; // e.g. "Account", "Invoice"
  sourceId: string;
  updatedAt: string;
  deleted: boolean;
  payload: Record<string, unknown>;
}

export interface SyncBatch {
  records: StagedRecord[];
  nextCursor: SyncCursor;
}

export interface HealthStatus {
  healthy: boolean;
  reason?: string;
}

export interface Connector {
  readonly name: string;
  /** Pull everything changed since the cursor. Must be idempotent. */
  pull(cursor: SyncCursor): Promise<SyncBatch>;
  /** Cheap check used by alerting (e.g. token expired, API unreachable). */
  health(): Promise<HealthStatus>;
}
