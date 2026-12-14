#!/usr/bin/env node
// Writes supabase/tests/baseline.test.sql from scripts/baseline/checks.mjs (`pnpm baseline:gen`).
import { writeFileSync } from "node:fs";
import { CHECKS, renderPgTap } from "./checks.mjs";

const target = new URL("../../supabase/tests/baseline.test.sql", import.meta.url);
writeFileSync(target, renderPgTap(CHECKS));
process.stdout.write("wrote supabase/tests/baseline.test.sql\n");
