-- Return Note: the seedlings go back onto the plot they were SOLD from.
--
-- Until now a return stood in a RETURN-<nursery> area, so the DO kept its
-- whole quantity as sold. From now on the return goes back onto the plot
-- and batch of the DO line, which takes that much of the sale back:
-- 2 sold and 1 returned reads Sold 1 on every report.
--
-- This file moves the return rows already made off the RETURN-<nursery>
-- area onto the plot they came from (the Taken from: in the remark).
--
-- It writes NOTHING onto the DO. The DO shows its Return Note by READING
-- shared_return_notes (Review DO Details). An earlier version of this file
-- copied the returned quantity onto shared_do_records by a trigger, and
-- shared/RUN_ME_return_counts_once_approved.sql takes that copy off again.
--
-- Safe to run twice: a second run finds nothing on a RETURN area to move.
--
-- A good result: one row, nought rows left on a RETURN area.

-- 4. Rows already made on a RETURN area go onto their plot.
--    A return in: the plot named after Taken from: in its remark.
WITH src AS (
  SELECT l.id,
         btrim(split_part(split_part(l.remark, 'Taken from: ', 2), '. ', 1)) AS plot,
         split_part(split_part(l.remark, 'RN: ', 2), '.', 1) AS rn
    FROM public.shared_inventory_logs l
   WHERE l.transaction_type = 'Return_In'
     AND upper(l.plot_name) LIKE 'RETURN-%'
     AND position('Taken from: ' IN l.remark) > 0
)
UPDATE public.shared_inventory_logs l
   SET plot_name = s.plot
  FROM src s
 WHERE l.id = s.id AND s.plot <> '' AND s.plot <> '-';

--    A return culled: the plot its own return in now names (same note, same batch).
UPDATE public.shared_inventory_logs c
   SET plot_name = i.plot_name
  FROM public.shared_inventory_logs i
 WHERE c.transaction_type = 'Return_Culled'
   AND upper(c.plot_name) LIKE 'RETURN-%'
   AND i.transaction_type = 'Return_In'
   AND upper(i.plot_name) NOT LIKE 'RETURN-%'
   AND btrim(i.batch_name) = btrim(c.batch_name)
   AND split_part(split_part(i.remark, 'RN: ', 2), '.', 1) = split_part(split_part(c.remark, 'RN: ', 2), '.', 1);

--    A return moved: its From: names that plot instead of the RETURN area.
UPDATE public.shared_inventory_logs t
   SET remark = replace(t.remark,
                        'From: [' || split_part(split_part(t.remark, 'From: [', 2), '|', 1) || '|',
                        'From: [' || i.plot_name || '|')
  FROM public.shared_inventory_logs i
 WHERE t.transaction_type = 'Return_Transfer'
   AND upper(split_part(split_part(t.remark, 'From: [', 2), '|', 1)) LIKE 'RETURN-%'
   AND i.transaction_type = 'Return_In'
   AND upper(i.plot_name) NOT LIKE 'RETURN-%'
   AND btrim(i.batch_name) = btrim(t.batch_name)
   AND split_part(split_part(i.remark, 'RN: ', 2), '.', 1) = split_part(split_part(t.remark, 'RN: ', 2), '.', 1);

NOTIFY pgrst, 'reload schema';

SELECT 'Return on the original plot' AS what,
       (SELECT count(*) FROM public.shared_return_notes) AS notes_made,
       (SELECT count(*) FROM public.shared_inventory_logs
         WHERE (transaction_type IN ('Return_In', 'Return_Culled') AND upper(plot_name) LIKE 'RETURN-%')
            OR (transaction_type = 'Return_Transfer'
                AND upper(split_part(split_part(remark, 'From: [', 2), '|', 1)) LIKE 'RETURN-%')) AS rows_left_on_a_return_area;
