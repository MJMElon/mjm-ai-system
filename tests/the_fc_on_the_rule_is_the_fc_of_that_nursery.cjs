/* "直接跟着我setting里面assign的啊 ... 我setting里面assign的是FC FC是哪一个
   akbar就是哪一个". A short name on the Culling Monitoring rule that two
   register rows answer to is the one who IS that nursery Field Conductor,
   and a rule row that saved its worker_id is that row. Drives the shipped
   shared_cull_incentive.js and the payroll's real cullWorker. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m, got) => { if (c) pass++; else { fail++; console.log('FAIL', m, got === undefined ? '' : '-> ' + JSON.stringify(got)); } };
const ctx = { console }; ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared', 'shared_cull_incentive.js'), 'utf8'), ctx);
const CI = ctx.MJMCullIncentive;
const reg = [
  { id: 1, full_name: 'Akbar Salim Abdul Jalil', role: 'Field Conductor', section: 'UNN1' },
  { id: 2, full_name: 'Cahaya Akbar', role: 'General Worker', section: 'UNN1' },
  { id: 3, full_name: 'Lalu Aenal Mashuri', role: 'Field Conductor', section: 'BNN' },
];
ok(typeof CI.resolvePerson === 'function', 'the shared rule exports resolvePerson');
const r = CI.resolvePerson ? CI.resolvePerson({ name: 'Akbar', nursery: 'UNN1' }, reg) : {};
ok(r.row && r.row.id === 1, 'Akbar on the UNN1 FC list is the UNN1 Field Conductor', r.row);
const r2 = CI.resolvePerson ? CI.resolvePerson({ name: 'Akbar', workerId: 2 }, reg) : {};
ok(r2.row && r2.row.id === 2, 'a saved worker_id decides', r2.row);
const r3 = CI.resolvePerson ? CI.resolvePerson({ name: 'Akbar' }, reg) : {};
ok(!r3.row && (r3.clash || []).length === 2, 'with no nursery and no id, two answers are still nobody', r3);
const reg2 = reg.concat([{ id: 4, full_name: 'Akbar Kecil', role: 'Field Conductor', section: 'UNN1' }]);
const r4 = CI.resolvePerson ? CI.resolvePerson({ name: 'Akbar', nursery: 'UNN1' }, reg2) : {};
ok(!r4.row, 'two Field Conductors of one nursery are still nobody', r4.row);

/* The payroll asks it. */
const SRC = fs.readFileSync(path.join(ROOT, 'npayroll', 'npayroll_script.js'), 'utf8');
const i = SRC.indexOf('function cullWorker('), j = SRC.indexOf('\n}\n', i);
const pctx = { MJMCullIncentive: CI, workers: reg };
vm.createContext(pctx);
vm.runInContext(SRC.slice(i, j + 3) + ';globalThis.cw = cullWorker;', pctx);
const w = pctx.cw('Akbar', { name: 'Akbar', nursery: 'UNN1', rule: 'own' });
ok(w.w && w.w.id === 1, 'the payroll pays the UNN1 FC Akbar', w);
ok(/cullWorker\(p\.name, p\)/.test(SRC), 'the claim hands the rule row to cullWorker');
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
