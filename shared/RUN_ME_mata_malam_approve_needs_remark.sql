-- NIGHT WATCHMAN: AN APPROVAL CARRIES THE REMARK, A REJECT NEEDS NONE
--
-- Only a night NOT completed reaches the Field Conductor (a night with every
-- time done is approved by itself). So approving such a night anyway is the
-- decision that needs a reason, and a reject is simply a reject.
--
-- shared/RUN_ME_mata_malam_night_reject.sql made the database ask for a
-- remark on a REJECT. This file turns that round: a reject is taken with no
-- remark, and an APPROVAL made from now on must carry one.
--
-- The nights approved before this have no remark and are left exactly as
-- they are: the new rule is added NOT VALID, so it is asked of every new or
-- changed row and not of the rows already there. Nothing is deleted.
--
-- Safe to run twice.
--
-- What a good result looks like (one row): old_rule_gone true,
-- new_rule_on true, approved and rejected are numbers.

ALTER TABLE public.mata_malam_night_checks
  DROP CONSTRAINT IF EXISTS mata_malam_night_checks_status_ok;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mata_malam_night_checks_answer_ok') THEN
    ALTER TABLE public.mata_malam_night_checks
      ADD CONSTRAINT mata_malam_night_checks_answer_ok
      CHECK (status IN ('approved', 'rejected')
             AND (status = 'rejected' OR length(btrim(coalesce(remark, ''))) > 0))
      NOT VALID;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

SELECT NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mata_malam_night_checks_status_ok') AS old_rule_gone,
       EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mata_malam_night_checks_answer_ok') AS new_rule_on,
       (SELECT count(*) FROM public.mata_malam_night_checks WHERE status = 'approved') AS approved,
       (SELECT count(*) FROM public.mata_malam_night_checks WHERE status = 'rejected') AS rejected;
