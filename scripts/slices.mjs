// Reads docs/slices/S-*.md front matter. Used by the plan-integrity test and `pnpm slices`.
import { readFileSync, readdirSync } from "node:fs";

const DIR = new URL("../docs/slices/", import.meta.url);

/** @returns {{id: string, file: string, status: string, depends: string[], context: string[]}[]} */
export function loadSlices() {
  return readdirSync(DIR)
    .filter((f) => /^S-\d+-.*\.md$/.test(f))
    .map((file) => {
      const text = readFileSync(new URL(file, DIR), "utf8");
      const id = file.match(/^S-\d+/)[0];
      const status = text.match(/^status:\s*(\S+)/m)?.[1] ?? "";
      const deps = text.match(/^depends:\s*\[(.*)\]/m)?.[1] ?? "";
      const ctx = text.match(/^context:\n((?: {2}- .*\n)+)/m)?.[1] ?? "";
      return {
        id,
        file,
        status,
        depends: deps
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean),
        context: ctx
          .split("\n")
          .map((l) => l.replace(/^ {2}- /, "").trim())
          .filter(Boolean),
      };
    })
    .sort((a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2)));
}

/** The order /factory-next will take ready slices in, assuming each one finishes. */
export function buildOrder(slices) {
  const done = new Set(slices.filter((s) => s.status === "done").map((s) => s.id));
  const order = [];
  for (;;) {
    const next = slices.find(
      (s) => s.status === "ready" && !done.has(s.id) && s.depends.every((d) => done.has(d)),
    );
    if (!next) return order;
    done.add(next.id);
    order.push(next.id);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const slices = loadSlices();
  const order = buildOrder(slices);
  const byId = new Map(slices.map((s) => [s.id, s]));
  process.stdout.write(`Build order (${order.length} ready slices):\n`);
  order.forEach((id, i) =>
    process.stdout.write(`${String(i + 1).padStart(2)}. ${byId.get(id).file}\n`),
  );
  const waiting = slices.filter((s) => s.status === "needs-input").map((s) => s.id);
  process.stdout.write(`Waiting on a human: ${waiting.join(", ")}\n`);
}
