/* AN HQ HANDLER'S DOCK LISTS THE CASES ROUTED TO THEIR SEATS.

   The office (Joyce Yii, an HQ account that sees every case, home seat in
   Operation, an extra seat in Nursery Operation) raised NLS-0310 to Nursery
   Operation and her Nelos To Do List read "Nothing pending for you". The
   dock treated "sees every case" as "nothing is personally mine", which with
   no PIC on a case any more left an HQ handler with an empty list for ever.
   An admin or HQ account now still owns the cases routed to the seats they
   hold; one with no seat anywhere still owns nothing.

   Run: node tests/an_hq_handler_dock_lists_their_seats.cjs
*/
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PORT = 8792;
const ME = 'a0c277d9-0497-4752-9512-6875a5b99067';
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name + '  → ' + JSON.stringify(got)); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}


const C = (id, extra) => Object.assign({ id, case_no: 'NLS-' + String(id).padStart(4, '0'), title: 'Case ' + id,
  status: 'open', priority: 'normal', source_module: 'nelos', assigned_module: null, assigned_seat_no: null,
  assignee_id: null, assignee_ids: null, category: null, created_at: '2026-12-14T00:00:00Z', due_date: null }, extra);
const CASES = [
  C(310, { assigned_module: 'nursery_ops' }),                       // hers: an extra seat, no PIC
  C(311, { assigned_module: 'operation' }),                         // hers: home seat
  C(312, { assigned_module: 'scan' }),                              // a system she holds no seat in
  C(313, { assigned_module: 'nursery_ops', assignee_id: 'x', assignee_ids: ['x'] }), // named to somebody else
  C(314, { assigned_module: 'nursery_ops', assigned_seat_no: 4 }),  // pinned to another seat
];

async function run(scopeRow) {
  const srv = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/javascript' }); res.end(fs.readFileSync(file));
  }).listen(PORT);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addInitScript((me) => {
    localStorage.setItem('sb-test-auth-token', JSON.stringify({ access_token: 'tok',
      expires_at: Math.floor(Date.now() / 1000) + 86400,
      user: { id: me, email: 'hq@x.com', user_metadata: { full_name: 'Joyce Yii' } } }));
    localStorage.setItem('nelos_dock_open', '1');
  }, ME);
  await page.route('**://*.supabase.co/**', (r) => {
    const url = new URL(r.request().url());
    const json = (b) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (url.pathname.endsWith('/nelos_cases')) {
      const lim = +(url.searchParams.get('limit') || 1000), off = +(url.searchParams.get('offset') || 0);
      return json(CASES.slice(off, off + lim));
    }
    if (url.pathname.includes('shared_profiles')) return json([{ permissions: { modules: { nelos: 'admin' } } }]);
    if (url.pathname.includes('nelos_my_scope')) return json([scopeRow]);
    if (url.pathname.includes('nelos_my_rights')) return json([{ may_solve: true }]);
    return json([]);
  });
  await page.route('**/__fx.html', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: FIXTURE }));
  await page.goto(`http://localhost:${PORT}/__fx.html`).catch(() => {});
  await page.waitForSelector('#nelos-dock', { state: 'attached', timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const text = await page.evaluate(() => (document.getElementById('nelos-dock') || {}).textContent || '');
  await browser.close(); srv.close();
  return text;
}

const FIXTURE = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<script>window.SHARED_SUPA_URL='https://test.supabase.co';window.SHARED_SUPA_KEY='anon-key';</script>
<script src="/shared/shared_nelos_dock.js"></script></body></html>`;

(async () => {
  console.log('1. An HQ admin with a home seat and an extra seat');
  const t = await run({ primary_module: 'operation', seat_no: 2, categories: null, is_admin: true, sees_all: true,
    has_row: true, extra_seats: [{ module: 'nursery_ops', seat: 5 }] });
  check('NLS-0310, routed to Nursery Operation with no PIC, is on her dock', t.includes('NLS-0310'), true);
  check('NLS-0311, routed to her home system, is on her dock', t.includes('NLS-0311'), true);
  check('a system she holds no seat in is not', t.includes('NLS-0312'), false);
  check('a case named to somebody else is not', t.includes('NLS-0313'), false);
  check('a case pinned to another seat is not', t.includes('NLS-0314'), false);

  console.log('2. An HQ admin who holds no seat anywhere');
  const u = await run({ primary_module: null, seat_no: null, categories: null, is_admin: true, sees_all: true,
    has_row: true, extra_seats: [] });
  check('owns nothing: NLS-0310 is not on the dock', u.includes('NLS-0310'), false);
  check('and says so', u.includes('Nothing pending'), true);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
