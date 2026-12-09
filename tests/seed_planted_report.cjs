/* THE SEED PLANTED REPORT lists a batch by the PLANTED DATE keyed on
   Batch Records -> Planting & Damage, never by the day it arrived.

   268 arrived in June and was planted in July, in two trays, so it is on
   July and not on June; 269 arrived and was planted in June. Driven
   through the REAL page, by the sub-report dropdown and runReport.

   Needs a server on the repository root:
     (python3 -m http.server 8812 &)
     node tests/seed_planted_report.cjs */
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

const LOGS = [
  // 268: arrived in June, planted and damaged in JULY -- the office case.
  log({ batch_name: '268', breed_name: 'UPB PREMIER HYBRID', transaction_type: 'Seeds_Received',
        transaction_date: '2026-06-22', quantity_change: 10700,
        remark: 'Seeds received. Supplier: TUNAS SERVICES ENTERPRISE. MPOB: 508134-619000. DO_Qty: 10000. FOC_Pct: 7.' }),
  log({ batch_name: '268', transaction_type: 'Planted', transaction_date: '2026-07-03', plot_name: 'P5', quantity_change: 6000 }),
  log({ batch_name: '268', transaction_type: 'Planted', transaction_date: '2026-07-03', plot_name: 'P6', quantity_change: 4591 }),
  log({ batch_name: '268', transaction_type: 'Damaged_Seeds', transaction_date: '2026-07-03', quantity_change: 118 }),
  // 269: arrived and planted in June -- was right before, must stay right.
  log({ batch_name: '269', breed_name: 'AA Hybrida 1S', transaction_type: 'Seeds_Received',
        transaction_date: '2026-06-22', quantity_change: 10500,
        remark: 'Seeds received. Supplier: APPLIED AGRICULTURAL RESOURCES SDN. BHD.. MPOB: 549080-021000. DO_Qty: 10000. FOC_Pct: 5.' }),
  log({ batch_name: '269', transaction_type: 'Planted', transaction_date: '2026-06-25', plot_name: 'P6', quantity_change: 10347 }),
  log({ batch_name: '269', transaction_type: 'Damaged_Seeds', transaction_date: '2026-06-25', quantity_change: 153 }),
  // 290: arrived in JULY -- no business on a June report at all.
  log({ batch_name: '290', breed_name: 'AA Hybrida 1S', transaction_type: 'Seeds_Received',
        transaction_date: '2026-07-10', quantity_change: 5000,
        remark: 'Seeds received. Supplier: APPLIED AGRICULTURAL RESOURCES SDN. BHD.. MPOB: 549080-021000. DO_Qty: 5000.' }),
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
const run = (to) => page.evaluate(async (to) => {
  document.getElementById('f-to').value = to;
  const br = document.getElementById('f-breed'); if (br) br.value = '';
  window.selectedNurseries = () => [];
  selectReport('movement_report');
  const sub = document.getElementById('f-nursery-sub');
  sub.value = 'seed_planted'; sub.dispatchEvent(new Event('change'));
  document.getElementById('f-to').value = to;
  await runReport();
  return { rows: (window._seedPlantedRows || []).map(g => ({ date: g.date, batch: String(g.batch),
             planted: g.planted, damaged: g.damaged, trays: Object.keys(g.trays).sort() })),
           title: (document.querySelector('#report-output h3') || {}).textContent || '',
           boards: (typeof _ptSeedRows !== 'undefined' ? _ptSeedRows : []).map(b => b.batch + '|' + b.plot + '|' + b.planted),
           rowBtn: [...document.querySelectorAll('#seed-planted-table tbody button')].map(b => b.textContent.trim()),
           allBtn: [...document.querySelectorAll('#report-output button')].some(b => /Papan Tanda/.test(b.textContent)),
           text: document.getElementById('report-output').textContent };
}, to);

console.log('\n── the dropdown offers it ──');
is(await page.evaluate(() => [...document.querySelectorAll('#f-nursery-sub option')].some(o => o.value === 'seed_planted' && o.textContent === 'Seed Planted Report')),
   true, 'Submission Report -> Report has Seed Planted Report');

console.log('\n── June ──');
const jun = await run('2026-06-30');
is(errs.length, 0, 'no page errors');
is(jun.title.trim(), 'Seed Planted Report', 'the heading names the report');
is(jun.rows.map(r => r.batch), ['269'], 'June lists 269 only: 268 arrived in June but was PLANTED in July');
is(jun.rows[0] && [jun.rows[0].date, jun.rows[0].planted, jun.rows[0].damaged], ['2026-06-25', 10347, 153], '269 by its planted date, planted and damage');

console.log('\n── July ──');
const jul = await run('2026-07-31');
is(jul.rows.map(r => r.batch), ['268'], 'July lists 268');
is(jul.rows[0] && [jul.rows[0].date, jul.rows[0].planted, jul.rows[0].damaged, jul.rows[0].trays], ['2026-07-03', 10591, 118, ['P5', 'P6']],
   '268: one row for the day, both trays, planted added up, damage beside it');
is(/10,591/.test(jul.text), true, 'the total on screen reads 10,591');
is(jul.boards, ['268|P5|2026-07-03', '268|P6|2026-07-03'], 'a papan tanda per tray for the day shown, and none for June');
is(jul.rowBtn, ['⬇ 2'], 'the row carries the papan tanda button with its board count');
is(jul.allBtn, true, 'the heading carries Papan Tanda · all');

await browser.close();
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
})();
