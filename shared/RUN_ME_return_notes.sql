-- Return Note: seedlings a customer brings back go into stock again.
--
-- A Return Note is made on Seedling Sales Control, Customer Order Monitoring,
-- tab Return Note. Its number is RN- plus the original DO number, for
-- example RN-DO-2FD8C502, and one DO can have only ONE Return Note.
--
-- The returned seedlings first stand in a RETURN holding area of their
-- nursery (RETURN-BNN, RETURN-UNN1, RETURN-UNN2), counted but on no plot.
-- From there the office decides, in parts if it likes:
--   Proceed Culling  - they are culled (shown under 3rd Culling on the batch report)
--   To Plot Reserved - they move to a -R plot (shown under Transfer on the batch report)
--
-- Three new kinds of row in shared_inventory_logs, written by that tab:
--   Return_In        +qty onto RETURN-<nursery>, the batch of the DO line
--   Return_Culled    qty culled out of RETURN-<nursery>
--   Return_Transfer  qty moved out of RETURN-<nursery> into the -R plot named
--                    on the row, remark From: [RETURN-BNN|return] To: [B3-R]
-- Every one of them carries RN: RN-... in its remark.
--
-- The DO, the AL balance and the sales figures are NOT touched.
--
-- This file:
--   1. makes the table shared_return_notes (one row per note)
--   2. lets office staff read and write it
--   3. teaches the plot balance view shared_plot_batch_balance the three
--      new rows. Everything else in that view is unchanged (it was checked
--      against the live data: the regex-free tests below give the same
--      answer on every existing row).
--
-- Safe to run twice.
--
-- A good result: one row, table YES, one note per DO YES, view YES, and
-- the number of Return Notes made so far (nought on the first run).

CREATE TABLE IF NOT EXISTS public.shared_return_notes (
  id            BIGSERIAL PRIMARY KEY,
  rn_number     TEXT NOT NULL,
  do_number     TEXT NOT NULL,
  al_number     TEXT,
  customer_name TEXT,
  return_date   DATE NOT NULL DEFAULT CURRENT_DATE,
  reason        TEXT,
  photo_urls    JSONB NOT NULL DEFAULT '[]'::jsonb,
  case_ref      TEXT,
  lines         JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_qty     INTEGER NOT NULL DEFAULT 0,
  created_by    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS shared_return_notes_one_per_do
  ON public.shared_return_notes (upper(btrim(do_number)));
CREATE UNIQUE INDEX IF NOT EXISTS shared_return_notes_rn
  ON public.shared_return_notes (upper(btrim(rn_number)));

ALTER TABLE public.shared_return_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS shared_return_notes_staff ON public.shared_return_notes;
CREATE POLICY shared_return_notes_staff ON public.shared_return_notes
  FOR ALL TO authenticated
  USING ((SELECT public._mjm_ops_staff()))
  WITH CHECK ((SELECT public._mjm_ops_staff()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shared_return_notes TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.shared_return_notes_id_seq TO authenticated;

CREATE OR REPLACE VIEW public.shared_plot_batch_balance AS
WITH logs AS (
  SELECT l.id, l.transaction_type, l.plot_name, l.batch_name, l.quantity_change,
         COALESCE(l.remark, '') AS rmk,
         ltrim(split_part(COALESCE(l.remark, ''), 'From:', 2)) AS from_tail
    FROM public.shared_inventory_logs l
   WHERE l.transaction_type IN ('Transplanted', '3rd_Culling', 'Cull3_Transfer',
                                'Stock_Calibration', 'Return_In', 'Return_Culled',
                                'Return_Transfer')
), src AS (
  SELECT logs.*,
         CASE WHEN position('From:' IN rmk) > 0
               AND left(from_tail, 1) = '['
               AND position('|' IN split_part(from_tail, ']', 1)) > 0
               AND split_part(substr(from_tail, 2), '|', 1) <> ''
              THEN split_part(substr(from_tail, 2), '|', 1) END AS from_plot
    FROM logs
), ledger AS (
  SELECT id, plot_name AS plot, batch_name AS batch,
         abs(COALESCE(quantity_change, 0)) AS qty
    FROM src WHERE transaction_type = 'Transplanted'
  UNION ALL
  SELECT id, plot_name, batch_name, - abs(COALESCE(quantity_change, 0))
    FROM src
   WHERE transaction_type = '3rd_Culling'
     AND position('MapQty:' IN rmk) > 0
     AND left(ltrim(split_part(rmk, 'MapQty:', 2)), 1) BETWEEN '0' AND '9'
  UNION ALL
  SELECT id, plot_name, batch_name, abs(COALESCE(quantity_change, 0))
    FROM src WHERE transaction_type IN ('Cull3_Transfer', 'Return_Transfer')
  UNION ALL
  SELECT id, from_plot, batch_name, - abs(COALESCE(quantity_change, 0))
    FROM src WHERE transaction_type IN ('Cull3_Transfer', 'Return_Transfer') AND from_plot IS NOT NULL
  UNION ALL
  SELECT id, plot_name, batch_name, COALESCE(quantity_change, 0)
    FROM src
   WHERE transaction_type = 'Stock_Calibration'
     AND position('[APPROVED by ' IN rmk) > 0
     AND position(' on ' IN split_part(rmk, '[APPROVED by ', 2)) > 0
     AND position(']' IN split_part(rmk, '[APPROVED by ', 2)) > 0
  UNION ALL
  SELECT id, plot_name, batch_name, abs(COALESCE(quantity_change, 0))
    FROM src WHERE transaction_type = 'Return_In'
  UNION ALL
  SELECT id, plot_name, batch_name, - abs(COALESCE(quantity_change, 0))
    FROM src WHERE transaction_type = 'Return_Culled'
), bal AS (
  SELECT public.mjm_plot_key(plot) AS plot_key,
         public.mjm_batch_key(batch) AS batch_key,
         btrim((array_agg(plot ORDER BY id))[1]) AS plot_name,
         btrim((array_agg(batch ORDER BY id))[1]) AS batch_name,
         sum(qty) AS qty
    FROM ledger
   WHERE public.mjm_plot_key(plot) <> '' AND public.mjm_batch_key(batch) <> ''
   GROUP BY public.mjm_plot_key(plot), public.mjm_batch_key(batch)
), do_lines AS (
  SELECT public.mjm_plot_key(v.p) AS plot_key,
         public.mjm_batch_key(v.b) AS batch_key,
         sum(v.q) AS qty
    FROM public.shared_do_records d
   CROSS JOIN LATERAL (VALUES (d.plot_1, d.qty_1, d.batch_1), (d.plot_2, d.qty_2, d.batch_2),
                              (d.plot_3, d.qty_3, d.batch_3), (d.plot_4, d.qty_4, d.batch_4),
                              (d.plot_5, d.qty_5, d.batch_5)) v(p, q, b)
   WHERE COALESCE(d.status, '') <> 'Cancelled'
     AND COALESCE(d.remark, '') NOT LIKE '%[CANCELLED]%'
     AND COALESCE(v.q, 0) <> 0
   GROUP BY public.mjm_plot_key(v.p), public.mjm_batch_key(v.b)
)
SELECT b.plot_key, b.plot_name, b.batch_key, b.batch_name,
       (b.qty - COALESCE(s.qty, 0))::bigint AS qty
  FROM bal b
  LEFT JOIN do_lines s ON s.plot_key = b.plot_key AND s.batch_key = b.batch_key
 WHERE (b.qty - COALESCE(s.qty, 0)) <> 0;

NOTIFY pgrst, 'reload schema';

SELECT 'Return Note' AS what,
       CASE WHEN to_regclass('public.shared_return_notes') IS NOT NULL THEN 'YES' ELSE 'NO' END AS table_made,
       CASE WHEN to_regclass('public.shared_return_notes_one_per_do') IS NOT NULL THEN 'YES' ELSE 'NO' END AS one_note_per_do,
       CASE WHEN position('Return_In' IN pg_get_viewdef('public.shared_plot_batch_balance'::regclass)) > 0
            THEN 'YES' ELSE 'NO' END AS view_counts_returns,
       (SELECT count(*) FROM public.shared_return_notes) AS notes_so_far;
