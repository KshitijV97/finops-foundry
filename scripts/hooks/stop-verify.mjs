#!/usr/bin/env node
// Claude Code Stop hook: the agent may not finish a turn while gates are red.
// Allows at most 3 consecutive blocks so a stuck agent hands back to the human
// instead of burning tokens in a loop.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const COUNTER = ".claude/.verify-blocks";
const MAX_BLOCKS = 3;

const r = spawnSync("node", ["scripts/verify-quiet.mjs"], { encoding: "utf8" });
if (r.status === 0) {
  if (existsSync(COUNTER)) rmSync(COUNTER);
  process.exit(0);
}
const blocks = existsSync(COUNTER) ? Number(readFileSync(COUNTER, "utf8")) + 1 : 1;
if (blocks > MAX_BLOCKS) {
  rmSync(COUNTER);
  process.stderr.write("Gates still red after 3 attempts: stop and ask the human.\n");
  process.exit(0);
}
writeFileSync(COUNTER, String(blocks));
process.stderr.write(
  `${r.stderr}\nFix the failure above before finishing (attempt ${blocks}/3).\n`,
);
process.exit(2);
