-- ONE PERSON MAY HANDLE CASES IN MORE THAN ONE SYSTEM
--
-- nelos_handlers keeps one row per person: their HOME system and their
-- seat in it, and everything else about them (rights, systems ticked).
-- That row is untouched.
--
-- nelos_handler_seats is new and holds every OTHER seat a person sits in,
-- one row per person per system. So Ruth can be Admin Portal 1 (home) and
-- Seedling Stock System 1 as well.
--
-- A seat number is still held by ONE person in a system, whichever table
-- it is written in: a trigger on each table refuses a seat the other
-- table already gives somebody else, and a home seat replaces an extra
-- seat the same person had in that system.
--
-- nelos_seat_holders is a view of every seat, home and extra, in the
-- columns the raise forms already read (user_id, full_name, email,
-- primary_module, seat_no), so a form that read nelos_handlers reads this
-- instead and finds the extra seats with no other change.
--
-- nelos_my_scope and nelos_people gain one column, extra_seats, a list of
-- module and seat. Changing the columns of a function means dropping it
-- first, and the grants are given again after.
--
-- Safe to run twice. Nothing existing is moved or deleted.
--
-- WHAT A GOOD RESULT LOOKS LIKE: four lines reading OK, then one line per
-- seat anybody holds, home and extra, by system.

CREATE TABLE IF NOT EXISTS public.nelos_handler_seats (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES public.shared_profiles(id) ON DELETE CASCADE,
  email      text,
  full_name  text,
  module_key text NOT NULL REFERENCES public.nelos_modules(key) ON UPDATE CASCADE ON DELETE CASCADE,
  seat_no    integer,
  updated_at timestamptz DEFAULT now(),
  updated_by text
);

CREATE UNIQUE INDEX IF NOT EXISTS nelos_handler_seats_user_module
  ON public.nelos_handler_seats (user_id, module_key);
CREATE UNIQUE INDEX IF NOT EXISTS nelos_handler_seats_seat
  ON public.nelos_handler_seats (module_key, seat_no) WHERE seat_no IS NOT NULL;

ALTER TABLE public.nelos_handler_seats ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "nelos read" ON public.nelos_handler_seats;
CREATE POLICY "nelos read" ON public.nelos_handler_seats
  FOR SELECT USING (public.nelos_has_access());
DROP POLICY IF EXISTS "nelos admin write" ON public.nelos_handler_seats;
CREATE POLICY "nelos admin write" ON public.nelos_handler_seats
  FOR ALL USING (public.nelos_is_admin()) WITH CHECK (public.nelos_is_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nelos_handler_seats TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.nelos_handler_seats_id_seq TO authenticated;

-- An extra seat may not be a number somebody holds as their home seat in
-- that system, and may not be in the system that is already their home.
CREATE OR REPLACE FUNCTION public.nelos_extra_seat_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM nelos_handlers h
              WHERE h.user_id = NEW.user_id AND h.primary_module = NEW.module_key) THEN
    RAISE EXCEPTION 'This person already handles % as their home system.', NEW.module_key
      USING ERRCODE = '23505';
  END IF;
  IF NEW.seat_no IS NOT NULL AND EXISTS (
       SELECT 1 FROM nelos_handlers h
        WHERE h.primary_module = NEW.module_key AND h.seat_no = NEW.seat_no
          AND h.user_id <> NEW.user_id) THEN
    RAISE EXCEPTION 'Seat % of % is already held.', NEW.seat_no, NEW.module_key
      USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS nelos_extra_seat_guard ON public.nelos_handler_seats;
CREATE TRIGGER nelos_extra_seat_guard
  BEFORE INSERT OR UPDATE ON public.nelos_handler_seats
  FOR EACH ROW EXECUTE FUNCTION public.nelos_extra_seat_guard();

-- A home seat may not be a number somebody else holds as an extra seat in
-- that system. Making a system somebody home replaces the extra seat they
-- had there, because one person sits in a system once.
CREATE OR REPLACE FUNCTION public.nelos_home_seat_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.primary_module IS NULL THEN RETURN NEW; END IF;
  IF to_regclass('public.nelos_handler_seats') IS NULL THEN RETURN NEW; END IF;
  IF NEW.seat_no IS NOT NULL AND EXISTS (
       SELECT 1 FROM nelos_handler_seats s
        WHERE s.module_key = NEW.primary_module AND s.seat_no = NEW.seat_no
          AND s.user_id <> NEW.user_id) THEN
    RAISE EXCEPTION 'Seat % of % is already held.', NEW.seat_no, NEW.primary_module
      USING ERRCODE = '23505';
  END IF;
  DELETE FROM nelos_handler_seats s
   WHERE s.user_id = NEW.user_id AND s.module_key = NEW.primary_module;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS nelos_home_seat_guard ON public.nelos_handlers;
CREATE TRIGGER nelos_home_seat_guard
  BEFORE INSERT OR UPDATE ON public.nelos_handlers
  FOR EACH ROW EXECUTE FUNCTION public.nelos_home_seat_guard();

-- Every seat, home and extra, in the columns nelos_handlers has always had.
-- security_invoker so the row level security of both tables still applies.
CREATE OR REPLACE VIEW public.nelos_seat_holders
  WITH (security_invoker = true) AS
  SELECT h.user_id, h.full_name, h.email, h.primary_module, h.seat_no, true AS is_home
    FROM public.nelos_handlers h
   WHERE h.primary_module IS NOT NULL
  UNION ALL
  SELECT s.user_id,
         COALESCE(s.full_name, h.full_name),
         COALESCE(s.email, h.email),
         s.module_key, s.seat_no, false
    FROM public.nelos_handler_seats s
    LEFT JOIN public.nelos_handlers h ON h.user_id = s.user_id;
GRANT SELECT ON public.nelos_seat_holders TO authenticated, anon;

DROP FUNCTION IF EXISTS public.nelos_my_scope();
CREATE FUNCTION public.nelos_my_scope()
 RETURNS TABLE(primary_module text, seat_no integer, categories text[], is_admin boolean,
               sees_all boolean, access_modules text[], has_row boolean, extra_seats jsonb)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT h.primary_module,
         h.seat_no,
         h.categories,
         COALESCE(p.permissions->'modules'->>'nelos', 'none') = 'admin',
         (COALESCE(m.sees_all_cases, false) OR COALESCE(h.sees_all_cases, false)),
         COALESCE(h.access_modules, '{}'::text[]),
         (h.user_id IS NOT NULL),
         COALESCE((SELECT jsonb_agg(jsonb_build_object('module', s.module_key, 'seat', s.seat_no))
                     FROM public.nelos_handler_seats s WHERE s.user_id = p.id), '[]'::jsonb)
    FROM public.shared_profiles p
    LEFT JOIN public.nelos_handlers h ON h.user_id = p.id
    LEFT JOIN public.nelos_modules  m ON m.key = h.primary_module
   WHERE p.id = auth.uid()
$$;
GRANT EXECUTE ON FUNCTION public.nelos_my_scope() TO anon, authenticated;

DROP FUNCTION IF EXISTS public.nelos_people();
CREATE FUNCTION public.nelos_people()
 RETURNS TABLE(id uuid, full_name text, email text, nelos_level text, primary_module text,
               seat_no integer, categories text[], access_modules text[], sees_all_cases boolean,
               may_solve boolean, may_edit boolean, may_delete boolean, may_create boolean,
               may_close boolean, extra_seats jsonb)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT p.id,
         p.full_name,
         p.email,
         COALESCE(p.permissions->'modules'->>'nelos', 'none') AS nelos_level,
         h.primary_module,
         h.seat_no,
         h.categories,
         COALESCE(h.access_modules, '{}'::text[]) AS access_modules,
         COALESCE(h.sees_all_cases, false) AS sees_all_cases,
         COALESCE(h.may_solve,  true)  AS may_solve,
         COALESCE(h.may_edit,   false) AS may_edit,
         COALESCE(h.may_delete, false) AS may_delete,
         COALESCE(h.may_create, true)  AS may_create,
         COALESCE(h.may_close,  false) AS may_close,
         COALESCE((SELECT jsonb_agg(jsonb_build_object('module', s.module_key, 'seat', s.seat_no))
                     FROM public.nelos_handler_seats s WHERE s.user_id = p.id), '[]'::jsonb)
    FROM public.shared_profiles p
    LEFT JOIN public.nelos_handlers h ON h.user_id = p.id
   WHERE COALESCE(p.permissions->'modules'->>'nelos', 'none') <> 'none'
     AND EXISTS (
       SELECT 1 FROM public.shared_profiles me
        WHERE me.id = auth.uid()
          AND (COALESCE((me.permissions->>'manage_users')::boolean, false)
               OR COALESCE(me.permissions->'modules'->>'nelos', 'none') = 'admin')
     )
   ORDER BY COALESCE(NULLIF(p.full_name, ''), p.email)
$$;
GRANT EXECUTE ON FUNCTION public.nelos_people() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

SELECT 0 AS o, 'table nelos_handler_seats' AS what,
       CASE WHEN to_regclass('public.nelos_handler_seats') IS NOT NULL THEN 'OK' ELSE 'MISSING' END AS result
UNION ALL
SELECT 1, 'view nelos_seat_holders',
       CASE WHEN to_regclass('public.nelos_seat_holders') IS NOT NULL THEN 'OK' ELSE 'MISSING' END
UNION ALL
SELECT 2, 'nelos_my_scope carries extra_seats',
       CASE WHEN position('extra_seats' IN pg_get_function_result('public.nelos_my_scope()'::regprocedure)) > 0
            THEN 'OK' ELSE 'MISSING' END
UNION ALL
SELECT 3, 'nelos_people carries extra_seats',
       CASE WHEN position('extra_seats' IN pg_get_function_result('public.nelos_people()'::regprocedure)) > 0
            THEN 'OK' ELSE 'MISSING' END
UNION ALL
SELECT 3 + row_number() OVER (ORDER BY primary_module, seat_no),
       primary_module || ' seat ' || COALESCE(seat_no::text, '-') ||
         CASE WHEN is_home THEN ' (home)' ELSE ' (extra)' END,
       COALESCE(NULLIF(full_name, ''), email, user_id::text)
  FROM public.nelos_seat_holders
ORDER BY 1;
