-- A Return Note moves stock only once it is APPROVED.
--
-- The office: if a Return Note is not approved yet, it must not flow to the
-- batch record or the reports. Only an approved note flows there.
--
-- A note is approved when it has been reviewed (at least one Return_Culled
-- or Return_Transfer row carries its RN number) and every one of those rows
-- carries the APPROVED stamp. Until then none of its rows counts, Return_In
-- included. The pages ask the same thing through onlyApproved in
-- shared/shared_return_notes.js. Change one, change the other.
--
-- This rewrites the view shared_plot_batch_balance with that condition on
-- the three return branches and nothing else.
--
-- It also takes off the copy of the return that an earlier file put on the
-- DO table (columns returned_qty and return_note on shared_do_records, kept
-- by a trigger on shared_return_notes). The DO reads its Return Note from
-- shared_return_notes instead, so nothing about a return is stored twice.
-- No screen reads those two columns.
--
-- Safe to run twice.
--
-- A good result is one row: view_gated YES, do_copy_left NO, with the
-- number of notes made, reviewed and approved.

DROP TRIGGER IF EXISTS shared_return_note_to_do ON public.shared_return_notes;
DROP FUNCTION IF EXISTS public.shared_return_note_to_do();
ALTER TABLE public.shared_do_records DROP COLUMN IF EXISTS returned_qty;
ALTER TABLE public.shared_do_records DROP COLUMN IF EXISTS return_note;

CREATE OR REPLACE VIEW public.shared_plot_batch_balance AS
WITH logs AS (
  SELECT l.id, l.transaction_type, l.plot_name, l.batch_name, l.quantity_change,
         COALESCE(l.remark, '') AS rmk,
         ltrim(split_part(COALESCE(l.remark, ''), 'From:', 2)) AS from_tail,
         upper(btrim(split_part(split_part(COALESCE(l.remark, ''), 'RN:', 2), '.', 1))) AS rn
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
), approved AS (
  SELECT rn FROM logs
   WHERE transaction_type IN ('Return_Culled', 'Return_Transfer') AND rn <> ''
   GROUP BY rn
  HAVING bool_and(position('[APPROVED by ' IN rmk) > 0)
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
    FROM src WHERE transaction_type = 'Cull3_Transfer'
       OR (transaction_type = 'Return_Transfer' AND rn IN (SELECT rn FROM approved))
  UNION ALL
  SELECT id, from_plot, batch_name, - abs(COALESCE(quantity_change, 0))
    FROM src WHERE from_plot IS NOT NULL
     AND (transaction_type = 'Cull3_Transfer'
          OR (transaction_type = 'Return_Transfer' AND rn IN (SELECT rn FROM approved)))
  UNION ALL
  SELECT id, plot_name, batch_name, COALESCE(quantity_change, 0)
    FROM src
   WHERE transaction_type = 'Stock_Calibration'
     AND position('[APPROVED by ' IN rmk) > 0
     AND position(' on ' IN split_part(rmk, '[APPROVED by ', 2)) > 0
     AND position(']' IN split_part(rmk, '[APPROVED by ', 2)) > 0
  UNION ALL
  SELECT id, plot_name, batch_name, abs(COALESCE(quantity_change, 0))
    FROM src WHERE transaction_type = 'Return_In' AND rn IN (SELECT rn FROM approved)
  UNION ALL
  SELECT id, plot_name, batch_name, - abs(COALESCE(quantity_change, 0))
    FROM src WHERE transaction_type = 'Return_Culled' AND rn IN (SELECT rn FROM approved)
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

SELECT CASE WHEN position('bool_and' IN pg_get_viewdef('public.shared_plot_batch_balance'::regclass)) > 0
            THEN 'YES' ELSE 'NO' END AS view_gated,
       CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'shared_return_note_to_do')
              OR EXISTS (SELECT 1 FROM information_schema.columns
                          WHERE table_schema = 'public' AND table_name = 'shared_do_records'
                            AND column_name IN ('returned_qty', 'return_note'))
            THEN 'YES' ELSE 'NO' END AS do_copy_left,
       (SELECT count(*) FROM public.shared_return_notes) AS notes_made,
       (SELECT count(DISTINCT upper(btrim(split_part(split_part(remark, 'RN:', 2), '.', 1))))
          FROM public.shared_inventory_logs
         WHERE transaction_type IN ('Return_Culled', 'Return_Transfer')) AS notes_reviewed,
       (SELECT count(*) FROM (
          SELECT upper(btrim(split_part(split_part(remark, 'RN:', 2), '.', 1))) AS rn
            FROM public.shared_inventory_logs
           WHERE transaction_type IN ('Return_Culled', 'Return_Transfer')
           GROUP BY 1
          HAVING bool_and(position('[APPROVED by ' IN COALESCE(remark, '')) > 0)) a) AS notes_approved;
