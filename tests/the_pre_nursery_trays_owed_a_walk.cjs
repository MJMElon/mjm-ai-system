/* The Pre Nursery trays an auditor is sent to: a batch 1 to 4 months old,
   in a tray that still holds more than a fifth of what was sown into it.
   The office: "用batch来判断 先找出0个月到4个月的batch 然后再找出他们在哪一个
   tray", "刚种下几天的不用", "只剩几十棵零头的tray不用". Drives the shipped
   audit_roster.js. */
'use strict';
const path = require('path');
require(path.join(__dirname, '..', 'audit', 'audit_roster.js'));
const R = globalThis.MJMAuditRoster;
let pass = 0, fail = 0;
const ok = (c, m, got) => { if (c) pass++; else { fail++; console.log('FAIL', m, got !== undefined ? '→ ' + JSON.stringify(got) : ''); } };
const canon = v => { const s = String(v || '').trim().toUpperCase().replace(/\s+/g, ''); const m = s.match(/^P(\d+)$/); return m ? 'P' + m[1].padStart(2, '0') : s; };
const isPN = p => /^P\d+$/.test(p);
const P = (b, t, d, q) => ({ batch_name: b, plot_name: t, transaction_type: 'Planted', transaction_date: d, quantity_change: q });
const T = (b, to, trays, d, q) => ({ batch_name: b, plot_name: to, transaction_type: 'Transplanted', transaction_date: null,
  remark: 'Transplanted from tray [' + trays + '] to Main Plot [' + to + ']. Date: ' + d, quantity_change: q });
const logs = [
  P('230', 'P1', '2026-05-10', 2560),                   // old: 7 months
  P('278', 'P2', '2026-10-14', 760), P('278', 'P3', '2026-10-14', 2560), P('278', 'P4', '2026-10-14', 2560),
  T('278', 'B1', 'P2', '2026-12-10', 430),              // P2 57% out — still in
  P('277', 'P51', '2026-09-29', 2359), T('277', 'N1', 'P51', '2026-12-10', 2298), // remnant 61 — out
  P('282', 'P18', '2026-12-01', 2560),                  // 0 months on 18 Dec
  P('270', 'P31', '2026-06-25', 2559), P('270', 'P33', '2026-06-25', 2558),
  T('270', 'U1', 'P33', '2026-09-15', 2478), T('270', 'U2', 'P31', '2026-10-17', 2438),
  P('290', 'P7', '2026-10-01', 1000), P('290', 'P8', '2026-10-01', 1000),
  T('290', 'B2', 'P7, P8', '2026-11-01', 1500)          // in order: P7 1000, P8 500
];
const on = (d) => R.pnStanding(logs, canon, isPN, d);
const dec = on('2026-12-18');
const owed = m => Object.keys(m).filter(k => m[k] > 0).sort();
ok(JSON.stringify(owed(dec)) === JSON.stringify(['P02|278', 'P03|278', 'P04|278', 'P08|290']), 'December trays', owed(dec));
ok(dec['P01|230'] === 0, 'a batch over 4 months is not walked');
ok(dec['P18|282'] === 0, 'a batch sown days ago (0 months) is not walked');
ok(dec['P51|277'] === 0, 'a tray with only its odd tens left is not walked');
ok(dec['P07|290'] === 0 && dec['P08|290'] === 500, 'a transplant naming two trays comes off them in order', [dec['P07|290'], dec['P08|290']]);
const sep = on('2026-09-22');
ok(sep['P31|270'] > 0 && sep['P33|270'] === 0, 'on 22 Sep: P31 not out yet, P33 out', [sep['P31|270'], sep['P33|270']]);
ok(JSON.stringify(R.sourceTrays('from tray [P11-P13, P15. P16]', canon)) === '["P11","P12","P13","P15","P16"]', 'tray list with a range');
ok(Object.keys(R.pnStanding([{ batch_name: '1', plot_name: 'P1', transaction_type: 'Planted' }], canon, isPN, '2026-12-18')).length === 0,
   'logs with no quantity answer nothing (the gate is left as it was)');
const built = R.build({ logs, balance: [{ plot_name: 'B1', batch_name: '278', qty: 5 }], canon, nurseryOf: p => isPN(p) ? 'PN' : 'BNN', today: '2026-12-18' });
ok(R.notRequired(built.balanceByPB, canon, 'P3', '278') === false, 'the gate offers a PN tray owed a walk');
ok(R.notRequired(built.balanceByPB, canon, 'P1', '230') === true, 'the gate refuses an old PN batch');
ok(built.balanceByPB['B01|278'] === undefined && built.balanceByPB['B1|278'] === 5, 'the main nursery balance is untouched');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
