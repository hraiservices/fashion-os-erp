-- Part of the forensic-audit follow-through: of the ~40 SECURITY DEFINER functions the Nov 2026
-- audit flagged as "never individually re-verified" (03_SECURITY_FORENSIC_AUDIT.md §4's
-- recurring pattern — "this codebase's security model repeatedly places the enforcement point
-- one layer below where the architecture's own belt-and-suspenders design would put it"), these
-- two are confirmed real, exploitable instances of exactly that pattern: both perform a real
-- UPDATE (edit_order changes an order's total/advance/garments/tailor; set_order_stage moves it
-- through the stage pipeline), neither checks the caller's permissions or identity in its own
-- body, and — unlike their siblings (confirm_order_payables, confirm_wo_payable,
-- set_tailor_rates_versioned, rename_garment_type, award_loyalty_points, all already locked to
-- service_role only in earlier migrations) — neither ever had an explicit REVOKE/GRANT applied.
--
-- Both are called only from server routes using the service-role client
-- (src/app/api/orders/[id]/route.ts's PATCH handler checks user.perms.editOrder before calling
-- edit_order; src/app/api/orders/[id]/{advance-stage,set-stage}/route.ts check
-- user.perms.changeStage before calling set_order_stage) — the service role bypasses GRANT
-- restrictions entirely, so locking both to service_role only closes the direct-RPC-call bypass
-- (anyone with the anon/authenticated API key calling supabase.rpc('edit_order', {...}) straight
-- from a browser, skipping the permission check those routes exist to enforce) without affecting
-- either legitimate call path at all.
REVOKE ALL ON FUNCTION edit_order(
  TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, NUMERIC, NUMERIC, TEXT, TEXT,
  JSONB, JSONB, JSONB, JSONB, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, NUMERIC, NUMERIC
) FROM PUBLIC;
REVOKE ALL ON FUNCTION edit_order(
  TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, NUMERIC, NUMERIC, TEXT, TEXT,
  JSONB, JSONB, JSONB, JSONB, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, NUMERIC, NUMERIC
) FROM authenticated;
GRANT EXECUTE ON FUNCTION edit_order(
  TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, NUMERIC, NUMERIC, TEXT, TEXT,
  JSONB, JSONB, JSONB, JSONB, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, NUMERIC, NUMERIC
) TO service_role;

REVOKE ALL ON FUNCTION set_order_stage(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION set_order_stage(TEXT, TEXT, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION set_order_stage(TEXT, TEXT, TEXT, TEXT) TO service_role;
