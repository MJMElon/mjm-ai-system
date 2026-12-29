/* B6 was transplanted on 10 Dec 2026, and PALMS holds no Saringan for that
   round, so Culling Monitoring took the August run (06 Aug to 01 Sep) and
   read December as "Over 15 days". The office: "我叫你拿12月transplant的plot
   来做筛选 你怎么会筛选到transplanted end是9月". A run whose Transplanting
   closed more than STALE_DAYS before the window opens is an older
   transplant's, and the plot reads 'stale'. B6's own PALMS rows below are
   read off the live log. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { console }; ctx.globalThis = ctx; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['shared_palms.js', 'shared_cull_incentive.js'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'shared', f), 'utf8'), ctx);
const CI = ctx.MJMCullIncentive, P = ctx.MJMPalms;
let pass = 0, fail = 0;
const ok = (c, m, got) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, '-> got ' + JSON.stringify(got)); } };
const B6 = [[1,'2026-07-12','2026-07-16'],[1,'2026-07-15','2026-07-19'],[2,'2026-07-16','2026-07-21'],[2,'2026-07-19','2026-07-24'],
 [3,'2026-07-21','2026-07-25'],[3,'2026-07-24','2026-07-28'],[1,'2026-07-24','2026-07-25'],[2,'2026-07-25','2026-07-27'],
 [4,'2026-07-25','2026-07-28'],[3,'2026-07-27','2026-07-30'],[5,'2026-07-28','2026-07-31'],[4,'2026-07-28','2026-07-31'],
 [4,'2026-07-30','2026-07-31'],[6,'2026-07-31','2026-08-04'],[5,'2026-07-31','2026-08-03'],[5,'2026-07-31','2026-08-02'],
 [6,'2026-08-02','2026-08-08'],[10,'2026-08-02','2026-09-01'],[10,'2026-08-02','2026-08-27'],[6,'2026-08-03','2026-08-08'],
 [1,'2026-08-04','2026-08-07'],[7,'2026-08-04','2026-08-09'],[1,'2026-08-06','2026-08-10'],[2,'2026-08-07','2026-09-01'],
 [7,'2026-08-08','2026-08-13'],[7,'2026-08-08','2026-08-13'],[8,'2026-08-09','2026-08-12'],[2,'2026-08-10','2026-08-13'],
 [9,'2026-08-12','2026-09-01'],[3,'2026-08-13','2026-08-14'],[8,'2026-08-13','2026-09-04'],[8,'2026-08-13','2026-09-01'],
 [4,'2026-08-14','2026-09-01'],[8,'2026-08-27','2026-08-27'],[2,'2026-08-27','2026-08-27'],[10,'2026-09-01','2026-10-17'],
 [10,'2026-09-01','2026-09-01'],[2,'2026-10-17','2026-10-21'],[3,'2026-10-21','2026-10-23'],[10,'2026-10-23',null]];
const rows = B6.map(([a, s, e], i) => ({ id: i + 1, nursery_name: 'BNN', plot_name: 'B6', act_n: a, start_date: s, end_date: e, seq_no: i + 1 }));
const palms = P.logsFromRows(rows);
const tp = { B6: { plot: 'B6', dates: ['2026-08-01', '2026-12-10'] } };
const row = ym => (CI.plots({ transplanted: tp, palms, overrides: [], checks: [], ym }) || []).find(r => r.plot === 'B6');
const dec = row('2026-12');
ok(!!dec, 'B6 is on December: it was transplanted on 10 Dec', dec);
ok(dec && dec.state === 'stale', 'and it is NOT timed on the August run', dec && dec.state);
ok(dec && !dec.start && !dec.end && dec.days == null, 'so no Sep end and no 26 days on the row', dec && [dec.start, dec.end, dec.days]);
ok(dec && dec.lastEnd === '2026-09-01', 'it remembers when the old run ended, to say so', dec && dec.lastEnd);
ok(dec && !dec.counts, 'and it earns nothing', dec && dec.counts);
const aug = row('2026-08');
ok(aug && aug.state !== 'stale' && aug.end === '2026-09-01', 'August still reads its own run, which it IS', aug && [aug.state, aug.end]);
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
