# Code Quality & Architecture Audit
**Phase 8 of 11.** Scale: 141,768 LOC, 335 components, 122 hooks, 261 lib files, 222 pages, 222 API routes.

## 1. Duplicate business logic
Beyond Phase 2's confirmed instance (4 sales components inline-summing instead of calling `computeLineItemsTotal()`), no further lib-function-duplicated-inline instances were found. `src/components/app-shell/utility-rail.tsx:267`'s inline four-function calculator is a standalone widget feature, not a duplicate of an existing `src/lib` calculation. **No new instances. Severity: none.**

## 2. God components / oversized files
| File | Lines |
|---|---|
| `src/components/orders/order-form.tsx` | 1,912 |
| `src/app/(app)/pos/page.tsx` | 1,357 |
| `src/app/(app)/reports/day-book/page.tsx` | 1,179 |
| `src/components/app-shell/utility-rail.tsx` | 1,171 |
| `src/app/(app)/orders/[id]/page.tsx` | 1,020 |
| `src/components/settings/users-section.tsx` | 990 |

`order-form.tsx` is the single largest file in the codebase, nearly double the next-largest. Given Orders is Phase 2's most business-logic-dense module (7-stage machine, measurements, payments, loyalty, rework, splits), real complexity is expected — but 1,912 lines in one component is a genuine decomposition smell: the garment line-items editor, measurement-profile picker, and loyalty/coupon section plausibly warrant extraction, which would also make the duplicate-calculation risk (§1) easier to avoid by construction. **Severity: Medium** (maintainability, not correctness). `pos/page.tsx` and `day-book/page.tsx` are independently confirmed elsewhere in this audit to be legitimately complex — their size is better justified.

## 3. `any` usage — zero found
A naive grep for `: any`/`as any` returned 8 hits; every one is the English word "any" inside a prose comment, not a type annotation. A stricter pattern excluding comments still returns only prose matches. **There is no unsafe `any` typing anywhere in this 141,768-line codebase** — an unusually strong result; most comparable codebases have dozens to hundreds of legitimate escapes. Finding to preserve, not fix.

## 4. Circular imports (lib → components)
One hit: `src/lib/nav-layout.ts` imports from `@/components/app-shell/nav-config.ts`. On inspection, `nav-config.ts` is a pure data/config file (href/label/icon/permission definitions), not a component — it is simply located under `components/app-shell/`. No actual circular-import or coupling risk; no JSX crosses into `lib`. **Severity: Low.** Optional: move `nav-config.ts` into `src/lib` for naming accuracy; no functional benefit.

## 5. Server/client boundary correctness — zero violations
Grepped every `src/app/*.tsx` for `useState`/`useEffect`/`useQuery(` without a `"use client"` directive. One match (`src/app/layout.tsx`) was the word "useEffect" inside a prose comment, not an actual call — a genuine server component. **Zero real violations**, consistent with this session's repeatedly clean `tsc`/`next build` results, which would hard-fail on a real instance of this bug.

## 6. Environment variable exposure
11 distinct `NEXT_PUBLIC_*` variables: `APP_NAME`, `DEMO_PASSWORD`, `DEMO_URL`, `DEMO_USER`, `ENABLE_SELF_SIGNUP`, `MARKETING_SITE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPER_ADMIN_EMAIL`, `SUPPORT_EMAIL`, `VAPID_PUBLIC_KEY`. All but one are unambiguously meant to be public. **🟡 `NEXT_PUBLIC_DEMO_PASSWORD`** (`src/app/signup/page.tsx:19`, fallback `"2026"`) — by definition ships in the client bundle, readable by anyone. Almost certainly a demo-signup prefill convenience, not a real credential, but the name invites confusion with an actual secret; what it gates was not independently re-verified in this pass. **Severity: Low.** Recommend renaming to e.g. `NEXT_PUBLIC_DEMO_PREFILL_PASSWORD` if purely a UI convenience.

## 7. Test coverage
60 `.test.ts` files exist under `src/lib` against 201 non-test `.ts` files — **≈28–30% of lib files have direct unit test coverage.** The remaining ~70–72% — including, per Phase 2, `cost-sheet.ts` (markup/margin confusion), `commission.ts` (cancelled-order-inclusion bug), `combined-reports.ts` (cross-report cost-definition inconsistency) — have no unit tests. **Severity: Medium.** All three of Phase 2's confirmed business-logic defects live in files with zero test coverage, while files that do have tests (`measurement-diff.ts`, `measurement-profiles.ts`, `security-invariants.test.ts`'s own targets) are independently confirmed correct in this audit — a direct, evidence-based correlation between "has tests" and "audit found it correct." Recommend prioritizing unit tests for `combined-reports.ts`, `analytics.ts` (`getStitchingPnl`), `cost-sheet.ts`, and `commission.ts` specifically, because this audit already found real bugs in exactly these untested files. (See Phase 9 for the full cross-reference.)
