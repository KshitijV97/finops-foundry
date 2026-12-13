import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildPlan, loadClientConfig } from "../src/index.js";

/**
 * Every file in clients/ must be provisionable before anyone runs --apply (S-09: "a second
 * instance from the same template with zero code changes").
 */
const dir = new URL("../../../clients/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".yaml"));
const settings = {
  appRepo: "example-org/finops-foundry",
  appRootDirectory: "apps/instance",
  supabaseOrgId: "org",
  vercelTeamId: "team",
};

describe("clients/*.yaml", () => {
  it("has at least two synthetic demo clients", () => {
    expect(files.length).toBeGreaterThanOrEqual(2);
  });

  it.each(files)("%s is valid, named after its slug, synthetic and in Canada", (f) => {
    const cfg = loadClientConfig(readFileSync(new URL(f, dir), "utf8"));
    expect(`${cfg.slug}.yaml`).toBe(f);
    expect(cfg.region).toBe("ca-central-1");
    expect(cfg.qbo.environment).toBe("sandbox");
    expect(cfg.displayName).toMatch(/\(synthetic\)$/);
    expect(buildPlan(cfg, settings).map((s) => s.kind)).toEqual([
      "supabase.project",
      "vercel.project",
      "vercel.env",
      "registry.record",
    ]);
  });

  it("slugs are unique", () => {
    const slugs = files.map((f) => loadClientConfig(readFileSync(new URL(f, dir), "utf8")).slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
