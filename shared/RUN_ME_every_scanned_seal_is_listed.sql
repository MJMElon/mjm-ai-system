-- SEAL MANAGE FINDS EVERY SEAL THAT WAS REALLY SCANNED
--
-- Seal Manage built its lists only from the seals a consent names. 63 orders
-- from Aug to Nov 2026 were signed before seals were keyed on the consent,
-- so their 5,237 scanned seals were on no list, and a search by seal number
-- or by order found nothing. A seal scanned outside its consent range was
-- missing the same way.
--
-- 1. seal_segments lists such a scan on its own row (no allocation), as
--    collected when it carries a DO and scanned when it does not.
-- 2. seal_find_missed ignores those rows, so they never make a false gap.
-- 3. A scan with no DO number on such an order is linked to the first DO of
--    that order issued at or after the scan (median 24 minutes later). An
--    order with no DO at all is left alone. Nothing else is changed.
--
-- Safe to run twice: the second run links nothing more.
-- Read the result: seals scanned still on no list should read 0.

CREATE OR REPLACE FUNCTION public.seal_segments(p_al TEXT DEFAULT NULL)
RETURNS TABLE (seg_status TEXT, start_code TEXT, end_code TEXT, start_no BIGINT, end_no BIGINT, qty BIGINT,
               al_number TEXT, customer_name TEXT, consent_id TEXT, consent_at TIMESTAMPTZ,
               do_number TEXT, allocation_id BIGINT, receipt_id BIGINT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a    RECORD;
  isl  RECORD;
  r    RECORD;
  cur  BIGINT;
  w    INT;
BEGIN
  FOR a IN SELECT * FROM public.seal_allocations x
            WHERE p_al IS NULL OR x.al_number = p_al
            ORDER BY x.start_no LOOP
    w := length(a.start_code);
    cur := a.start_no;
    FOR isl IN
      SELECT g.do_number AS dn, min(g.seal_no) AS s, max(g.seal_no) AS e, count(*) AS n
        FROM (SELECT DISTINCT ON (f.seal_no) f.seal_no, f.do_number,
                     f.seal_no - dense_rank() OVER (PARTITION BY COALESCE(f.do_number, '') ORDER BY f.seal_no) AS grp
                FROM (SELECT x.seal_no, x.do_number FROM public.fcportal_scan_records x
                       WHERE x.al_number = a.al_number
                         AND x.seal_no BETWEEN a.start_no AND a.end_no
                      UNION ALL
                      -- a seal the office settled as delivered reads as scanned on its DO
                      SELECT gs.n, z.do_number
                        FROM public.seal_settled_scans z,
                             generate_series(GREATEST(z.start_no, a.start_no), LEAST(z.end_no, a.end_no)) AS gs(n)
                       WHERE z.al_number = a.al_number AND z.outcome = 'delivered'
                         AND z.start_no <= a.end_no AND z.end_no >= a.start_no) f
               ORDER BY f.seal_no, f.do_number NULLS LAST) g
       GROUP BY g.do_number, g.grp
       ORDER BY min(g.seal_no)
    LOOP
      IF isl.s > cur THEN
        RETURN QUERY SELECT 'pending'::TEXT, public.seal_code(cur, w), public.seal_code(isl.s - 1, w), cur, isl.s - 1,
          isl.s - cur, a.al_number, a.customer_name, a.consent_id, a.consent_at, NULL::TEXT, a.id, NULL::BIGINT;
      END IF;
      RETURN QUERY SELECT CASE WHEN isl.dn IS NULL THEN 'scanned' ELSE 'collected' END,
        public.seal_code(isl.s, w), public.seal_code(isl.e, w), isl.s, isl.e, isl.n,
        a.al_number, a.customer_name, a.consent_id, a.consent_at, isl.dn, a.id, NULL::BIGINT;
      cur := GREATEST(cur, isl.e + 1);
    END LOOP;
    IF cur <= a.end_no THEN
      RETURN QUERY SELECT 'pending'::TEXT, public.seal_code(cur, w), public.seal_code(a.end_no, w), cur, a.end_no,
        a.end_no - cur + 1, a.al_number, a.customer_name, a.consent_id, a.consent_at, NULL::TEXT, a.id, NULL::BIGINT;
    END IF;
  END LOOP;


  -- A seal scanned on an order whose consent never named it -- an order from
  -- before seals were keyed on the consent, or a seal outside the consent
  -- range -- went out all the same. It is listed on its own, with no
  -- allocation, so a search by seal or by order still finds it.
  RETURN QUERY
    SELECT CASE WHEN q.dn IS NULL THEN 'scanned' ELSE 'collected' END,
           public.seal_code(min(q.seal_no), 6), public.seal_code(max(q.seal_no), 6),
           min(q.seal_no), max(q.seal_no), count(*)::BIGINT,
           q.al, c.customer_name, c.id, c.created_at, q.dn, NULL::BIGINT, NULL::BIGINT
      FROM (SELECT o.al, o.seal_no, o.dn,
                   o.seal_no - dense_rank() OVER (PARTITION BY o.al, COALESCE(o.dn, '') ORDER BY o.seal_no) AS grp
              FROM (SELECT DISTINCT ON (x.al_number, x.seal_no) x.al_number AS al, x.seal_no, x.do_number AS dn
                      FROM public.fcportal_scan_records x
                     WHERE x.seal_no BETWEEN 1 AND 999999
                       AND (p_al IS NULL OR x.al_number = p_al)
                       AND NOT EXISTS (SELECT 1 FROM public.seal_allocations y
                                        WHERE y.al_number = x.al_number
                                          AND x.seal_no BETWEEN y.start_no AND y.end_no)
                     ORDER BY x.al_number, x.seal_no, x.do_number NULLS LAST) o) q
      LEFT JOIN LATERAL (SELECT k.id, k.customer_name, k.created_at
                           FROM (SELECT m.id::TEXT AS id, m.customer_name, m.created_at, 1 AS pick
                                   FROM public.mobile_consent_records m WHERE m.al_number = q.al
                                 UNION ALL
                                 SELECT y.consent_id, y.customer_name, y.consent_at, 2
                                   FROM public.seal_allocations y WHERE y.al_number = q.al) k
                          ORDER BY k.pick, k.created_at DESC NULLS LAST LIMIT 1) c ON true
     GROUP BY q.al, q.dn, q.grp, c.id, c.customer_name, c.created_at;

  IF p_al IS NOT NULL THEN RETURN; END IF;

  -- What was received and is on no consent is in stock.
  FOR r IN SELECT x.*, s.received_date FROM public.seal_receipt_ranges x
             JOIN public.seal_receipts s ON s.id = x.receipt_id
            ORDER BY x.start_no LOOP
    w := length(r.start_code);
    cur := r.start_no;
    FOR a IN SELECT x.start_no AS s, x.end_no AS e FROM public.seal_allocations x
              WHERE x.start_no <= r.end_no AND x.end_no >= r.start_no
              ORDER BY x.start_no LOOP
      IF a.s > cur THEN
        RETURN QUERY SELECT 'in_stock'::TEXT, public.seal_code(cur, w), public.seal_code(LEAST(a.s - 1, r.end_no), w),
          cur, LEAST(a.s - 1, r.end_no), LEAST(a.s - 1, r.end_no) - cur + 1,
          NULL::TEXT, NULL::TEXT, NULL::TEXT, r.received_date::TIMESTAMPTZ, NULL::TEXT, NULL::BIGINT, r.receipt_id;
      END IF;
      cur := GREATEST(cur, a.e + 1);
    END LOOP;
    IF cur <= r.end_no THEN
      RETURN QUERY SELECT 'in_stock'::TEXT, public.seal_code(cur, w), public.seal_code(r.end_no, w),
        cur, r.end_no, r.end_no - cur + 1,
        NULL::TEXT, NULL::TEXT, NULL::TEXT, r.received_date::TIMESTAMPTZ, NULL::TEXT, NULL::BIGINT, r.receipt_id;
    END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.seal_find_missed(p_al TEXT DEFAULT NULL)
RETURNS TABLE (al_number TEXT, customer_name TEXT, start_code TEXT, end_code TEXT,
               start_no BIGINT, end_no BIGINT, qty BIGINT, do_before TEXT, do_after TEXT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
    WITH seg AS (
      SELECT g.*,
             lag(g.seg_status) OVER w AS p_st, lag(g.end_no) OVER w AS p_end, lag(g.do_number) OVER w AS p_do,
             lead(g.seg_status) OVER w AS n_st, lead(g.start_no) OVER w AS n_start, lead(g.do_number) OVER w AS n_do
        FROM public.seal_segments(p_al) g
       WHERE g.al_number IS NOT NULL AND g.allocation_id IS NOT NULL
      WINDOW w AS (PARTITION BY g.al_number ORDER BY g.start_no)
    )
    SELECT s.al_number::TEXT, s.customer_name::TEXT, s.start_code::TEXT, s.end_code::TEXT,
           s.start_no::BIGINT, s.end_no::BIGINT, s.qty::BIGINT, s.p_do::TEXT, s.n_do::TEXT
      FROM seg s
     WHERE s.seg_status = 'pending'
       AND s.p_st = 'collected' AND s.p_end + 1 = s.start_no
       AND s.n_st = 'collected' AND s.n_start = s.end_no + 1
       AND NOT EXISTS (SELECT 1 FROM public.seal_settled_scans z
                        WHERE z.al_number = s.al_number
                          AND z.start_no <= s.end_no AND z.end_no >= s.start_no)
     ORDER BY s.al_number, s.start_no;
END $$;

DO $blk$
DECLARE n BIGINT;
BEGIN
  WITH d AS (
    SELECT x.id,
           (SELECT r.do_number FROM public.shared_do_records r
             WHERE r.al_number = x.al_number AND r.created_at >= x.scanned_at
               AND COALESCE(r.status, '') <> 'Cancelled'
               AND COALESCE(r.remark, '') NOT LIKE '%[CANCELLED]%'
             ORDER BY r.created_at LIMIT 1) AS dn
      FROM public.fcportal_scan_records x
     WHERE x.do_number IS NULL AND x.seal_no BETWEEN 1 AND 999999
       AND NOT EXISTS (SELECT 1 FROM public.seal_allocations y
                        WHERE y.al_number = x.al_number AND x.seal_no BETWEEN y.start_no AND y.end_no))
  UPDATE public.fcportal_scan_records s SET do_number = d.dn
    FROM d WHERE d.id = s.id AND d.dn IS NOT NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('mjm.linked', n::TEXT, false);
END
$blk$;

NOTIFY pgrst, 'reload schema';

WITH scanned AS (
  SELECT DISTINCT al_number, seal_no FROM public.fcportal_scan_records WHERE seal_no BETWEEN 1 AND 999999),
listed AS (
  SELECT g.al_number, g.start_no, g.end_no FROM public.seal_segments(NULL) g
   WHERE g.seg_status IN ('scanned', 'collected'))
SELECT 'scans linked to their DO just now' AS what, COALESCE(current_setting('mjm.linked', true), '0') AS answer
UNION ALL SELECT 'seals scanned', (SELECT count(*) FROM scanned)::TEXT
UNION ALL SELECT 'seals scanned that Seal Manage lists',
  (SELECT count(*) FROM scanned s WHERE EXISTS (SELECT 1 FROM listed l WHERE l.al_number = s.al_number AND s.seal_no BETWEEN l.start_no AND l.end_no))::TEXT
UNION ALL SELECT 'seals scanned still on no list (should be 0)',
  (SELECT count(*) FROM scanned s WHERE NOT EXISTS (SELECT 1 FROM listed l WHERE l.al_number = s.al_number AND s.seal_no BETWEEN l.start_no AND l.end_no))::TEXT
UNION ALL SELECT 'old-order scans with no DO (order has none)',
  (SELECT count(*) FROM public.fcportal_scan_records x WHERE x.do_number IS NULL AND x.seal_no BETWEEN 1 AND 999999
     AND NOT EXISTS (SELECT 1 FROM public.seal_allocations y WHERE y.al_number = x.al_number AND x.seal_no BETWEEN y.start_no AND y.end_no))::TEXT
UNION ALL SELECT 'missed-scan gaps waiting for Key DO (as before, not new)', (SELECT count(*) FROM public.seal_find_missed(NULL))::TEXT;
