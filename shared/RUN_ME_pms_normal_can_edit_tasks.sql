-- ================================================================
-- Project Monitoring System: a Normal login may EDIT a task that is
-- already on the Task list, and still may not ADD or DELETE one.
--
-- Before this, only Admin on a tab could write a task at all, so a
-- Normal user could not even move their own task to Complete.
--
-- What it changes: the UPDATE rule on pms_tasks, and nothing else.
--   update  Admin on any tab (as before), OR Normal on the Task list
--   insert  Admin only, unchanged
--   delete  Admin only, unchanged
-- A person whose Task list is set to None in Settings, User access,
-- still cannot edit. No task is touched by running this.
-- Safe to run twice. Needs RUN_ME_project_monitoring.sql run before.
--
-- THE CHECK at the end is one result, five lines:
--   1  update function      installed
--   2  update rule          pms_can_update_tasks  (who it lets in)
--   3  insert rule          pms_can_edit_tasks    (Admin only)
--   4  delete rule          pms_can_edit_tasks    (Admin only)
--   5  VERDICT              ready
-- A line reading OPEN or MISSING, or a verdict of NOT READY, is wrong
-- ================================================================

CREATE OR REPLACE FUNCTION public.pms_can_update_tasks()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  SELECT public.pms_can_edit_tasks() OR public.pms_tab_level('list') = 'Normal'
$fn$;

REVOKE ALL ON FUNCTION public.pms_can_update_tasks() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pms_can_update_tasks() TO authenticated;

DROP POLICY IF EXISTS pms_tasks_update ON public.pms_tasks;
CREATE POLICY pms_tasks_update ON public.pms_tasks FOR UPDATE TO authenticated
  USING (public.pms_can_update_tasks()) WITH CHECK (public.pms_can_update_tasks());

NOTIFY pgrst, 'reload schema';

SELECT n AS "#", item, result FROM (
  SELECT 1 AS n, 'update function' AS item,
         CASE WHEN to_regprocedure('public.pms_can_update_tasks()') IS NOT NULL
              THEN 'installed' ELSE 'MISSING' END AS result
  UNION ALL
  SELECT 2, 'update rule', COALESCE((
    SELECT CASE WHEN btrim(COALESCE(p.qual, '')) = 'true' THEN 'OPEN to everybody'
                WHEN COALESCE(p.qual, '') LIKE '%pms_can_update_tasks%'
                 AND COALESCE(p.with_check, '') LIKE '%pms_can_update_tasks%' THEN 'pms_can_update_tasks'
                ELSE 'NOT the new rule: ' || COALESCE(p.qual, '') END
      FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = 'pms_tasks' AND p.policyname = 'pms_tasks_update'), 'MISSING')
  UNION ALL
  SELECT 3, 'insert rule', COALESCE((
    SELECT CASE WHEN COALESCE(p.with_check, '') LIKE '%pms_can_edit_tasks%' THEN 'pms_can_edit_tasks'
                ELSE 'NOT Admin only: ' || COALESCE(p.with_check, '') END
      FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = 'pms_tasks' AND p.policyname = 'pms_tasks_insert'), 'MISSING')
  UNION ALL
  SELECT 4, 'delete rule', COALESCE((
    SELECT CASE WHEN COALESCE(p.qual, '') LIKE '%pms_can_edit_tasks%' THEN 'pms_can_edit_tasks'
                ELSE 'NOT Admin only: ' || COALESCE(p.qual, '') END
      FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = 'pms_tasks' AND p.policyname = 'pms_tasks_delete'), 'MISSING')
  UNION ALL
  SELECT 5, 'VERDICT',
         CASE WHEN to_regprocedure('public.pms_can_update_tasks()') IS NOT NULL
               AND EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = 'pms_tasks'
                             AND p.policyname = 'pms_tasks_update' AND COALESCE(p.qual, '') LIKE '%pms_can_update_tasks%'
                             AND COALESCE(p.with_check, '') LIKE '%pms_can_update_tasks%')
               AND EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = 'pms_tasks'
                             AND p.policyname = 'pms_tasks_insert' AND COALESCE(p.with_check, '') LIKE '%pms_can_edit_tasks%')
               AND EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = 'pms_tasks'
                             AND p.policyname = 'pms_tasks_delete' AND COALESCE(p.qual, '') LIKE '%pms_can_edit_tasks%')
              THEN 'ready' ELSE 'NOT READY' END
) x ORDER BY n;
