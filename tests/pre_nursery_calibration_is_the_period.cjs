/* THE PRE-NURSERY SECTION NAMES ONLY THE CALIBRATIONS OF THE PERIOD.
   A November report was dotting tray figures with every calibration the
   batch ever had, 2025 ones included. Driven through the REAL report.

   Needs a server on the repository root:
     (python3 -m http.server 8812 &)
     node tests/pre_nursery_calibration_is_the_period.cjs */
const { chromium } = require('playwright');

(async () => {
const B = 'http://127.0.0.1:8812';
let bad = 0;
const is = (g, w, what) => {
  const a = JSON.stringify(g), b = JSON.stringify(w);
  if (a !== b) { console.log('  FAIL', what, '\n        got ', a, '\n        want', b); bad++; }
  else console.log('  ok  ', what, '→', a);
};

let id = 0;
const log = (o) => Object.assign({ id: ++id, plot_name: 'Pre-Nursery', quantity_change: 0, remark: '',
  created_at: (o.transaction_date || '2026-06-01') + 'T00:00:00Z' }, o);

const AP = ' [APPROVED by Office on 2026-01-01]';
const LOGS = [
  log({ batch_name: '230', breed_name: 'UPB PREMIER HYBRID', transaction_type: 'Seeds_Received',
        transaction_date: '2025-05-01', quantity_change: 12000, remark: 'Seeds received. Supplier: X.' }),
  log({ batch_name: '230', transaction_type: 'Planted', transaction_date: '2025-05-05', plot_name: 'P30', quantity_change: 11619 }),
  // a 2025 calibration against the tray -- must NOT be on a November 2026 report
  log({ batch_name: '230', transaction_type: 'Stock_Calibration', transaction_date: '2025-08-12', plot_name: 'P30',
        quantity_change: -1000, remark: 'Report: Planting. Tray: P30. Sold out 1,000 Pre nursery seedlings.' + AP }),
  // a November 2026 one -- must be
  log({ batch_name: '230', transaction_type: 'Stock_Calibration', transaction_date: '2026-11-10', plot_name: 'P30',
        quantity_change: -5, remark: 'Report: Planting. Tray: P30. Recount in November.' + AP }),
];
const DATA = {
  shared_inventory_logs: LOGS,
  shared_plots: [], operation_trays: [{ tray_name: 'P5', nursery_name: 'PN' }, { tray_name: 'P6', nursery_name: 'PN' }],
  shared_breeds: [{ name: 'UPB PREMIER HYBRID' }, { name: 'AA Hybrida 1S' }],
  shared_do_records: [], operation_batch_verifications: [],
};

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
const errs = [];
page.on('pageerror', e => { errs.push(e.message); console.log('  [err]', e.message.slice(0, 220)); });
await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ body: '', contentType: 'text/javascript' }));
await page.route('**/@supabase/supabase-js**', r => r.fulfill({ contentType: 'text/javascript',
  body: 'window.supabase={createClient:()=>window.__stub};' }));
await page.route('**/shared/shared_access.js', r => r.fulfill({ contentType: 'text/javascript',
  body: `window.MJMAccess={load:async()=>{},user:()=>({email:'t@t'}),canAccess:()=>true,
    canOpenOperationPage:()=>true,canDoOperation:()=>true,canOpenPage:()=>true,canDo:()=>true};` }));
await page.addInitScript((data) => {
  const q = (table) => {
    let rows = (data[table] || []).slice();
    const w = {
      select: () => w, order: () => w, like: () => w, not: () => w, limit: () => w,
      in: (col, vals) => { rows = rows.filter(r => vals.indexOf(r[col]) >= 0); return w; },
      eq: (col, val) => { rows = rows.filter(r => String(r[col] == null ? '' : r[col]) === String(val)); return w; },
      range: (a, b) => Promise.resolve({ data: rows.slice(a, b + 1), error: null }),
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
      single: () => Promise.resolve({ data: null, error: null }),
      then: (ok, no) => Promise.resolve({ data: rows, error: null }).then(ok, no)
    };
    return w;
  };
  window.__stub = { from: q, rpc: () => Promise.resolve({ data: null, error: null }),
    auth: { getSession: async () => ({ data: { session: { user: { email: 't@t' } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
}, DATA);

await page.goto(B + '/operation/operation_reports.html', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2000);
const run = (from, to) => page.evaluate(async ([from, to]) => {
  window.selectedNurseries = () => [];
  document.getElementById('f-from').value = from;
  document.getElementById('f-to').value = to;
  await runMovementReportCombined(false);
  return _mvDetailPool.filter(e => e.title === 'Stock Calibration').flatMap(e => e.rows.map(r => r.date));
}, [from, to]);

console.log('\n── November 2026 ──');
const nov = [...new Set(await run('2026-11-01', '2026-11-30'))];
is(errs.length, 0, 'no page errors');
is(nov, ['2026-11-10'], 'the Pre-Nursery hover names the November calibration only, no 2025 one');

console.log('\n── August 2025 ──');
const aug = [...new Set(await run('2025-08-01', '2025-08-31'))];
is(aug, ['2025-08-12'], 'and August 2025 names its own');

await browser.close();
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
})();
