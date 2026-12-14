# ADR-0012: Security baseline as code, and no default grants to `anon`

- Status: accepted
- Date: 2026-12-13

## Context
PRD R9 and posting item 1 ask for an objective security review of the live instances (S-11) and
a guard for new ones. Supabase's default privileges grant every new `public` table (including
TRUNCATE) and function to `anon`, the role behind the public anon key shipped to browsers. RLS
blocks rows, but grants are a second wall, and TRUNCATE ignores RLS. Running the checks on this
repo's own schema found 5 tables writable by `anon` and 2 functions it could call.

## Considered options
1. **Four schema-wide catalog queries in one module** (`scripts/baseline/checks.mjs`). From
   it, generate the pgTAP test for CI and run the same SQL read-only against any instance.
   - Pros: one source; works on schemas we have never seen; one negative fixture per rule proves
     each check can fail.
   - Cons: a generated file to keep current (a unit test fails if it drifts).
2. **Hand-written pgTAP per table** (like `rls.test.sql`).
   - Cons: misses tables nobody listed; can't run against an existing instance.
3. **An external scanner** (e.g. Supabase Security Advisor).
   - Pros: broader.
   - Cons: dashboard only, not in CI, not version-pinned; useful alongside, not instead.

## Decision
Option 1. Also migration `20270115000000_security_baseline.sql`:
- revoke anon writes, everyone's TRUNCATE, and anon/PUBLIC function EXECUTE, for existing and
  future objects
- allow-list only `is_member(text)`, which RLS policies call as the querying role

## Consequences
- New functions are not callable through the API until a migration grants them explicitly. A
  new RPC needs a `grant execute … to authenticated` line, and an `anon` grant also needs an
  allow-list entry with a reason.
- The global `alter default privileges … revoke execute on functions from public` also applies
  to functions later migrations create in other schemas.
- S-11 runs `pnpm baseline:report` on the live instances; fixing what it finds is a human call.
