/** Presentation helpers for the invoices table. Pure, so they are unit-tested without Next. */

export interface InvoiceRow {
  id: string;
  number: string;
  customer: string;
  date: string;
  dueDate: string;
  total: string;
  balance: string;
  status: "Paid" | "Open" | "Partly paid" | "—";
}

interface QboInvoicePayload {
  DocNumber?: string;
  TxnDate?: string;
  DueDate?: string;
  CustomerRef?: { name?: string };
  TotalAmt?: number;
  Balance?: number;
  CurrencyRef?: { value?: string };
}

const DASH = "—";

function money(amount: number | undefined, currency: string): string {
  if (typeof amount !== "number") return DASH;
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
  }).format(amount);
}

function status(total?: number, balance?: number): InvoiceRow["status"] {
  if (typeof total !== "number" || typeof balance !== "number") return DASH;
  if (balance <= 0) return "Paid";
  return balance >= total ? "Open" : "Partly paid";
}

export function toInvoiceRow(sourceId: string, payload: Record<string, unknown>): InvoiceRow {
  const p = payload as QboInvoicePayload;
  const currency = p.CurrencyRef?.value ?? "CAD";
  return {
    id: sourceId,
    number: p.DocNumber ?? sourceId,
    customer: p.CustomerRef?.name ?? DASH,
    date: p.TxnDate ?? DASH,
    dueDate: p.DueDate ?? DASH,
    total: money(p.TotalAmt, currency),
    balance: money(p.Balance, currency),
    status: status(p.TotalAmt, p.Balance),
  };
}

const STALE_MS = 24 * 60 * 60 * 1000;

function plural(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}

/** "3 hours ago" plus whether it breaches the 24 h freshness alert in docs/architecture.md. */
export function formatLastSync(
  finishedAt: string | null | undefined,
  now: Date = new Date(),
): { label: string; stale: boolean } {
  if (!finishedAt) return { label: "Never synced", stale: true };
  const ms = now.getTime() - new Date(finishedAt).getTime();
  const minutes = Math.floor(ms / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const label =
    minutes < 1
      ? "just now"
      : minutes < 60
        ? plural(minutes, "minute")
        : hours < 24
          ? plural(hours, "hour")
          : plural(days, "day");
  return { label, stale: ms > STALE_MS };
}
