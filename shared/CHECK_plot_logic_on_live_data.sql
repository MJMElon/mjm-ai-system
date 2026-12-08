-- Read only. Paste into the Supabase SQL Editor and run. One result set.
-- Each row is one plot and batch that the Life of Plot page could get wrong.
-- Problem kinds:
--   sold before transplanted   a delivery order is dated before the batch went into that plot
--   plot not in Seedling Stock a plot with transplant rows that the settings list does not hold
--   sold with no transplant    a delivery order names a plot and batch with no transplant
--                              and no transfer record; check the batch spelling on the DO first
-- A batch spelled with a dot or brackets on the DO (for example 239. or 232 (B13)) shows as
-- sold with no transplant until the spelling is checked by hand. The page matches them.
with tr as (
  select plot_name, batch_name, min(transaction_date) as first_tr
  from shared_inventory_logs
  where transaction_type = 'Transplanted' and plot_name is not null and batch_name is not null
  group by plot_name, batch_name
),
xf as (
  select distinct plot_name, batch_name
  from shared_inventory_logs
  where transaction_type in ('Cull3_Transfer', 'Transplanted_Premium') and plot_name is not null and batch_name is not null
),
dos as (
  select x.plot, x.batch, d.delivery_date
  from shared_do_records d
  cross join lateral (values
    (d.plot_1, d.batch_1, d.qty_1), (d.plot_2, d.batch_2, d.qty_2), (d.plot_3, d.batch_3, d.qty_3),
    (d.plot_4, d.batch_4, d.qty_4), (d.plot_5, d.batch_5, d.qty_5)
  ) as x(plot, batch, qty)
  where x.plot is not null and x.qty > 0 and coalesce(d.status, '') <> 'Cancelled'
),
sold as (
  select plot, batch, min(delivery_date) as first_sale
  from dos
  group by plot, batch
)
select 'sold before transplanted' as problem, s.plot, s.batch,
       to_char(s.first_sale, 'YYYY-MM-DD') as day_a, to_char(t.first_tr, 'YYYY-MM-DD') as day_b
from sold s
join tr t on t.plot_name = s.plot and t.batch_name = s.batch
where s.first_sale < t.first_tr
union all
select 'plot not in Seedling Stock', t.plot_name, t.batch_name, null, to_char(t.first_tr, 'YYYY-MM-DD')
from tr t
where not exists (select 1 from shared_plots p where p.plot_name = t.plot_name)
union all
select 'sold with no transplant', s.plot, s.batch, to_char(s.first_sale, 'YYYY-MM-DD'), null
from sold s
where not exists (select 1 from tr t where t.plot_name = s.plot and t.batch_name = s.batch)
  and not exists (select 1 from xf x where x.plot_name = s.plot and x.batch_name = s.batch)
order by 1, 2, 3;
