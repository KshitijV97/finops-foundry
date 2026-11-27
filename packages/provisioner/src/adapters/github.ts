import { type FetchLike, requestJson } from "./http.js";
import type { GitHubPort, RepoRef } from "./types.js";

const API = "https://api.github.com";

export function githubAdapter(token: string, fetchFn: FetchLike = fetch): GitHubPort {
  return {
    async ensureRepoFromTemplate(org, name, template): Promise<RepoRef> {
      const existing = await requestJson<{ full_name: string }>(
        fetchFn,
        `${API}/repos/${org}/${name}`,
        token,
      );
      if (existing) return { fullName: existing.full_name, created: false };
      const created = await requestJson<{ full_name: string }>(
        fetchFn,
        `${API}/repos/${org}/${template}/generate`,
        token,
        { method: "POST", body: JSON.stringify({ owner: org, name, private: true }) },
      );
      return { fullName: created?.full_name ?? `${org}/${name}`, created: true };
    },
  };
}
