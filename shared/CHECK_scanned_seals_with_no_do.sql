-- SCANNED SEALS WITH NO DO: a DO that may have been lost on a phone.
--
-- A seal goes up the moment it is scanned. The DO goes up when Save is
-- pressed, or later from the phone queue if there was no line. So seals
-- scanned more than 6 hours ago that still sit on no DO mean one of three
-- things, and this lists every order where it is true:
--   1. the DO is still waiting on the phone (open the FC Portal Scan screen
--      with signal, the amber bar says so, press Send now)
--   2. the DO was lost on the phone (DO-2MAYA301 and the 16 Dec DO-GWVRZ106
--      were) and has to be keyed in the office from the paper or WhatsApp
--   3. the seals were scanned and the lorry never left
--
-- One row per order. A good result is no rows, or only orders scanned today.
-- Read only, it changes nothing.
SELECT s.al_number,
       a.customer_name,
       count(*)                                              AS seals_on_no_do,
       min(s.barcode) || ' to ' || max(s.barcode)            AS seal_span,
       to_char(min(s.scanned_at) AT TIME ZONE 'Asia/Kuala_Lumpur', 'DD Mon YYYY HH24:MI') AS first_scanned_my,
       to_char(max(s.scanned_at) AT TIME ZONE 'Asia/Kuala_Lumpur', 'DD Mon YYYY HH24:MI') AS last_scanned_my,
       round(extract(epoch FROM (now() - max(s.scanned_at))) / 3600) AS hours_waiting,
       string_agg(DISTINCT coalesce(s.scan_point_name, '-'), ', ') AS scanned_by,
       a.balance_quantity                                    AS al_balance
  FROM fcportal_scan_records s
  LEFT JOIN shared_al_orders a ON a.al_number = s.al_number
 WHERE s.do_number IS NULL
   AND s.scanned_at < now() - interval '6 hours'
 GROUP BY s.al_number, a.customer_name, a.balance_quantity
 ORDER BY max(s.scanned_at) DESC;
