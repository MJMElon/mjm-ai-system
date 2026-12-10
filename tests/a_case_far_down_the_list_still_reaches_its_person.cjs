/* A CASE FAR DOWN THE LIST STILL REACHES ITS PERSON.

   The office: "为什么我开case in Nelos for pre auditor 他却收不到".
   The dock read the first 60 open cases of the WHOLE company and only then
   kept the ones that are this person's. With 148 open, the Pre Nursery
   auditor's four (rows 101 and 146 to 148) were never read, so his dock was
   empty. It now reads every open case, page by page, and narrows after.

   Run: node tests/a_case_far_down_the_list_still_reaches_its_person.cjs
*/
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PORT = 8791;
const ME = 'ad177ba8-6547-441a-baf0-093fb764a9e0';
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name + '  → ' + JSON.stringify(got)); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

const CASES = [];
for (let i = 1; i <= 148; i++) {
  const mine = i === 101 || i >= 146;
  CASES.push({ id: i, case_no: 'NLS-' + String(i).padStart(4, '0'), title: 'Case ' + i,
    status: 'open', priority: 'normal', source_module: 'scan', assigned_module: mine ? 'audit' : 'nursery_ops',
    assignee_id: mine ? ME : 'someone-else', assignee_ids: [mine ? ME : 'someone-else'],
    created_at: '2026-12-0' + (1 + (i % 9)) + 'T00:00:00Z', due_date: null });
}

const FIXTURE = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<script>window.SHARED_SUPA_URL='https://test.supabase.co';window.SHARED_SUPA_KEY='anon-key';</script>
<script src="/shared/shared_nelos_dock.js"></script></body></html>`;

(async () => {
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
      user: { id: me, email: 'auditpn@x.com', user_metadata: { full_name: 'Pre Nursery Auditor' } } }));
    localStorage.setItem('nelos_dock_open', '1');
  }, ME);
  let biggestRead = 0;
  await page.route('**://*.supabase.co/**', (r) => {
    const url = new URL(r.request().url());
    const json = (b) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (url.pathname.endsWith('/nelos_cases')) {
      const lim = +(url.searchParams.get('limit') || 1000), off = +(url.searchParams.get('offset') || 0);
      biggestRead = Math.max(biggestRead, Math.min(off + lim, CASES.length));
      return json(CASES.slice(off, off + lim));
    }
    if (url.pathname.includes('shared_profiles')) return json([{ permissions: { modules: { nelos: 'normal', audit: 'normal' } } }]);
    if (url.pathname.includes('nelos_my_scope')) return json([{ primary_module: 'audit', seat_no: 2, categories: null, is_admin: false, sees_all: false, access_modules: ['audit'], has_row: true }]);
    if (url.pathname.includes('nelos_my_rights')) return json([{ may_solve: true }]);
    return json([]);
  });
  await page.route('**/__fx.html', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: FIXTURE }));
  await page.goto(`http://localhost:${PORT}/__fx.html`).catch(() => {});
  await page.waitForSelector('#nelos-dock', { state: 'attached', timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const text = await page.evaluate(() => (document.getElementById('nelos-dock') || {}).textContent || '');
  check('every open case was read, not the first 60', biggestRead, 148);
  for (const n of ['NLS-0101', 'NLS-0146', 'NLS-0147', 'NLS-0148'])
    check(n + ' (his) is on his dock', text.includes(n), true);
  check('a case that is not his is not on it', text.includes('NLS-0001'), false);
  await browser.close(); srv.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
