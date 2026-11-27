import type { FetchLike, QboAppConfig, QboTokens, TokenStore } from "../src/index.js";

export const cfg: QboAppConfig = {
  clientId: "test-client",
  clientSecret: "test-secret",
  redirectUri: "http://localhost:3000/api/qbo/callback",
  environment: "sandbox",
};

export const NOW = new Date("2026-12-02T12:00:00Z");

export function freshTokens(overrides: Partial<QboTokens> = {}): QboTokens {
  return {
    accessToken: "access-1",
    refreshToken: "refresh-1",
    accessExpiresAt: "2026-12-02T13:00:00Z",
    refreshExpiresAt: "2027-03-01T00:00:00Z",
    realmId: "9130000000000001",
    ...overrides,
  };
}

export class MemoryTokenStore implements TokenStore {
  saved: QboTokens[] = [];
  constructor(private tokens: QboTokens | null) {}
  async load() {
    return this.tokens;
  }
  async save(t: QboTokens) {
    this.tokens = t;
    this.saved.push(t);
  }
}

export interface Call {
  url: string;
  init?: RequestInit;
}

/** Fake fetch: routes are [predicate, response-factory]; records every call. No network. */
export function fakeFetch(
  routes: Array<[(url: string) => boolean, () => Response]>,
): FetchLike & { calls: Call[] } {
  const calls: Call[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const route = routes.find(([match]) => match(url));
    if (!route) throw new Error(`Unexpected request in test: ${url}`);
    return route[1]();
  }) as FetchLike & { calls: Call[] };
  fn.calls = calls;
  return fn;
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const noSleep = { retries: 3, baseDelayMs: 1, sleep: async () => {} };
