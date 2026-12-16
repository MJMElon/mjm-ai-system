-- Delete a login account from Module Assess Control.
--
-- The page has a Delete account button in the open row. A browser cannot
-- remove an Auth login by itself, so this function does it, and it decides
-- who may: the same people who may open Module Assess Control (the Setting
-- tick, else manage_users, else super admin), the rule canScanArea uses in
-- shared/shared_access.js. Change one, change the other.
--
-- It removes the profile row and the login. Nobody can delete their own
-- account here. Safe to run twice.
--
-- What a good result looks like: one row, function_installed true,
-- anon_may_call false, staff_may_call true.

CREATE OR REPLACE FUNCTION public.staff_delete_account(p_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE
  perm JSONB;
  ok BOOLEAN;
  em TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501'; END IF;
  SELECT COALESCE(permissions, '{}'::JSONB) INTO perm FROM public.shared_profiles WHERE id = auth.uid();
  ok := COALESCE((perm #>> ARRAY['scan_areas','setting','view'])::BOOLEAN,
                 (perm ->> 'manage_users')::BOOLEAN, false)
        OR COALESCE((perm ->> 'super_admin')::BOOLEAN, false);
  IF NOT COALESCE(ok, false) THEN
    RAISE EXCEPTION 'You may not delete accounts' USING ERRCODE = '42501';
  END IF;
  IF p_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot delete your own account' USING ERRCODE = '42501';
  END IF;
  SELECT email INTO em FROM auth.users WHERE id = p_id;
  IF em IS NULL THEN SELECT email INTO em FROM public.shared_profiles WHERE id = p_id; END IF;
  DELETE FROM public.shared_profiles WHERE id = p_id;
  DELETE FROM auth.users WHERE id = p_id;
  RETURN jsonb_build_object('deleted', p_id, 'email', em);
END $$;

REVOKE ALL ON FUNCTION public.staff_delete_account(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_delete_account(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';

SELECT to_regprocedure('public.staff_delete_account(uuid)') IS NOT NULL AS function_installed,
       has_function_privilege('anon', 'public.staff_delete_account(uuid)', 'EXECUTE') AS anon_may_call,
       has_function_privilege('authenticated', 'public.staff_delete_account(uuid)', 'EXECUTE') AS staff_may_call;
