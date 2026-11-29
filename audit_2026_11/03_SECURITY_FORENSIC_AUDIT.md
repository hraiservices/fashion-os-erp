# Application Security Audit (OWASP-oriented)
**Phase 4 of 11.** Static analysis only. Fills the OWASP-category gaps Phase 2/3 didn't cover — does not re-litigate the two HIGH findings already documented there (`award_loyalty_points` unrevoked grant; `user_roles` RLS policy-ordering hazard).

## 🔴 Finding SEC-1 (HIGH) — Stored XSS in barcode print label via unescaped product name/SKU
**Affected:** `src/lib/barcode.ts`, `printBarcodeLabel()`, ~lines 14–38.

`printBarcodeLabel()` interpolates `product.name`/`product.sku` directly into an HTML string passed to `win.document.write()`, with no `escapeHtml()` call (`grep -c "escapeHtml" src/lib/barcode.ts` → 0). This is inconsistent with the 4 sibling raw-HTML print builders in the same codebase (`tailor-sheet.ts`, `order-coupon.ts`, `thermal-receipt.ts`, `order-tag.ts`), all of which consistently escape user-controlled values before the same kind of `document.write()` call — confirmed by diffing each. Since `product.name`/`sku` are persisted to the DB unescaped at creation time, this is **stored XSS**, not self-XSS.

**Attack scenario:** A user with inventory-write permission (not restricted to admins) sets a product's name/SKU to a script payload. Any user — including an admin — who later opens that product and clicks "Print barcode label" executes the script in a same-origin `window.open()` context, with that viewer's ambient authenticated session (cookies are httpOnly, but `fetch()` calls from the injected script still carry them automatically; `noopener` is not set, so `window.opener` DOM access is also available).

**Business impact:** Internal privilege escalation — a compromised or malicious low-privilege staff account can get arbitrary JS executed in an admin's authenticated session simply by waiting for that admin to print a tampered product's barcode label.

**Fix:** Add the same `escapeHtml()` call the other 4 builders already use, at both interpolation points in `printBarcodeLabel()`.

## 🟠 Finding SEC-2 (MEDIUM) — Raw Postgres/Supabase error messages returned to the client
**Affected:** Representative sample — `src/app/api/customers/route.ts:90`, `src/app/api/expenses/route.ts:38,79`, `src/app/api/purchases/vendors/route.ts:52`; pattern: `return NextResponse.json({ error: error.message }, { status: 500 })`.

Raw driver `error.message` is returned verbatim on 500s — confirmed as a shared idiom across 4 unrelated route files, likely present across most of the 222 API routes (not exhaustively counted; flagged as a pattern, not an exact count). This aids schema reconnaissance (table/column/constraint names) for an attacker probing inputs, including attempts to find a SECURITY DEFINER function like the one in Finding DB-1.

**Fix:** Return a generic client message on 500s; log `error.message` server-side only. (Zod 400-level validation messages are a different, lower-risk category — they describe the caller's own malformed input, not internal schema — and are not part of this finding.)

## 🟠 Finding SEC-3 (MEDIUM) — No security headers configured
**Affected:** `next.config.ts` (read in full — ~15 lines, only `turbopack.root` and a `rewrites()` entry). No `headers()` export exists anywhere.

No CSP, `X-Frame-Options`, `Strict-Transport-Security`, or `X-Content-Type-Options`. Absence of `frame-ancestors`/`X-Frame-Options` means authenticated pages (dashboard, checkin PIN pad, public order-tracking/invoice-share pages) can be iframed by an arbitrary external site, enabling clickjacking. Absence of a CSP removes a second layer of defense against SEC-1 — a `script-src` policy without `'unsafe-inline'` would have blocked the injected `<script>` even without the `escapeHtml()` fix.

**Business impact:** Defense-in-depth gap, not independently exploitable — raises the severity ceiling of SEC-1 (until fixed) and leaves clickjacking theoretically possible.

**Fix:** Add a `headers()` function setting at minimum `X-Frame-Options: DENY`/`SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, and a CSP tuned to the app's actual script/style/image origins (would require inventorying third-party script sources first — not attempted in this static pass).

## 🟡 Finding SEC-4 (LOW/INFO) — No CSRF token mechanism, substantially mitigated by SameSite cookies
`grep -rli "csrf" src` → zero matches; no CSRF token exists anywhere. However the attendance cookie is confirmed `sameSite: "lax"`, and `@supabase/ssr`'s cookie helper (main Auth session) defaults to `sameSite: "lax"` with no override found in `src/lib/supabase/session.ts` — library default, not independently app-confirmed beyond that. `SameSite=Lax` blocks the classic cross-site `<form>` POST CSRF shape in any modern browser.

**Residual risk:** any GET-based state change (not inventoried) wouldn't be covered by Lax; any route using an explicit `sameSite: "none"` override not caught by this grep would be exposed; legacy browsers are unprotected (low real-world exposure in 2026).

**Fix:** No immediate action required given the SameSite mitigation. For defense-in-depth, confirm no state-changing route uses GET, and consider an explicit CSRF token on the highest-value financial mutation endpoints as a second layer.

## Category-by-category summary

| # | Category | Status |
|---|---|---|
| 1 | Rate limiting / brute-force | **Checked, no issue** — `attendance/login` and `auth/phone-login` both enforce 5-attempt/15-minute lockout with generic error messages. |
| 2 | Input validation (zod) | **Checked, no issue** — 6 routes across 5 modules spot-checked, all use zod, 4–50 occurrences/file. Not exhaustive across all 222 routes. |
| 3 | XSS | **SEC-1 (HIGH)** — see above. |
| 4 | CSRF | **SEC-4 (LOW/INFO)** — see above. |
| 5 | Session/cookie security | **Partially verified** — attendance cookie confirmed correct (httpOnly, secure-in-prod, sameSite=lax). Main Supabase Auth cookie's flags rest on `@supabase/ssr`'s library default, not explicit app code — flagged as needing live verification if that matters for compliance. |
| 6 | Dependency vulnerabilities | **Not verified** — no network access to run `npm audit`/check live CVE databases from this sandbox. Versions observed (Next.js 16.2.12, React 19.2.4, `@supabase/supabase-js` 2.111.0, `@supabase/ssr` 0.12.4) should be checked when live access is available. |
| 7 | Security headers / CORS | **SEC-3 (MEDIUM)** for missing headers. **CORS: checked, no issue** — zero `Access-Control-Allow-Origin` usage anywhere; default same-origin-only is correct for a cookie-authenticated app. |
| 8 | Information disclosure in errors | **SEC-2 (MEDIUM)** — see above. |
| 9 | File upload validation | **Checked, no issue** — `uploadOrderImage()`/`parseImageDataUrl()` trust the client-embedded content-type with no app-level re-validation, but the Supabase Storage bucket's own MIME/size enforcement (confirmed correct in Phase 3) is the real, non-bypassable gate. |

## What this phase did not and could not do
- No `npm audit` or live CVE/advisory lookup (Category 6).
- No exhaustive enumeration of the SEC-2 pattern's full blast radius across all 222 routes — characterized from a representative sample.
- No independent verification of the main Supabase Auth cookie's exact flags beyond `@supabase/ssr`'s documented default.
- No live testing of any finding — all evidence is static-code-only, per Phase 0's standing constraint.
