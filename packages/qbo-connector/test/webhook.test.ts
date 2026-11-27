import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseWebhook, verifyWebhookSignature } from "../src/index.js";

const body = JSON.stringify({
  eventNotifications: [
    {
      realmId: "9130000000000001",
      dataChangeEvent: { entities: [{ name: "Invoice", id: "1001", operation: "Update" }] },
    },
  ],
});
const sign = (b: string, key: string) => createHmac("sha256", key).update(b).digest("base64");

describe("verifyWebhookSignature", () => {
  it("accepts a correctly signed payload", () => {
    expect(verifyWebhookSignature(body, sign(body, "verifier"), "verifier")).toBe(true);
  });
  it("rejects a tampered payload, wrong key, or missing header", () => {
    expect(verifyWebhookSignature(`${body} `, sign(body, "verifier"), "verifier")).toBe(false);
    expect(verifyWebhookSignature(body, sign(body, "other"), "verifier")).toBe(false);
    expect(verifyWebhookSignature(body, undefined, "verifier")).toBe(false);
  });
});

describe("parseWebhook", () => {
  it("flattens entity changes", () => {
    expect(parseWebhook(body)).toEqual([
      { realmId: "9130000000000001", entity: "Invoice", id: "1001", operation: "Update" },
    ]);
  });
});
