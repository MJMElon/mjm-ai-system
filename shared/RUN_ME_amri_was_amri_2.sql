-- ========================================================================
-- AMRI IS AMRI 2
-- shared/RUN_ME_amri_was_amri_2.sql
--
-- The office confirmed the worker the phones recorded as Amri is the
-- register row Amri 2. This writes Amri into that row former names
-- (previous_names), which the Worker Record and the salary claim both read,
-- so the Amri records are credited to Amri 2. Nothing else is changed:
-- no name is rewritten and no record is touched. Safe to run twice.
--
-- A GOOD RESULT is one line reading: Amri 2 -- former names include Amri.
-- Then open Work Maintenance on September and October for the nursery and
-- the ticks fill in by themselves.
-- ========================================================================
ALTER TABLE mjmnpayroll_workers
  ADD COLUMN IF NOT EXISTS previous_names JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE mjmnpayroll_workers
   SET previous_names = COALESCE(previous_names, '[]'::jsonb) || jsonb_build_array('Amri')
 WHERE btrim(full_name) = 'Amri 2'
   AND NOT (COALESCE(previous_names, '[]'::jsonb) @> to_jsonb('Amri'::text));

SELECT full_name,
       CASE WHEN previous_names @> to_jsonb('Amri'::text)
            THEN 'former names include Amri -- done'
            ELSE 'Amri is NOT in its former names' END AS result,
       previous_names::text AS former_names
  FROM mjmnpayroll_workers
 WHERE btrim(full_name) = 'Amri 2';
