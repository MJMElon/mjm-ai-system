-- A ROW THE OFFICE DID NOT PLAN, ADDED BY THE FIELD CONDUCTOR
--
-- The office, in one line: "如果worker那边没有的schedule 我想要FC可以帮忙加
-- 加了以后工人才开始做就有track record了".
--
-- The worker to-do list IS the office schedule and nothing else, so a plot
-- the office could not name on the 1st has no row to tick on the 15th. The
-- Field Conductor can record it himself, but then there is no worker and no
-- walk: the whole point of the ask is the TRACK, and a track is recorded by
-- the person who walks the plot.
--
-- WHY THIS IS NOT WRITTEN INTO nops_maint_state. That blob is written WHOLE
-- by the office Work Maintenance page every time somebody presses Save
-- Schedule, so a row a phone put inside it is a row the next office save
-- silently drops -- possibly while a worker is standing in the plot. The
-- extra rows therefore live beside the plan and are merged on the phone, the
-- same way a replant plot is offered without being keyed.
--
-- WHAT THE OFFICE SEES. Nothing, until the work is done: the record arrives,
-- the conductor verifies it, and the Work Maintenance page turns a verified
-- record that matches no planned round into a row of its own. That was asked
-- for and answered separately. This file adds no office screen.
--
-- Safe to run twice. Nothing is deleted and nothing is backfilled.
--
-- WHAT A GOOD RESULT LOOKS LIKE: five lines, every one of them reading OK.
-- The last line counts the rows the conductors have added, which is 0 on the
-- first run and is correct.

-- ── 1. The table ────────────────────────────────────────────────────────
-- One row per (nursery, month, week, job, plot). A removal is a RECORD and
-- never a delete, the way every other decision in this system is kept: a
-- conductor who takes a row off by mistake must not need the dashboard to
-- put it back, and a row somebody added is a thing somebody did.
CREATE TABLE IF NOT EXISTS public.nops_maint_extra_tasks (
  id         BIGSERIAL PRIMARY KEY,
  nursery    TEXT        NOT NULL,
  month      TEXT        NOT NULL,
  week_no    SMALLINT    NOT NULL,
  work_type  TEXT        NOT NULL,
  plot_name  TEXT        NOT NULL,
  chemical   TEXT,
  added_by   TEXT,
  added_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  removed_by TEXT,
  removed_at TIMESTAMPTZ
);

-- The month is the LABEL the schedule is keyed on -- Nov 2026 -- because
-- that is what nops_maint_state.month carries and what the phone asks with.
-- A second spelling here would be a row no reader can find.
COMMENT ON COLUMN public.nops_maint_extra_tasks.month
  IS 'Schedule month label, e.g. Nov 2026 -- the same spelling nops_maint_state.month uses';

-- One add, one row. PARTIAL on removed_at, so a row taken off can be added
-- again. Without that the second add is refused by an index nobody can see.
CREATE UNIQUE INDEX IF NOT EXISTS nops_maint_extra_tasks_one
  ON public.nops_maint_extra_tasks
     (upper(nursery), upper(month), week_no, work_type, upper(plot_name))
  WHERE removed_at IS NULL;

CREATE INDEX IF NOT EXISTS nops_maint_extra_tasks_month
  ON public.nops_maint_extra_tasks (month, nursery);

ALTER TABLE public.nops_maint_extra_tasks ENABLE ROW LEVEL SECURITY;

-- The Field Conductor Portal is signed in with a Supabase account, so the
-- write side is ordinary authenticated access. A worker is anon and reads
-- through the function below, never through the table.
DROP POLICY IF EXISTS nops_maint_extra_tasks_rw ON public.nops_maint_extra_tasks;
CREATE POLICY nops_maint_extra_tasks_rw ON public.nops_maint_extra_tasks
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE ON public.nops_maint_extra_tasks TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.nops_maint_extra_tasks_id_seq TO authenticated;

-- ── 2. What a worker may see ────────────────────────────────────────────
-- Scoped by PLOT and not merely by nursery, which worker_schedules is.
-- worker_submit_maint refuses a save against a plot worker_plots does not
-- return, raising 42501 -- so a row offered outside the boundary is a plot
-- somebody walks and is then refused for, AFTER the walk. The phone filters
-- the plots as well, and this is the half that cannot be got round.
CREATE OR REPLACE FUNCTION public.worker_extra_tasks(p_token UUID)
RETURNS TABLE (id BIGINT, nursery TEXT, month TEXT, week_no SMALLINT,
               work_type TEXT, plot_name TEXT, chemical TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  PERFORM public.worker_from_token(p_token);

  -- A database that has not run this file has no table, and a board that
  -- copes with an empty plan copes with no extra rows. Nothing to raise.
  IF to_regclass('public.nops_maint_extra_tasks') IS NULL THEN
    RETURN;
  END IF;

  -- Cast every column to the declared type rather than trusting the table
  -- to be it: plpgsql compares the two exactly and raises "structure of
  -- query does not match function result type" over a SMALLINT promised as
  -- INTEGER, which takes the whole board down rather than one field.
  RETURN QUERY
    SELECT x.id::BIGINT, x.nursery::TEXT, x.month::TEXT, x.week_no::SMALLINT,
           x.work_type::TEXT, x.plot_name::TEXT, x.chemical::TEXT
      FROM public.nops_maint_extra_tasks x
     WHERE x.removed_at IS NULL
       AND EXISTS (
             SELECT 1 FROM public.worker_plots(p_token) wp
              WHERE public.worker_key(wp.plot_name) = public.worker_key(x.plot_name))
     ORDER BY x.month, x.week_no, x.plot_name;
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.worker_extra_tasks(UUID) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- ── 3. Did it take ──────────────────────────────────────────────────────
-- Read every line. Anything that does not say OK is the thing to fix.
SELECT 1 AS ord, 'the table' AS part,
       CASE WHEN to_regclass('public.nops_maint_extra_tasks') IS NULL
            THEN 'NOT OK -- nops_maint_extra_tasks was not created'
            ELSE 'OK -- nops_maint_extra_tasks is there' END AS result
UNION ALL
SELECT 2, 'one add one row',
       CASE WHEN to_regclass('public.nops_maint_extra_tasks_one') IS NULL
            THEN 'NOT OK -- the unique index is missing'
            ELSE 'OK -- the same plot cannot be added to one week twice' END
UNION ALL
SELECT 3, 'row level security',
       CASE WHEN EXISTS (SELECT 1 FROM pg_policy p
                          WHERE p.polrelid = 'public.nops_maint_extra_tasks'::regclass
                            AND p.polname  = 'nops_maint_extra_tasks_rw')
            THEN 'OK -- the FC Portal may write, a worker may not read the table'
            ELSE 'NOT OK -- no policy, so nothing can be added' END
UNION ALL
SELECT 4, 'what a worker reads',
       CASE WHEN to_regprocedure('public.worker_extra_tasks(uuid)') IS NULL
            THEN 'NOT OK -- worker_extra_tasks was not created'
            WHEN has_function_privilege('anon', 'public.worker_extra_tasks(uuid)', 'EXECUTE')
            THEN 'OK -- worker_extra_tasks answers a phone with a PIN'
            ELSE 'NOT OK -- anon cannot run worker_extra_tasks' END
UNION ALL
SELECT 5, 'rows added so far',
       CASE WHEN to_regclass('public.nops_maint_extra_tasks') IS NULL THEN 'NOT OK -- no table'
            ELSE 'OK -- '
              || (SELECT count(*) FROM public.nops_maint_extra_tasks WHERE removed_at IS NULL)::TEXT
              || ' row(s) standing, '
              || (SELECT count(*) FROM public.nops_maint_extra_tasks WHERE removed_at IS NOT NULL)::TEXT
              || ' taken off again' END
ORDER BY 1;
