/* A REFRESH STAYS WHERE YOU WERE, AND A HIGHLIGHT IS NOT A CLICK.

   The office: "for all pages, if refresh it should stay on that page. If
   highlight do not pop out anything ... if highlight just remain highlight,
   if click in only click in."

   shared/shared_page_memory.js does both, on every office page:
   1. on a RELOAD it presses again the tab buttons last pressed, in order;
      a fresh open lands where it always did, and a Save is never pressed;
   2. a mouse drag that leaves text selected does not fire the click under
      it; a plain click still does, and a drag inside a text box is untouched.

   Section 1 and 2 drive the shared file on a fixture page; section 3 drives
   the REAL Nursery Maintenance page through a reload; section 4 asserts
   every office page loads the file.

   Run with a static server on 8777 serving the repository root. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
const ROOT = path.join(__dirname, '..');
const FIX = 'http://localhost:8777/tests/fixtures/page_memory.html';
const wait = (ms) => new Promise(r => setTimeout(r, ms));

async function drag(page, fromSel, toSel) {
  const a = await page.locator(fromSel).boundingBox();
  const b = await page.locator(toSel).boundingBox();
  await page.mouse.move(a.x + 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  console.log('\n-- 1. A reload stays on the tab, a fresh open does not --');
  {
    const page = await browser.newPage();
    await page.goto(FIX);
    await page.click('text=B');
    await page.click('text=Y');
    await wait(900);
    await page.click('#late-btn');
    await page.click('#save');
    await page.reload();
    await wait(2500);
    const s = await page.evaluate(() => ({ tab: window.__tab || 'a', sub: window.__sub,
      late: !!window.__shownLate, saved: window.__saved || 0 }));
    check('the reload lands on tab B', s.tab, 'b');
    check('...and on its sub-view Y', s.sub, 'y');
    check('a tab drawn late is pressed once it appears', s.late, true);
    check('Save is never pressed again', s.saved, 0);
    await page.click('text=A');
    await wait(600);
    await page.reload(); await wait(1500);
    check('the LAST tab pressed wins', await page.evaluate(() => window.__tab), 'a');
    await page.goto('about:blank');
    await page.goto(FIX); await wait(1500);
    check('opening the page fresh lands on the first tab', await page.evaluate(() => window.__tab || 'a'), 'a');
    check('...and presses nothing', await page.evaluate(() => window.__sub), 'none');
    await page.close();
  }

  console.log('\n-- 1b. A window that was open stays open --');
  {
    const page = await browser.newPage();
    await page.goto(FIX); await wait(900);
    await page.click('text=B');
    await page.click('text=Record U7');
    await wait(700);
    await page.reload(); await wait(2500);
    const s = await page.evaluate(() => ({ tab: window.__tab, modal: window.__modal || '' }));
    check('the reload is back on tab B', s.tab, 'b');
    check('...with the record that was open, open again', s.modal, 'Record U7');
    await page.click('#mclose'); await wait(700);
    await page.reload(); await wait(2000);
    check('a window closed with the cross is not reopened', await page.evaluate(() => window.__modal || ''), '');
    await page.click('text=Record N12'); await wait(700);
    await page.keyboard.press('Escape'); await wait(600);
    await page.reload(); await wait(2000);
    check('a window closed with Esc is not reopened', await page.evaluate(() => window.__modal || ''), '');
    await page.click('#savepop'); await wait(700);
    await page.reload(); await wait(2000);
    check('a window opened by Save is never pressed again', await page.evaluate(() => window.__modal || ''), '');
    await page.click('text=Record N12'); await wait(700);
    await page.goto('about:blank'); await page.goto(FIX); await wait(2000);
    check('a fresh open opens no window', await page.evaluate(() => window.__modal || ''), '');
    await page.close();
  }

  console.log('\n-- 2. A drag that highlights text does not open the row --');
  {
    const page = await browser.newPage();
    await page.goto(FIX);
    await page.click('#cell');
    check('a plain click still opens the row', await page.evaluate(() => window.__opened || 0), 1);
    await drag(page, '#cell', '#cell');
    const r = await page.evaluate(() => ({ opened: window.__opened || 0, sel: String(window.getSelection()) }));
    check('dragging across the row selects its text', r.sel.length > 5, true);
    check('...and does NOT open it', r.opened, 1);
    await page.click('#cell');
    check('the next plain click opens it again', await page.evaluate(() => window.__opened || 0), 2);
    await drag(page, '#box', '#box');
    check('a drag inside a text box is left alone (selection works)',
      await page.evaluate(() => { const b = document.getElementById('box'); return b.selectionEnd > b.selectionStart; }), true);
    await page.close();
  }

  console.log('\n-- 3. The real Nursery Maintenance page comes back on Loading Seedlings --');
  {
    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.addInitScript(() => {
      window.Chart = class { constructor() {} update() {} destroy() {} };
      const q = () => { const p = new Proxy({}, { get(_, k) {
        if (k === 'then') return (a, b) => Promise.resolve({ data: [], error: null }).then(a, b);
        if (k === 'single' || k === 'maybeSingle') return () => Promise.resolve({ data: null, error: null });
        return () => p; } }); return p; };
      const user = { id: 'u1', email: 'a@b.c' };
      window.supabase = { createClient: () => ({ from: q, rpc: () => Promise.resolve({ data: [], error: null }),
        auth: { getUser: async () => ({ data: { user } }), getSession: async () => ({ data: { session: { user } } }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
        storage: { from: () => ({}) }, channel: () => ({ on() { return this; }, subscribe() { return this; } }),
        removeChannel: () => {} }) };
    });
    await page.route('**/shared_access.js', r => r.fulfill({ contentType: 'application/javascript', body:
      `window.MJMAccess = new Proxy({}, { get(t, k) { if (k === 'then') return undefined;
        if (k === 'permissions' || k === 'perms' || k === 'profile') return () => ({ modules: { nursery_ops: 'admin' } });
        if (k === 'user') return () => ({ id: 'u1', email: 'a@b.c' }); if (k === 'normalize') return x => x || {};
        return () => true; } });` }));
    for (const h of ['**/cdn.jsdelivr.net/**', '**/cdnjs.cloudflare.com/**', '**/fonts.googleapis.com/**', '**/fonts.gstatic.com/**'])
      await page.route(h, r => r.fulfill({ status: 200, body: '' }));
    const URL = 'http://localhost:8777/nursery_ops/nursery_ops_maintenance.html';
    await page.goto(URL);
    await page.waitForFunction(() => typeof _dbReady !== 'undefined' && _dbReady, { timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(500);
    let pressed = 'ok';
    try {
      await page.click('[onclick^="switchTab(\'payroll\'"] >> visible=true', { timeout: 5000 });
      await page.waitForTimeout(300);
      await page.click('[onclick^="switchPayrollView(\'loading_seedlings\'"] >> visible=true', { timeout: 5000 });
      await page.waitForTimeout(600);
    } catch (e) { pressed = e.message.split('\n')[0]; }
    check('Worker Activity -> Loading Seedlings pressed', pressed, 'ok');
    await page.reload();
    await page.waitForFunction(() => typeof _dbReady !== 'undefined' && _dbReady, { timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(3000);
    const s = await page.evaluate(() => ({
      tab: (document.querySelector('.tab-panel.active') || {}).id,
      view: typeof _payrollView !== 'undefined' ? _payrollView : null }));
    check('after the reload it is still Worker Activity', s.tab, 'tab-payroll');
    check('...on Loading Seedlings', s.view, 'loading_seedlings');
    check('no page errors', errs, []);
    await page.close();
  }

  console.log('\n-- 4. Every office page loads it --');
  {
    const skipDirs = ['node_modules', 'tests', 'legacy', 'demo', 'react-pilot', 'docs', 'training', '.git'];
    const missing = [];
    (function walk(d) {
      for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, f.name);
        if (f.isDirectory()) { if (!skipDirs.includes(f.name) && !f.name.startsWith('.')) walk(p); continue; }
        if (!f.name.endsWith('.html')) continue;
        if (!fs.readFileSync(p, 'utf8').includes('shared/shared_page_memory.js')) missing.push(path.relative(ROOT, p));
      }
    })(ROOT);
    check('no office page is without it', missing, []);
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
