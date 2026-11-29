import type { Employee, OrderLight } from "@/lib/types";

/** orders.tailor stores an employee id (see add_tailor_piece_rate.sql — every tailor field in
 *  the app was upgraded from a free-text name match to a real id).
 *
 *  Forensic audit fix (2026-11, Phase 2 Medium finding): a cancelled order used to still count
 *  toward both commission and the employee commission report — the one place in this file that
 *  didn't honor `cancelledAt`, unlike `computePieceRatePay` (piece-rate.ts) and every other
 *  revenue-bearing calculation in the app (see use-reports-data.ts's own cancelled-order
 *  filtering note). An order voided after being booked is not revenue; it shouldn't earn a sales
 *  commission either. */
export function ordersForEmployee<T extends Pick<OrderLight, "tailor" | "cancelledAt">>(employee: Employee, orders: T[]): T[] {
  return orders.filter((o) => o.tailor === employee.id && !o.cancelledAt);
}

export function computeCommission(employee: Employee, orders: OrderLight[]): { attributedOrders: number; attributedValue: number; commission: number } {
  const attributed = ordersForEmployee(employee, orders);
  const attributedValue = attributed.reduce((s, o) => s + (o.total || 0), 0);
  let commission = 0;
  if (employee.commissionType === "percent_of_sales") {
    commission = (attributedValue * employee.commissionRate) / 100;
  } else if (employee.commissionType === "flat_per_order") {
    commission = attributed.length * employee.commissionRate;
  }
  return { attributedOrders: attributed.length, attributedValue, commission };
}
