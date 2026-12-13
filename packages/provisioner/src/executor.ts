import { randomBytes } from "node:crypto";
import type { AuditSink, Logger } from "@atc/core";
import { silentLogger } from "@atc/core";
import type { Ports } from "./adapters/types.js";
import type { ClientConfig } from "./config.js";
import { SHARED_ENV_KEYS, type Step, describeStep } from "./plan.js";

export interface StepResult {
  step: string;
  status: "applied" | "unchanged" | "failed" | "skipped";
  error?: string;
}

export interface ExecuteOptions {
  ports: Ports;
  audit: AuditSink;
  logger?: Logger;
  actor?: string;
  generatePassword?: () => string;
  now?: () => Date;
  /** Values for `SHARED_ENV_KEYS` (platform-wide QBO app settings). Required by `vercel.env`. */
  sharedEnv?: Record<string, string>;
}

export interface ExecuteReport {
  ok: boolean;
  results: StepResult[];
  durationMs: number;
}

/**
 * Runs a plan in order, passing outputs forward (Supabase URL -> Vercel env).
 * Stops at the first failure; because every port is idempotent, the fix is
 * simply to re-run. Every step is audited.
 */
export async function executePlan(
  cfg: ClientConfig,
  plan: Step[],
  opts: ExecuteOptions,
): Promise<ExecuteReport> {
  const log = opts.logger ?? silentLogger;
  const now = opts.now ?? (() => new Date());
  const genPass = opts.generatePassword ?? (() => randomBytes(24).toString("base64url"));
  const actor = opts.actor ?? "system";
  const target = `client:${cfg.slug}`;
  const started = now().getTime();
  const results: StepResult[] = [];
  const ctx: StepContext = {};

  let failed = false;
  for (const step of plan) {
    const label = describeStep(step);
    if (failed) {
      results.push({ step: label, status: "skipped" });
      continue;
    }
    try {
      const created = await runStep(step, cfg, opts.ports, ctx, genPass, opts.sharedEnv ?? {});
      const status = created ? "applied" : "unchanged";
      results.push({ step: label, status });
      opts.audit.record({ actor, action: `provision.${step.kind}.${status}`, target });
      log.log("info", "provision.step", { step: step.kind, status, target });
    } catch (e) {
      failed = true;
      const error = (e as Error).message;
      results.push({ step: label, status: "failed", error });
      opts.audit.record({
        actor,
        action: `provision.${step.kind}.failed`,
        target,
        detail: { error },
      });
      log.log("error", "provision.step", { step: step.kind, status: "failed", error, target });
    }
  }
  return { ok: !failed, results, durationMs: now().getTime() - started };
}

interface StepContext {
  supabaseUrl?: string;
  anonKey?: string;
  serviceRoleKey?: string;
  supabaseRef?: string;
  vercelId?: string;
}

async function runStep(
  step: Step,
  cfg: ClientConfig,
  ports: Ports,
  ctx: StepContext,
  genPass: () => string,
  sharedEnv: Record<string, string>,
): Promise<boolean> {
  switch (step.kind) {
    case "supabase.project": {
      const password = genPass();
      const r = await ports.supabase.ensureProject(step.orgId, step.name, step.region, password);
      if (r.created) await ports.secrets.put(`${cfg.slug}/SUPABASE_DB_PASSWORD`, password);
      Object.assign(ctx, {
        supabaseUrl: r.url,
        anonKey: r.anonKey,
        serviceRoleKey: r.serviceRoleKey,
        supabaseRef: r.ref,
      });
      return r.created;
    }
    case "vercel.project": {
      const r = await ports.vercel.ensureProject(
        step.teamId,
        step.name,
        step.repo,
        step.framework,
        step.rootDirectory,
      );
      ctx.vercelId = r.id;
      return r.created;
    }
    case "vercel.env": {
      if (!ctx.vercelId || !ctx.supabaseUrl || !ctx.anonKey || !ctx.serviceRoleKey) {
        throw new Error("vercel.env needs outputs from supabase.project and vercel.project");
      }
      const shared: Record<string, string> = {};
      for (const key of SHARED_ENV_KEYS) {
        const value = sharedEnv[key];
        // Name the missing key, never echo values: these are secrets.
        if (!value) throw new Error(`missing shared setting ${key}`);
        shared[key] = value;
      }
      await ports.vercel.upsertEnv(step.teamId, ctx.vercelId, {
        NEXT_PUBLIC_SUPABASE_URL: ctx.supabaseUrl,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: ctx.anonKey,
        SUPABASE_SERVICE_ROLE_KEY: ctx.serviceRoleKey,
        ATC_INSTANCE_SLUG: cfg.slug,
        QBO_ENVIRONMENT: cfg.qbo.environment,
        ATC_MODULES: cfg.modules.join(","),
        ...shared,
      });
      return true;
    }
    case "registry.record": {
      if (!ctx.supabaseRef || !ctx.vercelId) throw new Error("registry needs project refs");
      await ports.registry.record({
        slug: step.slug,
        supabaseRef: ctx.supabaseRef,
        vercelProjectId: ctx.vercelId,
      });
      return true;
    }
  }
}
