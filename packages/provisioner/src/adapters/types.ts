/**
 * Ports for each platform. Every method is an idempotent "ensure": it returns the
 * existing resource if present, so re-running a half-finished provision is safe.
 * Swapping Vercel for another host means writing one new adapter (ADR-0005).
 */
export interface RepoRef {
  fullName: string;
  created: boolean;
}

export interface SupabaseProjectRef {
  ref: string;
  url: string;
  anonKey: string;
  created: boolean;
}

export interface VercelProjectRef {
  id: string;
  created: boolean;
}

export interface GitHubPort {
  ensureRepoFromTemplate(org: string, name: string, template: string): Promise<RepoRef>;
}

export interface SupabasePort {
  ensureProject(
    orgId: string,
    name: string,
    region: string,
    dbPassword: string,
  ): Promise<SupabaseProjectRef>;
}

export interface VercelPort {
  ensureProject(
    teamId: string,
    name: string,
    repo: string,
    framework: string,
  ): Promise<VercelProjectRef>;
  upsertEnv(teamId: string, projectId: string, env: Record<string, string>): Promise<void>;
}

/** Where generated secrets go (GitHub secret, Infisical, 1Password...). Never logs. */
export interface SecretSink {
  put(name: string, value: string): Promise<void>;
}

/** List of provisioned instances; the migration fan-out workflow reads it. */
export interface InstanceRegistry {
  record(entry: { slug: string; supabaseRef: string; vercelProjectId: string }): Promise<void>;
}

export interface Ports {
  github: GitHubPort;
  supabase: SupabasePort;
  vercel: VercelPort;
  secrets: SecretSink;
  registry: InstanceRegistry;
}
