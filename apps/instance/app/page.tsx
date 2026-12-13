import { redirect } from "next/navigation";
import { formatLastSync, toInvoiceRow } from "../lib/invoices.js";
import { isOwner, userClient } from "../lib/server/supabase.js";

export const dynamic = "force-dynamic";

type Search = Promise<Record<string, string | string[] | undefined>>;

const QBO_MESSAGES: Record<string, { tone: "ok" | "warn"; text: string }> = {
  connected: { tone: "ok", text: "QuickBooks is connected. The first sync is running now." },
  denied: { tone: "warn", text: "QuickBooks access was not granted, so nothing was connected." },
  error: { tone: "warn", text: "Connecting QuickBooks failed. Please try again." },
  forbidden: { tone: "warn", text: "Only an owner can connect QuickBooks." },
};

/**
 * Instance home: the client's synced QuickBooks invoices and when data last synced.
 * Reads run as the signed-in user, so RLS decides what is visible.
 */
export default async function Home({ searchParams }: { searchParams: Search }) {
  const supabase = await userClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const [invoices, lastRun, owner] = await Promise.all([
    supabase
      .from("staged_records")
      .select("source_id, payload")
      .eq("connector", "quickbooks-online")
      .eq("entity", "Invoice")
      .eq("deleted", false)
      .order("updated_at", { ascending: false })
      .limit(100),
    supabase
      .from("sync_runs")
      .select("finished_at")
      .eq("status", "ok")
      .order("finished_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    isOwner(supabase),
  ]);

  const rows = (invoices.data ?? []).map((r) =>
    toInvoiceRow(r.source_id as string, r.payload as Record<string, unknown>),
  );
  const sync = formatLastSync((lastRun.data?.finished_at as string | undefined) ?? null);
  const qbo = (await searchParams).qbo;
  const message = typeof qbo === "string" ? QBO_MESSAGES[qbo] : undefined;

  return (
    <main>
      <div className="row">
        <div>
          <h1>Invoices</h1>
          <p className="muted">
            Last synced: <strong>{sync.label}</strong> · Signed in as {auth.user.email}
          </p>
        </div>
        <div className="row">
          {owner ? (
            <a className="button" href="/api/qbo/connect">
              Connect QuickBooks
            </a>
          ) : null}
          <form action="/auth/signout" method="post">
            <button className="button secondary" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </div>

      {message ? <output className={`notice ${message.tone}`}>{message.text}</output> : null}
      {sync.stale ? (
        <output className="notice warn">
          Data hasn't synced in the last 24 hours.{" "}
          {owner
            ? "Reconnect QuickBooks if this continues."
            : "Ask an owner to reconnect QuickBooks."}
        </output>
      ) : null}
      {invoices.error ? (
        <p className="notice warn" role="alert">
          Invoices could not be loaded right now.
        </p>
      ) : null}

      <div className="card table-wrap">
        {rows.length === 0 ? (
          <p className="muted">No invoices yet. They appear here after the first sync.</p>
        ) : (
          <table>
            <caption className="muted" style={{ textAlign: "left", paddingBottom: 8 }}>
              Latest {rows.length} invoices from QuickBooks
            </caption>
            <thead>
              <tr>
                <th scope="col">Number</th>
                <th scope="col">Customer</th>
                <th scope="col">Date</th>
                <th scope="col">Due</th>
                <th scope="col" className="num">
                  Total
                </th>
                <th scope="col" className="num">
                  Balance
                </th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.number}</td>
                  <td>{r.customer}</td>
                  <td>{r.date}</td>
                  <td>{r.dueDate}</td>
                  <td className="num">{r.total}</td>
                  <td className="num">{r.balance}</td>
                  <td>{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
