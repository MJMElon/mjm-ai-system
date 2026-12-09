// A transplant month can be split: part of its quantity goes to another month. The rest stays.
// Totals never change, the percentages follow the quantity, and putting a part back merges it.
// Run: node tests/transplant_split.cjs
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'shared', 'shared_life_of_plot_build.js'), 'utf8');
const F = new Function('NURSERY_LABEL', 'NURSERY_ORDER', src + '\nreturn { rot: lpRotation };')(null, null);
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' -> ' + JSON.stringify(d) : '')); } };
const bs = () => [{ batch: '263', tByMonth: { '2026-07': 8972 } }, { batch: '269', tByMonth: { '2026-09': 3168 } }, { batch: '271', tByMonth: { '2026-10': 135 } }];
const run = (split) => {
  const b = bs();
  const m = { groups: [{ key: 'BNN', plots: [{ plot: 'B11', batches: b, cycles: [{ batches: b }] }] }] };
  const plan = { trShowSmall: true, trMonths: 10, colMonths: 9, tgtSplit: split ? { B11: split } : {} };
  const rows = F.rot(m, 'BNN', 2027, [], { B11: 12500 }, '2027-12', plan);
  return { mo: ym => rows[0].months.find(x => x.ym === ym) || {}, edit: rows[0].tgtEdit || [] };
};
const total = r => ['2027-01','2027-02','2027-03','2027-04','2027-05','2027-06','2027-07','2027-08','2027-09','2027-10','2027-11','2027-12'].reduce((a, ym) => a + (r.mo(ym).trPlan || 0), 0);
console.log('transplant split');
{
  const r = run(null);
  ok(total(r) === 12275, 'with no split the months add up to the three batches (12,275)', total(r));
}
{
  // Split the Jul 2026 transplant (263, 8,972): 25% goes to Mar 2027, 75% stays on its own target.
  const r = run({ '2026-07': [{ to: '2027-03', pct: 25 }] });
  ok(total(r) === 12275, 'a split keeps every seedling: the months still add up to 12,275', total(r));
  ok(r.mo('2027-03').trPlan === 2243, 'the 25% part (2,243) lands in Mar 2027', r.mo('2027-03').trPlan);
  ok(r.mo('2027-05').trPlan === 6729, 'the other 75% (6,729) stays on its own target, May 2027', r.mo('2027-05').trPlan);
  const parts = r.mo('2027-03').trPieces || [];
  ok(parts.length === 1 && parts[0].part === 0 && parts[0].qty === 2243, 'the part is its own piece, marked as part 0', parts);
  ok(r.mo('2027-05').trPieces.some(p => p.key === '2026-07|263' && p.part == null && p.qty === 6729), 'the remainder keeps its own key');
  ok(r.mo('2027-05').trTarget && r.mo('2027-05').trTarget.pct != null, 'the remainder cell has a percentage');
}
{
  // Two parts: 25% to Mar 2027 and 10% to Sep 2027; 65% stays.
  const r = run({ '2026-07': [{ to: '2027-03', pct: 25 }, { to: '2027-09', pct: 10 }] });
  ok(total(r) === 12275, 'splitting again keeps the total (12,275)', total(r));
  ok(r.mo('2027-09').trPlan === 897, 'the second part (10%, 897) lands in Sep 2027', r.mo('2027-09').trPlan);
  ok(r.mo('2027-05').trPlan === 5832, 'what stays (65%, 5,832) is on May 2027', r.mo('2027-05').trPlan);
}
{
  // A split whose parts add to 100 or more is ignored, so nothing is lost.
  const r = run({ '2026-07': [{ to: '2027-03', pct: 60 }, { to: '2027-09', pct: 50 }] });
  ok(total(r) === 12275 && r.mo('2027-05').trPlan === 8972, 'parts of 100% or more are ignored, the month stays whole', r.mo('2027-05').trPlan);
}
console.log(fail ? '\n' + fail + ' FAILED, ' + pass + ' ok' : '\nall good (' + pass + ' ok)');
process.exit(fail ? 1 : 0);
