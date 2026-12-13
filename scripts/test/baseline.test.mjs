import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formatReport, runBaseline } from "../baseline-report.mjs";
import { ALLOWED_ANON_FUNCTIONS, CHECKS, renderPgTap } from "../baseline/checks.mjs";

/** Fake pg client: records every statement, answers check queries from `violations`. */
function fakeClient(violations = {}) {
  const sent = [];
  return {
    sent,
    async query(sql) {
      sent.push(sql);
      const check = CHECKS.find((c) => c.sql === sql);
      return { rows: check ? (violations[check.id] ?? []) : [] };
    },
  };
}

describe("baseline checks", () => {
  it("covers the four S-10 rules, each with a breaking fixture", () => {
    expect(CHECKS.map((c) => c.id)).toEqual([
      "rls-enabled",
      "anon-function-execute",
      "definer-search-path",
      "anon-table-writes",
    ]);
    for (const c of CHECKS) {
      expect(c.sql).toMatch(/\bobject\b/);
      expect(c.fixture.trim().length).toBeGreaterThan(0);
      expect(c.fixtureObject).toMatch(/^public\.baseline_fixture_/);
    }
  });

  it("checks are schema-wide, not per named table", () => {
    for (const c of CHECKS) {
      expect(c.sql).not.toMatch(/staged_records|audit_log|members|sync_runs|writeback/);
    }
  });

  it("allow-lists only is_member for anon (RLS policies call it)", () => {
    expect(ALLOWED_ANON_FUNCTIONS).toEqual(["public.is_member(text)"]);
  });

  it("supabase/tests/baseline.test.sql is generated from the checks (run pnpm baseline:gen)", () => {
    const file = readFileSync(
      new URL("../../supabase/tests/baseline.test.sql", import.meta.url),
      "utf8",
    );
    expect(file).toBe(renderPgTap(CHECKS));
  });

  it("pgTAP file asserts each rule passes on the schema and catches its fixture", () => {
    const sql = renderPgTap(CHECKS);
    expect(sql).toContain(`select plan(${CHECKS.length * 2});`);
    expect(sql.match(/select is_empty\(/g)).toHaveLength(CHECKS.length);
    for (const c of CHECKS) expect(sql).toContain(c.fixtureObject);
    // Negative cases inline the query as a subquery; dollar quotes there are a syntax error.
    expect(sql).not.toMatch(/from \(\$check\$/);
    expect(sql.trimEnd().endsWith("rollback;")).toBe(true);
  });
});

describe("baseline report", () => {
  it("runs read-only and always rolls back", async () => {
    const client = fakeClient();
    await runBaseline(client);
    expect(client.sent[0]).toBe("begin");
    expect(client.sent[1]).toBe("set transaction read only");
    expect(client.sent.at(-1)).toBe("rollback");
    expect(
      client.sent.some((s) =>
        /^\s*(insert|update|delete|create|alter|grant|revoke|drop)\b/i.test(s),
      ),
    ).toBe(false);
  });

  it("rolls back even when a check fails to run", async () => {
    const sent = [];
    const client = {
      async query(sql) {
        sent.push(sql);
        if (sql === CHECKS[1].sql) throw new Error("boom");
        return { rows: [] };
      },
    };
    await expect(runBaseline(client)).rejects.toThrow("boom");
    expect(sent.at(-1)).toBe("rollback");
  });

  it("reports pass/fail per rule with offending objects", async () => {
    const results = await runBaseline(
      fakeClient({
        "rls-enabled": [{ object: "public.legacy", detail: "row level security is off" }],
      }),
    );
    expect(results.map((r) => [r.id, r.ok])).toEqual([
      ["rls-enabled", false],
      ["anon-function-execute", true],
      ["definer-search-path", true],
      ["anon-table-writes", true],
    ]);
    const text = formatReport(results);
    expect(text).toMatch(/FAIL\s+rls-enabled/);
    expect(text).toContain("public.legacy: row level security is off");
    expect(text).toMatch(/PASS\s+anon-table-writes/);
    expect(text).toMatch(/1 of 4 checks failed/);
  });
});
