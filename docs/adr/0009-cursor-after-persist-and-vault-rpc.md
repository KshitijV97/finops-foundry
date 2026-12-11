# ADR-0009: Advance the sync cursor only after persisting, and reach Vault through RPCs

- Status: accepted
- Date: 2026-12-11

## Context
S-04 stores connector output in Supabase. Two choices shape correctness and security. First,
when to store the next cursor. Second, how server code reads and writes the QBO OAuth tokens
in Vault. Vault's `vault` schema is not exposed through PostgREST.

## Considered options
1. **Cursor timing.**
   a. Store `next_cursor` in the same step that closes the run as `ok`, after the upsert.
   b. Store it as soon as the connector returns.
   - (a) never skips data. A crash makes the next run re-pull a window, and upserts make that
     harmless. Its cost is some repeated work after a failure.
   - (b) is simpler, but a failed write after that point loses changes for good.
2. **Vault access.**
   a. Two `security definer` RPCs (`vault_secret_get` and `vault_secret_set`) that only
      `service_role` may execute.
   b. Expose the `vault` schema through PostgREST.
   c. Keep tokens in an encrypted column in a public table.
   - (a) keeps the exposed surface to two functions. Validation and auditing sit in SQL, and
     pgTAP can test the permissions.
   - (b) exposes every secret to any service-role caller with no audit trail.
   - (c) means building our own key management and goes against the architecture rule
     "never in tables".

## Decision
1a and 2a. A separate `next_cursor` column keeps `cursor_since` meaning "where this run started".

## Consequences
- Failed runs are safe to retry. Upserts must stay idempotent.
- Every token write is audited by the database itself, even if application code forgets.
- Any new secret goes through the same two RPCs. Names are limited to `[a-z0-9_]{1,64}`.
- We must not grant these functions to `anon` or `authenticated`. A pgTAP test enforces that.
