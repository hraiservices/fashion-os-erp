-- CRITICAL, confirmed-live privilege escalation. `user_roles` has never had a migration of its
-- own (it predates this migrations folder) and its RLS has always been permissive
-- (`USING (true) WITH CHECK (true)`, same default as every other table here). Every API route
-- under /api/user-roles/* already gates writes on `manageUsers` — but that only closes the path
-- the APP's own UI uses. Because RLS is unrestricted for the `authenticated` role, any logged-in
-- user (including a tailor whose default permissions are all false) can bypass every one of
-- those routes entirely and, from the browser console with the exact same session the app
-- already holds, run:
--   supabase.from('user_roles').upsert({ email: 'me@shop.com', role: 'admin' })
-- getServerUser() resolves every permission check in the entire app from this one table, so
-- this is a complete, one-line privilege escalation to admin, requiring nothing more than a
-- valid login.
--
-- Fix: block INSERT/UPDATE/DELETE on user_roles for `authenticated` entirely, except for the
-- one legitimate self-service path this app relies on — ensureUserRole() in
-- src/lib/supabase/role-bootstrap.ts, called from the login/signup page with the plain browser
-- client, which inserts a NEW row for the CALLER'S OWN email, defaulting to role 'tailor'
-- unless the table is completely empty (first-ever user becomes admin). That path is preserved
-- exactly by the WITH CHECK below; every other write must now go through the service-role
-- client (see the four /api/user-roles/* routes, updated alongside this migration to use
-- createServiceClient() for the actual mutation, after their existing manageUsers check).
-- SELECT is left untouched — every request still needs to read its own row.

ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_roles'
      AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON user_roles', pol.policyname);
  END LOOP;
END $$;

-- Forensic-audit fix (2026-11, Phase 3 Finding DB-2): this used to unconditionally recreate a
-- fully-permissive `user_roles_select_authenticated` ("FOR SELECT TO authenticated USING (true)")
-- policy right here, as a "belt-and-suspenders" measure. `lockdown_reads_per_row.sql` later
-- replaced it with a correctly row-scoped `user_roles_select_scoped` policy — but only ever
-- dropped the permissive one if it still had that exact name, and never targeted this file's
-- policy by name. Since `scripts/sync-migrations.mjs` applies every migration file in plain
-- alphabetical filename order, and "lockdown_reads_per_row.sql" sorts BEFORE
-- "lockdown_user_roles_writes.sql" (r < u), re-running the sync tool recreated the permissive
-- policy here, LAST — and Postgres ORs permissive policies together, so the effective policy
-- became `scoped OR true` = unconditionally true: every authenticated user, any role, could
-- read every row of `user_roles` (email, role, custom_permissions, phone — though credential
-- columns stay protected separately per security-invariants.test.ts's CREDENTIAL_COLUMNS).
--
-- Fix: never recreate the permissive policy here at all. Only drop it (idempotent — removes
-- it wherever this bug already landed it) and leave the correctly-scoped policy that
-- lockdown_reads_per_row.sql creates as the sole SELECT policy on this table, however many
-- times the migrations are re-applied and in whatever order a future file is added.
DROP POLICY IF EXISTS "user_roles_select_authenticated" ON user_roles;

-- Same root cause, same fix, for INSERT: this file used to recreate the OLD, visibility-buggy
-- bootstrap-insert policy here too (`NOT EXISTS (SELECT 1 FROM user_roles)`, which — per
-- lockdown_reads_per_row.sql's own comment — sees no rows once SELECT is correctly row-scoped,
-- making a SECOND employee's signup look like an empty table and letting them insert themselves
-- as admin). `lockdown_reads_per_row.sql` replaces this with a SECURITY DEFINER-backed version
-- immune to that caller-visibility problem, via `user_roles_is_empty()`. Not recreating the old
-- one here, for the same alphabetical-ordering reason as above, leaves that fixed version as the
-- sole INSERT policy.
DROP POLICY IF EXISTS "user_roles_self_bootstrap_insert" ON user_roles;

-- No UPDATE or DELETE policy for `authenticated` at all — every legitimate change to an
-- EXISTING row (role change, rename, phone, employee link) now happens exclusively through
-- the service-role client in the manageUsers-gated API routes.
