-- Rebuilds the seal allocation of every consent that carries seals but has
-- no row in seal_allocations. Seal Manage builds every list from that table,
-- so such a consent, its scans and its DO are on no tab at all.
-- On 16 Dec 2026 four consents were like this, all test orders:
-- 2FD8C5, EA-DFF001, 539046 and ABWST0.
-- How: the seal ranges of each such consent are set to an empty list and
-- straight back, so the seal_sync_consent trigger writes the allocation
-- exactly as it does for a consent signed today. The ranges end where they
-- started. Nothing else is changed and nothing is deleted.
-- Safe to run twice: a second run finds no consent to rebuild.
-- A good result: rebuilt names the consents touched, and still missing reads 0.

DO $blk$
DECLARE
  c      RECORD;
  v_keep JSONB;
  v_done TEXT := '';
  v_n    INT := 0;
BEGIN
  FOR c IN
    SELECT m.id, m.al_number, m.seal_ranges
      FROM public.mobile_consent_records m
     WHERE jsonb_typeof(m.seal_ranges) = 'array'
       AND jsonb_array_length(m.seal_ranges) > 0
       AND NOT EXISTS (SELECT 1 FROM public.seal_allocations a WHERE a.consent_id = m.id::TEXT)
     ORDER BY m.created_at
  LOOP
    v_keep := c.seal_ranges;
    UPDATE public.mobile_consent_records SET seal_ranges = '[]'::jsonb WHERE id = c.id;
    UPDATE public.mobile_consent_records SET seal_ranges = v_keep WHERE id = c.id;
    v_n := v_n + 1;
    v_done := v_done || CASE WHEN v_done = '' THEN '' ELSE ', ' END || COALESCE(c.al_number, c.id::TEXT);
  END LOOP;
  PERFORM set_config('mjm.rebuilt_n', v_n::TEXT, false);
  PERFORM set_config('mjm.rebuilt', COALESCE(NULLIF(v_done, ''), 'none, nothing was missing'), false);
END
$blk$;

SELECT 'rebuilt' AS what, current_setting('mjm.rebuilt_n', true) || ' consents: ' || current_setting('mjm.rebuilt', true) AS answer
UNION ALL
SELECT 'still missing',
       (SELECT count(*)::TEXT FROM public.mobile_consent_records m
         WHERE jsonb_typeof(m.seal_ranges) = 'array' AND jsonb_array_length(m.seal_ranges) > 0
           AND NOT EXISTS (SELECT 1 FROM public.seal_allocations a WHERE a.consent_id = m.id::TEXT))
UNION ALL
SELECT 'allocations of 2FD8C5',
       (SELECT COALESCE(string_agg(start_code || ' - ' || end_code, ', '), 'none') FROM public.seal_allocations WHERE al_number = '2FD8C5');
