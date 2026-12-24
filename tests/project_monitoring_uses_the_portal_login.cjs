/* PROJECT MONITORING SYSTEM signs nobody in. It reads the portal's login.
 *
 * The tracker it was built from had a "Signed in as" dropdown: anybody
 * picked any name, and until somebody was made Admin everybody was one.
 * As a module of the MJM AI system it has the portal's own login instead
 * (shared_profiles), and this drives the real pms/pms_dashboard.html with a
 * stubbed database to hold it to that:
 *
 *   - a login with no `pms` level is sent back to the portal and draws nothing
 *   - THERE IS NO TEAM LIST. The people are the staff accounts holding the
 *     module on User Access, and they are who a task is assigned to
 *   - what a person holds there is their level on EVERY tab: Admin is
 *     Admin, Normal is view only
 *   - Settings -> User access opens or closes one tab for one person, by
 *     E-MAIL, whatever case it was keyed in, and saves only the difference
 *   - A NAME IS NEVER A LOGIN. A profile's full name is the one thing its
 *     owner can edit, so somebody named like another is still themselves
 *   - a module Admin can have a tab closed, and never Settings
 *   - the data is the portal's own tables, pms_*, and nothing else
 *   - the hub tile is hidden until granted, and User Access can grant it
 *
 * Run: NODE_PATH=/opt/node22/lib/node_modules node tests/project_monitoring_uses_the_portal_login.cjs
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require((process.env.NODE_PATH || '/opt/node22/lib/node_modules') + '/playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

/* A stub that APPLIES what it is sent and records it. One that swallowed a
   write would sign off whatever the page sent, and one that answered every
   table with the same rows could not tell pms_tasks from tasks. */
const FAKE_SUPABASE = `
window.__READS = []; window.__WRITES = [];
window.supabase = { createClient: function () {
  function builder(table) {
    var b = { _eq: {} };
    ['or','not','gt','gte','lt','lte','ilike','order','limit','in','range','neq','is']
      .forEach(function (m) { b[m] = function () { return b; }; });
    b.select = function () { b._sel = true; return b; };
    b.eq = function (c, v) { b._eq[c] = v; return b; };
    b.single = b.maybeSingle = function () { b._one = true; return b; };
    b.upsert = function (row) { b._op = 'upsert'; b._row = row; return b; };
    b.update = function (row) { b._op = 'update'; b._row = row; return b; };
    b.delete = function () { b._op = 'delete'; return b; };
    b.insert = function (row) { b._op = 'upsert'; b._row = row; return b; };
    function rowsOf() { var R = window.__ROWS; return R[table] || (R[table] = []); }
    function match(r) { for (var k in b._eq) if (String(r[k]) !== String(b._eq[k])) return false; return true; }
    b.then = function (res, rej) {
      var rows = rowsOf(), out;
      if (!b._op) {
        window.__READS.push(table);
        if (table === 'shared_profiles' && b._eq.id) rows = [window.__FAKE_PROFILE];
        var got = rows.filter(match);
        out = { data: b._one ? (got[0] || null) : got, error: null };
      } else {
        window.__WRITES.push({ table: table, op: b._op, row: b._row, eq: b._eq });
        if (b._op === 'upsert') {
          var i = rows.findIndex(function (r) { return r.id === b._row.id; });
          if (i < 0) rows.push(b._row); else rows[i] = Object.assign({}, rows[i], b._row);
          out = { data: [b._row], error: null };
        } else if (b._op === 'update') {
          var hit = rows.filter(match); hit.forEach(function (r) { Object.assign(r, b._row); });
          out = { data: hit.map(function (r) { return { id: r.id }; }), error: null };
        } else {
          var gone = rows.filter(match); window.__ROWS[table] = rows.filter(function (r) { return !match(r); });
          out = { data: gone.map(function (r) { return { id: r.id }; }), error: null };
        }
      }
      return Promise.resolve(out).then(res, rej);
    };
    return b;
  }
  return {
    from: builder,
    // A function nobody installed answers the way PostgREST does: an error, never a throw.
    rpc: function (name) { window.__READS.push('rpc:' + name); var f = (window.__RPC || {})[name];
      return Promise.resolve(f ? { data: f, error: null } : { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }); },
    channel: function () { var c = { on: function(){return c;}, subscribe: function(){return c;} }; return c; },
    removeChannel: function () {},
    auth: {
      getSession: function () { return Promise.resolve({ data: { session: window.__FAKE_SESSION }, error: null }); },
      getUser: function () { return Promise.resolve({ data: { user: window.__FAKE_SESSION && window.__FAKE_SESSION.user }, error: null }); },
      // The hub gates its tiles INSIDE this callback. A stub that never fires it leaves the
      // hub with no profile, which fails open, and every tile check then passes for nothing.
      onAuthStateChange: function (cb) { setTimeout(function () { cb(window.__FAKE_SESSION ? 'SIGNED_IN' : 'SIGNED_OUT', window.__FAKE_SESSION); }, 0);
        return { data: { subscription: { unsubscribe: function () {} } } }; },
      signOut: function () { return Promise.resolve({ error: null }); }
    }
  };
} };`;

const TABS = ['overview', 'board', 'timeline', 'list', 'requests', 'value', 'settings'];
const lv = (base, over) => Object.assign(Object.fromEntries(TABS.map((k) => [k, base])), over || {});
// What Settings keeps: only the tabs that differ from a person's module level, by e-mail.
const TEAM = [
  // Tasks opened to Admin for her, and Settings opened to view: a Normal login does not see Settings by itself
  { email: 'ruth@mjm.test', access: { list: 'Admin', settings: 'Normal' } },
  { email: 'closed@mjm.test', access: { board: 'None', settings: 'None' } },
  // a row from when this was a list of names: no login, so it ties to nobody
  { id: 'm9', name: 'Old Name', email: '', access: lv('Admin') },
];
const ROWS = () => ({
  pms_settings: [{ id: 'config', projects: [{ id: 'p1', name: 'Nursery', code: 'N', start: '2026-03-22', duration: 365, modules: [] }],
    priorities: ['High', 'Medium', 'Low'], types: ['Web', 'Mobile'], team: JSON.parse(JSON.stringify(TEAM)) }],
  pms_tasks: [
    { id: 't001', project: 'Nursery', type: 'Web', name: 'Batch Report from the portal tables', priority: 'High', status: 'In Progress',
      assignees: ['Ruth Wong'], start_date: '2026-11-01', due_date: '2026-11-20', end_date: null, sort_order: 1 },
    // the office's own long row: a project path and three people, which used to push the dates off the screen
    { id: 't002', project: 'Nursery', module: 'Machinery Admin & Operation System', sub: 'Machinery Maintenance System', type: 'Web',
      name: 'Machinery CMMS - monthly SMU record', priority: 'Low', status: 'Complete',
      assignees: ['Ruth Wong', 'Coco Lau', 'The Boss'], start_date: '2026-10-12', due_date: '2026-10-16', end_date: '2026-10-12', sort_order: 2 },
  ],
  pms_task_requests: [],
  // what a read of everybody's profile hands back: two holding the module, one member of
  // staff who does not, and a customer whose row says she does
  shared_profiles: [
    { email: 'Coco@MJM.test', full_name: 'Coco Lau', user_type: 'system', permissions: { modules: { pms: 'admin' } } },
    { email: 'ruth@mjm.test', full_name: 'Ruth Wong', user_type: 'system', permissions: { modules: { pms: 'normal' } } },
    { email: 'ken@mjm.test', full_name: 'Ken Tan', user_type: 'system', permissions: { modules: { operation: 'admin', pms: 'none' } } },
    { email: 'buyer@farm.test', full_name: 'A Customer', user_type: 'customer', permissions: { modules: { pms: 'admin' } } },
  ],
});

let fails = 0;
function is(got, want, msg) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log((ok ? 'pass  ' : 'FAIL  ') + msg + (ok ? '' : '\n        got  ' + JSON.stringify(got) + '\n        want ' + JSON.stringify(want)));
}

async function open(browser, port, who, file, rows, rpc) {
  const page = await browser.newPage();
  // Catch-all FIRST: routes match in reverse registration order.
  await page.route('**/*', (r) => {
    const u = r.request().url();
    if (u.startsWith('http://localhost:' + port)) return r.continue();
    return r.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  await page.route('**cdn.jsdelivr.net/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_SUPABASE }));
  await page.addInitScript(({ who, rows, rpc }) => {
    const user = { id: 'u1', email: who.email, user_metadata: { full_name: who.name } };
    window.__FAKE_SESSION = { access_token: 'x', user };
    window.__FAKE_PROFILE = { id: 'u1', email: who.email, full_name: who.name, user_type: 'system',
      permissions: { modules: Object.assign({ operation: 'normal' }, who.pms ? { pms: who.pms } : {}) } };
    window.__ROWS = rows; window.__RPC = rpc || null;
    window.alert = () => {}; window.confirm = () => true;
  }, { who, rows: rows || ROWS(), rpc });
  await page.goto('http://localhost:' + port + '/' + (file || 'pms/pms_dashboard.html'), { waitUntil: 'domcontentloaded' });
  return page;
}
// What the page looks like once it has drawn, or 'never drew' -- a missing
// element must fail the check underneath by name, not time out.
async function drawn(page) {
  try { await page.waitForFunction(() => !document.body.hasAttribute('data-boot') && document.querySelector('#who') && document.querySelector('#who').textContent, null, { timeout: 4000 }); }
  catch (e) { return null; }
  await page.waitForTimeout(250);
  // In the order the access rules name them, not the order the bar draws them: the request button sits above the list.
  const d = await page.evaluate(() => ({
    who: document.querySelector('#who').textContent,
    tabs: [...document.querySelectorAll('nav.tabs button[data-view]')].filter((b) => !b.hidden).map((b) => b.dataset.view),
  }));
  d.tabs = TABS.filter((t) => d.tabs.includes(t));
  return d;
}
const go = (page, view) => page.evaluate((v) => document.querySelector('nav.tabs button[data-view="' + v + '"]').click(), view);

(async () => {
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch();

  console.log('\n1. A login the portal has not given the module to');
  {
    const page = await open(browser, port, { email: 'coco@mjm.test', name: 'Coco Lau' });
    await page.waitForURL(/index\.html/, { timeout: 5000 }).catch(() => {});
    is(/\/index\.html/.test(page.url()), true, 'is sent back to the portal');
    await page.close();
    // Named like the Team admin and linked like her, with no module: still nothing.
    const p2 = await open(browser, port, { email: 'coco@mjm.test', name: 'Coco Lau' });
    const seen = await p2.evaluate(() => (window.__READS || []).filter((t) => /^pms_/.test(t)));
    is(seen, [], 'and reads none of the module tables on the way');
    await p2.close();
  }

  const paNames = (page) => page.evaluate(() => [...document.querySelectorAll('#v-settings .pa-row .pa-name')].map((n) => n.firstChild.textContent));
  const picks = (page) => page.evaluate(() => [...document.querySelectorAll('#fPerson option')].map((o) => o.value).filter(Boolean));
  const openPerson = (page, name) => page.evaluate((name) => { const r = [...document.querySelectorAll('#v-settings .pa-row')].find((x) => x.querySelector('.pa-name').firstChild.textContent === name);
    if (!r) return 'no row for ' + name; r.click(); return 'open'; }, name);
  const setTab = (page, label, v) => page.evaluate(({ label, v }) => { const s = document.querySelector('.access-sheet select[aria-label="' + label + ' access"]');
    if (!s) return 'no ' + label + ' select'; if (s.disabled) return 'disabled'; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return 'set'; }, { label, v });
  const press = (page, sel, re) => page.evaluate(({ sel, re }) => { const b = [...document.querySelectorAll(sel)].find((x) => new RegExp(re, 'i').test(x.textContent)); if (!b) return 'no button'; b.click(); return 'pressed'; }, { sel, re });
  const teamWrites = (page) => page.evaluate(() => window.__WRITES.filter((x) => x.table === 'pms_settings').map((x) => ({ op: x.op, id: x.row.id, team: x.row.team })));

  console.log('\n2. A module Admin, and who the people are');
  {
    const page = await open(browser, port, { email: 'boss@mjm.test', name: 'The Boss', pms: 'admin' });
    const d = await drawn(page);
    is(d && d.who, 'The Boss', 'is named from the portal profile, with no name to pick');
    is(await page.locator('select#who').count(), 0, 'there is no "Signed in as" dropdown at all');
    is(d && d.tabs, TABS, 'has every tab');
    is(await page.title(), 'Project Monitoring System', 'the page is called Project Monitoring System');
    await go(page, 'list'); await page.waitForTimeout(200);
    is(await page.locator('#v-list').innerText().then((t) => t.includes('BATCH REPORT FROM THE PORTAL TABLES')), true, 'the task list is read from pms_tasks, the name in capital letters');
    is(await page.locator('#addBtn').isVisible(), true, 'and may add a task');
    // The task list fits a laptop: the project path and the people wrap, so nothing runs off the right edge.
    await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(150);
    const fit = await page.evaluate(() => { const w = document.querySelector('#v-list .tablewrap'); if (!w) return 'no table';
      const row = [...w.querySelectorAll('tbody tr')].find((r) => /SMU/.test(r.textContent));
      const proj = row && row.querySelector('td.proj'), who = row && row.querySelector('td.who');
      return { over: w.scrollWidth - w.clientWidth, projWraps: !!proj && getComputedStyle(proj).whiteSpace === 'normal',
        names: who ? [...who.querySelectorAll('span')].map((x) => x.textContent) : 'no who cell',
        whoText: who && who.textContent.trim(), whoLines: who ? Math.round(who.getBoundingClientRect().height) > 40 : null }; });
    is(fit.over, 0, 'at 1280 wide the task list needs no sideways scroll');
    is(fit.projWraps, true, 'the project path wraps');
    is(fit.names, ['Ruth Wong,', 'Coco Lau,', 'The Boss'], 'each assignee is its own piece, so a break falls between names');
    is(fit.whoText, 'Ruth Wong, Coco Lau, The Boss', 'and still reads as the same list');
    is(fit.whoLines, true, 'three people take more than one line');
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '_list.png') });
    await page.setViewportSize({ width: 1400, height: 900 });
    const reads = await page.evaluate(() => [...new Set(window.__READS)].sort());
    is(reads.filter((t) => t !== 'shared_profiles' && !/^rpc:/.test(t)), ['pms_settings', 'pms_task_requests', 'pms_tasks'], 'only the pms_ tables are read');
    is(await picks(page), ['Coco Lau', 'Ruth Wong', 'The Boss'], 'the assignees are whoever holds the module: not the staff without it, never the customer');

    // SHOT=/path.png draws the page as the office sees it: a check cannot read a layout.
    await go(page, 'settings'); await page.waitForTimeout(250);
    if (process.env.SHOT) { await page.setViewportSize({ width: 1400, height: 1100 }); await page.waitForTimeout(200); await page.screenshot({ path: process.env.SHOT, fullPage: true }); }
    const set = await page.evaluate(() => ({
      panels: [...document.querySelectorAll('#v-settings .panel > h2')].map((h) => h.textContent).filter((t) => /team|user access/i.test(t)),
      logins: document.querySelectorAll('#v-settings select[aria-label$="MJM AI login"], #v-settings input[type="email"]').length }));
    is(set, { panels: ['User access'], logins: 0 }, 'Settings has User access and no Team panel, and no login to pick');
    is(await paNames(page), ['Coco Lau', 'Ruth Wong', 'The Boss'], 'User access lists the same people');
    const tags = await page.evaluate(() => [...document.querySelectorAll('#v-settings .pa-row .pa-def')].map((n) => n.textContent));
    is(tags, ['Admin on User Access', 'Normal on User Access · changed here', 'Admin on User Access'], 'each with what they hold on User Access, and whether a tab was changed here');
    await page.close();
  }

  console.log('\n2b. The people come from pms_people() where it is installed');
  {
    // A login that may read nobody else's profile: the table hands back nothing useful, the function answers.
    const rows = ROWS(); rows.shared_profiles = [];
    const page = await open(browser, port, { email: 'ruth@mjm.test', name: 'Ruth Wong', pms: 'normal' }, null, rows,
      { pms_people: [{ email: 'Coco@MJM.test', full_name: 'Coco Lau', level: 'admin' }, { email: 'ruth@mjm.test', full_name: 'Ruth Wong', level: 'normal' }] });
    await drawn(page);
    is(await picks(page), ['Coco Lau', 'Ruth Wong'], 'the list is the function answer, this login not listed twice');
    await page.close();
  }

  console.log('\n3. A Normal login with tabs changed for it, found by e-mail');
  {
    const page = await open(browser, port, { email: 'Ruth@MJM.test', name: 'Ruth Wong', pms: 'normal' });
    const d = await drawn(page);
    is(d && d.tabs, TABS, 'Settings is opened for her, whatever case her e-mail was keyed in');
    await go(page, 'list'); await page.waitForTimeout(200);
    is(await page.locator('#addBtn').isVisible(), true, 'and Tasks is opened to Admin for her');
    await page.close();
  }

  console.log('\n4. A Normal login nobody has changed anything for');
  {
    const page = await open(browser, port, { email: 'new@mjm.test', name: 'New Starter', pms: 'normal' });
    const d = await drawn(page);
    is(d && d.who, 'New Starter', 'is named from the portal profile');
    is(d && d.tabs, TABS.filter((t) => t !== 'settings'), 'views every tab but Settings, which is hidden from a Normal login');
    await go(page, 'list'); await page.waitForTimeout(200);
    is(await page.locator('#addBtn').isVisible(), false, 'and cannot add a task');
    // ... but may change the STATUS of one that is already there, on the Task list, and nothing else
    // (the office: "non-admin only can change task list's task status, other things remain noneditable").
    await page.evaluate(() => [...document.querySelectorAll('#v-list tbody tr')].find((r) => r.textContent.includes('BATCH REPORT FROM THE PORTAL TABLES')).click()); await page.waitForTimeout(200);
    const sh = () => page.evaluate(() => { const s = document.querySelector('#sheetRoot .sheet'); if (!s) return 'no sheet';
      return { status: [...s.querySelectorAll('.statusbtns button')].every((x) => !x.disabled),
        boxes: s.querySelectorAll('.fields input, .fields select, .fields textarea').length,
        save: [...s.querySelectorAll('footer button')].some((x) => /save changes/i.test(x.textContent)),
        del: [...s.querySelectorAll('footer button')].some((x) => /delete/i.test(x.textContent)) }; });
    is(await sh(), { status: true, boxes: 0, save: false, del: false }, 'opens a task on the Task list with the status buttons live and every other field read only, no Save and no Delete');
    await page.evaluate(() => { [...document.querySelectorAll('#sheetRoot .statusbtns button')].find((x) => x.dataset.s === 'Complete').click(); });
    await page.waitForTimeout(300);
    const tw = await page.evaluate(() => window.__WRITES.filter((x) => x.table === 'pms_tasks').map((x) => ({ op: x.op, id: x.eq && x.eq.id, status: x.row.status, cols: Object.keys(x.row).sort() })));
    is(tw.map((x) => ({ op: x.op, id: x.id, status: x.status })), [{ op: 'update', id: 't001', status: 'Complete' }], 'pressing a status is an UPDATE of that task, and nothing was inserted');
    is((tw[0] || {}).cols.filter((c) => !['status', 'start_date', 'end_date', 'cancelled_date', 'updated_at', 'updated_by'].includes(c)), [], 'and it sends the status and its own dates, no other field');
    // Every other tab is view only for a Normal login: the Board card opens read only and cannot be dragged.
    await go(page, 'board'); await page.waitForTimeout(200);
    await page.evaluate(() => document.querySelector('#v-board .card').click()); await page.waitForTimeout(200);
    is(await page.evaluate(() => { const s = document.querySelector('#sheetRoot .sheet'); if (!s) return 'no sheet';
      return { status: [...s.querySelectorAll('.statusbtns button')].every((x) => x.disabled),
        boxes: s.querySelectorAll('.fields input, .fields select, .fields textarea').length }; }),
      { status: true, boxes: 0 }, 'a task opened from the Board is view only, status included');
    is(await page.evaluate(() => { const c = document.querySelector('#v-board .card'); return !!c && c.draggable; }), false, 'and its card cannot be dragged');
    await go(page, 'list'); await page.waitForTimeout(200);
    const typed = await page.evaluate(() => { location.hash = '#settings'; return true; });
    await page.reload({ waitUntil: 'domcontentloaded' }); await drawn(page);
    is(await page.evaluate(() => document.querySelector('#v-settings').hidden), true, 'typing the Settings address does not open it either');
    await page.close();
  }

  console.log('\n5. A name is never a login');
  {
    // Ruth Wong has Tasks opened to Admin. This login is CALLED Ruth Wong and is somebody else.
    const page = await open(browser, port, { email: 'someone.else@mjm.test', name: 'Ruth Wong', pms: 'normal' });
    const d = await drawn(page);
    is(d && d.tabs.includes('settings'), false, 'a login named like her does not get the Settings opened for her');
    await go(page, 'list'); await page.waitForTimeout(200);
    is(await page.locator('#addBtn').isVisible(), false, 'nor her right to add a task');
    await page.close();
  }

  console.log('\n5b. A module Admin can have a tab closed, and never Settings');
  {
    const page = await open(browser, port, { email: 'closed@mjm.test', name: 'Closed Admin', pms: 'admin' });
    const d = await drawn(page);
    is(d && d.tabs, TABS.filter((t) => t !== 'board'), 'Board is closed as saved; Settings stays open though the saved row closes it');
    await go(page, 'settings'); await page.waitForTimeout(250);
    is(await openPerson(page, 'Closed Admin'), 'open', 'their own row opens');
    is(await setTab(page, 'Settings', 'None'), 'disabled', 'and Settings cannot be closed on a module Admin');
    await page.close();
  }

  console.log('\n6. Saving Settings keeps only the difference, in the portal table');
  {
    const page = await open(browser, port, { email: 'boss@mjm.test', name: 'The Boss', pms: 'admin' }, 'pms/pms_dashboard.html#settings');
    await drawn(page);
    is(await openPerson(page, 'Ruth Wong'), 'open', 'a person is opened from User access');
    is(await setTab(page, 'Value analysis', 'None'), 'set', 'and one tab is closed for her');
    await press(page, '.access-sheet footer button', '^save'); await page.waitForTimeout(400);
    is(await teamWrites(page), [{ op: 'upsert', id: 'config', team: [
      { email: 'closed@mjm.test', access: { board: 'None', settings: 'None' } },
      { email: 'ruth@mjm.test', access: { list: 'Admin', value: 'None', settings: 'Normal' } }] }],
      'one save of pms_settings/config: her three changed tabs, somebody not on the list left as saved, the nameless row gone');

    await page.evaluate(() => { window.__WRITES.length = 0; });
    is(await openPerson(page, 'Ruth Wong'), 'open', 'opened again');
    is(await press(page, '.access-sheet .acts button', 'follow user access'), 'pressed', 'Follow User Access');
    await press(page, '.access-sheet footer button', '^save'); await page.waitForTimeout(400);
    is(await teamWrites(page), [{ op: 'upsert', id: 'config', team: [{ email: 'closed@mjm.test', access: { board: 'None', settings: 'None' } }] }],
      'puts her back on her module level, and nothing is kept for her at all');
    await page.close();
  }

  console.log('\n6b. The side bar');
  {
    const page = await open(browser, port, { email: 'boss@mjm.test', name: 'The Boss', pms: 'admin' });
    await page.setViewportSize({ width: 1400, height: 520 });
    await drawn(page);
    const SHORT = { width: 1400, height: 520 }, TALL = { width: 1400, height: 900 };
    const sb = await page.evaluate(() => {
      const nav = document.querySelector('nav.tabs.side'); if (!nav) return 'no side bar';
      const txt = (b) => b.firstChild.textContent.trim();
      const groups = [...nav.querySelectorAll('.side-mid .side-group')].map((g) => [g.querySelector('.side-title').textContent, [...g.querySelectorAll('button')].map(txt)]);
      const foot = nav.querySelector('.side-foot'), mid = nav.querySelector('.side-mid'), top = nav.querySelector('.side-top');
      const r = (e) => e.getBoundingClientRect();
      const gs = [...mid.querySelectorAll('.side-group')], bs = [...gs[0].querySelectorAll('button')];
      const sel = nav.querySelector('button[aria-selected="true"]'), other = nav.querySelector('button[aria-selected="false"]');
      return { groups, foot: [...foot.querySelectorAll('button')].map(txt), portal: !!top.querySelector('a.back') && !foot.querySelector('a.back'),
        column: r(nav).width < 300 && r(nav).height >= window.innerHeight - 1,
        groupGap: Math.round(r(gs[1]).top - r(gs[0]).bottom), rowGap: Math.round(r(bs[1]).top - r(bs[0]).bottom),
        selBg: getComputedStyle(sel).backgroundColor !== getComputedStyle(other).backgroundColor,
        midScrolls: getComputedStyle(mid).overflowY, footAtBottom: Math.round(r(foot).bottom) === window.innerHeight, topAtTop: Math.round(r(top).top) === 0 };
    });
    is(sb.groups, [['Overview', ['Dashboard', 'Board', 'Timeline']], ['Task', ['Task list', 'Task Request Status', 'Value analysis']]], 'two groups, each under its own title, Task Request Status under Task');
    is([sb.foot, sb.portal], [['Settings'], true], 'Settings is at the foot, and the way back to the portal is in the top part, which never scrolls');
    is([sb.column, sb.topAtTop, sb.footAtBottom, sb.midScrolls], [true, true, true, 'auto'], 'a column the height of the window: top and foot stay put, the middle scrolls');
    is(sb.groupGap >= sb.rowGap * 4 && sb.groupGap >= 16, true, 'the gap between groups is far wider than the gap between entries (' + sb.groupGap + ' against ' + sb.rowGap + ')');
    is(sb.selBg, true, 'the open entry wears a block the others do not');
    await go(page, 'value'); await page.waitForTimeout(150);
    is(await page.evaluate(() => [document.querySelector('nav.tabs button[aria-selected="true"]').dataset.view, document.querySelector('#v-value').hidden]), ['value', false], 'pressing an entry opens its view');
    // + Request a task opens the form in a WINDOW, from any tab, and is not a tab itself.
    await page.setViewportSize(TALL);
    await go(page, 'board'); await page.waitForTimeout(150);
    await page.evaluate(() => { const b = document.querySelector('.side-top #reqBtn'); if (b) b.click(); });
    await page.waitForTimeout(350);   // the window eases in, so it is measured once it has arrived
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '_window.png') });
    const cta = await page.evaluate(() => { const b = document.querySelector('.side-top #reqBtn'); if (!b) return 'no request button';
      const w = document.querySelector('#sheetRoot .reqwin'); const r = w && w.getBoundingClientRect();
      return { text: b.textContent.replace(/\s+/g, ' ').trim(), shown: !b.hidden, tab: b.hasAttribute('data-view'),
        window: !!(w && w.querySelector('#r-name')), scrim: !!document.querySelector('#sheetRoot .scrim'),
        centred: !!r && Math.abs((r.left + r.right) / 2 - innerWidth / 2) < 2 && Math.abs((r.top + r.bottom) / 2 - innerHeight / 2) < 2,
        stayed: !document.querySelector('#v-board').hidden, onPage: !!document.querySelector('#v-requests .reqform') }; });
    is(cta, { text: '+ Request a task', shown: true, tab: false, window: true, scrim: true, centred: true, stayed: true, onPage: false },
      'it opens the form in a centred window over the tab that was open, and the form is no longer on a page');
    // Shut half way through, it keeps what was typed. Submitted, it writes one request, shuts, and a paper aeroplane
    // flies to Task Request Status, which is then marked as where it landed.
    const sent = await page.evaluate(async () => {
      const q = (s) => document.querySelector('#sheetRoot .reqwin ' + s);
      const set = (e, val, ev) => { e.value = val; e.dispatchEvent(new Event(ev, { bubbles: true })); };
      set(q('#r-name'), 'Stock card for the store', 'input');
      document.querySelector('#sheetRoot .scrim').click();
      const shut = !document.querySelector('#sheetRoot .reqwin');
      document.querySelector('#reqBtn').click();
      const kept = q('#r-name') && q('#r-name').value;
      set(q('#f-project'), 'Nursery', 'change');
      const send = [...document.querySelectorAll('#sheetRoot .reqform-foot button')].find((b) => /submit task request/i.test(b.textContent));
      if (!send) return 'no submit button';
      send.click(); await new Promise((r) => setTimeout(r, 200));
      const plane = !!document.querySelector('svg.paperplane'), closed = !document.querySelector('#sheetRoot .reqwin');
      await new Promise((r) => setTimeout(r, 1500));
      const target = document.querySelector('nav.tabs button[data-view="requests"]');
      const w = window.__WRITES.filter((x) => x.table === 'pms_task_requests').map((x) => [x.row.data.name, x.row.data.project, x.row.data.status, x.row.data.requestedBy]);
      return { shut, kept, w, closed, plane, planeGone: !document.querySelector('svg.paperplane'), landed: target.classList.contains('landed'),
        badge: (target.querySelector('#reqCount') || {}).textContent, stayed: !document.querySelector('#v-board').hidden };
    });
    is(sent, { shut: true, kept: 'Stock card for the store', w: [['STOCK CARD FOR THE STORE', 'Nursery', 'Pending', 'The Boss']], closed: true, plane: true, planeGone: true, landed: true, badge: '1', stayed: true },
      'what was typed survives the window being shut; Submit writes one request, shuts the window and flies a paper aeroplane to Task Request Status');
    await page.waitForTimeout(1000);
    await page.evaluate(() => document.querySelector('#reqBtn').click());
    is(await page.evaluate(() => document.querySelector('#sheetRoot .reqwin #r-name').value), '', 'and the next request starts from an empty form');
    if (process.env.SHOT) {   // a frame of the flight: a check cannot say whether it looks like an aeroplane
      await page.evaluate(() => { const q = (s) => document.querySelector('#sheetRoot .reqwin ' + s), set = (e, val, ev) => { e.value = val; e.dispatchEvent(new Event(ev, { bubbles: true })); };
        set(q('#r-name'), 'A second one', 'input'); set(q('#f-project'), 'Nursery', 'change');
        [...document.querySelectorAll('#sheetRoot .reqform-foot button')].find((b) => /submit/i.test(b.textContent)).click(); });
      await page.waitForTimeout(330); await page.screenshot({ path: process.env.SHOT.replace('.png', '_plane.png') });
      await page.waitForTimeout(330); await page.screenshot({ path: process.env.SHOT.replace('.png', '_plane2.png') });
      await page.waitForTimeout(1400); await page.evaluate(() => document.querySelector('#reqBtn').click());
    }
    await page.keyboard.press('Escape');
    await go(page, 'requests'); await page.waitForTimeout(150);
    is(await page.evaluate(() => [document.querySelector('#v-requests h2').textContent, !!document.querySelector('#v-requests .seg'), document.querySelector('#v-requests').innerText.includes('STOCK CARD FOR THE STORE')]),
      ['Task Request Status', true, true], 'Task Request Status is the list of requests, with the one just sent on it');
    if (process.env.SHOT) { await page.setViewportSize({ width: 1400, height: 900 }); await go(page, 'overview'); await page.waitForTimeout(200); await page.screenshot({ path: process.env.SHOT.replace('.png', '_side.png') }); }
    await page.close();
    // A login with every entry of a group closed sees no title over nothing.
    const rows = ROWS(); rows.pms_settings[0].team.push({ email: 'few@mjm.test', access: { list: 'None', requests: 'None', value: 'None' } });
    const p2 = await open(browser, port, { email: 'few@mjm.test', name: 'Few Tabs', pms: 'normal' }, null, rows);
    await drawn(p2);
    is(await p2.evaluate(() => { const b = document.querySelector('#reqBtn'); return b ? b.hidden : 'no button'; }), true, 'a login with Task requests closed is offered no request button');
    is(await p2.evaluate(() => [...document.querySelectorAll('nav.tabs .side-group')].filter((g) => !g.hidden).map((g) => g.querySelector('.side-title').textContent)), ['Overview'], 'a group with nothing left in it is not drawn');
    await p2.close();
  }

  console.log('\n7. The source');
  {
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/<!--[\s\S]*?-->/g, '');
    const app = strip(fs.readFileSync(path.join(ROOT, 'pms/pms_app.js'), 'utf8'));
    const html = strip(fs.readFileSync(path.join(ROOT, 'pms/pms_dashboard.html'), 'utf8'));
    is(/createClient|SUPABASE_CONFIG|persistSession/.test(app), false, 'the app opens no database connection of its own');
    is(/localStorage\.(get|set)Item\(\s*["']pm\.me/.test(app) || /pm\.me/.test(app), false, 'and remembers no picked name');
    is(/sb\.from\(\s*table\s*\)/.test(app), false, 'no read or write goes to an unprefixed table');
    is(/SHARED_SUPA_URL/.test(html) && /MJMAccess\.load/.test(html) && /shared_staff_gate\.js/.test(html), true,
      'the page uses the portal project, MJMAccess and the staff gate');
    is(['Cache-Control', 'Pragma', 'Expires'].every((m) => html.includes('http-equiv="' + m + '"')), true, 'and carries the three no-cache metas');

    const hub = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const tile = (hub.match(/<a class="module-card"[^>]*data-module="pms"[^>]*>/) || [''])[0];
    is(/href="pms\/pms_dashboard\.html"/.test(tile), true, 'the hub has the tile');
    is(/data-module-open/.test(tile), false, 'hidden until granted: no data-module-open');
    const ua = fs.readFileSync(path.join(ROOT, 'user_access.html'), 'utf8');
    const mods = (ua.match(/const MODULES = \[([^\]]*)\]/) || ['', ''])[1];
    is(/'pms'/.test(mods) && /id="d-mod-pms"/.test(ua), true, 'and User Access can grant it');
  }

  console.log('\n7b. Nothing is preset in code');
  {
    // A database nobody has keyed anything into: no settings row, no task.
    const page = await browser.newPage();
    await page.route('**/*', (r) => r.request().url().startsWith('http://localhost:' + port) ? r.continue() : r.fulfill({ status: 200, body: '' }));
    await page.route('**cdn.jsdelivr.net/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_SUPABASE }));
    await page.addInitScript(() => {
      window.__FAKE_SESSION = { access_token: 'x', user: { id: 'u1', email: 'boss@mjm.test', user_metadata: {} } };
      window.__FAKE_PROFILE = { id: 'u1', email: 'boss@mjm.test', full_name: 'The Boss', user_type: 'system', permissions: { modules: { pms: 'admin' } } };
      window.__ROWS = { pms_settings: [], pms_tasks: [], pms_task_requests: [], shared_profiles: [] };
    });
    await page.goto('http://localhost:' + port + '/pms/pms_dashboard.html#settings', { waitUntil: 'domcontentloaded' });
    const d = await drawn(page);
    is(!!d, true, 'an empty database still draws');
    const got = await page.evaluate(() => ({
      projects: [...document.querySelectorAll('#fProject option')].map((o) => o.value).filter(Boolean),
      people: [...document.querySelectorAll('#fPerson option')].map((o) => o.value).filter(Boolean),
      seed: typeof window.SEED_SETTINGS + '/' + typeof window.SEED_TASKS,
    }));
    is(got, { projects: [], people: ['The Boss'], seed: 'undefined/undefined' }, 'with no project, nobody but this login, and no seed of either');
    await page.close();

    is(fs.existsSync(path.join(ROOT, 'pms/pms_data.js')), false, 'there is no data file beside the app');
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    const app = strip(fs.readFileSync(path.join(ROOT, 'pms/pms_app.js'), 'utf8'));
    is(/SEED_|Coco Lau|Ruth Wong|"Nursery"|'Nursery'/.test(app), false, 'the app names no person and no project');
    is(/myRow|loginPick|teamPanel|"Team"\)/.test(app), false, 'and has no team list to keep');
    const sql = fs.readFileSync(path.join(ROOT, 'shared/RUN_ME_project_monitoring.sql'), 'utf8');
    is(/INSERT\s+INTO\s+public\.pms_/i.test(sql), false, 'and the SQL writes no row into any of the three tables');
  }

  console.log('\n7c. The board wraps, and the timeline scrolls inside its own frame');
  {
    // Forty dated tasks over a year: more rows than a window is tall, more days than it is wide.
    const rows = ROWS();
    const STAT = ['Not Started', 'In Progress', 'On Hold', 'Complete', 'Cancelled'];
    for (let i = 0; i < 40; i++) { const m = String(1 + (i % 12)).padStart(2, '0');
      rows.pms_tasks.push({ id: 'x' + i, project: 'Nursery', type: 'Web', name: 'Timeline task number ' + i + ' with a name long enough to wrap in a narrow column',
        priority: i % 3 ? 'Low' : 'High', status: STAT[i % 5], assignees: ['Ruth Wong'],
        start_date: '2026-' + m + '-03', due_date: '2026-' + m + '-20', end_date: i % 5 === 3 ? '2026-' + m + '-18' : null, sort_order: 10 + i }); }
    const page = await open(browser, port, { email: 'boss@mjm.test', name: 'The Boss', pms: 'admin' }, null, rows);
    await drawn(page);
    for (const w of [1440, 1280, 900, 390]) {
      await page.setViewportSize({ width: w, height: 800 }); await go(page, 'board'); await page.waitForTimeout(250);
      const b = await page.evaluate(() => { const el = document.querySelector('#v-board .board'); if (!el) return 'no board';
        const cols = [...el.querySelectorAll('.col')], tops = new Set(cols.map((c) => Math.round(c.getBoundingClientRect().top)));
        return { cols: cols.length, rows: tops.size, over: el.scrollWidth - el.clientWidth, page: document.documentElement.scrollWidth - window.innerWidth,
          narrowest: Math.round(Math.min(...cols.map((c) => c.getBoundingClientRect().width))) }; });
      is(b && b.cols, 6, 'board at ' + w + ': all six columns are drawn');
      is(b && b.over <= 0 && b.page <= 0, true, 'board at ' + w + ': nothing runs off the side (board ' + (b && b.over) + ', page ' + (b && b.page) + ')');
      is(b && b.narrowest >= 150, true, 'board at ' + w + ': no column is squeezed under 150px (' + (b && b.narrowest) + ')');
      if (w === 1440) is(b && b.rows, 1, 'board at 1440: six across in one row');
      if (w === 390) is(b && b.rows, 6, 'board at 390: one column to a row');
      if (process.env.SHOT && (w === 1280 || w === 390)) await page.screenshot({ path: process.env.SHOT.replace('.png', '_board' + w + '.png') });
    }
    for (const w of [1440, 1280, 900]) {
      await page.setViewportSize({ width: w, height: 800 }); await go(page, 'timeline'); await page.waitForTimeout(450);
      const t = await page.evaluate(async () => { const el = document.querySelector('#v-timeline .tl'); if (!el) return 'no chart';
        const head = el.querySelector('.tl-head'), lab = el.querySelector('.tl-row:not(.grp) .tl-label');
        const out = { h: Math.round(el.clientHeight), vh: window.innerHeight, canY: el.scrollHeight > el.clientHeight + 5, canX: el.scrollWidth > el.clientWidth + 5,
          page: document.documentElement.scrollWidth - window.innerWidth, pageCanY: document.documentElement.scrollHeight > window.innerHeight + 5,
          lw: Math.round(lab.getBoundingClientRect().width) };
        const pageY = window.scrollY; el.scrollTop = 300; el.scrollLeft = 200; await new Promise((r) => setTimeout(r, 60));
        const box = el.getBoundingClientRect();
        out.moved = el.scrollTop > 250 && el.scrollLeft > 150; out.pageStill = window.scrollY === pageY;
        out.headPinned = Math.abs(head.getBoundingClientRect().top - box.top) <= 2;
        out.namePinned = Math.abs(el.querySelector('.tl-row:not(.grp) .tl-label').getBoundingClientRect().left - box.left) <= 2;
        window.scrollTo(0, 120); await new Promise((r) => setTimeout(r, 60)); out.pageScrolls = window.scrollY > 100; window.scrollTo(0, 0);
        return out; });
      is(t && t.h < t.vh, true, 'timeline at ' + w + ': the chart is shorter than the window (' + (t && t.h) + ' of ' + (t && t.vh) + ')');
      is(t && t.canY && t.canX, true, 'timeline at ' + w + ': it has its own scroll, up and down and left and right');
      is(t && t.moved && t.pageStill, true, 'timeline at ' + w + ': scrolling the chart moves the chart and not the page');
      is(t && t.headPinned && t.namePinned, true, 'timeline at ' + w + ': the dates stay along the top and the names down the left');
      is(t && t.pageCanY && t.pageScrolls, true, 'timeline at ' + w + ': and the page itself still scrolls up and down');
      is(t && t.page <= 0, true, 'timeline at ' + w + ': the page has no sideways scroll (' + (t && t.page) + ')');
      is(t && t.lw, w <= 1100 ? 220 : w <= 1500 ? 280 : 360, 'timeline at ' + w + ': the name column narrows with the window');
      if (process.env.SHOT && w !== 1440) await page.screenshot({ path: process.env.SHOT.replace('.png', '_timeline' + w + '.png') });
    }
    await page.close();
  }

  console.log('\n7d. Task Request Status is a list on a desk and cards on a phone');
  {
    const rows = ROWS();
    const mk = (i, status, extra) => Object.assign({ id: 'rq' + i, data: Object.assign({ name: 'Request number ' + i + ' with a name that is long enough to need a second line on a phone',
      project: 'Nursery', module: 'Nursery Payroll System', sub: 'A sub project with a long name', priority: 'Low', type: 'Mobile & Web', due: '2026-11-30',
      reason: 'Because the screen is hard to read on a handset and somebody asked for it twice.', status, requestedBy: 'Joyce Yii', requestedAt: '2026-11-13T02:00:00Z', assignees: ['Joyce Yii'] }, extra || {}) });
    for (let i = 0; i < 5; i++) rows.pms_task_requests.push(mk(i, 'Pending'));
    rows.pms_task_requests.push(mk(9, 'Approved', { decidedBy: 'Ruth Wong', decidedAt: '2026-11-13T03:00:00Z', decisionNote: 'Agreed, start next week' }));
    const page = await open(browser, port, { email: 'boss@mjm.test', name: 'The Boss', pms: 'admin' }, null, rows);
    await drawn(page);
    const read = () => page.evaluate(() => { const root = document.querySelector('#v-requests'), cards = [...root.querySelectorAll('.req')];
      const seg = root.querySelector('.seg').getBoundingClientRect(), tops = new Set(cards.map((c) => Math.round(c.getBoundingClientRect().top)));
      const inside = (c) => [...c.querySelectorAll('*')].every((k) => k.getBoundingClientRect().right <= c.getBoundingClientRect().right + 1);
      return { n: cards.length, perRow: cards.filter((c) => Math.round(c.getBoundingClientRect().top) === [...tops][0]).length,
        page: document.documentElement.scrollWidth - window.innerWidth, widest: Math.round(Math.max(...cards.map((c) => c.getBoundingClientRect().width))),
        narrowest: Math.round(Math.min(...cards.map((c) => c.getBoundingClientRect().width))), allInside: cards.every(inside),
        segIn: seg.right <= window.innerWidth + 1, segFull: Math.round(seg.width), rootW: Math.round(root.getBoundingClientRect().width),
        head: (() => { const h = root.querySelector('.reqs-head'); return !!h && getComputedStyle(h).display !== 'none'; })(),
        headCols: [...root.querySelectorAll('.reqs-head span')].filter((x) => getComputedStyle(x).display !== 'none').map((x) => x.textContent),
        pillXs: [...new Set(cards.map((c) => Math.round(c.querySelector('.pill').getBoundingClientRect().left)))].length,
        nameXs: [...new Set(cards.map((c) => Math.round(c.querySelector('.nm').getBoundingClientRect().left)))].length,
        actXs: [...new Set(cards.map((c) => { const a = c.querySelector('.r-end'); return a ? Math.round(a.getBoundingClientRect().left) : -1; }))].length,
        sameLine: cards.every((c) => { const p = c.querySelector('.pill').getBoundingClientRect(), n = c.querySelector('.nm').getBoundingClientRect(), a = c.querySelector('.r-end');
          return Math.abs(p.top - n.top) < 12 && n.left > p.right && (!a || a.getBoundingClientRect().left > n.right - 1); }),
        tallest: Math.round(Math.max(...cards.map((c) => c.getBoundingClientRect().height))),
        btnH: Math.round(Math.min(...[...root.querySelectorAll('.req .acts .btn')].map((b) => b.getBoundingClientRect().height))) }; });
    for (const w of [1440, 1024, 390]) {
      await page.setViewportSize({ width: w, height: 800 }); await go(page, 'requests'); await page.waitForTimeout(200);
      const r = await read();
      is(r.n, 5, 'requests at ' + w + ': the five pending requests are drawn');
      is(r.page <= 0 && r.allInside && r.segIn, true, 'requests at ' + w + ': nothing runs off the side (page ' + r.page + ')');
      if (w !== 390) {
        is(r.perRow === 1 && r.rootW - r.narrowest <= 4, true, 'requests at ' + w + ': a list, one request to a line across the full width');
        is(r.head, true, 'requests at ' + w + ': the list has its column headings');
        is(r.headCols, w === 1440 ? ['Status', 'Request', 'Details', 'Requested', 'Decision'] : ['Status', 'Request', 'Decision'], 'requests at ' + w + ': the headings name the columns drawn');
        is([r.pillXs, r.nameXs, r.actXs], [1, 1, 1], 'requests at ' + w + ': status, request and buttons each stand in one column down the list');
        is(r.sameLine, true, 'requests at ' + w + ': the status, the request and its buttons are side by side on the line');
      }
      if (w === 1440) is(r.tallest <= 160, true, 'requests at 1440: a line is a line, not a card (' + r.tallest + 'px)');
      if (w === 390) { is(r.perRow, 1, 'requests at 390: one card to a row');
        is(r.head, false, 'requests at 390: cards, with no column headings');
        is(r.rootW - r.narrowest <= 2 && r.rootW - r.segFull <= 2, true, 'requests at 390: the card and the status tabs take the full width');
        is(r.btnH >= 40, true, 'requests at 390: Approve and Reject are tall enough for a thumb (' + r.btnH + ')'); }
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '_req' + w + '.png') });
    }
    // The approve form opens under its own line, and the line above keeps its columns.
    await page.setViewportSize({ width: 1440, height: 800 }); await page.waitForTimeout(150);
    await page.evaluate(() => [...document.querySelectorAll('#v-requests .req .acts .btn')].find((b) => /Approve/.test(b.textContent)).click()); await page.waitForTimeout(150);
    const od = await page.evaluate(() => { const d = document.querySelector('#v-requests .req .decide'), c = d && d.closest('.req'); if (!d) return 'no form';
      const dr = d.getBoundingClientRect(), nr = c.querySelector('.nm').getBoundingClientRect();
      return { below: dr.top >= nr.bottom, inside: dr.right <= c.getBoundingClientRect().right + 1, page: document.documentElement.scrollWidth - window.innerWidth }; });
    is(od, { below: true, inside: true, page: 0 }, 'requests at 1440: the approve form opens under its line, inside the list');
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '_req1440_open.png') });
    await page.evaluate(() => [...document.querySelectorAll('#v-requests .req .decide .btn')].find((b) => /Cancel/.test(b.textContent)).click()); await page.waitForTimeout(100);
    await page.evaluate(() => [...document.querySelectorAll('#v-requests .seg button')].find((b) => /Approved/.test(b.textContent)).click()); await page.waitForTimeout(150);
    const one = await read();
    is(one.n === 1 && one.sameLine && one.head, true, 'an approved request is a line too, its decision in the last column');
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '_req_one.png') });
    await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(150);
    await page.evaluate(() => [...document.querySelectorAll('#v-requests .seg button')].find((b) => /Pending/.test(b.textContent)).click()); await page.waitForTimeout(100);
    await page.evaluate(() => [...document.querySelectorAll('#v-requests .req .acts .btn')].find((b) => /Approve/.test(b.textContent)).click()); await page.waitForTimeout(150);
    const open1 = await read();
    is(open1.page <= 0 && open1.allInside, true, 'requests at 390: the approve form opens inside its card');
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '_req390_open.png') });
    await page.close();
  }

  console.log('\n7e. Dashboard and Task Request Status use the width the other tabs use');
  {
    const page = await open(browser, port, { email: 'boss@mjm.test', name: 'The Boss', pms: 'admin' });
    await drawn(page);
    await page.setViewportSize({ width: 1920, height: 900 });
    const w = {};
    for (const v of ['overview', 'requests', 'board', 'list', 'timeline', 'value']) { await go(page, v); await page.waitForTimeout(150);
      w[v] = await page.evaluate(() => { const m = document.querySelector('main.wrap').getBoundingClientRect();
        return { w: Math.round(m.width), over: document.documentElement.scrollWidth - window.innerWidth }; }); }
    is([w.overview.w, w.requests.w], [w.board.w, w.board.w], 'at 1920 the dashboard and the request list are as wide as the board (' + w.board.w + ')');
    is(Object.values(w).every((x) => x.over <= 0), true, 'and no tab runs off the side');
    if (process.env.SHOT) { await go(page, 'overview'); await page.waitForTimeout(250); await page.screenshot({ path: process.env.SHOT.replace('.png', '_dash1920.png') }); }
    await page.close();
  }

  console.log('\n7f. Settings uses the same width, and fits every screen');
  {
    const page = await open(browser, port, { email: 'boss@mjm.test', name: 'The Boss', pms: 'admin' });
    await drawn(page);
    await page.setViewportSize({ width: 1920, height: 900 });
    await go(page, 'board'); await page.waitForTimeout(150);
    const boardW = await page.evaluate(() => Math.round(document.querySelector('main.wrap').getBoundingClientRect().width));
    const got = {};
    for (const vw of [1920, 1280, 900, 390]) {
      await page.setViewportSize({ width: vw, height: 900 });
      await go(page, 'settings'); await page.waitForTimeout(250);
      got[vw] = await page.evaluate(() => { const m = document.querySelector('main.wrap').getBoundingClientRect();
        const bad = [...document.querySelectorAll('#v-settings .sgrid > *, #v-settings .settings > *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > m.right + 1 || r.left < m.left - 1); }).length;
        return { w: Math.round(m.width), over: document.documentElement.scrollWidth - window.innerWidth, bad }; });
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '_set' + vw + '.png'), fullPage: true });
    }
    is(got[1920].w, boardW, 'at 1920 Settings is as wide as the board (' + boardW + ')');
    is(Object.values(got).map((x) => x.over <= 0), [true, true, true, true], 'the page does not scroll sideways at 1920, 1280, 900 or 390');
    is(Object.values(got).map((x) => x.bad), [0, 0, 0, 0], 'and no settings block runs out of the page');
    await page.setViewportSize({ width: 1920, height: 900 }); await go(page, 'settings'); await page.waitForTimeout(200);
    const fill = await page.evaluate(() => { const g = document.querySelector('#v-settings .sgrid.lookups'); const r = g.getBoundingClientRect(); const l = g.lastElementChild.getBoundingClientRect(); return Math.round(r.right - l.right); });
    is(fill <= 1, true, 'the three lists fill the row, with no empty column beside them (gap ' + fill + ')');
    await page.close();
  }

  console.log('\n8. The hub shows the tile only to a login holding the module');
  for (const [pms, want] of [[undefined, 'none'], ['normal', 'shown']]) {
    const page = await open(browser, port, { email: 'x@mjm.test', name: 'X', pms }, 'index.html');
    await page.waitForTimeout(900);
    // Tailwind is not loaded here, so size says nothing: read the display the gate writes.
    const got = await page.evaluate(() => { const c = document.querySelector('.module-card[data-module="pms"]');
      return !c ? 'no tile' : (c.style.display === 'none' ? 'none' : 'shown'); });
    is(got, want, 'pms ' + (pms || 'not set') + ' -> tile ' + want);
    await page.close();
  }

  await browser.close(); server.close();
  console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
