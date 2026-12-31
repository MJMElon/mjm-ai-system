-- ===========================================================================
-- A WORK RECORD ROW SPELLS ITS PLOT THE WAY THE PLOT LIST SPELLS IT
--
-- The Plot box on the Work Records add form is free text, so what was typed
-- was stored as typed. renderRecords then filters on
--     nurseryPlots.includes(r.plot)
-- which is an EXACT, case-sensitive match -- so a plot keyed in another case
-- was saved perfectly well and then showed on NO screen: not on the list, not
-- in the counts, and applyFieldRecords dropped every phone record that would
-- have paired with it.
--
-- The office met it on U8-R: one element of nops_maint_records.records read
-- u8-r where every other row of that plot reads U8-R. They keyed it three
-- times and it went three times, with nothing anywhere saying where.
--
-- The form now matches what is typed against the nursery own plot list and
-- stores the LIST spelling, so no new row can do this. This file is the rows
-- already stored.
--
-- WHAT IT CHANGES, and nothing else: the plot TEXT of an element whose plot
-- is not upper case AND whose upper-case form is a real plot_name in
-- shared_plots. Every one of the 109 plots on that list is upper case, so the
-- upper-case form is the list own spelling and not a guess. Anything else --
-- a plot that is not on the list however it is cased -- is NAMED in the result
-- and LEFT ALONE, because which plot somebody meant is a question about that
-- row and not one a file should answer.
--
-- Nothing is deleted, no quantity, date, chemical, tick or link is touched,
-- and the order of the array is kept. Safe to run twice: a row that is already
-- upper case is not a row that is not.
--
-- GOOD RESULT: rows repaired reads 1 and rows still wrong reads 0, with the
-- repaired line naming U8-R. A second run reads 0 and 0.
-- ===========================================================================

-- 1. What is about to move, read BEFORE the write.
DO $$
DECLARE
  v_fix  text;
  v_left text;
  v_n    int;
  v_m    int;
BEGIN
  SELECT count(*),
         coalesce(string_agg(x.was || ' -> ' || upper(x.was)
                             || '  (' || coalesce(x.mth, 'no month') || ', '
                             || coalesce(x.jenis, 'no job') || ')', chr(10) || '    '
                             ORDER BY x.mth, x.was), 'none')
    INTO v_n, v_fix
  FROM (
    SELECT e->>'plot' AS was, e->>'_month' AS mth, e->>'jenis' AS jenis
      FROM nops_maint_records n, jsonb_array_elements(n.records) e
     WHERE e->>'plot' IS NOT NULL
       AND e->>'plot' <> upper(e->>'plot')
       AND EXISTS (SELECT 1 FROM shared_plots sp
                    WHERE sp.plot_name = upper(e->>'plot'))
  ) x;

  SELECT count(*),
         coalesce(string_agg(x.was || '  (' || coalesce(x.mth, 'no month') || ', '
                             || coalesce(x.jenis, 'no job') || ')', chr(10) || '    '
                             ORDER BY x.mth, x.was), 'none')
    INTO v_m, v_left
  FROM (
    SELECT e->>'plot' AS was, e->>'_month' AS mth, e->>'jenis' AS jenis
      FROM nops_maint_records n, jsonb_array_elements(n.records) e
     WHERE e->>'plot' IS NOT NULL
       AND e->>'plot' <> upper(e->>'plot')
       AND NOT EXISTS (SELECT 1 FROM shared_plots sp
                        WHERE sp.plot_name = upper(e->>'plot'))
  ) x;

  PERFORM set_config('mjm.n_fix',  coalesce(v_n::text, '0'),  false);
  PERFORM set_config('mjm.v_fix',  coalesce(v_fix,  'none'),  false);
  PERFORM set_config('mjm.n_left', coalesce(v_m::text, '0'),  false);
  PERFORM set_config('mjm.v_left', coalesce(v_left, 'none'),  false);
END $$;

-- 2. The write. WITH ORDINALITY and the ORDER BY keep the array in the order
--    it was in: a repair must not reshuffle 2669 rows under the office.
UPDATE nops_maint_records n
   SET records = (
         SELECT jsonb_agg(
                  CASE
                    WHEN t.e->>'plot' IS NOT NULL
                     AND t.e->>'plot' <> upper(t.e->>'plot')
                     AND EXISTS (SELECT 1 FROM shared_plots sp
                                  WHERE sp.plot_name = upper(t.e->>'plot'))
                    THEN jsonb_set(t.e, '{plot}', to_jsonb(upper(t.e->>'plot')))
                    ELSE t.e
                  END
                  ORDER BY t.ord)
           FROM jsonb_array_elements(n.records) WITH ORDINALITY AS t(e, ord)
       ),
       updated_at = now()
 WHERE EXISTS (
         SELECT 1
           FROM jsonb_array_elements(n.records) e
          WHERE e->>'plot' IS NOT NULL
            AND e->>'plot' <> upper(e->>'plot')
            AND EXISTS (SELECT 1 FROM shared_plots sp
                         WHERE sp.plot_name = upper(e->>'plot'))
       );

-- 3. The proof, read AFTER the write.
SELECT 1 AS k, 'rows repaired' AS line,
       current_setting('mjm.n_fix', true) AS figure
UNION ALL
SELECT 2, 'what was repaired', chr(10) || '    '
       || coalesce(current_setting('mjm.v_fix', true), 'none')
UNION ALL
SELECT 3, 'rows still wrong (plot is on NO list -- go and look at these)',
       coalesce(current_setting('mjm.n_left', true), '0')
UNION ALL
SELECT 4, 'what was left alone', chr(10) || '    '
       || coalesce(current_setting('mjm.v_left', true), 'none')
UNION ALL
SELECT 5, 'rows in the blob now (must not have moved)',
       (SELECT jsonb_array_length(records)::text FROM nops_maint_records WHERE id = 1)
UNION ALL
SELECT 6, 'still wrong AND repairable (want 0 -- line 3 is the other kind)',
       (SELECT count(*)::text
          FROM nops_maint_records n, jsonb_array_elements(n.records) e
         WHERE e->>'plot' IS NOT NULL
           AND e->>'plot' <> upper(e->>'plot')
           AND EXISTS (SELECT 1 FROM shared_plots sp
                        WHERE sp.plot_name = upper(e->>'plot')))
UNION ALL
SELECT 7, 'U8-R Dec 2026 rows on the list now',
       (SELECT coalesce(string_agg(e->>'racun', chr(10) || '    '
                                   ORDER BY e->>'racun'), 'none')
          FROM nops_maint_records n, jsonb_array_elements(n.records) e
         WHERE e->>'plot' = 'U8-R' AND e->>'_month' = 'Dec 2026')
ORDER BY k;
