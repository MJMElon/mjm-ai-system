-- ============================================================================
-- DELETE THE TESTING DELIVERY ORDER  (DO-2FD8C501)
-- ============================================================================
-- The office, 28 Dec 2026, over two SOLD cards on the Main Nursery Movement
-- Report: delete these two records, they are only testing.
--
-- WHAT THE TWO RECORDS ARE. They are the two LINES of ONE delivery order:
--
--     DO-2FD8C501    15 Dec 2026    Testing 123    AL 2FD8C5    Delivered
--         line 1     plot B1    batch 252    2 seedlings
--         line 2     plot B1    batch 253    1 seedling
--
-- It is the ONLY live testing sale in the whole database. Every other testing
-- order is already Cancelled, so it is already off every figure.
--
-- WHAT GOES
--   the delivery order row
--   its 3 scan rows, seals 004187, 004188 and 004189
--
-- WHAT STAYS
--   the DO photo and the customer signature, which sit in storage. A blob
--     costs nothing where it is and nothing names it once the row is gone.
--   the consent of AL 2FD8C5, which still allocates seals 004187 to 004195.
--   the order AL 2FD8C5 itself, and the replacement order EA-2FD8C5.
--
-- WHY THE SCANS GO WITH IT, and this is the one thing a plain delete of the
-- order would get wrong: seal_sync_do fires on INSERT and on UPDATE and NOT
-- on DELETE, so deleting the order tells Seal Manage nothing. A scan row left
-- behind reads as a seal collected on an order that does not exist.
--
-- WHAT MOVES
--   Main Nursery Movement Report: B1 Sold drops 2 on batch 252 and 1 on
--     batch 253, and B1 Balance reads 3 higher.
--   Stock and Sales, and the maintenance capacity link: B1 reads 3 higher.
--   AL 2FD8C5 balance goes from 6 back to 9. The database works that out
--     by itself, through al_balance_follow_do and al_balance_from_dos.
--   Seal Manage: seals 004187 to 004189 leave Seal used and read as Seal
--     with Customer on that consent again.
--
-- WHAT DOES NOT MOVE
--   Pusingan Jualan on Life of Plot, and the Site Audit. A testing order is
--     already left out of those, by its remark.
--   Any payroll. Nobody was ticked as having loaded this order, so it paid
--     nobody, and a Checked row froze its figure on the day it was agreed.
--
-- Safe to run twice. A second run deletes nothing and reads exactly the same.
-- ============================================================================

DO $$
DECLARE
  v_do    text    := 'DO-2FD8C501';
  n_scan  integer := 0;
  n_do    integer := 0;
  v_al    text;
BEGIN
  SELECT al_number INTO v_al
    FROM public.shared_do_records
   WHERE do_number = v_do;

  -- The scans first. Deleting the order does not fire seal_sync_do.
  DELETE FROM public.fcportal_scan_records WHERE do_number = v_do;
  GET DIAGNOSTICS n_scan = ROW_COUNT;

  DELETE FROM public.shared_do_records WHERE do_number = v_do;
  GET DIAGNOSTICS n_do = ROW_COUNT;

  PERFORM set_config('mjm.n_scan', COALESCE(n_scan::text, '0'), false);
  PERFORM set_config('mjm.n_do',   COALESCE(n_do::text,   '0'), false);
  PERFORM set_config('mjm.al',     COALESCE(v_al, '2FD8C5'), false);
END $$;

-- WHAT A GOOD RESULT LOOKS LIKE. Six lines, every verdict OK.
-- Line 1 reads 1 order row and 3 scan rows the first time it is run, and
-- 0 and 0 every time after that, which is the file being safe to run twice.
-- Line 4 must read 9 of 9 ordered: nothing was ever collected on that order.
SELECT 1 AS ord,
       'deleted this run' AS what,
       COALESCE(current_setting('mjm.n_do', true), '0') || ' order row, '
         || COALESCE(current_setting('mjm.n_scan', true), '0') || ' scan rows'
         AS reads,
       'OK' AS verdict
UNION ALL
SELECT 2,
       'the order is gone',
       COUNT(*)::text || ' rows named DO-2FD8C501',
       CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NOT OK' END
  FROM public.shared_do_records
 WHERE do_number = 'DO-2FD8C501'
UNION ALL
SELECT 3,
       'its scan rows are gone',
       COUNT(*)::text || ' scan rows named DO-2FD8C501',
       CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NOT OK' END
  FROM public.fcportal_scan_records
 WHERE do_number = 'DO-2FD8C501'
UNION ALL
SELECT 4,
       'AL 2FD8C5 balance',
       COALESCE(MAX(balance_quantity)::text, 'no AL row') || ' of '
         || COALESCE(MAX(quantity_ordered)::text, '?') || ' ordered',
       CASE WHEN MAX(balance_quantity) IS NOT DISTINCT FROM MAX(quantity_ordered)
            THEN 'OK' ELSE 'NOT OK' END
  FROM public.shared_al_orders
 WHERE al_number = '2FD8C5'
UNION ALL
SELECT 5,
       'seals 004187 to 004189',
       COUNT(*)::text || ' scan rows still hold them',
       CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'LOOK' END
  FROM public.fcportal_scan_records
 WHERE barcode IN ('004187', '004188', '004189')
UNION ALL
SELECT 6,
       'live testing sales left anywhere',
       COUNT(*)::text || ' delivery orders',
       CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'LOOK' END
  FROM public.shared_do_records d
  LEFT JOIN public.shared_al_orders a ON a.al_number = d.al_number
 WHERE (upper(COALESCE(d.remark, '')) LIKE '%TEST%'
     OR upper(COALESCE(a.customer_name, '')) LIKE '%TEST%')
   AND COALESCE(d.status, '') <> 'Cancelled'
   AND position('[CANCELLED]' in COALESCE(d.remark, '')) = 0
 ORDER BY ord;
