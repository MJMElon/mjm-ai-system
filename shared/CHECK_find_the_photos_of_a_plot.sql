/* ═══════════════════════════════════════════════════════════════════════
   FIND THE PHOTOS OF A PLOT

   Name the plots on the ONE line below and run it. Every photo the
   documents bucket holds for them comes back, with the day, the job, a
   full link you can open, and what the records say about it.

   The link prefix is taken off a photo url a record already carries, so
   there is nothing to look up and nothing to paste in but the plots.

   The last column is the one to read:

     on a record      the picture is already attached and shows on the
                      Work Records list.
     RECOVERABLE      the walk exists and no record of it carries a
                      photo. This is the picture that went missing.
     a duplicate      that walk already has a photo on a record, so this
                      file is a second upload of the same press.
     no record        no record of that day, plot and job exists.

   A plot is matched on its letters and digits, so B3-R, b3r and B3 - R
   all find the same plot. Nothing is changed by this file.
   ═══════════════════════════════════════════════════════════════════════ */

WITH named AS (
  SELECT upper(btrim(p)) AS plot
  FROM   unnest(ARRAY['U6', 'U7-R', 'U8-R', 'U10', 'U12', 'U12-R', 'U16',
                      'N1', 'N4', 'N6', 'N8', 'N9', 'N10', 'N12-R',
                      'N16-R', 'N17', 'N18', 'N19',
                      'N5-R', 'N20']) AS p
),
/* A -R PLOT IS WALKED WITH ITS PARENT, so the photo is often on the
   parent. The office own words on one of these rows: N5-R PxD do
   together with N5. Asking for N5-R therefore asks for N5 as well, and
   the plot column of each file says which of the two it is. */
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
         translate(upper(COALESCE(r.plot_name, '')), '- ', '')  AS pk,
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
         split_part(split_part(o.name, '/', 3), '_', 1)         AS plot_txt,
         split_part(split_part(o.name, '/', 3), '_', 2)         AS job_txt,
         EXISTS (SELECT 1 FROM link l WHERE l.obj = o.name)     AS attached
  FROM   storage.objects o
  WHERE  o.bucket_id = 'documents'
    AND  split_part(o.name, '/', 1) = 'maint_photos'
),
hit AS (
  SELECT f.*,
         w.records,
         w.with_photo,
         w.who,
         CASE WHEN f.attached                            THEN 'on a record'
              WHEN w.records IS NULL                     THEN 'no record'
              WHEN COALESCE(w.with_photo, 0) = 0         THEN 'RECOVERABLE'
              ELSE 'a duplicate' END                     AS verdict
  FROM   file f
  JOIN   ask a ON a.pk = translate(upper(f.plot_txt), '- ', '')
  LEFT   JOIN walk w
    ON   w.work_date::text = f.day_txt
   AND   w.pk = translate(upper(f.plot_txt), '- ', '')
   AND   w.work_type = f.job_txt
)

/* ── 1. What was found ────────────────────────────────────────────────
   A plot asked for and not on this line has no photo in the bucket at
   all, whatever its records say. */
SELECT 1 AS ord, 'found' AS part,
       CASE WHEN (SELECT count(*) FROM hit) = 0
            THEN 'no photo in the bucket for any plot named above'
            ELSE (SELECT count(*)::text FROM hit) || ' photo(s) over '
                 || (SELECT count(DISTINCT plot_txt)::text FROM hit) || ' plot(s)' END
       AS result

UNION ALL

SELECT 2, 'plot ' || plot_txt,
       count(*)::text || ' photo(s): '
       || count(*) FILTER (WHERE verdict = 'on a record')::text || ' on a record, '
       || count(*) FILTER (WHERE verdict = 'RECOVERABLE')::text || ' RECOVERABLE, '
       || count(*) FILTER (WHERE verdict = 'a duplicate')::text || ' duplicate, '
       || count(*) FILTER (WHERE verdict = 'no record')::text || ' with no record'
FROM   hit
GROUP  BY plot_txt

UNION ALL

/* ── 3. Every photo, with the link to open it ─────────────────────────
   Day, plot, job, who the records name, the verdict, and the link. */
SELECT 3, day_txt || '  ' || plot_txt || '  ' || job_txt,
       verdict
       || CASE WHEN who IS NOT NULL THEN '  (' || who || ')' ELSE '' END
       || '  ->  ' || (SELECT prefix FROM site) || name
FROM   hit

UNION ALL

/* ── 4. A walk of these plots with no photo anywhere ──────────────────
   Nothing in the bucket for it either, so if a photo was taken it never
   reached storage. */
SELECT 4, 'no photo at all',
       to_char(w.work_date, 'DD Mon YYYY') || '  ' || w.pk || '  ' || w.work_type
       || '  (' || w.records::text || ' record(s))  ' || COALESCE(w.who, '')
FROM   walk w
JOIN   ask a ON a.pk = w.pk
WHERE  w.with_photo = 0
  AND  NOT EXISTS (SELECT 1 FROM hit h
                   WHERE h.day_txt = w.work_date::text
                     AND translate(upper(h.plot_txt), '- ', '') = w.pk
                     AND h.job_txt = w.work_type)

UNION ALL

SELECT 5, 'no photo at all',
       CASE WHEN (SELECT count(*) FROM walk w JOIN ask a ON a.pk = w.pk
                  WHERE w.with_photo = 0
                    AND NOT EXISTS (SELECT 1 FROM hit h
                                    WHERE h.day_txt = w.work_date::text
                                      AND translate(upper(h.plot_txt), '- ', '') = w.pk
                                      AND h.job_txt = w.work_type)) = 0
            THEN 'nothing to report -- every walk of these plots has a photo somewhere'
            ELSE 'these walks have no photo on a record and none in the bucket' END

ORDER BY ord, part, result;
