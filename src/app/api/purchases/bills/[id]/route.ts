import { NextResponse } from "next/server";
import { serverErrorResponse } from "@/lib/server-error";
import { getServerUser } from "@/lib/auth-server";
import { createServiceClient } from "@/lib/supabase/service";
import { logAction } from "@/lib/logging";

/**
 * Delete a purchase bill.
 *
 * H-3: Deleting a bill that has vendor payments would leave orphaned payment
 * records. Reject the delete — user must clear payments and credits first.
 */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!user.perms.managePurchases) return NextResponse.json({ error: "No permission to delete bills" }, { status: 403 });

  const db = createServiceClient();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const { data: bill } = await db
    .from("purchase_bills")
    .select("bill_number")
    .eq("id", id)
    .maybeSingle();

  // Both guard queries below check their error rather than only their data. A discarded error
  // meant `null` data, which reads as "no payments" / "no credits" — so a transient read
  // failure let the delete through, taking the purchase ledger rows with it and leaving
  // vendor_payments / vendor_credits rows pointing at a bill that no longer exists. The POST
  // route's edit guard already fails closed for exactly this reason.
  const { data: payments, error: paymentsError } = await db
    .from("vendor_payments")
    .select("id")
    .eq("bill_id", id)
    .limit(1);
  if (paymentsError) return NextResponse.json({ error: `Couldn't check this bill's payments — ${paymentsError.message}` }, { status: 500 });

  if (payments && payments.length > 0) {
    return NextResponse.json(
      { error: "This bill has payments recorded. Delete all payments first, then delete the bill." },
      { status: 409 }
    );
  }

  const { data: credits, error: creditsError } = await db
    .from("vendor_credits")
    .select("id")
    .eq("bill_id", id)
    .limit(1);
  if (creditsError) return NextResponse.json({ error: `Couldn't check this bill's credits — ${creditsError.message}` }, { status: 500 });

  if (credits && credits.length > 0) {
    return NextResponse.json(
      { error: "This bill has vendor credits. Delete the credits first, then delete the bill." },
      { status: 409 }
    );
  }

  await db.from("inventory_ledger").delete().eq("ref_type", "purchase").eq("ref_id", id);

  const { error } = await db.from("purchase_bills").delete().eq("id", id);
  if (error) return serverErrorResponse(error);

  await logAction(supabase, user.email, `Bill deleted: ${bill?.bill_number ?? id}`);
  return NextResponse.json({ ok: true });
}
