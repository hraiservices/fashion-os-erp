"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { hapticSuccess, hapticError } from "@/lib/haptics";
import { rethrowFriendly } from "@/lib/error-message";
import type { Order } from "@/lib/types";
import type { MaterialItem } from "@/lib/order-materials";

/** A stitching-expense line item as submitted from the order form — server assigns id/created_by/
 *  created_at. See order_expenses table. */
export interface NewOrderExpenseInput {
  category: string;
  qty?: number;
  unit?: string;
  rate?: number;
  amount: number;
}

interface CreateOrderInput {
  name: string;
  mobile: string;
  inDate: string;
  deliveryDate: string;
  inTime?: string;
  deliveryTime?: string;
  garments: { type: string; lining?: string; no?: number; amount?: number; tailor?: string; payableAmount?: number }[];
  total: number;
  advance: number;
  tailor: string;
  special: string;
  /** Raw materials the order needs and which have arrived — see src/lib/order-materials.ts. */
  materials?: MaterialItem[];
  materialsNote?: string;
  measurements: Record<string, unknown>;
  images?: string[];
  audios?: string[];
  videos?: string[];
  usePoints?: boolean;
  orderType?: "new" | "alteration";
  paymentMethod?: string;
  bookingSource?: string;
  fabricCost?: number;
  otherCost?: number;
  couponCode?: string;
  expenses?: NewOrderExpenseInput[];
  /** Targets module: the lead this order was created from (marks it Won, credits the lead owner). */
  leadId?: string | null;
  /** Who made the sale (employee id). Leave out to let the server credit the lead's owner, else whoever is recording the order; null = nobody. */
  salesPersonId?: string | null;
  /** Manual override for the order's id/number — leave unset for the usual auto-generated or
   *  sequential (Document Numbering) behavior. */
  orderNumber?: string;
  /** Links this order to sibling orders from the same "split into one order per garment"
   *  submission — see order-form.tsx's splitIntoGroupOrders(). */
  groupId?: string;
  /** See src/lib/measurement-profiles.ts and /api/orders' bodySchema. */
  measurementProfileId?: string;
  measurementProfileName?: string;
  measurementSaveMode?: "profile" | "flat" | "skip";
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch (e) {
    rethrowFriendly(e);
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

async function patchJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch (e) {
    rethrowFriendly(e);
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

async function deleteJson<T>(url: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "DELETE" });
  } catch (e) {
    rethrowFriendly(e);
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

export function useCreateOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateOrderInput) =>
      postJson<{ order: Order; ptDiscount: number; limitWarning?: string; paymentLedgerWarning?: string }>("/api/orders", input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["orders-light"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer-by-mobile"] });
      qc.invalidateQueries({ queryKey: ["order-expenses"] });
    },
  });
}

export function useAdvanceStage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => postJson<{ order: Order; stageLogWarning?: string }>(`/api/orders/${orderId}/advance-stage`, {}),
    onSuccess: (data) => {
      hapticSuccess();
      // Rare: the stage change itself always succeeds here (it's a separate, already-committed
      // RPC) — this means only that the record of it failed to save, so the step won't show up
      // in today's Day Book or count toward the tailor's payable. See logAction()'s doc comment.
      if (data.stageLogWarning) toast.warning(data.stageLogWarning, { duration: 12_000 });
    },
    onError: () => hapticError(),
    // onSettled, not onSuccess: a 409 ("Stage was already changed by another request") means the
    // server rejected OUR view of the order, not that nothing happened — someone else's request
    // won the race. Invalidating only on success left the board showing the stage as it was
    // before that other change, so retrying "Move to Ready" kept hitting the same 409 forever,
    // with nothing on screen telling the user their card was already stale.
    onSettled: (_data, _error, orderId) => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["orders-light"] });
      qc.invalidateQueries({ queryKey: ["order", orderId] });
    },
  });
}

/** Kanban drag-and-drop: move an order to any stage, not just the next one. */
export function useSetStage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, stage }: { orderId: string; stage: string }) =>
      postJson<{ order: Order; stageLogWarning?: string }>(`/api/orders/${orderId}/set-stage`, { stage }),
    onSuccess: (data) => {
      hapticSuccess();
      // See useAdvanceStage — same rare case, same reason.
      if (data.stageLogWarning) toast.warning(data.stageLogWarning, { duration: 12_000 });
    },
    onError: () => hapticError(),
    // See useAdvanceStage — same reasoning: a conflict means the board's copy of this order is
    // stale, so it needs refetching exactly as much as a success does.
    onSettled: (_data, _error, vars) => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["orders-light"] });
      qc.invalidateQueries({ queryKey: ["order", vars.orderId] });
    },
  });
}

/** Toggles the rework flag — tag only, never moves the order's stage. */
export function useSetOrderRework() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, flag, reason }: { orderId: string; flag: boolean; reason?: string }) =>
      postJson<{ order: Order }>(`/api/orders/${orderId}/rework`, { flag, reason }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["orders-light"] });
      qc.invalidateQueries({ queryKey: ["order", vars.orderId] });
    },
  });
}

interface PaymentInput {
  orderId: string;
  amount: number;
  payMethod: string;
  note?: string;
  usePoints?: boolean;
  expectedAdvance?: number;
  /** IST calendar date ("YYYY-MM-DD") the cash was actually collected on. Absent = now. */
  date?: string;
  accountId?: string;
  reference?: string;
  /** A manual write-off applied alongside the cash amount — not real money, settles balance
   *  the same way. See /api/orders/[id]/payment/route.ts. */
  discount?: number;
}

export function useRecordPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, ...body }: PaymentInput) => postJson<{ order: Order }>(`/api/orders/${orderId}/payment`, body),
    onError: () => hapticError(),
    onSuccess: (_data, vars) => {
      hapticSuccess();
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["orders-light"] });
      qc.invalidateQueries({ queryKey: ["order", vars.orderId] });
      // Was missing — the order detail page's Payments section reads this exact key, so a
      // newly-collected payment never appeared there until a full page reload re-fetched
      // everything from scratch.
      qc.invalidateQueries({ queryKey: ["order-payments", vars.orderId] });
      qc.invalidateQueries({ queryKey: ["order-payments", "all"] });
      // Loyalty points may have been redeemed or earned — invalidate customer cache so
      // the next payment modal shows the correct available points.
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer-by-mobile"] });
    },
  });
}

/** Deletes one order_payments row and reverses its effect on the order's advance/balance
 *  (and any redeemed loyalty points) — see delete_order_payment() and the DELETE route. */
export function useDeleteOrderPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, paymentId }: { orderId: string; paymentId: string }) =>
      deleteJson<{ order: Order }>(`/api/orders/${orderId}/payments/${paymentId}`),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["orders-light"] });
      qc.invalidateQueries({ queryKey: ["order", vars.orderId] });
      qc.invalidateQueries({ queryKey: ["order-payments", vars.orderId] });
      qc.invalidateQueries({ queryKey: ["order-payments", "all"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer-by-mobile"] });
    },
  });
}

/** Creates the missing order_payments row for an order whose advance predates the payment
 *  ledger — see the route for why this doesn't touch advance/balance itself. */
export function useBackfillOrderPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => postJson<{ ok: true }>(`/api/orders/${orderId}/backfill-payment`, {}),
    onSuccess: (_data, orderId) => {
      qc.invalidateQueries({ queryKey: ["order-payments", orderId] });
      qc.invalidateQueries({ queryKey: ["order-payments", "all"] });
    },
  });
}

/**
 * Order edit — delegates to PATCH /api/orders/[id] (server route) so:
 *   • editOrder permission is enforced server-side (C4 — was bypassed before)
 *   • all fields updated atomically via edit_order() SQL RPC (C5 — history TOCTOU fix)
 *   • userEmail and timestamp come from the server session (H3, M8)
 *   • advance > total validated server-side (B5)
 * The userEmail parameter is accepted for call-site compatibility but ignored here —
 * the server resolves the authenticated user from the session cookie.
 */
/** Patch payload — order fields plus the optimistic-concurrency baseline for `advance`. */
type OrderEditPatch = Partial<Order> & { expectedAdvance?: number; expenses?: NewOrderExpenseInput[]; measurementSaveMode?: "profile" | "flat" | "skip" };

export function useUpdateOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: OrderEditPatch; userEmail?: string }) =>
      patchJson<{ order: Order }>(`/api/orders/${id}`, patch),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["orders-light"] });
      qc.invalidateQueries({ queryKey: ["order", vars.id] });
      qc.invalidateQueries({ queryKey: ["order-expenses"] });
    },
  });
}

/** Voids an order without destroying it — see /api/orders/[id]/cancel. Invalidates the same
 *  query set a delete does, because a cancelled order drops out of every list and total. */
export function useCancelOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const res = await fetch(`/api/orders/${id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to cancel order");
      return data as { ok: true };
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["orders-light"] });
      qc.invalidateQueries({ queryKey: ["order", vars.id] });
    },
  });
}

export function useDeleteOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id }: { id: string; name: string; userEmail?: string }) => {
      let res: Response;
      try {
        res = await fetch(`/api/orders/${id}`, { method: "DELETE" });
      } catch (e) {
        rethrowFriendly(e);
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      // Set only when an admin-override delete had money collected against the order — see
      // the DELETE route: that payment is converted to a customer credit rather than erased,
      // and the caller surfaces this note so it isn't silent.
      return { creditIssuedNote: data.creditIssuedNote as string | null };
    },
    onError: () => hapticError(),
    onSuccess: () => {
      hapticSuccess();
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["orders-light"] });
      // The DELETE route refunds loyalty points and reverses referral-bonus points on the
      // customer's row when the deleted order had a redemption or coupon — every sibling
      // payment mutation (useRecordPayment, useDeleteOrderPayment) already invalidates these
      // for the identical reason; this one never did.
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer-by-mobile"] });
    },
  });
}

/** Sets which raw materials an order needs / has received (lining, buttons, reels…). */
export function useSetOrderMaterials() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, materials, materialsNote }: { id: string; materials: MaterialItem[]; materialsNote: string }) =>
      patchJson<{ materials: MaterialItem[]; materialsNote: string }>(`/api/orders/${id}/materials`, { materials, materialsNote }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["orders-light"] });
      qc.invalidateQueries({ queryKey: ["order", vars.id] });
    },
  });
}

export function useRenameOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, newId }: { id: string; newId: string }) => postJson<{ order: Order }>(`/api/orders/${id}/rename`, { newId }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["orders-light"] });
      qc.invalidateQueries({ queryKey: ["order", vars.id] });
      qc.invalidateQueries({ queryKey: ["order", vars.newId] });
    },
  });
}
