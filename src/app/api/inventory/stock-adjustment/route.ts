import { NextResponse } from "next/server";
import { serverErrorResponse } from "@/lib/server-error";
import { z } from "zod";
import { getServerUser } from "@/lib/auth-server";
import { createServiceClient } from "@/lib/supabase/service";
import { logAction } from "@/lib/logging";

const bodySchema = z.object({
  itemType: z.enum(["raw_material", "product"]),
  itemId: z.string(),
  itemName: z.string(),
  movement: z.number().refine((n) => n !== 0, "Enter a non-zero quantity"),
  note: z.string().default(""),
});

/** Manual stock correction — the only ledger write path exposed directly to users in Phase 1.
 *  Previously ran entirely client-side with no permission check, meaning any authenticated
 *  user — including a tailor whose manageInventory is explicitly false — could fabricate or
 *  erase stock. */
export async function POST(request: Request) {
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!user.perms.adjustStock) return NextResponse.json({ error: "No permission to adjust stock" }, { status: 403 });

  const db = createServiceClient();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  const fd = parsed.data;

  const { error } = await db.from("inventory_ledger").insert({
    item_type: fd.itemType,
    item_id: fd.itemId,
    movement: fd.movement,
    ref_type: "adjustment",
    note: fd.note.trim(),
    created_by: user.email,
  });
  if (error) return serverErrorResponse(error);

  await logAction(supabase, user.email, `Stock adjustment: ${fd.itemName} (${fd.movement > 0 ? "+" : ""}${fd.movement})`, null, fd.note);
  return NextResponse.json({ ok: true });
}
