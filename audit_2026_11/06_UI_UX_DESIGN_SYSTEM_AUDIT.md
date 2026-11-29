# UI/UX & Design System Audit
**Phase 7 of 11.** Static analysis only. Not a recommendation to change UI framework (Next.js / Tailwind v4 / base-ui-shadcn stays).

## 1. Design token consistency
`src/app/globals.css`'s `:root` (lines 98-137) defines a clean OKLCH-based token set (`--background`, `--foreground`, `--primary`, `--chart-1..5`, `--sidebar-*`, `--radius`), consumed via Tailwind's `@theme inline` mapping — standard shadcn convention. `src/lib/ui-tones.ts`'s `TONES` (6 hues × 5 classes) uses only named Tailwind classes with explicit `dark:` variants throughout — no hardcoded hex anywhere in the file. Spot-checked 5 non-chart component files (`stage-badge.tsx`, `badge.tsx`, `attendance-month-grid.tsx`, `topbar.tsx`, `customer-list-row.tsx`): zero bare hex codes in any of them. **No inconsistency found.**

## 2. Mobile responsiveness pattern consistency
Checked 5 list/report pages. All 5 correctly dual-render, but via **3 different desktop-table abstractions**: `reports/overdue` and `reports/stage-amounts` use `MobileRecordList`/`Card` + a dedicated `ReportTable`; `expenses` and `inventory/products` use `MobileRecordList` + `hidden ... sm:block` wrapping a plain `<table>`; `purchases/vendors` uses a generic `DataTable` with its own built-in responsive handling. **No page is missing either breakpoint — nothing is broken on mobile or desktop.** The finding is a minor consolidation opportunity (3 desktop-table implementations for one conceptual pattern), not a functional defect.

## 3. Accessibility
`aria-label` density is reasonable where icon-only buttons exist in the sampled files (`crm/page.tsx`, `topbar.tsx`, `attendance-month-grid.tsx`) — no missing-label pattern found in this sample.

**🟡 TONES contrast is confirmed unverified, not confirmed broken.** The only contrast logic in the codebase is `relativeLuminance()` in `src/lib/color-themes.ts`, used to pick black/white foreground for a *custom* shop accent color — it is never applied to `TONES`' own hardcoded Tailwind shade pairs (e.g. `text-blue-700` on `bg-blue-50`). These are standard Tailwind combinations, typically WCAG-AA-safe by convention, but no validator has actually run against them.

## 4. Empty/loading/error state consistency
Checked 5 modules' list pages (CRM, Inventory/Products, Purchases/Vendors, Expenses, Employees): all 5 import and use both `Skeleton` and `EmptyState` from the shared `ui/` components, with the same height-matches-row-height `Skeleton` convention. **Fully consistent.**

## 5. Form consistency
Checked the three largest forms (`employee-form.tsx`, `order-form.tsx`, `invoice-form.tsx`). All three use `react-hook-form`'s `useForm`, but **none render inline per-field error messages** — every validation failure surfaces via a global `toast.error(...)` (e.g. `order-form.tsx:852`, `invoice-form.tsx:266-267,298`). This is applied **consistently** across all three, not an inconsistency — a deliberate convention, not a defect, though a toast doesn't visually point at which field is wrong (a real UX tradeoff worth noting, not fixing).

## 6. Print layouts
Compared `invoice-document.tsx` and `payslip-document.tsx` (of 7 renderers in `src/lib/pdf/`): same `logo`/`shopName` style-key naming and the same conditional-logo-render pattern, only minor cosmetic sizing differences. Consistent. The other 5 renderers were not individually diffed in this pass — flagged as not fully verified, not asserted clean.

## 7. Dark mode
Spot-checked `sidebar.tsx`, `card.tsx`, `kanban-board.tsx` for bare `bg-white`/`text-black` with no `dark:` variant: zero matches in all three. No defect found in this sample.

## Summary
The design system is more internally consistent than typical for a codebase this size. Two actionable items: **TONES contrast never formally validated** (§3), and **three desktop-table abstractions where one would do** (§2, minor consolidation only). Everything else checked (§1, §4, §5, §7) is consistent with the codebase's own conventions; §6 partially verified (2 of 7 renderers compared).
