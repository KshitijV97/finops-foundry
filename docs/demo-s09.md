# S-09 live sandbox demo: operator checklist (functional documentation)

You run this; Claude can't (CLAUDE.md: humans run `--apply`). It takes about an hour plus
recording. Everything uses **synthetic data**: two made-up clients
(`clients/demo-construction.yaml`, `clients/demo-retail.yaml`) and Intuit's sandbox companies,
which come pre-filled with fake customers and invoices.

Fill in the **Results** table at the end as you go, then send it to Claude (numbers and links
only, never tokens or passwords) to close the slice.

## 0. One-time setup (not timed)
| What | Where | Used by |
|---|---|---|
| Intuit developer app (sandbox keys) + one sandbox company | developer.intuit.com | `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_WEBHOOK_VERIFIER` |
| Supabase personal access token + organisation id | supabase.com → Account → Access tokens | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_ORG_ID` |
| Vercel token + team id; Vercel GitHub app installed on this repo | vercel.com → Settings | `VERCEL_TOKEN`, `VERCEL_TEAM_ID` |
| GitHub Actions secret `SUPABASE_ACCESS_TOKEN` | repo → Settings → Secrets → Actions | migration fan-out |

Put the local values in `.env` (copy `.env.example`), plus `APP_REPO=KshitijV97/finops-foundry`.
Supabase's free plan allows two active projects per organisation, which is exactly what this
demo needs. Pause or delete the projects afterwards (section 6).

## 1. Provision two clients (timed)
For each of `demo-construction` and `demo-retail`:
1. Start a stopwatch. This is the **total onboarding time**, including the manual steps.
2. `pnpm provision clients/<slug>.yaml` (dry run, check the plan), then the same with `--apply`.
   Write down the `Done in …s` line: this is the **`--apply` wall-clock**.
3. Follow [runbook steps 5–8](runbook-onboarding.md#add-a-client): DB password secret,
   commit `infra/instances.json`, register the URLs with Intuit, invite yourself as owner.
4. Stop the stopwatch when you can sign in to the client site.

For the comparison, write down your estimate of the same setup done by hand (new repo, Supabase
project, schema, Vercel project, env vars). S-15 measures this properly; an estimate is enough
here.

The second client needs **no code change**, only its YAML. That is the PRD's third success
metric; `packages/provisioner/test/client-configs.test.ts` checks every client file in CI.

## 2. Verify the migration fan-out (moved from S-08)
After `infra/instances.json` lists both clients and is merged into `main`:
1. Actions → *migrate-fanout*: two jobs, one per client, both green. Each shows the pending
   migrations in "Preview pending migrations" and the summary lists both clients.
2. In each Supabase dashboard → Table editor: `members`, `audit_log`, `sync_runs`,
   `staged_records`, `writeback_requests` exist.
3. **Re-run is safe:** *Run workflow* again. Both jobs are green and the preview says nothing is
   pending.
4. **Failure isolation (optional, 2 minutes):** rename the secret `DB_PASSWORD_DEMO_RETAIL` to
   something else, *Run workflow*: `demo-retail` fails naming the missing secret,
   `demo-construction` stays green. Rename it back.

## 3. Connect the sandbox company and sync
On the `demo-construction` site:
1. Sign in, click *Connect QuickBooks*, choose the sandbox company, approve.
2. Within a few minutes the invoice table fills. In Supabase, `sync_runs` has a row with status
   `ok` and a `record_count`. `audit_log` has the sync entries.
3. **Webhook:** in the sandbox company, edit an invoice's amount. Within about a minute a new
   `sync_runs` row appears (Intuit can be slower, up to a few minutes), and the new amount shows
   on the site.
4. Optional: sign in to `demo-retail`. It shows no invoices: each client's data is separate.

## 4. Record the demo (3 minutes)
Suggested shots:
| Time | Shot |
|---|---|
| 0:00–0:20 | The problem: one setup per client by hand, three live clients |
| 0:20–1:10 | `clients/demo-retail.yaml` → dry run → `--apply` (speed up the Supabase wait) |
| 1:10–1:40 | Merge registry → *migrate-fanout* with one job per client, all green |
| 1:40–2:30 | Client site: sign in, Connect QuickBooks, invoices appear; edit in QBO, site updates |
| 2:30–3:00 | `audit_log`, RLS, `pnpm verify` green in ~1.5 s with no network; what's next (S-10+) |

Upload it unlisted (YouTube, Loom or a GitHub release asset) and send Claude the link.
**Before uploading,** check that no token, password, `.env` content or email address is
visible on screen.

## 5. Results (send these to Claude)
| Metric | Value |
|---|---|
| `--apply` wall-clock, demo-construction | |
| `--apply` wall-clock, demo-retail | |
| Total onboarding incl. manual steps (stopwatch), each client | |
| Hand-process estimate for one client | |
| Fan-out: both jobs green / re-run no-op / isolation checked | |
| Sandbox connected, first sync `record_count` | |
| Webhook update seen on site (yes/no, delay) | |
| Test suite: tests / duration (CI `verify` job) | 106 tests, ~1.5 s locally |
| Recording link | |
| Anything that went wrong or was unclear | |

## 6. Clean up
Pause both Supabase projects (or delete them) and remove the two entries from
`infra/instances.json` if you delete them, or the next fan-out will fail for those clients.
