# Fashion OS / Fashion Flow — Application Architecture
**Phase 1 of 11 — Forensic Audit**
**Audit date:** 2026-11-29
**Method:** Static repository analysis only — no live Supabase connection available in this environment (no credentials configured). Every claim below is grounded in an actual file read or command output, cited by path. Where something cannot be verified without a live database, it is marked **UNVERIFIED (needs live DB)**, not asserted.

**Prior audit context (material to this report):** `supabase/audit/FASHION_FLOW_SUPABASE_FORENSIC_AUDIT_FINAL.md` (dated Sept 2026, committed Oct 27 2026) and `supabase/audit/FASHION_FLOW_PERFORMANCE_AUDIT.md` already conducted a rigorous security + performance forensic pass under the same no-live-DB constraint, and multiple migrations in `supabase/migrations/` implement their fixes. 178 migration files exist, the newest dated 2026-11-25 (4 days before this audit) — meaning real development has continued since that prior audit, and this is a from-scratch audit covering the current state, not a verification of the prior one's fixes specifically (per explicit instruction).

---

## 1. Technology stack (from `package.json`)

| Layer | Technology | Version |
|---|---|---|
| Framework | Next.js (App Router) | 16.2.12 |
| UI runtime | React | 19.2.4 |
| Language | TypeScript | ^5 |
| Styling | Tailwind CSS | ^4 |
| UI primitives | `@base-ui/react` (shadcn-style) | ^1.6.0 |
| Backend/DB | Supabase (`@supabase/supabase-js`, `@supabase/ssr`) | ^2.111.0 / ^0.12.4 |
| Server-side data layer | TanStack Query | ^5.101.4 |
| Native shell | Capacitor (Android) | ^8.5.1 |
| AI | `@anthropic-ai/sdk`, `@google/genai` | ^0.127.0 / ^2.16.0 |
| PDF generation | `@react-pdf/renderer` | ^4.5.1 |
| Password/PIN hashing | `bcryptjs` | ^3.0.3 |
| Barcode/QR | `@zxing/browser`, `@zxing/library`, `jsbarcode`, `qrcode` | — |
| Push notifications | `web-push` | ^3.6.7 |
| Spreadsheet export | `xlsx` | ^0.18.5 |
| Validation | `zod` | ^4.4.3 |
| Direct Postgres driver | `pg` | ^8.22.0 (used by onboarding/migration scripts, not the app runtime) |
| Testing | `vitest` | ^4.1.10 |

No ORM is used — all database access is via the Supabase JS client (`supabase.from(...)`) from hooks on the client, or `createClient()` (service/server client) in API routes, relying on PostgreSQL RLS as the data-access control layer rather than an application-level ORM permission model.

## 2. Repository scale (measured)

```
src/components:  335 .tsx files
src/hooks:       122 .ts files
src/lib:         261 .ts files
src/app pages:   222 page.tsx files
src/app/api:     222 route.ts files
Total src LOC:   141,768 lines (.ts + .tsx)
supabase/migrations: 178 .sql files (oldest-to-newest filenames, no migration-tracking table — see §6)
```

This is a large, mature codebase. A truly exhaustive line-by-line audit of every one of ~1,160 source files is not achievable with real rigor in this session; subsequent phases prioritize financially/security-critical code paths and document confidence level per finding rather than claiming uniform depth.

## 3. Top-level application structure

```
src/
  app/
    (app)/          — authenticated app shell: dashboard, crm, orders, pos, inventory,
                       manufacturing, employees, purchases, sales, reports, expenses,
                       cost-estimator, copilot, targets, payments, settings, notifications,
                       activity-log, share
    api/            — 222 route.ts handlers across 41 top-level namespaces (admin, ai,
                       attendance, auth, branding, chatbot, cost-sheets, cron, customers,
                       dashboard, employees, expenses, holidays, inventory, leave-requests,
                       leave-types, login-events, measurements, notes, notifications, orders,
                       payroll, pos, presence, price-lists, products, public, purchases,
                       recurring-invoices, reports, sales, settings, sheets, targets, todos,
                       user-roles, webhooks, whatsapp, whatsapp-gallery, work-orders)
    login/, signup/, checkin/, launch/, invoice/, track/, statement/, enquiry/, privacy/
                    — unauthenticated/public routes (see §5)
    layout.tsx      — root layout: fonts, Light-Weight/text-size/theme blocking scripts, <Providers>
    providers.tsx   — React Query client, ThemeProvider, FontLoader, ColorThemeLoader, etc.
  components/       — 335 files: app-shell (nav/topbar/sidebar), per-module UI, shared `ui/` primitives
  hooks/            — 122 files: one hook module per data entity/feature, almost all client-side
                       `useQuery`/`useMutation` wrappers around `supabase.from(...)`
  lib/              — 261 files: business rules, formatting, permissions, analytics/report
                       calculations, Supabase client factories, PDF generators, auth helpers
  proxy.ts          — Next.js 16's renamed middleware entry point (see §4)
```

## 4. Request-time security architecture (the real gate, not the UI)

This is the single most important architectural fact for the later security phase, so it is stated precisely here:

- **`src/proxy.ts`** is Next.js 16's renamed middleware (confirmed by its own comment: "Next.js 16 renamed Middleware to Proxy"). Its `matcher` config explicitly **excludes `/api` routes** (`"/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$|api).*)"`). This means:
  - **Page routes** (`/orders`, `/crm`, `/reports/*`, etc.) go through `updateSession()` (`src/lib/supabase/session.ts`), which performs real server-side checks: unauthenticated → redirect to `/login`; a restricted role hitting a restricted route → redirect; a disabled module/report/settings leaf → redirect. This is enforced per-request, server-side, not just hidden UI.
  - **API routes get none of this.** Every one of the 222 `route.ts` files is individually responsible for its own authentication and authorization. There is no centralized gate.
- **`src/lib/auth-server.ts`**'s `getServerUser()` is the shared helper API routes are expected to call: it resolves the Supabase session, loads `user_roles.role`/`custom_permissions`, merges `roleDefaultOverrides` (app_settings), and returns resolved `Permissions` (`src/lib/permissions.ts`, 394 lines). This is the correct pattern *if every route that needs it calls it* — **Phase 4 must verify this empirically (grep + per-route read), not assume it from the pattern's existence.** A single forgotten `getServerUser()` call on a mutating route is a real, silent authorization bypass.
- **`src/app/(app)/layout.tsx`** is a **client component** (`"use client"`). Its own redirect-on-expired-session logic and any role-based UI hiding there is convenience/UX only — confirmed by its own neighboring comment in `session.ts`: *"the client-side redirect in (app)/layout.tsx only hides the UI after mount; a restricted role hitting these paths directly must be bounced here too"* (i.e., the proxy-level check exists precisely because the layout-level one is not a real boundary).
- **Public, unauthenticated paths** (`PUBLIC_PATHS` in `session.ts`): `/login`, `/signup`, `/launch`, `/checkin`, `/invoice/view`, `/track`, `/statement/view`, `/enquiry`, `/privacy`, `/api/public`, `/api/recurring-invoices/generate`. `/checkin` has its own separate cookie-based session (`src/lib/attendance-auth.ts`) for PIN-based shop-floor login, distinct from Supabase Auth entirely — a second, parallel auth system that Phase 4 must audit independently (PIN hashing, lockout, cookie security).
- **Module licensing / entitlements** (`src/lib/entitlements.ts`) is enforced at the same proxy layer, reading `app_settings.moduleEntitlements`, described in its own comment as "already soft/fail-open by design" — i.e. a deliberately non-strict control, not a security boundary (a billing/licensing gate, not a data-access one).

**Net architectural conclusion:** the application's real data-security model is **RLS in Postgres + per-route `getServerUser()`/permission checks in API handlers**, with the Next.js proxy and client layout providing navigation-level convenience on top. This matches Supabase's own documented best-practice pattern (RLS as the actual gate) and is **not** itself a defect — but it means Phase 4's job is specifically to verify, route by route and policy by policy, that this discipline was actually followed everywhere, since there is no structural mechanism that would catch a single missed check.

## 5. Dual authentication systems (architectural risk, flagged for Phase 4/Phase 3)

Two independent authentication mechanisms coexist:
1. **Supabase Auth** (email/password or similar) — the primary login for office/admin users, session cookie managed by `@supabase/ssr`.
2. **PIN-based check-in** (`/checkin`, `src/lib/attendance-auth.ts`) — a separate cookie-based session for shop-floor staff with no email account, authenticating against `user_roles.pin_hash` (bcrypt). The prior Sept audit's Critical Finding #1 (`user_roles` readable by `anon` including `pin_hash`) was specifically about this second system's credential material being exposed through the first system's data layer (RLS on a shared table) — a concrete example of why two auth systems sharing one table is a recurring risk class. Phase 3/4 must independently re-verify the current state of every policy on `user_roles`, not assume the prior fix is still intact given 50+ migrations have landed since.

## 6. Migration/deployment model (no tracking table)

`scripts/sync-migrations.mjs`'s own header comment states plainly: *"There's no migration-tracking table in this project (files are applied by hand or via onboard-customer.mjs, not the Supabase CLI's own migration history)."* Consequences, stated precisely:
- **It is impossible, even with live DB access, to query "which migrations are applied"** the normal way (no `supabase_migrations.schema_migrations` or similar table is relied upon). The only way to know current live state is to read `information_schema`/`pg_policies`/`pg_proc` directly and compare against the migration files' *intent* — exactly the method the prior Sept audit used.
- **This audit (static-only) cannot determine which of the 178 migration files are live on any given deployment.** Every finding in Phases 3/4 about RLS/functions is therefore a finding about **what the migration files specify should be true**, not a confirmed live state. This is stated once here and will not be re-qualified every time below — treat every DB-layer finding as "per the migration files as written" unless otherwise noted.
- Each customer deployment is a **separate Supabase project** per `src/lib/entitlements.ts`'s architecture notes (seen earlier this session) — multi-tenant-by-deployment, not a shared multi-tenant schema. This bounds blast radius of a given project's misconfiguration to that one customer, but also means 178 migrations must be correctly applied, in order, to *every* deployment independently, with no tooling that confirms they all landed.

## 7. External integrations

- **Supabase** — Auth, Postgres (RLS-gated), Storage (media), Realtime (at least one channel subscription confirmed in `use-notifications.ts` this session).
- **Anthropic / Google GenAI** — AI Copilot (`/copilot`, `src/app/api/ai/*`, `src/app/api/chatbot/*`). The prior Sept audit found and fixed 4 **dead** legacy chatbot RPC functions that leaked PII + plaintext API keys to `anon` (High Finding #3) — confirms this integration boundary has a real history of exposure risk; Phase 3/4 re-examines its current state independently.
- **WhatsApp Cloud API** — `src/app/api/whatsapp/*`, config stored in `app_settings.whatsappCloudApiConfig` (one of the keys the prior audit specifically hardened with RESTRICTIVE DELETE policies).
- **Web Push** — `web-push` package, `src/app/api/notifications/*` presumably handles subscription/send.
- **Capacitor (Android native shell)** — camera, geolocation, haptics, push notifications, status bar; `/launch` is the native entry point per `session.ts`'s own comment.

## 8. Known architectural risks (carried forward into later phases)

1. **No centralized API authorization gate** — every one of 222 API routes must individually remember to call `getServerUser()` and check the right permission flag. **Phase 4 priority #1.**
2. **Shared `user_roles` table backs two different auth systems** (Supabase Auth + PIN check-in), with a documented history of RLS misconfiguration exposing PIN hashes. **Phase 3/4 priority #1.**
3. **No migration-tracking table** — this audit's DB-layer findings describe migration-file intent, not confirmed live state, for every deployment. **Stated once, applies throughout Phases 3–4.**
4. **Per-deployment Supabase projects** with manual (non-CLI-tracked) migration application — correctness depends entirely on operational discipline, with no automated drift detection found in the repository.
5. **141,768 lines across ~1,160 files** — later phases will prioritize financially/security-critical paths (orders, payments, payroll, POS, purchases, RLS/auth) over exhaustive uniform coverage, and will say so explicitly per finding.

## 9. What this audit cannot do (stated once, applies to all later phases)

- No live `EXPLAIN ANALYZE`, no live `pg_stat_statements`, no live `pg_policies`/`pg_proc` query — Phase 3/6 DB claims are from migration-file text only.
- No live penetration testing against real auth/RLS behavior — Phase 4 claims are from code/policy-file tracing, not reproduced exploitation, unless otherwise stated.
- No access to production logs, error tracking, or monitoring data — Phase 10 claims about operational posture are from configuration files only.

---
**Next:** Phase 2 — Module-by-module forensic audit, prioritized by business/financial criticality, starting with Orders, POS, Payments, Purchases, Payroll, and the permissions/RLS-adjacent Settings modules.
