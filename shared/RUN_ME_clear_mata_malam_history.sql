-- RUN ME ONCE: clears the Mata Malam history.
--
-- What it does
--   1. Deletes every row of mata_malam_logs (every check-in, missed night and
--      road track the phones have sent). Nothing else is touched: the
--      settings, the pins, the times and the workers stay as they are.
--   2. Stamps the moment of the clear on mata_malam_settings
--      (logs_cleared_at), and mata_malam_state hands that stamp to the
--      phones. Each phone keeps its own copy of the history, so on its next
--      sync it takes off every record from before the stamp. Mata Malam
--      2026-11-30a and later does that.
--   3. The photos stay in storage. This takes the records away, and a photo
--      costs nothing where it sits.
--
-- This cannot be undone, and running it AGAIN clears again, including any
-- check-in made since the first run. Run it once.
--
-- What a good result looks like (one row): logs left 0, and cleared at
-- showing the time it was run.

ALTER TABLE public.mata_malam_settings
  ADD COLUMN IF NOT EXISTS logs_cleared_at TIMESTAMPTZ;

DELETE FROM public.mata_malam_logs;

INSERT INTO public.mata_malam_settings (id, logs_cleared_at)
VALUES (1, now())
ON CONFLICT (id) DO UPDATE SET logs_cleared_at = now();

-- The phones read the stamp through mata_malam_state. This is the body from
-- RUN_ME_mata_malam_staff.sql with logs_cleared_at added, and it finds the
-- person through mata_malam_who only where that function exists.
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


NOTIFY pgrst, 'reload schema';

SELECT (SELECT count(*) FROM public.mata_malam_logs) AS logs_left,
       (SELECT logs_cleared_at FROM public.mata_malam_settings WHERE id = 1) AS cleared_at;
