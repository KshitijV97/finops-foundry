# S-11: Review the existing codebase and database

status: needs-input
depends: [S-10]
context:
  - CLAUDE.md
  - docs/architecture.md
  - docs/slices/S-10-security-baseline-checks.md
docs:
  - docs/review/existing-platform-review.md

## Why
Posting item 1, PRD R10. Recommend performance, security and maintainability improvements for the live platform.

## Needs from a human before starting
- Read access to the existing instance repos and a read-only database role for each live instance
- Confirmation that running read-only queries on live databases is acceptable

## Acceptance criteria
- [ ] `docs/review/existing-platform-review.md` lists findings, each with severity (high/medium/low), evidence (file:line or query output), effort (S/M/L) and a recommendation
- [ ] Covers: S-10 baseline results per live instance; slow queries from `pg_stat_statements` (top 10 by total time) and missing indexes on foreign keys; secrets in repos (gitleaks over full history); dependency age and known vulnerabilities; duplicated code across instance repos
- [ ] Ends with a ranked top-10 action list and which existing slice or new slice addresses each
- [ ] No client data copied into the repo: only counts, query shapes and file paths

## Out of scope
- Making the fixes (each becomes its own slice)
- Front-end visual design

## Outcome
