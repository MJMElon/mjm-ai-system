-- Seal Manage, Seal used: EDIT a used seal number, or DELETE it.
--
-- A used seal sits in four places: the customer consent (Admin Portal),
-- the FC scan log, the DO, and a settled-scan record where it went out
-- unscanned. seal_used_change() changes all of them in one go, so the
-- Admin Portal, the FC scanned page and Seal Manage read the same number.
--
-- DELETE: the seal comes off the consent (its qty drops by one per seal,
-- the same as a Return), off the scan log, off the DO and off any settled
-- record. The number is then free and can be keyed in again.
-- EDIT: old start to old end becomes new start onward, the same count.
-- A new number already on any consent, any scan or any settled record is
-- refused, naming who has it.
-- Every change is written to seal_consent_changes, kind delete or edit.
--
-- Safe to run twice. A good result is three lines reading OK.

ALTER TABLE public.seal_consent_changes DROP CONSTRAINT IF EXISTS seal_consent_changes_kind_check;
ALTER TABLE public.seal_consent_changes
  ADD CONSTRAINT seal_consent_changes_kind_check CHECK (kind IN ('return', 'edit', 'delete'));

CREATE OR REPLACE FUNCTION public.seal_used_change(p_al text, p_from text, p_to text, p_new_from text DEFAULT NULL, p_reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_kind   TEXT := CASE WHEN NULLIF(btrim(COALESCE(p_new_from, '')), '') IS NULL THEN 'delete' ELSE 'edit' END;
  n1 BIGINT; n2 BIGINT; nn BIGINT; t BIGINT;
  v_old    BIGINT[];
  v_new    BIGINT[];
  v_bad    BIGINT[];
  v_who    TEXT;
  v_other  TEXT;
  c        RECORD;
  z        RECORD;
  d        RECORD;
  el       JSONB;
  v_have   BIGINT[];
  v_mine   BIGINT[];
  v_after  BIGINT[];
  v_nums   BIGINT[];
  v_out    JSONB;
  pc       JSONB;
  v_found  BIGINT[] := ARRAY[]::BIGINT[];
BEGIN
  IF NOT public.seal_is_staff() THEN RAISE EXCEPTION 'Staff only' USING ERRCODE = '42501'; END IF;
  IF length(public.seal_digits(p_from)) <> 6 OR length(public.seal_digits(COALESCE(NULLIF(p_to, ''), p_from))) <> 6
     OR (v_kind = 'edit' AND length(public.seal_digits(p_new_from)) <> 6) THEN
    RAISE EXCEPTION 'A seal number must be exactly 6 digits.';
  END IF;
  n1 := public.seal_no(p_from);
  n2 := public.seal_no(COALESCE(NULLIF(p_to, ''), p_from));
  IF n2 < n1 THEN t := n1; n1 := n2; n2 := t; END IF;
  IF n2 - n1 >= 5000 THEN RAISE EXCEPTION 'Change at most 5000 seals at a time.'; END IF;
  SELECT array_agg(g ORDER BY g) INTO v_old FROM generate_series(n1, n2) g;

  -- Every seal must be used on this order: scanned, or settled as delivered.
  SELECT array_agg(o ORDER BY o) INTO v_bad FROM unnest(v_old) o
   WHERE NOT EXISTS (SELECT 1 FROM public.fcportal_scan_records s WHERE s.al_number = p_al AND s.seal_no = o)
     AND NOT EXISTS (SELECT 1 FROM public.seal_settled_scans x WHERE x.al_number = p_al AND o BETWEEN x.start_no AND x.end_no);
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'Not used on % : %', p_al, public.seal_numbers_text(v_bad);
  END IF;

  IF v_kind = 'edit' THEN
    nn := public.seal_no(p_new_from);
    SELECT array_agg(nn + (o - n1) ORDER BY o) INTO v_new FROM unnest(v_old) o;
    SELECT COALESCE(a.customer_name, '?') || ' (' || COALESCE(a.al_number, '?') || '), seal ' || public.seal_code(u.n, 6)
      INTO v_other
      FROM unnest(v_new) u(n) JOIN public.seal_allocations a ON u.n BETWEEN a.start_no AND a.end_no
     ORDER BY u.n LIMIT 1;
    IF v_other IS NOT NULL THEN RAISE EXCEPTION 'Already given to %', v_other; END IF;
    SELECT COALESCE(s.al_number, '?') || ', seal ' || public.seal_code(u.n, 6) INTO v_other
      FROM unnest(v_new) u(n) JOIN public.fcportal_scan_records s ON s.seal_no = u.n
     ORDER BY u.n LIMIT 1;
    IF v_other IS NOT NULL THEN RAISE EXCEPTION 'Already scanned on %', v_other; END IF;
    SELECT COALESCE(x.al_number, '?') || ', seal ' || public.seal_code(u.n, 6) INTO v_other
      FROM unnest(v_new) u(n) JOIN public.seal_settled_scans x ON u.n BETWEEN x.start_no AND x.end_no
     ORDER BY u.n LIMIT 1;
    IF v_other IS NOT NULL THEN RAISE EXCEPTION 'Already settled on %', v_other; END IF;
  END IF;

  SELECT COALESCE(NULLIF(btrim(full_name), ''), email) INTO v_who FROM public.shared_profiles WHERE id = auth.uid();

  -- 1. The consent(s) of this order holding the seals.
  FOR c IN SELECT * FROM public.mobile_consent_records WHERE al_number = p_al ORDER BY created_at FOR UPDATE LOOP
    SELECT COALESCE(array_agg(n ORDER BY n), ARRAY[]::BIGINT[]) INTO v_have FROM public.seal_ranges_numbers(c.seal_ranges);
    SELECT COALESCE(array_agg(o ORDER BY o), ARRAY[]::BIGINT[]) INTO v_mine FROM unnest(v_old) o WHERE o = ANY (v_have);
    CONTINUE WHEN cardinality(v_mine) = 0;
    v_found := v_found || v_mine;
    SELECT COALESCE(array_agg(n ORDER BY n), ARRAY[]::BIGINT[]) INTO v_after FROM (
      SELECT h AS n FROM unnest(v_have) h WHERE NOT h = ANY (v_mine)
      UNION ALL
      SELECT v_new[array_position(v_old, m)] FROM unnest(v_mine) m WHERE v_kind = 'edit') q;
    UPDATE public.mobile_consent_records
       SET seal_ranges = public.seal_numbers_ranges(v_after),
           consent_qty = CASE WHEN v_kind = 'delete' THEN GREATEST(COALESCE(consent_qty, 0) - cardinality(v_mine), 0) ELSE consent_qty END
     WHERE id = c.id;
    INSERT INTO public.seal_consent_changes
      (consent_id, al_number, customer_name, kind, ranges, qty, before_ranges, after_ranges, qty_before, qty_after, reason, by_id, by_name)
    VALUES
      (c.id, c.al_number, c.customer_name, v_kind, public.seal_numbers_ranges(v_mine), cardinality(v_mine),
       c.seal_ranges, public.seal_numbers_ranges(v_after), c.consent_qty,
       CASE WHEN v_kind = 'delete' THEN GREATEST(COALESCE(c.consent_qty, 0) - cardinality(v_mine), 0) ELSE c.consent_qty END,
       NULLIF(btrim(COALESCE(p_reason, '')), ''), auth.uid(), v_who);
  END LOOP;
  SELECT array_agg(o ORDER BY o) INTO v_bad FROM unnest(v_old) o WHERE NOT o = ANY (v_found);
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'Not on any consent of % : %', p_al, public.seal_numbers_text(v_bad);
  END IF;

  -- 2. The FC scan log.
  IF v_kind = 'delete' THEN
    DELETE FROM public.fcportal_scan_records WHERE al_number = p_al AND seal_no = ANY (v_old);
  ELSE
    UPDATE public.fcportal_scan_records s
       SET barcode = public.seal_code(v_new[array_position(v_old, s.seal_no)], 6)
     WHERE s.al_number = p_al AND s.seal_no = ANY (v_old);
  END IF;

  -- 3. Settled records (seals that went out unscanned).
  FOR z IN SELECT * FROM public.seal_settled_scans x
            WHERE x.al_number = p_al AND x.start_no <= n2 AND x.end_no >= n1 LOOP
    SELECT COALESCE(array_agg(n ORDER BY n), ARRAY[]::BIGINT[]) INTO v_nums FROM (
      SELECT g AS n FROM generate_series(z.start_no, z.end_no) g WHERE NOT g = ANY (v_old)
      UNION ALL
      SELECT v_new[array_position(v_old, g)] FROM generate_series(z.start_no, z.end_no) g
       WHERE v_kind = 'edit' AND g = ANY (v_old)) q;
    DELETE FROM public.seal_settled_scans WHERE id = z.id;
    FOR pc IN SELECT * FROM jsonb_array_elements(public.seal_numbers_ranges(v_nums)) LOOP
      INSERT INTO public.seal_settled_scans
        (al_number, customer_name, start_code, end_code, start_no, end_no, qty, outcome, do_number, remark, problem_id, settled_by, settled_by_id, created_at)
      VALUES
        (z.al_number, z.customer_name, pc ->> 'start', pc ->> 'end', public.seal_no(pc ->> 'start'), public.seal_no(pc ->> 'end'),
         public.seal_no(pc ->> 'end') - public.seal_no(pc ->> 'start') + 1, z.outcome, z.do_number, z.remark, z.problem_id,
         z.settled_by, z.settled_by_id, z.created_at);
    END LOOP;
  END LOOP;

  -- 4. The DO(s) naming the seals.
  FOR d IN SELECT * FROM public.shared_do_records
            WHERE al_number = p_al AND jsonb_typeof(seal_ranges) = 'array' FOR UPDATE LOOP
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM public.seal_ranges_numbers(d.seal_ranges) r WHERE r.n = ANY (v_old));
    v_out := '[]'::jsonb;
    FOR el IN SELECT * FROM jsonb_array_elements(d.seal_ranges) LOOP
      SELECT COALESCE(array_agg(n ORDER BY n), ARRAY[]::BIGINT[]) INTO v_nums FROM (
        SELECT r.n FROM public.seal_ranges_numbers(jsonb_build_array(el)) r WHERE NOT r.n = ANY (v_old)
        UNION ALL
        SELECT v_new[array_position(v_old, r.n)] FROM public.seal_ranges_numbers(jsonb_build_array(el)) r
         WHERE v_kind = 'edit' AND r.n = ANY (v_old)) q;
      FOR pc IN SELECT * FROM jsonb_array_elements(public.seal_numbers_ranges(v_nums)) LOOP
        v_out := v_out || jsonb_build_array(
          (el - 'start' - 'end' - 'qty') || jsonb_build_object('start', pc ->> 'start', 'end', pc ->> 'end')
          || CASE WHEN el ? 'qty' THEN jsonb_build_object('qty', public.seal_no(pc ->> 'end') - public.seal_no(pc ->> 'start') + 1) ELSE '{}'::jsonb END);
      END LOOP;
    END LOOP;
    UPDATE public.shared_do_records SET seal_ranges = v_out WHERE id = d.id;
  END LOOP;

  RETURN jsonb_build_object('kind', v_kind, 'seals', cardinality(v_old));
END $fn$;

REVOKE ALL ON FUNCTION public.seal_used_change(text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seal_used_change(text, text, text, text, text) TO authenticated;
NOTIFY pgrst, 'reload schema';

SELECT 'seal_used_change installed' AS check_name,
       CASE WHEN to_regprocedure('public.seal_used_change(text,text,text,text,text)') IS NOT NULL THEN 'OK' ELSE 'MISSING' END AS result
UNION ALL
SELECT 'delete allowed in the change log',
       CASE WHEN EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'seal_consent_changes_kind_check'
                          AND pg_get_constraintdef(oid) LIKE '%delete%') THEN 'OK' ELSE 'MISSING' END
UNION ALL
SELECT 'not open to anon',
       CASE WHEN has_function_privilege('anon', 'public.seal_used_change(text,text,text,text,text)', 'EXECUTE') THEN 'OPEN' ELSE 'OK' END;
