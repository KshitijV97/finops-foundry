# ADR-0007: Mechanical software factory with Claude Code

- Status: accepted
- Date: 2026-11-26

## Context
One week, one developer, AI agents doing most typing. Token budget matters; quality must not depend on remembering to run checks.

## Considered options
1. Free-form prompting: flexible, unpredictable, token hungry.
2. Compound Engineering plugin (plan/work/review/compound loop): rich, heavier per cycle.
3. Matt Pocock-style small skills plus a fixed slice loop: small composable commands, enforced by hooks.

## Decision
Fixed loop via `/factory-next` over `docs/slices/` queue: read only the slice's context list, red-green tests, terse `verify:quiet` gate enforced by a Stop hook, one commit per slice. `/slice` grills the human and writes slices; `/adr` records decisions. Compound Engineering can be trialled on one slice later for comparison.

## Consequences
Each session loads ~5 files, not the repo. Gate output is one line when green. The same commands work in OpenCode via the `AGENTS.md` symlink.
