-- Takes seals 004188 - 004189 off the consent of the test order EA-DFF001.
-- Those two seals went out on DO-2FD8C501 of order 2FD8C5, so EA-DFF001
-- listing them made them show twice in Seal Manage.
-- Done the way Return on the Seal with Customer tab does it: the seals
-- come off the consent, its quantity drops by two, and the change is
-- logged in seal_consent_changes. The seal_sync_consent trigger then
-- removes the allocation. Nothing on 2FD8C5 or its DO is touched.
-- Safe to run twice: a second run finds no such seals left and does nothing.
-- A good result: EA-DFF001 seals reads none, and 004188 - 004189 is on 2FD8C5 only.

DO $blk$
DECLARE
  c RECORD;
BEGIN
  SELECT * INTO c FROM public.mobile_consent_records
   WHERE al_number = 'EA-DFF001'
     AND seal_ranges @> '[{"start": "004188", "end": "004189"}]'::jsonb
   ORDER BY created_at LIMIT 1;
  IF c.id IS NULL THEN RETURN; END IF;
  UPDATE public.mobile_consent_records
     SET seal_ranges = '[]'::jsonb,
         consent_qty = GREATEST(COALESCE(consent_qty, 0) - 2, 0)
   WHERE id = c.id;
  INSERT INTO public.seal_consent_changes
    (consent_id, al_number, customer_name, kind, ranges, qty, before_ranges, after_ranges,
     qty_before, qty_after, reason, by_name)
  VALUES
    (c.id, c.al_number, c.customer_name, 'return', '[{"start": "004188", "end": "004189"}]'::jsonb, 2,
     c.seal_ranges, '[]'::jsonb, c.consent_qty, GREATEST(COALESCE(c.consent_qty, 0) - 2, 0),
     'Test order. These seals went out on DO-2FD8C501 of 2FD8C5.', 'Office (SQL)');
END
$blk$;

SELECT 'EA-DFF001 seals' AS what,
       (SELECT COALESCE(string_agg(start_code || ' - ' || end_code, ', '), 'none') FROM public.seal_allocations WHERE al_number = 'EA-DFF001') AS answer
UNION ALL
SELECT 'EA-DFF001 consent qty',
       (SELECT COALESCE(string_agg(consent_qty::TEXT, ', '), 'no consent') FROM public.mobile_consent_records WHERE al_number = 'EA-DFF001')
UNION ALL
SELECT 'orders holding 004188 - 004189',
       (SELECT COALESCE(string_agg(DISTINCT al_number, ', '), 'none') FROM public.seal_allocations WHERE start_no <= 4189 AND end_no >= 4188);
