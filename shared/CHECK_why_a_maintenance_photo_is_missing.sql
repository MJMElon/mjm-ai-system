/* ═══════════════════════════════════════════════════════════════════════
   WHY A WORK RECORD READS "No photo"

   The Field Conductor says he photographed every plot, and the Work Records
   list shows "No photo" on a part of them. The pictures were taken with the
   app camera, so there is no copy in his gallery -- which is why it matters
   which of these it is.

   The cell reads "No photo" when no phone record behind that row carries a
   link in photo_urls. THREE different things end there and they have three
   different answers:

     1. THE RECORD HAS NO LINK.
        The upload was refused and the picture was dropped. Both portals
        upload best effort per picture -- one that will not go up is left out
        rather than losing the record -- and the FC Portal says NOTHING when
        it happens. The picture is gone.

     2. THE RECORD HAS A LINK AND THE FILE IS NOT THERE.
        The link was written and the object never landed, or it was deleted
        from the bucket afterwards. Also gone, but it says where it was.

     3. THE FILE IS THERE AND NOBODY CAN SEE IT.
        The link is in the row, the object is in the bucket, and the picture
        does not load -- the documents bucket is not public, or no policy
        lets a reader have it. NOTHING IS LOST in this one: it is a setting.

   And a fourth, which is the good news if it turns up: a file sitting in the
   bucket that NO record names. The picture is safe and only the link went
   missing.

   Read section 0 first. If the bucket is not public, stop there -- that is
   case 3 and no record has lost anything.

   Nothing is changed by this file.
   ═══════════════════════════════════════════════════════════════════════ */

WITH rec AS (
  SELECT r.id,
         r.work_date,
         COALESCE(r.nursery_name, '')                            AS nursery_name,
         COALESCE(r.plot_name, '')                               AS plot_name,
         COALESCE(r.work_type, '')                               AS work_type,
         COALESCE(r.reported_by, '')                             AS reported_by,
         r.created_at,
         NULLIF(btrim(COALESCE(r.photo_urls, '')), '')           AS urls
  FROM   nops_maint_field_records r
),
link AS (
  SELECT c.id, c.work_date, c.nursery_name, c.plot_name, c.work_type,
         c.reported_by, c.created_at,
         btrim(u)                                                AS url,
         split_part(btrim(u), '/object/public/documents/', 2)    AS obj
  FROM   rec c
  CROSS  JOIN LATERAL unnest(string_to_array(c.urls, ',')) AS u
  WHERE  c.urls IS NOT NULL
    AND  btrim(u) <> ''
),
obj AS (
  SELECT name
  FROM   storage.objects
  WHERE  bucket_id = 'documents'
),
chk AS (
  SELECT l.*,
         (o.name IS NOT NULL)                                    AS file_there,
         CASE WHEN l.obj = '' THEN 'not a documents link'
              ELSE split_part(l.obj, '/', 1) END                 AS folder
  FROM   link l
  LEFT   JOIN obj o ON o.name = l.obj
),
orphan AS (
  SELECT o.name
  FROM   obj o
  WHERE  split_part(o.name, '/', 1) IN ('maint_photos', 'worker_photos')
    AND  NOT EXISTS (SELECT 1 FROM link l WHERE l.obj = o.name)
)

/* ── 0. The setup ─────────────────────────────────────────────────────
   The column has to be there, the bucket has to be there, and the bucket
   has to be PUBLIC -- the app builds a public link and nothing signs it.
   A bucket reading NOT PUBLIC is case 3 and is the whole answer. */
SELECT 0 AS ord, 'setup' AS part,
       'photo_urls column: '
       || CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns
                            WHERE table_name = 'nops_maint_field_records'
                              AND column_name = 'photo_urls')
               THEN 'there' ELSE 'MISSING -- run shared/add_maint_field_photos.sql' END
       || ' | documents bucket: '
       || COALESCE((SELECT CASE WHEN b.public THEN 'PUBLIC, anybody with the link can read'
                                ELSE 'NOT PUBLIC -- this alone makes every picture unreadable' END
                    FROM storage.buckets b WHERE b.id = 'documents'),
                   'MISSING')
       || ' | read policies naming it: '
       || (SELECT count(*)::text FROM pg_policies
           WHERE schemaname = 'storage' AND tablename = 'objects'
             AND cmd IN ('SELECT', 'ALL')
             AND position('documents' in COALESCE(qual, '')) > 0)
       AS result

UNION ALL

/* ── 1. How big it is ─────────────────────────────────────────────────
   Every field record ever, split by whether it carries a link at all.
   "no link" is case 1 -- the picture was dropped on the way up, or none
   was taken. */
SELECT 1, 'the size of it',
       (SELECT count(*)::text FROM rec) || ' field record(s) in all: '
       || (SELECT count(*)::text FROM rec WHERE urls IS NOT NULL) || ' carry a photo link, '
       || (SELECT count(*)::text FROM rec WHERE urls IS NULL)     || ' carry none'

UNION ALL

/* By month, newest first, so a month where it started can be seen. */
SELECT 2, 'by month ' || to_char(date_trunc('month', work_date), 'Mon YYYY'),
       count(*)::text || ' record(s): '
       || count(*) FILTER (WHERE urls IS NOT NULL)::text || ' with a photo, '
       || count(*) FILTER (WHERE urls IS NULL)::text     || ' with none'
FROM   rec
WHERE  work_date IS NOT NULL
GROUP  BY date_trunc('month', work_date)

UNION ALL

/* ── 3. Did the file actually land ────────────────────────────────────
   THE DECIDING LINE. maint_photos is the FC Portal, worker_photos is a
   worker phone signed in with a PIN. A link whose file is not there is
   case 2. */
SELECT 3, 'links in ' || folder,
       count(*)::text || ' link(s): '
       || count(*) FILTER (WHERE file_there)::text     || ' the file IS in the bucket, '
       || count(*) FILTER (WHERE NOT file_there)::text || ' NO file of that name'
FROM   chk
GROUP  BY folder

UNION ALL

SELECT 4, 'links in all',
       CASE WHEN (SELECT count(*) FROM chk) = 0
            THEN 'no record carries a photo link at all'
            ELSE (SELECT count(*)::text FROM chk) || ' link(s) over '
                 || (SELECT count(DISTINCT id)::text FROM chk) || ' record(s)' END

UNION ALL

/* ── 5. The links whose file is not there ─────────────────────────────
   Case 2, named. These pictures are gone and the path says which plot and
   which day they were for. */
SELECT 5, 'link with no file',
       to_char(work_date, 'DD Mon YYYY') || '  ' || plot_name || '  ' || work_type
       || '  record #' || id::text
       || CASE WHEN reported_by <> '' THEN '  by ' || reported_by ELSE '' END
       || '  ->  ' || COALESCE(NULLIF(obj, ''), url)
FROM   chk
WHERE  NOT file_there

UNION ALL

SELECT 6, 'link with no file',
       CASE WHEN (SELECT count(*) FROM chk WHERE NOT file_there) = 0
            THEN 'nothing to report -- every photo link names a file that is really in the bucket'
            ELSE (SELECT count(*)::text FROM chk WHERE NOT file_there) || ' in all' END

UNION ALL

/* ── 7. A file nobody names ───────────────────────────────────────────
   The good news case: the picture went up and the link never reached the
   record. The path carries the day and the plot it was taken for, so it
   can be put back by hand. */
SELECT 7, 'file no record names', name
FROM   orphan

UNION ALL

SELECT 8, 'file no record names',
       CASE WHEN (SELECT count(*) FROM orphan) = 0
            THEN 'nothing to report -- every photo in the bucket is named by a record'
            ELSE (SELECT count(*)::text FROM orphan)
                 || ' picture(s) in the bucket that no record points at' END

UNION ALL

/* ── 9. The records with no photo at all ──────────────────────────────
   Case 1, named, the last 120 days, newest first. This is the list to put
   in front of the conductor: these are the mornings the app has no picture
   for, whoever took one. */
SELECT 9, 'no photo on the record',
       to_char(work_date, 'DD Mon YYYY') || '  ' || nursery_name || '  ' || plot_name
       || '  ' || work_type
       || CASE WHEN reported_by <> '' THEN '  by ' || reported_by ELSE '' END
       || '  record #' || id::text
FROM   rec
WHERE  urls IS NULL
  AND  work_date >= current_date - 120

UNION ALL

SELECT 10, 'no photo on the record',
       CASE WHEN (SELECT count(*) FROM rec WHERE urls IS NULL AND work_date >= current_date - 120) = 0
            THEN 'nothing to report -- every record of the last 120 days carries a photo link'
            ELSE (SELECT count(*)::text FROM rec WHERE urls IS NULL AND work_date >= current_date - 120)
                 || ' record(s) in the last 120 days carry no photo link' END

ORDER BY ord, part, result;
