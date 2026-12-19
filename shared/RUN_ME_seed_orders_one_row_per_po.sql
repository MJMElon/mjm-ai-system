-- Seeds Control: the 2026 orders, ONE ROW PER PO, read off the POs themselves
-- The first import (RUN_ME_seed_orders_2026.sql) put several POs on one row, off the
-- office sheet. This takes those four rows away and puts each PO on a row of its own,
-- one delivery per MONTH OF DELIVERY on the PO, due the last day of that month (the
-- way the page stores a month). FOC is not counted, it is named in the remark.
-- PO 023115 is already a row of its own and is not touched.
--
-- Nothing else is lost: no batch was linked to those four rows and no IP date was keyed.
-- If a delivery of the old rows has a link or an IP date, NOTHING is done and the
-- result reads old rows left 4.
-- The Dec 2025 line of PO 022196 is left out, the link starts in 2026.
-- Batch 251 (Pamol, arrived 29 Dec 2025) is linked by hand to the Pamol Jan 2026 line.
--
-- Safe to run twice: a PO already on its own row is skipped.
--
-- WHAT A GOOD RESULT LOOKS LIKE: one row reading
--   POs 10 | deliveries 38 | ordered 406,000 | old rows left 0 | 251 linked yes

DO $do$
DECLARE oid BIGINT;
BEGIN
  IF EXISTS (
       SELECT 1 FROM public.nops_seed_deliveries d JOIN public.nops_seed_orders o ON o.id = d.order_id
       WHERE o.po_no LIKE '% / %' AND (d.ip_applied_on IS NOT NULL OR EXISTS (SELECT 1 FROM public.nops_seed_delivery_links l WHERE l.delivery_id = d.id))) THEN
    RETURN;
  END IF;
  DELETE FROM public.nops_seed_deliveries WHERE order_id IN (SELECT id FROM public.nops_seed_orders WHERE po_no LIKE '% / %');
  DELETE FROM public.nops_seed_orders WHERE po_no LIKE '% / %';
  DELETE FROM public.nops_seed_deliveries WHERE order_id IN (SELECT id FROM public.nops_seed_orders WHERE po_no = '021831' AND created_by = 'Import 2026 sheet');
  DELETE FROM public.nops_seed_orders WHERE po_no = '021831' AND created_by = 'Import 2026 sheet';
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '021830') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('021830', '2025-07-25', 'KIMIA UTAMA SDN BHD', 'AAR HYBRIDA 1S', 'FOC not counted: 3,000 seeds.', 'Import 2026 PO') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-01-31', 10000, NULL),
      (oid, '2026-02-28', 10000, NULL),
      (oid, '2026-03-31', 10000, NULL),
      (oid, '2026-04-30', 10000, NULL),
      (oid, '2026-05-31', 10000, NULL),
      (oid, '2026-06-30', 10000, NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '022217') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('022217', '2025-11-17', 'KIMIA UTAMA SDN BHD', 'AAR HYBRIDA 1S', 'FOC not counted: 3,500 seeds.', 'Import 2026 PO') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-06-30', 10000, NULL),
      (oid, '2026-07-31', 10000, NULL),
      (oid, '2026-08-31', 10000, NULL),
      (oid, '2026-09-30', 10000, NULL),
      (oid, '2026-10-31', 10000, NULL),
      (oid, '2026-11-30', 10000, NULL),
      (oid, '2026-12-31', 10000, NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '022475') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('022475', '2026-02-05', 'KIMIA UTAMA SDN BHD', 'AAR HYBRIDA 1S', 'FOC not counted: 1,000 seeds. Aug and Sep 2026 not supplied, moving to 2027.', 'Import 2026 PO') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-08-31', 10000, 'Not supplied, moving to 2027'),
      (oid, '2026-09-30', 10000, 'Not supplied, moving to 2027');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '021831') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('021831', '2025-07-25', 'PAMOL PLANTATIONS SDN BHD', 'IOI DXP HYBRID', 'FOC not counted: 2,100 seeds.', 'Import 2026 PO') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-01-31', 10000, NULL),
      (oid, '2026-02-28', 10000, NULL),
      (oid, '2026-03-31', 10000, NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '021832') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('021832', '2025-07-25', 'IOI PLANTATION SDN BHD', 'IOI DXP HYBRID', 'FOC not counted: 1,820 seeds.', 'Import 2026 PO') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-04-30', 10000, NULL),
      (oid, '2026-05-31', 6000, NULL),
      (oid, '2026-06-30', 10000, NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '023114') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('023114', '2026-08-14', 'IOI PLANTATION SDN BHD', 'IOI DXP HYBRID', 'FOC not counted: 1,000 seeds.', 'Import 2026 PO') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-10-31', 10000, NULL),
      (oid, '2026-12-31', 10000, NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '021833') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('021833', '2025-07-25', 'TUNAS SERVICES ENTERPRISE (United Plantation)', 'UP PREMIER HYBRID', 'FOC not counted: 2,100 seeds.', 'Import 2026 PO') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-01-31', 10000, NULL),
      (oid, '2026-03-31', 10000, NULL),
      (oid, '2026-05-31', 10000, NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '022196') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('022196', '2025-11-10', 'TUNAS SERVICES ENTERPRISE (United Plantation)', 'UP PREMIER HYBRID', 'FOC not counted: 1,400 seeds. The Dec 2025 delivery (10,000) is left out: before 2026.', 'Import 2026 PO') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-01-31', 10000, NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '022452') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('022452', '2026-01-29', 'TUNAS SERVICES ENTERPRISE (United Plantation)', 'UP PREMIER HYBRID', 'FOC not counted: 7,000 seeds.', 'Import 2026 PO') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-04-30', 10000, NULL),
      (oid, '2026-05-31', 10000, NULL),
      (oid, '2026-06-30', 10000, NULL),
      (oid, '2026-07-31', 20000, NULL),
      (oid, '2026-08-31', 10000, NULL),
      (oid, '2026-09-30', 10000, NULL),
      (oid, '2026-10-31', 10000, NULL),
      (oid, '2026-11-30', 10000, NULL),
      (oid, '2026-12-31', 10000, NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.nops_seed_orders WHERE po_no = '023113') THEN
    INSERT INTO public.nops_seed_orders (po_no, order_date, supplier, breed, remark, created_by) VALUES ('023113', '2026-08-14', 'TUNAS SERVICES ENTERPRISE (United Plantation)', 'UP PREMIER HYBRID', 'FOC not counted: 2,800 seeds.', 'Import 2026 PO') RETURNING id INTO oid;
    INSERT INTO public.nops_seed_deliveries (order_id, due_date, qty, remark) VALUES
      (oid, '2026-11-30', 20000, NULL),
      (oid, '2026-12-31', 20000, NULL);
  END IF;
  INSERT INTO public.nops_seed_delivery_links (batch_name, delivery_id, linked_by)
  SELECT '251', d.id, 'Import 2026 PO' FROM public.nops_seed_deliveries d JOIN public.nops_seed_orders o ON o.id = d.order_id
  WHERE o.po_no = '021831' AND d.due_date = '2026-01-31'
  ON CONFLICT (batch_name) DO NOTHING;
END $do$;

SELECT 'POs ' || (SELECT count(*) FROM public.nops_seed_orders WHERE created_by = 'Import 2026 PO')::text AS pos,
       'deliveries ' || (SELECT count(*) FROM public.nops_seed_deliveries d JOIN public.nops_seed_orders o ON o.id = d.order_id WHERE o.created_by = 'Import 2026 PO')::text AS deliveries,
       'ordered ' || to_char((SELECT coalesce(sum(d.qty),0) FROM public.nops_seed_deliveries d JOIN public.nops_seed_orders o ON o.id = d.order_id WHERE o.created_by = 'Import 2026 PO'), 'FM999,999,999') AS ordered,
       'old rows left ' || (SELECT count(*) FROM public.nops_seed_orders WHERE po_no LIKE '% / %' OR created_by = 'Import 2026 sheet')::text AS old_rows,
       '251 linked ' || CASE WHEN EXISTS (SELECT 1 FROM public.nops_seed_delivery_links l JOIN public.nops_seed_deliveries d ON d.id = l.delivery_id JOIN public.nops_seed_orders o ON o.id = d.order_id WHERE l.batch_name = '251' AND o.po_no = '021831') THEN 'yes' ELSE 'no' END AS link_251;