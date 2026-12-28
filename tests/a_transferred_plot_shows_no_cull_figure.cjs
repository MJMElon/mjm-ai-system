/* A "-R" PLOT A TRANSFER EMPTIED HAS NO 3RD CULL FIGURE

   The office, over two P-R Culling rows:

     "for pr culling，if transfer column amount is 0 & got sales, 3rd
      culling column show number. if transfer column with value, 3rd
      culling column is '-'."

   and the reason, in their own words:

     "因为只有卖完出去的 %才是属实的 如果有transfer出去导致变0，那这个0就
      不是3rd cull"

   THE LIVE LEDGER SAYS HOW COMMON IT IS: of the 49 batch-and-plot pairs
   where a "-R" plot sent seedlings on, 39 are at NOUGHT. Read off that
   column such a nought says "we culled none of them", when what happened
   is that the crop left for another plot and there was nothing here to
   cull. The RATE is worse than the figure — balance over transplanted —
   so a nought there reads 0.00% against ground the plot no longer holds.
   The other 10 carry a real figure and KEEP it; see 2a.

   IT IS THE DISPLAY AND NEVER THE SAVE, which section 3 is entirely
   about: the hidden .t6-culled-input keeps its value, so saveTab6, the
   Summary Report, Life of Seedlings and the Completed rule do not move.

   THE DASH IS ABOUT THE NOUGHT, NOT ABOUT THE TRANSFER, which is the
   office taking their own first sentence back on their own U7-R — 48 in,
   2 sent on, 46 still standing: "转出去2颗 还剩下46的话 后面应该也还要
   show 46 balance in green". Sections 2a and 2b are that pair, and three
   of the five sections here are CONTROLS, because nearly every check in
   this file is about a figure being HIDDEN and a build that dashed every
   row — or drew no rows at all — would pass the lot:

     1  CONTROL — a "-R" row that sent nothing shows its figure and rate,
        on the office's own U1-R (380 in, 65 sold → 315 · 82.89%) and on
        U7-R, which has no sales at all (240 · 100.00%)
     2  a "-R" row the transfer EMPTIED reads a dash — N2-R sent all 200
    2a  …and one that sent SOME keeps its balance: B4-R sent 60 of 100
        and reads 40 · 40.00% in green. This is the office's own ask and
        it is the headline failure on the previous build
    2b  CONTROL — a "-R" row emptied by SALES keeps its nought and its
        0.00%, green: U4-R sold all 50 and sent nothing, so the dash is
        about the transfer and not about the nought
    2c  the drone COUNT alone turns a figure red, with no map file
     3  the hidden input still carries the figure — the save is untouched
     4  CONTROL — a MAIN row that sent is not in it. B4 moved 100 and
        still reads 700: a main plot sending its good seedlings on and
        culling the rest is what a 3rd culling IS
     5  the rule is LIVE — keying 100 out of U1-R leaves 215 on screen
        with no reload, keying the whole 315 out turns it into a dash,
        and taking the movement off puts 315 back

   Run: NODE_PATH=/opt/node-tools/node_modules node tests/a_transferred_plot_shows_no_cull_figure.cjs
   It serves the repository itself, so nothing has to be started first.   */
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

const FAKE_SUPABASE = `
window.__WROTE = [];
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
      return Promise.resolve({ data: b._one ? (rows[0] || null) : rows, error: null, count: rows.length });
    };
    b.then = function (r, j) { return b._settle().then(r, j); };
    b.catch = function (f) { return b._settle().catch(f); };
    b.finally = function (f) { return b._settle().finally(f); };
    b.insert = function (rows) { (rows || []).forEach(function (r) { window.__WROTE.push(r); });
                                 return Promise.resolve({ data: null, error: null }); };
    b.update = function () { return b; };
    b.delete = function () { return b; };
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

/* SEVEN "-R" ROWS AND FIVE MAIN ONES, because this rule is four states and
   a fixture of one shape cannot see any of them:

     U1-R   380 in, 65 sold, sent NOTHING  → 315 · 82.89%   the office's own
     U7-R   240 in,  0 sold, sent NOTHING  → 240 · 100.00%  no sales at all
     B4-R   100 in,  0 sold, SENT 60       → 40 · 40.00%    sent SOME, 40 left
     N2-R   200 in,  0 sold, SENT 200      → dash (the transfer emptied it)
     U4-R    50 in, 50 sold, sent NOTHING  → 0 · 0.00%      emptied by SALES
     B11-R   60 in, sent nothing           → 60   the 60 B4-R sent, standing
     N5-R   200 in, sent nothing           → 200  the 200 N2-R sent

   B4-R AND N2-R ARE THE PAIR THE WHOLE FILE TURNS ON — same rule, one
   with seedlings left and one without — and U4-R is what says the dash is
   about the TRANSFER: a nought that a sale left behind is a true answer
   about the plot and keeps the column's green.

   And on Main Culling, B4 — 800 transplanted, 100 sent on — which must
   STILL read 700, because a main plot is not in this rule at all.       */
const ROWS = {
  shared_inventory_logs: [
    { id: 1, batch_name: '300', transaction_type: 'Seeds_Received', quantity_change: 12000,
      breed_name: 'IOI DxP HYBRID', transaction_date: '2026-01-05', created_at: '2026-01-05T00:00:00Z',
      plot_name: null, remark: 'Seeds received. Supplier: IOI. DO_Qty: 12000. Incl. 0% FOC.' },
    { id: 2, batch_name: '300', transaction_type: 'Planted', quantity_change: 3000, plot_name: 'P41',
      transaction_date: '2026-01-10', created_at: '2026-01-10T00:00:00Z', remark: 'Planted into tray [P41]. Date: 2026-01-10' },

    { id: 10, batch_name: '300', transaction_type: 'Transplanted', quantity_change: 1000, plot_name: 'U1',
      transaction_date: '2026-03-20', created_at: '2026-03-20T00:00:00Z',
      remark: 'Transplanted from tray [P41] to Main Plot [U1]. Date: 2026-03-20' },
    { id: 11, batch_name: '300', transaction_type: 'Transplanted', quantity_change: 500, plot_name: 'U7',
      transaction_date: '2026-03-20', created_at: '2026-03-20T00:00:00Z',
      remark: 'Transplanted from tray [P41] to Main Plot [U7]. Date: 2026-03-20' },
    { id: 12, batch_name: '300', transaction_type: 'Transplanted', quantity_change: 800, plot_name: 'B4',
      transaction_date: '2026-03-20', created_at: '2026-03-20T00:00:00Z',
      remark: 'Transplanted from tray [P41] to Main Plot [B4]. Date: 2026-03-20' },
    { id: 13, batch_name: '300', transaction_type: 'Transplanted', quantity_change: 600, plot_name: 'N2',
      transaction_date: '2026-03-20', created_at: '2026-03-20T00:00:00Z',
      remark: 'Transplanted from tray [P41] to Main Plot [N2]. Date: 2026-03-20' },
    /* U4 exists only to give U4-R somewhere to come from. It sends its
       whole 50 on, so it is a MAIN row at nought — which the save list
       carries and nothing else asserts. */
    { id: 14, batch_name: '300', transaction_type: 'Transplanted', quantity_change: 50, plot_name: 'U4',
      transaction_date: '2026-03-20', created_at: '2026-03-20T00:00:00Z',
      remark: 'Transplanted from tray [P41] to Main Plot [U4]. Date: 2026-03-20' },

    /* A transfer is filed under the plot it went TO, with the source in
       its remark — see CLAUDE.md. Four out of main plots, two out of
       "-R" plots, which is the shape this whole file is about.

       THE TYPE AFTER THE PIPE IS ALWAYS "main", EVEN OUT OF A "-R" PLOT.
       The loader's own match is /From:\s*\[([^\]|]+)\|(main|premium|
       doubletone)\]/, so anything else leaves source null and the
       movement goes to t6_unplacedTransfers — which is what the first
       run of this file did with "|transfer]", and it read as the page
       ignoring a "-R" plot's own movements. All 50 such rows in the
       live ledger are written "|main]". */
    { id: 20, batch_name: '300', transaction_type: 'Cull3_Transfer', quantity_change: 380, plot_name: 'U1-R',
      transaction_date: '2026-12-12', created_at: '2026-12-12T00:00:00Z',
      remark: '3rd Culling transfer. From: [U1|main] To: [U1-R] Qty: 380.' },
    { id: 21, batch_name: '300', transaction_type: 'Cull3_Transfer', quantity_change: 240, plot_name: 'U7-R',
      transaction_date: '2026-12-12', created_at: '2026-12-12T00:00:00Z',
      remark: '3rd Culling transfer. From: [U7|main] To: [U7-R] Qty: 240.' },
    { id: 22, batch_name: '300', transaction_type: 'Cull3_Transfer', quantity_change: 100, plot_name: 'B4-R',
      transaction_date: '2026-12-12', created_at: '2026-12-12T00:00:00Z',
      remark: '3rd Culling transfer. From: [B4|main] To: [B4-R] Qty: 100.' },
    { id: 23, batch_name: '300', transaction_type: 'Cull3_Transfer', quantity_change: 200, plot_name: 'N2-R',
      transaction_date: '2026-12-12', created_at: '2026-12-12T00:00:00Z',
      remark: '3rd Culling transfer. From: [N2|main] To: [N2-R] Qty: 200.' },
    { id: 24, batch_name: '300', transaction_type: 'Cull3_Transfer', quantity_change: 60, plot_name: 'B11-R',
      transaction_date: '2026-12-13', created_at: '2026-12-13T00:00:00Z',
      remark: '3rd Culling transfer. From: [B4-R|main] To: [B11-R] Qty: 60.' },
    { id: 25, batch_name: '300', transaction_type: 'Cull3_Transfer', quantity_change: 200, plot_name: 'N5-R',
      transaction_date: '2026-12-13', created_at: '2026-12-13T00:00:00Z',
      remark: '3rd Culling transfer. From: [N2-R|main] To: [N5-R] Qty: 200.' },
    { id: 26, batch_name: '300', transaction_type: 'Cull3_Transfer', quantity_change: 50, plot_name: 'U4-R',
      transaction_date: '2026-12-12', created_at: '2026-12-12T00:00:00Z',
      remark: '3rd Culling transfer. From: [U4|main] To: [U4-R] Qty: 50.' }
  ],
  /* The office's own 65 off U1-R, so the row that keeps its figure is the
     row they photographed — "transfer is 0 & got sales" is their literal
     condition and a fixture with no sales anywhere could not ask it.

     And the whole 50 off U4-R, which is the other half of that sentence:
     a "-R" plot emptied by SALES, with nothing sent on. Its nought is a
     true answer about the plot and must stay green — the office settled
     that one in its own right ("0是对的"), and without this line the
     narrowed rule could not be told from "any nought dashes". */
  shared_do_records: [
    { id: 1, do_number: 'DO-TEST01', al_number: 'AL1', delivery_date: '2026-12-15',
      total_qty: 115, status: 'Delivered', remark: '',
      plot_1: 'U1-R', qty_1: 65, batch_1: '300',
      plot_2: 'U4-R', qty_2: 50, batch_2: '300', plot_3: null, qty_3: null, batch_3: null,
      plot_4: null, qty_4: null, batch_4: null, plot_5: null, qty_5: null, batch_5: null }
  ],
  shared_al_orders: [{ al_number: 'AL1', customer_name: 'A Customer' }],
  operation_trays: [], operation_batch_verifications: [], nelos_cases: []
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
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 1100 } });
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
    const user = { id: uid, email: 'esther@mjmnursery.com', user_metadata: { full_name: 'Esther Wong Sze Qi' } };
    window.__FAKE_SESSION = { access_token: 'x', user };
    window.__FAKE_PROFILE = { id: uid, email: user.email, full_name: 'Esther Wong Sze Qi', user_type: 'staff',
      permissions: { modules: { operation: 'admin' }, manage_users: true } };
    window.__ROWS = rows;
    try { localStorage.clear(); } catch (e) {}
  }, { uid: UID, rows: ROWS });

  await page.goto(`http://localhost:${port}/operation/operation_batch_detail.html?id=300`,
                  { waitUntil: 'domcontentloaded' });
  await safe(() => page.waitForFunction(() => typeof window.saveCullingTab === 'function', { timeout: 20000 }));
  await page.waitForTimeout(4500);

  await safe(() => page.evaluate(async () => {
    switchTab(6);
    await new Promise(r => setTimeout(r, 2500));
  }));

  check('no page error', errs.filter(e => !/MJMReview/.test(e)).length === 0);

  /* A ROW IS FOUND BY ITS PLOT, never by position: both lists sort
     themselves and a positional read is a check about whatever happened
     to sort first. The figure and the rate are read as the office reads
     them — the TEXT in the cell — and the hidden input beside them is
     read separately, because the whole point of this change is that the
     two no longer say the same thing. */
  const rowOf = (plot) => page.evaluate((want) => {
    const all = Array.from(document.querySelectorAll('#t6-plot-rows-main .t6-plot-row, #t6-plot-rows-transferplot .t6-plot-row'));
    const row = all.find(r => {
      const n = r.querySelector('.text-lg');
      return n && n.textContent.trim().toUpperCase() === want;
    });
    if (!row) return { missing: true };
    const fig  = row.querySelector('.t6-culled-display');
    const rate = row.querySelector('.t6-cull-rate-cell');
    const inp  = row.querySelector('.t6-culled-input');
    const mv   = row.querySelector('.t6-moved-display');
    /* The COLOUR is read off the class attribute and never off the computed
       style: Tailwind is unreachable from the harness, so every colour
       computes to the same black and a computed read would pass whatever
       the painter did. */
    return {
      pr:      row.dataset.pr,
      moved:   row.dataset.moved,
      figure:  fig ? fig.textContent.trim() : null,
      rate:    rate ? rate.textContent.trim() : null,
      figCls:  fig ? fig.className : null,
      rateCls: rate ? rate.className : null,
      /* The dash the Drone Map and Date cells show when there is nothing
         to fly, on THIS row. The office asked for the balance dash to be
         the same grey as the ones beside it, so the check reads the
         neighbour rather than pinning a second hex — two hexes are two
         colours that drift apart the day either one moves. It carries
         `hidden` unless the row is at nought; the class is on it either
         way, which is all this reads. */
      nilCls:  (row.querySelector('.t6-nil-dash') || {}).className || null,
      saved:   inp ? String(inp.value) : null,
      shownMoved: mv ? mv.textContent.trim() : null,
      inPr:    !!row.closest('#t6-plot-rows-transferplot')
    };
  }, plot);

  const names = await safe(() => page.evaluate(() =>
    Array.from(document.querySelectorAll('#t6-plot-rows-transferplot .t6-plot-row'))
      .map(r => (r.querySelector('.text-lg') || {}).textContent.trim()).sort()), []);
  eq('the seven "-R" rows are drawn', names,
     ['B11-R', 'B4-R', 'N2-R', 'N5-R', 'U1-R', 'U4-R', 'U7-R']);

  /* ---- 1  CONTROL: a "-R" row that sent NOTHING keeps its figure ---- */
  const GREEN = 'text-[#4a7a2e]';
  const RED   = 'text-[#a83020]';
  /* The one colour token out of a class list, so a dash can be held to the
     dash beside it rather than to a hex typed in here. */
  const tone = (cls) => (String(cls).match(/text-\[#[0-9a-fA-F]{6}\]/) || [null])[0];

  console.log('\n1  CONTROL — sent nothing, so the figure stands');
  const u1r = await safe(() => rowOf('U1-R'), { missing: true });
  eq('U1-R is a "-R" row that sent nothing', [u1r.pr, u1r.moved], ['1', '0']);
  eq('…and its Transfer Amount reads a dash', u1r.shownMoved, '—');
  eq('…so Plot Balance / 3rd Culled is the office\u2019s own 315', u1r.figure, '315');
  eq('…with its rate', u1r.rate, '82.89%');
  /* The CONTROL for the colour, and the file means nothing without it: a
     figure that is really there keeps the column's own green or red, so a
     painter that simply greyed everything would fail here. */
  check('…and a real figure is NOT grey', String(u1r.figCls).includes(GREEN) ||
                                          String(u1r.figCls).includes(RED));

  const u7r = await safe(() => rowOf('U7-R'), { missing: true });
  eq('U7-R sold nothing and sent nothing, and still reads 240', u7r.figure, '240');
  eq('…at 100.00% \u2014 no sales is not the same question as a transfer', u7r.rate, '100.00%');

  const b11r = await safe(() => rowOf('B11-R'), { missing: true });
  eq('B11-R, which only RECEIVED, reads its 60', b11r.figure, '60');
  const n5r = await safe(() => rowOf('N5-R'), { missing: true });
  eq('N5-R, which only RECEIVED, reads its 200', n5r.figure, '200');

  /* ---- 2  a row the transfer EMPTIED reads a dash ---- */
  console.log('\n2  a "-R" row the transfer emptied');
  const n2r = await safe(() => rowOf('N2-R'), { missing: true });
  eq('N2-R sent all 200 on', [n2r.pr, n2r.moved], ['1', '200']);
  eq('…so the balance came to nought and the cell does NOT say 0', n2r.figure, '—');
  /* ONE DASH, NEVER TWO, and the row's own grey — the office, over a crop
     of two dashes stacked: "灰色的 一条就好", and then, with the three side
     by side: "那个灰色-要和隔壁两个的颜色一样". A dash in the figure's own
     green reads as a figure that failed to arrive; a second dash under it
     reads as two things missing rather than one cell with nothing to say;
     and a dash in a different grey from the ones beside it reads as a
     distinction somebody has to go looking for. */
  eq('…and the rate cell is EMPTY, so the row shows ONE dash and not two', n2r.rate, '');
  check('…and that one dash is the SAME grey as the Drone Map and Date dashes beside it',
        tone(n2r.figCls) !== null && tone(n2r.figCls) === tone(n2r.nilCls));
  check('…not the column\u2019s green or red', !String(n2r.figCls).includes(GREEN) &&
                                                !String(n2r.figCls).includes(RED));

  /* ---- 2a  a row that sent SOME keeps its balance ---- */
  /* THE OFFICE'S OWN ASK, on their own U7-R: 48 in, 2 sent on, 46 still
     standing — "转出去2颗 还剩下46的话 后面应该也还要show 46 balance in
     green". It shipped as "any transfer out, dash", which was wider than
     their own reason ("如果有transfer出去导致变0，那这个0就不是3rd cull").
     B4-R is that shape in this fixture, and this is the headline failure
     on the previous build, which read a dash here. */
  console.log('\n2a  a "-R" row that sent SOME keeps its Plot Balance');
  const b4r = await safe(() => rowOf('B4-R'), { missing: true });
  eq('B4-R sent 60 of its 100 on', [b4r.pr, b4r.moved], ['1', '60']);
  eq('…and the 40 still standing is SHOWN', b4r.figure, '40');
  eq('…with its rate under it', b4r.rate, '40.00%');
  check('…in the column\u2019s own green, not the dash grey',
        String(b4r.figCls).includes(GREEN));
  check('…so it is not wearing the grey the emptied row wears',
        tone(b4r.figCls) !== tone(n2r.figCls));

  /* ---- 2b  CONTROL: a nought a SALE left is not a dash ---- */
  /* The other half of the office's own sentence, settled in its own right
     over their B1-R: "0是对的". A "-R" plot emptied by sales culled none
     and sent none, so the nought and the 0.00% are a true answer about
     the plot. Without this row the narrowed rule could not be told apart
     from "any nought dashes", which is a different rule entirely. */
  console.log('\n2b  CONTROL — a nought a SALE left keeps its green');
  const u4r = await safe(() => rowOf('U4-R'), { missing: true });
  eq('U4-R sold all 50 and sent NOTHING', [u4r.pr, u4r.moved], ['1', '0']);
  eq('…so its nought is shown as a nought', u4r.figure, '0');
  eq('…with a real 0.00% under it, not an empty cell', u4r.rate, '0.00%');
  check('…in green', String(u4r.figCls).includes(GREEN));

  /* ---- 2c  the drone COUNT alone turns it red ---- */
  /* The office, over a U7-R that had sent nothing on, carried a drone count
     and still read green: "没有转出+drone 有amount了 那就要变红".
     The colour test asked for a map FILE as well as the count, and it was
     the only thing in the system that did. It had one consequence nobody
     could see: of the 51 rows in the live ledger carrying both, NOT ONE is
     a "-R" plot — a replant is flown with its parent, so the picture sits
     on the parent's row. So a "-R" row could never read red at all.
     U1-R is the row to drive it on: it sent nothing, so it HAS a figure. */
  console.log('\n2c  a keyed drone count turns the figure red, with no picture');
  check('CONTROL — U1-R has no drone count yet, so it is green',
        String(u1r.figCls).includes(GREEN));
  const noPic = await safe(() => page.evaluate((plot) => {
    const row = Array.from(document.querySelectorAll('.t6-plot-row'))
      .find(r => (r.querySelector('.text-lg') || {}).textContent.trim().toUpperCase() === plot);
    if (!row) return { missing: true };
    const q = row.querySelector('.t6-map-qty');
    q.value = '315';
    q.dispatchEvent(new Event('input', { bubbles: true }));
    const fig = row.querySelector('.t6-culled-display');
    return {
      docs: (typeof t6DocsOf === 'function') ? t6DocsOf(row.id).length : -1,
      figCls: fig ? fig.className : null,
      figure: fig ? fig.textContent.trim() : null
    };
  }, 'U1-R'), { missing: true });
  eq('…and no drone map FILE is attached to it', noPic.docs, 0);
  check('keying the count alone turns the figure RED', String(noPic.figCls).includes(RED));
  check('…and it is not left green', !String(noPic.figCls).includes(GREEN));
  eq('…while the figure itself has not moved', noPic.figure, '315');

  /* ---- 3  the SAVE is untouched ---- */
  console.log('\n3  the figure is still there to be saved');
  eq('B4-R carries its 40 on the hidden input, as it always did', b4r.saved, '40');
  eq('N2-R still carries its 0', n2r.saved, '0');
  check('so a dashed row is a dashed CELL, not a dropped figure',
        n2r.saved === '0' && n2r.figure === '—');

  /* THE SAVE ITSELF, because the office asked twice whether the reports
     move and the honest answer is a diff rather than a second assertion.
     saveTab6 is driven for real and every 3rd_Culling row it writes is
     read back; this list is IDENTICAL on the previous build, which is the
     whole claim. Nothing downstream reads .t6-culled-display — the figure
     every reader takes is .t6-culled-input, and section 3 above is that
     input. */
  const wrote = await safe(() => page.evaluate(async () => {
    window.__WROTE = [];
    window.confirm = () => true;
    window.alert = () => {};
    await saveTab6();
    await new Promise(r => setTimeout(r, 900));
    return (window.__WROTE || [])
      .filter(r => r && r.transaction_type === '3rd_Culling')
      .map(r => String(r.plot_name) + ':' + String(r.quantity_change))
      .sort();
  }), ['save did not run']);
  eq('the save writes the same 3rd culling rows a dash or no dash', wrote,
     ['B11-R:60', 'B4-R:40', 'B4:700', 'N2-R:0', 'N2:400', 'N5-R:200',
      'U1-R:315', 'U1:620', 'U4-R:0', 'U4:0', 'U7-R:240', 'U7:260']);

  /* ---- 4  CONTROL: a MAIN row that sent is not in it ---- */
  console.log('\n4  CONTROL — a main plot is not in this rule');
  const b4 = await safe(() => rowOf('B4'), { missing: true });
  eq('B4 is a main row that sent 100', [b4.pr, b4.moved, b4.inPr], ['0', '100', false]);
  eq('…and still reads its 700', b4.figure, '700');
  check('…with a rate, not a dash', /%$/.test(String(b4.rate)));
  const n2 = await safe(() => rowOf('N2'), { missing: true });
  eq('N2 sent 200 and still reads 400', n2.figure, '400');

  /* ---- 5  the rule is LIVE ---- */
  console.log('\n5  keying a movement: 215 live, then a dash once it is empty');
  /* t6_plotData is a script-scope `let`, so it is NOT on window — the trap
     CLAUDE.md names, and reading window.t6_plotData answers undefined,
     which a findIndex turns into a clean -1 rather than an error. Named
     bare, it resolves against the global declarative record. */
  const idxOf = (plot) => page.evaluate((want) =>
    (typeof t6_plotData === 'undefined' ? [] : t6_plotData)
      .findIndex(p => String(p.plot).toUpperCase() === want), plot);
  const i = await safe(() => idxOf('U1-R'), -1);
  check('U1-R has a row index to key against', i >= 0);

  await safe(() => page.evaluate(async (idx) => {
    /* The office's own gesture: open the row's transfer list and key a
       movement out of it. t6AddMoveTo is what "+ Transfer in from" calls. */
    t6AddMoveTo(idx, 'B11-R', { date: '2026-12-20', qty: 100 });
    await new Promise(r => setTimeout(r, 900));
    recalcT6Transfer(idx);
    await new Promise(r => setTimeout(r, 400));
  }, i));

  /* PART ONE, and it is the office's own case driven live: 100 of the 315
     go, 215 are still standing, and the row has to SAY 215 — on the
     previous build this turned into a dash the moment the movement was
     keyed, which is exactly what they met on U7-R. */
  const u1rAfter = await safe(() => rowOf('U1-R'), { missing: true });
  eq('U1-R now says it sent 100', u1rAfter.moved, '100');
  eq('…and 215 is on screen with no reload, not a dash', u1rAfter.figure, '215');
  eq('…with its rate moved to match', u1rAfter.rate, '56.58%');
  /* A figure's own colour, not the dash grey. Asked that way round because
     2c keyed a drone count into this very row, so by here it is correctly
     RED — which is the point: a transfer out does not take the colour off
     a figure that is still there. */
  check('…and the figure keeps a figure\u2019s colour, not the dash grey',
        tone(u1rAfter.figCls) !== null && tone(u1rAfter.figCls) !== tone(u1rAfter.nilCls));
  eq('…and the figure it would save moved with it', u1rAfter.saved, '215');

  /* PART TWO: send the REST, so the transfer really does empty the plot.
     The rate has to EMPTY and the dash has to turn grey in the same
     breath, with nobody reloading — a build that only got it right at
     render would pass section 2 and fail here. */
  await safe(() => page.evaluate(async (idx) => {
    t6AddMoveTo(idx, 'B11-R', { date: '2026-12-21', qty: 215 });
    await new Promise(r => setTimeout(r, 900));
    recalcT6Transfer(idx);
    await new Promise(r => setTimeout(r, 400));
  }, i));

  const u1rGone = await safe(() => rowOf('U1-R'), { missing: true });
  eq('U1-R has now sent all 315', u1rGone.moved, '315');
  eq('…so the figure becomes a dash with no reload', u1rGone.figure, '—');
  eq('…and 56.58% is gone, not replaced by a second dash', u1rGone.rate, '');
  check('…and the dash left behind took the row’s own grey',
        tone(u1rGone.figCls) !== null && tone(u1rGone.figCls) === tone(u1rGone.nilCls));
  eq('…while the figure it would save is a nought, still there', u1rGone.saved, '0');

  await safe(() => page.evaluate(async (idx) => {
    const host = document.getElementById(`t6-row-${idx}-transfers`);
    host.querySelectorAll('.t6-transfer-rec').forEach((rec, n) => { if (n > 0) rec.remove(); });
    recalcT6Transfer(idx);
    await new Promise(r => setTimeout(r, 400));
  }, i));

  await safe(() => page.evaluate(async (idx) => {
    const host = document.getElementById(`t6-row-${idx}-transfers`);
    const rec  = host && host.querySelector('.t6-transfer-rec');
    const btn  = rec && rec.querySelector('button[onclick*="removeT6TransferRecord"]');
    if (btn) btn.click(); else if (rec) { rec.remove(); recalcT6Transfer(idx); }
    await new Promise(r => setTimeout(r, 700));
    recalcT6Transfer(idx);
    await new Promise(r => setTimeout(r, 400));
  }, i));

  const u1rBack = await safe(() => rowOf('U1-R'), { missing: true });
  eq('taking the movement off puts the figure back', u1rBack.figure, '315');
  eq('…and the rate with it', u1rBack.rate, '82.89%');
  check('…and the colour comes back off the grey',
        tone(u1rBack.figCls) !== tone(u1rBack.nilCls));

  if (process.env.SHOT) {
    await safe(async () => {
      await page.evaluate(() => switchT6SubTab('transferplot'));
      await page.waitForTimeout(400);
      const el = await page.$('#t6-plot-rows-transferplot');
      if (el) await el.screenshot({ path: process.env.SHOT, scale: 'device' });
      console.log('  shot ' + process.env.SHOT);
    });
  }

  console.log(`\n${pass} ok, ${fail} FAIL`);
  await browser.close();
  server.close();
  process.exit(fail ? 1 : 0);
})();
