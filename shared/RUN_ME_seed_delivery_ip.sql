-- Seeds Control: each seed delivery says whether its IMPORT PERMIT (IP) has
-- been applied for, and on what day. An IP is good for 3 months from that day
-- (the page works the expiry out, it is not stored).
--
-- Safe to run twice. Nothing is deleted and no existing delivery is changed:
-- every delivery starts as not applied.
--
-- WHAT A GOOD RESULT LOOKS LIKE: one row reading
--   ip_applied_on column | yes | deliveries <n> | with an IP date <n>

ALTER TABLE public.nops_seed_deliveries
  ADD COLUMN IF NOT EXISTS ip_applied_on DATE;

COMMENT ON COLUMN public.nops_seed_deliveries.ip_applied_on IS
  'Day the import permit for this delivery was applied for. Good for 3 months. Empty means not applied yet.';

NOTIFY pgrst, 'reload schema';

SELECT 'ip_applied_on column' AS checked,
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns
                          WHERE table_schema = 'public' AND table_name = 'nops_seed_deliveries'
                            AND column_name = 'ip_applied_on') THEN 'yes' ELSE 'NO' END AS present,
       'deliveries ' || (SELECT count(*) FROM public.nops_seed_deliveries)::text AS deliveries,
       'with an IP date ' || (SELECT count(*) FROM public.nops_seed_deliveries WHERE ip_applied_on IS NOT NULL)::text AS applied;
