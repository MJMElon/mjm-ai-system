-- WHICH WAITING RECORDS THE OFFICE IS HIDING, AND WHICH OF THOSE IT SHOULD NOT BE.
--
-- The Work Record page leaves a waiting submission off its list when an
-- ALREADY VERIFIED record covers the same morning. That rule compares four
-- things and four only: the day, the plot, the job, and the worker.
--
-- THE OFFICE SETTLED WHAT THE RULE SHOULD BE, in their own words: as long as
-- the DAY, the WORKER and the ROUND agree it is the same work, and the
-- chemical follows whatever the operation row says. So a phone sending a
-- chemical that reads differently from the office row is NOT a second job --
-- that half of the current rule is right and stays.
--
-- WHAT THE RULE DOES NOT COMPARE IS THE ROUND. So two rounds of one job, on
-- one plot, by one worker, on one day, read as a single morning and the
-- second is hidden. Interrow Spraying is where that would bite: Round 1 and
-- Round 2 are two rounds and two capacities, and only the verified one is
-- credited.
--
-- READ THE DIFFERENT ROUND SECTION FIRST. That is the only one that is a
-- fault. Everything under SAME ROUND is the rule doing its job, whatever the
-- chemical says.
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
    -- The round, read the way the page reads it: the week the phone sent,
    -- else the week block the work day falls in.
    coalesce(r.week_no, least(4, ceil(extract(day from r.work_date) / 7.0))::int) AS wk,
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
    p.wk            AS waiting_round,
    v.chemical      AS verified_chemical,
    v.wk            AS verified_round,
    (p.wk = v.wk)                            AS same_round,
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
    min(waiting_round)    AS waiting_round,
    bool_or(same_round)   AS any_same_round,
    bool_or(same_chem)    AS any_same_chem,
    min(verified_chemical) FILTER (WHERE NOT same_round) AS other_chemical,
    min(verified_round)    FILTER (WHERE NOT same_round) AS other_round
  FROM hit
  GROUP BY waiting_id
)
SELECT 1 AS ord, 'SUMMARY' AS kind,
       NULL::text AS record, NULL::text AS day, NULL::text AS plot,
       NULL::text AS job, NULL::text AS worker,
       NULL::text AS round, NULL::text AS waiting_chemical,
       NULL::text AS the_verified_chemical,
       (SELECT count(*) FROM pend)::text || ' waiting, '
       || (SELECT count(*) FROM one)::text || ' hidden by this rule, '
       || (SELECT count(*) FROM one WHERE NOT any_same_round)::text
       || ' of them on a DIFFERENT round' AS note
UNION ALL
SELECT 2, 'DIFFERENT ROUND - two rounds read as one',
       one.waiting_id::text, to_char(one.work_date, 'DD Mon YYYY'),
       one.plot_name, one.job, one.waiting_by,
       'round ' || one.waiting_round::text || ' vs round ' || one.other_round::text,
       one.waiting_chemical, one.other_chemical,
       'this one is on no office screen - the only fault on this result'
FROM one WHERE NOT any_same_round
UNION ALL
SELECT 2, 'DIFFERENT ROUND - two rounds read as one',
       NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'nothing to report'
WHERE NOT EXISTS (SELECT 1 FROM one WHERE NOT any_same_round)
UNION ALL
SELECT 3, 'SAME ROUND - correctly hidden',
       one.waiting_id::text, to_char(one.work_date, 'DD Mon YYYY'),
       one.plot_name, one.job, one.waiting_by,
       'round ' || one.waiting_round::text, one.waiting_chemical, NULL,
       CASE WHEN any_same_chem
            THEN 'the same morning sent twice'
            ELSE 'same round, the chemical name only reads differently' END
FROM one WHERE any_same_round
UNION ALL
SELECT 3, 'SAME ROUND - correctly hidden',
       NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'nothing to report'
WHERE NOT EXISTS (SELECT 1 FROM one WHERE any_same_round)
ORDER BY 1, 5, 4;
