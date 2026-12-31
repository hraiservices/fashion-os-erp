"use client";

import { getInvoiceOutstanding } from "@/lib/balances";
import { DateText } from "@/components/ui/date-text";
import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Search, ArrowUpDown, Copy, Upload, Wallet, Send, Trash2, MoreVertical } from "lucide-react";
import { ReceiptDuotoneIcon } from "@/components/icons/duotone-icons";
import { useSalesInvoices, type SalesInvoiceWithBalance } from "@/hooks/use-sales-invoices";
import { useDelayedLoading } from "@/hooks/use-delayed-loading";
import { useSalesQuotations } from "@/hooks/use-sales-quotations";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { useAppSetting } from "@/hooks/use-app-setting";
import { useSetInvoiceDocStatus, useDeleteInvoice } from "@/hooks/use-sales-mutations";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import { useSavedViews } from "@/hooks/use-saved-views";
import { useRowSelection } from "@/hooks/use-row-selection";
import { inr, fmtDate } from "@/lib/format";
import { invoiceDueBadge, avgDaysToGetPaid, computeInvoiceMargin, totalPieces, DOC_STATUS_LABELS, type DueTone } from "@/lib/sales";
import { computeInvoiceTotals } from "@/lib/invoice-totals";
import { DEFAULT_SALES_WHATSAPP_TEMPLATES, buildSalesWhatsAppUrl, type SalesWhatsAppTemplates } from "@/lib/sales-whatsapp";
import { ExportMenu } from "@/components/ui/export-menu";
import { PageHeader } from "@/components/ui/page-header";
import { NewButton } from "@/components/ui/new-button";
import { ListDateBar, useListDateFilter } from "@/components/ui/list-date-filter";
import { Button } from "@/components/ui/button";
import { NewPaymentButton } from "@/components/payments/new-payment-button";
import { Input } from "@/components/ui/input";
import { Skeleton, SkeletonListItem } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { MobileRecordList, MobileRecordHeader, MobileRecordRow } from "@/components/ui/mobile-record-list";
import { BalanceDue } from "@/components/ui/money-text";
import { Checkbox } from "@/components/ui/checkbox";
import { WhatsAppIconButton } from "@/components/ui/whatsapp-button";
import { useWhatsAppPreferenceStore, resolveWhatsAppHref } from "@/lib/whatsapp-launch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ColumnCustomizerMenu } from "@/components/ui/column-customizer";
import { SavedViewsMenu } from "@/components/ui/saved-views-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { cn, PRESS_FEEDBACK } from "@/lib/utils";
import { CustomerLink } from "@/components/crm/customer-link";

const TONE_CLASS: Record<DueTone, string> = {
  overdue: "text-red-600 dark:text-red-400",
  dueToday: "text-amber-700 dark:text-amber-400",
  dueSoon: "text-amber-700 dark:text-amber-400",
  upcoming: "text-muted-foreground",
  paid: "text-emerald-600 dark:text-emerald-400",
  none: "text-muted-foreground",
};

type SortKey = "date" | "customer" | "quote" | "amount" | "pieces" | "margin" | "balance" | "dueDate" | "invoiceNumber" | "doc" | "status";

function sortValue(inv: SalesInvoiceWithBalance, key: SortKey, quoteNumberById: Map<string, string>): number | string {
  switch (key) {
    case "date":
      return new Date(inv.invoiceDate).getTime();
    case "customer":
      return inv.customerName.toLowerCase();
    case "quote":
      return (inv.quoteId ? quoteNumberById.get(inv.quoteId) : "") || "";
    case "amount":
      return inv.total;
    case "pieces":
      return totalPieces(inv.items);
    case "margin":
      return invoiceMargin(inv) ?? -Infinity;
    case "balance":
      return inv.balance;
    case "dueDate":
      return inv.dueDate ? new Date(inv.dueDate).getTime() : 0;
    case "invoiceNumber":
      return inv.invoiceNumber;
    case "doc":
      return DOC_STATUS_LABELS[inv.docStatus];
    case "status":
      return invoiceDueBadge(inv.dueDate, inv.paymentStatus).text;
  }
}

interface InvoiceViewFilters {
  search: string;
  sortKey: SortKey;
  sortAsc: boolean;
}

const COLUMNS = [
  { key: "date", label: "Date" },
  { key: "customer", label: "Customer", required: true },
  { key: "quote", label: "Quote#" },
  { key: "amount", label: "Amount" },
  { key: "pieces", label: "Pieces" },
  { key: "margin", label: "Profit Margin" },
  { key: "balance", label: "Balance" },
  { key: "dueDate", label: "Due Date" },
  { key: "invoiceNumber", label: "Invoice#", required: true },
  { key: "doc", label: "Doc status" },
  { key: "status", label: "Payment status" },
];

function invoiceMargin(inv: SalesInvoiceWithBalance): number | null {
  const { discountAmount } = computeInvoiceTotals(inv.items, inv.shippingCharges, inv.discountType, inv.discountValue, inv.taxRate, inv.gstType);
  return computeInvoiceMargin(inv.items, discountAmount);
}

/** null means cost is unknown for at least one line (a legacy invoice saved before margin was
 *  server-verified) — shown as a muted dash rather than a number that could be mistaken for a
 *  real ₹0 margin. */
function marginText(m: number | null): string {
  return m === null ? "—" : inr(m);
}

export default function SalesInvoicesPage() {
  const { data: invoices, isLoading: invoicesLoading, isError: invoicesError, refetch: refetchInvoices } = useSalesInvoices();
  const dated = useListDateFilter(invoices, (x) => x.invoiceDate, "all");
  const isLoading = useDelayedLoading(invoicesLoading);
  const { data: quotes } = useSalesQuotations();
  const { data: user } = useCurrentUser();
  const { data: shop } = useShopSettings();
  const { data: templates } = useAppSetting<SalesWhatsAppTemplates>("salesWhatsAppTemplates", DEFAULT_SALES_WHATSAPP_TEMPLATES);
  const setDocStatus = useSetInvoiceDocStatus();
  const deleteInvoice = useDeleteInvoice();
  const waPreference = useWhatsAppPreferenceStore();
  const canManage = !!user?.perms.manageSales;
  // Profit margin is restricted to the admin role specifically, not just viewReports (which
  // managers also hold) — a shop-wide requirement, not just this one table.
  const canViewMargin = !!user?.perms.viewFinancialReports;

  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortAsc, setSortAsc] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  // The Profit Margin column toggle itself is hidden from the picker for non-admins, not just its data.
  const columns = canViewMargin ? COLUMNS : COLUMNS.filter((c) => c.key !== "margin");
  const table = useColumnVisibility("sales-invoices", columns);
  const savedViews = useSavedViews<InvoiceViewFilters>("sales-invoices");

  function reminderUrl(inv: SalesInvoiceWithBalance) {
    const tpl = templates?.paymentReminder || DEFAULT_SALES_WHATSAPP_TEMPLATES.paymentReminder;
    return buildSalesWhatsAppUrl(inv.customerMobile, tpl, {
      name: inv.customerName,
      invoiceNo: inv.invoiceNumber,
      total: inv.total,
      balance: inv.balance,
      dueDate: inv.dueDate,
      shopName: shop?.name,
      shopPhone: shop?.phone,
    });
  }

  function sendPdfUrl(inv: SalesInvoiceWithBalance) {
    const tpl = templates?.sendPdfLink || DEFAULT_SALES_WHATSAPP_TEMPLATES.sendPdfLink;
    return buildSalesWhatsAppUrl(inv.customerMobile, tpl, {
      name: inv.customerName,
      invoiceNo: inv.invoiceNumber,
      total: inv.total,
      balance: inv.balance,
      dueDate: inv.dueDate,
      shopName: shop?.name,
      shopPhone: shop?.phone,
      invoiceLink: typeof window !== "undefined" ? `${window.location.origin}/invoice/view/${inv.shareToken}` : "",
    });
  }

  const quoteNumberById = useMemo(() => new Map((quotes || []).map((q) => [q.id, q.quoteNumber])), [quotes]);

  const summary = useMemo(() => {
    const list = invoices || [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const in30 = new Date(today);
    in30.setDate(in30.getDate() + 30);

    let totalOutstanding = 0;
    let dueToday = 0;
    let dueWithin30 = 0;
    let overdue = 0;

    list.forEach((inv) => {
      // Issued invoices only — a draft owes nothing yet, so it isn't "outstanding" (same rule as
      // the dashboard Sales Dues card and every report, via balances.ts).
      const owed = getInvoiceOutstanding(inv);
      if (owed <= 0) return;
      totalOutstanding += owed;
      if (!inv.dueDate) return;
      const due = new Date(inv.dueDate);
      due.setHours(0, 0, 0, 0);
      if (due.getTime() < today.getTime()) overdue += owed;
      else if (due.getTime() === today.getTime()) dueToday += owed;
      else if (due.getTime() <= in30.getTime()) dueWithin30 += owed;
    });

    const avgDaysToPay = avgDaysToGetPaid(list);

    return { totalOutstanding, dueToday, dueWithin30, overdue, avgDaysToPay };
  }, [invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = dated.rows.filter(
      (inv) => !q || inv.invoiceNumber.toLowerCase().includes(q) || inv.customerName.toLowerCase().includes(q) || inv.customerMobile.includes(q)
    );
    list = [...list].sort((a, b) => {
      const av = sortValue(a, sortKey, quoteNumberById);
      const bv = sortValue(b, sortKey, quoteNumberById);
      const diff = typeof av === "string" ? av.localeCompare(bv as string) : (av as number) - (bv as number);
      return sortAsc ? diff : -diff;
    });
    return list;
  }, [dated.rows, search, sortKey, sortAsc, quoteNumberById]);

  const selection = useRowSelection(filtered.map((i) => i.id));
  const selectedInvoices = filtered.filter((i) => selection.selected.has(i.id));

  function sortHead(key: SortKey, label: string, align: "left" | "right" = "left") {
    return (
      <TableHead className={align === "right" ? "text-right" : undefined}>
        <button type="button" onClick={() => toggleSort(key)} className={cn("inline-flex items-center gap-1 hover:text-foreground", align === "right" && "flex-row-reverse")}>
          {label} <ArrowUpDown className={cn("size-3", sortKey === key && "text-foreground")} />
        </button>
      </TableHead>
    );
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortAsc((a) => !a);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  }

  function applyView(filters: InvoiceViewFilters) {
    setSearch(filters.search);
    setSortKey(filters.sortKey);
    setSortAsc(filters.sortAsc);
  }

  async function bulkMarkSent() {
    setBulkBusy(true);
    const drafts = selectedInvoices.filter((i) => i.docStatus === "draft");
    try {
      for (const inv of drafts) {
        await setDocStatus.mutateAsync({ id: inv.id, invoiceNumber: inv.invoiceNumber, docStatus: "sent", userEmail: user?.email });
      }
      toast.success(`Marked ${drafts.length} invoice(s) as sent`);
      selection.clear();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Bulk update failed");
    } finally {
      setBulkBusy(false);
    }
  }

  async function bulkDelete() {
    setBulkBusy(true);
    setBulkDeleteOpen(false);
    let failed = 0;
    for (const inv of selectedInvoices) {
      try {
        await deleteInvoice.mutateAsync({ id: inv.id, invoiceNumber: inv.invoiceNumber, userEmail: user?.email });
      } catch {
        failed++;
      }
    }
    setBulkBusy(false);
    selection.clear();
    if (failed) toast.error(`${selectedInvoices.length - failed} deleted, ${failed} failed`);
    else toast.success(`${selectedInvoices.length} invoice(s) deleted — stock reverted`);
  }

  const bulkExportRows = selectedInvoices.map((inv) => ({
    Invoice: inv.invoiceNumber,
    Date: inv.invoiceDate,
    Customer: inv.customerName,
    Mobile: inv.customerMobile,
    Amount: inv.total,
    Pieces: totalPieces(inv.items),
    Balance: inv.balance,
    DueDate: inv.dueDate || "",
    DocStatus: DOC_STATUS_LABELS[inv.docStatus],
  }));

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Invoices"
        description={`${invoices?.length ?? 0} invoices`}
        actions={
          (canManage || user?.perms.managePayments) && (
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
              {canManage && (
                <>
                  <Button variant="outline" className="w-full sm:w-auto" nativeButton={false} render={<Link href="/sales/invoices/import" />}>
                    <Upload className="size-4" /> Import
                  </Button>
                  <NewButton href="/sales/invoices/new" ariaLabel="New invoice" className="w-full sm:w-auto" />
                </>
              )}
              {user?.perms.managePayments && <NewPaymentButton className="col-span-2 w-full sm:w-auto" />}
            </div>
          )
        }
      />

      <ListDateBar dr={dated.dr} shown={dated.rows.length} total={invoices?.length ?? 0} noun="invoices" />

      {isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Total Outstanding" value={inr(summary.totalOutstanding)} icon={ReceiptDuotoneIcon} tone={summary.totalOutstanding > 0 ? "warning" : "default"} />
          <StatCard label="Due Within 30 Days" value={inr(summary.dueWithin30)} icon={ReceiptDuotoneIcon} />
          <StatCard label="Overdue" value={inr(summary.overdue)} icon={ReceiptDuotoneIcon} tone={summary.overdue > 0 ? "danger" : "default"} />
          <StatCard label="Avg. Days to Get Paid" value={summary.avgDaysToPay != null ? `${summary.avgDaysToPay}d` : "—"} icon={ReceiptDuotoneIcon} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative sm:max-w-xs flex-1 min-w-40">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" enterKeyHint="search" placeholder="Search invoice#, customer, mobile…" className="h-9 pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <SavedViewsMenu
          views={savedViews.views}
          onApply={applyView}
          onSave={savedViews.save}
          onRemove={savedViews.remove}
          currentFilters={{ search, sortKey, sortAsc }}
        />
        <ColumnCustomizerMenu table={table} />
      </div>

      {canManage && selection.count > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
          <span className="text-sm font-medium">{selection.count} selected</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="h-11 px-4 text-base sm:h-7 sm:px-2.5 sm:text-[0.8rem]" onClick={bulkMarkSent} disabled={bulkBusy}>
              <Send className="size-3.5" /> Mark as sent
            </Button>
            <ExportMenu rows={bulkExportRows} filename="invoices_export" disabled={bulkBusy} />
            <Button variant="destructive" size="sm" className="h-11 px-4 text-base sm:h-7 sm:px-2.5 sm:text-[0.8rem]" onClick={() => setBulkDeleteOpen(true)} disabled={bulkBusy}>
              <Trash2 className="size-3.5" /> Delete
            </Button>
            <Button variant="ghost" size="sm" className="h-11 px-4 text-base sm:h-7 sm:px-2.5 sm:text-[0.8rem]" onClick={selection.clear} disabled={bulkBusy}>
              Clear
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonListItem key={i} />
          ))}
        </div>
      ) : invoicesError ? (
        // Distinct from "no invoices yet" on purpose — collapsing a fetch failure into the same
        // empty-state message could read as "customer owes nothing" when the real answer is
        // "we don't know," which matters a lot more here than on most list pages.
        <EmptyState
          icon={ReceiptDuotoneIcon}
          title="Couldn't load invoices"
          description="Something went wrong fetching your invoices — this is not the same as having none."
          action={
            <Button variant="outline" onClick={() => refetchInvoices()}>
              Try again
            </Button>
          }
        />
      ) : !invoices || invoices.length === 0 ? (
        <EmptyState
          icon={ReceiptDuotoneIcon}
          title="No invoices yet"
          description="Creating an invoice is what deducts sold products from your finished-goods inventory."
          action={
            canManage && (
              <NewButton href="/sales/invoices/new" ariaLabel="New invoice" />
            )
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title="No invoices match your search" />
      ) : (
        <div className="hidden overflow-hidden rounded-xl border sm:block">
          <Table>
            <TableHeader>
              <TableRow>
                {canManage && (
                  <TableHead className="w-8">
                    <Checkbox
                      checked={selection.allSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = selection.someSelected;
                      }}
                      onChange={selection.toggleAll}
                      aria-label="Select all invoices"
                    />
                  </TableHead>
                )}
                {table.isVisible("date") && sortHead("date", "Date")}
                {table.isVisible("customer") && sortHead("customer", "Customer")}
                {table.isVisible("quote") && sortHead("quote", "Quote#")}
                {table.isVisible("amount") && sortHead("amount", "Amount", "right")}
                {table.isVisible("pieces") && sortHead("pieces", "Pieces", "right")}
                {table.isVisible("margin") && canViewMargin && sortHead("margin", "Profit Margin", "right")}
                {table.isVisible("balance") && sortHead("balance", "Balance", "right")}
                {table.isVisible("dueDate") && sortHead("dueDate", "Due Date")}
                {table.isVisible("invoiceNumber") && sortHead("invoiceNumber", "Invoice#")}
                {table.isVisible("doc") && sortHead("doc", "Doc")}
                {table.isVisible("status") && sortHead("status", "Status")}
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((inv) => {
                const badge = invoiceDueBadge(inv.dueDate, inv.paymentStatus);
                return (
                  <TableRow key={inv.id} className="cursor-pointer" onClick={() => (window.location.href = `/sales/invoices/${inv.id}`)}>
                    {canManage && (
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Checkbox checked={selection.selected.has(inv.id)} onChange={() => selection.toggle(inv.id)} aria-label={`Select invoice ${inv.invoiceNumber}`} />
                      </TableCell>
                    )}
                    {table.isVisible("date") && <TableCell className="text-muted-foreground"><DateText>{fmtDate(inv.invoiceDate)}</DateText></TableCell>}
                    {table.isVisible("customer") && (
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <p className="font-medium">{inv.customerName}</p>
                          <CustomerLink mobile={inv.customerMobile} label={inv.customerName} />
                        </div>
                        <p className="text-xs text-muted-foreground">{inv.customerMobile}</p>
                      </TableCell>
                    )}
                    {table.isVisible("quote") && <TableCell className="text-muted-foreground">{inv.quoteId ? quoteNumberById.get(inv.quoteId) || "—" : "—"}</TableCell>}
                    {table.isVisible("amount") && <TableCell className="text-right tabular-nums">{inr(inv.total)}</TableCell>}
                    {table.isVisible("pieces") && <TableCell className="text-right tabular-nums">{totalPieces(inv.items)}</TableCell>}
                    {table.isVisible("margin") && canViewMargin && (
                      <TableCell
                        className={cn(
                          "text-right tabular-nums font-medium",
                          invoiceMargin(inv) === null ? "text-muted-foreground" : "text-emerald-600 dark:text-emerald-400"
                        )}
                      >
                        {marginText(invoiceMargin(inv))}
                      </TableCell>
                    )}
                    {table.isVisible("balance") && (
                      <TableCell className="text-right">
                        <BalanceDue amount={inv.balance} paidLabel="" className="block" />
                      </TableCell>
                    )}
                    {table.isVisible("dueDate") && <TableCell className="text-muted-foreground">{inv.dueDate ? fmtDate(inv.dueDate) : "—"}</TableCell>}
                    {table.isVisible("invoiceNumber") && (
                      <TableCell>
                        <Link href={`/sales/invoices/${inv.id}`} className={cn("inline-block font-medium text-primary hover:underline", PRESS_FEEDBACK)} onClick={(e) => e.stopPropagation()}>
                          {inv.invoiceNumber}
                        </Link>
                      </TableCell>
                    )}
                    {table.isVisible("doc") && (
                      <TableCell>
                        <Badge variant="outline">{DOC_STATUS_LABELS[inv.docStatus]}</Badge>
                      </TableCell>
                    )}
                    {table.isVisible("status") && (
                      <TableCell>
                        <span className={cn("text-xs font-medium uppercase tracking-wide", TONE_CLASS[badge.tone])}>{badge.text}</span>
                      </TableCell>
                    )}
                    {canManage && (
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          {inv.balance > 0 && (
                            <Button variant="success" size="icon-sm" className="size-11 sm:size-7" aria-label="Record payment" title="Record payment" nativeButton={false} render={<Link href={`/sales/invoices/${inv.id}/payment`} />}>
                              <Wallet className="size-3.5" />
                            </Button>
                          )}
                          {inv.balance > 0 && <WhatsAppIconButton href={reminderUrl(inv)} label={`WhatsApp reminder to ${inv.customerName}`} tone="reminder" />}
                          <WhatsAppIconButton href={sendPdfUrl(inv)} label={`Send PDF link to ${inv.customerName}`} />
                          <Link
                            href={`/sales/invoices/new?cloneId=${inv.id}`}
                            className="inline-flex items-center gap-1 rounded-md p-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                            title="Clone invoice"
                            aria-label="Clone invoice"
                          >
                            <Copy className="size-3.5" />
                          </Link>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {!isLoading && invoices && invoices.length > 0 && filtered.length > 0 && (
        <MobileRecordList>
          {filtered.map((inv) => {
            const badge = invoiceDueBadge(inv.dueDate, inv.paymentStatus);
            return (
              // Not MobileRecordCard (which wraps everything in one anchor/button) — this row
              // needs a kebab menu alongside the nav link, same as every other list's mobile
              // card got a kebab once it needed per-row actions (see order-card.tsx). The
              // desktop table had Record payment/WhatsApp reminder/Send PDF/Clone per row;
              // the mobile cards had none of those at all until this fix.
              <div key={inv.id} className="space-y-1.5 rounded-xl border bg-card p-3">
                <div className="flex items-start gap-2">
                  <Link href={`/sales/invoices/${inv.id}`} className="min-w-0 flex-1">
                    <MobileRecordHeader title={inv.customerName} subtitle={inv.customerMobile} value={<BalanceDue amount={inv.balance} paidLabel="" />} showChevron={false} />
                  </Link>
                  {/* Sending the invoice is the one action worth a visible tap on mobile too — the
                      rest (record payment, clone) stay in the kebab menu. Mirrors the desktop
                      table's own inline WhatsApp buttons one-for-one. */}
                  {inv.balance > 0 && <WhatsAppIconButton href={reminderUrl(inv)} label={`WhatsApp reminder to ${inv.customerName}`} tone="reminder" />}
                  <WhatsAppIconButton href={sendPdfUrl(inv)} label={`Send PDF link to ${inv.customerName}`} />
                  {canManage && (
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button variant="ghost" size="icon-sm" className="size-9 shrink-0" aria-label={`More actions for ${inv.invoiceNumber}`}>
                            <MoreVertical className="size-4" />
                          </Button>
                        }
                      />
                      <DropdownMenuContent align="end">
                        {inv.balance > 0 && (
                          <DropdownMenuItem
                            className="text-emerald-700 focus:bg-emerald-50 focus:text-emerald-800 dark:text-emerald-400 dark:focus:bg-emerald-950/40 dark:focus:text-emerald-300 [&_svg]:text-emerald-600 dark:[&_svg]:text-emerald-400"
                            nativeButton={false}
                            render={<Link href={`/sales/invoices/${inv.id}/payment`} />}
                          >
                            <Wallet className="size-4" /> Record payment
                          </DropdownMenuItem>
                        )}
                        {inv.balance > 0 && (
                          <DropdownMenuItem
                            nativeButton={false}
                            render={<a href={resolveWhatsAppHref(reminderUrl(inv), waPreference ?? "regular")} target="_blank" rel="noopener noreferrer" />}
                          >
                            <Send className="size-4" /> WhatsApp reminder
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem nativeButton={false} render={<a href={resolveWhatsAppHref(sendPdfUrl(inv), waPreference ?? "regular")} target="_blank" rel="noopener noreferrer" />}>
                          <Send className="size-4" /> Send PDF link
                        </DropdownMenuItem>
                        <DropdownMenuItem nativeButton={false} render={<Link href={`/sales/invoices/new?cloneId=${inv.id}`} />}>
                          <Copy className="size-4" /> Clone invoice
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
                <Link href={`/sales/invoices/${inv.id}`} className="block space-y-1.5">
                  <MobileRecordRow label="Invoice#" value={inv.invoiceNumber} />
                  <MobileRecordRow label="Date" value={fmtDate(inv.invoiceDate)} />
                  <MobileRecordRow label="Quote#" value={inv.quoteId ? quoteNumberById.get(inv.quoteId) || "—" : "—"} />
                  <MobileRecordRow label="Amount" value={inr(inv.total)} />
                  <MobileRecordRow label="Pieces" value={totalPieces(inv.items)} />
                  {canViewMargin && (
                    <MobileRecordRow
                      label="Profit Margin"
                      value={marginText(invoiceMargin(inv))}
                      valueClassName={invoiceMargin(inv) === null ? "text-muted-foreground" : "text-emerald-600 dark:text-emerald-400 font-medium"}
                    />
                  )}
                  <MobileRecordRow label="Due Date" value={inv.dueDate ? fmtDate(inv.dueDate) : "—"} />
                  <MobileRecordRow label="Doc" value={<Badge variant="outline">{DOC_STATUS_LABELS[inv.docStatus]}</Badge>} />
                  <MobileRecordRow
                    label="Status"
                    value={<span className={cn("text-xs font-medium uppercase tracking-wide", TONE_CLASS[badge.tone])}>{badge.text}</span>}
                  />
                </Link>
              </div>
            );
          })}
        </MobileRecordList>
      )}

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selection.count} invoice(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              This reverses the stock each invoice deducted from finished goods, and cannot be undone. Invoices with recorded payments will be skipped — delete those payments first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={bulkDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
