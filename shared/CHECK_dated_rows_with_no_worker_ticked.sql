-- ========================================================================
-- WHICH WORK RECORD ROWS HAVE A DATE (THE WORK WAS DONE) BUT NO WORKER TICKED
-- shared/CHECK_dated_rows_with_no_worker_ticked.sql
--
-- Reads nops_maint_records (the Work Maintenance rows) and nops_maint_payroll
-- (the Worker Record ticks). A row counts as done when its date is keyed and
-- is not a dash. It is listed when no tick of any worker stands against it.
-- Every month, every nursery. Reads only, changes nothing.
--
-- A GOOD RESULT is no rows. Each row listed is a job somebody did that pays
-- nobody until the crew is ticked on Worker Activity.
-- ========================================================================
WITH r AS (
  SELECT e FROM nops_maint_records, jsonb_array_elements(records) e WHERE id = 1
), ticked AS (
  SELECT DISTINCT rk.key AS id
    FROM nops_maint_payroll p, jsonb_each(p.data) rk, jsonb_each(rk.value) c
   WHERE jsonb_typeof(rk.value) = 'object'
     AND c.value NOT IN ('0'::jsonb, 'false'::jsonb, 'null'::jsonb, '""'::jsonb)
)
SELECT e->>'_month' AS month, e->>'plot' AS plot, e->>'tarikh' AS work_date,
       e->>'jenis' AS job, e->>'racun' AS chemical, e->>'batch' AS batch,
       CASE WHEN e->>'checked' IS NOT NULL THEN 'checked' ELSE '' END AS checked,
       e->>'id' AS row_id
  FROM r LEFT JOIN ticked t ON t.id = e->>'id'
 WHERE COALESCE(e->>'tarikh', '') NOT IN ('', '-') AND t.id IS NULL
 ORDER BY 1, 2, 3;
