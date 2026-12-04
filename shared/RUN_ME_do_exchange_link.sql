-- An Exchange DO is linked back to the DO it replaces.
--
-- A Sales Web order issue case (salesweb_messages) names the original DO in
-- do_number and, once approved, the replacement AL in ex_al_number (EX-...).
-- Every DO raised against that EX AL is an Exchange DO.
--
-- do_exchange_links(do_number) answers both directions in one call, for the
-- Review DO Details window on the Delivery page:
--   exchanges    : on an ORIGINAL DO, every case raised over it, its case
--                  number, its EX AL and every Exchange DO with its quantity
--   exchange_for : on an EXCHANGE DO, the original DO and the case number
--
-- It is SECURITY DEFINER because the cases table is readable only by Sales
-- Web staff, and the office reading a DO may not hold that module. It hands
-- back the numbers and nothing from the message itself, and only to staff.
--
-- Safe to run twice. Reads only, writes nothing.
--
-- A good result at the foot: installed YES, and the count of cases that
-- carry both a DO and an EX AL (nought is a real answer: none approved yet).

CREATE OR REPLACE FUNCTION public.do_exchange_links(p_do TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_do   TEXT := NULLIF(upper(replace(btrim(COALESCE(p_do, '')), ' ', '')), '');
  v_al   TEXT;
  v_out  JSONB := '{}'::jsonb;
  v_list JSONB;
  v_for  JSONB;
BEGIN
  IF v_do IS NULL THEN RETURN NULL; END IF;
  IF NOT (COALESCE(public._mjm_ops_staff(), FALSE)
          OR COALESCE(public.salesweb_is_message_staff(), FALSE)) THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'case_ref',       m.ref,
           'nelos_case_no',  m.nelos_case_no,
           'decision',       m.issue_decision,
           'issue_qty',      m.issue_qty,
           'ex_al',          m.ex_al_number,
           'collected_at',   m.collected_at,
           'ex_dos', (
             SELECT COALESCE(jsonb_agg(jsonb_build_object(
                      'do_number',     d.do_number,
                      'total_qty',     d.total_qty,
                      'delivery_date', d.delivery_date,
                      'cancelled',     (d.status = 'Cancelled' OR COALESCE(d.remark, '') LIKE '%[CANCELLED]%')
                    ) ORDER BY d.created_at), '[]'::jsonb)
               FROM public.shared_do_records d
              WHERE m.ex_al_number IS NOT NULL
                AND upper(btrim(d.al_number)) = upper(btrim(m.ex_al_number))
           )
         ) ORDER BY m.created_at), '[]'::jsonb)
    INTO v_list
    FROM public.salesweb_messages m
   WHERE upper(replace(btrim(COALESCE(m.do_number, '')), ' ', '')) = v_do;

  v_out := v_out || jsonb_build_object('exchanges', v_list);

  SELECT d.al_number INTO v_al
    FROM public.shared_do_records d
   WHERE upper(replace(btrim(d.do_number), ' ', '')) = v_do
   LIMIT 1;

  IF v_al IS NOT NULL THEN
    SELECT jsonb_build_object(
             'original_do',   m.do_number,
             'case_ref',      m.ref,
             'nelos_case_no', m.nelos_case_no,
             'ex_al',         m.ex_al_number)
      INTO v_for
      FROM public.salesweb_messages m
     WHERE upper(btrim(COALESCE(m.ex_al_number, ''))) = upper(btrim(v_al))
     LIMIT 1;
    IF v_for IS NOT NULL THEN
      v_out := v_out || jsonb_build_object('exchange_for', v_for);
    END IF;
  END IF;

  RETURN v_out;
END
$fn$;

REVOKE ALL ON FUNCTION public.do_exchange_links(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.do_exchange_links(TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';

SELECT 'installed' AS line,
       CASE WHEN to_regprocedure('public.do_exchange_links(text)') IS NULL THEN 'NO' ELSE 'YES' END AS answer
UNION ALL
SELECT 'cases with a DO and an EX AL',
       count(*)::text
  FROM public.salesweb_messages
 WHERE do_number IS NOT NULL AND ex_al_number IS NOT NULL;
