#!/usr/bin/env node
// Cheap pre-commit secret scan for staged files. For deeper scanning add gitleaks in CI.
import { readFileSync } from "node:fs";

const patterns = [
  [/ghp_[A-Za-z0-9]{36}/, "GitHub token"],
  [/sbp_[A-Za-z0-9]{40}/, "Supabase access token"],
  [/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}/, "Supabase JWT key"],
  [/-----BEGIN (RSA |EC )?PRIVATE KEY-----/, "private key"],
  [/\b\d{3}[- ]\d{3}[- ]\d{3}\b/, "possible Canadian SIN"],
];

let bad = 0;
for (const file of process.argv.slice(2)) {
  if (/\.(png|jpg|ico|lock)$|pnpm-lock\.yaml$/.test(file)) continue;
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const [re, label] of patterns) {
    if (re.test(text)) {
      console.error(`✖ ${file}: looks like a ${label}`);
      bad++;
    }
  }
}
process.exit(bad ? 1 : 0);
