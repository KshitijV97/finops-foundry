# Handing the build to OpenCode (DeepSeek V4.1 Flash)

This is the operator guide for running the slice factory on your own machine with
[OpenCode](https://opencode.ai) and the `opencode-go/deepseek-v4.1-flash` model from your OpenCode Go plan
(ADR-0014). You stay the reviewer and merger. OpenCode builds one slice per run, on a `factory/S-NN` branch.

## What is already in the repo

| Piece | File | What it does |
|---|---|---|
| Model, rules, permissions | `opencode.json` | Picks the model, loads `docs/recipes.md`, denies `.env*` / `.provision-state/`, `--apply`, `tofu apply/destroy`, force pushes and pushes to `main` |
| Commands | `.opencode/command/*.md` | Symlinks to `.claude/commands/` (`/factory-next`, `/verify`, `/adr`, `/slice`, `/plan-status`) |
| Gates plugin | `.opencode/plugin/factory-gates.ts` | Blocks secret paths and human-only commands, runs Biome after each edit, and re-prompts the model (max 3 times) while `pnpm verify:quiet` is red after `/factory-next` or `/verify` |
| Plan | `docs/slices/`, `pnpm slices` | 17 ready slices in build order; the slices waiting on you are listed separately |
| Recipes | `docs/recipes.md` | How to add a package, migration, port, fixture or app page in this repo |

## One-time setup

1. Install the tools: Node 22+, pnpm 10 (`corepack enable`), git, and OpenCode.

```bash
npm install -g opencode-ai
```

2. Log in with your OpenCode Go account. Pick **OpenCode Go** in the provider list.

```bash
opencode auth login
```

3. Check that the model is there. The list must include `opencode-go/deepseek-v4.1-flash`.

```bash
opencode models opencode-go
```

4. Clone the repo and install. On Windows, enable symlinks first (`git config --global core.symlinks true`,
   plus Developer Mode), or the commands in `.opencode/command/` will not load.

```bash
git clone https://github.com/KshitijV97/finops-foundry.git
```

```bash
cd finops-foundry && pnpm install && pnpm verify:quiet
```

The last command must print `VERIFY OK`.

5. **First-run check of the gates plugin.** The plugin's logic is unit-tested
   (`scripts/test/opencode-gates.test.mjs`), but it could not be run end to end in the environment where it was
   written. Check it once:
   - Run `opencode` in the repo. It should open in under ~10 seconds. If it hangs at startup, quit and run
     `FACTORY_GATES=off opencode`. If that still hangs, move `.opencode/plugin/` out of the repo and report it.
     You still keep the permission rules in `opencode.json`; you lose only the auto re-prompt.
   - Ask: `read the file .env.example`. It must be refused (blocked by the plugin or denied by permissions).
   - Run `/plan-status`. It should print the build order, starting with S-12.

## The per-slice loop

Repeat this for each slice. Each round is one slice, one branch and one PR.

1. Start on an up-to-date main with a clean tree.

```bash
git checkout main && git pull --ff-only && git status
```

2. Open OpenCode in the repo and type `/factory-next`.

```bash
opencode
```

   The agent then:
   - picks the next ready slice with `pnpm -s slices`
   - creates `factory/S-NN`
   - writes the tests first, then the code
   - runs the gates until `VERIFY OK`
   - commits once (`... [S-NN]`) and pushes the branch

   Approve any `bash` prompts that look like normal work. Refuse anything that touches secrets, `main` or real
   infrastructure.
3. Read the agent's final report. It lists the files, the tests, and any **new environment variables** you need
   to add.
4. Open a PR on GitHub from `factory/S-NN` into `main`. Use the PR template (Slice / What changed / Checklist).
5. Review it. You can also ask a Claude Code session to review it ("review PR #N against its slice").
   Things to check:
   - Do the tests prove the slice's acceptance criteria?
   - Are any tests skipped or weakened?
   - Did the slice's `status:` change to `done`?
6. Wait for green CI, then squash-merge. Go back to step 1.

**If OpenCode gets stuck:** it writes a `## Questions` section into the slice, sets `status: needs-input`, and
pushes a `docs(slices): questions for S-NN` commit. To unblock it:
- answer the questions in the slice file
- set `status: ready` again
- commit to main, then run `/factory-next` again

**If a run goes wrong:** delete the branch (`git checkout main && git branch -D factory/S-NN`) and run
`/factory-next` again. For a slice that keeps failing, `deepseek-v4-pro` is also in your plan: run
`opencode -m opencode-go/deepseek-v4-pro`.

## The build order

`pnpm slices` prints the current order. At planning time it was:

S-12 → S-14 → S-15 → S-16 → S-17 → S-18 → S-19 → S-23 → S-25 → S-27 → S-28 → S-21 → S-24 → S-29 → S-26 → S-30 → S-31

## Things only you can do

| When | What |
|---|---|
| Any time | Keep `.env.example` and your local `.env` in line with the variables each slice's report lists. Expected: `APP_REPO`, `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_WEBHOOK_VERIFIER`, `COMPANY_DOMAIN` (S-12), `PLATFORM_CRON_KEY` (S-27), `ALERT_WEBHOOK_URL` (S-21/S-27), `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_MONTHLY_TOKEN_BUDGET` (S-25). The agent is not allowed to read or write `.env*`. |
| After S-23 | Create an OVHcloud project and run `tofu apply` in `infra/llm-server` (see `docs/runbook-llm-server.md`). Fill in any `TODO(human)` values first. |
| S-09 | The live demo (`docs/demo-s09.md`): real Supabase, Vercel and QBO sandbox accounts, then `pnpm provision ... --apply`. |
| S-11, S-13, S-20, S-22 | These are `needs-input`. Each lists its "Needs from a human" section; answer it and set `status: ready`. |
| S-14 result | The research picks one integration; review the new needs-input slice it creates. |
| Every PR | Review and merge. The agent never pushes to `main`. |

## Troubleshooting

- **`/factory-next` not found:** the symlinks in `.opencode/command/` did not check out (see Windows in step 4).
- **The agent loops on red gates:** after 3 re-prompts the plugin stops and shows a toast. Run `pnpm verify:quiet`
  yourself, then either fix the issue or delete the branch and retry.
- **Wrong model:** run `opencode models opencode-go` and update `"model"` in `opencode.json` if the ID changed.
- **Turn the plugin off:** `FACTORY_GATES=off opencode`.
