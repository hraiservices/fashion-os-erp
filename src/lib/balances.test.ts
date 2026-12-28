import { describe, expect, it } from "vitest";
import { getInvoiceNetBilled, getInvoiceOutstanding, isInvoiceOutstanding, isIssuedInvoice, sumInvoicesNetBilled, sumInvoicesOutstanding } from "./balances";
import { buildUnifiedSales } from "./unified-sales";
import { buildCustomerLedger, buildCustomerTransactions } from "./customer-ledger";
import type { Order, OrderLight } from "./types";
import type { SalesInvoiceWithBalance } from "@/hooks/use-sales-invoices";

// These tests pin the rule every revenue/receivable figure shares: a draft invoice is not a sale
// and not owed, a credit note reduces what was billed, and a cancelled order is void. Combined
// P&L, GST, AR Aging and the order tracker already follow it — the dashboard cards, Sales report
// and customer ledger must give the same answer for the same data.
const inv = (over: Record<string, unknown> = {}) =>
  ({ id: "i1", invoiceNumber: "INV-1", invoiceDate: "2026-12-01", customerMobile: "9000000001", customerName: "Asha", total: 1000, creditsTotal: 0, paidTotal: 0, balance: 1000, docStatus: "sent", items: [], ...over }) as unknown as SalesInvoiceWithBalance;
const ord = (over: Record<string, unknown> = {}) =>
  ({ id: "A1", inDate: "2026-12-02", mobile: "9000000001", name: "Asha", total: 2000, advance: 500, balance: 1500, status: "stitching", garments: [], cancelledAt: null, loyaltyDiscount: 0, couponDiscount: 0, ...over }) as unknown as Order;

describe("invoice helpers", () => {
  it("treats drafts as not issued, not owed and not billed", () => {
    const draft = inv({ docStatus: "draft" });
    expect(isIssuedInvoice(draft)).toBe(false);
    expect(isInvoiceOutstanding(draft)).toBe(false);
    expect(getInvoiceOutstanding(draft)).toBe(0);
    expect(getInvoiceNetBilled(draft)).toBe(0);
  });
  it("nets credit notes off what was billed, so billed = paid + balance", () => {
    const i = inv({ total: 1000, creditsTotal: 200, paidTotal: 300, balance: 500 });
    expect(getInvoiceNetBilled(i)).toBe(800);
    expect(getInvoiceNetBilled(i)).toBe(i.paidTotal + i.balance);
  });
  it("sums only issued invoices", () => {
    const list = [inv(), inv({ id: "i2", docStatus: "draft", total: 5000, balance: 5000 }), inv({ id: "i3", total: 400, creditsTotal: 100, balance: 300 })];
    expect(sumInvoicesOutstanding(list)).toBe(1300);
    expect(sumInvoicesNetBilled(list)).toBe(1300);
  });
});

describe("unified sales (Sales report / By Customer)", () => {
  it("excludes cancelled orders and draft invoices and reports net billed", () => {
    const rows = buildUnifiedSales(
      [ord(), ord({ id: "A2", cancelledAt: "2026-12-03", total: 9000, balance: 4000 })],
      [inv({ total: 1000, creditsTotal: 200, paidTotal: 300, balance: 500 }), inv({ id: "i2", docStatus: "draft", total: 7000, balance: 7000 })]
    );
    expect(rows.map((r) => r.reference).sort()).toEqual(["A1", "INV-1"]);
    const sum = (k: "billed" | "paid" | "balance") => rows.reduce((s, r) => s + r[k], 0);
    expect(sum("billed")).toBe(2000 + 800);
    // Every row reconciles: billed = paid + balance.
    for (const r of rows) expect(r.billed).toBe(r.paid + r.balance);
  });
});

describe("customer ledger (Customer Balances report)", () => {
  it("ignores cancelled orders and draft invoices for counts, lifetime and dues", () => {
    const rows = buildCustomerLedger(
      [ord(), ord({ id: "A2", cancelledAt: "2026-12-03", total: 9000, balance: 4000 })] as unknown as OrderLight[],
      [inv({ total: 1000, creditsTotal: 200, balance: 800 }), inv({ id: "i2", docStatus: "draft", total: 7000, balance: 7000 })],
      []
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ orderCount: 1, invoiceCount: 1, stitchDue: 1500, salesDue: 800, totalDue: 2300, lifetime: 2000 + 800 });
  });
  it("statement lists only issued invoices and live orders", () => {
    const tx = buildCustomerTransactions([ord(), ord({ id: "A2", cancelledAt: "2026-12-03" })], [inv(), inv({ id: "i2", docStatus: "draft" })]);
    expect(tx.map((t) => t.reference).sort()).toEqual(["A1", "INV-1"]);
  });
});
