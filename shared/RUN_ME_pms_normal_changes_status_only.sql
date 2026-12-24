-- ================================================================
-- Project Monitoring System: a Normal login changes the STATUS of a
-- task and nothing else.
--
-- The rule before this let a Normal login on the Task list update
-- any field of a task. The office wants only the status. The page
-- now shows every other field read only, and this is the same rule
-- held in the database, so it cannot be got round.
--
-- What it adds: one trigger on pms_tasks, pms_task_status_only.
--   Admin on a task tab    may change every field, as before
--   Normal on Task list    may change status, and the dates the
--                          status sets by itself (start, completed,
--                          cancelled), and nothing else
--   the SQL Editor         is not limited (no login attached)
-- A refused save comes back as an error naming this rule.
-- Insert and delete are Admin only, unchanged. No task is touched.
-- Safe to run twice. Needs RUN_ME_project_monitoring.sql and
-- RUN_ME_pms_normal_can_edit_tasks.sql run before.
--
-- THE CHECK at the end is one result, four lines:
--   1  status only function   installed
--   2  status only trigger    on, before update
--   3  update rule            pms_can_update_tasks
--   4  VERDICT                ready
-- A line reading MISSING, OFF or OPEN, or NOT READY, is wrong
-- ================================================================

CREATE OR REPLACE FUNCTION public.pms_task_status_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $fn$
DECLARE
  o jsonb;
  n jsonb;
BEGIN
  IF auth.uid() IS NULL OR public.pms_can_edit_tasks() THEN
    RETURN NEW;
  END IF;
  o := to_jsonb(OLD) - 'status' - 'start_date' - 'end_date' - 'cancelled_date' - 'updated_at' - 'updated_by';
  n := to_jsonb(NEW) - 'status' - 'start_date' - 'end_date' - 'cancelled_date' - 'updated_at' - 'updated_by';
  IF o IS DISTINCT FROM n THEN
    RAISE EXCEPTION 'pms_task_status_only: this login may change the status of a task and nothing else'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;

CREATE OR REPLACE TRIGGER pms_task_status_only
  BEFORE UPDATE ON public.pms_tasks
  FOR EACH ROW EXECUTE FUNCTION public.pms_task_status_only();

NOTIFY pgrst, 'reload schema';

SELECT n AS "#", item, result FROM (
  SELECT 1 AS n, 'status only function' AS item,
         CASE WHEN to_regprocedure('public.pms_task_status_only()') IS NOT NULL
              THEN 'installed' ELSE 'MISSING' END AS result
  UNION ALL
  SELECT 2, 'status only trigger', COALESCE((
    SELECT CASE WHEN t.tgenabled = 'D' THEN 'OFF'
                WHEN (t.tgtype & 2) = 2 AND (t.tgtype & 16) = 16 THEN 'on, before update'
                ELSE 'NOT before update' END
      FROM pg_trigger t
     WHERE t.tgrelid = 'public.pms_tasks'::regclass AND t.tgname = 'pms_task_status_only' AND NOT t.tgisinternal), 'MISSING')
  UNION ALL
  SELECT 3, 'update rule', COALESCE((
    SELECT CASE WHEN btrim(COALESCE(p.qual, '')) = 'true' THEN 'OPEN to everybody'
                WHEN COALESCE(p.qual, '') LIKE '%pms_can_update_tasks%'
                 AND COALESCE(p.with_check, '') LIKE '%pms_can_update_tasks%' THEN 'pms_can_update_tasks'
                ELSE 'NOT the rule: ' || COALESCE(p.qual, '') END
      FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = 'pms_tasks' AND p.policyname = 'pms_tasks_update'), 'MISSING')
  UNION ALL
  SELECT 4, 'VERDICT',
         CASE WHEN to_regprocedure('public.pms_task_status_only()') IS NOT NULL
               AND EXISTS (SELECT 1 FROM pg_trigger t
                            WHERE t.tgrelid = 'public.pms_tasks'::regclass AND t.tgname = 'pms_task_status_only'
                              AND NOT t.tgisinternal AND t.tgenabled <> 'D'
                              AND (t.tgtype & 2) = 2 AND (t.tgtype & 16) = 16)
               AND EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = 'pms_tasks'
                             AND p.policyname = 'pms_tasks_update' AND COALESCE(p.qual, '') LIKE '%pms_can_update_tasks%'
                             AND COALESCE(p.with_check, '') LIKE '%pms_can_update_tasks%')
              THEN 'ready' ELSE 'NOT READY' END
) x ORDER BY n;
