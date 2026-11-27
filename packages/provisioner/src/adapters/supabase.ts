import { type FetchLike, requestJson } from "./http.js";
import type { SupabasePort, SupabaseProjectRef } from "./types.js";

const API = "https://api.supabase.com/v1";

interface Project {
  id: string;
  name: string;
  organization_id: string;
}

export function supabaseAdapter(token: string, fetchFn: FetchLike = fetch): SupabasePort {
  async function anonKey(ref: string): Promise<string> {
    const keys = await requestJson<Array<{ name: string; api_key: string }>>(
      fetchFn,
      `${API}/projects/${ref}/api-keys`,
      token,
    );
    const anon = keys?.find((k) => k.name === "anon");
    if (!anon) throw new Error(`No anon key for project ${ref} (still provisioning?)`);
    return anon.api_key;
  }

  return {
    async ensureProject(orgId, name, region, dbPassword): Promise<SupabaseProjectRef> {
      const projects = (await requestJson<Project[]>(fetchFn, `${API}/projects`, token)) ?? [];
      let project = projects.find((p) => p.name === name && p.organization_id === orgId);
      let created = false;
      if (!project) {
        project =
          (await requestJson<Project>(fetchFn, `${API}/projects`, token, {
            method: "POST",
            body: JSON.stringify({ name, organization_id: orgId, region, db_pass: dbPassword }),
          })) ?? undefined;
        if (!project) throw new Error("Supabase did not return the new project");
        created = true;
      }
      return {
        ref: project.id,
        url: `https://${project.id}.supabase.co`,
        anonKey: await anonKey(project.id),
        created,
      };
    },
  };
}
