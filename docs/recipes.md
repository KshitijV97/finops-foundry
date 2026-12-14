# Recipes (for implementing agents)

Exact steps for the things slices ask for again and again. Follow them literally. If a step
here contradicts a slice, the slice wins; if something is still unclear, stop and ask the human.

## R1. Create a new package `@atc/<name>`
1. `packages/<name>/package.json`:
   ```json
   {
     "name": "@atc/<name>",
     "version": "0.1.0",
     "private": true,
     "type": "module",
     "main": "./src/index.ts",
     "exports": { ".": "./src/index.ts" },
     "dependencies": { "@atc/core": "workspace:*" }
   }
   ```
2. `packages/<name>/tsconfig.json` (add one `references` entry per `@atc/*` dependency):
   ```json
   {
     "extends": "../../tsconfig.base.json",
     "compilerOptions": { "outDir": "dist", "rootDir": ".", "noEmit": false, "emitDeclarationOnly": true },
     "include": ["src", "test"],
     "references": [{ "path": "../core" }]
   }
   ```
3. Add `{ "path": "packages/<name>" }` to `references` in the root `tsconfig.json`.
4. `packages/<name>/src/index.ts` re-exports the public API (`export * from "./x.js";`).
5. Tests go in `packages/<name>/test/*.test.ts`; Vitest finds them automatically.
6. Run `pnpm install` once so the workspace link exists, then `pnpm verify:quiet`.
7. Add a `packages/<name>/README.md`: what it does, public API, how to test (technical docs).

## R2. Imports and style
- TypeScript NodeNext: relative imports end in `.js` even for `.ts` files (`./x.js`).
- Type-only imports use `import type`. Other packages only through `@atc/<name>` (never `../../`).
- Return `Result` (`ok`/`err` from `@atc/core`) across package boundaries instead of throwing.
- Inject time (`now: () => Date`), randomness and `fetch` so tests are deterministic.
- Never log tokens, secrets, or personal data. Logger: `jsonLogger()` / `silentLogger` from `@atc/core`.

## R3. Add a database migration
1. File name: `supabase/migrations/<YYYYMMDDHHMMSS>_<snake_name>.sql`. The timestamp must sort
   **after** every existing migration (look at the newest file name and add one day).
2. Every new `public` table: `alter table … enable row level security;` plus explicit policies,
   using `public.is_member('viewer'|'advisor'|'owner')`.
3. Grants follow ADR-0012. `anon` gets nothing. For each new function:
   `revoke all on function public.f(args) from public, anon;` then
   `grant execute on function public.f(args) to authenticated;` (and/or `service_role`).
   Security definer functions must `set search_path = ''` (or `public`) and schema-qualify names.
4. Add a pgTAP file `supabase/tests/<name>.test.sql` (copy the shape of `sync_runner.test.sql`:
   `begin; select plan(N); … select * from finish(); rollback;`).
5. pgTAP and the security baseline (`baseline.test.sql`) run only in CI's `database` job (no
   Docker locally). Re-read your SQL against rules 2–3 before committing; CI will fail otherwise.
6. Migrations must be backward compatible (expand, then contract): the app deploys before the
   migration lands (`docs/runbook-onboarding.md`, "Rolling out an update").

## R4. Supabase access from TypeScript
- Ports first: define an interface (`XStore`) with a `MemoryXStore` for tests and a
  `SupabaseXStore` taking a `SupabaseClient`, like `packages/sync-runner/src/store.ts` and
  `supabase.ts`. Unit-test the Supabase class with a tiny fake client object, never a network call.

## R5. Fixtures for external APIs
- Recorded responses live in `packages/<name>/test/fixtures/*.json`, synthetic values only.
- Fake `fetch`: route by method + URL substring and return `new Response(JSON.stringify(body), { status })`
  (see `packages/provisioner/test/adapters.test.ts`, function `fake`).

## R6. Instance app (`apps/instance`)
- Server-only code lives in `apps/instance/lib/server/`; pages and routes in `apps/instance/app/`.
- Unit tests in `apps/instance/test/*.test.ts` for pure helpers; keep pages thin.
- New environment variables: read them in `apps/instance/lib/env.ts` (named errors, never values),
  and list them in the slice's Outcome so a human adds them to `.env.example` (agents may not read
  `.env*` files).
- `pnpm e2e` builds the app and runs the Playwright smoke test; run it when you touch pages.

## R7. Finishing a slice
`pnpm verify:quiet` → `VERIFY OK`; update the docs the slice lists under `docs:`; set
`status: done`; fill `## Outcome` (what shipped, test delta, anything a human must do); one commit
`<type>(<scope>): <summary> [S-NN]`.
