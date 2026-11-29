import { NextResponse, after } from "next/server";
import { serverErrorResponse } from "@/lib/server-error";
import { z } from "zod";
import { getServerUser } from "@/lib/auth-server";
import { createServiceClient } from "@/lib/supabase/service";
import { logAction } from "@/lib/logging";
import { computeLineItemsTotal, computePurchaseTotal, purchaseItemType, purchaseItemId, type PurchaseLineItem } from "@/lib/purchases";
import { computeGst } from "@/lib/gst";
import { notifyStockMatches } from "@/lib/stock-match-notify";

const lineItemSchema = z.object({
  itemType: z.enum(["raw_material", "product"]).optional(),
  rawMaterialId: z.string().optional(),
  rawMaterialName: z.string().optional(),
  productId: z.string().optional(),
  productName: z.string().optional(),
  unitName: z.string(),
  qty: z.number(),
  unitCost: z.number(),
  amount: z.number(),
});

const bodySchema = z.object({
  id: z.string().uuid().optional(),
  billNumber: z.string().min(1),
  vendorId: z.string().uuid(),
  poId: z.string().uuid().nullable().optional(),
  billDate: z.string().min(1),
  dueDate: z.string().nullable().optional(),
  items: z.array(lineItemSchema),
  gstType: z.enum(["none", "intra", "inter"]),
  taxRate: z.number(),
  shippingCharges: z.number().min(0).default(0),
  otherCharges: z.number().min(0).default(0),
  notes: z.string().default(""),
  referenceNumber: z.string().default(""),
  freightTaxable: z.boolean().default(false),
  scanPath: z.string().nullable().optional(),
});

/**
 * Create/update a purchase bill — receiving stock happens here (via replace_inventory_ledger).
 * Previously ran entirely client-side (useSaveBill) with no permission check at all — unlike
 * useDeleteBill, which was already correctly moved server-side.
 *
 * Editing a bill that already has payments or credits recorded against it is blocked, mirroring
 * the DELETE route's own guard and the same class of bug already fixed on the sales-invoice
 * side (editing a paid/credited invoice's line items silently desyncs inventory from what was
 * actually paid/returned against the original amounts).
 */
export async function POST(request: Request) {
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!user.perms.managePurchases) return NextResponse.json({ error: "No permission to manage bills" }, { status: 403 });

  const db = createServiceClient();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  const fd = parsed.data;
  const isNew = !fd.id;

  if (!isNew) {
    const [{ data: payments, error: paymentsError }, { data: credits, error: creditsError }] = await Promise.all([
      db.from("vendor_payments").select("id").eq("bill_id", fd.id!).limit(1),
      db.from("vendor_credits").select("id").eq("bill_id", fd.id!).limit(1),
    ]);
    // Same reasoning as the sibling guard on sales invoices: a failed check must not silently
    // read as "nothing found" — that fails toward letting a bill with real payments/credits
    // against it be edited as if it were untouched.
    if (paymentsError) return NextResponse.json({ error: `Could not verify existing payments: ${paymentsError.message}` }, { status: 500 });
    if (creditsError) return NextResponse.json({ error: `Could not verify existing vendor credits: ${creditsError.message}` }, { status: 500 });
    if ((payments && payments.length > 0) || (credits && credits.length > 0)) {
      return NextResponse.json(
        { error: "This bill has payments or vendor credits recorded against it and can no longer be edited. Delete those first if you need to correct it." },
        { status: 409 }
      );
    }
  }

  // When the vendor charged GST on freight, shipping belongs INSIDE the taxable base — the same
  // treatment computeInvoiceTotals has always given it on the sales side. Leaving it outside (the
  // unconditional old behaviour) silently dropped the input tax credit on freight.
  const lineItemsTotal = computeLineItemsTotal(fd.items as PurchaseLineItem[]);
  const taxableAmount = fd.freightTaxable ? lineItemsTotal + fd.shippingCharges : lineItemsTotal;
  const gst = computeGst(taxableAmount, fd.taxRate, fd.gstType);
  // Shipping is already inside gst.total when it was taxed, so adding it again here would
  // double-charge it onto the bill.
  const billTotal = fd.freightTaxable
    ? computePurchaseTotal(gst.total, 0, fd.otherCharges)
    : computePurchaseTotal(gst.total, fd.shippingCharges, fd.otherCharges);

  const { data, error } = await db
    .from("purchase_bills")
    .upsert({
      id: fd.id,
      bill_number: fd.billNumber,
      vendor_id: fd.vendorId,
      po_id: fd.poId || null,
      bill_date: fd.billDate,
      due_date: fd.dueDate || null,
      items: fd.items as never,
      taxable_amount: gst.taxableAmount,
      gst_type: fd.gstType,
      tax_rate: fd.taxRate,
      cgst: gst.cgst,
      sgst: gst.sgst,
      igst: gst.igst,
      shipping_charges: fd.shippingCharges,
      other_charges: fd.otherCharges,
      total: billTotal,
      notes: fd.notes.trim(),
      reference_number: fd.referenceNumber.trim(),
      freight_taxable: fd.freightTaxable,
      scan_path: fd.scanPath ?? null,
      created_by: user.email,
    })
    .select()
    .single();
  if (error) return serverErrorResponse(error);

  const ledgerRows = fd.items
    .filter((i) => purchaseItemId(i as PurchaseLineItem) && i.qty > 0)
    .map((i) => ({
      item_type: purchaseItemType(i as PurchaseLineItem),
      item_id: purchaseItemId(i as PurchaseLineItem),
      movement: i.qty,
      note: `Bill ${fd.billNumber}`,
      created_by: user.email,
    }));
  const { error: ledgerError } = await db.rpc("replace_inventory_ledger", {
    p_ref_type: "purchase",
    p_ref_id: data.id,
    p_rows: ledgerRows,
  });
  if (ledgerError) return NextResponse.json({ error: ledgerError.message }, { status: 500 });

  // Stock just arrived: tell staff which customers may want the finished products on this bill. Only for a new
  // bill — saving an edit re-posts every line, which would re-announce stock that arrived earlier.
  const arrivedProductIds = fd.items.filter((i) => i.qty > 0 && purchaseItemType(i as PurchaseLineItem) === "product").map((i) => purchaseItemId(i as PurchaseLineItem)).filter((x): x is string => !!x);
  if (isNew && arrivedProductIds.length) after(() => notifyStockMatches(db, arrivedProductIds).catch(() => undefined));

  await logAction(supabase, user.email, isNew ? `Bill received: ${fd.billNumber}` : `Bill updated: ${fd.billNumber}`, null, `₹${billTotal}`);
  return NextResponse.json({ bill: data });
}
