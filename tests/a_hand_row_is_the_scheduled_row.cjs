/* A row added by hand for work the schedule already planned is THAT row:
   U10 Round 1 Antracol / Cyper keyed by hand and Checked, with the
   schedule's own empty Round 1 rows still under Pending. */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../nursery_ops/plot_maintenance_script.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
function lift(name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return '';
  let j = src.indexOf('{', src.indexOf(')', i)), d = 0;
  for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; }
  return src.slice(i, j + 1);
}
const body = ['_sameWorkKey', '_recHasTicks', '_scheduledRowEmpty', 'mergeHandRowsIntoSchedule'].map(lift).join('\n');
const mk = new Function('ctx', 'let records = ctx.records; const payrollData = ctx.payrollData;\n' + body +
  '\nreturn { run(){ const n = mergeHandRowsIntoSchedule(); ctx.records = records; return n; } };');
const J = 'Penyemburan racun kulat dan serangga';
const ctx = { payrollData: { 'UNN1_Nov 2026_pd': { 900: { Ali: 1 } } }, records: [
  { id: 1, _month: 'Nov 2026', plot: 'U10', jenis: J, racun: 'Round 1: Antracol 50gm + Bond 15mL', _src: 'pd|W1|D|U10', tarikh: '-', batch: '', qty: null, remark: '' },
  { id: 2, _month: 'Nov 2026', plot: 'U10', jenis: J, racun: 'Round 1: Cyper 60mL + Bond 15mL', _src: 'pd|W1|P|U10', tarikh: '-', batch: '', qty: null, remark: '' },
  { id: 900, _month: 'Nov 2026', plot: 'U10', jenis: J, racun: 'Round 1: Antracol 50gm + Bond 15mL', tarikh: '2026-11-07', batch: '251, 252', qty: 1348, checked: 1 },
  { id: 901, _month: 'Nov 2026', plot: 'U10', jenis: J, racun: 'Round 1:  Cyper 60mL + Bond 15mL', tarikh: '2026-11-07', batch: '251, 252', qty: 1348, checked: 1 },
  // A scheduled row that is DONE is not merged.
  { id: 3, _month: 'Nov 2026', plot: 'U8-R', jenis: J, racun: 'Round 2: Antracol 50gm + Bond 15mL', _src: 'pd|W2|D|U8-R', tarikh: '2026-11-12', batch: '', qty: null, remark: '' },
  { id: 902, _month: 'Nov 2026', plot: 'U8-R', jenis: J, racun: 'Round 2: Antracol 50gm + Bond 15mL', tarikh: '2026-11-12' },
  // Another month is not the same work.
  { id: 4, _month: 'Oct 2026', plot: 'U10', jenis: J, racun: 'Round 1: Antracol 50gm + Bond 15mL', _src: 'pd|W1|D|U10', tarikh: '-' },
] };
let n; try { n = mk(ctx).run(); } catch (e) { ok(false, 'merge runs: ' + e.message); }
const ids = (ctx.records || []).map(r => r.id);
ok(n === 2, 'two U10 rows merged -> ' + n);
ok(!ids.includes(1) && !ids.includes(2), 'the empty scheduled U10 rows are gone');
ok(ids.includes(900) && ids.includes(901), 'the hand rows keep their id (ticks, Checked)');
ok(ctx.records.find(r => r.id === 900)?._src === 'pd|W1|D|U10', 'Antracol hand row took the Antracol slot');
ok(ctx.records.find(r => r.id === 901)?._src === 'pd|W1|P|U10', 'Cyper hand row took the Cyper slot');
ok(ids.includes(3) && ids.includes(902), 'a scheduled row that is already dated is left alone');
ok(ids.includes(4), 'another month is left alone');
let n2; try { n2 = mk(ctx).run(); } catch (e) {}
ok(n2 === 0, 'a second run merges nothing');
ok(/hits\.length === 1/.test(src) && /_scheduledRowEmpty\(r\)\);/.test(src), 'Add record fills the empty scheduled row');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
