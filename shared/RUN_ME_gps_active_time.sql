-- RUN_ME_gps_active_time.sql
--
-- The time walked on a track, with paused minutes left out: Start to Stop,
-- not counting the stretches the worker paused or the phone was away.
--
-- 1. adds gps_active_s to the field records
-- 2. adds worker_set_track_active, which the worker portal calls straight
--    after its record is saved. It only fills the one column, and only on a
--    record that is the signed-in worker own and has a track.
--
-- Safe to run twice. Nothing is read, changed or removed.
--
-- A good result: the last line reads true.

ALTER TABLE public.nops_maint_field_records
  ADD COLUMN IF NOT EXISTS gps_active_s INTEGER;

CREATE OR REPLACE FUNCTION public.worker_set_track_active(p_token UUID, p_id BIGINT, p_seconds INT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w mjmnpayroll_workers;
  n INT := 0;
BEGIN
  w := public.worker_from_token(p_token);
  IF p_seconds IS NULL OR p_seconds < 0 OR p_seconds > 172800 THEN
    RETURN FALSE;
  END IF;
  UPDATE public.nops_maint_field_records
     SET gps_active_s = p_seconds
   WHERE id = p_id
     AND reported_by = w.full_name
     AND gps_track IS NOT NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END;
$$;

GRANT EXECUTE ON FUNCTION public.worker_set_track_active(UUID, BIGINT, INT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

SELECT to_regprocedure('public.worker_set_track_active(uuid,bigint,integer)') IS NOT NULL AS function_is_installed;
