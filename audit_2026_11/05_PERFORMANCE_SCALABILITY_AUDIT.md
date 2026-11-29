# Performance & Scalability Audit
**Phase 6 of 11.** Static analysis only. Does not redo `supabase/audit/FASHION_FLOW_PERFORMANCE_AUDIT.md` (already found/fixed `user_roles` seq-scans, notification-bell over-fetch, a `buildTailorWorksheet()` N+1; left `app_settings`' 46,176-call volume explicitly deferred). Builds on Phase 2's `fetchWarehouseStock()` unpaginated-query finding.

## Frontend

- **React Query config** (`src/app/providers.tsx:21,44-45,53`): `staleTime: 30_000`, `retry: 2` with capped exponential backoff, `refetchOnWindowFocus` conditionally disabled under Light Weight mode. A prior `refetchOnMount: "always"` default was removed after it caused a real production egress-quota overage (documented in-code). **No thundering-herd risk identifiable from config alone** at any concurrency tier checked.
- **Bundle size**: `xlsx` has zero static imports in any client component. `jsbarcode`/`@zxing/*`/`qrcode` are statically imported in exactly 3 small, feature-specific client components — contained blast radius. `@react-pdf/renderer` is only imported in `src/app/api/**/route.tsx` server route handlers, never shipped to the client bundle regardless of import style. **No defect found.**

## Backend

- **🟠 Finding P-1 (Medium) — the prior audit's `app_settings` caching fix is not applied consistently.** `src/lib/supabase/app-settings-cache.ts` adds a 15s-TTL cache for exactly two hot keys (`roleDefaultOverrides`, `moduleEntitlements`), used by `getServerUser()` and the proxy. But 4 server-side API routes read `moduleEntitlements` directly, bypassing the cache entirely: `src/app/api/orders/route.ts:471` (a hot path — every order create/edit), `src/app/api/cron/planner-reminders/route.ts:24`, `src/app/api/cron/task-reminders/route.ts:29`, `src/app/api/webhooks/razorpay/route.ts:74`. The prior audit measured this exact key at ~30% of request volume — these 4 routes get none of the fix's benefit. `src/hooks/use-current-user.ts:62` also reads `roleDefaultOverrides` raw, but that's client-side and already covered by TanStack Query's own cache. **Fix: route the 4 server-side reads through `getCachedAppSetting()`.**
- **🟡 N+1 (Low, cron-only)**: `src/app/api/recurring-invoices/generate/route.ts:36-38` loops sequentially over due profiles, one `generateInvoiceFromProfile()` await per profile. Not user-latency-facing (daily cron), but execution time scales linearly with due-profile count. Two other grep-flagged candidates (`inventory/products/route.ts`, `targets/leads/*`) are sequential-step-for-one-entity, not true collection N+1s — not real findings.
- **No other unpaginated aggregations found** beyond the already-documented `fetchWarehouseStock()`. Every other `ledger`/`history`/`activity`/`log`-named hook either already paginates or doesn't aggregate client-side.

## Database

Not independently re-verified this pass (static-only) — the prior audit's `pg_stat_statements`-based findings are not re-litigated here.

## Scalability Scenarios (explicitly labeled — none of this is measured)

| Tier | Assessment | Basis |
|---|---|---|
| 10 concurrent | No strain expected. | **Theoretical** |
| 50 concurrent | Likely fine; Finding P-1's bypass routes become the first thing worth fixing before this tier, since order create/edit is hot and frequent. | **Estimated**, from the prior audit's own measured ~30% figure |
| 100 concurrent | `has_perm()` invoked inside every RLS policy means a function call per row-check; whether it's planner-cached cannot be assessed without `EXPLAIN ANALYZE` on live data. | **Unknown — needs load testing** |
| 500 concurrent | Service-role-client writes funnel through whatever pool-slice allocation Supabase's pooler gives that role vs. `authenticated` reads — a property of the Supabase project config, not this codebase. | **Unknown — needs load testing / pooler config review**, outside this audit's access |
| 1000 concurrent | The two sequential-write race conditions already found in Phase 2 (payroll overlapping-period, piece-rate double-pay) move from "needs two users to collide within milliseconds" to "will eventually collide." | **Theoretical**, extrapolating a confirmed code-level race condition |

**Overall verdict:** nothing found suggests a hard architectural ceiling below ~100–500 concurrent users. The honest limiting factor is that this audit has no live-database access — RLS query-plan cost and Supabase pooler connection-slot allocation are the two things that would actually determine behavior at higher tiers, and both are explicitly unverifiable here; they require load-testing against a real project, not further estimation.
