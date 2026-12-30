/* EACH ROW SHOWS THE WALKS OF ITS OWN CHEMICAL.
 *
 * Office, U14 6 Dec 2026, P & D: two rows, Antracol and Cyper, both Round 1.
 * Both rows showed BOTH walks (156 m Antracol, 290 m Cyper) because the field
 * is grouped by (job, plot, round) and the track list took the whole group.
 * Fixed in _rowWalks: where several rows share the round and the row names a
 * chemical with its own group, the row shows that group's walks.
 *
 * Lifts the real _rowWalks out of the page and runs it over the real
 * MJMMaintField.index built from the four records the office has. Exit 0 = pass.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');

const ctx = { console }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared', 'shared_maint_workers.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared', 'shared_maint_field.js'), 'utf8'), ctx);
vm.runInContext(`
  const _chemKey = MJMMaintField.chemKey;
  const _fieldChemKey = MJMMaintField.fieldChemKey;
  const _fieldCredits = MJMMaintField.credits;
  function _fieldTracks(list) {
    return { tracks: list.filter((f) => f.gps_points > 0 || f.gps_distance_m != null)
      .sort((a, b) => (b.id || 0) - (a.id || 0))
      .map((f) => ({ id: f.id, m: f.gps_distance_m, n: f.gps_points, who: (_fieldCredits(f) || [])[0] || '' })) };
  }
`, ctx);

// Lift _rowWalks from the page by brace matching, so the real code is tested.
const src = fs.readFileSync(path.join(ROOT, 'nursery_ops', 'plot_maintenance_script.js'), 'utf8');
const at = src.indexOf('function _rowWalks(');
if (at < 0) { console.log('FAIL _rowWalks is not in the page'); process.exit(1); }
let i = src.indexOf('{', at), depth = 0, end = -1;
for (; i < src.length; i++) {
  if (src[i] === '{') depth++;
  else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
vm.runInContext(src.slice(at, end), ctx);

const JENIS = 'PD';
const fieldRecs = [
  { id: 3982, plot_name: 'U14', work_date: '2026-12-06', work_type: 'pd', jenis: JENIS, chemical: 'Antracol 50gm + Bond 15mL', week_no: null, gps_points: 8, gps_distance_m: '156', reported_by: 'Haerul' },
  { id: 4158, plot_name: 'U14', work_date: '2026-12-06', work_type: 'pd', jenis: JENIS, chemical: 'Cyper 60mL + Bond 15mL', week_no: null, gps_points: 83, gps_distance_m: '290', reported_by: 'Haerul' },
  { id: 3859, plot_name: 'U14', work_date: '2026-12-06', work_type: 'pd', jenis: JENIS, chemical: 'Antracol 50gm + Bond 15mL', week_no: null, gps_points: null, gps_distance_m: null, reported_by: 'Handan' },
  { id: 3900, plot_name: 'U14', work_date: '2026-12-06', work_type: 'pd', jenis: JENIS, chemical: 'Cyper 60mL + Bond 15mL', week_no: null, gps_points: null, gps_distance_m: null, reported_by: 'Handan' },
  // A plot with ONE round row and two walks: the round is not ambiguous.
  { id: 5001, plot_name: 'B9', work_date: '2026-12-06', work_type: 'pd', jenis: JENIS, chemical: 'Monex', week_no: null, gps_points: 5, gps_distance_m: '40', reported_by: 'Akbar' },
  { id: 5002, plot_name: 'B9', work_date: '2026-12-06', work_type: 'pd', jenis: JENIS, chemical: 'Monex', week_no: null, gps_points: 7, gps_distance_m: '60', reported_by: 'Akbar' },
];
const idx = vm.runInContext(`(() => {
  const recs = ${JSON.stringify(fieldRecs)};
  return MJMMaintField.index(recs, MJMMaintField.isoMonthLabel('2026-12-06'), _fieldTracks);
})()`, ctx);

let fails = 0;
function check(name, ok, detail) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  ' + detail));
  if (!ok) fails++;
}
const ids = (list) => (list || []).map((t) => t.id).sort((a, b) => a - b);

// Round group for U14: the whole round, both walks.
const jenisKeyGroup = vm.runInContext(`(() => {
  const k = Object.keys(idx).find((x) => x.indexOf('U14') >= 0 && x !== '__byChem');
  return k ? idx[k] : null;
})()`, Object.assign(ctx, { idx }));
check('control: the round group holds both U14 walks', jenisKeyGroup && ids(jenisKeyGroup.tracks).join() === '3982,4158'.split(',').map(Number).sort((a,b)=>a-b).join(),
  'got ' + JSON.stringify(jenisKeyGroup && ids(jenisKeyGroup.tracks)));

const rowAnt = { jenis: JENIS, plot: 'U14', racun: 'Antracol 50gm + Bond 15mL' };
const rowCyp = { jenis: JENIS, plot: 'U14', racun: 'Cyper 60mL + Bond 15mL' };
const rowNoChem = { jenis: JENIS, plot: 'U14', racun: '' };
const rowB9 = { jenis: JENIS, plot: 'B9', racun: 'Monex' };
const roundG_ = (plot) => vm.runInContext(`idx[Object.keys(idx).find((x) => x.indexOf('${plot}') >= 0 && x !== '__byChem')]`, Object.assign(ctx, { idx }));

const gU14 = roundG_('U14');
const gB9 = roundG_('B9');

const antWalks = vm.runInContext('_rowWalks', ctx)(rowAnt, gU14, idx, true);
check('Antracol row shows only the Antracol walk (156 m, id 3982)', ids(antWalks).join() === '3982', 'got ' + JSON.stringify(ids(antWalks)));
const cypWalks = vm.runInContext('_rowWalks', ctx)(rowCyp, gU14, idx, true);
check('Cyper row shows only the Cyper walk (290 m, id 4158)', ids(cypWalks).join() === '4158', 'got ' + JSON.stringify(ids(cypWalks)));

const noChem = vm.runInContext('_rowWalks', ctx)(rowNoChem, gU14, idx, true);
check('a row with no chemical keeps the whole round (both walks)', ids(noChem).join() === '3982,4158', 'got ' + JSON.stringify(ids(noChem)));

const notAmb = vm.runInContext('_rowWalks', ctx)(rowAnt, gU14, idx, false);
check('a round with one row is not narrowed (both walks)', ids(notAmb).join() === '3982,4158', 'got ' + JSON.stringify(ids(notAmb)));

const b9 = vm.runInContext('_rowWalks', ctx)(rowB9, gB9, idx, false);
check('B9 single chemical keeps both of its walks', ids(b9).join() === '5001,5002', 'got ' + JSON.stringify(ids(b9)));

const unknownChem = vm.runInContext('_rowWalks', ctx)({ jenis: JENIS, plot: 'U14', racun: 'Dithane 80' }, gU14, idx, true);
check('a chemical with no walk of its own keeps the whole round', ids(unknownChem).join() === '3982,4158', 'got ' + JSON.stringify(ids(unknownChem)));

console.log(fails ? `\n${fails} check(s) failed` : '\nall checks passed');
process.exit(fails ? 1 : 0);
