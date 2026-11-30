-- =====================================================================
--  PALMS: the stage "Meracun secara selingan" is renamed "Meracun secara rata"
--
--  Paste the WHOLE file into the Supabase SQL Editor and press Run.
--  Safe to run twice. No regular expressions and no backslashes.
--
--  WHY
--  The stage list is nops_plot_status_stages. A plot log names its stage
--  by NUMBER (act_n), so renaming the row moves no plot, no history and no
--  timing: every entry already keyed on this stage reads the new name.
--  If a row named "Meracun secara rata" already exists, nothing is renamed
--  and the result says so, because two rows of one name is the one thing
--  the list must not hold.
--
-- WHAT TO LOOK FOR
--   one row per stage, in order. Row 5 should read Meracun secara rata,
--   and the last line should read OK.
-- =====================================================================
DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM nops_plot_status_stages WHERE name = 'Meracun secara rata') THEN
    UPDATE nops_plot_status_stages SET name = 'Meracun secara rata'
     WHERE name = 'Meracun secara selingan';
  END IF;
END
$do$;

SELECT stage, name, ideal_days FROM (
  SELECT sort_order AS ord, sort_order::text AS stage, name, ideal_days::text AS ideal_days
  FROM nops_plot_status_stages
  UNION ALL
  SELECT 9999, 'check', CASE
    WHEN EXISTS (SELECT 1 FROM nops_plot_status_stages WHERE name = 'Meracun secara selingan')
      THEN 'NOT OK: the old name is still on the list'
    WHEN EXISTS (SELECT 1 FROM nops_plot_status_stages WHERE name = 'Meracun secara rata')
      THEN 'OK: Meracun secara rata is on the list'
    ELSE 'NOT OK: neither name is on the list' END, ''
) x
ORDER BY ord;
