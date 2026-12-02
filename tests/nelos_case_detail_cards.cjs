/* The case dialog is three cards, one per stage, each signed bottom right.
   The office asked for a case (NLS-0081) to read as what was asked, how it
   was solved and who closed it, each with its own "... by" in one corner,
   and for "Baki 3,000 · Pilihan pokok inang 400 · Baki akhir 2,600" to be
   three lines rather than one string.

   Run: NODE_PATH=/opt/node22/lib/node_modules node tests/nelos_case_detail_cards.cjs
   with a static server on 8777 serving the repository root. SHOT=/dir draws it. */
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
      nelos_modules: [{ key: 'audit', label: 'Audit Portal', active: true, sort_order: 1 }],
      nelos_handlers: [{ user_id: 'u1', full_name: 'Elon Ting', email: 'e@m', primary_module: 'audit', seat_no: 1 }],
      nelos_categories: [], nelos_routes: [], nelos_cases: [c]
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
  await page.waitForSelector('.thumb-btn, [data-act]', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800);
  await page.evaluate((c) => openView(c), CASE);
  await page.waitForSelector('#view-scrim:not(.hidden)');
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#view-scrim .v-card:not(.hidden)')];
    const by = cards.map(c => { const b = c.querySelector('.s-case-by'); return b ? b.textContent.trim().split(' ')[0] + ' ' + b.textContent.trim().split(' ')[1] : null; });
    const align = cards.map(c => getComputedStyle(c.querySelector('.s-case-by')).textAlign);
    const parts = [...document.querySelectorAll('#v-case .s-part')].map(p => [...p.children].map(x => x.textContent));
    const heads = cards.map(c => c.querySelector('.v-card-h').textContent.trim());
    return { n: cards.length, heads, by, align, parts };
  });
  check('three cards: details, solved, closed', r.heads, ['Case details', 'How it was solved', 'Closed']);
  check('each card is signed in the same words', r.by, ['Created by', 'Solved by', 'Closed by']);
  check('every signature sits on the right', r.align, ['right', 'right', 'right']);
  check('a date is not split into a label and a year', r.parts.slice(3), [['Akbar'], ['28 Nov 2026']]);
  check('the batch figures are one line each', r.parts.slice(0, 3),
        [['Baki', '3,000 (12.0%)'], ['Pilihan pokok inang', '400 (300 + 100)'], ['Baki akhir', '2,600 (10.4%)']]);
  if (process.env.SHOT) {
    await page.screenshot({ path: process.env.SHOT + '/case_desk.png', fullPage: false });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: process.env.SHOT + '/case_phone.png' });
  }
  check('no page errors', errs, []);
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
