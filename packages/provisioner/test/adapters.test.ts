import { describe, expect, it } from "vitest";
import { githubAdapter } from "../src/adapters/github.js";
import type { FetchLike } from "../src/adapters/http.js";
import { supabaseAdapter } from "../src/adapters/supabase.js";
import { vercelAdapter } from "../src/adapters/vercel.js";

type Route = [method: string, pathIncludes: string, status: number, body?: unknown];

function fake(routes: Route[]): FetchLike & { calls: string[] } {
  const calls: string[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url}`);
    const r = routes.find(([m, p]) => m === method && url.includes(p));
    if (!r) throw new Error(`unexpected ${method} ${url}`);
    return new Response(r[3] === undefined ? "" : JSON.stringify(r[3]), { status: r[2] });
  }) as FetchLike & { calls: string[] };
  fn.calls = calls;
  return fn;
}

describe("githubAdapter", () => {
  it("generates from template when the repo is missing", async () => {
    const f = fake([
      ["GET", "/repos/org/atc-x", 404],
      ["POST", "/repos/org/tpl/generate", 201, { full_name: "org/atc-x" }],
    ]);
    expect(await githubAdapter("t", f).ensureRepoFromTemplate("org", "atc-x", "tpl")).toEqual({
      fullName: "org/atc-x",
      created: true,
    });
  });
  it("does nothing when the repo exists", async () => {
    const f = fake([["GET", "/repos/org/atc-x", 200, { full_name: "org/atc-x" }]]);
    const r = await githubAdapter("t", f).ensureRepoFromTemplate("org", "atc-x", "tpl");
    expect(r.created).toBe(false);
    expect(f.calls).toHaveLength(1);
  });
});

describe("supabaseAdapter", () => {
  it("creates the project in the requested region and fetches the anon key", async () => {
    const f = fake([
      ["GET", "/v1/projects/abc/api-keys", 200, [{ name: "anon", api_key: "anon-1" }]],
      ["GET", "/v1/projects", 200, []],
      ["POST", "/v1/projects", 201, { id: "abc", name: "atc-x", organization_id: "o" }],
    ]);
    const r = await supabaseAdapter("t", f).ensureProject("o", "atc-x", "ca-central-1", "pw");
    expect(r).toEqual({
      ref: "abc",
      url: "https://abc.supabase.co",
      anonKey: "anon-1",
      created: true,
    });
  });
});

describe("vercelAdapter", () => {
  it("creates a git-linked project and upserts encrypted env", async () => {
    const f = fake([
      ["GET", "/v9/projects/atc-x", 404],
      ["POST", "/v11/projects", 200, { id: "prj_1" }],
      ["POST", "/v10/projects/prj_1/env", 201, {}],
    ]);
    const v = vercelAdapter("t", f);
    expect(await v.ensureProject("team", "atc-x", "org/atc-x", "nextjs")).toEqual({
      id: "prj_1",
      created: true,
    });
    await v.upsertEnv("team", "prj_1", { A: "1" });
    expect(f.calls.at(-1)).toContain("upsert=true");
  });
});
