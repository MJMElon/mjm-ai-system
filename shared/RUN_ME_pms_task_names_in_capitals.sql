-- ================================================================
-- Project Monitoring System: a task name is always in CAPITAL LETTERS
--
-- The office, Dec 2026: standardise every task name to capital
-- letters, and keep it that way in future.
--
-- WHAT THIS DOES
--   1. Two triggers. Whatever writes a task (pms_tasks.name) or a
--      task request (the name inside pms_task_requests.data), from any
--      screen or by hand in the dashboard, the name is stored trimmed
--      and in capital letters.
--   2. Rewrites the names already there. Only the name moves: no
--      status, date, assignee or updated stamp is touched, and no row
--      is added or deleted. A name with no letters in it is unchanged.
--
-- The page does the same on its own side (capName in pms_app.js), so
-- the screen reads in capitals before and after this is run.
--
-- Safe to run twice: the second run rewrites nothing.
--
-- WHAT A GOOD RESULT LOOKS LIKE (the last query)
--   1  task trigger              installed
--   2  request trigger           installed
--   3  tasks not in capitals     0 of N
--   4  requests not in capitals  0 of N
--   5  VERDICT                   ready
-- Any line reading MISSING or NOT READY, or a count above 0, is wrong.
-- ================================================================

CREATE OR REPLACE FUNCTION public.pms_task_name_caps()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  IF NEW.name IS NOT NULL THEN
    NEW.name := upper(btrim(NEW.name));
  END IF;
  RETURN NEW;
END
$fn$;

CREATE OR REPLACE FUNCTION public.pms_request_name_caps()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  IF NEW.data IS NOT NULL AND jsonb_typeof(NEW.data -> 'name') = 'string' THEN
    NEW.data := jsonb_set(NEW.data, '{name}', to_jsonb(upper(btrim(NEW.data ->> 'name'))));
  END IF;
  RETURN NEW;
END
$fn$;

CREATE OR REPLACE TRIGGER pms_task_name_caps
  BEFORE INSERT OR UPDATE ON public.pms_tasks
  FOR EACH ROW EXECUTE FUNCTION public.pms_task_name_caps();

CREATE OR REPLACE TRIGGER pms_request_name_caps
  BEFORE INSERT OR UPDATE ON public.pms_task_requests
  FOR EACH ROW EXECUTE FUNCTION public.pms_request_name_caps();

UPDATE public.pms_tasks
   SET name = upper(btrim(name))
 WHERE name IS DISTINCT FROM upper(btrim(name));

UPDATE public.pms_task_requests
   SET data = jsonb_set(data, '{name}', to_jsonb(upper(btrim(data ->> 'name'))))
 WHERE jsonb_typeof(data -> 'name') = 'string'
   AND data ->> 'name' IS DISTINCT FROM upper(btrim(data ->> 'name'));

SELECT n, item, result FROM (
  SELECT 1 AS n, 'task trigger' AS item,
         CASE WHEN EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid = 'public.pms_tasks'::regclass
                             AND t.tgname = 'pms_task_name_caps' AND NOT t.tgisinternal AND t.tgenabled <> 'D')
              THEN 'installed' ELSE 'MISSING' END AS result
  UNION ALL
  SELECT 2, 'request trigger',
         CASE WHEN EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid = 'public.pms_task_requests'::regclass
                             AND t.tgname = 'pms_request_name_caps' AND NOT t.tgisinternal AND t.tgenabled <> 'D')
              THEN 'installed' ELSE 'MISSING' END
  UNION ALL
  SELECT 3, 'tasks not in capitals',
         (SELECT count(*) FROM public.pms_tasks WHERE name IS DISTINCT FROM upper(btrim(name)))::text
         || ' of ' || (SELECT count(*) FROM public.pms_tasks)::text
  UNION ALL
  SELECT 4, 'requests not in capitals',
         (SELECT count(*) FROM public.pms_task_requests
           WHERE jsonb_typeof(data -> 'name') = 'string'
             AND data ->> 'name' IS DISTINCT FROM upper(btrim(data ->> 'name')))::text
         || ' of ' || (SELECT count(*) FROM public.pms_task_requests)::text
  UNION ALL
  SELECT 5, 'VERDICT',
         CASE WHEN EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid = 'public.pms_tasks'::regclass
                             AND t.tgname = 'pms_task_name_caps' AND NOT t.tgisinternal AND t.tgenabled <> 'D')
               AND EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid = 'public.pms_task_requests'::regclass
                             AND t.tgname = 'pms_request_name_caps' AND NOT t.tgisinternal AND t.tgenabled <> 'D')
               AND NOT EXISTS (SELECT 1 FROM public.pms_tasks WHERE name IS DISTINCT FROM upper(btrim(name)))
               AND NOT EXISTS (SELECT 1 FROM public.pms_task_requests
                                WHERE jsonb_typeof(data -> 'name') = 'string'
                                  AND data ->> 'name' IS DISTINCT FROM upper(btrim(data ->> 'name')))
              THEN 'ready' ELSE 'NOT READY' END
) x ORDER BY n;
