-- Seeds Control: the 2026 orders from the office sheet
-- Oil Palm Seeds Delivery Schedule, tab 2026, put into nops_seed_orders and
-- nops_seed_deliveries. One order per row of the sheet, one delivery per
-- delivery date. What ARRIVED is not keyed here: the page matches Seeds In by itself.
--
-- Safe to run twice: an order whose PO is already there is skipped.
-- Batches 246 to 250 arrived in Nov and Dec 2025 against the 2025 orders, which
-- are not in this sheet, so they are set aside as on no order (Undo on the page
-- puts them back on the rule).
--
-- WHAT A GOOD RESULT LOOKS LIKE: one row reading
--   orders 4 | deliveries 38 | ordered 406000 | set aside 5

DO $do$
DECLARE oid BIGINT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '021830 / 022217 / 022475') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('021830 / 022217 / 022475', '2026-01-09', 'KIMIA UTAMA SDN BHD', 'AAR HYBRIDA 1S', 'Imported from the 2026 Delivery Schedule sheet. Unable to supply 40K seeds, moving to year 2027.', 'Import 2026 sheet') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-01-09', 10000, NULL),
      (oid, '2026-02-13', 10000, NULL),
      (oid, '2026-03-05', 10000, NULL),
      (oid, '2026-04-10', 10000, NULL),
      (oid, '2026-05-07', 10000, NULL),
      (oid, '2026-06-22', 10000, NULL),
      (oid, '2026-06-24', 10000, NULL),
      (oid, '2026-07-17', 10000, NULL),
      (oid, '2026-08-11', 10000, NULL),
      (oid, '2026-08-11', 10000, 'Not supplied, moving to 2027'),
      (oid, '2026-09-16', 10000, NULL),
      (oid, '2026-09-16', 10000, 'Not supplied, moving to 2027'),
      (oid, '2026-10-13', 10000, NULL),
      (oid, '2026-11-16', 10000, NULL),
      (oid, '2026-12-08', 10000, NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '021831') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('021831', '2025-12-29', 'PAMOL PLANTATIONS SDN BHD', 'IOI DXP HYBRID', 'Imported from the 2026 Delivery Schedule sheet.', 'Import 2026 sheet') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2025-12-29', 10000, NULL),
      (oid, '2026-02-13', 10000, NULL),
      (oid, '2026-03-06', 10000, NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '021832 / 023114') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('021832 / 023114', '2026-04-27', 'IOI PLANTATION SDN BHD', 'IOI DXP HYBRID', 'Imported from the 2026 Delivery Schedule sheet.', 'Import 2026 sheet') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-04-27', 10000, NULL),
      (oid, '2026-05-25', 6000, NULL),
      (oid, '2026-06-19', 10000, NULL),
      (oid, '2026-10-26', 10000, NULL),
      (oid, '2026-12-21', 10000, NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '021833 / 022196 / 022452 / 023113') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('021833 / 022196 / 022452 / 023113', '2026-01-09', 'TUNAS SERVICES ENTERPRISE (United Plantation)', 'UP PREMIER HYBRID', 'Imported from the 2026 Delivery Schedule sheet.', 'Import 2026 sheet') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-01-09', 10000, NULL),
      (oid, '2026-01-30', 10000, NULL),
      (oid, '2026-03-13', 10000, NULL),
      (oid, '2026-04-11', 10000, NULL),
      (oid, '2026-05-15', 10000, NULL),
      (oid, '2026-05-21', 10000, NULL),
      (oid, '2026-06-22', 10000, NULL),
      (oid, '2026-07-17', 10000, NULL),
      (oid, '2026-08-10', 10000, NULL),
      (oid, '2026-08-17', 10000, NULL),
      (oid, '2026-09-28', 10000, NULL),
      (oid, '2026-11-02', 10000, NULL),
      (oid, '2026-11-30', 15000, NULL),
      (oid, '2026-12-11', 15000, NULL),
      (oid, '2026-12-31', 30000, 'December order, delivery date not set in the sheet');
  END IF;
  INSERT INTO public.nops_seed_delivery_links (batch_name, delivery_id, linked_by)
  SELECT b, NULL, 'Import 2026 sheet' FROM unnest(ARRAY['246','247','248','249','250']) b
  ON CONFLICT (batch_name) DO NOTHING;
END $do$;

SELECT 'orders ' || (SELECT count(*) FROM public.nops_seed_orders WHERE created_by = 'Import 2026 sheet')::text AS orders,
       'deliveries ' || (SELECT count(*) FROM public.nops_seed_deliveries d JOIN public.nops_seed_orders o ON o.id = d.order_id WHERE o.created_by = 'Import 2026 sheet')::text AS deliveries,
       'ordered ' || (SELECT coalesce(sum(d.qty),0) FROM public.nops_seed_deliveries d JOIN public.nops_seed_orders o ON o.id = d.order_id WHERE o.created_by = 'Import 2026 sheet')::text AS ordered,
       'set aside ' || (SELECT count(*) FROM public.nops_seed_delivery_links WHERE delivery_id IS NULL AND batch_name IN ('246','247','248','249','250'))::text AS set_aside;