-- MATA MALAM: CANNOT PATROL (flood, heavy rain)
--
-- On the To-Do List a task has two buttons now. Start Patrol is the walk it always was.
-- Cannot Patrol opens a page where the guard picks a reason, records a video of a fixed
-- length (System Setting, default 10 seconds) and the phone fills in where they are. That
-- is ONE record for the whole task, every pin of it, with status no_patrol.
--
-- What this file does, and it deletes nothing:
--   1. two columns on mata_malam_logs, reason and video_url
--   2. mata_malam_submit takes the no_patrol status, the reason and the video link
--      (the video goes in the same folder as the photos, under the same upload ticket)
--   3. mata_malam_state hands the reason and the video link back to the phones
--
-- The reasons and the video length are kept in the settings row the System Setting card
-- already saves (settings.noPatrol), so nothing else is needed for them.
--
-- Both functions find the person through mata_malam_who where that exists and through
-- worker_from_token where it does not, so this works on a database with or without
-- RUN_ME_mata_malam_staff.sql. Safe to run twice.
--
-- What a good result looks like (one row): columns_ok true, submit_ok true, state_ok true.

ALTER TABLE public.mata_malam_logs ADD COLUMN IF NOT EXISTS reason TEXT;
ALTER TABLE public.mata_malam_logs ADD COLUMN IF NOT EXISTS video_url TEXT;
-- Made by RUN_ME_clear_mata_malam_history.sql. Here too, so the state below never fails without it.
ALTER TABLE public.mata_malam_settings ADD COLUMN IF NOT EXISTS logs_cleared_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.mata_malam_submit(p_token UUID, p_log JSONB)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w        public.mjmnpayroll_workers;
  v_uid    TEXT := btrim(COALESCE(p_log ->> 'id', ''));
  v_loc    TEXT := btrim(COALESCE(p_log ->> 'location', ''));
  v_slot   TEXT := btrim(COALESCE(p_log ->> 'time', ''));
  v_date   DATE;
  v_url    TEXT := NULLIF(btrim(COALESCE(p_log ->> 'photoUrl', '')), '');
  v_video  TEXT := NULLIF(btrim(COALESCE(p_log ->> 'videoUrl', '')), '');
  v_status TEXT := CASE WHEN p_log ->> 'status' = 'no_patrol' THEN 'no_patrol' ELSE 'completed' END;
  v_reason TEXT := NULLIF(left(btrim(COALESCE(p_log ->> 'reason', '')), 60), '');
  v_route  JSONB := p_log -> 'route';
  v_id     BIGINT;
  v_mine   JSONB;
BEGIN
  IF to_regprocedure('public.mata_malam_who(uuid)') IS NOT NULL THEN
    EXECUTE 'SELECT * FROM public.mata_malam_who($1)' INTO w USING p_token;
  ELSE
    w := public.worker_from_token(p_token);
  END IF;

  IF NOT COALESCE((w.portal #> '{modules,mata_malam}')::boolean, true) THEN
    RAISE EXCEPTION 'Mata Malam is not open for this account' USING ERRCODE = '42501';
  END IF;

  -- A worker filed under a Mata Malam location checks in there and nowhere else
  v_mine := public.mata_malam_my_locations(w);
  IF v_mine IS NOT NULL AND v_loc <> '' AND NOT (v_mine ? upper(replace(replace(v_loc, ' ', ''), '-', ''))) THEN
    RAISE EXCEPTION 'this location is not yours on the Worker Namelist' USING ERRCODE = '42501';
  END IF;

  IF v_uid = '' OR length(v_uid) > 80 OR v_loc = '' OR length(v_loc) > 40
     OR v_slot = '' OR length(v_slot) > 12 THEN
    RAISE EXCEPTION 'this check-in is missing its id, location or time' USING ERRCODE = '22023';
  END IF;
  BEGIN
    v_date := (p_log ->> 'date')::DATE;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'this check-in has no valid date' USING ERRCODE = '22023';
  END;
  IF v_date IS NULL THEN
    RAISE EXCEPTION 'this check-in has no valid date' USING ERRCODE = '22023';
  END IF;

  IF v_url IS NOT NULL AND (
       left(v_url, 8) <> 'https://'
       OR position('/storage/v1/object/public/documents/mata_malam_photos/' IN v_url) = 0
       OR length(v_url) > 400) THEN
    RAISE EXCEPTION 'that is not a Mata Malam photo link' USING ERRCODE = '22023';
  END IF;
  IF v_video IS NOT NULL AND (
       left(v_video, 8) <> 'https://'
       OR position('/storage/v1/object/public/documents/mata_malam_photos/' IN v_video) = 0
       OR length(v_video) > 400) THEN
    RAISE EXCEPTION 'that is not a Mata Malam video link' USING ERRCODE = '22023';
  END IF;
  -- Cannot patrol always says why
  IF v_status = 'no_patrol' AND v_reason IS NULL THEN
    RAISE EXCEPTION 'cannot patrol needs a reason' USING ERRCODE = '22023';
  END IF;
  IF v_route IS NOT NULL AND jsonb_typeof(v_route) <> 'array' THEN
    v_route := NULL;
  END IF;

  INSERT INTO public.mata_malam_logs AS l
    (client_uid, worker_id, worker_name, location, point, shift_date, slot, status,
     coordinates, submitted_at, photo_url, patrol_open, route, route_distance, route_duration,
     reason, video_url)
  VALUES
    (v_uid, w.id, w.full_name, v_loc, NULLIF(left(btrim(COALESCE(p_log ->> 'point', '')), 80), ''), v_date, v_slot, v_status,
     left(p_log ->> 'coordinates', 120),
     COALESCE((p_log ->> 'submittedAt')::TIMESTAMPTZ, now()),
     v_url,
     COALESCE((p_log ->> 'patrolOpen')::BOOLEAN, false),
     v_route,
     (p_log ->> 'routeDistance')::NUMERIC,
     (p_log ->> 'routeDuration')::NUMERIC,
     CASE WHEN v_status = 'no_patrol' THEN v_reason END,
     v_video)
  ON CONFLICT (client_uid) DO UPDATE
    SET coordinates    = EXCLUDED.coordinates,
        photo_url      = COALESCE(EXCLUDED.photo_url, l.photo_url),
        video_url      = COALESCE(EXCLUDED.video_url, l.video_url),
        reason         = COALESCE(EXCLUDED.reason, l.reason),
        patrol_open    = EXCLUDED.patrol_open,
        route          = COALESCE(EXCLUDED.route, l.route),
        route_distance = COALESCE(EXCLUDED.route_distance, l.route_distance),
        route_duration = COALESCE(EXCLUDED.route_duration, l.route_duration),
        updated_at     = now()
    WHERE l.worker_id = w.id
  RETURNING l.id INTO v_id;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'this check-in belongs to somebody else' USING ERRCODE = '42501';
  END IF;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.mata_malam_submit(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mata_malam_submit(UUID, JSONB) TO anon, authenticated;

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
               'reason',        l.reason,
               'videoUrl',      l.video_url,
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

SELECT (SELECT count(*) = 2 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'mata_malam_logs'
           AND column_name IN ('reason', 'video_url')) AS columns_ok,
       (SELECT position('no_patrol' in prosrc) > 0 FROM pg_proc WHERE proname = 'mata_malam_submit' LIMIT 1) AS submit_ok,
       (SELECT position('videoUrl' in prosrc) > 0 FROM pg_proc WHERE proname = 'mata_malam_state' LIMIT 1) AS state_ok;
