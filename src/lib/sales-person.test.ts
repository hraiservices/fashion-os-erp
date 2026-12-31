import { describe, it, expect } from "vitest";
import { defaultSalesPerson } from "@/lib/sales-person";

describe("defaultSalesPerson", () => {
  it("uses what the form chose, including an explicit 'nobody'", () => {
    expect(defaultSalesPerson({ sent: "emp-1", leadOwnerId: "emp-2", userEmployeeId: "emp-3" })).toBe("emp-1");
    expect(defaultSalesPerson({ sent: null, leadOwnerId: "emp-2", userEmployeeId: "emp-3" })).toBeNull();
  });
  it("falls back to the lead's owner, then to whoever is recording the sale", () => {
    expect(defaultSalesPerson({ sent: undefined, leadOwnerId: "emp-2", userEmployeeId: "emp-3" })).toBe("emp-2");
    expect(defaultSalesPerson({ sent: undefined, leadOwnerId: null, userEmployeeId: "emp-3" })).toBe("emp-3");
  });
  it("is unassigned only when nothing identifies anyone", () => {
    expect(defaultSalesPerson({ sent: undefined })).toBeNull();
  });
});

import { orderCreditedTo } from "@/lib/sales-person";

describe("orderCreditedTo", () => {
  it("credits the order's own sales person over the lead's owner", () => {
    expect(orderCreditedTo({ salesPersonId: "emp-1", leadOwnerId: "emp-2" })).toBe("emp-1");
  });
  it("falls back to the lead's owner for orders saved before the field existed", () => {
    expect(orderCreditedTo({ salesPersonId: null, leadOwnerId: "emp-2" })).toBe("emp-2");
    expect(orderCreditedTo({ leadOwnerId: "emp-2" })).toBe("emp-2");
  });
  it("is nobody's when neither is known (a walk-in order nobody was named on)", () => {
    expect(orderCreditedTo({})).toBeNull();
  });
});
