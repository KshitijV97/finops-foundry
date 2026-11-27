#!/usr/bin/env node
// Claude Code PostToolUse hook: format the file the agent just wrote, silently.
// Keeps formatting noise out of the conversation (and out of the token budget).
import { spawnSync } from "node:child_process";

let input = "";
process.stdin.on("data", (c) => {
  input += c;
});
process.stdin.on("end", () => {
  const file = JSON.parse(input || "{}")?.tool_input?.file_path;
  if (file && /\.(ts|js|mjs|json)$/.test(file)) {
    spawnSync("pnpm", ["exec", "biome", "check", "--write", "--no-errors-on-unmatched", file], {
      stdio: "ignore",
    });
  }
  process.exit(0);
});
