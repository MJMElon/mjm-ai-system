-- NIGHT WATCHMAN: CHECK EVERY NIGHT FROM 1 DEC AGAIN, UNDER THE NEW RULE
--
-- Every approval made before the new rule (an approval with no remark) is
-- taken off. Nothing else is touched: the check-ins, the photos and the
-- guards are exactly as they were.
--
-- After this the screens decide every night from 1 Dec by themselves:
--   a night with all 5 times done   approved automatically
--   a night NOT all done            back on FC Pending Verification,
--                                   where the FC approves with a reason
--                                   or rejects
--
-- An approval made under the new rule always carries a remark, so it is
-- kept. A reject is kept too. Safe to run twice: a second run finds nothing.
--
-- What a good result looks like (one row): taken_off is the number of old
-- approvals removed the first time (10) and 0 on a second run,
-- old_approvals_left is 0, rows_left is what remains.

DO $$
DECLARE n int;
BEGIN
  DELETE FROM public.mata_malam_night_checks
   WHERE shift_date >= '2026-12-01'
     AND status = 'approved'
     AND length(btrim(coalesce(remark, ''))) = 0;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('mm.taken_off', n::text, false);
END $$;

SELECT current_setting('mm.taken_off')::int AS taken_off,
       (SELECT count(*) FROM public.mata_malam_night_checks
         WHERE shift_date >= '2026-12-01' AND status = 'approved'
           AND length(btrim(coalesce(remark, ''))) = 0) AS old_approvals_left,
       (SELECT count(*) FROM public.mata_malam_night_checks) AS rows_left;
