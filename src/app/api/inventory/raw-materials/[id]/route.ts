import { NextResponse } from "next/server";
import { serverErrorResponse } from "@/lib/server-error";
import { getServerUser } from "@/lib/auth-server";
import { createServiceClient } from "@/lib/supabase/service";
import { logAction } from "@/lib/logging";

/**
 * Delete a raw material. Previously ran entirely client-side with no permission check and no
 * guard against deleting one with existing stock/ledger history — inventory_ledger.item_id has
 * no real FK (by design), so the row disappeared from every UI while its ledger rows stayed
 * behind forever, silently vanishing that value from the Inventory Valuation report with no
 * audit trail. Now blocks the delete if any ledger movement exists for this item at all.
 */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!user.perms.deleteInventory) return NextResponse.json({ error: "No permission to delete inventory items" }, { status: 403 });

  const db = createServiceClient();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const { data: material } = await db.from("raw_materials").select("name").eq("id", id).maybeSingle();

  const { data: ledgerRows } = await db
    .from("inventory_ledger")
    .select("id")
    .eq("item_type", "raw_material")
    .eq("item_id", id)
    .limit(1);
  if (ledgerRows && ledgerRows.length > 0) {
    return NextResponse.json(
      { error: "This raw material has stock movement history (purchases, consumption, adjustments) and cannot be deleted." },
      { status: 409 }
    );
  }

  const { error } = await db.from("raw_materials").delete().eq("id", id);
  if (error) return serverErrorResponse(error);

  await logAction(supabase, user.email, `Raw material deleted: ${material?.name ?? id}`);
  return NextResponse.json({ ok: true });
}
