# S-01: Repo, tooling and software factory

status: done
depends: []
context:
  - CLAUDE.md
docs:
  - README.md

## Why
PRD R-all.

## Acceptance criteria
- [x] pnpm workspaces with core, qbo-connector, provisioner
- [x] Biome, tsc -b, Vitest, lefthook pre-commit and pre-push
- [x] Stop hook blocks finishing while gates are red; PostToolUse formats edited files
- [x] /factory-next, /slice, /adr, /verify commands
- [x] CI runs the same gates

## Out of scope
- Nothing beyond the criteria

## Outcome
Scaffold delivered with 28 passing tests.
