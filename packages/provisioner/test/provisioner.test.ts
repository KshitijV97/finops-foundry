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
  appRepo: "acme-finops/finops-foundry",
  appRootDirectory: "apps/instance",
  supabaseOrgId: "org-1",
  vercelTeamId: "team-1",
};
const sharedEnv = {
  QBO_CLIENT_ID: "qbo-client",
  QBO_CLIENT_SECRET: "qbo-secret",
  QBO_WEBHOOK_VERIFIER: "qbo-verifier",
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
      "supabase.project",
      "vercel.project",
      "vercel.env",
      "registry.record",
    ]);
    expect(buildPlan(loadClientConfig(yaml), settings)).toEqual(plan);
  });

  it("deploys the shared app from the platform repo, not a per-client repo (ADR-0011)", () => {
    const plan = buildPlan(loadClientConfig(yaml), settings);
    expect(plan.find((s) => s.kind === "vercel.project")).toEqual({
      kind: "vercel.project",
      teamId: "team-1",
      name: "atc-demo-construction",
      repo: "acme-finops/finops-foundry",
      rootDirectory: "apps/instance",
      framework: "nextjs",
    });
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
      sharedEnv,
      generatePassword: () => "pw",
    });
    expect(report.ok).toBe(true);
    expect(report.results.every((r) => r.status === "applied")).toBe(true);
    expect(env).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "https://ref-atc-demo-construction.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-key",
      ATC_INSTANCE_SLUG: "demo-construction",
      QBO_ENVIRONMENT: "sandbox",
      ATC_MODULES: "dashboards,fpa",
      ...sharedEnv,
    });
    expect(secrets["demo-construction/SUPABASE_DB_PASSWORD"]).toBe("pw");
    expect(registry).toHaveLength(1);
    expect(audit.events).toHaveLength(4);
  });

  it("fails the env step, naming the variable, when a shared setting is missing", async () => {
    const { ports } = fakePorts();
    const report = await executePlan(cfg, plan, {
      ports,
      audit: new MemoryAuditSink(),
      sharedEnv: { QBO_CLIENT_ID: "x" },
    });
    expect(report.ok).toBe(false);
    const failed = report.results.find((r) => r.status === "failed");
    expect(failed?.error).toBe("missing shared setting QBO_CLIENT_SECRET");
    expect(failed?.error).not.toContain("x");
  });

  it("is idempotent: a re-run reports existing resources as unchanged", async () => {
    const { ports, secrets } = fakePorts({ existing: ["supabase", "vercel"] });
    const report = await executePlan(cfg, plan, {
      ports,
      audit: new MemoryAuditSink(),
      sharedEnv,
    });
    expect(report.results.slice(0, 2).map((r) => r.status)).toEqual(["unchanged", "unchanged"]);
    expect(secrets).toEqual({}); // no new password for an existing database
  });

  it("stops at the first failure, skips the rest, and audits the failure", async () => {
    const { ports } = fakePorts({ failOn: "supabase" });
    const audit = new MemoryAuditSink();
    const report = await executePlan(cfg, plan, { ports, audit, sharedEnv });
    expect(report.ok).toBe(false);
    expect(report.results.map((r) => r.status)).toEqual([
      "failed",
      "skipped",
      "skipped",
      "skipped",
    ]);
    expect(audit.events.at(-1)?.action).toBe("provision.supabase.project.failed");
  });
});
