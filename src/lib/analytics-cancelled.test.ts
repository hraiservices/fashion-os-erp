import { describe, it, expect } from "vitest";
import { getOrderStatusCounts, getOverdueInProduction, getDeliveredUnpaid, getReadyUncollected, getPendingOrders, getTailorPerformance } from "@/lib/analytics";
import { istDateString } from "@/lib/ist-date";
import type { Order } from "@/lib/types";

const day = (n: number) => istDateString(new Date(Date.now() + n * 86_400_000));

function order(overrides: Partial<Order>): Order {
  return {
    id: "o",
    name: "C",
    inDate: day(-10),
    deliveryDate: day(-3),
    total: 1000,
    advance: 0,
    balance: 1000,
    tailor: "t1",
    status: "stitching",
    readyAt: null,
    reworkCount: 0,
    cancelledAt: null,
    garments: [],
    ...overrides,
  } as unknown as Order;
}

const CANCELLED = new Date().toISOString();

// A cancelled order is void (cancelled_at IS NOT NULL). The reports drop it up front, so the
// dashboard cards that call these on the raw order list must drop it too — otherwise the same
// metric reads differently in the card and in the report it links to.
describe("order analytics ignore cancelled orders", () => {
  it("overdue-in-production and the status cards don't count them", () => {
    const orders = [order({ id: "a" }), order({ id: "b", cancelledAt: CANCELLED })];
    expect(getOverdueInProduction(orders).map((o) => o.id)).toEqual(["a"]);
    const counts = getOrderStatusCounts(orders);
    expect(counts.stitching).toBe(1);
    expect(counts.overdue).toBe(1);
  });

  it("delivered-unpaid, ready-uncollected and pending skip them", () => {
    const ready = new Date().toISOString();
    expect(getDeliveredUnpaid([order({ id: "a", status: "delivered" }), order({ id: "b", status: "delivered", cancelledAt: CANCELLED })]).map((o) => o.id)).toEqual(["a"]);
    expect(getReadyUncollected([order({ id: "a", status: "ready", readyAt: ready }), order({ id: "b", status: "ready", readyAt: ready, cancelledAt: CANCELLED })]).map((o) => o.id)).toEqual(["a"]);
    expect(getPendingOrders([order({ id: "a" }), order({ id: "b", cancelledAt: CANCELLED })]).map((o) => o.id)).toEqual(["a"]);
  });

  it("tailor performance excludes cancelled revenue", () => {
    const stats = getTailorPerformance([order({ id: "a", total: 1000 }), order({ id: "b", total: 9000, cancelledAt: CANCELLED })]);
    expect(stats).toHaveLength(1);
    expect(stats[0]).toMatchObject({ ordersCount: 1, revenue: 1000 });
  });
});
