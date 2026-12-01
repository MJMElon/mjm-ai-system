/* 2ND CULL: ONE NELOS CASE PER NURSERY, OPENED FROM THE 7TH

   The office: "7号自动开case在Nelos, 一个nursery开一个case, assign 给各自的FC,
   remark写需要做2nd cull的plot and batch ... 还没做就红色, close了就绿色,
   当三个都变绿色的时候就会自动开case给drone operator".

   Drives the REAL Batch Record page with a stub database: on the 8th it asks
   nops_2nd_cull_open_fc once per nursery not yet opened, naming the plots and
   batches due; before the 7th it asks nothing; the strip shows each case
   number red or green, and the drone case alone once it exists.
   The SQL half (who the case goes to, the drone trigger) is
   shared/RUN_ME_2nd_cull_fc_cases.sql, tested on the scratch Postgres.
   Run with a static server on 8777 serving the repository root.        */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const is = (got, want, name) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
};

// Transplanted in August 2026, so due in December 2026.
const LOGS = [
  { id: 1, transaction_type: 'Transplanted', plot_name: 'B3', batch_name: '260', transaction_date: '2026-08-04', quantity_change: 100 },
  { id: 2, transaction_type: 'Transplanted', plot_name: 'B3', batch_name: '261', transaction_date: '2026-08-05', quantity_change: 100 },
  { id: 3, transaction_type: 'Transplanted', plot_name: 'U2', batch_name: '262', transaction_date: '2026-08-06', quantity_change: 100 },
  { id: 4, transaction_type: 'Transplanted', plot_name: 'B9-R', batch_name: '263', transaction_date: '2026-08-06', quantity_change: 100 },
];

async function open(browser, day, status) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  await page.addInitScript(([logs, day, status]) => {
    const RealDate = Date;
    const fixed = new RealDate(2026, 11, day, 10, 0, 0).getTime();
    window.Date = class extends RealDate {
      constructor(...a) { super(...(a.length ? a : [fixed])); }
      static now() { return fixed; }
    };
    window.__calls = [];
    const q = (table) => {
      let rows = table === 'shared_inventory_logs' ? logs.slice() : [];
      const w = {
        select: () => w, order: () => w, like: () => w, not: () => w, limit: () => w, is: () => w,
        in: (c, v) => { rows = rows.filter(r => v.indexOf(r[c]) >= 0); return w; },
        eq: (c, v) => { rows = rows.filter(r => String(r[c]) === String(v)); return w; },
        range: (a, b) => Promise.resolve({ data: rows.slice(a, b + 1), error: null }),
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
        single: () => Promise.resolve({ data: null, error: null }),
        then: (ok, no) => Promise.resolve({ data: rows, error: null }).then(ok, no),
      };
      return w;
    };
    window.__stub = { from: q,
      rpc: (fn, args) => {
        window.__calls.push({ fn, args });
        if (fn === 'nops_2nd_cull_status') return Promise.resolve({ data: status, error: null });
        return Promise.resolve({ data: 1, error: null });
      },
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', email: 't@t' } } } }),
        getUser: async () => ({ data: { user: { id: 'u1', email: 't@t' } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
  }, [LOGS, day, status]);
  await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ body: '', contentType: 'text/javascript' }));
  await page.route('**/fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('**/@supabase/supabase-js**', r => r.fulfill({ contentType: 'text/javascript',
    body: 'window.supabase={createClient:()=>window.__stub};' }));
  await page.route('**/shared/shared_access.js', r => r.fulfill({ contentType: 'text/javascript',
    body: `window.MJMAccess={load:async()=>{},user:()=>({email:'t@t'}),canAccess:()=>true,
      canOpenOperationPage:()=>true,canDoOperation:()=>true,canOpenPage:()=>true,canDo:()=>true};` }));
  await page.goto('http://localhost:8777/operation/operation_batch_record.html', { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  return page;
}
const row = (n, o) => Object.assign({ nursery: n, opened: false, nelos_case_id: null, case_no: null,
  case_status: null, drone_case_id: null, drone_case_no: null, drone_status: null }, o || {});

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  // 8 December, nothing opened yet.
  let page = await open(browser, 8, [row('BNN'), row('UNN1'), row('UNN2')]);
  let opens = await page.evaluate(() => window.__calls.filter(c => c.fn === 'nops_2nd_cull_open_fc').map(c => c.args));
  is(opens.map(a => a.p_nursery), ['BNN', 'UNN1', 'UNN2'], 'on the 8th one case is asked for per nursery');
  is(opens.map(a => a.p_month), ['2026-12', '2026-12', '2026-12'], 'for this month');
  const bnn = opens.find(a => a.p_nursery === 'BNN') || {};
  is(bnn.p_plots, 'B3', 'BNN names its plot');
  is(/B3: batch 260, 261/.test(bnn.p_body || ''), true, 'and the remark names the plot and its batches');
  is(/B9-R/.test(bnn.p_body || ''), false, 'a -R plot is not on it');
  const u2 = opens.find(a => a.p_nursery === 'UNN2') || {};
  is(u2.p_body, '', 'a nursery with nothing due is recorded with no case');
  await page.close();

  // 5 December: nothing is opened.
  page = await open(browser, 5, [row('BNN'), row('UNN1'), row('UNN2')]);
  opens = await page.evaluate(() => window.__calls.filter(c => c.fn === 'nops_2nd_cull_open_fc').length);
  is(opens, 0, 'before the 7th no case is opened');
  await page.close();

  // Already opened: nothing asked again, the strip shows the cases red and green.
  const opened = [row('BNN', { opened: true, nelos_case_id: 11, case_no: 'NLS-0011', case_status: 'open' }),
                  row('UNN1', { opened: true, nelos_case_id: 12, case_no: 'NLS-0012', case_status: 'resolved' }),
                  row('UNN2', { opened: true })];
  page = await open(browser, 9, opened);
  opens = await page.evaluate(() => window.__calls.filter(c => c.fn === 'nops_2nd_cull_open_fc').length);
  is(opens, 0, 'a month already opened is not opened again');
  const cells = await page.evaluate(() => [...document.querySelectorAll('#sc2-cells a')].map(a => ({
    no: a.textContent.trim(), href: a.getAttribute('href'), color: getComputedStyle(a).color })));
  is(cells.map(c => c.no), ['NLS-0011', 'NLS-0012'], 'the strip shows each nursery case number');
  is(cells[0] && cells[0].href, '../nelos/nelos_case.html?id=11', 'linked to the case');
  is(cells[0] && cells[0].color, 'rgb(192, 57, 43)', 'an open case is red');
  is(cells[1] && cells[1].color, 'rgb(47, 125, 50)', 'a resolved case is green');
  is(await page.evaluate(() => /Nothing due/.test(document.getElementById('sc2-cells').textContent)), true, 'a nursery with nothing due says so');
  await page.close();

  // The drone case replaces the three.
  page = await open(browser, 20, opened.map(r => Object.assign({}, r, { drone_case_id: 30, drone_case_no: 'NLS-0030', drone_status: 'open' })));
  const drone = await page.evaluate(() => [...document.querySelectorAll('#sc2-cells a')].map(a => a.textContent.trim()));
  is(drone, ['NLS-0030'], 'once the drone case is open it replaces the nursery cases');
  await page.close();

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL harness: ' + e.message); process.exit(1); });
