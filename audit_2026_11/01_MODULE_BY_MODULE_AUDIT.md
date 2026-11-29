# Module-by-Module Forensic Audit
**Phase 2 of 11 — IN PROGRESS, not complete.** See status note at the end — a platform rate limit interrupted 5 of 7 parallel investigations mid-task; this document will be extended once they resume. Every finding below is from real file reads cited by path, not inference.

---

## Dashboard

**Files inspected:** `src/app/(app)/dashboard/page.tsx`, `src/lib/dashboard-widgets.ts` (112 lines, full), `src/app/api/dashboard/needs-me/route.ts` (full).

**Features verified:** 38 builtin widgets in a stable-keyed registry (`BUILTIN_WIDGETS`), per-user layout persistence with upgrade-safe reconciliation (`reconcileLayout` appends newly-added widgets rather than silently hiding them from existing users), custom dashboard cards, role-based widget visibility (`WIDGET_ROLE_RESTRICTIONS` — 5 widgets: `needs-me`, `profit-overview`, `pipeline-velocity`, `tailor-performance`, `stage-timing` restricted to admin/manager).

**Security — verified correct, not assumed:** `WIDGET_ROLE_RESTRICTIONS` is explicitly documented as "checked at render time ... not baked into BUILTIN_WIDGETS" — i.e., a client-side filter. This is only safe if the underlying data for those 5 widgets is independently protected. Verified for `needs-me`: `src/app/api/dashboard/needs-me/route.ts` independently calls `getServerUser()` and `isRestrictedRole(user.role)` server-side (lines 10-12) — a restricted role gets a 403 even if the client-side widget filter were bypassed. The other 4 widgets (`profit-overview`, `pipeline-velocity`, `tailor-performance`, `stage-timing`) were **not independently re-verified in this pass** — they read from `orders`, `expenses`, `purchase_bills`, etc. directly via client hooks, which per `security-invariants.test.ts`'s `READ_LOCKED_TABLES` list are RLS-protected per-row/whole-table for `authenticated` — but the *specific* admin/manager boundary these widgets rely on has not been confirmed to be enforced at the RLS layer as well as the UI layer. **Recommended follow-up (not done in this pass):** read the RLS policies on `orders`/`expenses`/`purchase_bills` in the relevant lockdown migrations to confirm a "manager" role sees the same scope the dashboard widget assumes.

**Health score: 78/100** — solid architecture (stable widget keys, safe layout migration, one verified server-side gate); score held back by the unverified assumption that the other 4 restricted widgets have real data-layer protection matching their UI restriction.

---

## CRM

**Purpose:** Customer directory, segmentation, activity timeline, referral coupons, bulk WhatsApp/broadcast.

**Files inspected:** `src/app/(app)/crm/page.tsx` (593 lines, structural read), `src/app/api/customers/[mobile]/referral-coupon/route.ts` (full), `src/lib/customer-ledger.ts` (full).

**Features verified:** search/tag/segment filter, sort, cards/list toggle, bulk-select+delete, loading/error(with retry)/empty states all wired to real state. Referral coupon issuance correctly gated on `manageCustomers`, uses the service-role client, retries up to 5× on a code-uniqueness collision.

**Defects found:** None in the files inspected.

**Health score: 85/100** — everything checked is solid; not scored higher only because ~60% of the 593-line page wasn't read line-by-line (unverified, not confirmed-clean).

---

## Customers

**Purpose:** Customer profile CRUD, deletion-with-guards, loyalty point ledger, credit ledger.

**Files inspected:** `src/hooks/use-customer-mutations.ts` (full, 113 lines), `src/app/api/customers/[mobile]/route.ts` (DELETE handler, full), `src/app/api/customers/[mobile]/loyalty-bonus/route.ts` (full), `src/lib/loyalty.ts` (full), `supabase/award_loyalty_points.sql` (full).

**Features verified:** mobile-number re-key migrates loyalty/history/orders instead of orphaning them; delete-with-cascade via `delete_customer_cascade` RPC refuses deletion with one of three specific, correctly-distinguished reasons (`HAS_SETTLED_ORDERS` / `HAS_ISSUED_INVOICES` / `HAS_OUTSTANDING_BALANCE`); manual loyalty bonus capped at ±5000 points **at the API route layer** (`MAX_MANUAL_BONUS`).

**Business logic — confirmed correct by direct read of `award_loyalty_points.sql`:** balance floors at 0 (`GREATEST(0, ...)`); `total_points_earned` only increases on positive grants (redemptions don't reduce lifetime-earned, so a "total earned" stat stays meaningful); idempotent per `(type, orderId)` for positive grants, preventing double-award on a retry; history capped at 50 entries; uses `SELECT ... FOR UPDATE` to serialize concurrent awards for the same customer, closing a race condition the function's own comment says was previously handled only by a client-side promise queue (i.e., a real concurrency bug, now fixed at the DB layer — good evidence of iterative hardening).

### 🔴 SECURITY FINDING — HIGH — `award_loyalty_points` SECURITY DEFINER RPC bypasses the app's own permission check and point cap

**Evidence:** `supabase/award_loyalty_points.sql` line 27 declares the function `SECURITY DEFINER`; line 97 grants `EXECUTE ON FUNCTION ... TO authenticated`. The function body contains no permission check and no amount cap — those exist **only** in `src/app/api/customers/[mobile]/loyalty-bonus/route.ts` (the `manageCustomers` permission check and the `MAX_MANUAL_BONUS = 5000` cap).

**Attack:** because the RPC is `SECURITY DEFINER` (runs with the function owner's privileges, bypassing RLS) and is directly `GRANT`ed to `authenticated`, any logged-in user — any role, any permission level — can call it directly from the browser console, bypassing the API route and its checks entirely:
```js
supabase.rpc('award_loyalty_points', { p_mobile: '<any customer>', p_name: 'x', p_pts: 999999999, p_type: 'manual', p_order_id: null, p_note: 'x' })
```
This grants unlimited loyalty points to any customer, convertible to unlimited order discounts — the loyalty-bonus route's *own comment* describes this exact exploit as something that was "previously" possible on the client and was fixed... but the fix only closed the official UI path, not the underlying grant that makes the RPC reachable at all.

**Verification performed:** grepped `supabase/migrations/` for any later `REVOKE`/redefinition of `award_loyalty_points` — the two migrations that mention it (`add_customer_credit_ledger.sql`, `add_order_edit_function.sql`) reference it only in comments; neither alters its grants.

**Caveat (per Phase 1's standing note):** this is "per the migration file as written" — this audit has no live DB access to confirm the grant is still live on any specific deployment. This is the single most actionable, concrete finding of this audit so far and should be verified against a live project immediately.

**Recommended fix:** `REVOKE EXECUTE ON FUNCTION award_loyalty_points(...) FROM authenticated;` and `GRANT EXECUTE ... TO service_role;` — the exact pattern this codebase already uses for `confirm_order_payables`/`confirm_wo_payable` (`lockdown_confirm_payable_rpcs.sql`). Forces every caller through the already-correct, already-capped API route.

**Not verified in this pass:** the redemption-side RPCs (`reserve_loyalty_discount`/`refund_loyalty_discount`, listed in `security-invariants.test.ts`'s `INVOKER_RPCS` — i.e. SECURITY INVOKER, a different and likely safer category since RLS would apply to the caller — but not independently confirmed here).

**Health score: 55/100** — business logic is genuinely well-engineered; one concretely-evidenced HIGH finding materially drags the score down because it is a real, actionable gap, not a hypothetical one.

---

## Loyalty (cross-cutting, not a standalone page)

Same finding as Customers above — `award_loyalty_points` is Loyalty's core mechanism. Not re-described. Redemption-side logic and referral-coupon redemption (as opposed to issuance) were not independently verified in this pass.

**Health score: 60/100.**

---

## Orders

**Purpose:** Core stitching-order lifecycle — creation, 7-stage progression (received→cutting→stitching→finishing→ready→delivered→payment), payments, cancellation, rework.

**Files inspected:** `src/lib/business-rules.ts`, `src/app/api/orders/route.ts` (create), `src/app/api/orders/[id]/{set-stage,advance-stage,payment,cancel,rework,rename,backfill-payment}/route.ts`, grep sweep of `src/hooks/*.ts` for direct writes to locked tables.

**Features verified:** both `set-stage` and `advance-stage` call the same `set_order_stage` RPC with an optimistic-concurrency lock (`p_expected_status`), so concurrent advances can't skip or duplicate a transition; the terminal "payment" stage can't be reopened (409 guard); moving to "payment" requires `managePayments` specifically (a tailor with stage-change rights alone can't financially close an order); a balance due blocks a financial close; split-order groups wait for every sibling to reach ready-or-later before sending one WhatsApp nudge instead of spamming one per garment; loyalty points are earned on **net** total (after discounts), not gross; the payment route sanitizes free-text notes against loyalty/coupon marker-forgery (`sanitizeHistoryText` strips 🎁🎟️🏷️₹) and rejects a stale `expectedAdvance` to prevent a double-apply.

**Business logic defect — Medium:** `src/app/api/orders/route.ts:53` accepts `total: z.number().min(0)` as a trusted client value. The only cross-check is `advance <= total`; nothing verifies `total` equals `Σ garments[].amount`. A UI bug, typo, or tampered request can create an order with an internally-inconsistent total/garments pair, and nothing downstream (payment, reports, Day Book) ever recomputes or flags the mismatch.

**Data integrity (self-documented, not hidden):** the activity-log write that records a stage transition — which the per-tailor-payable report is built entirely by reading back — is best-effort, not transactional with the atomic `set_order_stage` RPC call. The route detects a logging failure and surfaces a `stageLogWarning` plus a manual-correction log entry. Handled thoughtfully, but a narrow window exists where a tailor's credit for finished work can be lost if the log write fails right after the stage commits.

**Security:** Clean — zero direct client writes found to `orders`/`order_payments`/`work_orders`/`order_expenses` across all of `src/hooks/*.ts`; every mutation goes through a service-role-gated route; sensitive fields (actor identity, financial-close permission) are derived server-side.

**Health score: 82/100** — unusually rigorous stage-machine/payment code; capped by the real, plausible unreconciled-total gap.

---

## Manufacturing (Work Orders)

**Files inspected:** `src/app/api/work-orders/[id]/{advance-status,complete}/route.ts`.

**Features verified:** status transitions validated server-side against `nextWoStatus(current)` — can't skip/reverse stages; completion is a dedicated `/complete` endpoint, not reachable via `/advance-status`; the completion step (status + consumption-ledger rows + production-ledger row) runs inside one `complete_work_order()` RPC — the route's own comment states this was previously three separate calls where a mid-sequence crash could leave a work order "completed" with materials consumed but nothing produced; a concurrent duplicate "complete" click is rejected by the RPC's row lock; cost-bearing fields are read from the row, not trusted from the request.

**Historical finding, confirmed-fixed (documented for pattern awareness):** `complete/route.ts`'s `qtyUsed`/`qtyWasted` is constrained `.min(0)` specifically because a negative value would flip the consumption movement positive, and since the stock-guard trigger only checks `movement < 0`, a negative quantity would have manufactured raw-material stock out of nothing while freezing a negative cost. **This exact sign-flip exploit class is worth checking for in Inventory/Purchases** (not yet done — see status note).

**Security:** the route's own comment states this flow "was previously a direct client Supabase write under permissive RLS" and was moved server-side specifically to make `manageManufacturing` actually enforced — a real historical vulnerability in this module, now fixed and documented.

**Health score: 85/100** — tight transaction boundaries, documented history of closing a genuine stock-fabrication bug. Not scored higher only because the UI layer and the list/create route weren't inspected (coverage gap, not a defect).

---

## Measurements

**Files inspected:** directory listing + the order-creation route's handling of `measurementProfileId`/`measurementUpdateMode` only.

**Features verified (partial):** three persistence modes on order creation (`"profile"` upserts a named customer profile, `"flat"` legacy overwrite, `"skip"`), defaulting to `"flat"` for backward compatibility. `measurement-diff.ts` and `measurement-profiles.ts` both have dedicated `.test.ts` files — unusual and positive; most modules surveyed so far have no unit tests at all.

**Not scored** — insufficient inspection depth (the grid component, the AI/OCR-named `use-measurement-extraction.ts`, and the dedicated API routes were not opened). Flagged as needing a dedicated follow-up pass; `use-measurement-extraction.ts`'s name implies an AI-assisted-accuracy risk worth checking first.

---

## Employees

**Purpose:** Staff directory, attendance (manual + self-service PIN check-in/out), leave requests, advances, piece-rate payable tracking.

**Files inspected:** `src/app/api/attendance/mark/route.ts`, `src/app/api/leave-requests/[id]/approve/route.ts`, `src/lib/piece-rate.ts`, `src/lib/commission.ts`, `src/app/(app)/employees/page.tsx`, `src/app/(app)/employees/[id]/page.tsx`, `src/components/employees/attendance-month-grid.tsx`, grep sweep of credential-column selects.

**Verified correct:** `POST /api/attendance/mark` derives `created_by: user.email` from the session, never the request body, matching `security-invariants.test.ts`'s assertion; `manageEmployees` check present before any write; upsert on `(employee_id, date)` prevents duplicate-row races. `POST /api/leave-requests/[id]/approve` calls `approve_leave_request` via the **service-role client**, correct per the SECURITY INVOKER + RLS-lockdown contract; gated on `user.perms.approveLeave`. `computePieceRatePay` correctly excludes cancelled orders and already-paid payables; its own comments document a real, now-fixed prior bug (a broken `.contains()` filter that silently zeroed every tailor's advance cap). Grep found no API route/hook selecting salary/credential columns off a non-service client.

**Defects found:**
1. **[Low]** `approve/route.ts`'s inline comment says "manageEmployees check above is the gate" but the actual check is `user.perms.approveLeave` — a real check is still enforced, just a misleading comment.
2. **[Medium] `computeCommission` does not exclude cancelled orders** (`src/lib/commission.ts:10`), unlike `computePieceRatePay` which explicitly filters `cancelled_at IS NULL`. The employee profile page calls it with unfiltered orders — a commission-based employee's "all-time commission" stat includes revenue from later-cancelled orders, inconsistent with the piece-rate module's stricter rule.
3. **[Medium] Cross-month-boundary monthly-salary periods use only the start month's day-count** (`src/lib/payroll.ts:63`, `computeGrossPay` divides by `daysInMonthOf(periodStart)`). A split period (e.g. Jan 25–Feb 5) gets a per-day rate based solely on January's 31 days — a reasonable approximation but not exact, and uncalled-out in a comment.

**Health score: 85/100** — unusually well-engineered, self-documented attendance/leave/piece-rate logic; deducted for the real commission/cancellation inconsistency and the cross-month edge case.

## Payroll

**Purpose:** Period-based payroll run generation (`POST /api/payroll/run`), payslip storage, advance linking.

**Files inspected:** `src/app/api/payroll/run/route.ts` (full), `src/lib/payroll.ts` (full).

**Verified correct:** `managePayroll` check before any work; actor attribution from session, not request body; advances only linked up to the employee's earned budget (excess rolls forward, documented fix "C-3"); a day with no attendance record is now treated as unpaid for monthly-salary employees (documented fix "C-5", previously silently paid in full); exact-period duplicate runs blocked by a DB-level `payroll_runs_period_unique` constraint plus an app-level preflight; a failed run deletes its own header row in the `catch` block, leaving no orphaned run; piece-rate payables are marked paid only for employees in *that* run, not shop-wide (fixing a documented prior bug that wrote off absent tailors' earnings).

**Defects found — both real, both race conditions, both inherited from the exact bug class this route's own history shows it has been bitten by before:**
1. **[Medium] Overlapping (non-identical) period race.** The overlap preflight query (lines 76-94) and the `payroll_runs` insert (lines 97-101) are separate round-trips with no transaction/advisory lock between them. The DB `UNIQUE` constraint only catches an *exact* duplicate period; two admins simultaneously running "1-30 Nov" and "1-29 Nov" can both pass preflight before either insert lands, double-paying salary/overtime for the overlapping days. Needs a Postgres advisory lock or a `daterange` exclusion constraint to close fully.
2. **[Medium] Same race class on piece-rate payable marking.** The "fetch unpaid" read (lines 168-178) and the "mark paid" update (lines 304-309) are separated by the whole payslip-computation loop with no row lock between — two concurrent runs (even for non-overlapping periods, since piece-rate pay isn't period-scoped) could both read the same unpaid orders before either marks them paid, double-paying piece-rate for the same garments.

Both require two payroll runs triggered within a few hundred milliseconds to manifest — low likelihood for a single-admin small shop, but real and reproducible in principle.

**Health score: 88/100** — the most rigorously self-documented, bug-fixed code read in this entire audit so far; the two remaining race windows are real but need genuine concurrency to trigger.

---

## Expenses

**Files inspected:** `src/app/(app)/expenses/{page,[id]/page,new/page,[id]/edit/page,categories/page,import/page}.tsx`, `src/hooks/use-expenses.ts` (referenced).

**Verified:** full CRUD wired to real hooks; `expenses` is both write-locked and read-locked per `security-invariants.test.ts` (confirmed passing), so mutations should route through API handlers rather than direct client writes — not re-verified route-by-route in this pass, but the passing automated test is real evidence.

**Defect — [Medium] fragile string-based cost classification, shared and duplicated across 3 reports:** every report needing "is this expense tailor-related" or "a salary payment" matches on `expense.category.toLowerCase().includes("tailor"/"salar")` — free text, not an enum or a category-table `type` flag. Renaming a category (e.g. "Tailoring" → "Tailor Payments", or a typo) silently reclassifies cost in three independent places (Stitching P&L, Sales P&L, the salary-overlap detector) with nothing to catch the drift.

**Health score: 72/100.**

## Reports

**Files inspected:** `src/lib/combined-reports.ts` (359 lines, full), `src/lib/analytics.ts` lines 1-185, `src/lib/order-profit.ts`'s `computeOrderProfit`, plus perm-gate greps across `sales-pl`, `monthly`, `stage-amounts`, `combined-pl` pages.

**Date-range filtering is inconsistently scoped:** `getCombinedForRange` exists specifically because `getCombinedMonthly`/`getCombinedDaily` ignore the date-range filter bar entirely and always show a fixed trailing window — its own comment confirms this was a real, already-fixed bug for Combined P&L ("picking 'This month' changed nothing"). **`getStitchingPnl` and `getSalesPnl` were never given the equivalent fix** — neither accepts or applies a `DateRange` parameter. If their pages render a date filter bar, selecting a range is cosmetic for Stitching Monthly P&L and Product Sales P&L — the same bug class Combined P&L already had.

### 🔴 Cross-report financial consistency — HIGH, the highest-value finding of this audit so far

**The codebase has at least three materially different definitions of "stitching cost"/"stitching profit," used in three places a shop owner would expect to agree, and they do not agree:**

| Where | Formula | Cost included |
|---|---|---|
| **Per-order profit** (`computeOrderProfit`, `src/lib/order-profit.ts:45-60`) — order detail page, Orders list, Order Profitability report | `total − tailorCost − stitchingExpenses − fabricCost − otherCost` | Tailor labor **and** materials |
| **Stitching Monthly P&L** (`getStitchingPnl`, `src/lib/analytics.ts:85-111`) | `billed − (tailoringExpense + tailorSalaryExpense + tailorPayrollCost)` | **Tailor labor only** — `fabricCost`/`otherCost`/per-order expenses never referenced |
| **Combined P&L's stitching segment** (`combined-reports.ts:150-152`) | `fabricCost + otherCost + orderExpenseByOrderId` | **Materials only** — tailor payable "intentionally NOT included" per its own comment (assumed already counted in the shop-wide expense/payroll buckets computed separately) |

**Concrete consequence:** a ₹10,000 order with ₹2,000 fabric + ₹3,000 tailor wage shows profit = ₹5,000 on the order page, but Stitching Monthly P&L counts only the ₹3,000 tailor cost toward its monthly total — the ₹2,000 fabric cost is invisible to it. Scaled across a month, **Stitching Monthly P&L's reported margin is systematically overstated by the shop's entire fabric/material spend for the period, with no caveat on the report.** Additionally, `detectSalaryOverlap` (the function behind Combined P&L's "salary may be counted twice" warning banner) is wired into Combined P&L only — Stitching Monthly P&L has the *exact same* double-counting exposure (both `tailorSalaryExpense` and `tailorPayrollCost` can be non-zero and summed for the same person) but surfaces no warning at all.

**Severity: High.** Not a crash or security hole — a silent, systematic financial-reporting inconsistency across screens an owner would reasonably expect to agree, in exactly the failure mode this audit was commissioned to find.

### 🟠 Access control gap — concrete, not hypothetical

`sales-pl/page.tsx:73` and `combined-pl/page.tsx:99` both gate on `user.perms.viewFinancialReports`. **`reports/monthly/page.tsx` (Stitching Monthly P&L) has no equivalent check** — grepped for `perms.`/`restricted`/`EmptyState`/"No access" and found none, despite showing the same category of data (billed revenue, tailor cost, net profit) as its two correctly-gated siblings. `reports/stage-amounts/page.tsx` has the same gap (lower severity — stage totals, not a profit figure). Whether RLS additionally restricts what a non-admin's query returns is a DB-layer question this static pass can't resolve — but at the **page level**, any authenticated user can navigate to `/reports/monthly` and see stitching P&L, while the two sibling reports correctly block them.

**Health score: 58/100** — functional and data-fresh, but the cross-report inconsistency is a genuine high-impact business-logic defect, compounded by a confirmed access-control gap on a report of equivalent sensitivity to two correctly-gated siblings.

---

## Inventory

**Purpose:** Raw materials + finished-goods catalog, multi-warehouse stock via an append-only ledger, manual adjustments/transfers.

**Files inspected:** `src/hooks/use-inventory-ledger.ts`, `use-warehouse-stock.ts`, `use-products.ts`, `use-raw-materials.ts`; `src/app/api/inventory/{stock-adjustment,stock-transfer}/route.ts`; `supabase/migrations/add_inventory_module.sql`, `lockdown_operational_writes.sql`.

**Verified good:** `inventory_stock` is a Postgres **VIEW** (`SUM(movement) GROUP BY item_type, item_id`) — current stock is always derived from the ledger, never a separately-maintained counter that could drift. Stock transfer writes its paired `transfer_out`/`transfer_in` rows as a single multi-row `.insert([...])` — atomic, no window with only one side existing. Both adjustment/transfer routes gate on `getServerUser()` + a specific permission before using the service-role client, with their own comments confirming this used to run client-side with zero permission check ("any authenticated user... could fabricate or erase stock") — a documented, deliberate fix. No direct client writes found to any locked inventory table.

**Defect — Medium, high confidence:** `fetchWarehouseStock()` (`src/hooks/use-warehouse-stock.ts:13-34`) sums `inventory_ledger` rows in JavaScript with **no pagination**, unlike every sibling fetcher in the same area which explicitly paginates in 1000-row pages because "a plain `.limit(5000)` does NOT get past PostgREST's cap — the server still stops at 1000, silently." Once a shop's ledger exceeds ~1000 total rows (lifetime, not per item), the Warehouses page's per-warehouse totals silently become wrong with no error surfaced. The shop-wide `inventory_stock` view used elsewhere is unaffected (SQL-side aggregation). Fix: paginate the same way the other fetchers do.

**Health score: 78/100.**

## Purchases

**Files inspected:** `src/app/api/purchases/vendors/[id]/credit/route.ts`, `src/hooks/use-vendors.ts`, `use-purchase-bills.ts`, `use-purchase-mutations.ts`.

**Verified good:** vendor balance computed via a DB RPC (server-side), not re-derived independently client-side — avoids the "two places calculate the same balance differently" defect class. `lockdown_operational_writes.sql` explicitly names the purchases tables as write-locked, with its own comment citing the exact stock-theft-cover attack it closes for `products`. No direct client writes found.

**Not independently verified:** bill-amount/tax/freight calculation and PO→bill reconciliation — flagged for Phase 5, not asserted clean.

**Health score: 82/100** (bounded by what was actually checked).

## Cost Estimator

**Files inspected:** `src/lib/cost-sheet.ts` (full), `src/app/api/cost-sheets/route.ts`, `[id]/route.ts`.

**Verified good:** mutation routes gate on `getServerUser()` + `manageSales` before the service-role client.

**Defect — Medium, verified by reading the formula directly:** `calcProfit()` (`cost-sheet.ts:49-52`) treats the user's `percent` as **markup on cost**: `finalPrice = totalExpense × (1 + percent/100)`. But `computeTotals()`'s `profitPercentDisplay` (line 72) reports a *different* metric — **margin on final price**: `profitAmount / finalPrice × 100`. These disagree for every nonzero percent: typing "30%" produces a price 30% over cost, but the margin that price represents is 23.08% — the number shown back to the user. A shop owner who assumes "percent" means margin (the common lay interpretation) will systematically mis-price goods, even though the rupee math itself is internally consistent.

**Health score: 80/100.**

---

## POS

**Files inspected:** `src/app/api/pos/{session,redeem-loyalty,undo-redeem-loyalty}/route.ts`, `src/hooks/use-pos-session.ts`.

**Verified good:** `opened_by`/`closed_at`/`expected_cash` all server-derived, never trusted from the request; `expected_cash` computed from `opening_cash + SUM(cash sales_payments for this session)`, not browser arithmetic. Double-open race closed via a caught `23505` unique-violation backed by a documented partial unique index, not a check-then-insert. Permission split: `usePOS` to operate vs. separate `closeRegister` to reconcile — a cashier can't self-close and hide a shortage. `pos_sessions` is in the test suite's write-locked list and this route correctly uses the service client.

**Defect — Medium, unverified against live DB (a policy question, not a clear bug):** no code path writes a negative/refund entry to `sales_payments` (schema requires `amount: positive()`). If staff hand back cash for a return at the register, nothing reduces `expected_cash` for that outflow — reconciliation would show a shortage equal to any such refund, unless the business deliberately disallows cash refunds at the register (plausible, since credit notes look like store-credit/balance-adjustment only).

**Health score: 85/100.**

## Sales — Invoices

**Files inspected:** `src/lib/sales.ts`, `src/app/api/sales/invoices/route.ts`, `src/app/api/sales/payments/route.ts`, `src/lib/public-invoice.ts`, 4 components doing inline total math.

**Verified good:** `computeLineAmount()` recomputes `qty × unitPrice` net of discount **server-side** before insert — its own comment states this exists because a forged client total "meant a ₹100 taxable value and ₹18 of tax on a line that reads '10 × ₹2,000'"; confirmed actually wired in. `deriveInvoiceBalance()` is the single canonical formula (`max(0, total - credits) - payments`), explicitly never a stored/cached column. Payment recording requires `managePayments` (a previously-wrong permission, now fixed per its own comment) and goes through `record_sales_payment()` — a `SELECT ... FOR UPDATE` + INSERT RPC specifically closing a double-payment race the comment describes in detail. Public invoice sharing resolves through a SECURITY DEFINER RPC keyed by an opaque token, not a sequential ID — no enumerable ID in the URL (token entropy itself not verifiable without the live DB).

**Defect — Low:** 4 components (`invoice-html-preview.tsx:41`, `invoice-import-wizard.tsx:207`, `product-line-items-editor.tsx:353`, `quotation-form.tsx:101`) recompute a line-items total inline with a bare `.reduce((s,i)=>s+i.amount,0)` instead of the canonical `computeLineItemsTotal()`, which has an `|| 0` guard the inline versions lack — functionally identical today, but an `undefined`/`NaN` amount would silently propagate as `NaN` in these 4 spots instead of defaulting to 0.

**Health score: 88/100.**

## Sales — Credit Notes

**Verified good:** `manageCreditNotes` required; the whole operation (validation + insert + inventory restock) happens inside one `SELECT ... FOR UPDATE`-locked RPC, replacing a documented earlier read-then-insert that let two near-simultaneous credit notes double-credit and double-restock the same invoice.

**Defect — Medium, unverified against live DB (flagged for Phase 3, not confirmed exploit):** unlike invoices, this route does **not** re-derive each line's `amount` from `qty × unitPrice` server-side — it passes the client-submitted `amount` (schema only requires `.nonnegative()`) straight through. If the RPC's cap only checks cumulative *quantity* and not cumulative ₹ against the original unit price, a user could submit `qty: 1` at an inflated `amount` and receive a larger credit than the item's actual value. The RPC body wasn't located in this static pass to confirm either way.

**Health score: 80/100, pending verification.**

## Sales — Quotations

**Verified:** canonical `computeLineItemsTotal()` used correctly for `taxableAmount`; status transitions on a separate endpoint from main CRUD, consistent with the doc-status pattern seen elsewhere.

**Not verified:** quotation→invoice conversion, expiry handling.

**Health score: 75/100 (lower confidence).**

## Sales — Recurring Invoices

**Verified — well-engineered:** the advance of `next_run_date`/`occurrences_generated` is a **conditional update** (`.eq("next_run_date", profile.nextRunDate)`), not a blind write — its comment explains this exists because the daily cron and the "Generate now" button can both load the profile and both act; an unconditional update previously let both pass the due-check and double-bill a customer for one period. If the conditional update matches zero rows, the invoice/ledger rows just inserted are deleted by hand as a compensating action — a manual but functionally sound compensating-transaction pattern given no cross-call DB transaction is possible here.

**Health score: 90/100** — one of the strongest pieces of business logic found in this audit.

## Unified Sales

Reporting-aggregation layer (`src/lib/unified-sales.ts`) combining stitching + product-sales revenue, feeding Combined P&L/dashboard KPIs — not independently re-verified against `getMonthly()`/`getCombinedForRange()` in this pass; deferred to Phase 5 (cross-module financial consistency), which is exactly the right place for it given Reports' own cross-report findings above.

**Not scored — deferred to Phase 5.**

---

## Settings

**Files:** 31 `page.tsx` files under `src/app/(app)/settings/*`. Structural sweep only; `module-licensing/page.tsx` and `users/page.tsx` spot-read, both fully wired to real hooks/mutations. No defects found at this depth.

**Health score: 78/100** — functionally complete on inspection; not exhaustively verified per-page.

## Permissions

`resolvePerms(role, custom, roleDefaultOverrides)` (`src/lib/permissions.ts:373-378`): precedence `ROLE_DEFAULTS[role]` → shop-wide `roleDefaultOverrides` → per-user `custom` (wins). Sane, correct "most-specific wins" precedence, and `security-invariants.test.ts` already asserts this matches the SQL-side `has_perm()` literal byte-for-byte.

### 🔴 Finding — HIGH — `user_roles` SELECT policy regresses to fully-open via the project's own documented sync tool, due to two migrations with different policy names racing each other

- `lockdown_user_roles_writes.sql` creates `user_roles_select_authenticated` — `FOR SELECT TO authenticated USING (true)` (full-table read).
- `lockdown_reads_per_row.sql` (its own header says it should run *after* `lockdown_reads_whole_table.sql`) dynamically drops whatever SELECT policy currently exists and creates `user_roles_select_scoped` — `email = own OR has_perm('manageUsers')`.
- `scripts/sync-migrations.mjs:65,90-96` — the documented, supported tool for catching a deployment up to current — applies all 178 files in **plain alphabetical filename order**. Alphabetically, `lockdown_reads_per_row.sql` (`r`) sorts **before** `lockdown_user_roles_writes.sql` (`u`).
- **Net effect of running the documented sync tool:** `lockdown_user_roles_writes.sql` runs *last* and its `CREATE POLICY ... USING (true)` only ever drops a policy by its *own* name — never looks for or removes `user_roles_select_scoped`. Postgres ORs permissive policies together: once both exist, the effective policy is `scoped OR true` = **true**. Every authenticated user (any role) can then read every row of `user_roles` — email, role, `custom_permissions`, `linked_employee_id`, phone (column-level grants separately keep `pin_hash`/`failed_pin_attempts`/`pin_locked_until` protected, confirmed via `security-invariants.test.ts`'s `CREDENTIAL_COLUMNS` — so credential hashes stay safe, but the full staff/role/permission directory does not).
- This is precisely the "permissive-policy OR" failure class the Sept audit fixed once already (`fix_user_roles_anon_phone_lookup.sql`), **reappearing between two different migrations that are each individually correct but don't account for each other**, in a project with no migration-tracking table to catch the ordering conflict.
- **Caveat (per Phase 1 §6):** not verifiable as currently-live on any deployment without DB access — but it is a live, reproducible defect in the migration files, triggerable by the project's own documented maintenance tool.
- **Recommended fix:** make `lockdown_user_roles_writes.sql`'s SELECT-policy step a no-op if `user_roles_select_scoped` already exists (or delete that block entirely — `lockdown_reads_per_row.sql` is the authoritative later pass), and add a regression test to `security-invariants.test.ts` asserting at most one SELECT-granting policy name exists per locked-down table across the whole migration set.

**Health score: 60/100** — `resolvePerms` itself is correct and tested; the RLS layer it depends on has a real file-ordering hazard on one of the most sensitive tables in the schema.

## WhatsApp

Confirmed by direct code read, not just trusted from comments: `src/app/api/webhooks/whatsapp/route.ts` matches inbound messages to orders via `.eq("mobile", mobile)` (the sender's own number) before passing the filtered array into `generateConciergeReply()`, which takes it as a plain parameter rather than running its own query — the model has no path to request another customer's data; the file's "only this customer's own data" header comment holds up. Both this route and `webhooks/meta-social/route.ts` verify inbound signatures with `crypto.timingSafeEqual` against an HMAC-SHA256 digest — correct webhook authentication.

**Health score: 82/100.**

## AI Briefing / AI Chatbot (Copilot)

### 🟠 Finding — Medium, architectural — Copilot's business-data tools run through a service-role client with no per-user permission scoping in the agent loop

`src/app/api/chatbot/route.ts:75` calls `runAgentTurn(question, glossary, history)` — no `user`/`role`/`employeeId`/`perms` argument passed. `src/lib/chatbot/claude.ts` has zero references to any of those identifiers. The registered tools (`get_pending_orders`, `get_aging_report`, `get_ready_uncollected`, `get_delivered_unpaid`, `search_customer_orders`, `get_invoice_status_summary`) therefore execute against the full, unscoped business dataset regardless of the asking user's actual permission flags. The route's own comment even states *"RLS on this table [`chatbot_messages`] is permissive... the real per-user scoping happens here"* — but that scoping is applied only to the conversation-log table, not to what the tools themselves can query.

**Not currently exploitable under default config** — only `admin`/`manager` have `useChatbot: true` by default, and `manager` already has `viewReports: true`, overlapping with what these tools expose. **Real exposure scenario:** `resolvePerms`'s confirmed precedence means a shop admin can grant `useChatbot: true` to a `sales` or `tailor` user via `custom_permissions` — an intended, supported customization path — and that user would gain full company-wide order/invoice-aging visibility through the Copilot with no further gate, bypassing the permission model the rest of the app enforces everywhere else. The gap is structural (no scoping mechanism exists in the tool layer at all), not a confirmed breach of today's default roles.

**Recommended fix:** thread the resolved `Permissions` (or at least a role string) into `runAgentTurn`, and have each tool check the relevant flag before querying.

`src/app/api/ai/daily-briefing/route.ts` correctly uses `CRON_SECRET` bearer auth.

**Health score: 70/100.**

## Dashboard Widgets / Custom Dashboard Cards

`src/lib/custom-card.ts` (204 lines) — structural read only, no defect found in the time available; not deeply verified.

## App Shell

Not independently re-audited — this session built/touched `topbar.tsx`/`lite-chart-gate.tsx`/the Light-Weight settings section earlier in the same session with fresh `tsc`/`eslint`/`vitest`/`next build` verification at the time; carrying that forward rather than re-reading cold.

---

## STATUS: Phase 2 complete — all 7 investigations returned

**Summary of health scores:** Dashboard 78, CRM 85, Customers 55, Loyalty 60, Orders 82, Manufacturing 85, Measurements (not scored), Inventory 78, Purchases 82, Cost Estimator 80, POS 85, Sales/Invoices 88, Credit Notes 80, Quotations 75, Recurring Invoices 90, Unified Sales (deferred to Phase 5), Employees 85, Payroll 88, Expenses 72, Reports 58, Settings 78, Permissions 60, WhatsApp 82, AI Copilot 70, Dashboard Widgets (not scored), App Shell (carried forward, not re-scored).

**Two HIGH-severity, concretely-evidenced security findings** came out of this phase (both detailed above and cross-referenced into Phase 3): the unrevoked `award_loyalty_points` SECURITY DEFINER grant (Customers), and the `user_roles` RLS policy-ordering hazard (Permissions). Both should be treated as priority items — see the consolidated Phase 3 document and the status report for immediate-containment recommendations.
