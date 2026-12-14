import { describe, expect, it } from "vitest";
import { buildOrder, loadSlices } from "../slices.mjs";

/** Plan integrity: the slice queue must stay buildable from start to finish. */
const slices = loadSlices();
const ids = new Set(slices.map((s) => s.id));

describe("slice plan", () => {
  it("every slice has a known status", () => {
    for (const s of slices) expect(["ready", "needs-input", "done"], s.file).toContain(s.status);
  });

  it("ids are unique and dependencies exist", () => {
    expect(ids.size).toBe(slices.length);
    for (const s of slices)
      for (const d of s.depends) expect(ids.has(d), `${s.id} -> ${d}`).toBe(true);
  });

  it("has no dependency cycles", () => {
    const byId = new Map(slices.map((s) => [s.id, s]));
    const state = new Map();
    const visit = (id, path) => {
      if (state.get(id) === "done") return;
      expect(state.get(id), `cycle: ${[...path, id].join(" -> ")}`).not.toBe("visiting");
      state.set(id, "visiting");
      for (const d of byId.get(id).depends) visit(d, [...path, id]);
      state.set(id, "done");
    };
    for (const s of slices) visit(s.id, []);
  });

  it("every ready slice is reachable (never blocked behind needs-input)", () => {
    const reachable = new Set(buildOrder(slices));
    const stuck = slices
      .filter((s) => s.status === "ready" && !reachable.has(s.id))
      .map((s) => s.id);
    expect(stuck).toEqual([]);
  });

  it("ready and needs-input slices list CLAUDE.md first in context", () => {
    for (const s of slices.filter((x) => x.status !== "done"))
      expect(s.context[0], s.file).toBe("CLAUDE.md");
  });
});
