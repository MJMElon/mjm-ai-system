/* HQ AND THE SITE DISAGREE ABOUT A TRANSPLANT, AND SITE TASK SAYS SO

   The office, over batch 278's N20 card — trays 2,100 against a drone count
   of 2,568, the badge reading +468 VS THE TRAYS:

       "audit queue-site task 也要包括 hq and site record对不到 transplant"

   THE DRONE COUNT IS HQ'S FIGURE AND THE TRAYS ARE THE SITE'S. Nothing
   raised the gap anywhere: the badge sat on the card, and a card is only
   seen by somebody who already opened that batch on that tab.

   HOW IT IS ANSWERED is the office's own next sentence — "只要把号码调整到
   一样就好了 然后因为还没verify 所以HQ task会出现" — so the only test is
   whether the two figures agree, by EITHER route: the trays keyed right, or
   a Transplanting adjustment raised and APPROVED. Section 3 is both.

   WHAT THE WHOLE DATABASE HELD when this was written, which is why the list
   is not a wall: 23 cards with a drone count, 22 tallying, ONE that does not
   — batch 278's N20, the office's own. 3 cards not counted yet.

     0  CONTROL — the rule is not simply always on
     1  the office's own card: +468, raised
     2  a card with NO drone count is not a gap. Nought and "nobody has
        counted it" are opposite answers and only one of them is work
     3  it clears when the figures agree — by the trays, or by an APPROVED
        adjustment. An unapproved one settles nothing, here as everywhere
     4  Life of Seedlings passes no cards, so nothing there moves
     5  the list page: Site Task lists the batch, the chip is the plain
        stage chip (the office took the figure off), the HOVER carries the
        figures, and it opens Tab 3
     6  while the gap is open the batch is ALSO on HQ Task, because HQ has
        not checked it yet (the office, over batch 278 B6). Only a real
        rejection takes a stage off HQ Task
     7  a read that FAILED raises nothing: a dropped connection must not
        invent work

   Run: NODE_PATH=/opt/node-tools/node_modules node tests/hq_and_site_disagree_on_a_transplant.cjs
   It serves the repository itself, so nothing has to be started first.   */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.NODE_PATH + '/playwright');

const ROOT = path.resolve(__dirname, '..');
const RULE = require(path.join(ROOT, 'shared', 'shared_batch_completed.js'));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? '\n         ' + extra : '')); }
}
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
/* Every reader is guarded. A check that dies takes the file with it and
   leaves everything under it unasked, which is how a previous build gets
   reported as green. */
const safe = async (fn, d) => { try { return await fn(); } catch (e) { return d; } };

/* ── THE OFFICE'S OWN ROWS, letter for letter off the live ledger ────────
   N20 is the card they sent in. B6 is the CONTROL that earns its place: a
   card of the same batch with no drone count, which must stay off the list
   however the rule is written. */
const CARD_N20 = { batch_name: '278', plot_name: 'N20',
  remark: 'Transplant card. Date: 2026-12-24 MapUrl:https://x/N20.png DroneQty:2568 '
        + 'DroneBy:estherwong.puigroups@gmail.com DroneAt:2026-12-24T02:21:35.985Z' };
const CARD_B6 = { batch_name: '278', plot_name: 'B6',
  remark: 'Transplant card. Date: 2026-12-10 CensusList:https%3A%2F%2Fx%2FB6.pdf|no%20census.pdf|' };

const TRAYS = [
  { batch_name: '278', plot_name: 'B6',  transaction_type: 'Transplanted', quantity_change: 430,
    remark: 'Transplanted from tray [P2] to Main Plot [B6]. Date: 2026-12-10' },
  { batch_name: '278', plot_name: 'B6',  transaction_type: 'Transplanted', quantity_change: 194,
    remark: 'Transplanted from tray [P3] to Main Plot [B6]. Date: 2026-12-10' },
  { batch_name: '278', plot_name: 'N20', transaction_type: 'Transplanted', quantity_change: 2000,
    remark: 'Transplanted from tray [P4] to Main Plot [N20]. Date: 2026-12-24' },
  { batch_name: '278', plot_name: 'N20', transaction_type: 'Transplanted', quantity_change: 100,
    remark: 'Transplanted from tray [P2] to Main Plot [N20]. Date: 2026-12-24' }
];
const APPROVED_468 = { batch_name: '278', plot_name: 'N20', quantity_change: 468,
  remark: '[APPROVED by esther@mjmnursery.com on 2026-12-24] Report: Transplanting. Plot: N20. Found 468 more.' };

const gapsOf = out => (((out || {}).txMismatch || {})['278'] || [])
  .map(g => g.plot + ' ' + (g.gap > 0 ? '+' : '') + g.gap);

(async () => {
  // ── 0  CONTROL ────────────────────────────────────────────────────────
  console.log('\n0  CONTROL — the rule is not simply always on');
  eq('a batch whose card tallies raises nothing', gapsOf(RULE.compute({
    transplants: [{ batch_name: '278', plot_name: 'N20', transaction_type: 'Transplanted', quantity_change: 2568 }],
    transplantCards: [CARD_N20]
  })), []);

  // ── 1  the office's own card ──────────────────────────────────────────
  console.log("\n1  the office's own card");
  eq('N20 is raised, at +468', gapsOf(RULE.compute({
    transplants: TRAYS, transplantCards: [CARD_N20, CARD_B6]
  })), ['N20 +468']);
  const one = RULE.compute({ transplants: TRAYS, transplantCards: [CARD_N20, CARD_B6] });
  /* GUARDED, like every other reader here. On a build with no txMismatch at
     all this read throws, the file dies, and the seventeen checks under it
     are never asked — which is how a previous build gets reported as green. */
  eq('and it carries both figures, so the chip can say them',
     ((one.txMismatch || {})['278'] || []).map(g => [g.drone, g.trays, g.adj]), [[2568, 2100, 0]]);

  // ── 2  a card nobody has counted ──────────────────────────────────────
  console.log('\n2  a card with NO drone count is not a gap');
  eq('B6 is not on the list', gapsOf(RULE.compute({
    transplants: TRAYS, transplantCards: [CARD_B6]
  })), []);

  // ── 3  it clears when the figures agree ───────────────────────────────
  console.log('\n3  it clears when the figures agree, by either route');
  eq('the trays keyed right', gapsOf(RULE.compute({
    transplants: TRAYS.map(r => r.plot_name === 'N20' && r.quantity_change === 2000
      ? Object.assign({}, r, { quantity_change: 2468 }) : r),
    transplantCards: [CARD_N20]
  })), []);
  eq('an APPROVED +468 adjustment', gapsOf(RULE.compute({
    transplants: TRAYS, transplantCards: [CARD_N20], calibrations: [APPROVED_468]
  })), []);
  eq('an UNAPPROVED one settles nothing', gapsOf(RULE.compute({
    transplants: TRAYS, transplantCards: [CARD_N20],
    calibrations: [Object.assign({}, APPROVED_468, { remark: 'Report: Transplanting. Plot: N20. waiting' })]
  })), ['N20 +468']);
  eq('an adjustment of the WRONG size leaves what is left', gapsOf(RULE.compute({
    transplants: TRAYS, transplantCards: [CARD_N20],
    calibrations: [Object.assign({}, APPROVED_468, { quantity_change: 100 })]
  })), ['N20 +368']);
  eq('a 3rd Culling adjustment is not a transplant one', gapsOf(RULE.compute({
    transplants: TRAYS, transplantCards: [CARD_N20],
    calibrations: [Object.assign({}, APPROVED_468, {
      remark: '[APPROVED by x on 2026-12-24] Report: 3rd Culling. Plot: N20. y' })]
  })), ['N20 +468']);

  // ── 4  Life of Seedlings passes no cards ──────────────────────────────
  console.log('\n4  Life of Seedlings passes no cards, so nothing there moves');
  const los = RULE.compute({ transplants: TRAYS, calibrations: [] });
  eq('no cards in, nothing raised', gapsOf(los), []);
  eq('and the lists it DOES drive are untouched',
     [los.openRejections.length, Object.keys(los.heldByIssue).length], [0, 0]);
  const held = RULE.compute({ transplants: TRAYS, transplantCards: [CARD_N20] });
  eq('a gap does not hold a batch out of Completed either',
     Object.keys(held.heldByIssue).length, 0);

  // ── 5 to 7  the real list page ────────────────────────────────────────
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  const open = async (rows) => {
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.route('**supabase.co/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.route('**cdn.tailwindcss.com/**', r => r.fulfill({
      status: 200, contentType: 'text/javascript',
      body: 'document.addEventListener("DOMContentLoaded",function(){document.head.insertAdjacentHTML("beforeend",'
          + JSON.stringify('<style>.hidden{display:none}</style>') + ');});' }));
    await page.route('**cdn.jsdelivr.net/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE }));
    await page.route('**cdnjs.cloudflare.com/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    await page.route('**fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.addInitScript(({ rows }) => {
      const uid = '00000000-0000-0000-0000-000000000001';
      const user = { id: uid, email: 'esther@mjmnursery.com', user_metadata: { full_name: 'Esther Wong Sze Qi' } };
      window.__FAKE_SESSION = { access_token: 'x', user };
      window.__FAKE_PROFILE = { id: uid, email: user.email, full_name: 'Esther Wong Sze Qi', user_type: 'staff',
        permissions: { modules: { operation: 'admin' }, manage_users: true } };
      window.__ROWS = rows;
      try { localStorage.clear(); } catch (e) {}
    }, { rows });
    await page.goto(`http://localhost:${port}/operation/operation_batch_record.html`, { waitUntil: 'domcontentloaded' });
    await safe(() => page.waitForFunction(() => typeof window.switchListTab === 'function', { timeout: 20000 }));
    await page.waitForTimeout(4000);
    return { page, ctx, errs };
  };

  const LEDGER = rows => ({
    shared_inventory_logs: [
      { id: 1, batch_name: '278', transaction_type: 'Seeds_Received', quantity_change: 10500,
        breed_name: 'AA Hybrida 1S', transaction_date: '2026-10-13', created_at: '2026-10-13T00:00:00Z',
        plot_name: 'Pre-Nursery', remark: 'Seeds received. Supplier: AAR. DO_Qty: 10000. Incl. 5% FOC.' }
    ].concat(rows.map((r, i) => Object.assign({ id: 100 + i, created_at: '2026-12-24T00:00:00Z',
      transaction_date: '2026-12-24' }, r))),
    operation_trays: [], shared_do_records: [], operation_batches: [{ name: '278' }],
    shared_plots: [], shared_breeds: [{ name: 'AA Hybrida 1S' }],
    operation_batch_verifications: []
  });

  console.log('\n5  the real list page — Site Task lists it, the figure is in the hover');
  {
    const { page, ctx, errs } = await open(LEDGER(TRAYS.concat([
      Object.assign({ transaction_type: 'Transplant_Card', quantity_change: 0 }, CARD_N20),
      Object.assign({ transaction_type: 'Transplant_Card', quantity_change: 0 }, CARD_B6)
    ])));
    check('no page error', errs.length === 0, errs.join(' | '));
    const row = await safe(() => page.evaluate(async () => {
      switchListTab('amendment');
      await new Promise(r => setTimeout(r, 1200));
      const tr = Array.from(document.querySelectorAll('#ledger-body tr'))
        .find(t => /\b278\b/.test(t.textContent || ''));
      if (!tr) return { found: false, rows: document.querySelectorAll('#ledger-body tr').length };
      const chip = Array.from(tr.querySelectorAll('button'))
        .find(b => /transplant/i.test(b.textContent || ''));
      return { found: true, chip: chip ? (chip.textContent || '').trim() : null,
               title: chip ? chip.getAttribute('title') : null,
               onclick: chip ? chip.getAttribute('onclick') : null };
    }), { found: false });
    check('batch 278 is ON Site Task', row.found === true, JSON.stringify(row));
    /* THE FIGURE IS NOT ON THE CHIP. It was for a day and the office took it
       off — "+468 不需要" — so this is asserted as an ABSENCE, as hard as the
       hover below is asserted present: a later hand putting the number back
       is how a removal comes round again. */
    check('the chip carries NO figure, just the stage and an arrow',
          /\+?468/.test(row.chip || '') === false && /→/.test(row.chip || ''),
          'chip read ' + JSON.stringify(row.chip));
    check('its hover names the drone count and the trays',
          /2,568/.test(row.title || '') && /2,100/.test(row.title || ''),
          'title read ' + JSON.stringify(row.title));
    check('pressing it opens the batch on the Transplanting tab',
          /openBatchDetail\('278',\s*'transplanting'\)/.test(row.onclick || ''),
          'onclick read ' + JSON.stringify(row.onclick));

    console.log('\n6  while the gap is open it is ALSO on HQ Task, HQ has not checked it');
    const onHq = await safe(() => page.evaluate(async () => {
      switchListTab('tocheck');
      await new Promise(r => setTimeout(r, 1200));
      const tr = Array.from(document.querySelectorAll('#ledger-body tr'))
        .find(t => /\b278\b/.test(t.textContent || ''));
      return tr ? /transplant/i.test(tr.textContent || '') : false;
    }), null);
    check('transplanting is waiting to be checked as well', onHq === true,
          'got ' + JSON.stringify(onHq));
    await ctx.close();
  }

  console.log('\n7  a card read that FAILED raises nothing');
  {
    const { page, ctx } = await open(LEDGER(TRAYS));   // the cards simply are not there
    const found = await safe(() => page.evaluate(async () => {
      switchListTab('amendment');
      await new Promise(r => setTimeout(r, 1200));
      return Array.from(document.querySelectorAll('#ledger-body tr'))
        .some(t => /\b278\b/.test(t.textContent || '') && /transplant/i.test(t.textContent || ''));
    }), null);
    check('no cards, no site task', found === false, 'got ' + JSON.stringify(found));
    await ctx.close();
  }

  /* ── 8  THE CARD BADGE READS THE SAME WAY AS THE LIST ─────────────────

     Site Task counts the approved adjustment, so the badge on the card has
     to as well. Without this the office settles a gap the proper way, the
     batch leaves the Audit Queue, and the card goes on shouting +468 in red
     — two readers of one fact, and the louder of the two the wrong one.

     THE CONTROL IS THE FIRST CHECK: with no adjustment the badge must still
     say +468, or a badge that simply always said "Tallies" would pass.    */
  console.log('\n8  the card badge counts the approved adjustment too');
  {
    const cards = [Object.assign({ transaction_type: 'Transplant_Card', quantity_change: 0 }, CARD_N20)];
    const openT3 = async (cal) => {
      const ctx = await browser.newContext({ viewport: { width: 1500, height: 1100 } });
      const page = await ctx.newPage();
      await page.route('**supabase.co/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
      await page.route('**cdn.tailwindcss.com/**', r => r.fulfill({
        status: 200, contentType: 'text/javascript',
        body: 'document.addEventListener("DOMContentLoaded",function(){document.head.insertAdjacentHTML("beforeend",'
            + JSON.stringify('<style>.hidden{display:none}</style>') + ');});' }));
      await page.route('**cdn.jsdelivr.net/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE }));
      await page.route('**cdnjs.cloudflare.com/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
      await page.route('**fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
      await page.addInitScript(({ rows }) => {
        const uid = '00000000-0000-0000-0000-000000000001';
        const user = { id: uid, email: 'esther@mjmnursery.com', user_metadata: { full_name: 'Esther Wong Sze Qi' } };
        window.__FAKE_SESSION = { access_token: 'x', user };
        window.__FAKE_PROFILE = { id: uid, email: user.email, full_name: 'Esther Wong Sze Qi', user_type: 'staff',
          permissions: { modules: { operation: 'admin' }, manage_users: true } };
        window.__ROWS = rows;
        try { localStorage.clear(); } catch (e) {}
      }, { rows: LEDGER(TRAYS.concat(cards).concat(cal.map(c =>
            Object.assign({ transaction_type: 'Stock_Calibration' }, c)))) });
      await page.goto(`http://localhost:${port}/operation/operation_batch_detail.html?id=278`,
                      { waitUntil: 'domcontentloaded' });
      await safe(() => page.waitForFunction(() => typeof window.switchTab === 'function', { timeout: 20000 }));
      await page.waitForTimeout(4500);
      const badge = await safe(() => page.evaluate(async () => {
        switchTab(3);
        await new Promise(r => setTimeout(r, 2500));
        try { paintT3Adjustments(); } catch (e) {}
        await new Promise(r => setTimeout(r, 400));
        const v = Array.from(document.querySelectorAll('.t3-drone-verdict'))
          .find(e => (e.getAttribute('data-plot') || '').trim() === 'N20');
        return v ? (v.textContent || '').trim() : 'no N20 badge';
      }), 'threw');
      await ctx.close();
      return badge;
    };
    const before = await openT3([]);
    check('CONTROL — with no adjustment the badge still says +468',
          /\+468/.test(before), 'badge read ' + JSON.stringify(before));
    const after = await openT3([APPROVED_468]);
    check('an approved +468 makes the badge read Tallies',
          /Tallies/i.test(after), 'badge read ' + JSON.stringify(after));
  }

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  server.close();
  process.exit(fail ? 1 : 0);
})();

const FAKE = `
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
    b.insert = function () { return Promise.resolve({ data: null, error: null }); };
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
