import type { ClientConfig, PlatformSettings } from "./config.js";

/**
 * A provisioning plan is pure data: computing it touches nothing, so it is trivially
 * testable and `--dry-run` simply prints it (ADR-0005).
 */
export type Step =
  | { kind: "supabase.project"; orgId: string; name: string; region: string }
  | {
      kind: "vercel.project";
      teamId: string;
      name: string;
      repo: string;
      rootDirectory: string;
      framework: string;
    }
  | { kind: "vercel.env"; teamId: string; project: string; keys: string[] }
  | { kind: "registry.record"; slug: string };

/**
 * Settings shared by every instance (one Intuit app for the whole platform). They come from
 * the operator's environment at `--apply` time and are copied into each Vercel project.
 */
export const SHARED_ENV_KEYS = [
  "QBO_CLIENT_ID",
  "QBO_CLIENT_SECRET",
  "QBO_WEBHOOK_VERIFIER",
] as const;

export function instanceName(cfg: ClientConfig): string {
  return `atc-${cfg.slug}`;
}

export function buildPlan(cfg: ClientConfig, p: PlatformSettings): Step[] {
  const name = instanceName(cfg);
  return [
    { kind: "supabase.project", orgId: p.supabaseOrgId, name, region: cfg.region },
    {
      kind: "vercel.project",
      teamId: p.vercelTeamId,
      name,
      repo: p.appRepo,
      rootDirectory: p.appRootDirectory,
      framework: cfg.vercel.framework,
    },
    {
      kind: "vercel.env",
      teamId: p.vercelTeamId,
      project: name,
      keys: [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        "SUPABASE_SERVICE_ROLE_KEY",
        "ATC_INSTANCE_SLUG",
        "QBO_ENVIRONMENT",
        "ATC_MODULES",
        ...SHARED_ENV_KEYS,
      ],
    },
    { kind: "registry.record", slug: cfg.slug },
  ];
}

export function describeStep(s: Step): string {
  switch (s.kind) {
    case "supabase.project":
      return `Supabase: ensure project ${s.name} in ${s.region}`;
    case "vercel.project":
      return `Vercel: ensure project ${s.name} deploying ${s.repo}/${s.rootDirectory}`;
    case "vercel.env":
      return `Vercel: upsert env ${s.keys.join(", ")} on ${s.project}`;
    case "registry.record":
      return `Registry: record instance ${s.slug} (used by migration fan-out)`;
  }
}
