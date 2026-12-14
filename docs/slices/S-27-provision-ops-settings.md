# S-27: Provision cron, alert and LLM settings for every instance

status: ready
depends: [S-12, S-15]
context:
  - CLAUDE.md
  - docs/recipes.md
  - packages/provisioner/src/plan.ts
  - packages/provisioner/src/executor.ts
  - packages/provisioner/src/cli.ts
  - packages/provisioner/test/provisioner.test.ts
docs:
  - docs/runbook-onboarding.md
  - docs/architecture.md

## Why
PRD R20, R15. S-21 and S-24 need `CRON_SECRET`, `ALERT_WEBHOOK_URL` and the `LLM_*` settings in each
instance's Vercel env. Provisioning must set them so no client is configured by hand.

## Acceptance criteria
- [ ] `CRON_SECRET` per instance is derived, not stored: `HMAC-SHA256(PLATFORM_CRON_KEY, slug)` as base64url, so re-runs produce the same value
- [ ] New optional shared settings copied when present: `ALERT_WEBHOOK_URL`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_MONTHLY_TOKEN_BUDGET`; absent ones are skipped, never written empty
- [ ] `PLATFORM_CRON_KEY` is required at `--apply` (clear error naming it); the dry run lists the env keys that will be set
- [ ] Tests: derived secret is stable and differs per slug; optional keys skipped when unset; no secret value appears in step descriptions, audit events or errors

## Implementation notes
- `plan.ts`: `OPTIONAL_SHARED_ENV_KEYS` constant next to `SHARED_ENV_KEYS`; the `vercel.env` step's `keys` gains
  `CRON_SECRET` and the optional keys. Mark optional ones in `describeStep` as `(if set)`.
- `executor.ts`: `ExecuteOptions` gains `platformCronKey?: string` and the optional values through `sharedEnv`.
  Derive with `createHmac("sha256", key).update(slug).digest("base64url")` from `node:crypto`.
- `cli.ts`: read `PLATFORM_CRON_KEY` and the optional keys from the environment.
- List the new operator env vars in the Outcome for `.env.example` (human edits that file).

## Out of scope
- Rotating secrets

## Outcome
