import { readFileSync } from "node:fs";
import { MemoryAuditSink } from "@atc/core";
import { describe, expect, it } from "vitest";
import { buildPlan, executePlan, loadClientConfig } from "../src/index.js";
import { fakePorts } from "./fakes.js";

const yaml = readFileSync(
  new URL("../../../clients/demo-construction.yaml", import.meta.url),
  "utf8",
);
const settings = {
  githubOrg: "acme-finops",
  templateRepo: "atc-instance-template",
  supabaseOrgId: "org-1",
  vercelTeamId: "team-1",
};

describe("loadClientConfig", () => {
  it("parses the example client and applies Canadian defaults", () => {
    const cfg = loadClientConfig(yaml);
    expect(cfg.slug).toBe("demo-construction");
    expect(cfg.region).toBe("ca-central-1");
  });

  it("rejects an invalid slug", () => {
    expect(() => loadClientConfig("slug: Bad_Slug\ndisplayName: x\nqbo: {}\n")).toThrow(/kebab/);
  });

  it("rejects regions outside Canada", () => {
    expect(() =>
      loadClientConfig("slug: x\ndisplayName: x\nregion: us-east-1\nqbo: {}\n"),
    ).toThrow();
  });
});

describe("buildPlan", () => {
  it("is deterministic and orders steps so outputs flow forward", () => {
    const plan = buildPlan(loadClientConfig(yaml), settings);
    expect(plan.map((s) => s.kind)).toEqual([
      "github.repo",
      "supabase.project",
      "vercel.project",
      "vercel.env",
      "registry.record",
    ]);
    expect(buildPlan(loadClientConfig(yaml), settings)).toEqual(plan);
  });
});

describe("executePlan", () => {
  const cfg = loadClientConfig(yaml);
  const plan = buildPlan(cfg, settings);

  it("provisions a new client end to end, wiring Supabase outputs into Vercel env", async () => {
    const { ports, env, secrets, registry } = fakePorts();
    const audit = new MemoryAuditSink();
    const report = await executePlan(cfg, plan, {
      ports,
      audit,
      generatePassword: () => "pw",
    });
    expect(report.ok).toBe(true);
    expect(report.results.every((r) => r.status === "applied")).toBe(true);
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("https://ref-atc-demo-construction.supabase.co");
    expect(secrets["demo-construction/SUPABASE_DB_PASSWORD"]).toBe("pw");
    expect(registry).toHaveLength(1);
    expect(audit.events).toHaveLength(5);
  });

  it("is idempotent: a re-run reports existing resources as unchanged", async () => {
    const { ports, secrets } = fakePorts({ existing: ["github", "supabase", "vercel"] });
    const report = await executePlan(cfg, plan, { ports, audit: new MemoryAuditSink() });
    expect(report.results.slice(0, 3).map((r) => r.status)).toEqual([
      "unchanged",
      "unchanged",
      "unchanged",
    ]);
    expect(secrets).toEqual({}); // no new password for an existing database
  });

  it("stops at the first failure, skips the rest, and audits the failure", async () => {
    const { ports } = fakePorts({ failOn: "supabase" });
    const audit = new MemoryAuditSink();
    const report = await executePlan(cfg, plan, { ports, audit });
    expect(report.ok).toBe(false);
    expect(report.results.map((r) => r.status)).toEqual([
      "applied",
      "failed",
      "skipped",
      "skipped",
      "skipped",
    ]);
    expect(audit.events.at(-1)?.action).toBe("provision.supabase.project.failed");
  });
});
