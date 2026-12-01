-- RUN_ME_seed_planting_hyplug_names.sql
--
-- Seed Planting and Mengisi Tanah ke Hyplug each keep their OWN worker list.
-- nops_seed_planting_names held one list per month. This adds a job column,
-- so each month has one list for each job, keyed by month and job.
--
-- The existing names are copied to the hyplug list once, so nothing
-- disappears. The office then takes off any name that does not belong on
-- the soil filling. Safe to run twice: the copy only adds rows that are not
-- there yet.
--
-- A good result: one line per month and job that has names, each with the
-- number of names beside it. Seed and hyplug lines for the same month should
-- both appear.

ALTER TABLE public.nops_seed_planting_names
  ADD COLUMN IF NOT EXISTS job TEXT NOT NULL DEFAULT 'seed';

DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'public.nops_seed_planting_names'::regclass
       AND contype = 'p'
       AND array_length(conkey, 1) = 1
  LOOP
    EXECUTE format('ALTER TABLE public.nops_seed_planting_names DROP CONSTRAINT %I', c.conname);
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conrelid = 'public.nops_seed_planting_names'::regclass
                    AND contype = 'p') THEN
    ALTER TABLE public.nops_seed_planting_names ADD PRIMARY KEY (month, job);
  END IF;
END $$;

INSERT INTO public.nops_seed_planting_names (month, job, names, updated_by, updated_at)
SELECT s.month, 'hyplug', s.names, 'RUN_ME_seed_planting_hyplug_names', now()
  FROM public.nops_seed_planting_names s
 WHERE s.job = 'seed'
ON CONFLICT (month, job) DO NOTHING;

NOTIFY pgrst, 'reload schema';

SELECT month || ' · ' || job AS check_name,
       jsonb_array_length(names)::text AS names_on_list
  FROM public.nops_seed_planting_names
 ORDER BY month, job;
