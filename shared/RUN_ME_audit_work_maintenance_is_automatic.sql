-- RUN_ME_audit_work_maintenance_is_automatic.sql
--
-- Case Control, Case Automate gets the case an auditor opens by marking a
-- maintenance audit Unsatisfactory: the title Audit Work Maintenance, filed
-- under Audit Portal, with an Active switch.
--
--   1. The title is added (or put right), automatic, raised by nobody by hand.
--   2. audit_raise_nelos writes that title on every case it opens, and the
--      case lands with whatever system the title is filed under (Audit
--      Portal today). Switched Inactive, no case is opened, the audit is
--      still saved.
--   3. The cases already opened are given the title so they are listed
--      under it. They stay in the queue they are in.
--
-- Safe to run twice. A good result: the title row reads audit / Active /
-- automatic, the function reads it, and every system case carries the title.

INSERT INTO public.nelos_categories (name, module_key, raise_modules, auto_condition, auto_on, active)
SELECT 'Audit Work Maintenance', 'audit', '{}'::text[],
       'An auditor marks a maintenance audit Unsatisfactory (from 1 Dec 2026)', true, true
 WHERE NOT EXISTS (SELECT 1 FROM public.nelos_categories
                    WHERE lower(btrim(name)) = 'audit work maintenance');

UPDATE public.nelos_categories
   SET auto_condition = 'An auditor marks a maintenance audit Unsatisfactory (from 1 Dec 2026)',
       raise_modules = '{}'::text[],
       active = true
 WHERE lower(btrim(name)) = 'audit work maintenance';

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

UPDATE public.nelos_cases
   SET category = 'Audit Work Maintenance'
 WHERE raised_by = 'Maintenance audit (system)'
   AND category IS NULL;

NOTIFY pgrst, 'reload schema';

SELECT 'title' AS what,
       string_agg(module_key || ' / ' || CASE WHEN auto_on THEN 'Active' ELSE 'Inactive' END
                  || ' / ' || CASE WHEN active THEN 'listed' ELSE 'retired' END, '; ') AS answer
  FROM public.nelos_categories WHERE lower(btrim(name)) = 'audit work maintenance'
UNION ALL
SELECT 'function writes the title',
       CASE WHEN position('Audit Work Maintenance' IN pg_get_functiondef('public.audit_raise_nelos()'::regprocedure)) > 0
            THEN 'yes' ELSE 'NO' END
UNION ALL
SELECT 'system cases with the title',
       count(*) FILTER (WHERE category = 'Audit Work Maintenance') || ' of ' || count(*)
  FROM public.nelos_cases WHERE raised_by = 'Maintenance audit (system)';
