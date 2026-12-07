/* The Transplanting PDF shares the plots out over as few pages as they need,
   evenly, and never splits a plot. The office, Nov 2026: "UNN1 U6 U17 一页
   U19 U21 一页, UNN2 N7 N14 N16 一页 ... 空白太大了". And a worker with no
   share in the month has no column on the paper. */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'nursery_ops', 'plot_maintenance_script.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const lift = (sig) => { const i = src.indexOf(sig); return i < 0 ? '' : src.slice(i, src.indexOf('\n}\n', i) + 2); };
let tpBalancedPages = null;
try { tpBalancedPages = new Function(lift('function tpBalancedPages(') + '; return tpBalancedPages;')(); } catch (e) {}
ok(typeof tpBalancedPages === 'function', 'tpBalancedPages is there');
const mk = a => a.flatMap(([p, n]) => Array(n).fill({ plot: p }));
const pages = (rows, cap) => { try { return tpBalancedPages(rows, cap); } catch (e) { return null; } };
const u1 = pages(mk([['U6', 4], ['U17', 4], ['U19', 3], ['U21', 4]]), 13);
ok(u1 && u1.join('') === '000000001111111', 'UNN1: U6 + U17 on page 1, U19 + U21 on page 2 → got ' + (u1 && u1.join('')));
const u2 = pages(mk([['N7', 4], ['N14', 4], ['N16', 4]]), 13);
ok(u2 && u2.join('') === '000000000000', 'UNN2: N7, N14 and N16 on one page → got ' + (u2 && u2.join('')));
ok(pages(mk([['A', 20]]), 13) === null, 'a plot longer than a page falls back rather than splitting by this rule');
const draw = lift('  function drawTransplantingSheet()') || src.slice(src.indexOf('function drawTransplantingSheet()'), src.indexOf('function drawSeedPlantingSheet'));
ok(/tpBalancedPages\(/.test(draw), 'the sheet asks for balanced pages');
ok(/tpPdfColumns\(n, rows\)/.test(draw), 'the paper drops a worker with nothing in the month');
ok(/tpView\) \{\s*(\/\*[\s\S]*?\*\/\s*)?startSection\('landscape'\)/.test(src), 'the Transplanting sheet is always landscape');
/* The SCREEN: an inactive worker with nothing in the month has no column;
   one who worked the month keeps theirs. */
let cols = null;
try {
  const f = new Function('jobWorkers', '_tpRegName', '_registerRows',
    lift('function tpWorkerColumns(') + '; return tpWorkerColumns;')(
    () => ['Haerul', 'Asriawan', 'Murtini', 'Martini'], x => x,
    [{ full_name: 'Asriawan', active: false }, { full_name: 'Murtini', active: false },
     { full_name: 'Martini', active: false }, { full_name: 'Haerul', active: true }]);
  cols = f('UNN1', [{ workers: [{ name: 'Haerul' }, { name: 'Martini' }] }]).wk;
} catch (e) {}
ok(cols && !cols.includes('Asriawan') && !cols.includes('Murtini'), 'inactive with nothing this month has no column → got ' + JSON.stringify(cols));
ok(cols && cols.includes('Martini') && cols.includes('Haerul'), 'inactive who worked the month keeps theirs');
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
