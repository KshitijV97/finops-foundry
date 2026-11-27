export type QboEnvironment = "sandbox" | "production";

export const QBO_AUTH_URL = "https://appcenter.intuit.com/connect/oauth2";
export const QBO_TOKEN_URL = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
export const QBO_SCOPE = "com.intuit.quickbooks.accounting";

export function apiBase(env: QboEnvironment): string {
  return env === "sandbox"
    ? "https://sandbox-quickbooks.api.intuit.com"
    : "https://quickbooks.api.intuit.com";
}

/** Entities synced in MVP1. Adding one is a config change, not a code change. */
export const DEFAULT_ENTITIES = ["Account", "Customer", "Vendor", "Invoice", "Bill"] as const;

export interface QboAppConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  environment: QboEnvironment;
}
