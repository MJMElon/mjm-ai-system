-- MATA MALAM ALERT: RING AGAIN EVERY FEW SECONDS
--
-- The alert used to tell the phones again once a minute. It now tells them
-- again every repeatSeconds, set on System Setting, Mata Malam, Alert, as
-- Ring again every (seconds). From 10 to 60, 10 when nothing is set.
--
-- What this changes: mm_alert_due reads repeatSeconds, and the timer
-- mm-alert-tick runs every 10 seconds instead of every minute. When no
-- alert is open the timer only looks and does nothing.
--
-- Safe to run twice. Run after RUN_ME_mata_malam_alert.sql.
--
-- What a good result looks like (one row): due_reads_repeat true,
-- tick_schedule 10 seconds.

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

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'mm-alert-tick') THEN
    PERFORM cron.unschedule('mm-alert-tick');
  END IF;
  PERFORM cron.schedule('mm-alert-tick', '10 seconds', 'select public.mm_alert_tick()');
END $$;

NOTIFY pgrst, 'reload schema';

SELECT position('repeatSeconds' IN pg_get_functiondef('public.mm_alert_due(text)'::regprocedure)) > 0 AS due_reads_repeat,
       (SELECT schedule FROM cron.job WHERE jobname = 'mm-alert-tick') AS tick_schedule;
