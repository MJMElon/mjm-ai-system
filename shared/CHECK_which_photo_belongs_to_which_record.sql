/* ═══════════════════════════════════════════════════════════════════════
   WHICH PHOTO BELONGS TO WHICH RECORD

   The run before this one found 59 photos in the bucket that no record
   names -- on N12, N16, N16-R, N12-R, N5-R, U10, U12, U7 and U8 -- and a
   long list of walks carrying no photo at all. Those two lists are very
   often the SAME pictures seen from two sides: a photo is named after the
   day it was uploaded under, so a record whose date was corrected
   afterwards leaves its picture behind. The file then reads as orphaned
   and the record reads as unphotographed, and neither says so.

   This pairs them. For every photo of these plots that no record names,
   it looks for a record of the SAME PLOT and the SAME JOB, within 14
   days, whose walk carries no photo at all, and names the nearest one.

   Read section 3. Each line is one picture and the record it most likely
   belongs to, with how many days apart they are. NOUGHT days apart is
   the strongest answer there is: same plot, same job, same day, and the
   walk simply has no link.

   Section 4 is a picture nothing could be paired with. Section 5 is a
   recent walk with no picture anywhere near it, which is a photo that
   never reached storage.

   A plot is matched on its letters and digits, and a -R plot also asks
   for its parent. Nothing is changed by this file.
   ═══════════════════════════════════════════════════════════════════════ */

WITH named AS (
  SELECT upper(btrim(p)) AS plot
  FROM   unnest(ARRAY['U6', 'U7-R', 'U8-R', 'U10', 'U12', 'U12-R', 'U16',
                      'N1', 'N4', 'N6', 'N8', 'N9', 'N10', 'N12-R',
                      'N16-R', 'N17', 'N18', 'N19',
                      'N5-R', 'N20']) AS p
),
ask AS (
  SELECT DISTINCT pk FROM (
    SELECT translate(plot, '- ', '')                        AS pk FROM named
    UNION ALL
    SELECT translate(left(plot, length(plot) - 2), '- ', '') AS pk
    FROM   named WHERE right(plot, 2) = '-R'
  ) q
  WHERE  pk <> ''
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
link AS (
  SELECT split_part(btrim(u), '/object/public/documents/', 2)   AS obj,
         split_part(btrim(u), '/object/public/documents/', 1)   AS host
  FROM   rec c
  CROSS  JOIN LATERAL unnest(string_to_array(c.urls, ',')) AS u
  WHERE  c.urls IS NOT NULL
    AND  btrim(u) <> ''
),
site AS (
  SELECT COALESCE(max(host), '') || '/object/public/documents/' AS prefix
  FROM   link
  WHERE  host <> ''
),
walk AS (
  SELECT work_date, pk, work_type,
         min(plot_name)                                         AS plot_name,
         count(*)                                               AS records,
         count(*) FILTER (WHERE urls IS NOT NULL)               AS with_photo,
         string_agg(DISTINCT reported_by, ', ')                 AS who
  FROM   rec
  WHERE  work_date IS NOT NULL
  GROUP  BY work_date, pk, work_type
),
/* A walk of one of these plots that carries no photo on any of its
   records. This is the list a picture can be put back onto. */
gap AS (
  SELECT w.*
  FROM   walk w
  JOIN   ask a ON a.pk = w.pk
  WHERE  w.with_photo = 0
),
file AS (
  SELECT o.name,
         split_part(o.name, '/', 2)                             AS day_txt,
         split_part(split_part(o.name, '/', 3), '_', 1)         AS plot_txt,
         split_part(split_part(o.name, '/', 3), '_', 2)         AS job_txt
  FROM   storage.objects o
  WHERE  o.bucket_id = 'documents'
    AND  split_part(o.name, '/', 1) = 'maint_photos'
    AND  NOT EXISTS (SELECT 1 FROM link l WHERE l.obj = o.name)
),
/* The day is read off the folder name, so a name that is not a plain
   date is left out rather than breaking the cast. */
loose AS (
  SELECT f.name, f.day_txt, f.plot_txt, f.job_txt,
         translate(upper(f.plot_txt), '- ', '')                 AS pk,
         f.day_txt::date                                        AS day
  FROM   file f
  JOIN   ask a ON a.pk = translate(upper(f.plot_txt), '- ', '')
  WHERE  length(f.day_txt) = 10
    AND  f.day_txt LIKE '____-__-__'
),
pair AS (
  SELECT l.name,
         l.day                                                  AS file_day,
         l.plot_txt,
         l.job_txt,
         g.work_date,
         g.plot_name,
         g.records,
         g.who,
         abs(g.work_date - l.day)                               AS apart,
         row_number() OVER (PARTITION BY l.name
                            ORDER BY abs(g.work_date - l.day), g.work_date) AS rn
  FROM   loose l
  JOIN   gap  g ON g.pk = l.pk AND g.work_type = l.job_txt
  WHERE  abs(g.work_date - l.day) <= 14
),
best AS (
  SELECT * FROM pair WHERE rn = 1
)

/* ── 1. What can be put back ──────────────────────────────────────────
   Every picture on this line exists, and a record of the same plot and
   job is waiting with no photo on it. */
SELECT 1 AS ord, 'can be placed' AS part,
       CASE WHEN (SELECT count(*) FROM best) = 0
            THEN 'no loose photo of these plots pairs with a record that is missing one'
            ELSE (SELECT count(*)::text FROM best) || ' photo(s) can be put back onto '
                 || (SELECT count(*)::text FROM (SELECT DISTINCT work_date, plot_name, job_txt FROM best) d)
                 || ' record(s)' END
       AS result

UNION ALL

SELECT 2, 'plot ' || plot_txt,
       count(*)::text || ' photo(s) can be placed, '
       || count(*) FILTER (WHERE apart = 0)::text || ' of them on the SAME day'
FROM   best
GROUP  BY plot_txt

UNION ALL

/* ── 3. Each picture and the record it belongs to ─────────────────────
   The part column is the RECORD, so a record collects its pictures
   together. Nought days apart is the strongest answer. */
SELECT 3, work_date::text || '  ' || plot_name || '  ' || job_txt
          || '  (' || records::text || ' record(s))  ' || COALESCE(who, ''),
       'photo of ' || file_day::text || ', ' || apart::text || ' day(s) apart  ->  '
       || (SELECT prefix FROM site) || name
FROM   best

UNION ALL

/* ── 4. A loose picture with nothing to pair it to ────────────────────
   No record of that plot and job within 14 days is missing a photo. The
   record was deleted, or it already has one. */
SELECT 4, 'no record to put it on',
       day_txt || '  ' || plot_txt || '  ' || job_txt || '  ->  '
       || (SELECT prefix FROM site) || name
FROM   loose l
WHERE  NOT EXISTS (SELECT 1 FROM best b WHERE b.name = l.name)

UNION ALL

SELECT 5, 'no record to put it on',
       CASE WHEN (SELECT count(*) FROM loose l
                  WHERE NOT EXISTS (SELECT 1 FROM best b WHERE b.name = l.name)) = 0
            THEN 'nothing to report -- every loose photo of these plots found a record'
            ELSE (SELECT count(*)::text FROM loose l
                  WHERE NOT EXISTS (SELECT 1 FROM best b WHERE b.name = l.name))
                 || ' loose photo(s) that no record of that plot and job can take' END

UNION ALL

/* ── 6. A recent walk with no picture anywhere ────────────────────────
   Nothing in the bucket is near it, so if a photo was taken it never
   reached storage. These are the ones that are gone. */
SELECT 6, 'no photo anywhere',
       to_char(g.work_date, 'DD Mon YYYY') || '  ' || g.plot_name || '  ' || g.work_type
       || '  (' || g.records::text || ' record(s))  ' || COALESCE(g.who, '')
FROM   gap g
WHERE  g.work_date >= current_date - 45
  AND  NOT EXISTS (SELECT 1 FROM best b
                   WHERE b.work_date = g.work_date
                     AND b.plot_name = g.plot_name
                     AND b.job_txt   = g.work_type)

UNION ALL

SELECT 7, 'no photo anywhere',
       CASE WHEN (SELECT count(*) FROM gap g
                  WHERE g.work_date >= current_date - 45
                    AND NOT EXISTS (SELECT 1 FROM best b
                                    WHERE b.work_date = g.work_date
                                      AND b.plot_name = g.plot_name
                                      AND b.job_txt   = g.work_type)) = 0
            THEN 'nothing to report -- every recent walk of these plots has a photo or can be given one'
            ELSE (SELECT count(*)::text FROM gap g
                  WHERE g.work_date >= current_date - 45
                    AND NOT EXISTS (SELECT 1 FROM best b
                                    WHERE b.work_date = g.work_date
                                      AND b.plot_name = g.plot_name
                                      AND b.job_txt   = g.work_type))
                 || ' walk(s) of the last 45 days whose photo never reached the bucket' END

ORDER BY ord, part, result;
