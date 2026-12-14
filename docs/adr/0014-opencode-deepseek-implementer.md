# ADR-0014: OpenCode with DeepSeek V4.1 Flash implements slices; Claude plans and reviews

- Status: accepted
- Date: 2026-12-14

## Context
The plan is complete (32 slices, 17 ready). Implementing them with a frontier model costs more than the
founder wants for mechanical work. The factory (ADR-0007) was built so a cheaper model can do one small,
well-specified slice per session. The founder uses OpenCode with an OpenCode Go subscription, which
includes `opencode-go/deepseek-v4.1-flash` (the catalogue calls it "DeepSeek V4.1 Flash 1017", 1M-token context).

## Considered options
1. **OpenCode + DeepSeek V4.1 Flash on the founder's machine; Claude reviews each PR.**
   - Pros: flat subscription cost. The same rules files and gates apply, the human stays in the loop per
     slice, and the stronger model is used only where judgement matters (planning, review).
   - Cons: a smaller model needs very explicit slices. Mistakes are caught at review, not prevented.
2. **Claude Code implements everything.**
   - Pros: fewer review rounds.
   - Cons: higher cost for mechanical work.
3. **Unattended OpenCode in GitHub Actions.**
   - Pros: hands-off.
   - Cons: no human check between slices, and an API key in CI. Revisit once several slices have gone
     through review with few corrections.

## Decision
Option 1.
- **Slices are written for a small model:** an "Implementation notes" section with names, signatures,
  file paths and test cases, shared recipes (`docs/recipes.md`), and a stop-and-ask rule for anything
  unclear (`/factory-next` step 10).
- **OpenCode gets the same rails as Claude Code:**
  - `opencode.json` permissions: no secret reads, no `--apply`, no push to `main`
  - plugin `.opencode/plugin/factory-gates.ts`: a second check on tool calls, format on edit, and a stop
    gate that re-prompts up to 3 times while `pnpm verify:quiet` is red
  - commands linked to the Claude ones
- **A test keeps the plan buildable:** `scripts/test/slices.test.mjs`.

## Consequences
- Each slice runs on its own `factory/S-NN` branch and becomes one PR. The founder opens it; Claude reviews.
- If the agent stops with questions, the slice goes to `needs-input` and the planner answers in the slice.
- Model ID or permission format changes in OpenCode are handled in `opencode.json` only.
- The guide for the founder is `docs/opencode-handover.md`.
