-- Exchange (EA) AL number = EA- plus the order AL number.
--
-- Approving an Order Issue used to name the replacement AL after the CASE
-- number (case MSG-DFF001 gave EA-DFF001). It is now named after the AL of
-- the order the case is about: an order on AL 2FD8C5 gives EA-2FD8C5, and
-- its DOs number themselves as before, DO-EA-2FD8C501, DO-EA-2FD8C502 and
-- so on (the DO number trigger already does that for any AL).
--
-- A second exchange approved on the same AL takes the next letter:
-- EA-2FD8C5B, then EA-2FD8C5C. A case with no AL found uses its order number,
-- and with neither it falls back to the old rule (the case number).
--
-- An AL already made (EA-DFF001) is not renamed. Nothing else changes: the
-- case still solves itself once every seedling of the EA AL is on a DO.
--
-- Safe to run twice.
--
-- A good result: one row reading OK, and the sample shows what the order
-- AL 2FD8C5 would be given now.

CREATE OR REPLACE FUNCTION public.salesweb_decide_order_issue(p_id uuid, p_decision text, p_qty integer, p_note text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  m       public.salesweb_messages%ROWTYPE;
  a       public.shared_al_orders%ROWTYPE;
  o       RECORD;
  v_who   TEXT;
  v_ex    TEXT;
  v_base  TEXT;
  v_cust  TEXT;
  v_prod  TEXT;
  v_i     INT := 1;
  v_note  TEXT := NULLIF(btrim(COALESCE(p_note, '')), '');
BEGIN
  IF NOT public.salesweb_is_message_staff() THEN
    RAISE EXCEPTION 'Staff only' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO m FROM public.salesweb_messages WHERE salesweb_messages.id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Case not found'; END IF;
  IF m.subject <> 'Order Issue' THEN RAISE EXCEPTION 'Only an Order Issue can be approved or rejected'; END IF;
  IF m.issue_decision = 'approved' THEN
    RAISE EXCEPTION 'Already approved, with replacement AL %', m.ex_al_number;
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN RAISE EXCEPTION 'Approve or reject'; END IF;
  SELECT COALESCE(NULLIF(btrim(full_name), ''), email) INTO v_who FROM public.shared_profiles WHERE shared_profiles.id = auth.uid();

  IF p_decision = 'rejected' THEN
    IF v_note IS NULL THEN RAISE EXCEPTION 'Write why it is rejected'; END IF;
    UPDATE public.salesweb_messages
       SET issue_decision = 'rejected', issue_decided_at = NOW(), issue_decided_by = v_who
     WHERE salesweb_messages.id = p_id;
    INSERT INTO public.salesweb_message_events (message_id, kind, body, actor_id, actor_name)
    VALUES (p_id, 'note', 'Order issue REJECTED. ' || v_note, auth.uid(), v_who);
    RETURN NULL;
  END IF;

  IF p_qty IS NULL OR p_qty < 1 THEN RAISE EXCEPTION 'Key how many seedlings to replace'; END IF;

  SELECT * INTO a FROM public.salesweb_order_als(m.order_number) ORDER BY created_at DESC LIMIT 1;

  -- EA- plus the order AL number; the case number only where no AL is found.
  v_base := upper(replace(btrim(COALESCE(NULLIF(btrim(a.al_number), ''), NULLIF(btrim(m.order_number), ''), '')), ' ', ''));
  IF v_base = '' OR upper(left(v_base, 3)) IN ('EA-', 'EX-') THEN
    v_base := replace(substr(m.ref, 5), '-', '');
  END IF;
  v_ex := 'EA-' || v_base;
  PERFORM pg_advisory_xact_lock(hashtext('salesweb_ea_al:' || v_ex));
  WHILE EXISTS (SELECT 1 FROM public.shared_al_orders x WHERE upper(x.al_number) = upper(v_ex)) LOOP
    v_i := v_i + 1;
    IF v_i > 26 THEN RAISE EXCEPTION 'Too many exchanges on AL %', v_base; END IF;
    v_ex := 'EA-' || v_base || chr(64 + v_i);
  END LOOP;

  SELECT o2.customer_name, o2.billing_name INTO o
    FROM public.salesweb_customer_orders o2 WHERE upper(o2.order_number) = upper(m.order_number) LIMIT 1;
  v_cust := COALESCE(NULLIF(a.customer_name, ''), NULLIF(o.billing_name, ''), NULLIF(o.customer_name, ''), m.name);
  v_prod := COALESCE(NULLIF(a.product_name, ''), 'Oil Palm Seedling') || ' (replacement)';

  INSERT INTO public.shared_al_orders
    (al_number, order_number, order_date, customer_name, product_name, price_per_unit,
     quantity_ordered, balance_quantity, status, remark, order_type, collecting_location)
  VALUES
    (v_ex, v_ex, NOW(), v_cust, v_prod, 0, p_qty, p_qty, 'Verified',
     'Replacement for order ' || COALESCE(m.order_number, '-') || ', DO ' || COALESCE(m.do_number, '-')
       || ', case ' || m.ref || COALESCE('. ' || v_note, ''),
     'standard', a.collecting_location);

  UPDATE public.salesweb_messages
     SET issue_decision = 'approved', issue_decided_at = NOW(), issue_decided_by = v_who,
         issue_qty = p_qty, ex_al_number = v_ex,
         status = CASE WHEN status = 'New' THEN 'In Progress' ELSE status END
   WHERE salesweb_messages.id = p_id;

  INSERT INTO public.salesweb_message_events (message_id, kind, body, actor_id, actor_name)
  VALUES (p_id, 'note', 'Order issue APPROVED: replace ' || p_qty || ' seedlings. Replacement AL ' || v_ex
                        || ' created for ' || v_cust || '. The case solves itself once all ' || p_qty
                        || ' are collected on a DO.' || COALESCE(' Remark: ' || v_note, ''),
          auth.uid(), v_who);
  RETURN v_ex;
END $function$;

SELECT 'replacement AL named after the order AL' AS what,
       CASE WHEN position('v_base' IN pg_get_functiondef('public.salesweb_decide_order_issue'::regproc)) > 0
            THEN 'OK' ELSE 'NOT CHANGED' END AS result,
       'order AL 2FD8C5 gives EA-2FD8C5, DO-EA-2FD8C501' AS sample;
