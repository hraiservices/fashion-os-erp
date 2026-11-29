-- Forensic audit finding (2026-11, Phase 3 Finding DB-1, HIGH). award_loyalty_points() is
-- SECURITY DEFINER (supabase/award_loyalty_points.sql) and was granted EXECUTE to `authenticated`
-- with no permission check and no amount cap inside the function body — both exist only in
-- src/app/api/customers/[mobile]/loyalty-bonus/route.ts (manageCustomers check, MAX_MANUAL_BONUS
-- = 5000). SECURITY DEFINER means it runs with the function owner's privileges and bypasses RLS
-- entirely, so that grant let any logged-in user's browser call it directly:
--   supabase.rpc('award_loyalty_points', { p_mobile: '<any customer>', p_pts: 999999, ... })
-- bypassing both the permission check and the cap, granting unlimited loyalty points
-- convertible to unlimited discounts.
--
-- Fix: same lockdown already applied to confirm_order_payables/confirm_wo_payable/
-- approve_leave_request (lockdown_confirm_payable_rpcs.sql) — revoke the authenticated grant,
-- restrict to service_role only. The one API route that legitimately calls this RPC already
-- holds a service-role client (createServiceClient()) for its own data access, so this is a
-- one-line client swap in that route, not a new dependency.
REVOKE ALL ON FUNCTION public.award_loyalty_points(TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.award_loyalty_points(TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.award_loyalty_points(TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) TO service_role;
