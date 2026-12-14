-- Return Note: the seedlings go back onto the plot they were SOLD from.
--
-- Until now a return stood in a RETURN-<nursery> area, so the DO kept its
-- whole quantity as sold. From now on the return goes back onto the plot
-- and batch of the DO line, which takes that much of the sale back:
-- 2 sold and 1 returned reads Sold 1 on every report.
--
-- This file:
--   1. adds returned_qty and return_note to shared_do_records, so the
--      original DO records what came back on it. Its total_qty is NOT
--      changed, so the AL balance does not move.
--   2. keeps them by a trigger on shared_return_notes (add, change, delete),
--      whatever screen writes the note.
--   3. fills them in for the notes already made.
--   4. moves the return rows already made off the RETURN-<nursery> area onto
--      the plot they came from (the Taken from: in the remark). The plot
--      balance view already reads a return on its plot, so it needs nothing.
--
-- Safe to run twice: a second run finds nothing on a RETURN area to move.
--
-- A good result: one row, DO columns YES, trigger YES, DOs carrying a
-- return equal to the notes made, and nought rows left on a RETURN area.

ALTER TABLE public.shared_do_records ADD COLUMN IF NOT EXISTS returned_qty INTEGER;
ALTER TABLE public.shared_do_records ADD COLUMN IF NOT EXISTS return_note TEXT;

CREATE OR REPLACE FUNCTION public.shared_return_note_to_do()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_do  TEXT;
  v_qty INTEGER;
  v_rn  TEXT;
BEGIN
  FOREACH v_do IN ARRAY ARRAY[
    CASE WHEN TG_OP <> 'INSERT' THEN OLD.do_number END,
    CASE WHEN TG_OP <> 'DELETE' THEN NEW.do_number END]
  LOOP
    CONTINUE WHEN v_do IS NULL;
    SELECT sum(n.total_qty)::int, max(n.rn_number)
      INTO v_qty, v_rn
      FROM public.shared_return_notes n
     WHERE upper(btrim(n.do_number)) = upper(btrim(v_do));
    UPDATE public.shared_do_records d
       SET returned_qty = NULLIF(COALESCE(v_qty, 0), 0),
           return_note  = v_rn
     WHERE upper(btrim(d.do_number)) = upper(btrim(v_do))
       AND (d.returned_qty IS DISTINCT FROM NULLIF(COALESCE(v_qty, 0), 0)
            OR d.return_note IS DISTINCT FROM v_rn);
  END LOOP;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS shared_return_note_to_do ON public.shared_return_notes;
CREATE TRIGGER shared_return_note_to_do
  AFTER INSERT OR UPDATE OR DELETE ON public.shared_return_notes
  FOR EACH ROW EXECUTE FUNCTION public.shared_return_note_to_do();

-- 3. The notes already made.
UPDATE public.shared_do_records d
   SET returned_qty = n.total_qty, return_note = n.rn_number
  FROM public.shared_return_notes n
 WHERE upper(btrim(n.do_number)) = upper(btrim(d.do_number))
   AND (d.returned_qty IS DISTINCT FROM n.total_qty OR d.return_note IS DISTINCT FROM n.rn_number);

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
       CASE WHEN (SELECT count(*) FROM information_schema.columns
                   WHERE table_schema = 'public' AND table_name = 'shared_do_records'
                     AND column_name IN ('returned_qty', 'return_note')) = 2 THEN 'YES' ELSE 'NO' END AS do_columns,
       CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'shared_return_note_to_do') THEN 'YES' ELSE 'NO' END AS trigger_made,
       (SELECT count(*) FROM public.shared_return_notes) AS notes_made,
       (SELECT count(*) FROM public.shared_do_records WHERE returned_qty IS NOT NULL) AS dos_carrying_a_return,
       (SELECT count(*) FROM public.shared_inventory_logs
         WHERE (transaction_type IN ('Return_In', 'Return_Culled') AND upper(plot_name) LIKE 'RETURN-%')
            OR (transaction_type = 'Return_Transfer'
                AND upper(split_part(split_part(remark, 'From: [', 2), '|', 1)) LIKE 'RETURN-%')) AS rows_left_on_a_return_area;
