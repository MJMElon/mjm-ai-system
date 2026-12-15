-- A seedling height reading that cannot be right.
--
-- The Seedling Height form now refuses a sample over 250 cm and will not let
-- a fourth digit be typed, so nothing keyed from today on can be one of
-- these. This answers the other half: whether any reading ALREADY STORED is
-- one, and it reads only.
--
-- Section 0 is the size of it -- how many readings there are and the tallest
-- and shortest anywhere.
-- Section 1 is every sample over 250 cm.
-- Section 2 is a row whose three samples disagree by half or more, which is
-- the shape of ONE mis-keyed reading sitting among two good ones.
-- Section 3 is a sample under 10 cm OUTSIDE the Pre Nursery. In the Pre
-- Nursery a 7 cm seedling in a tray is ordinary and is not reported.
--
-- A good result: sections 1 to 3 all draw their nothing to report lines.

WITH s AS (
  SELECT record_id, nursery, plot, batch, date, auditor_name,
         sample_1 AS a, sample_2 AS b, sample_3 AS c
  FROM audit_height_records
  WHERE sample_1 IS NOT NULL OR sample_2 IS NOT NULL OR sample_3 IS NOT NULL
), f AS (
  SELECT s.*,
         GREATEST(COALESCE(a,0), COALESCE(b,0), COALESCE(c,0)) AS hi,
         (SELECT min(v) FROM (VALUES (a),(b),(c)) t(v) WHERE v IS NOT NULL AND v > 0) AS lo
  FROM s
)

SELECT 0 AS sect, 0 AS ord, 'HOW MANY READINGS THERE ARE' AS line, '' AS a, '' AS b
UNION ALL
SELECT 0, 1, count(*)::text || ' rows carry a sample',
       'tallest ' || COALESCE(max(hi)::text, 'none'),
       'shortest ' || COALESCE(min(lo)::text, 'none')
FROM f

UNION ALL
SELECT 1, 0, 'A SAMPLE OVER 250 cm', '', ''
UNION ALL
SELECT 1, 1, 'nothing to report -- no stored reading is over 250 cm', '', ''
WHERE NOT EXISTS (SELECT 1 FROM f WHERE hi > 250)
UNION ALL
SELECT 1, 2, nursery || ' ' || plot || COALESCE(' batch ' || batch, ''),
       COALESCE(date::text, 'no date') || ' -- ' || COALESCE(auditor_name, 'no name'),
       COALESCE(a::text,'-') || ' / ' || COALESCE(b::text,'-') || ' / ' || COALESCE(c::text,'-')
FROM f WHERE hi > 250

UNION ALL
SELECT 2, 0, 'ONE SAMPLE HALF AGAIN AS TALL AS ANOTHER ON THE SAME ROW', '', ''
UNION ALL
SELECT 2, 1, 'nothing to report -- every row agrees with itself', '', ''
WHERE NOT EXISTS (SELECT 1 FROM f WHERE lo > 0 AND hi >= lo * 2)
UNION ALL
SELECT 2, 2, nursery || ' ' || plot || COALESCE(' batch ' || batch, ''),
       COALESCE(date::text, 'no date') || ' -- ' || COALESCE(auditor_name, 'no name'),
       COALESCE(a::text,'-') || ' / ' || COALESCE(b::text,'-') || ' / ' || COALESCE(c::text,'-')
FROM f WHERE lo > 0 AND hi >= lo * 2

UNION ALL
SELECT 3, 0, 'A SAMPLE UNDER 10 cm OUTSIDE THE PRE NURSERY', '', ''
UNION ALL
SELECT 3, 1, 'nothing to report -- the short readings are all Pre Nursery trays', '', ''
WHERE NOT EXISTS (SELECT 1 FROM f WHERE lo < 10 AND nursery <> 'PN')
UNION ALL
SELECT 3, 2, nursery || ' ' || plot || COALESCE(' batch ' || batch, ''),
       COALESCE(date::text, 'no date') || ' -- ' || COALESCE(auditor_name, 'no name'),
       COALESCE(a::text,'-') || ' / ' || COALESCE(b::text,'-') || ' / ' || COALESCE(c::text,'-')
FROM f WHERE lo < 10 AND nursery <> 'PN'

ORDER BY sect, ord;
