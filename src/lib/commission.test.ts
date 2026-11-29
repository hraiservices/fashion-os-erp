import { describe, it, expect } from "vitest";
import { ordersForEmployee, computeCommission } from "@/lib/commission";
import type { Employee, OrderLight } from "@/lib/types";

function order(overrides: Partial<OrderLight> = {}): OrderLight {
  return { id: "o1", tailor: "emp1", total: 1000, cancelledAt: null, ...overrides } as OrderLight;
}

function employee(overrides: Partial<Employee> = {}): Employee {
  return { id: "emp1", commissionType: "percent_of_sales", commissionRate: 10, ...overrides } as Employee;
}

describe("ordersForEmployee", () => {
  it("attributes orders tagged with this employee's id", () => {
    const emp = employee();
    const orders = [order({ id: "a", tailor: "emp1" }), order({ id: "b", tailor: "emp2" })];
    expect(ordersForEmployee(emp, orders).map((o) => o.id)).toEqual(["a"]);
  });

  it("excludes a cancelled order — forensic audit fix, Phase 2: a voided order used to still earn commission", () => {
    const emp = employee();
    const orders = [
      order({ id: "live", tailor: "emp1", cancelledAt: null }),
      order({ id: "voided", tailor: "emp1", cancelledAt: "2026-11-01T00:00:00Z" }),
    ];
    expect(ordersForEmployee(emp, orders).map((o) => o.id)).toEqual(["live"]);
  });
});

describe("computeCommission", () => {
  it("computes percent_of_sales commission only on non-cancelled attributed orders", () => {
    const emp = employee({ commissionType: "percent_of_sales", commissionRate: 10 });
    const orders = [
      order({ id: "a", total: 1000, cancelledAt: null }),
      order({ id: "b", total: 500, cancelledAt: "2026-11-01T00:00:00Z" }), // must not count
      order({ id: "c", total: 2000, tailor: "someone-else" }), // must not count
    ];
    const result = computeCommission(emp, orders);
    expect(result).toEqual({ attributedOrders: 1, attributedValue: 1000, commission: 100 });
  });

  it("computes flat_per_order commission per attributed order, cancelled ones excluded", () => {
    const emp = employee({ commissionType: "flat_per_order", commissionRate: 50 });
    const orders = [
      order({ id: "a", total: 1000 }),
      order({ id: "b", total: 2000 }),
      order({ id: "c", total: 999, cancelledAt: "2026-11-01T00:00:00Z" }),
    ];
    const result = computeCommission(emp, orders);
    expect(result).toEqual({ attributedOrders: 2, attributedValue: 3000, commission: 100 });
  });

  it("returns zero commission for an unrecognized commissionType", () => {
    const emp = employee({ commissionType: "none" as Employee["commissionType"], commissionRate: 10 });
    const result = computeCommission(emp, [order()]);
    expect(result.commission).toBe(0);
    expect(result.attributedOrders).toBe(1);
  });
});
