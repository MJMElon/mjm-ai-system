/* ═══════════════════════════════════════════════════════════════════════
   WHICH PHOTO BELONGS TO WHICH RECORD

   WHAT THE FIRST VERSION OF THIS FILE GOT WRONG, because the next person
   will be tempted to write it the same way. It paired a loose photo with
   any photoless walk of the same plot and job within 14 days, and offered
   58 pairings on the real data. Only the 12 at NOUGHT days apart were
   right. The other 46 were a photo whose OWN day already has its
   pictures -- a retry duplicate, one press uploaded twice -- being
   offered to a different day. Filing one would put the wrong morning
   picture against a crew work, which is worse than an empty cell.

   SO THE QUESTION IS ASKED OF THE PHOTO OWN DAY FIRST, and that is the
   whole of the rule. Three answers, and they are three different things:

     PUT IT BACK      the walk of that very day, plot and job exists and
                      carries no photo on any of its records. The link
                      went and the picture is still here. Safe.
     NO RECORD        there is NO walk of that day, plot and job at all.
                      Somebody walked the plot and photographed it and
                      the record never landed -- so that work is on no
                      sheet and on no claim either. This is the one that
                      is about PAY, not about photos.
     retry duplicate  that day already has its pictures on a record. The
                      save was sent twice. NOTHING IS LOST and there is
                      nothing to do.

   A nearby photoless walk is still SUGGESTED, but only for a NO RECORD
   photo and never for a duplicate -- see section 5, and read it as a
   suggestion rather than an answer.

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
/* THE PHOTO OWN DAY DECIDES. Everything else in this file reads off it. */
sorted AS (
  SELECT l.*,
         w.records                                              AS own_records,
         w.with_photo                                           AS own_photos,
         w.plot_name                                            AS own_plot,
         w.who                                                  AS own_who,
         CASE WHEN w.records IS NULL                THEN 'NO RECORD'
              WHEN COALESCE(w.with_photo, 0) = 0    THEN 'PUT IT BACK'
              ELSE 'retry duplicate' END                        AS kind
  FROM   loose l
  LEFT   JOIN walk w
    ON   w.work_date = l.day AND w.pk = l.pk AND w.work_type = l.job_txt
),
/* A suggestion, and ONLY for a photo whose own day has no record at all.
   Never for a duplicate: that is the mistake this file was corrected for. */
near AS (
  SELECT s.name, s.day, s.plot_txt, s.job_txt,
         g.work_date, g.plot_name, g.records, g.who,
         abs(g.work_date - s.day)                               AS apart,
         row_number() OVER (PARTITION BY s.name
                            ORDER BY abs(g.work_date - s.day), g.work_date) AS rn
  FROM   sorted s
  JOIN   walk  g ON g.pk = s.pk AND g.work_type = s.job_txt AND g.with_photo = 0
  JOIN   ask   a ON a.pk = g.pk
  WHERE  s.kind = 'NO RECORD'
    AND  abs(g.work_date - s.day) <= 14
),
guess AS (
  SELECT * FROM near WHERE rn = 1
)

/* ── 1. The three answers ─────────────────────────────────────────────
   PUT IT BACK is the only one that is safe on its own. NO RECORD is the
   one that is about pay. */
SELECT 1 AS ord, 'in all' AS part,
       (SELECT count(*)::text FROM sorted WHERE kind = 'PUT IT BACK')
       || ' to PUT BACK, '
       || (SELECT count(*)::text FROM sorted WHERE kind = 'NO RECORD')
       || ' of work with NO RECORD, '
       || (SELECT count(*)::text FROM sorted WHERE kind = 'retry duplicate')
       || ' retry duplicate(s) that cost nothing'
       AS result

UNION ALL

SELECT 2, 'plot ' || plot_txt,
       count(*) FILTER (WHERE kind = 'PUT IT BACK')::text || ' to put back, '
       || count(*) FILTER (WHERE kind = 'NO RECORD')::text || ' with no record, '
       || count(*) FILTER (WHERE kind = 'retry duplicate')::text || ' duplicate'
FROM   sorted
GROUP  BY plot_txt

UNION ALL

/* ── 3. PUT IT BACK: same day, same plot, same job, no photo on it ────
   The record is right there and the picture is right here. */
SELECT 3, day_txt || '  ' || COALESCE(own_plot, plot_txt) || '  ' || job_txt
          || '  (' || own_records::text || ' record(s))  ' || COALESCE(own_who, ''),
       'put back  ->  ' || (SELECT prefix FROM site) || name
FROM   sorted
WHERE  kind = 'PUT IT BACK'

UNION ALL

SELECT 4, 'to put back',
       CASE WHEN (SELECT count(*) FROM sorted WHERE kind = 'PUT IT BACK') = 0
            THEN 'nothing to report -- no loose photo belongs to a record of its own day'
            ELSE (SELECT count(*)::text FROM sorted WHERE kind = 'PUT IT BACK')
                 || ' photo(s) can be put straight back' END

UNION ALL

/* ── 5. NO RECORD AT ALL: the work itself was never recorded ──────────
   Somebody walked the plot and photographed it and no row landed, so
   that work is on no sheet and on no claim. Several files of one press
   means the save was sent again and again and never went through. */
SELECT 5, day_txt || '  ' || plot_txt || '  ' || job_txt,
       'NO RECORD of this work  ->  ' || (SELECT prefix FROM site) || name
FROM   sorted
WHERE  kind = 'NO RECORD'

UNION ALL

SELECT 6, 'no record of this work',
       CASE WHEN (SELECT count(*) FROM sorted WHERE kind = 'NO RECORD') = 0
            THEN 'nothing to report -- every loose photo has a record of its own day'
            ELSE (SELECT count(*)::text FROM sorted WHERE kind = 'NO RECORD')
                 || ' photo(s) of work that no record carries, over '
                 || (SELECT count(*)::text FROM
                     (SELECT DISTINCT day_txt, plot_txt, job_txt
                      FROM sorted WHERE kind = 'NO RECORD') d)
                 || ' press(es)' END

UNION ALL

/* ── 7. A SUGGESTION, never an answer ─────────────────────────────────
   Only for a NO RECORD photo: a walk of the same plot and job nearby
   that carries no photo. It may be the record that was re-dated, or it
   may be a different morning. Look at the picture before using it. */
SELECT 7, day::text || '  ' || plot_txt || '  ' || job_txt,
       'MAYBE the record of ' || work_date::text || ', ' || apart::text
       || ' day(s) apart, ' || records::text || ' record(s)  ' || COALESCE(who, '')
FROM   guess

UNION ALL

SELECT 8, 'a suggestion only',
       CASE WHEN (SELECT count(*) FROM guess) = 0
            THEN 'nothing to report -- no photo with no record has a nearby record missing one'
            ELSE (SELECT count(*)::text FROM guess)
                 || ' photo(s) with a nearby record that might be theirs' END

UNION ALL

/* ── 9. A recent walk with no photo anywhere near it ──────────────────
   Nothing in the bucket for it, so if a photo was taken it never
   reached storage. These are the ones that are gone. */
SELECT 9, 'no photo anywhere',
       to_char(w.work_date, 'DD Mon YYYY') || '  ' || w.plot_name || '  ' || w.work_type
       || '  (' || w.records::text || ' record(s))  ' || COALESCE(w.who, '')
FROM   walk w
JOIN   ask  a ON a.pk = w.pk
WHERE  w.with_photo = 0
  AND  w.work_date >= current_date - 45
  AND  NOT EXISTS (SELECT 1 FROM sorted s
                   WHERE s.kind = 'PUT IT BACK'
                     AND s.day = w.work_date
                     AND s.pk  = w.pk
                     AND s.job_txt = w.work_type)

UNION ALL

SELECT 10, 'no photo anywhere',
       CASE WHEN (SELECT count(*) FROM walk w JOIN ask a ON a.pk = w.pk
                  WHERE w.with_photo = 0 AND w.work_date >= current_date - 45
                    AND NOT EXISTS (SELECT 1 FROM sorted s
                                    WHERE s.kind = 'PUT IT BACK'
                                      AND s.day = w.work_date
                                      AND s.pk  = w.pk
                                      AND s.job_txt = w.work_type)) = 0
            THEN 'nothing to report -- every recent walk has a photo or can be given one'
            ELSE (SELECT count(*)::text FROM walk w JOIN ask a ON a.pk = w.pk
                  WHERE w.with_photo = 0 AND w.work_date >= current_date - 45
                    AND NOT EXISTS (SELECT 1 FROM sorted s
                                    WHERE s.kind = 'PUT IT BACK'
                                      AND s.day = w.work_date
                                      AND s.pk  = w.pk
                                      AND s.job_txt = w.work_type))
                 || ' walk(s) of the last 45 days whose photo never reached the bucket' END

ORDER BY ord, part, result;
