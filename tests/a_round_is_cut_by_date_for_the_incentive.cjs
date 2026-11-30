/* Culling Monitoring times a plot's Saringan to Transplanting run with
   MJMPalms.cyclesOf, which orders by seq_no. A Transplanting row keyed AFTER
   a Pengambilan had closed (added by hand on the plot panel) fell into no
   round, and U6 read "Transplanting not closed in PALMS" with the close on
   screen ("有close啊"). runOf cuts rounds in DATE order now.
   Run: node tests/a_round_is_cut_by_date_for_the_incentive.cjs */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ctx = { console, globalThis: null };
ctx.globalThis = ctx; ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['shared/shared_palms.js', 'shared/shared_cull_incentive.js'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
const P = ctx.MJMPalms, CI = ctx.MJMCullIncentive;
let pass = 0, fail = 0;
const ok = (c, name, got) => { if (c) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + '  got ' + JSON.stringify(got)); } };
const A = (w) => P.ACTIVITIES.find((a) => a.name.toLowerCase().indexOf(w) === 0).n;
const E = (act, s, e, no) => ({ uid: 'u' + no, no, actN: A(act), start: s, end: e, ideal: 2, by: 'x' });
// Keyed order: the old round, then the new Saringan, the Pengambilan close, and only then
// the Transplanting of the new round, added by hand with the highest seq_no.
const palms = { U6: [
  E('saringan', '2026-05-01', '2026-05-10', 0), E('transplanting', '2026-05-10', '2026-05-20', 1),
  E('saringan', '2026-11-01', '2026-11-05', 2), E('pengambilan', '2026-06-01', '2026-10-30', 3),
  E('transplanting', '2026-11-12', '2026-11-13', 4)] };
const r = CI.runOf(palms, 'U6', '2026-11-31');
ok(r.state !== 'open', 'a Transplanting keyed after the close is still in its round, not "not closed"', r);
ok(r.start === '2026-11-01' && r.end === '2026-11-13' && r.days === 12, 'timed Saringan 1 Nov to Transplanting 13 Nov, 12 days', r);
ok(palms.U6[4].no === 4, 'the log itself is not renumbered', palms.U6[4]);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
