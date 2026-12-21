"use client";

import { DateText } from "@/components/ui/date-text";
import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UpiPayButton } from "@/components/payments/upi-pay-dialog";
import { Wallet, Undo2, Trash2, Pencil, Send, Download, Copy, Link2, Printer, Sparkles, MoreVertical } from "lucide-react";
import { ReceiptDuotoneIcon } from "@/components/icons/duotone-icons";
import { printThermalReceipt } from "@/lib/thermal-receipt";
import { useSalesInvoice, useSalesInvoices } from "@/hooks/use-sales-invoices";
import { DetailSidebarList } from "@/components/ui/detail-sidebar-list";
import { RecordPrevNext } from "@/components/ui/record-prev-next";
import { useSalesPaymentsForInvoice } from "@/hooks/use-sales-payments";
import { useSalesCreditNotesForInvoice } from "@/hooks/use-sales-credit-notes";
import { useDeleteInvoice, useSetInvoiceDocStatus } from "@/hooks/use-sales-mutations";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useShopSettings } from "@/hooks/use-shop-settings";
import { useCustomerByMobile } from "@/hooks/use-customer";
import { useAppSetting } from "@/hooks/use-app-setting";
import { inr, fmtDate } from "@/lib/format";
import { istDateString } from "@/lib/ist-date";
import { INVOICE_STATUS_LABELS, DOC_STATUS_LABELS, totalPieces } from "@/lib/sales";
import { GST_TYPE_LABELS } from "@/lib/gst";
import { DEFAULT_SALES_WHATSAPP_TEMPLATES, buildSalesWhatsAppUrl, type SalesWhatsAppTemplates } from "@/lib/sales-whatsapp";
import { DEFAULT_INVOICE_TEMPLATES_SETTING, getDefaultTemplate, type InvoiceTemplatesSetting } from "@/lib/invoice-template";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { BalanceDue, PaidAmount } from "@/components/ui/money-text";
import { MobileRecordList, MobileRecordCard, MobileRecordHeader } from "@/components/ui/mobile-record-list";
import { WhatsAppButton } from "@/components/ui/whatsapp-button";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from "@/components/ui/dropdown-menu";
import { RaiseSalesCreditDialog } from "@/components/sales/raise-sales-credit-dialog";
import { BackLink } from "@/components/ui/back-link";
import { SegmentedToggle } from "@/components/ui/segmented-toggle";
import { InvoiceHtmlPreview } from "@/components/sales/invoice-html-preview";
import { CustomerLink } from "@/components/crm/customer-link";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function SalesInvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { data: invoice, isLoading } = useSalesInvoice(id);
  const { data: allInvoices } = useSalesInvoices();
  const { data: payments } = useSalesPaymentsForInvoice(id);
  const { data: credits } = useSalesCreditNotesForInvoice(id);
  const { data: user } = useCurrentUser();
  const { data: shop } = useShopSettings();
  const { data: templates } = useAppSetting<SalesWhatsAppTemplates>("salesWhatsAppTemplates", DEFAULT_SALES_WHATSAPP_TEMPLATES);
  const { data: invoiceTemplates } = useAppSetting<InvoiceTemplatesSetting>("invoiceTemplates", DEFAULT_INVOICE_TEMPLATES_SETTING);
  const { data: customer } = useCustomerByMobile(invoice?.customerMobile || "");
  const deleteInvoice = useDeleteInvoice();
  const setDocStatus = useSetInvoiceDocStatus();

  const template = getDefaultTemplate(invoiceTemplates || DEFAULT_INVOICE_TEMPLATES_SETTING);
  const showLogo = template.showLogo && template.logoDataUrl;
  const showQrCode = template.showQrCode && template.qrCodeDataUrl;
  const showSignature = template.showSignature && template.signatureDataUrl;

  const [creditOpen, setCreditOpen] = useState(false);
  const [pdfView, setPdfView] = useState(false);
  // Delete used to own an AlertDialogTrigger button sitting directly in the sidebar — moved into
  // the "More" menu below, so this is now controlled from a DropdownMenuItem instead.
  const [deleteInvoiceOpen, setDeleteInvoiceOpen] = useState(false);

  const canManageSales = !!user?.perms.manageSales;
  const canManagePayments = !!user?.perms.managePayments;

  // "What's next" nudge — only for the two states with an unambiguous, actionable next step.
  // Draft takes priority over overdue (a draft can't be overdue from the customer's point of
  // view, since it was never sent), everything else (sent & due, sent & not yet due, paid) gets
  // no banner — those don't have one obvious next action, so a persistent nudge would just be noise.
  const isOverdue = invoice ? invoice.balance > 0 && !!invoice.dueDate && invoice.dueDate < istDateString() : false;
  const whatsNext: { message: string } | null = !invoice
    ? null
    : invoice.docStatus === "draft"
      ? { message: "This invoice hasn't been sent yet." }
      : isOverdue
        ? { message: "Payment is overdue." }
        : null;

  async function handleMarkSent() {
    if (!invoice) return;
    try {
      await setDocStatus.mutateAsync({ id: invoice.id, invoiceNumber: invoice.invoiceNumber, docStatus: "sent", userEmail: user?.email });
      toast.success("Marked as sent");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    }
  }

  async function handleDelete() {
    if (!invoice) return;
    try {
      await deleteInvoice.mutateAsync({ id: invoice.id, invoiceNumber: invoice.invoiceNumber, userEmail: user?.email });
      toast.success("Invoice deleted — stock reverted");
      router.push("/sales/invoices");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete invoice");
    }
  }

  async function handleCopyShareLink() {
    if (!invoice) return;
    const url = `${window.location.origin}/invoice/view/${invoice.shareToken}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Share link copied");
    } catch {
      toast.error("Could not copy link");
    }
  }

  function waHref(type: keyof SalesWhatsAppTemplates) {
    if (!invoice) return "#";
    const tpl = templates?.[type] || DEFAULT_SALES_WHATSAPP_TEMPLATES[type];
    return buildSalesWhatsAppUrl(invoice.customerMobile, tpl, {
      name: invoice.customerName,
      invoiceNo: invoice.invoiceNumber,
      total: invoice.total,
      balance: invoice.balance,
      amount: payments?.[0]?.amount,
      dueDate: invoice.dueDate,
      shopName: shop?.name,
      shopPhone: shop?.phone,
      invoiceLink: typeof window !== "undefined" ? `${window.location.origin}/invoice/view/${invoice.shareToken}` : "",
    });
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 w-full lg:col-span-2" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  const sidebarItems = (allInvoices || []).map((inv) => ({
    id: inv.id,
    title: inv.customerName,
    amountLabel: inv.balance > 0 ? `${inr(inv.balance)} due` : "Paid",
    amountTone: inv.balance > 0 ? ("due" as const) : ("plain" as const),
    href: `/sales/invoices/${inv.id}`,
  }));

  if (!invoice) {
    return (
      <div className="flex items-start gap-4 p-4 sm:p-6">
        <DetailSidebarList items={sidebarItems} activeId={id} searchPlaceholder="Search invoices…" emptyLabel="No invoices yet" />
        <div className="min-w-0 flex-1 p-2">
          <EmptyState icon={ReceiptDuotoneIcon} title="Invoice not found" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-4 p-4 sm:p-6">
      <DetailSidebarList items={sidebarItems} activeId={id} searchPlaceholder="Search invoices…" emptyLabel="No invoices yet" />
      <div className="min-w-0 flex-1 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BackLink href="/sales/invoices">Invoices</BackLink>
          <RecordPrevNext items={sidebarItems} activeId={id} />
        </div>
        <div className="w-44 print:hidden">
          <SegmentedToggle
            ariaLabel="Invoice view"
            value={pdfView ? "preview" : "details"}
            onChange={(v) => setPdfView(v === "preview")}
            options={[
              { value: "details", label: "Details" },
              { value: "preview", label: "Preview" },
            ]}
          />
        </div>
      </div>

      {pdfView ? (
        <InvoiceHtmlPreview
          invoice={invoice}
          shopName={shop?.name || ""}
          shopPhone={shop?.phone || ""}
          shopAddress={shop?.address || ""}
          shopGstin={shop?.gstin || ""}
          shopEmail={shop?.email || ""}
          customerGstin={customer?.gstin || ""}
          customerAddress={customer?.address || ""}
          customerEmail={customer?.email || ""}
          template={template}
        />
      ) : (
      <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {showLogo && (
            // eslint-disable-next-line @next/next/no-img-element -- data URL, not an optimizable remote image
            <img src={template.logoDataUrl!} alt="Company logo" className="h-12 w-12 shrink-0 rounded object-contain" />
          )}
          <div>
            <h1 className="flex items-center gap-1 text-2xl font-semibold tracking-tight">
              {invoice.customerName}
              <CustomerLink mobile={invoice.customerMobile} label={invoice.customerName} />
            </h1>
            {invoice.subject && <p className="mt-0.5 text-sm">{invoice.subject}</p>}
            <p className="mt-0.5 text-sm text-muted-foreground">
              {invoice.invoiceNumber} · <DateText>{fmtDate(invoice.invoiceDate)}</DateText>
              {invoice.dueDate && <> · Due <DateText>{fmtDate(invoice.dueDate)}</DateText></>}
            </p>
            {customer?.gstin && <p className="mt-0.5 text-xs text-muted-foreground">Customer GSTIN: {customer.gstin}</p>}
          </div>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <Badge variant="outline">{DOC_STATUS_LABELS[invoice.docStatus]}</Badge>
          <Badge variant={invoice.paymentStatus === "paid" ? "secondary" : "outline"}>{INVOICE_STATUS_LABELS[invoice.paymentStatus]}</Badge>
        </div>
      </div>

      {whatsNext && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-600/30 bg-amber-50 px-4 py-3 text-sm dark:border-amber-500/30 dark:bg-amber-950/30 print:hidden">
          <Sparkles className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="font-medium text-amber-900 dark:text-amber-200">What&apos;s next:</span>
          <span className="text-amber-800 dark:text-amber-300">{whatsNext.message}</span>
          <div className="ml-auto flex flex-wrap gap-2">
            {invoice.docStatus === "draft" && canManageSales && (
              <Button size="sm" variant="outline" className="h-8 border-amber-600/40 bg-white hover:bg-amber-100 dark:bg-transparent" onClick={handleMarkSent} disabled={setDocStatus.isPending}>
                <Send className="size-3.5" /> Mark as sent
              </Button>
            )}
            {isOverdue && canManagePayments && (
              <WhatsAppButton className="h-8" href={waHref("paymentReminder")} label="Send Reminder" tone="reminder" />
            )}
            {isOverdue && canManagePayments && (
              <Button variant="success" size="sm" className="h-8" nativeButton={false} render={<Link href={`/sales/invoices/${invoice.id}/payment`} />}>
                <Wallet className="size-3.5" /> Record Payment
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        {/* Main column: line items, terms, payments, credits, notes */}
        <div className="space-y-4 lg:col-span-2">
          {/* Line items — a bare 5-column table forced horizontal scroll on mobile with no
           *  alternative; the totals below stay a single always-visible table since colSpan
           *  already collapses them to an effective 2 columns (label/amount) that fits a phone
           *  screen fine as-is. */}
          <div className="hidden overflow-x-auto rounded-xl border sm:block">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40">
                <tr>
                  <th className="p-2 text-left font-bold">Product</th>
                  <th className="p-2 text-right font-bold">Qty</th>
                  <th className="p-2 text-right font-bold">Price</th>
                  <th className="p-2 text-right font-bold">Disc %</th>
                  <th className="p-2 text-right font-bold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {invoice.items.map((item, i) => (
                  <tr key={i}>
                    <td className="p-2">
                      {item.productName}
                      {item.description && <p className="whitespace-pre-line text-xs text-muted-foreground">{item.description}</p>}
                    </td>
                    <td className="p-2 text-right tabular-nums">{item.qty}</td>
                    <td className="p-2 text-right tabular-nums">{inr(item.unitPrice)}</td>
                    <td className="p-2 text-right tabular-nums text-muted-foreground">{item.discountPercent > 0 ? `${item.discountPercent}%` : "—"}</td>
                    <td className="p-2 text-right tabular-nums">{inr(item.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <MobileRecordList>
            {invoice.items.map((item, i) => (
              <MobileRecordCard key={i}>
                <MobileRecordHeader title={item.productName} value={inr(item.amount)} showChevron={false} />
                <p className="text-xs text-muted-foreground">
                  Qty {item.qty} × {inr(item.unitPrice)}
                  {item.discountPercent > 0 && ` · ${item.discountPercent}% off`}
                </p>
              </MobileRecordCard>
            ))}
          </MobileRecordList>

          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <tfoot>
                {invoice.discountValue > 0 && (
                  <tr className="border-t bg-muted/30">
                    <td className="p-2 text-muted-foreground" colSpan={4}>
                      Discount ({invoice.discountType === "percent" ? `${invoice.discountValue}%` : "flat"})
                    </td>
                    <td className="p-2 text-right tabular-nums text-muted-foreground">
                      -{inr(invoice.items.reduce((s, i) => s + i.amount, 0) - invoice.taxableAmount + invoice.shippingCharges)}
                    </td>
                  </tr>
                )}
                {invoice.shippingCharges > 0 && (
                  <tr className="bg-muted/30">
                    <td className="p-2 text-muted-foreground" colSpan={4}>
                      Shipping charges
                    </td>
                    <td className="p-2 text-right tabular-nums text-muted-foreground">{inr(invoice.shippingCharges)}</td>
                  </tr>
                )}
                <tr className="border-t bg-muted/30">
                  <td className="p-2 text-muted-foreground" colSpan={4}>
                    Taxable amount
                  </td>
                  <td className="p-2 text-right tabular-nums text-muted-foreground">{inr(invoice.taxableAmount)}</td>
                </tr>
                {invoice.gstType !== "none" && (
                  <>
                    {invoice.gstType === "intra" ? (
                      <>
                        <tr className="bg-muted/30">
                          <td className="p-2 text-muted-foreground" colSpan={4}>
                            CGST
                          </td>
                          <td className="p-2 text-right tabular-nums text-muted-foreground">{inr(invoice.cgst)}</td>
                        </tr>
                        <tr className="bg-muted/30">
                          <td className="p-2 text-muted-foreground" colSpan={4}>
                            SGST
                          </td>
                          <td className="p-2 text-right tabular-nums text-muted-foreground">{inr(invoice.sgst)}</td>
                        </tr>
                      </>
                    ) : (
                      <tr className="bg-muted/30">
                        <td className="p-2 text-muted-foreground" colSpan={4}>
                          IGST
                        </td>
                        <td className="p-2 text-right tabular-nums text-muted-foreground">{inr(invoice.igst)}</td>
                      </tr>
                    )}
                  </>
                )}
                {invoice.roundOff !== 0 && (
                  <tr className="bg-muted/30">
                    <td className="p-2 text-muted-foreground" colSpan={4}>
                      Round off
                    </td>
                    <td className="p-2 text-right tabular-nums text-muted-foreground">
                      {invoice.roundOff > 0 ? "+" : ""}
                      {inr(invoice.roundOff)}
                    </td>
                  </tr>
                )}
                <tr className="border-t bg-muted/30">
                  <td className="p-2 text-muted-foreground" colSpan={4}>
                    Total pieces
                  </td>
                  <td className="p-2 text-right tabular-nums text-muted-foreground">{totalPieces(invoice.items)}</td>
                </tr>
                <tr className="border-t font-medium">
                  <td className="p-2" colSpan={4}>
                    Total ({GST_TYPE_LABELS[invoice.gstType]})
                  </td>
                  <td className="p-2 text-right tabular-nums">{inr(invoice.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {invoice.terms && (
            <div className="rounded-xl border bg-muted/30 p-4 text-sm">
              <p className="mb-1 font-medium">Terms & Conditions</p>
              <p className="whitespace-pre-line text-muted-foreground">{invoice.terms}</p>
            </div>
          )}

          {showQrCode && (
            <div className="flex flex-col items-center gap-1.5 rounded-xl border bg-muted/30 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- data URL, not an optimizable remote image */}
              <img src={template.qrCodeDataUrl!} alt="Scan to pay" className="size-24 object-contain" />
              <p className="text-xs text-muted-foreground">Scan to pay</p>
            </div>
          )}

          {showSignature && (
            <div className="flex justify-end rounded-xl border bg-muted/30 p-4">
              <div className="flex flex-col items-center gap-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- data URL, not an optimizable remote image */}
                <img src={template.signatureDataUrl!} alt="Authorized signature" className="h-10 w-24 object-contain" />
                <p className="min-w-24 border-t pt-1 text-center text-xs text-muted-foreground">Authorized Signatory</p>
              </div>
            </div>
          )}

          {(payments?.length || 0) > 0 && (
            <section className="rounded-xl border bg-card">
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-semibold">Payments ({payments?.length})</h2>
              </div>
              <ul className="divide-y">
                {payments?.map((p) => (
                  <li key={p.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div>
                      <p>{p.method}</p>
                      <p className="text-xs text-muted-foreground">
                        <DateText>{fmtDate(p.date)}</DateText>
                        {p.note && ` · ${p.note}`}
                      </p>
                    </div>
                    <span className="font-medium tabular-nums text-emerald-600 dark:text-emerald-400">{inr(p.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(credits?.length || 0) > 0 && (
            <section className="rounded-xl border bg-card">
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-semibold">Credit notes ({credits?.length})</h2>
              </div>
              <ul className="divide-y">
                {credits?.map((c) => (
                  <li key={c.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div>
                      <p>{c.creditNumber}</p>
                      <p className="text-xs text-muted-foreground">
                        <DateText>{fmtDate(c.date)}</DateText> · {c.reason}
                      </p>
                    </div>
                    <span className="font-medium tabular-nums text-red-600 dark:text-red-400">-{inr(c.total)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {invoice.notes && (
            <div className="rounded-xl border bg-muted/30 p-4 text-sm">
              <p className="mb-1 font-medium">Notes</p>
              {invoice.notes}
            </div>
          )}
        </div>

        {/* Sidebar column: totals + grouped actions */}
        <div className="space-y-4 lg:sticky lg:top-4">
          <div className="rounded-xl border bg-card p-4 sm:p-5">
            <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg bg-border">
              <div className="bg-card p-3 text-center">
                <p className="text-lg font-semibold tabular-nums">{inr(invoice.total)}</p>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Total</p>
              </div>
              <div className="bg-card p-3 text-center">
                <PaidAmount amount={invoice.paidTotal} className="text-lg" />
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Paid</p>
              </div>
              <div className="bg-card p-3 text-center">
                <BalanceDue amount={invoice.balance} paidLabel={inr(invoice.balance)} className="text-lg" />
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Balance</p>
              </div>
            </div>

            {canManagePayments && invoice.balance > 0 && (
              <Button variant="success" className="mt-4 w-full h-12 text-base sm:h-7 sm:text-[0.8rem] print:hidden" nativeButton={false} render={<Link href={`/sales/invoices/${invoice.id}/payment`} />}>
                <Wallet className="size-4" /> Record payment
              </Button>
            )}
            {canManagePayments && invoice.balance > 0 && <UpiPayButton amount={invoice.balance} note={`Invoice ${invoice.invoiceNumber}`} name={invoice.customerName} mobile={invoice.customerMobile} className="mt-2 h-12 w-full text-base sm:h-7 sm:text-[0.8rem] print:hidden" />}

            <div className="mt-4 space-y-1.5 print:hidden">
              <p className="px-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Share &amp; notify</p>
              <WhatsAppButton
                className="w-full justify-start h-12 text-base sm:h-7 sm:text-[0.8rem]"
                href={waHref(invoice.balance > 0 ? "paymentReminder" : "invoiceSent")}
                label={invoice.balance > 0 ? "Payment Reminder" : "Send Invoice"}
                tone={invoice.balance > 0 ? "reminder" : "whatsapp"}
              />
              {(payments?.length || 0) > 0 && <WhatsAppButton className="w-full justify-start h-12 text-base sm:h-7 sm:text-[0.8rem]" href={waHref("paymentReceived")} label="Send Receipt" />}
              <WhatsAppButton className="w-full justify-start h-12 text-base sm:h-7 sm:text-[0.8rem]" href={waHref("sendPdfLink")} label="Send PDF on WhatsApp" />
              <Button variant="outline" className="w-full justify-start h-12 text-base sm:h-7 sm:text-[0.8rem]" onClick={handleCopyShareLink}>
                <Link2 className="size-4" /> Copy share link
              </Button>
            </div>

            {/* Everything else, one menu — this sidebar used to stack Print/Thermal Receipt/
                Download PDF/Mark as sent/Edit/Clone/Raise credit note/Delete as 8 more full-width
                buttons below the ones above, same "wall of buttons" shape as the stitching order
                detail page had. The three document-export actions share a "Print / Export"
                submenu for the same reason Label/A4/Print/Download PDF did there. */}
            <div className="mt-4 border-t pt-4 print:hidden">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button variant="outline" className="w-full justify-start h-12 text-base sm:h-7 sm:text-[0.8rem]" aria-label="More actions">
                      <MoreVertical className="size-4" /> More
                    </Button>
                  }
                />
                <DropdownMenuContent align="start">
                  {canManageSales && invoice.docStatus === "draft" && (
                    <DropdownMenuItem onClick={handleMarkSent} disabled={setDocStatus.isPending}>
                      <Send className="size-4" /> Mark as sent
                    </DropdownMenuItem>
                  )}

                  <DropdownMenuSeparator />

                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <Printer className="size-4" /> Print / Export
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      <DropdownMenuItem onClick={() => window.print()}>
                        <Printer className="size-4" /> Print this page
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() =>
                          printThermalReceipt({
                            shopName: shop?.name || "",
                            shopPhone: shop?.phone || "",
                            logoDataUrl: shop?.logoDataUrl,
                            invoiceNumber: invoice.invoiceNumber,
                            date: invoice.invoiceDate,
                            customerName: invoice.customerName,
                            items: invoice.items,
                            shippingCharges: invoice.shippingCharges,
                            total: invoice.total,
                            paid: invoice.paidTotal,
                            balance: invoice.balance,
                            notes: invoice.notes,
                            paperWidthMm: shop?.receiptPaperWidthMm,
                          })
                        }
                      >
                        <Printer className="size-4" /> Thermal Receipt
                      </DropdownMenuItem>
                      <DropdownMenuItem nativeButton={false} render={<a href={`/api/sales/invoices/${invoice.id}/pdf`} target="_blank" rel="noopener noreferrer" />}>
                        <Download className="size-4" /> Download PDF
                      </DropdownMenuItem>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>

                  {canManageSales && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem nativeButton={false} render={<Link href={`/sales/invoices/${invoice.id}/edit`} />}>
                        <Pencil className="size-4" /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem nativeButton={false} render={<Link href={`/sales/invoices/new?cloneId=${invoice.id}`} />}>
                        <Copy className="size-4" /> Clone
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setCreditOpen(true)}>
                        <Undo2 className="size-4" /> Raise credit note
                      </DropdownMenuItem>
                    </>
                  )}

                  {canManageSales && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={() => setDeleteInvoiceOpen(true)}>
                        <Trash2 className="size-4" /> Delete invoice
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <AlertDialog open={deleteInvoiceOpen} onOpenChange={setDeleteInvoiceOpen}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete {invoice.invoiceNumber}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This reverses the stock this invoice deducted from finished goods, and cannot be undone.
                    {(payments?.length || 0) > 0 && " This invoice has recorded payments — delete those first."}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </div>
      </>
      )}

      {canManageSales && (
        <RaiseSalesCreditDialog open={creditOpen} onOpenChange={setCreditOpen} invoiceId={invoice.id} customerMobile={invoice.customerMobile} invoiceNumber={invoice.invoiceNumber} />
      )}
      </div>
    </div>
  );
}
