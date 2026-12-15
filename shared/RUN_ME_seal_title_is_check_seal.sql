-- ============================================================================
-- MJM AI POWERED SYSTEM - RUN_ME_seal_title_is_check_seal.sql
--
-- THE SEAL CASE CATEGORY IS CALLED CHECK SEAL.
--
-- The office, over Case Control, Case Automate: the title must read
-- Check Seal and not Seal. Four things knew the old name, and each is moved:
--
--   1. the nelos_categories row itself is renamed, keeping its id, its
--      system, its condition and its Active or Inactive switch
--   2. the cases already filed under Seal are filed under Check Seal, so a
--      filter on the new name finds them
--   3. seal_raise_case writes Check Seal on every case it opens from now on
--   4. nelos_auto_seal_sync and seal_nelos_cases recognise both names, so a
--      case or a row from before still counts
--
-- Nothing else moves: no seal record, no seal problem, and seal cases stay
-- switched off exactly as they are (seal_settings.nelos_cases).
--
-- Safe to run twice. A second run renames nothing and reads the same.
-- Run in Supabase SQL Editor (main project: kibqjztozokohqmhqqqf).
--
-- A GOOD RESULT: one row reading Check Seal with its switch as before,
-- old name rows 0, old name cases 0, and the three functions OK.
-- ============================================================================

UPDATE public.nelos_categories c
   SET name = 'Check Seal'
 WHERE lower(btrim(c.name)) = 'seal'
   AND NOT EXISTS (SELECT 1 FROM public.nelos_categories x
                    WHERE lower(btrim(x.name)) = 'check seal');

UPDATE public.nelos_cases
   SET category = 'Check Seal'
 WHERE lower(btrim(category)) = 'seal';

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

CREATE OR REPLACE FUNCTION public.seal_nelos_cases()
RETURNS TABLE (id BIGINT, case_no TEXT, title TEXT, status TEXT, priority TEXT, category TEXT,
               assigned_module TEXT, assigned_module_label TEXT, assignee_name TEXT,
               raised_by TEXT, created_at TIMESTAMPTZ)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.seal_is_staff() THEN RAISE EXCEPTION 'Staff only'; END IF;
  IF to_regclass('public.nelos_cases') IS NULL THEN RETURN; END IF;
  RETURN QUERY
    SELECT c.id::BIGINT, (to_jsonb(c) ->> 'case_no')::TEXT, c.title::TEXT, c.status::TEXT,
           c.priority::TEXT, c.category::TEXT, c.assigned_module::TEXT, m.label::TEXT,
           p.full_name::TEXT, c.raised_by::TEXT, c.created_at::TIMESTAMPTZ
      FROM public.nelos_cases c
      LEFT JOIN public.nelos_modules m ON m.key = c.assigned_module
      LEFT JOIN public.shared_profiles p ON p.id::TEXT = (to_jsonb(c) ->> 'assignee_id')
     WHERE c.source_module = 'seal' OR lower(COALESCE(c.category, '')) IN ('seal', 'check seal')
     ORDER BY c.created_at DESC
     LIMIT 1000;
END $$;

NOTIFY pgrst, 'reload schema';

SELECT 'title' AS what, name AS answer,
       CASE WHEN auto_on THEN 'Active' ELSE 'Inactive' END AS detail
  FROM public.nelos_categories WHERE lower(btrim(name)) = 'check seal'
UNION ALL
SELECT 'old name rows', count(*)::text, 'should be 0'
  FROM public.nelos_categories WHERE lower(btrim(name)) = 'seal'
UNION ALL
SELECT 'cases under Check Seal', count(*)::text, ''
  FROM public.nelos_cases WHERE category = 'Check Seal'
UNION ALL
SELECT 'old name cases', count(*)::text, 'should be 0'
  FROM public.nelos_cases WHERE lower(btrim(category)) = 'seal'
UNION ALL
SELECT 'seal_raise_case writes Check Seal',
       CASE WHEN position('Check Seal' IN pg_get_functiondef('public.seal_raise_case(bigint)'::regprocedure)) > 0
            THEN 'OK' ELSE 'NOT OK' END, ''
UNION ALL
SELECT 'nelos_auto_seal_sync knows Check Seal',
       CASE WHEN position('check seal' IN pg_get_functiondef('public.nelos_auto_seal_sync()'::regprocedure)) > 0
            THEN 'OK' ELSE 'NOT OK' END, ''
UNION ALL
SELECT 'seal_nelos_cases knows Check Seal',
       CASE WHEN position('check seal' IN pg_get_functiondef('public.seal_nelos_cases()'::regprocedure)) > 0
            THEN 'OK' ELSE 'NOT OK' END, '';
