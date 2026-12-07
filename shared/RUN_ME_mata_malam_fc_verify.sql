-- MATA MALAM: THE FIELD CONDUCTOR VERIFIES EACH NIGHT
--
-- The FC Portal Pending Verification window has a Mata Malam card now, one per
-- night per location, drawn like a row of the Monthly Night Watchman Record.
-- The FC presses Verify and the night leaves the list. This file is where that
-- press is kept.
--
-- What this file does, and it deletes nothing:
--   1. a table mata_malam_night_checks, one row per location per night verified
--      (who verified it comes off the signed in account, and the name the FC
--      Portal shows is kept beside it)
--   2. staff may read it and add to it, nobody else
--
-- Until this is run the FC Portal raises no Mata Malam card at all, because a
-- Verify that can never be saved is a card that never goes away.
--
-- Safe to run twice.
--
-- What a good result looks like (one row): table_ok true, rls_on true,
-- read_policy true, add_policy true, nights_verified is a number (0 at first).

CREATE TABLE IF NOT EXISTS public.mata_malam_night_checks (
  location      TEXT        NOT NULL,
  shift_date    DATE        NOT NULL,
  verified_name TEXT,
  verified_by   TEXT        DEFAULT (auth.jwt() ->> 'email'),
  verified_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (location, shift_date)
);

ALTER TABLE public.mata_malam_night_checks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff read mata malam night checks" ON public.mata_malam_night_checks;
CREATE POLICY "Staff read mata malam night checks" ON public.mata_malam_night_checks
  FOR SELECT TO authenticated USING ((SELECT public._mjm_ops_staff()));

DROP POLICY IF EXISTS "Staff add mata malam night checks" ON public.mata_malam_night_checks;
CREATE POLICY "Staff add mata malam night checks" ON public.mata_malam_night_checks
  FOR INSERT TO authenticated WITH CHECK ((SELECT public._mjm_ops_staff()));

REVOKE ALL ON public.mata_malam_night_checks FROM anon;
GRANT SELECT, INSERT ON public.mata_malam_night_checks TO authenticated;

NOTIFY pgrst, 'reload schema';

SELECT to_regclass('public.mata_malam_night_checks') IS NOT NULL AS table_ok,
       (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.mata_malam_night_checks'::regclass) AS rls_on,
       EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'mata_malam_night_checks'
                AND policyname = 'Staff read mata malam night checks') AS read_policy,
       EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'mata_malam_night_checks'
                AND policyname = 'Staff add mata malam night checks') AS add_policy,
       (SELECT count(*) FROM public.mata_malam_night_checks) AS nights_verified;
