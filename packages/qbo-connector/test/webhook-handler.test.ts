import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { MemoryAuditSink } from "@atc/core";
import { describe, expect, it } from "vitest";
import { type CdcTrigger, type WebhookRequest, createQboWebhookHandler } from "../src/index.js";

const VERIFIER = "verifier-token";
const REALM = "9130000000000001";
const OTHER_REALM = "9130000000000999";
const multiRealm = readFileSync(
  new URL("./fixtures/webhook-multi-realm.json", import.meta.url),
  "utf8",
);
const sign = (b: string, key = VERIFIER) => createHmac("sha256", key).update(b).digest("base64");

function request(rawBody: string, signature: string | null): WebhookRequest {
  return {
    rawBody,
    header: (name) => (name.toLowerCase() === "intuit-signature" ? signature : null),
  };
}

class RecordingTrigger implements CdcTrigger {
  readonly realms: string[] = [];
  constructor(private readonly result: () => Promise<void> = async () => {}) {}
  requestSync(realmId: string): Promise<void> {
    this.realms.push(realmId);
    return this.result();
  }
}

function setup(trigger: CdcTrigger = new RecordingTrigger(), acceptRealm?: (r: string) => boolean) {
  const audit = new MemoryAuditSink();
  const handle = createQboWebhookHandler({
    verifierToken: VERIFIER,
    trigger,
    audit,
    target: "client:demo-construction",
    acceptRealm,
  });
  return { handle, audit, trigger };
}

describe("createQboWebhookHandler", () => {
  it("returns 401 and triggers nothing when the signature is missing or wrong", async () => {
    const trigger = new RecordingTrigger();
    const { handle, audit } = setup(trigger);

    expect((await handle(request(multiRealm, null))).status).toBe(401);
    expect((await handle(request(multiRealm, sign(multiRealm, "wrong")))).status).toBe(401);
    expect((await handle(request(`${multiRealm} `, sign(multiRealm)))).status).toBe(401);

    expect(trigger.realms).toEqual([]);
    expect(audit.events.map((e) => e.action)).toEqual([
      "qbo.webhook.rejected",
      "qbo.webhook.rejected",
      "qbo.webhook.rejected",
    ]);
  });

  it("triggers exactly one CDC pull per realm, however many entities changed", async () => {
    const trigger = new RecordingTrigger();
    const { handle } = setup(trigger);

    const res = await handle(request(multiRealm, sign(multiRealm)));
    await res.background;

    expect(res.status).toBe(200);
    expect(trigger.realms).toEqual([REALM, OTHER_REALM]);
  });

  it("ignores realms this instance does not own", async () => {
    const trigger = new RecordingTrigger();
    const { handle, audit } = setup(trigger, (r) => r === REALM);

    const res = await handle(request(multiRealm, sign(multiRealm)));
    await res.background;

    expect(trigger.realms).toEqual([REALM]);
    const received = audit.events.find((e) => e.action === "qbo.webhook.received");
    expect(received?.detail).toEqual({ realms: 2, accepted: 1, entities: 4 });
  });

  it("responds without waiting for the pull (queued, not awaited)", async () => {
    const never = new Promise<void>(() => {});
    const trigger = new RecordingTrigger(() => never);
    const { handle } = setup(trigger);

    const started = Date.now();
    const res = await handle(request(multiRealm, sign(multiRealm)));

    expect(res.status).toBe(200);
    expect(Date.now() - started).toBeLessThan(3000);
    expect(trigger.realms).toHaveLength(2);
  });

  it("a failing pull is logged, never rejects the background promise or the response", async () => {
    const trigger = new RecordingTrigger(() => Promise.reject(new Error("QBO down")));
    const { handle } = setup(trigger);
    const lines: string[] = [];
    const h = createQboWebhookHandler({
      verifierToken: VERIFIER,
      trigger,
      audit: new MemoryAuditSink(),
      target: "client:demo",
      logger: {
        log: (level, msg, fields) => lines.push(`${level} ${msg} ${JSON.stringify(fields)}`),
      },
    });

    const res = await h(request(multiRealm, sign(multiRealm)));
    expect(res.status).toBe(200);
    await expect(res.background).resolves.toBeUndefined();
    expect(
      lines.some((l) => l.startsWith("error qbo.webhook.sync_failed") && l.includes("QBO down")),
    ).toBe(true);
    await handle(request(multiRealm, sign(multiRealm))).then((r) => r.background);
  });

  it("returns 400 for a correctly signed body that is not valid JSON", async () => {
    const trigger = new RecordingTrigger();
    const { handle } = setup(trigger);
    const res = await handle(request("not json", sign("not json")));
    expect(res.status).toBe(400);
    expect(trigger.realms).toEqual([]);
  });

  it("acknowledges a signed payload with no changes without triggering", async () => {
    const trigger = new RecordingTrigger();
    const { handle } = setup(trigger);
    const empty = JSON.stringify({ eventNotifications: [] });
    const res = await handle(request(empty, sign(empty)));
    expect(res.status).toBe(200);
    expect(trigger.realms).toEqual([]);
  });

  it("reads the signature header case-insensitively via the request accessor", async () => {
    const trigger = new RecordingTrigger();
    const { handle } = setup(trigger);
    const res = await handle({
      rawBody: multiRealm,
      header: (n) => (n === "intuit-signature" ? sign(multiRealm) : null),
    });
    expect(res.status).toBe(200);
  });
});
