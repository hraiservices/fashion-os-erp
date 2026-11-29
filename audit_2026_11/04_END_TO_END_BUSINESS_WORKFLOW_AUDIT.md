# End-to-End Business Workflow Audit
**Phase 5 of 11.** Traces six cross-module workflows for data-flow consistency, building on Phase 2's module-level findings (especially the Reports module's three disagreeing "stitching cost" definitions).

## 1. Customer → Sale → Payment → Invoice → Reports
`src/lib/balances.ts`'s `isOrderOutstanding`/`getOrderOutstanding` (filters `cancelledAt`, ignores `status`) is the single shared source for order balance, consumed identically by the customer ledger (`src/lib/customer-ledger.ts:40,48,96,110`), the dashboard (`src/hooks/use-dashboard-stats.ts`), and the Aging report (`src/lib/analytics.ts:3`'s `getAgingList`, importing `isOrderOutstanding` directly). 14 files repo-wide import from `balances.ts` — confirming this is a maintained shared dependency, not a convention that's drifted.

**Verdict: Consistent.** Customer-profile balance, Aging report, and dashboard tiles all compute from the same functions; no duplicate formula found anywhere in this pass.

## 2. Purchase → Inventory → Vendor Payment
`src/app/api/purchases/bills/route.ts:41,131` — bill creation/update calls `db.rpc("replace_inventory_ledger", {...})` synchronously, in the same request as the bill save. Not a manual or separate step.

**Verdict: Consistent.** Stock-increase is wired directly to bill save. (The vendor-payment/credit side re-cites Phase 2/3's prior RPC-correctness finding; not independently re-verified in this pass.)

## 3. Order → Manufacturing
`supabase/migrations/add_manufacturing_module.sql:9-33` — `work_orders` is keyed to `product_id`, with no `order_id`/`customer_id` column at all. Grepping both directions (`order_id`/`orderId` in the work-orders route; `work_order`/`workOrder` in the orders route) returns zero hits each way.

**Verdict: Consistent — by design, not a defect.** Orders (customer stitching) and Manufacturing (bulk raw-material→finished-goods conversion, product-keyed) are two deliberately separate systems with zero code path connecting them. This should not be read as a broken or missing integration — it's an intentional architectural separation.

## 4. Financial Management rollup
`src/hooks/use-dashboard-stats.ts` imports `isOrderOutstanding`/`getOrderOutstanding` from `balances.ts` and `getMonthly` from `analytics.ts`. Its `totalCollected` figure is explicitly comment-documented as matching Monthly P&L's "Collected" column bit-for-bit (same discount exclusions), and its order-filtering explicitly excludes `cancelledAt` orders, with an in-code citation of a past bug where failing to do so caused tile disagreement. Revenue/collected/pending figures are genuinely consistent between Dashboard and Reports.

However, `dashboard-widgets.ts:41` registers a separate `profit-overview` widget ("Live stitching revenue, sales revenue, costs and profit... Admin & manager only," linking to `/reports/combined-pl`) that is **not** part of `useDashboardStats()` — it pulls live from the Combined P&L code path instead. `useDashboardStats()` itself never computes or exposes a profit/cost figure, so Phase 2's three-way cost-definition disagreement doesn't surface through the hook — but it does surface on the Dashboard proper, through the `profit-overview` widget sitting directly next to the clean `total-revenue`/`outstanding-balance` tiles.

**Verdict: Inconsistent — scoped, and more visible than Phase 2's framing suggested.** Revenue/collected/outstanding tiles are provably unified via shared functions with explicit anti-drift comments. The profit/margin figure is not: the Dashboard's own "Profit Overview" widget inherits the same disagreeing-cost-definition defect Phase 2 found in Reports, because it's driven by Combined P&L's logic directly. A user comparing "Profit Overview" against "Stitching Monthly P&L" side-by-side would see the same contradiction Phase 2 documented — now confirmed Dashboard-visible, not merely a Reports-page-internal issue. **This raises Phase 2's Reports finding's real-world severity:** the inconsistency isn't confined to two report pages a user might reasonably expect to define things differently — it reaches the Dashboard's headline profit tile.

## 5. Employee → Payroll → Commission
`src/lib/order-profit.ts:18-30` (`computeOrderTailorCost`) sums `garment.payableAmount`; its `isEstimate` flag is `true` until `order.pieceRatePaidAt` is set, explicitly documented in-code: *"isEstimate is purely a display label — true until a payroll run actually pays the order out... after which the figure is the exact amount that was paid."* `src/lib/piece-rate.ts:81-83,108,114` scopes payable computation to `piece_rate_paid_at IS NULL`, so once a payroll run sets that stamp, the order drops out of future payable totals.

**Verdict: Consistent — intentional design, not a double-count.** The order-profit figure and the payroll payable are the same number viewed at two points in time (pre-payment estimate vs. post-payment actual), not two independent subtractions of the same cost. `pieceRatePaidAt` is the single flag both systems read, which specifically prevents the salary-overlap-style double-count that Phase 2 found elsewhere (Combined P&L vs. Stitching Monthly P&L's unwarned salary exposure).

## 6. Returns/Refunds
`src/lib/sales.ts:184` (`deriveInvoiceBalance(invoiceTotal, creditsTotal, paymentsTotal)`) is explicitly documented as never a stored/cached column — a credit note against an invoice reduces the amount owed before payments are applied. `src/hooks/use-sales-invoices.ts:50,97` call this function directly to produce the `balance` field that `customer-ledger.ts`'s `getInvoiceOutstanding` simply reads. The RPC (`supabase/migrations/fix_sales_payment_credit_note_races.sql:52,122`) inserts the restocking `inventory_ledger` row in the same function that records the credit note.

**Verdict: Consistent.** `invoice.balance` is never separately maintained or stale — every consumer, including the customer ledger, reads a value freshly derived via `deriveInvoiceBalance()`, which already nets out credits before payments. No path exists for a credit note to restock inventory without also being reflected in the balance the customer ledger shows.

## Summary across all six
5 of 6 workflows are genuinely consistent; one (#3) is a design decision often mistaken for a gap, not a bug. The one real inconsistency (#4) is narrower than it first appeared from Phase 2 alone, but also more serious: the core revenue/collected/receivable numbers are provably unified via `balances.ts`/`analytics.ts` with explicit anti-drift comments in the code; only the profit/margin figure inherits the known stitching-cost disagreement — and it does so by surfacing directly on the Dashboard's own Profit Overview widget, not merely within the Reports section.
