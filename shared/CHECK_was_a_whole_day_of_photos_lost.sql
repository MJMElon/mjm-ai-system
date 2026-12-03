/* ═══════════════════════════════════════════════════════════════════════
   WAS A WHOLE DAY OF PHOTOS LOST

   Every row the office asked about on 10 Nov 2026 reads NEVER UPLOADED --
   the record is there with a name on it and the bucket holds nothing for
   that day. Across the eighteen plots they listed, 379 files sit in
   November and not one of them is the 10th.

   So the question is whether that is six plots going wrong or ONE DAY
   going wrong, and the difference matters: a whole day means the upload
   was broken, not that the Field Conductor skipped the photos.

   Section 2 is November day by day -- records keyed, records carrying a
   photo, and files in the bucket. A day with records and NOUGHT files is
   the shape being looked for.

   Section 3 asks it of every day since 01 Sep rather than only the one
   the office noticed, because a day that went wrong once probably went
   wrong more than once, and a list with one date on it puts somebody
   back to opening days one at a time.

   Both folders are counted apart: maint_photos is the Field Conductor
   portal and worker_photos is a worker phone signed in with a PIN, so a
   day where one worked and the other did not says which app it was.
   Nothing is changed by this file.
   ═══════════════════════════════════════════════════════════════════════ */

WITH rec AS (
  SELECT r.work_date,
         COALESCE(r.plot_name, '')                              AS plot_name,
         COALESCE(r.work_type, '')                              AS work_type,
         COALESCE(r.reported_by, '')                            AS reported_by,
         NULLIF(btrim(COALESCE(r.photo_urls, '')), '')          AS urls
  FROM   nops_maint_field_records r
  WHERE  r.work_date IS NOT NULL
),
/* The Field Conductor portal files a photo under the WORK DAY, so these
   are counted by the folder name. */
obj AS (
  SELECT split_part(o.name, '/', 2)                             AS day_txt
  FROM   storage.objects o
  WHERE  o.bucket_id = 'documents'
    AND  split_part(o.name, '/', 1) = 'maint_photos'
    AND  length(split_part(o.name, '/', 2)) = 10
    AND  split_part(o.name, '/', 2) LIKE '____-__-__'
),
/* A WORKER PHONE PHOTO CARRIES NO DATE AT ALL. Its folder is the upload
   TICKET -- worker_photos/<ticket>/ -- so the date test above excludes
   every one of them, and the first version of this file counted them with
   it: the worker phone column read NOUGHT on every day of the year, which
   is no evidence either way. They are counted here by the day the file
   was UPLOADED, in Malaysian time. */
wkobj AS (
  SELECT (o.created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date  AS day
  FROM   storage.objects o
  WHERE  o.bucket_id = 'documents'
    AND  split_part(o.name, '/', 1) = 'worker_photos'
),
pic AS (
  SELECT day, sum(fc)::int AS fc_files, sum(wk)::int AS wk_files
  FROM ( SELECT day_txt::date AS day, 1 AS fc, 0 AS wk FROM obj
         UNION ALL
         SELECT day,             0 AS fc, 1 AS wk FROM wkobj ) AS each_file
  GROUP  BY day
),
byday AS (
  SELECT d.day,
         (SELECT count(*) FROM rec r WHERE r.work_date = d.day)                        AS records,
         (SELECT count(*) FROM rec r WHERE r.work_date = d.day AND r.urls IS NOT NULL) AS with_photo,
         COALESCE(p.fc_files, 0)                                                       AS fc_files,
         COALESCE(p.wk_files, 0)                                                       AS wk_files
  FROM   generate_series('2026-09-01'::date, current_date, interval '1 day') AS d(day)
  LEFT   JOIN pic p ON p.day = d.day::date
)

/* ── 1. The day the office noticed ────────────────────────────────────── */
SELECT 1 AS ord, '10 Nov 2026' AS part,
       (SELECT records::text FROM byday WHERE day = '2026-11-10') || ' record(s) keyed, '
       || (SELECT with_photo::text FROM byday WHERE day = '2026-11-10') || ' carrying a photo, '
       || (SELECT fc_files::text FROM byday WHERE day = '2026-11-10')
       || ' file(s) in the bucket from the FC portal and '
       || (SELECT wk_files::text FROM byday WHERE day = '2026-11-10')
       || ' from a worker phone'
       AS result

UNION ALL

/* ── 2. November, day by day ──────────────────────────────────────────── */
SELECT 2, to_char(day, 'YYYY-MM-DD') || '  ' || to_char(day, 'Dy'),
       records::text || ' record(s), ' || with_photo::text || ' with a photo, '
       || fc_files::text || ' file(s)'
       || CASE WHEN wk_files > 0 THEN ' (plus ' || wk_files::text || ' from a worker phone)' ELSE '' END
       || CASE WHEN records > 0 AND fc_files = 0 AND wk_files = 0
               THEN '   <-- NO PHOTO AT ALL THAT DAY' ELSE '' END
FROM   byday
WHERE  day >= '2026-11-01' AND day <= '2026-11-30'

UNION ALL

/* ── 3. Every day since 01 Sep with work keyed and NO photo anywhere ──── */
SELECT 3, 'a day with no photo at all',
       to_char(day, 'DD Mon YYYY') || '  ' || to_char(day, 'Day')
       || '  ' || records::text || ' record(s) keyed, nothing in the bucket'
FROM   byday
WHERE  records > 0 AND fc_files = 0 AND wk_files = 0

UNION ALL

SELECT 4, 'a day with no photo at all',
       CASE WHEN (SELECT count(*) FROM byday
                  WHERE records > 0 AND fc_files = 0 AND wk_files = 0) = 0
            THEN 'nothing to report -- every day with work keyed has at least one photo in the bucket'
            ELSE (SELECT count(*)::text FROM byday
                  WHERE records > 0 AND fc_files = 0 AND wk_files = 0)
                 || ' day(s) since 01 Sep where work was keyed and no photo reached the bucket' END

UNION ALL

/* ── 5. What 10 Nov holds, plot by plot ──────────────────────────────────
   The work that was keyed that day, so the size of it is on the screen
   rather than taken on trust. */
SELECT 5, '10 Nov 2026  ' || plot_name || '  ' || work_type,
       count(*)::text || ' record(s)  ' || COALESCE(string_agg(DISTINCT reported_by, ', '), '')
       || CASE WHEN count(*) FILTER (WHERE urls IS NOT NULL) > 0
               THEN '  (has a photo)' ELSE '  (no photo)' END
FROM   rec
WHERE  work_date = '2026-11-10'
GROUP  BY plot_name, work_type

UNION ALL

SELECT 6, '10 Nov 2026 in all',
       CASE WHEN (SELECT count(*) FROM rec WHERE work_date = '2026-11-10') = 0
            THEN 'nothing to report -- no work was keyed on 10 Nov at all'
            ELSE (SELECT count(*)::text FROM rec WHERE work_date = '2026-11-10')
                 || ' record(s) over '
                 || (SELECT count(*)::text FROM
                     (SELECT DISTINCT plot_name, work_type FROM rec
                      WHERE work_date = '2026-11-10') d)
                 || ' plot and job pair(s)' END

ORDER BY ord, part, result;
