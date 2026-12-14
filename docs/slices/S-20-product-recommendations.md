# S-20: Competitive review and final recommendations

status: needs-input
depends: [S-14, S-19, S-22, S-30]
context:
  - CLAUDE.md
  - docs/prd/phases-1-4.md
  - docs/research/integrations.md
docs:
  - docs/research/product-recommendations.md
  - README.md

## Why
Posting item 5 and the phase 4 final recommendations, PRD R19.

## Needs from a human before starting
- At least 4 weeks of usage data from live instances (S-19 view `usage_weekly`), exported as counts only
- Founder and client feedback notes (no personal data)
- The S-22 onboarding report and one real-model run of `pnpm eval:close` (S-30)

## Acceptance criteria
- [ ] `docs/research/product-recommendations.md` reviews at least 5 competitors serving SMB/construction finance (e.g. FP&A, consolidation and close tools) on features, pricing, integrations and AI capabilities, with cited sources
- [ ] Combines usage data (S-19), founder/client feedback notes and the review into ranked recommendations, each with expected impact, effort and the evidence behind it
- [ ] Includes a measured before/after onboarding time from S-15 and an assessment of the S-18 agent against its eval set
- [ ] Each accepted recommendation is turned into a ready slice

## Out of scope
- Pricing strategy
- Building recommended features

## Outcome
