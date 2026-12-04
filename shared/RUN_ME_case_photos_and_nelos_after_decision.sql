-- Two changes to the Sales Web cases, in one paste.
--
-- 1. MY CASE SHOWS THE PHOTOS THE CUSTOMER ATTACHED.
--    salesweb_my_messages hands back photo_paths, and a signed-in customer
--    may read a file in contact-message-photos only when it is named on a
--    message of their own (salesweb_owns_message_photo). Nobody else gains
--    anything: staff read every photo as before.
--
-- 2. NELOS CASES COME AFTER THE DECISION, AND THERE CAN BE SEVERAL.
--    salesweb_open_nelos_case refuses until the case is approved or rejected,
--    and no longer refuses a second NELOS case. Every NELOS case raised from
--    a message carries source_module salesweb and source_ref the message ref.
--    nelos_case_id keeps the FIRST one. salesweb_message_nelos_cases lists all
--    of them for the admin card. The NELOS step reads solved only when every
--    one of them is resolved or closed.
--
-- Safe to run twice. The check at the end prints one line per part:
-- every line should end in OK.

CREATE OR REPLACE FUNCTION public.salesweb_owns_message_photo(p_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.salesweb_messages m
     WHERE m.user_id = auth.uid()
       AND (m.photo_path = p_name OR p_name = ANY (COALESCE(m.photo_paths, ARRAY[]::text[]))))
$fn$;
GRANT EXECUTE ON FUNCTION public.salesweb_owns_message_photo(text) TO authenticated;

DROP POLICY IF EXISTS "contact-message-photos owner read" ON storage.objects;
CREATE POLICY "contact-message-photos owner read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'contact-message-photos' AND public.salesweb_owns_message_photo(name));

DROP FUNCTION IF EXISTS public.salesweb_my_messages();
CREATE FUNCTION public.salesweb_my_messages()
RETURNS TABLE(ref text, subject text, kind text, message text, order_number text, has_photo boolean,
              status text, assigned_name text, assigned_phone text, created_at timestamptz,
              resolved_at timestamptz, issue_decision text, ex_al_number text, issue_qty integer,
              reject_reason text, booking_date date, booking_start text, booking_status text,
              collected_at timestamptz, photo_paths text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT m.ref::TEXT, m.subject::TEXT, m.kind::TEXT, m.message::TEXT, m.order_number::TEXT,
         (m.photo_path IS NOT NULL OR COALESCE(array_length(m.photo_paths, 1), 0) > 0)::BOOLEAN,
         m.status::TEXT, m.assigned_name::TEXT, m.assigned_phone::TEXT,
         m.created_at::TIMESTAMPTZ, m.resolved_at::TIMESTAMPTZ,
         m.issue_decision::TEXT, m.ex_al_number::TEXT, m.issue_qty::INTEGER,
         CASE WHEN m.issue_decision = 'rejected' THEN (
           SELECT substr(e.body, length('Order issue REJECTED. ') + 1)
             FROM public.salesweb_message_events e
            WHERE e.message_id = m.id AND left(e.body, length('Order issue REJECTED. ')) = 'Order issue REJECTED. '
            ORDER BY e.created_at DESC LIMIT 1) END::TEXT,
         b.booking_date::DATE, b.start_time::TEXT, b.status::TEXT,
         m.collected_at::TIMESTAMPTZ,
         (CASE WHEN COALESCE(array_length(m.photo_paths, 1), 0) > 0 THEN m.photo_paths
               WHEN m.photo_path IS NOT NULL THEN ARRAY[m.photo_path] END)::TEXT[]
    FROM public.salesweb_messages m
    LEFT JOIN LATERAL (
      SELECT cb.booking_date, cb.start_time, cb.status
        FROM public.shared_collection_bookings cb
       WHERE m.ex_al_number IS NOT NULL
         AND upper(btrim(cb.al_number)) = upper(btrim(m.ex_al_number))
         AND lower(COALESCE(cb.status, '')) <> 'cancelled'
       ORDER BY cb.booking_date DESC, cb.created_at DESC
       LIMIT 1) b ON TRUE
   WHERE auth.uid() IS NOT NULL
     AND m.user_id = auth.uid()
   ORDER BY m.created_at DESC
$fn$;
GRANT EXECUTE ON FUNCTION public.salesweb_my_messages() TO anon, authenticated;

DROP FUNCTION IF EXISTS public.salesweb_open_nelos_case(uuid, text, text, text, text, text, uuid, date, text[]);

CREATE OR REPLACE FUNCTION public.salesweb_open_nelos_case(p_id uuid, p_title text, p_description text, p_category text,
  p_priority text, p_module text, p_assignees uuid[], p_due date, p_photo_urls text[])
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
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
  IF m.subject = 'Order Issue' AND m.issue_decision IS NULL THEN
    RAISE EXCEPTION 'Approve or reject the case first, then open the NELOS case.';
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
     SET nelos_case_id = COALESCE(nelos_case_id, v_case),
         nelos_case_no = COALESCE(nelos_case_no, v_no),
         nelos_solved_at = NULL, nelos_solved_by = NULL,
         status = CASE WHEN status = 'New' THEN 'In Progress' ELSE status END
   WHERE salesweb_messages.id = p_id;

  INSERT INTO public.salesweb_message_events (message_id, kind, body, actor_id, actor_name)
  VALUES (p_id, 'nelos', 'NELOS case ' || COALESCE(v_no, v_case::TEXT) || ' opened'
                         || COALESCE(' for ' || v_names, '')
                         || CASE WHEN array_length(v_urls, 1) > 0 THEN ' with ' || array_length(v_urls, 1) || ' photo(s)' ELSE '' END,
          auth.uid(), v_who);
  RETURN COALESCE(v_no, v_case::TEXT);
END $fn$;

CREATE OR REPLACE FUNCTION public.salesweb_message_nelos_cases(p_id uuid)
RETURNS TABLE(id bigint, case_no text, title text, status text, solved_at timestamptz, solved_by text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF NOT public.salesweb_is_message_staff() THEN
    RAISE EXCEPTION 'Staff only' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT c.id::BIGINT, c.case_no::TEXT, c.title::TEXT, c.status::TEXT,
           (CASE WHEN c.status IN ('resolved', 'closed') THEN COALESCE(c.resolved_at, c.closed_at) END)::TIMESTAMPTZ,
           (CASE WHEN c.status IN ('resolved', 'closed') THEN COALESCE(c.resolved_by, c.closed_by) END)::TEXT,
           c.created_at::TIMESTAMPTZ
      FROM public.nelos_cases c
      JOIN public.salesweb_messages m ON m.id = p_id
     WHERE c.id = m.nelos_case_id
        OR (c.source_module = 'salesweb' AND c.source_ref = m.ref)
     ORDER BY c.created_at, c.id;
END $fn$;
GRANT EXECUTE ON FUNCTION public.salesweb_message_nelos_cases(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.salesweb_follow_nelos()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_msg UUID; v_ref TEXT; v_left INT;
BEGIN
  SELECT m.id, m.ref INTO v_msg, v_ref FROM public.salesweb_messages m
   WHERE m.nelos_case_id = NEW.id
      OR (NEW.source_module = 'salesweb' AND m.ref = NEW.source_ref)
   LIMIT 1;
  IF v_msg IS NULL THEN RETURN NEW; END IF;
  IF NEW.status IN ('resolved', 'closed') AND OLD.status NOT IN ('resolved', 'closed') THEN
    INSERT INTO public.salesweb_message_events (message_id, kind, body, actor_name)
    VALUES (v_msg, 'nelos', 'NELOS case ' || COALESCE(NEW.case_no, NEW.id::TEXT) || ' solved'
                            || COALESCE(' by ' || COALESCE(NEW.resolved_by, NEW.closed_by), '')
                            || COALESCE(': ' || NULLIF(btrim(COALESCE(NEW.resolution, NEW.close_remark)), ''), ''),
            COALESCE(NEW.resolved_by, NEW.closed_by, 'NELOS'));
    SELECT count(*) INTO v_left FROM public.nelos_cases c
      JOIN public.salesweb_messages m ON m.id = v_msg
     WHERE (c.id = m.nelos_case_id OR (c.source_module = 'salesweb' AND c.source_ref = m.ref))
       AND c.id <> NEW.id
       AND c.status NOT IN ('resolved', 'closed');
    IF v_left = 0 THEN
      UPDATE public.salesweb_messages
         SET nelos_solved_at = COALESCE(NEW.resolved_at, NEW.closed_at, NOW()),
             nelos_solved_by = COALESCE(NEW.resolved_by, NEW.closed_by)
       WHERE id = v_msg;
    END IF;
  ELSIF NEW.status NOT IN ('resolved', 'closed') AND OLD.status IN ('resolved', 'closed') THEN
    UPDATE public.salesweb_messages SET nelos_solved_at = NULL, nelos_solved_by = NULL WHERE id = v_msg;
    INSERT INTO public.salesweb_message_events (message_id, kind, body, actor_name)
    VALUES (v_msg, 'nelos', 'NELOS case ' || COALESCE(NEW.case_no, NEW.id::TEXT) || ' reopened', 'NELOS');
  END IF;
  RETURN NEW;
END $fn$;

NOTIFY pgrst, 'reload schema';

-- Each line should end in OK.
SELECT 'customer photo read policy: ' || CASE WHEN EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage'
         AND tablename = 'objects' AND policyname = 'contact-message-photos owner read') THEN 'OK' ELSE 'MISSING' END AS result
UNION ALL
SELECT 'My Case returns photo_paths: ' || CASE WHEN EXISTS (SELECT 1 FROM pg_proc p
         WHERE p.proname = 'salesweb_my_messages' AND 'photo_paths' = ANY (p.proargnames)) THEN 'OK' ELSE 'MISSING' END
UNION ALL
SELECT 'NELOS waits for the decision: ' || CASE WHEN EXISTS (SELECT 1 FROM pg_proc p
         WHERE p.proname = 'salesweb_open_nelos_case' AND pg_get_functiondef(p.oid) LIKE '%Approve or reject the case first%') THEN 'OK' ELSE 'MISSING' END
UNION ALL
SELECT 'NELOS case list for a message: ' || CASE WHEN to_regprocedure('public.salesweb_message_nelos_cases(uuid)') IS NOT NULL THEN 'OK' ELSE 'MISSING' END;
