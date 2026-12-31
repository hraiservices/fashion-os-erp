import { describe, it, expect } from "vitest";
import { matchesCancelledFilter, activeFilterCount, EMPTY_FILTERS } from "@/components/orders/order-filters";

const live = { cancelledAt: null };
const voided = { cancelledAt: "2026-12-01T00:00:00Z" };

describe("cancelled-orders filter", () => {
  it("hides cancelled orders by default (and for saved views that predate the filter)", () => {
    expect(matchesCancelledFilter(live, "hide")).toBe(true);
    expect(matchesCancelledFilter(voided, "hide")).toBe(false);
    expect(matchesCancelledFilter(voided, undefined)).toBe(false);
  });
  it("can show everything or only cancelled", () => {
    expect(matchesCancelledFilter(voided, "show")).toBe(true);
    expect(matchesCancelledFilter(live, "show")).toBe(true);
    expect(matchesCancelledFilter(voided, "only")).toBe(true);
    expect(matchesCancelledFilter(live, "only")).toBe(false);
  });
  it("only counts as an active filter when it is not the default", () => {
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...EMPTY_FILTERS, cancelled: "show" })).toBe(1);
  });
});
