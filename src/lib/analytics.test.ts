import { describe, it, expect } from "vitest";
import { getStitchingPnl } from "@/lib/analytics";
import type { Order, OrderExpense, Garment } from "@/lib/types";
import { istDateString } from "@/lib/ist-date";

const THIS_MONTH = istDateString().slice(0, 7);

/** getStitchingPnl (via getMonthly) always returns the trailing 6 months oldest-first — the
 *  bucket for an order dated THIS_MONTH is the LAST element, not the first. */
function currentMonthRow<T extends { month: string }>(rows: T[]): T {
  const row = rows.find((r) => r.month === THIS_MONTH);
  if (!row) throw new Error(`No bucket found for ${THIS_MONTH}`);
  return row;
}

function garment(payableAmount: number): Garment {
  return { id: "g1", type: "Shirt", amount: 0, payableAmount } as Garment;
}

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: "o1",
    inDate: `${THIS_MONTH}-05`,
    total: 10000,
    advance: 10000,
    balance: 0,
    garments: [],
    fabricCost: 0,
    otherCost: 0,
    pieceRatePaidAt: null,
    history: [],
    ...overrides,
  } as Order;
}

describe("getStitchingPnl", () => {
  // Forensic audit fix (2026-11, Phase 2/11 HIGH finding): this report used to ignore fabric
  // cost entirely (summing only shop-wide tailor/salary expense-category matches and payroll),
  // systematically overstating margin by the shop's whole fabric spend. It now derives cost
  // from computeOrderProfit() per order — the same canonical calculation as the New/Edit Order
  // forms and Order Profitability — so fabric cost now reduces this report's profit too.
  it("includes fabric cost in the profit calculation, unlike the pre-fix version", () => {
    const o = order({ total: 10000, garments: [garment(3000)], fabricCost: 2000, otherCost: 0 });
    const month = currentMonthRow(getStitchingPnl([o], new Map()));
    expect(month.tailorCost).toBe(3000);
    expect(month.fabricCost).toBe(2000);
    // 10000 - 3000 (tailor) - 2000 (fabric) = 5000, not 10000 - 3000 = 7000 as the old
    // tailor-only calculation would have reported.
    expect(month.netProfit).toBe(5000);
  });

  it("sources tailor cost from garments[].payableAmount, not from expense-category string matching", () => {
    const o = order({ total: 5000, garments: [garment(1000), garment(500)] });
    const month = currentMonthRow(getStitchingPnl([o], new Map()));
    expect(month.tailorCost).toBe(1500);
    expect(month.netProfit).toBe(3500);
  });

  it("adds per-order stitching-expense line items (fixed categories) to the cost side", () => {
    const expensesByOrderId = new Map<string, Pick<OrderExpense, "amount" | "category">[]>([
      ["o1", [{ amount: 400, category: "Lining Cost" }, { amount: 100, category: "Some other cost" }]],
    ]);
    const o = order({ total: 10000, garments: [garment(2000)] });
    const month = currentMonthRow(getStitchingPnl([o], expensesByOrderId));
    expect(month.stitchingExpenses).toBe(400);
    expect(month.otherCost).toBe(100);
    expect(month.netProfit).toBe(10000 - 2000 - 400 - 100);
  });

  it("buckets an order into the month it was billed in (inDate), aggregating billed/collected correctly", () => {
    const o = order({ total: 8000, advance: 3000 });
    const month = currentMonthRow(getStitchingPnl([o], new Map()));
    expect(month.month).toBe(THIS_MONTH);
    expect(month.billed).toBe(8000);
    expect(month.collected).toBe(3000);
    expect(month.count).toBe(1);
  });

  it("returns a zeroed row for a month with no orders", () => {
    const rows = getStitchingPnl([], new Map());
    expect(rows).toHaveLength(6);
    for (const r of rows) {
      expect(r).toMatchObject({ count: 0, billed: 0, tailorCost: 0, fabricCost: 0, otherCost: 0, stitchingExpenses: 0, netProfit: 0 });
    }
  });
});
