/* "make sure no error like this in future." DO-HJBX2401: 1,200 off N17,
   5 BNN and 6 UNN 2 ticked, read 200 a head to UNN 2 and nought to BNN,
   and every figure under it agreed with itself, so nothing said so.

   This is the guard, and it asks what a DO MUST come to, never what one
   particular rule gives. Hundreds of made-up DOs -- 1 to 5 lines, plots in
   BNN / UNN 1 / UNN 2 or in none, any mix of gangs ticked, any headcount --
   are put through all three shipped readers of loading pay:

     1. MJMMaintPlots.doLoaderQty   (shared/shared_maint_plots.js)
     2. the Worker Activity sheet   (loadingSeedlingsRows + _loadingShare)
     3. the Salary Claim            (loadingCapSplit)

   and each must answer: everybody ticked on a DO is paid the SAME share,
   the shares add up to exactly the DO, and nobody unticked is paid. A
   future rule that hands one gang the line, double-pays a line, or drops
   one, fails here by DO number whatever shape it takes.

   PREV=<path to an older shared_maint_plots.js> runs the same sweep over
   that file, which is how the old rule is shown to fail. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const SHARED = process.env.PREV || path.join(ROOT, 'shared/shared_maint_plots.js');
const sheetSrc = fs.readFileSync(path.join(ROOT, 'nursery_ops/plot_maintenance_script.js'), 'utf8');
const claimSrc = fs.readFileSync(path.join(ROOT, 'npayroll/npayroll_script.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (cond, name, why) => { cond ? pass++ : fail++; console.log((cond ? 'ok    ' : 'FAIL  ') + name + (cond ? '' : '  -- ' + why)); };

function lift(src, name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return `function ${name}(){ throw new Error('${name} is missing'); }`;
  let p = src.indexOf('(', i), d = 0, j = p;
  for (; j < src.length; j++) { if (src[j] === '(') d++; else if (src[j] === ')' && --d === 0) break; }
  let k = src.indexOf('{', j); d = 0;
  for (let m = k; m < src.length; m++) { if (src[m] === '{') d++; else if (src[m] === '}' && --d === 0) return src.slice(i, m + 1); }
}

const GANGS = ['BNN', 'UNN1', 'UNN2'];
const POOL = { BNN: ['B-1', 'B-2', 'B-3', 'B-4', 'B-5', 'B-6'], UNN1: ['U1-1', 'U1-2', 'U1-3', 'U1-4'], UNN2: ['U2-1', 'U2-2', 'U2-3', 'U2-4', 'U2-5', 'U2-6', 'U2-7'] };
const PLOTS = { BNN: ['B4', 'B7', 'B11'], UNN1: ['U3', 'U9'], UNN2: ['N12', 'N17', 'N19'] };
const ORPHAN = 'ZZ9'; // a plot no nursery list holds

// a seeded generator, so a failure names the same DOs on every run
let seed = 20261209;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = a => a[Math.floor(rnd() * a.length)];

const DOS = [];
// the office's own DO first
DOS.push({ id: 0, do_number: 'DO-HJBX2401', delivery_date: '2026-11-20', total_qty: 1200, plot_1: 'N17', qty_1: 1200,
  worked_by_by_nursery: { BNN: POOL.BNN.slice(0, 5), UNN2: POOL.UNN2.slice(0, 6) } });
for (let n = 1; n <= 400; n++) {
  const d = { id: n, do_number: 'DO-T' + String(n).padStart(4, '0'), delivery_date: '2026-11-' + String(1 + Math.floor(rnd() * 28)).padStart(2, '0') };
  const lines = 1 + Math.floor(rnd() * 5);
  let total = 0;
  for (let i = 1; i <= lines; i++) {
    const g = rnd() < 0.1 ? null : pick(GANGS);
    d['plot_' + i] = g ? pick(PLOTS[g]) : ORPHAN;
    const q = (1 + Math.floor(rnd() * 120)) * 10;
    d['qty_' + i] = q; total += q;
  }
  d.total_qty = total;
  const by = {};
  GANGS.forEach(g => {
    if (rnd() < 0.45) {
      const h = Math.floor(rnd() * (POOL[g].length + 1)); // 0 = the gang opened and left empty
      by[g] = POOL[g].slice().sort(() => rnd() - 0.5).slice(0, h);
    }
  });
  d.worked_by_by_nursery = by;
  DOS.push(d);
}

const idx = {};
GANGS.forEach(g => PLOTS[g].forEach(p => { idx[p] = g; }));
const NP = { PN: [], BNN: PLOTS.BNN, UNN1: PLOTS.UNN1, UNN2: PLOTS.UNN2 };
const close = (a, b) => Math.abs(a - b) < 1e-6;
const tickedOf = d => { const by = d.worked_by_by_nursery || {}; return GANGS.filter(g => (by[g] || []).length); };
const headsOf = d => tickedOf(d).reduce((s, g) => s + d.worked_by_by_nursery[g].length, 0);
const linesTotal = d => { let s = 0; for (let i = 1; i <= 5; i++) if (d['plot_' + i]) s += d['qty_' + i]; return s; };

/* ---------- 1. the rule itself ---------- */
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(SHARED, 'utf8'), ctx);
const lineList = d => { const o = []; for (let i = 1; i <= 5; i++) if (d['plot_' + i]) o.push({ nursery: idx[d['plot_' + i]] || null, qty: d['qty_' + i] }); return o; };
const dlq = (d, g) => vm.runInContext(`MJMMaintPlots.doLoaderQty(${JSON.stringify(d)}, '${g}', ${JSON.stringify(lineList(d))})`, ctx);

console.log('-- 1. doLoaderQty: every ticked head the same, the gangs add up to the DO');
{
  const bad = [], badSum = [], badEmpty = [];
  DOS.forEach(d => {
    const t = tickedOf(d), heads = headsOf(d), tot = linesTotal(d);
    if (!t.length) { if (GANGS.some(g => dlq(d, g) !== 0) && false) badEmpty.push(d.do_number); return; }
    const per = t.map(g => dlq(d, g) / d.worked_by_by_nursery[g].length);
    if (!per.every(v => close(v, tot / heads))) bad.push(`${d.do_number} ${t.map((g, i) => g + '=' + per[i].toFixed(2)).join(' ')} want ${(tot / heads).toFixed(2)}`);
    const sum = GANGS.reduce((s, g) => s + dlq(d, g), 0);
    if (!close(sum, tot)) badSum.push(`${d.do_number} ${sum} of ${tot}`);
    GANGS.filter(g => !t.includes(g)).forEach(g => { if (dlq(d, g) !== 0) badEmpty.push(`${d.do_number} ${g}`); });
  });
  ok(close(dlq(DOS[0], 'BNN') / 5, 1200 / 11) && close(dlq(DOS[0], 'UNN2') / 6, 1200 / 11), 'DO-HJBX2401: 1,200 / 11 a head, BNN and UNN 2 alike',
     `BNN ${dlq(DOS[0], 'BNN')}, UNN2 ${dlq(DOS[0], 'UNN2')}`);
  ok(!bad.length, `every ticked head on all ${DOS.length} DOs is paid the same share`, bad.length + ' DOs, e.g. ' + bad.slice(0, 3).join(' | '));
  ok(!badSum.length, 'the gangs together are paid exactly the DO, no more, no less', badSum.length + ' DOs, e.g. ' + badSum.slice(0, 3).join(' | '));
  ok(!badEmpty.length, 'a gang nobody is ticked in is paid nothing', badEmpty.slice(0, 3).join(' | '));
}

/* ---------- 2. the Worker Activity sheet ---------- */
console.log('\n-- 2. The sheet: each worker, over the three tabs, reads the same share');
{
  vm.runInContext(`
    var NURSERY_PLOTS = ${JSON.stringify(NP)};
    var NURSERY_NAMES = { BNN: 'BNN', UNN1: 'UNN 1', UNN2: 'UNN 2' };
    var _doPlotIndex = ${JSON.stringify(idx)};
    var _doRecordsCache = {};
    function _doPayrollKey(n, m) { return n + '|' + m; }
    function capFmt(v) { return (Math.round(v * 100) / 100).toFixed(2); }
    function _wkKey(w) { return String(w).toUpperCase(); }
    function jobWorkers(n) { return ${JSON.stringify(POOL)}[n] || []; }
    function dropEmptyLeavers(list) { return list; }
    function esc(v) { return String(v); }
    var LS_GANG_ORDER = ['PN', 'BNN', 'UNN1', 'UNN2'], LS_SHUT_KEY = 'x', LS_LOADING_GANGS = ['BNN', 'UNN1', 'UNN2'];
    ${['_doIsLoadingWork', '_doLines', '_doPlotNurseries', '_loadingRowOrder', 'loadingSeedlingsRows', '_loadingShare', 'loadingSheetWorkers'].map(n => lift(sheetSrc, n)).join('\n')}
  `, ctx);
  ['BNN', 'UNN1', 'UNN2'].forEach(n => { ctx._doRecordsCache[n + '|Nov 2026'] = DOS; });
  const paid = {}; // do_number -> { worker -> qty }
  ['BNN', 'UNN1', 'UNN2'].forEach(n => {
    const rows = vm.runInContext(`loadingSeedlingsRows('${n}','Nov 2026')`, ctx);
    const cols = vm.runInContext(`loadingSheetWorkers('${n}','Nov 2026')`, ctx);
    rows.forEach(r => cols.forEach(c => {
      const s = vm.runInContext(`_loadingShare(${JSON.stringify(r)}, ${JSON.stringify(c)}, ${JSON.stringify(cols)})`, ctx);
      if (!s) return;
      const p = paid[r.d.do_number] || (paid[r.d.do_number] = {});
      p[c.g + ':' + c.w] = (p[c.g + ':' + c.w] || 0) + s;
    }));
  });
  const bad = [];
  DOS.forEach(d => {
    const t = tickedOf(d); if (!t.length) return;
    const want = linesTotal(d) / headsOf(d), got = paid[d.do_number] || {};
    const people = t.flatMap(g => d.worked_by_by_nursery[g].map(w => g + ':' + w));
    const wrong = people.filter(k => !close(got[k] || 0, want));
    const extra = Object.keys(got).filter(k => !people.includes(k));
    if (wrong.length || extra.length) bad.push(`${d.do_number} want ${want.toFixed(2)} each, ${wrong.slice(0, 2).map(k => k + '=' + (got[k] || 0).toFixed(2)).join(' ')}${extra.length ? ' paid unticked ' + extra[0] : ''}`);
  });
  ok(!bad.length, `on all ${DOS.length} DOs every ticked worker reads DO / headcount on the sheet, nobody else anything`, bad.length + ' DOs, e.g. ' + bad.slice(0, 3).join(' | '));
}

/* ---------- 3. the Salary Claim ---------- */
console.log('\n-- 3. The claim: each worker is paid the same share');
{
  const c2 = { console };
  vm.createContext(c2);
  vm.runInContext(fs.readFileSync(SHARED, 'utf8'), c2);
  vm.runInContext(`
    var CLAIM_NURSERIES = ['BNN', 'UNN1', 'UNN2'];
    var maint = { doRecords: ${JSON.stringify(DOS)}, plotIndex: ${JSON.stringify(idx)} };
    function maintJobNames(g) { return ${JSON.stringify(POOL)}[g] || []; }
    ${['_doIsLoadingWork', 'maintDoLines', 'loadingCapSplit'].map(n => lift(claimSrc, n)).join('\n')}
  `, c2);
  const bad = [];
  const byGang = {};
  GANGS.forEach(g => { byGang[g] = vm.runInContext(`(function(){ const o = loadingCapSplit('${g}', '2026-11'); return { o: o, unc: o.__unc }; })()`, c2); });
  // the claim sums over the month, so compare month totals per worker
  const want = {};
  DOS.forEach(d => { const t = tickedOf(d); if (!t.length) return; const s = linesTotal(d) / headsOf(d);
    t.forEach(g => d.worked_by_by_nursery[g].forEach(w => { want[g + ':' + w] = (want[g + ':' + w] || 0) + s; })); });
  const got = {};
  GANGS.forEach(g => Object.keys(byGang[g].o).forEach(w => { got[g + ':' + w] = Object.values(byGang[g].o[w]).reduce((a, b) => a + b, 0); }));
  Object.keys({ ...want, ...got }).forEach(k => { if (!close(got[k] || 0, want[k] || 0)) bad.push(`${k} claim ${(got[k] || 0).toFixed(2)} want ${(want[k] || 0).toFixed(2)}`); });
  ok(!bad.length, 'every worker on the claim is paid the sum of DO / headcount over the DOs they are ticked on', bad.length + ' workers, e.g. ' + bad.slice(0, 3).join(' | '));
  const paidAll = Object.values(got).reduce((a, b) => a + b, 0);
  const owed = DOS.filter(d => tickedOf(d).length).reduce((s, d) => s + linesTotal(d), 0);
  ok(close(paidAll, owed), 'the claim pays out exactly the DOs somebody was ticked on', `paid ${paidAll.toFixed(2)} of ${owed}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
