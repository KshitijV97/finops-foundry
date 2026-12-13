import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

/**
 * Contract test for .github/workflows/migrate-fanout.yml (S-08). The workflow changes every
 * client database, so its safety properties are pinned here and can't regress silently.
 */
const text = readFileSync(
  new URL("../../../.github/workflows/migrate-fanout.yml", import.meta.url),
  "utf8",
);
// biome-ignore lint/suspicious/noExplicitAny: parsed YAML is untyped
const wf: any = parse(text);
// biome-ignore lint/suspicious/noExplicitAny: parsed YAML is untyped
const steps = (job: string): any[] => wf.jobs[job].steps;

describe("migrate-fanout workflow", () => {
  it("runs only after the ci workflow on main, or by hand", () => {
    expect(wf.on.workflow_run).toEqual({
      workflows: ["ci"],
      types: ["completed"],
      branches: ["main"],
    });
    expect(Object.keys(wf.on).sort()).toEqual(["workflow_dispatch", "workflow_run"]);
  });

  it("requires a successful ci run from a push to this repository (not a fork PR named main)", () => {
    const cond: string = wf.jobs.matrix.if;
    expect(cond).toContain("github.event.workflow_run.conclusion == 'success'");
    expect(cond).toContain("github.event.workflow_run.event == 'push'");
    expect(cond).toContain(
      "github.event.workflow_run.head_repository.full_name == github.repository",
    );
  });

  it("migrates exactly the commit ci tested", () => {
    for (const job of ["matrix", "migrate"]) {
      const checkout = steps(job).find((s) => String(s.uses).startsWith("actions/checkout"));
      expect(checkout.with.ref).toBe("${{ github.event.workflow_run.head_sha || github.sha }}");
    }
  });

  it("isolates instances: no fail-fast, one job at a time per instance", () => {
    expect(wf.jobs.migrate.strategy["fail-fast"]).toBe(false);
    expect(wf.jobs.migrate.concurrency).toEqual({
      group: "migrate-${{ matrix.instance.slug }}",
      "cancel-in-progress": false,
    });
  });

  it("never interpolates registry values straight into shell scripts (injection)", () => {
    for (const job of Object.keys(wf.jobs)) {
      for (const s of steps(job)) {
        if (typeof s.run === "string") {
          expect(s.run, `${job}: ${s.name ?? s.run}`).not.toMatch(/\$\{\{[^}]*matrix\./);
        }
      }
    }
  });

  it("builds the matrix with the tested provisioner code, not inline jq", () => {
    const run = steps("matrix")
      .map((s) => s.run ?? "")
      .join("\n");
    expect(run).toContain("pnpm -s migration-matrix");
    expect(run).not.toContain("jq");
  });

  it("checks the password secret exists, previews, then pushes", () => {
    const names = steps("migrate").map((s) => s.name);
    const order = [
      "Check database password secret",
      "Link project",
      "Preview pending migrations",
      "Apply migrations",
    ];
    expect(names.filter((n: string) => order.includes(n))).toEqual(order);
  });

  it("uses a pinned Supabase CLI and least-privilege token permissions", () => {
    const cli = steps("migrate").find((s) => String(s.uses).startsWith("supabase/setup-cli"));
    expect(cli.with.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(wf.permissions).toEqual({ contents: "read" });
  });
});
