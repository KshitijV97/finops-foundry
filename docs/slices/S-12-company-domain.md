# S-12: Serve every instance under the company domain

status: ready
depends: [S-06]
context:
  - CLAUDE.md
  - docs/recipes.md
  - packages/provisioner/src/config.ts
  - packages/provisioner/src/plan.ts
  - packages/provisioner/src/executor.ts
  - packages/provisioner/src/cli.ts
  - packages/provisioner/src/adapters/types.ts
  - packages/provisioner/src/adapters/vercel.ts
  - packages/provisioner/src/adapters/supabase.ts
  - packages/provisioner/test/fakes.ts
  - packages/provisioner/test/provisioner.test.ts
  - packages/provisioner/test/adapters.test.ts
  - packages/provisioner/test/client-configs.test.ts
docs:
  - docs/runbook-onboarding.md
  - docs/architecture.md

## Why
Posting item 1 (consolidate under a single company domain), PRD R11.

## Acceptance criteria
- [ ] Client YAML accepts optional `domain`; default hostname is `<slug>.<COMPANY_DOMAIN>`, where `COMPANY_DOMAIN` comes from `PlatformSettings` (env), not code
- [ ] Plan gains an idempotent `vercel.domain` step right after `vercel.project`; the dry run prints the hostname
- [ ] Plan gains a `supabase.auth` step after `vercel.env` that sets the Supabase Auth site URL and redirect URL to the hostname
- [ ] Re-running with the domain attached and auth URLs already set reports `unchanged` for both; adapters tested with the routed fake fetch
- [ ] Runbook says which DNS record the founder adds once (wildcard CNAME) and how to check it

## Implementation notes
**config.ts**
- `ClientConfigSchema`: add `domain: z.string().regex(HOSTNAME, "lowercase hostname like app.example.com").optional()`,
  with `HOSTNAME = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/`.
- `PlatformSettings`: add `companyDomain: string` (same regex, validated in the CLI).

**plan.ts**
- `export function instanceHostname(cfg, p): string` → `cfg.domain ?? \`${cfg.slug}.${p.companyDomain}\``.
- New `Step` members:
  `{ kind: "vercel.domain"; teamId: string; project: string; hostname: string }` and
  `{ kind: "supabase.auth"; siteUrl: string; redirectUrls: string[] }`.
- Order: `supabase.project`, `vercel.project`, `vercel.domain`, `vercel.env`, `supabase.auth`, `registry.record`.
- `siteUrl = https://<hostname>`, `redirectUrls = [https://<hostname>/auth/callback]`.
- `describeStep`: `Vercel: attach domain <hostname> to <project>` and
  `Supabase Auth: site URL <siteUrl>, redirect <redirectUrls joined by ", ">`.

**adapters/types.ts**
- `VercelPort.ensureDomain(teamId, projectId, hostname): Promise<{ created: boolean; verified: boolean }>`
- `SupabasePort.ensureAuthUrls(ref, siteUrl, redirectUrls): Promise<{ changed: boolean }>`

**adapters/vercel.ts** (`q = teamId=<encoded>`)
- `GET /v9/projects/{projectId}/domains/{hostname}?q` → 200: `{ created: false, verified: body.verified === true }`.
- 404 → `POST /v10/projects/{projectId}/domains?q` with body `{ "name": hostname }` → `{ created: true, verified: body.verified === true }`.
- Any other status throws (that is `requestJson`'s behaviour already; a 409 means the hostname belongs to another project).

**adapters/supabase.ts**
- `GET /v1/projects/{ref}/config/auth` → `{ site_url: string, uri_allow_list: string }` (comma-separated).
- If `site_url === siteUrl` and every redirect URL is already in the list → `{ changed: false }`, no PATCH.
- Else `PATCH` the same URL with `{ site_url: siteUrl, uri_allow_list: <existing entries + missing ones, joined by ","> }`
  (keep existing entries) → `{ changed: true }`.

**executor.ts**
- `StepResult` gains optional `note?: string`.
- `vercel.domain`: needs `ctx.vercelId`; returns `created`. If `!verified`, set
  `note: "DNS not verified yet: see runbook 'Company domain'"`. `runStep` currently returns a boolean, so
  change it to return `{ created: boolean; note?: string }` and adapt the caller.
- `supabase.auth`: needs `ctx.supabaseRef`; returns `changed`.

**cli.ts**
- `companyDomain: env("COMPANY_DOMAIN", apply ? undefined : "example.com")`; throw a clear error if it fails the regex.
- Dry run prints `Hostname: https://<hostname>` before the steps; apply prints each result's `note` after its line.

**Tests (write first)**
- config: accepts `domain: books.acme.ca`; rejects `Domain.COM`, `http://x.com`, `x`.
- plan: default hostname `demo-construction.example.com`; custom domain wins; step kinds in the order above.
- executor (fakes.ts: add `ensureDomain`/`ensureAuthUrls`, honouring `existing` entries `"domain"` and `"auth"`, and
  an option `unverified: true`): new client → both `applied`; re-run with `existing: ["supabase","vercel","domain","auth"]`
  → both `unchanged`; unverified domain → result has the note.
- adapters: domain exists (200) → no POST; domain missing (404) → POST body `{ name }`; auth already set → no PATCH;
  auth differs → PATCH body keeps existing entries and adds the callback.
- **Update existing tests**: `client-configs.test.ts` and `provisioner.test.ts` expect the old 4-step order; change them
  to the 6-step order. Do not delete assertions.

## Out of scope
- Buying or moving the domain, DNS provider automation
- Migrating existing instances (S-13)

## Outcome
