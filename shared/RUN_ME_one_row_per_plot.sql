-- RUN_ME_one_row_per_plot.sql
--
-- A plot is added in ONE place: Seedling Stock Management, System Settings,
-- Manage Plots, the + Add Plot button. That button only ever INSERTS, so
-- pressing it twice for the same plot makes a second row, and every picker in
-- the company then offers that plot twice under two identical options.
--
-- N5-R in UNN 2 is how this was found: two rows, identical on every column
-- except the id and the insert time, both carrying no map boundary.
--
-- WHAT THIS DOES NOT TOUCH, which is the whole reason it is safe: every work
-- record, ledger row, capacity figure and stock allocation in this system
-- names its PLOT and nothing else. Nothing anywhere points at a row of
-- shared_plots by id, and there is no foreign key onto it. So the two rows
-- never held two sets of data: there is one lot, filed under the name, and
-- taking the copy off the list moves no figure on any screen.
--
-- WHAT IT DELETES is only a row that is a true COPY. Two rows count as the
-- same when every column matches except the id and the insert time, compared
-- through to_jsonb, so a column added to this table later is compared too.
-- The EARLIEST row is the one kept. A plot whose rows genuinely DIFFER is
-- left alone and NAMED in the result, because which of them is right is a
-- question about that plot and not something a file of SQL may decide. That
-- covers a row spelled differently in its own name as well, even though the
-- two are one plot to the index below: choosing which spelling survives is
-- the same kind of decision, so the file names the pair and stops.
--
-- IT SWEEPS EVERY PLOT, not the one that was reported.
--
-- THE INDEX IS THE NEVER AGAIN. The Add Plot form is not the only writer:
-- a row can be made by hand in the dashboard too, and an older browser goes
-- on running the old form for as long as it holds the page. So the file ends
-- by putting a unique index on the plot name, matched with the case and the
-- stray spaces taken off, and a second row of one plot can then not land at
-- all. It is only added once the table really holds one row per plot, and a
-- run that could not finish the clearing leaves it off and says so.
--
-- Safe to run twice. A second run deletes 0 and reports the same state.
--
-- WHAT A GOOD RESULT LOOKS LIKE: the first line says how many copies were
-- deleted and names them. Under it, plots that still carry more than one row
-- should read nothing to report, and the index should read INSTALLED on the
-- first run and already installed afterwards. The last line names any pair of
-- plots that are one plot to the app and two rows here because they are
-- spelled differently, such as B01 beside B1. Those are NOT touched: picking
-- a spelling is the office own decision.

DO $$
DECLARE
  v_del      int  := 0;
  v_gone     text := '';
  v_diff     text := '';
  v_left     int  := 0;
  v_total    int  := 0;
  v_idx      text := '';
  v_spell    text := '';
BEGIN
  WITH dup AS (
    SELECT upper(btrim(p.plot_name)) AS k, min(p.id) AS keep_id
    FROM shared_plots p
    GROUP BY upper(btrim(p.plot_name))
    HAVING count(*) > 1
       AND count(DISTINCT ((to_jsonb(p) - 'id' - 'created_at')::text)) = 1
  ), gone AS (
    DELETE FROM shared_plots p
    USING dup d
    WHERE upper(btrim(p.plot_name)) = d.k
      AND p.id <> d.keep_id
    RETURNING p.plot_name, p.nursery_name
  )
  SELECT count(*),
         coalesce(string_agg(DISTINCT (g.plot_name || ' (' || g.nursery_name || ')'), ', '), '')
    INTO v_del, v_gone
  FROM gone g;

  SELECT count(*) INTO v_total FROM shared_plots;

  SELECT count(*) INTO v_left
  FROM (SELECT 1 FROM shared_plots GROUP BY upper(btrim(plot_name)) HAVING count(*) > 1) z;

  SELECT coalesce(string_agg(x.txt, ' / ' ORDER BY x.txt), '')
    INTO v_diff
  FROM (
    SELECT upper(btrim(plot_name)) || ': ' || count(*) || ' rows, nurseries ' ||
           string_agg(DISTINCT nursery_name, ' and ') AS txt
    FROM shared_plots
    GROUP BY upper(btrim(plot_name))
    HAVING count(*) > 1
  ) x;

  SELECT coalesce(string_agg(y.txt, ' / ' ORDER BY y.txt), '')
    INTO v_spell
  FROM (
    SELECT string_agg(DISTINCT plot_name, ' beside ') AS txt
    FROM shared_plots
    GROUP BY left(upper(translate(plot_name, ' -_.', '')), 1) ||
             ltrim(substr(upper(translate(plot_name, ' -_.', '')), 2), '0')
    HAVING count(DISTINCT plot_name) > 1
  ) y;

  IF v_left = 0 THEN
    IF to_regclass('public.shared_plots_one_row_per_plot') IS NULL THEN
      CREATE UNIQUE INDEX shared_plots_one_row_per_plot
        ON shared_plots (upper(btrim(plot_name)));
      v_idx := 'INSTALLED';
    ELSE
      v_idx := 'already installed';
    END IF;
  ELSE
    v_idx := 'NOT installed, a plot still carries rows that differ';
  END IF;

  PERFORM set_config('mjm.del',   coalesce(v_del::text, '0'), false);
  PERFORM set_config('mjm.gone',  coalesce(v_gone, ''), false);
  PERFORM set_config('mjm.diff',  coalesce(v_diff, ''), false);
  PERFORM set_config('mjm.left',  coalesce(v_left::text, '0'), false);
  PERFORM set_config('mjm.total', coalesce(v_total::text, '0'), false);
  PERFORM set_config('mjm.idx',   coalesce(v_idx, ''), false);
  PERFORM set_config('mjm.spell', coalesce(v_spell, ''), false);
END $$;

SELECT 1 AS ord,
       'Copies deleted' AS item,
       current_setting('mjm.del') ||
       CASE WHEN current_setting('mjm.del') = '0'
            THEN ' -- nothing to report, every plot already had one row'
            ELSE ': ' || current_setting('mjm.gone') END AS detail
UNION ALL
SELECT 2, 'Plots on the list now', current_setting('mjm.total') || ' rows in shared_plots'
UNION ALL
SELECT 3, 'Plots still carrying more than one row',
       CASE WHEN current_setting('mjm.left') = '0'
            THEN 'nothing to report'
            ELSE current_setting('mjm.left') || ': ' || current_setting('mjm.diff') ||
                 ' -- these rows DIFFER, so nothing was deleted. Decide which is right and remove the other with the cross on the settings page.' END
UNION ALL
SELECT 4, 'Unique index, so a second row cannot land again', current_setting('mjm.idx')
UNION ALL
SELECT 5, 'One plot spelled two ways, NOT touched',
       CASE WHEN current_setting('mjm.spell') = ''
            THEN 'nothing to report'
            ELSE current_setting('mjm.spell') ||
                 ' -- the app reads these as one plot. Picking a spelling is yours to decide.' END
ORDER BY ord;
