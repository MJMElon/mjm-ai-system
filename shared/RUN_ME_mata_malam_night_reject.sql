-- NIGHT WATCHMAN: THE FIELD CONDUCTOR CAN REJECT A NIGHT, WITH A REMARK
--
-- The FC Portal Pending Verification window answers each night with a tick
-- (approve) or a cross (reject). A reject must carry a remark. This file adds
-- the two columns that hold the answer to mata_malam_night_checks, which
-- shared/RUN_ME_mata_malam_fc_verify.sql made.
--
-- It deletes nothing. Every night already verified reads as approved, because
-- that is what the press meant at the time.
--
-- Until this is run the tick still works and the cross is refused on the
-- phone with a message, rather than saved as an approval.
--
-- Safe to run twice.
--
-- What a good result looks like (one row): status_ok true, remark_ok true,
-- check_ok true, approved and rejected are numbers (rejected 0 at first).

ALTER TABLE public.mata_malam_night_checks
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'approved';

ALTER TABLE public.mata_malam_night_checks
  ADD COLUMN IF NOT EXISTS remark TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mata_malam_night_checks_status_ok') THEN
    ALTER TABLE public.mata_malam_night_checks
      ADD CONSTRAINT mata_malam_night_checks_status_ok
      CHECK (status IN ('approved', 'rejected')
             AND (status = 'approved' OR length(btrim(coalesce(remark, ''))) > 0));
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                 AND table_name = 'mata_malam_night_checks' AND column_name = 'status') AS status_ok,
       EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                 AND table_name = 'mata_malam_night_checks' AND column_name = 'remark') AS remark_ok,
       EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mata_malam_night_checks_status_ok') AS check_ok,
       (SELECT count(*) FROM public.mata_malam_night_checks WHERE status = 'approved') AS approved,
       (SELECT count(*) FROM public.mata_malam_night_checks WHERE status = 'rejected') AS rejected;
