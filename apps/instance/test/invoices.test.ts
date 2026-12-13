import { describe, expect, it } from "vitest";
import { formatLastSync, toInvoiceRow } from "../lib/invoices.js";

describe("toInvoiceRow", () => {
  it("maps a QBO invoice payload to a table row", () => {
    expect(
      toInvoiceRow("1001", {
        Id: "1001",
        DocNumber: "INV-1001",
        TxnDate: "2026-11-30",
        DueDate: "2026-12-30",
        CustomerRef: { value: "5", name: "Maple Ridge Builders" },
        TotalAmt: 12500.5,
        Balance: 2500,
        CurrencyRef: { value: "CAD" },
      }),
    ).toEqual({
      id: "1001",
      number: "INV-1001",
      customer: "Maple Ridge Builders",
      date: "2026-11-30",
      dueDate: "2026-12-30",
      total: "$12,500.50",
      balance: "$2,500.00",
      status: "Partly paid",
    });
  });

  it("tolerates missing fields and labels paid/open invoices", () => {
    expect(toInvoiceRow("7", { TotalAmt: 100, Balance: 0 })).toMatchObject({
      number: "7",
      customer: "—",
      date: "—",
      status: "Paid",
    });
    expect(toInvoiceRow("8", { TotalAmt: 100, Balance: 100 }).status).toBe("Open");
    expect(toInvoiceRow("9", {}).total).toBe("—");
  });
});

describe("formatLastSync", () => {
  const now = new Date("2026-12-12T12:00:00Z");
  it("says when nothing has synced yet", () => {
    expect(formatLastSync(null, now)).toEqual({ label: "Never synced", stale: true });
  });
  it("is relative and flags data older than 24 hours as stale", () => {
    expect(formatLastSync("2026-12-12T11:58:00Z", now)).toEqual({
      label: "2 minutes ago",
      stale: false,
    });
    expect(formatLastSync("2026-12-12T09:00:00Z", now)).toEqual({
      label: "3 hours ago",
      stale: false,
    });
    expect(formatLastSync("2026-12-10T12:00:00Z", now)).toEqual({
      label: "2 days ago",
      stale: true,
    });
    expect(formatLastSync("2026-12-12T11:59:40Z", now)).toEqual({
      label: "just now",
      stale: false,
    });
  });
});
