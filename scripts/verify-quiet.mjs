#!/usr/bin/env node
// Token-efficient gate for agents (ADR-0007): runs lint, typecheck and tests, prints
// one line on success and only the failing output (truncated) on failure.
// Exit code 2 tells Claude Code's Stop hook to keep working instead of stopping.
import { spawnSync } from "node:child_process";

const MAX = 4000;
const gates = [
  ["lint", ["biome", "check", "."]],
  ["typecheck", ["tsc", "-b"]],
  ["typecheck:app", ["tsc", "--noEmit", "-p", "apps/instance"]],
  ["test", ["vitest", "run", "--reporter=dot"]],
];

for (const [name, args] of gates) {
  const r = spawnSync("pnpm", ["exec", ...args], { encoding: "utf8" });
  if (r.status !== 0) {
    const out = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim();
    const tail = out.length > MAX ? `…${out.slice(-MAX)}` : out;
    process.stderr.write(`VERIFY FAILED at ${name}:\n${tail}\n`);
    process.exit(2);
  }
}
process.stdout.write("VERIFY OK (lint, typecheck, typecheck:app, test)\n");
