-- REPAIR: the Mata Malam phones could not sync after the history was cleared.
--
-- RUN_ME_clear_mata_malam_history.sql replaced mata_malam_state with a body
-- that asks mata_malam_who, and that function is only made by
-- RUN_ME_mata_malam_staff.sql, which this database has not had run. So every
-- sync failed: the phones kept their old history, and a phone coming in from
-- the Worker Portal lost its own location and showed every location.
--
-- This puts mata_malam_state back with ONE change from what this database
-- had: it still hands the phones logs_cleared_at, and it finds the person
-- through mata_malam_who where that exists and through worker_from_token
-- where it does not. It deletes nothing and is safe to run twice.
--
-- What a good result looks like (one row): state_ok true, logs_left 0, and
-- cleared_at the time the history was cleared.

CREATE OR REPLACE FUNCTION public.mata_malam_state(p_token UUID, p_from DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w       public.mjmnpayroll_workers;
  v_from  DATE := COALESCE(p_from, current_date - 35);
  v_set   public.mata_malam_settings;
BEGIN
  -- mata_malam_who exists only where RUN_ME_mata_malam_staff.sql has been run.
  -- Asked by name at run time, so this works on a database with or without it.
  IF to_regprocedure('public.mata_malam_who(uuid)') IS NOT NULL THEN
    EXECUTE 'SELECT * FROM public.mata_malam_who($1)' INTO w USING p_token;
  ELSE
    w := public.worker_from_token(p_token);
  END IF;
  SELECT * INTO v_set FROM public.mata_malam_settings WHERE id = 1;

  RETURN jsonb_build_object(
    'worker', jsonb_build_object('id', w.id, 'name', w.full_name, 'role', w.role),
    'can_edit', public.mata_malam_can_edit(w),
    'access', public.mata_malam_access(w),
    'my_locations', public.mata_malam_my_locations(w),
    'locations', COALESCE((
      SELECT jsonb_agg(n.name::TEXT ORDER BY n.name::TEXT)
        FROM public.operation_nurseries n
       WHERE n.name IS NOT NULL AND btrim(n.name::TEXT) <> ''), '[]'::jsonb),
    'settings', COALESCE(v_set.settings, '{}'::jsonb),
    'settings_at', v_set.updated_at,
    'settings_by', v_set.updated_by,
    'logs_cleared_at', v_set.logs_cleared_at,
    'logs', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id',            l.client_uid,
               'location',      l.location,
               'point',         COALESCE(l.point, ''),
               'date',          to_char(l.shift_date, 'YYYY-MM-DD'),
               'time',          l.slot,
               'status',        l.status,
               'coordinates',   l.coordinates,
               'submittedAt',   l.submitted_at,
               'photoUrl',      l.photo_url,
               'patrolOpen',    l.patrol_open,
               'hasRoute',      (l.route IS NOT NULL),
               'routeDistance', l.route_distance,
               'routeDuration', l.route_duration,
               'workerId',      l.worker_id,
               'workerName',    l.worker_name
             ) ORDER BY l.shift_date, l.id)
        FROM public.mata_malam_logs l
       WHERE l.shift_date >= v_from), '[]'::jsonb)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.mata_malam_state(UUID, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mata_malam_state(UUID, DATE) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

SELECT (SELECT position('to_regprocedure' in prosrc) > 0 FROM pg_proc WHERE proname = 'mata_malam_state' LIMIT 1) AS state_ok,
       (SELECT count(*) FROM public.mata_malam_logs) AS logs_left,
       (SELECT logs_cleared_at FROM public.mata_malam_settings WHERE id = 1) AS cleared_at;
