import { NextResponse } from "next/server";
import { serverErrorResponse } from "@/lib/server-error";
import { z } from "zod";
import { getServerUser } from "@/lib/auth-server";
import { createServiceClient } from "@/lib/supabase/service";
import { logAction } from "@/lib/logging";

const bodySchema = z.object({ ids: z.array(z.string().uuid()).min(1) });

/** Bulk-delete products. Previously ran entirely client-side with no permission check and no
 *  stock-history guard — see the single-product DELETE route's comment. Any product in the
 *  batch with ledger history is skipped rather than failing the whole batch. */
export async function POST(request: Request) {
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!user.perms.deleteInventory) return NextResponse.json({ error: "No permission to delete inventory items" }, { status: 403 });

  const db = createServiceClient();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  const { ids } = parsed.data;

  // The error is checked, not discarded: on a failed read `ledgerRows` is null, so blockedIds
  // is empty and every product in the batch — stock history and all — gets deleted, with the
  // response still reporting success.
  const { data: ledgerRows, error: ledgerError } = await db.from("inventory_ledger").select("item_id").eq("item_type", "product").in("item_id", ids);
  if (ledgerError) return NextResponse.json({ error: `Couldn't check stock history — ${ledgerError.message}` }, { status: 500 });
  const blockedIds = new Set((ledgerRows || []).map((r) => r.item_id));
  const deletableIds = ids.filter((id) => !blockedIds.has(id));

  if (deletableIds.length > 0) {
    const { error } = await db.from("products").delete().in("id", deletableIds);
    if (error) return serverErrorResponse(error);
    await logAction(supabase, user.email, `${deletableIds.length} product(s) deleted`);
  }

  return NextResponse.json({ deleted: deletableIds.length, skipped: blockedIds.size });
}
