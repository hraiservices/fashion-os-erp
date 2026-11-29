import { describe, it, expect } from "vitest";
import { getCombinedMonthly, detectSalaryOverlap, type CombinedMonthStat } from "@/lib/combined-reports";
import type { OrderLight, Expense, OrderExpense } from "@/lib/types";
import { istDateString } from "@/lib/ist-date";

const THIS_MONTH = istDateString().slice(0, 7);

function order(overrides: Partial<OrderLight> = {}): OrderLight {
  return {
    id: "o1",
    inDate: `${THIS_MONTH}-05`,
    total: 10000,
    cancelledAt: null,
    fabricCost: 0,
    otherCost: 0,
    ...overrides,
  } as OrderLight;
}

function expense(overrides: Partial<Expense> = {}): Expense {
  return { id: "e1", date: `${THIS_MONTH}-05`, category: "Misc", amount: 100, ...overrides } as Expense;
}

/** getCombinedMonthly always returns the trailing 6 months oldest-first — the bucket for an
 *  order/expense dated THIS_MONTH is the LAST element, not the first. */
function currentMonthRow(rows: CombinedMonthStat[]): CombinedMonthStat {
  const row = rows.find((r) => r.month === THIS_MONTH);
  if (!row) throw new Error(`No bucket found for ${THIS_MONTH}`);
  return row;
}

describe("getCombinedMonthly", () => {
  it("excludes a cancelled order from stitching revenue entirely", () => {
    const orders = [order({ id: "live", total: 10000 }), order({ id: "cancelled", total: 5000, cancelledAt: "2026-11-01T00:00:00Z" })];
    const month = currentMonthRow(getCombinedMonthly(orders, [], [], [], []));
    expect(month.stitchingRevenue).toBe(10000);
  });

  it("stitchingCost is materials-only (fabric + other + per-order expenses), never tailor payable", () => {
    const orders = [order({ fabricCost: 1500, otherCost: 300 })];
    const orderExpenses: OrderExpense[] = [{ id: "oe1", orderId: "o1", amount: 200, category: "Lining Cost" } as OrderExpense];
    const month = currentMonthRow(getCombinedMonthly(orders, [], [], [], [], orderExpenses, []));
    expect(month.stitchingCost).toBe(1500 + 300 + 200);
  });

  it("revenue is stitching + sales, and netProfit is revenue minus every cost bucket", () => {
    const orders = [order({ total: 10000, fabricCost: 1000 })];
    const expenses = [expense({ amount: 500 })];
    const month = currentMonthRow(getCombinedMonthly(orders, [], [], [], expenses));
    expect(month.revenue).toBe(10000);
    expect(month.totalCost).toBe(month.purchaseCost + month.laborCost + month.expenseCost + month.stitchingCost + month.payrollCost);
    expect(month.netProfit).toBe(month.revenue - month.totalCost);
  });
});

describe("detectSalaryOverlap", () => {
  it("flags a bucket only when BOTH a salary-category expense AND payroll cost are non-zero", () => {
    const stats: CombinedMonthStat[] = [
      { month: "2026-01", payrollCost: 5000 } as CombinedMonthStat,
      { month: "2026-02", payrollCost: 0 } as CombinedMonthStat,
    ];
    const expenses = [
      expense({ date: "2026-01-10", category: "Salaries and Wages", amount: 3000 }),
      expense({ date: "2026-02-10", category: "Salaries and Wages", amount: 2000 }), // payrollCost is 0 here — no overlap
    ];
    const overlaps = detectSalaryOverlap(stats, expenses);
    expect(overlaps).toEqual([{ month: "2026-01", expenseSalary: 3000, payrollSalary: 5000 }]);
  });

  it("finds nothing when no bucket has both sources", () => {
    const stats: CombinedMonthStat[] = [{ month: "2026-01", payrollCost: 0 } as CombinedMonthStat];
    expect(detectSalaryOverlap(stats, [])).toEqual([]);
  });
});
