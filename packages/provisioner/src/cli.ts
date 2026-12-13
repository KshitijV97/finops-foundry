#!/usr/bin/env node
/**
 * Usage:
 *   pnpm provision clients/demo-construction.yaml            # dry run (default)
 *   pnpm provision clients/demo-construction.yaml --apply    # real API calls
 */
import { readFile } from "node:fs/promises";
import { jsonLogger } from "@atc/core";
import { fileRegistry, fileSecretSink } from "./adapters/local.js";
import { supabaseAdapter } from "./adapters/supabase.js";
import { vercelAdapter } from "./adapters/vercel.js";
import { type PlatformSettings, loadClientConfig } from "./config.js";
import { executePlan } from "./executor.js";
import { SHARED_ENV_KEYS, buildPlan, describeStep } from "./plan.js";

function env(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined) throw new Error(`Missing env var ${name} (see .env.example)`);
  return v;
}

async function main(argv: string[]): Promise<number> {
  const file = argv.find((a) => !a.startsWith("--"));
  if (!file) {
    console.error("usage: provision <clients/x.yaml> [--apply]");
    return 2;
  }
  const apply = argv.includes("--apply");
  const cfg = loadClientConfig(await readFile(file, "utf8"));
  const settings: PlatformSettings = {
    appRepo: env("APP_REPO", apply ? undefined : "example-org/finops-foundry"),
    appRootDirectory: env("APP_ROOT_DIRECTORY", "apps/instance"),
    supabaseOrgId: env("SUPABASE_ORG_ID", apply ? undefined : "example-supabase-org"),
    vercelTeamId: env("VERCEL_TEAM_ID", apply ? undefined : "example-team"),
  };
  const plan = buildPlan(cfg, settings);

  if (!apply) {
    console.log(`Plan for ${cfg.displayName} (dry run, nothing changed):`);
    plan.forEach((s, i) => console.log(`  ${i + 1}. ${describeStep(s)}`));
    console.log("\nRe-run with --apply to execute.");
    return 0;
  }

  const stateDir = ".provision-state";
  const audit = { record: (e: object) => console.log(JSON.stringify({ audit: e })) };
  const report = await executePlan(cfg, plan, {
    audit,
    logger: jsonLogger(),
    actor: env("PROVISION_ACTOR", "cli"),
    sharedEnv: Object.fromEntries(SHARED_ENV_KEYS.map((k) => [k, env(k)])),
    ports: {
      supabase: supabaseAdapter(env("SUPABASE_ACCESS_TOKEN")),
      vercel: vercelAdapter(env("VERCEL_TOKEN")),
      secrets: fileSecretSink(stateDir),
      registry: fileRegistry("infra"),
    },
  });
  for (const r of report.results) {
    console.log(`${r.status.padEnd(9)} ${r.step}${r.error ? ` — ${r.error}` : ""}`);
  }
  console.log(`Done in ${(report.durationMs / 1000).toFixed(1)}s`);
  return report.ok ? 0 : 1;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (e) => {
    console.error((e as Error).message);
    process.exit(1);
  },
);
