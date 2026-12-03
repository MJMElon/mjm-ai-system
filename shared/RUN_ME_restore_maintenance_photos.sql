/* ═══════════════════════════════════════════════════════════════════════
   RESTORE THE PHOTOS THAT ARE THERE BUT READ AS NO PHOTO

   The Work Records Photo cell reads No photo when no record behind that
   row carries a link. Some of those pictures are sitting in the bucket
   with nothing pointing at them. This puts those links back.

   IT RESTORES ONE CLASS AND ONE ONLY, and that restraint is the whole of
   the file. A loose photo is attached when the walk of ITS OWN DAY, plot
   and job exists and carries no photo on any of its records. Same day,
   same plot, same job, nothing to guess.

   WHAT IT DELIBERATELY LEAVES ALONE:

     a retry duplicate   that day already has its pictures on a record.
                         One press uploaded twice. Nothing is lost.
     no record at all    no walk of that day, plot and job exists, so
                         there is no row to attach a picture to. The work
                         itself was never recorded, which is a different
                         problem and a bigger one.
     a nearby walk       a photo was NEVER matched to a record of another
                         day. That was tried in a check and the data threw
                         it out: of 58 such pairings 46 were a duplicate
                         of one day offered to another, and a picture of
                         the wrong morning against a crew work is worse
                         than an empty cell.

   A plot is matched on its letters and digits, so N12 and N12-R are two
   plots and a picture never crosses between them. Only maint_photos is
   read, which is the Field Conductor portal. The worker portal writes
   under worker_photos and holds none of these.

   WHICH RECORD OF THE WALK gets the link does not matter: the office
   Photo cell looks at every record of the same day, plot and job, so the
   lowest id is used and the cell reads the same either way.

   Safe to run twice -- the second run finds nothing, because a walk that
   now has a photo is no longer a walk with none. Nothing is deleted and
   no picture is removed from storage.
   ═══════════════════════════════════════════════════════════════════════ */

DO $restore$
DECLARE
  v_prefix text;
  v_recs   int  := 0;
  v_pics   int  := 0;
  v_detail text := '';
  v_dup    int  := 0;
  v_norec  int  := 0;
  v_left   int  := 0;
BEGIN
  /* The site address is read off a link a record already carries, so
     there is nothing to paste in and nothing to get wrong. */
  SELECT split_part(btrim(u), '/object/public/documents/', 1)
         || '/object/public/documents/'
  INTO   v_prefix
  FROM   nops_maint_field_records r
  CROSS  JOIN LATERAL unnest(string_to_array(r.photo_urls, ',')) AS u
  WHERE  NULLIF(btrim(COALESCE(r.photo_urls, '')), '') IS NOT NULL
    AND  position('/object/public/documents/' in btrim(u)) > 0
  LIMIT  1;

  IF COALESCE(v_prefix, '') = '' THEN
    PERFORM set_config('mjm.r_head',
      'NOTHING DONE -- no record carries a photo link, so the site address could not be read',
      false);
    PERFORM set_config('mjm.r_detail', '', false);
    PERFORM set_config('mjm.r_left',   '', false);
    PERFORM set_config('mjm.r_proof',  'nothing was changed', false);
    RETURN;
  END IF;

  /* The rule, written ONCE, as a view that does not outlive this run. */
  EXECUTE '
    CREATE OR REPLACE VIEW mjm_restore_pick AS
    WITH rec AS (
      SELECT r.id, r.work_date,
             COALESCE(r.plot_name, '''')                            AS plot_name,
             translate(upper(COALESCE(r.plot_name, '''')), ''- '', '''') AS pk,
             COALESCE(r.work_type, '''')                            AS work_type,
             NULLIF(btrim(COALESCE(r.photo_urls, '''')), '''')      AS urls
      FROM   nops_maint_field_records r
    ),
    link AS (
      SELECT split_part(btrim(u), ''/object/public/documents/'', 2) AS obj
      FROM   rec c
      CROSS  JOIN LATERAL unnest(string_to_array(c.urls, '','')) AS u
      WHERE  c.urls IS NOT NULL AND btrim(u) <> ''''
    ),
    walk AS (
      SELECT work_date, pk, work_type,
             min(plot_name)                            AS plot_name,
             min(id)                                   AS target,
             count(*) FILTER (WHERE urls IS NOT NULL)  AS with_photo
      FROM   rec
      WHERE  work_date IS NOT NULL
      GROUP  BY work_date, pk, work_type
    ),
    file AS (
      SELECT o.name,
             split_part(o.name, ''/'', 2)                     AS day_txt,
             split_part(split_part(o.name, ''/'', 3), ''_'', 1) AS plot_txt,
             split_part(split_part(o.name, ''/'', 3), ''_'', 2) AS job_txt
      FROM   storage.objects o
      WHERE  o.bucket_id = ''documents''
        AND  split_part(o.name, ''/'', 1) = ''maint_photos''
        AND  NOT EXISTS (SELECT 1 FROM link l WHERE l.obj = o.name)
    ),
    loose AS (
      SELECT f.name, f.job_txt,
             translate(upper(f.plot_txt), ''- '', '''') AS pk,
             f.day_txt::date                           AS day
      FROM   file f
      WHERE  length(f.day_txt) = 10
        AND  f.day_txt LIKE ''____-__-__''
    )
    SELECT w.target, w.work_date, w.plot_name, w.work_type,
           count(*)                                              AS pics,
           string_agg(' || quote_literal(v_prefix) || ' || l.name, '','' ORDER BY l.name) AS urls
    FROM   loose l
    JOIN   walk w
      ON   w.work_date = l.day AND w.pk = l.pk AND w.work_type = l.job_txt
    WHERE  w.with_photo = 0
    GROUP  BY w.target, w.work_date, w.plot_name, w.work_type';

  /* What is about to happen, read BEFORE the write. */
  SELECT COALESCE(count(*), 0), COALESCE(sum(pics), 0),
         COALESCE(string_agg(to_char(work_date, 'DD Mon YYYY') || '  ' || plot_name
                             || '  ' || work_type || '  ' || pics::text || ' photo(s)',
                             chr(10) ORDER BY work_date, plot_name, work_type), '')
  INTO   v_recs, v_pics, v_detail
  FROM   mjm_restore_pick;

  UPDATE nops_maint_field_records r
  SET    photo_urls = p.urls
  FROM   mjm_restore_pick p
  WHERE  r.id = p.target;

  /* Left alone, counted so the file says what it did not do. */
  WITH rec AS (
    SELECT r.work_date,
           translate(upper(COALESCE(r.plot_name, '')), '- ', '') AS pk,
           COALESCE(r.work_type, '')                            AS work_type,
           NULLIF(btrim(COALESCE(r.photo_urls, '')), '')        AS urls
    FROM   nops_maint_field_records r
  ),
  link AS (
    SELECT split_part(btrim(u), '/object/public/documents/', 2) AS obj
    FROM   rec c
    CROSS  JOIN LATERAL unnest(string_to_array(c.urls, ',')) AS u
    WHERE  c.urls IS NOT NULL AND btrim(u) <> ''
  ),
  walk AS (
    SELECT work_date, pk, work_type,
           count(*) FILTER (WHERE urls IS NOT NULL) AS with_photo
    FROM   rec
    WHERE  work_date IS NOT NULL
    GROUP  BY work_date, pk, work_type
  ),
  loose AS (
    SELECT o.name,
           split_part(split_part(o.name, '/', 3), '_', 2)            AS job_txt,
           translate(upper(split_part(split_part(o.name, '/', 3), '_', 1)), '- ', '') AS pk,
           split_part(o.name, '/', 2)                                AS day_txt
    FROM   storage.objects o
    WHERE  o.bucket_id = 'documents'
      AND  split_part(o.name, '/', 1) = 'maint_photos'
      AND  NOT EXISTS (SELECT 1 FROM link l WHERE l.obj = o.name)
      AND  length(split_part(o.name, '/', 2)) = 10
      AND  split_part(o.name, '/', 2) LIKE '____-__-__'
  ),
  sorted AS (
    SELECT l.name,
           CASE WHEN w.work_date IS NULL              THEN 'norec'
                WHEN COALESCE(w.with_photo, 0) > 0    THEN 'dup'
                ELSE 'still' END                      AS kind
    FROM   loose l
    LEFT   JOIN walk w
      ON   w.work_date = l.day_txt::date AND w.pk = l.pk AND w.work_type = l.job_txt
  )
  SELECT COALESCE(count(*) FILTER (WHERE kind = 'dup'), 0),
         COALESCE(count(*) FILTER (WHERE kind = 'norec'), 0),
         COALESCE(count(*) FILTER (WHERE kind = 'still'), 0)
  INTO   v_dup, v_norec, v_left
  FROM   sorted;

  EXECUTE 'DROP VIEW mjm_restore_pick';

  PERFORM set_config('mjm.r_head',
    COALESCE(v_pics, 0)::text || ' photo(s) put back onto '
    || COALESCE(v_recs, 0)::text || ' record(s)', false);
  PERFORM set_config('mjm.r_detail', COALESCE(v_detail, ''), false);
  PERFORM set_config('mjm.r_left',
    COALESCE(v_dup, 0)::text || ' retry duplicate(s) left where they are, and '
    || COALESCE(v_norec, 0)::text
    || ' photo(s) of work that has NO RECORD to attach them to', false);
  PERFORM set_config('mjm.r_proof',
    CASE WHEN COALESCE(v_left, 0) = 0
         THEN 'NOUGHT left -- every loose photo whose own day has a record is now attached'
         ELSE COALESCE(v_left, 0)::text
              || ' still loose on a record of their own day, which should be nought' END,
    false);
END
$restore$;

/* ── What happened ────────────────────────────────────────────────────
   Row 1 is how many links went back. The rows under it name each record
   that got its pictures. Left alone says what was not touched and why.
   The proof should read NOUGHT -- if it does not, run the file again and
   it will say what is still loose. */
SELECT 1 AS ord, 'restored' AS part,
       COALESCE(NULLIF(current_setting('mjm.r_head', true), ''),
                'the file did not run') AS result

UNION ALL

SELECT 2, 'restored', v
FROM   unnest(string_to_array(
         COALESCE(NULLIF(current_setting('mjm.r_detail', true), ''),
                  'nothing to report -- no photo was waiting for a record of its own day'),
         chr(10))) AS t(v)

UNION ALL

SELECT 3, 'left alone',
       COALESCE(NULLIF(current_setting('mjm.r_left', true), ''), 'nothing to report')

UNION ALL

SELECT 4, 'proof',
       COALESCE(NULLIF(current_setting('mjm.r_proof', true), ''), 'nothing to report')

ORDER BY ord, part, result;
