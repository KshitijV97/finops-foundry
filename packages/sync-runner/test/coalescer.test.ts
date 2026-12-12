import { describe, expect, it } from "vitest";
import { SyncCoalescer } from "../src/index.js";

/** A run we can finish by hand, to control interleavings deterministically. */
function controllable() {
  const started: string[] = [];
  const finishers: Array<(e?: Error) => void> = [];
  let active = 0;
  let maxActive = 0;
  const run = (key: string) =>
    new Promise<void>((resolve, reject) => {
      started.push(key);
      active++;
      maxActive = Math.max(maxActive, active);
      finishers.push((e) => {
        active--;
        e ? reject(e) : resolve();
      });
    });
  const finishNext = async (e?: Error) => {
    finishers.shift()?.(e);
    // let the coalescer observe completion and schedule any follow-up run
    await new Promise((r) => setTimeout(r, 0));
  };
  return { run, started, finishNext, maxActive: () => maxActive };
}

describe("SyncCoalescer", () => {
  it("runs immediately when idle", async () => {
    const c = controllable();
    const s = new SyncCoalescer(c.run);
    const p = s.requestSync("realm-1");
    expect(c.started).toEqual(["realm-1"]);
    await c.finishNext();
    await expect(p).resolves.toBeUndefined();
  });

  it("never overlaps runs for the same key; requests during a run collapse into one follow-up", async () => {
    const c = controllable();
    const s = new SyncCoalescer(c.run);

    const first = s.requestSync("realm-1");
    const a = s.requestSync("realm-1");
    const b = s.requestSync("realm-1");
    const d = s.requestSync("realm-1");
    expect(c.started).toEqual(["realm-1"]);

    await c.finishNext();
    expect(c.started).toEqual(["realm-1", "realm-1"]);
    await c.finishNext();

    await Promise.all([first, a, b, d]);
    expect(c.started).toHaveLength(2);
    expect(c.maxActive()).toBe(1);
  });

  it("different keys run independently", async () => {
    const c = controllable();
    const s = new SyncCoalescer(c.run);
    s.requestSync("realm-1");
    s.requestSync("realm-2");
    expect(c.started).toEqual(["realm-1", "realm-2"]);
  });

  it("a failed run rejects its waiters and does not block later requests", async () => {
    const c = controllable();
    const s = new SyncCoalescer(c.run);
    const p = s.requestSync("realm-1");
    await c.finishNext(new Error("boom"));
    await expect(p).rejects.toThrow("boom");

    const q = s.requestSync("realm-1");
    expect(c.started).toHaveLength(2);
    await c.finishNext();
    await expect(q).resolves.toBeUndefined();
  });

  it("a follow-up still runs after the in-flight run fails", async () => {
    const c = controllable();
    const s = new SyncCoalescer(c.run);
    const first = s.requestSync("realm-1").catch((e: Error) => e.message);
    const second = s.requestSync("realm-1");
    await c.finishNext(new Error("boom"));
    expect(c.started).toHaveLength(2);
    await c.finishNext();
    expect(await first).toBe("boom");
    await expect(second).resolves.toBeUndefined();
  });
});
