import {
  type Connector,
  MemoryAuditSink,
  type StagedRecord,
  type SyncBatch,
  type SyncCursor,
} from "@atc/core";
import { describe, expect, it } from "vitest";
import { MemorySyncStore, QBO_CDC_MAX_AGE_MS, expireCursor, runSync } from "../src/index.js";

const NOW = new Date("2026-12-11T12:00:00Z");
const TARGET = "client:demo-construction";

function rec(id: string, overrides: Partial<StagedRecord> = {}): StagedRecord {
  return {
    entity: "Invoice",
    sourceId: id,
    updatedAt: "2026-12-10T00:00:00Z",
    deleted: false,
    payload: { Id: id },
    ...overrides,
  };
}

/** Scripted connector: returns the queued batches (or throws the queued errors) in order. */
class ScriptedConnector implements Connector {
  readonly name = "quickbooks-online";
  readonly cursors: SyncCursor[] = [];
  constructor(private readonly script: (SyncBatch | Error)[]) {}
  async pull(cursor: SyncCursor): Promise<SyncBatch> {
    this.cursors.push(cursor);
    const next = this.script.shift();
    if (!next) throw new Error("script exhausted");
    if (next instanceof Error) throw next;
    return next;
  }
  async health() {
    return { healthy: true };
  }
}

const deps = (connector: Connector, store: MemorySyncStore, audit = new MemoryAuditSink()) => ({
  connector,
  store,
  audit,
  target: TARGET,
  now: () => NOW,
});

describe("runSync", () => {
  it("first run is a full load: opens a run, upserts records, closes ok with next cursor", async () => {
    const store = new MemorySyncStore(() => NOW);
    const connector = new ScriptedConnector([
      { records: [rec("1"), rec("2")], nextCursor: { since: "2026-12-11T11:59:00Z" } },
    ]);

    const result = await runSync(deps(connector, store));

    expect(result).toEqual({
      ok: true,
      value: {
        runId: 1,
        mode: "full",
        recordCount: 2,
        nextCursor: { since: "2026-12-11T11:59:00Z" },
      },
    });
    expect(connector.cursors).toEqual([{ since: null }]);
    expect(store.runs).toEqual([
      {
        id: 1,
        connector: "quickbooks-online",
        mode: "full",
        startedAt: NOW.toISOString(),
        finishedAt: NOW.toISOString(),
        status: "ok",
        recordCount: 2,
        cursorSince: null,
        nextCursor: "2026-12-11T11:59:00Z",
        error: null,
      },
    ]);
    expect(store.records.size).toBe(2);
    expect(store.records.get("quickbooks-online|Invoice|1")?.syncRunId).toBe(1);
  });

  it("next run resumes from the stored cursor in cdc mode and upserts (no duplicates)", async () => {
    const store = new MemorySyncStore(() => NOW);
    const connector = new ScriptedConnector([
      { records: [rec("1"), rec("2")], nextCursor: { since: "c1" } },
      {
        records: [rec("2", { deleted: true, payload: { Id: "2", status: "Deleted" } })],
        nextCursor: { since: "c2" },
      },
    ]);

    await runSync(deps(connector, store));
    const second = await runSync(deps(connector, store));

    expect(connector.cursors).toEqual([{ since: null }, { since: "c1" }]);
    expect(second.ok && second.value.mode).toBe("cdc");
    expect(store.runs.map((r) => [r.mode, r.cursorSince, r.nextCursor])).toEqual([
      ["full", null, "c1"],
      ["cdc", "c1", "c2"],
    ]);
    expect(store.records.size).toBe(2);
    const two = store.records.get("quickbooks-online|Invoice|2");
    expect(two?.deleted).toBe(true);
    expect(two?.syncRunId).toBe(2);
  });

  it("an explicit cursor override forces a full reload", async () => {
    const store = new MemorySyncStore(() => NOW);
    const connector = new ScriptedConnector([
      { records: [], nextCursor: { since: "c1" } },
      { records: [], nextCursor: { since: "c9" } },
    ]);
    await runSync(deps(connector, store));
    const r = await runSync({ ...deps(connector, store), cursor: { since: null } });
    expect(connector.cursors[1]).toEqual({ since: null });
    expect(r.ok && r.value.mode).toBe("full");
  });

  it("falls back to a full load when the stored cursor is older than the CDC window", async () => {
    const store = new MemorySyncStore(() => NOW);
    const connector = new ScriptedConnector([
      { records: [], nextCursor: { since: "2026-10-01T00:00:00Z" } },
      { records: [], nextCursor: { since: "2026-12-11T11:59:00Z" } },
    ]);
    await runSync(deps(connector, store));
    const r = await runSync({ ...deps(connector, store), maxCursorAgeMs: QBO_CDC_MAX_AGE_MS });
    expect(connector.cursors[1]).toEqual({ since: null });
    expect(r.ok && r.value.mode).toBe("full");
  });

  it("expireCursor keeps recent, null and non-timestamp cursors", () => {
    const max = QBO_CDC_MAX_AGE_MS;
    expect(expireCursor({ since: "2026-12-01T00:00:00Z" }, NOW, max)).toEqual({
      since: "2026-12-01T00:00:00Z",
    });
    expect(expireCursor({ since: null }, NOW, max)).toEqual({ since: null });
    expect(expireCursor({ since: "page-token-abc" }, NOW, max)).toEqual({
      since: "page-token-abc",
    });
    expect(expireCursor({ since: "2020-01-01T00:00:00Z" }, NOW)).toEqual({
      since: "2020-01-01T00:00:00Z",
    });
  });

  it("a failed pull marks the run failed with error text and keeps the old cursor", async () => {
    const store = new MemorySyncStore(() => NOW);
    const connector = new ScriptedConnector([
      { records: [rec("1")], nextCursor: { since: "c1" } },
      new Error("QBO 503 Service Unavailable"),
    ]);

    await runSync(deps(connector, store));
    const failed = await runSync(deps(connector, store));

    expect(failed.ok).toBe(false);
    expect(!failed.ok && failed.error.message).toBe("QBO 503 Service Unavailable");
    expect(store.runs[1]).toMatchObject({
      status: "failed",
      error: "QBO 503 Service Unavailable",
      finishedAt: NOW.toISOString(),
      nextCursor: null,
    });
    expect(await store.lastCursor("quickbooks-online")).toEqual({ since: "c1" });
  });

  it("a failed upsert fails the run and does not advance the cursor (no data loss)", async () => {
    const store = new MemorySyncStore(() => NOW);
    store.failNextUpsert = new Error("connection reset");
    const connector = new ScriptedConnector([{ records: [rec("1")], nextCursor: { since: "c1" } }]);

    const r = await runSync(deps(connector, store));

    expect(r.ok).toBe(false);
    expect(store.runs[0]?.status).toBe("failed");
    expect(store.runs[0]?.error).toBe("connection reset");
    expect(await store.lastCursor("quickbooks-online")).toEqual({ since: null });
  });

  it("truncates very long error text", async () => {
    const store = new MemorySyncStore(() => NOW);
    const connector = new ScriptedConnector([new Error("x".repeat(5000))]);
    await runSync(deps(connector, store));
    expect(store.runs[0]?.error?.length).toBeLessThanOrEqual(2000);
  });

  it("returns an error without throwing when the run row cannot be opened", async () => {
    const store = new MemorySyncStore(() => NOW);
    store.failOpen = new Error("database unavailable");
    const connector = new ScriptedConnector([]);
    const r = await runSync(deps(connector, store));
    expect(r.ok).toBe(false);
    expect(connector.cursors).toEqual([]);
    expect(store.runs).toEqual([]);
  });

  it("records started/completed and failed audit events (PRD R8)", async () => {
    const store = new MemorySyncStore(() => NOW);
    const audit = new MemoryAuditSink(() => NOW);
    const connector = new ScriptedConnector([
      { records: [rec("1")], nextCursor: { since: "c1" } },
      new Error("boom"),
    ]);

    await runSync(deps(connector, store, audit));
    await runSync(deps(connector, store, audit));

    expect(audit.events.map((e) => e.action)).toEqual([
      "sync.run.started",
      "sync.run.completed",
      "sync.run.started",
      "sync.run.failed",
    ]);
    expect(audit.events.every((e) => e.target === TARGET && e.actor === "system")).toBe(true);
    expect(audit.events[1]?.detail).toMatchObject({
      runId: 1,
      connector: "quickbooks-online",
      mode: "full",
      recordCount: 1,
    });
    expect(audit.events[3]?.detail).toMatchObject({ runId: 2, error: "boom" });
  });
});
