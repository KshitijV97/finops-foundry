import { describe, expect, it } from "vitest";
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

/** Same as fake() but also records request bodies. */
function recording(routes: Route[]) {
  const bodies: unknown[] = [];
  const base = fake(routes);
  const fn = (async (url: string, init?: RequestInit) => {
    if (init?.body) bodies.push(JSON.parse(init.body as string));
    return base(url, init);
  }) as FetchLike;
  return { fn, bodies, calls: base.calls };
}

describe("supabaseAdapter", () => {
  it("creates the project in the requested region and fetches the API keys", async () => {
    const f = fake([
      [
        "GET",
        "/v1/projects/abc/api-keys",
        200,
        [
          { name: "anon", api_key: "anon-1" },
          { name: "service_role", api_key: "service-1" },
        ],
      ],
      ["GET", "/v1/projects", 200, []],
      ["POST", "/v1/projects", 201, { id: "abc", name: "atc-x", organization_id: "o" }],
    ]);
    const r = await supabaseAdapter("t", f).ensureProject("o", "atc-x", "ca-central-1", "pw");
    expect(r).toEqual({
      ref: "abc",
      url: "https://abc.supabase.co",
      anonKey: "anon-1",
      serviceRoleKey: "service-1",
      created: true,
    });
  });
});

describe("vercelAdapter", () => {
  it("creates a project linked to the app's root directory and upserts encrypted env", async () => {
    const f = fake([
      ["GET", "/v9/projects/atc-x", 404],
      ["POST", "/v11/projects", 200, { id: "prj_1" }],
      ["POST", "/v10/projects/prj_1/env", 201, {}],
    ]);
    const v = vercelAdapter("t", f);
    expect(
      await v.ensureProject("team", "atc-x", "org/finops-foundry", "nextjs", "apps/instance"),
    ).toEqual({ id: "prj_1", created: true });
    await v.upsertEnv("team", "prj_1", { A: "1" });
    expect(f.calls.at(-1)).toContain("upsert=true");
  });
});

describe("vercelAdapter project body", () => {
  it("sends the monorepo link and root directory so every client deploys apps/instance", async () => {
    const r = recording([
      ["GET", "/v9/projects/atc-x", 404],
      ["POST", "/v11/projects", 200, { id: "prj_1" }],
    ]);
    await vercelAdapter("t", r.fn).ensureProject(
      "team",
      "atc-x",
      "org/finops-foundry",
      "nextjs",
      "apps/instance",
    );
    expect(r.bodies[0]).toEqual({
      name: "atc-x",
      framework: "nextjs",
      rootDirectory: "apps/instance",
      gitRepository: { type: "github", repo: "org/finops-foundry" },
    });
  });
});

describe("supabaseAdapter keys", () => {
  it("fails clearly when the service role key is not available yet", async () => {
    const f = fake([
      ["GET", "/v1/projects/abc/api-keys", 200, [{ name: "anon", api_key: "anon-1" }]],
      ["GET", "/v1/projects", 200, [{ id: "abc", name: "atc-x", organization_id: "o" }]],
    ]);
    await expect(
      supabaseAdapter("t", f).ensureProject("o", "atc-x", "ca-central-1", "pw"),
    ).rejects.toThrow("No service_role key for project abc");
  });
});
