import type { Ports } from "../src/index.js";

/** In-memory platforms. `existing` simulates a re-run after partial success. */
export function fakePorts(opts: { existing?: string[]; failOn?: string } = {}) {
  const existing = new Set(opts.existing ?? []);
  const secrets: Record<string, string> = {};
  const registry: Array<{ slug: string; supabaseRef: string; vercelProjectId: string }> = [];
  const env: Record<string, string> = {};
  const fail = (k: string) => {
    if (opts.failOn === k) throw new Error(`${k} exploded`);
  };

  const ports: Ports = {
    github: {
      async ensureRepoFromTemplate(org, name) {
        fail("github");
        return { fullName: `${org}/${name}`, created: !existing.has("github") };
      },
    },
    supabase: {
      async ensureProject(_org, name) {
        fail("supabase");
        return {
          ref: `ref-${name}`,
          url: `https://ref-${name}.supabase.co`,
          anonKey: "anon-key",
          created: !existing.has("supabase"),
        };
      },
    },
    vercel: {
      async ensureProject(_t, name) {
        fail("vercel");
        return { id: `prj_${name}`, created: !existing.has("vercel") };
      },
      async upsertEnv(_t, _id, e) {
        Object.assign(env, e);
      },
    },
    secrets: {
      async put(n, v) {
        secrets[n] = v;
      },
    },
    registry: {
      async record(e) {
        registry.push(e);
      },
    },
  };
  return { ports, secrets, registry, env };
}
