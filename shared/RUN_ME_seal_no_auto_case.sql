-- RUN_ME_seal_no_auto_case.sql
--
-- WHAT THIS DOES
-- The seal checks stop opening NELOS cases, until there is a better way.
-- The office asked for it in December 2026.
--
--   1. seal_settings gets a switch, nelos_cases, OFF.
--   2. seal_raise_case reads the switch and opens nothing while it is off.
--      Every seal check still writes its problem row, so Seal Manage still
--      shows the problem and the warning on the customer. Only the NELOS
--      case is not opened.
--   3. The Seal title loses its automatic condition, so Case Control no
--      longer lists it as raised by the system.
--
-- Nothing is deleted. To switch cases back on later:
--   UPDATE seal_settings SET nelos_cases = true WHERE id = 1
-- and put the condition back on the Seal title.
--
-- Safe to run twice.
--
-- WHAT A GOOD RESULT LOOKS LIKE: one row reading
--   switch off, function checks the switch yes, seal title automatic none

ALTER TABLE public.seal_settings ADD COLUMN IF NOT EXISTS nelos_cases BOOLEAN NOT NULL DEFAULT false;
UPDATE public.seal_settings SET nelos_cases = false WHERE id = 1 AND nelos_cases IS DISTINCT FROM false;

CREATE OR REPLACE FUNCTION public.seal_raise_case(p_id BIGINT)
RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  pr        public.seal_problems%ROWTYPE;
  v_case    BIGINT;
  v_module  TEXT;
  v_title   TEXT;
  v_body    TEXT;
BEGIN
  IF to_regclass('public.nelos_cases') IS NULL THEN RETURN NULL; END IF;
  -- The office switched seal cases OFF (Dec 2026) until there is a better
  -- way. The problem row is still kept and shown on Seal Manage. Absent is
  -- off, so re-running an older file cannot switch it back on.
  IF NOT COALESCE((SELECT (to_jsonb(s) ->> 'nelos_cases')::BOOLEAN
                     FROM public.seal_settings s WHERE s.id = 1), false) THEN
    RETURN NULL;
  END IF;
  SELECT * INTO pr FROM public.seal_problems WHERE id = p_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  v_body := pr.detail;

  SELECT c.id INTO v_case
    FROM public.seal_problems q
    JOIN public.nelos_cases c ON c.id = q.nelos_case_id
   WHERE q.id <> pr.id
     AND q.kind = pr.kind
     AND q.al_number IS NOT DISTINCT FROM pr.al_number
     AND q.receipt_id IS NOT DISTINCT FROM pr.receipt_id
     AND q.delivery_id IS NOT DISTINCT FROM pr.delivery_id
     AND c.status IN ('open', 'in_progress')
   ORDER BY c.id DESC
   LIMIT 1;

  IF v_case IS NOT NULL THEN
    INSERT INTO public.nelos_case_comments (case_id, body, kind, author_name)
    VALUES (v_case, v_body, 'comment', 'Seal check (system)');
    UPDATE public.seal_problems SET nelos_case_id = v_case WHERE id = pr.id;
    RETURN v_case;
  END IF;

  SELECT NULLIF(s.nelos_module, '') INTO v_module FROM public.seal_settings s WHERE s.id = 1;
  IF v_module IS NULL AND to_regclass('public.nelos_modules') IS NOT NULL THEN
    SELECT m.key INTO v_module
      FROM public.nelos_modules m
     WHERE COALESCE((to_jsonb(m) ->> 'sees_all_cases')::BOOLEAN, false)
     ORDER BY m.sort_order
     LIMIT 1;
  END IF;
  v_module := COALESCE(v_module, 'nursery_ops');

  v_title := CASE pr.kind
    WHEN 'consent_overlap'      THEN 'Seals ' || pr.seal_from || ' - ' || pr.seal_to || ' given twice, already with ' || COALESCE(pr.other_customer, '?') || ' (' || COALESCE(pr.other_al, '?') || ')'
    WHEN 'consent_not_received' THEN 'Seals ' || pr.seal_from || ' - ' || pr.seal_to || ' were never received'
    WHEN 'consent_bad_range'    THEN 'Seal range could not be read on a consent'
    WHEN 'receive_overlap'      THEN 'Seals ' || pr.seal_from || ' - ' || pr.seal_to || ' received twice'
    WHEN 'collect_other'        THEN 'Seal ' || pr.seal_from || ' of ' || COALESCE(pr.other_customer, '?') || ' (' || COALESCE(pr.other_al, '?') || ') collected for another customer'
    WHEN 'collect_not_issued'   THEN 'Seal ' || pr.seal_from || ' collected but on no consent'
    WHEN 'hq_receive_overlap'   THEN 'Seals ' || pr.seal_from || ' - ' || pr.seal_to || ' received at HQ twice'
    WHEN 'deliver_overlap'      THEN 'Seals ' || pr.seal_from || ' - ' || pr.seal_to || ' sent to site twice'
    WHEN 'delivery_mismatch'    THEN 'Delivery #' || COALESCE(pr.delivery_id::TEXT, '?') || ' received at site does not match what HQ sent'
    WHEN 'delivery_twice'       THEN 'Delivery #' || COALESCE(pr.delivery_id::TEXT, '?') || ' confirmed received twice'
    WHEN 'missed_scan'          THEN 'Seals ' || pr.seal_from || ' - ' || pr.seal_to || ' not scanned, the seals either side are on a DO'
    ELSE 'Seal problem' END;
  IF pr.al_number IS NOT NULL THEN
    v_title := v_title || ', for ' || COALESCE(pr.customer_name, '?') || ' (' || pr.al_number || ')';
  END IF;

  INSERT INTO public.nelos_cases
    (title, description, category, priority, status, source_module, assigned_module,
     source_ref, nursery_name, raised_by)
  VALUES
    (left(v_title, 300),
     v_body || ' Pending action: check the seals and correct the record.',
     'Check Seal', 'high', 'open', 'seal', v_module,
     '../seal/seal_dashboard.html?tab=problems&problem=' || pr.id,
     (SELECT site FROM public.seal_settings WHERE id = 1),
     'Seal check (system)')
  RETURNING id INTO v_case;

  INSERT INTO public.nelos_case_comments (case_id, body, kind, author_name)
  VALUES (v_case, v_body, 'comment', 'Seal check (system)');

  UPDATE public.seal_problems SET nelos_case_id = v_case WHERE id = pr.id;
  RETURN v_case;
EXCEPTION WHEN OTHERS THEN
  -- A NELOS that will not take the case must never refuse the consent, the
  -- receipt or the scan. The problem row is kept and says so.
  UPDATE public.seal_problems
     SET detail = detail || ' [NELOS case not opened: ' || SQLERRM || ']'
   WHERE id = p_id;
  RETURN NULL;
END $$;

UPDATE public.nelos_categories
   SET auto_condition = NULL
 WHERE lower(btrim(name)) IN ('seal', 'check seal')
   AND auto_condition IS NOT NULL;

NOTIFY pgrst, 'reload schema';

SELECT CASE WHEN s.nelos_cases THEN 'ON' ELSE 'off' END AS switch,
       CASE WHEN position('nelos_cases' in pg_get_functiondef('public.seal_raise_case(bigint)'::regprocedure)) > 0
            THEN 'yes' ELSE 'NO' END AS function_checks_the_switch,
       COALESCE((SELECT c.auto_condition FROM public.nelos_categories c
                  WHERE lower(btrim(c.name)) IN ('seal', 'check seal') LIMIT 1), 'none') AS seal_title_automatic
  FROM public.seal_settings s
 WHERE s.id = 1;
