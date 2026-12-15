-- RUN_ME_cases_go_to_fc_and_assistant.sql
--
-- Two Nelos cases the database opens by itself now go to BOTH the Field
-- Conductor AND the Assistant Field Conductor of the nursery, in the SAME
-- case (a case can hold up to three people in charge):
--   the 2nd Cull (Pusing Polibeg) case, opened on the 7th of each month
--   the maintenance work Unsatisfactory case, opened by the audit
--
-- WHO is read off Worker System (the Team Board): role Field Conductor and
-- Assistant Field Conductor, filed under that nursery, active. The FC comes
-- first. BNN has no Assistant FC today, so its cases go to the FC only, and
-- the day one is filed under BNN on Worker System the cases follow.
--
-- A Worker System name is matched to a login by name. Where the two are spelt
-- differently the office has said who is who, and that is kept in
-- nops_worker_login (Hamdan is the login Handan, Amri 2 is the login Amri).
--
-- The line naming the workers on the case reads Worker.
--
-- The cases still OPEN today are given the Assistant FC as well, once.
-- Nothing else on a case changes. Safe to run twice.
--
-- Run it AFTER RUN_ME_2nd_cull_fc_cases.sql and RUN_ME_audit_raises_nelos.sql,
-- and again if either of those is ever run again.
--
-- WHAT A GOOD RESULT LOOKS LIKE: each nursery line names the FC and the
-- Assistant FC found (BNN the FC only), and every open system case line
-- names both people.

CREATE TABLE IF NOT EXISTS public.nops_worker_login (
  worker_id  BIGINT PRIMARY KEY,
  user_id    UUID NOT NULL,
  note       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.nops_worker_login ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nops_worker_login_read ON public.nops_worker_login;
CREATE POLICY nops_worker_login_read ON public.nops_worker_login
  FOR SELECT TO authenticated USING (true);

INSERT INTO public.nops_worker_login (worker_id, user_id, note)
SELECT w.id, h.user_id, 'Worker System ' || w.full_name || ' is the login ' || h.full_name
  FROM public.mjmnpayroll_workers w
  JOIN public.nelos_handlers h
    ON h.primary_module = 'scan'
   AND ((upper(replace(w.full_name, ' ', '')) = 'HAMDAN' AND upper(replace(h.full_name, ' ', '')) = 'HANDAN')
     OR (upper(replace(w.full_name, ' ', '')) = 'AMRI2'  AND upper(replace(h.full_name, ' ', '')) = 'AMRI'))
ON CONFLICT (worker_id) DO NOTHING;

-- The people in charge of a nursery, FC first then the Assistant FC, as logins.
CREATE OR REPLACE FUNCTION public.nops_nursery_pics(p_nursery TEXT)
RETURNS UUID[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_key  TEXT := upper(replace(replace(coalesce(p_nursery, ''), ' ', ''), '-', ''));
  v_out  UUID[] := ARRAY[]::UUID[];
  v_uid  UUID;
  r      RECORD;
BEGIN
  FOR r IN
    SELECT w.id, w.full_name,
           CASE WHEN lower(trim(coalesce(w.role, ''))) IN ('field conductor', 'fc') THEN 1 ELSE 2 END AS rank
      FROM public.mjmnpayroll_workers w
     WHERE w.active IS NOT FALSE
       AND upper(replace(replace(coalesce(to_jsonb(w) ->> 'section', ''), ' ', ''), '-', '')) = v_key
       AND lower(trim(coalesce(w.role, ''))) IN ('field conductor', 'fc', 'assistant field conductor', 'assistant fc')
     ORDER BY 3, w.id
  LOOP
    v_uid := NULL;
    SELECT l.user_id INTO v_uid FROM public.nops_worker_login l WHERE l.worker_id = r.id;
    IF v_uid IS NULL THEN v_uid := public.nops_2nd_cull_login_of(r.full_name); END IF;
    IF v_uid IS NOT NULL AND NOT (v_uid = ANY (v_out)) AND coalesce(array_length(v_out, 1), 0) < 3 THEN
      v_out := v_out || v_uid;
    END IF;
  END LOOP;
  RETURN CASE WHEN coalesce(array_length(v_out, 1), 0) = 0 THEN NULL ELSE v_out END;
END $$;
REVOKE ALL ON FUNCTION public.nops_nursery_pics(TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.audit_raise_nelos()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_case     BIGINT;
  v_fc_id    UUID;
  v_fc_name  TEXT;
  v_nursery  TEXT;
  v_workers  TEXT;
  v_title    TEXT;
  v_body     TEXT;
  v_photos   JSONB;
  v_pics     UUID[];
  v_land     TEXT;
BEGIN
  -- Every photo link on the audit, as a list. One link today, but a list
  -- written with commas is read the same way.
  SELECT COALESCE(jsonb_agg(btrim(u)), '[]'::jsonb)
    INTO v_photos
    FROM unnest(string_to_array(COALESCE(NEW.photo_url, ''), ',')) AS u
   WHERE btrim(u) <> '';

  -- A photo added or changed on an audit that already has its case:
  -- the new photos join the case, nothing already there is removed.
  IF TG_OP = 'UPDATE' AND NEW.nelos_case_id IS NOT NULL
     AND NEW.photo_url IS DISTINCT FROM OLD.photo_url
     AND jsonb_array_length(v_photos) > 0 THEN
    UPDATE public.nelos_cases c
       SET photo_urls = (SELECT jsonb_agg(DISTINCT x)
                           FROM jsonb_array_elements_text(
                                  COALESCE(c.photo_urls, '[]'::jsonb) || v_photos) AS x),
           photo_url  = COALESCE(NULLIF(c.photo_url, ''), v_photos ->> 0)
     WHERE c.id = NEW.nelos_case_id;
    RETURN NEW;
  END IF;

  IF NEW.result IS DISTINCT FROM 'Unsatisfactory' THEN
    RETURN NEW;
  END IF;
  IF NEW.nelos_case_id IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.date < DATE '2026-12-01' THEN
    RETURN NEW;
  END IF;
  IF to_regclass('public.nelos_cases') IS NULL THEN
    RETURN NEW;
  END IF;

  v_nursery := upper(replace(coalesce(NEW.nursery, ''), ' ', ''));

  -- The FC and the Assistant FC of the nursery, as Worker System files them.
  v_pics := public.nops_nursery_pics(v_nursery);
  v_fc_id := v_pics[1];
  IF v_fc_id IS NULL THEN
    -- Nobody on Worker System could be matched to a login: the old names.
    IF v_nursery = 'BNN' THEN
      v_fc_id := 'ab526a67-20df-49aa-9512-9fb8adc11e03'::uuid;
    ELSIF v_nursery = 'UNN1' THEN
      v_fc_id := '4571aec4-d252-4c4a-bf53-1b2b2178d4fb'::uuid;
    ELSIF v_nursery = 'UNN2' THEN
      v_fc_id := 'b0cfd3ee-2f6f-4698-a43a-4f31c3c57660'::uuid;
    END IF;
    v_pics := CASE WHEN v_fc_id IS NULL THEN NULL ELSE ARRAY[v_fc_id] END;
  END IF;
  SELECT coalesce(NULLIF(btrim(p.full_name), ''), p.email) INTO v_fc_name
    FROM public.shared_profiles p WHERE p.id = v_fc_id;

  -- The workers on the work record the audit is about. The task id is the
  -- record id. An office schedule row has no field record, so no names.
  v_workers := NULL;
  IF to_regclass('public.nops_maint_field_records') IS NOT NULL AND NEW.task_id IS NOT NULL THEN
    SELECT COALESCE(NULLIF(f.worked_by, ''), f.reported_by)
      INTO v_workers
      FROM public.nops_maint_field_records f
     WHERE f.id = NEW.task_id;
  END IF;

  -- Case Control, Case Automate: the title says which system the case lands
  -- with, and its Active switch is the gate (a_nelos_auto_gate).
  v_land := NULL;
  IF to_regclass('public.nelos_categories') IS NOT NULL THEN
    SELECT c.module_key INTO v_land
      FROM public.nelos_categories c
     WHERE lower(btrim(c.name)) = 'audit work maintenance' AND c.active
     ORDER BY c.id LIMIT 1;
  END IF;
  v_land := COALESCE(NULLIF(v_land, ''), 'audit');

  v_title := 'Maintenance ' || COALESCE(NEW.task_type, 'job') || ' unsatisfied: '
             || COALESCE(NEW.plot, '?') || ' (' || COALESCE(NEW.nursery, '?') || ')';

  v_body := 'Audit ' || COALESCE(NEW.audit_id, '') || ' on '
            || COALESCE(to_char(NEW.date, 'DD Mon YYYY'), '?')
            || ' by ' || COALESCE(NULLIF(NEW.auditor_name, ''), 'auditor') || '.'
            || chr(10) || 'Worker: ' || COALESCE(v_workers, 'not recorded') || '.'
            || chr(10) || 'Auditor remark: ' || COALESCE(NULLIF(NEW.remarks, ''), '(none)');

  INSERT INTO public.nelos_cases
    (title, description, category, priority, status,
     source_module, assigned_module, nursery_name, plot_name,
     assignee_id, assignee_name, assignee_ids, raised_by, photo_url, photo_urls)
  VALUES
    (v_title, v_body, 'Audit Work Maintenance', 'normal', 'open',
     'audit', v_land, NEW.nursery, NEW.plot,
     v_fc_id, v_fc_name, v_pics, 'Maintenance audit (system)',
     v_photos ->> 0,
     CASE WHEN jsonb_array_length(v_photos) > 0 THEN v_photos END)
  RETURNING id INTO v_case;

  UPDATE public.audit_maintenance_audits
     SET nelos_case_id = v_case
   WHERE id = NEW.id;

  RETURN NEW;
END;
$$;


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
  v_pics  UUID[];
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

  -- The FC and the Assistant FC Worker System files under this nursery.
  v_pics := public.nops_nursery_pics(v_key);
  v_uid  := v_pics[1];

  IF v_uid IS NOT NULL THEN
    SELECT coalesce(NULLIF(btrim(p.full_name), ''), p.email) INTO v_fc
      FROM public.shared_profiles p WHERE p.id = v_uid;
  END IF;
  IF v_uid IS NOT NULL AND to_regclass('public.nelos_handlers') IS NOT NULL THEN
    SELECT (to_jsonb(h) ->> 'seat_no')::INT, coalesce(h.full_name, v_fc) INTO v_seat, v_fc
      FROM public.nelos_handlers h WHERE h.user_id = v_uid AND h.primary_module = 'scan';
  END IF;

  INSERT INTO public.nelos_cases
    (title, description, category, priority, status, source_module, assigned_module,
     assigned_seat_no, source_ref, nursery_name, assignee_id, assignee_name, assignee_ids, raised_by)
  VALUES
    (left('2nd Cull (Pusing Polibeg) ' || v_key || ' ' || p_month, 300),
     p_body, '2nd Cull (Pusing Polibeg)', 'normal', 'open', 'operation', 'scan',
     v_seat, '../operation/operation_batch_record.html', v_key,
     v_uid, CASE WHEN v_uid IS NOT NULL THEN v_fc END, v_pics, '2nd cull (system)')
  RETURNING id INTO v_case;

  INSERT INTO public.nops_2nd_cull_fc_case (month, nursery, nelos_case_id, plots)
  VALUES (p_month, v_key, v_case, p_plots);
  RETURN v_case;
END $$;

-- The cases still open, given whoever of the nursery is missing. Added to
-- what is there, never taking anybody off.
UPDATE public.nelos_cases c
   SET assignee_ids = coalesce(c.assignee_ids, ARRAY[]::UUID[])
                      || ARRAY(SELECT x FROM unnest(public.nops_nursery_pics(c.nursery_name)) WITH ORDINALITY AS u(x, o)
                                WHERE NOT (x = ANY (coalesce(c.assignee_ids, ARRAY[]::UUID[])))
                                ORDER BY o)
 WHERE c.status = 'open'
   AND c.raised_by IN ('Maintenance audit (system)', '2nd cull (system)')
   AND public.nops_nursery_pics(c.nursery_name) IS NOT NULL
   AND NOT (public.nops_nursery_pics(c.nursery_name) <@ coalesce(c.assignee_ids, ARRAY[]::UUID[]));

-- The line naming the workers reads Worker, on the cases already open too.
UPDATE public.nelos_cases
   SET description = replace(description, 'Workers on the work record: ', 'Worker: ')
 WHERE raised_by = 'Maintenance audit (system)'
   AND position('Workers on the work record: ' IN coalesce(description, '')) > 0;

NOTIFY pgrst, 'reload schema';

SELECT 'nursery ' || n AS what,
       coalesce((SELECT string_agg(coalesce(p.full_name, x::text), ' + ' ORDER BY o)
                   FROM unnest(public.nops_nursery_pics(n)) WITH ORDINALITY AS u(x, o)
                   LEFT JOIN public.shared_profiles p ON p.id = u.x), 'NOBODY FOUND') AS result
  FROM unnest(ARRAY['BNN', 'UNN1', 'UNN2']) AS n
UNION ALL
SELECT 'open system cases by people', coalesce(array_to_string(c.assignee_names, ' + '), 'nobody') || ' : ' || count(*)::text
  FROM public.nelos_cases c
 WHERE c.status = 'open' AND c.raised_by IN ('Maintenance audit (system)', '2nd cull (system)')
 GROUP BY c.assignee_names;
