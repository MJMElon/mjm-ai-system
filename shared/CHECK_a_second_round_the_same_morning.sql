-- WHICH WAITING RECORDS THE OFFICE IS HIDING, AND WHICH OF THOSE IT SHOULD NOT BE.
--
-- The Work Record page leaves a waiting submission off its list when an
-- ALREADY VERIFIED record covers the same morning. That rule compares four
-- things and four only: the day, the plot, the job, and the worker. The
-- CHEMICAL is not one of them.
--
-- So two rounds of one job, on one plot, by one worker, on one day, with
-- DIFFERENT chemicals read as a single morning. Interrow Spraying is where
-- that bites: Round 1 is Monex and Round 2 is Acosta, two rounds and two
-- capacities, and only the verified one is credited. The second is on no
-- office screen at all, while the Field Conductor portal goes on holding a
-- card for it.
--
-- Read the SAME CHEMICAL lines first: those are the rule doing its job, a
-- Field Conductor who keyed a crew morning and the phone sending the same
-- morning up again. Then read DIFFERENT CHEMICAL. Every one of those is a
-- round nobody in the office can see.
--
-- TWO THINGS THIS IS BLUNTER ABOUT THAN THE PAGE, both in the safe direction
-- of naming a row rather than missing one. The plot key drops spaces and
-- punctuation rather than keeping letters and digits only, and the job falls
-- back to work_type where jenis is blank.
--
-- Read only. Nothing is written. Safe to run as often as you like.
--
-- WHAT A GOOD RESULT LOOKS LIKE: the first row reads 0 on a different
-- chemical. Anything above 0 is work waiting that no office screen mentions.
WITH f AS (
  SELECT
    r.id,
    r.work_date,
    r.plot_name,
    r.chemical,
    r.reported_by,
    r.worked_by,
    r.verified_at,
    r.rejected_at,
    upper(translate(coalesce(r.plot_name, ''), ' -_/().,', ''))      AS pk,
    coalesce(nullif(btrim(coalesce(r.jenis, '')), ''), coalesce(r.work_type, '')) AS job,
    lower(btrim(coalesce(r.reported_by, '')))                        AS me,
    -- The chemical as the app compares it: the leading Round N label taken
    -- off the front, then letters and digits. A phone sends Acosta 120mL
    -- where the office row reads Round 2: Acosta 120mL, and those are one
    -- chemical rather than two.
    upper(translate(
      CASE
        WHEN upper(coalesce(r.chemical, '')) LIKE 'ROUND %'
         AND position(':' in coalesce(r.chemical, '')) > 0
        THEN substr(r.chemical, position(':' in r.chemical) + 1)
        ELSE coalesce(r.chemical, '')
      END, ' -_/().,+:', ''))                                        AS ck
  FROM nops_maint_field_records r
),
pend AS (SELECT * FROM f WHERE verified_at IS NULL AND rejected_at IS NULL),
ver  AS (SELECT * FROM f WHERE verified_at IS NOT NULL),
hit AS (
  SELECT
    p.id            AS waiting_id,
    p.work_date,
    p.plot_name,
    p.job,
    p.reported_by   AS waiting_by,
    p.chemical      AS waiting_chemical,
    v.chemical      AS verified_chemical,
    -- A blank on either side is no answer, so it is not a difference either.
    (p.ck = v.ck OR p.ck = '' OR v.ck = '')  AS same_chem
  FROM pend p
  JOIN ver v
    ON  v.work_date = p.work_date
    AND v.pk        = p.pk
    AND v.job       = p.job
    AND v.id       <> p.id
    AND (
      v.me = p.me
      OR EXISTS (
        SELECT 1
        FROM unnest(string_to_array(lower(coalesce(v.worked_by, '')), ',')) AS n
        WHERE btrim(n) = p.me AND btrim(n) <> ''
      )
    )
),
-- One line per waiting record. A record several verified ones cover is only
-- wrongly hidden when NONE of them shares its chemical.
one AS (
  SELECT
    waiting_id,
    min(work_date)        AS work_date,
    min(plot_name)        AS plot_name,
    min(job)              AS job,
    min(waiting_by)       AS waiting_by,
    min(waiting_chemical) AS waiting_chemical,
    bool_or(same_chem)    AS any_same,
    min(verified_chemical) FILTER (WHERE NOT same_chem) AS other_chemical
  FROM hit
  GROUP BY waiting_id
)
SELECT 1 AS ord, 'SUMMARY' AS kind,
       NULL::text AS record, NULL::text AS day, NULL::text AS plot,
       NULL::text AS job, NULL::text AS worker,
       NULL::text AS waiting_chemical, NULL::text AS the_verified_chemical,
       (SELECT count(*) FROM pend)::text || ' waiting, '
       || (SELECT count(*) FROM one)::text || ' hidden by this rule, '
       || (SELECT count(*) FROM one WHERE NOT any_same)::text
       || ' of them on a DIFFERENT chemical' AS note
UNION ALL
SELECT 2, 'DIFFERENT CHEMICAL - this one is invisible',
       one.waiting_id::text, to_char(one.work_date, 'DD Mon YYYY'),
       one.plot_name, one.job, one.waiting_by,
       one.waiting_chemical, one.other_chemical,
       'ask the conductor to verify it, then it reaches the row'
FROM one WHERE NOT any_same
UNION ALL
SELECT 2, 'DIFFERENT CHEMICAL - this one is invisible',
       NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'nothing to report'
WHERE NOT EXISTS (SELECT 1 FROM one WHERE NOT any_same)
UNION ALL
SELECT 3, 'SAME CHEMICAL - correctly hidden',
       one.waiting_id::text, to_char(one.work_date, 'DD Mon YYYY'),
       one.plot_name, one.job, one.waiting_by,
       one.waiting_chemical, NULL,
       'the same morning sent twice, which is what the rule is for'
FROM one WHERE any_same
UNION ALL
SELECT 3, 'SAME CHEMICAL - correctly hidden',
       NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'nothing to report'
WHERE NOT EXISTS (SELECT 1 FROM one WHERE any_same)
ORDER BY 1, 5, 4;
