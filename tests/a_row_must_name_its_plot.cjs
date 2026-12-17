/* A ROW THAT CANNOT NAME ITS PLOT IS NEVER STORED

   The office, over batch 249: "batch249发生什么事情", then "资料全部消失",
   then the rule — "verify过的东西不可以不见！lock了unlock的也不可以不见！"

   WHAT HAPPENED, on 16 Dec 2026 at 15:27. Tab 6 reads each row's plot out
   of t6_plotData by the row's own number, with `|| '?'` when that array has
   nothing at that index. The array is CLEARED at the top of syncTab6 and
   filled in again only at the end, so for the second or two a sync is in
   flight it is EMPTY while the rows it drew are still on the screen. A Save
   pressed in that window read every figure off the screen — which is why
   the figures are all correct — and every plot out of the empty array.

   Seven culling rows and five movements went in against a plot called "?",
   which exists nowhere. So the culling came off nothing: U7, B9, N17 and
   N19 went on reading as though the seedlings were still standing, on the
   Movement Report, on Life of Plot and on the Work Maintenance capacity
   link, which is the piece-rate money. Three of those rows carried the
   office's own signature. On the next reload the page could not match the
   stored rows to any plot, so it drew the drone maps and the dates EMPTY —
   which is what the office was looking at, and one more Save would have
   written those blanks over the figures for good.

   CLAUDE.md had named this hazard on Tab 5 and said, off the live data,
   that it had never fired. It had not — on Tab 5. Nobody asked Tab 6.

   SECTION 1 IS THE CONTROL and the rest means nothing without it: an
   ordinary settled save must still store its rows, or a gate that simply
   refuses everything passes every check below.

   Run: NODE_PATH=/opt/node-tools/node_modules node tests/a_row_must_name_its_plot.cjs
   It serves the repository itself, so nothing has to be started first.    */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.NODE_PATH + '/playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

const UID = '00000000-0000-0000-0000-000000000001';

/* The stub RECORDS what was written. A stub that swallows an insert signs
   off a save that stored nothing — and here the whole question is what
   reached the table. __SLOW is what makes a sync take long enough to press
   Save inside it, which is the office's own gesture. */
const FAKE_SUPABASE = `
window.__WROTE = [];
window.__DELETED = 0;
window.__SLOW = 0;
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
      var rows = b._rows();
      if (b._deleted) { window.__DELETED += rows.length; }
      var out = { data: b._one ? (rows[0] || null) : rows, error: null, count: rows.length };
      var wait = (table === 'shared_inventory_logs') ? (window.__SLOW || 0) : 0;
      return wait ? new Promise(function (r) { setTimeout(function () { r(out); }, wait); })
                  : Promise.resolve(out);
    };
    b.then = function (r, j) { return b._settle().then(r, j); };
    b.catch = function (f) { return b._settle().catch(f); };
    b.finally = function (f) { return b._settle().finally(f); };
    b.insert = function (rows) {
      (rows || []).forEach(function (r) { window.__WROTE.push(r); });
      return Promise.resolve({ data: null, error: null });
    };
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

/* Batch 249's own shape: four main plots, so a save that cannot name them
   has four wrong rows rather than one. */
const T = (plot, qty, id) => ({
  id: id, batch_name: '249', transaction_type: 'Transplanted', plot_name: plot,
  quantity_change: qty, transaction_date: '2026-03-20', created_at: '2026-03-20T00:00:00Z',
  remark: 'Transplanted from tray [P29] to Main Plot [' + plot + ']. Date: 2026-03-20'
});
const ROWS = {
  shared_inventory_logs: [
    { id: 1, batch_name: '249', transaction_type: 'Seeds_Received', quantity_change: 10700,
      breed_name: 'IOI DxP HYBRID', transaction_date: '2026-01-05', created_at: '2026-01-05T00:00:00Z',
      plot_name: null, remark: 'Seeds received. Supplier: IOI. DO_Qty: 10700. Incl. 0% FOC.' },
    T('U7', 991, 2), T('B9', 2716, 3), T('N17', 4308, 4), T('N19', 244, 5)
  ],
  operation_trays: [], shared_do_records: [], operation_batch_verifications: [], nelos_cases: []
};

let pass = 0, fail = 0;
function check(name, ok) {
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
/* Every reader is guarded. A check that dies takes the whole file with it
   and leaves everything under it unasked, which is how a previous build
   gets reported as green. */
const safe = async (fn, d) => { try { return await fn(); } catch (e) { return d; } };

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

  await page.goto(`http://localhost:${port}/operation/operation_batch_detail.html?id=249`,
                  { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.saveTab6 === 'function', { timeout: 20000 });
  await page.waitForTimeout(4500);

  await page.evaluate(() => {
    window.__TOASTS = [];
    window.showToast = (m, t) => { window.__TOASTS.push({ m: String(m), t: t || 'success' }); };
    window.alert = () => {};
    window.confirm = () => true;
  });
  check('no page error', errs.filter(e => !/MJMReview/.test(e)).length === 0);

  const openT6 = () => page.evaluate(async () => {
    switchTab(6);
    await new Promise(r => setTimeout(r, 2000));
    return (typeof t6_plotData !== 'undefined' ? t6_plotData : []).map(p => p.plot);
  });
  const culls = () => page.evaluate(() =>
    (window.__WROTE || []).filter(r => r && r.transaction_type === '3rd_Culling')
      .map(r => String(r.plot_name == null ? '' : r.plot_name)));
  const reset = () => page.evaluate(() => { window.__WROTE = []; window.__DELETED = 0; window.__TOASTS = []; });
  const lastToast = () => page.evaluate(() =>
    (window.__TOASTS || []).length ? window.__TOASTS[window.__TOASTS.length - 1] : null);

  const plots = await safe(openT6, []);
  check('the 3rd Culling tab drew a row for each of the four plots',
        ['U7', 'B9', 'N17', 'N19'].every(p => plots.map(String).includes(p)));

  /* ── 1 · THE CONTROL ───────────────────────────────────────────── */
  console.log('\n── 1 · AN ORDINARY SAVE STILL SAVES ──');
  await reset();
  await safe(() => page.evaluate(async () => {
    document.querySelectorAll('.t6-plot-row').forEach(row => {
      const c = row.querySelector('.t6-culled-input'); if (c) { c.value = '10'; }
    });
    await saveTab6();
  }));
  const good = await safe(culls, []);
  check('it wrote a culling row', good.length > 0);
  eq('and every one of them names its plot', good.filter(p => !p || p === '?'), []);

  /* ── 2 · THE OFFICE'S OWN WINDOW ───────────────────────────────── */
  console.log('\n── 2 · SAVE PRESSED WHILE THE TAB IS STILL LOADING ──');
  await reset();
  const raced = await safe(() => page.evaluate(async () => {
    window.__SLOW = 900;                       // a nursery signal
    const p = syncOnce(6, syncTab6);           // deliberately not awaited
    await new Promise(r => setTimeout(r, 200));// the array is empty by now
    await saveTab6();
    window.__SLOW = 0;
    try { await p; } catch (e) {}
    return (window.__WROTE || []).filter(r => r && r.transaction_type === '3rd_Culling')
      .map(r => String(r.plot_name == null ? '' : r.plot_name));
  }), null);
  check('the save answered', raced !== null);
  eq('NOT ONE row went in against "?"', (raced || []).filter(p => !p || p === '?'), []);

  /* ── 3 · THE GATE ITSELF ───────────────────────────────────────── */
  console.log('\n── 3 · A ROW THAT CANNOT NAME ITS PLOT IS REFUSED ──');
  await safe(openT6, []);
  await reset();
  await safe(() => page.evaluate(async () => {
    t6_plotData = [];          // exactly what syncTab6 does at its top
    await saveTab6();
  }));
  eq('nothing was written', await safe(culls, ['?']), []);
  eq('and nothing was deleted either',
     await safe(() => page.evaluate(() => window.__DELETED), -1), 0);
  const t = await safe(lastToast, null);
  check('it said so', !!t && /did NOT save/i.test(t.m));
  check('…as an ERROR, because what is on screen is not in the database',
        !!t && t.t === 'error');
  check('…naming how many rows could not say which plot they are for',
        !!t && /could not say which plot/i.test(t.m));
  check('…and that nothing has been lost', !!t && /nothing has been lost/i.test(t.m));

  /* ── 4 · THE SAME GATE, ONE TAB ALONG ──────────────────────────── */
  console.log('\n── 4 · 2ND CULLING HAS THE SAME SHAPE AND THE SAME GATE ──');
  await safe(() => page.evaluate(async () => {
    switchTab(5); await new Promise(r => setTimeout(r, 2000));
  }));
  await reset();
  await safe(() => page.evaluate(async () => {
    document.querySelectorAll('.t5-plot-row').forEach(row => {
      const d = row.querySelector('.t5-dead'); if (d) { d.value = '5'; }
    });
    t5_plotData = [];
    await saveTab5();
  }));
  eq('nothing was written on Tab 5 either',
     await safe(() => page.evaluate(() => (window.__WROTE || [])
       .filter(r => r && r.transaction_type === '2nd_Culling')
       .map(r => String(r.plot_name == null ? '' : r.plot_name))), ['?']), []);
  const t5 = await safe(lastToast, null);
  check('and it says which tab', !!t5 && /2nd Culling/i.test(t5.m));

  /* ── 5 · THE RULE IS IN THE SOURCE, not only in the behaviour ──── */
  console.log('\n── 5 · THE GATE CANNOT BE REMOVED QUIETLY ──');
  const src = fs.readFileSync(path.join(ROOT, 'operation', 'operation_batch_detail.html'), 'utf8');
  check('saveTab6 asks plotNamesAreReady', /plotNamesAreReady\(6,/.test(src));
  check('saveTab5 asks it too', /plotNamesAreReady\(5,/.test(src));
  check('and it waits for that tab\'s own sync chain',
        /_tabSyncChain\[tabKey\]/.test(src));

  await browser.close();
  server.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
