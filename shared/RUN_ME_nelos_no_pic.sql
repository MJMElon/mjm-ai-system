-- NELOS has no PIC any more. A case lands with the SYSTEM and every
-- handler there sees it. The office took the PIC off in Dec 2026.
--
-- The screens no longer ask for one. What is left is the PIC stored on
-- Case Routing, which nelos_route_case() still copies onto every new case
-- as a seat number, so a case would still land on one person. This clears it.
--
--   1. Every case category: no seat, no person.
--   2. Every section default in nelos_routes: no seat, no person.
--   3. Every OPEN case pinned to a seat: the seat comes off, so the whole
--      system sees it. A case that names a person keeps the name, and is
--      shown to everybody in that system all the same.
--
-- Nothing is deleted. Safe to run twice: a second run finds nothing to clear.
--
-- A good result is four lines, every one reading 0.

UPDATE public.nelos_categories
   SET pic_seat_no = NULL, pic_user_id = NULL, pic_user_name = NULL
 WHERE pic_seat_no IS NOT NULL OR pic_user_id IS NOT NULL OR pic_user_name IS NOT NULL;

UPDATE public.nelos_routes
   SET to_seat_no = NULL, to_user_id = NULL, to_user_name = NULL
 WHERE to_seat_no IS NOT NULL OR to_user_id IS NOT NULL OR to_user_name IS NOT NULL;

UPDATE public.nelos_cases
   SET assigned_seat_no = NULL
 WHERE assigned_seat_no IS NOT NULL
   AND status NOT IN ('resolved', 'closed');

NOTIFY pgrst, 'reload schema';

SELECT 1 AS n, 'case categories still carrying a PIC' AS what, count(*) AS how_many
  FROM public.nelos_categories
 WHERE pic_seat_no IS NOT NULL OR pic_user_id IS NOT NULL
UNION ALL
SELECT 2, 'section defaults still carrying a PIC', count(*)
  FROM public.nelos_routes
 WHERE to_seat_no IS NOT NULL OR to_user_id IS NOT NULL
UNION ALL
SELECT 3, 'open cases still pinned to a seat', count(*)
  FROM public.nelos_cases
 WHERE assigned_seat_no IS NOT NULL AND status NOT IN ('resolved', 'closed')
UNION ALL
SELECT 4, 'automations still pinned to a seat', count(*)
  FROM public.nelos_automations
 WHERE to_seat_no IS NOT NULL
ORDER BY 1;
