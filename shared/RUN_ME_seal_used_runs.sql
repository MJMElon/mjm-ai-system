-- Seal Manage loads slowly because the Seal used list downloaded every
-- scan row of every DO (about 37,000 rows, 1,000 at a time, one request
-- after another) to count how each seal went out.
-- This function answers the same question in ONE request, already grouped
-- into runs: a DO, a first and last seal, and whether the run was keyed
-- by hand. A seal scanned once and keyed once counts as keyed only if
-- every record of it was keyed, which is the rule the page used.
-- It only reads. Safe to run twice.
-- A good result: index installed YES, function installed YES, and runs
-- returned is a figure in the hundreds or low thousands, not zero.

CREATE INDEX IF NOT EXISTS fcportal_scan_records_do_idx
  ON public.fcportal_scan_records (do_number) WHERE do_number IS NOT NULL;

CREATE OR REPLACE FUNCTION public.seal_used_runs()
RETURNS TABLE(do_number TEXT, start_no BIGINT, end_no BIGINT, typed BOOLEAN)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  IF NOT public.seal_is_staff() THEN RAISE EXCEPTION 'Staff only'; END IF;
  RETURN QUERY
    SELECT b.do_number::TEXT, min(b.seal_no)::BIGINT, max(b.seal_no)::BIGINT, b.typed::BOOLEAN
      FROM (SELECT a.do_number, a.seal_no, a.typed,
                   a.seal_no - row_number() OVER (PARTITION BY a.do_number, a.typed ORDER BY a.seal_no) AS grp
              FROM (SELECT x.do_number, x.seal_no, bool_and(COALESCE(x.keyed_by_hand, false)) AS typed
                      FROM public.fcportal_scan_records x
                     WHERE x.do_number IS NOT NULL AND x.seal_no IS NOT NULL
                     GROUP BY x.do_number, x.seal_no) a) b
     GROUP BY b.do_number, b.typed, b.grp;
END $fn$;

REVOKE ALL ON FUNCTION public.seal_used_runs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seal_used_runs() TO authenticated;

NOTIFY pgrst, 'reload schema';

SELECT 'index installed' AS what,
       CASE WHEN to_regclass('public.fcportal_scan_records_do_idx') IS NULL THEN 'NO' ELSE 'YES' END AS answer
UNION ALL
SELECT 'function installed',
       CASE WHEN to_regprocedure('public.seal_used_runs()') IS NULL THEN 'NO' ELSE 'YES' END
UNION ALL
SELECT 'runs returned',
       (SELECT count(*)::TEXT FROM (
          SELECT DISTINCT d0.do_number, d0.typed, d0.grp FROM (
          SELECT c.do_number, c.typed, c.seal_no - row_number() OVER (PARTITION BY c.do_number, c.typed ORDER BY c.seal_no) AS grp
            FROM (SELECT x.do_number, x.seal_no, bool_and(COALESCE(x.keyed_by_hand, false)) AS typed
                    FROM public.fcportal_scan_records x
                   WHERE x.do_number IS NOT NULL AND x.seal_no IS NOT NULL
                   GROUP BY x.do_number, x.seal_no) c) d0) d);
