// Pure decisions for the OpenCode factory plugin (.opencode/plugin/factory-gates.ts), kept here
// so they are unit-tested (scripts/test/opencode-gates.test.mjs). Mirrors the Claude Code setup:
// deny rules in .claude/settings.json and the Stop hook in scripts/hooks/stop-verify.mjs.

/** Commands whose sessions must end with green gates. */
export const GATED_COMMANDS = ["factory-next", "verify"];
/** Same budget as the Claude Code Stop hook: then hand back to the human. */
export const MAX_BLOCKS = 3;

const SECRET_PATH = /(^|[\s/"'=])\.env(\.[\w.-]+)?($|[\s"'/;|&])|\.provision-state/;
const HUMAN_ONLY = [
  [/\bprovision\b.*--apply\b/, "only a human runs `pnpm provision … --apply`"],
  [/\btofu\s+(apply|destroy)\b/, "only a human runs `tofu apply/destroy`"],
  [/\bgit\s+push\b.*(--force\b|-f\b|\bmain\b)/, "never force-push or push to main"],
];

/**
 * Why a tool call must be refused, or null if it may run.
 * @param {string} tool OpenCode tool id (read, edit, write, grep, glob, list, bash, …)
 * @param {Record<string, unknown>} args the tool's arguments
 */
export function blockReason(tool, args) {
  const fields = ["filePath", "path", "pattern", "include", "command"]
    .map((k) => args?.[k])
    .filter((v) => typeof v === "string");
  for (const value of fields) {
    if (SECRET_PATH.test(value)) {
      return "Blocked by factory rules: never read or touch .env* or .provision-state/ (CLAUDE.md).";
    }
  }
  if (tool === "bash") {
    const command = String(args?.command ?? "");
    for (const [re, why] of HUMAN_ONLY)
      if (re.test(command)) return `Blocked by factory rules: ${why}.`;
  }
  return null;
}

/**
 * What the stop gate does when a session goes idle.
 * @param {{ gated: boolean, verifyOk: boolean, blocks: number }} s
 * @returns {{ action: "none" | "retry" | "give-up", blocks: number }}
 */
export function nextGateAction({ gated, verifyOk, blocks }) {
  if (!gated || verifyOk) return { action: "none", blocks: 0 };
  if (blocks >= MAX_BLOCKS) return { action: "give-up", blocks: 0 };
  return { action: "retry", blocks: blocks + 1 };
}
