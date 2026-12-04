-- Sales Web cases: a new case number, the EA replacement AL, the DO date
-- tracker for the Admin Portal, and what My Case shows the customer.
--
-- 1. CASE NUMBER. A new case is MSG- then three random letters then a
--    running number from 001: MSG-BDJ068. The letters are random so the
--    next number cannot be guessed, and the running number never repeats.
--    Cases already sent keep the number they were given.
-- 2. REPLACEMENT AL. Approving an Order Issue makes EA- plus the case
--    number: case MSG-BDJ068 gives AL EA-BDJ068. An older case number keeps
--    its digits and letters (MSG-00012-FFJ2 gives EA-00012FFJ2). The case
--    still solves itself once every seedling of the AL is on a DO, for EA-
--    and for any EX- AL already made.
-- 3. ADD A CASE on My Case takes the new number, and still takes an old one.
-- 4. DO DATE. Every case naming a DO carries the date of that DO (do_date),
--    filled by a trigger whichever screen writes the DO number, so the Admin
--    Portal can track the 7 day submission window and the 14 day deadline.
-- 5. MY CASE. salesweb_my_messages also hands back the decision, the EA AL,
--    the reject reason and the collection booking for the EA AL. Nothing
--    internal and nothing about the DO tracker.
--
-- The submit, approve and solve functions are edited IN PLACE: each is read
-- out of the database, one line is swapped, and it is installed again. If a
-- line is not found nothing is changed for that function, and the result
-- below says so.
--
-- Safe to run twice.
--
-- A good result: every line reads OK, and the sample case number looks like
-- MSG-ABC001 (three letters and the next number).

CREATE SEQUENCE IF NOT EXISTS public.salesweb_case_seq START 1;

CREATE OR REPLACE FUNCTION public.salesweb_case_ref()
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_abc   CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_bytes BYTEA := uuid_send(gen_random_uuid());
  v_let   TEXT := '';
  i       INT;
BEGIN
  FOR i IN 0..2 LOOP
    v_let := v_let || substr(v_abc, 1 + (get_byte(v_bytes, i) % 24), 1);
  END LOOP;
  RETURN 'MSG-' || v_let || lpad(nextval('public.salesweb_case_seq')::TEXT, 3, '0');
END
$fn$;

REVOKE ALL ON FUNCTION public.salesweb_case_ref() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.salesweb_messages ADD COLUMN IF NOT EXISTS do_date DATE;

CREATE OR REPLACE FUNCTION public.salesweb_fill_do_date()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
BEGIN
  IF NEW.do_number IS NULL OR btrim(NEW.do_number) = '' THEN
    NEW.do_date := NULL;
  ELSIF TG_OP = 'INSERT' OR NEW.do_number IS DISTINCT FROM OLD.do_number OR NEW.do_date IS NULL THEN
    SELECT COALESCE(d.delivery_date::date, (d.created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date)
      INTO NEW.do_date
      FROM public.shared_do_records d
     WHERE upper(replace(btrim(d.do_number), ' ', '')) = upper(replace(btrim(NEW.do_number), ' ', ''))
     ORDER BY d.created_at
     LIMIT 1;
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS salesweb_messages_do_date ON public.salesweb_messages;
CREATE TRIGGER salesweb_messages_do_date
  BEFORE INSERT OR UPDATE OF do_number ON public.salesweb_messages
  FOR EACH ROW EXECUTE FUNCTION public.salesweb_fill_do_date();

UPDATE public.salesweb_messages m
   SET do_date = COALESCE(d.delivery_date::date, (d.created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date)
  FROM public.shared_do_records d
 WHERE m.do_number IS NOT NULL
   AND m.do_date IS NULL
   AND upper(replace(btrim(d.do_number), ' ', '')) = upper(replace(btrim(m.do_number), ' ', ''));

DO $do$
DECLARE
  v_old_ref TEXT := $s$'MSG-' || lpad(nextval('public.salesweb_message_ref_seq')::TEXT, 5, '0') || '-' || public.salesweb_ref_suffix()$s$;
  v_new_ref TEXT := 'public.salesweb_case_ref()';
  v_old_ex  TEXT := $s$'EX-' || split_part(m.ref, '-', 2)$s$;
  v_new_ex  TEXT := $s$'EA-' || replace(substr(m.ref, 5), '-', '')$s$;
  v_old_chk TEXT := $s$upper(left(btrim(p_al), 3)) <> 'EX-'$s$;
  v_new_chk TEXT := $s$upper(left(btrim(p_al), 3)) NOT IN ('EX-', 'EA-')$s$;
  r RECORD;
  v_def TEXT;
BEGIN
  FOR r IN
    SELECT p.oid, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname IN ('salesweb_submit_case', 'salesweb_submit_message', 'salesweb_decide_order_issue', 'salesweb_ex_check')
  LOOP
    v_def := pg_get_functiondef(r.oid);
    IF position(v_old_ref IN v_def) > 0 THEN
      EXECUTE replace(v_def, v_old_ref, v_new_ref);
    ELSIF position(v_old_ex IN v_def) > 0 THEN
      EXECUTE replace(v_def, v_old_ex, v_new_ex);
    ELSIF position(v_old_chk IN v_def) > 0 THEN
      EXECUTE replace(v_def, v_old_chk, v_new_chk);
    END IF;
  END LOOP;
END
$do$;

DROP TRIGGER IF EXISTS salesweb_ex_on_al ON public.shared_al_orders;
CREATE TRIGGER salesweb_ex_on_al
  AFTER UPDATE OF balance_quantity ON public.shared_al_orders
  FOR EACH ROW WHEN (upper(left(COALESCE(NEW.al_number, ''), 3)) IN ('EX-', 'EA-'))
  EXECUTE FUNCTION public.salesweb_ex_on_al();

CREATE OR REPLACE FUNCTION public.salesweb_claim_message(p_ref TEXT, p_phone TEXT DEFAULT NULL)
RETURNS TABLE(result TEXT, message_ref TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_uid    uuid := auth.uid();
  v_in     text := upper(replace(btrim(COALESCE(p_ref, '')), ' ', ''));
  v_num    text;
  v_sfx    text;
  v_ref    text;
  v_given  text := translate(COALESCE(p_phone, ''), translate(COALESCE(p_phone, ''), '0123456789', ''), '');
  v_held   text;
  v_fails  int;
  v_found  boolean;
  v_row    public.salesweb_messages%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Please sign in first.';
  END IF;

  SELECT count(*) INTO v_fails
    FROM public.salesweb_message_claim_attempts a
   WHERE a.user_id = v_uid AND NOT a.ok AND a.at > now() - interval '1 hour';
  IF v_fails >= 5 THEN
    RAISE EXCEPTION 'Too many attempts. Please try again in an hour, or WhatsApp us.';
  END IF;

  IF left(v_in, 3) = 'MSG' THEN v_in := substr(v_in, 4); END IF;
  v_in := ltrim(v_in, '-');
  IF length(v_given) < 9 THEN
    RAISE EXCEPTION 'Please enter the phone number you gave when you sent the message.';
  END IF;

  IF v_in <> '' AND translate(left(v_in, 1), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '') = '' THEN
    v_ref := 'MSG-' || replace(v_in, '-', '');
    IF length(v_ref) < 8 OR length(v_ref) > 20 THEN
      RAISE EXCEPTION 'Please enter the reference number, e.g. MSG-BDJ068.';
    END IF;
  ELSE
    v_num := split_part(v_in, '-', 1);
    v_sfx := split_part(v_in, '-', 2);
    IF v_num = '' OR translate(v_num, '0123456789', '') <> '' OR length(v_num) > 9 THEN
      RAISE EXCEPTION 'Please enter the reference number, e.g. MSG-BDJ068.';
    END IF;
    v_ref := 'MSG-' || lpad((v_num::bigint)::text, 5, '0') || CASE WHEN v_sfx <> '' THEN '-' || v_sfx ELSE '' END;
  END IF;

  SELECT * INTO v_row FROM public.salesweb_messages m WHERE m.ref = v_ref;
  v_found := FOUND;
  IF v_found THEN
    v_held := translate(COALESCE(v_row.phone, ''), translate(COALESCE(v_row.phone, ''), '0123456789', ''), '');
  END IF;

  IF NOT v_found OR length(v_held) < 9 OR right(v_held, 9) <> right(v_given, 9) THEN
    INSERT INTO public.salesweb_message_claim_attempts (user_id, ref, ok) VALUES (v_uid, v_ref, false);
    RAISE EXCEPTION 'That reference and phone number do not match a message. Please check both and try again.';
  END IF;

  IF v_row.user_id = v_uid THEN
    RETURN QUERY SELECT 'already_yours'::text, v_ref::text;
    RETURN;
  END IF;
  IF v_row.user_id IS NOT NULL THEN
    RAISE EXCEPTION 'This message is already linked to another account. Please contact us on WhatsApp.';
  END IF;

  INSERT INTO public.salesweb_message_claim_attempts (user_id, ref, ok) VALUES (v_uid, v_ref, true);
  UPDATE public.salesweb_messages SET user_id = v_uid WHERE salesweb_messages.id = v_row.id;
  INSERT INTO public.salesweb_message_events (message_id, kind, body, actor_id, actor_name)
  VALUES (v_row.id, 'linked', 'Customer added this case to their account', v_uid,
          COALESCE(public.salesweb_actor_name(v_uid), 'Customer'));

  RETURN QUERY SELECT 'linked'::text, v_ref::text;
END
$fn$;

GRANT EXECUTE ON FUNCTION public.salesweb_claim_message(TEXT, TEXT) TO authenticated;

DROP FUNCTION IF EXISTS public.salesweb_my_messages();
CREATE FUNCTION public.salesweb_my_messages()
RETURNS TABLE(ref TEXT, subject TEXT, kind TEXT, message TEXT, order_number TEXT, has_photo BOOLEAN,
              status TEXT, assigned_name TEXT, assigned_phone TEXT,
              created_at TIMESTAMPTZ, resolved_at TIMESTAMPTZ,
              issue_decision TEXT, ex_al_number TEXT, issue_qty INTEGER, reject_reason TEXT,
              booking_date DATE, booking_start TEXT, booking_status TEXT, collected_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  SELECT m.ref::TEXT, m.subject::TEXT, m.kind::TEXT, m.message::TEXT, m.order_number::TEXT,
         (m.photo_path IS NOT NULL)::BOOLEAN, m.status::TEXT,
         m.assigned_name::TEXT, m.assigned_phone::TEXT,
         m.created_at::TIMESTAMPTZ, m.resolved_at::TIMESTAMPTZ,
         m.issue_decision::TEXT, m.ex_al_number::TEXT, m.issue_qty::INTEGER,
         CASE WHEN m.issue_decision = 'rejected' THEN (
           SELECT substr(e.body, length('Order issue REJECTED. ') + 1)
             FROM public.salesweb_message_events e
            WHERE e.message_id = m.id AND left(e.body, length('Order issue REJECTED. ')) = 'Order issue REJECTED. '
            ORDER BY e.created_at DESC LIMIT 1) END::TEXT,
         b.booking_date::DATE, b.start_time::TEXT, b.status::TEXT,
         m.collected_at::TIMESTAMPTZ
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

NOTIFY pgrst, 'reload schema';

SELECT 'new case numbers' AS line,
       CASE WHEN position('salesweb_case_ref()' IN pg_get_functiondef('public.salesweb_submit_case'::regproc)) > 0
             AND position('salesweb_case_ref()' IN pg_get_functiondef('public.salesweb_submit_message'::regproc)) > 0
            THEN 'OK' ELSE 'NOT CHANGED' END AS answer
UNION ALL
SELECT 'approve makes an EA AL',
       CASE WHEN position($s$'EA-'$s$ IN pg_get_functiondef('public.salesweb_decide_order_issue'::regproc)) > 0 THEN 'OK' ELSE 'NOT CHANGED' END
UNION ALL
SELECT 'an EA AL solves its case',
       CASE WHEN position($s$'EA-'$s$ IN pg_get_functiondef('public.salesweb_ex_check'::regproc)) > 0 THEN 'OK' ELSE 'NOT CHANGED' END
UNION ALL
SELECT 'cases carrying a DO date',
       (SELECT count(*) FILTER (WHERE do_date IS NOT NULL) || ' of ' || count(*) FROM public.salesweb_messages WHERE do_number IS NOT NULL)
UNION ALL
SELECT 'sample case number (not used)',
       'MSG-' || 'ABC' || lpad((COALESCE((SELECT last_value FROM public.salesweb_case_seq WHERE is_called), 0) + 1)::TEXT, 3, '0');
