/* ═══════════════════════════════════════════════════════════════════════
   WAS THE PLOT PHOTOGRAPHED, and can the missing ones be put back

   The first check settled two things: the documents bucket is PUBLIC and
   every photo link names a file that is really there. So nothing is
   unreadable and no link is broken. What it could not tell apart is
   "nobody took a photo" from "a photo was taken and the upload was
   dropped" -- and it left 355 files in the bucket that no record names.

   This one answers both, and it asks the question the way the WORK was
   done rather than the way the records were written.

   ONE PLOT, ONE DAY, ONE JOB IS ONE WALK. Seven workers weeding U10 on
   01 Oct is SEVEN records, and the conductor takes ONE photograph. Six of
   those records are born with no photo and always were -- so counting
   records is the wrong unit, and that alone can read as two thirds of the
   month being unphotographed when every plot was in fact photographed.

   So section 1 counts the WALK. A walk with no photo on any of its
   records is a walk nobody photographed.

   Sections 4 to 6 then place every one of those 355 loose files:

     recoverable  its walk exists and carries NO photo. The picture is
                  the one that went missing, it is still in the bucket,
                  and it can be put back on the record.
     a duplicate  its walk already has a photo. The phone uploaded the
                  same press twice -- the save was retried and the second
                  attempt uploaded again under a new name. Nothing lost.
     no record    no walk of that day, plot and job exists at all. The
                  record was deleted, or the row never landed.

   Nothing is changed by this file.
   ═══════════════════════════════════════════════════════════════════════ */

WITH rec AS (
  SELECT r.id,
         r.work_date,
         COALESCE(r.nursery_name, '')                            AS nursery_name,
         COALESCE(r.plot_name, '')                               AS plot_name,
         translate(upper(COALESCE(r.plot_name, '')), '- ', '')   AS pk,
         COALESCE(r.work_type, '')                               AS work_type,
         COALESCE(r.reported_by, '')                             AS reported_by,
         NULLIF(btrim(COALESCE(r.photo_urls, '')), '')           AS urls
  FROM   nops_maint_field_records r
),
walk AS (
  SELECT work_date, pk, work_type,
         min(nursery_name)                                       AS nursery_name,
         min(plot_name)                                          AS plot_name,
         count(*)                                                AS records,
         count(*) FILTER (WHERE urls IS NOT NULL)                AS with_photo,
         string_agg(DISTINCT reported_by, ', ')                  AS who
  FROM   rec
  WHERE  work_date IS NOT NULL
  GROUP  BY work_date, pk, work_type
),
link AS (
  SELECT split_part(btrim(u), '/object/public/documents/', 2)    AS obj
  FROM   rec c
  CROSS  JOIN LATERAL unnest(string_to_array(c.urls, ',')) AS u
  WHERE  c.urls IS NOT NULL
    AND  btrim(u) <> ''
),
loose AS (
  SELECT o.name,
         split_part(o.name, '/', 2)                              AS day_txt,
         split_part(split_part(o.name, '/', 3), '_', 1)          AS plot_txt,
         split_part(split_part(o.name, '/', 3), '_', 2)          AS job_txt
  FROM   storage.objects o
  WHERE  o.bucket_id = 'documents'
    AND  split_part(o.name, '/', 1) = 'maint_photos'
    AND  NOT EXISTS (SELECT 1 FROM link l WHERE l.obj = o.name)
),
placed AS (
  SELECT f.*,
         w.records,
         w.with_photo,
         w.plot_name   AS walk_plot,
         CASE WHEN w.records IS NULL                 THEN 'no record'
              WHEN COALESCE(w.with_photo, 0) = 0     THEN 'recoverable'
              ELSE 'a duplicate' END                 AS verdict
  FROM   loose f
  LEFT   JOIN walk w
    ON   w.work_date::text = f.day_txt
   AND   w.pk = translate(upper(f.plot_txt), '- ', '')
   AND   w.work_type = f.job_txt
)

/* ── 1. The unit that matters ─────────────────────────────────────────
   One plot, one day, one job. If "walks with a photo" is most of them,
   the Field Conductor is right and the records were simply never the
   unit a photograph belongs to. */
SELECT 1 AS ord, 'every walk' AS part,
       (SELECT count(*)::text FROM walk) || ' walk(s) in all: '
       || (SELECT count(*)::text FROM walk WHERE with_photo > 0) || ' WITH a photo, '
       || (SELECT count(*)::text FROM walk WHERE with_photo = 0) || ' with none'
       AS result

UNION ALL

SELECT 2, 'by month ' || to_char(date_trunc('month', work_date), 'Mon YYYY'),
       count(*)::text || ' walk(s): '
       || count(*) FILTER (WHERE with_photo > 0)::text || ' with a photo, '
       || count(*) FILTER (WHERE with_photo = 0)::text || ' with none'
FROM   walk
GROUP  BY date_trunc('month', work_date)

UNION ALL

/* ── 3. Where the 355 loose files belong ──────────────────────────────
   RECOVERABLE is the line to read. Those pictures exist and the record
   they belong to has none. */
SELECT 3, 'loose file - ' || verdict, count(*)::text || ' file(s)'
FROM   placed
GROUP  BY verdict

UNION ALL

SELECT 4, 'loose file', CASE WHEN (SELECT count(*) FROM loose) = 0
       THEN 'nothing to report -- every photo in the bucket is named by a record'
       ELSE (SELECT count(*)::text FROM loose) || ' in all' END

UNION ALL

/* ── 5. The recoverable ones, named ───────────────────────────────────
   Day, plot, job, how many records the walk has, and the file. */
SELECT 5, 'recoverable',
       day_txt || '  ' || COALESCE(walk_plot, plot_txt) || '  ' || job_txt
       || '  (' || records::text || ' record(s), none with a photo)  ->  ' || name
FROM   placed
WHERE  verdict = 'recoverable'

UNION ALL

SELECT 6, 'recoverable',
       CASE WHEN (SELECT count(*) FROM placed WHERE verdict = 'recoverable') = 0
            THEN 'nothing to report -- no loose file belongs to a walk that is missing one'
            ELSE (SELECT count(*)::text FROM placed WHERE verdict = 'recoverable')
                 || ' picture(s) can be put back' END

UNION ALL

/* ── 7. A loose file whose walk has no record at all ──────────────────
   The record was deleted after the photo went up, or it never landed. */
SELECT 7, 'loose file, no record',
       day_txt || '  ' || plot_txt || '  ' || job_txt || '  ->  ' || name
FROM   placed
WHERE  verdict = 'no record'

UNION ALL

SELECT 8, 'loose file, no record',
       CASE WHEN (SELECT count(*) FROM placed WHERE verdict = 'no record') = 0
            THEN 'nothing to report -- every loose file has a record of that day, plot and job'
            ELSE (SELECT count(*)::text FROM placed WHERE verdict = 'no record')
                 || ' file(s) whose record is not there' END

UNION ALL

/* ── 9. Walks nobody photographed, the last 45 days ───────────────────
   This is the honest list. Nothing in the system can say whether a photo
   was taken on these and dropped, or never taken -- but no loose file
   belongs to them either, so if one was taken it did not reach storage. */
SELECT 9, 'no photo on the walk',
       to_char(work_date, 'DD Mon YYYY') || '  ' || nursery_name || '  ' || plot_name
       || '  ' || work_type || '  (' || records::text || ' record(s))  ' || who
FROM   walk
WHERE  with_photo = 0
  AND  work_date >= current_date - 45

UNION ALL

SELECT 10, 'no photo on the walk',
       CASE WHEN (SELECT count(*) FROM walk WHERE with_photo = 0 AND work_date >= current_date - 45) = 0
            THEN 'nothing to report -- every walk of the last 45 days was photographed'
            ELSE (SELECT count(*)::text FROM walk WHERE with_photo = 0 AND work_date >= current_date - 45)
                 || ' walk(s) in the last 45 days carry no photo on any record' END

ORDER BY ord, part, result;
