/* RETURNED SEEDLINGS MOVED TO A RESERVED PLOT ARE ON P-R CULLING.

   The office: "if the return seedlings go into Plot Reserved, it is the same
   as the others, P-R Culling in the batch record also must have its data".

   A Return_Transfer is not a Cull3_Transfer (this tab replaces those on every
   save), so the tab reads it on its own, feeds its destination row and never
   writes it back. Only an APPROVED Return Note counts.

   Run: node tests/a_return_to_a_reserved_plot_is_on_pr_culling.cjs
*/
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
/* The stub records every INSERT by table, so "no Nelos case was raised" is
   something this can actually check rather than assume. */
const FAKE_SUPABASE = `
window.__INSERTS = [];
window.__UPDATES = [];
window.supabase = { createClient: function () {
  function builder(table) {
    var b = { _t: table, _eq: {}, _in: null, _like: null, _one: false, _from: 0, _to: 1e9 };
    ['neq','is','or','not','gt','gte','lt','lte','ilike','order','limit','filter','match','contains','overlaps','select','range']
      .forEach(function (m) { b[m] = function () { return b; }; });
    b.eq = function (col, val) { b._eq[col] = val; return b; };
    b.in = function (col, vals) { b._in = { col: col, vals: vals.map(String) }; return b; };
    b.like = function (col, pat) { b._like = { col: col, pat: pat }; return b; };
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
      /* A delete answers with the rows it REMOVED. __DELETE_RETURNS set to
         an empty array is a delete that matched and was refused — no error,
         nothing gone — which is the state under test. */
      if (b._deleted) {
        return { data: window.__DELETE_RETURNS || b._rows(), error: null, count: 0 };
      }
      var rows = b._rows();
      return { data: b._one ? (rows[0] || null) : rows, error: null, count: rows.length };
    };
    b.then = function (r, j) { return Promise.resolve(b._settle()).then(r, j); };
    b.catch = function (f) { return Promise.resolve(b._settle()).catch(f); };
    b.finally = function (f) { return Promise.resolve(b._settle()).finally(f); };
    b.insert = function (rows) {
      window.__INSERTS.push({ table: table, rows: [].concat(rows || []) });
      return Promise.resolve({ data: null, error: null });
    };
    b.update = function (payload) {
      window.__UPDATES.push({ table: table, payload: payload });
      return b;
    };
    b.delete = function () {
      b._deleted = true;
      return b;
    };
    b.upsert = function (rows) {
      window.__INSERTS.push({ table: table, rows: [].concat(rows || []) });
      return Promise.resolve({ data: null, error: null });
    };
    return b;
  }
  return {
    from: builder,
    rpc: function () { return Promise.resolve({ data: null, error: null }); },
    channel: function () { var c = { on: function(){return c;}, subscribe: function(){return c;} }; return c; },
    removeChannel: function () {},
    storage: { from: function () { return { upload: function(){return Promise.resolve({data:null,error:null});},
                                            getPublicUrl: function(){return {data:{publicUrl:''}};} }; } },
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



const STAMP = ' [APPROVED by Joyce on 2026-12-14]';
const rowsFor = (approved) => ({
  shared_inventory_logs: [
    { id: 1, batch_name: '253', transaction_type: 'Seeds_Received', quantity_change: 1000,
      breed_name: 'IOI DxP', transaction_date: '2025-06-01', created_at: '2025-06-01T00:00:00Z',
      plot_name: null, remark: 'Seeds received. Supplier: IOI. DO_Qty: 1000.' },
    { id: 2, batch_name: '253', transaction_type: 'Transplanted', plot_name: 'B1', quantity_change: 100,
      remark: 'Transplanted from tray [P1] to Main Plot [B1]. Date: 2025-09-01' },
    { id: 3, batch_name: '253', transaction_type: 'Return_In', plot_name: 'B1', quantity_change: 10,
      remark: 'Return. RN: RN-DO-X01. DO: DO-X01. Taken from: B1. Date: 2026-12-14.' },
    { id: 4, batch_name: '253', transaction_type: 'Return_Transfer', plot_name: 'B1-R', quantity_change: 4,
      remark: 'Return transfer. RN: RN-DO-X01. From: [B1|return] To: [B1-R] Qty: 4. Date: 2026-12-14.' + (approved ? STAMP : '') },
    { id: 5, batch_name: '253', transaction_type: 'Return_Culled', plot_name: 'B1', quantity_change: 6,
      remark: 'Return culled. RN: RN-DO-X01. Date: 2026-12-14.' + (approved ? STAMP : '') }
  ],
  shared_do_records: [{ id: 1, do_number: 'DO-X01', al_number: 'AL1', total_qty: 30, status: 'Issued', remark: '',
    plot_1: 'B1', qty_1: 30, batch_1: '253', delivery_date: '2026-11-01' }],
  shared_al_orders: [], operation_trays: [], operation_batch_verifications: [], nelos_cases: []
});

async function look(browser, port, approved) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1100 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (/return transfers/.test(m.text())) errs.push(m.text()); });
  await page.route('**supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**cdn.tailwindcss.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
    body: 'document.addEventListener("DOMContentLoaded", function () { document.head.insertAdjacentHTML("beforeend", ' +
          JSON.stringify('<style>.hidden{display:none}</style>') + '); });' }));
  await page.route('**cdn.jsdelivr.net/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_SUPABASE }));
  await page.route('**cdnjs.cloudflare.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await page.route('**fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.addInitScript(({ uid, rows }) => {
    const user = { id: uid, email: 'esther@mjmnursery.com', user_metadata: { full_name: 'Esther Wong' } };
    window.__FAKE_SESSION = { access_token: 'x', user };
    window.__FAKE_PROFILE = { id: uid, email: user.email, full_name: 'Esther Wong', user_type: 'staff',
      permissions: { modules: { operation: 'admin', nelos: 'admin' }, manage_users: true } };
    window.__ROWS = rows;
    try { localStorage.clear(); } catch (e) {}
  }, { uid: UID, rows: rowsFor(approved) });
  await page.goto(`http://localhost:${port}/operation/operation_batch_detail.html?id=253`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4500);
  const seen = await page.evaluate(async () => {
    switchTab(6);
    await new Promise(r => setTimeout(r, 1500));
    if (typeof switchT6SubTab === 'function') switchT6SubTab('prculling');
    await new Promise(r => setTimeout(r, 400));
    const find = (p) => t6_plotData.findIndex(x => String(x.plot).trim().toUpperCase() === p);
    const r = find('B1-R'), b = find('B1');
    const row = r >= 0 ? document.getElementById('t6-row-' + r) : null;
    const wrote = [];
    const realReplace = window.safeReplaceLogs;
    window.safeReplaceLogs = (bt, t, logs) => { wrote.push(...logs); return Promise.resolve({ error: null }); };
    window.showToast = () => {}; window.confirm = () => true;
    try { await saveTab6(); } catch (e) {}
    window.safeReplaceLogs = realReplace;
    return {
      hasRow: r >= 0, rowShown: !!row && !row.classList.contains('hidden'),
      prQty: r >= 0 ? t6_plotData[r].qty : null,
      from: (r >= 0 ? (t6_plotData[r].transferFrom || '') : '') + ' ' + (row ? (row.querySelector('.t6-dest-qty')?.dataset.from || '') : ''),
      b1Sales: b >= 0 ? t6_plotData[b].sales : null, b1RetOut: b >= 0 ? t6_plotData[b].retOut : null,
      returnWrittenAsTransfer: wrote.some(l => l.transaction_type === 'Cull3_Transfer' && /RN-DO-X01/.test(l.remark || '') || (l.transaction_type === 'Cull3_Transfer' && String(l.plot_name).toUpperCase() === 'B1-R'))
    };
  });
  await ctx.close();
  return { seen, errs };
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const yes = await look(browser, port, true);
  const no = await look(browser, port, false);
  console.log('approved    :', JSON.stringify(yes.seen));
  console.log('not approved:', JSON.stringify(no.seen));
  const errs = yes.errs.concat(no.errs).filter(e => !/MJMReview is not defined/.test(e));
  const checks = [
    ['an approved return moved to B1-R gives B1-R its P-R Culling row', yes.seen.hasRow],
    ['and the row is shown', yes.seen.rowShown],
    ['with the 4 that arrived as its quantity', yes.seen.prQty === 4],
    ['the quantity says it came from B1 off the Return Note', /RN-DO-X01/.test(yes.seen.from) && /B1/.test(yes.seen.from)],
    ['B1 sold reads net of the return (30 - 10 = 20)', yes.seen.b1Sales === 20],
    ['and the returns culled or moved come off B1 (6 + 4)', yes.seen.b1RetOut === 10],
    ['the save never writes the return as a Cull3_Transfer', !yes.seen.returnWrittenAsTransfer],
    ['NOT approved: no B1-R row at all', !no.seen.hasRow],
    ['NOT approved: B1 sold is the whole DO (30)', no.seen.b1Sales === 30],
    ['NOT approved: nothing comes off B1', no.seen.b1RetOut === 0],
    ['no page errors', errs.length === 0],
  ];
  let bad = 0;
  for (const [l, p] of checks) { console.log((p ? 'ok   ' : 'FAIL ') + l); if (!p) bad++; }
  if (errs.length) console.log(errs.join('\n'));
  await browser.close(); server.close();
  process.exit(bad ? 1 : 0);
})();
