import type {
  AuditSink,
  Connector,
  HealthStatus,
  Logger,
  StagedRecord,
  SyncBatch,
  SyncCursor,
} from "@atc/core";
import { silentLogger } from "@atc/core";
import { DEFAULT_ENTITIES, type QboAppConfig, apiBase } from "./config.js";
import { type FetchLike, type RetryOptions, defaultRetry, fetchWithRetry } from "./http.js";
import { type TokenStore, getValidAccessToken } from "./oauth.js";

/** Pinned API minor version so Intuit changes don't silently alter payloads. */
export const QBO_MINOR_VERSION = "75";
const PAGE_SIZE = 1000;

interface QboEntity {
  Id: string;
  status?: string;
  MetaData?: { LastUpdatedTime?: string };
  [k: string]: unknown;
}

export interface QboConnectorDeps {
  config: QboAppConfig;
  tokens: TokenStore;
  fetch: FetchLike;
  audit: AuditSink;
  logger?: Logger;
  entities?: readonly string[];
  retry?: RetryOptions;
  now?: () => Date;
  /** Instance identifier for audit/log context, e.g. "client:acme-construction". */
  target: string;
}

export function toStaged(entity: string, e: QboEntity): StagedRecord {
  return {
    entity,
    sourceId: e.Id,
    updatedAt: e.MetaData?.LastUpdatedTime ?? "",
    deleted: e.status === "Deleted",
    payload: e,
  };
}

/**
 * QuickBooks Online implementation of the shared Connector contract (ADR-0003).
 * - First run (cursor null): paged full load via the query endpoint.
 * - Later runs: Change Data Capture (CDC) since the last cursor, including deletions.
 */
export class QboConnector implements Connector {
  readonly name = "quickbooks-online";
  private readonly log: Logger;
  private readonly entities: readonly string[];
  private readonly now: () => Date;

  constructor(private readonly deps: QboConnectorDeps) {
    this.log = deps.logger ?? silentLogger;
    this.entities = deps.entities ?? DEFAULT_ENTITIES;
    this.now = deps.now ?? (() => new Date());
  }

  private async get(path: string, params: Record<string, string>): Promise<unknown> {
    const t = await getValidAccessToken(
      this.deps.config,
      this.deps.fetch,
      this.deps.tokens,
      this.now(),
    );
    const qs = new URLSearchParams({ ...params, minorversion: QBO_MINOR_VERSION });
    const url = `${apiBase(this.deps.config.environment)}/v3/company/${t.realmId}/${path}?${qs}`;
    const res = await fetchWithRetry(
      this.deps.fetch,
      url,
      { headers: { Authorization: `Bearer ${t.accessToken}`, Accept: "application/json" } },
      this.deps.retry ?? defaultRetry,
    );
    return res.json();
  }

  private async fullLoad(): Promise<StagedRecord[]> {
    const out: StagedRecord[] = [];
    for (const entity of this.entities) {
      for (let start = 1; ; start += PAGE_SIZE) {
        const body = (await this.get("query", {
          query: `select * from ${entity} startposition ${start} maxresults ${PAGE_SIZE}`,
        })) as { QueryResponse?: Record<string, QboEntity[] | number> };
        const rows = (body.QueryResponse?.[entity] as QboEntity[] | undefined) ?? [];
        out.push(...rows.map((r) => toStaged(entity, r)));
        if (rows.length < PAGE_SIZE) break;
      }
    }
    return out;
  }

  private async changesSince(since: string): Promise<StagedRecord[]> {
    const body = (await this.get("cdc", {
      entities: this.entities.join(","),
      changedSince: since,
    })) as { CDCResponse?: Array<{ QueryResponse?: Array<Record<string, QboEntity[]>> }> };
    const out: StagedRecord[] = [];
    for (const cdc of body.CDCResponse ?? []) {
      for (const qr of cdc.QueryResponse ?? []) {
        for (const [entity, rows] of Object.entries(qr)) {
          if (!Array.isArray(rows)) continue;
          out.push(...rows.map((r) => toStaged(entity, r)));
        }
      }
    }
    return out;
  }

  async pull(cursor: SyncCursor): Promise<SyncBatch> {
    const startedAt = this.now().toISOString();
    const mode = cursor.since ? "cdc" : "full";
    const records = cursor.since ? await this.changesSince(cursor.since) : await this.fullLoad();
    this.log.log("info", "qbo.pull", { mode, count: records.length, target: this.deps.target });
    this.deps.audit.record({
      actor: "system",
      action: "qbo.sync.completed",
      target: this.deps.target,
      detail: { mode, count: records.length, since: cursor.since },
    });
    return { records, nextCursor: { since: startedAt } };
  }

  async health(): Promise<HealthStatus> {
    try {
      await this.get("query", { query: "select count(*) from Account" });
      return { healthy: true };
    } catch (e) {
      return { healthy: false, reason: (e as Error).message };
    }
  }
}
