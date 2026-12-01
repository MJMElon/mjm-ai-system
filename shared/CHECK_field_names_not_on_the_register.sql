-- ========================================================================
-- NAMES ON VERIFIED FIELD RECORDS THAT THE WORKER REGISTER CANNOT PLACE
-- shared/CHECK_field_names_not_on_the_register.sql
--
-- Read-only. Nothing is created, changed or deleted. Run the whole file.
-- It sweeps every nursery and the last 120 days at once.
--
-- WHY
-- A phone record keeps the worker NAME as it was on the day it was saved.
-- If the register row is later renamed or deleted, the name no longer
-- matches anybody, the Worker Record has no column for it, and that share
-- of the plot is not paid. Handan is the case that asked.
--
-- WHAT EACH LINE SAYS (kind column)
--   1 ORPHAN    a name on verified records with no register row: how many
--               records, which plots, first and last day of work.
--   2 MAYBE     a register row that may be the same person: its current name
--               contains the orphan as a word, or its former names include
--               it. A SUGGESTION only, nothing is applied.
--   3 TOTAL     how many orphan names in all.
--
-- A GOOD RESULT IS NO ORPHAN LINE. For each ORPHAN, either add the person to
-- the Worker Namelist with that exact name, or tell us which register name is
-- the same person so their records can be put under it.
-- ========================================================================
WITH fr AS (
  SELECT f.id, f.plot_name, f.work_date,
         COALESCE(NULLIF(btrim(f.worked_by), ''), btrim(f.reported_by)) AS who
    FROM nops_maint_field_records f
   WHERE f.verified_at IS NOT NULL
     AND f.work_date >= current_date - 120
),
names AS (
  SELECT fr.id, fr.plot_name, fr.work_date, btrim(x) AS name,
         upper(translate(btrim(x), ' .-_/', '')) AS k
    FROM fr, unnest(string_to_array(COALESCE(fr.who, ''), ',')) AS x
   WHERE btrim(x) <> ''
),
reg AS (
  SELECT w.full_name, COALESCE(w.active, true) AS active,
         upper(translate(btrim(w.full_name), ' .-_/', '')) AS k,
         COALESCE(to_jsonb(w) -> 'previous_names', '[]'::jsonb) AS prev
    FROM mjmnpayroll_workers w
),
orphan AS (
  SELECT n.name, n.k, count(DISTINCT n.id) AS recs,
         string_agg(DISTINCT n.plot_name, ', ') AS plots,
         min(n.work_date) AS first_day, max(n.work_date) AS last_day
    FROM names n
   WHERE NOT EXISTS (SELECT 1 FROM reg r WHERE r.k = n.k)
   GROUP BY n.name, n.k
)
SELECT kind, name, detail FROM (
  SELECT 1 AS ord, '1 ORPHAN'::text AS kind, o.name,
         o.recs || ' verified record(s) on ' || COALESCE(o.plots, '?')
         || ', worked ' || to_char(o.first_day, 'DD Mon YYYY')
         || ' to ' || to_char(o.last_day, 'DD Mon YYYY') AS detail
    FROM orphan o
  UNION ALL
  SELECT 2, '2 MAYBE', o.name,
         'register: ' || r.full_name || CASE WHEN r.active THEN ' (active)' ELSE ' (inactive)' END
         || CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements_text(r.prev) p
                               WHERE upper(translate(btrim(p), ' .-_/', '')) = o.k)
                 THEN ' -- was called this before' ELSE ' -- name contains it' END
    FROM orphan o JOIN reg r
      ON position(' ' || upper(o.name) || ' ' IN ' ' || upper(btrim(r.full_name)) || ' ') > 0
      OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(r.prev) p
                  WHERE upper(translate(btrim(p), ' .-_/', '')) = o.k)
  UNION ALL
  SELECT 3, '3 TOTAL', '',
         CASE WHEN count(*) = 0 THEN 'nothing to report -- every name is on the register'
              ELSE count(*) || ' name(s) on verified records match nobody on the register' END
    FROM orphan
) z
ORDER BY ord, name;
