import { describe, expect, it } from "vitest";
import { MemoryAuditSink, jsonLogger, redact } from "../src/index.js";

describe("redact", () => {
  it("masks secret-looking keys and keeps the rest", () => {
    expect(redact({ access_token: "abc", realmId: "123", client_secret: "x" })).toEqual({
      access_token: "[REDACTED]",
      realmId: "123",
      client_secret: "[REDACTED]",
    });
  });
});

describe("jsonLogger", () => {
  it("writes one parseable JSON line per call with redaction applied", () => {
    const lines: string[] = [];
    jsonLogger((l) => lines.push(l)).log("info", "hello", { refresh_token: "r", n: 1 });
    const parsed = JSON.parse(lines[0] ?? "{}");
    expect(parsed).toMatchObject({
      level: "info",
      msg: "hello",
      refresh_token: "[REDACTED]",
      n: 1,
    });
  });
});

describe("MemoryAuditSink", () => {
  it("timestamps events with the injected clock", () => {
    const sink = new MemoryAuditSink(() => new Date("2027-01-05T00:00:00Z"));
    sink.record({ actor: "system", action: "test.ran", target: "unit" });
    expect(sink.events[0]?.at).toBe("2027-01-05T00:00:00.000Z");
  });
});
