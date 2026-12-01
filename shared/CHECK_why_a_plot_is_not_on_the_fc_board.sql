-- =====================================================================
--  WHY A TRANSPLANTED PLOT IS NOT ON THE FC PORTAL BOARD
--
--  Paste the WHOLE file into the Supabase SQL Editor and press Run.
--  READ-ONLY. It changes nothing. No regular expressions, no backslashes.
--  Change the plot on the line marked PLOT if you want another one.
--
--  The FC Portal shows a Transplanted row only when BOTH are true:
--    1 the office has verified it on Tab 3 (the whole tab, or that plot row)
--    2 its day is inside the CURRENT window, the window today falls in.
--      With nothing set in Settings a month runs from the 26th of last
--      month to the 25th of this month, so on 30 Nov the current window is
--      26 Nov to 25 Dec.
--
-- WHAT TO LOOK FOR
--   one row per Transplanted record of the plot: its day, batch, qty,
--   verified yes or no, and whether its day is inside the window
--   26 Nov 2026 to 25 Dec 2026 (the default for today). A row reading
--   verified NO is waiting for Tab 3. A row reading in window NO is
--   outside the window the board is on.
-- =====================================================================
WITH t AS (
  SELECT
    trim(l.plot_name) AS plot,
    trim(coalesce(l.batch_name, '')) AS batch,
    abs(coalesce(l.quantity_change, 0)) AS qty,
    coalesce(
      l.transaction_date::date,
      CASE WHEN position('Date:' in coalesce(l.remark, '')) > 0
            AND trim(substring(l.remark from position('Date:' in l.remark) + 5 for 11)) LIKE '____-__-__'
           THEN trim(substring(l.remark from position('Date:' in l.remark) + 5 for 11))::date END,
      (l.created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date
    ) AS day,
    upper(translate(coalesce(l.plot_name, ''), ' -_./()|,', '')) AS pkey
  FROM shared_inventory_logs l
  WHERE l.transaction_type = 'Transplanted'
    AND upper(translate(coalesce(l.plot_name, ''), ' -_./()|,', '')) = 'U21'   -- PLOT
)
SELECT t.plot, to_char(t.day, 'DD Mon YYYY') AS day, t.batch, t.qty::text AS qty,
  CASE WHEN EXISTS (SELECT 1 FROM operation_batch_verifications v
                    WHERE v.stage = 'transplanting' AND trim(coalesce(v.batch_name, '')) = t.batch)
         OR EXISTS (SELECT 1 FROM shared_inventory_logs r
                    WHERE r.transaction_type = 'Row_Verification' AND r.plot_name LIKE 'transplanting::%'
                      AND trim(coalesce(r.batch_name, '')) = t.batch
                      AND upper(translate(split_part(substr(r.plot_name, 16), '|', 1), ' -_./()|,', '')) = t.pkey)
       THEN 'yes' ELSE 'NO' END AS verified,
  CASE WHEN t.day BETWEEN DATE '2026-11-26' AND DATE '2026-12-25' THEN 'yes' ELSE 'NO' END AS in_window_26nov_25dec,
  CASE WHEN t.day BETWEEN DATE '2026-10-26' AND DATE '2026-11-25' THEN 'yes' ELSE 'NO' END AS in_window_26oct_25nov
FROM t
ORDER BY t.day;
