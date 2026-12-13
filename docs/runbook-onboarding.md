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
5. **Register the site with QuickBooks (once per client).** In the Intuit developer portal, add
   `https://<client site>/api/qbo/callback` as a redirect URI, and set the webhook URL to
   `https://<client site>/api/qbo/webhook`.
6. **Invite the client's owner.** In the client's Supabase dashboard, go to Authentication and
   invite their email. Then, in the SQL editor, give them the owner role:
   `insert into members (user_id, role) select id, 'owner' from auth.users where email = '<email>';`
   Only invited people can sign in.
7. **Connect QuickBooks.** The owner opens the site, signs in with the emailed link, clicks
   *Connect QuickBooks* and approves access. The first sync starts automatically and invoices
   appear within a few minutes.
8. **Commit** the updated `infra/instances.json` so future database updates reach this client.

## Rolling out an update
Merge the change. Every client's website redeploys automatically from the same code. CI runs all
tests, then applies database changes to every client listed in
`infra/instances.json`. A failure for one client does not block the others, and shows in the
Actions tab with the client's name.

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
