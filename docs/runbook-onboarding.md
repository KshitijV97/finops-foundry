# Onboarding a new client (functional documentation)

Written for the founder. No coding needed.

## What you need once
- Admin access to the company GitHub organisation, Supabase organisation and Vercel team.
- Tokens for each, saved as GitHub Actions secrets (or a local `.env` copied from `.env.example`).

## Add a client
1. **Describe the client.** Copy `clients/demo-construction.yaml` to `clients/<short-name>.yaml`
   and change the name and modules. Short name: lowercase letters, digits and dashes.
2. **Preview.** Run `pnpm provision clients/<short-name>.yaml`. It lists what will be created and
   changes nothing.
3. **Create.** Run the same command with `--apply`. It creates the Supabase database in Canada and
   the client's Vercel website, which runs the shared app from this repository, and connects them.
   It takes a few minutes, mostly waiting for Supabase. Your shell needs the QuickBooks app settings
   (`QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_WEBHOOK_VERIFIER`) and `APP_REPO`.
4. **If a step fails,** fix the reason shown and run the same command again. Finished steps
   show as "unchanged"; nothing is created twice.
5. **Set up the client's database.** The provisioner creates an empty database; the tables are
   added by the same automatic update that reaches every client. Two parts, both needed:
   - In GitHub → Settings → Secrets and variables → Actions, add a secret named
     `DB_PASSWORD_<SHORT_NAME>`: the short name in capitals with dashes turned into underscores
     (`acme-build` → `DB_PASSWORD_ACME_BUILD`). The value is the entry
     `<short-name>/SUPABASE_DB_PASSWORD` in `.provision-state/secrets.local.json` on your machine.
   - Commit the updated `infra/instances.json` and merge it into `main`.
   When CI finishes, Actions → *migrate-fanout* runs and shows a job for this client. Wait for it
   to go green before the next steps. If you forgot the secret, the job fails with a message
   naming it; add it, then use *Run workflow* on the same page. Other clients are not affected.
6. **Register the site with QuickBooks (once per client).** In the Intuit developer portal, add
   `https://<client site>/api/qbo/callback` as a redirect URI, and set the webhook URL to
   `https://<client site>/api/qbo/webhook`.
7. **Invite the client's owner.** In the client's Supabase dashboard, go to Authentication and
   invite their email. Then, in the SQL editor, give them the owner role:
   `insert into members (user_id, role) select id, 'owner' from auth.users where email = '<email>';`
   Only invited people can sign in.
8. **Connect QuickBooks.** The owner opens the site, signs in with the emailed link, clicks
   *Connect QuickBooks* and approves access. The first sync starts automatically and invoices
   appear within a few minutes.

## Rolling out an update
Merge the change. Every client's website redeploys automatically from the same code. CI runs all
tests, then applies database changes to every client listed in
`infra/instances.json`. A failure for one client does not block the others, and shows in the
Actions tab with the client's name. Each client's job first prints which database changes are
pending, then applies them; the summary page lists every client with its result.

To re-run the database changes by hand (for example after adding a missing secret), open
Actions → *Migrate all instances* → *Run workflow*. Re-running is safe: changes already applied
are skipped.

**Rule for developers:** websites redeploy before the database changes land, and a failed client
may stay on the old database for a while. Every database change must therefore work with both
the old and the new code: add columns and tables first, start using them in a later release, and
remove old ones only after every client has moved (expand, then contract). Rollbacks are a new,
forward migration.

## Checking an instance's security
`pnpm baseline:report` runs four security checks against any client database and prints PASS or
FAIL for each, with the objects at fault. It only reads: it runs in a read-only transaction that
is always rolled back, so it is safe on a live client.

1. In the client's Supabase dashboard → *Connect*, copy the **Session pooler** connection string
   and fill in the database password.
2. Run it, keeping the string out of your shell history (the leading space does that in most
   shells):
   ```bash
    BASELINE_DATABASE_URL='postgresql://…' pnpm baseline:report
   ```
3. Read the result:
   | Check | What a FAIL means |
   |---|---|
   | `rls-enabled` | A table has no row level security, so anyone with the public key can read it |
   | `anon-function-execute` | Visitors who are not signed in can call a database function |
   | `definer-search-path` | A privileged function could be tricked into running someone else's code |
   | `anon-table-writes` | Visitors who are not signed in have write rights on a table (RLS may still block them) |

Exit code 0 means everything passed, 1 means something failed, 2 means it could not connect. New
instances pass automatically: the same checks run in CI on every change. For an existing
instance, a FAIL is a finding to review (S-11), not something to fix on the spot.

## Checking that data is syncing
In the client's Supabase dashboard, open the `sync_runs` table. Each sync adds one row:
- **ok**: finished. `record_count` says how many records changed.
- **failed**: the `error` column says why (for example, QuickBooks was down). Nothing is lost.
  The next sync picks up from where the last good one stopped.
- **running** for more than an hour: the sync was interrupted. The next sync recovers it.
If a client hasn't synced for 30 days, the next sync reloads everything automatically.

Changes the client makes in QuickBooks usually arrive within a minute or two. QuickBooks notifies
the platform, which then fetches the changes. Notifications with a bad signature are refused and
recorded in the audit log as `qbo.webhook.rejected`.

## What gets recorded
Every provisioning step, every sync and every write-back request is written to the client's
audit log, which cannot be edited or deleted.

## Approving a write-back
Changes the platform wants to make in QuickBooks wait as *pending* until an owner approves them.
Nothing is written to QuickBooks without that approval.
