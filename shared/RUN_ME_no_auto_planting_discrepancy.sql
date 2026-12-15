-- =====================================================================
--  PLANTING DISCREPANCY IS NO LONGER AN AUTOMATIC CASE
--
--  Paste the WHOLE file into the Supabase SQL Editor and press Run.
--  Safe to run twice.
--
--  WHY
--  Case Control listed Planting Discrepancy as a case the system opens
--  by itself when a planting report does not tally. Nothing has opened
--  one for months: the planting report asks the question on its own tab
--  now, and not one case carries this category. The office asked for the
--  automatic raise to be removed.
--
--  WHAT THIS DOES
--  Clears the automatic condition on the category and retires it, so it
--  is no longer on Case Control and no longer offered on any raise form.
--  It is retired and never deleted: the row stays, and pressing Add with
--  the same title on Case Routing brings it back as an ordinary title.
--
--  WHAT IT LEAVES ALONE
--  No case is touched. Its routing rule is left where it is and matches
--  nothing while the title is retired.
--
--  A GOOD RESULT is one row reading auto condition none, active false,
--  and the number of cases under it.
-- =====================================================================

UPDATE nelos_categories
   SET auto_condition = NULL,
       active         = false
 WHERE lower(btrim(name)) = 'planting discrepancy'
   AND (auto_condition IS NOT NULL OR active IS DISTINCT FROM false);

SELECT n.name                                       AS category,
       COALESCE(n.auto_condition, 'none')           AS auto_condition,
       n.active                                     AS active,
       (SELECT count(*) FROM nelos_cases c
         WHERE c.category = n.name)                 AS cases_under_it
  FROM nelos_categories n
 WHERE lower(btrim(n.name)) = 'planting discrepancy';
