/* ═══════════════════════════════════════════════════════════════════════
   WHY A WORKER PHONE HAS NEVER UPLOADED A PHOTO

   The run of CHECK_can_a_worker_phone_take_a_photo_at_all.sql settled what
   was happening and left one question. It found:

     the bucket holds 3,628 photos and NOT ONE of them is a worker photo
     the ticket table and all three functions ARE installed
     the four conductors photograph nearly every record they key --
       Amri 331 of 335, Handan 442 of 447, Lalu Aenal 341 of 342,
       Azhar 9 of 9
     every other name reads NOUGHT, or the one or two the restore put back

   So the Field Conductor is right that he photographs every plot, and the
   No photo rows the office is looking at are the ones a WORKER PHONE keyed.
   A worker phone has never produced a picture on any day since this began,
   so 10 Nov is not a day that went wrong.

   WHAT IS LEFT is why, and there are only three possibilities, because
   worker_may_photos has only three ways to answer no and the bucket has
   only one way to refuse a write:

     Section 1  the COMPANY switch -- System Setting, Portal View and
                Function, the photos row of the Worker Portal column.
                Unticked, every worker phone is refused its ticket and the
                work is saved without pictures on purpose.
     Section 2  how many workers may upload once their own record is asked
                as well. NOT ONE means the switch above is the answer.
     Section 3  whether any storage policy lets a worker, who is anon,
                write into the worker photo folder at all. A worker reaches
                the bucket through nothing else.
     Section 4  names any single worker switched off on their own record,
                where the company switch is on.

   Whichever of 1, 2 and 3 reads an answer in capitals is the cause.
   Nothing is changed by this file.
   ═══════════════════════════════════════════════════════════════════════ */

WITH co AS (
  SELECT public.worker_company_switches() AS sw
),
per AS (
  SELECT w.full_name, public.worker_may_photos(w) AS may
  FROM   mjmnpayroll_workers w
  WHERE  NULLIF(btrim(COALESCE(w.full_name, '')), '') IS NOT NULL
),
ins AS (
  SELECT count(*) AS n
  FROM   pg_policies p
  WHERE  p.schemaname = 'storage' AND p.tablename = 'objects'
    AND  p.cmd IN ('INSERT', 'ALL')
    AND  array_to_string(p.roles, ',') LIKE '%anon%'
    AND  COALESCE(p.with_check, '') LIKE '%worker_photos%'
)
SELECT 1 AS ord, 'the company photos switch' AS part,
       CASE WHEN (SELECT sw #> '{modules,maintenance}' FROM co) = 'false'::jsonb
            THEN 'the whole maintenance module is off for workers'
            WHEN (SELECT sw #> '{actions,maintenance,photos}' FROM co) = 'false'::jsonb
            THEN 'OFF -- THIS IS THE ANSWER. Portal View and Function has photos unticked for the Worker Portal'
            WHEN (SELECT sw #> '{actions,maintenance,photos}' FROM co) = 'true'::jsonb
            THEN 'ON, ticked explicitly'
            ELSE 'nobody ticked it either way, which counts as ON' END AS result
UNION ALL
SELECT 2, 'workers who may upload a photo',
       (SELECT count(*)::text FROM per WHERE may) || ' of '
       || (SELECT count(*)::text FROM per)
       || CASE WHEN (SELECT count(*) FROM per WHERE may) = 0
               THEN '  ->  NOT ONE. The switch is the answer' ELSE '' END
UNION ALL
SELECT 3, 'storage lets a worker write a photo',
       CASE WHEN (SELECT n FROM ins) > 0
            THEN 'yes, a policy lets anon insert into the worker photo folder'
            ELSE 'NO POLICY DOES -- THIS IS THE ANSWER. Run RUN_ME_worker_photos.sql again, which creates it' END
UNION ALL
SELECT 4, 'refused: ' || full_name, 'this phone may not upload'
FROM   per WHERE NOT may
ORDER  BY ord, part, result;
