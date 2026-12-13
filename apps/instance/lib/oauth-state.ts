import { randomBytes, timingSafeEqual } from "node:crypto";

/** Cookie holding the OAuth `state` between /api/qbo/connect and /api/qbo/callback. */
export const OAUTH_STATE_COOKIE = "qbo_oauth_state";

/** 256-bit random value, base64url: protects the QBO connect flow against CSRF. */
export function newOAuthState(): string {
  return randomBytes(32).toString("base64url");
}

/** Constant-time comparison of the cookie value and the `state` Intuit sent back. */
export function statesMatch(
  expected: string | null | undefined,
  received: string | null | undefined,
): boolean {
  if (!expected || !received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}
