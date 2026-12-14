// OpenCode plugin: the factory's safety rails (ADR-0014), same as the Claude Code hooks.
// 1. Refuses tool calls that touch secrets or run human-only commands (second wall behind
//    the `permission` rules in opencode.json).
// 2. Formats files the agent edits (like scripts/hooks/format-file.mjs).
// 3. Stop gate: when a /factory-next or /verify session goes idle with red gates, sends the
//    failure back to the model, at most 3 times, then hands back to the human.
// Decisions live in scripts/hooks/opencode-gates.mjs (unit-tested). Set FACTORY_GATES=off to disable.
import type { Plugin } from "@opencode-ai/plugin";
import {
  GATED_COMMANDS,
  blockReason,
  nextGateAction,
} from "../../scripts/hooks/opencode-gates.mjs";

const MAX_OUTPUT = 4000;

export const FactoryGates: Plugin = async ({ client, $, directory }) => {
  if (process.env.FACTORY_GATES === "off") return {};
  const gated = new Set<string>();
  const blocks = new Map<string, number>();

  return {
    "command.execute.before": async (input) => {
      if (GATED_COMMANDS.includes(input.command)) gated.add(input.sessionID);
    },

    "tool.execute.before": async (input, output) => {
      const reason = blockReason(input.tool, output.args ?? {});
      if (reason) throw new Error(reason);
    },

    "tool.execute.after": async (input) => {
      const file = input.args?.filePath;
      if ((input.tool === "edit" || input.tool === "write") && typeof file === "string") {
        if (/\.(ts|tsx|js|mjs|json)$/.test(file)) {
          await $`pnpm exec biome check --write --no-errors-on-unmatched ${file}`
            .cwd(directory)
            .nothrow()
            .quiet();
        }
      }
    },

    event: async ({ event }) => {
      if (event.type !== "session.idle") return;
      const id = event.properties.sessionID;
      if (!gated.has(id)) return;
      const r = await $`node scripts/verify-quiet.mjs`.cwd(directory).nothrow().quiet();
      const next = nextGateAction({
        gated: true,
        verifyOk: r.exitCode === 0,
        blocks: blocks.get(id) ?? 0,
      });
      blocks.set(id, next.blocks);
      if (next.action === "none") return;
      if (next.action === "give-up") {
        gated.delete(id);
        await client.tui.showToast({
          body: { message: "Gates still red after 3 attempts: over to you.", variant: "error" },
        });
        return;
      }
      const out = `${r.stdout.toString()}${r.stderr.toString()}`.trim().slice(-MAX_OUTPUT);
      await client.session.promptAsync({
        path: { id },
        body: {
          parts: [
            {
              type: "text",
              text: `pnpm verify:quiet is red (attempt ${next.blocks}/3). Fix only what it reports, run it again until it prints VERIFY OK, then finish the slice steps.\n\n${out}`,
            },
          ],
        },
      });
    },
  };
};
