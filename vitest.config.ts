import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/*/test/**/*.test.ts",
      "apps/*/test/**/*.test.ts",
      "scripts/test/**/*.test.mjs",
    ],
    // Fixture-first: no test may touch the network (ADR-0004).
    environment: "node",
    // Dot output only in a real terminal: it crashes when the hook runner reports 0 columns.
    reporters: process.env.CI || !process.stdout.columns ? ["default"] : ["dot"],
  },
});
