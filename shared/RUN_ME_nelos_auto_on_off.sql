-- RUN_ME_nelos_auto_on_off.sql
--
-- WHAT THIS DOES
-- Every title on Case Automate gets an Active / Inactive switch, set on
-- NELOS Setting, Case Control. While a title is Inactive the system opens
-- no case under it at all.
--
--   1. nelos_categories gets auto_on, ON for every title (nothing moves).
--   2. A BEFORE INSERT trigger on nelos_cases refuses a case filed under an
--      automatic title that is switched off. A case the system raises by
--      itself (raised_by ends in "(system)") is quietly not written, so the
--      work that raised it goes on. A case a person presses a button for is
--      REFUSED with a sentence, so the phone says it did not go.
--   3. Seal comes back onto Case Automate, Inactive, and its switch is
--      seal_settings.nelos_cases (RUN_ME_seal_no_auto_case.sql). Flipping the
--      Seal row writes that switch, so there is one answer and not two.
--
-- Nothing is deleted. Safe to run twice.
-- Run RUN_ME_seal_no_auto_case.sql first.
--
-- WHAT A GOOD RESULT LOOKS LIKE: one row per automatic title, with its
-- switch. Seal reads Inactive, every other title Active, and the trigger
-- column reads yes on every row.

ALTER TABLE public.nelos_categories ADD COLUMN IF NOT EXISTS auto_on BOOLEAN NOT NULL DEFAULT true;

UPDATE public.nelos_categories
   SET auto_condition = 'A seal check finds a problem: a range given twice, a range never received, '
                     || 'a range that could not be read, a range received twice, a seal collected '
                     || 'for another customer, or a seal collected on no consent',
       auto_on = COALESCE((SELECT (to_jsonb(s) ->> 'nelos_cases')::BOOLEAN
                             FROM public.seal_settings s WHERE s.id = 1), false)
 WHERE lower(btrim(name)) IN ('seal', 'check seal')
   AND auto_condition IS NULL;

CREATE OR REPLACE FUNCTION public.nelos_auto_is_off(p_category TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.nelos_categories c
                  WHERE lower(btrim(c.name)) = lower(btrim(coalesce(p_category, '')))
                    AND c.auto_condition IS NOT NULL
                    AND c.auto_on IS FALSE);
$$;
GRANT EXECUTE ON FUNCTION public.nelos_auto_is_off(TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.nelos_auto_gate()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.category IS NULL OR NOT public.nelos_auto_is_off(NEW.category) THEN
    RETURN NEW;
  END IF;
  IF coalesce(NEW.raised_by, '') LIKE '%(system)' THEN
    RETURN NULL;
  END IF;
  RAISE EXCEPTION 'NELOS_AUTO_OFF: % is switched off on Case Control', NEW.category
    USING ERRCODE = 'P0001',
          HINT = 'Switch it back to Active on NELOS Setting, Case Control, Case Automate.';
END $$;

DROP TRIGGER IF EXISTS a_nelos_auto_gate ON public.nelos_cases;
CREATE TRIGGER a_nelos_auto_gate
  BEFORE INSERT ON public.nelos_cases
  FOR EACH ROW EXECUTE FUNCTION public.nelos_auto_gate();

CREATE OR REPLACE FUNCTION public.nelos_auto_seal_sync()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(btrim(NEW.name)) IN ('seal', 'check seal') AND to_regclass('public.seal_settings') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'seal_settings'
                    AND column_name = 'nelos_cases') THEN
    EXECUTE 'UPDATE public.seal_settings SET nelos_cases = $1 WHERE id = 1' USING NEW.auto_on;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS nelos_auto_seal_sync ON public.nelos_categories;
CREATE TRIGGER nelos_auto_seal_sync
  AFTER UPDATE OF auto_on ON public.nelos_categories
  FOR EACH ROW WHEN (OLD.auto_on IS DISTINCT FROM NEW.auto_on)
  EXECUTE FUNCTION public.nelos_auto_seal_sync();

NOTIFY pgrst, 'reload schema';

SELECT c.name,
       coalesce(c.module_key, '(no system)') AS lands_with,
       CASE WHEN c.auto_on THEN 'Active' ELSE 'Inactive' END AS switch,
       CASE WHEN EXISTS (SELECT 1 FROM pg_trigger t
                          WHERE t.tgname = 'a_nelos_auto_gate'
                            AND t.tgrelid = 'public.nelos_cases'::regclass)
            THEN 'yes' ELSE 'NO' END AS trigger_installed
  FROM public.nelos_categories c
 WHERE c.auto_condition IS NOT NULL
 ORDER BY c.name;
