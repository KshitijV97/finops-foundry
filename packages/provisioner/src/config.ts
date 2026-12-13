import { parse } from "yaml";
import { z } from "zod";

/**
 * One YAML file per client in `clients/`. This file is the whole difference between
 * two instances (ADR-0002): no per-client code forks.
 */
export const ClientConfigSchema = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "kebab-case, lowercase letters and digits only")
    .max(40),
  displayName: z.string().min(1),
  /** Canadian data residency by default (ADR-0008). */
  region: z.enum(["ca-central-1"]).default("ca-central-1"),
  qbo: z.object({ environment: z.enum(["sandbox", "production"]).default("sandbox") }),
  modules: z.array(z.enum(["dashboards", "fpa", "ai-atc"])).default(["dashboards"]),
  vercel: z.object({ framework: z.string().default("nextjs") }).default({}),
});

export type ClientConfig = z.infer<typeof ClientConfigSchema>;

export function loadClientConfig(yamlText: string): ClientConfig {
  return ClientConfigSchema.parse(parse(yamlText));
}

/** Platform-wide settings, from environment variables in CI. */
export interface PlatformSettings {
  /**
   * "owner/name" of the repo that holds the shared instance app. Every client's Vercel
   * project deploys it, so one merge updates every client (ADR-0011).
   */
  appRepo: string;
  /** Folder of the app inside `appRepo`, e.g. "apps/instance". */
  appRootDirectory: string;
  supabaseOrgId: string;
  vercelTeamId: string;
}
