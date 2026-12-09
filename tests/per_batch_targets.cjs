// Each batch has its own transplant and sales target. A batch moved away from its month leaves the
// others where they were; two batches moved into one month show their percentages added together.
// Run: node tests/per_batch_targets.cjs
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'shared', 'shared_life_of_plot_build.js'), 'utf8');
const F = new Function('NURSERY_LABEL', 'NURSERY_ORDER', src + '\nreturn { rot: lpRotation, cy: lpCycleTrPct };')(null, null);
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' -> ' + JSON.stringify(d) : '')); } };

const bs = () => [{ batch: '263', tByMonth: { '2026-07': 8972 } }, { batch: '269', tByMonth: { '2026-09': 3168 } }, { batch: '271', tByMonth: { '2026-10': 135 } }];
const run = (tgtMonth) => {
  const b = bs();
  const m = { groups: [{ key: 'BNN', plots: [{ plot: 'B11', batches: b, cycles: [{ batches: b }] }] }] };
  const plan = { trShowSmall: true, trMonths: 10, colMonths: 9, tgtMonth: tgtMonth ? { B11: tgtMonth } : {} };
  const rows = F.rot(m, 'BNN', 2027, [], { B11: 12500 }, '2027-12', plan);
  return { mo: ym => rows[0].months.find(x => x.ym === ym) || {}, edit: rows[0].tgtEdit || [] };
};

console.log('per-batch targets');
{
  const r = run(null);
  ok(r.mo('2027-05').trPlan === 8972 && r.mo('2027-07').trPlan === 3168 && r.mo('2027-08').trPlan === 135, 'with no moves each batch lands on its own month (May, Jul, Aug 2027)');
  ok(r.edit.length === 3 && r.edit.every(x => x.batches.length === 1), 'one edit row per batch', r.edit.map(x => x.a));
  const pct = r.edit.reduce((a, x) => a + (Number(x.tr) || 0), 0);
  ok(pct === 100, 'the batches of the cycle still add to 100 (transplant)', pct);
}
{
  const r = run({ '2026-09|269': '2027-03' });
  ok(r.mo('2027-03').trPlan === 3168, 'moving batch 269 alone puts its 3,168 in Mar 2027', r.mo('2027-03').trPlan);
  ok(!(r.mo('2027-07').trPlan > 0), 'and Jul 2027 no longer has it', r.mo('2027-07').trPlan);
  ok(r.mo('2027-08').trPlan === 135 && r.mo('2027-05').trPlan === 8972, 'the other batches stay where they were');
  const row = r.edit.find(x => x.a === '2026-09|269');
  ok(row && row.keyed === true && row.cur === '2027-03' && row.auto === '2027-07', 'the moved row remembers where it was automatically', row);
}
{
  const r = run({ '2026-09|269': '2027-07', '2026-10|271': '2027-07' });
  ok(r.mo('2027-07').trPlan === 3303, 'two batches moved into Jul 2027 add up to 3,303', r.mo('2027-07').trPlan);
  ok(r.mo('2027-07').trTarget && r.mo('2027-07').trTarget.pct === 27, 'their percentages add up on the cell (26 + 1 = 27)', r.mo('2027-07').trTarget);
  ok((r.mo('2027-07').trPlanB || []).map(x => x.batch + ':' + x.qty).join() === '269:3168,271:135', 'the hover names both batches', r.mo('2027-07').trPlanB);
}
console.log(fail ? `\n${fail} FAILED (${pass} ok)` : `\nall good (${pass} ok)`);
process.exit(fail ? 1 : 0);
