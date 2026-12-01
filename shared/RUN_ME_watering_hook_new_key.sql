-- The watering photo hook sends the key on the apikey header.
--
-- The new secret key (sb_secret_...) is not a JWT, so it is refused on
-- Authorization: Bearer. The hook now always sends it as apikey, and adds
-- the Authorization header only while the Vault still holds the legacy
-- service_role key (which starts eyJ). So it works before and after the
-- key in Vault is swapped.
--
-- Safe to run twice.
--
-- A good result is one row reading:
--   sends apikey = true, key in vault = true, key kind = legacy (until you
--   swap it) or new (after you swap it).

CREATE OR REPLACE FUNCTION public.watering_logs_photo_hook()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_key text;
  v_headers jsonb;
BEGIN
  SELECT s.decrypted_secret INTO v_key
    FROM vault.decrypted_secrets s
   WHERE s.name = 'watering_photo_hook_key'
   LIMIT 1;
  IF v_key IS NULL OR v_key = '' THEN
    RAISE WARNING 'watering_logs_photo_hook: no key in Vault, photos of this row were not deleted';
    RETURN OLD;
  END IF;
  v_headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key);
  IF left(v_key, 3) = 'eyJ' THEN
    v_headers := v_headers || jsonb_build_object('Authorization', 'Bearer ' || v_key);
  END IF;
  PERFORM net.http_post(
    url     := 'https://kibqjztozokohqmhqqqf.supabase.co/functions/v1/delete-watering-photos',
    body    := jsonb_build_object('type', 'DELETE', 'table', TG_TABLE_NAME,
                                  'schema', TG_TABLE_SCHEMA, 'record', NULL,
                                  'old_record', to_jsonb(OLD)),
    params  := '{}'::jsonb,
    headers := v_headers,
    timeout_milliseconds := 5000);
  RETURN OLD;
END $function$;

SELECT
  (position('apikey' in pg_get_functiondef('public.watering_logs_photo_hook()'::regprocedure)) > 0) AS "sends apikey",
  EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'watering_photo_hook_key') AS "key in vault",
  (SELECT CASE WHEN left(decrypted_secret, 3) = 'eyJ' THEN 'legacy'
               WHEN left(decrypted_secret, 10) = 'sb_secret_' THEN 'new'
               ELSE 'unknown' END
     FROM vault.decrypted_secrets WHERE name = 'watering_photo_hook_key' LIMIT 1) AS "key kind";
