# S-24: Findings and settings pages in the client app

status: ready
depends: [S-21, S-28]
context:
  - CLAUDE.md
  - docs/recipes.md
  - apps/instance/app/page.tsx
  - apps/instance/app/layout.tsx
  - apps/instance/lib/invoices.ts
  - apps/instance/lib/server/supabase.ts
  - apps/instance/e2e/smoke.spec.ts
  - packages/insights/src/index.ts
docs:
  - docs/runbook-onboarding.md
  - docs/architecture.md

## Why
PRD R22. Findings and the closed-books date must be visible and manageable by the client's own people,
under RLS, not only in the database.

## Acceptance criteria
- [ ] `/findings` lists unresolved findings (severity, summary, entity, first/last seen), newest high-severity first; advisors and owners see a "Mark resolved" button that sets `resolved_at` through the signed-in user's client (RLS + column grant from S-28)
- [ ] `/settings` (owners only; others get a 403 page) edits `books_closed_through` in `instance_settings`
- [ ] A nav link to both pages in the layout; page logic lives in small pure helpers in `lib/` with unit tests (sorting, formatting, role checks)
- [ ] The Playwright smoke test checks that signed-out visitors are redirected from both pages to `/login`

## Implementation notes
- Use the user-scoped Supabase server client (never the service role key) for reads and writes on these pages,
  so RLS decides. Server actions for the button and the form; validate the date as `YYYY-MM-DD`.
- Role lookup: select the current user's row from `members` (RLS lets members read members).
- Keep CSS in `globals.css`, plain and accessible (labels, `<output>` for status messages, as in the login page).

## Out of scope
- Close checklist page (S-31), charts

## Outcome
