/* A PRE NURSERY HEIGHT IS MEASURED BY BATCH, AND A BATCH OPENS ON ITS TRAYS.

   The office, Dec 2026: a tray can carry a batch two months old beside one
   sown three weeks ago (P15: 279, 280, 282, 283), so one reading for the
   tray is a reading of nobody in particular. *"我要seedling height by batch
   然后auditor 会看到有279 280 281 282要量 然后按进去279会看到有P15 按进去
   282也会看到有P15"*.

   Then: *"我想要auditor看到的还是by tray 比如说 他看到P06 按进去 如果有两个
   batch才分开量"*. So the auditor still works by TRAY:
     1. a tray with one batch owed opens one form with that batch filled in
     2. a tray with two runs them one after another, a record each
     3. a batch measured last round is owed again (the queue asked "ever")
     4. the batch report reads a batch's OWN reading over the tray's

   Run with a static server on 8777 serving the repository root.          */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 430, height: 950 } });
  page.on('pageerror', (e) => console.log('  [page error] ' + e.message));
  await page.addInitScript(() => {
    const user = { id: 'u1', email: 'e@x.com' };
    window.supabase = { createClient: () => ({
      from: () => { const q = new Proxy({}, { get(_, k) {
        if (k === 'then') return (a, b) => Promise.resolve({ data: [], error: null }).then(a, b);
        return () => q; } }); return q; },
      auth: { getUser: async () => ({ data: { user }, error: null }),
              getSession: async () => ({ data: { session: { user } }, error: null }),
              onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
              signOut: async () => ({ error: null }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }),
      removeChannel: () => {} }) };
  });
  await page.route('**/audit_login_guard.js*', (r) => r.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.MJMAuditLogin = { requireAdmin: () => true, user: () => ({ email: 'e@x.com' }), scopeNurseries: () => ['PN'] };` }));
  await page.route('**/shared_access.js*', (r) => r.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id: 'u1', email: 'e@x.com' });
      if (k === 'load') return async () => true;
      if (k === 'then') return undefined;
      return () => true; } });` }));
  for (const h of ['**/cdn.jsdelivr.net/**', '**/cdnjs.cloudflare.com/**', '**/cdn.tailwindcss.com/**',
                   '**/fonts.googleapis.com/**', '**/fonts.gstatic.com/**']) {
    await page.route(h, (r) => r.fulfill({ status: 200, body: '' }));
  }
  await page.route('**://*.supabase.co/**', (r) => r.fulfill({ status: 200, body: '[]' }));

  await page.goto('http://localhost:8777/audit/audit_height_index.html?nursery=PN&admin=1',
                  { waitUntil: 'load' });
  const booted = await page.waitForFunction(() => typeof window.saveRecord === 'function',
    { timeout: 20000 }).then(() => true).catch(() => false);
  check('the page booted', booted, true);
  await page.waitForTimeout(800);

  console.log('\n1. The auditor works by TRAY: one batch owed is one form');
  const one = await page.evaluate(async () => {
    if (typeof openPlot !== 'function') return { err: 'no openPlot' };
    /* 279 in P06 and P15, 280 in P15. */
    plotBatches = [
      { nursery: 'PN', plot: 'P06', batch: '279', breed: 'AAR' },
      { nursery: 'PN', plot: 'P15', batch: '279', breed: 'AAR' },
      { nursery: 'PN', plot: 'P15', batch: '280', breed: 'UPB' }
    ];
    balanceByPB = { 'P06|279': 900, 'P15|279': 500, 'P15|280': 800 };
    records = [];
    window.__saved = [];
    window.smartSave = async (...a) => { window.__saved.push(a); return { ok: true }; };
    window.loadRecords = async () => {};
    const fill = () => { formState.s1 = '30'; formState.s2 = '31'; formState.s3 = '32';
      formState.p1 = 'a.jpg'; formState.p2 = 'b.jpg'; formState.p3 = 'c.jpg'; };
    openPlot('P06');
    const f = { view: activeView, plot: document.getElementById('f-plot').value,
                batch: document.getElementById('f-batch').value, steps: bq ? bq.items.length : 0 };
    fill(); await saveRecord();
    return { f, rows: window.__saved.map(a => [a[2].plot, a[2].batch]) };
  });
  check('P06 opens one form, batch 279 filled in', one.f && [one.f.view, one.f.plot, one.f.batch, one.f.steps], ['form', 'P06', '279', 1]);
  check('the save writes 279 on P06', one.rows, [['P06', '279']]);

  console.log('\n2. Two batches in one tray are measured one after another');
  const two = await page.evaluate(async () => {
    records = []; window.__saved = [];
    const fill = (h) => { formState.s1 = h; formState.s2 = h; formState.s3 = h;
      formState.p1 = 'a.jpg'; formState.p2 = 'b.jpg'; formState.p3 = 'c.jpg'; };
    openPlot('P15');
    const first = document.getElementById('f-batch').value;
    const steps = bq ? bq.items.map(i => i.batch) : [];
    fill('30'); await saveRecord();
    const second = document.getElementById('f-batch').value;
    const savedAfterFirst = window.__saved.length;
    fill('50'); await saveRecord();
    return { steps, first, second, savedAfterFirst,
             rows: window.__saved.map(a => [a[2].plot, a[2].batch, a[2].sample_1]) };
  });
  check('P15 asks for 279 then 280', two.steps, ['279', '280']);
  check('the first form is 279, the second 280', [two.first, two.second], ['279', '280']);
  check('nothing is written until the last batch', two.savedAfterFirst, 0);
  check('then one record per batch, each its own height', two.rows, [['P15', '279', 30], ['P15', '280', 50]]);

  console.log('\n3. A batch measured LAST round is owed again');
  const again = await page.evaluate(() => {
    records = [{ uid: '9', nursery: 'PN', plot: 'P06', batch: '279', date: '2026-01-21', s1: '20' }];
    return _pendingBatchesOnPlot('P06').map(b => b.batch);
  });
  check('P06 still asks for 279', again, ['279']);
  await browser.close();

  console.log('\n3b. The board');
  const src = fs.readFileSync(path.join(__dirname, '..', 'audit', 'audit_pending.js'), 'utf8');
  check('a PN plot condition with no batch is filed under the tray', /'\*'/.test(src), true);
  const home = fs.readFileSync(path.join(__dirname, '..', 'audit', 'audit_home.html'), 'utf8');
  check('the board lists trays, no batch chips', /&batch=/.test(home), false);

  console.log('\n4. The report reads the batch\'s own reading');
  const rep = fs.readFileSync(path.join(__dirname, '..', 'audit', 'audit_report.html'), 'utf8');
  const m = rep.match(/function _plotHeightInRange\(plot,heightRows,batch\)\{[\s\S]*?\n\}/);
  check('_plotHeightInRange takes the batch', !!m, true);
  if (m) {
    const ctx = { _canonPlot: (p) => p };
    vm.createContext(ctx); vm.runInContext(m[0], ctx);
    const rows = [
      { plot: 'P15', batch: '279', date: '2026-12-21', avg_height: '30' },
      { plot: 'P15', batch: '280', date: '2026-12-21', avg_height: '50' },
      { plot: 'P06', batch: null,  date: '2026-11-21', avg_height: '20' }
    ];
    check('279 reads its own 30, not mixed with 280', ctx._plotHeightInRange('P15', rows, '279').value, 30);
    check('a tray-level reading stands in where the batch has none', ctx._plotHeightInRange('P06', rows, '279').value, 20);
    check('another batch\'s reading never does', ctx._plotHeightInRange('P15', [rows[1]], '279'), null);
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
