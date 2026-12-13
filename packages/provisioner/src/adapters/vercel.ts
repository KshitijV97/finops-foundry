import { type FetchLike, requestJson } from "./http.js";
import type { VercelPort } from "./types.js";

const API = "https://api.vercel.com";

export function vercelAdapter(token: string, fetchFn: FetchLike = fetch): VercelPort {
  return {
    async ensureProject(teamId, name, repo, framework, rootDirectory) {
      const q = `teamId=${encodeURIComponent(teamId)}`;
      const existing = await requestJson<{ id: string }>(
        fetchFn,
        `${API}/v9/projects/${name}?${q}`,
        token,
      );
      if (existing) return { id: existing.id, created: false };
      const created = await requestJson<{ id: string }>(
        fetchFn,
        `${API}/v11/projects?${q}`,
        token,
        {
          method: "POST",
          body: JSON.stringify({
            name,
            framework,
            rootDirectory,
            gitRepository: { type: "github", repo },
          }),
        },
      );
      if (!created) throw new Error("Vercel did not return the new project");
      return { id: created.id, created: true };
    },

    async upsertEnv(teamId, projectId, env) {
      const body = Object.entries(env).map(([key, value]) => ({
        key,
        value,
        type: "encrypted",
        target: ["production", "preview"],
      }));
      await requestJson(
        fetchFn,
        `${API}/v10/projects/${projectId}/env?upsert=true&teamId=${encodeURIComponent(teamId)}`,
        token,
        { method: "POST", body: JSON.stringify(body) },
      );
    },
  };
}
