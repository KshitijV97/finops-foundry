# ADR-0010: Coalesce webhook-triggered syncs in process, not in a database queue

- Status: accepted
- Date: 2026-12-12

## Context
Intuit expects a webhook answer within 3 s and often sends bursts, such as one notification per
saved entity. A CDC pull takes longer than 3 s. Two pulls for the same realm at once would race
on the cursor and repeat work. One instance serves one client and one realm (ADR-0002).

## Considered options
1. **In-process `SyncCoalescer`**: one run per realm at a time, with requests during a run
   merged into one follow-up. The host keeps the run alive with `waitUntil`.
   - Pros: no new infrastructure, under 80 lines, fully unit-testable, and a burst costs at most 2 pulls.
   - Cons: state lives in one process. Two serverless instances can still overlap.
2. **Durable queue in Postgres** (a `sync_requests` table or `pgmq`, drained by a worker or
   Supabase cron).
   - Pros: survives restarts and serialises across instances.
   - Cons: needs a migration, a worker and a schedule, and adds latency (cron runs at most once a minute).
3. **Run the pull inside the request.**
   - Cons: breaks the 3 s limit, and Intuit retries, which makes bursts worse.

## Decision
Option 1. Overlap across processes is rare at our volume and is safe because the cursor only
advances after the records are stored (ADR-0009), so the only cost is a repeated pull.

## Consequences
- Webhook-triggered syncs depend on the host honouring `waitUntil`. A dropped run is caught by
  the scheduled sync (Supabase cron, later) and the stale-sync alert.
- Revisit and choose option 2 if `sync_runs` shows frequent overlapping runs for one connector,
  or if scheduling (S-later) adds a worker anyway.
