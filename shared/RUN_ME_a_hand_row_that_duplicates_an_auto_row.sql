-- A HAND-ADDED WORK RECORD ROW THAT DUPLICATES AN AUTO-BUILT ONE
--
-- WHAT THIS IS ABOUT. Work Records keeps every row in ONE JSONB array,
-- nops_maint_records.records, and the page builds a row by itself for a
-- verified field record that pairs with no planned round (_fromFieldRow).
-- The office can also ADD a row by hand (_byHand). When both happen for the
-- same morning the plot carries a TWIN: the auto row holding the record and
-- a hand row holding nothing.
--
-- NOTHING IS PAID TWICE by such a twin, because only one row can be Checked
-- and the claim reads the Checked rows. What it costs is a plot that reads
-- as two mornings where there was one, and a row the office cannot tell from
-- the real one.
--
-- WHAT IS DELETED, and it is a narrow rule rather than a named row:
-- an element that is ALL of
--   - added by hand (_byHand set)
--   - NOT Checked (nobody has agreed it)
--   - carrying NO quantity, keyed or frozen
--   - carrying NO field record of its own (_fieldIds empty or absent)
-- AND which sits beside ANOTHER element of the same month, plot, work type
-- and chemical that IS auto-built and DOES carry a field record.
--
-- So the row that goes is the one with nothing on it, and the row that stays
-- is the one holding the work. A hand row somebody Checked, keyed a figure
-- into, or that has a record of its own is NAMED in the result and left
-- alone: which of a pair is right is a question about that plot.
--
-- THE PLOT IS MATCHED WITHOUT CASE, deliberately. A hand row can be stored
-- in another letter case than the list spells it (that is its own repair,
-- RUN_ME_a_record_row_spells_its_plot_like_the_list.sql), and such a row is
-- on no screen at all, so it is the likeliest twin of the lot.
--
-- THE CHEMICAL IS MATCHED EXACTLY. Two sprays of one plot in one week are
-- told apart by nothing else, so a looser test here would delete a real row.
--
-- The array ORDER is kept. Nothing else in the element is touched and no
-- other table is read or written. Safe to run twice: a row with no twin left
-- beside it is no longer a row with a twin.
--
-- GOOD RESULT: the first line says how many went and names them, and the
-- proof line reads nought left.

DO $mjm$
DECLARE
  v_before  int;
  v_after   int;
  v_ords    int[];
  v_went    text;
  v_kept    text;
  v_left    int;
  v_lower   int;
BEGIN
  SELECT jsonb_array_length(records) INTO v_before
    FROM nops_maint_records WHERE id = 1;

  IF v_before IS NULL THEN
    PERFORM set_config('mjm.n', '0', false);
    PERFORM set_config('mjm.went', 'no records row to read', false);
    PERFORM set_config('mjm.kept', '', false);
    PERFORM set_config('mjm.before', '0', false);
    PERFORM set_config('mjm.after', '0', false);
    PERFORM set_config('mjm.left', '0', false);
    PERFORM set_config('mjm.lower', '0', false);
    RETURN;
  END IF;

  CREATE OR REPLACE VIEW mjm_hand_twin_tmp AS
  WITH e AS (
    SELECT ord, r
      FROM nops_maint_records, LATERAL jsonb_array_elements(records) WITH ORDINALITY t(r, ord)
     WHERE id = 1
  ), hand AS (
    SELECT a.ord, a.r
      FROM e a
     WHERE coalesce(a.r->>'_byHand', '') <> ''
       AND coalesce(a.r->>'checked', '') = ''
       AND coalesce(a.r->>'qty', '') = ''
       AND coalesce(a.r->>'qtyFrozen', '') = ''
       AND coalesce(jsonb_array_length(
             CASE WHEN jsonb_typeof(a.r->'_fieldIds') = 'array'
                  THEN a.r->'_fieldIds' ELSE '[]'::jsonb END), 0) = 0
  )
  SELECT h.ord                                   AS ord,
         h.r->>'id'                              AS hand_id,
         coalesce(h.r->>'_month', '')            AS mth,
         coalesce(h.r->>'plot', '')              AS plot,
         coalesce(h.r->>'jenis', '')             AS jenis,
         coalesce(h.r->>'racun', '')             AS racun,
         b.r->>'id'                              AS auto_id,
         coalesce(b.r->'_fieldIds', '[]'::jsonb) AS auto_ids
    FROM hand h
    JOIN e b
      ON b.ord <> h.ord
     AND coalesce(b.r->>'_month', '') = coalesce(h.r->>'_month', '')
     AND upper(btrim(coalesce(b.r->>'plot', ''))) = upper(btrim(coalesce(h.r->>'plot', '')))
     AND coalesce(b.r->>'jenis', '') = coalesce(h.r->>'jenis', '')
     AND coalesce(b.r->>'racun', '') = coalesce(h.r->>'racun', '')
     AND coalesce(b.r->>'_fromFieldRow', '') <> ''
     AND jsonb_typeof(b.r->'_fieldIds') = 'array'
     AND jsonb_array_length(b.r->'_fieldIds') > 0;

  SELECT coalesce(array_agg(DISTINCT ord), ARRAY[]::int[]) INTO v_ords FROM mjm_hand_twin_tmp;

  SELECT string_agg(DISTINCT
           mth || ' ' || plot || ' ' || racun || ' id ' || hand_id
           || ' gives way to id ' || auto_id || ' holding record ' || auto_ids::text,
           ' / ')
    INTO v_went
    FROM mjm_hand_twin_tmp;

  -- a hand row with no auto twin, or one somebody has Checked or keyed a
  -- figure into. Named and not touched.
  SELECT string_agg(
           coalesce(r->>'_month', '') || ' ' || coalesce(r->>'plot', '')
           || ' ' || coalesce(r->>'racun', '') || ' id ' || coalesce(r->>'id', 'no id')
           || CASE WHEN coalesce(r->>'checked', '') <> '' THEN ' CHECKED'
                   WHEN coalesce(r->>'qty', '') <> '' THEN ' quantity keyed'
                   WHEN coalesce(r->>'qtyFrozen', '') <> '' THEN ' quantity frozen'
                   WHEN coalesce(jsonb_array_length(
                          CASE WHEN jsonb_typeof(r->'_fieldIds') = 'array'
                               THEN r->'_fieldIds' ELSE '[]'::jsonb END), 0) > 0
                        THEN ' carries its own record'
                   ELSE ' no auto twin' END,
           ' / ' ORDER BY ord)
    INTO v_kept
    FROM (
      SELECT ord, r
        FROM nops_maint_records, LATERAL jsonb_array_elements(records) WITH ORDINALITY t(r, ord)
       WHERE id = 1
         AND coalesce(r->>'_byHand', '') <> ''
         AND ord <> ALL (v_ords)
    ) x;

  IF array_length(v_ords, 1) > 0 THEN
    UPDATE nops_maint_records t
       SET records = coalesce((
             SELECT jsonb_agg(e.r ORDER BY e.ord)
               FROM jsonb_array_elements(t.records) WITH ORDINALITY e(r, ord)
              WHERE e.ord <> ALL (v_ords)
           ), '[]'::jsonb),
           updated_at = now()
     WHERE t.id = 1;
  END IF;

  -- THE PROOF IS READ AFTER THE WRITE. A data-modifying CTE would answer off
  -- the snapshot from before the statement and report what it had just fixed.
  SELECT jsonb_array_length(records) INTO v_after
    FROM nops_maint_records WHERE id = 1;

  SELECT count(*) INTO v_left FROM mjm_hand_twin_tmp;

  SELECT count(*) INTO v_lower
    FROM nops_maint_records, LATERAL jsonb_array_elements(records) r
   WHERE id = 1
     AND coalesce(r->>'plot', '') <> ''
     AND r->>'plot' <> upper(r->>'plot');

  DROP VIEW IF EXISTS mjm_hand_twin_tmp;

  PERFORM set_config('mjm.n', coalesce(array_length(v_ords, 1), 0)::text, false);
  PERFORM set_config('mjm.went', coalesce(v_went, 'nothing to report'), false);
  PERFORM set_config('mjm.kept', coalesce(v_kept, 'nothing to report'), false);
  PERFORM set_config('mjm.before', coalesce(v_before, 0)::text, false);
  PERFORM set_config('mjm.after', coalesce(v_after, 0)::text, false);
  PERFORM set_config('mjm.left', coalesce(v_left, 0)::text, false);
  PERFORM set_config('mjm.lower', coalesce(v_lower, 0)::text, false);
END
$mjm$;

SELECT 1 AS no, 'DELETED' AS part,
       current_setting('mjm.n', true) || ' hand row(s) that duplicate an auto row' AS answer,
       current_setting('mjm.went', true) AS detail
UNION ALL
SELECT 2, 'LEFT ALONE',
       'every other hand-added row, named beside it',
       current_setting('mjm.kept', true)
UNION ALL
SELECT 3, 'ROWS',
       current_setting('mjm.before', true) || ' before, '
       || current_setting('mjm.after', true) || ' after',
       'nothing else in the array was touched and the order is kept'
UNION ALL
SELECT 4, 'PROOF',
       current_setting('mjm.left', true) || ' such twin(s) left',
       CASE WHEN coalesce(current_setting('mjm.left', true), '0') = '0'
            THEN 'OK - no hand row duplicates an auto row any more'
            ELSE 'NOT OK - read the DELETED line above' END
UNION ALL
SELECT 5, 'PLOT CASE',
       current_setting('mjm.lower', true) || ' row(s) spelled unlike the plot list',
       CASE WHEN coalesce(current_setting('mjm.lower', true), '0') = '0'
            THEN 'OK'
            ELSE 'run RUN_ME_a_record_row_spells_its_plot_like_the_list.sql as well' END
ORDER BY 1;
