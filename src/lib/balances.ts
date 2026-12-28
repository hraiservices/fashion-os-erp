// Single source of truth for "is this order/invoice outstanding" and "how much is due."
// Previously this predicate (`o.status !== "payment" && (o.balance || 0) > 0`) was hand-copied
// into ~9 files across CRM, dashboard widgets, and analytics — a classic source of report drift
// if one copy gets a bugfix and the others don't. Every report/widget/statement should import
// from here instead of reimplementing the check.
import type { Order } from "@/lib/types";
import type { SalesInvoiceWithBalance } from "@/hooks/use-sales-invoices";

/** A stitching order owes money whenever its balance is above zero — the stage is irrelevant.
 *  This previously also required `status !== "payment"`, which meant an order sitting in the
 *  terminal "payment" stage while still carrying a balance reported ₹0 owed. That silently hid
 *  real receivables (the customer genuinely still owes it) and broke the
 *  billed = collected + outstanding identity, so the same customer showed a balance on their
 *  order page and ₹0 on Customer Balances. The stage being wrong is a data problem to fix on
 *  the order; it must not make the money disappear from reports. */
export function isOrderOutstanding(order: Pick<Order, "status" | "balance" | "cancelledAt">): boolean {
  // A cancelled order owes nothing — the work was never done and nothing is collectable. Its
  // balance column is left as it was so the record still shows what the order had been worth.
  if (order.cancelledAt) return false;
  return (order.balance || 0) > 0;
}

/** 0 if the order is fully settled, otherwise the balance owed. */
export function getOrderOutstanding(order: Pick<Order, "status" | "balance" | "cancelledAt">): number {
  return isOrderOutstanding(order) ? order.balance || 0 : 0;
}

/** A draft invoice has not been issued to the customer, so it is not a sale and not a
 *  receivable. Combined P&L, GST Summary, AR Aging Details, Collections, the Day Book and the
 *  customer-facing order tracker (see add_customer_order_status_redemption.sql) all already
 *  exclude drafts — the dashboard cards and customer/sales aggregates must use this same test or
 *  the same label shows a different number depending on where you look. */
export function isIssuedInvoice(invoice: { docStatus?: string }): boolean {
  return invoice.docStatus !== "draft";
}

type InvoiceBalanceLike = Pick<SalesInvoiceWithBalance, "balance"> & { docStatus?: string };

/** Sales invoices have no terminal "stage" gate — balance is already fully derived (total - paid - credits).
 *  Drafts owe nothing yet (see isIssuedInvoice). */
export function isInvoiceOutstanding(invoice: InvoiceBalanceLike): boolean {
  return isIssuedInvoice(invoice) && (invoice.balance || 0) > 0;
}

export function getInvoiceOutstanding(invoice: InvoiceBalanceLike): number {
  return isIssuedInvoice(invoice) ? invoice.balance || 0 : 0;
}

/** What an issued invoice was actually billed for: total less credit notes (returns reverse a
 *  sale — Combined P&L already nets them), and 0 for a draft. Net billed = paid + balance, which
 *  the gross `total` is not once a credit note exists. */
export function getInvoiceNetBilled(invoice: { total: number; creditsTotal?: number; docStatus?: string }): number {
  if (!isIssuedInvoice(invoice)) return 0;
  return Math.max(0, (invoice.total || 0) - (invoice.creditsTotal || 0));
}

export function sumOrdersOutstanding(orders: Pick<Order, "status" | "balance" | "cancelledAt">[]): number {
  return orders.reduce((s, o) => s + getOrderOutstanding(o), 0);
}

export function sumInvoicesOutstanding(invoices: InvoiceBalanceLike[]): number {
  return invoices.reduce((s, i) => s + getInvoiceOutstanding(i), 0);
}

export function sumInvoicesNetBilled(invoices: { total: number; creditsTotal?: number; docStatus?: string }[]): number {
  return invoices.reduce((s, i) => s + getInvoiceNetBilled(i), 0);
}
