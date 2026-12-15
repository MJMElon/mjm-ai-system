/* NELOS Add New Case asks the SYSTEM first. The office, Dec 2026: you must
   select the system first, only then the case category comes out for
   selection. Drives the REAL drawer of nelos_dashboard.html.
   Run with a static server on 8777 serving the repository root. */
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGPQiNLAihiGlgQAm7gqgcKuZ38AAAAASUVORK5CYII=', 'base64');
const PHOTO = 'https://files.test/storage/v1/object/public/nelos/empty_hole_279.png';
const DOC = 'https://files.test/storage/v1/object/public/nelos/do_03682.pdf';

const CASE = {
  id: 'c81', case_no: 'NLS-0081', title: 'From Culling Calculator - Request HQ Verification', status: 'closed',
  assigned_module: 'audit', assignee_name: 'Elon Ting', nursery_name: 'BNN', plot_name: 'B11',
  raised_by: 'Akbar', created_at: '2026-11-28T03:00:00Z',
  description: 'Plot: B11 (BNN)\n\nBatch 250: Baki 3,000 (12.0%) · Pilihan pokok inang 400 (300 + 100) · Baki akhir 2,600 (10.4%)\n\nDimohon oleh: Akbar · 28 Nov 2026',
  resolution: 'HQ verified the count on site.\nSecond line of the note.',
  resolution_photo_url: PHOTO, resolution_photo_urls: [PHOTO, PHOTO],
  resolved_by: 'Elon Ting', resolved_at: '2026-11-29T05:00:00Z',
  close_remark: 'Accepted.', closed_by: 'Esther Wong', closed_at: '2026-11-30T05:00:00Z'
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1500, height: 1000 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript((c) => {
    window.__DB = {
      nelos_modules: [{ key: 'audit', label: 'Audit Portal', active: true, sort_order: 1 },
                      { key: 'scan', label: 'FC Portal', active: true, sort_order: 2 }],
      nelos_handlers: [{ user_id: 'u1', full_name: 'Elon Ting', email: 'e@m', primary_module: 'audit', seat_no: 1 }],
      nelos_categories: [
        { name: 'Repair Maintenance Work', module_key: 'scan', raise_modules: ['*'], active: true },
        { name: 'Audit Thing', module_key: 'audit', raise_modules: ['*'], active: true }],
      nelos_routes: [], nelos_cases: [c]
    };
    function makeQuery(table) {
      const st = { single: false };
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => Promise.resolve(
          st.single ? { data: (window.__DB[table] || [])[0] || null, error: null }
                    : { data: window.__DB[table] || [], error: null }).then(a, b);
        if (p === 'maybeSingle' || p === 'single')
          return () => { st.single = true; return Promise.resolve({ data: (window.__DB[table] || [])[0] || null, error: null }); };
        return () => q;
      } });
      return q;
    }
    const user = { id: 'u1', email: 'e@m' };
    window.supabase = { createClient: () => ({
      from: makeQuery, rpc: () => Promise.resolve({ data: [], error: null }),
      auth: { getUser: async () => ({ data: { user }, error: null }),
              getSession: async () => ({ data: { session: { user } }, error: null }),
              onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
              signOut: async () => ({ error: null }) },
      storage: { from: () => ({ upload: async () => ({ data: {}, error: null }),
                                getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }),
      removeChannel: () => {}
    }) };
  }, CASE);
  await page.route('**/shared_access.js', (r) => r.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t,k){
      if (k==='user') return () => ({ id:'u1', email:'e@m', full_name:'Elon Ting' });
      if (k==='load') return async () => true;
      if (k==='normalize') return (x)=>x||{};
      if (k==='then') return undefined;
      return () => true; } });`
  }));
  for (const host of ['**/cdn.tailwindcss.com/**', '**/cdn.jsdelivr.net/**',
                      '**/cdnjs.cloudflare.com/**', '**/fonts.googleapis.com/**']) {
    await page.route(host, (r) => r.fulfill({ status: 200, body: '' }));
  }
  await page.route('**://*.supabase.co/**', (r) => r.fulfill({ status: 200, body: '[]' }));
  await page.route('https://files.test/**', (r) => {
    const u = r.request().url();
    if (/\.png/.test(u)) return r.fulfill({ status: 200, contentType: 'image/png', body: PNG,
      headers: { 'access-control-allow-origin': '*' } });
    return r.fulfill({ status: 200, contentType: 'application/pdf', body: Buffer.from('%PDF-1.4\n%%EOF'),
      headers: { 'access-control-allow-origin': '*' } });
  });

  await page.goto('http://localhost:8777/nelos/nelos_dashboard.html', { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => openNew());
  await page.waitForSelector('#new-scrim:not(.hidden)');
  await page.waitForTimeout(400);
  const pick = (v) => page.evaluate((v) => { const e = document.getElementById('c-dest'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  const shown = () => page.evaluate(() => {
    const s = document.getElementById('step-problem');
    return !!s && !s.classList.contains('hidden') && s.offsetParent !== null;
  });
  const order = await page.evaluate(() => {
    const w = document.getElementById('step-who'), p = document.getElementById('step-problem');
    return !!(w && p && (w.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING));
  });
  check('the system is asked above the category', order, true);
  check('no category before a system is chosen', await shown(), false);
  await pick('scan');
  await page.waitForTimeout(200);
  check('choosing a system brings the category out', await shown(), true);
  const opts = () => page.evaluate(() => [...document.querySelectorAll('#c-problem option')].map(o => o.value).filter(v => v && v !== '__other'));
  check('it offers what that system solves', await opts(), ['Repair Maintenance Work']);
  await pick('audit');
  await page.waitForTimeout(200);
  check('another system, its own list', await opts(), ['Audit Thing']);
  await pick('');
  await page.waitForTimeout(200);
  check('emptying the system hides the category again', await shown(), false);
  await page.evaluate(() => { closeNew && closeNew(); });
  await page.evaluate(() => openNew());
  await page.waitForTimeout(300);
  check('the next open starts with no system and no category', [await page.evaluate(() => document.getElementById('c-dest').value), await shown()], ['', false]);
  check('no page errors', errs, []);
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
