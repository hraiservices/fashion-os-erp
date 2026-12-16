"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileText, Package2, Tag, Receipt } from "lucide-react";
import { useProducts } from "@/hooks/use-products";
import { useSalesQuotation } from "@/hooks/use-sales-quotations";
import { useSalesInvoice } from "@/hooks/use-sales-invoices";
import { useOrder } from "@/hooks/use-order";
import { useCustomerByMobile } from "@/hooks/use-customer";
import { useCustomers } from "@/hooks/use-customers";
import { useSaveInvoice } from "@/hooks/use-sales-mutations";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useTargetsMeta } from "@/hooks/use-targets";
import { useAppSetting } from "@/hooks/use-app-setting";
import { genInvoiceNumber, computeInvoiceMargin, totalPieces } from "@/lib/sales";
import { useHydrated } from "@/hooks/use-hydrated";
import { GST_TYPE_LABELS, type GstType } from "@/lib/gst";
import { computeInvoiceTotals, type DiscountType } from "@/lib/invoice-totals";
import { PAYMENT_TERMS, PAYMENT_TERM_LABELS, dueDateFromTerm, type PaymentTerm } from "@/lib/payment-terms";
import { DEFAULT_INVOICE_TERMS } from "@/lib/invoice-settings";
import { inr } from "@/lib/format";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CustomerPicker } from "@/components/sales/customer-picker";
import { CustomerQuickPeek } from "@/components/crm/customer-quick-peek";
import { QuickPeekButton } from "@/components/ui/quick-peek-button";
import { SearchSelect } from "@/components/ui/search-select";
import { DatePicker } from "@/components/ui/date-picker";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { ProductLineItemsEditor, salesLinesToItems, blankSalesLine, blankCustomLine, type EditableSalesLine } from "@/components/sales/product-line-items-editor";
import { FormActionBar } from "@/components/ui/form-action-bar";
import { isNativePlatform } from "@/lib/capacitor";
import { usePriceListItemsMap } from "@/hooks/use-price-lists";
import { useSyncFromSource } from "@/hooks/use-synced-state";
import { DEFAULT_DOCUMENT_NUMBERING, type DocumentNumberingSettings } from "@/lib/document-numbering";
import type { Customer, SalesInvoice, InvoiceDocStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { istDateString } from "@/lib/ist-date";
import { BackLink } from "@/components/ui/back-link";
import { customerBalanceTrailing, useCustomerBalances } from "@/hooks/use-customer-balances";

const gstTypeLabel = (v: unknown) => GST_TYPE_LABELS[v as GstType] ?? "";
const paymentTermLabel = (v: unknown) => PAYMENT_TERM_LABELS[v as PaymentTerm] ?? "";

function blankIfZero(n: number | null | undefined): string {
  return n ? String(n) : "";
}

function placeholderCustomer(name: string, mobile: string, paymentTerms = "due_on_receipt"): Customer {
  return { id: "", name, mobile, email: "", dob: "", anniversary: "", address: "", measurements: {}, notes: "", createdAt: "", loyaltyPoints: 0, totalEarned: 0, loyaltyHistory: [], paymentTerms, priceListId: null, tags: [], gstin: "", whatsappOptOut: false, shareToken: "", measurementProfiles: [] };
}

function SectionHeading({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="flex items-center gap-2 border-b pb-2 mb-4">
      <div className="flex size-6 items-center justify-center rounded-md bg-primary/10">
        <Icon className="size-3.5 text-primary" />
      </div>
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
    </div>
  );
}

/** One labelled header row: label on the left and field on the right from `sm`, stacked on phones. */
function HeaderRow({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-center sm:gap-4">
      <Label className={cn("text-sm font-medium", required ? "text-red-600 dark:text-red-400" : "text-foreground/80")}>
        {label}
        {required && <span className="ml-0.5">*</span>}
      </Label>
      <div className="min-w-0 sm:max-w-lg">{children}</div>
    </div>
  );
}

function FieldGroup({ label, required, children, hint }: { label: string; required?: boolean; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-bold text-foreground/80">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
      </Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function InvoiceForm({ prefillQuoteId, prefillCloneId, prefillMobile, prefillLeadId, prefillOrderId, existing }: { prefillQuoteId?: string; prefillCloneId?: string; prefillMobile?: string; prefillLeadId?: string; prefillOrderId?: string; existing?: SalesInvoice }) {
  const router = useRouter();
  const { data: user } = useCurrentUser();
  const { data: products } = useProducts();
  const { data: customers } = useCustomers();
  const customerBalances = useCustomerBalances();
  const { data: prefillQuote } = useSalesQuotation(prefillQuoteId || "");
  const { data: prefillClone } = useSalesInvoice(prefillCloneId || "");
  const { data: prefillCustomer } = useCustomerByMobile(prefillMobile || "");
  const { data: prefillOrder } = useOrder(prefillOrderId || "");
  const { data: defaultTerms } = useAppSetting<string>("invoiceTerms", DEFAULT_INVOICE_TERMS);
  const { data: numbering } = useAppSetting<DocumentNumberingSettings>("documentNumbering", DEFAULT_DOCUMENT_NUMBERING);
  const saveInvoice = useSaveInvoice();
  const isEdit = !!existing;
  // "Sales person" only shows when the Targets module is licensed and usable (its meta call is refused otherwise).
  // Lite = just the staff list (not products and rates), and one attempt: a refusal only means "no Targets access".
  const targetsMeta = useTargetsMeta({ lite: true, quiet: true }).data;
  const [salesPersonPick, setSalesPersonPick] = useState<string | null | undefined>(undefined);
  const salesPerson = salesPersonPick !== undefined ? salesPersonPick : existing ? existing.salesPersonId : user?.employeeId ?? null;

  // Sequential numbering (Settings > Document Numbering) is assigned server-side, atomically, at
  // save time -- this client-generated value is only ever a placeholder for the (required,
  // non-empty) form payload when it's disabled, or a fallback if settings haven't loaded yet.
  // It's deliberately never shown to the user as if it were real once custom numbering is on.
  // Generated after hydration, never during render: genInvoiceNumber() is random, so the server
  // and the browser produced different numbers for the same form and React discarded the
  // server's HTML for the whole page. The number is display-only here — the route re-checks it
  // (and overrides it entirely when sequential numbering is on) before it is saved.
  const hydrated = useHydrated();
  const [generated] = useState(genInvoiceNumber);
  const invoiceNumber = existing?.invoiceNumber || generated;
  // Blank for the one render that has to match the server's; the real number is a tick behind.
  const shownNumber = hydrated ? invoiceNumber : "";
  const customNumberingOn = !isEdit && numbering?.invoice.enabled;
  const [customer, setCustomer] = useState<Customer | null>(existing ? placeholderCustomer(existing.customerName, existing.customerMobile) : null);
  const priceOverrides = usePriceListItemsMap(customer?.priceListId);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [peekOpen, setPeekOpen] = useState(false);
  // What was typed in the customer search box when "Add new customer" was chosen — pre-fills the add form.
  const [newCustomerName, setNewCustomerName] = useState("");
  const [subject, setSubject] = useState(existing?.subject || "");
  const [invoiceDate, setInvoiceDate] = useState(existing?.invoiceDate || istDateString());
  const [paymentTerm, setPaymentTerm] = useState<PaymentTerm>("due_on_receipt");
  const [dueDate, setDueDate] = useState(existing?.dueDate || "");
  const [lines, setLines] = useState<EditableSalesLine[]>(
    existing
      ? existing.items.map((item, i) => ({
          key: `existing-${i}`,
          productId: item.productId,
          description: item.description || "",
          qty: String(item.qty),
          unitPrice: String(item.unitPrice),
          discountType: item.discountType || "percent",
          discountPercent: String(item.discountPercent || 0),
          discountFlat: String(item.discountFlat || 0),
          // Preserve "unknown" as an empty string (not "0") — collapsing it would misrepresent
        // a legacy line (saved before cost was server-verified) as a genuinely free product.
        costPrice: item.costPrice !== undefined ? String(item.costPrice) : "",
        }))
      : [blankSalesLine()]
  );
  const [gstType, setGstType] = useState<GstType>(existing?.gstType || "none");
  const [taxRate, setTaxRate] = useState(String(existing?.taxRate ?? 5));
  const [shippingCharges, setShippingCharges] = useState(blankIfZero(existing?.shippingCharges));
  const [discountType, setDiscountType] = useState<DiscountType>(existing?.discountType || "flat");
  const [discountValue, setDiscountValue] = useState(blankIfZero(existing?.discountValue));
  const [terms, setTerms] = useState(existing?.terms ?? "");
  const [notes, setNotes] = useState(existing?.notes || "");
  // Open by default — this is the only place to apply a discount (line-item or whole-invoice),
  // which is common enough that hiding it behind a click cost staff discoverability. Still seeded
  // once from the initial values, not kept in sync afterward — same one-shot pattern as
  // vendor-form.tsx's own tax/notes accordions.
  const [taxOpen, setTaxOpen] = useState(true);
  // Same collapsed-unless-already-populated rule — stays open when editing an invoice that
  // already has a subject/notes/terms set.
  const [notesOpen, setNotesOpen] = useState(!!(existing && (existing.subject || existing.notes || existing.terms)));

  useSyncFromSource(defaultTerms, (dt) => {
    if (!isEdit && dt && !terms) setTerms(dt);
  });

  useSyncFromSource(prefillQuoteId || prefillCloneId || prefillOrderId ? null : prefillCustomer, (pc) => {
    if (!pc) return;
    setCustomer(pc);
  });

  // Editing an existing invoice seeds `customer` from a placeholder with an empty id (built
  // from just the saved name/mobile) — nothing else ever resolves the real record, so
  // `priceOverrides` (keyed on the real customer's price list) silently never populates for
  // the whole edit session, and any new line added prices off the product's default instead of
  // this customer's assigned rate. Runs once real customer data is loaded; only replaces the
  // placeholder (id === ""), so it never clobbers a deliberate reselection mid-edit.
  useSyncFromSource(isEdit && existing ? customers : null, (custs) => {
    if (!isEdit || !existing || !custs || customer?.id) return;
    const real = custs.find((c) => c.mobile === existing.customerMobile);
    if (real) setCustomer(real);
  });

  useSyncFromSource(prefillQuote, (quote) => {
    if (!quote) return;
    setCustomer(placeholderCustomer(quote.customerName, quote.customerMobile));
    setLines(
      quote.items.map((item) => ({
        key: `quo-${item.productId}-${Math.random().toString(36).slice(2, 7)}`,
        productId: item.productId,
        description: item.description || "",
        qty: String(item.qty),
        unitPrice: String(item.unitPrice),
        discountType: item.discountType || "percent",
        discountPercent: blankIfZero(item.discountPercent),
        discountFlat: blankIfZero(item.discountFlat),
        // Preserve "unknown" as an empty string (not "0") — collapsing it would misrepresent
        // a legacy line (saved before cost was server-verified) as a genuinely free product.
        costPrice: item.costPrice !== undefined ? String(item.costPrice) : "",
      }))
    );
    setGstType(quote.gstType);
    setTaxRate(String(quote.taxRate));
  });

  useSyncFromSource(prefillClone, (clone) => {
    if (!clone) return;
    setCustomer(placeholderCustomer(clone.customerName, clone.customerMobile));
    setSubject(clone.subject);
    setLines(
      clone.items.map((item, i) => ({
        key: `clone-${i}-${Math.random().toString(36).slice(2, 7)}`,
        productId: item.productId,
        description: item.description || "",
        qty: String(item.qty),
        unitPrice: String(item.unitPrice),
        discountType: item.discountType || "percent",
        discountPercent: blankIfZero(item.discountPercent),
        discountFlat: blankIfZero(item.discountFlat),
        // Preserve "unknown" as an empty string (not "0") — collapsing it would misrepresent
        // a legacy line (saved before cost was server-verified) as a genuinely free product.
        costPrice: item.costPrice !== undefined ? String(item.costPrice) : "",
      }))
    );
    setGstType(clone.gstType);
    setTaxRate(String(clone.taxRate));
    setShippingCharges(blankIfZero(clone.shippingCharges));
    setDiscountType(clone.discountType);
    setDiscountValue(blankIfZero(clone.discountValue));
    setTerms(clone.terms);
    setNotes(clone.notes);
  });

  // "Create Invoice" from an order's own page (src/app/(app)/orders/[id]/page.tsx) — one custom
  // line for the order's remaining balance rather than per-garment lines, since a garment's
  // free-text `type` (whatever the tailor typed) has no catalog Product to point a real line
  // item at. See EditableSalesLine.customLabel's comment for why a custom line's cost is always
  // "unknown", not ₹0 — this invoice's margin reads as "cost unknown" rather than a misleading
  // 100%, same as any other custom line.
  useSyncFromSource(prefillOrder, (order) => {
    if (!order) return;
    setCustomer(placeholderCustomer(order.name, order.mobile));
    setSubject(`Stitching order ${order.id}`);
    setLines([blankCustomLine(`Stitching order ${order.id} — balance due`, String(order.balance))]);
  });

  function handleSelectCustomer(c: Customer) {
    setCustomer(c);
    if (!isEdit && c.paymentTerms) {
      const term = (PAYMENT_TERMS.includes(c.paymentTerms as PaymentTerm) ? c.paymentTerms : "due_on_receipt") as PaymentTerm;
      setPaymentTerm(term);
      setDueDate(dueDateFromTerm(invoiceDate, term));
    }
  }

  function handleTermChange(term: PaymentTerm) {
    setPaymentTerm(term);
    setDueDate(dueDateFromTerm(invoiceDate, term));
  }

  function handleInvoiceDateChange(date: string) {
    setInvoiceDate(date);
    setDueDate(dueDateFromTerm(date, paymentTerm));
  }

  const productsById = useMemo(() => new Map((products || []).map((p) => [p.id, { name: p.name }])), [products]);
  const items = salesLinesToItems(lines, productsById);
  const totals = computeInvoiceTotals(items, parseFloat(shippingCharges) || 0, discountType, parseFloat(discountValue) || 0, parseFloat(taxRate) || 0, gstType);
  const margin = computeInvoiceMargin(items, totals.discountAmount);

  async function handleSave(docStatus: InvoiceDocStatus) {
    if (!customer) return toast.error("Select a customer first");
    if (items.length === 0) return toast.error("Add at least one item");

    try {
      const res = await saveInvoice.mutateAsync({
        id: existing?.id,
        invoiceNumber,
        customerMobile: customer.mobile,
        customerName: customer.name,
        quoteId: existing?.quoteId ?? (prefillQuoteId || null),
        invoiceDate,
        dueDate: dueDate || null,
        items,
        subject,
        shippingCharges: parseFloat(shippingCharges) || 0,
        discountType,
        discountValue: parseFloat(discountValue) || 0,
        gstType,
        taxRate: parseFloat(taxRate) || 0,
        docStatus,
        terms,
        notes,
        userEmail: user?.email,
        ...(targetsMeta ? { salesPersonId: salesPerson } : {}),
        ...(prefillLeadId && !isEdit ? { leadId: prefillLeadId } : {}),
      });
      const finalNumber = res.invoice_number || invoiceNumber;
      toast.success(
        isEdit ? `Invoice ${finalNumber} updated` : `Invoice ${finalNumber} ${docStatus === "draft" ? "saved as draft" : "created"}`
      );
      router.push(`/sales/invoices/${res.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save invoice");
    }
  }

  return (
    <div className="min-h-screen bg-muted/30">
      {/* ── Page header bar ───────────────────────────────────────────────── */}
      <div className="sticky top-0 z-20 border-b bg-white dark:bg-card shadow-sm">
        <div className="mx-auto flex max-w-[1600px] items-center gap-4 px-4 py-3 sm:px-6">
          <BackLink href="/sales/invoices">
            <span className="hidden sm:inline">Invoices</span>
          </BackLink>
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-semibold truncate">{isEdit ? "Edit Invoice" : "New Invoice"}</h1>
            <p className="text-[11px] text-muted-foreground font-mono truncate">{customNumberingOn ? "Assigned automatically on save" : shownNumber}</p>
          </div>
          {/* Duplicate of the bottom FormActionBar — native app only. On mobile web/PWA
             (isNativePlatform() false) the bottom bar is this device's only action row; showing
             both here stacked two save bars on one screen for no reason. */}
          {isNativePlatform() && (
            <div className="flex shrink-0 items-center gap-1.5 sm:hidden">
              <Button variant="outline" size="sm" onClick={() => router.back()} disabled={saveInvoice.isPending}>
                Cancel
              </Button>
              {!isEdit && (
                <Button variant="outline" size="sm" onClick={() => handleSave("draft")} disabled={saveInvoice.isPending}>
                  Draft
                </Button>
              )}
              <Button size="sm" className="gap-1.5 bg-primary text-primary-foreground" onClick={() => handleSave(isEdit ? existing!.docStatus : "sent")} disabled={saveInvoice.isPending}>
                <Receipt className="size-3.5" />
                {saveInvoice.isPending ? "Saving…" : isEdit ? "Save" : "Send"}
              </Button>
            </div>
          )}
        </div>
        {/* Live running total — mobile only. The full Summary card sits at the very bottom of a
           long invoice, so this keeps the number actually being watched in view without having
           to scroll past every section to check it. */}
        <div className="flex items-center justify-between border-t bg-muted/30 px-4 py-1.5 text-xs font-medium sm:hidden">
          <span className="text-muted-foreground">Total</span>
          <span className="tabular-nums font-semibold">{inr(totals.total)}</span>
        </div>
      </div>

      <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:grid lg:grid-cols-3 lg:gap-6 lg:items-start">
        {/* ── Main form ─────────────────────────────────────────────────── */}
        <div className="lg:col-span-2 space-y-5">

          {/* Customer & Invoice Info — Zoho-style: customer in a shaded band, then one labelled row per field
              (label left, field right on wide screens; label above field on phones). */}
          <div className="overflow-hidden rounded-xl border bg-white shadow-none dark:bg-card sm:shadow-sm">
            <div className="border-b bg-muted/40 p-4 sm:p-5">
              <HeaderRow label="Customer" required>
                <div className="flex gap-2">
                  <SearchSelect
                    className="flex-1"
                    inputClassName="h-10"
                    placeholder="Type a name or mobile number…"
                    value={customer?.id || ""}
                    fallbackLabel={customer?.name}
                    options={(customers || []).map((c) => ({ value: c.id, label: c.name, sublabel: c.mobile, trailing: customerBalanceTrailing(customerBalances, c.mobile) }))}
                    onSelect={(id) => {
                      const c = (customers || []).find((c) => c.id === id);
                      if (c) handleSelectCustomer(c);
                    }}
                    createActions={[{ label: "Add new customer", onCreate: (name) => { setNewCustomerName(name); setPickerOpen(true); } }]}
                  />
                  <Button type="button" variant="outline" className="h-10 shrink-0" onClick={() => { setNewCustomerName(""); setPickerOpen(true); }}>
                    New
                  </Button>
                  {customer && <QuickPeekButton onClick={() => setPeekOpen(true)} label={`View ${customer.name}'s details`} />}
                </div>
              </HeaderRow>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              <HeaderRow label="Invoice #" required>
                <Input readOnly value={customNumberingOn ? "Assigned automatically on save" : shownNumber} className="h-10 bg-muted/30 font-mono text-sm" aria-label="Invoice number" />
              </HeaderRow>
              <HeaderRow label="Invoice date" required>
                <DatePicker value={invoiceDate} onChange={handleInvoiceDateChange} />
              </HeaderRow>
              <HeaderRow label="Terms">
                <Select value={paymentTerm} onValueChange={(v) => v && handleTermChange(v as PaymentTerm)}>
                  <SelectTrigger className="h-10 w-full">
                    <SelectValue>{paymentTermLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_TERMS.map((t) => (
                      <SelectItem key={t} value={t}>{PAYMENT_TERM_LABELS[t]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </HeaderRow>
              <HeaderRow label="Due date">
                <DatePicker value={dueDate} onChange={setDueDate} />
              </HeaderRow>
              {targetsMeta && (
                <HeaderRow label="Sales person">
                  <Select value={salesPerson ?? "none"} onValueChange={(v) => v && setSalesPersonPick(v === "none" ? null : v)}>
                    <SelectTrigger className="h-10 w-full">
                      <SelectValue>{(v: unknown) => (v === "none" ? "Nobody" : targetsMeta.staff.find((s) => s.id === v)?.name ?? "Choose")}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Nobody</SelectItem>
                      {targetsMeta.staff.filter((s) => s.active || s.id === salesPerson).map((s) => (
                        <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </HeaderRow>
              )}
            </div>
          </div>

          {/* Line Items */}
          {/* No outer frame on phones — each item is already a card, and a card inside a card cost ~40px of width. */}
          <div className="sm:rounded-xl sm:border sm:bg-white sm:p-5 sm:shadow-sm sm:dark:bg-card">
            <SectionHeading icon={Package2} label="Items" />
            <ProductLineItemsEditor lines={lines} onChange={setLines} showDiscount showMargin={!!user?.perms.viewFinancialReports} priceOverrides={priceOverrides} />
          </div>

          {/* Tax, Shipping & Discount — collapsed by default for a plain no-GST/no-discount
             invoice (the common case); stays open when editing one that already has values set. */}
          <div className="rounded-xl border bg-white shadow-none dark:bg-card sm:shadow-sm">
            <Accordion value={taxOpen ? ["tax"] : []} onValueChange={(v) => setTaxOpen(v.includes("tax"))}>
              <AccordionItem value="tax" className="border-b-0">
                <AccordionTrigger className="px-4 py-3 hover:no-underline sm:px-5">
                  <span className="flex items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-md bg-primary/10">
                      <Tag className="size-3.5 text-primary" />
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Tax, Shipping & Discount</span>
                  </span>
                </AccordionTrigger>
                <AccordionContent className="px-4 pb-4 sm:px-5 sm:pb-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FieldGroup label="GST type">
                      <Select value={gstType} onValueChange={(v) => v && setGstType(v as GstType)}>
                        <SelectTrigger className="h-10 w-full">
                          <SelectValue>{gstTypeLabel}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No GST</SelectItem>
                          <SelectItem value="intra">Intra-state (CGST + SGST)</SelectItem>
                          <SelectItem value="inter">Inter-state (IGST)</SelectItem>
                        </SelectContent>
                      </Select>
                    </FieldGroup>
                    <FieldGroup label="Tax rate (%)">
                      <Input type="number" inputMode="decimal" min={0} max={100} step="0.01" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} disabled={gstType === "none"} className="h-10" />
                    </FieldGroup>
                    <FieldGroup label="Shipping charges (₹)">
                      <Input type="number" inputMode="decimal" min={0} step="0.01" placeholder="0" value={shippingCharges} onChange={(e) => setShippingCharges(e.target.value)} className="h-10" />
                    </FieldGroup>
                    <div className="grid grid-cols-2 gap-3">
                      <FieldGroup label="Discount type">
                        <Select value={discountType} onValueChange={(v) => v && setDiscountType(v as DiscountType)}>
                          <SelectTrigger className="h-10 w-full">
                            <SelectValue>{discountType === "percent" ? "Percent (%)" : "Flat (₹)"}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="flat">Flat (₹)</SelectItem>
                            <SelectItem value="percent">Percent (%)</SelectItem>
                          </SelectContent>
                        </Select>
                      </FieldGroup>
                      <FieldGroup label="Discount value">
                        <Input type="number" inputMode="decimal" min={0} step="0.01" placeholder="0" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} className="h-10" />
                      </FieldGroup>
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>

          {/* Notes & Terms — same collapsed-by-default treatment as Tax, Shipping & Discount. */}
          <div className="rounded-xl border bg-white shadow-none dark:bg-card sm:shadow-sm">
            <Accordion value={notesOpen ? ["notes"] : []} onValueChange={(v) => setNotesOpen(v.includes("notes"))}>
              <AccordionItem value="notes" className="border-b-0">
                <AccordionTrigger className="px-4 py-3 hover:no-underline sm:px-5">
                  <span className="flex items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-md bg-primary/10">
                      <FileText className="size-3.5 text-primary" />
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Notes & Terms</span>
                  </span>
                </AccordionTrigger>
                <AccordionContent className="px-4 pb-4 sm:px-5 sm:pb-5">
                  <div className="space-y-4">
                    <FieldGroup label="Subject">
                      <Input placeholder="What this invoice is for…" value={subject} onChange={(e) => setSubject(e.target.value)} className="h-10" />
                    </FieldGroup>
                    <FieldGroup label="Customer notes" hint="Internal — not printed on the invoice">
                      <Textarea rows={2} placeholder="Order ref, special instructions…" value={notes} onChange={(e) => setNotes(e.target.value)} className="resize-none" />
                    </FieldGroup>
                    <Accordion className="rounded-lg border px-3">
                      <AccordionItem value="terms" className="border-b-0">
                        <AccordionTrigger className="text-xs font-medium text-foreground/80">Terms &amp; Conditions</AccordionTrigger>
                        <AccordionContent className="space-y-1.5">
                          <Textarea rows={3} placeholder="Payment terms, return policy…" value={terms} onChange={(e) => setTerms(e.target.value)} className="resize-none" />
                          <p className="text-[11px] text-muted-foreground">Printed on the invoice. Edit the shop-wide default in Settings → Invoice Terms.</p>
                        </AccordionContent>
                      </AccordionItem>
                    </Accordion>
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </div>

        {/* ── Summary sidebar ────────────────────────────────────────────── */}
        <div className="mt-5 lg:mt-0 lg:sticky lg:top-[61px] space-y-4">
          <div className="rounded-xl border bg-white dark:bg-card shadow-sm overflow-hidden">
            {/* Coloured top strip */}
            <div className="bg-primary px-5 py-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-foreground/70">Invoice summary</p>
              <p className="text-2xl font-bold text-primary-foreground tabular-nums">{inr(totals.total)}</p>
            </div>

            {user?.perms.viewFinancialReports && items.length > 0 && (
              <div className={cn("flex items-center justify-between border-b px-5 py-2.5", margin === null ? "bg-muted/40" : "bg-emerald-50 dark:bg-emerald-950/30")}>
                <span className={cn("text-xs font-semibold uppercase tracking-wide", margin === null ? "text-muted-foreground" : "text-emerald-700 dark:text-emerald-400")}>
                  Profit margin
                </span>
                <span className={cn("text-base font-bold tabular-nums", margin === null ? "text-muted-foreground" : "text-emerald-700 dark:text-emerald-400")}>
                  {margin === null ? "Cost unknown" : inr(margin)}
                </span>
              </div>
            )}

            <div className="px-5 py-4 space-y-2 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Total pieces</span>
                <span className="tabular-nums">{totalPieces(items)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Line subtotal</span>
                <span className="tabular-nums">{inr(totals.lineSubtotal)}</span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Discount</span>
                  <span className="tabular-nums">−{inr(totals.discountAmount)}</span>
                </div>
              )}
              {totals.shippingCharges > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Shipping</span>
                  <span className="tabular-nums">{inr(totals.shippingCharges)}</span>
                </div>
              )}
              {gstType !== "none" && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Taxable amount</span>
                  <span className="tabular-nums">{inr(totals.taxableAmount)}</span>
                </div>
              )}
              {gstType === "intra" && (
                <>
                  <div className="flex justify-between text-muted-foreground">
                    <span>CGST</span>
                    <span className="tabular-nums">{inr(totals.cgst)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>SGST</span>
                    <span className="tabular-nums">{inr(totals.sgst)}</span>
                  </div>
                </>
              )}
              {gstType === "inter" && (
                <div className="flex justify-between text-muted-foreground">
                  <span>IGST</span>
                  <span className="tabular-nums">{inr(totals.igst)}</span>
                </div>
              )}
              {totals.roundOff !== 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Round off</span>
                  <span className="tabular-nums">{totals.roundOff > 0 ? "+" : ""}{inr(totals.roundOff)}</span>
                </div>
              )}
              <div className="flex justify-between border-t pt-2 font-semibold text-base">
                <span>Total</span>
                <span className="tabular-nums">{inr(totals.total)}</span>
              </div>
            </div>

            {isEdit && (
              <p className="px-5 pb-4 text-[11px] text-amber-600 dark:text-amber-400 leading-snug">
                Editing adjusts the stock movement this invoice made. Changes to items will recompute finished-goods inventory.
              </p>
            )}
          </div>

          {/* Quick checklist */}
          <div className="rounded-xl border bg-white dark:bg-card shadow-sm px-5 py-4 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Checklist</p>
            {[
              { label: "Customer selected", done: !!customer },
              { label: "At least one item", done: items.length > 0 },
              { label: "Invoice date set", done: !!invoiceDate },
              { label: "Total > ₹0", done: totals.total > 0 },
            ].map(({ label, done }) => (
              <div key={label} className="flex items-center gap-2 text-sm">
                <div className={cn("size-4 rounded-full flex items-center justify-center text-[10px] font-bold", done ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400" : "bg-muted text-muted-foreground")}>
                  {done ? "✓" : "·"}
                </div>
                <span className={done ? "text-foreground" : "text-muted-foreground"}>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Inside the native app the sticky header above already carries Cancel/Draft/Send (it's
          only hidden on desktop widths, which the app never runs at) — repeating them again down
          here just doubled up the same three buttons on one screen. Browser/PWA users keep this
          bar: on desktop it's their only way to save, since the header's copy is sm:hidden there. */}
      {!isNativePlatform() && (
        <FormActionBar className="flex-wrap justify-start sm:flex-nowrap sm:justify-end">
          <Button
            variant="outline"
            size="lg"
            className="h-11 px-4 text-sm sm:h-7 sm:px-2.5 sm:text-[0.8rem]"
            onClick={() => router.back()}
            disabled={saveInvoice.isPending}
          >
            Cancel
          </Button>
          {!isEdit && (
            <Button
              variant="outline"
              size="lg"
              className="h-11 px-4 text-sm sm:h-7 sm:px-2.5 sm:text-[0.8rem]"
              onClick={() => handleSave("draft")}
              disabled={saveInvoice.isPending}
            >
              {saveInvoice.isPending ? "Saving…" : "Save Draft"}
            </Button>
          )}
          <Button
            size="lg"
            className="h-11 flex-1 gap-1.5 bg-primary px-4 text-sm text-primary-foreground sm:h-7 sm:flex-none sm:px-2.5 sm:text-[0.8rem]"
            onClick={() => handleSave(isEdit ? existing!.docStatus : "sent")}
            disabled={saveInvoice.isPending}
          >
            <Receipt className="size-3.5" />
            {saveInvoice.isPending ? "Saving…" : isEdit ? `Save Changes · ${inr(totals.total)}` : `Save & Send · ${inr(totals.total)}`}
          </Button>
        </FormActionBar>
      )}

      <CustomerPicker open={pickerOpen} onOpenChange={setPickerOpen} onSelect={handleSelectCustomer} startInAddMode defaultName={newCustomerName} />
      {customer && <CustomerQuickPeek mobile={customer.mobile} open={peekOpen} onOpenChange={setPeekOpen} />}
    </div>
  );
}
