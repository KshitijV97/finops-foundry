#!/usr/bin/env node
// Runs the security baseline (S-10) read-only against any Supabase/Postgres database and prints
// a pass/fail table. Used to review existing instances (S-11) without changing them.
//
//   BASELINE_DATABASE_URL='postgresql://…' pnpm baseline:report
//
// Read-only by construction: one transaction, `set transaction read only`, always rolled back.
// The connection string is never printed. Exit code: 0 all pass, 1 any fail, 2 usage/connection.
import { pathToFileURL } from "node:url";
import { CHECKS } from "./baseline/checks.mjs";

/**
 * @param {{query: (sql: string) => Promise<{rows: Array<{object: string, detail: string}>}>}} client
 * @param {typeof CHECKS} [checks]
 */
export async function runBaseline(client, checks = CHECKS) {
  await client.query("begin");
  try {
    await client.query("set transaction read only");
    const results = [];
    for (const c of checks) {
      const { rows } = await client.query(c.sql);
      results.push({
        id: c.id,
        title: c.title,
        why: c.why,
        ok: rows.length === 0,
        violations: rows,
      });
    }
    return results;
  } finally {
    await client.query("rollback");
  }
}

/** @param {Awaited<ReturnType<typeof runBaseline>>} results */
export function formatReport(results) {
  const width = Math.max(...results.map((r) => r.id.length));
  const out = ["Security baseline (S-10)", ""];
  for (const r of results) {
    out.push(`${r.ok ? "PASS" : "FAIL"}  ${r.id.padEnd(width)}  ${r.title}`);
    if (!r.ok) {
      out.push(`      why: ${r.why}`);
      for (const v of r.violations) out.push(`      - ${v.object}: ${v.detail}`);
    }
  }
  const failed = results.filter((r) => !r.ok).length;
  out.push(
    "",
    failed === 0
      ? `All ${results.length} checks passed.`
      : `${failed} of ${results.length} checks failed.`,
  );
  return out.join("\n");
}

async function main() {
  const url = process.env.BASELINE_DATABASE_URL;
  if (!url) {
    process.stderr.write(
      "Set BASELINE_DATABASE_URL to the instance's Postgres connection string.\n",
    );
    return 2;
  }
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: url, statement_timeout: 30_000 });
  try {
    await client.connect();
  } catch (e) {
    // pg error messages do not include the password; still, print only the message.
    process.stderr.write(`Could not connect: ${e.message}\n`);
    return 2;
  }
  try {
    const results = await runBaseline(client);
    process.stdout.write(`${formatReport(results)}\n`);
    return results.every((r) => r.ok) ? 0 : 1;
  } finally {
    await client.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().then(
    (code) => process.exit(code),
    (e) => {
      process.stderr.write(`${e.message}\n`);
      process.exit(2);
    },
  );
}
