-- Goods Delivery Acknowledgment (GDA): seedlings a DO was short of, supplied later.
--
-- A GDA is made on Customer Order Monitoring, tab GDA. Its number is GDA-
-- plus the original DO number, for example GDA-DO-47935901, and one DO can
-- have only ONE GDA.
--
-- It is a RECORD and nothing else:
--   it takes NOTHING off stock, it is on no report and no batch record,
--   it names no loading gang and is on no payroll, and the DO and the AL
--   balance are not touched.
--
-- What it keeps is only what nothing else holds. The customer, the AL, the
-- plots, the breeds and the batches are read off the DO and the AL when the
-- GDA is shown, never copied here. Each line is the DO line number ticked
-- and the quantity keyed against it.
--
-- The flow:
--   1. the office creates it (status open)
--   2. the customer may book a collection for it: the bookable quantity of
--      the AL is the AL balance plus every open GDA of that AL
--   3. on the FC Portal the seals are scanned and the GDA is signed with a
--      car plate photo and the customer signature (gda_sign). It is then
--      signed and nothing else happens.
--   4. the seals scanned for it read as used on the GDA number in Seal Manage
--
-- This file:
--   1. makes the table shared_gda, read and written by office staff
--   2. gda_sign, the one way the FC Portal signs a GDA
--   3. a trigger that files the scanned seals under the GDA number
--   4. lets the seal cap of an order take the GDA seals on top of its consent
--   5. adds the open GDA quantity to al_booking_availability, which every
--      booking screen and the booking quota trigger read
--
-- Safe to run twice.
--
-- A good result: one row reading table YES, one GDA per DO YES, sign YES,
-- seal trigger YES, booking reads GDA YES, gate _mjm_ops_staff, and the
-- number of GDAs made so far (nought on the first run).

CREATE TABLE IF NOT EXISTS public.shared_gda (
  id             BIGSERIAL PRIMARY KEY,
  gda_number     TEXT NOT NULL,
  do_number      TEXT NOT NULL,
  al_number      TEXT,
  lines          JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_qty      INTEGER NOT NULL DEFAULT 0 CHECK (total_qty > 0),
  remark         TEXT,
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'signed')),
  seal_ranges    JSONB,
  seal_qty       INTEGER,
  car_photo_url  TEXT,
  signature_url  TEXT,
  signed_at      TIMESTAMPTZ,
  signed_by      TEXT,
  created_by     TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS shared_gda_one_per_do
  ON public.shared_gda (upper(btrim(do_number)));
CREATE UNIQUE INDEX IF NOT EXISTS shared_gda_number
  ON public.shared_gda (upper(btrim(gda_number)));
CREATE INDEX IF NOT EXISTS shared_gda_al ON public.shared_gda (al_number);

ALTER TABLE public.shared_gda ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS shared_gda_staff ON public.shared_gda;
CREATE POLICY shared_gda_staff ON public.shared_gda
  FOR ALL TO authenticated
  USING ((SELECT public._mjm_ops_staff()))
  WITH CHECK ((SELECT public._mjm_ops_staff()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shared_gda TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.shared_gda_id_seq TO authenticated;

-- A signed GDA is the customer signature over what went out: it is not
-- changed and not deleted afterwards, from any screen.
CREATE OR REPLACE FUNCTION public.shared_gda_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'signed' THEN
      RAISE EXCEPTION 'GDA_SIGNED: % is signed by the customer and cannot be deleted', OLD.gda_number;
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.status = 'signed' AND current_setting('mjm.gda_signing', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'GDA_SIGNED: % is signed by the customer and cannot be changed', OLD.gda_number;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS shared_gda_guard ON public.shared_gda;
CREATE TRIGGER shared_gda_guard BEFORE UPDATE OR DELETE ON public.shared_gda
  FOR EACH ROW EXECUTE FUNCTION public.shared_gda_guard();

-- The seals scanned for a GDA are filed under its number, the way
-- seal_sync_do files the seals of a DO.
CREATE OR REPLACE FUNCTION public.seal_sync_gda()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE el JSONB; n1 BIGINT; n2 BIGINT;
BEGIN
  IF NEW.seal_ranges IS NULL OR jsonb_typeof(NEW.seal_ranges) <> 'array' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE public.fcportal_scan_records SET do_number = NULL
     WHERE do_number = OLD.gda_number AND al_number IS NOT DISTINCT FROM NEW.al_number;
  END IF;
  FOR el IN SELECT * FROM jsonb_array_elements(NEW.seal_ranges) LOOP
    n1 := public.seal_no(el ->> 'start');
    n2 := public.seal_no(COALESCE(NULLIF(el ->> 'end', ''), el ->> 'start'));
    CONTINUE WHEN n1 IS NULL OR n2 IS NULL;
    UPDATE public.fcportal_scan_records
       SET do_number = NEW.gda_number
     WHERE al_number = NEW.al_number
       AND seal_no BETWEEN LEAST(n1, n2) AND GREATEST(n1, n2)
       AND (do_number IS NULL OR do_number = NEW.gda_number);
  END LOOP;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS seal_sync_gda ON public.shared_gda;
CREATE TRIGGER seal_sync_gda AFTER INSERT OR UPDATE OF seal_ranges ON public.shared_gda
  FOR EACH ROW EXECUTE FUNCTION public.seal_sync_gda();

-- The one way the FC Portal signs a GDA. Only an open GDA, only staff.
CREATE OR REPLACE FUNCTION public.gda_sign(p_gda TEXT, p_seal_ranges JSONB, p_car_photo TEXT, p_signature TEXT, p_signed_by TEXT)
RETURNS public.shared_gda LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.shared_gda; v_qty INTEGER := 0; el JSONB;
BEGIN
  IF NOT COALESCE(public._mjm_ops_staff(), false) THEN
    RAISE EXCEPTION 'Staff only';
  END IF;
  SELECT * INTO g FROM public.shared_gda WHERE upper(btrim(gda_number)) = upper(btrim(p_gda)) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GDA_NOT_FOUND: %', p_gda; END IF;
  IF g.status = 'signed' THEN RAISE EXCEPTION 'GDA_SIGNED: % is already signed', g.gda_number; END IF;
  IF COALESCE(p_car_photo, '') = '' OR COALESCE(p_signature, '') = '' THEN
    RAISE EXCEPTION 'GDA_INCOMPLETE: a car plate photo and the customer signature are both needed';
  END IF;
  IF p_seal_ranges IS NOT NULL AND jsonb_typeof(p_seal_ranges) = 'array' THEN
    FOR el IN SELECT * FROM jsonb_array_elements(p_seal_ranges) LOOP
      v_qty := v_qty + COALESCE((el ->> 'qty')::INTEGER, 0);
    END LOOP;
  END IF;
  PERFORM set_config('mjm.gda_signing', 'on', true);
  UPDATE public.shared_gda
     SET status = 'signed', seal_ranges = p_seal_ranges, seal_qty = v_qty,
         car_photo_url = p_car_photo, signature_url = p_signature,
         signed_at = NOW(), signed_by = COALESCE(NULLIF(p_signed_by, ''), auth.jwt() ->> 'email')
   WHERE id = g.id
   RETURNING * INTO g;
  PERFORM set_config('mjm.gda_signing', 'off', true);
  RETURN g;
END $$;
REVOKE ALL ON FUNCTION public.gda_sign(TEXT, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gda_sign(TEXT, JSONB, TEXT, TEXT, TEXT) TO authenticated;

-- The seal cap of an order: its consents, plus the seals of its GDAs.
CREATE OR REPLACE FUNCTION public.fcportal_scan_cap()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_al   TEXT;
  v_cap  BIGINT;
  v_have BIGINT;
BEGIN
  SELECT m.al_number INTO v_al FROM public.mobile_consent_records m WHERE m.id::text = NEW.consent_id::text;
  IF v_al IS NULL THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('fcportal_scan_cap:' || v_al));
  SELECT coalesce(sum(m.consent_qty), 0) INTO v_cap FROM public.mobile_consent_records m WHERE m.al_number = v_al;
  IF v_cap <= 0 THEN
    RETURN NEW;
  END IF;
  v_cap := v_cap + COALESCE((SELECT sum(g.total_qty) FROM public.shared_gda g WHERE g.al_number = v_al), 0);
  SELECT count(*) INTO v_have
    FROM public.fcportal_scan_records r
   WHERE r.consent_id::text IN (SELECT m.id::text FROM public.mobile_consent_records m WHERE m.al_number = v_al);
  IF v_have >= v_cap THEN
    RAISE EXCEPTION 'MJM_ORDER_FULL: order % already holds % of % seals', v_al, v_have, v_cap;
  END IF;
  RETURN NEW;
END $$;

-- What may be booked: the AL balance plus every open GDA of that AL, less
-- what is already booked. A booking is done once a DO, or a signed GDA, is
-- dated on its day.
CREATE OR REPLACE FUNCTION public.al_booking_availability(_al text, _exclude_booking uuid DEFAULT NULL::uuid)
RETURNS TABLE(al_number text, al_balance bigint, booked bigint, available bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH t AS (SELECT (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date AS d),
  a AS (
    SELECT o.al_number,
      (greatest(0, least(coalesce(o.balance_quantity,0),
        coalesce(o.quantity_ordered,0) - coalesce((SELECT sum(r.total_qty) FROM shared_do_records r WHERE r.al_number=o.al_number),0)))
       + coalesce((SELECT sum(g.total_qty) FROM shared_gda g WHERE g.al_number=o.al_number AND g.status='open'),0))::bigint AS bal
    FROM shared_al_orders o WHERE o.al_number=_al LIMIT 1),
  b AS (
    SELECT coalesce(sum(k.collection_qty),0)::bigint AS s
    FROM shared_collection_bookings k, t
    WHERE k.al_number=_al AND k.status IN ('pending','booked') AND k.booking_date>=t.d
      AND (_exclude_booking IS NULL OR k.id<>_exclude_booking)
      AND NOT EXISTS (SELECT 1 FROM shared_do_records r WHERE r.al_number=k.al_number AND r.delivery_date=k.booking_date)
      AND NOT EXISTS (SELECT 1 FROM shared_gda g WHERE g.al_number=k.al_number AND g.status='signed'
                        AND (g.signed_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date=k.booking_date))
  SELECT a.al_number, a.bal, b.s, greatest(0, a.bal-b.s) FROM a, b;
$$;

NOTIFY pgrst, 'reload schema';

SELECT
  CASE WHEN to_regclass('public.shared_gda') IS NOT NULL THEN 'YES' ELSE 'NO' END AS table_made,
  CASE WHEN to_regclass('public.shared_gda_one_per_do') IS NOT NULL THEN 'YES' ELSE 'NO' END AS one_gda_per_do,
  CASE WHEN to_regprocedure('public.gda_sign(text,jsonb,text,text,text)') IS NOT NULL THEN 'YES' ELSE 'NO' END AS sign,
  CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'seal_sync_gda') THEN 'YES' ELSE 'NO' END AS seal_trigger,
  CASE WHEN position('shared_gda' IN pg_get_functiondef('public.al_booking_availability(text,uuid)'::regprocedure)) > 0 THEN 'YES' ELSE 'NO' END AS booking_reads_gda,
  (SELECT CASE WHEN coalesce(pg_get_expr(p.polqual, p.polrelid), '') LIKE '%_mjm_ops_staff%' THEN '_mjm_ops_staff' ELSE 'OPEN' END
     FROM pg_policy p WHERE p.polrelid = 'public.shared_gda'::regclass AND p.polname = 'shared_gda_staff') AS gate,
  (SELECT count(*) FROM public.shared_gda) AS gdas_so_far;
