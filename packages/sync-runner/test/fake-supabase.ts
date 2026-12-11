import type { SupabaseClient } from "@supabase/supabase-js";

/** One recorded call against the fake client: a table query or an RPC. No network. */
export interface FakeCall {
  kind: "table" | "rpc";
  /** Table or function name. */
  name: string;
  /** Chained builder steps in order, e.g. [["insert", row], ["select", "id"], ["single"]]. */
  steps: [string, ...unknown[]][];
}

export interface FakeResponse {
  data?: unknown;
  error?: { message: string } | null;
}

export type Responder = (call: FakeCall) => FakeResponse | undefined;

/**
 * Minimal stand-in for supabase-js: records every chained call and answers with whatever
 * the test's responder returns. Only the builder methods the stores use are implemented.
 */
export function fakeSupabase(responder: Responder = () => undefined) {
  const calls: FakeCall[] = [];

  const resolve = (call: FakeCall) => {
    const r = responder(call) ?? {};
    return Promise.resolve({ data: r.data ?? null, error: r.error ?? null });
  };

  const builder = (call: FakeCall) => {
    const b: Record<string, unknown> = {};
    for (const m of [
      "insert",
      "update",
      "upsert",
      "select",
      "eq",
      "order",
      "limit",
      "single",
      "maybeSingle",
    ]) {
      b[m] = (...args: unknown[]) => {
        call.steps.push([m, ...args]);
        return b;
      };
    }
    // biome-ignore lint/suspicious/noThenProperty: mimics supabase-js thenable query builders
    b.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) =>
      resolve(call).then(ok, ko);
    return b;
  };

  const client = {
    from(table: string) {
      const call: FakeCall = { kind: "table", name: table, steps: [] };
      calls.push(call);
      return builder(call);
    },
    rpc(fn: string, args: unknown) {
      const call: FakeCall = { kind: "rpc", name: fn, steps: [["rpc", args]] };
      calls.push(call);
      return builder(call);
    },
  };

  return { client: client as unknown as SupabaseClient, calls };
}

/** The first argument of the first step with this name, or undefined. */
export function stepArg(call: FakeCall | undefined, step: string, index = 0): unknown {
  return call?.steps.find((s) => s[0] === step)?.[index + 1];
}
