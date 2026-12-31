"use client";

import { DateText } from "@/components/ui/date-text";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ChevronRight, CreditCard, Percent, Search, Wallet } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { BalanceDue } from "@/components/ui/money-text";
import { CustomerSummarySheet } from "@/components/payments/customer-summary-sheet";
import { MobileRecordList, MobileRecordCard, MobileRecordHeader, MobileRecordRow } from "@/components/ui/mobile-record-list";
import { useCustomerProfiles } from "@/hooks/use-customer-profiles";
import { useSalesInvoices } from "@/hooks/use-sales-invoices";
import { usePaymentAccounts } from "@/hooks/use-payment-accounts";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useRecordPayment } from "@/hooks/use-order-mutations";
import { useRecordSalesPayment } from "@/hooks/use-sales-mutations";
import { useCustomerCredit, useIssueCustomerCredit, useRedeemCustomerCredit } from "@/hooks/use-customer-credit";
import { isOrderOutstanding, sumOrdersOutstanding, sumInvoicesOutstanding } from "@/lib/balances";
import { ORDER_PAYMENT_METHODS } from "@/lib/business-rules";
import { istDateString } from "@/lib/ist-date";
import { inr, fmtDate } from "@/lib/format";
import type { Order } from "@/lib/types";
import type { SalesInvoiceWithBalance } from "@/hooks/use-sales-invoices";

// The two ledgers (orders/order_payments, sales invoices/sales_payments) are entirely separate
// tables and RPCs — this form still writes to each via the same single-item mutations
// PaymentModal/InvoicePaymentModal already use one at a time (no new bulk RPC), it just lets one
// visit fill in several rows of either kind at once and submits them in one sequential pass.
// A row's Payment input is always capped at that row's own balance (server-enforced too).
//
// "Amount received" auto-allocates oldest-first across rows (same algorithm the old
// BulkPaymentModal used) the moment it — or the credit applied alongside it — changes; a row can
// still be hand-edited afterward, which just overwrites that one row's allocation until the top
// field changes again and redistributes everything. Anything received beyond the combined rows'
// total due is saved as customer credit (supabase/migrations/add_customer_credit_ledger.sql) —
// a shared balance usable later against either an order or an invoice — rather than silently
// capped away.
//
// Payment Mode is restricted to ORDER_PAYMENT_METHODS (the stricter of the two — invoice
// payments accept any free-text method, order payments are a validated enum) so one selection
// is always valid no matter which kind of rows are in this submission.

type Row =
  | { kind: "order"; id: string; number: string; date: string; total: number; due: number; item: Order }
  | { kind: "invoice"; id: string; number: string; date: string; total: number; due: number; item: SalesInvoiceWithBalance };

function distributeOldestFirst(rows: Row[], pool: number): Record<string, number> {
  const result: Record<string, number> = {};
  let remaining = Math.max(0, pool);
  for (const row of rows) {
    const alloc = Math.round(Math.min(row.due, remaining) * 100) / 100;
    remaining = Math.round((remaining - alloc) * 100) / 100;
    result[row.id] = alloc;
  }
  return result;
}

/** Same oldest-first idea as distributeOldestFirst, but each row's capacity is capped by
 *  capFor(row) instead of its full due — used for discount, which can only fill whatever room
 *  a row's cash/credit allocation didn't already use, not its whole balance. */
function distributeOldestFirstCapped(rows: Row[], pool: number, capFor: (row: Row) => number): Record<string, number> {
  const result: Record<string, number> = {};
  let remaining = Math.max(0, pool);
  for (const row of rows) {
    const cap = Math.max(0, capFor(row));
    const alloc = Math.round(Math.min(cap, remaining) * 100) / 100;
    remaining = Math.round((remaining - alloc) * 100) / 100;
    result[row.id] = alloc;
  }
  return result;
}

export function RecordPaymentForm({ initialMobile }: { initialMobile?: string }) {
  const router = useRouter();
  const { data: user } = useCurrentUser();
  const { profiles } = useCustomerProfiles();
  const { data: allInvoices } = useSalesInvoices();
  const { data: accounts } = usePaymentAccounts();
  const recordOrderPayment = useRecordPayment();
  const recordSalesPayment = useRecordSalesPayment();
  const issueCredit = useIssueCustomerCredit();
  const redeemCredit = useRedeemCustomerCredit();

  const [selectedMobile, setSelectedMobile] = useState<string | null>(initialMobile ?? null);
  const [query, setQuery] = useState("");
  const [date, setDate] = useState(istDateString());
  const [method, setMethod] = useState(ORDER_PAYMENT_METHODS[0]);
  const [accountId, setAccountId] = useState<string>("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [cashAmount, setCashAmount] = useState(0);
  const [creditToApply, setCreditToApply] = useState(0);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [rowPayments, setRowPayments] = useState<Record<string, number>>({});
  const [rowDiscounts, setRowDiscounts] = useState<Record<string, number>>({});
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const saving = progress !== null;

  const { data: availableCredit } = useCustomerCredit(selectedMobile);

  const customerResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles
      .map((c) => ({
        mobile: c.mobile,
        name: c.name,
        orderDue: sumOrdersOutstanding(c.orders),
        invoiceDue: sumInvoicesOutstanding((allInvoices || []).filter((i) => i.customerMobile === c.mobile)),
      }))
      .filter((c) => c.orderDue + c.invoiceDue > 0)
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.mobile.includes(q))
      .sort((a, b) => b.orderDue + b.invoiceDue - (a.orderDue + a.invoiceDue));
  }, [profiles, allInvoices, query]);

  const selectedCustomer = selectedMobile ? profiles.find((c) => c.mobile === selectedMobile) : undefined;

  const rows: Row[] = useMemo(() => {
    if (!selectedMobile || !selectedCustomer) return [];
    const orderRows: Row[] = selectedCustomer.orders.filter(isOrderOutstanding).map((o) => ({
      kind: "order", id: o.id, number: o.id, date: o.inDate, total: o.total, due: o.balance, item: o,
    }));
    const invoiceRows: Row[] = (allInvoices || [])
      .filter((i) => i.customerMobile === selectedMobile && i.balance > 0)
      .map((i) => ({ kind: "invoice", id: i.id, number: i.invoiceNumber, date: i.invoiceDate, total: i.total, due: i.balance, item: i }));
    return [...orderRows, ...invoiceRows].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [selectedMobile, selectedCustomer, allInvoices]);

  const totalDue = rows.reduce((s, r) => s + r.due, 0);
  const pool = cashAmount + creditToApply;
  const appliedToDues = rows.reduce((s, r) => s + Math.min(rowPayments[r.id] || 0, r.due), 0);
  const excess = Math.max(0, Math.round((pool - appliedToDues) * 100) / 100);
  // Discount is a write-off, not cash — it never contributes to "excess" (there's nothing to
  // save as customer credit), and it's only offered against order rows (see Row's comment and
  // the migration's note on why invoices aren't included).
  const appliedDiscount = rows.reduce((s, r) => s + Math.min(rowDiscounts[r.id] || 0, r.due), 0);

  function redistribute(newCash: number, newCredit: number, newDiscount: number) {
    const paymentAlloc = distributeOldestFirst(rows, newCash + newCredit);
    setRowPayments(paymentAlloc);
    const discountableRows = rows.filter((r) => r.kind === "order");
    setRowDiscounts(distributeOldestFirstCapped(discountableRows, newDiscount, (r) => r.due - (paymentAlloc[r.id] || 0)));
  }

  function setCash(v: number) {
    const next = Math.max(0, v);
    setCashAmount(next);
    redistribute(next, creditToApply, discountAmount);
  }

  function setCredit(v: number) {
    const next = Math.max(0, Math.min(v, availableCredit || 0));
    setCreditToApply(next);
    redistribute(cashAmount, next, discountAmount);
  }

  function setDiscountPool(v: number) {
    const next = Math.max(0, v);
    setDiscountAmount(next);
    redistribute(cashAmount, creditToApply, next);
  }

  function setRowAmount(id: string, due: number, value: number) {
    setRowPayments((prev) => ({ ...prev, [id]: Math.max(0, Math.min(value, due)) }));
  }

  function setRowDiscount(id: string, due: number, value: number) {
    setRowDiscounts((prev) => ({ ...prev, [id]: Math.max(0, Math.min(value, due)) }));
  }

  // A row's own "Pay in full" only ever touched rowPayments, never cashAmount — so "Amount
  // received" (and `pool`, which gates the Save button below) stayed at 0 even after fully
  // paying every row this way, and the form looked permanently stuck. This keeps "Amount
  // received" in sync by nudging it the same amount the row's own allocation just moved by.
  function payRowInFull(row: Row) {
    // Pays off whatever this row's due still is after its own applied discount, not the row's
    // full due — otherwise a row with a discount already on it would get over-paid.
    const remaining = Math.max(0, Math.round((row.due - (rowDiscounts[row.id] || 0)) * 100) / 100);
    const prevAlloc = rowPayments[row.id] || 0;
    const delta = Math.round((remaining - prevAlloc) * 100) / 100;
    setRowPayments((prev) => ({ ...prev, [row.id]: remaining }));
    setCashAmount((prev) => Math.max(0, Math.round((prev + delta) * 100) / 100));
  }

  // Top-level shortcut — pays every outstanding row in full in one tap instead of hitting
  // "Pay in full" on each row individually. Tops up only what credit and any applied discount
  // don't already cover.
  function payAllInFull() {
    setCash(Math.max(0, Math.round((totalDue - creditToApply - appliedDiscount) * 100) / 100));
  }

  function clearApplied() {
    setRowPayments({});
    setRowDiscounts({});
  }

  async function save() {
    const toApply = rows.filter((r) => (rowPayments[r.id] || 0) > 0 || (rowDiscounts[r.id] || 0) > 0);
    if (toApply.length === 0 && excess <= 0) {
      toast.error("Enter an amount received, a discount, or a payment amount for at least one row");
      return;
    }

    // Rows are independent writes (each its own order or invoice), so there's no reason to wait
    // for one to land before starting the next — recording them one at a time serialized the
    // whole batch behind each row's own network/DB round trip (18 rows x ~5s = 90+s). Firing them
    // together cuts the wall-clock time to roughly one row's worth, and a failure in one row
    // doesn't block or roll back the others, so there's no "stopped after N" case to handle —
    // every row is attempted and the result says exactly which ones didn't make it.
    setProgress({ done: 0, total: toApply.length });
    let done = 0;
    const results = await Promise.allSettled(
      toApply.map(async (row) => {
        // Clamped together (not independently against row.due) so a hand-edited payment and a
        // hand-edited discount on the same row can never combine to exceed what's actually due.
        const disc = Math.min(rowDiscounts[row.id] || 0, row.due);
        const amt = Math.min(rowPayments[row.id] || 0, Math.max(0, row.due - disc));
        if (row.kind === "order") {
          await recordOrderPayment.mutateAsync({
            orderId: row.item.id, amount: amt, discount: disc, payMethod: method, note, date,
            expectedAdvance: row.item.advance, accountId: accountId || undefined, reference,
          });
        } else {
          await recordSalesPayment.mutateAsync({
            invoiceId: row.item.id, customerMobile: row.item.customerMobile, invoiceNumber: row.item.invoiceNumber,
            amount: amt, method, date, note, userEmail: user?.email, accountId: accountId || undefined, reference,
          });
        }
        done += 1;
        setProgress({ done, total: toApply.length });
      })
    );

    const failed = results.flatMap((r, i) => (r.status === "rejected" ? [{ row: toApply[i], reason: r.reason }] : []));
    const succeeded = toApply.length - failed.length;
    if (failed.length > 0) {
      // Credit (creditToApply/excess) was sized against the full batch's intended allocation, so
      // with some rows unrecorded it would no longer match what actually landed — skip it rather
      // than apply a now-wrong amount, and leave the form in place so the failed rows can be retried.
      toast.error(
        `${succeeded} of ${toApply.length} payments recorded. Failed: ${failed.map((f) => `${f.row.number} (${f.reason instanceof Error ? f.reason.message : "Payment failed"})`).join(", ")}.` +
          (succeeded > 0 ? " Credit wasn't applied — retry the failed rows, then submit again." : ""),
        { duration: 12000 }
      );
      setProgress(null);
      return;
    }

    try {
      if (creditToApply > 0 && selectedMobile) {
        await redeemCredit.mutateAsync({ mobile: selectedMobile, amount: creditToApply, note: `Applied to payment on ${date}` });
      }
      if (excess > 0 && selectedMobile) {
        await issueCredit.mutateAsync({ mobile: selectedMobile, amount: excess, note: `Excess from payment on ${date}` });
      }
    } catch (e) {
      toast.error(`Payment recorded, but the credit ledger update failed: ${e instanceof Error ? e.message : "Unknown error"}. Please correct it manually.`);
      setProgress(null);
      router.push(selectedMobile ? `/crm/${selectedMobile}` : "/dashboard");
      return;
    }

    const parts = [toApply.length > 0 ? `${toApply.length} row${toApply.length === 1 ? "" : "s"}` : null, excess > 0 ? `${inr(excess)} saved as credit` : null].filter(Boolean);
    toast.success(`Payment recorded — ${parts.join(", ")}`);
    setProgress(null);
    router.push(selectedMobile ? `/crm/${selectedMobile}` : "/dashboard");
  }

  if (!selectedMobile) {
    return (
      <div className="space-y-4">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input autoFocus placeholder="Search by name or mobile…" className="h-10 pl-8" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {customerResults.length === 0 ? (
          <EmptyState icon={CreditCard} title={query ? `No results for "${query}"` : "All payments collected"} description={query ? undefined : "No customer has an outstanding balance."} />
        ) : (
          <ul className="divide-y overflow-hidden rounded-xl border">
            {customerResults.map((c) => (
              <li key={c.mobile}>
                <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50" onClick={() => setSelectedMobile(c.mobile)}>
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {c.name.trim().charAt(0).toUpperCase() || "?"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{c.mobile}</p>
                  </div>
                  <BalanceDue amount={c.orderDue + c.invoiceDue} paidLabel={inr(c.orderDue + c.invoiceDue)} className="shrink-0 text-sm font-semibold" />
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {!initialMobile && (
        <button type="button" onClick={() => setSelectedMobile(null)} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" /> Change customer
        </button>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <button type="button" onClick={() => setSummaryOpen(true)} className="block text-left transition-opacity hover:opacity-70">
          <p className="text-lg font-semibold underline decoration-muted-foreground/40 underline-offset-4">{selectedCustomer?.name || selectedMobile}</p>
          <p className="text-sm text-muted-foreground">{selectedMobile}</p>
        </button>
        {totalDue > 0 && (
          <p className="text-right">
            <span className="block text-xs text-muted-foreground">Total payable</span>
            <BalanceDue amount={totalDue} paidLabel={inr(totalDue)} className="text-lg font-semibold" />
          </p>
        )}
      </div>
      <CustomerSummarySheet mobile={selectedMobile} open={summaryOpen} onOpenChange={setSummaryOpen} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Amount received</Label>
            {totalDue > 0 && (
              <button type="button" onClick={payAllInFull} className="text-xs text-primary hover:underline">
                Pay in full
              </button>
            )}
          </div>
          <NumberInput min={0} value={cashAmount} onChange={setCash} className="h-10" />
        </div>
        <div className="space-y-2">
          <Label>Payment date</Label>
          <DatePicker value={date} onChange={setDate} />
        </div>
        <div className="space-y-2">
          <Label>Payment mode</Label>
          <Select value={method} onValueChange={(v) => v && setMethod(v)}>
            <SelectTrigger className="h-10 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ORDER_PAYMENT_METHODS.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Deposit to</Label>
          <Select value={accountId} onValueChange={(v) => v && setAccountId(v)}>
            <SelectTrigger className="h-10 w-full">
              <SelectValue placeholder="Select an account" />
            </SelectTrigger>
            <SelectContent>
              {(accounts || []).map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {!!availableCredit && availableCredit > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-emerald-500/5 p-3">
          <p className="flex items-center gap-1.5 text-sm">
            <Wallet className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="text-muted-foreground">Available credit:</span> <span className="font-semibold tabular-nums">{inr(availableCredit)}</span>
          </p>
          <div className="ml-auto flex items-center gap-2">
            <Label className="text-xs whitespace-nowrap text-muted-foreground">Apply</Label>
            <NumberInput min={0} max={availableCredit} value={creditToApply} onChange={setCredit} className="h-9 w-28" />
            <button type="button" onClick={() => setCredit(availableCredit)} className="text-xs text-primary hover:underline">
              Apply all
            </button>
          </div>
        </div>
      )}

      {rows.some((r) => r.kind === "order") && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-amber-500/5 p-3">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <Percent className="size-3.5 text-amber-600 dark:text-amber-400" /> Discount
            </p>
            <p className="text-xs text-muted-foreground">A write-off applied against stitching orders — not cash received, settles balance the same way. Invoices aren&apos;t eligible.</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <NumberInput min={0} value={discountAmount} onChange={setDiscountPool} className="h-9 w-28" />
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Reference # (optional)</Label>
          <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Cheque / UPI ref no." />
        </div>
        <div className="space-y-2">
          <Label>Note (optional)</Label>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={1} />
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-sm font-semibold">Unpaid orders &amp; invoices</p>
          <div className="flex items-center gap-3">
            <button type="button" onClick={clearApplied} className="text-xs text-muted-foreground hover:text-foreground">
              Clear applied amount
            </button>
            <Button variant="success" size="sm" onClick={save} disabled={saving || (pool <= 0 && appliedDiscount <= 0)}>
              {saving ? `Saving ${progress!.done}/${progress!.total}…` : "Record payment"}
            </Button>
          </div>
        </div>
        {rows.length === 0 ? (
          <p className="rounded-lg border bg-muted/20 px-3 py-4 text-center text-sm text-muted-foreground">Nothing outstanding for this customer.</p>
        ) : (
          <>
            <div className="hidden overflow-x-auto rounded-xl border sm:block">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/40 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Number</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-3 py-2 text-right">Due</th>
                    <th className="px-3 py-2 text-right">Payment</th>
                    <th className="px-3 py-2 text-right">Discount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={`${r.kind}-${r.id}`}>
                      <td className="px-3 py-2 align-top whitespace-nowrap text-muted-foreground"><DateText>{fmtDate(r.date)}</DateText></td>
                      <td className="px-3 py-2 align-top font-medium">
                        {r.number} <span className="ml-1 text-xs font-normal text-muted-foreground">{r.kind === "order" ? "Order" : "Invoice"}</span>
                      </td>
                      <td className="px-3 py-2 align-top text-right tabular-nums">{inr(r.total)}</td>
                      <td className="px-3 py-2 align-top text-right tabular-nums">{inr(r.due)}</td>
                      <td className="px-3 py-2 align-top">
                        <div className="ml-auto flex max-w-40 flex-col items-end gap-0.5">
                          <NumberInput min={0} max={r.due} value={rowPayments[r.id] || 0} onChange={(v) => setRowAmount(r.id, r.due, v)} className="h-9 w-32" />
                          <button type="button" onClick={() => payRowInFull(r)} className="text-[11px] text-primary hover:underline">
                            Pay in full
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2 align-top">
                        {r.kind === "order" ? (
                          <NumberInput min={0} max={r.due} value={rowDiscounts[r.id] || 0} onChange={(v) => setRowDiscount(r.id, r.due, v)} className="ml-auto h-9 w-28" />
                        ) : (
                          <span className="block text-right text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <MobileRecordList>
              {rows.map((r) => (
                <MobileRecordCard key={`${r.kind}-${r.id}`}>
                  <MobileRecordHeader
                    title={r.number}
                    subtitle={`${r.kind === "order" ? "Order" : "Invoice"} · ${fmtDate(r.date)}`}
                    value={inr(r.due)}
                    showChevron={false}
                  />
                  <MobileRecordRow label="Total" value={inr(r.total)} />
                  <div className="flex items-center justify-between gap-2 border-t pt-1.5">
                    <span className="text-xs text-muted-foreground">Payment</span>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => payRowInFull(r)} className="text-[11px] text-primary hover:underline">
                        Pay in full
                      </button>
                      <NumberInput min={0} max={r.due} value={rowPayments[r.id] || 0} onChange={(v) => setRowAmount(r.id, r.due, v)} className="h-9 w-28" />
                    </div>
                  </div>
                  {r.kind === "order" && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs text-muted-foreground">Discount</span>
                      <NumberInput min={0} max={r.due} value={rowDiscounts[r.id] || 0} onChange={(v) => setRowDiscount(r.id, r.due, v)} className="h-9 w-28" />
                    </div>
                  )}
                </MobileRecordCard>
              ))}
            </MobileRecordList>
          </>
        )}
      </div>

      <div className="ml-auto max-w-xs space-y-1 rounded-lg border bg-muted/20 p-3 text-sm">
        <p className="flex items-center justify-between">
          <span className="text-muted-foreground">Total due</span>
          <span className="font-medium tabular-nums">{inr(totalDue)}</span>
        </p>
        <p className="flex items-center justify-between">
          <span className="text-muted-foreground">Applied to dues</span>
          <span className="font-semibold tabular-nums">{inr(appliedToDues)}</span>
        </p>
        {appliedDiscount > 0 && (
          <p className="flex items-center justify-between text-amber-600 dark:text-amber-400">
            <span>Discount applied</span>
            <span className="font-semibold tabular-nums">{inr(appliedDiscount)}</span>
          </p>
        )}
        {excess > 0 && (
          <p className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span>Saved as credit</span>
            <span className="font-semibold tabular-nums">{inr(excess)}</span>
          </p>
        )}
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()} disabled={saving}>
          Cancel
        </Button>
        <Button variant="success" onClick={save} disabled={saving || (pool <= 0 && appliedDiscount <= 0)}>
          {saving ? `Saving ${progress!.done}/${progress!.total}…` : "Record payment"}
        </Button>
      </div>
    </div>
  );
}
