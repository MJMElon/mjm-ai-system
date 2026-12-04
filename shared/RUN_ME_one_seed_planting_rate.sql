-- RUN_ME_one_seed_planting_rate.sql
--
-- The Piece Rate list carried TWO rows reading Seed Planting, and the office
-- asked which one to remove.
--
-- WHAT HAPPENED. The office keyed their own row on 11 Sep and filed it under
-- Used For Other. RUN_ME_seed_planting_workers.sql was run on 29 Oct, and the
-- block in it that puts the rate on the list only asked whether a row carrying
-- Used For Seed Planting existed. It did not look for the row the office had
-- already keyed, so it inserted a second one. The Hy Plug file beside it was
-- written later and re-files the office own row rather than duplicating it.
-- That is the shape RUN_ME_seed_planting_workers.sql now has too, so a fresh
-- database cannot make the pair again.
--
-- NO MONEY EVER MOVED, which was checked before this was written: both rows
-- read RM 0.02, and neither has ever been named by a work entry. The claim
-- prices off the row whose Used For is Seed Planting and ignores the other.
--
-- WHAT THIS DOES. The office own row is MOVED onto Used For Seed Planting,
-- keeping their wording, their unit and their name against it, and the row the
-- SQL file made is deleted. That is what a fresh run of the corrected file
-- would now do, so the live list and a new database end up the same.
--
-- FOUR THINGS IT REFUSES TO DO, each of them a way this could take somebody
-- work away:
--   a row named by a work entry is never deleted, whichever row it is
--   more than one row could be the office own, so neither is moved
--   the file made row is only deleted when the file is what made it
--   nothing happens at all unless there really are two
--
-- Safe to run twice. A second run finds one row and reports it.
--
-- WHAT A GOOD RESULT LOOKS LIKE: the first line says the office row was moved
-- and the file row deleted. Under it, Seed Planting rows should read 1, and
-- the last lines list every Pre Nursery rate with the one each claim prices
-- off marked PRICES THIS JOB.

DO $$
DECLARE
  v_office  bigint;
  v_robot   bigint;
  v_many    int;
  v_used    int;
  v_did     text := '';
  v_rows    int  := 0;
BEGIN
  IF to_regclass('public.mjmnpayroll_piece_rates') IS NULL THEN
    PERFORM set_config('mjm.sr_did', 'the piece rate table is not there', false);
    PERFORM set_config('mjm.sr_rows', '0', false);
    RETURN;
  END IF;

  SELECT count(*), min(id) INTO v_many, v_office
    FROM public.mjmnpayroll_piece_rates
   WHERE COALESCE(category, '') IN ('', 'other')
     AND position('seed'  in replace(lower(COALESCE(job_desc, '')), ' ', '')) > 0
     AND position('plant' in replace(lower(COALESCE(job_desc, '')), ' ', '')) > 0
     AND position('transplant' in replace(lower(COALESCE(job_desc, '')), ' ', '')) = 0
     AND position('pindah'     in replace(lower(COALESCE(job_desc, '')), ' ', '')) = 0;

  SELECT min(id) INTO v_robot
    FROM public.mjmnpayroll_piece_rates
   WHERE category = 'seed_planting'
     AND COALESCE(created_by, '') = 'RUN_ME_seed_planting_workers';

  IF v_many = 0 OR v_robot IS NULL THEN
    v_did := 'nothing to do, there is no pair to merge';
  ELSIF v_many > 1 THEN
    v_did := 'MOVED NOTHING, more than one row could be the office own, so the office decides';
  ELSE
    SELECT count(*) INTO v_used
      FROM public.mjmnpayroll_work_entries
     WHERE rate_id IN (v_office, v_robot);

    IF v_used > 0 THEN
      v_did := 'MOVED NOTHING, a work entry names one of these rows, so neither was touched';
    ELSE
      DELETE FROM public.mjmnpayroll_piece_rates WHERE id = v_robot;
      UPDATE public.mjmnpayroll_piece_rates
         SET category = 'seed_planting',
             updated_by = 'RUN_ME_one_seed_planting_rate'
       WHERE id = v_office;
      v_did := 'moved the office own row onto Used For Seed Planting and deleted the row the SQL file made';
    END IF;
  END IF;

  SELECT count(*) INTO v_rows
    FROM public.mjmnpayroll_piece_rates WHERE category = 'seed_planting';

  PERFORM set_config('mjm.sr_did',  coalesce(v_did, ''), false);
  PERFORM set_config('mjm.sr_rows', coalesce(v_rows::text, '0'), false);
END $$;

NOTIFY pgrst, 'reload schema';

SELECT 1 AS ord,
       'What this run did' AS item,
       current_setting('mjm.sr_did') AS detail
UNION ALL
SELECT 2, 'Rows carrying Used For Seed Planting',
       current_setting('mjm.sr_rows') ||
       CASE WHEN current_setting('mjm.sr_rows') = '1' THEN ' -- correct, one row'
            ELSE ' -- open the Piece Rate page and look' END
UNION ALL
SELECT 3,
       'Pre Nursery rate: ' || job_desc,
       'RM ' || rate || ' a ' || COALESCE(unit, '?') ||
       ', Used For ' || COALESCE(NULLIF(category, ''), 'Other') ||
       CASE WHEN category IN ('seed_planting', 'hyplug_soil')
            THEN ' -- PRICES THIS JOB' ELSE '' END
  FROM public.mjmnpayroll_piece_rates
 WHERE COALESCE(group_code, '') = 'PN'
    OR category IN ('seed_planting', 'hyplug_soil')
ORDER BY ord, item;
