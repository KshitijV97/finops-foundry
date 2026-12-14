# The software factory (how this repo is built)

A fixed, repeatable loop so an AI agent produces reviewable work with a small token budget
(ADR-0007). Works in Claude Code and in OpenCode (ADR-0014): OpenCode reads the same rules through
`AGENTS.md` (a link to `CLAUDE.md`), runs the same commands (`.opencode/command/` links to `.claude/commands/`),
and gets the same rails from `opencode.json` and `.opencode/plugin/factory-gates.ts`.
Operator guide: [opencode-handover.md](opencode-handover.md).

## The loop
```
idea ──/slice──► docs/slices/S-NN.md (status: ready)
                    │  optional: scripts/sync-slices-to-issues.sh → GitHub Issue
                    ▼
            /factory-next
   read slice + its context list only
   red tests → green code → pnpm verify:quiet
   ADR if a real choice was made → docs updated → status: done
   one commit "feat(scope): … [S-NN]"
                    ▼
          human reviews the commit / PR
```
Build order: `pnpm slices`. Slice statuses: `ready` (pickable once its `depends:` are `done`), `needs-input` (waiting on the
human items listed in the slice; never picked), `done`.

## What makes it mechanical
| Mechanism | Enforces |
|---|---|
| Slice `context:` list | Agent reads ~5 files, not the repo |
| `Stop` hook → `scripts/hooks/stop-verify.mjs` | Cannot finish with red gates (max 3 retries, then hands back) |
| `PostToolUse` hook → `format-file.mjs` | Formatting never costs a turn |
| `verify:quiet` | One line when green; truncated failure only when red |
| lefthook pre-commit / pre-push / commit-msg | Same gates for humans; Conventional Commits |
| CI | Same gates again on every PR |
| `.claude/settings.json` deny rules / `opencode.json` permissions + plugin | Agent cannot read `.env` or generated secrets, run `--apply`, or push to `main` |
| OpenCode plugin stop gate (`session.idle`) | Same as the Stop hook: re-prompts up to 3 times while gates are red |
| Slice "Implementation notes" + `docs/recipes.md` | A small model gets names, signatures and file paths instead of guessing |
| `/factory-next` step 10 | Unclear slice → questions in the slice + `needs-input`, never improvisation |
| `scripts/test/slices.test.mjs`, `pnpm slices` | The plan stays buildable: known statuses, real dependencies, no cycles, nothing stuck |

## Token habits
- Start each slice in a fresh session (`/clear`): the slice file is the memory.
- Keep slices under ~300 changed lines and one package.
- Fixtures instead of live APIs; tests are the spec.
- Use a cheaper model for `/factory-next` on small slices, a stronger one for `/slice` and reviews.

## Trying Compound Engineering or Matt Pocock's skills
Both can sit on top of this loop. Pocock-style skills replace `/slice` (grilling into a PRD and
slices). Compound Engineering's review/compound steps can run after `/factory-next` on one slice;
compare token use per slice before adopting either.
