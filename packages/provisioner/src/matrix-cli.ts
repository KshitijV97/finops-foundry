#!/usr/bin/env node
/**
 * Prints the migration matrix as one line of JSON (used by .github/workflows/migrate-fanout.yml).
 * Usage: pnpm -s migration-matrix [path/to/instances.json]
 */
import { readFile } from "node:fs/promises";
import { buildMigrationMatrix } from "./migration-matrix.js";

async function main(file: string): Promise<void> {
  const matrix = buildMigrationMatrix(await readFile(file, "utf8"));
  process.stdout.write(`${JSON.stringify(matrix)}\n`);
}

main(process.argv[2] ?? "infra/instances.json").catch((e: Error) => {
  process.stderr.write(`${e.message}\n`);
  process.exit(1);
});
