#!/usr/bin/env node
// Conventional Commits, with an optional slice reference, e.g.
//   feat(qbo): incremental CDC sync [S-03]
import { readFileSync } from "node:fs";

const msg = readFileSync(process.argv[2], "utf8").split("\n")[0];
const ok = /^(feat|fix|docs|test|refactor|chore|ci|perf|build)(\([a-z0-9-]+\))?!?: .{3,}/.test(msg);
if (!ok) {
  console.error(`✖ Commit message must follow Conventional Commits: "${msg}"`);
  process.exit(1);
}
