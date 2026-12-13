import { describe, expect, it } from "vitest";
import { isPublicPath, safeNextPath } from "../lib/routes.js";

describe("isPublicPath", () => {
  it("lets signed-out visitors reach only login, the auth callback and the QBO webhook", () => {
    for (const p of ["/login", "/auth/callback", "/api/qbo/webhook"]) {
      expect(isPublicPath(p)).toBe(true);
    }
    for (const p of ["/", "/api/qbo/connect", "/api/qbo/callback", "/auth/signout", "/loginx"]) {
      expect(isPublicPath(p)).toBe(false);
    }
  });
});

describe("safeNextPath", () => {
  it("keeps same-site paths and rejects open redirects", () => {
    expect(safeNextPath("/")).toBe("/");
    expect(safeNextPath("/reports?x=1")).toBe("/reports?x=1");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });
});
