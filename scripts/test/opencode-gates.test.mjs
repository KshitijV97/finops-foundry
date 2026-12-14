import { describe, expect, it } from "vitest";
import {
  GATED_COMMANDS,
  MAX_BLOCKS,
  blockReason,
  nextGateAction,
} from "../hooks/opencode-gates.mjs";

describe("blockReason: secrets and human-only commands (CLAUDE.md rules)", () => {
  it.each([
    ["read", { filePath: ".env" }],
    ["read", { filePath: "/home/me/finops-foundry/.env.local" }],
    ["read", { filePath: ".env.example" }],
    ["read", { filePath: ".provision-state/secrets.local.json" }],
    ["grep", { pattern: "KEY", path: ".provision-state" }],
    ["bash", { command: "cat .env" }],
    ["bash", { command: "grep -r TOKEN .provision-state/" }],
    ["bash", { command: "pnpm provision clients/demo-retail.yaml --apply" }],
    ["bash", { command: "pnpm -s provision clients/x.yaml --apply --yes" }],
    ["bash", { command: "tofu apply" }],
    ["bash", { command: "git push --force origin main" }],
  ])("blocks %s %j", (tool, args) => {
    expect(blockReason(tool, args)).toMatch(/Blocked/);
  });

  it.each([
    ["read", { filePath: "packages/core/src/env.ts" }],
    ["read", { filePath: "apps/instance/lib/env.ts" }],
    ["read", { filePath: "docs/environment.md" }],
    ["bash", { command: "pnpm provision clients/demo-retail.yaml" }],
    ["bash", { command: "pnpm verify:quiet" }],
    ["bash", { command: "tofu validate" }],
    ["bash", { command: "git push -u origin factory/S-12" }],
    ["edit", { filePath: "packages/provisioner/src/plan.ts" }],
  ])("allows %s %j", (tool, args) => {
    expect(blockReason(tool, args)).toBeNull();
  });
});

describe("nextGateAction: the stop gate", () => {
  it("only gates sessions that ran a factory command", () => {
    expect(GATED_COMMANDS).toContain("factory-next");
    expect(nextGateAction({ gated: false, verifyOk: false, blocks: 0 })).toEqual({
      action: "none",
      blocks: 0,
    });
  });
  it("passes and resets the counter when verify is green", () => {
    expect(nextGateAction({ gated: true, verifyOk: true, blocks: 2 })).toEqual({
      action: "none",
      blocks: 0,
    });
  });
  it("sends the failure back up to MAX_BLOCKS times, then hands back to the human", () => {
    expect(nextGateAction({ gated: true, verifyOk: false, blocks: 0 })).toEqual({
      action: "retry",
      blocks: 1,
    });
    expect(nextGateAction({ gated: true, verifyOk: false, blocks: MAX_BLOCKS - 1 })).toEqual({
      action: "retry",
      blocks: MAX_BLOCKS,
    });
    expect(nextGateAction({ gated: true, verifyOk: false, blocks: MAX_BLOCKS })).toEqual({
      action: "give-up",
      blocks: 0,
    });
  });
});
