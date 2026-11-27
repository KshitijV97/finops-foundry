import type { ClientConfig, PlatformSettings } from "./config.js";

/**
 * A provisioning plan is pure data: computing it touches nothing, so it is trivially
 * testable and `--dry-run` simply prints it (ADR-0005).
 */
export type Step =
  | { kind: "github.repo"; org: string; name: string; template: string }
  | { kind: "supabase.project"; orgId: string; name: string; region: string }
  | {
      kind: "vercel.project";
      teamId: string;
      name: string;
      repo: string;
      framework: string;
    }
  | { kind: "vercel.env"; teamId: string; project: string; keys: string[] }
  | { kind: "registry.record"; slug: string };

export function instanceName(cfg: ClientConfig): string {
  return `atc-${cfg.slug}`;
}

export function buildPlan(cfg: ClientConfig, p: PlatformSettings): Step[] {
  const name = instanceName(cfg);
  return [
    { kind: "github.repo", org: p.githubOrg, name, template: p.templateRepo },
    { kind: "supabase.project", orgId: p.supabaseOrgId, name, region: cfg.region },
    {
      kind: "vercel.project",
      teamId: p.vercelTeamId,
      name,
      repo: `${p.githubOrg}/${name}`,
      framework: cfg.vercel.framework,
    },
    {
      kind: "vercel.env",
      teamId: p.vercelTeamId,
      project: name,
      keys: [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        "QBO_ENVIRONMENT",
        "ATC_MODULES",
      ],
    },
    { kind: "registry.record", slug: cfg.slug },
  ];
}

export function describeStep(s: Step): string {
  switch (s.kind) {
    case "github.repo":
      return `GitHub: ensure repo ${s.org}/${s.name} from template ${s.template}`;
    case "supabase.project":
      return `Supabase: ensure project ${s.name} in ${s.region}`;
    case "vercel.project":
      return `Vercel: ensure project ${s.name} linked to ${s.repo}`;
    case "vercel.env":
      return `Vercel: upsert env ${s.keys.join(", ")} on ${s.project}`;
    case "registry.record":
      return `Registry: record instance ${s.slug} (used by migration fan-out)`;
  }
}
