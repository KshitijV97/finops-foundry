import { describe, expect, it } from "vitest";
import { newOAuthState, statesMatch } from "../lib/oauth-state.js";

describe("OAuth state", () => {
  it("is long, random and URL-safe", () => {
    const a = newOAuthState();
    const b = newOAuthState();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
  });

  it("matches only the identical value", () => {
    const s = newOAuthState();
    expect(statesMatch(s, s)).toBe(true);
    expect(statesMatch(s, newOAuthState())).toBe(false);
    expect(statesMatch(s, `${s}x`)).toBe(false);
    expect(statesMatch(undefined, s)).toBe(false);
    expect(statesMatch(s, null)).toBe(false);
    expect(statesMatch("", "")).toBe(false);
  });
});
