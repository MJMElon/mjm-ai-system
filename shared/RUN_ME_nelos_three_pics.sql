-- A NELOS CASE CAN HAVE UP TO THREE PEOPLE IN CHARGE
--
-- 1. nelos_cases.assignee_ids (up to 3) and assignee_names, beside the old
--    assignee_id / assignee_name, which stay: assignee_id is always the
--    FIRST of the list and assignee_name all of them joined with a comma,
--    so every screen that only knows the old two columns still shows the
--    whole list and still finds the first person
-- 2. one trigger keeps the four in step whoever writes the row. A writer
--    that only knows assignee_id (an older page, an automation, a phone on
--    an older build) sets the list to that one person
-- 3. every case already in the table gets its list from its one PIC
-- 4. the Sales Web Messages tab: the options carry each person system and
--    seat and each category PIC, and opening a case takes up to three PICs
--
-- Safe to run twice. The last query prints one line per step, and a good
-- result is every line reading OK.

ALTER TABLE public.nelos_cases ADD COLUMN IF NOT EXISTS assignee_ids UUID[];
ALTER TABLE public.nelos_cases ADD COLUMN IF NOT EXISTS assignee_names TEXT[];

CREATE OR REPLACE FUNCTION public.nelos_cases_keep_pics()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_ids   UUID[];
  v_names TEXT[] := ARRAY[]::TEXT[];
  v_id    UUID;
  v_name  TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_ids := NEW.assignee_ids;
    IF COALESCE(array_length(v_ids, 1), 0) = 0 AND NEW.assignee_id IS NOT NULL THEN
      v_ids := ARRAY[NEW.assignee_id];
    END IF;
  ELSIF NEW.assignee_ids IS DISTINCT FROM OLD.assignee_ids THEN
    v_ids := NEW.assignee_ids;
  ELSIF NEW.assignee_id IS DISTINCT FROM OLD.assignee_id THEN
    v_ids := CASE WHEN NEW.assignee_id IS NULL THEN NULL ELSE ARRAY[NEW.assignee_id] END;
  ELSE
    RETURN NEW;
  END IF;

  -- no blanks, no repeats, the order kept
  SELECT array_agg(x ORDER BY o) INTO v_ids
    FROM (SELECT DISTINCT ON (x) x, o FROM unnest(v_ids) WITH ORDINALITY AS u(x, o)
           WHERE x IS NOT NULL ORDER BY x, o) d;

  IF COALESCE(array_length(v_ids, 1), 0) > 3 THEN
    RAISE EXCEPTION 'A NELOS case can have at most 3 people in charge.' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(array_length(v_ids, 1), 0) = 0 THEN
    NEW.assignee_ids := NULL;
    NEW.assignee_names := NULL;
    NEW.assignee_id := NULL;
    NEW.assignee_name := NULL;
    RETURN NEW;
  END IF;

  FOREACH v_id IN ARRAY v_ids LOOP
    SELECT COALESCE(NULLIF(btrim(full_name), ''), email) INTO v_name
      FROM public.shared_profiles WHERE id = v_id;
    -- a writer that named the person itself is trusted where no profile answers
    IF v_name IS NULL AND v_id = NEW.assignee_id THEN v_name := NEW.assignee_name; END IF;
    v_names := v_names || COALESCE(v_name, 'Unknown');
  END LOOP;

  NEW.assignee_ids := v_ids;
  NEW.assignee_names := v_names;
  NEW.assignee_id := v_ids[1];
  NEW.assignee_name := array_to_string(v_names, ', ');
  RETURN NEW;
END $$;

-- named to run after nelos_cases_case_no and nelos_cases_route, which may set the PIC
DROP TRIGGER IF EXISTS nelos_cases_zz_pics ON public.nelos_cases;
CREATE TRIGGER nelos_cases_zz_pics
  BEFORE INSERT OR UPDATE OF assignee_id, assignee_ids ON public.nelos_cases
  FOR EACH ROW EXECUTE FUNCTION public.nelos_cases_keep_pics();

UPDATE public.nelos_cases
   SET assignee_ids = ARRAY[assignee_id]
 WHERE assignee_id IS NOT NULL AND assignee_ids IS NULL;

-- the Sales Web options: who is in which system, and each category PIC
CREATE OR REPLACE FUNCTION public.salesweb_nelos_options()
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v JSONB;
BEGIN
  IF NOT public.salesweb_is_message_staff() THEN
    RAISE EXCEPTION 'Staff only' USING ERRCODE = '42501';
  END IF;
  SELECT jsonb_build_object(
    'modules', COALESCE((SELECT jsonb_agg(jsonb_build_object('key', m.key, 'label', m.label) ORDER BY m.sort_order, m.label)
                           FROM public.nelos_modules m WHERE COALESCE(m.active, TRUE)), '[]'::jsonb),
    'categories', COALESCE((SELECT jsonb_agg(jsonb_build_object('name', c.name, 'module', c.module_key,
                                    'pic_seat_no', c.pic_seat_no, 'pic_user_id', c.pic_user_id,
                                    'default_days', c.default_days, 'default_priority', c.default_priority)
                                    ORDER BY c.sort_order, c.name)
                              FROM public.nelos_categories c WHERE COALESCE(c.active, TRUE)), '[]'::jsonb),
    'people', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', p.id,
                                    'name', COALESCE(NULLIF(btrim(p.full_name), ''), p.email), 'email', p.email,
                                    'module', h.primary_module, 'seat_no', h.seat_no)
                                    ORDER BY COALESCE(NULLIF(btrim(p.full_name), ''), p.email))
                          FROM mjm_private.nelos_assignable_users() p
                          LEFT JOIN public.nelos_handlers h ON h.user_id = p.id), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END $$;

-- opening a NELOS case from a Sales Web message, with up to three PICs
CREATE OR REPLACE FUNCTION public.salesweb_open_nelos_case(
  p_id UUID, p_title TEXT, p_description TEXT, p_category TEXT, p_priority TEXT,
  p_module TEXT, p_assignees UUID[], p_due DATE, p_photo_urls TEXT[])
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  m        public.salesweb_messages%ROWTYPE;
  v_who    TEXT;
  v_case   BIGINT;
  v_no     TEXT;
  v_names  TEXT;
  v_ids    UUID[] := p_assignees;
  v_urls   TEXT[] := COALESCE(p_photo_urls, ARRAY[]::TEXT[]);
BEGIN
  IF NOT public.salesweb_is_message_staff() THEN
    RAISE EXCEPTION 'Staff only' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO m FROM public.salesweb_messages WHERE salesweb_messages.id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Case not found'; END IF;
  IF m.nelos_case_id IS NOT NULL THEN
    RAISE EXCEPTION 'This case is already linked to NELOS case %', COALESCE(m.nelos_case_no, m.nelos_case_id::TEXT);
  END IF;
  IF btrim(COALESCE(p_title, '')) = '' THEN RAISE EXCEPTION 'Please give the NELOS case a title.'; END IF;
  IF COALESCE(array_length(v_ids, 1), 0) = 0 THEN v_ids := NULL; END IF;

  SELECT COALESCE(NULLIF(btrim(full_name), ''), email) INTO v_who FROM public.shared_profiles WHERE shared_profiles.id = auth.uid();

  INSERT INTO public.nelos_cases
    (title, description, category, priority, status, source_module, source_ref,
     assigned_module, assignee_ids, due_date,
     raised_by, raised_by_id, photo_url, photo_urls)
  VALUES
    (btrim(p_title), NULLIF(btrim(COALESCE(p_description, '')), ''), NULLIF(btrim(COALESCE(p_category, '')), ''),
     CASE WHEN p_priority IN ('low', 'normal', 'high', 'urgent') THEN p_priority ELSE 'normal' END,
     'open', 'salesweb', m.ref,
     NULLIF(btrim(COALESCE(p_module, '')), ''), v_ids, p_due,
     v_who, auth.uid(),
     CASE WHEN array_length(v_urls, 1) > 0 THEN v_urls[1] END,
     CASE WHEN array_length(v_urls, 1) > 0 THEN to_jsonb(v_urls) END)
  RETURNING nelos_cases.id, nelos_cases.case_no, nelos_cases.assignee_name INTO v_case, v_no, v_names;

  UPDATE public.salesweb_messages
     SET nelos_case_id = v_case, nelos_case_no = v_no,
         status = CASE WHEN status = 'New' THEN 'In Progress' ELSE status END
   WHERE salesweb_messages.id = p_id;

  INSERT INTO public.salesweb_message_events (message_id, kind, body, actor_id, actor_name)
  VALUES (p_id, 'nelos', 'NELOS case ' || COALESCE(v_no, v_case::TEXT) || ' opened'
                         || COALESCE(' for ' || v_names, '')
                         || CASE WHEN array_length(v_urls, 1) > 0 THEN ' with ' || array_length(v_urls, 1) || ' photo(s)' ELSE '' END,
          auth.uid(), v_who);
  RETURN COALESCE(v_no, v_case::TEXT);
END $$;

REVOKE ALL ON FUNCTION public.salesweb_open_nelos_case(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID[], DATE, TEXT[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.salesweb_open_nelos_case(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID[], DATE, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.salesweb_nelos_options() TO authenticated;

NOTIFY pgrst, 'reload schema';

-- A good result is four lines, each reading OK.
SELECT 'columns' AS step,
       CASE WHEN (SELECT count(*) FROM information_schema.columns
                   WHERE table_schema = 'public' AND table_name = 'nelos_cases'
                     AND column_name IN ('assignee_ids', 'assignee_names')) = 2 THEN 'OK' ELSE 'MISSING' END AS result
UNION ALL
SELECT 'trigger', CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'nelos_cases_zz_pics') THEN 'OK' ELSE 'MISSING' END
UNION ALL
SELECT 'cases with a PIC carry the list',
       CASE WHEN NOT EXISTS (SELECT 1 FROM public.nelos_cases WHERE assignee_id IS NOT NULL
                               AND (assignee_ids IS NULL OR assignee_ids[1] <> assignee_id))
            THEN 'OK' ELSE 'NOT OK' END
UNION ALL
SELECT 'sales web open takes three',
       CASE WHEN to_regprocedure('public.salesweb_open_nelos_case(uuid,text,text,text,text,text,uuid[],date,text[])') IS NOT NULL
            THEN 'OK' ELSE 'MISSING' END;
