import { describe, expect, it } from "vitest";
import { buildMigrationMatrix, dbPasswordSecretName } from "../src/index.js";

const entry = (slug: string, supabaseRef = "abcdefghijklmnopqrst") => ({
  slug,
  supabaseRef,
  vercelProjectId: `prj_${slug}`,
});

describe("dbPasswordSecretName", () => {
  it("is DB_PASSWORD_ plus the slug in upper snake case", () => {
    expect(dbPasswordSecretName("demo-construction")).toBe("DB_PASSWORD_DEMO_CONSTRUCTION");
    expect(dbPasswordSecretName("a1-b2-c3")).toBe("DB_PASSWORD_A1_B2_C3");
  });
});

describe("buildMigrationMatrix", () => {
  it("returns one job per registered instance with the secret name to read", () => {
    const matrix = buildMigrationMatrix(
      JSON.stringify([entry("demo-construction"), entry("maple-sports", "zyxwvutsrqponmlkjihg")]),
    );
    expect(matrix).toEqual([
      {
        slug: "demo-construction",
        supabaseRef: "abcdefghijklmnopqrst",
        secret: "DB_PASSWORD_DEMO_CONSTRUCTION",
      },
      {
        slug: "maple-sports",
        supabaseRef: "zyxwvutsrqponmlkjihg",
        secret: "DB_PASSWORD_MAPLE_SPORTS",
      },
    ]);
  });

  it("returns an empty matrix for an empty registry", () => {
    expect(buildMigrationMatrix("[]")).toEqual([]);
  });

  it("rejects entries that could inject into the workflow or target the wrong project", () => {
    expect(() => buildMigrationMatrix(JSON.stringify([entry("ok-slug", "x; rm -rf /")]))).toThrow(
      /supabaseRef/,
    );
    expect(() => buildMigrationMatrix(JSON.stringify([entry("$(whoami)")]))).toThrow(/slug/);
    expect(() => buildMigrationMatrix(JSON.stringify([{ slug: "x" }]))).toThrow(/supabaseRef/);
    expect(() => buildMigrationMatrix(JSON.stringify({ slug: "x" }))).toThrow(/array/);
    expect(() => buildMigrationMatrix("not json")).toThrow(/JSON/);
  });

  it("rejects duplicate slugs or projects, which would migrate one database twice at once", () => {
    expect(() => buildMigrationMatrix(JSON.stringify([entry("a"), entry("a")]))).toThrow(
      /duplicate slug a/,
    );
    expect(() => buildMigrationMatrix(JSON.stringify([entry("a"), entry("b")]))).toThrow(
      /duplicate supabaseRef/,
    );
  });

  it("the committed registry is valid", async () => {
    const { readFile } = await import("node:fs/promises");
    const text = await readFile(new URL("../../../infra/instances.json", import.meta.url), "utf8");
    expect(() => buildMigrationMatrix(text)).not.toThrow();
  });
});
