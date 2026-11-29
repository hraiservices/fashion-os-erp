import { describe, it, expect } from "vitest";
import { calcMaterialTotal, calcTailorTotal, calcOverheadTotal, calcProfit, computeTotals, type LineItem, type TailorLineItem } from "@/lib/cost-sheet";

function lineItem(amount: number): LineItem {
  return { id: `li_${amount}`, expense_name: "x", quantity: 1, unit: "Meter", rate: amount, amount };
}

function tailorItem(charge: number): TailorLineItem {
  return { id: `t_${charge}`, tailor_name: "x", tailor_charge: charge };
}

describe("calcMaterialTotal / calcTailorTotal / calcOverheadTotal", () => {
  it("sum amounts, tolerating non-numeric input", () => {
    expect(calcMaterialTotal([lineItem(100), lineItem(50)])).toBe(150);
    expect(calcTailorTotal([tailorItem(200)])).toBe(200);
    expect(calcOverheadTotal([{ ...lineItem(0), amount: "abc" as unknown as number }])).toBe(0);
  });
});

describe("calcProfit", () => {
  it("amount mode returns the flat amount regardless of totalExpense", () => {
    expect(calcProfit(1000, { mode: "amount", amount: 300, percent: 0 })).toBe(300);
  });

  it("percent mode computes markup ON COST, not margin on price", () => {
    // 20% of a ₹1000 cost is ₹200 — markup-on-cost, the documented behavior of this function.
    expect(calcProfit(1000, { mode: "percent", amount: 0, percent: 20 })).toBe(200);
  });
});

describe("computeTotals", () => {
  it("adds material + tailor + overhead for totalExpense, then adds profit for finalPrice", () => {
    const totals = computeTotals([lineItem(1000)], [tailorItem(500)], [lineItem(0)], { mode: "amount", amount: 300, percent: 0 });
    expect(totals.matTotal).toBe(1000);
    expect(totals.tlTotal).toBe(500);
    expect(totals.totalExpense).toBe(1500);
    expect(totals.profitAmount).toBe(300);
    expect(totals.finalPrice).toBe(1800);
  });

  // Forensic audit finding (2026-11, Phase 2 Medium): calcProfit's "percent" mode computes
  // markup-on-cost (profit as a % of totalExpense), but profitPercentDisplay is computed as
  // profit / finalPrice (margin-on-price) — a different, smaller number for the same inputs.
  // A user who enters "20" expecting to see "20%" back sees a lower figure instead. This test
  // pins down the current, documented-as-confusing behavior so a future change to either side
  // of the calculation is a deliberate, reviewed decision, not an accidental regression either
  // way — it does not assert that the discrepancy is correct or desirable.
  it("profitPercentDisplay is margin-on-price, NOT the markup-on-cost percent that was entered", () => {
    const totals = computeTotals([lineItem(1000)], [], [], { mode: "percent", amount: 0, percent: 20 });
    expect(totals.totalExpense).toBe(1000);
    expect(totals.profitAmount).toBe(200); // 20% markup on the ₹1000 cost, as entered
    expect(totals.finalPrice).toBe(1200);
    // 200 / 1200 * 100 = 16.7%, not the 20% the user entered.
    expect(totals.profitPercentDisplay).toBe(16.7);
    expect(totals.profitPercentDisplay).not.toBe(20);
  });

  it("finalPrice is 0-safe: profitPercentDisplay is 0 rather than NaN/Infinity when there is no cost at all", () => {
    const totals = computeTotals([], [], [], { mode: "percent", amount: 0, percent: 20 });
    expect(totals.finalPrice).toBe(0);
    expect(totals.profitPercentDisplay).toBe(0);
  });
});
