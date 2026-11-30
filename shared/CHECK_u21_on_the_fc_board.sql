-- =====================================================================
--  WHAT THE FC BOARD SEES OF ONE PLOT (U21)
--
--  Paste the WHOLE file into the Supabase SQL Editor and press Run.
--  READ-ONLY. No regular expressions, no backslashes.
--  Change U21 on the two lines marked PLOT for another plot.
--
--  The FC Portal raises a transplanted plot on its Pending Verification
--  board (the home screen, NOT the Maintenance page) only while one of the
--  four jobs is still unrecorded for the batches that arrived, and only on
--  the board of the nursery Seedling Stock files the plot under.
--
-- WHAT TO LOOK FOR
--   1 nursery   which nursery Seedling Stock files the plot under. "none"
--               means it is on no nursery list.
--   2 job       each of the four jobs: recorded or NOT recorded, with the
--               batches the record names. All four recorded means the plot
--               has nothing owed, so it is not on the board.
--   3 settings  the Transplanting Date saved in Work Maintenance Settings.
-- =====================================================================
WITH p AS (SELECT 'U21'::text AS plot),   -- PLOT
jobs AS (
  SELECT * FROM (VALUES (1, 'blanket_spray', 'Blanket Spray'), (2, 'lining', 'Lining'),
                        (3, 'polybag_fill', 'Polybag Filling'), (4, 'transplanting', 'Transplanting')) j(n, key, label)
),
recs AS (
  SELECT r.work_type,
         string_agg(coalesce(nullif(trim(r.batch_name), ''), '(no batch)') || ' on ' || r.work_date::text
                    || CASE WHEN coalesce((to_jsonb(r) ->> 'not_done')::boolean, false) THEN ' (not done)' ELSE '' END, '; ') AS what
  FROM nops_transplant_field_records r, p
  WHERE upper(translate(coalesce(r.plot_name, ''), ' -_./()|,', '')) = upper(translate(p.plot, ' -_./()|,', ''))
  GROUP BY r.work_type
),
out AS (
  SELECT 1 AS s, 0 AS n, 'nursery' AS section,
         coalesce((SELECT string_agg(DISTINCT sp.nursery_name, ', ') FROM shared_plots sp, p
                   WHERE upper(translate(coalesce(sp.plot_name, ''), ' -_./()|,', '')) = upper(translate(p.plot, ' -_./()|,', ''))),
                  'none: the plot is on no nursery list') AS detail
  UNION ALL
  SELECT 2, j.n, 'job ' || j.label,
         CASE WHEN r.what IS NULL THEN 'NOT recorded' ELSE 'recorded: ' || r.what END
  FROM jobs j LEFT JOIN recs r ON r.work_type = j.key
  UNION ALL
  SELECT 3, 0, 'settings',
         coalesce((SELECT txt_value FROM nops_maint_config WHERE key = 'transplant_flow_from'),
                  'nothing saved: from the 26th of last month to the 25th')
)
SELECT section, detail FROM out ORDER BY s, n;
