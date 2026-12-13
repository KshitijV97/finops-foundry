# @atc/instance: the client app

The website each client signs in to. There is **one** copy of this code. Every client gets
their own Vercel project that deploys this folder, with their own Supabase database and
settings (ADR-0011). Slice S-07; PRD R6.

## What clients see (functional)
- **Sign in** (`/login`): they enter their work email and get a one-time sign-in link. Only
  people the founder has invited can sign in. The page gives the same answer for unknown
  addresses, so it can't be used to find out who has access.
- **Invoices** (`/`): their latest 100 QuickBooks invoices (number, customer, dates, total,
  balance, paid/open status) and when data last synced. A warning appears if nothing has
  synced for 24 hours.
- **Connect QuickBooks**: only owners see this button. It sends them to Intuit to approve
  access. When they come back, the first sync starts on its own.

## How it works (technical)
| Path | What it does | Who can call it |
|---|---|---|
| `middleware.ts` | Refreshes the Supabase session cookie and sends signed-out visitors to `/login?next=…` | every request |
| `app/login` | Server action `sendMagicLink` (`signInWithOtp`, `shouldCreateUser: false`) | public |
| `app/auth/callback` | Exchanges the magic-link code for a session; `next` is checked by `safeNextPath` | public |
| `app/auth/signout` | `POST` only (a cross-site link can't sign you out) | signed in |
| `app/page.tsx` | Reads `staged_records` (Invoice) and `sync_runs` **as the user**, so RLS applies | signed in |
| `app/api/qbo/connect` | Owner check, 256-bit `state` in an httpOnly cookie, redirect to Intuit | owners |
| `app/api/qbo/callback` | Checks `state` in constant time, exchanges the code, saves tokens to Vault, audits `qbo.connected`, starts the first sync with `after()` | owners |
| `app/api/qbo/webhook` | S-05 handler on the raw body; the pull runs in `after()` | public, HMAC-signed |

- `lib/env.ts`: typed settings. Errors name the missing variables, never values.
- `lib/server/supabase.ts`: `userClient()` (RLS applies) and `adminClient()` (service role,
  server only).
- `lib/server/qbo.ts`: QBO config, the Vault token store, and one `SyncCoalescer` per process
  wrapping `runSync`. A sync only runs for the realm whose tokens are stored.
- `lib/invoices.ts`, `lib/routes.ts`, `lib/oauth-state.ts`: pure helpers, unit-tested.

### Settings (set by the provisioner on each Vercel project)
| Variable | Secret | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | no | The client's Supabase project |
| `SUPABASE_SERVICE_ROLE_KEY` | **yes** | Server-side writes (sync, Vault, audit) |
| `ATC_INSTANCE_SLUG` | no | Audit target `client:<slug>` |
| `QBO_ENVIRONMENT` | no | `sandbox` or `production` |
| `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_WEBHOOK_VERIFIER` | **yes** | The platform's single Intuit app |
| `QBO_REDIRECT_URI` | no | Optional; defaults to `<site>/api/qbo/callback` |

Each client's `/api/qbo/callback` must be registered as a redirect URI in the Intuit portal.

### Security notes
- Security headers on every response: `X-Frame-Options: DENY`, `nosniff`, a strict referrer
  policy, a permissions policy, and no `X-Powered-By`.
- The service-role key is only read in `lib/server/*` and route handlers. Nothing it returns is
  sent to the browser without filtering.
- The OAuth `state` cookie is scoped to `/api/qbo`, `httpOnly`, `secure`, `SameSite=Lax`, lasts
  10 minutes, and is deleted after use.

## Develop and test
```bash
pnpm --filter @atc/instance dev        # needs the variables above in apps/instance/.env.local
pnpm test                              # unit tests (apps/instance/test)
pnpm e2e                               # production build + Playwright smoke (placeholder settings)
```
The smoke tests point Supabase at a closed local port, so they never touch real data or
QuickBooks. In CI the `e2e` job installs Chromium and runs them.
