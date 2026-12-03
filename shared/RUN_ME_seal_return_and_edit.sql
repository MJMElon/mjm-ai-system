-- SEALS ON A CONSENT CAN BE RETURNED, AND CORRECTED FROM THE OFFICE
--
-- 1. seal_consent_changes: one row for every return and every correction,
--    with the seals before and after, the seedlings before and after, who
--    and why. Nobody writes it but the function below.
-- 2. seal_consent_change(consent, kind, ranges, reason) is the ONE writer:
--    return  -- the ranges handed back. They leave the consent, the consent
--               qty drops by the same number, and the seals are back in the
--               MJM Nursery cabinet, free for this order or another one.
--    edit    -- the full corrected list of seals on the consent. The total
--               must equal the consent qty.
--    Both refuse a seal that is already scanned or settled on a DO (it has
--    gone out), and a seal that belongs to another consent.
--
-- Safe to run twice. A good result is four lines, each reading OK.

CREATE TABLE IF NOT EXISTS public.seal_consent_changes (
  id            BIGSERIAL PRIMARY KEY,
  consent_id    UUID NOT NULL,
  al_number     TEXT,
  customer_name TEXT,
  kind          TEXT NOT NULL CHECK (kind IN ('return', 'edit')),
  ranges        JSONB,
  qty           INTEGER,
  before_ranges JSONB,
  after_ranges  JSONB,
  qty_before    INTEGER,
  qty_after     INTEGER,
  reason        TEXT,
  by_id         UUID,
  by_name       TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS seal_consent_changes_consent ON public.seal_consent_changes (consent_id);
ALTER TABLE public.seal_consent_changes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS seal_consent_changes_read ON public.seal_consent_changes;
CREATE POLICY seal_consent_changes_read ON public.seal_consent_changes
  FOR SELECT TO authenticated USING (public.seal_is_staff());
GRANT SELECT ON public.seal_consent_changes TO authenticated;

-- A list of ranges as one row per seal number.
CREATE OR REPLACE FUNCTION public.seal_ranges_numbers(p JSONB)
RETURNS TABLE (n BIGINT)
LANGUAGE sql IMMUTABLE
AS $$
  SELECT DISTINCT gs.n
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p) = 'array' THEN p ELSE '[]'::jsonb END) el,
         LATERAL (SELECT public.seal_no(el ->> 'start') AS a,
                         public.seal_no(COALESCE(NULLIF(el ->> 'end', ''), el ->> 'start')) AS b) x,
         LATERAL generate_series(LEAST(x.a, x.b), GREATEST(x.a, x.b)) AS gs(n)
   WHERE x.a IS NOT NULL AND x.b IS NOT NULL
$$;

-- Seal numbers back into ranges, running ones joined, six digits.
CREATE OR REPLACE FUNCTION public.seal_numbers_ranges(p BIGINT[])
RETURNS JSONB
LANGUAGE sql IMMUTABLE
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('start', public.seal_code(s, 6), 'end', public.seal_code(e, 6)) ORDER BY s), '[]'::jsonb)
    FROM (SELECT min(n) AS s, max(n) AS e
            FROM (SELECT n, n - row_number() OVER (ORDER BY n) AS g FROM unnest(p) AS u(n)) t
           GROUP BY g) r
$$;

-- The same, as text for a message: 000015 - 000020, 000031
CREATE OR REPLACE FUNCTION public.seal_numbers_text(p BIGINT[])
RETURNS TEXT
LANGUAGE sql IMMUTABLE
AS $$
  SELECT string_agg(CASE WHEN el ->> 'start' = el ->> 'end' THEN el ->> 'start'
                         ELSE (el ->> 'start') || ' - ' || (el ->> 'end') END, ', ')
    FROM jsonb_array_elements(public.seal_numbers_ranges(p)) el
$$;

CREATE OR REPLACE FUNCTION public.seal_consent_change(p_id UUID, p_kind TEXT, p_ranges JSONB, p_reason TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  c        public.mobile_consent_records%ROWTYPE;
  v_have   BIGINT[];
  v_given  BIGINT[];
  v_used   BIGINT[];
  v_new    BIGINT[];
  v_bad    BIGINT[];
  v_qty    INTEGER;
  v_after  JSONB;
  v_who    TEXT;
  v_other  TEXT;
BEGIN
  IF NOT public.seal_is_staff() THEN RAISE EXCEPTION 'Staff only' USING ERRCODE = '42501'; END IF;
  IF p_kind NOT IN ('return', 'edit') THEN RAISE EXCEPTION 'Unknown change %', p_kind; END IF;
  SELECT * INTO c FROM public.mobile_consent_records WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This consent could not be found.'; END IF;

  -- every keyed number must be six digits
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_ranges) = 'array' THEN p_ranges ELSE '[]'::jsonb END) el
              WHERE length(public.seal_digits(el ->> 'start')) <> 6
                 OR (COALESCE(el ->> 'end', '') <> '' AND length(public.seal_digits(el ->> 'end')) <> 6)) THEN
    RAISE EXCEPTION 'A seal number must be exactly 6 digits.';
  END IF;

  SELECT COALESCE(array_agg(n ORDER BY n), ARRAY[]::BIGINT[]) INTO v_have FROM public.seal_ranges_numbers(c.seal_ranges);
  SELECT COALESCE(array_agg(n ORDER BY n), ARRAY[]::BIGINT[]) INTO v_given FROM public.seal_ranges_numbers(p_ranges);
  IF cardinality(v_given) = 0 AND p_kind = 'return' THEN RAISE EXCEPTION 'Key the seals being returned.'; END IF;

  -- what has gone out already: scanned for this order, or settled on a DO.
  -- A scan is matched by the ORDER and the seal number, never by the
  -- consent id, because a phone often files a scan under another consent of
  -- the same order.
  SELECT COALESCE(array_agg(DISTINCT n), ARRAY[]::BIGINT[]) INTO v_used FROM (
    SELECT s.seal_no::BIGINT AS n FROM public.fcportal_scan_records s
     WHERE s.al_number = c.al_number AND s.seal_no IS NOT NULL AND s.seal_no::BIGINT = ANY (v_have)
    UNION
    SELECT gs.n FROM public.seal_settled_scans z, generate_series(z.start_no, z.end_no) gs(n)
     WHERE z.al_number = c.al_number AND gs.n = ANY (v_have)) u;

  IF p_kind = 'return' THEN
    SELECT array_agg(n) INTO v_bad FROM unnest(v_given) n WHERE NOT n = ANY (v_have);
    IF v_bad IS NOT NULL THEN
      RAISE EXCEPTION 'Not issued on this consent: %', public.seal_numbers_text(v_bad);
    END IF;
    SELECT array_agg(n) INTO v_bad FROM unnest(v_given) n WHERE n = ANY (v_used);
    IF v_bad IS NOT NULL THEN
      RAISE EXCEPTION 'Already scanned or on a DO, cannot be returned: %', public.seal_numbers_text(v_bad);
    END IF;
    SELECT COALESCE(array_agg(n ORDER BY n), ARRAY[]::BIGINT[]) INTO v_new FROM unnest(v_have) n WHERE NOT n = ANY (v_given);
    v_qty := GREATEST(COALESCE(c.consent_qty, 0) - cardinality(v_given), 0);
  ELSE
    v_new := v_given;
    v_qty := COALESCE(c.consent_qty, 0);
    IF cardinality(v_new) <> v_qty THEN
      RAISE EXCEPTION 'The seals come to % but the consent is for % seedlings. They must be equal.', cardinality(v_new), v_qty;
    END IF;
    SELECT array_agg(n) INTO v_bad FROM unnest(v_used) n WHERE n = ANY (v_have) AND NOT n = ANY (v_new);
    IF v_bad IS NOT NULL THEN
      RAISE EXCEPTION 'Already scanned or on a DO, must stay on this consent: %', public.seal_numbers_text(v_bad);
    END IF;
  END IF;

  -- a seal on another consent cannot be taken
  SELECT COALESCE(a.customer_name, '?') || ' (' || COALESCE(a.al_number, '?') || '), seal ' || public.seal_code(u.n, 6)
    INTO v_other
    FROM unnest(v_new) u(n)
    JOIN public.seal_allocations a ON u.n BETWEEN a.start_no AND a.end_no
   WHERE a.consent_id <> c.id::TEXT AND NOT u.n = ANY (v_have)
   ORDER BY u.n
   LIMIT 1;
  IF v_other IS NOT NULL THEN RAISE EXCEPTION 'Already given to %', v_other; END IF;

  v_after := public.seal_numbers_ranges(v_new);
  SELECT COALESCE(NULLIF(btrim(full_name), ''), email) INTO v_who FROM public.shared_profiles WHERE id = auth.uid();

  UPDATE public.mobile_consent_records SET seal_ranges = v_after, consent_qty = v_qty WHERE id = c.id;

  INSERT INTO public.seal_consent_changes
    (consent_id, al_number, customer_name, kind, ranges, qty, before_ranges, after_ranges,
     qty_before, qty_after, reason, by_id, by_name)
  VALUES
    (c.id, c.al_number, c.customer_name, p_kind,
     CASE WHEN p_kind = 'return' THEN public.seal_numbers_ranges(v_given) END,
     CASE WHEN p_kind = 'return' THEN cardinality(v_given) END,
     c.seal_ranges, v_after, c.consent_qty, v_qty, NULLIF(btrim(COALESCE(p_reason, '')), ''), auth.uid(), v_who);

  RETURN jsonb_build_object('ranges', v_after, 'qty', v_qty);
END $$;

REVOKE ALL ON FUNCTION public.seal_consent_change(UUID, TEXT, JSONB, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.seal_consent_change(UUID, TEXT, JSONB, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';

SELECT 'change log table' AS step,
       CASE WHEN to_regclass('public.seal_consent_changes') IS NOT NULL THEN 'OK' ELSE 'MISSING' END AS result
UNION ALL
SELECT 'change function',
       CASE WHEN to_regprocedure('public.seal_consent_change(uuid,text,jsonb,text)') IS NOT NULL THEN 'OK' ELSE 'MISSING' END
UNION ALL
SELECT 'ranges round trip',
       CASE WHEN public.seal_numbers_ranges(ARRAY(SELECT n FROM public.seal_ranges_numbers('[{"start":"000010","end":"000012"},{"start":"000014","end":"000014"}]'::jsonb) ORDER BY n))
                 = '[{"end": "000012", "start": "000010"}, {"end": "000014", "start": "000014"}]'::jsonb THEN 'OK' ELSE 'NOT OK' END
UNION ALL
SELECT 'read policy',
       CASE WHEN EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'seal_consent_changes_read') THEN 'OK' ELSE 'MISSING' END;
