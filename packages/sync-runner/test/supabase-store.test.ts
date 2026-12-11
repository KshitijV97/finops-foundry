import type { StagedRecord } from "@atc/core";
import { describe, expect, it } from "vitest";
import { SupabaseSyncStore } from "../src/index.js";
import { fakeSupabase, stepArg } from "./fake-supabase.js";

const NOW = new Date("2026-12-11T12:00:00Z");

function rec(id: string, updatedAt = "2026-12-10T00:00:00Z"): StagedRecord {
  return { entity: "Invoice", sourceId: id, updatedAt, deleted: false, payload: { Id: id } };
}

describe("SupabaseSyncStore", () => {
  it("openRun inserts a running sync_runs row and returns its id", async () => {
    const { client, calls } = fakeSupabase(() => ({ data: { id: 42 } }));
    const store = new SupabaseSyncStore(client, () => NOW);

    const id = await store.openRun({
      connector: "quickbooks-online",
      mode: "cdc",
      cursorSince: "c1",
    });

    expect(id).toBe(42);
    expect(calls[0]?.name).toBe("sync_runs");
    expect(stepArg(calls[0], "insert")).toEqual({
      connector: "quickbooks-online",
      mode: "cdc",
      cursor_since: "c1",
      started_at: NOW.toISOString(),
      status: "running",
    });
    expect(stepArg(calls[0], "select")).toBe("id");
  });

  it("upsertRecords maps to staged_records columns, keyed on the primary key", async () => {
    const { client, calls } = fakeSupabase();
    const store = new SupabaseSyncStore(client, () => NOW);

    await store.upsertRecords(7, "quickbooks-online", [rec("1"), rec("2", "")]);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.name).toBe("staged_records");
    expect(stepArg(calls[0], "upsert")).toEqual([
      {
        connector: "quickbooks-online",
        entity: "Invoice",
        source_id: "1",
        updated_at: "2026-12-10T00:00:00Z",
        deleted: false,
        payload: { Id: "1" },
        sync_run_id: 7,
      },
      {
        connector: "quickbooks-online",
        entity: "Invoice",
        source_id: "2",
        updated_at: null, // QBO can omit LastUpdatedTime; "" is not a valid timestamptz
        deleted: false,
        payload: { Id: "2" },
        sync_run_id: 7,
      },
    ]);
    expect(stepArg(calls[0], "upsert", 1)).toEqual({ onConflict: "connector,entity,source_id" });
  });

  it("upsertRecords writes in chunks so large full loads stay under request limits", async () => {
    const { client, calls } = fakeSupabase();
    const store = new SupabaseSyncStore(client, () => NOW, { chunkSize: 2 });
    await store.upsertRecords(1, "q", [rec("1"), rec("2"), rec("3"), rec("4"), rec("5")]);
    expect(calls.map((c) => (stepArg(c, "upsert") as unknown[]).length)).toEqual([2, 2, 1]);
  });

  it("upsertRecords with no records makes no call", async () => {
    const { client, calls } = fakeSupabase();
    await new SupabaseSyncStore(client, () => NOW).upsertRecords(1, "q", []);
    expect(calls).toEqual([]);
  });

  it("completeRun closes the row ok with count and next cursor", async () => {
    const { client, calls } = fakeSupabase();
    await new SupabaseSyncStore(client, () => NOW).completeRun(9, {
      recordCount: 3,
      nextCursor: { since: "c2" },
    });
    expect(calls[0]?.name).toBe("sync_runs");
    expect(stepArg(calls[0], "update")).toEqual({
      status: "ok",
      finished_at: NOW.toISOString(),
      record_count: 3,
      next_cursor: "c2",
    });
    expect(calls[0]?.steps.find((s) => s[0] === "eq")).toEqual(["eq", "id", 9]);
  });

  it("failRun closes the row failed with error text", async () => {
    const { client, calls } = fakeSupabase();
    await new SupabaseSyncStore(client, () => NOW).failRun(9, "QBO 503");
    expect(stepArg(calls[0], "update")).toEqual({
      status: "failed",
      finished_at: NOW.toISOString(),
      error: "QBO 503",
    });
    expect(calls[0]?.steps.find((s) => s[0] === "eq")).toEqual(["eq", "id", 9]);
  });

  it("lastCursor reads the newest ok run for the connector", async () => {
    const { client, calls } = fakeSupabase(() => ({ data: { next_cursor: "c5" } }));
    const cursor = await new SupabaseSyncStore(client, () => NOW).lastCursor("quickbooks-online");
    expect(cursor).toEqual({ since: "c5" });
    expect(calls[0]?.steps).toEqual([
      ["select", "next_cursor"],
      ["eq", "connector", "quickbooks-online"],
      ["eq", "status", "ok"],
      ["order", "finished_at", { ascending: false }],
      ["limit", 1],
      ["maybeSingle"],
    ]);
  });

  it("lastCursor is null when there is no successful run yet", async () => {
    const { client } = fakeSupabase(() => ({ data: null }));
    expect(await new SupabaseSyncStore(client, () => NOW).lastCursor("q")).toEqual({ since: null });
  });

  it("surfaces Supabase errors as thrown Errors naming the operation", async () => {
    const { client } = fakeSupabase(() => ({ error: { message: "permission denied" } }));
    const store = new SupabaseSyncStore(client, () => NOW);
    await expect(
      store.openRun({ connector: "q", mode: "full", cursorSince: null }),
    ).rejects.toThrow("sync_runs.open failed: permission denied");
    await expect(store.upsertRecords(1, "q", [rec("1")])).rejects.toThrow(
      "staged_records.upsert failed: permission denied",
    );
    await expect(store.lastCursor("q")).rejects.toThrow("sync_runs.lastCursor failed");
  });
});
