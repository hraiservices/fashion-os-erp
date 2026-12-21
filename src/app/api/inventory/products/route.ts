import { NextResponse } from "next/server";
import { serverErrorResponse } from "@/lib/server-error";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getServerUser } from "@/lib/auth-server";
import { createServiceClient } from "@/lib/supabase/service";
import { logAction } from "@/lib/logging";
import { genBarcode, type ItemType } from "@/lib/inventory";
import { migrateProductImage } from "@/lib/supabase/product-media-storage";

const bomLineSchema = z.object({
  rawMaterialId: z.string(),
  qtyRequired: z.number(),
});

const bodySchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, "Name is required"),
  sku: z.string().min(1),
  category: z.string().default(""),
  sellingPrice: z.number().min(0),
  costPrice: z.number().min(0),
  taxRate: z.number().min(0),
  lowStockAlert: z.number().min(0).default(0),
  notes: z.string().default(""),
  createdAt: z.string().min(1).optional(),
  bom: z.array(bomLineSchema).default([]),
  openingStock: z.number().optional(),
  barcode: z.string().optional(),
  size: z.string().optional(),
  color: z.string().optional(),
  fabric: z.string().optional(),
  pattern: z.string().optional(),
  occasion: z.string().optional(),
  brand: z.string().optional(),
  imageDataUrl: z.string().nullable().optional(),
});

/**
 * Create/update a product (+ its bill-of-materials + opening stock). Previously ran entirely
 * client-side (useSaveProduct) with no permission check at all — any authenticated user,
 * including roles with manageInventory explicitly false, could create/rewrite product prices,
 * cost, and BOM.
 */
export async function POST(request: Request) {
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!user.perms.manageInventory) return NextResponse.json({ error: "No permission to manage inventory" }, { status: 403 });

  const db = createServiceClient();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  const fd = parsed.data;
  const isNew = !fd.id;
  // Resolved up front (rather than left to the products.id column default) so it's known
  // before the image upload below needs it as the Storage object path's prefix.
  const id = fd.id || randomUUID();

  // Order-media-style Storage migration for product photos (see
  // supabase/migrations/create_product_media_storage_bucket.sql): uploads a raw base64 photo to
  // Storage and stores its object path instead. An entry that's already a Storage path (a
  // previous save already migrated it) passes through untouched.
  let migratedImageDataUrl: string | null;
  try {
    migratedImageDataUrl = await migrateProductImage(db, id, fd.imageDataUrl ?? null);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not save product image" }, { status: 500 });
  }

  // genBarcode() is a timestamp-tail + 3-random-digit code — a same-millisecond collision is
  // rare but genuinely possible (e.g. two terminals adding a product back-to-back, or a bulk
  // import). The `barcode` column has a real UNIQUE constraint (add_product_barcode.sql), so a
  // collision can't silently corrupt data, but without a retry it previously surfaced as a raw
  // Postgres constraint-violation message to a shop-floor user. Only auto-regenerate when the
  // client didn't supply an explicit barcode — a user-entered/pre-printed code that collides is
  // a real duplicate they need to know about, not something to silently paper over.
  const explicitBarcode = fd.barcode?.trim();
  const upsertOnce = () =>
    db
      .from("products")
      .upsert({
        id,
        name: fd.name.trim(),
        sku: fd.sku.trim(),
        category: fd.category.trim(),
        selling_price: fd.sellingPrice,
        cost_price: fd.costPrice,
        tax_rate: fd.taxRate,
        low_stock_alert: fd.lowStockAlert,
        notes: fd.notes.trim(),
        barcode: explicitBarcode || genBarcode(),
        size: fd.size || null,
        color: fd.color || null,
        fabric: fd.fabric || null,
        pattern: fd.pattern || null,
        occasion: fd.occasion || null,
        brand: fd.brand?.trim() || null,
        image_data_url: migratedImageDataUrl,
        created_at: fd.createdAt || undefined,
      })
      .select()
      .single();

  let result = await upsertOnce();
  for (let attempt = 0; attempt < 2 && result.error && !explicitBarcode && result.error.code === "23505"; attempt++) {
    result = await upsertOnce();
  }
  const { data, error } = result;
  if (error) {
    // Unlike the barcode collision above (auto-generated, silently retried), a duplicate SKU is
    // something the user themselves typed — surface it plainly instead of letting it fall through
    // to serverErrorResponse's generic "Something went wrong" message, which left a shop-floor
    // user with no idea what was actually wrong.
    if (error.code === "23505" && error.message.includes("sku")) {
      return NextResponse.json({ error: `A product with SKU "${fd.sku.trim()}" already exists.` }, { status: 409 });
    }
    return serverErrorResponse(error);
  }

  // Replace BOM lines wholesale — same pattern as cost_sheet_items.
  await db.from("bill_of_materials").delete().eq("product_id", data.id);
  const bomRows = fd.bom.filter((b) => b.rawMaterialId && b.qtyRequired > 0).map((b) => ({ product_id: data.id, raw_material_id: b.rawMaterialId, qty_required: b.qtyRequired }));
  if (bomRows.length) {
    const { error: bomError } = await db.from("bill_of_materials").insert(bomRows);
    if (bomError) return NextResponse.json({ error: bomError.message }, { status: 500 });
  }

  if (isNew && fd.openingStock && fd.openingStock > 0) {
    const { error: ledgerError } = await db.from("inventory_ledger").insert({
      item_type: "product" as ItemType,
      item_id: data.id,
      movement: fd.openingStock,
      ref_type: "opening",
      note: "Opening stock",
      created_by: user.email,
    });
    if (ledgerError) return NextResponse.json({ error: ledgerError.message }, { status: 500 });
  }

  await logAction(supabase, user.email, isNew ? `Product added: ${fd.name}` : `Product updated: ${fd.name}`);
  return NextResponse.json({ product: data });
}
