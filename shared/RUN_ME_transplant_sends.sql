-- ════════════════════════════════════════════════════════════════════════
-- SENDING THREE JOBS AHEAD OF THE VERIFY
-- shared/RUN_ME_transplant_sends.sql
--
-- Run this whole file in the Supabase SQL Editor. It creates ONE table and
-- nothing else: no existing table is read, changed or dropped, and it is
-- safe to run twice.
--
-- ── What this is for ──
--
-- A transplant reaches the FC Portal only once its line is signed off on
-- the batch report Tab 3 (transplantRowSigned). That is right for the
-- TRANSPLANTING job, which is what the drone count checks.
--
-- It is wrong for the other three. Blanket spray, lining and polybag
-- filling are paid BY THE BAG, and the bags are filled and lined before
-- anybody counts anything. The crew has done the work and has to be paid
-- this month, whether or not the checker has got to the drone count yet.
--
-- So the office can SEND those three ahead of the verify, one tick each,
-- and this table is the record of what was sent. The office:
--
--   "一旦admin填进去了图一 (图二假设我还没填) 图三这里要show admin填了我还没
--    填的plot ... 如果是我填了的照常直接flow过去FC portal"
--
-- ── IT PAYS NOBODY ──
--
-- A row here only OPENS the job on the FC board. The money is still
-- nops_transplant_field_records, written by the conductor with the crew on
-- it and agreed by the office with the Check tick, exactly as before. If
-- this table is empty the whole system behaves as it did.
--
-- ── A CORRECTION IS ITS OWN ROW, IN THE MONTH IT IS MADE ──
--
-- The office: "例如我上个月填lining 1000, 结果我这个月发现是800 我可以edit成
-- 800 然后这个月会变成-200 要把上个月的扣回来".
--
-- Last month is signed and paid, so it is not touched. The correction is a
-- new row carrying -200 under THIS month, pointing at the row it corrects.
-- The quantity a plot and job now stands at is the sum of its live rows.
--
-- That is the rule the Transplanting Report already follows for a stock
-- calibration: an amendment belongs to the range that covers the day it
-- was made, never the day the seedlings went out.
--
-- Correcting a send in the month it was made is NOT a correction row --
-- nothing has been paid yet, so the app changes the figure in place. Only
-- a month that has gone by gets a row of its own, which is what the
-- partial unique index below allows and refuses.
-- ════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS nops_transplant_sends (
  id             BIGSERIAL PRIMARY KEY,
  plot_name      TEXT        NOT NULL,
  nursery_name   TEXT,
  -- The batches the ledger names for this plot, as it spells them, so the
  -- board can hand the conductor the same batch list a verified plot gets.
  -- NULL on a plot the office added by hand, which is not a gap: nobody knows
  -- yet which batch will go in, and a record saved against a batchless send is
  -- itself batchless, which the board reads as covering every batch. That is
  -- what makes the job not come back when a transplant lands there later.
  batch_name     TEXT,
  -- blanket_spray | lining | polybag_fill off a batch report card: never
  -- transplanting there, that one being what the drone count is for.
  -- A plot the office ADDS BY HAND offers all four, having no card and no
  -- signature on the way. TP_ADD_JOBS in plot_maintenance_script.js is it.
  work_type      TEXT        NOT NULL,
  -- The polybag quantity. NEGATIVE on a correction.
  qty            NUMERIC     NOT NULL,
  -- Dec 2026 -- the month this is PAID in, in the wording the maintenance
  -- schedule and nops_transplant_field_records.schedule_month already use.
  schedule_month TEXT        NOT NULL,
  -- The send this one corrects, where it is a correction.
  corrects       BIGINT      REFERENCES nops_transplant_sends(id),
  sent_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_by        TEXT,
  -- A SEND TAKEN BACK IS A RECORD AND NEVER A DELETE, the same choice the
  -- rejected signup and the admin-closed plot made. The index below is
  -- partial on this, so the same plot and job can be sent again afterwards.
  removed_at     TIMESTAMPTZ,
  removed_by     TEXT
);

-- One live send per plot per job per month. A second tick in the same month
-- is the same work twice, and the office correcting a figure inside its own
-- month changes the row rather than adding one.
CREATE UNIQUE INDEX IF NOT EXISTS nops_transplant_sends_once
  ON nops_transplant_sends (plot_name, work_type, schedule_month)
  WHERE removed_at IS NULL;

-- What the board asks for: every live send for a nursery.
CREATE INDEX IF NOT EXISTS nops_transplant_sends_nursery_idx
  ON nops_transplant_sends (nursery_name, schedule_month);

-- And what the phone asks for: every live send of one plot.
CREATE INDEX IF NOT EXISTS nops_transplant_sends_plot_idx
  ON nops_transplant_sends (plot_name) WHERE removed_at IS NULL;


-- ── Row-level security ──────────────────────────────────────────────────
-- THE SAME GATE nops_transplant_field_records CARRIES, and it has to be the
-- same one rather than merely a gate: this table decides which jobs reach a
-- conductor board, so a looser rule here is a door the table beside it does
-- not have. A worker signs in with a PIN and is anon: anon reads this
-- through worker_* functions or not at all, as it reads everything else.
--
-- THE FIRST VERSION ASKED FOR THE WRAPPER AND NOT THE GATE, and the live
-- database has the gate and no wrapper -- so it fell to the open branch and
-- wrote USING (true), which every signed-in account passes, customer logins
-- among them. _mjm_ops_staff() is asked for in its own right now, and the
-- open branch is the last resort it was meant to be.
ALTER TABLE nops_transplant_sends ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  has_fn boolean := EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = '_mjm_ops_staff');
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname = 'public' AND p.proname = '_mjm_close_table') THEN
    PERFORM public._mjm_close_table('nops_transplant_sends', 'maint');
    RAISE NOTICE 'closed with the internal-staff gate';
  ELSE
    DROP POLICY IF EXISTS "Authenticated read maint"  ON nops_transplant_sends;
    DROP POLICY IF EXISTS "Authenticated write maint" ON nops_transplant_sends;
    IF has_fn THEN
      CREATE POLICY "Authenticated read maint" ON nops_transplant_sends
        FOR SELECT TO authenticated
        USING ((SELECT public._mjm_ops_staff()));
      CREATE POLICY "Authenticated write maint" ON nops_transplant_sends
        FOR ALL TO authenticated
        USING ((SELECT public._mjm_ops_staff()))
        WITH CHECK ((SELECT public._mjm_ops_staff()));
      RAISE NOTICE 'closed with _mjm_ops_staff, the same gate the field records carry';
    ELSE
      CREATE POLICY "Authenticated read maint"  ON nops_transplant_sends
        FOR SELECT TO authenticated USING (true);
      CREATE POLICY "Authenticated write maint" ON nops_transplant_sends
        FOR ALL TO authenticated USING (true) WITH CHECK (true);
      RAISE NOTICE 'closed to signed-in staff -- run migration_rls_hardening_2.sql for the finer gate';
    END IF;
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON nops_transplant_sends TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE nops_transplant_sends_id_seq TO authenticated;

-- The phone does not call Postgres, it calls PostgREST, which answers from a
-- cached picture of the schema. Until that is rebuilt the new table is
-- "Could not find the table" to the app, which reads exactly like this file
-- never having been run.
NOTIFY pgrst, 'reload schema';


-- ── What you should see ─────────────────────────────────────────────────
-- The SQL Editor shows only the LAST statements result, so this is one
-- query. Every "column" row is one the app writes, "policies" must be 2 or
-- more, and "sends" is 0 until the office ticks the first job.
--
--   column     work_type       text
--   column     qty             numeric
--   ...
--   index      nops_transplant_sends_once   one live send per plot per job
--   policies   2                            row-level security policies
--   gate       internal staff only          who can read and write it
--   sends      0                            nothing sent yet
--   VERDICT    ready
--
-- THE "gate" ROW IS THE ONE TO READ, and it is here because counting the
-- policies was what hid a hole: two policies reading USING (true) is two
-- policies and no gate at all. Where it says ANY signed-in account on a
-- database that has _mjm_ops_staff, the VERDICT below refuses.
-- ────────────────────────────────────────────────────────────────────────
SELECT * FROM (
  SELECT 1 AS ord, 'column'::text AS what, column_name::text AS value, data_type::text AS detail
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'nops_transplant_sends'
  UNION ALL
  SELECT 2, 'index', indexname::text, 'unique: one live send per plot per job per month'
    FROM pg_indexes
   WHERE schemaname = 'public' AND indexname = 'nops_transplant_sends_once'
  UNION ALL
  SELECT 3, 'policies', count(*)::text, 'row-level security policies on the table'
    FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'nops_transplant_sends'
  UNION ALL
  SELECT 4, 'gate',
         CASE
           WHEN EXISTS (SELECT 1 FROM pg_policies
                         WHERE schemaname = 'public'
                           AND tablename = 'nops_transplant_sends'
                           AND coalesce(qual, '') LIKE '%_mjm_ops_staff%')
             THEN 'internal staff only'
           WHEN EXISTS (SELECT 1 FROM pg_policies
                         WHERE schemaname = 'public'
                           AND tablename = 'nops_transplant_sends'
                           AND btrim(coalesce(qual, '')) = 'true')
             THEN 'ANY signed-in account'
           ELSE 'no policy grants a read'
         END,
         'who can read and write this table'
  UNION ALL
  SELECT 5, 'sends', count(*)::text, 'jobs sent ahead of the verify so far'
    FROM nops_transplant_sends
  UNION ALL
  SELECT 9, 'VERDICT',
         CASE WHEN (SELECT count(*) FROM pg_policies
                     WHERE schemaname = 'public'
                       AND tablename = 'nops_transplant_sends') >= 2
               AND EXISTS (SELECT 1 FROM pg_indexes
                            WHERE schemaname = 'public'
                              AND indexname = 'nops_transplant_sends_once')
               AND NOT (
                     EXISTS (SELECT 1 FROM pg_proc p
                               JOIN pg_namespace n ON n.oid = p.pronamespace
                              WHERE n.nspname = 'public'
                                AND p.proname = '_mjm_ops_staff')
                 AND EXISTS (SELECT 1 FROM pg_policies
                              WHERE schemaname = 'public'
                                AND tablename = 'nops_transplant_sends'
                                AND btrim(coalesce(qual, '')) = 'true')
                   )
              THEN 'ready' ELSE 'something above is missing' END,
         'the office can now send a job ahead of the verify'
) x
ORDER BY ord, value;
