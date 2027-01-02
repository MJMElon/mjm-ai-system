-- Date the work was done, on each Claimable Pre-Transplanting send.
-- Run once in the Supabase SQL Editor. Safe to run twice.
-- It adds one nullable column and changes nothing else: no month, quantity
-- or crew moves.

ALTER TABLE nops_transplant_sends ADD COLUMN IF NOT EXISTS work_date DATE;

-- Check: the column exists, and how many sends already carry a date.
-- Good result: column_present = 1. Dates are 0 until the office keys them.
SELECT
  (SELECT count(*) FROM information_schema.columns
    WHERE table_name = 'nops_transplant_sends' AND column_name = 'work_date') AS column_present,
  (SELECT count(*) FROM nops_transplant_sends WHERE work_date IS NOT NULL) AS dates_keyed,
  (SELECT count(*) FROM nops_transplant_sends) AS sends_total;
