/* A phone record keeps the name of the day it was saved. A worker renamed on
   the register since (Fauzan, now Muhamad Fauzan, previous_names ["Fauzan"])
   is still that row, on the Worker Record and on the claim. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const PAGE = fs.readFileSync(path.join(ROOT, 'nursery_ops', 'plot_maintenance_script.js'), 'utf8');
const CLAIM = fs.readFileSync(path.join(ROOT, 'npayroll', 'npayroll_script.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, got) => { if (c) pass++; else { fail++; console.log('FAIL', m, got === undefined ? '' : '-> ' + JSON.stringify(got)); } };
const slice = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); return src.slice(i, j); };
const ctx = { console }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared', 'shared_maint_workers.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared', 'shared_maint_field.js'), 'utf8'), ctx);
const REG = [{ id: 1, full_name: 'Muhamad Fauzan', previous_names: ['Fauzan'] }, { id: 2, full_name: 'Budi', previous_names: [] }];
vm.runInContext(`
  const _registerRows = ${JSON.stringify(REG)};
  const workers = { UNN1: ['Muhamad Fauzan', 'Budi'] };
  const jobWorkers = () => workers.UNN1;
  ${slice(PAGE, 'function _matchWorkerName(', '\n/* All of these are shared')}
  globalThis.match = _matchWorkerName;
`, ctx);
ok(ctx.match('UNN1', 'Fauzan', 'pd') === 'Muhamad Fauzan', 'the Worker Record places Fauzan under Muhamad Fauzan', ctx.match('UNN1', 'Fauzan', 'pd'));
ok(ctx.match('UNN1', 'Budi', 'pd') === 'Budi', 'an ordinary name still matches itself');
ok(ctx.match('UNN1', 'Handan', 'pd') === null, 'a name nobody was ever called matches nobody');

const claimFn = slice(CLAIM, 'function maintFieldCredits(', '\n/* ════════════ BOOT');
const got = vm.runInContext(`(() => {
  const workers = ${JSON.stringify(REG)};
  const seen = [];
  const maint = { field: [{ id: 1 }], records: [{ id: 9, __nursery: 'UNN1' }] };
  const MJMMaintField = Object.assign({}, window.MJMMaintField, {
    index: () => ({}), creditsByRecord: (mine, idx, res) => { seen.push(res('Fauzan')); return { credits: {}, unmatched: [], noTaker: {} }; } });
  ${claimFn}
  maintFieldCredits('UNN1', 'Nov 2026', ['Muhamad Fauzan', 'Budi']);
  return seen[0];
})()`, ctx);
ok(got === 'Muhamad Fauzan', 'the claim resolves Fauzan to Muhamad Fauzan too', got);
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
