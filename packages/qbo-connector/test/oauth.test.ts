import { describe, expect, it } from "vitest";
import { authorizationUrl, exchangeCode, getValidAccessToken } from "../src/index.js";
import { MemoryTokenStore, NOW, cfg, fakeFetch, freshTokens, json } from "./helpers.js";

const tokenResponse = {
  access_token: "access-2",
  refresh_token: "refresh-2",
  expires_in: 3600,
  x_refresh_token_expires_in: 8726400,
};

describe("authorizationUrl", () => {
  it("includes the accounting scope, redirect and state", () => {
    const url = new URL(authorizationUrl(cfg, "state-xyz"));
    expect(url.origin + url.pathname).toBe("https://appcenter.intuit.com/connect/oauth2");
    expect(url.searchParams.get("scope")).toBe("com.intuit.quickbooks.accounting");
    expect(url.searchParams.get("state")).toBe("state-xyz");
    expect(url.searchParams.get("redirect_uri")).toBe(cfg.redirectUri);
  });
});

describe("exchangeCode", () => {
  it("posts with basic auth and computes absolute expiries", async () => {
    const f = fakeFetch([[(u) => u.includes("tokens/bearer"), () => json(tokenResponse)]]);
    const t = await exchangeCode(cfg, f, "code-1", "realm-1", NOW);
    expect(t.accessExpiresAt).toBe("2026-12-02T13:00:00.000Z");
    expect(t.realmId).toBe("realm-1");
    const headers = f.calls[0]?.init?.headers as Record<string, string>;
    expect(headers.Authorization).toMatch(/^Basic /);
  });
});

describe("getValidAccessToken", () => {
  it("returns the stored token when it is not near expiry", async () => {
    const store = new MemoryTokenStore(freshTokens());
    const f = fakeFetch([]);
    const t = await getValidAccessToken(cfg, f, store, NOW);
    expect(t.accessToken).toBe("access-1");
    expect(f.calls).toHaveLength(0);
  });

  it("refreshes and persists the rotated refresh token when near expiry", async () => {
    const store = new MemoryTokenStore(freshTokens({ accessExpiresAt: "2026-12-02T12:02:00Z" }));
    const f = fakeFetch([[(u) => u.includes("tokens/bearer"), () => json(tokenResponse)]]);
    const t = await getValidAccessToken(cfg, f, store, NOW);
    expect(t.accessToken).toBe("access-2");
    expect(store.saved[0]?.refreshToken).toBe("refresh-2");
  });

  it("fails loudly when the refresh token has expired", async () => {
    const store = new MemoryTokenStore(freshTokens({ refreshExpiresAt: "2026-12-01T00:00:00Z" }));
    await expect(getValidAccessToken(cfg, fakeFetch([]), store, NOW)).rejects.toThrow(/reconnect/);
  });

  it("fails when the client never connected", async () => {
    await expect(
      getValidAccessToken(cfg, fakeFetch([]), new MemoryTokenStore(null), NOW),
    ).rejects.toThrow(/not connected/);
  });
});
