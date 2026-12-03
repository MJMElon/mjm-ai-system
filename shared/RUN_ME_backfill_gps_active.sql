-- RUN_ME_backfill_gps_active.sql
--
-- Gives the walks saved BEFORE the time-walked column existed an estimated
-- time walked, so the office track popup can show a duration for them.
--
-- The estimate comes from the points themselves. Each point carries its time
-- in seconds since the walk started. A gap of 45 seconds or less between two
-- points counts as walking. A longer gap is a pause, or the phone off the
-- screen, and is left out. Standing still with no new point also looks like a
-- long gap, so this estimate runs LOW for a walk with a long stop in it.
--
-- Only walks with no figure yet are touched, so a walk the phone already
-- measured is never overwritten. Safe to run twice: the second run finds nothing
-- left to fill in.
--
-- Run RUN_ME_gps_active_time.sql first, so the column exists.

ALTER TABLE public.nops_maint_field_records
  ADD COLUMN IF NOT EXISTS gps_active_estimated BOOLEAN;

WITH pts AS (
  SELECT r.id,
         e.ord,
         (e.val ->> 2)::numeric AS t
    FROM public.nops_maint_field_records r
    CROSS JOIN LATERAL jsonb_array_elements(r.gps_track) WITH ORDINALITY AS e(val, ord)
   WHERE jsonb_typeof(r.gps_track) = 'array'
     AND r.gps_active_s IS NULL
),
steps AS (
  SELECT id,
         t - LAG(t) OVER (PARTITION BY id ORDER BY ord) AS d
    FROM pts
),
est AS (
  SELECT id,
         ROUND(SUM(CASE WHEN d > 0 AND d <= 45 THEN d ELSE 0 END))::int AS secs
    FROM steps
   GROUP BY id
)
UPDATE public.nops_maint_field_records r
   SET gps_active_s = est.secs,
       gps_active_estimated = TRUE
  FROM est
 WHERE est.id = r.id
   AND r.gps_active_s IS NULL;

SELECT COUNT(*) FILTER (WHERE gps_active_estimated IS TRUE) AS estimated_now,
       COUNT(*) FILTER (WHERE gps_active_s IS NOT NULL AND gps_active_estimated IS NOT TRUE) AS measured_by_phone,
       COUNT(*) FILTER (WHERE gps_track IS NOT NULL AND gps_active_s IS NULL) AS still_without_a_figure
  FROM public.nops_maint_field_records
 WHERE gps_track IS NOT NULL;
