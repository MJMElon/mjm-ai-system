-- MATA MALAM EMERGENCY ALERT (the clock button)
--
-- A guard holds the clock in Mata Malam for 2 seconds. Phones are told by a
-- Web Push notification that reads only the nursery, for example UNN2.
--
-- Who is told, and when (minutes counted from the press):
--   minute 0 to 2   every worker filed under that nursery, the FC and
--                   Assistant FC accounts set for that nursery, and the
--                   office list
--   minute 3 on     every worker, every FC and Assistant FC account, and the
--                   office list
--   every 10 s      told again while nobody has answered (repeatSeconds)
--   minute 10       it stops. The guard screen offers the phone number.
-- Only an FC or Assistant FC can answer (OK). One answer stops it for
-- everybody.
--
-- The settings live in mata_malam_settings.settings, key alert, written by
-- the Mata Malam card on System Setting:
--   repeatSeconds (10, from 10 to 60), escalateMinutes (3), maxMinutes (10),
--   people  [ { user_id, name, kind fc or office, nursery } ]
--   phones  { BNN: [ number ], UNN1: [ number ] }
--
-- The phones are told by the Edge Function mm-alert, which this file calls
-- straight away on a press and every 10 seconds while an alert is open. The key
-- that lets the database call it is made here, in Vault, and never leaves
-- the database.
--
-- Nothing already in the database is changed or deleted. Safe to run twice.
--
-- What a good result looks like (one row): tables true, functions 12,
-- hook_key true, cron_job true, push_key true once the
-- private push key has been put in Vault.

-- 1. The alerts
CREATE TABLE IF NOT EXISTS public.mm_alerts (
  id             BIGSERIAL PRIMARY KEY,
  location       TEXT,
  raised_by      BIGINT,
  raised_name    TEXT,
  raised_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  lat            DOUBLE PRECISION,
  lng            DOUBLE PRECISION,
  status         TEXT NOT NULL DEFAULT 'open',
  escalated_at   TIMESTAMPTZ,
  pushes         INTEGER NOT NULL DEFAULT 0,
  last_push_at   TIMESTAMPTZ,
  acked_at       TIMESTAMPTZ,
  acked_name     TEXT,
  ended_at       TIMESTAMPTZ,
  ended_name     TEXT,
  done_pushed    BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT mm_alerts_status_ok CHECK (status IN ('open', 'acked', 'ended', 'timeout'))
);
ALTER TABLE public.mm_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mm_alerts FROM anon, authenticated;
DROP POLICY IF EXISTS "Staff read mata malam alerts" ON public.mm_alerts;
CREATE POLICY "Staff read mata malam alerts" ON public.mm_alerts
  FOR SELECT TO authenticated USING ((SELECT public._mjm_ops_staff()));
GRANT SELECT ON public.mm_alerts TO authenticated;

-- 2. The phones that asked to be told
CREATE TABLE IF NOT EXISTS public.mm_push_subs (
  endpoint    TEXT PRIMARY KEY,
  p256dh      TEXT NOT NULL,
  auth        TEXT NOT NULL,
  worker_id   BIGINT,
  user_id     UUID,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.mm_push_subs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mm_push_subs FROM anon, authenticated;

-- 3. The key the database uses to call the Edge Function
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'mm_alert_hook_key') THEN
    PERFORM vault.create_secret(gen_random_uuid()::TEXT || gen_random_uuid()::TEXT, 'mm_alert_hook_key');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.mm_alert_setting()
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT settings -> 'alert' FROM public.mata_malam_settings WHERE id = 1), '{}'::JSONB)
$$;
REVOKE ALL ON FUNCTION public.mm_alert_setting() FROM PUBLIC, anon, authenticated;

-- Who is looking: a worker by PIN token, or a staff account by its login.
-- may_ack is an FC or Assistant FC (a worker by role, an account by the list).
CREATE OR REPLACE FUNCTION public.mm_alert_viewer(p_token UUID)
RETURNS TABLE (worker_id BIGINT, user_id UUID, name TEXT, may_ack BOOLEAN)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  w public.mjmnpayroll_workers;
  ppl JSONB;
  me JSONB;
BEGIN
  IF p_token IS NOT NULL THEN
    w := public.worker_from_token(p_token);
    RETURN QUERY SELECT w.id, NULL::UUID, w.full_name,
      COALESCE(w.role, '') IN ('Field Conductor', 'Assistant Field Conductor');
    RETURN;
  END IF;
  IF auth.uid() IS NULL OR NOT public._mjm_ops_staff() THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '28000';
  END IF;
  ppl := COALESCE(public.mm_alert_setting() -> 'people', '[]'::JSONB);
  SELECT x INTO me FROM jsonb_array_elements(ppl) x WHERE x ->> 'user_id' = auth.uid()::TEXT LIMIT 1;
  RETURN QUERY SELECT NULL::BIGINT, auth.uid(),
    COALESCE(me ->> 'name', (SELECT p.full_name FROM public.shared_profiles p WHERE p.id = auth.uid())),
    COALESCE(me ->> 'kind', '') = 'fc';
END $$;
REVOKE ALL ON FUNCTION public.mm_alert_viewer(UUID) FROM PUBLIC, anon, authenticated;

-- 4. A phone asks to be told (Worker Portal with the PIN token, FC Portal with none)
CREATE OR REPLACE FUNCTION public.mm_push_subscribe(p_token UUID, p_sub JSONB)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v RECORD;
  ep TEXT := p_sub ->> 'endpoint';
BEGIN
  SELECT * INTO v FROM public.mm_alert_viewer(p_token);
  IF ep IS NULL OR (p_sub #>> '{keys,p256dh}') IS NULL OR (p_sub #>> '{keys,auth}') IS NULL THEN
    RAISE EXCEPTION 'not a push subscription' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.mm_push_subs (endpoint, p256dh, auth, worker_id, user_id)
  VALUES (ep, p_sub #>> '{keys,p256dh}', p_sub #>> '{keys,auth}', v.worker_id, v.user_id)
  ON CONFLICT (endpoint) DO UPDATE
     SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
         worker_id = EXCLUDED.worker_id, user_id = EXCLUDED.user_id, updated_at = now();
  RETURN true;
END $$;

-- Calls the Edge Function now (pg_net, so the caller does not wait for it)
CREATE OR REPLACE FUNCTION public.mm_alert_kick()
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k TEXT;
BEGIN
  SELECT decrypted_secret INTO k FROM vault.decrypted_secrets WHERE name = 'mm_alert_hook_key';
  IF k IS NULL THEN RETURN; END IF;
  PERFORM net.http_post(
    url := 'https://kibqjztozokohqmhqqqf.supabase.co/functions/v1/mm-alert',
    body := jsonb_build_object('key', k),
    headers := jsonb_build_object('Content-Type', 'application/json'));
END $$;
REVOKE ALL ON FUNCTION public.mm_alert_kick() FROM PUBLIC, anon, authenticated;

-- 5. The clock is held: a worker raises an alert. One open alert per worker.
CREATE OR REPLACE FUNCTION public.mm_alert_raise(p_token UUID, p_lat DOUBLE PRECISION, p_lng DOUBLE PRECISION)
RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  w public.mjmnpayroll_workers;
  loc TEXT;
  aid BIGINT;
BEGIN
  w := public.worker_from_token(p_token);
  SELECT id INTO aid FROM public.mm_alerts WHERE raised_by = w.id AND status = 'open' ORDER BY id DESC LIMIT 1;
  IF aid IS NOT NULL THEN RETURN aid; END IF;
  loc := COALESCE(public.mata_malam_my_locations(w) ->> 0, NULLIF(public.worker_key(w.section), ''));
  INSERT INTO public.mm_alerts (location, raised_by, raised_name, lat, lng)
  VALUES (loc, w.id, w.full_name, p_lat, p_lng) RETURNING id INTO aid;
  PERFORM public.mm_alert_kick();
  RETURN aid;
END $$;

-- 6. What the screens show
CREATE OR REPLACE FUNCTION public.mm_alert_status(p_token UUID, p_id BIGINT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v RECORD;
  a public.mm_alerts;
BEGIN
  SELECT * INTO v FROM public.mm_alert_viewer(p_token);
  SELECT * INTO a FROM public.mm_alerts WHERE id = p_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'id', a.id, 'location', a.location, 'raised_name', a.raised_name, 'raised_at', a.raised_at,
    'lat', a.lat, 'lng', a.lng, 'status', a.status, 'acked_name', a.acked_name, 'acked_at', a.acked_at,
    'mine', v.worker_id IS NOT NULL AND v.worker_id = a.raised_by,
    'may_ack', v.may_ack AND a.status = 'open',
    'phones', COALESCE(public.mm_alert_setting() #> ARRAY['phones', COALESCE(a.location, '')], '[]'::JSONB));
END $$;

-- Does this alert reach this viewer right now. The same rule as the
-- recipients in mm_alert_due, so a portal opened before its notification
-- arrives shows exactly the alerts that phone is about to be told about.
CREATE OR REPLACE FUNCTION public.mm_alert_reaches(a public.mm_alerts, p_worker BIGINT, p_user UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH st AS (SELECT public.mm_alert_setting() AS j),
       w0 AS (SELECT a.location IS NULL OR a.escalated_at IS NOT NULL
                  OR (a.status = 'open' AND a.raised_at <= now()
                      - make_interval(mins => GREATEST(COALESCE((st.j ->> 'escalateMinutes')::INTEGER, 3), 0))) AS wide,
                     st.j FROM st)
  SELECT CASE
    WHEN p_worker IS NOT NULL THEN EXISTS (
      SELECT 1 FROM public.mjmnpayroll_workers w, w0
       WHERE w.id = p_worker AND w.active
         AND (w0.wide OR public.worker_key(w.section) = a.location))
    WHEN p_user IS NOT NULL THEN EXISTS (
      SELECT 1 FROM w0, jsonb_array_elements(COALESCE(w0.j -> 'people', '[]'::JSONB)) x
       WHERE x ->> 'user_id' = p_user::TEXT
         AND (x ->> 'kind' = 'office'
              OR (x ->> 'kind' = 'fc' AND (w0.wide OR public.worker_key(x ->> 'nursery') = a.location))))
    ELSE false END
$$;
REVOKE ALL ON FUNCTION public.mm_alert_reaches(public.mm_alerts, BIGINT, UUID) FROM PUBLIC, anon, authenticated;

-- The alert still open for this viewer, so opening a portal shows it even
-- when the notification was missed. Null when there is none.
CREATE OR REPLACE FUNCTION public.mm_alert_current(p_token UUID)
RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v RECORD; aid BIGINT;
BEGIN
  SELECT * INTO v FROM public.mm_alert_viewer(p_token);
  SELECT x.id INTO aid FROM public.mm_alerts x
   WHERE x.status = 'open'
     AND (v.worker_id IS NULL OR x.raised_by IS DISTINCT FROM v.worker_id)
     AND public.mm_alert_reaches(x, v.worker_id, v.user_id)
   ORDER BY x.id DESC LIMIT 1;
  RETURN aid;
END $$;

-- Who this phone is to the alert: may it answer, is it on the list at all,
-- and the numbers to ring for its own nursery. Kept on the phone, so the
-- guard has the number when there is no signal.
CREATE OR REPLACE FUNCTION public.mm_alert_me(p_token UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v RECORD;
  loc TEXT;
  listed BOOLEAN;
BEGIN
  SELECT * INTO v FROM public.mm_alert_viewer(p_token);
  IF v.worker_id IS NOT NULL THEN
    SELECT COALESCE(public.mata_malam_my_locations(w) ->> 0, NULLIF(public.worker_key(w.section), ''))
      INTO loc FROM public.mjmnpayroll_workers w WHERE w.id = v.worker_id;
    listed := true;
  ELSE
    SELECT public.worker_key(x ->> 'nursery') INTO loc
      FROM jsonb_array_elements(COALESCE(public.mm_alert_setting() -> 'people', '[]'::JSONB)) x
     WHERE x ->> 'user_id' = v.user_id::TEXT LIMIT 1;
    listed := FOUND;
  END IF;
  RETURN jsonb_build_object('name', v.name, 'may_ack', v.may_ack, 'listed', listed, 'location', loc,
    'phones', COALESCE(public.mm_alert_setting() #> ARRAY['phones', COALESCE(loc, '')], '[]'::JSONB),
    'all_phones', COALESCE(public.mm_alert_setting() -> 'phones', '{}'::JSONB));
END $$;

-- 7. OK: an FC or Assistant FC answers, and every phone stops
CREATE OR REPLACE FUNCTION public.mm_alert_ack(p_token UUID, p_id BIGINT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v RECORD;
BEGIN
  SELECT * INTO v FROM public.mm_alert_viewer(p_token);
  IF NOT v.may_ack THEN
    RAISE EXCEPTION 'only an FC or Assistant FC can answer' USING ERRCODE = '42501';
  END IF;
  UPDATE public.mm_alerts SET status = 'acked', acked_at = now(), acked_name = v.name
   WHERE id = p_id AND status = 'open';
  PERFORM public.mm_alert_kick();
  RETURN public.mm_alert_status(p_token, p_id);
END $$;

-- The guard who raised it, or an FC, ends it (Tamat)
CREATE OR REPLACE FUNCTION public.mm_alert_end(p_token UUID, p_id BIGINT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v RECORD; a public.mm_alerts;
BEGIN
  SELECT * INTO v FROM public.mm_alert_viewer(p_token);
  SELECT * INTO a FROM public.mm_alerts WHERE id = p_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF NOT (v.may_ack OR (v.worker_id IS NOT NULL AND v.worker_id = a.raised_by)) THEN
    RAISE EXCEPTION 'not yours to end' USING ERRCODE = '42501';
  END IF;
  UPDATE public.mm_alerts SET status = 'ended', ended_at = now(), ended_name = v.name
   WHERE id = p_id AND status = 'open';
  PERFORM public.mm_alert_kick();
  RETURN public.mm_alert_status(p_token, p_id);
END $$;

-- 8. For the Edge Function only: the phones to tell right now, and what to say.
-- An open alert is told again every repeatSeconds (10 to 60, default 10), wider after escalateMinutes, and runs out
-- after maxMinutes. An answered or ended one is told once more, so the
-- notification on every phone changes and the ringing stops.
CREATE OR REPLACE FUNCTION public.mm_alert_due(p_key TEXT)
RETURNS TABLE (endpoint TEXT, p256dh TEXT, auth TEXT, payload JSONB)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  k TEXT;
  st JSONB := public.mm_alert_setting();
  esc INTEGER := GREATEST(COALESCE((st ->> 'escalateMinutes')::INTEGER, 3), 0);
  mx  INTEGER := GREATEST(COALESCE((st ->> 'maxMinutes')::INTEGER, 10), 1);
  rep INTEGER := LEAST(GREATEST(COALESCE((st ->> 'repeatSeconds')::INTEGER, 10), 10), 60);
  a public.mm_alerts;
  x_a public.mm_alerts;
  wide BOOLEAN;
  kind TEXT;
BEGIN
  SELECT decrypted_secret INTO k FROM vault.decrypted_secrets WHERE name = 'mm_alert_hook_key';
  IF k IS NULL OR p_key IS DISTINCT FROM k THEN
    RAISE EXCEPTION 'wrong key' USING ERRCODE = '42501';
  END IF;

  UPDATE public.mm_alerts SET status = 'timeout', ended_at = now()
   WHERE status = 'open' AND raised_at <= now() - make_interval(mins => mx);

  FOR a IN
    SELECT * FROM public.mm_alerts x
     WHERE (x.status = 'open' AND (x.last_push_at IS NULL OR x.last_push_at <= now() - make_interval(secs => rep - 3)))
        OR (x.status <> 'open' AND NOT x.done_pushed AND x.pushes > 0)
     ORDER BY x.id
     FOR UPDATE
  LOOP
    IF a.status = 'open' THEN
      wide := a.location IS NULL OR a.raised_at <= now() - make_interval(mins => esc);
      kind := 'alert';
      UPDATE public.mm_alerts
         SET pushes = pushes + 1, last_push_at = now(),
             escalated_at = CASE WHEN wide THEN COALESCE(escalated_at, now()) ELSE escalated_at END
       WHERE id = a.id;
    ELSE
      wide := a.escalated_at IS NOT NULL OR a.location IS NULL;
      kind := 'done';
      UPDATE public.mm_alerts SET done_pushed = true WHERE id = a.id;
    END IF;

    SELECT * INTO x_a FROM public.mm_alerts WHERE id = a.id;
    RETURN QUERY
    SELECT s.endpoint, s.p256dh, s.auth,
           jsonb_build_object('type', kind, 'id', a.id, 'loc', COALESCE(a.location, ''),
                              'by', a.raised_name, 'at', a.raised_at, 'status', a.status,
                              'acked_name', a.acked_name, 'n', a.pushes + 1)
      FROM public.mm_push_subs s
     WHERE (s.worker_id IS NULL OR s.worker_id IS DISTINCT FROM a.raised_by)
       AND public.mm_alert_reaches(x_a, s.worker_id, s.user_id);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.mm_alert_due(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mm_alert_due(TEXT) TO service_role;

-- A phone that has gone (uninstalled, permission taken back) is forgotten
CREATE OR REPLACE FUNCTION public.mm_push_gone(p_key TEXT, p_endpoints TEXT[])
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k TEXT; n INTEGER;
BEGIN
  SELECT decrypted_secret INTO k FROM vault.decrypted_secrets WHERE name = 'mm_alert_hook_key';
  IF k IS NULL OR p_key IS DISTINCT FROM k THEN
    RAISE EXCEPTION 'wrong key' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.mm_push_subs WHERE endpoint = ANY (p_endpoints);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.mm_push_gone(TEXT, TEXT[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mm_push_gone(TEXT, TEXT[]) TO service_role;

-- The private half of the push key pair is kept in Vault as mm_vapid_private,
-- put there once by hand and never in a file. Only the Edge Function reads it,
-- with the hook key.
CREATE OR REPLACE FUNCTION public.mm_alert_vapid(p_key TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k TEXT; v TEXT;
BEGIN
  SELECT decrypted_secret INTO k FROM vault.decrypted_secrets WHERE name = 'mm_alert_hook_key';
  IF k IS NULL OR p_key IS DISTINCT FROM k THEN
    RAISE EXCEPTION 'wrong key' USING ERRCODE = '42501';
  END IF;
  SELECT decrypted_secret INTO v FROM vault.decrypted_secrets WHERE name = 'mm_vapid_private';
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.mm_alert_vapid(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mm_alert_vapid(TEXT) TO service_role;

-- 9. Every 10 seconds, only while there is something to tell. The tick is one
-- EXISTS when nothing is open, so running it this often costs nothing.
CREATE OR REPLACE FUNCTION public.mm_alert_tick()
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.mm_alerts
              WHERE status = 'open' OR (NOT done_pushed AND pushes > 0)) THEN
    PERFORM public.mm_alert_kick();
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.mm_alert_tick() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'mm-alert-tick') THEN
    PERFORM cron.unschedule('mm-alert-tick');
  END IF;
  PERFORM cron.schedule('mm-alert-tick', '10 seconds', 'select public.mm_alert_tick()');
END $$;

GRANT EXECUTE ON FUNCTION public.mm_push_subscribe(UUID, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mm_alert_raise(UUID, DOUBLE PRECISION, DOUBLE PRECISION) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mm_alert_status(UUID, BIGINT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mm_alert_current(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mm_alert_me(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mm_alert_ack(UUID, BIGINT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mm_alert_end(UUID, BIGINT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

SELECT (to_regclass('public.mm_alerts') IS NOT NULL AND to_regclass('public.mm_push_subs') IS NOT NULL) AS tables,
       (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname IN
           ('mm_push_subscribe', 'mm_alert_raise', 'mm_alert_status', 'mm_alert_current', 'mm_alert_ack',
            'mm_alert_end', 'mm_alert_due', 'mm_push_gone', 'mm_alert_tick', 'mm_alert_me', 'mm_alert_reaches', 'mm_alert_vapid')) AS functions,
       EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'mm_alert_hook_key') AS hook_key,
       EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'mm_vapid_private') AS push_key,
       EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'mm-alert-tick') AS cron_job;
