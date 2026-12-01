-- RUN_ME_move_wiznu_to_hyplug.sql
--
-- The figures for Wiznu were keyed under Seed Planting, but he is not on the Seed
-- Planting list. He planted nothing in the seed band; these are soil filling
-- (Hyplug) figures. This moves his figures from the seed row to the hyplug row
-- of the same batch, then clears them off the seed row.
--
-- A batch already Checked on either row is NOT touched. Its name is listed in
-- the result so it can be put right by hand.
--
-- Safe to run twice: a second run finds nothing left to move.
--
-- A good result: the last line reads 0 in the seed row count with his name.
-- Any batch listed under checked still holding his figures needs the office.

INSERT INTO public.nops_seed_planting_batch_workers
  (batch_name, job, month, planted_date, qty_planted, workers, updated_by, updated_at)
SELECT s.batch_name, 'hyplug', s.month, s.planted_date, 0, '{}'::jsonb,
       'RUN_ME_move_wiznu_to_hyplug', now()
  FROM public.nops_seed_planting_batch_workers s
 WHERE s.job = 'seed'
   AND s.checked_at IS NULL
   AND s.workers -> 'Wiznu' IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM public.nops_seed_planting_batch_workers h
                    WHERE h.batch_name = s.batch_name
                      AND h.job = 'hyplug');

UPDATE public.nops_seed_planting_batch_workers h
   SET workers = h.workers || jsonb_build_object('Wiznu', s.workers -> 'Wiznu'),
       updated_by = 'RUN_ME_move_wiznu_to_hyplug',
       updated_at = now()
  FROM public.nops_seed_planting_batch_workers s
 WHERE s.batch_name = h.batch_name
   AND s.job = 'seed'
   AND h.job = 'hyplug'
   AND s.checked_at IS NULL
   AND h.checked_at IS NULL
   AND s.workers -> 'Wiznu' IS NOT NULL;

UPDATE public.nops_seed_planting_batch_workers s
   SET workers = s.workers - 'Wiznu',
       updated_by = 'RUN_ME_move_wiznu_to_hyplug',
       updated_at = now()
 WHERE s.job = 'seed'
   AND s.checked_at IS NULL
   AND s.workers -> 'Wiznu' IS NOT NULL
   AND EXISTS (SELECT 1 FROM public.nops_seed_planting_batch_workers h
                WHERE h.batch_name = s.batch_name
                  AND h.job = 'hyplug'
                  AND h.workers -> 'Wiznu' IS NOT NULL);

NOTIFY pgrst, 'reload schema';

SELECT 'seed rows still holding Wiznu' AS check_name,
       count(*)::text AS result
  FROM public.nops_seed_planting_batch_workers
 WHERE job = 'seed' AND workers -> 'Wiznu' IS NOT NULL
UNION ALL
SELECT 'hyplug rows holding Wiznu',
       count(*)::text
  FROM public.nops_seed_planting_batch_workers
 WHERE job = 'hyplug' AND workers -> 'Wiznu' IS NOT NULL
UNION ALL
SELECT 'checked, still holding Wiznu · ' || batch_name,
       job
  FROM public.nops_seed_planting_batch_workers
 WHERE checked_at IS NOT NULL AND workers -> 'Wiznu' IS NOT NULL
 ORDER BY 1;
