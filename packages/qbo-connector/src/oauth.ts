import { QBO_AUTH_URL, QBO_SCOPE, QBO_TOKEN_URL, type QboAppConfig } from "./config.js";
import { type FetchLike, fetchWithRetry } from "./http.js";

export interface QboTokens {
  accessToken: string;
  refreshToken: string;
  /** Absolute expiry instants, ISO-8601. */
  accessExpiresAt: string;
  refreshExpiresAt: string;
  realmId: string;
}

/** Where the token for one client instance is persisted (Supabase Vault in production). */
export interface TokenStore {
  load(): Promise<QboTokens | null>;
  save(tokens: QboTokens): Promise<void>;
}

export function authorizationUrl(cfg: QboAppConfig, state: string): string {
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    response_type: "code",
    scope: QBO_SCOPE,
    redirect_uri: cfg.redirectUri,
    state,
  });
  return `${QBO_AUTH_URL}?${params.toString()}`;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  x_refresh_token_expires_in: number;
}

async function tokenRequest(
  cfg: QboAppConfig,
  fetchFn: FetchLike,
  body: Record<string, string>,
): Promise<TokenResponse> {
  const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64");
  const res = await fetchWithRetry(fetchFn, QBO_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(body).toString(),
  });
  return (await res.json()) as TokenResponse;
}

function toTokens(r: TokenResponse, realmId: string, now: Date): QboTokens {
  return {
    accessToken: r.access_token,
    refreshToken: r.refresh_token,
    accessExpiresAt: new Date(now.getTime() + r.expires_in * 1000).toISOString(),
    refreshExpiresAt: new Date(now.getTime() + r.x_refresh_token_expires_in * 1000).toISOString(),
    realmId,
  };
}

export async function exchangeCode(
  cfg: QboAppConfig,
  fetchFn: FetchLike,
  code: string,
  realmId: string,
  now = new Date(),
): Promise<QboTokens> {
  const r = await tokenRequest(cfg, fetchFn, {
    grant_type: "authorization_code",
    code,
    redirect_uri: cfg.redirectUri,
  });
  return toTokens(r, realmId, now);
}

/**
 * Returns a valid access token, refreshing (and persisting the rotated refresh token)
 * when the current one expires within `skewMs`. Intuit rotates refresh tokens, so
 * failing to save the new one is the classic silent integration failure.
 */
export async function getValidAccessToken(
  cfg: QboAppConfig,
  fetchFn: FetchLike,
  store: TokenStore,
  now = new Date(),
  skewMs = 5 * 60 * 1000,
): Promise<QboTokens> {
  const current = await store.load();
  if (!current) throw new Error("QBO not connected: no tokens stored");
  if (new Date(current.refreshExpiresAt).getTime() <= now.getTime()) {
    throw new Error("QBO refresh token expired: client must reconnect");
  }
  if (new Date(current.accessExpiresAt).getTime() - skewMs > now.getTime()) return current;

  const r = await tokenRequest(cfg, fetchFn, {
    grant_type: "refresh_token",
    refresh_token: current.refreshToken,
  });
  const next = toTokens(r, current.realmId, now);
  await store.save(next);
  return next;
}
