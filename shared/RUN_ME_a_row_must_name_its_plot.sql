-- ============================================================
-- A 3RD CULLING ROW THAT CANNOT NAME ITS PLOT IS PUT BACK ON IT
--
-- WHAT HAPPENED. Tab 6 reads each row plot out of t6_plotData by the row
-- own number, with a fallback of "?" when that array has nothing at that
-- index. The array is CLEARED at the top of syncTab6 and filled in again
-- only at the end, so for the second or two a sync is in flight it is
-- empty while the rows it drew are still on the screen. A Save pressed in
-- that window reads every figure off the screen, which is right, and
-- every PLOT out of the empty array, which gives "?" on every row.
--
-- The figures are therefore correct and the plot is not. The drone maps
-- are not lost either: their file name and link are in the same remark,
-- and the upload path carries the plot it was uploaded under.
--
-- WHY IT MATTERS. Nothing in this system has a plot called "?", so the
-- culling comes off nothing: the plot it was meant to come off goes on
-- reading as though the seedlings were still standing, on the Main
-- Nursery Movement Report, on Life of Plot, and on the Work Maintenance
-- capacity link, which is the piece-rate money.
--
-- WHAT THIS DOES. For every 3rd Culling row whose plot is "?" it reads
-- the Transplanted figure out of the row own remark and looks for the
-- one plot of that batch whose transplants, or transfers in, come to
-- exactly that. Exactly one match is the answer; none, or more than one,
-- is NAMED and left alone, because which plot a row belongs to is not a
-- thing a file should guess at.
--
-- It also repairs the FROM plot of a 3rd Culling transfer, which the
-- same save writes as "From: [?|main]". The destination on those rows is
-- correct and is not touched. A transfer into a replant plot came from
-- the plot that replant is of, so B9-R came from B9, and that is the only
-- case repaired. A transfer into any other plot is NAMED for somebody to
-- answer, for the same reason.
--
-- SAFE TO RUN TWICE: a row that now names its plot is no longer a row
-- that does not. Nothing is deleted and no file leaves storage.
--
-- WHAT A GOOD RESULT LOOKS LIKE: the first line says how many rows were
-- put back, the second how many are still unnamed, and the lines under
-- them name every one of those. A second run puts back 0 and leaves the
-- same unnamed rows, if any.
-- ============================================================

DO $$
DECLARE
    v_fixed    int  := 0;
    v_left     int  := 0;
    v_tr       int  := 0;
    v_tr_left  int  := 0;
    v_names    text := '';
    v_tr_names text := '';
    v_plot     text;
    v_hits     int;
    v_said     bigint;
    r          record;
BEGIN
    -- ---- 1. the culling rows -------------------------------------
    FOR r IN
        SELECT l.id,
               l.batch_name,
               btrim(split_part(split_part(l.remark, 'Transplanted: ', 2), ',', 1)) AS said
        FROM shared_inventory_logs l
        WHERE l.transaction_type = '3rd_Culling'
          AND coalesce(btrim(l.plot_name), '') IN ('', '?')
        ORDER BY l.id
    LOOP
        v_plot := NULL;
        v_hits := 0;

        -- all digits and nothing else, tested without a regular expression
        -- because the SQL Editor has choked on one
        IF r.said <> '' AND btrim(r.said, '0123456789') = '' THEN
            v_said := r.said::bigint;
            SELECT count(*), min(t.plot_name)
              INTO v_hits, v_plot
              FROM (
                SELECT x.plot_name, sum(abs(x.quantity_change)) AS qty
                  FROM shared_inventory_logs x
                 WHERE x.batch_name = r.batch_name
                   AND x.transaction_type IN ('Transplanted',
                                              'Transplanted_Premium',
                                              'Transplanted_DoubleTone',
                                              'Cull3_Transfer')
                   AND coalesce(btrim(x.plot_name), '') NOT IN ('', '?')
                 GROUP BY x.plot_name
              ) t
             WHERE t.qty = v_said;
        END IF;

        IF v_hits = 1 AND coalesce(v_plot, '') <> '' THEN
            UPDATE shared_inventory_logs
               SET plot_name = v_plot
             WHERE id = r.id;
            v_fixed := v_fixed + 1;
        ELSE
            v_left  := v_left + 1;
            v_names := v_names || coalesce(
                '  id ' || r.id || ', batch ' || coalesce(r.batch_name, '?')
                || ', transplanted ' || coalesce(nullif(r.said, ''), 'not stated')
                || ' -- ' || CASE WHEN v_hits > 1 THEN v_hits || ' plots come to that figure'
                                  ELSE 'no plot of that batch comes to that figure' END
                || chr(10), '');
        END IF;
    END LOOP;

    -- ---- 2. the FROM plot on a transfer ---------------------------
    FOR r IN
        SELECT l.id, l.batch_name, l.plot_name AS dest
        FROM shared_inventory_logs l
        WHERE l.transaction_type = 'Cull3_Transfer'
          AND position('From: [?|' in coalesce(l.remark, '')) > 0
        ORDER BY l.id
    LOOP
        v_plot := NULL;

        IF right(coalesce(r.dest, ''), 2) = '-R' THEN
            v_plot := left(r.dest, length(r.dest) - 2);
            -- only where the batch really was in that parent plot
            PERFORM 1
               FROM shared_inventory_logs x
              WHERE x.batch_name = r.batch_name
                AND x.transaction_type IN ('Transplanted',
                                           'Transplanted_Premium',
                                           'Transplanted_DoubleTone')
                AND upper(btrim(x.plot_name)) = upper(btrim(v_plot));
            IF NOT FOUND THEN
                v_plot := NULL;
            END IF;
        END IF;

        IF coalesce(v_plot, '') <> '' THEN
            UPDATE shared_inventory_logs
               SET remark = replace(remark, 'From: [?|', 'From: [' || v_plot || '|')
             WHERE id = r.id;
            v_tr := v_tr + 1;
        ELSE
            v_tr_left  := v_tr_left + 1;
            v_tr_names := v_tr_names || coalesce(
                '  id ' || r.id || ', batch ' || coalesce(r.batch_name, '?')
                || ', went to ' || coalesce(r.dest, '?')
                || ' -- the office has to say which plot it came off'
                || chr(10), '');
        END IF;
    END LOOP;

    PERFORM set_config('mjm.fixed',    coalesce(v_fixed::text, '0'),  false);
    PERFORM set_config('mjm.left',     coalesce(v_left::text, '0'),   false);
    PERFORM set_config('mjm.tr',       coalesce(v_tr::text, '0'),     false);
    PERFORM set_config('mjm.trleft',   coalesce(v_tr_left::text, '0'), false);
    PERFORM set_config('mjm.names',    coalesce(v_names, ''),         false);
    PERFORM set_config('mjm.trnames',  coalesce(v_tr_names, ''),      false);
END $$;

SELECT 1 AS ord,
       'Culling rows put back on their plot: ' || current_setting('mjm.fixed') AS line
UNION ALL
SELECT 2, 'Culling rows still unnamed: ' || current_setting('mjm.left')
UNION ALL
SELECT 3, CASE WHEN current_setting('mjm.names') = ''
               THEN '  (nothing to report)'
               ELSE current_setting('mjm.names') END
UNION ALL
SELECT 4, 'Transfer rows given back their FROM plot: ' || current_setting('mjm.tr')
UNION ALL
SELECT 5, 'Transfer rows still saying FROM [?]: ' || current_setting('mjm.trleft')
UNION ALL
SELECT 6, CASE WHEN current_setting('mjm.trnames') = ''
               THEN '  (nothing to report)'
               ELSE current_setting('mjm.trnames') END
UNION ALL
SELECT 7, '--- every row still filed against no plot, after this run ---'
UNION ALL
SELECT 8, '  batch ' || coalesce(l.batch_name, '?')
          || ', ' || l.transaction_type
          || ', id ' || l.id
          || ', qty ' || coalesce(l.quantity_change::text, '0')
  FROM shared_inventory_logs l
 WHERE coalesce(btrim(l.plot_name), '') IN ('', '?')
   AND l.transaction_type NOT IN ('Damaged_Seeds',
                                  'Seed_Audit_Note',
                                  'Seed_Audit_Email',
                                  'Seed_Audit_PackingList')
UNION ALL
SELECT 9, '  (nothing to report)'
 WHERE NOT EXISTS (
       SELECT 1 FROM shared_inventory_logs l
        WHERE coalesce(btrim(l.plot_name), '') IN ('', '?')
          AND l.transaction_type NOT IN ('Damaged_Seeds',
                                         'Seed_Audit_Note',
                                         'Seed_Audit_Email',
                                         'Seed_Audit_PackingList'))
ORDER BY 1, 2;
