/* WORK RECORDS HAS FOUR ENTRIES

   The office, over the side bar: "help me add Monthly Night Watchman Record
   and Monthly Watering Record under Work records there. and change the
   monthly records name to Monthly Maintenance Record" -- and Monthly
   Performance to Monthly Maintenance Performance, once asked which.

   What the two new records HOLD was asked too, and the answer was "menu
   entry only for now". So this holds exactly that and no more:

     - four entries under Work Records, in this order, under these names;
     - the two old ones kept their KEYS (list / chart) -- only the words
       moved, so every link, test and handler that names them still works;
     - the night watchman entry is the Mata Malam report, moved off the phone
       (section 2b drives it off a night of check-ins); the watering entry
       SAYS it is not set up yet and draws no table, no box and no button -- a sheet of invented columns is a
       record somebody would start keying into;
     - pressing one lights it and un-lights the other three, and coming back
       to the maintenance record brings the list back;
     - opening either writes nothing;
     - the Malay names move with the language.

   It serves the repository itself. SHOT=/dir draws the three views.
   Run: NODE_PATH=/opt/node22/lib/node_modules node tests/work_records_has_four_entries.cjs */
'use strict';
const http = require('http');
const fs   = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SHOT = process.env.SHOT || '';
const PORT = 8793;
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
                '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

async function boot(browser) {
  const page = await browser.newPage({ viewport: { width: +(process.env.VW || 1600), height: 1100 } });
  const asked = [];
  page.on('dialog', (d) => { asked.push(d.message()); d.accept().catch(() => {}); });
  page.on('pageerror', (e) => console.log('  [page error] ' + e.message));

  await page.addInitScript(() => {
    try { localStorage.setItem('mjm_maint_nursery', 'BNN');
          localStorage.removeItem('mjm_maint_month'); } catch (_) {}
    /* A saved blob, so the page's own demo seed is replaced. One row, on a
       plot no nursery claims, so it is never drawn and never in the way. */
    window.__DB = { nops_maint_records: [{ id: 1, records: [
      { id: 1, tarikh: '-', jenis: 'Merumput', racun: 'offstage', plot: 'ZZ',
        batch: '', qty: null, carlos: 0, gaia: 0, remark: '' }
    ] }] };
    window.__WRITES = [];
    window.Chart = class { constructor() {} update() {} destroy() {} resize() {} };
    function makeQuery(table) {
      const st = { eqs: [], single: false, op: 'select', row: null };
      const base = () => (window.__DB[table] || (window.__DB[table] = []));
      const rows = () => {
        let out = base().slice();
        st.eqs.forEach(([c, v]) => { out = out.filter((r) => String(r[c]) === String(v)); });
        return out;
      };
      const run = () => {
        if (st.op === 'upsert' || st.op === 'insert') {
          window.__WRITES.push({ table, row: JSON.parse(JSON.stringify(st.row)) });
          const b = base();
          const i = b.findIndex((r) => String(r.id) === String(st.row.id)
            || (r.nursery === st.row.nursery && r.month === st.row.month));
          if (i >= 0) b[i] = st.row; else b.push(st.row);
          return { data: null, error: null };
        }
        const out = rows();
        return st.single ? { data: out[0] || null, error: null } : { data: out, error: null };
      };
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => Promise.resolve(run()).then(a, b);
        if (p === 'eq') return (c, v) => { st.eqs.push([c, v]); return q; };
        if (p === 'maybeSingle' || p === 'single') return () => { st.single = true; return Promise.resolve(run()); };
        if (p === 'range') return () => Promise.resolve(run());
        if (p === 'upsert' || p === 'insert') return (r) => { st.op = p; st.row = r; return q; };
        if (p === 'update' || p === 'delete') return () => q;
        return () => q;
      } });
      return q;
    }
    const user = { id: 'u1', email: 'elon.mjm@gmail.com' };
    window.supabase = { createClient: () => ({
      from: makeQuery, rpc: () => Promise.resolve({ data: [], error: null }),
      auth: { getUser: async () => ({ data: { user }, error: null }),
              getSession: async () => ({ data: { session: { user } }, error: null }),
              onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
              signOut: async () => ({ error: null }) },
      storage: { from: () => ({ upload: async () => ({ data: {}, error: null }),
                                getPublicUrl: () => ({ data: { publicUrl: '' } }),
                                remove: async () => ({ error: null }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }),
      removeChannel: () => {}
    }) };
  });

  await page.route('**/shared_access.js', (r) => r.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id:'u1', email:'elon.mjm@gmail.com', full_name:'Elon Ting' });
      if (k === 'load') return async () => true;
      if (k === 'perms' || k === 'permissions' || k === 'profile') return () => ({});
      if (k === 'normalize') return (x) => x || {};
      if (k === 'then') return undefined;
      return () => true;
    } });`
  }));
  for (const host of ['**/cdn.jsdelivr.net/**', '**/cdnjs.cloudflare.com/**',
                      '**/fonts.googleapis.com/**', '**/fonts.gstatic.com/**']) {
    await page.route(host, (r) => r.fulfill({ status: 200, body: '' }));
  }
  await page.route('**://*.supabase.co/**', (r) => r.fulfill({ status: 200, body: '[]' }));

  await page.goto('http://localhost:' + PORT + '/nursery_ops/nursery_ops_maintenance.html',
                  { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.autoSyncRecords === 'function'
                                && typeof window._scheduleTicksFor === 'function',
                             { timeout: 20000 });
  await page.click('.pn-tab[onclick*="\'record\'"]');
  await page.waitForSelector('#recview-list', { state: 'visible', timeout: 10000 });
  return { page, asked };
}



(async () => {
  await new Promise((r) => server.listen(PORT, r));
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const { page } = await boot(browser);
  let pageErrors = 0;
  page.on('pageerror', () => { pageErrors++; });

  /* The Work Records bar is found THROUGH one of its own buttons, never by
     .pn-sub: there are two of those bars on this page. textContent, not
     innerText, so a stylesheet cannot change the answer. */
  const entries = () => page.evaluate(() => {
    const b = document.getElementById('pn-subtab-list');
    const box = b && b.closest('.pn-sub');
    if (!box) return [];
    return [...box.querySelectorAll('.pn-subtab')].map((x) => ({
      id: x.id, label: x.textContent.trim(), on: x.classList.contains('active') }));
  });
  /* Every read answers something for a view that is not there, so on the
     previous page each check fails by NAME instead of the file dying. */
  const view = (k) => page.evaluate((key) => {
    const el = document.getElementById('recview-' + key);
    if (!el) return { there: false };
    return { there: true,
             shown: getComputedStyle(el).display !== 'none',
             text: el.textContent.replace(/\s+/g, ' ').trim(),
             tables: el.querySelectorAll('table').length,
             controls: el.querySelectorAll('input,select,textarea,button').length };
  }, k);
  const press = (id) => page.evaluate((i) => {
    const b = document.getElementById(i); if (!b) return 'no such entry'; b.click(); return 'pressed';
  }, id);

  /* ── 1. the four entries, and their names ───────────────────────── */
  console.log('\nFour entries under Work Records');
  let E = await entries();
  check('there are four, in this order', E.map((e) => e.label),
        ['Monthly Maintenance Record', 'Monthly Maintenance Performance',
         'Monthly Night Watchman Record', 'Monthly Watering Record']);
  check('the two old ones kept their keys', E.slice(0, 2).map((e) => e.id),
        ['pn-subtab-list', 'pn-subtab-chart']);
  check('the page opens on the maintenance record', E.filter((e) => e.on).map((e) => e.id),
        ['pn-subtab-list']);

  /* ── 2. Night Watchman ──────────────────────────────────────────── */
  console.log('\nMonthly Night Watchman Record');
  /* The page saves its own synced rows about a second after it opens, with
     nothing pressed -- so the count is taken once that has landed, or this
     would blame the two views for the page's own startup save. */
  await page.waitForTimeout(2500);
  const writesBefore = await page.evaluate(() => window.__WRITES.length);
  check('the entry can be pressed', await press('pn-subtab-watchman'), 'pressed');
  await page.waitForTimeout(300);
  E = await entries();
  check('it is the ONE entry lit', E.filter((e) => e.on).map((e) => e.id), ['pn-subtab-watchman']);
  let V = await view('watchman');
  check('its view is on screen', V.shown, true);
  check('and the maintenance list is not', (await view('list')).shown, false);
  check('it names itself', /Monthly Night Watchman Record/.test(V.text || ''), true);
  /* It is the Mata Malam report now (watchman_report.js). With nothing ever
     checked in, it says so in words rather than drawing an empty table. */
  check('with nothing recorded it says there is nothing to report', /No nights to report/i.test(V.text || ''), true);
  check('with no table and nothing to key into', [V.tables, V.controls], [0, 0]);

  /* ── 2b. the report, off a night of check-ins ─────────────────── */
  console.log('\nThe Mata Malam report');
  const R = await page.evaluate(async () => {
    // BNN: two times, two pins. The 20th has every pin at both times; the 21st
    // misses one pin at 21:00, which is a time not done and a night not complete.
    window.__DB.mata_malam_settings = [{ id: 1, settings: {
      locations: { BNN: { active: true, slots: ['18:00', '21:00'] } },
      timing: { opensBeforeMinutes: 15, windowMinutes: 60 },
      pins: [{ name: 'Gate', location: 'BNN', lat: 1, lng: 1 }, { name: 'Store', location: 'BNN', lat: 1, lng: 1 }] } }];
    const L = (d, slot, point, who) => ({ location: 'BNN', point, shift_date: d, slot, status: 'completed', worker_name: who });
    window.__DB.mata_malam_logs = [
      L('2026-11-20', '6pm', 'Gate', 'Siti'), L('2026-11-20', '6pm', 'Store', 'Siti'),
      L('2026-11-20', '9pm', 'Gate', 'Ali'), L('2026-11-20', '9pm', 'Store', 'Ali'),
      L('2026-11-21', '6pm', 'Gate', 'Siti'), L('2026-11-21', '6pm', 'Store', 'Siti'),
      L('2026-11-21', '9pm', 'Gate', 'Siti'),
      { location: 'UNN1', point: '', shift_date: '2026-11-21', slot: '6pm', status: 'completed', worker_name: 'Other' }
    ];
    document.getElementById('global-month').value = '2026-11';
    await renderWatchman();
    const rows = [...document.querySelectorAll('#recview-watchman .wm-table:not(.wm-guard-table) tbody tr')];
    const guards = [...document.querySelectorAll('#recview-watchman .wm-guard-table tbody tr')]
      .map((r) => [...r.cells].map((c) => c.textContent.replace(/\s+/g, ' ').trim()));
    const pick = (d) => { const r = rows.find((x) => (x.cells[0].dataset.iso || x.cells[0].textContent.trim()) === d);
      return r ? [...r.cells].map((c) => c.textContent.replace(/\s+/g, ' ').trim()) : null; };
    return { first: rows[0] && (rows[0].cells[0].dataset.iso || rows[0].cells[0].textContent.trim()), last: rows.length && (rows[rows.length - 1].cells[0].dataset.iso || rows[rows.length - 1].cells[0].textContent.trim()),
             d20: pick('2026-11-20'), d21: pick('2026-11-21'),
             sum: (document.querySelector('#recview-watchman .wm-sum') || {}).textContent,
             print: !!document.querySelector('#recview-watchman .wm-print'), guards };
  });
  check('it starts at the first night anybody checked in', R.last, '2026-11-20');
  check('and opens on the newest night', R.first > '2026-11-21', true);
  check('a night with every pin at every time is Completed',
        R.d20 && [R.d20[2], R.d20[3], R.d20[4]], ['2 / 2', 'Completed', 'Siti, Ali']);
  check('a pin missed at one time makes the night Not Completed',
        R.d21 && [R.d21[1], R.d21[2], R.d21[3]], ['✓ 18:00✕ 21:00', '1 / 2', 'Not Completed']);
  check('another location is not in this nursery report', R.d21 && /Other/.test(R.d21[4]), false);
  check('the summary counts the nights that are over', /^BNN 1 \/ \d+ nights complete$/.test((R.sum || '').trim()), true);
  check('and it can be printed', R.print, true);
  /* One line per guard: UNN 2 is guarded in turns, so the nights alone cannot
     say who did how many days. Siti did two nights, Ali one; another location
     is not counted here. */
  check('a line per guard, the most nights first, another location left out',
        (R.guards || []).map((g) => g[0]), ['Siti', 'Ali']);
  check('Siti worked 2 days, Ali 1, and that is all the line says',
        R.guards, [['Siti', '2'], ['Ali', '1']]);
  if (SHOT) await page.screenshot({ path: path.join(SHOT, 'watchman_report.png') });
  if (SHOT) await page.screenshot({ path: path.join(SHOT, 'watchman.png') });

  /* ── 2c. after the FC verifies, the night goes to Approved ─────── */
  console.log('\nPending and Approved, the Monthly Maintenance Record split');
  const D = await page.evaluate(async () => {
    const L = (d, slot, point, who) => ({ location: 'BNN', point, shift_date: d, slot, status: 'completed', worker_name: who });
    window.__DB.mata_malam_logs = [
      L('2026-12-01', '6pm', 'Gate', 'Siti'), L('2026-12-01', '6pm', 'Store', 'Siti'),
      L('2026-12-01', '9pm', 'Gate', 'Siti'), L('2026-12-01', '9pm', 'Store', 'Siti'),
      L('2026-12-02', '6pm', 'Gate', 'Ali'), L('2026-12-02', '6pm', 'Store', 'Ali'),
      L('2026-12-04', '6pm', 'Gate', 'Budi'), L('2026-12-04', '6pm', 'Store', 'Budi'),
      L('2026-12-04', '9pm', 'Gate', 'Budi'), L('2026-12-04', '9pm', 'Store', 'Budi')
    ];
    window.__DB.mata_malam_night_checks = [{ location: 'BNN', shift_date: '2026-12-01',
      verified_name: 'Amri', verified_by: 'amri@x', verified_at: '2026-12-02T01:00:00Z' },
      { location: 'BNN', shift_date: '2026-12-03', status: 'rejected', remark: 'Nobody came',
        verified_name: 'Amri', verified_by: 'amri@x', verified_at: '2026-12-04T01:00:00Z' }];
    document.getElementById('global-month').value = '2026-12';
    const read = () => {
      const rows = [...document.querySelectorAll('#recview-watchman .wm-table:not(.wm-guard-table) tbody tr')]
          .map((r) => [...r.cells].map((c, i) => (i === 0 && c.dataset.iso) || c.textContent.replace(/\s+/g, ' ').trim()));
      const guards = [...document.querySelectorAll('#recview-watchman .wm-guard-table tbody tr')]
        .map((r) => [...r.cells].map((c) => c.textContent.trim()));
      const tabs = [...document.querySelectorAll('#recview-watchman .wm-tabs .subtab-btn')]
        .map((b) => [b.textContent.replace(/\s+/g, ' ').trim(), b.classList.contains('active')]);
      return { dates: rows.map((r) => r[0]), rows, guards, tabs };
    };
    await renderWatchman();
    const approved = read();
    await (window.wmSection ? window.wmSection('pending') : Promise.resolve());
    const pending = read();
    await (window.wmSection ? window.wmSection('rejected') : Promise.resolve());
    const rejected = read();
    let byDay = null, byQ = null;
    if (window.wmFilter) {
      await window.wmSection('all');
      document.getElementById('wm-f-date').value = '2026-12-02'; await window.wmFilter(); byDay = read().dates;
      document.getElementById('wm-f-date').value = ''; document.getElementById('wm-f-q').value = 'Budi'; await window.wmFilter(); byQ = read().dates;
      document.getElementById('wm-f-q').value = ''; await window.wmFilter();
    }
    if (window.wmSection) await window.wmSection('approved');
    return { approved, pending, rejected, byDay, byQ };
  });
  check('it opens on Approved, with a count on each tab',
        D.approved.tabs.map((t) => t[0]).filter((x) => /Pending|Approved/.test(x)).length === 2
        && (D.approved.tabs.find((t) => t[1]) || [])[0].startsWith('Approved'), true);
  check('a night the FC verified is on Approved, saying who', D.approved.rows.find((r) => r[0] === '2026-12-01')
        && /Verified · Amri · 2026-12-02/.test(D.approved.rows.find((r) => r[0] === '2026-12-01').join('|')), true);
  check('a night he has not is not on Approved', D.approved.dates.includes('2026-12-02'), false);
  check('it is on Pending', D.pending.dates.includes('2026-12-02'), true);
  check('and a verified night is not on Pending', D.pending.dates.includes('2026-12-01'), false);
  check('a night with every time done and nobody verifying is approved by itself, and says so',
        !!D.approved.rows.find((r) => r[0] === '2026-12-04') && /Auto · every time done/.test(D.approved.rows.find((r) => r[0] === '2026-12-04').join('|')), true);
  check('and it is not on Pending', D.pending.dates.includes('2026-12-04'), false);
  check('the guard days count only the approved nights, the automatic one included', D.approved.guards.slice().sort(), [['Budi', '1'], ['Siti', '1']]);
  check('a night the FC rejected is on Rejected, with his remark',
        D.rejected.dates.includes('2026-12-03') && /Rejected · Amri/.test(D.rejected.rows.map((r) => r.join('|')).join()) && /Nobody came/.test(D.rejected.rows.map((r) => r.join('|')).join()), true);
  check('the date picker keeps only that night', D.byDay, ['2026-12-02']);
  check('the search finds the nights a guard worked', D.byQ, ['2026-12-04']);
  check('and it is on neither Pending nor Approved', [D.pending.dates.includes('2026-12-03'), D.approved.dates.includes('2026-12-03')], [false, false]);
  /* ── 2d. Worker Activity → Mata Malam: date, time, location, name ── */
  console.log('\nWorker Activity: Mata Malam');
  const A = await page.evaluate(async () => {
    const tabBtn = document.querySelector('[onclick^="switchTab(\'payroll\'"]');
    if (tabBtn) tabBtn.click();
    if (!document.getElementById('pn-subtab-mata_malam')) return { entry: false };
    // A night NOT all done that the FC approved, with his reason: it is on
    // the sheet as 1 / 2 and the remark is what the third column says.
    window.__DB.mata_malam_night_checks.push({ location: 'BNN', shift_date: '2026-12-02', status: 'approved',
      remark: 'Hujan lebat pada 21:00', verified_name: 'Amri', verified_by: 'amri@x', verified_at: '2026-12-03T01:00:00Z' });
    switchPayrollView('mata_malam');
    for (let i = 0; i < 40; i++) {
      const done = document.querySelector('#payroll-table thead');
      if (done && /Mata Malam/.test(done.textContent)) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const read = () => ({
      head: [...document.querySelectorAll('#payroll-table thead tr:last-child th')].map((c) => c.textContent.trim()),
      rows: [...document.querySelectorAll('#payroll-table tbody tr')].map((r) => [...r.cells].map((c) => c.classList.contains('check-td') ? (c.classList.contains('ticked') ? '✓' : '') : c.textContent.trim())),
      foot: [...document.querySelectorAll('#payroll-table tfoot td')].map((c) => c.textContent.trim())
    });
    const before = read();
    const dl = document.getElementById('wr-dl-btn');
    const lit = document.getElementById('pn-subtab-mata_malam').classList.contains('active');
    const label = document.getElementById('pn-subtab-mata_malam').textContent.trim();
    const strip = (document.getElementById('vb-workrec') || {}).textContent || '';
    window.__WRITES.length = 0;
    mmTick('2026-12-01', 'Ali');
    const after = read();
    await new Promise((r) => setTimeout(r, 700));
    const w = window.__WRITES.filter((x) => x.table === 'nops_maint_payroll').pop();
    document.getElementById('mm-add-name').value = 'Rahman';
    mmAddGuard();
    const added = read();
    return { entry: true, before, after, added, lit, label, dlHidden: !dl || dl.style.display === 'none', strip,
             write: w && [w.row.work_type, w.row.data] };
  });
  check('Worker Activity has a Mata Malam entry', A.entry, true);
  check('it is lit when pressed', A.lit, true);
  check('it is named for the work, Night Watchman, not the app', A.label, 'Night Watchman');
  check('Date, Done (a count, as the phone History shows it), FC Remark, then a column per guard',
        A.before && A.before.head, ['Date', 'Patrols done', 'FC Remark', 'Ali', 'Budi', 'Siti']);
  check('a row per APPROVED night (verified, or every time done), ticked from who checked in',
        A.before && A.before.rows, [['2026-12-01', '2 of 2', '-', '', '', '✓'],
          ['2026-12-02', '1 of 2', 'Hujan lebat pada 21:00', '✓', '', ''],
          ['2026-12-04', '2 of 2', '-', '', '✓', '']]);
  check('the foot counts the nights each guard worked', A.before && A.before.foot, ['Days worked', '1', '1', '1']);
  check('a tick adds a guard and keeps the one already there', A.after && A.after.rows[0].slice(3), ['✓', '', '✓']);
  check('and it is saved as the whole night', A.write, ['mata_malam', { '2026-12-01': { Siti: 1, Ali: 1 } }]);
  check('Add guard puts another column on', A.added && A.added.head.includes('Rahman'), true);
  check('no download and no verify strip on it', [A.dlHidden, A.strip.trim()], [true, '']);
  if (SHOT) await page.screenshot({ path: path.join(SHOT, 'watchman_activity.png') });
  await page.evaluate(() => { const b = document.querySelector('[onclick^="switchTab(\'record\'"]'); if (b) b.click(); if (typeof switchRecordView === 'function') switchRecordView('watchman'); });
  if (SHOT) { await page.waitForTimeout(800); await page.screenshot({ path: path.join(SHOT, 'watchman_approved.png') });
    await page.evaluate(() => window.wmSection('pending'));
    await page.waitForTimeout(800); await page.screenshot({ path: path.join(SHOT, 'watchman_pending.png') });
    await page.evaluate(() => window.wmSection('approved')); }

  /* ── 3. Watering ────────────────────────────────────────────────── */
  console.log('\nMonthly Watering Record');
  check('the entry can be pressed', await press('pn-subtab-watering'), 'pressed');
  await page.waitForTimeout(300);
  E = await entries();
  check('it is the ONE entry lit', E.filter((e) => e.on).map((e) => e.id), ['pn-subtab-watering']);
  V = await view('watering');
  check('its view is on screen', V.shown, true);
  check('and the night watchman one has gone', (await view('watchman')).shown, false);
  check('it names itself', /Monthly Watering Record/.test(V.text || ''), true);
  check('and says it is not set up yet', /not set up yet/i.test(V.text || ''), true);
  check('with no table and nothing to key into', [V.tables, V.controls], [0, 0]);
  check('opening the two wrote nothing (the report only reads)',
        await page.evaluate(() => window.__WRITES.length), writesBefore);
  if (SHOT) await page.screenshot({ path: path.join(SHOT, 'watering.png') });

  /* ── 4. and back ────────────────────────────────────────────────── */
  console.log('\nThe two that were there still work');
  await press('pn-subtab-chart');
  await page.waitForTimeout(300);
  E = await entries();
  check('Monthly Maintenance Performance lights alone',
        E.filter((e) => e.on).map((e) => e.id), ['pn-subtab-chart']);
  check('and shows the performance view', (await view('chart')).shown, true);
  check('with neither new view left standing',
        [(await view('watchman')).shown, (await view('watering')).shown], [false, false]);
  await press('pn-subtab-list');
  await page.waitForTimeout(300);
  E = await entries();
  check('Monthly Maintenance Record lights alone',
        E.filter((e) => e.on).map((e) => e.id), ['pn-subtab-list']);
  check('and the list is back', (await view('list')).shown, true);
  if (SHOT) await page.screenshot({ path: path.join(SHOT, 'list.png') });

  /* ── 5. the Malay names move with the language ──────────────────── */
  console.log('\nIn Malay');
  await page.evaluate(() => { if (typeof setLang === 'function') setLang('bm'); });
  await page.waitForTimeout(300);
  E = await entries();
  check('all four are named', E.map((e) => e.label),
        ['Rekod Penyelenggaraan Bulanan', 'Prestasi Penyelenggaraan Bulanan',
         'Rekod Jaga Malam Bulanan', 'Rekod Penyiraman Bulanan']);
  await press('pn-subtab-watering');
  await page.waitForTimeout(200);
  check('and the empty view speaks Malay too',
        /Rekod Penyiraman Bulanan/.test((await view('watering')).text || '')
        && /belum disediakan/.test((await view('watering')).text || ''), true);
  await page.evaluate(() => { if (typeof setLang === 'function') setLang('en'); });

  /* ── 6. on a phone all four are there, as a row under the tabs ──── */
  console.log('\nOn a phone (390 wide)');
  await press('pn-subtab-list');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  const shownIds = () => page.evaluate(() => ['pn-subtab-list', 'pn-subtab-chart', 'pn-subtab-watchman', 'pn-subtab-watering']
    .filter((i) => { const b = document.getElementById(i); return b && getComputedStyle(b).display !== 'none' && b.offsetParent; }));
  check('all four entries are shown', (await shownIds()).length, 4);
  check('and each can be opened', await page.evaluate(() => {
    document.getElementById('pn-subtab-watering').click();
    return getComputedStyle(document.getElementById('recview-watering')).display !== 'none';
  }), true);
  check('Worker Activity shows its jobs too', await page.evaluate(() => {
    const t = [...document.querySelectorAll('.pn-tab')].find((x) => /Worker Activity/.test(x.textContent));
    t && t.click();
    const b = document.getElementById('pn-subtab-manuring');
    return !!(b && b.offsetParent);
  }), true);
  check('the main tabs stay on ONE row', await page.evaluate(() => {
    const tops = [...document.querySelectorAll('#sm-nav .pn-group > .pn-tab')].filter((x) => x.offsetParent)
      .map((x) => Math.round(x.getBoundingClientRect().top));
    return tops.length > 1 && tops.every((y) => y === tops[0]);
  }), true);
  check('and no tab label is cut off', await page.evaluate(() =>
    [...document.querySelectorAll('#sm-nav .pn-group > .pn-tab span')].filter((x) => x.offsetParent)
      .every((x) => x.scrollWidth <= x.clientWidth + 1)), true);
  check('the page does not scroll sideways', await page.evaluate(() => document.documentElement.scrollWidth <= 391), true);
  if (SHOT) await page.screenshot({ path: path.join(SHOT, 'phone.png') });
  await page.evaluate(() => { const t = [...document.querySelectorAll('.pn-tab')].find((x) => /Work Records/.test(x.textContent)); t && t.click(); });
  await page.setViewportSize({ width: 1600, height: 1100 });
  await page.waitForTimeout(300);

  check('no page errors', pageErrors, 0);

  await browser.close();
  server.close();
  console.log('');
  console.log(fail ? fail + ' FAILED  (' + pass + ' ok)' : 'all good  (' + pass + ' ok)');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); server.close(); process.exit(1); });
