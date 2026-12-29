-- ============================================================================
-- A TRANSPLANTING RECORD THAT WAS TAKEN OFF ITSELF
-- ============================================================================
-- The office sends a bag quantity across to the Field Conductor and he
-- records a crew against it. The phone works the figure out as
--
--     what was sent  less  what is already recorded for that plot and job
--
-- so that a crew paid for 9,345 is not paid again when the admin corrects
-- the card to 9,145 and the job comes back for the difference.
--
-- That is right for a NEW record and wrong for the record it is about to be
-- written INTO. Re-opening a sent job to put a name right read that record
-- own figure back as somebody else already-paid work and stored
-- 2,592 less 2,592, which is NOUGHT: B9 lining, seven people, a dash on the
-- office sheet and nothing on the claim.
--
-- The phone no longer does it. This puts the stored row right.
--
-- WHAT IT TOUCHES, and nothing else: a record whose job has a live send,
-- where the send names a quantity, the record carries NOUGHT, and that plot
-- and job has exactly one send and exactly one record. There is no judgement
-- in that case: the record has to say what was sent. Anything less clear --
-- several sends, several records, a figure that disagrees without being
-- nought -- is NAMED in the result and left exactly as it is.
--
-- Safe to run twice: a record that now carries its figure is no longer a
-- record carrying nought.
-- ============================================================================

DO $$
DECLARE
  v_fixed  int := 0;
  v_named  text := '';
  v_left   int := 0;
  v_proof  text := '';
BEGIN
  -- ── THE WRITE ────────────────────────────────────────────────────────
  WITH one AS (
    SELECT s.plot_name, s.work_type, s.sent_qty
      FROM (SELECT plot_name, work_type, count(*) AS n_send, sum(qty) AS sent_qty
              FROM nops_transplant_sends WHERE removed_at IS NULL
             GROUP BY 1, 2) s
      JOIN (SELECT plot_name, work_type, count(*) AS n_rec
              FROM nops_transplant_field_records GROUP BY 1, 2) r
        ON r.plot_name = s.plot_name AND r.work_type = s.work_type
     WHERE s.n_send = 1 AND r.n_rec = 1 AND s.sent_qty <> 0
  ), hit AS (
    UPDATE nops_transplant_field_records f
       SET source_qty = one.sent_qty
      FROM one
     WHERE f.plot_name = one.plot_name
       AND f.work_type = one.work_type
       AND coalesce(f.source_qty, 0) = 0
    RETURNING f.id
  )
  SELECT count(*) INTO v_fixed FROM hit;

  -- ── THE PROOF, read AFTER the write and inside this block ────────────
  -- A data-modifying CTE answers off the snapshot from before the
  -- statement, so the count has to be taken here or it reports the state
  -- the repair was run against.
  -- A record at nought is only a LOSS where its job does not add up to what
  -- was sent. Where it does -- a correction row beside the crew row, which
  -- is an ordinary thing to see -- the nought is honest and is nobody pay.
  SELECT count(*) INTO v_left
    FROM nops_transplant_field_records f
    JOIN (SELECT plot_name, work_type, sum(qty) AS sent_qty
            FROM nops_transplant_sends WHERE removed_at IS NULL
           GROUP BY 1, 2) s
      ON s.plot_name = f.plot_name AND s.work_type = f.work_type
    JOIN (SELECT plot_name, work_type, sum(coalesce(source_qty, 0)) AS rec_qty
            FROM nops_transplant_field_records GROUP BY 1, 2) r
      ON r.plot_name = f.plot_name AND r.work_type = f.work_type
   WHERE coalesce(f.source_qty, 0) = 0 AND r.rec_qty <> s.sent_qty;

  -- WHAT IS LEFT FOR THE OFFICE, asked AFTER the write so a row this put
  -- right is not named as a question. A sent job whose records do not come
  -- to what was sent is the one thing worth their eye: several live sends,
  -- several records that do not add up, a figure that disagrees without
  -- being nought. A job sent and NOT YET RECORDED is not in it -- that is
  -- work waiting for the conductor, not a fault.
  SELECT coalesce(string_agg(x.plot_name || ' ' || x.work_type
                             || ': recorded ' || x.rec_qty || ' against '
                             || x.sent_qty || ' sent',
                             ' | ' ORDER BY x.plot_name, x.work_type), 'none')
    INTO v_named
    FROM (
      SELECT s.plot_name, s.work_type, s.sent_qty, r.rec_qty
        FROM (SELECT plot_name, work_type, sum(qty) AS sent_qty
                FROM nops_transplant_sends WHERE removed_at IS NULL
               GROUP BY 1, 2) s
        JOIN (SELECT plot_name, work_type, sum(coalesce(source_qty, 0)) AS rec_qty
                FROM nops_transplant_field_records GROUP BY 1, 2) r
          ON r.plot_name = s.plot_name AND r.work_type = s.work_type
       WHERE r.rec_qty <> s.sent_qty
    ) x;

  -- Each sent job once, with what its records come to against what was
  -- sent -- never one line per record, or a job carrying a correction row
  -- reads as the same job twice.
  SELECT coalesce(string_agg(y.plot_name || ' ' || y.work_type || ': '
                             || y.rec_qty || ' of ' || y.sent_qty,
                             ' | ' ORDER BY y.plot_name, y.work_type), 'nothing has been sent')
    INTO v_proof
    FROM (
      SELECT s.plot_name, s.work_type, s.sent_qty,
             coalesce(r.rec_qty, 0) AS rec_qty
        FROM (SELECT plot_name, work_type, sum(qty) AS sent_qty
                FROM nops_transplant_sends WHERE removed_at IS NULL
               GROUP BY 1, 2) s
        LEFT JOIN (SELECT plot_name, work_type, sum(coalesce(source_qty, 0)) AS rec_qty
                     FROM nops_transplant_field_records GROUP BY 1, 2) r
          ON r.plot_name = s.plot_name AND r.work_type = s.work_type
    ) y;

  PERFORM set_config('mjm.fixed', coalesce(v_fixed::text, '0'), false);
  PERFORM set_config('mjm.named', coalesce(nullif(v_named, ''), 'none'), false);
  PERFORM set_config('mjm.left',  coalesce(v_left::text, '0'), false);
  PERFORM set_config('mjm.proof', coalesce(v_proof, 'none'), false);
END $$;

-- ============================================================================
-- WHAT A GOOD RESULT LOOKS LIKE
--   1 RECORDS PUT RIGHT      the rows that were carrying nought. On the
--                            first run this is 1 (B9 lining). On a second
--                            run it is 0, and that is right.
--   2 LEFT CARRYING NOUGHT   must read 0. Anything else is a record still
--                            at nought on a job that does not add up to
--                            what was sent, which row 3 names.
--   3 LEFT FOR THE OFFICE    a sent job whose records still do not come to
--                            what was sent: several live sends, several
--                            records, a figure that disagrees without being
--                            nought. "none" is the answer to hope for, and
--                            a job sent and not yet recorded is NOT in it.
--   4 EVERY SENT JOB NOW     each sent job, what its records come to and
--                            what was sent, so the two can be read side by
--                            side. "0 of N" is a job the conductor has not
--                            recorded yet.
-- ============================================================================
SELECT 1 AS n, 'RECORDS PUT RIGHT'    AS line, current_setting('mjm.fixed') AS detail
UNION ALL
SELECT 2, 'LEFT CARRYING NOUGHT',  current_setting('mjm.left')
UNION ALL
SELECT 3, 'LEFT FOR THE OFFICE',   current_setting('mjm.named')
UNION ALL
SELECT 4, 'EVERY SENT JOB NOW',    current_setting('mjm.proof')
ORDER BY n;
