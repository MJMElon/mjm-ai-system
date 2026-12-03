/* ═══════════════════════════════════════════════════════════════════════
   WHAT HAPPENED TO THE ROWS THE OFFICE ASKED ABOUT

   The restore put 28 photos back onto 9 records and not one of them was a
   row the office had sent in. This answers why, one row at a time, off
   the data rather than off a reading of the code.

   Name the rows on the VALUES list below -- plot, day, job -- exactly as
   the Work Records list shows them. The job is pd, manuring, weeding or
   interrow.

   Section 2 gives one line per row asked, and the last part of it is the
   answer:

     ALREADY HAS A PHOTO   a record of that day carries a link. The cell
                           should not be reading No photo, so look again.
     CAN BE PUT BACK       the record is there with no photo and a file is
                           waiting. The restore should have taken it, so
                           if this appears, run the restore again.
     NEVER UPLOADED        the record is there, it has no photo, and the
                           bucket holds nothing for that day, plot and
                           job. The picture did not reach storage.
     NO RECORD THAT DAY    no record of that day, plot and job exists at
                           all. Section 3 then shows which days that plot
                           and job DOES have records on, so the day the
                           record really carries can be read off it.

   Section 4 is every photo the bucket holds for those plots in that
   month, whatever day it is under, so a plot is never reported empty
   when it is not. Nothing is changed by this file.
   ═══════════════════════════════════════════════════════════════════════ */

WITH asked (plot, day, job) AS (
  VALUES ('U6',    '2026-11-28'::date, 'interrow'),
         ('U7-R',  '2026-11-17'::date, 'weeding'),
         ('U8-R',  '2026-11-21'::date, 'pd'),
         ('U8-R',  '2026-11-18'::date, 'weeding'),
         ('U10',   '2026-11-07'::date, 'pd'),
         ('U12',   '2026-11-07'::date, 'pd'),
         ('U12-R', '2026-11-07'::date, 'pd'),
         ('U12-R', '2026-11-17'::date, 'weeding'),
         ('U16',   '2026-11-13'::date, 'pd'),
         ('N1',    '2026-11-10'::date, 'pd'),
         ('N4',    '2026-11-10'::date, 'pd'),
         ('N6',    '2026-11-21'::date, 'pd'),
         ('N8',    '2026-11-10'::date, 'pd'),
         ('N9',    '2026-11-18'::date, 'manuring'),
         ('N10',   '2026-11-10'::date, 'pd'),
         ('N10',   '2026-11-06'::date, 'manuring'),
         ('N12-R', '2026-11-10'::date, 'pd'),
         ('N12-R', '2026-11-06'::date, 'manuring'),
         ('N16-R', '2026-11-10'::date, 'pd'),
         ('N17',   '2026-11-10'::date, 'pd'),
         ('N17',   '2026-11-06'::date, 'manuring'),
         ('N18',   '2026-11-10'::date, 'pd'),
         ('N19',   '2026-11-05'::date, 'manuring'),
         ('N5-R',  '2026-11-06'::date, 'pd'),
         ('N20',   '2026-11-05'::date, 'pd')
),
ask AS (
  SELECT plot, day, job, translate(upper(plot), '- ', '') AS pk FROM asked
),
rec AS (
  SELECT r.work_date,
         COALESCE(r.plot_name, '')                              AS plot_name,
         translate(upper(COALESCE(r.plot_name, '')), '- ', '')   AS pk,
         COALESCE(r.work_type, '')                              AS work_type,
         COALESCE(r.reported_by, '')                            AS reported_by,
         NULLIF(btrim(COALESCE(r.photo_urls, '')), '')          AS urls
  FROM   nops_maint_field_records r
),
walk AS (
  SELECT work_date, pk, work_type,
         count(*)                                               AS records,
         count(*) FILTER (WHERE urls IS NOT NULL)               AS with_photo,
         string_agg(DISTINCT reported_by, ', ')                 AS who
  FROM   rec
  WHERE  work_date IS NOT NULL
  GROUP  BY work_date, pk, work_type
),
file AS (
  SELECT o.name,
         split_part(o.name, '/', 2)                             AS day_txt,
         translate(upper(split_part(split_part(o.name, '/', 3), '_', 1)), '- ', '') AS pk,
         split_part(split_part(o.name, '/', 3), '_', 2)         AS job_txt
  FROM   storage.objects o
  WHERE  o.bucket_id = 'documents'
    AND  split_part(o.name, '/', 1) = 'maint_photos'
    AND  length(split_part(o.name, '/', 2)) = 10
    AND  split_part(o.name, '/', 2) LIKE '____-__-__'
),
line AS (
  SELECT a.plot, a.day, a.job, a.pk,
         COALESCE(w.records, 0)                                 AS records,
         COALESCE(w.with_photo, 0)                              AS with_photo,
         w.who,
         (SELECT count(*) FROM file f
          WHERE f.pk = a.pk AND f.job_txt = a.job
            AND f.day_txt = a.day::text)                        AS files_that_day,
         CASE WHEN w.records IS NULL                   THEN 'NO RECORD THAT DAY'
              WHEN COALESCE(w.with_photo, 0) > 0       THEN 'ALREADY HAS A PHOTO'
              WHEN (SELECT count(*) FROM file f
                    WHERE f.pk = a.pk AND f.job_txt = a.job
                      AND f.day_txt = a.day::text) > 0 THEN 'CAN BE PUT BACK'
              ELSE 'NEVER UPLOADED' END                         AS answer
  FROM   ask a
  LEFT   JOIN walk w
    ON   w.work_date = a.day AND w.pk = a.pk AND w.work_type = a.job
)

/* ── 1. The four answers, counted ─────────────────────────────────────── */
SELECT 1 AS ord, 'in all' AS part,
       (SELECT count(*)::text FROM line) || ' row(s) asked: '
       || (SELECT count(*)::text FROM line WHERE answer = 'ALREADY HAS A PHOTO')
       || ' already have one, '
       || (SELECT count(*)::text FROM line WHERE answer = 'CAN BE PUT BACK')
       || ' can be put back, '
       || (SELECT count(*)::text FROM line WHERE answer = 'NEVER UPLOADED')
       || ' never uploaded, '
       || (SELECT count(*)::text FROM line WHERE answer = 'NO RECORD THAT DAY')
       || ' have no record that day'
       AS result

UNION ALL

/* ── 2. One line per row asked ────────────────────────────────────────── */
SELECT 2, to_char(day, 'DD Mon') || '  ' || plot || '  ' || job,
       records::text || ' record(s), '
       || with_photo::text || ' with a photo, '
       || files_that_day::text || ' file(s) in the bucket that day  ->  '
       || answer
       || CASE WHEN who IS NOT NULL THEN '  (' || who || ')' ELSE '' END
FROM   line

UNION ALL

/* ── 3. For a row with NO RECORD that day: which days DO have one ─────
   Same plot, same job, same month. This is where the day the record
   really carries can be read off. */
SELECT 3, to_char(l.day, 'DD Mon') || '  ' || l.plot || '  ' || l.job,
       'the records of this plot and job that month are on: '
       || COALESCE((SELECT string_agg(to_char(w.work_date, 'DD Mon') || ' (' || w.records::text || ')',
                                      ', ' ORDER BY w.work_date)
                    FROM walk w
                    WHERE w.pk = l.pk AND w.work_type = l.job
                      AND w.work_date >= date_trunc('month', l.day)::date
                      AND w.work_date <  (date_trunc('month', l.day) + interval '1 month')::date),
                   'NO record of this plot and job in the whole month')
FROM   line l
WHERE  l.answer = 'NO RECORD THAT DAY'

UNION ALL

SELECT 4, 'no record that day',
       CASE WHEN (SELECT count(*) FROM line WHERE answer = 'NO RECORD THAT DAY') = 0
            THEN 'nothing to report -- every row asked has a record of its own day'
            ELSE (SELECT count(*)::text FROM line WHERE answer = 'NO RECORD THAT DAY')
                 || ' row(s)' END

UNION ALL

/* ── 5. Every photo the bucket holds for these plots that month ───────
   Whatever day it is filed under, so a plot is never reported empty
   when it is not. */
SELECT 5, 'bucket holds, plot ' || f.pk,
       f.day_txt || '  ' || f.job_txt || '  ' || count(*)::text || ' file(s)'
FROM   file f
WHERE  f.pk IN (SELECT pk FROM ask)
  AND  f.day_txt >= '2026-11-01'
  AND  f.day_txt <= '2026-11-30'
GROUP  BY f.pk, f.day_txt, f.job_txt

UNION ALL

SELECT 6, 'bucket holds',
       CASE WHEN (SELECT count(*) FROM file f
                  WHERE f.pk IN (SELECT pk FROM ask)
                    AND f.day_txt >= '2026-11-01' AND f.day_txt <= '2026-11-30') = 0
            THEN 'nothing to report -- the bucket holds no photo at all for these plots in November'
            ELSE (SELECT count(*)::text FROM file f
                  WHERE f.pk IN (SELECT pk FROM ask)
                    AND f.day_txt >= '2026-11-01' AND f.day_txt <= '2026-11-30')
                 || ' file(s) for these plots in November' END

ORDER BY ord, part, result;
