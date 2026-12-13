import { describe, expect, it } from "vitest";
import { publicEnv, serverEnv } from "../lib/env.js";

const full = {
  NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  SUPABASE_SERVICE_ROLE_KEY: "service",
  ATC_INSTANCE_SLUG: "demo-construction",
  QBO_ENVIRONMENT: "sandbox",
  QBO_CLIENT_ID: "cid",
  QBO_CLIENT_SECRET: "csecret",
  QBO_WEBHOOK_VERIFIER: "verifier",
};

describe("env", () => {
  it("parses the public settings", () => {
    expect(publicEnv(full)).toEqual({
      supabaseUrl: "https://ref.supabase.co",
      supabaseAnonKey: "anon",
    });
  });

  it("parses the server settings", () => {
    expect(serverEnv(full)).toEqual({
      supabaseUrl: "https://ref.supabase.co",
      supabaseAnonKey: "anon",
      serviceRoleKey: "service",
      slug: "demo-construction",
      target: "client:demo-construction",
      qbo: {
        clientId: "cid",
        clientSecret: "csecret",
        environment: "sandbox",
        webhookVerifier: "verifier",
        redirectUri: undefined,
      },
    });
  });

  it("lists every missing variable by name and never echoes values", () => {
    const { QBO_CLIENT_SECRET: _a, SUPABASE_SERVICE_ROLE_KEY: _b, ...partial } = full;
    expect(() => serverEnv(partial)).toThrow(
      "Missing environment variables: SUPABASE_SERVICE_ROLE_KEY, QBO_CLIENT_SECRET",
    );
  });

  it("rejects an unknown QBO environment", () => {
    expect(() => serverEnv({ ...full, QBO_ENVIRONMENT: "prod" })).toThrow(/QBO_ENVIRONMENT/);
  });

  it("accepts an explicit redirect URI override", () => {
    const env = serverEnv({ ...full, QBO_REDIRECT_URI: "https://x.example/api/qbo/callback" });
    expect(env.qbo.redirectUri).toBe("https://x.example/api/qbo/callback");
  });
});
