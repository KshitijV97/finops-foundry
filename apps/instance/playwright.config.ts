import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

/**
 * Smoke tests against a production build. Placeholder settings only: Supabase points at a
 * closed local port, so no test can reach a real database or QuickBooks (ADR-0004).
 */
export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "off" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `pnpm build && pnpm start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/login`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env: {
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "smoke-anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "smoke-service-key",
      ATC_INSTANCE_SLUG: "smoke-test",
      QBO_ENVIRONMENT: "sandbox",
      QBO_CLIENT_ID: "smoke-client",
      QBO_CLIENT_SECRET: "smoke-secret",
      QBO_WEBHOOK_VERIFIER: "smoke-verifier",
    },
  },
});
