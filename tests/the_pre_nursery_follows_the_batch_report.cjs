/* THE PRE-NURSERY SECTION OF THE NURSERY REPORT AND THE SUMMARY REPORT
   IS THE BATCH REPORT'S OWN TRAYS.

   The office: the figures must come from Planting & Damage, Transplanting
   (which is the Transplanted Out) and the 1st culled. They did, except at
   the two holding trays. A transplant out of PREMIUM CARE or DOUBLE-TONE
   was sent back to the batch home tray, so a seedling moved into Premium
   Care came off its numbered tray TWICE, and Premium Care never emptied.
   Tab 3 (calcTransplanting) debits the holding tray itself, and fills the
   Double-Tone one from the keyed Double Tone Quantity in Nursery.

   The event builder and the section builder are LIFTED out of the shipped
   page, so this drives the code that runs.

   Run: node tests/the_pre_nursery_follows_the_batch_report.cjs
*/
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'operation', 'operation_reports.html'), 'utf8');
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
function lift(a0, b0) {
  const a = src.indexOf(a0); const b = src.indexOf(b0, a);
  if (a < 0 || b < 0) { console.log('FAILED  cannot lift ' + a0); process.exit(1); }
  return src.slice(a, b + b0.length);
}
const helpers = [
  lift('const _RE_LOG_DATE', 'return l.created_at ? String(l.created_at).slice(0, 10) : null;\n}'),
  lift('function _mvPlotKey', "return m ? String(parseInt(m[1], 10)) : '';\n}"),
  lift('function fmtNum', "{ day:'2-digit', month:'short', year:'numeric' }); }"),
  lift('const SUMMARY_SKIP_TYPES', ']);'),
  lift("const NURSERY_ORDER = ['PN'", 'return i === -1 ? NURSERY_ORDER.length : i;\n}'),
  lift('const MOVE_COLS = {', "(c.key === 'cull2' && superseded) ? s : s + c.sign * (b[c.key] || 0), 0);\n}"),
  lift('function ageLabel', "return m + (m === 1 ? ' month' : ' months');\n}"),
  'let _mvDetailPool = [];',
  lift('function buildMovementSection(scope, ev, ctx) {', '${unmatchedHtml}\n    </div>\n  `;\n}'),
].join('\n');
const evStart = src.indexOf('  const ev = [];');
const evEnd = src.indexOf('// ── Sales, only against', evStart);
const eventBlock = src.slice(evStart, evEnd);

function run(logs) {
  const code = helpers + `
    const passMain = (plot) => plot === 'N5';
    const isTray = (p) => /^P\\d+$|PREMIUM CARE|DOUBLE-TONE/.test(p || '');
  ` + eventBlock + `
    const pre = ev.filter(e => e.sc === 'pre');
    const bal = {};
    pre.forEach(e => {
      const c = MOVE_COLS.pre.find(x => x.key === e.col);
      bal[e.place] = (bal[e.place] || 0) + (c ? c.sign : 0) * e.qty;
    });
    const html = buildMovementSection('pre', pre, { fromMs: -Infinity, toMs: Infinity, fromStr: '', toStr: '',
      groupBy: 'plot', plotToLoc: {}, trayNursery: {}, batchPlantedAt: {}, saleDetails: {}, colDetails, unmatchedSales: [] });
    return { bal, html, pre };
  `;
  return new Function('logs', code)(logs);
}
const L = (type, plot, qty, remark, created) => ({ transaction_type: type, batch_name: '400', plot_name: plot,
  transaction_date: '2026-10-05', created_at: created || '2026-10-05T08:00:00Z', quantity_change: qty, remark: remark || '' });

const LOGS = [
  L('Planted', 'P1', 1000),
  L('Damaged_Seeds', null, 30),
  L('1st_Culling', 'P1', 50, 'Date: 2026-10-06'),
  L('Transplanted_Premium', 'PREMIUM CARE', 100, 'Moved from tray [P1] to PREMIUM CARE tray. Date: 2026-10-07'),
  L('1st_Culling', 'PREMIUM CARE', 10, 'Date: 2026-10-08'),
  L('Transplanted', 'N5', 90, 'Transplanted from tray [PREMIUM CARE] to Main Plot [N5]. Date: 2026-10-09'),
  L('Transplanted', 'N5', 600, 'Transplanted from tray [P1] to Main Plot [N5]. Date: 2026-10-09'),
  L('DTone_Nursery_Qty', 'DOUBLE-TONE', 25, '', '2026-10-01T08:00:00Z'),
  L('DTone_Nursery_Qty', 'DOUBLE-TONE', 40, '', '2026-10-04T08:00:00Z'),
  L('Transplanted', 'N5', 40, 'Transplanted from tray [DOUBLE-TONE] to Main Plot [N5]. Date: 2026-10-10'),
];
console.log('\nBatch 400: P1 1,000 planted, 100 to Premium Care, D-Tone keyed 40');
const r = run(LOGS);
check('P1 is planted less its 1st culling less what left it (incl. into Premium Care)', r.bal.P1, 1000 - 50 - 100 - 600);
check('Premium Care is what went in less its culling less what left it', r.bal['PREMIUM CARE'], 100 - 10 - 90);
check('Double-Tone is the NEWEST keyed figure less what left it', r.bal['DOUBLE-TONE'], 40 - 40);
const tot = Object.values(r.bal).reduce((s, n) => s + n, 0);
check('the section adds up to planted + keyed D-Tone − 1st culled − transplanted to a plot', tot, 1000 + 40 - 60 - 730);
check('Transplanted Out is every transplant row by its own tray', 
  r.pre.filter(e => e.col === 'transOut').reduce((s, e) => s + e.qty, 0), 100 + 90 + 600 + 40);
check('Seed Damage is shown and moves no balance', r.pre.filter(e => e.col === 'damaged').reduce((s, e) => s + e.qty, 0), 30);
check('the section draws', /Pre-Nursery Movement/.test(r.html), true);

console.log('\nA Transplanted_DoubleTone fill is not counted on top of a keyed figure');
const r2 = run(LOGS.concat([L('Transplanted_DoubleTone', 'DOUBLE-TONE', 15, 'from tray [P1]')]));
check('Double-Tone still reads the keyed 40 in, not 55', r2.pre.filter(e => e.place === 'DOUBLE-TONE' && e.col === 'trIn').reduce((s, e) => s + e.qty, 0), 40);

console.log('\nA transplant saved "from tray [P11-P13]" or "[P32, P33. P34]" is those trays');
{
  const B = (type, plot, qty, remark, batch) => ({ transaction_type: type, batch_name: batch, plot_name: plot,
    transaction_date: '2026-10-05', created_at: '2026-10-05T08:00:00Z', quantity_change: qty, remark: remark || '' });
  const logs = [
    B('Planted', 'P11', 1000, '', '255'), B('Planted', 'P12', 1000, '', '255'), B('Planted', 'P13', 1000, '', '255'),
    B('Transplanted', 'N5', 2500, 'Transplanted from tray [P11-P13] to Main Plot [N5]. Date: 2026-10-09', '255'),
    B('Planted', 'P32', 500, '', '258'), B('Planted', 'P33', 500, '', '258'), B('Planted', 'P34', 500, '', '258'),
    B('Transplanted', 'N5', 1600, 'Transplanted from tray [P32, P33. P34] to Main Plot [N5]. Date: 2026-10-09', '258'),
    B('Planted', 'P1', 300, '', '239'),
    B('Transplanted', 'N5', 100, 'Transplanted from tray [X9, X10] to Main Plot [N5]. Date: 2026-10-09', '239'),
  ];
  const r3 = run(logs);
  const places = Object.keys(r3.bal);
  check('no row is named after a list of trays', places.filter(p => /[,-]/.test(p) && p !== 'X9, X10'), []);
  check('P11, P12 emptied in order and P13 keeps the rest', [r3.bal.P11, r3.bal.P12, r3.bal.P13], [0, 0, 500]);
  check('more than was standing goes on the LAST tray named', [r3.bal.P32, r3.bal.P33, r3.bal.P34], [0, 0, -100]);
  check('the batch total does not move', r3.bal.P11 + r3.bal.P12 + r3.bal.P13, 3000 - 2500);
  check('a list naming no tray of the batch is left exactly as it was', r3.bal['X9, X10'], -100);
}

console.log('\nA tray figure an approved calibration explains is DOTTED (224 DOUBLE-TONE, 234 PREMIUM CARE)');
{
  const a = src.indexOf('  const batchCals = {};');
  const b = src.indexOf('  const ctx = {', a);
  if (a < 0 || b < 0) { check('the page collects approved calibrations by batch', 'no batchCals block', 'present'); }
  else {
    const calBlock = src.slice(a, b);
    const B = (type, plot, qty, remark, batch) => ({ transaction_type: type, batch_name: batch, plot_name: plot,
      transaction_date: '2026-10-05', created_at: '2026-10-05T08:00:00Z', quantity_change: qty, remark: remark || '' });
    const logs = [
      // 224: the d-tone tray reads -1, its calibration names the tray
      B('DTone_Nursery_Qty', 'DOUBLE-TONE', 10, '', '224'),
      B('Transplanted', 'N5', 11, 'Transplanted from tray [DOUBLE-TONE] to Main Plot [N5]. Date: 2026-10-09', '224'),
      B('Stock_Calibration', 'N5', -1, 'Report: Transplanting. Plot: N5. Tray: DOUBLE-TONE. Over allocated [APPROVED by Esther on 2026-10-20]', '224'),
      // 234: premium care reads 6, its calibration names NO tray -- matched on the exact size
      B('Planted', 'P7', 100, '', '234'),
      B('Transplanted_Premium', 'PREMIUM CARE', 6, 'Moved from tray [P7] to PREMIUM CARE tray. Date: 2026-10-06', '234'),
      B('Stock_Calibration', 'N5', 6, 'Report: Transplanting. Plot: N5. Found 6 more [APPROVED by Esther on 2026-10-20]', '234'),
      // a second calibration on the same batch, so the SUM is not the figure
      B('Stock_Calibration', 'N9', -20, 'Report: Transplanting. Plot: N9. Count short [APPROVED by Esther on 2026-10-21]', '234'),
      // 300: a tray reading 7 with an unapproved calibration and one of another size -- not dotted
      B('Planted', 'P9', 7, '', '300'),
      B('Stock_Calibration', 'N5', 3, 'Report: Transplanting. Plot: N5. Pending', '300'),
    ];
    const code = helpers + `
      const passMain = (plot) => plot === 'N5';
    const isTray = (p) => /^P\\d+$|PREMIUM CARE|DOUBLE-TONE/.test(p || '');
    ` + eventBlock + calBlock + `
      const pre = ev.filter(e => e.sc === 'pre');
      _mvDetailPool = [];
      const html = buildMovementSection('pre', pre, { fromMs: -Infinity, toMs: Infinity, fromStr: '', toStr: '',
        groupBy: 'plot', plotToLoc: {}, trayNursery: {}, batchPlantedAt: {}, saleDetails: {}, colDetails, unmatchedSales: [], batchCals });
      return { html, pool: _mvDetailPool };
    `;
    const out = new Function('logs', code)(logs);
    const rowOf = (place, batch) => {
      return out.html.split('<tr').find(t => t.indexOf('>' + place + '<') >= 0 && t.indexOf('>' + batch + '<') >= 0) || '';
    };
    const dotted = (place, batch) => (rowOf(place, batch).match(/t3-cal-dot/g) || []).length;
    check('224 DOUBLE-TONE -1 is dotted', dotted('DOUBLE-TONE', '224') > 0, true);
    check('234 PREMIUM CARE 6 is dotted, matched on its exact size', dotted('PREMIUM CARE', '234') > 0, true);
    check('a tray with no approved calibration of its size is NOT dotted', dotted('P9', '300'), 0);
    const tip = out.pool.find(p => p.title === 'Stock Calibration' && p.rows.some(r => r.qty === -1));
    check('the hover names the calibration: its qty and its reason', !!tip && /Over allocated/.test(tip.rows[0].label), true);
    check('the hover leaves the approval marker out', !!tip && !/APPROVED/.test(tip.rows[0].label), true);
    check('the calibration hover is drawn in FULL (show full), never cut to an ellipsis', !!tip && tip.full === true, true);
    const fs = require('fs');
    const page = fs.readFileSync(require('path').join(__dirname, '..', 'operation', 'operation_reports.html'), 'utf8');
    check('a full entry wraps its label instead of truncating it', /entry\.full[\s\S]{0,400}whitespace-normal/.test(page), true);
  }

  console.log('\nA PRE-NURSERY SALE IS AN APPROVED CALIBRATION KEYED AGAINST THE TRAY (230, P3, -1,000)');
  {
    const ca = src.indexOf('  const batchCals = {};');
    const calBlock = src.slice(ca, src.indexOf('  const ctx = {', ca));
    const B = (type, plot, qty, remark, date) => ({ transaction_type: type, batch_name: '230', plot_name: plot,
      transaction_date: date, created_at: date + 'T08:00:00Z', quantity_change: qty, remark: remark || '' });
    const logs = [
      B('Planted', 'P3', 2560, '', '2025-01-14'),
      B('Transplanted', 'N5', 1560, 'Transplanted from tray [P3] to Main Plot [N5]. Date: 2025-06-24', '2025-06-24'),
      B('Stock_Calibration', 'P3', -1000, 'Report: Planting. Plot: P3. Sold out 1,000 Pre nursery seedlings (DO: 01605) [APPROVED by esther@x.com on 2026-12-01]', '2026-09-12'),
      // an UNAPPROVED one against a tray moves nothing
      B('Stock_Calibration', 'P3', -5, 'Report: Planting. Plot: P3. Pending', '2026-09-13'),
    ];
    const code = helpers + `
      const passMain = (plot) => plot === 'N5';
      const isTray = (p) => /^P\\d+$|PREMIUM CARE|DOUBLE-TONE/.test(p || '');
    ` + eventBlock + calBlock + `
      const pre = ev.filter(e => e.sc === 'pre');
      const main = ev.filter(e => e.sc === 'main');
      _mvDetailPool = [];
      const html = buildMovementSection('pre', pre, { fromMs: -Infinity, toMs: Infinity, fromStr: '', toStr: '',
        groupBy: 'plot', plotToLoc: {}, trayNursery: {}, batchPlantedAt: {}, saleDetails: {}, colDetails, unmatchedSales: [], batchCals });
      const bal = pre.reduce((t, e) => { const c = MOVE_COLS.pre.find(x => x.key === e.col); return t + (c ? c.sign * e.qty : 0); }, 0);
      return { html, pool: _mvDetailPool, pre, main, bal };
    `;
    let out = null;
    try { out = new Function('logs', code)(logs); } catch (e) { check('the section builds → ' + e.message, false, true); }
    if (out) {
      check('P3 reads NOUGHT once the approved sale is counted', out.bal, 0);
      check('the Pre-Nursery section has an Approved Calibration column', /<th>Approved Calibration<\/th>/.test(out.html), true);
      check('the sale is NOT a main-nursery adjustment', out.main.filter(e => e.col === 'adjust').length, 0);
      const tip = out.pool.find(p => p.title === 'Approved Calibration');
      check('the figure is dotted and its hover names the DO', !!tip && /DO: 01605/.test(tip.rows[0].label), true);
      check('the hover leaves the approval marker out', !!tip && !/APPROVED/.test(tip.rows[0].label), true);
      check('a tray-keyed calibration does not ALSO dot the B/F or Balance', /t3-cal-dot/.test(out.html), false);
    }
  }
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
