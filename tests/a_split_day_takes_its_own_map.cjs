/* A SPLIT DAY TAKES ITS OWN DRONE MAP.

   "多出来的格子也要可以upload图": a plot culled over several days (Split
   over days) gets a map chip beside each extra day's quantity. The map is
   kept on the row's list with the DAY it belongs to (a 4th field in
   DocList), the row's own chip shows only day one's maps, and removing a
   day moves its maps back to the row rather than throwing them away.

   Run: NODE_PATH=/opt/node22/lib/node_modules node tests/a_split_day_takes_its_own_map.cjs
*/
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.NODE_PATH + '/playwright');

const ROOT = path.resolve(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'operation', 'operation_batch_detail.html'), 'utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

const UID = '00000000-0000-0000-0000-000000000001';
const FAKE_SUPABASE = `
window.supabase = { createClient: function () {
  function builder(table) {
    var b = { _t: table, _eq: {}, _in: null, _like: null, _one: false };
    ['neq','is','or','not','gt','gte','lt','lte','ilike','order','limit','filter','match','contains','overlaps','select','range']
      .forEach(function (m) { b[m] = function () { return b; }; });
    b.eq = function (c, v) { b._eq[c] = v; return b; };
    b.in = function (c, v) { b._in = { col: c, vals: v.map(String) }; return b; };
    b.like = function (c, p) { b._like = { col: c, pat: p }; return b; };
    b.single = function () { b._one = true; return b; };
    b.maybeSingle = b.single;
    b._rows = function () {
      if (table === 'shared_profiles' && window.__FAKE_PROFILE) return [window.__FAKE_PROFILE];
      var rows = (window.__ROWS && window.__ROWS[table]) || [];
      var eq = b._eq, lk = b._like;
      return rows.filter(function (r) {
        for (var k in eq) { if (String(r[k]) !== String(eq[k])) return false; }
        if (b._in && b._in.vals.indexOf(String(r[b._in.col])) < 0) return false;
        if (lk) { var pre = String(lk.pat).replace(/%$/, '');
                  if (String(r[lk.col] || '').indexOf(pre) !== 0) return false; }
        return true;
      });
    };
    b._settle = function () {
      var rows = b._deleted ? b._rows() : b._rows();
      return { data: b._one ? (rows[0] || null) : rows, error: null, count: rows.length };
    };
    b.then = function (r, j) { return Promise.resolve(b._settle()).then(r, j); };
    b.catch = function (f) { return Promise.resolve(b._settle()).catch(f); };
    b.finally = function (f) { return Promise.resolve(b._settle()).finally(f); };
    b.insert = function (rows) { return Promise.resolve({ data: null, error: null }); };
    b.update = function () { return b; };
    b.delete = function () { b._deleted = true; return b; };
    b.upsert = function () { return Promise.resolve({ data: null, error: null }); };
    return b;
  }
  return {
    from: builder,
    rpc: function () { return Promise.resolve({ data: null, error: null }); },
    channel: function () { var c = { on: function(){return c;}, subscribe: function(){return c;} }; return c; },
    removeChannel: function () {},
    storage: { from: function () { return {
      upload: function () { return Promise.resolve({ data: null, error: null }); },
      getPublicUrl: function () { return { data: { publicUrl: '' } }; } }; } },
    auth: {
      getSession: function () { return Promise.resolve({ data: { session: window.__FAKE_SESSION }, error: null }); },
      getUser: function () { return Promise.resolve({ data: { user: window.__FAKE_SESSION.user }, error: null }); },
      onAuthStateChange: function (cb) {
        setTimeout(function () { try { cb('SIGNED_IN', window.__FAKE_SESSION); } catch (e) {} }, 0);
        return { data: { subscription: { unsubscribe: function () {} } } };
      },
      signOut: function () { return Promise.resolve({ error: null }); }
    }
  };
} };`;

/* Batch 241 as the office had it: U4 standing in the main nursery with
   seedlings to third-cull. */
const ROWS = {
  shared_inventory_logs: [
    { id: 1, batch_name: '241', transaction_type: 'Seeds_Received', quantity_change: 11000,
      breed_name: 'IOI DxP HYBRID', transaction_date: '2025-06-01', created_at: '2025-06-01T00:00:00Z',
      plot_name: null, remark: 'Seeds received. Supplier: IOI. DO_Qty: 11000. Incl. 0% FOC.' },
    { id: 2, batch_name: '241', transaction_type: 'Transplanted', plot_name: 'U4', quantity_change: 10000,
      transaction_date: '2025-09-01', created_at: '2025-09-01T00:00:00Z',
      remark: 'Transplanted from tray [P1] to Main Plot [U4]. Date: 2025-09-01' }
  ],
  operation_trays: [], shared_do_records: [], operation_batch_verifications: [], nelos_cases: []
};

let pass = 0, fail = 0;
function check(name, ok) {
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

(async () => {
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));

  await page.route('**supabase.co/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**cdn.tailwindcss.com/**', r => r.fulfill({
    status: 200, contentType: 'text/javascript',
    body: 'document.addEventListener("DOMContentLoaded", function () {' +
          '  document.head.insertAdjacentHTML("beforeend", ' +
          JSON.stringify('<style>.hidden{display:none}</style>') + '); });' }));
  await page.route('**cdn.jsdelivr.net/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_SUPABASE }));
  await page.route('**cdnjs.cloudflare.com/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await page.route('**fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));

  await page.addInitScript(({ uid, rows }) => {
    const user = { id: uid, email: 'esther@mjmnursery.com', user_metadata: { full_name: 'Esther Wong' } };
    window.__FAKE_SESSION = { access_token: 'x', user };
    window.__FAKE_PROFILE = { id: uid, email: user.email, full_name: 'Esther Wong', user_type: 'staff',
      permissions: { modules: { operation: 'admin' }, manage_users: true } };
    window.__ROWS = rows;
    try { localStorage.clear(); } catch (e) {}
  }, { uid: UID, rows: ROWS });

  await page.goto(`http://localhost:${port}/operation/operation_batch_detail.html?id=241`,
                  { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.saveTab6 === 'function', { timeout: 20000 });
  await page.waitForTimeout(4500);

  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const map = (n) => ({ name: n, mimeType: 'image/png', buffer: PNG });

  await page.evaluate(() => {
    window.__TOASTS = [];
    const real = window.showToast;
    window.showToast = (m, t) => { window.__TOASTS.push({ m: String(m), t: t || 'success' }); };
    window.__realToast = real;
    window.__ALERTS = [];
    window.alert = (m) => { window.__ALERTS.push(String(m)); };
  });

  console.log('\nThe page came up');
  check('no page error', errs.filter(e => !/MJMReview/.test(e)).length === 0);

  /* U4 is the plot the office was looking at, and `t6_plotData` is what the
     tab builds its rows from — the row id follows its index. */
  const rowId = await page.evaluate(async () => {
    switchTab(6);
    await new Promise(r => setTimeout(r, 1800));
    const i = t6_plotData.findIndex(p => String(p.plot).trim().toUpperCase() === 'U4');
    return i < 0 ? null : 't6-row-' + i;
  });
  check('the 3rd Culling tab has a row for U4', !!rowId);
  if (!rowId) {
    await browser.close(); server.close();
    console.log('\n' + pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1);
  }

  console.log('\n── 1 · Split over days draws a map chip per extra day ──');
  const idx = Number(rowId.replace('t6-row-', ''));
  await page.evaluate((i) => addCullSession(i), idx);
  await page.waitForTimeout(200);
  check('day 2 has its own map chip', await page.evaluate((r) => !!document.getElementById(r + '-doc-chip-d1'), rowId));

  console.log('\n── 2 · A map uploaded on day 2 belongs to day 2 ──');
  await page.click(`#${rowId}-doc-chip-d1`).catch(() => {});
  await page.setInputFiles(`#${rowId}-doc-input`, [map('u4-day2.png')]);
  await page.waitForTimeout(900);
  const st = await page.evaluate((r) => ({
    days: t6DocsOf(r).map(d => d.day || 0),
    rowCount: t6DocsForDay(r, 0).length,
    dayCount: t6DocsForDay(r, 1).length,
    dayChipFilled: document.getElementById(r + '-doc-chip-d1').className.includes('border-[#4a7a2e]'),
    rowChipEmpty: document.getElementById(r + '-doc-chip').innerText.trim() === '＋',
  }), rowId);
  check('the map is filed under day 2', st.dayCount === 1 && st.rowCount === 0, JSON.stringify(st));
  check('…the day chip shows it', st.dayChipFilled);
  check('…and the row chip does not', st.rowChipEmpty);

  console.log('\n── 3 · The day survives the remark round trip ──');
  const rt = await page.evaluate(() => t6DecodeDocs(t6EncodeDocs([
    { base64: 'https://x/a.png', name: 'a.png', note: 'n', day: 2 },
    { base64: 'https://x/b.png', name: 'b.png', note: '' }])).map(d => d.day));
  check('day 2 and day 0 decode back', JSON.stringify(rt) === '[2,0]', JSON.stringify(rt));
  const old = await page.evaluate(() => t6DecodeDocs('https%3A%2F%2Fx%2Fc.png|c.png|old').map(d => d.day));
  check('an old three-field remark is day 0', JSON.stringify(old) === '[0]');

  console.log('\n── 4 · Removing the day keeps its map, on the row ──');
  await page.evaluate((i) => removeCullSession(i, 1), idx);
  await page.waitForTimeout(200);
  const after = await page.evaluate((r) => ({ n: t6DocsOf(r).length, row: t6DocsForDay(r, 0).length }), rowId);
  check('the map is still there, on the row', after.n === 1 && after.row === 1, JSON.stringify(after));

  console.log('\n── 5 · On a locked row the day chip still uploads ──');
  await page.evaluate((i) => { addCullSession(i); document.getElementById('t6-row-' + i).classList.add('mjm-locked'); }, idx);
  await page.waitForTimeout(200);
  const before = await page.evaluate((r) => t6DocsOf(r).length, rowId);
  const ok = await page.evaluate(async (r) => {
    const f = new File([new Uint8Array([137,80,78,71])], 'locked-day.png', { type: 'image/png' });
    return await processT6Doc(f, r, 1);
  }, rowId);
  const n2 = await page.evaluate((r) => t6DocsOf(r).length, rowId);
  check('the day map lands on a locked row', ok != null && n2 === before + 1);
  const refused = await page.evaluate(async (r) => {
    const f = new File([new Uint8Array([137,80,78,71])], 'locked-row.png', { type: 'image/png' });
    return await processT6Doc(f, r, 0);
  }, rowId);
  check("…the row's own chip is still refused", refused === null);

  await browser.close(); server.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
