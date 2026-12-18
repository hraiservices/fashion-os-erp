"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { SalesLineItem, QuoteStatus } from "@/lib/sales";
import type { GstType } from "@/lib/gst";
import type { DiscountType } from "@/lib/invoice-totals";
import type { InvoiceDocStatus } from "@/lib/types";

function invalidateAll(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["sales-quotations"] });
  qc.invalidateQueries({ queryKey: ["sales-quotation"] });
  qc.invalidateQueries({ queryKey: ["sales-invoices"] });
  qc.invalidateQueries({ queryKey: ["sales-invoice"] });
  qc.invalidateQueries({ queryKey: ["sales-payments"] });
  qc.invalidateQueries({ queryKey: ["sales-credit-notes"] });
  qc.invalidateQueries({ queryKey: ["products"] });
  qc.invalidateQueries({ queryKey: ["inventory-ledger"] });
  qc.invalidateQueries({ queryKey: ["pos-session"] });
}

// Recording/deleting a payment only ever moves money against invoices already on the books —
// it never touches quotations, credit notes, or stock. invalidateAll's other five keys were
// firing (and refetching, on every active screen that holds them — dashboard widgets, product
// lists, etc.) for every payment regardless, competing for bandwidth with the very refetch the
// user is actually waiting on (the invoice they just paid, right after this mutation resolves)
// and making the save feel much slower than the single lightweight RPC call it actually is.
function invalidatePaymentEffects(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["sales-invoices"] });
  qc.invalidateQueries({ queryKey: ["sales-invoice"] });
  qc.invalidateQueries({ queryKey: ["sales-payments"] });
  qc.invalidateQueries({ queryKey: ["pos-session"] });
}

async function apiPost<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

async function apiDelete<T>(url: string): Promise<T> {
  const res = await fetch(url, { method: "DELETE" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

// ── Quotations (planning documents — no stock impact) ───────────────────────

interface SaveQuotationInput {
  id?: string;
  quoteNumber: string;
  customerMobile: string;
  customerName: string;
  date: string;
  validUntil?: string | null;
  status: QuoteStatus;
  items: SalesLineItem[];
  gstType: GstType;
  taxRate: number;
  notes: string;
  userEmail?: string;
}

/** Previously ran entirely client-side with no permission check — see the API route's comment. */
export function useSaveQuotation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveQuotationInput) => (await apiPost<{ quotation: { id: string } }>("/api/sales/quotations", input)).quotation,
    onSuccess: () => invalidateAll(qc),
  });
}

export function useSetQuotationStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; quoteNumber: string; status: QuoteStatus; userEmail?: string }) =>
      apiPost<{ ok: true }>(`/api/sales/quotations/${id}/status`, { status }),
    onSuccess: () => invalidateAll(qc),
  });
}

// ── Invoices (selling stock happens here) ───────────────────────────────────

export interface SaveInvoiceInput {
  id?: string;
  invoiceNumber: string;
  customerMobile: string;
  customerName: string;
  quoteId?: string | null;
  invoiceDate: string;
  dueDate?: string | null;
  items: SalesLineItem[];
  subject: string;
  shippingCharges: number;
  discountType: DiscountType;
  discountValue: number;
  gstType: GstType;
  taxRate: number;
  docStatus: InvoiceDocStatus;
  terms: string;
  notes: string;
  userEmail?: string;
  /** Targets module: who gets credit for this sale (an employee id). Omit to leave unchanged. */
  salesPersonId?: string | null;
  /** Targets module: the lead this invoice was created from; marks it Won. New invoices only. */
  leadId?: string | null;
  /** Backdated/historical invoices only — skip decrementing current stock. See the route. */
  skipInventoryEffect?: boolean;
  /** POS checkout only — commits the invoice, stock ledger, and these initial payment(s) as
   *  one atomic write (see save_sales_invoice RPC) instead of a separate payment call that
   *  could fail after stock was already deducted. Omit for the normal invoice-form flow. */
  payments?: { amount: number; method: string; date: string; note?: string; posSessionId?: string }[];
  /** POS checkout only — see the API route's idempotencyKey handling. Null/undefined is fine
   *  for every other caller (the normal invoice form never sends one). */
  idempotencyKey?: string | null;
}

/**
 * Create or update a sales invoice via the server API route.
 *
 * H-3: The API route blocks financial edits (item changes) if any payments have
 * been recorded — prevents replace_inventory_ledger from silently crediting
 * stock that was genuinely sold and paid for.
 *
 * C-1: Permission check (manageSales) is now server-enforced, not UI-only.
 *
 * H-8: created_by is resolved from the server session, not the client body.
 */
export function useSaveInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userEmail: _ignored, ...input }: SaveInvoiceInput) => {
      const res = await apiPost<{ ok: true; data: { id: string; invoice_number: string } }>("/api/sales/invoices", input);
      return res.data;
    },
    onSuccess: () => invalidateAll(qc),
  });
}

/** Toggles the lightweight Draft/Sent label — purely a "have I sent this yet" marker, no stock impact. */
/** Previously ran entirely client-side with no permission check — see the API route's comment. */
export function useSetInvoiceDocStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, docStatus }: { id: string; invoiceNumber: string; docStatus: InvoiceDocStatus; userEmail?: string }) =>
      apiPost<{ ok: true }>(`/api/sales/invoices/${id}/doc-status`, { docStatus }),
    onSuccess: () => invalidateAll(qc),
  });
}

/**
 * Delete a sales invoice via the server route.
 *
 * H-3: The API route blocks delete if payments or credit notes exist.
 * C-1: Permission enforced server-side.
 */
export function useDeleteInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string; invoiceNumber: string; userEmail?: string }) =>
      apiDelete<{ ok: true }>(`/api/sales/invoices/${id}`),
    onSuccess: () => invalidateAll(qc),
  });
}

// ── Payments Received ────────────────────────────────────────────────────

interface RecordSalesPaymentInput {
  invoiceId: string;
  customerMobile: string;
  invoiceNumber: string;
  amount: number;
  method: string;
  date: string;
  note: string;
  posSessionId?: string | null;
  userEmail?: string;
  accountId?: string;
  reference?: string;
}

/**
 * Record a sales payment via the server route.
 *
 * H-1: The API route checks the outstanding balance and rejects overpayments.
 * C-1: Permission enforced server-side.
 * H-8: created_by from server session.
 */
export function useRecordSalesPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userEmail: _ignored, ...input }: RecordSalesPaymentInput) =>
      apiPost<{ ok: true }>("/api/sales/payments", input),
    onSuccess: () => invalidatePaymentEffects(qc),
  });
}

/** Deletes a single payment record. Permission enforced server-side. */
export function useDeleteSalesPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string; amount: number; invoiceNumber: string; userEmail?: string }) =>
      apiDelete<{ ok: true }>(`/api/sales/payments/${id}`),
    onSuccess: () => invalidatePaymentEffects(qc),
  });
}

/** Bulk-delete payment records. */
export function useBulkDeleteSalesPayments() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids }: { ids: string[]; userEmail?: string }) => {
      await Promise.all(ids.map((id) => apiDelete(`/api/sales/payments/${id}`)));
    },
    onSuccess: () => invalidatePaymentEffects(qc),
  });
}

// ── Credit Notes (returns — restocks and reduces the amount owed) ───────────

interface RaiseSalesCreditInput {
  invoiceId: string;
  invoiceNumber: string;
  customerMobile: string;
  creditNumber: string;
  date: string;
  items: SalesLineItem[];
  reason: string;
  notes: string;
  userEmail?: string;
  /** "cash" only when handed back at the register instead of as store credit — requires
   *  posSessionId so the register's close-out reconciliation accounts for it. */
  refundMethod?: "store_credit" | "cash";
  posSessionId?: string;
}

/**
 * Raise a sales credit note via the server route.
 *
 * H-2: The API route caps the credit at the invoice total minus prior credits,
 * preventing free-money exploits and phantom stock creation.
 * C-1: Permission enforced server-side.
 */
export function useRaiseSalesCreditNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userEmail: _ignored, ...input }: RaiseSalesCreditInput) =>
      apiPost<{ ok: true; id: string }>("/api/sales/credit-notes", input),
    onSuccess: () => invalidateAll(qc),
  });
}
