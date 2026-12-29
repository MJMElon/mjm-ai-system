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
/* B6 HAS STEPS AFTER THE OLD ROUND CLOSED (Pemotongan 17 Oct, 21 Oct, then
   Membesar) and no Saringan: the office, "有可能真的没有saringan 那就从下一个
   step开始计算". So December is timed from 17 Oct, and Transplanting is not
   closed in PALMS for it. */
const dec = row('2026-12');
ok(!!dec, 'B6 is on December: it was transplanted on 10 Dec', dec);
ok(dec && dec.start === '2026-10-17', 'with no Saringan, the round starts at its first step, 17 Oct', dec && dec.start);
ok(dec && dec.state === 'open' && !dec.end, 'and its Transplanting is not closed, so it reads open', dec && [dec.state, dec.end]);
ok(dec && !dec.counts, 'and it earns nothing yet', dec && dec.counts);
const aug = row('2026-08');
ok(aug && aug.end === '2026-09-01' && aug.start === '2026-08-06', 'August still reads its own run, which it IS', aug && [aug.start, aug.end]);

/* A plot with NOTHING after its old round closed is stale: no dates. */
const rows2 = B6.filter(([, s]) => s < '2026-09-02').map(([a, s, e], i) => ({ id: i + 1, nursery_name: 'BNN', plot_name: 'B7', act_n: a, start_date: s, end_date: e, seq_no: i + 1 }));
const palms2 = P.logsFromRows(rows2);
const st = (CI.plots({ transplanted: { B7: { plot: 'B7', dates: ['2026-12-10'] } }, palms: palms2, overrides: [], checks: [], ym: '2026-12' }) || [])[0];
ok(st && st.state === 'stale' && !st.start && !st.end && st.days == null, 'nothing since the old round: stale, no Sep end, no 26 days', st && [st.state, st.start, st.end, st.days]);
ok(st && st.lastEnd === '2026-09-01', 'it remembers when the old run ended, to say so', st && st.lastEnd);

/* A HEADLESS round that DID close is timed from its first step. */
const rows3 = rows2.concat([[2,'2026-11-28','2026-11-30'],[9,'2026-12-01','2026-12-06']].map(([a, s, e], i) => ({ id: 900 + i, nursery_name: 'BNN', plot_name: 'B7', act_n: a, start_date: s, end_date: e, seq_no: 900 + i })));
const h = (CI.plots({ transplanted: { B7: { plot: 'B7', dates: ['2026-12-06'] } }, palms: P.logsFromRows(rows3), overrides: [], checks: [], ym: '2026-12' }) || [])[0];
ok(h && h.start === '2026-11-28' && h.end === '2026-12-06' && h.state === 'ok', 'no Saringan, closed: 28 Nov to 06 Dec, within the target', h && [h.start, h.end, h.days, h.state]);
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
