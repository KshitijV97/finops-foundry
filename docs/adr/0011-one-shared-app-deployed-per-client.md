# ADR-0011: One shared app, deployed once per client (amends ADR-0002)

- Status: accepted
- Date: 2026-12-12

## Context
ADR-0002 gave each client its own GitHub repo generated from a template. A repo generated from
a GitHub template is a one-time copy that never receives later changes. So every improvement
would have to be pushed into every client repo by hand or by bot, which is the drift problem
ADR-0002 set out to remove. The posting asks for updates to "roll out safely to every instance".

## Considered options
1. **One app in this repo (`apps/instance`), one Vercel project per client.** Every Vercel
   project deploys the same folder. Per-client differences are environment variables set by
   the provisioner. Each client still has its own Supabase project.
   - Pros: one merge deploys to every client. Shared packages are imported directly, with no
     publishing. The app is tested in CI with everything else.
   - Cons: a client-specific change needs a feature flag (`ATC_MODULES`) or a separate fork.
     A bad merge reaches everyone at once, so CI gates matter more.
2. **Template repo per client** (the original ADR-0002 plan).
   - Pros: full per-client freedom.
   - Cons: copies drift, shared code has to be published as packages, each repo needs its own
     update process (Renovate), and the provisioner has to manage repos.
3. **Monorepo source, published to a template repo by CI.**
   - Pros: one source.
   - Cons: existing client copies still never update.

## Decision
Option 1. The provisioner no longer creates GitHub repos. Each Vercel project links to this
repo with `rootDirectory: apps/instance` and gets its own Supabase keys and QBO settings.

## Consequences
- Data isolation is unchanged: one Supabase project per client, with RLS inside it.
- `GitHubPort` and its adapter are removed. A client that truly needs its own code would add
  the repo step back for that client only.
- Vercel builds every client project on each merge to `main`. Watch build minutes as clients
  grow, and use Vercel's "ignored build step" if needed.
- Production deploys follow `main`. Gate merges on CI (unit, e2e, pgTAP), and roll back by
  redeploying the previous build in Vercel.
