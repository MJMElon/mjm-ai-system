/* A verified field record that matches no round on the month's schedule
   becomes a row of that month, with its workers ticked, so Checking the row
   pays it. The office: "我checked了代表我approve了 就是要给钱".
   Runs the SHIPPED applyFieldRecords over the real shared_maint_field.js. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'nursery_ops', 'plot_maintenance_script.js'), 'utf8');
const SHARED = fs.readFileSync(path.join(ROOT, 'shared', 'shared_maint_field.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, got) => { if (c) pass++; else { fail++; console.log('FAIL', m, got === undefined ? '' : '-> ' + JSON.stringify(got)); } };
function slice(a, b) { const i = SRC.indexOf(a); const j = SRC.indexOf(b, i); if (i < 0 || j < 0) throw new Error('cannot find ' + a); return SRC.slice(i, j); }

const ctx = { console, Set, Map };
ctx.globalThis = ctx; ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(SHARED, ctx);
const helpers = slice('const _recRound      = MJMMaintField.recRound;', 'function applyFieldRecords(');
const apply = slice('function applyFieldRecords(', '\n/* ── WHICH ROUND THIS IS');
const matchName = slice('function _matchWorkerName(', '\n/* All of these are shared');
const checked = slice('function _checkedRoundKeys(monthLbl) {', '\n}\n') + '\n}';
vm.runInContext(`
  const PAYROLL_TYPES = { pd:{jenis:'Penyemburan racun kulat dan serangga'}, manuring:{jenis:'Membaja'},
    weeding:{jenis:'Merumput'}, interrow:{jenis:'Meracun rumput secara selingan'} };
  const _PAYROLL_TYPE_BY_JENIS = { 'Penyemburan racun kulat dan serangga':'pd', 'Membaja':'manuring',
    'Merumput':'weeding', 'Meracun rumput secara selingan':'interrow' };
  const _FIELD_JENIS = MJMMaintField.JENIS;
  var fieldRecords = [], records = [], payrollData = {}, saved = { records: 0, payroll: 0 };
  const NURSERY_PLOTS = { UNN1: ['U7', 'U8', 'U14-R'] };
  const _fieldUnpaired = {}, _fieldUnmatched = {};
  const workers = { UNN1: ['Ahmad', 'Budi'] };
  const jobWorkers = () => workers.UNN1;
  const _recInMonth = (r, m) => !!r && r._month === m;
  const _recLocked = (r) => !!(r && r.checked);
  const payrollKey = (n, m, t) => n + '_' + m + '_' + t;
  const persistPayroll = () => { saved.payroll++; };
  const persistRecords = () => { saved.records++; };
  const renderPayroll = () => {};
  const t = (k, v) => k + (v ? JSON.stringify(v) : '');
  const jenisLabel = (j) => j;
  ${matchName}
  ${helpers}
  ${checked}
  ${apply}
  globalThis.run = (fr, recs) => { fieldRecords = fr; records = recs; payrollData = {};
    applyFieldRecords('UNN1', 'Nov 2026');
    return { records, payrollData, unpaired: _fieldUnpaired['UNN1_Nov 2026'], saved }; };
`, ctx);

const fr = [{ id: 11, work_type: 'pd', plot_name: 'U7', work_date: '2026-11-10', week_no: 2,
              chemical: 'Antracol 50gm', batch_name: '259', reported_by: 'Ahmad', verified_at: 'x' },
            { id: 12, work_type: 'pd', plot_name: 'U7', work_date: '2026-11-10', week_no: 2,
              chemical: 'Antracol 50gm', batch_name: '259', reported_by: 'Budi', verified_at: 'x' }];
const safe = (a, b) => { try { return ctx.run(a, b); } catch (e) { console.log('FAIL the sync threw:', e.message); fail++; return { records: [], payrollData: {}, unpaired: [], saved: {} }; } };
const r1 = safe(fr, []);
const row = r1.records.find(r => r.plot === 'U7');
ok(!!row, 'the verified record with no round on the schedule became a row');
ok(row && row._month === 'Nov 2026' && !row._src, 'it is a row of that month, kept like a row keyed by hand');
ok(row && /^Round 2:/.test(row.racun), 'it carries its round', row && row.racun);
ok(row && row.tarikh === '2026-11-10' && row.batch === '259', 'with the day and the batch');
const ticks = row && (r1.payrollData['UNN1_Nov 2026_pd'] || {})[row.id];
ok(!!(ticks && ticks.Ahmad && ticks.Budi), 'both workers are ticked on it', ticks);
ok(!(r1.unpaired || []).length, 'and nothing is left saying it matched no row', r1.unpaired);
ok(r1.saved.records > 0, 'the new row is saved');

const before = r1.records.length;
const r2 = safe(fr, r1.records);
ok(r2.records.length === before, 'a second sync pairs with that row and adds no other', r2.records.length);

const sched = [{ id: 5, _month: 'Nov 2026', _src: 'pd|W2|P|U7', jenis: 'Penyemburan racun kulat dan serangga',
                 racun: 'Round 1: Antracol 50gm', plot: 'U7', tarikh: '-', batch: '' }];
const r3 = safe(fr, sched);
ok(r3.records.length === 1, 'a record the schedule already has is not given a second row', r3.records.length);

/* B9: the schedule has a Round 2 row slotted in WEEK 3, the worker sprayed in
   week 2. They do not pair, and the page must not add a second Round 2 row
   beside it: the record stays loose for the office to drag onto its round. */
const twin = [{ id: 6, _month: 'Nov 2026', _src: 'pd|W3|P|U7', jenis: 'Penyemburan racun kulat dan serangga',
                racun: 'Round 2: Antracol 50gm + Bond 15mL', plot: 'U7', tarikh: '-', batch: '' }];
const r4 = safe(fr, twin);
ok(r4.records.length === 1, 'no second Round 2 row is added beside the scheduled one', r4.records.length);
ok((r4.unpaired || []).length === 1, 'the record is reported as matching no row instead', r4.unpaired);

/* And an added row already standing beside such a twin is taken off, with its ticks. */
const stale = { id: 77, _month: 'Nov 2026', _fromFieldRow: 1, jenis: 'Penyemburan racun kulat dan serangga',
                racun: 'Round 2: Antracol 50gm', plot: 'U7', tarikh: '2026-11-10', batch: '259' };
const r5 = safe(fr, [twin[0], Object.assign({}, stale)]);
ok(!r5.records.some(r => r.id === 77), 'the added Round 2 row beside the scheduled one is taken off', r5.records.map(r => r.id));
ok(!((r5.payrollData['UNN1_Nov 2026_pd'] || {})[77]), 'and its ticks go with it');
ok(r5.records.length === 1, 'and nothing is added in its place', r5.records.length);

/* A CHECKED added row is settled and is never taken off. */
const r6 = safe(fr, [twin[0], Object.assign({}, stale, { checked: true })]);
ok(r6.records.some(r => r.id === 77), 'a Checked added row stays', r6.records.map(r => r.id));
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
