import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { InstanceRegistry, SecretSink } from "./types.js";

/**
 * Demo-grade local implementations, secrets in `.provision-state/` (gitignored), registry in `infra/instances.json` (committed).
 * Production swaps these for a GitHub/Infisical secret sink and a registry table or
 * a committed `instances.json` that the migration fan-out workflow reads.
 */
export function fileRegistry(dir: string): InstanceRegistry {
  const file = join(dir, "instances.json");
  return {
    async record(entry) {
      await mkdir(dir, { recursive: true });
      const list: Array<typeof entry> = JSON.parse(await readFile(file, "utf8").catch(() => "[]"));
      const next = [...list.filter((e) => e.slug !== entry.slug), entry];
      await writeFile(file, `${JSON.stringify(next, null, 2)}\n`);
    },
  };
}

export function fileSecretSink(dir: string): SecretSink {
  const file = join(dir, "secrets.local.json");
  return {
    async put(name, value) {
      await mkdir(dir, { recursive: true });
      const all = JSON.parse(await readFile(file, "utf8").catch(() => "{}"));
      all[name] = value;
      await writeFile(file, `${JSON.stringify(all, null, 2)}\n`, { mode: 0o600 });
    },
  };
}
