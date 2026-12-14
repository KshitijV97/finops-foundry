# S-19: Privacy-safe usage events and feedback

status: ready
depends: [S-07]
context:
  - CLAUDE.md
  - docs/recipes.md
  - supabase/migrations/20270105000000_core.sql
  - supabase/tests/sync_runner.test.sql
  - apps/instance/app/layout.tsx
  - apps/instance/lib/server/supabase.ts
docs:
  - docs/architecture.md
  - docs/runbook-onboarding.md

## Why
Posting item 5 (recommend improvements from client feedback and usage), PRD R18.

## Acceptance criteria
- [ ] Migration adds `usage_events` (event, page, member_role, created_at; no free text, no record contents) and `feedback` (rating 1–5, optional comment ≤ 1000 chars, created_at): members insert their own rows, advisors read (recipe R3, pgTAP)
- [ ] The app records page views and key actions through one helper `recordUsage(client, { event, page })`; a test asserts it rejects events outside the allow-list and any extra field
- [ ] A view `usage_weekly` gives weekly active members and top events per week (security invoker, advisors only through the underlying RLS)
- [ ] Retention: `public.usage_retention()` deletes events older than 13 months, scheduled daily with `pg_cron`; pgTAP inserts an old row, calls the function directly, and checks it is gone
- [ ] A small feedback form (rating + optional comment) in the layout footer

## Implementation notes
- `usage_events.member_id uuid not null default auth.uid()`; insert policy `with check (member_id = auth.uid() and public.is_member('viewer'))`.
  `member_role` is filled by a `before insert` trigger from `members` (security definer, `set search_path = ''`), not by the client.
- Allow-list: `page_view`, `qbo_connect`, `sync_now`, `finding_resolved`, `close_run`, `feedback_sent`.
  `page` must match `^/[a-z0-9/_-]*$`; replace numeric path segments with `:id` before sending, never query strings.
- `create extension if not exists pg_cron;` then `select cron.schedule('usage-retention', '23 3 * * *', $$select public.usage_retention()$$);`
  The function is `security definer set search_path = ''`, executable by `service_role` only (cron runs as `postgres`).
- `create view public.usage_weekly with (security_invoker = true) as …`.
- No third-party analytics scripts, no cookies beyond the auth session.

## Out of scope
- Dashboards (S-20 uses the view directly)

## Outcome
