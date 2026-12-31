-- A PAID WEBSITE ORDER BECOMES COMPLETED WHEN ITS AL BALANCE REACHES NOUGHT
--
-- The office, Dec 2026: if the AL balance is 0, the website order changes
-- to Completed by itself, for a paid order.
--
-- The link: shared_al_orders.al_number IS salesweb_customer_orders
-- .order_number (one AL per order). The AL balance is worked out from its
-- DOs by al_balance_from_dos (RUN_ME_al_balance_is_the_dos.sql), and every
-- DO added, edited, cancelled or deleted rewrites the AL row, so a trigger
-- AFTER that row changes sees the real balance whichever app saved the DO.
--
-- What counts as paid: the order status reads Paid or Ready for Collection.
-- Pending Payment and Partially Paid are left alone, and so are Cancelled,
-- Closed, Refunded, deleted and archived orders. An AL with nothing ordered
-- (quantity 0) completes nothing.
--
-- What it writes is what the office Completed press writes: the status,
-- updated_at and a timeline line, changed_by System. It does NOT touch
-- amount_paid. It never takes an order back out of Completed: a DO
-- cancelled afterwards leaves the order Completed for the office to judge.
--
-- It can never refuse a DO: the order update is inside its own block, and a
-- failure there is a warning, not an error, so the DO still saves.
--
-- It works from both ends: when the LAST DO brings the AL to nought, and
-- when an order already at nought (collected before it was paid) is then
-- marked Paid or Ready for Collection.
--
-- Safe to run twice. Section 4 sweeps the orders already sitting at nought.

-- 1. one order: complete it if it is paid and its AL is at nought
CREATE OR REPLACE FUNCTION public.salesweb_complete_if_collected(p_order uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  o record;
  a record;
BEGIN
  SELECT id, status, order_number INTO o FROM public.salesweb_customer_orders
   WHERE id = p_order AND status IN ('Paid', 'Ready for Collection')
     AND deleted_at IS NULL AND archived_at IS NULL;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT al_number, quantity_ordered, balance_quantity INTO a FROM public.shared_al_orders
   WHERE upper(btrim(al_number)) = upper(btrim(o.order_number)) LIMIT 1;
  IF NOT FOUND OR a.balance_quantity IS DISTINCT FROM 0 OR COALESCE(a.quantity_ordered, 0) <= 0 THEN
    RETURN false;
  END IF;
  UPDATE public.salesweb_customer_orders SET status = 'Completed', updated_at = now()
   WHERE id = o.id AND status = o.status;
  INSERT INTO public.salesweb_order_timeline (order_id, status, note, changed_by)
  VALUES (o.id, 'Completed',
          'Status changed from ' || o.status || ' to Completed: AL ' || a.al_number
          || ' balance is 0 (all ' || a.quantity_ordered || ' collected)', 'System');
  RETURN true;
END
$fn$;

-- 2. the AL side: the balance has just reached nought
CREATE OR REPLACE FUNCTION public.salesweb_complete_on_al_zero()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  oid_ uuid;
BEGIN
  IF NEW.balance_quantity IS DISTINCT FROM 0 OR COALESCE(NEW.quantity_ordered, 0) <= 0 THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.balance_quantity IS NOT DISTINCT FROM 0 THEN
    RETURN NULL;
  END IF;
  BEGIN
    FOR oid_ IN SELECT id FROM public.salesweb_customer_orders
                 WHERE upper(btrim(order_number)) = upper(btrim(NEW.al_number))
    LOOP
      PERFORM public.salesweb_complete_if_collected(oid_);
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'salesweb_complete_on_al_zero %: %', NEW.al_number, SQLERRM;
  END;
  RETURN NULL;
END
$fn$;

DROP TRIGGER IF EXISTS salesweb_complete_on_al_zero ON public.shared_al_orders;
CREATE TRIGGER salesweb_complete_on_al_zero
AFTER INSERT OR UPDATE ON public.shared_al_orders
FOR EACH ROW EXECUTE FUNCTION public.salesweb_complete_on_al_zero();

-- 3. the order side: an order already at nought has just been marked paid
CREATE OR REPLACE FUNCTION public.salesweb_complete_on_paid()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
BEGIN
  IF NEW.status IN ('Paid', 'Ready for Collection')
     AND NEW.status IS DISTINCT FROM OLD.status THEN
    BEGIN
      PERFORM public.salesweb_complete_if_collected(NEW.id);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'salesweb_complete_on_paid %: %', NEW.order_number, SQLERRM;
    END;
  END IF;
  RETURN NULL;
END
$fn$;

DROP TRIGGER IF EXISTS salesweb_complete_on_paid ON public.salesweb_customer_orders;
CREATE TRIGGER salesweb_complete_on_paid
AFTER UPDATE OF status ON public.salesweb_customer_orders
FOR EACH ROW EXECUTE FUNCTION public.salesweb_complete_on_paid();

-- 4. sweep the paid orders already sitting at nought
DO $sweep$
DECLARE
  oid_ uuid;
  n int := 0;
BEGIN
  FOR oid_ IN
    SELECT o.id FROM public.salesweb_customer_orders o
      JOIN public.shared_al_orders a ON upper(btrim(a.al_number)) = upper(btrim(o.order_number))
     WHERE o.status IN ('Paid', 'Ready for Collection')
       AND o.deleted_at IS NULL AND o.archived_at IS NULL
       AND a.balance_quantity = 0 AND COALESCE(a.quantity_ordered, 0) > 0
  LOOP
    IF public.salesweb_complete_if_collected(oid_) THEN n := n + 1; END IF;
  END LOOP;
  PERFORM set_config('mjm.swc_swept', n::text, false);
END
$sweep$;

-- 5. the check. A good result: triggers 2, swept this run is how many
-- orders moved (79 on the first run on the live database, 0 on a second),
-- still waiting 0.
SELECT 'triggers' AS what, count(*)::text AS value
  FROM pg_trigger WHERE tgname IN ('salesweb_complete_on_al_zero', 'salesweb_complete_on_paid') AND NOT tgisinternal
UNION ALL
SELECT 'swept this run', COALESCE(current_setting('mjm.swc_swept', true), '0')
UNION ALL
SELECT 'still waiting', count(*)::text
  FROM public.salesweb_customer_orders o
  JOIN public.shared_al_orders a ON upper(btrim(a.al_number)) = upper(btrim(o.order_number))
 WHERE o.status IN ('Paid', 'Ready for Collection')
   AND o.deleted_at IS NULL AND o.archived_at IS NULL
   AND a.balance_quantity = 0 AND COALESCE(a.quantity_ordered, 0) > 0
UNION ALL
SELECT 'completed by System', count(*)::text
  FROM public.salesweb_order_timeline WHERE changed_by = 'System' AND status = 'Completed';
