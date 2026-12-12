import { createHmac } from "node:crypto";
import { type Connector, MemoryAuditSink, type SyncBatch, type SyncCursor } from "@atc/core";
import { type CdcTrigger, createQboWebhookHandler } from "@atc/qbo-connector";
import { describe, expect, expectTypeOf, it } from "vitest";
import { MemorySyncStore, SyncCoalescer, runSync } from "../src/index.js";

const NOW = new Date("2026-12-12T12:00:00Z");
const REALM = "9130000000000001";
const body = JSON.stringify({
  eventNotifications: [
    {
      realmId: REALM,
      dataChangeEvent: {
        entities: [
          { name: "Invoice", id: "1001", operation: "Update" },
          { name: "Bill", id: "7", operation: "Delete" },
        ],
      },
    },
  ],
});
const signature = createHmac("sha256", "verifier").update(body).digest("base64");

class CountingConnector implements Connector {
  readonly name = "quickbooks-online";
  readonly cursors: SyncCursor[] = [];
  async pull(cursor: SyncCursor): Promise<SyncBatch> {
    this.cursors.push(cursor);
    return { records: [], nextCursor: { since: `c${this.cursors.length}` } };
  }
  async health() {
    return { healthy: true };
  }
}

describe("webhook → SyncCoalescer → runSync", () => {
  it("SyncCoalescer is the handler's CdcTrigger", () => {
    expectTypeOf<SyncCoalescer>().toMatchTypeOf<CdcTrigger>();
  });

  it("a signed webhook produces exactly one CDC run recorded in sync_runs", async () => {
    const store = new MemorySyncStore(() => NOW);
    await store.openRun({ connector: "quickbooks-online", mode: "full", cursorSince: null });
    await store.completeRun(1, { recordCount: 0, nextCursor: { since: "2026-12-12T11:00:00Z" } });

    const connector = new CountingConnector();
    const audit = new MemoryAuditSink(() => NOW);
    const coalescer = new SyncCoalescer(async () => {
      const r = await runSync({ connector, store, audit, target: "client:demo", now: () => NOW });
      if (!r.ok) throw r.error;
    });
    const handle = createQboWebhookHandler({
      verifierToken: "verifier",
      trigger: coalescer,
      audit,
      target: "client:demo",
      acceptRealm: (r) => r === REALM,
    });

    const res = await handle({
      rawBody: body,
      header: (n) => (n === "intuit-signature" ? signature : null),
    });
    expect(res.status).toBe(200);
    await res.background;

    expect(connector.cursors).toEqual([{ since: "2026-12-12T11:00:00Z" }]);
    expect(store.runs.map((r) => [r.mode, r.status])).toEqual([
      ["full", "ok"],
      ["cdc", "ok"],
    ]);
    expect(audit.events.map((e) => e.action)).toEqual([
      "qbo.webhook.received",
      "sync.run.started",
      "sync.run.completed",
    ]);
  });

  it("a burst of webhooks during a run costs at most one extra run", async () => {
    const store = new MemorySyncStore(() => NOW);
    const connector = new CountingConnector();
    const audit = new MemoryAuditSink(() => NOW);
    const coalescer = new SyncCoalescer(async () => {
      await runSync({ connector, store, audit, target: "client:demo", now: () => NOW });
    });
    const handle = createQboWebhookHandler({
      verifierToken: "verifier",
      trigger: coalescer,
      audit,
      target: "client:demo",
    });
    const req = { rawBody: body, header: () => signature };

    const responses = await Promise.all(Array.from({ length: 5 }, () => handle(req)));
    await Promise.all(responses.map((r) => r.background));

    expect(responses.every((r) => r.status === 200)).toBe(true);
    expect(connector.cursors).toHaveLength(2);
    expect(store.runs.every((r) => r.status === "ok")).toBe(true);
  });
});
