import type { MemoryAuditSink } from "@atc/core";
import type { QboTokens, TokenStore } from "@atc/qbo-connector";
import { describe, expect, expectTypeOf, it } from "vitest";
import { SupabaseAuditSink, SupabaseVaultTokenStore } from "../src/index.js";
import { fakeSupabase, stepArg } from "./fake-supabase.js";

const tokens: QboTokens = {
  accessToken: "access-SECRET",
  refreshToken: "refresh-SECRET",
  accessExpiresAt: "2026-12-11T13:00:00Z",
  refreshExpiresAt: "2027-03-01T00:00:00Z",
  realmId: "9130000000000001",
};

describe("SupabaseVaultTokenStore", () => {
  it("is a drop-in TokenStore for the QBO connector", () => {
    const { client } = fakeSupabase();
    expectTypeOf(new SupabaseVaultTokenStore<QboTokens>(client)).toMatchTypeOf<TokenStore>();
  });

  it("save writes the JSON tokens through the vault_secret_set RPC", async () => {
    const { client, calls } = fakeSupabase();
    await new SupabaseVaultTokenStore<QboTokens>(client).save(tokens);
    expect(calls[0]?.kind).toBe("rpc");
    expect(calls[0]?.name).toBe("vault_secret_set");
    expect(stepArg(calls[0], "rpc")).toEqual({
      secret_name: "qbo_tokens",
      secret_value: JSON.stringify(tokens),
    });
  });

  it("load reads and parses the secret via vault_secret_get", async () => {
    const { client, calls } = fakeSupabase(() => ({ data: JSON.stringify(tokens) }));
    const loaded = await new SupabaseVaultTokenStore<QboTokens>(client, "acme_qbo").load();
    expect(loaded).toEqual(tokens);
    expect(calls[0]?.name).toBe("vault_secret_get");
    expect(stepArg(calls[0], "rpc")).toEqual({ secret_name: "acme_qbo" });
  });

  it("load returns null when nothing is stored yet", async () => {
    const { client } = fakeSupabase(() => ({ data: null }));
    expect(await new SupabaseVaultTokenStore<QboTokens>(client).load()).toBeNull();
  });

  it("rejects secret names that are not simple identifiers", () => {
    const { client } = fakeSupabase();
    expect(() => new SupabaseVaultTokenStore(client, "x'; drop table")).toThrow(/secret name/);
  });

  it("errors never contain the token values", async () => {
    const { client } = fakeSupabase(() => ({ error: { message: "permission denied" } }));
    const store = new SupabaseVaultTokenStore<QboTokens>(client);
    const e = await store.save(tokens).then(
      () => new Error("expected save to fail"),
      (x: unknown) => x as Error,
    );
    expect(e).toBeInstanceOf(Error);
    expect(e.message).toBe("vault save failed for qbo_tokens: permission denied");
    expect(e.message).not.toMatch(/SECRET/);
  });

  it("a corrupt stored value fails without echoing it", async () => {
    const { client } = fakeSupabase(() => ({ data: "{not json refresh-SECRET" }));
    const e = await new SupabaseVaultTokenStore(client).load().then(
      () => new Error("expected load to fail"),
      (x: unknown) => x as Error,
    );
    expect(e.message).toBe("vault secret qbo_tokens is not valid JSON");
  });
});

describe("SupabaseAuditSink", () => {
  it("is an AuditSink that inserts into audit_log with redacted detail", async () => {
    const { client, calls } = fakeSupabase();
    const sink = new SupabaseAuditSink(client);
    sink.record({
      actor: "system",
      action: "sync.run.completed",
      target: "client:demo",
      detail: { runId: 1, refresh_token: "nope" },
    });
    expect(await sink.flush()).toEqual([]);
    expect(calls[0]?.name).toBe("audit_log");
    expect(stepArg(calls[0], "insert")).toEqual({
      actor: "system",
      action: "sync.run.completed",
      target: "client:demo",
      detail: { runId: 1, refresh_token: "[REDACTED]" },
    });
  });

  it("flush reports failed writes instead of losing them silently", async () => {
    const { client } = fakeSupabase(() => ({ error: { message: "rls" } }));
    const sink = new SupabaseAuditSink(client);
    sink.record({ actor: "system", action: "a.b", target: "t" });
    expect(await sink.flush()).toEqual([new Error("audit_log insert failed for a.b: rls")]);
    expect(await sink.flush()).toEqual([]);
  });

  it("matches the AuditSink shape used by runners", () => {
    const { client } = fakeSupabase();
    expectTypeOf(new SupabaseAuditSink(client).record).toEqualTypeOf<MemoryAuditSink["record"]>();
  });
});
