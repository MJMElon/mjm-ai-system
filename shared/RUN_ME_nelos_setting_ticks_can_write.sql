-- RUN_ME_nelos_setting_ticks_can_write.sql
--
-- NELOS Setting lets in a login ticked for Case Handlers, Case Routing or
-- Case Automate on Module Assess Control, but the database only took writes
-- from a Nelos admin or somebody who may manage users. So a move or a switch
-- from such a login was refused with no error and the page said it worked.
--
-- nelos_may_setting(key) is the page rule (maySection), and one extra
-- permissive write policy per table lets those logins save:
--   nelos_categories and nelos_routes   for routing or automate
--   nelos_handlers and nelos_handler_seats   for handlers
-- The admin policies are untouched. Safe to run twice.
-- A good result lists the four policies and the logins each tick lets write.

CREATE OR REPLACE FUNCTION public.nelos_may_setting(p_key TEXT)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT CASE
             WHEN COALESCE((p.permissions ->> 'manage_users')::boolean, false) THEN true
             WHEN jsonb_typeof(p.permissions -> 'nelos_actions' -> 'settings') = 'object' THEN
               COALESCE((p.permissions -> 'nelos_actions' -> 'settings' ->> 'view')::boolean, false)
               AND COALESCE((p.permissions -> 'nelos_actions' -> 'settings' ->> p_key)::boolean,
                            (p.permissions -> 'nelos_actions' -> 'settings' ->> 'manage')::boolean,
                            false)
             ELSE COALESCE(p.permissions -> 'modules' ->> 'nelos', 'none') = 'admin'
           END
      FROM public.shared_profiles p
     WHERE p.id = auth.uid()), false)
$$;

GRANT EXECUTE ON FUNCTION public.nelos_may_setting(TEXT) TO authenticated;

DROP POLICY IF EXISTS "nelos setting write" ON public.nelos_categories;
CREATE POLICY "nelos setting write" ON public.nelos_categories
  FOR ALL TO authenticated
  USING (public.nelos_may_setting('routing') OR public.nelos_may_setting('automate'))
  WITH CHECK (public.nelos_may_setting('routing') OR public.nelos_may_setting('automate'));

DROP POLICY IF EXISTS "nelos setting write" ON public.nelos_routes;
CREATE POLICY "nelos setting write" ON public.nelos_routes
  FOR ALL TO authenticated
  USING (public.nelos_may_setting('routing') OR public.nelos_may_setting('automate'))
  WITH CHECK (public.nelos_may_setting('routing') OR public.nelos_may_setting('automate'));

DROP POLICY IF EXISTS "nelos setting write" ON public.nelos_handlers;
CREATE POLICY "nelos setting write" ON public.nelos_handlers
  FOR ALL TO authenticated
  USING (public.nelos_may_setting('handlers'))
  WITH CHECK (public.nelos_may_setting('handlers'));

DO $$
BEGIN
  IF to_regclass('public.nelos_handler_seats') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "nelos setting write" ON public.nelos_handler_seats';
    EXECUTE 'CREATE POLICY "nelos setting write" ON public.nelos_handler_seats
               FOR ALL TO authenticated
               USING (public.nelos_may_setting(''handlers''))
               WITH CHECK (public.nelos_may_setting(''handlers''))';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

SELECT 'policy' AS what, polrelid::regclass::text AS answer
  FROM pg_policy WHERE polname = 'nelos setting write'
UNION ALL
SELECT 'may write Case Control',
       COALESCE(string_agg(COALESCE(NULLIF(full_name, ''), email), ', '), 'nobody')
  FROM public.shared_profiles p
 WHERE COALESCE((p.permissions ->> 'manage_users')::boolean, false)
    OR (COALESCE((p.permissions -> 'nelos_actions' -> 'settings' ->> 'view')::boolean, false)
        AND (COALESCE((p.permissions -> 'nelos_actions' -> 'settings' ->> 'routing')::boolean, false)
          OR COALESCE((p.permissions -> 'nelos_actions' -> 'settings' ->> 'automate')::boolean, false)))
    OR COALESCE(p.permissions -> 'modules' ->> 'nelos', 'none') = 'admin';
