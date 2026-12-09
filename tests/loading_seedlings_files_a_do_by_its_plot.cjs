/* "I still see DO with location UNN1 & UNN2 in BNN tab ... BNN = BNN DO
   only." A Loading Seedlings tab lists the DOs whose PLOTS are in that
   nursery. A DO another gang loaded stays on the plot's tab, with that
   gang's workers as extra columns, and their share is doLoaderQty's -- the
   claim's own rule -- so nobody's pay moves. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'nursery_ops/plot_maintenance_script.js'), 'utf8');
let pass = 0, fail = 0;
const is = (got, want, name) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok ? '' : `  — got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`));
};
function lift(name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return `function ${name}(){ throw new Error('${name} is missing'); }`;
  let j = src.indexOf(')', i); j = src.indexOf('{', j);
  let depth = 0, k = j;
  for (; k < src.length; k++) { if (src[k] === '{') depth++; else if (src[k] === '}' && --depth === 0) break; }
  return src.slice(i, k + 1);
}
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared/shared_maint_plots.js'), 'utf8'), ctx);
vm.runInContext(`
  var NURSERY_PLOTS = { PN: [], BNN: ['B7'], UNN1: ['U9'], UNN2: ['N19', 'N17'] };
  var NURSERY_NAMES = { BNN: 'BNN', UNN1: 'UNN 1', UNN2: 'UNN 2' };
  var _doPlotIndex = null;
  var _doRecordsCache = {};
  function _doPayrollKey(n, m) { return n + '|' + m; }
  function capFmt(v) { return (Math.round(v * 100) / 100).toFixed(2); }
  function _wkKey(w) { return String(w).toUpperCase(); }
  function jobWorkers(n) { return { BNN: ['Yuyak', 'Ali'], UNN2: ['Anton', 'Budi'], UNN1: ['Repi'] }[n] || []; }
  function dropEmptyLeavers(list) { return list; }
  function esc(v) { return String(v); }
  var LS_GANG_ORDER = ['PN', 'BNN', 'UNN1', 'UNN2'], LS_SHUT_KEY = 'x', LS_LOADING_GANGS = ['BNN', 'UNN1', 'UNN2'];
  ${['_doIsLoadingWork', '_doLines', '_doPlotNurseries', '_loadingRowOrder', 'loadingSeedlingsRows',
     '_loadingShare', '_loadingShareText', 'loadingSheetWorkers', '_loadingColHead', '_loadingColHtml', '_loadingShut', '_loadingGroups'].map(lift).join('\n')}
`, ctx);
const DOS = [
  { id: 1, do_number: 'DO-B7', delivery_date: '2026-11-02', total_qty: 100, plot_1: 'B7', worked_by_by_nursery: { BNN: ['Yuyak', 'Ali'] } },
  { id: 2, do_number: 'DO-EA032901', delivery_date: '2026-11-17', total_qty: 50, plot_1: 'N19', worked_by_by_nursery: { BNN: ['Yuyak', 'Ali'] } },
  { id: 3, do_number: 'DO-HJBX2401', delivery_date: '2026-11-20', total_qty: 1200, plot_1: 'N17', worked_by_by_nursery: { BNN: ['Yuyak'], UNN2: ['Anton', 'Budi'] } },
  { id: 4, do_number: 'DO-N19', delivery_date: '2026-11-18', total_qty: 100, plot_1: 'N19', worked_by_by_nursery: { UNN2: ['Anton'] } },
];
['BNN', 'UNN1', 'UNN2'].forEach(n => { ctx._doRecordsCache[n + '|Nov 2026'] = DOS; });
const rows = n => vm.runInContext(`loadingSeedlingsRows('${n}','Nov 2026')`, ctx);
const cols = n => vm.runInContext(`loadingSheetWorkers('${n}','Nov 2026')`, ctx);

console.log('\n-- 1. BNN = BNN DO only');
is(rows('BNN').map(r => r.d.do_number), ['DO-B7'], 'the BNN tab lists only the DO off a BNN plot');
is(rows('UNN2').map(r => r.d.do_number).sort(), ['DO-EA032901', 'DO-HJBX2401', 'DO-N19'],
   'the DOs off UNN 2 plots are on the UNN 2 tab, whoever loaded them');

console.log('\n-- 2. The gang that loaded it comes with it');
is(cols('UNN2').map(c => c.g + ':' + c.w), ['UNN2:Anton', 'UNN2:Budi', 'BNN:Yuyak', 'BNN:Ali', 'UNN1:Repi'],
   'every nursery crew is a column on the UNN 2 tab, this nursery first, ticked or not');
is((() => { try { const h = vm.runInContext(`_loadingColHtml({ g: 'BNN', w: 'Yuyak' }, 'UNN2')`, ctx); return /nowrap[^>]*>Yuyak<\/span>$/.test(h); } catch (e) { return e.message; } })(), true,
  'a worker heading is the name alone -- the nursery is the section above it');
is((() => { try { return vm.runInContext(`_loadingGroups(${JSON.stringify([{g:'BNN',w:'Yuyak'},{g:'UNN2',w:'Anton'},{g:'BNN',w:'Ali'},{g:'UNN1',w:'Budi'}])}, 'UNN2').map(x => x.g + ':' + x.cols.map(c => c.w).join('+'))`, ctx); } catch (e) { return e.message; } })(),
   ['UNN2:Anton', 'BNN:Yuyak+Ali', 'UNN1:Budi'], 'one section per nursery, this nursery first, then BNN, UNN 1, UNN 2');
is((() => { try { return vm.runInContext(`_loadingColHead({ g: 'BNN', w: 'Yuyak' }, 'UNN2')`, ctx); } catch (e) { return e.message; } })(), 'Yuyak (BNN)',
   'a visiting worker says which gang');
is(cols('BNN').map(c => c.g + ':' + c.w), ['BNN:Yuyak', 'BNN:Ali', 'UNN1:Repi', 'UNN2:Anton', 'UNN2:Budi'],
   'the BNN tab offers every crew too, BNN first (the office: show all the workers)');

console.log('\n-- 3. The shares are the claim own (doLoaderQty): nobody pay moves');
{
  const r = rows('UNN2'), c = cols('UNN2');
  const share = (dn, g, w) => { try { return vm.runInContext(`_loadingShare(${JSON.stringify(r.find(x => x.d.do_number === dn))}, ${JSON.stringify({ g, w })}, ${JSON.stringify(c)})`, ctx); } catch (e) { return e.message; } };
  is(share('DO-EA032901', 'BNN', 'Yuyak'), 25, 'BNN loaded N19 alone: 50 split between Yuyak and Ali');
  is([share('DO-HJBX2401', 'BNN', 'Yuyak'), share('DO-HJBX2401', 'UNN2', 'Anton')], [400, 400],
     'N17 with both gangs ticked: everybody ticked carried it, 1,200 / 3 a head (DO-HJBX2401)');
  let total; try { total = r.reduce((s, row) => s + c.reduce((a, col) => a + vm.runInContext(`_loadingShare(${JSON.stringify(row)}, ${JSON.stringify(col)}, ${JSON.stringify(c)})`, ctx), 0), 0); } catch (e) { total = e.message; }
  const claim = ['BNN', 'UNN2'].reduce((s, g) => s + DOS.filter(d => d.plot_1[0] === 'N').reduce((a, d) =>
    a + vm.runInContext(`MJMMaintPlots.doLoaderQty(${JSON.stringify(d)}, '${g}', _doLines(${JSON.stringify(d)}))`, ctx), 0), 0);
  is(total, claim, 'every share on the UNN 2 tab adds to what the claim pays for those DOs');
}

console.log('\n-- 4. The three tabs together count every DO once');
is(['BNN', 'UNN1', 'UNN2'].reduce((s, n) => s + rows(n).reduce((a, r) => a + r.qty, 0), 0), 1450,
   'BNN + UNN1 + UNN2 = 1,450, each DO once');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
