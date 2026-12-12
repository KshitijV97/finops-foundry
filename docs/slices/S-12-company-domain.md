# S-12: Serve every instance under the company domain

status: ready
depends: [S-06]
context:
  - CLAUDE.md
  - packages/provisioner/src/config.ts
  - packages/provisioner/src/plan.ts
  - packages/provisioner/src/adapters/vercel.ts
  - packages/provisioner/test/provisioner.test.ts
  - clients/demo-construction.yaml
docs:
  - docs/runbook-onboarding.md
  - docs/architecture.md

## Why
Posting item 1 (consolidate under a single company domain), PRD R11.

## Acceptance criteria
- [ ] Client YAML accepts optional `domain`; default is `<slug>.<COMPANY_DOMAIN>` where `COMPANY_DOMAIN` comes from provisioner config, not code
- [ ] Plan gains an idempotent `vercel.domain.ensure` step after the Vercel project step; dry run shows the hostname
- [ ] Supabase Auth site URL and redirect URLs are set to the instance hostname in the same plan
- [ ] Re-running with the domain already attached reports `unchanged`; adapter tested with the routed fake fetch
- [ ] Runbook says which DNS record the founder adds once (wildcard CNAME) and how to check it

## Out of scope
- Buying or moving the domain, DNS provider automation
- Migrating existing instances (S-13)

## Outcome
