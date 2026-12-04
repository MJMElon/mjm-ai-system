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
const notAWorker = slice('function _notAWorker(name) {', '\nfunction _nameWithReason(');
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
  var _registerRows = [{ full_name: 'Lalu Aenal Mashuri', role: 'Field Conductor' }, { full_name: 'Ahmad', role: 'General Worker' }, { full_name: 'Budi', role: 'General Worker' }];
  const isGeneralWorker = (r) => /general/i.test(r.role || '');
  ${notAWorker}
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
/* …and it goes ON that Round 2 row: the office, over N12 P & D Round 2 on
   10 Nov, said put it on the row labelled with its round. */
ok(JSON.stringify((r4.records[0]._fieldIds || []).map(Number)) === '[11,12]', 'the record goes on the Round 2 row', r4.records[0]._fieldIds);
ok(Object.keys((r4.payrollData['UNN1_Nov 2026_pd'] || {})[6] || {}).length === 2, 'and its two workers are ticked there', r4.payrollData);
ok((r4.unpaired || []).length === 0, 'and nothing is reported as unpaired', r4.unpaired);

/* Two rows share Round 2 (two chemicals): the chemical decides. */
const two = [Object.assign({}, twin[0], { racun: 'Round 2: Antracol 50gm' }), { id: 7, _month: 'Nov 2026', _src: 'pd|W4|P|U7', jenis: 'Penyemburan racun kulat dan serangga',
                        racun: 'Round 2: Cyper 60mL + Bond 15mL', plot: 'U7', tarikh: '-', batch: '' }];
const r4b = safe(fr, two);
ok((r4b.records.find(r => r.id === 6)._fieldIds || []).length === 2, 'with two Round 2 rows the chemical picks the Antracol one');
ok(!(r4b.records.find(r => r.id === 7)._fieldIds || []).length, 'and the Cyper row takes nothing');
/* Last month's Round 2 row does not count. */
const r4c = safe(fr, [Object.assign({}, twin[0], { _month: 'Oct 2026', _fieldIds: undefined })]);
ok(!(r4c.records.find(r => r.id === 6)._fieldIds || []).length, 'last month\'s Round 2 row takes nothing');

/* An added row standing beside a scheduled Round 2 now STAYS (drawn red on
   Work Records): the office decides, rather than the work being on no row. */
const stale = { id: 77, _month: 'Nov 2026', _fromFieldRow: 1, jenis: 'Penyemburan racun kulat dan serangga',
                racun: 'Round 2: Antracol 50gm', plot: 'U7', tarikh: '2026-11-10', batch: '259' };
const r5 = safe(fr, [twin[0], Object.assign({}, stale)]);
ok(r5.records.some(r => r.id === 77), 'the added Round 2 row beside the scheduled one stays', r5.records.map(r => r.id));
ok((r5.unpaired || []).length === 0, 'and nothing is reported as unpaired', r5.unpaired);

/* The scheduled Round 2 row is dated ANOTHER day: the work cannot go on it,
   so it gets a row of its own instead of the warning. */
const datedTwin = [Object.assign({}, twin[0], { tarikh: '2026-11-25', _fieldIds: undefined })];
const r5b = safe(fr, datedTwin);
ok(r5b.records.length === 2 && r5b.records.some(r => r._fromFieldRow), 'a row of its own is added beside a Round 2 dated another day', r5b.records.length);
ok((r5b.unpaired || []).length === 0, 'and no warning', r5b.unpaired);

/* A CHECKED added row is settled and is never taken off. */
const r6 = safe(fr, [twin[0], Object.assign({}, stale, { checked: true })]);
ok(r6.records.some(r => r.id === 77), 'a Checked added row stays', r6.records.map(r => r.id));
/* THE SALARY CLAIM ASKS THE SAME RULE (shared pair), or the row would be
   ticked on the page and unpaid on the claim. */
{
  const rows = [{ id: 6, _month: 'Nov 2026', _src: 'pd|W3|P|U7', jenis: 'Penyemburan racun kulat dan serangga',
                  racun: 'Round 2: Antracol 50gm + Bond 15mL', plot: 'U7' }];
  const idx = ctx.MJMMaintField.index(fr.map(f => Object.assign({}, f)), 'Nov 2026');
  const c = ctx.MJMMaintField.creditsByRecord(rows, idx, (n) => n, 'Nov 2026');
  ok(JSON.stringify((c.credits[6] || []).slice().sort()) === '["Ahmad","Budi"]', 'the claim credits the same two workers on that row', c.credits);
}
/* A RECORD WITH NO CREW, KEYED BY A FIELD CONDUCTOR, CREDITS NOBODY and
   raises no warning; one keyed by a worker for himself is still his. */
{
  const byFc = [{ id: 31, work_type: 'pd', plot_name: 'U8', work_date: '2026-11-10', week_no: 2,
                  chemical: 'Antracol 50gm', reported_by: 'Lalu Aenal mashuri', verified_at: 'x' }];
  const rf = safe(byFc, []);
  const row = rf.records.find(r => r.plot === 'U8');
  const tk = row && (rf.payrollData['UNN1_Nov 2026_pd'] || {})[row.id];
  ok(!!row && !(tk && Object.keys(tk).length), 'a record the FC keyed with no crew ticks nobody', tk);
  const byW = [{ id: 32, work_type: 'pd', plot_name: 'U8', work_date: '2026-11-10', week_no: 2,
                 chemical: 'Antracol 50gm', reported_by: 'Ahmad', verified_at: 'x' }];
  const rw = safe(byW, []);
  const roww = rw.records.find(r => r.plot === 'U8');
  ok(roww && Object.keys((rw.payrollData['UNN1_Nov 2026_pd'] || {})[roww.id] || {}).join() === 'Ahmad', 'a worker who recorded his own morning is still ticked');
  const idx = ctx.MJMMaintField.index(byFc.map(f => Object.assign({}, f)), 'Nov 2026');
  const rows = [{ id: 9, _month: 'Nov 2026', jenis: 'Penyemburan racun kulat dan serangga', racun: 'Round 2: Antracol 50gm', plot: 'U8' }];
  const c = ctx.MJMMaintField.creditsByRecord(rows, idx, () => null, 'Nov 2026', (n) => /lalu/i.test(n));
  ok(!c.unmatched.length && !Object.keys(c.noTaker).length, 'and the claim neither credits nor warns about the FC', c);
}
/* N5-R, the office's own rows: the work of 14 Nov sits on the row the
   office DATED 14 Nov (labelled Round 1, checked), never on the 26 Nov
   "Round 2" row, though the phone filed it in week 2. */
{
  const n5 = [{ id: 3186, work_type: 'interrow', plot_name: 'N5-R', work_date: '2026-11-14',
                chemical: 'Monex 120mL + Activator 15mL', reported_by: 'Ahmad', verified_at: 'x' }];
  const rows = [
    { id: 365, _month: 'Nov 2026', _src: 'ir|3|0|N5-R', jenis: 'Meracun rumput secara selingan',
      racun: 'Round 2: Monex 120mL + Activator 15mL', plot: 'N5-R', tarikh: '2026-11-26', checked: 1 },
    { id: 713, _month: 'Nov 2026', jenis: 'Meracun rumput secara selingan',
      racun: 'Round 1: Monex 120mL + Activator 15mL', plot: 'N5-R', tarikh: '2026-11-14', checked: 1 }];
  const idx = ctx.MJMMaintField.index(n5.map(f => Object.assign({}, f)), 'Nov 2026');
  const lp = ctx.MJMMaintField.labelPairs(rows, idx, new Set(), 'Nov 2026');
  ok(lp.length === 1 && lp[0].row.id === 713, 'the 14 Nov work goes on the row dated 14 Nov', lp.map(x => x.row.id));
}
/* A STAFF KEYER CREDITS NOBODY. Amri keyed P & D for the office on the FC
   Portal with no crew named; he is on no register row, so his record is a
   conductor's and must not be read as a worker's share going missing. A
   former name (previous_names) of a non-worker row is the same answer, and
   an unread register answers no so nothing is dropped over a failed read. */
{
  const ask = (rows, n) => vm.runInContext(`(() => { const saveRows = _registerRows; _registerRows = ${JSON.stringify(rows)};
    try { return _notAWorker(${JSON.stringify(n)}); } finally { _registerRows = saveRows; } })()`, ctx);
  const reg = [{ full_name: 'Ahmad', role: 'General Worker' }, { full_name: 'Amri 2', role: 'Assistant Field Conductor', previous_names: ['Amri'] }];
  ok(ask(reg.slice(0, 1), 'Amri') === true, 'a keyer on no register row is not a worker (Amri on the FC Portal)');
  ok(ask(reg, 'Amri') === true, 'a former name of an Assistant FC row is not a worker');
  ok(ask(reg, 'Ahmad') === false, 'a general worker keying his own morning is still a worker');
  ok(ask([], 'Amri') === false, 'an unread register answers no, so nothing is dropped');
  const n = ctx.MJMMaintField;
  ok(/rows\.length\) return false/.test(fs.readFileSync(path.join(ROOT, 'npayroll', 'npayroll_script.js'), 'utf8')), 'the claim asks the same rule');
}
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
