// Pusingan: the transplant TARGET as the office reads it (Life of Plot Settings).
// "transplant部分sasaran永远是100%，或者25% 75% 50% 30% ... 少过多少%不需要show
// 出来 within多少算100%". Drives the shipped lpTrTargetPct and the grid.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'shared/shared_life_of_plot_build.js'), 'utf8');
const block = src.slice(src.indexOf('// ── BEGIN build'), src.indexOf('// ── END build'));
let pass = 0, fail = 0;
// The hover of a month: the cell for that month (act or tgt) of a one-plot grid.
const cellOf = (g, ym, kind) => (g.split('<div class="lp-rot-cc ' + (kind || 'act')).slice(1)[+ym.slice(5, 7) - 1] || '').split('</div>')[0];

const ok = (c, name, got) => { if (c) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + '  -> got ' + JSON.stringify(got)); } };
let F = {};
try {
  F = new Function('NURSERY_LABEL', 'NURSERY_ORDER', block + '\nreturn { t: typeof lpTrTargetPct === "function" ? lpTrTargetPct : null, grid: lpRotationGridHtml, mc: typeof lpMaxCaps === "function" ? lpMaxCaps : null, cy: typeof lpCycleTrPct === "function" ? lpCycleTrPct : null, rot: typeof lpRotation === "function" ? lpRotation : null, hist: typeof buildPlotHistory === "function" ? buildPlotHistory : null };')({}, []);
} catch (e) { console.log('  FAIL the builder evaluates -> ' + e.message); }
const t = F.t || (() => ({ show: true, pct: null }));
ok(!!F.t, 'lpTrTargetPct is shipped', !!F.t);

const S = { trHideUnder: 10, trCycleWithin: 10, trStep: 5 };
const cap = 1000;
ok(t(950, cap, S).pct === 100 && t(950, cap, S).show, '95% within 10 of 100 reads as 100%', t(950, cap, S));
ok(t(50, cap, S).show === false, '5% (a replanting) is under the floor and not shown', t(50, cap, S));
ok(t(480, cap, S).pct === 50, '48% rounds to 50% (every 5%)', t(480, cap, S));
ok(t(320, cap, S).pct === 30 && t(330, cap, S).pct === 35, '32% reads 30% and 33% reads 35%', [t(320, cap, S), t(330, cap, S)]);
ok(t(280, cap, S).pct === 30, '28% rounds to 30%', t(280, cap, S));
ok(t(740, cap, S).pct === 75, '74% rounds to 75%', t(740, cap, S));
ok(t(1020, cap, S).pct === 100, '102% reads as 100%', t(1020, cap, S));
const off = { trHideUnder: 0, trCycleWithin: 0, trStep: 0 };
ok(t(950, cap, off).pct === 95 && t(50, cap, off).pct === 5 && t(50, cap, off).show, 'nothing set: the plain % as before', [t(950, cap, off), t(50, cap, off)]);
ok(t(950, 0, S).show && t(950, 0, S).pct === null, 'no capacity keyed: shown as the number, no %', t(950, 0, S));
ok(t(0, cap, S).show === false, 'no target: nothing', t(0, cap, S));

// The grid draws the read %, hides the floor case, and the hover keeps the real figure.
if (F.grid) {
  const mk = (trPlan, tt) => ({ ym: '2026-05', trPlan, trTarget: tt, colPlan: 0, col: 0, colCum: 0, colMine: 0, tr: 0 });
  const row = { plot: 'B5', cap, months: [mk(950, t(950, cap, S)), mk(50, t(50, cap, S))].concat(Array.from({ length: 10 }, (_, i) => mk(0, t(0, cap, S)))) };
  row.months.forEach((m, i) => { m.ym = '2026-' + String(i + 1).padStart(2, '0'); });
  const h = F.grid([row], { year: 2026, todayYM: '2026-12', set: {}, hover: true });
  ok(/>100%</.test(h), 'the grid shows 100% for the 95% target', h.match(/>\d+%</g));
  ok(!/>5%</.test(h), 'the grid does not show the 5% target', h.match(/>\d+%</g));
  ok(/title="Transplant target: 950"/.test(h), 'the transplant target hover is the total alone: "Transplant target: 950"', h.match(/title="Transplant target[^"]*"/g));
}
// Maximum capacity (Pusingan only): the most one cycle took, unless keyed; else Work Maintenance.
{
  const mc = F.mc || (() => ({}));
  ok(!!F.mc, 'lpMaxCaps is shipped', !!F.mc);
  const model = { groups: [{ key: 'BNN', plots: [
    { plot: 'B1', cycles: [{ tAdj: 9000 }, { tAdj: 11200 }, { tAdj: 10400 }] },
    { plot: 'B2', cycles: [{ tAdj: 7000 }] },
    { plot: 'B3', cycles: [] } ] }] };
  const caps = mc(model, 'BNN', { B2: 8000 }, { B1: 6000, B2: 6500, B3: 5000 });
  ok(caps.B1 === 11200, 'automatic: the most one cycle took (11,200), not Work Maintenance 6,000', caps.B1);
  ok(caps.B2 === 8000, 'a figure keyed on Settings wins (8,000)', caps.B2);
  ok(caps.B3 === 5000, 'a plot with no cycle keeps the Work Maintenance capacity', caps.B3);
}
// "如果未来（after my last update) max capacity 有超过就继续auto replace": a cycle
// that took seedlings after the day the figure was keyed and came to more replaces
// it; a bigger cycle from before that day does not.
{
  const mc = F.mc || (() => ({}));
  const cyc = (tAdj, ...days) => ({ tAdj, batches: days.map(d => ({ tDate: d })) });
  const model = { groups: [{ key: 'BNN', plots: [
    { plot: 'B1', cycles: [cyc(13000, '2026-03-01'), cyc(9000, '2026-08-01')] },
    { plot: 'B2', cycles: [cyc(9000, '2026-03-01'), cyc(12500, '2026-11-20', '2026-12-10')] },
    { plot: 'B3', cycles: [cyc(9000, '2026-03-01'), cyc(11000, '2026-11-20')] },
    { plot: 'B4', cycles: [cyc(14000, '2026-12-20')] } ] }] };
  const keyed = { B1: 12000, B2: 12000, B3: 12000, B4: 12000 };
  const at = { B1: '2026-10-01', B2: '2026-10-01', B3: '2026-10-01' };
  const caps = mc(model, 'BNN', keyed, {}, at);
  ok(caps.B1 === 12000, 'a bigger cycle from BEFORE the keyed day does not replace it (13,000 stays 12,000)', caps.B1);
  ok(caps.B2 === 12500, 'a cycle AFTER the keyed day that comes to more replaces it (12,500)', caps.B2);
  ok(caps.B3 === 12000, 'a cycle after it that comes to less does not (11,000 stays 12,000)', caps.B3);
  ok(caps.B4 === 12000, 'a figure keyed with no day is overtaken by nothing', caps.B4);
}
// "同一个cycle里的transplant加起来要等于100": a cycle is shares of its own total,
// rounded to add to 100, whatever the maximum capacity (the office, over B2 225).
{
  const cy = F.cy || (() => ({ pct: {}, own: {} }));
  ok(!!F.cy, 'lpCycleTrPct is shipped', !!F.cy);
  const b = (m) => ({ tByMonth: m });
  const p = { cycles: [
    { batches: [b({ '2026-01': 1734 }), b({ '2026-06': 599 })] },                 // 2,333 vs 2,352: 0.8% off
    { batches: [b({ '2027-01': 1176 })] } ] };                                   // half the plot: 50% off
  const r = cy(p, 2352, { trCycleWithin: 5 });
  ok(r.pct['2026-01'] + r.pct['2026-06'] === 100 && r.own['2026-01'], 'a cycle near the capacity adds up to exactly 100', r.pct);
  ok(r.pct['2026-01'] === 74 && r.pct['2026-06'] === 26, 'each month is its share of the cycle own total (1,734 of 2,333 is 74%)', r.pct);
  ok(r.pct['2027-01'] === 100 && r.col['2027-01'] === 90, 'a cycle of one batch is 100% (sales 90%) however far off the capacity it is (the office, over B2 225)', [r.pct['2027-01'], r.col['2027-01']]);
  const r0 = cy(p, 2352, { trCycleWithin: 0 });
  ok(r0.pct['2026-01'] === 74 && r0.own['2026-01'], 'trCycleWithin no longer moves it: still the share of the cycle', r0.pct);
  // "这个1%等同于没有": B11, 8,972 + 3,168 + 135 = 12,275 against 12,000.
  const b11 = { cycles: [{ batches: [b({ '2026-07': 8972 }), b({ '2026-09': 3168 }), b({ '2026-10': 135 })] }] };
  const h = cy(b11, 12000, { trCycleWithin: 5, trHideUnder: 8, trMergeUnder: 0 });
  ok(h.hid['2026-10'] && h.pct['2026-07'] + h.pct['2026-09'] + h.pct['2026-10'] === 100, 'a 1% month under the floor is not shown, but it is still in the 100', h);
  ok(h.pct['2026-07'] === 73 && h.pct['2026-09'] === 26, 'B11 reads 73% and 26%: the others keep their own share', h.pct);
  ok(t(80, 12000, { trHideUnder: 8 }, 1.1).show === false && t(80, 12000, { trHideUnder: 8, trShowSmall: true }, 1.1).show === true,
    'the Settings switch decides whether a month under the floor is shown', [t(80, 12000, { trHideUnder: 8 }, 1.1), t(80, 12000, { trHideUnder: 8, trShowSmall: true }, 1.1)]);
  ok(t(1734, 2352, {}, 74).pct === 74, 'the target reads the cycle share it is handed', t(1734, 2352, {}, 74));
}
// "jualan 的 target 一个cycle 加起来也是要90%": the sales target split the same way.
{
  const cy = F.cy || (() => ({ col: {} }));
  const b = (m) => ({ tByMonth: m });
  const b11 = { cycles: [{ batches: [b({ '2026-07': 8972 }), b({ '2026-09': 3168 }), b({ '2026-10': 135 })] }] };
  const h = cy(b11, 12000, { trCycleWithin: 5, trHideUnder: 8, colPct: 90, trMergeUnder: 0 }), c = h.col || {};
  ok(c['2026-07'] + c['2026-09'] + c['2026-10'] === 90, 'B11 sales targets add up to exactly 90 over its cycle', c);
  ok(c['2026-07'] === 66 && c['2026-09'] === 23, 'B11 reads 66% and 23% (the small month keeps its 1)', c);
  const p = { cycles: [{ batches: [b({ '2026-01': 1734 }), b({ '2026-06': 599 })] }] };
  const r = cy(p, 2352, { trCycleWithin: 5 }), rc = r.col || {};
  ok(rc['2026-01'] + rc['2026-06'] === 90, 'with no colPct set the cycle adds up to the default 90', rc);
  const r2 = cy(p, 2352, { trCycleWithin: 5, colPct: 85 }), rc2 = r2.col || {};
  ok(rc2['2026-01'] + rc2['2026-06'] === 85, 'it follows the Settings collection %', rc2);
}
// "进档后保证100% … 反正不管怎样就是要等于100": rounding to a step, and showing
// the small months, both keep a cycle at exactly 100.
{
  const cy = F.cy || (() => ({ tgt: {}, pct: {} }));
  const b = (m) => ({ tByMonth: m });
  const sum = o => Object.values(o || {}).reduce((a, x) => a + x, 0);
  const three = { cycles: [{ batches: [b({ '2026-01': 3300 }), b({ '2026-02': 3300 }), b({ '2026-03': 3400 })] }] };
  const r = cy(three, 10000, { trCycleWithin: 5, trStep: 5 });
  ok(sum(r.tgt) === 100, '33 + 33 + 34 rounded to every 5% still adds up to 100', r.tgt);
  ok(Object.values(r.tgt || {}).filter(x => x % 5 === 0).length >= 2, 'the months read in steps of 5', r.tgt);
  const r0 = cy(three, 10000, { trCycleWithin: 5 });
  ok(sum(r0.tgt) === 100, 'with no step the target is the split, adding to 100', r0.tgt);
  const b11 = { cycles: [{ batches: [b({ '2026-07': 8972 }), b({ '2026-09': 3168 }), b({ '2026-10': 135 })] }] };
  const on = cy(b11, 12000, { trCycleWithin: 5, trHideUnder: 8, trShowSmall: true, trMergeUnder: 0 });
  ok(sum(on.tgt) === 100 && on.tgt['2026-10'] >= 1 && !on.hid['2026-10'], 'Show small months On: the small month is in the 100', on.tgt);
  ok(on.pct['2026-07'] + on.pct['2026-09'] + on.pct['2026-10'] === 100, 'and the actual adds up to 100 with it', on.pct);
  const off = cy(b11, 12000, { trCycleWithin: 5, trHideUnder: 8, trMergeUnder: 0 });
  ok(sum(off.tgt) === 100 && off.hid['2026-10'] && off.tgt['2026-07'] === 73, 'Off: the small month is not shown, but the others keep their own share', off);
  ok(t(1000, 10000, { trStep: 5 }, 33, 35).pct === 35, 'a target handed in by the cycle is the one shown', t(1000, 10000, { trStep: 5 }, 33, 35));
}
// "这个月算到98% 你就round up 到 100% 但如果下个月是2% 你就把上个月恢复98%".
{
  const cy = F.cy || (() => ({ tgt: {} }));
  const b = (m) => ({ tByMonth: m });
  const one = cy({ cycles: [{ batches: [b({ '2026-01': 9800 })] }] }, 10000, { trCycleWithin: 5 }).tgt || {};
  ok(one['2026-01'] === 100, '98% alone reads 100%', one);
  // (with the fold OFF: the 2% one month on is folded back into 100 by the merge rule)
  const two = cy({ cycles: [{ batches: [b({ '2026-01': 9800 }), b({ '2026-02': 200 })] }] }, 10000, { trCycleWithin: 5, trMergeUnder: 0 }).tgt || {};
  const folded = cy({ cycles: [{ batches: [b({ '2026-01': 9800 }), b({ '2026-02': 200 })] }] }, 10000, { trCycleWithin: 5 }).tgt || {};
  ok(folded['2026-01'] === 100 && folded['2026-02'] == null, 'with the fold on (the default), the 2% joins the 98% as one 100% target', folded);
  ok(two['2026-01'] === 98 && two['2026-02'] === 2, 'a 2% month after it puts it back to 98% + 2%', two);
  const hid = cy({ cycles: [{ batches: [b({ '2026-01': 9800 }), b({ '2026-02': 200 })] }] }, 10000, { trCycleWithin: 5, trHideUnder: 8, trMergeUnder: 0 });
  ok(hid.tgt['2026-01'] === 98 && hid.hid['2026-02'], 'Show small months off: the 2% is not shown and the first still reads 98%', hid);
}
// Every transplant month is early or late against the same-order transplant of the
// cycle before: Jun 25% against Sep's 26% (1 mo early), Aug 75% against Dec's 74%
// (2 months early, the office: "2months earlier").
if (F.rot) {
  const B = (batch, tDate, m) => ({ batch, tDate, tByMonth: m });
  const c1 = [B('201', '2025-09-05', { '2025-09': 2600 }), B('202', '2025-12-05', { '2025-12': 7400 })];
  const c2 = [B('301', '2026-06-05', { '2026-06': 2500 }), B('302', '2026-08-05', { '2026-08': 7500 })];
  const model = { groups: [{ key: 'BNN', plots: [{ plot: 'B1', batches: c1.concat(c2), cycles: [{ batches: c1 }, { batches: c2 }] }] }] };
  const rows = F.rot(model, 'BNN', 2026, [], { B1: 10000 }, '2026-12', { trCycleWithin: 5, trMonths: 10 });
  const m = ym => (rows[0].months.find(x => x.ym === ym) || {}).trLag;
  ok(m('2026-06') && m('2026-06').lag === -1, 'Jun 25% reads 1 month early', m('2026-06'));
  ok(m('2026-08') && m('2026-08').lag === -2, 'Aug 75% reads 2 months early', m('2026-08'));
} else ok(false, 'lpRotation is shipped');
// OPTION 3 (the office, Dec 2026): sales follow the actual; the NEXT transplant
// target follows the actual when it was early or on time, and stays FIXED when it
// was late, boxed as a grace window up to actual + 10 so it never sits on the sales.
if (F.rot) {
  const B = (batch, tDate, m) => ({ batch, tDate, tByMonth: m });
  const c1 = [B('101', '2025-02-05', { '2025-02': 5000 })];
  const c2 = [B('201', '2026-01-05', { '2026-01': 5000 })];
  const c3 = [B('301', '2026-11-05', { '2026-11': 5000 })];
  const model = { groups: [{ key: 'BNN', plots: [{ plot: 'B1', batches: c1.concat(c2, c3), cycles: [{ batches: c1 }, { batches: c2 }, { batches: c3 }] }] }] };
  const y26 = F.rot(model, 'BNN', 2026, [], { B1: 5000 }, '2026-12', { trMonths: 10, colMonths: 9 });
  const y27 = F.rot(model, 'BNN', 2027, [], { B1: 5000 }, '2026-12', { trMonths: 10, colMonths: 9 });
  const mo = (rows, ym) => rows[0].months.find(x => x.ym === ym) || {};
  ok((mo(y26, '2026-01').trLag || {}).lag === 1, 'Jan 2026 against a Dec 2025 target reads 1 month late', mo(y26, '2026-01').trLag);
  ok(mo(y26, '2026-09').trPlan === 5000 && !(mo(y26, '2026-10').trPlan > 0), 'late: the target is FIXED on Sep 2026 (Dec 2025 + 9, the grace head), not Oct', [mo(y26, '2026-09').trPlan, mo(y26, '2026-10').trPlan]);
  ok(mo(y26, '2026-09').colPlan > 0 && !(mo(y26, '2026-10').colPlan > 0), 'the sales target of the late batch is due on the head, Sep 2026, and not again in Oct', [mo(y26, '2026-09').colPlan, mo(y26, '2026-10').colPlan]);
  ok(mo(y26, '2026-09').trGrace && mo(y26, '2026-10').trGrace && mo(y26, '2026-11').trGrace && mo(y26, '2026-11').trGrace.e === '2026-11' && !mo(y26, '2026-12').trGrace, 'Sep to Nov is the grace window, boxed', [mo(y26, '2026-09').trGrace, mo(y26, '2026-11').trGrace]);
  ok((mo(y26, '2026-11').trLag || {}).lag === 0, 'transplanted in Nov, inside the window, reads on time', mo(y26, '2026-11').trLag);
  ok(mo(y27, '2027-07').trPlan === 5000 && (mo(y27, '2027-09').trGrace || {}).s === '2027-07' && (mo(y27, '2027-09').trGrace || {}).e === '2027-09', 'late again: the target is fixed on Jul 2027 (Oct 2026 + 9) with grace to Sep', [mo(y27, '2027-07').trPlan, mo(y27, '2027-09').trGrace]);
  if (F.grid) {
    const gh = F.grid(y26, { year: '2026', todayYM: '2026-12' });
    const boxes = gh.match(/class="lp-rot-gbox[^"]*" style="grid-area:[^"]*"/g) || [];
    ok(boxes.length === 1 && /span 3(;|")/.test(boxes[0]), 'the grace window is ONE box spanning its three months', boxes);
    ok(/lp-rot-gbox[^>]*>\s*<span class="ln t"/.test(gh), 'the transplant target sits in the box, centred across it', '');
  }
  {
    // A grace window that runs past December names where it ends (the office:
    // "grace period是在下一年 需要标识好到哪一个月"): fixed Dec 2025 + 9 = Sep 2026 head, late Apr + 10 = Feb 2027.
    const g2 = [B('203', '2026-04-05', { '2026-04': 5000 })];
    const gm = { groups: [{ key: 'BNN', plots: [{ plot: 'B2', batches: c1.concat(g2), cycles: [{ batches: c1 }, { batches: g2 }] }] }] };
    const a26 = F.rot(gm, 'BNN', 2026, [], { B2: 5000 }, '2026-12', { trMonths: 10, colMonths: 9 });
    const a27 = F.rot(gm, 'BNN', 2027, [], { B2: 5000 }, '2026-12', { trMonths: 10, colMonths: 9 });
    ok((mo(a26, '2026-12').trGrace || {}).e === '2027-02' && (mo(a26, '2026-12').trGrace || {}).s === '2026-09', 'the window runs Sep 2026 to Feb 2027', mo(a26, '2026-12').trGrace);
    if (F.grid) {
      const h26 = F.grid(a26, { year: '2026', todayYM: '2026-12' }), h27 = F.grid(a27, { year: '2027', todayYM: '2026-12' });
      ok(/class="gto e">→ Feb 2027</.test(h26), 'the 2026 box says it runs to Feb 2027', (h26.match(/lp-rot-gbox[^>]*>.{0,120}/) || [''])[0]);
      ok(/class="gto s">from Sep 2026</.test(h27), 'the 2027 box says it began in Sep 2026', (h27.match(/lp-rot-gbox[^>]*>.{0,120}/) || [''])[0]);
      ok(!/class="gto/.test(F.grid(y26, { year: '2026', todayYM: '2026-12' })), 'a window inside the year carries no tag', '');
    }
  }
  {
    // THE GRACE HEAD IS THE SALES MONTH OF THE FIXED TARGET (the office, Dec 2026, over B2): batch
    // 225 went in Apr 2025, so its next target was fixed on Feb 2026; batches 242 and 247 went in
    // on 8 Mar 2026, a month late. Their sales target is due in Nov 2026 (Feb + 9), and the window
    // runs to Jan 2027 (Mar 2026 + 10). The sales target and the transplant target both sit on Nov.
    const b1 = [B('225', '2025-04-06', { '2025-04': 2970 })], b2 = [B('242', '2026-03-08', { '2026-03': 1837 })];
    const bm = { groups: [{ key: 'BNN', plots: [{ plot: 'B2', batches: b1.concat(b2), cycles: [{ batches: b1 }, { batches: b2 }] }] }] };
    const o = { trMonths: 10, colMonths: 9, colPct: 90 };
    const b26 = F.rot(bm, 'BNN', 2026, [], { B2: 5000 }, '2026-12', o);
    const b27 = F.rot(bm, 'BNN', 2027, [], { B2: 5000 }, '2026-12', o);
    const bmo = (rows, ym) => rows[0].months.find(x => x.ym === ym) || {};
    ok(bmo(b26, '2026-02').trPlan === 0 && bmo(b26, '2026-11').trPlan === 2970, 'the cycle target 2970 that the late batches were waiting on moves from Feb to the Nov head', [bmo(b26, '2026-02').trPlan, bmo(b26, '2026-11').trPlan]);
    ok(bmo(b26, '2026-11').trPlan === 2970 && (bmo(b26, '2026-11').trGrace || {}).s === '2026-11', 'the grace window starts Nov 2026, the transplant target sits there', [bmo(b26, '2026-11').trPlan, bmo(b26, '2026-11').trGrace]);
    ok(bmo(b26, '2026-11').colPlan > 0 && bmo(b26, '2026-12').colPlan === 0, 'the late batch sales target is due in Nov 2026 (Feb + 9), not Dec', [bmo(b26, '2026-11').colPlan, bmo(b26, '2026-12').colPlan]);
    ok((bmo(b26, '2026-12').trGrace || {}).e === '2027-01' && (bmo(b27, '2027-01').trGrace || {}).e === '2027-01' && !bmo(b27, '2027-02').trGrace, 'the window runs to Jan 2027 (Mar 2026 + 10)', [bmo(b26, '2026-12').trGrace, bmo(b27, '2027-01').trGrace]);
    if (F.grid) {
      const gb = F.grid(b26, { year: '2026', todayYM: '2026-12' });
      ok(/class="gto e">→ Jan 2027</.test(gb), 'the box says it runs to Jan 2027', (gb.match(/lp-rot-gbox[^>]*>.{0,120}/) || [''])[0]);
    }
  }
  const e2 = [B('202', '2025-11-05', { '2025-11': 5000 })];
  const em = { groups: [{ key: 'BNN', plots: [{ plot: 'B2', batches: c1.concat(e2), cycles: [{ batches: c1 }, { batches: e2 }] }] }] };
  const ey = F.rot(em, 'BNN', 2026, [], { B2: 5000 }, '2026-12', { trMonths: 10, colMonths: 9 });
  ok(mo(ey, '2026-09').trPlan === 5000 && !mo(ey, '2026-09').trGrace && !(mo(ey, '2026-10').trPlan > 0), 'early: the next target FOLLOWS the actual (Nov 2025 + 10 = Sep), no grace', [mo(ey, '2026-09').trPlan, mo(ey, '2026-10').trPlan]);
} else ok(false, 'lpRotation is shipped');
// "要用batch来看": B11's 228 + 229 (May 2025) are still the round being sold in
// Jul and Aug 2026, fourteen months on, and their sales add up.
if (F.rot) {
  const B = (batch, tDate, m) => ({ batch, tDate, tByMonth: m });
  const c1 = [B('228', '2025-05-22', { '2025-05': 3074 }), B('229', '2025-05-22', { '2025-05': 9047 })];
  const c2 = [B('263', '2026-07-22', { '2026-07': 1646 })];
  const model = { groups: [{ key: 'BNN', plots: [{ plot: 'B11', batches: c1.concat(c2), cycles: [{ batches: c1 }, { batches: c2 }] }] }] };
  const sales = [['2026-05-10', '229', 256], ['2026-07-10', '228', 451], ['2026-07-11', '229', 552], ['2026-08-10', '228', 2242], ['2026-08-11', '229', 4211], ['2026-08-12', '224', 16]]
    .map(([day, batch, qty]) => ({ plot: 'B11', day, batch, qty }));
  const rows = F.rot(model, 'BNN', 2026, sales, { B11: 12121 }, '2026-12', {});
  const mo = ym => rows[0].months.find(x => x.ym === ym) || {};
  ok(mo('2026-05').colCum === 256, 'May reads 256 sold', mo('2026-05').colCum);
  ok(mo('2026-07').colCum === 1259, 'Jul reads 1,259: the same batches, fourteen months on', mo('2026-07').colCum);
  ok(mo('2026-08').colCum === 7712 && mo('2026-08').colPct === 63, 'Aug reads 7,712 (63%)', [mo('2026-08').colCum, mo('2026-08').colPct]);
  ok(mo('2026-08').colOlder === 16, 'a batch the plot never held is counted apart', mo('2026-08').colOlder);
  // The hover, the office: "batch xx: sold / to sell", then the balance.
  const bb = mo('2026-08').colBatches || [];
  ok(bb.map(b => b.batch + ':' + b.sold + '/' + b.total).join() === '228:2693/3074,229:5019/9047', 'Aug lists 228 and 229, sold over what went in', bb);
  if (F.grid) {
    const h = F.grid(rows, { year: 2026, todayYM: '2026-12', set: {}, hover: true });
    ok(/Batch 228: 2,693 \/ 3,074&#10;Batch 229: 5,019 \/ 9,047&#10;Balance: 4,409 \(sales on going\)/.test(h), 'the hover reads one line a batch and the balance', cellOf(h, '2026-08'));
  }
  // Once every batch of the round is 3rd culled the balance is the culling.
  model.groups[0].plots[0].batches.forEach(b => { if (b.batch === '228') Object.assign(b, { c3Has: true, c3Qty: 178, tAdj: 3074, c3Date: '2026-06-12' }); if (b.batch === '229') Object.assign(b, { c3Has: true, c3Qty: 2884, tAdj: 9047, c3Date: '2026-06-12' }); });
  const rows2 = F.rot(model, 'BNN', 2026, sales, { B11: 12121 }, '2026-12', {});
  const h2 = F.grid ? F.grid(rows2, { year: 2026, todayYM: '2026-12', set: {}, hover: true }) : '';
  ok(/Balance: 3,062 \(culled 25.26%\), 7,712 \(sold 63.63%\)/.test(h2), 'culled, off Plots & cycles: "Balance: 3,062 (culled 25.26%), 7,712 (sold 63.63%)", a share of what went in', cellOf(h2, '2026-08'));
  // B1, the office card: 234 culled 1 Jun, 237 and 241 on 2 Aug 2026 -- July is
  // still selling, and from August the rate is the card own 171 / 2,352 = 7.27%.
  {
    const B = (batch, tDate, m, c3Qty, c3Date) => ({ batch, tDate, tByMonth: m, c3Has: true, c3Qty, c3Date, tAdj: Object.values(m)[0] });
    const bs = [B('234', '2025-09-19', { '2025-09': 137 }, 8, '2026-06-01'), B('237', '2025-09-19', { '2025-09': 1182 }, 90, '2026-08-02'), B('241', '2025-12-08', { '2025-12': 1033 }, 73, '2026-08-02')];
    const m1 = { groups: [{ key: 'BNN', plots: [{ plot: 'B1', batches: bs, cycles: [{ batches: bs }] }] }] };
    const sa = [['2026-07-05', '237', 653], ['2026-07-06', '241', 827], ['2026-08-05', '237', 300]].map(([day, batch, qty]) => ({ plot: 'B1', day, batch, qty }));
    const g = F.grid(F.rot(m1, 'BNN', 2026, sa, { B1: 2352 }, '2026-12', {}), { year: 2026, todayYM: '2026-12', set: {}, hover: true });
    const tip = ym => cellOf(g, ym);
    ok(/sales on going/.test(tip('2026-07')) && !/culled/.test(tip('2026-07')), 'July: not every batch culled yet, so sales on going', tip('2026-07'));
    bs[0].xferByMonth = { '2026-05': 26 }; bs[1].xferByMonth = { '2026-05': 103 }; bs[2].xferByMonth = { '2026-10': 133 };  // keyed after the culling: still counts in August, the culled month
    const sa2 = sa.concat([['2026-08-06', '234', 103], ['2026-08-07', '237', 36]].map(([day, batch, qty]) => ({ plot: 'B1', day, batch, qty })));
    const g2 = F.grid(F.rot(m1, 'BNN', 2026, sa2, { B1: 2352 }, '2026-12', {}), { year: 2026, todayYM: '2026-12', set: {}, hover: true });
    const tip2 = cellOf(g2, '2026-08');
    ok(/Balance: 171 \(culled 7\.27%\), 1,919 \(sold 81\.59%\), 262 \(transferred 11\.14%\)/.test(tip2), 'August: culled 7.27% + sold 81.59% + transferred 11.14% = 100', tip2);
  }
  // The transfer is filed under the -R plot it went to and read off the remark onto B1.
  if (F.hist) {
    const T = (batch, q, day) => ({ plot_name: 'B1', batch_name: batch, transaction_type: 'Transplanted', quantity_change: q, transaction_date: day, remark: 'Date: ' + day });
    const rows = [T('241', 1033, '2025-12-08'), { plot_name: 'B1-R', batch_name: '241', transaction_type: 'Cull3_Transfer', quantity_change: 133, transaction_date: '2026-07-26', remark: '3rd Culling transfer. From: [B1|main] To: [B1-R] Qty: 133. Date: 2026-07-26.' }];
    const H = new Function('NURSERY_LABEL', 'NURSERY_ORDER', block + '\nreturn buildPlotHistory;')({ BNN: 'BNN' }, ['BNN']);
    const h = H([{ plot_name: 'B1', nursery_name: 'BNN' }], rows);
    const b = ((h.groups.find(g => g.key === 'BNN') || {}).plots || []).find(p => p.plot === 'B1');
    const bt = b && b.batches.find(x => x.batch === '241');
    ok(bt && bt.xferByMonth && bt.xferByMonth['2026-07'] === 133, 'the 133 to B1-R lands on B1 batch 241, July 2026', bt && bt.xferByMonth);
    ok(b && b.batches.length === 1, 'a transfer makes no batch of its own', b && b.batches.map(x => x.batch));
  }
}

  // Target hover: one line a batch with its quantity.
  {
    const B = (batch, tDate, m) => ({ batch, tDate, tByMonth: m });
    const bs = [B('225', '2025-04-10', { '2025-04': 2970 })];
    const m2 = { groups: [{ key: 'BNN', plots: [{ plot: 'B2', batches: bs, cycles: [{ batches: bs }] }] }] };
    const g = F.grid(F.rot(m2, 'BNN', 2026, [], { B2: 3164 }, '2026-12', { colMonths: 9, colPct: 90 }), { year: 2026, todayYM: '2026-12', set: {}, hover: true });
    const t1 = cellOf(g, '2026-01', 'tgt');
    ok(/title="Sales target \d+%:&#10;Batch 225: 2,673"/.test(t1), 'the target hover reads "Sales target %:" then "Batch 225: 2,673", no plot and month line', t1);
  }
// "可以": a sale keyed after its batch was 3rd culled counts in the culled month
// (B2 225: CAL-BNN DOs of Aug 2026, culled 11 Feb 2026).
if (F.rot) {
  const bs = [{ batch: '225', tDate: '2025-04-06', tByMonth: { '2025-04': 2970 }, tAdj: 2970, c3Has: true, c3Qty: 340, c3Date: '2026-02-11' }];
  const m = { groups: [{ key: 'BNN', plots: [{ plot: 'B2', batches: bs, cycles: [{ batches: bs }] }] }] };
  const sa = [['2026-08-12', 2328], ['2026-08-13', 250]].map(([day, qty]) => ({ plot: 'B2', day, batch: '225', qty }));
  const r = F.rot(m, 'BNN', 2026, sa, { B2: 3164 }, '2026-12', {});
  const mo = ym => r[0].months.find(x => x.ym === ym) || {};
  ok(mo('2026-02').col === 2578 && mo('2026-02').colCum === 2578, 'the 2,578 keyed in August counts in February, the culled month', [mo('2026-02').col, mo('2026-02').colCum]);
  ok(!mo('2026-08').col, 'August carries none of it', mo('2026-08').col);
}
// "transplant另外": the sales line and the transplant line each carry their own hover.
if (F.rot) {
  const bs = [{ batch: '226', tDate: '2025-06-10', tByMonth: { '2025-06': 560 } }, { batch: '231', tDate: '2026-04-10', tByMonth: { '2026-04': 6018 } }];
  const m = { groups: [{ key: 'BNN', plots: [{ plot: 'B5', batches: bs, cycles: [{ batches: [bs[0]] }, { batches: [bs[1]] }] }] }] };
  const g = F.grid(F.rot(m, 'BNN', 2026, [{ plot: 'B5', day: '2026-04-02', batch: '226', qty: 411 }], { B5: 6788 }, '2026-12', {}), { year: 2026, todayYM: '2026-12', set: {}, hover: true });
  const c = cellOf(g, '2026-04');
  const sT = (c.match(/class="ln s[^"]*" title="([^"]*)"/) || [])[1] || '', tT = (c.match(/class="ln t[^"]*" title="([^"]*)"/) || [])[1] || '';
  ok(/Batch 226/.test(sT) && !/Transplanted/.test(sT), 'the sales line hover is the sales only', sT);
  ok(tT === 'Transplanted:&#10;Batch 231: 6,018', 'the transplant line hover is "Transplanted:" then one line a batch', tT);
  ok(!/B5 · 2026-04/.test(c), 'no plot and month line', c);
}
// "如果他们距离在4个月以内 / 如果被分开的数量少于6% 他们在下一次的transplanting
// target要被合在一起": B11, 8,972 Jul, 3,168 Sep, 135 Oct 2026.
if (F.rot && F.cy) {
  const bs = [{ batch: '263', tByMonth: { '2026-07': 8972 } }, { batch: '269', tByMonth: { '2026-09': 3168 } }, { batch: '271', tByMonth: { '2026-10': 135 } }];
  const m = { groups: [{ key: 'BNN', plots: [{ plot: 'B11', batches: bs, cycles: [{ batches: bs }] }] }] };
  const r = F.cy(m.groups[0].plots[0], 12500, { trShowSmall: true });
  ok(r.into && r.into['2026-10'] === '2026-09', 'the 1% October is folded into September (1 month apart, under 6%)', r.into);
  ok(r.tgt['2026-09'] === 27 && r.tgt['2026-10'] == null && r.tgt['2026-07'] === 73, 'targets read 73% and 27%, still 100 over the cycle', r.tgt);
  const rows = F.rot(m, 'BNN', 2027, [], { B11: 12500 }, '2027-12', { trShowSmall: true, trMonths: 10 });
  const mo = ym => rows[0].months.find(x => x.ym === ym) || {};
  ok(mo('2027-07').trPlan === 3303 && mo('2027-07').trTarget.pct === 27, 'Jul 2027 transplant target carries both: 3,303 at 27%', [mo('2027-07').trPlan, mo('2027-07').trTarget]);
  ok(!(mo('2027-08').trPlan > 0), 'Aug 2027 has no transplant target of its own', mo('2027-08').trPlan);
  ok((mo('2027-07').trPlanB || []).map(x => x.batch + ':' + x.qty).join() === '269:3168,271:135', 'its hover names both batches', mo('2027-07').trPlanB);
  ok(r.intoS && r.intoS['2026-10'] === '2026-09' && r.col['2026-09'] === 24 && r.col['2026-10'] == null && r.col['2026-07'] + r.col['2026-09'] === 90, 'the sales target folds too (neighbouring months): 66% + 24% = 90', [r.intoS, r.col]);
  const rs = F.rot(m, 'BNN', 2027, [], { B11: 12500 }, '2027-12', { trShowSmall: true, colMonths: 9 });
  const ms = ym => rs[0].months.find(x => x.ym === ym) || {};
  ok(ms('2027-06').colPlan === Math.round(3303 * 0.9) && ms('2027-06').colTarget.pct === 24, 'Jun 2027 sales target carries both batches at 24%', [ms('2027-06').colPlan, ms('2027-06').colTarget]);
  ok(!(ms('2027-07').colPlan > 0), 'Jul 2027 has no sales target of its own', ms('2027-07').colPlan);
  const two = { cycles: [{ batches: [{ tByMonth: { '2026-07': 9000 } }, { tByMonth: { '2026-09': 200 } }] }] };
  const r2 = F.cy(two, 9200, {});
  ok(r2.into['2026-09'] === '2026-07' && !r2.intoS['2026-09'], 'two months apart: the transplant target folds, the sales target does NOT (not neighbours)', [r2.into, r2.intoS]);
  const far = { cycles: [{ batches: [{ tByMonth: { '2026-01': 5000 } }, { tByMonth: { '2026-07': 200 } }] }] };
  ok(!Object.keys(F.cy(far, 5200, {}).into || {}).length, 'six months apart is NOT folded', F.cy(far, 5200, {}).into);
  const big = { cycles: [{ batches: [{ tByMonth: { '2026-01': 5000 } }, { tByMonth: { '2026-02': 1000 } }] }] };
  ok(!Object.keys(F.cy(big, 6000, {}).into || {}).length, 'a month of 6% or more is NOT folded', F.cy(big, 6000, {}).into);
}
// "actual transplant 92%以上都算满 都show 100%".
if (F.rot) {
  const one = (q, cap) => { const bs = [{ batch: '1', tByMonth: { '2026-03': q } }];
    const m = { groups: [{ key: 'BNN', plots: [{ plot: 'B9', batches: bs, cycles: [{ batches: bs }] }] }] };
    return (F.rot(m, 'BNN', 2026, [], { B9: cap }, '2026-12', {})[0].months.find(x => x.ym === '2026-03') || {}).trPct; };
  ok(one(9200, 10000) === 100, 'actual 92% reads 100%', one(9200, 10000));
  ok(one(9600, 10000) === 100, 'actual 96% reads 100%', one(9600, 10000));
  ok(one(9100, 10000) === 91, 'actual 91% stays 91%', one(9100, 10000));
}
// "一个要等于59和41 (除9x10)": a cycle sold in two parts (targets 53% and 37%, two
// rounds seven months apart) has each part's cull + sales + transfer add up to 59 and 41.
if (F.rot && F.grid) {
  const B = (batch, m, c3Qty, cd) => ({ batch, tDate: Object.keys(m)[0] + '-05', tByMonth: m, c3Has: true, c3Qty, c3Date: cd, tAdj: Object.values(m)[0] });
  const bs = [B('301', { '2025-01': 5900 }, 400, '2025-10-01'), B('302', { '2025-08': 4100 }, 300, '2026-05-01')];
  const m = { groups: [{ key: 'BNN', plots: [{ plot: 'B8', batches: bs, cycles: [{ batches: bs }] }] }] };
  const sa = [['2025-11-03', '301', 5500], ['2026-06-04', '302', 3800]].map(([day, batch, qty]) => ({ plot: 'B8', day, batch, qty }));
  const sumOf = (y, ym) => { const rows = F.rot(m, 'BNN', y, sa, { B8: 10000 }, '2026-12', {}); const g = F.grid(rows, { year: y, todayYM: '2026-12', set: {}, hover: true });
    const bal = (g.match(/Balance: [^&"]*/) || [''])[0]; const mo = rows[0].months.find(x => x.ym === ym) || {};
    return { bal, sum: (bal.match(/[0-9.]+%/g) || []).reduce((a, x) => a + parseFloat(x), 0), pct: mo.colPct }; };
  // a sale dated after the 3rd culling counts in the culled month (Oct 2025, May 2026)
  const a = sumOf(2025, '2025-10'), b = sumOf(2026, '2026-05');
  // The office, Dec 2026: the sales % is over what THIS ROUND put in, never the part of the cycle.
  // The balance hover is the same share, so it adds to 100 in each month, not to the part.
  ok(Math.abs(a.sum - 100) < 0.05, 'the first month balance is a share of what the round put in: adds up to 100', a);
  ok(Math.abs(b.sum - 100) < 0.05, 'the second month balance is a share of what the round put in: adds up to 100', b);
  ok(a.pct === 93 && b.pct === 92, 'the cell is the sold share of what the round put in: 5,500 of 5,900 = 93, 3,800 of 4,100 = 92', [a.pct, b.pct]);
}
console.log(fail ? `\n${fail} FAILED (${pass} ok)` : `\nall good (${pass} ok)`);
process.exit(fail ? 1 : 0);
