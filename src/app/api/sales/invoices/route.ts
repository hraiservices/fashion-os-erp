import { NextResponse } from "next/server";
import { serverErrorResponse } from "@/lib/server-error";
import { z } from "zod";
import { getServerUser } from "@/lib/auth-server";
import { createServiceClient } from "@/lib/supabase/service";
import { logAction } from "@/lib/logging";
import { computeInvoiceTotals, type DiscountType } from "@/lib/invoice-totals";
import { type GstType } from "@/lib/gst";
import { computeLineAmount, genInvoiceNumber, type SalesLineItem } from "@/lib/sales";
import { DEFAULT_DOCUMENT_NUMBERING, formatDocNumber, periodKeyFor, type DocumentNumberingSettings } from "@/lib/document-numbering";
import { canActOnLead } from "@/lib/targets-server";

const lineItemSchema = z.object({
  productId: z.string().nullable().optional(),
  productName: z.string(),
  description: z.string().max(1000).optional(),
  qty: z.number().nonnegative(),
  unitPrice: z.number().nonnegative(),
  discountType: z.enum(["flat", "percent"]).optional(),
  discountPercent: z.number().min(0).max(100).optional(),
  discountFlat: z.number().nonnegative().optional(),
  // Accepted here only so the shape round-trips — never trusted. costPrice is re-derived
  // server-side from the actual products table below (see costById), since a client-supplied
  // value here would make the margin figure (shown as real profit in the UI) forgeable.
  costPrice: z.number().nonnegative().optional(),
  amount: z.number().nonnegative(),
});

const paymentSchema = z.object({
  amount: z.number().positive(),
  method: z.string().min(1),
  date: z.string().min(1),
  note: z.string().optional(),
  posSessionId: z.string().uuid().optional(),
});

const bodySchema = z.object({
  id: z.string().uuid().optional(),
  invoiceNumber: z.string().min(1),
  customerMobile: z.string().min(1),
  customerName: z.string(),
  quoteId: z.string().uuid().nullable().optional(),
  /** Targets module: who made this sale, and the lead it came from (both optional). */
  salesPersonId: z.string().uuid().nullable().optional(),
  leadId: z.string().uuid().nullable().optional(),
  invoiceDate: z.string().min(1),
  dueDate: z.string().nullable().optional(),
  items: z.array(lineItemSchema),
  subject: z.string().default(""),
  shippingCharges: z.number().nonnegative().default(0),
  discountType: z.enum(["flat", "percent"]),
  discountValue: z.number().nonnegative().default(0),
  gstType: z.enum(["none", "intra", "inter"]),
  taxRate: z.number().nonnegative().default(0),
  docStatus: z.enum(["draft", "sent"]).default("draft"),
  terms: z.string().default(""),
  notes: z.string().default(""),
  // For backdated/historical invoices (e.g. bulk import from another system) whose stock
  // movement already happened in real life long before this invoice existed in the app —
  // recording it again here would double-decrement whatever's actually on the shelf today.
  // Only honored on CREATE (see isEdit check below); an edit to an existing invoice always
  // reconciles the ledger normally, same as before.
  skipInventoryEffect: z.boolean().default(false),
  // POS checkout only — lets a sale's invoice, stock ledger, and payment(s) commit as one
  // atomic write (see save_sales_invoice RPC) instead of two separate mutations where a
  // network drop between them could leave stock deducted with no matching payment recorded.
  payments: z.array(paymentSchema).optional(),
  // POS checkout only — a stable key the client generates once per checkout attempt and
  // resends unchanged on retry (e.g. after a network timeout where the first request may have
  // actually succeeded). Lets this route return the original invoice instead of creating a
  // second one, deducting stock twice, and recording payment twice for one physical sale. Only
  // meaningful on create — an edit's idempotency is already covered by payments/credit-notes
  // blocking further financial changes.
  idempotencyKey: z.string().min(1).optional(),
});

/**
 * Create or update a sales invoice.
 *
 * H-3: When editing an existing invoice that already has payments, changing the
 * line items would cause replace_inventory_ledger to wipe and rewrite the stock
 * movements — effectively crediting back stock that was genuinely sold. This
 * route blocks item/total edits after any payment has been recorded.
 */
export async function POST(request: Request) {
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!user.perms.manageSales) return NextResponse.json({ error: "No permission to manage invoices" }, { status: 403 });

  const db = createServiceClient();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  const fd = parsed.data;
  const isEdit = !!fd.id;

  // Everything in this block is an independent read — none depends on another's result — so
  // they go out as one batch of concurrent round-trips to Supabase instead of five-plus
  // sequential ones stacked end to end (the dominant cost of a save on a slow connection).
  const productIds = Array.from(new Set(fd.items.map((i) => i.productId).filter((id): id is string => !!id)));
  const [salesPersonCheck, idempotencyCheck, editGuardCheck, numberingSettingRow, productRows] = await Promise.all([
    fd.salesPersonId ? db.from("employees").select("id, active").eq("id", fd.salesPersonId).maybeSingle() : Promise.resolve(null),
    !isEdit && fd.idempotencyKey ? db.from("sales_invoices").select("id, invoice_number").eq("idempotency_key", fd.idempotencyKey).maybeSingle() : Promise.resolve(null),
    isEdit
      ? Promise.all([db.from("sales_payments").select("id").eq("invoice_id", fd.id!).limit(1), db.from("sales_credit_notes").select("id").eq("invoice_id", fd.id!).limit(1)])
      : Promise.resolve(null),
    !isEdit ? db.from("app_settings").select("value").eq("key", "documentNumbering").maybeSingle() : Promise.resolve(null),
    productIds.length > 0 ? db.from("products").select("id, cost_price").in("id", productIds) : Promise.resolve(null),
  ]);

  if (fd.salesPersonId && !salesPersonCheck?.data?.active) {
    return NextResponse.json({ error: "The chosen sales person isn't an active staff member" }, { status: 400 });
  }

  // Idempotent replay: if this exact checkout attempt already succeeded (the client retried
  // after a network drop that actually went through server-side), return the existing invoice
  // instead of running the whole save again.
  if (!isEdit && fd.idempotencyKey) {
    if (idempotencyCheck?.error) return NextResponse.json({ error: `Could not check for a duplicate submission: ${idempotencyCheck.error.message}` }, { status: 500 });
    if (idempotencyCheck?.data) return NextResponse.json({ ok: true, data: idempotencyCheck.data });
  }

  // H-3: Block financial edits on invoices that have payments OR credit notes. Credit notes
  // were missing here — an invoice with a credit note but zero payments could still be edited,
  // and replace_inventory_ledger's delete-then-reinsert would silently revert the original
  // sale's stock decrement while the credit note's separate restock still stood, netting a
  // stock gain that never actually happened (and letting the edited total drop below what's
  // already been credited).
  if (isEdit && editGuardCheck) {
    const [{ data: payments, error: paymentsError }, { data: credits, error: creditsError }] = editGuardCheck;
    // A failed check here must not silently read as "no payments/credits found" — that's
    // exactly the gap this guard exists to close, and it fails toward the dangerous side:
    // an edit sails through as if the invoice were untouched, when the truth is simply unknown.
    if (paymentsError) return NextResponse.json({ error: `Could not verify existing payments: ${paymentsError.message}` }, { status: 500 });
    if (creditsError) return NextResponse.json({ error: `Could not verify existing credit notes: ${creditsError.message}` }, { status: 500 });

    if (payments && payments.length > 0) {
      return NextResponse.json(
        { error: "This invoice has payments recorded against it. Financial details cannot be changed — void and reissue if a correction is needed." },
        { status: 409 }
      );
    }
    if (credits && credits.length > 0) {
      return NextResponse.json(
        { error: "This invoice has credit notes recorded against it. Financial details cannot be changed — void and reissue if a correction is needed." },
        { status: 409 }
      );
    }
  }

  // Sequential numbering (Settings > Document Numbering) always overrides whatever the client
  // sent for a brand-new invoice -- the client-side value is only ever a fallback placeholder
  // for when this is disabled. Editing an existing invoice never renumbers it.
  let invoiceNumber = fd.invoiceNumber;
  let numberIsSequential = false;
  if (!isEdit) {
    const numbering: DocumentNumberingSettings = { ...DEFAULT_DOCUMENT_NUMBERING, ...((numberingSettingRow?.data?.value as Partial<DocumentNumberingSettings>) || {}) };
    const fmt = numbering.invoice;
    if (fmt.enabled) {
      const year = new Date(fd.invoiceDate).getFullYear();
      const { data: nextNumber, error: seqError } = await db.rpc("next_document_number", {
        p_doc_type: "invoice",
        p_period_key: periodKeyFor(fmt, year),
        p_start: fmt.startNumber,
      });
      if (seqError) return NextResponse.json({ error: seqError.message }, { status: 500 });
      invoiceNumber = formatDocNumber(fmt, nextNumber, year);
      numberIsSequential = true;
    }
  }

  // With sequential numbering off, the number the browser sent is a random one, and
  // sales_invoices.invoice_number is UNIQUE — so check it is free and draw again if it isn't,
  // BEFORE the ledger notes below are written with it. A number chosen here is still only
  // almost certainly free (two invoices saved in the same instant can still both pass this),
  // so the save itself retries on a unique violation as well.
  if (!isEdit && !numberIsSequential) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data: clash } = await db.from("sales_invoices").select("id").eq("invoice_number", invoiceNumber).maybeSingle();
      if (!clash) break;
      invoiceNumber = genInvoiceNumber();
    }
  }

  // Re-derive costPrice from the real products table rather than trusting whatever the client
  // sent — costPrice drives the profit-margin figure shown as real money in the UI, and a
  // client-computed/-supplied number is forgeable. This is also the actual "snapshot" moment
  // for margin purposes (frozen at save time using real cost, not whatever value the line held
  // client-side since it was added, which could be stale or wrong).
  const costById = new Map<string, number>();
  for (const p of productRows?.data || []) costById.set(p.id, p.cost_price || 0);
  // `amount` is re-derived too, on the same reasoning as costPrice: it is the taxable value
  // every GST figure and the invoice total are built from, so a request that posted
  // `qty: 10, unitPrice: 2000, amount: 100` otherwise stored a ₹100 sale with ₹18 of tax while
  // printing "10 × ₹2,000" and shipping ten units of stock.
  const itemsWithVerifiedCost: SalesLineItem[] = fd.items.map((i) => {
    const { costPrice: _ignoredClientCost, ...rest } = i;
    // Omit the key entirely (not costPrice: undefined/0) for a custom/service line with no
    // catalog product (see src/components/sales/product-line-items-editor.tsx's
    // blankCustomLine) — its cost is genuinely unknown, not free. Forcing it to 0 here would
    // make lineItemMargin()/computeInvoiceMargin() report a misleading 100% margin instead of
    // "cost unknown", on every custom-line invoice (e.g. a stitching order's balance invoiced
    // as one custom line from src/app/(app)/orders/[id]/page.tsx's "Create Invoice" button).
    return { ...rest, amount: computeLineAmount(i), ...(i.productId ? { costPrice: costById.get(i.productId) ?? 0 } : {}) };
  }) as SalesLineItem[];

  const totals = computeInvoiceTotals(
    itemsWithVerifiedCost,
    fd.shippingCharges,
    fd.discountType as DiscountType,
    fd.discountValue,
    fd.taxRate,
    fd.gstType as GstType
  );

  // Invoice upsert + stock ledger replace + quote-acceptance + (for POS) payment rows all
  // happen inside one Postgres transaction via this RPC (see atomic_sales_invoice_save.sql) —
  // previously these were 2-3 separate round-trips from this route, so a failure partway
  // through (e.g. the ledger call failing after the invoice upsert had already committed)
  // left an invoice with a real total but no matching stock movement, or a POS sale with
  // stock deducted but no payment recorded. Either all of this commits, or none of it does.
  const includeLedger = !(!isEdit && fd.skipInventoryEffect);
  const ledgerRows = includeLedger
    ? fd.items
        .filter((i) => i.productId && i.qty > 0)
        .map((i) => ({
          item_type: "product" as const,
          item_id: i.productId!,
          movement: -i.qty,
          note: `Invoice ${invoiceNumber}`,
          created_by: user.email,
        }))
    : null;

  const paymentRows = fd.payments?.length
    ? fd.payments.map((p) => ({
        amount: p.amount,
        method: p.method,
        date: p.date,
        note: p.note ?? "",
        created_by: user.email,
        pos_session_id: p.posSessionId ?? null,
      }))
    : null;

  const saveInvoice = (numberToUse: string) =>
    db
      .rpc("save_sales_invoice", {
      p_id: fd.id ?? null,
      p_invoice_number: numberToUse,
      p_customer_mobile: fd.customerMobile,
      p_customer_name: fd.customerName,
      p_quote_id: fd.quoteId ?? null,
      p_invoice_date: fd.invoiceDate,
      p_due_date: fd.dueDate ?? null,
      p_items: itemsWithVerifiedCost as never,
      p_subject: fd.subject.trim(),
      p_shipping_charges: totals.shippingCharges,
      p_discount_type: fd.discountType,
      p_discount_value: fd.discountValue,
      p_taxable_amount: totals.taxableAmount,
      p_gst_type: fd.gstType,
      p_tax_rate: fd.taxRate,
      p_cgst: totals.cgst,
      p_sgst: totals.sgst,
      p_igst: totals.igst,
      p_round_off: totals.roundOff,
      p_total: totals.total,
      p_doc_status: fd.docStatus,
      p_terms: fd.terms.trim(),
      p_notes: fd.notes.trim(),
      p_created_by: user.email,
      p_ledger_rows: ledgerRows,
      p_mark_quote_accepted: !isEdit && !!fd.quoteId,
      p_payments: paymentRows,
      })
      .single();

  let { data, error } = await saveInvoice(invoiceNumber);

  // 23505 = unique_violation, and TWO different constraints on this table can raise it:
  //
  //  * invoice_number is UNIQUE, so two invoices saved in the same instant can still draw the
  //    same random number past the check above. That used to be reported as "This quotation was
  //    already converted" — a message about something the user wasn't doing — and retrying got
  //    the same number again, because the form holds it for as long as it is open. A fresh
  //    number and one more attempt clears it. When sequential numbering is on the sequence is
  //    atomic and can't collide, so there is nothing to retry.
  //  * idx_sales_invoices_quote_unique is the race guard for two near-simultaneous
  //    "Convert to Invoice" calls on the same quotation. That one really is already converted.
  if (error?.code === "23505" && !isEdit && !numberIsSequential && /invoice_number/i.test(`${error.message} ${error.details ?? ""}`)) {
    invoiceNumber = genInvoiceNumber();
    ({ data, error } = await saveInvoice(invoiceNumber));
  }
  if (error) {
    if (error.code === "23505") {
      const onNumber = /invoice_number/i.test(`${error.message} ${error.details ?? ""}`);
      return NextResponse.json(
        {
          error: onNumber
            ? "That invoice number is already taken. Reload the page to get a new one and save again."
            : "This quotation was already converted to an invoice.",
        },
        { status: 409 }
      );
    }
    return serverErrorResponse(error);
  }

  // Stamp the idempotency key onto the row the RPC just created — a plain update, not part of
  // the RPC's own transaction, so it can't create a competing overload of save_sales_invoice
  // (see add_invoice_idempotency_key.sql). This closes the realistic failure mode: a sequential
  // retry after a timeout, where the first request's own commit (including this stamp) is
  // already done by the time the retry's upfront check runs above, so the retry never reaches
  // the RPC at all. It is NOT a full guard against two requests in flight for the same key at
  // the exact same instant (the client prevents that by disabling the submit button for the
  // duration of a request, so it shouldn't occur in practice) — in that genuine-race case the
  // unique index below only hides the duplicate invoice from this response, it doesn't undo
  // the loser's already-committed stock/payment rows.
  const newInvoiceId = (data as { id?: string } | null)?.id;
  if (!isEdit && fd.idempotencyKey && newInvoiceId) {
    const { error: stampError } = await db.from("sales_invoices").update({ idempotency_key: fd.idempotencyKey }).eq("id", newInvoiceId);
    if (stampError?.code === "23505") {
      const { data: winner } = await db.from("sales_invoices").select("id, invoice_number").eq("idempotency_key", fd.idempotencyKey).maybeSingle();
      if (winner) {
        await logAction(supabase, user.email, `Invoice created: ${invoiceNumber} (duplicate submission, returning existing)`, null, `₹${totals.total}`, fd.customerMobile);
        return NextResponse.json({ ok: true, data: winner });
      }
    }
  }

  // Targets module: record who made the sale and link the lead it came from. Plain updates AFTER
  // the RPC (never a change to the RPC's signature — see the idempotency note above) and
  // non-fatal: the invoice is already saved, so a failure here only costs the attribution.
  const savedId = newInvoiceId || fd.id;
  if (savedId && fd.salesPersonId !== undefined) {
    await db.from("sales_invoices").update({ sales_person_id: fd.salesPersonId }).eq("id", savedId);
  }
  let creditedToLeadOwner = false;
  if (savedId && fd.leadId && !isEdit) {
    try {
      // Only a lead this user is allowed to work on in Targets can be won by their invoice (see the same check on orders).
      const { data: leadRow } = await db.from("leads").select("id, assigned_employee_id, created_by").eq("id", fd.leadId).maybeSingle();
      if (!leadRow || !canActOnLead(user, leadRow)) throw new Error("not your lead");
      const { data: linked } = await db
        .from("leads")
        .update({ stage: "won", won_at: new Date().toISOString(), won_value: totals.total, likely_to_close: false, invoice_id: savedId, lost_at: null, lost_reason: "", updated_at: new Date().toISOString() })
        .eq("id", fd.leadId)
        .is("order_id", null)
        .is("invoice_id", null)
        .select("id");
      if (linked?.length) await db.from("lead_activities").insert({ lead_id: fd.leadId, kind: "stage_change", body: `Won — invoice ${invoiceNumber} created`, created_by: user.email });

      // Credit the sale to the lead's owner when the form didn't name a salesperson. Orders are
      // attributed through lead_id → lead owner, but invoices are credited only through
      // sales_person_id, and this block set won_at/won_value without ever copying the owner
      // across. So a salesperson who closed a lead for ₹2,00,000 of retail saw 0% against
      // their own ₹ target (fetchSaleFacts finds no sales_person_id to credit) while the same
      // lead did count towards a leads_won target.
      if (linked?.length && fd.salesPersonId === undefined && leadRow.assigned_employee_id) {
        await db.from("sales_invoices").update({ sales_person_id: leadRow.assigned_employee_id }).eq("id", savedId);
        creditedToLeadOwner = true;
      }
    } catch {
      /* attribution only — the invoice is already saved */
    }
  }

  // A new invoice nobody was named on (POS checkouts, imports, a shop without the Targets module on
  // the form) is credited to whoever recorded it, so a sale is only left unassigned on purpose.
  if (savedId && !isEdit && fd.salesPersonId === undefined && !creditedToLeadOwner && user.employeeId) {
    try {
      const { data: emp } = await db.from("employees").select("id, active").eq("id", user.employeeId).maybeSingle();
      if (emp?.active) await db.from("sales_invoices").update({ sales_person_id: emp.id }).eq("id", savedId);
    } catch {
      /* attribution only — the invoice is already saved */
    }
  }

  await logAction(supabase, user.email, isEdit ? `Invoice updated: ${invoiceNumber}` : `Invoice created: ${invoiceNumber}`, null, `₹${totals.total}`, fd.customerMobile);
  return NextResponse.json({ ok: true, data });
}
