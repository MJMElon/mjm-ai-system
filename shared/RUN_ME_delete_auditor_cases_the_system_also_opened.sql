-- RUN_ME_delete_auditor_cases_the_system_also_opened.sql
--
-- Since 3 December 2026 the database opens a Nelos case by itself when a
-- maintenance audit is Unsatisfactory (raised_by is Maintenance audit (system)).
-- The Main Nursery Auditor went on opening the same cases by hand as well
-- (category Audit Plot), so most plots carry two cases for one finding.
-- This deletes the HAND-OPENED copy and keeps the system case, which carries
-- the audit, the workers and the photo.
--
-- A hand-opened case counts as a copy only when ALL of these hold:
--   raised by Main Nursery Auditor
--   opened on or after 1 December 2026, when the system cases started
--   a system case exists for the same nursery, the same plot and the same job
--   (merumput or weeding is Weeding, interrow is Interrow Spray)
--   the two were opened within 10 days of each other
-- Plots are compared without the dash, the space or a leading zero,
-- so B01 and B1 and B6-R and B6R are the same plot.
--
-- Kept and NOT touched: the November cases, and any hand-opened case with
-- no system case of the same plot and job. Their comments go with a deleted
-- case (the comments table deletes with its case). Safe to run twice:
-- a second run finds nothing.
--
-- WHAT A GOOD RESULT LOOKS LIKE: deleted N on the first run and 0 after,
-- kept lists the hand-opened cases left, each with the reason.

CREATE OR REPLACE VIEW public.tmp_nelos_dup_auditor_cases AS
WITH norm AS (
  SELECT c.id, c.case_no, c.raised_by, c.status,
         upper(replace(coalesce(c.nursery_name, ''), ' ', '')) AS nk,
         (c.created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date AS d,
         CASE WHEN substr(upper(replace(replace(coalesce(c.plot_name, ''), '-', ''), ' ', '')), 2, 1) = '0'
              THEN left(upper(replace(replace(coalesce(c.plot_name, ''), '-', ''), ' ', '')), 1)
                   || substr(upper(replace(replace(coalesce(c.plot_name, ''), '-', ''), ' ', '')), 3)
              ELSE upper(replace(replace(coalesce(c.plot_name, ''), '-', ''), ' ', '')) END AS pk,
         CASE WHEN coalesce(c.description, '') || coalesce(c.title, '') ILIKE '%interrow%' THEN 'Interrow Spray'
              WHEN coalesce(c.description, '') || coalesce(c.title, '') ILIKE '%merumput%'
                OR coalesce(c.description, '') || coalesce(c.title, '') ILIKE '%weeding%' THEN 'Weeding'
              WHEN coalesce(c.description, '') || coalesce(c.title, '') ILIKE '%manur%' THEN 'Manuring'
              WHEN coalesce(c.description, '') || coalesce(c.title, '') ILIKE '%P & D%' THEN 'P & D Spraying'
         END AS job
    FROM public.nelos_cases c
   WHERE c.raised_by IN ('Main Nursery Auditor', 'Maintenance audit (system)')
)
SELECT m.id, m.case_no, m.d, m.pk, m.job,
       (SELECT s.case_no FROM norm s
         WHERE s.raised_by = 'Maintenance audit (system)'
           AND s.nk = m.nk AND s.pk = m.pk AND s.job = m.job
           AND abs(s.d - m.d) <= 10
         ORDER BY abs(s.d - m.d), s.id LIMIT 1) AS system_case
  FROM norm m
 WHERE m.raised_by = 'Main Nursery Auditor'
   AND m.d >= DATE '2026-12-01'
   AND m.pk <> '' AND m.job IS NOT NULL;

DO $$
DECLARE n INT;
BEGIN
  PERFORM set_config('mjm.dup_list', COALESCE((SELECT string_agg(case_no || ' (system ' || system_case || ')', ', ' ORDER BY case_no)
                                                 FROM public.tmp_nelos_dup_auditor_cases WHERE system_case IS NOT NULL), ''), false);
  DELETE FROM public.nelos_cases
   WHERE id IN (SELECT id FROM public.tmp_nelos_dup_auditor_cases WHERE system_case IS NOT NULL);
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('mjm.dup_n', n::text, false);
END
$$;

DROP VIEW public.tmp_nelos_dup_auditor_cases;

SELECT 'deleted' AS what, current_setting('mjm.dup_n') AS result
UNION ALL
SELECT 'deleted cases', current_setting('mjm.dup_list')
UNION ALL
SELECT 'kept ' || c.case_no,
       (c.created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date::text || ' ' || coalesce(c.plot_name, 'no plot') || ' '
       || CASE WHEN (c.created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date < DATE '2026-12-01'
               THEN 'before the system cases started' ELSE 'no system case for this plot and job' END
  FROM public.nelos_cases c
 WHERE c.raised_by = 'Main Nursery Auditor';
