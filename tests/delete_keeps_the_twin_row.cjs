// Deleting one of two identical rows must not clear the schedule tick they share.
// Before: deleteRec cleared the tick whatever else was in the list.
// After: the tick is cleared only when no other row sits in the same slot.
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'nursery_ops', 'plot_maintenance_script.js'), 'utf8');

let failures = 0;
const ok = (cond, msg) => { if (cond) console.log('ok   ' + msg); else { failures++; console.log('FAIL ' + msg); } };

// 1. The helper exists and is lifted from the shipped file.
const m = src.match(/function _twinRowRemains\(r, id\) \{[\s\S]*?\n\}/);
ok(!!m, '_twinRowRemains is defined in the shipped file');
if (!m) { console.log(failures + ' failure(s)'); process.exit(1); }
const twinRowRemains = new Function('records', 'return ' + m[0].replace(/^function _twinRowRemains\(r, id\) /, 'function (r, id) '))
  ? null : null;
// Build a callable version bound to a records array.
function makeTwin(records) {
  const body = m[0].replace(/^function _twinRowRemains\(r, id\) \{/, '').replace(/\}$/, '');
  return new Function('records', 'r', 'id', body);
}

const rows = [
  { id: 1, plot: 'N17', jenis: 'Penyemburan racun kulat dan serangga', racun: 'Round 1: Antracol 50gm + Bond 15mL' },
  { id: 2, plot: 'N17', jenis: 'Penyemburan racun kulat dan serangga', racun: 'Round 1: Antracol 50gm + Bond 15mL' }, // identical twin
  { id: 3, plot: 'N17', jenis: 'Penyemburan racun kulat dan serangga', racun: 'Round 1: Cyper 60mL + Bond 15mL' },  // same plot, other chemical
  { id: 4, plot: 'N18', jenis: 'Penyemburan racun kulat dan serangga', racun: 'Round 1: Antracol 50gm + Bond 15mL' }, // other plot
];
const twin = makeTwin(rows);

// Before the change, every delete cleared the tick. After, only when no twin remains.
const before = (r) => true;
const after = (r, id) => !twin(rows, r, id);

const cases = [
  { name: 'delete row 1 (identical twin row 2 exists)', id: 1, expectAfter: false },
  { name: 'delete row 3 (only other chemical on N17)', id: 3, expectAfter: true },
  { name: 'delete row 4 (only row on N18)', id: 4, expectAfter: true },
];
console.log('\nBefore vs after, tick cleared on delete:');
for (const c of cases) {
  const r = rows.find(x => x.id === c.id);
  const b = before(r);
  const a = after(r, c.id);
  console.log(`  ${c.name.padEnd(50)} before: ${b ? 'cleared' : 'kept   '}  after: ${a ? 'cleared' : 'kept   '}`);
  ok(a === c.expectAfter, `after-change result for: ${c.name}`);
}

// 2. deleteRec actually uses the gate.
ok(/if \(!r\._fromFieldRow && !_twinRowRemains\(r, id\)\)/.test(src), 'deleteRec only clears ticks when no twin remains');

console.log('\n' + (failures ? failures + ' failure(s)' : 'all passed'));
process.exit(failures ? 1 : 0);
