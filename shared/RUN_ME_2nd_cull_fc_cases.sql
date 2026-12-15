-- 2nd cull: one Nelos case per nursery, assigned to that nursery FC.
--
-- From the 7th of each month the office Batch Record page and the FC Portal
-- open one case per nursery (BNN, UNN1, UNN2) listing the plots and batches
-- due their 2nd cull, assigned to the Field Conductor that Worker System
-- files under that nursery. A nursery with nothing due gets no case.
-- When every case of the month is Resolved or Closed, the database opens the
-- drone case (Request Drone Terbang, Audit Portal seat 2) by itself.
-- The FC Portal no longer has a 2nd cull done button.
--
-- The case now goes to the FC AND the Assistant FC of the nursery. That
-- is RUN_ME_cases_go_to_fc_and_assistant.sql, which replaces the function
-- below: run it again after this file, or the case goes back to the FC only.
--
-- Safe to run twice. Run RUN_ME_2nd_cull_status.sql first.
--
-- What a good result looks like, at the end: every line reads OK, and the
-- last line counts the cases opened so far this month (0 before the 7th).

DO $preflight$
BEGIN
  IF to_regclass('public.nelos_cases') IS NULL
     OR to_regclass('public.nops_2nd_cull_case') IS NULL THEN
    RAISE EXCEPTION USING
      MESSAGE = 'nelos_cases or nops_2nd_cull_case does not exist yet.',
      HINT    = 'Run RUN_ME_2nd_cull_status.sql first, then this file.';
  END IF;
END $preflight$;

-- The category the per nursery cases are filed under, solved by the FC Portal.
INSERT INTO nelos_categories
  (name, module_key, auto_condition, default_priority, sort_order, active, raise_modules)
SELECT '2nd Cull (Pusing Polibeg)', 'scan',
       'Opened on the 7th of each month, one case per nursery, listing the plots and batches due their 2nd cull',
       'normal', 901, true, ARRAY[]::TEXT[]
 WHERE NOT EXISTS (
         SELECT 1 FROM nelos_categories
          WHERE module_key = 'scan'
            AND lower(name) = lower('2nd Cull (Pusing Polibeg)'));

UPDATE nelos_categories
   SET active = true, raise_modules = ARRAY[]::TEXT[],
       auto_condition = 'Opened on the 7th of each month, one case per nursery, listing the plots and batches due their 2nd cull'
 WHERE module_key = 'scan'
   AND lower(name) = lower('2nd Cull (Pusing Polibeg)');

UPDATE nelos_categories
   SET auto_condition = 'Every nursery 2nd cull case of the month is Resolved or Closed'
 WHERE module_key = 'audit'
   AND lower(name) = lower('Request Drone Terbang (2nd cull)');

-- One row per month and nursery. nelos_case_id is empty when nothing was due.
CREATE TABLE IF NOT EXISTS nops_2nd_cull_fc_case (
  month          TEXT        NOT NULL,
  nursery        TEXT        NOT NULL,
  nelos_case_id  BIGINT,
  plots          TEXT,
  opened_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (month, nursery)
);
ALTER TABLE nops_2nd_cull_fc_case ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nops_2nd_cull_fc_case_read ON nops_2nd_cull_fc_case;
CREATE POLICY nops_2nd_cull_fc_case_read ON nops_2nd_cull_fc_case
  FOR SELECT TO authenticated USING (true);

-- The login of a Worker System name. The same name first. Otherwise a login
-- whose name begins the Worker System name, or the other way round (Akbar
-- against Akbar Salim Abdul Jalil), but only when exactly one login does,
-- never a guess between two.
CREATE OR REPLACE FUNCTION public.nops_2nd_cull_login_of(p_name TEXT)
RETURNS UUID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_key TEXT := upper(replace(coalesce(p_name, ''), ' ', ''));
  v_uid UUID;
  v_n   INT;
BEGIN
  IF length(v_key) < 3 THEN RETURN NULL; END IF;
  -- First the FC Portal handlers on Nelos (the PIC list #1, #2, #3).
  IF to_regclass('public.nelos_handlers') IS NOT NULL THEN
    SELECT count(*), min(h.user_id::TEXT)::UUID INTO v_n, v_uid FROM public.nelos_handlers h
     WHERE h.primary_module = 'scan'
       AND length(upper(replace(coalesce(h.full_name, ''), ' ', ''))) >= 3
       AND (upper(replace(coalesce(h.full_name, ''), ' ', '')) = v_key
            OR position(upper(replace(coalesce(h.full_name, ''), ' ', '')) IN v_key) = 1
            OR position(v_key IN upper(replace(coalesce(h.full_name, ''), ' ', ''))) = 1);
    IF v_n = 1 THEN RETURN v_uid; END IF;
    v_uid := NULL;
  END IF;
  SELECT p.id INTO v_uid FROM public.shared_profiles p
   WHERE upper(replace(coalesce(p.full_name, ''), ' ', '')) = v_key
     AND coalesce(to_jsonb(p) ->> 'user_type', '') <> 'customer'
   ORDER BY p.id LIMIT 1;
  IF v_uid IS NOT NULL THEN RETURN v_uid; END IF;
  SELECT count(*), min(p.id::TEXT)::UUID INTO v_n, v_uid FROM public.shared_profiles p
   WHERE coalesce(to_jsonb(p) ->> 'user_type', '') <> 'customer'
     AND length(upper(replace(coalesce(p.full_name, ''), ' ', ''))) >= 3
     AND (position(upper(replace(coalesce(p.full_name, ''), ' ', '')) IN v_key) = 1
          OR position(v_key IN upper(replace(coalesce(p.full_name, ''), ' ', ''))) = 1);
  IF v_n = 1 THEN RETURN v_uid; END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.nops_2nd_cull_login_of(TEXT) FROM PUBLIC, anon, authenticated;

-- Opens the case for one month and nursery, once. p_body empty means nothing
-- is due there: the row is written with no case, so the month still counts it.
CREATE OR REPLACE FUNCTION public.nops_2nd_cull_open_fc(
  p_month TEXT, p_nursery TEXT, p_plots TEXT, p_body TEXT)
RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_row   public.nops_2nd_cull_fc_case%ROWTYPE;
  v_key   TEXT := upper(replace(replace(coalesce(p_nursery, ''), ' ', ''), '-', ''));
  v_fc    TEXT;
  v_uid   UUID;
  v_seat  INT;
  v_case  BIGINT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF v_key NOT IN ('BNN', 'UNN1', 'UNN2') OR coalesce(p_month, '') = '' THEN RETURN NULL; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('2ndcull ' || p_month || ' ' || v_key));
  SELECT * INTO v_row FROM public.nops_2nd_cull_fc_case WHERE month = p_month AND nursery = v_key;
  IF FOUND THEN RETURN v_row.nelos_case_id; END IF;

  IF coalesce(trim(p_body), '') = '' THEN
    INSERT INTO public.nops_2nd_cull_fc_case (month, nursery, nelos_case_id, plots)
    VALUES (p_month, v_key, NULL, NULL);
    RETURN NULL;
  END IF;

  -- The Field Conductor Worker System files under this nursery.
  SELECT w.full_name INTO v_fc
    FROM public.mjmnpayroll_workers w
   WHERE w.active IS NOT FALSE
     AND upper(replace(replace(coalesce(to_jsonb(w) ->> 'section', ''), ' ', ''), '-', '')) = v_key
     AND (lower(trim(coalesce(w.role, ''))) = 'field conductor' OR upper(trim(coalesce(w.role, ''))) = 'FC')
   ORDER BY w.id
   LIMIT 1;

  IF v_fc IS NOT NULL THEN
    v_uid := public.nops_2nd_cull_login_of(v_fc);
  END IF;

  IF v_uid IS NOT NULL AND to_regclass('public.nelos_handlers') IS NOT NULL THEN
    SELECT (to_jsonb(h) ->> 'seat_no')::INT, coalesce(h.full_name, v_fc) INTO v_seat, v_fc
      FROM public.nelos_handlers h WHERE h.user_id = v_uid AND h.primary_module = 'scan';
  END IF;

  INSERT INTO public.nelos_cases
    (title, description, category, priority, status, source_module, assigned_module,
     assigned_seat_no, source_ref, nursery_name, assignee_id, assignee_name, raised_by)
  VALUES
    (left('2nd Cull (Pusing Polibeg) ' || v_key || ' ' || p_month, 300),
     p_body, '2nd Cull (Pusing Polibeg)', 'normal', 'open', 'operation', 'scan',
     v_seat, '../operation/operation_batch_record.html', v_key,
     v_uid, CASE WHEN v_uid IS NOT NULL THEN v_fc END, '2nd cull (system)')
  RETURNING id INTO v_case;

  INSERT INTO public.nops_2nd_cull_fc_case (month, nursery, nelos_case_id, plots)
  VALUES (p_month, v_key, v_case, p_plots);
  RETURN v_case;
END $$;
REVOKE ALL ON FUNCTION public.nops_2nd_cull_open_fc(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nops_2nd_cull_open_fc(TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- When a nursery case is Resolved or Closed and every case of its month is,
-- the drone case is opened, once.
CREATE OR REPLACE FUNCTION public.nops_2nd_cull_after_case()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_month TEXT;
  v_open  INT;
  v_rows  INT;
  v_cases INT;
  v_body  TEXT;
  v_case  BIGINT;
BEGIN
  SELECT f.month INTO v_month FROM public.nops_2nd_cull_fc_case f WHERE f.nelos_case_id = NEW.id;
  IF v_month IS NULL THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('2ndcull drone ' || v_month));
  IF EXISTS (SELECT 1 FROM public.nops_2nd_cull_case WHERE month = v_month) THEN RETURN NEW; END IF;

  SELECT count(*), count(f.nelos_case_id),
         count(*) FILTER (WHERE f.nelos_case_id IS NOT NULL
                            AND coalesce(c.status, '') NOT IN ('resolved', 'closed'))
    INTO v_rows, v_cases, v_open
    FROM public.nops_2nd_cull_fc_case f
    LEFT JOIN public.nelos_cases c ON c.id = f.nelos_case_id
   WHERE f.month = v_month;
  IF v_rows < 3 OR v_cases = 0 OR v_open > 0 THEN RETURN NEW; END IF;

  SELECT 'Request Drone Terbang' || chr(10) || chr(10)
         || string_agg(f.nursery || ': ' || f.plots, chr(10) ORDER BY f.nursery)
         || chr(10) || chr(10) || 'Tujuan: Pusing Polibeg'
    INTO v_body
    FROM public.nops_2nd_cull_fc_case f
   WHERE f.month = v_month AND f.nelos_case_id IS NOT NULL;

  INSERT INTO public.nelos_cases
    (title, description, category, priority, status, source_module, assigned_module,
     assigned_seat_no, nursery_name, raised_by)
  VALUES
    ('Request Drone Terbang (2nd cull) ' || v_month, v_body,
     'Request Drone Terbang (2nd cull)', 'normal', 'open', 'scan', 'audit',
     2, 'All Nursery', '2nd cull (system)')
  RETURNING id INTO v_case;

  INSERT INTO public.nops_2nd_cull_case (month, nelos_case_id) VALUES (v_month, v_case);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS nops_2nd_cull_after_case ON nelos_cases;
CREATE TRIGGER nops_2nd_cull_after_case
  AFTER UPDATE OF status ON nelos_cases
  FOR EACH ROW
  WHEN (NEW.status IN ('resolved', 'closed') AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.nops_2nd_cull_after_case();

-- What the office strip reads: each nursery case and the drone case.
DROP FUNCTION IF EXISTS public.nops_2nd_cull_status(TEXT);
CREATE FUNCTION public.nops_2nd_cull_status(p_month TEXT)
RETURNS TABLE (
  nursery        TEXT,
  opened         BOOLEAN,
  nelos_case_id  BIGINT,
  case_no        TEXT,
  case_status    TEXT,
  drone_case_id  BIGINT,
  drone_case_no  TEXT,
  drone_status   TEXT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT x.nursery::TEXT,
         (f.month IS NOT NULL)::BOOLEAN,
         f.nelos_case_id::BIGINT,
         c.case_no::TEXT,
         c.status::TEXT,
         d.nelos_case_id::BIGINT,
         dc.case_no::TEXT,
         dc.status::TEXT
    FROM (VALUES ('BNN'), ('UNN1'), ('UNN2')) AS x(nursery)
    LEFT JOIN public.nops_2nd_cull_fc_case f ON f.month = p_month AND f.nursery = x.nursery
    LEFT JOIN public.nelos_cases c ON c.id = f.nelos_case_id
    LEFT JOIN public.nops_2nd_cull_case d ON d.month = p_month
    LEFT JOIN public.nelos_cases dc ON dc.id = d.nelos_case_id
   ORDER BY x.nursery;
$$;
GRANT EXECUTE ON FUNCTION public.nops_2nd_cull_status(TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';

SELECT 'category: 2nd Cull (Pusing Polibeg), FC Portal' AS check_name,
       CASE WHEN EXISTS (SELECT 1 FROM nelos_categories WHERE module_key = 'scan'
                          AND lower(name) = lower('2nd Cull (Pusing Polibeg)') AND active)
            THEN 'OK' ELSE 'MISSING' END AS result
UNION ALL
SELECT 'table: nops_2nd_cull_fc_case',
       CASE WHEN to_regclass('public.nops_2nd_cull_fc_case') IS NOT NULL THEN 'OK' ELSE 'MISSING' END
UNION ALL
SELECT 'function: nops_2nd_cull_open_fc',
       CASE WHEN to_regprocedure('public.nops_2nd_cull_open_fc(text,text,text,text)') IS NOT NULL THEN 'OK' ELSE 'MISSING' END
UNION ALL
SELECT 'trigger: drone case after the last nursery case',
       CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'nops_2nd_cull_after_case') THEN 'OK' ELSE 'MISSING' END
UNION ALL
SELECT 'FC found in Worker System for ' || k.n,
       coalesce((SELECT w.full_name || coalesce(' -- OK, login: ' || (SELECT coalesce(p.full_name, '') || ' ' || coalesce(p.email, '')
                     FROM shared_profiles p WHERE p.id = nops_2nd_cull_login_of(w.full_name)),
                   ' -- NO LOGIN, the case goes to the FC Portal unassigned')
                   FROM mjmnpayroll_workers w
                  WHERE w.active IS NOT FALSE
                    AND upper(replace(replace(coalesce(to_jsonb(w) ->> 'section', ''), ' ', ''), '-', '')) = k.n
                    AND (lower(trim(coalesce(w.role, ''))) = 'field conductor' OR upper(trim(coalesce(w.role, ''))) = 'FC')
                  ORDER BY w.id LIMIT 1), 'NONE -- the case goes to the FC Portal unassigned')
  FROM (VALUES ('BNN'), ('UNN1'), ('UNN2')) AS k(n)
UNION ALL
SELECT 'month ' || to_char(now() AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY-MM') || ': nursery cases opened',
       (SELECT count(nelos_case_id)::TEXT FROM nops_2nd_cull_fc_case
         WHERE month = to_char(now() AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY-MM'));
