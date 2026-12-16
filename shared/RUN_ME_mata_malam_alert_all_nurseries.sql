-- Mata Malam alert: the guard can tell EVERY nursery at once
--
-- The guard holds the yellow loudspeaker on the alert screen for 2 seconds
-- (Beritahu semua nurseri). From that moment every nursery and the office
-- ring, without waiting the escalateMinutes, and go on ringing until an FC or
-- Assistant FC presses OK.
--
-- Three things change:
--   mm_alert_wide    NEW. Called by the phone. On an alert still open it marks
--                    it wide and rings straight away. On an alert already
--                    answered or finished it opens a NEW alert for the same
--                    guard and nursery, wide from the start, so the FC
--                    pressing OK earlier does not stop the others being told.
--   mm_alert_due     an alert marked wide rings every nursery (it only looked
--                    at the minutes since the alert was raised)
--   mm_alert_status  also says whether the alert is wide, so the screen can say
--                    Memberitahu semua nurseri
--
-- Safe to run twice. The other alert rules are not touched.
--
-- A good result is ONE row reading:
--   wide_fn true, due_reads_wide true, status_says_wide true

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
      wide := a.location IS NULL OR a.escalated_at IS NOT NULL
              OR a.raised_at <= now() - make_interval(mins => esc);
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
    'wide', a.location IS NULL OR a.escalated_at IS NOT NULL,
    'phones', COALESCE(public.mm_alert_setting() #> ARRAY['phones', COALESCE(a.location, '')], '[]'::JSONB));
END $$;

-- The guard who raised it, or an FC, tells every nursery. Returns the alert
-- that is now ringing, which is a new one when the old one was already over.
CREATE OR REPLACE FUNCTION public.mm_alert_wide(p_token UUID, p_id BIGINT)
RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v RECORD;
  a public.mm_alerts;
  aid BIGINT;
BEGIN
  SELECT * INTO v FROM public.mm_alert_viewer(p_token);
  SELECT * INTO a FROM public.mm_alerts WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such alert' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (v.may_ack OR (v.worker_id IS NOT NULL AND v.worker_id = a.raised_by)) THEN
    RAISE EXCEPTION 'not yours to widen' USING ERRCODE = '42501';
  END IF;

  IF a.status = 'open' THEN
    aid := a.id;
  ELSE
    SELECT x.id INTO aid FROM public.mm_alerts x
     WHERE x.raised_by IS NOT DISTINCT FROM a.raised_by AND x.status = 'open'
     ORDER BY x.id DESC LIMIT 1;
  END IF;

  IF aid IS NULL THEN
    INSERT INTO public.mm_alerts (location, raised_by, raised_name, lat, lng, escalated_at)
    VALUES (a.location, a.raised_by, a.raised_name, a.lat, a.lng, now())
    RETURNING id INTO aid;
  ELSE
    UPDATE public.mm_alerts
       SET escalated_at = COALESCE(escalated_at, now()), last_push_at = NULL
     WHERE id = aid;
  END IF;

  PERFORM public.mm_alert_kick();
  RETURN aid;
END $$;
REVOKE ALL ON FUNCTION public.mm_alert_wide(UUID, BIGINT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mm_alert_wide(UUID, BIGINT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

SELECT to_regprocedure('public.mm_alert_wide(uuid,bigint)') IS NOT NULL AS wide_fn,
       position('a.escalated_at IS NOT NULL' IN pg_get_functiondef('public.mm_alert_due(text)'::regprocedure)) > 0 AS due_reads_wide,
       position('''wide''' IN pg_get_functiondef('public.mm_alert_status(uuid,bigint)'::regprocedure)) > 0 AS status_says_wide;
