import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { normalizeMaterials } from "@/lib/order-materials";
import { getServerUser } from "@/lib/auth-server";
import { createServiceClient } from "@/lib/supabase/service";
import { mapOrderRow } from "@/lib/types";
import { newOrderId, customerIdFromMobile, deriveBalance, fmtNow, computeEarnPoints, computeRedemption, REFERRAL_BONUS_POINTS, isValidManualOrderNumber } from "@/lib/business-rules";
import { logAction, resolveActingUserName } from "@/lib/logging";
import { awardLoyaltyPoints } from "@/lib/loyalty";
import { getLoyaltyConfig } from "@/lib/settings";
import type { ModuleEntitlements } from "@/lib/entitlements";
import type { Database, Json } from "@/lib/supabase/database.types";
import { getCachedAppSetting } from "@/lib/supabase/app-settings-cache";
import { DEFAULT_DOCUMENT_NUMBERING, formatDocNumber, periodKeyFor, type DocumentNumberingSettings } from "@/lib/document-numbering";
import { getProfiles, upsertProfile, toJson } from "@/lib/measurement-profiles";
import { migrateOrderImages } from "@/lib/supabase/media-storage";
import { canActOnLead } from "@/lib/targets-server";
import { defaultSalesPerson } from "@/lib/sales-person";

const garmentSchema = z.object({
  type: z.string().min(1),
  lining: z.string().optional(),
  no: z.number().optional(),
  amount: z.number().optional(),
  /** Per-garment production checklist (cutting/stitching/finishing/ready) — see src/lib/garment-checklist.ts. */
  checklist: z.record(z.string(), z.boolean()).optional(),
  /** One entry per unit for a qty>1 line — see src/lib/garment-checklist.ts. */
  pieces: z
    .array(
      z.object({
        checklist: z.record(z.string(), z.boolean()).optional(),
        label: z.string().optional(),
      })
    )
    .optional(),
  /** Employee id of whoever will stitch this garment — drives tailor piece-rate pay. */
  tailor: z.string().optional(),
  /** Stable id carrying a garment's identity across edits (e.g. for the production checklist). */
  lineId: z.string().optional(),
  /** What the tailor is paid for this garment — a plain figure entered on the order (see the
   *  order form's Tailor Payable field), not server-computed. Stripped below for the tailor
   *  role regardless of what's sent. */
  payableAmount: z.number().min(0).optional(),
});

const bodySchema = z.object({
  name: z.string().min(1),
  mobile: z.string().min(1),
  inDate: z.string().optional().default(""),
  deliveryDate: z.string().optional().default(""),
  inTime: z.string().optional().default(""),
  deliveryTime: z.string().optional().default(""),
  garments: z.array(garmentSchema).default([]),
  total: z.number().min(0),
  advance: z.number().min(0).default(0),
  tailor: z.string().optional().default(""),
  special: z.string().optional().default(""),
  /** Raw materials this order needs and which have already arrived — see src/lib/order-materials.ts. */
  materials: z.array(z.object({ key: z.string(), label: z.string().max(40).optional(), received: z.boolean() })).max(12).optional().default([]),
  materialsNote: z.string().max(300).optional().default(""),
  measurements: z.record(z.string(), z.unknown()).optional().default({}),
  images: z.array(z.string()).optional().default([]),
  audios: z.array(z.string()).optional().default([]),
  videos: z.array(z.string()).optional().default([]),
  /** Redeem the customer's loyalty points against this order's balance at creation. */
  usePoints: z.boolean().optional().default(false),
  orderType: z.enum(["new", "alteration"]).optional().default("new"),
  paymentMethod: z.string().optional(),
  bookingSource: z.string().optional().default(""),
  fabricCost: z.number().min(0).optional().default(0),
  otherCost: z.number().min(0).optional().default(0),
  /** Referral coupon code to redeem against this order's balance at creation. */
  couponCode: z.string().optional(),
  /** Manual override for the order's id/number — leave unset for the usual auto-generated or
   *  sequential (Document Numbering) behavior. Only meaningful on create. */
  orderNumber: z.string().optional(),
  /** Links this order to sibling orders from the same "split into one order per garment"
   *  submission (see the New Order form's split checkbox) — client-generated, shared across
   *  every order in that one submission. Absent for a normal, non-split order. */
  groupId: z.string().optional(),
  /** Targets module: the lead this order was created from — credits the sale to the lead's owner. */
  leadId: z.string().uuid().nullish(),
  /** Who made the sale (an employee id; null = nobody on purpose). Left out, it defaults to the lead's owner, else the person
   *  recording the order — see src/lib/sales-person.ts. Needs add_order_sales_person.sql. */
  salesPersonId: z.string().uuid().nullable().optional(),
  /** Which of the customer's saved measurement profiles (if any) `measurements` above was
   *  loaded from — see src/lib/measurement-profiles.ts. Both absent for a customer with no
   *  profiles, or when staff didn't pick one. */
  measurementProfileId: z.string().optional(),
  measurementProfileName: z.string().optional(),
  /** How to persist `measurements` back onto the customer: "profile" upserts it into the named
   *  profile (measurementProfileId/Name required), "flat" keeps the legacy overwrite-only-field
   *  behavior, "skip" saves the order's own measurements without touching the customer record at
   *  all (a one-off). Defaults to "flat" so existing clients that don't send this keep working
   *  exactly as before. */
  measurementSaveMode: z.enum(["profile", "flat", "skip"]).optional().default("flat"),
  expenses: z
    .array(
      z.object({
        category: z.string().min(1),
        qty: z.number().min(0).optional(),
        unit: z.string().optional(),
        rate: z.number().min(0).optional(),
        amount: z.number().min(0),
      })
    )
    .optional()
    .default([]),
});

/**
 * Order creation, ported from `_handleSave()` new-order path, Stitching_Manager_Pro_v16.html
 * ~line 16985-17020. Server-side so the loyalty rules and the "don't overwrite an existing
 * customer's loyalty data" guard (BUG-8) run atomically with the insert, and so the
 * redemption amount is computed from the customer's real balance rather than trusting the client.
 */
export async function POST(request: Request) {
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!user.perms.addOrder) return NextResponse.json({ error: "No permission to add orders" }, { status: 403 });

  const db = createServiceClient();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  const fd = parsed.data;

  // Cost/profitability data is internal-only, gated to the same viewFinancialReports permission
  // as the order form's Costs section and the Order Profitability report — a caller without it
  // can't smuggle cost figures in even though the rest of the order payload is otherwise accepted.
  if (!user.perms.viewFinancialReports) {
    fd.fabricCost = 0;
    fd.otherCost = 0;
    fd.expenses = [];
  }

  // Tailor payable is compensation data — a tailor role must never set their own pay, even by
  // crafting a request directly (the field is hidden in the order form's UI for that role, but
  // that alone is not enforcement). Everyone else (sales/manager/admin) may set it.
  if (user.role === "tailor") {
    fd.garments = fd.garments.map((g) => ({ ...g, payableAmount: undefined }));
  }

  // Sequential numbering (Settings > Document Numbering) — falls back to the random SOR-xxxxx
  // id when disabled. Either way this becomes the order's real primary key, so it's resolved
  // before anything else touches the row. A manually-typed orderNumber overrides both: the
  // person creating the order explicitly asked for it (matching an old system's numbering, a
  // one-off exception, etc.), so it wins over whatever auto-numbering is configured.
  let id = newOrderId();
  if (fd.orderNumber?.trim()) {
    const manualId = fd.orderNumber.trim();
    if (!isValidManualOrderNumber(manualId)) {
      return NextResponse.json(
        { error: "Order number can only contain letters, numbers, dots, dashes and underscores (no spaces or slashes)." },
        { status: 400 }
      );
    }
    const { data: existing } = await db.from("orders").select("id").eq("id", manualId).maybeSingle();
    if (existing) return NextResponse.json({ error: `Order number ${manualId} is already in use.` }, { status: 409 });
    id = manualId;
  } else {
    const { data: numberingSetting } = await db.from("app_settings").select("value").eq("key", "documentNumbering").maybeSingle();
    const numbering: DocumentNumberingSettings = { ...DEFAULT_DOCUMENT_NUMBERING, ...((numberingSetting?.value as Partial<DocumentNumberingSettings>) || {}) };
    const orderNumberFmt = numbering.stitchingOrder;
    if (orderNumberFmt.enabled) {
      const parsedDate = fd.inDate ? new Date(fd.inDate) : new Date();
      const year = isNaN(parsedDate.getTime()) ? new Date().getFullYear() : parsedDate.getFullYear();
      const { data: nextNumber, error: seqError } = await db.rpc("next_document_number", {
        p_doc_type: "stitching_order",
        p_period_key: periodKeyFor(orderNumberFmt, year),
        p_start: orderNumberFmt.startNumber,
      });
      if (seqError) return NextResponse.json({ error: seqError.message }, { status: 500 });
      id = formatDocNumber(orderNumberFmt, nextNumber, year);
    }
  }
  const userName = await resolveActingUserName(db, user);
  const loyaltyCfg = await getLoyaltyConfig(supabase);

  // ── Loyalty redemption at creation ──────────────────────────────────────────
  // The discount reduces the BALANCE, never the total (total is the real garment cost —
  // old app comment at line ~10408). We fold it into `advance` rather than storing a
  // separate balance, because balance is always derived as total − advance everywhere
  // else; the "🎁 ₹N loyalty pts" marker in the history line is what lets
  // loyaltyDiscountOf() subtract it back out of collected revenue.
  // H4: reject advance > total before any computation — prevent silent overpayment.
  if (fd.advance > fd.total) {
    return NextResponse.json({ error: `Advance (₹${fd.advance}) cannot exceed total (₹${fd.total})` }, { status: 400 });
  }

  const cashAdvance = Math.round(fd.advance);
  let ptDiscount = 0;
  let ptsToRedeem = 0;

  if (fd.usePoints && loyaltyCfg.enabled) {
    const { data: custRow } = await db
      .from("customers")
      .select("loyalty_points")
      .eq("id", customerIdFromMobile(fd.mobile))
      .maybeSingle();
    const availablePoints = custRow?.loyalty_points || 0;
    const balanceBeforePoints = deriveBalance(fd.total, cashAdvance);
    const redemption = computeRedemption(availablePoints, balanceBeforePoints, loyaltyCfg);
    if (redemption.canRedeem) {
      // C1: atomically reserve loyalty points before inserting the order so two concurrent
      // orders for the same customer can't both claim the same points balance.
      const { data: reserved } = await db.rpc("reserve_loyalty_discount", {
        p_mobile: fd.mobile,
        p_pts_to_redeem: redemption.ptsToRedeem,
        p_order_id: id,
        p_note: `Redeemed for ₹${redemption.maxPtDiscount} discount`,
      });
      if (reserved) {
        ptDiscount = redemption.maxPtDiscount;
        ptsToRedeem = redemption.ptsToRedeem;
      }
      // If not reserved (concurrent order won the race), proceed without discount — no error.
    }
  }

  // ── Referral coupon redemption at creation ──────────────────────────────────
  // Same shape as loyalty redemption above: reserve atomically before the order exists (the
  // discount must be known to compute advance/balance below), release on insert failure.
  let couponDiscount = 0;
  let redeemedCouponCode: string | null = null;
  let couponReferrerMobile: string | null = null;
  let couponReferrerName: string | null = null;
  if (fd.couponCode?.trim()) {
    const code = fd.couponCode.trim().toUpperCase();
    const { data: redeemedRows, error: couponError } = await db.rpc("redeem_referral_coupon", { p_code: code, p_order_id: id });
    if (couponError) {
      const msg = couponError.message.includes("COUPON_NOT_FOUND")
        ? "That coupon code wasn't found"
        : couponError.message.includes("COUPON_ALREADY_REDEEMED")
          ? "That coupon has already been used"
          : couponError.message.includes("COUPON_EXPIRED")
            ? "That coupon has expired"
            : couponError.message;
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    const redeemed = redeemedRows?.[0];
    if (redeemed) {
      couponDiscount = redeemed.discount_amount || 0;
      redeemedCouponCode = redeemed.code;
      couponReferrerMobile = redeemed.referrer_mobile;
      couponReferrerName = redeemed.referrer_name;
    }
  }

  const advance = Math.min(cashAdvance + ptDiscount + couponDiscount, fd.total);
  const balance = deriveBalance(fd.total, advance);

  const historyLine =
    `📥 Received — ${fmtNow()} by ${userName}` +
    (cashAdvance > 0 && fd.paymentMethod ? ` · 💳 ${fd.paymentMethod}` : "") +
    (ptDiscount > 0 ? ` · 🎁 ₹${ptDiscount} loyalty pts applied` : "") +
    (couponDiscount > 0 ? ` · 🎟️ ₹${couponDiscount} referral coupon applied` : "");

  // Points/coupon were already reserved above. The order doesn't exist yet at this point in
  // either failure path below, so nothing will ever consume that reservation — hand it back,
  // otherwise a failed create silently burns the customer's balance/coupon. Takes the
  // service-role client as a parameter (rather than closing over the outer `db`) purely so
  // TypeScript keeps its already-checked non-null narrowing across the call.
  async function releaseReservations(svc: SupabaseClient<Database>) {
    if (ptsToRedeem > 0) {
      await svc.rpc("refund_loyalty_discount", {
        p_mobile: fd.mobile,
        p_pts: ptsToRedeem,
        p_order_id: id,
        p_note: "Order creation failed — redemption reversed",
      });
    }
    if (redeemedCouponCode) {
      await svc.rpc("release_referral_coupon", { p_code: redeemedCouponCode });
    }
  }

  // Order-media Storage migration, Phase 1 (see supabase/migrations/create_order_media_storage_bucket.sql):
  // uploads every raw base64 photo to Storage and stores its object path instead. `id` is
  // already final at this point, so it's safe to use as the object path prefix.
  let migratedImages: string[];
  try {
    migratedImages = await migrateOrderImages(db, id, fd.images);
  } catch (e) {
    await releaseReservations(db);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not save attached photos" }, { status: 500 });
  }

  // Targets module: an order made from a lead is credited to that lead's owner. Only attached
  // when the lead really exists, and lead_id is only written when there is one, so shops that
  // haven't switched the module on (or run its migration) are completely unaffected.
  let leadId: string | null = null;
  let leadOwnerId: string | null = null;
  if (fd.leadId) {
    // The lead must be one this user is allowed to work on in Targets — otherwise anyone who can add an order could
    // win somebody else's lead (and credit the sale to its owner) just by sending its id.
    const { data: leadRow } = await db.from("leads").select("id, assigned_employee_id, created_by").eq("id", fd.leadId).maybeSingle();
    leadId = leadRow && canActOnLead(user, leadRow) ? leadRow.id : null;
    leadOwnerId = leadId ? leadRow?.assigned_employee_id ?? null : null;
  }

  // Who the sale is credited to. Only an active employee can be named; a default that points at a
  // deactivated one is dropped rather than failing the order.
  let salesPersonId = defaultSalesPerson({ sent: fd.salesPersonId, leadOwnerId, userEmployeeId: user.employeeId });
  if (salesPersonId) {
    const { data: emp } = await db.from("employees").select("id, active").eq("id", salesPersonId).maybeSingle();
    if (!emp?.active) {
      if (fd.salesPersonId) {
        await releaseReservations(db);
        return NextResponse.json({ error: "The chosen sales person isn't an active staff member" }, { status: 400 });
      }
      salesPersonId = null;
    }
  }

  const orderRow: Database["public"]["Tables"]["orders"]["Insert"] = {
      ...(leadId ? { lead_id: leadId } : {}),
      id,
      name: fd.name,
      mobile: fd.mobile,
      in_date: fd.inDate,
      delivery_date: fd.deliveryDate,
      in_time: fd.inTime || null,
      delivery_time: fd.deliveryTime || null,
      garments: fd.garments,
      total: fd.total,
      advance,
      balance,
      tailor: fd.tailor,
      status: "received",
      special: fd.special,
      materials: normalizeMaterials(fd.materials) as unknown as Json,
      materials_note: fd.materialsNote.trim(),
      history: [historyLine],
      measurements: fd.measurements as Json,
      images: migratedImages,
      audios: fd.audios,
      videos: fd.videos,
      order_type: fd.orderType,
      booking_source: fd.bookingSource,
      fabric_cost: fd.fabricCost,
      other_cost: fd.otherCost,
      group_id: fd.groupId || null,
      measurement_profile_id: fd.measurementProfileId || null,
      measurement_profile_name: fd.measurementProfileName || null,
  };
  // Written only when there is someone to credit, like lead_id above, so a shop that hasn't run
  // add_order_sales_person.sql yet can still take orders: if the column turns out not to exist,
  // the order is saved again without it rather than refused.
  let { data: insertedRow, error: insertError } = await db
    .from("orders")
    .insert({ ...orderRow, ...(salesPersonId ? { sales_person_id: salesPersonId } : {}) })
    .select("*")
    .single();
  if (insertError && salesPersonId && /sales_person_id/.test(insertError.message)) {
    ({ data: insertedRow, error: insertError } = await db.from("orders").insert(orderRow).select("*").single());
  }
  if (insertError || !insertedRow) {
    await releaseReservations(db);
    return NextResponse.json({ error: insertError?.message || "Insert failed" }, { status: 500 });
  }

  let paymentLedgerWarning: string | undefined;
  // An order can start with a nonzero advance paid at booking, entirely separate from the
  // dedicated payment route (record_order_payment) — without this, every order created with an
  // upfront advance would have that money sitting in orders.advance with no ledger row behind
  // it, the exact gap order_payments exists to close. Same non-atomic-child-insert reasoning as
  // stitching expenses below: a failure here doesn't fail the whole request (the order and its
  // real advance/balance already exist), just gets logged.
  if (advance > 0) {
    const { error: paymentError } = await db.from("order_payments").insert({
      order_id: id,
      amount: cashAdvance,
      pt_discount: ptDiscount + couponDiscount,
      pts_redeemed: ptsToRedeem,
      method: fd.paymentMethod || "Cash",
      note: "Initial advance at booking",
      created_by: user.email,
    });
    if (paymentError) {
      await logAction(supabase, user.email, `⚠️ Initial advance payment record not saved for order ${id}`, id, paymentError.message);
      // Must be surfaced, not just logged. The order and its advance already exist, so failing
      // the request would be wrong — but staying silent leaves money recorded in orders.advance
      // with no ledger row: invisible in the Payments section, undeletable, and blocking the
      // order from ever being deleted. The user has to know to re-record it.
      paymentLedgerWarning = `Order saved, but the ₹${cashAdvance} advance could not be recorded in the payments ledger. Open the order and add the payment again, or it won't appear in payment reports.`;
    }
  }

  // Stitching expenses attach to the order id that was just assigned above — can't be inserted
  // atomically with the order itself (separate table), but a failure here doesn't fail the
  // whole request since the order already exists; logged instead, same pattern as the
  // customer-sync step below.
  if (fd.expenses.length > 0) {
    const { error: expensesError } = await db.from("order_expenses").insert(
      fd.expenses.map((e) => ({
        order_id: id,
        category: e.category,
        qty: e.qty ?? null,
        unit: e.unit ?? null,
        rate: e.rate ?? null,
        amount: e.amount,
        created_by: user.email,
      }))
    );
    if (expensesError) {
      await logAction(supabase, user.email, `⚠️ Stitching expenses not saved for order ${id}`, id, expensesError.message);
    }
  }

  // fd.tailor is now an employee id, not a name — dropped from this detail string rather than
  // resolved (would need an extra query for a cosmetic log line); the order's own detail page
  // already shows the tailor's name.
  await logAction(supabase, user.email, `📋 New order created: ${fd.name}`, id, `₹${fd.total}`);

  // C3: loyalty side-effects run after the order INSERT has committed. Any failure must
  // NOT propagate as HTTP 500 (client would retry and create a duplicate order). Log and
  // return a warning instead.
  // C1: redemption points were already deducted by reserve_loyalty_discount above, so we
  // skip the awardLoyaltyPoints redemption call (it would double-deduct).
  // H5: earn points on the net amount actually paid (total - ptDiscount - couponDiscount), not gross total.
  if (loyaltyCfg.enabled) {
    try {
      if (balance === 0) {
        const netTotal = Math.max(0, fd.total - ptDiscount - couponDiscount);
        const earnPts = computeEarnPoints(netTotal, loyaltyCfg);
        if (earnPts > 0) {
          await awardLoyaltyPoints(db, fd.mobile, fd.name, earnPts, "earn", id, `Order paid in full ₹${fd.total}`);
        }
      }
    } catch (loyaltyErr) {
      await logAction(supabase, user.email, `⚠️ Loyalty earn failed for ${id} — manual correction needed`, id, String(loyaltyErr));
    }
  }

  // Referral bonus — credited to whoever issued the coupon, independent of the loyalty program
  // toggle above (a referral reward is a separate mechanic from points-per-rupee-spent).
  if (couponReferrerMobile) {
    try {
      await awardLoyaltyPoints(db, couponReferrerMobile, couponReferrerName || "", REFERRAL_BONUS_POINTS, "referral", id, `Referral coupon redeemed by ${fd.name}`);
    } catch (referralErr) {
      await logAction(supabase, user.email, `⚠️ Referral bonus failed for ${id} — manual correction needed`, id, String(referralErr));
    }
  }

  // Fix #8: guard duplicate mobile — don't overwrite an existing customer's name or loyalty data.
  // The order itself already saved successfully above, so a failure here doesn't fail the
  // request — but it must not be swallowed silently, or the customer's measurements/loyalty
  // seed record can go missing with no trace. Logged to Activity Log so it's visible.
  const { data: existingCustomer, error: lookupError } = await db
    .from("customers")
    .select("id, name, measurements, measurement_profiles, created_at")
    .eq("mobile", fd.mobile)
    .maybeSingle();

  let customerSyncError = lookupError?.message;
  if (!lookupError) {
    if (existingCustomer) {
      if (fd.measurementSaveMode === "skip") {
        // One-off order — leave the customer's saved measurements/profiles untouched entirely.
      } else if (fd.measurementSaveMode === "profile" && fd.measurementProfileName) {
        const profiles = getProfiles({
          measurements: (existingCustomer.measurements as Record<string, unknown>) || {},
          measurementProfiles: Array.isArray(existingCustomer.measurement_profiles) ? (existingCustomer.measurement_profiles as never) : [],
          createdAt: existingCustomer.created_at,
        });
        const nextProfiles = upsertProfile(profiles, {
          id: fd.measurementProfileId,
          name: fd.measurementProfileName,
          values: fd.measurements as Record<string, string>,
        });
        const { error } = await db.from("customers").update({ measurement_profiles: toJson(nextProfiles) }).eq("id", existingCustomer.id);
        customerSyncError = error?.message;
      } else {
        const { error } = await db.from("customers").update({ measurements: fd.measurements as Json }).eq("id", existingCustomer.id);
        customerSyncError = error?.message;
      }
    } else {
      const { error } = await db.from("customers").insert({
        id: customerIdFromMobile(fd.mobile),
        name: fd.name,
        mobile: fd.mobile,
        measurements: fd.measurements as Json,
        loyalty_points: 0,
        total_points_earned: 0,
        loyalty_history: [],
      });
      customerSyncError = error?.message;
    }
  }
  if (customerSyncError) {
    await logAction(supabase, user.email, `⚠️ Customer record not synced for order ${id}`, id, customerSyncError);
  }

  // Soft usage-cap warning — never blocks the order, which has already been created above.
  let limitWarning: string | undefined;
  const entValue = await getCachedAppSetting(db, "moduleEntitlements");
  const maxOrders = (entValue as ModuleEntitlements | null)?.limits?.maxOrdersPerMonth;
  if (maxOrders != null) {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);
    const { count } = await db.from("orders").select("id", { count: "exact", head: true }).gte("created_at", startOfMonth.toISOString());
    if (count != null && count >= maxOrders) {
      limitWarning = `You've reached your plan's order limit (${count}/${maxOrders} this month). Contact us to upgrade.`;
    }
  }

  // Mark the lead Won now that its order exists. Conditional on "no order yet" so a second order
  // from the same lead never overwrites the first link; failure here never fails the order.
  if (leadId) {
    try {
      const { data: linked } = await db
        .from("leads")
        .update({ stage: "won", won_at: new Date().toISOString(), won_value: fd.total, likely_to_close: false, order_id: id, lost_at: null, lost_reason: "", updated_at: new Date().toISOString() })
        .eq("id", leadId)
        .is("order_id", null)
        .select("id");
      if (linked?.length) await db.from("lead_activities").insert({ lead_id: leadId, kind: "stage_change", body: `Won — order ${id} created`, created_by: user.email });
    } catch {
      /* the order is already saved; the lead link is best-effort */
    }
  }

  return NextResponse.json({ order: mapOrderRow(insertedRow), ptDiscount, ptsToRedeem, limitWarning, paymentLedgerWarning });
}
