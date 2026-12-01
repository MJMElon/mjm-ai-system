/* "我刚删掉了为什么又回来". A row the page added for a verified phone record
   that matched no schedule row came back on the next sync, because deleting
   took the row and left the record verified. Deleting it now sends the record
   back (the Rejected tab), so nothing re-adds it. Drives the shipped deleteRec. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'nursery_ops', 'plot_maintenance_script.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, g) => { if (c) pass++; else { fail++; console.log('FAIL', m, g === undefined ? '' : '-> ' + JSON.stringify(g)); } };
const i = SRC.search(/(async )?function deleteRec\(id\)\{/);
const j = SRC.indexOf('\nfunction saveRec(', i);
const body = SRC.slice(i, j);
const ctx = { console, Set, Promise };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(`
  var updates = [], saved = 0, reloaded = 0;
  var records = [], fieldRecords = [], payrollData = {};
  const _PAYROLL_TYPE_BY_JENIS = { 'Membaja': 'manuring' };
  const payrollKey = (n, m, t) => n + '_' + m + '_' + t;
  const persistPayroll = () => {}; const persistRecords = () => { saved++; };
  const renderRecords = () => {}; const renderAll = () => {};
  const getNursery = () => 'UNN2', getMonth = () => 'Nov 2026';
  const _recLocked = (r) => !!r.checked; const _denyLocked = () => {};
  const _scheduleTicksFor = () => []; const jenisLabel = (j) => j;
  const _signingAs = () => 'office@x'; const confirm = () => true; const alert = () => {};
  const _reloadSubmissions = async () => { reloaded++; };
  const _supabase = { from: (t) => ({ update: (row) => ({ in: async (col, ids) => { updates.push({ t, row, col, ids }); return { error: null }; } }) }) };
  ${body}
  globalThis.go = async (recs, fr) => { records = recs; fieldRecords = fr; payrollData = { 'UNN2_Nov 2026_manuring': { 7: { Ali: 'field' } } };
    updates = []; await deleteRec(7); return { records, fieldRecords, updates, payrollData }; };
`, ctx);
(async () => {
  const added = { id: 7, _fromFieldRow: 1, _fieldIds: [101, 102], _month: 'Nov 2026', jenis: 'Membaja', racun: 'Round 1: X', plot: 'N11-R' };
  let r;
  try { r = await ctx.go([added], [{ id: 101 }, { id: 102 }, { id: 9 }]); }
  catch (e) { fail++; console.log('FAIL deleteRec threw:', e.message); r = { records: [added], fieldRecords: [], updates: [], payrollData: {} }; }
  const u = r.updates[0];
  ok(!!u && u.t === 'nops_maint_field_records', 'the phone records are written back', r.updates);
  ok(u && u.row.rejected_at && u.row.verified_at === null, 'sent back: rejected, no longer verified', u && u.row);
  ok(u && u.col === 'id' && String(u.ids) === '101,102', 'both records behind the row', u && u.ids);
  ok(!r.records.some(x => x.id === 7), 'the row is gone');
  ok(!r.fieldRecords.some(f => f.id === 101 || f.id === 102) && r.fieldRecords.some(f => f.id === 9), 'they leave the verified list here, the rest stay');
  ok(!r.payrollData['UNN2_Nov 2026_manuring'][7], 'and its ticks go with it');
  const plain = { id: 7, _month: 'Nov 2026', jenis: 'Membaja', racun: 'Round 1: X', plot: 'N11' };
  const r2 = await ctx.go([plain], []);
  ok(r2.updates.length === 0 && !r2.records.length, 'a row the office keyed deletes as before and writes no phone record');
  /* B9: a SCHEDULE row the verified record had landed on. Deleting it used
     to leave the record verified and paired with nothing, so the next sync
     added a row for it and B9 came back. */
  const sched = { id: 7, _src: 'pd|W3|P|B9', _fieldIds: [201], _month: 'Nov 2026', jenis: 'Membaja', racun: 'Round 2: X', plot: 'B9' };
  let r3;
  try { r3 = await ctx.go([sched], [{ id: 201 }]); }
  catch (e) { fail++; console.log('FAIL deleteRec threw:', e.message); r3 = { records: [sched], updates: [] }; }
  ok(r3.updates.length === 1 && String(r3.updates[0].ids) === '201', 'a schedule row carrying a verified record sends that record back too', r3.updates);
  ok(!r3.records.length, 'and the row is gone');
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
