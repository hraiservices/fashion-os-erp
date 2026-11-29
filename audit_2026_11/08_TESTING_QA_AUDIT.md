# Testing & QA Audit
**Phase 9 of 11.**

## 1. Real test inventory (measured)
`find src -name "*.test.ts" -o -name "*.test.tsx"` → **61 test files, 4,585 lines total.** All are co-located `.test.ts` unit tests under `vitest`; zero `.test.tsx` component tests, zero E2E tests anywhere in `src`. No integration-test harness (no DB-backed test suite) exists — consistent with `security-invariants.test.ts`'s own stated reasoning that there is no DB in the unit-test environment.

Smallest-to-largest, one line each: `sales-pieces` (12), `measurement-diff` (13), `customer-spend-chart` (17), `occasions`/`referral-nudge`/`shop-links` (18), `order-tailor`/`trial` (19), `employee-ids`/`purchases` (20), `seasonal-rush`/`win-back` (21), `whatsapp-lead-capture` (23), `fabric-forecast` (26), `lead-templates` (28), `planner` (30), `order-risk` (32), `lead-oneliner`/`unit-convert` (33), `lead-import`/`reorder` (34), `collections`/`needs-me`/`targets-api` (35), `order-sort` (39), `lead-media` (43), `public-order-status` (44), `lead-types` (45), `notification-alerts` (47), `order-split` (50), `error-message` (52), `gst`/`lead-sequences` (53), `lead-stages` (55), `targets-reports` (56), `app-settings-cache` (57), `inventory`/`numbers-query` (61), `whatsapp-export` (66), `measurement-profiles` (70), `targets-server` (73), `fetch-all` (76), `lead-response`/`task-repeat` (83), `order-materials` (92), `lead-import-plan` (101), `garment-checklist` (104), `mini-sheet` (106), `day-book-extras` (125), `audit-accounting` (126), `today-snapshot` (134), **`payroll` (138)**, **`piece-rate` (140)**, `lead-insights` (144), `work-tasks` (152), `business-rules` (176), `permissions` (185), `targets` (303), `security-invariants` (330), `targets-share` (332).

## 2. Coverage ratio (measured)
- `src/lib`: 201 non-test files, 61 test files → **≈30% have a same-named test** (approximate — some tests cover sibling files).
- `src/hooks`: 122 files, **0 test files.** Every data-fetching/mutation hook in the app has zero direct unit coverage — React Query hooks are harder to unit-test without a harness, which is absent here. A real, stated gap.

## 3. 🔴 Critical finding — every Phase 2 business-logic bug was found by reading code, not by a failing test
Checked directly: `commission.ts`, `analytics.ts`, `combined-reports.ts`, `order-profit.ts`, `sales.ts`, `cost-sheet.ts` — **all six have zero test files.** These are exactly the six files Phase 2 found real, user-facing defects in:
- `commission.ts` — doesn't exclude cancelled orders.
- `analytics.ts`/`combined-reports.ts` — three disagreeing "stitching cost" definitions (this audit's highest-value finding).
- `order-profit.ts` — the one correct definition, untested, so nothing would catch it drifting if someone "fixed" one of the other two to match it incorrectly.
- `sales.ts` — the canonical `computeLineItemsTotal`/`deriveInvoiceBalance` helpers, untested, with 4 components duplicating the formula inline instead.
- `cost-sheet.ts` — the markup-vs-margin confusion.

By contrast, `payroll.ts` and `piece-rate.ts` *do* have substantial tests (138/140 lines) — these did **not** catch the two race conditions Phase 2 found, because race conditions require concurrent execution a synchronous unit test cannot exercise. This is an inherent limitation of the test *type* present, not evidence the existing tests are weak.

**Conclusion:** this audit's value was concentrated almost entirely in files with no automated safety net. The project's testing investment is real and well-targeted at previously-discovered bugs, but has a systematic blind spot on cross-module financial-consistency and markup/margin-semantics bug classes — exactly what Phase 2 found.

## 4. Test quality — meaningful, not superficial
Read `payroll.test.ts` and `gst.test.ts` in full. Both are genuinely behavioral, with real numeric assertions against documented business rules and explicit comments naming the exact prior bug each guards against (e.g. `payroll.test.ts`: *"a 4-day run with zero recorded absences previously paid the employee their ENTIRE monthly salary... because the old formula divided the rate by the period's own length rather than the month's"*). `gst.test.ts` correctly exercises intra-state (CGST+SGST), inter-state (IGST), and no-tax branches with exact expected values. **No snapshot tests, no trivial assertions found anywhere sampled.** The test suite that exists is high-quality; the problem is coverage breadth, not depth.

## 5. Top coverage gaps, ranked by confirmed-defect density in similar untested code
1. `src/lib/combined-reports.ts` / `src/lib/analytics.ts` — confirmed HIGH-severity cross-report inconsistency, zero tests.
2. `src/lib/order-profit.ts` — the "correct" reference calculation, nothing pinning it in place.
3. `src/lib/cost-sheet.ts` — confirmed Medium markup/margin defect, zero tests.
4. `src/lib/commission.ts` — confirmed Medium cancelled-order-inclusion defect, zero tests.
5. `src/lib/sales.ts` — canonical money formulas, duplicated inline elsewhere with no guard, zero tests on the canonical version.
6. All 122 files in `src/hooks` — zero coverage of any kind; `security-invariants.test.ts` statically covers the write-locked-table discipline, but actual hook *behavior* (optimistic updates, cache invalidation, error handling) is entirely unverified by automation.
7. `src/lib/piece-rate.ts` / `src/lib/payroll.ts` — tested for sequential logic; the two confirmed race conditions need an integration/load-test harness this project doesn't have.
8. `src/lib/custom-card.ts` — read structurally in Phase 2, not deeply verified, no test file.
9. `src/lib/public-invoice.ts` — the token-based public-sharing security boundary (Phase 2 flagged its entropy as unverifiable), no test asserting token uniqueness/format.
10. `src/lib/chatbot/claude.ts` (Copilot agent loop, Phase 2's Medium authorization-scoping finding) — no test coverage for the tool-permission gap.
