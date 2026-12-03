/* ═══════════════════════════════════════════════════════════════════════
   CAN A WORKER PHONE TAKE A PHOTO AT ALL

   10 Nov 2026 has 15 records keyed and not one photo, and the first reading
   was that the upload broke that day. Two things say it may be something
   else entirely, and the difference decides whether anybody has to do
   anything at all.

   FIRST: THE TWO APPS SIGN THEIR RECORDS DIFFERENTLY.

     the FC Portal  writes reported_by = the CONDUCTOR name (Amri on UNN 2)
     a worker phone writes reported_by = the WORKER own name, off the
                    payroll register row they signed in with

   Not one of the 15 records on 10 Nov carries Amri. So that round looks as
   though it was keyed on WORKER phones and not on the conductor own.

   SECOND: A WORKER PHONE PHOTO GOES A DIFFERENT WAY. It does not ride on
   the record. The phone asks for a TICKET, uploads into
   worker_photos/<ticket>/ and only then names the files on the record --
   and where the office has the photos switch off for that worker, or
   RUN_ME_worker_photos.sql has never been run, the ticket is REFUSED and
   the work is saved WITHOUT the pictures ON PURPOSE. In that case there
   was never a photo to lose and nothing is broken.

   AND THE EARLIER DAY CHECK COULD NOT SEE THIS. The folder under
   worker_photos is a TICKET, not a date, so the file list in
   CHECK_was_a_whole_day_of_photos_lost.sql -- which keeps only a folder
   shaped like a date -- left every worker photo out. Its worker phone
   column was NOUGHT by construction on every day of the year, so it was
   no evidence either way. This file is what answers it, and it counts the
   files by the day they were UPLOADED rather than by the folder name.

   WHAT TO READ:

     Section 2  does the bucket hold ANY worker photo, ever. A NOUGHT here
                answers the whole question: that path has never produced a
                picture, so a worker record carrying none is normal.
     Section 3  is the machinery even installed. A NO is the same answer.
     Section 5  each name on 10 Nov, whether the payroll register knows it,
                and whether that person has EVER had a photo on any record
                on any day. A name that never has one is a path that cannot
                make one, not a day that failed.

   Nothing is changed by this file.
   ═══════════════════════════════════════════════════════════════════════ */

WITH rec AS (
  SELECT r.work_date,
         NULLIF(btrim(COALESCE(r.reported_by, '')), '')         AS who,
         NULLIF(btrim(COALESCE(r.photo_urls, '')), '')          AS urls
  FROM   nops_maint_field_records r
  WHERE  r.work_date IS NOT NULL
),
obj AS (
  SELECT split_part(o.name, '/', 1)                             AS folder,
         o.created_at                                           AS up_at
  FROM   storage.objects o
  WHERE  o.bucket_id = 'documents'
    AND  split_part(o.name, '/', 1) IN ('maint_photos', 'worker_photos')
),
/* Per person: how much they record and how much of it carries a picture.
   This is what tells a path that cannot make a photo from a day that
   failed to upload one. */
person AS (
  SELECT who,
         count(*)                                               AS records,
         count(*) FILTER (WHERE urls IS NOT NULL)               AS with_photo,
         min(work_date)                                         AS first_day,
         max(work_date)                                         AS last_day,
         count(*) FILTER (WHERE work_date = '2026-11-10')       AS on_10_nov
  FROM   rec
  WHERE  who IS NOT NULL
  GROUP  BY who
)

/* ── 1. What the bucket holds, by folder, counted by UPLOAD day ───────
   maint_photos is the Field Conductor portal and worker_photos is a
   worker phone. The dates are when the file was uploaded, because a
   worker photo folder is a ticket and carries no date at all. */
SELECT 1 AS ord, 'bucket folder ' || folder AS part,
       count(*)::text || ' file(s) in all, uploaded between '
       || to_char(min(up_at), 'DD Mon YYYY') || ' and '
       || to_char(max(up_at), 'DD Mon YYYY')
       AS result
FROM   obj
GROUP  BY folder

UNION ALL

/* ── 2. The one that settles it ───────────────────────────────────────── */
SELECT 2, 'has a worker phone EVER taken a photo',
       CASE WHEN (SELECT count(*) FROM obj WHERE folder = 'worker_photos') = 0
            THEN 'NO -- not one file, ever. So the worker photo path has never worked here, a worker record with no photo is normal, and 10 Nov is not a day that went wrong'
            ELSE 'YES, '
                 || (SELECT count(*)::text FROM obj WHERE folder = 'worker_photos')
                 || ' file(s), the latest on '
                 || (SELECT to_char(max(up_at), 'DD Mon YYYY') FROM obj WHERE folder = 'worker_photos')
                 || ' -- so the path does work and a day with none is a day that failed' END

UNION ALL

/* ── 3. Is the worker photo machinery installed ───────────────────────
   RUN_ME_worker_photos.sql adds the ticket table and these functions.
   With any of them absent the phone is refused its ticket and saves the
   work without pictures, by design. */
SELECT 3, 'installed: ' || x.what,
       CASE WHEN x.there THEN 'yes' ELSE 'NO -- RUN_ME_worker_photos.sql has not been run' END
FROM (
  VALUES ('the ticket table',
          to_regclass('public.mjmnpayroll_worker_photo_tickets') IS NOT NULL),
         ('worker_photo_ticket()',
          to_regprocedure('public.worker_photo_ticket(uuid)') IS NOT NULL),
         ('worker_may_photos()',
          to_regprocedure('public.worker_may_photos(mjmnpayroll_workers)') IS NOT NULL),
         ('worker_photo_done()',
          to_regprocedure('public.worker_photo_done(uuid,uuid)') IS NOT NULL),
         ('photo_urls on the records',
          EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'nops_maint_field_records'
                    AND column_name = 'photo_urls'))
) AS x(what, there)

UNION ALL

/* ── 4. How many live tickets have ever been minted ───────────────────
   The table is swept of expired rows on every ask, so a nought here says
   nothing on its own -- it is only worth reading beside section 2. */
SELECT 4, 'photo tickets waiting right now',
       CASE WHEN to_regclass('public.mjmnpayroll_worker_photo_tickets') IS NULL
            THEN 'the table is not there'
            ELSE 'the table is there (expired rows are swept on every ask, so a nought is normal)' END

UNION ALL

/* ── 5. Every name on 10 Nov ───────────────────────────────────────────
   On the register means a worker phone signed in with a PIN. Not on it
   means a staff account, which is the Field Conductor portal. */
SELECT 5, 'on 10 Nov: ' || p.who,
       p.on_10_nov::text || ' record(s) that day;  over all time '
       || p.records::text || ' record(s), ' || p.with_photo::text
       || ' with a photo  (' || to_char(p.first_day, 'DD Mon')
       || ' to ' || to_char(p.last_day, 'DD Mon') || ')'
       || CASE WHEN EXISTS (SELECT 1 FROM mjmnpayroll_workers w
                            WHERE translate(upper(COALESCE(w.full_name, '')), ' .,-', '')
                                = translate(upper(p.who), ' .,-', ''))
               THEN '  ON THE PAYROLL REGISTER, so a worker phone'
               ELSE '  not on the register, so a staff account' END
       || CASE WHEN p.with_photo = 0 THEN '  ->  NEVER HAS A PHOTO, any day'
               ELSE '  ->  does have photos on other days' END
FROM   person p
WHERE  p.on_10_nov > 0

UNION ALL

SELECT 6, 'on 10 Nov, in all',
       CASE WHEN (SELECT count(*) FROM person WHERE on_10_nov > 0) = 0
            THEN 'nothing to report -- no record is keyed on 10 Nov'
            ELSE (SELECT count(*)::text FROM person WHERE on_10_nov > 0)
                 || ' name(s) recorded that day, '
                 || (SELECT count(*)::text FROM person WHERE on_10_nov > 0 AND with_photo = 0)
                 || ' of whom have NEVER had a photo on any record, and '
                 || (SELECT count(*)::text FROM person p WHERE p.on_10_nov > 0
                     AND EXISTS (SELECT 1 FROM mjmnpayroll_workers w
                                 WHERE translate(upper(COALESCE(w.full_name, '')), ' .,-', '')
                                     = translate(upper(p.who), ' .,-', '')))
                 || ' of whom are on the payroll register' END

UNION ALL

/* ── 7. Everybody who records, for comparison ─────────────────────────
   A name with many records and no photos at all is somebody whose app
   does not make them. A name with plenty is a conductor. */
SELECT 7, 'records: ' || who,
       records::text || ' record(s), ' || with_photo::text || ' with a photo'
FROM   person
ORDER  BY ord, part, result;
