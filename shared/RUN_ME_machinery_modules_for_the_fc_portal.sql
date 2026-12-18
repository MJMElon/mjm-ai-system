-- =====================================================================
-- RUN THIS IN THE MACHINERY PORTAL (CMMS 2) DATABASE, NOT mjm-ai-system.
-- Supabase project machinery-system, qcvbzzdbbqmnrljfnxjp.
-- Safe to run more than once.
-- =====================================================================
-- The FC Portal shows three Machinery tiles - Diesel Usage Record, Machine
-- Service and Maintenance, Machinery breakdown - and shows only the ones
-- ticked against Nursery on CMMS 2, Worker CMMS setting.
--
-- Those ticks are the row of machinery_worker_systems, which only a person
-- signed in to CMMS 2 may read. The FC Portal is signed in to a different
-- project, so it cannot read the table. This function hands out the ticked
-- modules of ONE system and nothing else - no name, no home address - and
-- it does not write anything.
--
-- What it answers
--   a list such as fuel, service, breakdown   the ticks of that system
--   an empty list                             the system is switched off
--   null                                      no system of that key
--
-- WHAT A GOOD RESULT LOOKS LIKE
-- One row per system, and the last column reads exactly what the ticks
-- column beside it reads. A system switched off reads an empty list.
-- The nursery row is the one the FC Portal asks about.

create or replace function public.machinery_worker_system_modules(p_key text)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select case when s.is_active then s.modules else array[]::text[] end
    from public.machinery_worker_systems s
   where s.key = lower(btrim(coalesce(p_key, '')))
$$;

revoke all on function public.machinery_worker_system_modules(text) from public;
grant execute on function public.machinery_worker_system_modules(text) to anon, authenticated;

notify pgrst, 'reload schema';

select s.key,
       s.name,
       s.is_active                                         as switched_on,
       s.modules                                           as ticked,
       public.machinery_worker_system_modules(s.key)       as fc_portal_reads
  from public.machinery_worker_systems s
 order by s.sort_order, s.name;
