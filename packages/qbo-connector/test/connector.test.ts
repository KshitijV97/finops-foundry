import { MemoryAuditSink } from "@atc/core";
import { describe, expect, it } from "vitest";
import { QboConnector } from "../src/index.js";
import cdc from "./fixtures/cdc.json" with { type: "json" };
import accounts from "./fixtures/query-account.json" with { type: "json" };
import invoices from "./fixtures/query-invoice.json" with { type: "json" };
import { MemoryTokenStore, NOW, cfg, fakeFetch, freshTokens, json, noSleep } from "./helpers.js";

function build(f: ReturnType<typeof fakeFetch>, entities = ["Account", "Invoice"]) {
  const audit = new MemoryAuditSink(() => NOW);
  const connector = new QboConnector({
    config: cfg,
    tokens: new MemoryTokenStore(freshTokens()),
    fetch: f,
    audit,
    entities,
    retry: noSleep,
    now: () => NOW,
    target: "client:demo-construction",
  });
  return { connector, audit };
}

const isQuery = (entity: string) => (u: string) =>
  u.includes("/query?") &&
  new URL(u).searchParams.get("query")?.includes(`from ${entity}`) === true;

describe("QboConnector.pull — full load", () => {
  it("stages every entity from the query endpoint on first run", async () => {
    const f = fakeFetch([
      [isQuery("Account"), () => json(accounts)],
      [isQuery("Invoice"), () => json(invoices)],
    ]);
    const { connector, audit } = build(f);
    const batch = await connector.pull({ since: null });

    expect(batch.records.map((r) => `${r.entity}:${r.sourceId}`)).toEqual([
      "Account:35",
      "Account:36",
      "Invoice:1001",
    ]);
    expect(batch.nextCursor.since).toBe(NOW.toISOString());
    expect(audit.events[0]).toMatchObject({
      action: "qbo.sync.completed",
      detail: { mode: "full", count: 3 },
    });
  });

  it("calls the sandbox host with a pinned minor version and bearer token", async () => {
    const f = fakeFetch([
      [isQuery("Account"), () => json(accounts)],
      [isQuery("Invoice"), () => json(invoices)],
    ]);
    await build(f).connector.pull({ since: null });
    const first = f.calls[0];
    expect(first?.url).toContain("https://sandbox-quickbooks.api.intuit.com/v3/company/");
    expect(first?.url).toContain("minorversion=75");
    expect((first?.init?.headers as Record<string, string>).Authorization).toBe("Bearer access-1");
  });
});

describe("QboConnector.pull — incremental CDC", () => {
  it("returns changes and marks deletions", async () => {
    const f = fakeFetch([[(u) => u.includes("/cdc?"), () => json(cdc)]]);
    const batch = await build(f, ["Invoice", "Bill"]).connector.pull({
      since: "2026-12-02T00:00:00Z",
    });
    expect(batch.records).toHaveLength(2);
    expect(batch.records.find((r) => r.entity === "Bill")).toMatchObject({
      sourceId: "77",
      deleted: true,
    });
    expect(f.calls[0]?.url).toContain("changedSince=2026-12-02T00%3A00%3A00Z");
  });

  it("retries on 429 then succeeds", async () => {
    let n = 0;
    const f = fakeFetch([
      [(u) => u.includes("/cdc?"), () => (n++ === 0 ? json({}, 429) : json(cdc))],
    ]);
    const batch = await build(f).connector.pull({ since: "2026-12-02T00:00:00Z" });
    expect(batch.records).toHaveLength(2);
    expect(f.calls).toHaveLength(2);
  });
});

describe("QboConnector.health", () => {
  it("reports unhealthy instead of throwing when the API errors", async () => {
    const f = fakeFetch([[() => true, () => json({ Fault: {} }, 401)]]);
    const h = await build(f).connector.health();
    expect(h).toEqual({ healthy: false, reason: "HTTP 401" });
  });
});
