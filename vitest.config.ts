import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts"],
    // Fixture-first: no test may touch the network (ADR-0004).
    environment: "node",
    reporters: process.env.CI ? ["default"] : ["dot"],
  },
});
