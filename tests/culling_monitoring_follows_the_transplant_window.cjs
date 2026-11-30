/* Culling Monitoring asks the SAME window as the Transplanting sheet: the
   26th of the month before to the 25th of this one, or whatever Work
   Maintenance -> Settings -> Transplanting Date says. The office: "这个跟着
   当月transplant 的plot ... 26th 到下个月25th". */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'shared', 'shared_cull_incentive.js'), 'utf8');
const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
const CI = ctx.MJMCullIncentive;
let pass = 0, fail = 0;
const ok = (c, m, got) => { if (c) pass++; else { fail++; console.log('FAIL', m, got === undefined ? '' : '-> got ' + JSON.stringify(got)); } };
const tp = { U17: { plot: 'U17', dates: ['2026-10-30'] }, U21: { plot: 'U21', dates: ['2026-11-20'] },
             U9: { plot: 'U9', dates: ['2026-11-27'] }, U2: { plot: 'U2', dates: ['2026-10-24'] } };
const names = ym => (CI.plots ? CI.plots({ transplanted: tp, palms: null, overrides: [], checks: [], ym }) : []).map(r => r.plot).sort();
ok(typeof CI.flowWindow === 'function', 'the shared file carries the window');
ok(JSON.stringify(names('2026-11')) === JSON.stringify(['U17', 'U21']), 'November is 26 Oct to 25 Nov', names('2026-11'));
ok(JSON.stringify(names('2026-12')) === JSON.stringify(['U9']), 'a plot of 27 Nov is December', names('2026-12'));
ok(names('2026-10').includes('U2') && !names('2026-10').includes('U17'), 'October ends on the 25th', names('2026-10'));
if (CI.setFlowRule) {
  CI.setFlowRule({ fromDay: 26, toDay: 25, months: { '2026-11': { from: '2026-10-31', to: '2026-11-25' } } });
  ok(JSON.stringify(names('2026-11')) === JSON.stringify(['U21']), 'a month with its own dates uses them', names('2026-11'));
} else ok(false, 'setFlowRule exists');
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
