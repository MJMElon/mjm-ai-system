/* A VERIFIED ROW IS SHUT, AND UNVERIFY IS THE WAY BACK IN

   The office, over two 1st Culling rows each carrying ✓ VERIFIED BY ESTHER
   WONG SZE QI · 16 DEC 2026 with the date box and the Dead box still live:

       "如果我已经verify了 就不能直接改里面的号码 一定要unverify先"

   THE MACHINERY WAS ALREADY THERE AND NOBODY HAD POINTED IT AT A SIGNATURE.
   The Month Lock Calendar has put `.mjm-locked` on a SINGLE ROW of tabs 3 to
   6 since it was written, and the CSS greys every input, select, textarea
   and button inside it. A row sign-off drew a chip and locked nothing — so a
   signed row took a different number and the next Save wrote it with the
   signature still sitting on it.

   WHAT THIS FILE HOLDS, and section 1 is what makes the rest mean anything:
   an ordinary unverified row must still be keyable, or a lock that simply
   shut everything would pass every check below it.

     1  CONTROL — an unverified row is open
     2  a verified row is shut, and its Unverify button is NOT
     3  unverify opens it again
     4  a REJECTED row is open — Amendment Required is the screen asking for
        the figure to be changed
     5  the two locks are independent: a row that is also month-locked does
        not spring open when its signature is withdrawn
     6  Tab 3 — Edit and Del refuse a verified card, by NAME
     7  the save still WRITES the verified row. A row skipped would be
        deleted by safeReplaceLogs, which is the fault batch 249 already was
     8  READ-ONLY STAYS LIVE — the Transfer Data card's Show, on the office's
        own U7, with "+ Another from U7" as the control
     9  the same rule one tab along: a verified Seed Audit still opens a bag
        photo, and still refuses to delete one

   Run: NODE_PATH=/opt/node-tools/node_modules node tests/a_verified_row_is_shut.cjs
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

/* The stub RECORDS what was written and HONOURS a delete, because section 7
   is entirely about whether a locked row still reaches the table. */
const FAKE_SUPABASE = `
window.__WROTE = [];
window.__DELETED = 0;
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
      if (b._deleted) {
        window.__DELETED += rows.length;
        var all = (window.__ROWS && window.__ROWS[table]) || [];
        rows.forEach(function (r) { var i = all.indexOf(r); if (i >= 0) all.splice(i, 1); });
      }
      return Promise.resolve({ data: b._one ? (rows[0] || null) : rows, error: null, count: rows.length });
    };
    b.then = function (r, j) { return b._settle().then(r, j); };
    b.catch = function (f) { return b._settle().catch(f); };
    b.finally = function (f) { return b._settle().finally(f); };
    b.insert = function (rows) {
      (rows || []).forEach(function (r) {
        window.__WROTE.push(r);
        var all = (window.__ROWS && window.__ROWS[table]) || [];
        if (window.__ROWS && window.__ROWS[table]) all.push(JSON.parse(JSON.stringify(r)));
      });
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

/* The office's own two trays, so the thing on screen is the thing they sent
   back. TWO of them, because a fixture of one cannot tell a lock on the row
   somebody signed from a lock on every row of the tab. */
const ROWS = {
  shared_inventory_logs: [
    { id: 1, batch_name: '249', transaction_type: 'Seeds_Received', quantity_change: 10700,
      breed_name: 'IOI DxP HYBRID', transaction_date: '2026-01-05', created_at: '2026-01-05T00:00:00Z',
      plot_name: null, remark: 'Seeds received. Supplier: IOI. DO_Qty: 10700. Incl. 0% FOC.' },
    { id: 2, batch_name: '249', transaction_type: 'Planted', quantity_change: 1491, plot_name: 'P42',
      transaction_date: '2026-01-10', created_at: '2026-01-10T00:00:00Z', remark: 'Planted into tray [P42]. Date: 2026-01-10' },
    { id: 3, batch_name: '249', transaction_type: 'Planted', quantity_change: 2560, plot_name: 'P41',
      transaction_date: '2026-01-10', created_at: '2026-01-10T00:00:00Z', remark: 'Planted into tray [P41]. Date: 2026-01-10' },
    { id: 4, batch_name: '249', transaction_type: 'Transplanted', quantity_change: 991, plot_name: 'U7',
      transaction_date: '2026-03-20', created_at: '2026-03-20T00:00:00Z',
      remark: 'Transplanted from tray [P42] to Main Plot [U7]. Date: 2026-03-20' },
    { id: 5, batch_name: '249', transaction_type: 'Transplanted', quantity_change: 2716, plot_name: 'B9',
      transaction_date: '2026-03-21', created_at: '2026-03-21T00:00:00Z',
      remark: 'Transplanted from tray [P41] to Main Plot [B9]. Date: 2026-03-21' },
    /* The two the office photographed: already saved, so they are real rows
       with figures on them rather than empty boxes. */
    { id: 6, batch_name: '249', transaction_type: '1st_Culling', quantity_change: 162, plot_name: 'P42',
      transaction_date: '2026-12-10', created_at: '2026-12-10T00:00:00Z',
      remark: '1st Culling on tray [P42]. Cull rate: 10.87%. Date: 2026-12-10' },
    { id: 7, batch_name: '249', transaction_type: '1st_Culling', quantity_change: 131, plot_name: 'P41',
      transaction_date: '2026-12-10', created_at: '2026-12-10T00:00:00Z',
      remark: '1st Culling on tray [P41]. Cull rate: 5.12%. Date: 2026-12-10' },
    /* THE OFFICE'S OWN TRANSFER DATA CARD, and the figure on it is theirs:
       U7 with 280 gone. Without a movement out of a plot the card is hidden,
       so section 8 would be asking about a card that is not on the screen. */
    { id: 8, batch_name: '249', transaction_type: 'Cull3_Transfer', quantity_change: 280, plot_name: 'U7-R',
      transaction_date: '2026-12-12', created_at: '2026-12-12T00:00:00Z',
      remark: '3rd Culling transfer. From: [U7|main] To: [U7-R] Qty: 280.' }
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
    const user = { id: uid, email: 'esther@mjmnursery.com', user_metadata: { full_name: 'Esther Wong Sze Qi' } };
    window.__FAKE_SESSION = { access_token: 'x', user };
    window.__FAKE_PROFILE = { id: uid, email: user.email, full_name: 'Esther Wong Sze Qi', user_type: 'staff',
      permissions: { modules: { operation: 'admin' }, manage_users: true } };
    window.__ROWS = rows;
    try { localStorage.clear(); } catch (e) {}
  }, { uid: UID, rows: ROWS });

  await page.goto(`http://localhost:${port}/operation/operation_batch_detail.html?id=249`,
                  { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.saveCullingTab === 'function', { timeout: 20000 });
  await page.waitForTimeout(4500);

  /* THE REVIEW LAYER IS BOOTED BY HAND, and it is the harness that needs it
     rather than the page. The page calls MJMReview.boot() from the auth
     callback, which this stub resolves in the same tick the document is
     parsed — so the call lands before the review IIFE at the foot of the
     file has evaluated, and the page's own try prints "MJMReview is not
     defined" and carries on. Left alone, every row would draw "Awaiting
     verification" with no buttons on it and this whole file would be asking
     about a screen nobody can sign. */
  await page.waitForFunction(() => !!window.MJMReview, { timeout: 20000 });
  await safe(() => page.evaluate(async () => {
    await MJMReview.boot();
    await new Promise(r => setTimeout(r, 600));
  }));

  await page.evaluate(() => {
    window.__TOASTS = []; window.__ALERTS = [];
    window.showToast = (m, t) => { window.__TOASTS.push({ m: String(m), t: t || 'success' }); };
    window.alert = (m) => { window.__ALERTS.push(String(m)); };
    window.confirm = () => true;
  });
  check('no page error', errs.filter(e => !/MJMReview/.test(e)).length === 0);

  const openT4 = () => page.evaluate(async () => {
    switchTab(4);
    await new Promise(r => setTimeout(r, 1800));
    return Array.from(document.querySelectorAll('#cull-rows-container .cull-row'))
      .map(r => (r.querySelector('.cull-tray-name') || {}).value || '');
  });

  /* The row is found by its TRAY, never by position: the tab draws the
     holding trays alongside and a positional read would answer about
     PREMIUM CARE on a batch that happens to have one. */
  const rowState = (tray) => page.evaluate((t) => {
    const row = Array.from(document.querySelectorAll('#cull-rows-container .cull-row'))
      .find(r => ((r.querySelector('.cull-tray-name') || {}).value || '').trim() === t);
    if (!row) return { missing: true };
    const qty  = row.querySelector('.cull-qty');
    const date = row.querySelector('.cull-date');
    const un   = row.querySelector('.mjm-review-btn-unverify');
    const cs   = qty ? getComputedStyle(qty) : null;
    return {
      locked:   row.classList.contains('mjm-locked'),
      mark:     row.dataset.rowVer === '1',
      qtyOff:   !!(qty && qty.disabled),
      dateOff:  !!(date && date.disabled),
      pointer:  cs ? cs.pointerEvents : '?',
      qtyVal:   qty ? String(qty.value) : null,
      unverify: !!un,
      unLive:   !!(un && getComputedStyle(un).pointerEvents !== 'none')
    };
  }, tray);

  const trays = await safe(openT4, []);
  check('the 1st Culling tab drew a row for both of the office trays',
        trays.includes('P42') && trays.includes('P41'));

  /* ── 1 · THE CONTROL ─────────────────────────────────────────────── */
  console.log('\n── 1 · AN UNVERIFIED ROW IS OPEN ──');
  const open0 = await safe(() => rowState('P42'), { missing: true });
  check('nothing is locked before anybody signs anything', open0.locked === false);
  check('its Dead box takes a number', open0.qtyOff === false);
  check('and its date box too', open0.dateOff === false);

  /* ── 2 · THE OFFICE'S OWN SENTENCE ───────────────────────────────── */
  console.log('\n── 2 · A VERIFIED ROW IS SHUT ──');
  await safe(() => page.evaluate(async () => {
    await MJMReview.rowVerify(4, encodeURIComponent('P42'));
    await new Promise(r => setTimeout(r, 400));
  }));
  const shut = await safe(() => rowState('P42'), { missing: true });
  check('the row carries the lock', shut.locked === true);
  check('and the mark saying the SIGNATURE put it there', shut.mark === true);
  check('the Dead box cannot be typed into', shut.qtyOff === true);
  check('nor the date box', shut.dateOff === true);
  check('and the mouse cannot reach it either', shut.pointer === 'none');
  check('the figure is still on screen — shut is not blank', shut.qtyVal === '162');
  check('the Unverify button is drawn', shut.unverify === true);
  check('AND IT IS STILL LIVE — it is the way back in', shut.unLive === true);

  const other = await safe(() => rowState('P41'), { missing: true });
  check('the row nobody signed is untouched', other.locked === false && other.qtyOff === false);

  /* ── 3 · THE WAY BACK ────────────────────────────────────────────── */
  console.log('\n── 3 · UNVERIFY OPENS IT AGAIN ──');
  await safe(() => page.evaluate(async () => {
    await MJMReview.rowUnverify(4, encodeURIComponent('P42'));
    await new Promise(r => setTimeout(r, 400));
  }));
  const back = await safe(() => rowState('P42'), { missing: true });
  check('the lock is gone', back.locked === false);
  check('the mark with it', back.mark === false);
  check('the Dead box takes a number again', back.qtyOff === false);
  check('and the date box', back.dateOff === false);

  /* ── 4 · AMENDMENT REQUIRED IS THE OPPOSITE OF LOCKED ────────────── */
  console.log('\n── 4 · A REJECTED ROW IS OPEN ──');
  await safe(() => page.evaluate(async () => {
    await MJMReview.rowVerify(4, encodeURIComponent('P42'));
    await new Promise(r => setTimeout(r, 300));
    // A rejection on a row that is also signed: the screen is asking for the
    // figure to be changed, so it must win.
    MJMReview.rowReject(4, encodeURIComponent('P42'));
    const t = document.getElementById('mjm-reject-remark');
    if (t) t.value = 'The count does not tally — key it again.';
    await MJMReview.submitReject();
    await new Promise(r => setTimeout(r, 400));
  }));
  const rej = await safe(() => rowState('P42'), { missing: true });
  check('a row sent back is NOT locked', rej.locked === false);
  check('its box takes a correction', rej.qtyOff === false);

  /* ── 5 · TWO LOCKS, ONE ROW, ONE OWNER EACH ──────────────────────── */
  console.log('\n── 5 · A MONTH-LOCKED ROW DOES NOT SPRING OPEN ──');
  const both = await safe(() => page.evaluate(async () => {
    const row = Array.from(document.querySelectorAll('#cull-rows-container .cull-row'))
      .find(r => ((r.querySelector('.cull-tray-name') || {}).value || '').trim() === 'P41');
    if (!row) return { missing: true };
    // What the RENDER does for a row dated in a locked month.
    row.classList.add('mjm-locked');
    const qty = row.querySelector('.cull-qty');
    await MJMReview.rowVerify(4, encodeURIComponent('P41'));
    await new Promise(r => setTimeout(r, 300));
    /* The field is what tells the two apart. The month lock is CSS and
       nothing else, so on a build where a signature locks nothing this box
       is open the whole way through and the class alone says nothing. */
    const onBoth = row.classList.contains('mjm-locked') && !!(qty && qty.disabled);
    await MJMReview.rowUnverify(4, encodeURIComponent('P41'));
    await new Promise(r => setTimeout(r, 300));
    return { onBoth, afterUnverify: row.classList.contains('mjm-locked'),
             fieldBack: !!(qty && !qty.disabled),
             mark: row.dataset.rowVer === '1' };
  }), { missing: true });
  check('a row that is both is shut while it is signed', both.onBoth === true);
  check('AND STAYS LOCKED after the signature is withdrawn', both.afterUnverify === true);
  check('with the signature mark gone', both.mark === false);
  check('and the field handed back to the lock that is still on it', both.fieldBack === true);

  /* ── 6 · TAB 3 — THE BUTTONS, BY NAME ────────────────────────────── */
  console.log('\n── 6 · A VERIFIED CARD REFUSES EDIT AND DELETE ──');
  const t3 = await safe(() => page.evaluate(async () => {
    switchTab(3);
    await new Promise(r => setTimeout(r, 2200));
    const card = document.querySelector('#t3-saved-rows-list .t3-saved-row');
    if (!card) return { missing: true };
    const key = (card.dataset.reviewKey || '').trim();
    const rv  = card.querySelector('[id^="t3-row-view-"]');
    const idx = rv ? parseInt(String(rv.id).replace('t3-row-view-', ''), 10) : null;
    if (!key || idx === null || Number.isNaN(idx)) return { missing: true };

    window.__ALERTS = [];
    const before = { edit: !!document.getElementById(`t3-edit-form-${idx}`) };
    await MJMReview.rowVerify(3, encodeURIComponent(key));
    await new Promise(r => setTimeout(r, 400));

    const marked = card.dataset.rowVer === '1';
    const censusLocked = (typeof _t3CardLocked === 'function')
      ? _t3CardLocked(parseInt(card.dataset.cardIndex, 10)) : null;

    toggleT3EditRow(idx);
    const formOpen = (() => {
      const ef = document.getElementById(`t3-edit-form-${idx}`);
      return !!(ef && !ef.classList.contains('hidden'));
    })();
    const editMsg = window.__ALERTS.slice(-1)[0] || '';

    window.__ALERTS = [];
    window.__DELETED = 0;
    await deleteT3Row(idx);
    await new Promise(r => setTimeout(r, 300));
    const delMsg = window.__ALERTS.slice(-1)[0] || '';
    const deleted = window.__DELETED;

    return { before, marked, censusLocked, formOpen, editMsg, delMsg, deleted };
  }), { missing: true });

  check('the card carries the signature mark', t3.marked === true);
  check('Edit does not open the form', t3.formOpen === false);
  check('and it says WHY, naming the one press that fixes it',
        /verif/i.test(t3.editMsg || '') && /[Uu]nverify/.test(t3.editMsg || ''));
  check('Del deletes nothing', t3.deleted === 0);
  check('and says why', /verif/i.test(t3.delMsg || '') && /[Uu]nverify/.test(t3.delMsg || ''));
  check('the census and drone-map writers read the card as locked too',
        t3.censusLocked === true);

  /* ── 7 · THE RECORD IS STILL WRITTEN ─────────────────────────────── */
  console.log('\n── 7 · A SHUT ROW IS SAVED, NEVER SKIPPED ──');
  const saved = await safe(() => page.evaluate(async () => {
    switchTab(4);
    await new Promise(r => setTimeout(r, 1800));
    await MJMReview.rowVerify(4, encodeURIComponent('P42'));
    await new Promise(r => setTimeout(r, 400));
    window.__WROTE = [];
    await saveCullingTab();
    await new Promise(r => setTimeout(r, 400));
    return (window.__WROTE || [])
      .filter(r => r && r.transaction_type === '1st_Culling')
      .map(r => String(r.plot_name) + ':' + String(r.quantity_change));
  }), []);
  check('the verified tray is in what the save wrote', saved.some(s => s.startsWith('P42:')));
  eq('and it wrote the figure that was signed, unchanged',
     saved.filter(s => s.startsWith('P42:')), ['P42:162']);

  /* ── 8 · READ-ONLY STAYS LIVE ────────────────────────────────────
     The office, over their own U7 card carrying ✓ VERIFIED BY ESTHER WONG
     SZE QI · 14 NOV 2026 with its Show button greyed:

         "verify了还是要可以按show"

     A Transfer Data card is verified in its own right, so the signature
     shuts it — and the CSS greys every button inside, which is right for
     "+ Another from U7" and wrong for Show, which only unfolds movements
     that are already there.

     "+ ANOTHER FROM U7" IS THE CONTROL and the whole section rests on it:
     Show carries .mjm-review-allow, so "it is live" is true by construction
     and says nothing about whether the lock landed at all. The write going
     dead is what proves it did. The disabled quantity box says the same
     thing a second way.

     AND THE PRESS IS ASKED, not only the paint. A button that is clickable
     and does nothing is the same screen to the person pressing it.        */
  console.log('\n── 8 · A VERIFIED TRANSFER CARD STILL OPENS ──');
  const card = await safe(() => page.evaluate(async () => {
    switchTab(6);
    await new Promise(r => setTimeout(r, 2600));
    /* The sub-tab the office is standing on. The tab opens on Main Culling
       and the Transfer Data panel is display:none behind it — so without
       this the card has no box at all, and a check about what a finger
       would hit is asking about something nobody can see. */
    switchT6SubTab('transferdata');
    await new Promise(r => setTimeout(r, 400));
    /* The card is found by its PLOT, never by position: this batch has a
       B9 card and a U7-R one too, and a positional read would answer about
       whichever the tab happened to draw first. */
    const cards = Array.from(document.querySelectorAll('[id^="t6-row-"][id$="-tdata"]'))
      .filter(c => !c.classList.contains('hidden'));
    const el = cards.find(c => {
      const i = parseInt(String(c.id).replace('t6-row-', '').replace('-tdata', ''), 10);
      const p = (typeof t6_plotData !== 'undefined' && t6_plotData[i]) || null;
      return p && String(p.plot || '').trim().toUpperCase() === 'U7';
    });
    if (!el) return { missing: true, drew: cards.map(c => c.id) };
    const idx  = parseInt(String(el.id).replace('t6-row-', '').replace('-tdata', ''), 10);
    const read = () => {
      const show = document.getElementById(`t6-row-${idx}-tr-toggle`);
      const body = document.getElementById(`t6-row-${idx}-tr-body`);
      const add  = Array.from(el.querySelectorAll('button'))
        .find(b => /addT6TransferRecord/.test(b.getAttribute('onclick') || ''));
      const rm   = Array.from(el.querySelectorAll('button'))
        .find(b => /removeT6TransferRecord/.test(b.getAttribute('onclick') || ''));
      const qty  = el.querySelector('.t6-tr-qty');
      const live = b => !!(b && getComputedStyle(b).pointerEvents !== 'none');
      return {
        locked:   el.classList.contains('mjm-locked'),
        mark:     el.dataset.rowVer === '1',
        showLive: live(show),
        addLive:  live(add),
        rmLive:   live(rm),
        qtyOff:   !!(qty && qty.disabled),
        hidden:   !!(body && body.classList.contains('hidden')),
        label:    show ? (show.innerText || '').trim() : null
      };
    };

    const before = read();
    await MJMReview.rowVerify(6, encodeURIComponent('U7|transfer'));
    await new Promise(r => setTimeout(r, 500));
    const shut = read();

    /* THE PRESS, ASKED THE WAY A FINGER ASKS IT. `el.click()` is not a
       press: it runs the handler whatever the stylesheet says, so it
       passes just as green over a button `pointer-events:none` has made
       unreachable — which IS the fault. elementFromPoint is the honest
       question: if somebody put a finger in the middle of this button,
       what would they hit? */
    const show = document.getElementById(`t6-row-${idx}-tr-toggle`);
    // Scrolled to, because a person scrolls to it — and elementFromPoint
    // answers in VIEWPORT coordinates, so a button below the fold reads as
    // unreachable whatever the stylesheet says.
    if (show) show.scrollIntoView({ block: 'center' });
    await new Promise(r0 => setTimeout(r0, 150));
    const r = show ? show.getBoundingClientRect() : null;
    const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
    const reached = !!(hit && show && (hit === show || show.contains(hit)));
    const hitWhat = hit ? (hit.tagName + '.' + String(hit.className).slice(0,50) + '#' + (hit.id||'')) : 'null';
    const rectWas = r ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] : null;
    if (show) show.click();
    await new Promise(r2 => setTimeout(r2, 250));
    const pressed = Object.assign(read(), { reached, hitWhat, rectWas });

    await MJMReview.rowUnverify(6, encodeURIComponent('U7|transfer'));
    await new Promise(r => setTimeout(r, 400));
    const back = read();
    return { before, shut, pressed, back };
  }), { missing: true });

  check('the tab drew the office U7 transfer card', card.missing !== true);
  check('CONTROL — before anybody signs, both buttons are live',
        card.before && card.before.addLive === true && card.before.showLive === true);
  check('a signed card carries the lock', card.shut && card.shut.locked === true);
  check('and the mark saying the SIGNATURE put it there', card.shut && card.shut.mark === true);
  check('CONTROL — + Another from U7 goes dead, so the lock really landed',
        card.shut && card.shut.addLive === false);
  check('and the ✕ on a movement with it', card.shut && card.shut.rmLive === false);
  check('and the quantity box cannot be typed into', card.shut && card.shut.qtyOff === true);
  check('AND SHOW IS STILL LIVE — "verify了还是要可以按show"',
        card.shut && card.shut.showLive === true);
  check('a finger landing on it reaches the button and nothing over it',
        card.pressed && card.pressed.reached === true);
  /* A failure here says WHAT was in the way, because the two causes want
     opposite answers: an element over the button is the fault, and a button
     with no box at all is the harness standing on the wrong sub-tab. */
  if (!(card.pressed && card.pressed.reached))
    console.log('       what a finger hits: ' + ((card.pressed && card.pressed.hitWhat) || '?')
              + '   the button box [l,t,w,h]: ' + JSON.stringify((card.pressed && card.pressed.rectWas) || null));
  check('and the press opens the list, which is what live has to mean',
        card.pressed && card.shut && card.shut.hidden === true && card.pressed.hidden === false);
  check('and the button then reads Hide', card.pressed && card.pressed.label === 'Hide');
  check('unverify opens the card again', card.back && card.back.addLive === true);

  /* ── 8b · A -R ROW IS A MAIN CULLING ROW WITH A FROM PLOT COLUMN ──
     The office (Dec 2026): "我要和main plot culling 一样 只不过变成R-plot,
     只是比main plot culling 多了一个column 在第一排 from which plot". So
     U7-R sits in the P-R Culling list, not under U7's movement, carries the
     same cells as a main row (Transfer Amount, 3rd Culled with its rate)
     and one more in front saying U7. Signing U7's movements must still not
     shut U7-R's culling, which nobody has signed. */
  console.log('\n── 8b · A -R ROW IS A MAIN ROW WITH A FROM PLOT ──');
  const nest = await safe(() => page.evaluate(async () => {
    const idxOf = (pl) => t6_plotData.findIndex(x => String(x.plot).trim().toUpperCase() === pl);
    const row = document.getElementById('t6-row-' + idxOf('U7-R'));
    if (!row) return { missing: true };
    const box = row.querySelector('.t6-map-qty');
    const live = () => !!(box && !box.disabled && getComputedStyle(box).pointerEvents !== 'none');
    const before = live();
    const cols = row.querySelector('.t6-pr-view').children.length;
    const from = (row.querySelector('.t6-from-cell') || {}).textContent || '';
    const shape = { moved: !!row.querySelector('.t6-moved-display'), culled: !!row.querySelector('.t6-culled-display'),
                    rate: !!row.querySelector('.t6-cull-rate-cell'), oldR: !!row.querySelector('.t6-rcull-display') };
    await MJMReview.rowVerify(6, encodeURIComponent('U7|transfer'));
    await new Promise(r => setTimeout(r, 500));
    const after = live(), rowLocked = row.classList.contains('mjm-locked');
    const boxes = row.querySelectorAll('.mjm-row-review').length;
    await MJMReview.rowUnverify(6, encodeURIComponent('U7|transfer'));
    await new Promise(r => setTimeout(r, 400));
    return { slot: !!row.closest('.t6-tr-dest-slot'), pr: !!row.closest('#t6-plot-rows-transferplot'),
             cols, from: from.trim(), shape, before, after, rowLocked, boxes, back: live() };
  }), { missing: true });
  check('U7-R is in the P-R Culling list, not under a movement', nest.pr === true && nest.slot === false);
  check('its first cell says it came from U7', nest.from === 'U7');
  check('it has the main row cells plus one: 7 columns', nest.cols === 7);
  check('Transfer Amount, 3rd Culled and its rate, as a main row', nest.shape && nest.shape.moved && nest.shape.culled && nest.shape.rate && !nest.shape.oldR);
  check('CONTROL — its drone count is keyable before anybody signs', nest.before === true);
  check('signing U7 does not shut U7-R — nobody signed it', nest.after === true && nest.rowLocked === false);
  check('and the row keeps one strip of its own', nest.boxes === 1);
  check('unverify leaves it open', nest.back === true);

  /* ── 9 · THE SAME RULE, ONE TAB ALONG ─────────────────────────────
     Found while fixing section 8 and the same class of fault: a verified
     Seed Audit locks the WHOLE tab, and a bag whose count tallied shows the
     🔍 View button and no thumbnail — so the picture behind "AI counted
     250" could not be looked at at all once anybody signed, on the one tab
     whose own note says THE PHOTO IS THE SEED COUNT.

     🗑 Delete beside it is the control.                                   */
  console.log('\n── 9 · A VERIFIED SEED AUDIT STILL OPENS A BAG PHOTO ──');
  const bag = await safe(() => page.evaluate(async () => {
    switchTab(8);
    await new Promise(r => setTimeout(r, 2500));
    const pane = document.getElementById('tab-8');
    const act  = document.querySelector('.t8-photo-actions');
    if (!pane || !act) return { missing: true };
    const btn = t => Array.from(act.querySelectorAll('button'))
      .find(b => new RegExp(t).test(b.getAttribute('onclick') || ''));
    const live = b => !!(b && getComputedStyle(b).pointerEvents !== 'none');
    /* Only the `hidden` comes off — that is what a bag WITH a photo does.
       The greying under test is the tab's class and the stylesheet, which
       are the real ones either way. */
    act.classList.remove('hidden');
    const before = { view: live(btn('viewBagPhoto')), del: live(btn('deleteBagPhoto')) };
    await MJMReview.verify(8);
    await new Promise(r => setTimeout(r, 700));
    return { before, locked: pane.classList.contains('mjm-locked'),
             view: live(btn('viewBagPhoto')), del: live(btn('deleteBagPhoto')) };
  }), { missing: true });

  check('the Seed Audit tab drew a bag with photo actions', bag.missing !== true);
  check('CONTROL — both are live before it is signed',
        bag.before && bag.before.view === true && bag.before.del === true);
  check('a verified Seed Audit locks the tab', bag.locked === true);
  check('CONTROL — 🗑 Delete goes dead', bag.del === false);
  check('AND 🔍 View does not — the photo IS the seed count', bag.view === true);

  await page.close();
  await browser.close();
  server.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
