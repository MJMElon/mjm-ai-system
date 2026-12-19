/* A DRONE MAP FILLS ITS OWN COUNT, AND A PERSON TYPES OVER IT.

   The office: on 2nd Culling and 3rd Culling, upload the drone map first and
   the count printed beside it fills the box; if it is wrong they overwrite
   it, and nothing pops up about having overwritten.

     2nd Culling: the count is the DEAD figure (the office said so).
     3rd Culling: the count is the DRONE COUNT box; 3rd Culled works itself
                  out as before. Two maps of one plot are added up.

   The reader is supabase/functions/read-drone-count, faked here with a queue
   of answers (window.__COUNTS) so every case is deterministic.

   Run: NODE_PATH=/opt/node22/lib/node_modules node tests/a_drone_map_fills_its_count.cjs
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
    functions: { invoke: function (name, opts) {
      window.__INVOKES = (window.__INVOKES || []); window.__INVOKES.push({ name: name, mime: opts && opts.body && opts.body.mime_type });
      var next = (window.__COUNTS || []).shift();
      var ms = (window.__READ_MS || 50);
      return new Promise(function (r) { setTimeout(function () {
        if (next === 'ERR') r({ data: null, error: { message: 'boom' } });
        else r({ data: { count: next === undefined ? null : next }, error: null });
      }, ms); });
    } },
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
      transaction_date: '2026-10-01', created_at: '2026-10-01T00:00:00Z',
      remark: 'Transplanted from tray [P1] to Main Plot [U4]. Date: 2026-10-01' }
  ],
  operation_trays: [], shared_do_records: [], operation_batch_verifications: [], nelos_cases: []
};


let pass = 0, fail = 0;
function check(name, ok, got) {
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (got !== undefined ? '  → got ' + JSON.stringify(got) : '')); }
}

(async () => {
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 1100 } })).newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.route('**supabase.co/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**cdn.tailwindcss.com/**', r => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: 'document.addEventListener("DOMContentLoaded", function () { document.head.insertAdjacentHTML("beforeend", "<style>.hidden{display:none}</style>"); });' }));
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
  await page.goto(`http://localhost:${port}/operation/operation_batch_detail.html?id=241`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.saveTab6 === 'function', { timeout: 20000 });
  await page.waitForTimeout(4500);
  await page.evaluate(() => {
    window.__TOASTS = []; window.showToast = (m, t) => window.__TOASTS.push({ m: String(m), t: t || 'success' });
    window.__ALERTS = []; window.alert = (m) => window.__ALERTS.push(String(m));
    window.__CONFIRMS = []; window.confirm = (m) => { window.__CONFIRMS.push(String(m)); return true; };
  });
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const map = (n) => ({ name: n, mimeType: 'image/png', buffer: PNG });
  const S = (fn, ...a) => page.evaluate(fn, ...a).catch(e => 'THREW ' + e.message);

  console.log('\n── 2nd Culling: the count is the Dead figure ──');
  const r5 = await S(async () => {
    switchTab(5); await new Promise(r => setTimeout(r, 1800));
    const row = Array.from(document.querySelectorAll('.t5-plot-row')).find(r => /U4/.test(r.textContent));
    return row ? row.id : null;
  });
  check('the 2nd Culling tab has a row for U4', !!r5 && !/THREW/.test(r5), r5);
  const dead = (r) => S((r) => document.querySelector('#' + r + ' .t5-dead').value, r);
  await S(() => { window.__COUNTS = [37]; window.__READ_MS = 300; window.__INVOKES = []; });
  await page.setInputFiles(`#${r5}-map-input`, [map('u4-2nd.png')]);
  await page.waitForTimeout(150);
  check('while it reads, the box says so', await S((r) => document.querySelector('#' + r + ' .t5-dead').placeholder, r5) === 'Reading…');
  await page.waitForTimeout(700);
  check('the map reached the reader', (await S(() => (window.__INVOKES || []).map(i => i.name))).join() === 'read-drone-count');
  check('Dead is filled with the count read off the map', await dead(r5) === '37', await dead(r5));
  check('…and the placeholder is put back', await S((r) => document.querySelector('#' + r + ' .t5-dead').placeholder, r5) !== 'Reading…');
  check('…and Alive recalculated off it (10,000 − 37)', /9,963/.test(await S((r) => document.getElementById(r + '-alive-disp').textContent, r5)),
        await S((r) => document.getElementById(r + '-alive-disp').textContent, r5));
  check('…and the tab now has something to save', await S(() => !!_tabDirty[5]));

  await S((r) => { const el = document.querySelector('#' + r + ' .t5-dead'); el.value = '40'; el.dispatchEvent(new Event('input', { bubbles: true })); }, r5);
  check('typing over it simply takes', await dead(r5) === '40');
  check('…with no prompt, alert or toast about overwriting',
        (await S(() => window.__ALERTS.length + window.__CONFIRMS.length + window.__TOASTS.length)) === 0);
  // A new map does not overrule a typed figure.
  await S(() => { window.__COUNTS = [55]; window.__READ_MS = 50; });
  await S((r) => removeT5Map(r), r5);
  check('removing the map leaves a TYPED figure alone', await dead(r5) === '40');
  await page.setInputFiles(`#${r5}-map-input`, [map('u4-2nd-again.png')]);
  await page.waitForTimeout(600);
  check('a new map does not write over a figure somebody typed', await dead(r5) === '40', await dead(r5));

  // A figure typed WHILE the map is being read wins.
  await S((r) => { const el = document.querySelector('#' + r + ' .t5-dead'); el.value = ''; delete el.dataset.droneAuto; removeT5Map(r);
                   window.__COUNTS = [99]; window.__READ_MS = 500; }, r5);
  await page.setInputFiles(`#${r5}-map-input`, [map('u4-slow.png')]);
  await page.waitForTimeout(100);
  await S((r) => { const el = document.querySelector('#' + r + ' .t5-dead'); el.value = '12'; el.dispatchEvent(new Event('input', { bubbles: true })); }, r5);
  await page.waitForTimeout(800);
  check('a figure typed while the map is read is not overwritten', await dead(r5) === '12', await dead(r5));

  // Its own count goes with the map.
  await S((r) => { const el = document.querySelector('#' + r + ' .t5-dead'); el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); removeT5Map(r);
                   window.__COUNTS = [21]; window.__READ_MS = 50; }, r5);
  await page.setInputFiles(`#${r5}-map-input`, [map('u4-wrong.png')]);
  await page.waitForTimeout(500);
  check('(filled 21)', await dead(r5) === '21', await dead(r5));
  await S((r) => removeT5Map(r), r5);
  check('removing the map takes away the count IT wrote', await dead(r5) === '', await dead(r5));

  // Nothing printed, or the reader failing, leaves the box alone.
  await S(() => { window.__COUNTS = [null]; });
  await page.setInputFiles(`#${r5}-map-input`, [map('u4-blank.png')]);
  await page.waitForTimeout(500);
  check('a map with no count leaves Dead empty', await dead(r5) === '');
  await S((r) => { removeT5Map(r); window.__COUNTS = ['ERR']; window.__TOASTS = []; }, r5);
  await page.setInputFiles(`#${r5}-map-input`, [map('u4-err.png')]);
  await page.waitForTimeout(500);
  check('a reader that fails leaves Dead empty', await dead(r5) === '');
  check('…and says once, as a warning, to key it in',
        JSON.stringify(await S(() => window.__TOASTS)) === JSON.stringify([{ m: 'The count could not be read off the map — key it in.', t: 'warn' }]),
        await S(() => window.__TOASTS));

  console.log('\n── 3rd Culling: the count is the Drone Count box ──');
  const r6 = await S(async () => {
    switchTab(6); await new Promise(r => setTimeout(r, 1800));
    const i = t6_plotData.findIndex(p => String(p.plot).trim().toUpperCase() === 'U4');
    return i < 0 ? null : 't6-row-' + i;
  });
  check('the 3rd Culling tab has a row for U4', !!r6 && !/THREW/.test(r6), r6);
  const q6 = () => S((r) => document.querySelector('#' + r + ' .t6-map-qty').value, r6);
  const culled6 = () => S((r) => document.querySelector('#' + r + ' .t6-culled-input').value, r6);
  await S(() => { window.__COUNTS = [634]; window.__READ_MS = 50; window.__TOASTS = []; });
  await page.setInputFiles(`#${r6}-doc-input`, [map('u4-3rd.png')]);
  await page.waitForTimeout(700);
  check('Drone Count is filled with the count read off the map', await q6() === '634', await q6());
  check('…and t6MapQtyFor reads it, so the reconciliation does', await S((r) => t6MapQtyFor(parseInt(r.split('-')[2], 10)), r6) === 634);
  check('…and the Culled box is NOT written by the map', (await culled6()) !== '634', await culled6());

  // Two passes of one plot add up.
  await S(() => { window.__COUNTS = [100]; });
  await page.setInputFiles(`#${r6}-doc-input`, [map('u4-3rd-south.png')]);
  await page.waitForTimeout(700);
  check('a second map adds its count (634 + 100)', await q6() === '734', await q6());
  await S((r) => removeT6Doc(r, 1), r6);
  check('removing one map takes its count back off', await q6() === '634', await q6());

  // Two at once both land.
  await S((r) => { removeT6Doc(r); window.__COUNTS = [10, 20]; window.__READ_MS = 300; }, r6);
  check('(all maps removed, box empty)', await q6() === '', await q6());
  await page.setInputFiles(`#${r6}-doc-input`, [map('a.png'), map('b.png')]);
  await page.waitForTimeout(1200);
  check('two maps dropped at once are both counted (10 + 20)', await q6() === '30', await q6());

  // Overwriting is silent and sticks.
  await S((r) => { window.__TOASTS = []; const el = document.querySelector('#' + r + ' .t6-map-qty'); el.value = '640'; el.dispatchEvent(new Event('input', { bubbles: true })); }, r6);
  check('typing over Drone Count simply takes', await q6() === '640');
  check('…with no prompt, alert or toast about overwriting',
        (await S(() => window.__ALERTS.length + window.__CONFIRMS.length + window.__TOASTS.length)) === 0);
  await S(() => { window.__COUNTS = [5]; window.__READ_MS = 50; });
  await page.setInputFiles(`#${r6}-doc-input`, [map('c.png')]);
  await page.waitForTimeout(600);
  check('a later map does not write over a typed Drone Count', await q6() === '640', await q6());

  check('no page error', errs.filter(e => !/MJMReview/.test(e)).length === 0, errs);
  await browser.close(); server.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
