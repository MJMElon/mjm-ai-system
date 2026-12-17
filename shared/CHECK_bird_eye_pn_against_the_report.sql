-- BIRD EYE VIEW PN AGAINST THE SUMMARY REPORT PRE NURSERY BALANCE
--
-- Read only. Works out the Pre Nursery balance per batch two ways off the
-- ledger: the Summary Report rule (planted, less 1st culled, less what was
-- transplanted out of a named tray, plus Premium Care and the keyed Double
-- Tone count arriving, plus an approved calibration on a tray) and the tray
-- rule Bird Eye View and Tray Status read (shared_tray_stock.js), which also
-- takes a DO sold out of a tray and never lets a batch read below nought.
--
-- What to look for: the first row is the two totals. Every row after it is a
-- batch where the two differ. Nothing under the totals is the good answer.
-- A batch reading higher in the report with a DO from a tray on it is a
-- sale the report does not take off. Dec 2026 the whole gap was 275 and 276,
-- their keyed Double Tone count, which the tray rule now counts.
with t as (select tray_name from operation_trays),
l as (select * from shared_inventory_logs
      where transaction_type in ('Planted','1st_Culling','Transplanted','Transplanted_Premium','Transplanted_DoubleTone','Stock_Calibration','DTone_Nursery_Qty')),
src as (select l.*, nullif(split_part(split_part(remark, 'from tray [', 2), ']', 1), '') s from l),
dt as (select distinct on (batch_name) batch_name, abs(quantity_change) q from l
       where transaction_type = 'DTone_Nursery_Qty' and quantity_change is not null
       order by batch_name, created_at desc),
ok_cal as (select * from l where transaction_type = 'Stock_Calibration'
           and remark like '%[APPROVED by % on %]%' and plot_name in (select tray_name from t)),
rep as (
  select batch_name b, abs(quantity_change) q from l where transaction_type = 'Planted'
  union all select batch_name, -abs(quantity_change) from l where transaction_type = '1st_Culling'
  union all select batch_name, -abs(quantity_change) from src where transaction_type like 'Transplanted%' and s is not null
  union all select batch_name, abs(quantity_change) from l where transaction_type = 'Transplanted_Premium'
  union all select batch_name, abs(quantity_change) from l where transaction_type = 'Transplanted_DoubleTone' and batch_name not in (select batch_name from dt)
  union all select batch_name, q from dt
  union all select batch_name, quantity_change from ok_cal),
sales as (select x.p, x.bb, x.qq from shared_do_records d
  cross join lateral (values (plot_1,batch_1,qty_1),(plot_2,batch_2,qty_2),(plot_3,batch_3,qty_3),(plot_4,batch_4,qty_4),(plot_5,batch_5,qty_5)) x(p,bb,qq)
  where coalesce(d.status,'') <> 'Cancelled' and coalesce(d.remark,'') not like '%[CANCELLED]%'
    and x.qq is not null and x.qq <> 0 and x.p in (select tray_name from t)),
ts as (
  select batch_name b, abs(quantity_change) q from l where transaction_type = 'Planted' and plot_name in (select tray_name from t)
  union all select batch_name, -abs(quantity_change) from l where transaction_type = '1st_Culling'
  union all select batch_name, -abs(quantity_change) from l where transaction_type like 'Transplanted%'
  union all select batch_name, abs(quantity_change) from l where transaction_type like 'Transplanted%'
            and plot_name in (select tray_name from t)
            and not (upper(plot_name) = 'DOUBLE-TONE' and batch_name in (select batch_name from dt))
  union all select batch_name, q from dt
  union all select batch_name, quantity_change from ok_cal
  union all select bb, -abs(qq) from sales),
r as (select b, sum(q) v from rep group by 1),
s as (select b, greatest(0, sum(q)) v from ts group by 1),
j as (select coalesce(r.b, s.b) batch, coalesce(r.v, 0) report, coalesce(s.v, 0) bird_eye
      from r full join s on r.b = s.b)
select 0 ord, 'TOTAL' batch, sum(report) report, sum(bird_eye) bird_eye, sum(report) - sum(bird_eye) gap from j
union all
select 1, batch, report, bird_eye, report - bird_eye from j where report <> bird_eye
order by 1, 2;
