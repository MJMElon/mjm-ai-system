/* A PRE NURSERY HEIGHT IS MEASURED BY BATCH, AND A BATCH OPENS ON ITS TRAYS.

   The office, Dec 2026: a tray can carry a batch two months old beside one
   sown three weeks ago (P15: 279, 280, 282, 283), so one reading for the
   tray is a reading of nobody in particular. *"我要seedling height by batch
   然后auditor 会看到有279 280 281 282要量 然后按进去279会看到有P15 按进去
   282也会看到有P15"*.

     1. the module page, ?batch=279, lists the trays 279 is owed in
     2. a tray opens ONE form with that batch and that tray fixed, and the
        save writes batch 279 on P15
     3. the To Do board's rule (audit_pending.js batchesOwed) answers with
        batches, each carrying its trays; and a PN Plot Condition record
        with no batch answers every batch of its tray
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

  await page.goto('http://localhost:8777/audit/audit_height_index.html?nursery=PN&batch=279',
                  { waitUntil: 'load' });
  const booted = await page.waitForFunction(() => typeof window.saveRecord === 'function',
    { timeout: 20000 }).then(() => true).catch(() => false);
  check('the page booted', booted, true);
  await page.waitForTimeout(800);

  console.log('\n1. A batch opens on its trays');
  const listed = await page.evaluate(() => {
    if (typeof openBatch !== 'function') return { err: 'no openBatch' };
    /* 279 in P06 and P15, 280 in P15; 279 is NOT owed in P09 (gone). */
    plotBatches = [
      { nursery: 'PN', plot: 'P06', batch: '279', breed: 'AAR' },
      { nursery: 'PN', plot: 'P09', batch: '279', breed: 'AAR' },
      { nursery: 'PN', plot: 'P15', batch: '279', breed: 'AAR' },
      { nursery: 'PN', plot: 'P15', batch: '280', breed: 'UPB' }
    ];
    balanceByPB = { 'P06|279': 900, 'P09|279': 0, 'P15|279': 500, 'P15|280': 800 };
    records = [];
    window.smartSave = async (...a) => { (window.__saved = window.__saved || []).push(a); return { ok: true }; };
    window.loadRecords = async () => {};
    openBatch('279');
    return {
      view: activeView,
      head: document.getElementById('plot-detail-plot').textContent,
      trays: [...document.querySelectorAll('#plot-detail-list [data-tray]')].map((e) => e.dataset.tray)
    };
  });
  check('it is on the batch view', listed.view, 'plot');
  check('the heading names the batch', /Batch 279/.test(listed.head || ''), true);
  check('279 lists the trays it is owed in, P09 (nothing left) is not', listed.trays, ['P06', 'P15']);

  console.log('\n2. A tray opens ONE form for that batch on that tray');
  const saved = await page.evaluate(async () => {
    if (typeof _openOneBatchForm !== 'function') return { err: 'no form' };
    _openOneBatchForm('P15', '279');
    const f = { view: activeView, plot: document.getElementById('f-plot').value,
                batch: document.getElementById('f-batch').value,
                batchShown: document.getElementById('f-batch').closest('.form-field').style.display !== 'none' };
    formState.s1 = '30'; formState.s2 = '31'; formState.s3 = '32';
    formState.p1 = 'a.jpg'; formState.p2 = 'b.jpg'; formState.p3 = 'c.jpg';
    window.__saved = [];
    await saveRecord();
    const row = (window.__saved[0] || [])[2] || {};
    return { f, row: { plot: row.plot, batch: row.batch, nursery: row.nursery }, after: activeView,
             head: document.getElementById('plot-detail-plot').textContent };
  });
  check('the form is open with P15 and 279 fixed', saved.f && [saved.f.view, saved.f.plot, saved.f.batch], ['form', 'P15', '279']);
  check('the batch is on the form', saved.f && saved.f.batchShown, true);
  check('the save writes batch 279 on P15', saved.row, { plot: 'P15', batch: '279', nursery: 'PN' });
  check('and goes back to the batch', [saved.after, /Batch 279/.test(saved.head || '')], ['plot', true]);

  const tray280 = await page.evaluate(() => { openBatch('280');
    return [...document.querySelectorAll('#plot-detail-list [data-tray]')].map((e) => e.dataset.tray); });
  check('280 opens on P15 too', tray280, ['P15']);
  await browser.close();

  console.log('\n3. The board asks by batch');
  const src = fs.readFileSync(path.join(__dirname, '..', 'audit', 'audit_pending.js'), 'utf8');
  check('audit_pending exports batchesOwed', /batchesOwed:\s*batchesOwed/.test(src), true);
  check('a PN plot condition with no batch is filed under the tray', /'\*'/.test(src), true);
  const home = fs.readFileSync(path.join(__dirname, '..', 'audit', 'audit_home.html'), 'utf8');
  check('the PN height chip links by batch', /&batch=\$\{encodeURIComponent\(e\.batch\)\}/.test(home), true);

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
