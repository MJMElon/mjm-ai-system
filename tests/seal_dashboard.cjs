/* SEAL MANAGE, the office side.
 *
 * Drives the real seal/seal_dashboard.html with a stubbed database and holds
 * it to what the office asked for:
 *
 *   - the module is HIDDEN until granted: a login with no seal level is sent
 *     back to the portal, as the Stock Inventory System is
 *   - it is called Seal Manage, and the ribbon [<- Portal] is the only way
 *     back: no Back button, and no User Access button either -- Settings is
 *     the one way into what the module is set to
 *   - Seal at MJM Nursery comes FIRST: in stock at the nursery, then every
 *     customer order, a running range read as one start and end
 *   - Seal at HQ opens on three blocks. Last seal number has a + that orders
 *     a RANGE, its start filled in after the last seal. Seal pending receive
 *     lists the orders; > opens one as its receiving check list in rows of
 *     1,000, ticked start-and-end and received in one go. Seals delivery to
 *     MJM Nursery opens the deliveries, which move like a parcel, with + New
 *     delivery on the right. Both carry a History in place of a show-received
 *     tick
 *   - site keys the start and end AGAIN, compared with what HQ sent
 *   - NELOS is off this page for now: no tab and no case links
 *   - Settings is an admin only, as a small gear at the end of the tabs
 *   - the SQL files carry ONE seal_raise_case and ONE seal_segments, word for word
 *
 * Run: NODE_PATH=/opt/node22/lib/node_modules node tests/seal_dashboard.cjs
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

const FAKE_SUPABASE = `
window.__RPC = [];
window.__INSERTS = [];
window.__UPDATES = [];
window.supabase = { createClient: function () {
  function builder(table) {
    var b = { _eq: {}, _neq: {}, _isnull: {} };
    ['or','not','gt','gte','lt','lte','ilike','order','limit','select','range']
      .forEach(function (m) { b[m] = function () { return b; }; });
    b.eq = function (c, v) { b._eq[c] = v; return b; };
    b.neq = function (c, v) { b._neq[c] = v; return b; };
    b.is = function (c, v) { b._isnull[c] = v; return b; };
    b._in = {};
    b.in = function (c, vs) { b._in[c] = (vs || []).map(String); return b; };
    b.single = b.maybeSingle = function () { b._one = true; return b; };
    b._settle = function () {
      (window.__FROMS = window.__FROMS || []).push(table);
      var rows = table === 'shared_profiles' ? [window.__FAKE_PROFILE] : ((window.__ROWS || {})[table] || []);
      rows = rows.filter(function (r) {
        for (var k in b._eq) if (String(r[k]) !== String(b._eq[k])) return false;
        for (var n in b._neq) if (String(r[n]) === String(b._neq[n])) return false;
        for (var z in b._isnull) if (b._isnull[z] === null && r[z] != null) return false;
        for (var q in b._in) if (b._in[q].indexOf(String(r[q])) < 0) return false;
        return true;
      });
      return { data: b._one ? (rows[0] || null) : rows, error: null };
    };
    b.then = function (r, j) {
      if (b._upd) { window.__UPDATES.push({ table: table, row: b._upd, eq: b._eq }); return Promise.resolve({ data: null, error: null }).then(r, j); }
      return Promise.resolve(b._settle()).then(r, j);
    };
    b.insert = function (rows) { window.__INSERTS.push({ table: table, rows: rows }); return Promise.resolve({ data: null, error: null }); };
    b.update = function (row) { b._upd = row; return b; };
    return b;
  }
  return {
    from: builder,
    storage: { from: function () { return { upload: function () { return Promise.resolve({ error: null }); }, getPublicUrl: function () { return { data: { publicUrl: 'x' } }; } }; } },
    rpc: function (fn, args) {
      window.__RPC.push({ fn: fn, args: args });
      // supabase-js hands back a builder, so .range() works whatever the answer.
      var withRange = function (p) { p.range = function () { return p; }; return p; };
      var d = (window.__RPCDATA || {})[fn];
      // seal_used_runs is the scan log grouped into runs: one run per scan row
      // is the same answer, the page adds up the overlap.
      if (d === undefined && fn === 'seal_used_runs') {
        if (window.__NO_USED_RUNS) return withRange(Promise.resolve({ data: null, error: { message: 'Could not find the function public.seal_used_runs without parameters in the schema cache', code: 'PGRST202' } }));
        d = ((window.__ROWS || {}).fcportal_scan_records || []).filter(function (x) { return x.do_number; })
          .map(function (x) { return { do_number: x.do_number, start_no: x.seal_no, end_no: x.seal_no, typed: !!x.keyed_by_hand }; });
      }
      if (typeof d === 'function') d = d(args);
      if (d && d.__error) return withRange(Promise.resolve({ data: null, error: { message: d.__error } }));
      // PostgREST stops at 1,000 rows and says nothing; .range() is the way past.
      var all = Array.isArray(d) ? d : (d || []);
      var q = { _from: 0, _to: 999 };
      q.range = function (a, b) { q._from = a; q._to = Math.min(b, a + 999); return q; };
      q.then = function (r, j) { return Promise.resolve({ data: Array.isArray(d) || !d ? all.slice(q._from, q._to + 1) : d, error: null }).then(r, j); };
      return q;
    },
    channel: function () { var c = { on: function(){return c;}, subscribe: function(){return c;} }; return c; },
    removeChannel: function () {},
    auth: {
      getSession: function () { return Promise.resolve({ data: { session: window.__FAKE_SESSION }, error: null }); },
      getUser: function () { return Promise.resolve({ data: { user: window.__FAKE_SESSION.user }, error: null }); },
      onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; },
      signOut: function () { return Promise.resolve({ error: null }); }
    }
  };
} };`;

// What seal_list hands back: one in-stock range the Customer page must not
// show, and AL-1240 split three ways -- pending, then 100 already scanned,
// then pending again. On Seal with Customer all three are one customer still
// to collect, so it is one run and must read as one start and end.
const SEGMENTS = [
  { seg_status: 'collected', start_code: '009001', end_code: '009600', start_no: 9001, end_no: 9600, qty: 600, al_number: 'AL-1234', customer_name: 'Ah Seng Farm', consent_at: '2026-10-03T02:00:00Z', do_number: 'DO-1234-01', open_problems: 0 },
  { seg_status: 'pending',   start_code: '009601', end_code: '010000', start_no: 9601, end_no: 10000, qty: 400, al_number: 'AL-1234', customer_name: 'Ah Seng Farm', consent_at: '2026-10-03T02:00:00Z', do_number: null, open_problems: 0 },
  { seg_status: 'pending',   start_code: '010001', end_code: '010500', start_no: 10001, end_no: 10500, qty: 500, al_number: 'AL-1240', customer_name: 'Kebun Maju', consent_id: '41', consent_at: '2026-10-05T02:00:00Z', do_number: null, open_problems: 1 },
  { seg_status: 'scanned',   start_code: '010501', end_code: '010600', start_no: 10501, end_no: 10600, qty: 100, al_number: 'AL-1240', customer_name: 'Kebun Maju', consent_id: '41', consent_at: '2026-10-05T02:00:00Z', do_number: null, open_problems: 1 },
  { seg_status: 'pending',   start_code: '010601', end_code: '012000', start_no: 10601, end_no: 12000, qty: 1400, al_number: 'AL-1240', customer_name: 'Kebun Maju', consent_id: '41', consent_at: '2026-10-05T02:00:00Z', do_number: null, open_problems: 1 },
  { seg_status: 'in_stock',  start_code: '012001', end_code: '020000', start_no: 12001, end_no: 20000, qty: 8000, al_number: null, customer_name: null, consent_at: '2026-10-01T00:00:00Z', do_number: null, open_problems: 0 },
];
const PROBLEMS = [
  { id: 7, kind: 'consent_overlap', status: 'open', seal_from: '010001', seal_to: '010050', qty: 50,
    al_number: 'AL-1240', customer_name: 'Kebun Maju', other_al: 'AL-1234', other_customer: 'Ah Seng Farm',
    detail: 'Seals 010001 - 010050 were given twice.', nelos_case_id: 88, created_at: '2026-10-06T00:00:00Z' },
];
const DELIVERIES = [
  { id: 5, site: 'UNN 1', status: 'packed', ranges: [{ start: '030001', end: '031000' }], packed_by: 'Amy', packed_at: '2026-10-20T01:00:00Z' },
  { id: 4, site: 'UNN 1', status: 'delivered', ranges: [{ start: '029001', end: '030000' }], packed_by: 'Amy', packed_at: '2026-10-18T01:00:00Z', delivered_by: 'Amy', delivered_at: '2026-10-19T01:00:00Z' },
];
// One order of 2,500 from 040001: the first 1,000 received, the rest to come.
const ORDERS = [
  { id: 3, start_code: '040001', end_code: '042500', start_no: 40001, end_no: 42500, qty: 2500, status: 'Ordered', order_date: '2026-10-20', created_by: 'Amy' },
];
const HQ_RECEIPTS = [
  { id: 9, order_id: 3, ranges: [{ start: '040001', end: '041000' }], received_by: 'Amy', received_date: '2026-10-22' },
];
const RPCDATA = {
  seal_missed_scans: [{ al_number: 'AL-1234', customer_name: 'Ah Seng Farm', start_code: '009550', end_code: '009560', start_no: 9550, end_no: 9560, qty: 11,
                        do_before: 'DO-1234-01', do_after: 'DO-1234-02', problem_id: 61, nelos_case_id: 89 }],
  seal_settle_scan: 'Seals 009550 - 009560 (11) settled as delivered on DO DO-1234-01 by Office.',
  seal_nelos_cases: [
    { id: 88, title: 'Seals 010001 - 010050 given twice, already with Ah Seng Farm (AL-1234), for Kebun Maju (AL-1240)', status: 'open', assigned_module: 'nursery_ops', assigned_module_label: 'Nursery Operation', assignee_name: 'Admin 2', created_at: '2026-10-06T00:00:00Z' },
    { id: 80, title: 'Seal 009001 collected but on no consent', status: 'closed', assigned_module: 'nursery_ops', assigned_module_label: 'Nursery Operation', assignee_name: null, created_at: '2026-10-01T00:00:00Z' },
  ],
  seal_hq_summary: [{ last_code: '042500', next_code: '042501', hq_received: 6000, hq_stock: 4000, on_the_way: 2000, site_stock: 8000,
                      last_ordered_code: '042500', next_order_code: '042501', pending_receive: 1500 }],
  seal_hq_stock: [{ start_code: '031001', end_code: '033000', start_no: 31001, end_no: 33000, qty: 2000, received_date: '2026-10-15' },
                  { start_code: '033001', end_code: '035000', start_no: 33001, end_no: 35000, qty: 2000, received_date: '2026-10-16' }],
};

let fails = 0;
function is(got, want, msg) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log((ok ? 'pass  ' : 'FAIL  ') + msg + (ok ? '' : '\n        got  ' + JSON.stringify(got) + '\n        want ' + JSON.stringify(want)));
}

async function open(browser, port, level, tab) {
  const page = await browser.newPage();
  // Catch-all FIRST: routes match in reverse registration order.
  await page.route('**/*', (r) => {
    const u = r.request().url();
    if (u.startsWith('http://localhost:' + port)) return r.continue();
    return r.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  await page.route('**cdn.tailwindcss.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
    // SEAL_TW_CSS names a Tailwind build of the page, for screenshots that
    // look like the real thing; the checks themselves do not need it.
    body: 'document.addEventListener("DOMContentLoaded",function(){var s=document.createElement("style");s.textContent='
      + JSON.stringify((process.env.SEAL_TW_CSS ? fs.readFileSync(process.env.SEAL_TW_CSS, 'utf8') : '') + '.hidden{display:none}')
      + ';document.head.appendChild(s)});' }));
  await page.route('**cdn.jsdelivr.net/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_SUPABASE }));
  await page.addInitScript(({ level, segs, probs, dels, rpc, ords, hqr }) => {
    const user = { id: 'u1', email: 'office@mjmnursery.com', user_metadata: { full_name: 'Office' } };
    window.__FAKE_SESSION = { access_token: 'x', user };
    const modules = { operation: 'admin' };
    if (level) modules.seal = level;
    window.__FAKE_PROFILE = { id: 'u1', email: user.email, user_type: 'system', permissions: { modules } };
    window.__RPCDATA = Object.assign({ seal_list: segs }, rpc);
    window.__ROWS = { seal_problems: probs, seal_settings: [{ id: 1, enforce_stock: false }], nelos_modules: [],
                      seal_deliveries: dels, seal_orders: ords, seal_hq_receipts: hqr, seal_receipts: [],
                      shared_do_records: [{ do_number: 'DO-1234-01', al_number: 'AL-1234', delivery_date: '2026-10-12' },
                                          { do_number: 'DO-1234-02', al_number: 'AL-1234', delivery_date: '2026-10-14' }],
                      mobile_consent_records: [{ id: 41, al_number: 'AL-1240', customer_name: 'Kebun Maju', consent_qty: 2000, created_at: '2026-10-05T02:00:00Z',
                        seal_ranges: [{ start: '010001', end: '012000' }], signature_data: 'data:image/png;base64,iVBORw0KGgo=', photo_url: null },
                        { id: 42, al_number: 'AL-1240', customer_name: 'Kebun Maju', consent_qty: 10, created_at: '2026-10-06T02:00:00Z',
                        seal_ranges: [{ start: '012001', end: '012010' }] }],
                      // Scans of AL-1240: a phone files them under either consent of the order.
                      fcportal_scan_records: [
                        { id: 1, consent_id: 42, al_number: 'AL-1240', barcode: '010501', seal_no: 10501 },
                        { id: 2, consent_id: 41, al_number: 'AL-1240', barcode: '010502', seal_no: 10502 },
                        { id: 3, consent_id: 41, al_number: 'AL-1240', barcode: '012005', seal_no: 12005 },
                        { id: 4, consent_id: 41, al_number: 'AL-1240', barcode: '013000', seal_no: 13000 },
                        { id: 5, consent_id: 9, al_number: 'AL-9999', barcode: '010503', seal_no: 10503 },
                        // Seal used: on DO-1234-01, two scanned, one keyed by hand, the rest went out unscanned.
                        { id: 6, consent_id: 7, al_number: 'AL-1234', barcode: '009001', seal_no: 9001, do_number: 'DO-1234-01' },
                        { id: 7, consent_id: 7, al_number: 'AL-1234', barcode: '009002', seal_no: 9002, do_number: 'DO-1234-01' },
                        { id: 8, consent_id: 7, al_number: 'AL-1234', barcode: '009003', seal_no: 9003, do_number: 'DO-1234-01', keyed_by_hand: true }] };
    window.alert = () => {};
    window.confirm = () => true;
  }, { level, segs: SEGMENTS, probs: PROBLEMS, dels: DELIVERIES, rpc: RPCDATA, ords: ORDERS, hqr: HQ_RECEIPTS });
  await page.goto('http://localhost:' + port + '/seal/seal_dashboard.html' + (tab ? '?tab=' + tab : ''), { waitUntil: 'domcontentloaded' });
  return page;
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  try {
    // ── no level: sent back to the portal ──
    let page = await open(browser, port, null);
    await page.waitForURL(/index\.html/, { timeout: 5000 }).catch(() => {});
    is(/index\.html/.test(page.url()), true, 'a login with no seal level is sent back to the portal');
    await page.close();

    // ── normal level: Seal at MJM Nursery first ──
    page = await open(browser, port, 'normal');
    await page.waitForSelector('#list-table table', { timeout: 5000 });
    is(await page.title(), 'Seal Manage', 'the module is called Seal Manage');
    is(await page.$eval('#mjm-ribbon', (e) => e.dataset.center), 'Seal Manage', 'and the ribbon says so');
    is(await page.$$eval('#main a', (as) => as.filter((a) => /back to main portal|user access/i.test(a.textContent)).length), 0,
      'no Back to Main Portal and no User Access button, only the ribbon [<- Portal]');
    is(await page.$$eval('#tabs .tab:not(.hidden)', (b) => b.map((x) => x.textContent.trim().replace(/\s+/g, ' '))),
      ['Nursery', 'HQ', 'Report'], 'three tabs with short labels, and no NELOS tab');
    is(await page.$$eval('#tabs .tab:not(.hidden)', (b) => b.map((x) => { const s = x.querySelector('svg'); return s ? [s.getBoundingClientRect().width, getComputedStyle(s).strokeWidth] : null; })),
      [[16, '2px'], [16, '2px'], [16, '2px']],
      'every tab carries one icon, the same size and stroke');
    const tabBox = await page.$$eval('#tabs .tabs-main .tab', (b) => b.map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    is(new Set(tabBox.map((x) => x.join('x'))).size, 1, 'the three tabs are the same width and height');
    is(await page.$eval('#tabs .tab.on', (b) => getComputedStyle(b).borderBottomColor), 'rgb(16, 185, 129)', 'the open tab is marked by a green line under it');
    is(await page.$$eval('[data-pane="nelos"], #nelos-table, #missed-card, #nelos-todo', (e) => e.length), 0, 'the NELOS cases are off this page');
    is(await page.$eval('#tabs .tab.on', (b) => b.dataset.tab), 'nursery', 'and the page opens on Seal at MJM Nursery');
    if (process.env.SEAL_SHOTS) await page.screenshot({ path: process.env.SEAL_SHOTS + '/seal_nursery.png', fullPage: true });

    const blocks = await page.$$eval('[data-nv]', (els) => els.map((e) => [e.querySelector('.uppercase').textContent, e.querySelector('.text-2xl').textContent]));
    is(blocks, [['Seal with Customer', '2,400'], ['Seal in MJM Nursery Cabinet', '8,000'], ['Seal used', '600']],
      'three blocks: with customer (consent signed, not collected), the nursery cabinet, and used');
    is(await page.$eval('#nb-cust', (e) => e.classList.contains('on')), true, 'and the list under them opens on Seal with Customer');
    is(await page.$$eval('[data-nv] .text-2xl ~ div', (d) => d.length), 0, 'each block is its title and its qty, nothing under them');
    is(await page.$$eval('#list-note, #rp-note', (d) => d.length), 0, 'and no line beside the search bar');
    const rowsOf = () => page.$$eval('#list-table tbody tr', (t) => t.map((r) => [...r.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim())));
    is(await page.$$eval('#list-table thead th', (t) => t.map((h) => h.textContent.trim())), ['Seal range ▼', 'Qty', 'Scanned', 'Customer', 'Consent date', ''],
      'Seal with Customer: range, qty, how much is scanned, customer, consent date, and a button');
    is(await rowsOf(), [['010001 – 012000', '2,000', '100 of 2,000', 'Kebun MajuAL-1240', '05 Oct 2026', 'View consent Key DO'],
      ['009601 – 010000', '400', 'Not scanned', 'Ah Seng FarmAL-1234', '03 Oct 2026', 'Key DO']],
      'one flat list NEWEST FIRST across customers, and a run part-scanned still reads as one start and end');
    is((await page.$eval('#list-table', (e) => e.textContent)).includes('009001'), false, 'a used seal is not listed as with the customer');
    await page.click('#nv-sort');
    is((await rowsOf()).map((r) => r[0]), ['009601 – 010000', '010001 – 012000'], 'pressing Seal range turns it to ascending');
    await page.click('#nv-sort');
    await page.click('#list-table [data-consent]');
    await page.waitForFunction(() => /Signature/.test(document.getElementById('modal-body').textContent), null, { timeout: 3000 }).catch(() => {});
    is(await page.$eval('#modal-title', (e) => e.textContent), 'Signed consent', 'View consent opens the signed consent');
    const cm = await page.$eval('#modal-body', (e) => e.textContent.replace(/\s+/g, ' '));
    is(cm.includes('Kebun Maju') && cm.includes('010001 – 012000') && cm.includes('Signature'), true, 'with the seals given and the signature');
    if (process.env.SEAL_SHOTS) await page.screenshot({ path: process.env.SEAL_SHOTS + '/seal_consent.png', fullPage: true });
    is(await page.$$eval('#modal-body [data-sc-edit], #modal-body [data-sc-return]', (b) => b.length), 2, 'a consent offers Edit seal numbers and Return seals');
    is(await page.$eval('#modal-body details.sl-log', (d) => [d.open, d.querySelector('summary').textContent.replace(/\s+/g, ' ').trim()]),
      [true, 'Seal log — 2 of 2,000 issued scanned'], 'the seal log is a section that opens and closes, and counts the seals of this order scanned whatever consent the phone filed them under');
    is(await page.$$eval('#modal-body .sl-box.sl-hit', (b) => b.map((x) => x.textContent).filter((t) => t !== '000000')), ['010501', '010502'],
      'a scanned seal is green, by its number');
    is(await page.$$eval('#modal-body .sl-box.sl-extra', (b) => b.map((x) => x.textContent)), ['013000'],
      'a seal another consent of the order was given is not counted here, and one given to none is named');
    await page.click('#modal-body details.sl-log summary');
    is(await page.$eval('#modal-body details.sl-log', (d) => d.open), false, 'pressing its heading folds it away');
    await page.click('#modal-body [data-sc-return]');
    is(await page.$eval('#modal-title', (e) => e.textContent), 'Return seals', 'Return seals opens its form');
    await page.fill('#sc-box [data-k="start"]', '011901');
    await page.fill('#sc-box [data-k="end"]', '012000');
    await page.fill('#sc-reason', 'collected less');
    page.once('dialog', (d) => d.accept());
    await page.click('#sc-save');
    await page.waitForFunction(() => window.__RPC.some((c) => c.fn === 'seal_consent_change'), null, { timeout: 3000 }).catch(() => {});
    const ret = await page.evaluate(() => window.__RPC.filter((c) => c.fn === 'seal_consent_change').map((c) => c.args));
    is(ret.length && [ret[0].p_kind, ret[0].p_ranges, ret[0].p_reason], ['return', [{ start: '011901', end: '012000' }], 'collected less'],
      'a return is one call to seal_consent_change with the ranges handed back');
    await page.evaluate(() => closeModal());
    is(await page.$$eval('#list-table tbody tr', (t) => t.map((r) => r.className)), ['row-some', 'row-none'],
      'each run with a customer is coloured by how much of it is scanned');

    is(await page.evaluate(() => [range('1101', '1200'), range('1101'), range('009297', '009300'), sealCode(1101, 4), range('AB12')]),
      ['001101 – 001200', '001101', '009297 – 009300', '001101', 'AB12'],
      'a seal keyed without its zeros reads at least six digits, a wider one keeps its width');
    await page.click('#nb-cab');
    is(await page.$$eval('#list-table tbody tr', (t) => t.map((r) => [...r.children].slice(0, 2).map((c) => c.textContent.trim()))),
      [['012001 – 020000', '8,000']], 'pressing the cabinet lists what is in it');
    await page.click('#nb-used');
    is(await page.$$eval('#list-table tbody tr', (t) => t.map((r) => [...r.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim()))),
      [['009001 – 009600', '600', '2 scanned1 keyed by hand597 not scanned', 'Ah Seng FarmAL-1234', 'DO-1234-01', '12 Oct 2026', '']],
      'Seal used names the seals, how each went out (scanned, keyed by hand, not scanned), the customer, the DO number and the DO date');
    is(await page.evaluate(() => [window.__RPC.some((c) => c.fn === 'seal_used_runs'), typeof usedRunsMissing === 'boolean' && !usedRunsMissing,
      Object.values(usedScans).length > 0 && Object.values(usedScans).every((v) => Array.isArray(v))]),
      [true, true, true], 'the scan split is ONE call to seal_used_runs, and the scan log is not paged row by row (that was the slow load)');
    is(await page.$eval('#list-table tbody tr', (r) => r.className), 'row-none', 'a used run with seals not scanned is marked amber, like Seal with Customer');
    if (process.env.SEAL_SHOTS) await page.screenshot({ path: process.env.SEAL_SHOTS + '/seal_used.png', fullPage: true });
    is(await page.$$eval('#list-table tbody tr:first-child .ico-btn', (b) => b.map((x) => x.title).filter((t) => t !== 'View consent')), ['Edit seal number', 'Delete seal'],
      'a Seal used row offers Edit and Delete as icons, beside View consent where the run has a consent');
    await page.click('[data-used-edit="0"]');
    await page.fill('#uc-from', '009003'); await page.fill('#uc-to', '009004'); await page.fill('#uc-new', '070001');
    is(await page.$eval('#uc-new-to', (e) => e.textContent), '070002', 'Edit works out the new last seal from the count');
    page.once('dialog', (d) => d.accept());
    await page.click('#uc-save');
    await page.waitForFunction(() => window.__RPC.some((c) => c.fn === 'seal_used_change'), null, { timeout: 3000 }).catch(() => {});
    is(await page.evaluate(() => window.__RPC.filter((c) => c.fn === 'seal_used_change').map((c) => [c.args.p_al, c.args.p_from, c.args.p_to, c.args.p_new_from])),
      [['AL-1234', '009003', '009004', '070001']], 'Edit is one call to seal_used_change, old range and the new first seal');
    await page.click('#nb-used');
    await page.waitForSelector('[data-used-del="0"]', { timeout: 3000 });
    await page.click('[data-used-del="0"]');
    await page.fill('#uc-from', '009600'); await page.fill('#uc-to', '009600');
    page.once('dialog', (d) => d.accept());
    await page.click('#uc-save');
    await page.waitForFunction(() => window.__RPC.filter((c) => c.fn === 'seal_used_change').length > 1, null, { timeout: 3000 }).catch(() => {});
    is(await page.evaluate(() => window.__RPC.filter((c) => c.fn === 'seal_used_change').map((c) => [c.args.p_from, c.args.p_to, c.args.p_new_from])[1]),
      ['009600', '009600', null], 'Delete is the same call with no new number');
    await page.click('#nb-used');
    await page.waitForSelector('[data-used-del="0"]', { timeout: 3000 });
    await page.click('[data-used-del="0"]');
    await page.fill('#uc-from', '008000');
    await page.click('#uc-save');
    is(await page.$eval('#uc-msg', (e) => e.textContent.includes('inside this run')), true, 'a seal outside the run is refused before anything is sent');
    await page.evaluate(() => closeModal());
    await page.click('#nb-cust');

    await page.fill('#q', '9655');
    await page.waitForFunction(() => window.__RPC.some((c) => c.fn === 'seal_list' && c.args.p_search === '9655'), null, { timeout: 3000 }).catch(() => {});
    is(await page.evaluate(() => window.__RPC.some((c) => c.fn === 'seal_list' && c.args.p_search === '9655')), true,
      'a typed seal number is asked of the database');
    // A search shows EVERY match, whichever block it is in, and sums them.
    // (The stub answers all six segments to any search.)
    await page.waitForSelector('[data-search-total]', { timeout: 3000 }).catch(() => {});
    is(await page.$$eval('#list-table [data-part]', (e) => e.map((x) => x.dataset.part).join(',')), 'cust,cab,used',
      'a search lists the matches of all three blocks, not only the block pressed');
    is(await page.$eval('[data-search-total]', (e) => e.textContent).catch(() => null), '11,000', 'and the qty of the whole search is summed above them');
    is(await page.$$eval('#list-table [data-list-total]', (e) => e.map((x) => x.textContent).join('|')), '2,400|8,000|600',
      'each block of the search ends in its own Total');
    await page.click('#nb-cab');
    await page.waitForFunction(() => !document.querySelector('[data-search-total]'), null, { timeout: 3000 }).catch(() => {});
    is(await page.$eval('#q', (e) => e.value), '', 'pressing a block clears the search and shows that block');
    is(await page.$eval('#list-table [data-list-total]', (e) => e.textContent).catch(() => null), '8,000', 'and a plain list carries a Total row too');

    // ── Seal at HQ: three blocks, ONE view under them ──
    await page.click('[data-tab="hq"]');
    await page.waitForSelector('#hq-view-body table', { timeout: 3000 });
    is(await page.$eval('#blk-last', (e) => e.textContent.includes('Seal in HQ Cabinet')), true, 'block 1 is called Seal in HQ Cabinet');
    is(await page.$eval('#blk-last-qty', (e) => e.textContent), '4,000', 'and counts what is in the cabinet');
    is(await page.$eval('#blk-last-sub', (e) => e.textContent), 'Last seal 042500 · next order starts 042501', 'the last seal and the next order start are a small line under it');
    is(await page.$eval('#blk-pending-qty', (e) => e.textContent), '1,500', 'block 2 is the seals still to be received');
    is(await page.$eval('#blk-deliver-qty', (e) => e.textContent), '2,000', 'block 3 is the seals delivering to the nursery');
    is(await page.$eval('#hq-view-title', (e) => e.textContent), 'Seal in HQ Cabinet', 'the view under the blocks opens on the cabinet');
    is(await page.$eval('#blk-last', (e) => e.classList.contains('on')), true, 'and its block is marked as the one showing');
    const cab = await page.$$eval('#hq-view-body tbody tr', (t) => t.map((r) => [...r.children].map((c) => c.textContent.trim())));
    is(cab, [['031001 – 035000', '4,000']], 'the cabinet is the seals In HQ only, two receipts that meet as one run');
    const align = await page.$eval('#hq-view-body table', (t) => [...t.querySelectorAll('th')].map((h, i) =>
      [getComputedStyle(h).textAlign, getComputedStyle(t.querySelector('tbody tr').children[i]).textAlign]));
    is(align.map(([h, d]) => (h === 'start' ? 'left' : h) === (d === 'start' ? 'left' : d)), [true, true], 'every heading sits on the same side as its figures (Qty right over the numbers)');
    is(await page.$$eval('#btn-order2, #blk-pending .plus', (x) => x.length), 0, 'Seal pending receive carries no + any more');
    is(await page.$$eval('.chip, #hq-filter, #hq-list', (x) => x.length), 0, 'no All / In HQ / Delivering chips any more');
    is(await page.isVisible('#modal'), false, 'pressing a block opens no window');
    // SEAL_SHOTS=dir saves what the page looks like, for a person to check.
    if (process.env.SEAL_SHOTS) await page.screenshot({ path: process.env.SEAL_SHOTS + '/seal_hq.png', fullPage: true });

    // + on block 1: order a range, in a window
    await page.click('#btn-order');
    is(await page.$eval('#modal-title', (e) => e.textContent), 'New Seal Order', 'the + opens New Seal Order in a window');
    is(await page.$eval('#ord-start', (e) => e.value), '042501', 'the start is filled in after the last seal');
    is(await page.$eval('#ord-start', (e) => parseFloat(getComputedStyle(e).fontSize)) >= 16, true, 'the order window is set a size up');
    await page.fill('#ord-start', '042601');
    await page.waitForFunction(() => /would start at/.test(document.getElementById('ord-warn').textContent), null, { timeout: 2000 }).catch(() => {});
    is((await page.$eval('#ord-warn', (e) => e.textContent)).includes('the next order would start at 042501'), true, 'a start other than last order + 1 is warned about');
    if (process.env.SEAL_SHOTS) await page.screenshot({ path: process.env.SEAL_SHOTS + '/seal_order.png', fullPage: true });
    await page.fill('#ord-start', '042501');
    await page.waitForFunction(() => !document.getElementById('ord-warn').textContent, null, { timeout: 2000 }).catch(() => {});
    is(await page.$eval('#ord-warn', (e) => e.textContent), '', 'and the warning goes when it is put back');
    await page.fill('#ord-end', '052500');
    await page.waitForFunction(() => /10,000/.test(document.getElementById('ord-msg').textContent), null, { timeout: 2000 }).catch(() => {});
    is((await page.$eval('#ord-msg', (e) => e.textContent)).includes('10,000 seals, 10 rows of 1,000'), true, 'it says how many seals and how many rows of 1,000');
    await page.click('#ord-save');
    await page.waitForFunction(() => window.__INSERTS.some((x) => x.table === 'seal_orders'), null, { timeout: 2000 }).catch(() => {});
    const ord = await page.evaluate(() => (window.__INSERTS.find((x) => x.table === 'seal_orders') || {}).rows);
    is(ord && [ord[0].start_code, ord[0].end_code, ord[0].qty, ord[0].created_by], ['042501', '052500', 10000, 'Office'], 'Save writes the order with its range');
    is(await page.isVisible('#modal'), false, 'and the window closes');
    await page.waitForFunction(() => document.getElementById('hq-view-title').textContent === 'Seal pending receive', null, { timeout: 3000 }).catch(() => {});
    is(await page.$eval('#hq-view-title', (e) => e.textContent), 'Seal pending receive', 'and the view below moves to the orders waiting');

    // block 2: the list below
    await page.click('#blk-last');
    await page.click('#blk-pending');
    await page.waitForSelector('#hq-view-body tbody tr', { timeout: 3000 });
    is(await page.$eval('#blk-pending', (e) => e.classList.contains('on')), true, 'pressing block 2 marks it');
    const prow = await page.$eval('#hq-view-body tbody tr', (r) => [...r.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim()));
    is([prow[0], prow[1].startsWith('040001 – 042500'), prow[2], prow[3]], ['20 Oct 2026', true, 'Amy', '>'], 'the view below lists each order: date, range, by whom, >');
    await page.click('#hq-view-body tbody tr button');
    await page.waitForSelector('#hq-view-body .chunk', { timeout: 3000 });
    is(await page.$eval('#hq-view-title', (e) => e.textContent), 'Order : 20 Oct 2026, 040001 – 042500 receiving check list', 'the order opens below as its receiving check list');
    is(await page.isVisible('#hq-view-back'), true, 'with a Back to the list');
    const chunks = await page.$$eval('#hq-view-body .chunk', (cs) => cs.map((c) => c.textContent.replace(/\s+/g, ' ').trim()));
    is(chunks.length === 3 && chunks[0].includes('Received by Amy'), true, '2,500 seals as three rows, the first already received');
    is(await page.$$eval('#hq-view-body .chunk-head > div', (d) => d.map((x) => x.textContent)), ['Range', 'Quantity', 'Status'], 'the check list has its column headings');
    is((await page.$eval('#hq-view-body', (e) => e.textContent)).includes('Tick the first row'), false, 'and no subtitle above it');
    is(await page.$$eval('#rcv-clear', (x) => x.length), 0, 'Clear is not offered while nothing is ticked');
    await page.check('#hq-view-body input[data-s="41001"]');
    await page.check('#hq-view-body input[data-s="42001"]');
    is((await page.$eval('#hq-view-body', (e) => e.textContent)).includes('2 rows ticked · 1,500 seals'), true, 'tick a start and an end, and it counts them');
    is(await page.$$eval('#rcv-clear', (x) => x.length), 1, 'and Clear appears once something is ticked');
    if (process.env.SEAL_SHOTS) await page.screenshot({ path: process.env.SEAL_SHOTS + '/seal_receive.png', fullPage: true });
    await page.click('#rcv-save');
    await page.waitForFunction(() => window.__INSERTS.some((x) => x.table === 'seal_hq_receipts'), null, { timeout: 2000 }).catch(() => {});
    const rcv = await page.evaluate(() => (window.__INSERTS.find((x) => x.table === 'seal_hq_receipts') || {}).rows);
    is(rcv && [rcv[0].order_id, rcv[0].ranges], [3, [{ start: '041001', end: '042500' }]], 'Receive ticked writes one receipt for the ticked rows');
    await page.click('#hq-view-back');
    await page.waitForSelector('#hq-view-body tbody tr', { timeout: 3000 });
    await page.click('#hq-view-actions button:has-text("History")');
    await page.waitForFunction(() => /history/.test(document.getElementById('hq-view-title').textContent), null, { timeout: 3000 }).catch(() => {});
    is(await page.$eval('#hq-view-title', (e) => e.textContent), 'Received at HQ — history', 'History switches the view to what HQ received');
    is(await page.isVisible('#modal'), false, 'still no window');

    // block 3: the deliveries below
    await page.click('#blk-deliver');
    await page.waitForSelector('#hq-view-body .track', { timeout: 3000 });
    is(await page.$eval('#hq-view-title', (e) => e.textContent), 'Seals delivery to MJM Nursery', 'pressing block 3 shows the deliveries below');
    const cards = await page.$$eval('#hq-view-body .track', (ts) => ts.map((t) => [...t.querySelectorAll('.stop')].map((s) => s.classList.contains('done') ? 'done' : s.classList.contains('now') ? 'now' : '-')));
    is(cards, [['done', 'now', '-'], ['done', 'done', 'now']], 'a packed delivery waits to reach the site office, a delivered one waits for the nursery');
    await page.click('#hq-view-body button:has-text("Mark delivered")');
    await page.waitForFunction(() => window.__UPDATES.length > 0, null, { timeout: 2000 }).catch(() => {});
    const upd = await page.evaluate(() => window.__UPDATES[0]);
    is([upd && upd.table, upd && upd.row.status, upd && upd.row.delivered_by], ['seal_deliveries', 'delivered', 'Office'], 'Mark delivered writes who and when');

    // Site keys it again -- delivery #4 sent 029001 - 030000.
    await page.waitForSelector('#hq-view-body .track', { timeout: 3000 });
    await page.click('#hq-view-body .space-y-3 > div:nth-child(2) button:has-text("confirm receive")');
    await page.fill('#cbox-4 [data-k="start"]', '029001');
    await page.fill('#cbox-4 [data-k="end"]', '029950');
    await page.waitForFunction(() => /Does not match/.test(document.getElementById('cmsg-4').textContent), null, { timeout: 2000 }).catch(() => {});
    is((await page.$eval('#cmsg-4', (e) => e.textContent)).includes('50 sent but not keyed: 029951 – 030000'), true,
      'a short count says which seals were not keyed');
    await page.fill('#cbox-4 [data-k="end"]', '030000');
    await page.waitForFunction(() => /Matches/.test(document.getElementById('cmsg-4').textContent), null, { timeout: 2000 }).catch(() => {});
    await page.click('#csave-4');
    await page.waitForFunction(() => window.__INSERTS.some((x) => x.table === 'seal_receipts'), null, { timeout: 2000 }).catch(() => {});
    const rc = await page.evaluate(() => (window.__INSERTS.find((x) => x.table === 'seal_receipts') || {}).rows);
    is(rc && [rc[0].delivery_id, rc[0].received_by, rc[0].site], [4, 'Office', 'UNN 1'], 'confirming saves a site receipt naming the delivery');

    // + on block 3: a new delivery, in a window
    await page.click('#btn-deliver');
    is(await page.$eval('#modal-title', (e) => e.textContent), 'New delivery to MJM Nursery', 'the + opens New delivery in a window');
    is(await page.$$eval('#dv-fill, #dv-fill-qty', (x) => x.length), 0, 'no Fill from HQ stock');
    is(await page.$eval('#modal-body', (e) => !!e.querySelector('p')), false, 'and no subtitle');
    is(await page.$eval('#dv-remark', (e) => [e.tagName, !!(e.compareDocumentPosition(document.getElementById('dv-ranges')) & Node.DOCUMENT_POSITION_PRECEDING)]),
      ['TEXTAREA', true], 'Remark is a larger box, under the seal ranges');
    // Not in the cabinet: 035001 onward never reached HQ.
    await page.fill('#dv-ranges [data-k="start"]', '034501');
    await page.fill('#dv-ranges [data-k="end"]', '035500');
    await page.waitForFunction(() => /not in the HQ cabinet/.test(document.getElementById('dv-ranges').textContent), null, { timeout: 2000 }).catch(() => {});
    is((await page.$eval('#dv-ranges', (e) => e.textContent)).includes('035001 – 035500: not in the HQ cabinet'), true, 'a seal not in the HQ cabinet is named');
    if (process.env.SEAL_SHOTS) await page.screenshot({ path: process.env.SEAL_SHOTS + '/seal_delivery.png', fullPage: true });
    await page.click('#dv-save');
    is(await page.evaluate(() => window.__INSERTS.some((x) => x.table === 'seal_deliveries')), false, 'and cannot be saved');
    // Backwards.
    await page.fill('#dv-ranges [data-k="start"]', '033500');
    await page.fill('#dv-ranges [data-k="end"]', '031001');
    await page.click('#dv-save');
    is(await page.evaluate(() => window.__INSERTS.some((x) => x.table === 'seal_deliveries')), false, 'a range keyed backwards cannot be saved, even before the check has run');
    await page.waitForFunction(() => /before the first/.test(document.getElementById('dv-ranges').textContent), null, { timeout: 2000 }).catch(() => {});
    is((await page.$eval('#dv-ranges', (e) => e.textContent)).includes('The last seal is before the first'), true, 'and says why');
    await page.fill('#dv-ranges [data-k="start"]', '031001');
    await page.fill('#dv-ranges [data-k="end"]', '033500');
    await page.waitForFunction(() => !/cabinet|before the first/.test(document.getElementById('dv-ranges').textContent), null, { timeout: 2000 }).catch(() => {});
    await page.click('#dv-save');
    await page.waitForFunction(() => window.__INSERTS.some((x) => x.table === 'seal_deliveries'), null, { timeout: 2000 }).catch(() => {});
    const dv = await page.evaluate(() => (window.__INSERTS.find((x) => x.table === 'seal_deliveries') || {}).rows);
    is(dv && [dv[0].status, dv[0].packed_by, dv[0].ranges], ['packed', 'Office', [{ start: '031001', end: '033500' }]], 'a new delivery is saved Packed, by whoever packed it');
    is(await page.isVisible('#modal'), false, 'and the window closes');
    await page.waitForSelector('#hq-view-actions button', { timeout: 3000 });
    await page.click('#hq-view-actions button:has-text("History")');
    await page.waitForFunction(() => /history/.test(document.getElementById('hq-view-title').textContent), null, { timeout: 3000 }).catch(() => {});
    is(await page.$eval('#hq-view-title', (e) => e.textContent), 'Received at MJM Nursery — history', 'its History switches the view to what the nursery received');

    is(await page.isVisible('#tab-settings-btn'), false, 'Settings is not offered to a normal user');

    // ── Report: every number, first to latest ──
    await page.click('[data-tab="report"]');
    await page.waitForSelector('#rp-table table', { timeout: 3000 });
    const rp = await page.$$eval('#rp-table tbody tr', (t) => t.map((r) => [r.children[0].textContent.trim(), r.children[2].textContent.trim()]));
    is(await page.$$eval('#rp-table thead th', (t) => t.map((h) => h.textContent.replace(/[▲▼⏷]/g, '').trim())),
      ['Seal range', 'Qty', 'Status', 'Order No.', 'Customer', 'DO number', 'DO date', 'Detail'], 'the report has the order number and the customer in columns of their own');
    is(await page.$eval('#rp-table table', (t) => t.classList.contains('inv') && !!t.closest('.inv-wrap')), true, 'and is drawn as the inventory table, in its own scroll box');
    const look = await page.evaluate(() => {
      const t = document.querySelector('#rp-table table'), th = t.querySelectorAll('thead th'), td = t.querySelector('tbody tr').children;
      const cs = (e) => getComputedStyle(e);
      return { headSticky: cs(th[0]).position, rangeSticky: cs(td[0]).position, rangeLeft: cs(td[0]).left,
        qty: cs(td[1]).textAlign, qtyHead: cs(th[1]).textAlign, status: cs(td[2]).textAlign, statusHead: cs(th[2]).textAlign,
        order: cs(td[3]).textAlign, customer: cs(td[4]).textAlign, date: cs(td[6]).whiteSpace, range: cs(td[0]).whiteSpace,
        vborders: [...td].some((c) => parseFloat(cs(c).borderLeftWidth) > 0 || parseFloat(cs(c).borderRightWidth) > 0),
        badgeH: td[2].querySelector('.badge').getBoundingClientRect().height,
        rowH: [...t.querySelectorAll('tbody tr')].slice(0, -1).map((r) => Math.round(r.getBoundingClientRect().height)),
        wrapScroll: cs(t.closest('.inv-wrap')).overflowX, wrapMax: cs(t.closest('.inv-wrap')).maxHeight };
    });
    if (process.env.SEAL_SHOTS) { await page.screenshot({ path: process.env.SEAL_SHOTS + '/seal_report.png' });
      await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(200);
      await page.screenshot({ path: process.env.SEAL_SHOTS + '/seal_report_phone.png' });
      await page.setViewportSize({ width: 1280, height: 720 }); }
    is([look.headSticky, look.rangeSticky, look.rangeLeft], ['sticky', 'sticky', '0px'], 'the header and the seal range column stay put while it scrolls');
    is([look.qty, look.qtyHead, look.status, look.statusHead, look.order, look.customer], ['right', 'right', 'center', 'center', 'left', 'left'], 'qty right, status centred, text left, headings with their figures');
    is([look.range, look.date], ['nowrap', 'nowrap'], 'a seal range and a DO date stay on one line');
    is(look.vborders, false, 'no vertical borders between cells');
    is(look.badgeH <= 24, true, 'the status badge is compact');
    is(new Set(look.rowH).size === 1 && look.rowH[0] <= 48, true, 'every row is one height, and not oversized (' + [...new Set(look.rowH)].join('/') + 'px)');
    is(look.wrapScroll === 'auto' && look.wrapMax !== 'none', true, 'the box scrolls itself, so its sideways bar is on screen');
    is(await page.$eval('#rp-table tbody tr', (r) => [r.children[3].textContent.trim(), r.children[4].textContent.trim()]), ['AL-1234', 'Ah Seng Farm'],
      'the order number and the customer each in their own cell');
    is(rp[0], ['009001 – 009600', 'Used'], 'the report starts at the first seal, its status simply Used');
    is(rp[rp.length - 1][0].endsWith('042500'), true, 'and runs to the latest ordered');
    const seen = new Set(rp.map((r) => r[1]));
    is(['Used', 'Pending', 'In cabinet', 'Delivering', 'HQ cabinet', 'Ordered', 'No record'].every((x) => seen.has(x)), true,
      'every place a seal can be is on it, and a gap with no record is said');
    is(rp.some((r) => r[0] === '041001 – 042500' && r[1] === 'Ordered'), true, 'an order part not yet received reads Ordered');
    is(rp.some((r) => r[0] === '029001 – 030000' && r[1] === 'Delivering'), true, 'a delivery not yet received at site is delivering');
    const nums = await page.$$eval('#rp-table tbody tr', (t) => t.map((r) => r.children[0].textContent.split('–').map((x) => Number(x.trim()))));
    is(nums.every((r, i) => i === 0 || r[0] === nums[i - 1][nums[i - 1].length - 1] + 1), true, 'every number between the first and the latest is on exactly one row');
    await page.fill('#rp-q', '30500');
    await page.waitForTimeout(400);
    is(await page.$$eval('#rp-table tbody tr', (t) => t.map((r) => r.children[0].textContent.trim())), ['030001 – 031000'], 'a seal number typed finds the range holding it');
    await page.fill('#rp-q', '');
    await page.waitForTimeout(400);
    is(await page.$$eval('#rp-stats, #rp-stats [data-rs]', (x) => x.length), 0, 'no row of status chips over the report any more');
    is(await page.$eval('#rp-showing', (e) => e.textContent.replace(/\s+/g, ' ').trim()), 'Showing: All', 'it says it is showing All');
    await page.click('#rp-status-btn');
    const pop = await page.$$eval('#rp-pop label', (ls) => ls.map((l) => [l.querySelector('input').dataset.rf, l.querySelector('input').checked, l.textContent.replace(/\s+/g, ' ').trim()]));
    is(pop[0], ['all', true, 'All33,500'], 'the filter on the Status heading opens on All, ticked, with every number counted');
    is(pop.length, 9, 'and a tick for every status there is');
    await page.check('#rp-pop [data-rf="hq"]');
    is(await page.$$eval('#rp-table tbody tr', (t) => t.length), 2, 'ticking one status shows only it');
    await page.check('#rp-pop [data-rf="going"]');
    is(await page.$$eval('#rp-table tbody tr', (t) => t.length), 4, 'ticking a second shows both');
    is(await page.$eval('#rp-pop [data-rf="all"]', (c) => c.checked), false, 'and All is no longer ticked');
    is(await page.$eval('#rp-showing', (e) => e.textContent.replace(/\s+/g, ' ').trim()), 'Showing: HQ cabinet ✕Delivering ✕Show all',
      'the line above the table says what is filtered');
    is(await page.$eval('#rp-status-btn', (b) => b.textContent.trim()), 'Status · 2 ⏷', 'and the heading carries the count');
    if (process.env.SEAL_SHOTS) await page.screenshot({ path: process.env.SEAL_SHOTS + '/seal_filter.png' });
    await page.click('body', { position: { x: 5, y: 5 } });
    is(await page.$$eval('#rp-pop', (x) => x.length), 0, 'a click elsewhere closes the filter');
    await page.click('#rp-showing [data-unfilter="hq"]');
    is(await page.$$eval('#rp-table tbody tr', (t) => t.length), 2, 'the cross on a filter takes it off');
    await page.click('#rp-status-btn');
    await page.check('#rp-pop [data-rf="all"]');
    is(await page.$$eval('#rp-table tbody tr', (t) => t.length), rp.length, 'and ticking All shows the full list again');
    await page.click('body', { position: { x: 5, y: 5 } });
    await page.click('#rp-sort');
    is(await page.$eval('#rp-table tbody tr', (r) => r.children[0].textContent.trim()), '041001 – 042500', 'the sort button turns it to descending');
    await page.click('#rp-sort');
    await page.fill('#rp-from', '9501');
    await page.fill('#rp-to', '12500');
    await page.waitForTimeout(400);
    is(await page.$$eval('#rp-table tbody tr', (t) => t.map((r) => [r.children[0].textContent.trim(), r.children[1].textContent.trim()])),
      [['009501 – 009600', '100'], ['009601 – 010000', '400'], ['010001 – 010500', '500'], ['010501 – 010600', '100'],
       ['010601 – 012000', '1,400'], ['012001 – 012500', '500']],
      'From and To show only the numbers keyed, a range across either end cut at it');
    await page.click('#rp-status-btn');
    is(await page.$eval('#rp-pop label', (l) => l.textContent.replace(/\s+/g, ' ').trim()), 'All3,000', 'and the counts are of what was keyed');
    await page.click('body', { position: { x: 5, y: 5 } });
    await page.fill('#rp-from', '');
    await page.fill('#rp-to', '');
    if (process.env.SEAL_SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: process.env.SEAL_SHOTS + '/seal_report.png', fullPage: true }); }

    await page.close();

    // ── Key DO on any range with a customer, and the database answer shown ──
    page = await open(browser, port, 'normal');
    await page.waitForSelector('#list-table [data-keydo]', { timeout: 5000 });
    await page.evaluate(() => { window.__RPCDATA.seal_settle_scan = { __error: 'Some of these seals were scanned already. Key only the seals that were not scanned.' }; });
    await page.evaluate(() => [...document.querySelectorAll('#list-table tbody tr')]
      .find((r) => r.textContent.includes('009601')).querySelector('[data-keydo]').click());
    await page.waitForSelector('#kd-start', { timeout: 3000 });
    is([await page.$eval('#kd-start', (e) => e.value), await page.$eval('#kd-end', (e) => e.value)], ['009601', '010000'],
      'Key DO on a Seal with Customer row opens on that range, to be narrowed to what was not scanned');
    await page.check('input[name="kd-out"][value="not_delivered"]');
    is(await page.$eval('#kd-do-box', (e) => e.classList.contains('hidden')), true, 'Not delivered asks for no DO');
    await page.click('#kd-save');
    await page.waitForFunction(() => /scanned already/.test(document.getElementById('kd-msg').textContent), null, { timeout: 2000 }).catch(() => {});
    is((await page.$eval('#kd-msg', (e) => e.textContent)).includes('scanned already'), true, 'what the database refuses is said in the window, and it stays open');
    is(await page.evaluate(() => (window.__RPC.filter((c) => c.fn === 'seal_settle_scan').pop() || {}).args.p_do), null, 'not delivered sends no DO');
    await page.close();

    // ── old links land on the new pages ──
    page = await open(browser, port, 'normal', 'list');
    await page.waitForSelector('#list-table table', { timeout: 5000 });
    is(await page.$eval('#tabs .tab.on', (b) => b.dataset.tab), 'nursery', 'an old ?tab=list link opens Seal at MJM Nursery');
    await page.close();

    // ── admin ──
    page = await open(browser, port, 'admin');
    await page.waitForSelector('#list-table table', { timeout: 5000 });
    is(await page.isVisible('#tab-settings-btn'), true, 'an admin is offered Settings');
    is(await page.$eval('#tab-settings-btn', (b) => [!!b.querySelector('svg'), b.getAttribute('title'), Math.round(b.getBoundingClientRect().height)]), [true, 'Settings', 44],
      'as a gear icon the height of the tabs');
    await page.close();

  // ── a database without seal_used_runs still answers, the old slow way ──
    {
    const fp = await open(browser, port, 'normal', 'nursery');
    await fp.waitForSelector('#nb-used', { timeout: 5000 }).catch(() => {});
    await fp.waitForTimeout(300);
    await fp.evaluate(() => { window.__NO_USED_RUNS = true; window.__FROMS = []; usedScans = {}; usedRunsMissing = false; return loadList(); }).catch(() => {});
    await fp.click('#nb-used').catch(() => {});
    is(await fp.$$eval('#list-table tbody tr', (t) => t.map((r) => r.children[2] && r.children[2].textContent.replace(/\s+/g, ' ').trim())),
      ['2 scanned1 keyed by hand597 not scanned'], 'with no seal_used_runs the page falls back and still counts the scans');
    is(await fp.evaluate(() => (window.__FROMS || []).includes('fcportal_scan_records') && !document.getElementById('setup-missing').classList.contains('hidden') === false), true,
      'the fallback reads the scan log, and raises no setup banner over a page that still answers');
    await fp.close();
  }

  // ── a seal scanned on an order whose consent never named it is still listed ──
  // seal_segments lists it with allocation_id null (RUN_ME_every_scanned_seal_is_listed.sql).
  // It must be on a list, and the buttons that work through the consent must not be offered.
  {
    const op = await open(browser, port, 'normal', 'nursery');
    await op.waitForSelector('#nb-used', { timeout: 5000 }).catch(() => {});
    await op.waitForTimeout(300);
    await op.evaluate(() => {
      window.__RPCDATA.seal_list = window.__RPCDATA.seal_list.concat([
        { seg_status: 'collected', start_code: '001001', end_code: '001005', start_no: 1001, end_no: 1005, qty: 5, al_number: 'OLD-1', customer_name: 'Bala Estate', consent_id: 'c-old', consent_at: '2026-09-01T00:00:00Z', do_number: 'DO-OLD-101', allocation_id: null, receipt_id: null, open_problems: 0 },
        { seg_status: 'scanned', start_code: '002001', end_code: '002001', start_no: 2001, end_no: 2001, qty: 1, al_number: 'NODO-1', customer_name: 'Chan Farm', consent_id: 'c-nodo', consent_at: '2026-09-01T00:00:00Z', do_number: null, allocation_id: null, receipt_id: null, open_problems: 0 }]);
      return loadList();
    }).catch(() => {});
    await op.click('#nb-used').catch(() => {});
    const used = await op.$$eval('#list-table tbody tr', (t) => t.map((r) => [r.children[0].textContent.replace(/\s+/g, ' ').trim(),
      [...r.querySelectorAll('.ico-btn')].map((b) => b.title)])).catch(() => []);
    const old = used.find((u) => u[0].startsWith('001001'));
    is(!!old && !old[1].includes('Edit seal number') && !old[1].includes('Delete seal'), true,
      'a seal scanned on an order whose consent never named it is on Seal used, with no Edit or Delete');
    await op.click('#nb-cust').catch(() => {});
    const cust = await op.$$eval('#list-table tbody tr', (t) => t.map((r) => r.textContent.replace(/\s+/g, ' ').trim())).catch(() => []);
    const nodo = cust.find((c) => c.includes('002001'));
    is(!!nodo && nodo.includes('Not on consent') && !nodo.includes('Key DO'), true,
      'one still with the customer is on Seal with Customer, saying it is not on the consent, with no Key DO');
    await op.close();
  }

  // ── PostgREST stops at 1,000 rows: a seal past row 1,000 must still be counted ──
  // 21 Dec 2026: 060001-065000 received at UNN 1, the list was 2,117 rows, and the
  // cabinet read 0 because every in_stock row sat after the first 1,000.
  {
    const pp = await open(browser, port, 'normal', 'nursery');
    await pp.waitForSelector('#nb-cab', { timeout: 5000 }).catch(() => {});
    await pp.waitForTimeout(300);
    await pp.evaluate(() => {
      const fill = [];
      for (let i = 0; i < 1100; i++) fill.push({ seg_status: 'collected', start_code: String(100 + i * 2).padStart(6, '0'), end_code: String(100 + i * 2).padStart(6, '0'),
        start_no: 100 + i * 2, end_no: 100 + i * 2, qty: 1, al_number: 'F-' + i, customer_name: 'Filler ' + i, do_number: 'DO-F-' + i, open_problems: 0 });
      window.__RPCDATA.seal_list = fill.concat(window.__RPCDATA.seal_list,
        [{ seg_status: 'in_stock', start_code: '060001', end_code: '065000', start_no: 60001, end_no: 65000, qty: 5000, open_problems: 0 }]);
      usedScans = {}; allRows = [];
      return loadList();
    }).catch(() => {});
    const cab = await pp.$eval('#nb-cab .text-2xl', (e) => e.textContent).catch(() => 'no cabinet block');
    is(cab, '13,000', 'a seal past the first 1,000 rows is counted: the cabinet reads 8,000 + 5,000');
    await pp.click('#nb-cab').catch(() => {});
    const rows = await pp.$$eval('#list-table tbody tr', (t) => t.map((r) => r.children[0].textContent.replace(/\s+/g, ' ').trim())).catch(() => []);
    is(rows.includes('060001 – 065000'), true, 'and listed in the cabinet');
    is(await pp.$eval('#nb-used .text-2xl', (e) => e.textContent).catch(() => ''), '1,700', 'Seal used counts every page too (600 + 1,100)');
    await pp.close();
  }

  } finally {
    await browser.close();
    server.close();
  }

  // ── reachable and grantable ──
  const hub = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const tile = (hub.match(/<a class="module-card"[^>]*data-module="seal"[^>]*>[\s\S]*?<\/a>/) || [''])[0];
  is(!!tile, true, 'the portal has a Seal tile');
  is(tile.includes('Seal<br>Manage'), true, 'and it says Seal Manage');
  is(/<a[^>]*data-module-open/.test(tile), false, 'and it is hidden until granted');
  const ua = fs.readFileSync(path.join(ROOT, 'user_access.html'), 'utf8');
  is(/const MODULES = \[[^\]]*'seal'/.test(ua) && ua.includes('id="d-mod-seal"') && ua.includes('>Seal Manage<'), true, 'User Access can grant it, under its new name');

  // ── one seal_raise_case ──
  const fn = (f) => { const s = fs.readFileSync(path.join(ROOT, 'shared', f), 'utf8'); const i = s.indexOf('CREATE OR REPLACE FUNCTION public.seal_raise_case'); return s.slice(i, s.indexOf('END $$;', i)); };
  is(fn('RUN_ME_seal_hq_delivery.sql') === fn('RUN_ME_seal_management.sql') && fn('RUN_ME_seal_missed_scan.sql') === fn('RUN_ME_seal_management.sql')
    && fn('RUN_ME_seal_management.sql').length > 500, true,
    'the three SQL files carry the same seal_raise_case, so running any one leaves the same titles');
  // seal_segments decides every seal status; the missed-scan file carries a
  // copy so it stands on its own, and the copy must be the original.
  const seg = (f) => { const s = fs.readFileSync(path.join(ROOT, 'shared', f), 'utf8'); const i = s.indexOf('FUNCTION public.seal_segments(p_al'); return s.slice(i, s.indexOf('END $$;', i)); };
  is(seg('RUN_ME_seal_missed_scan.sql') === seg('RUN_ME_seal_management.sql') && seg('RUN_ME_seal_management.sql').includes('seal_settled_scans'), true,
    'seal_segments is one function in both files, and it reads the seals the office settled');

  // ── a seal number is keyed as six digits, or it is not saved ──
  {
    const src = fs.readFileSync(path.join(ROOT, 'seal', 'seal_dashboard.html'), 'utf8');
    const lift = (name) => { const i = src.indexOf('function ' + name); return src.slice(i, src.indexOf('\n', i)); };
    const isSealCode = new Function('SEAL_DIGITS', lift('isSealCode') + '; return isSealCode;')(6);
    is(['004187', '4187', '04187', '0004187', '00418A', ''].map(isSealCode), [true, false, false, false, false, false],
      'only six digits is a seal number: 4187, 04187 and 0004187 are refused');
    is((src.match(/if \((dvBox|box)\.notSix\(\)\) \{ toast\(SEAL_SIX_MSG/g) || []).length, 2, 'a delivery and a site confirm refuse a range that is not six digits');
    is(/!isSealCode\(s\) \|\| !isSealCode\(en\)/.test(src) && /!isSealCode\(start\) \|\| !isSealCode\(end\)/.test(src), true, 'and so do a New Seal Order and Key DO');
    is((src.match(/maxlength="6"/g) || []).length >= 6, true, 'every seal box takes at most six digits');
  }

  console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed');
  process.exit(fails ? 1 : 0);
})();
