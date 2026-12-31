/* A ROW SOMEBODY TYPED IS THEIRS WHATEVER IS LATER STAMPED ON IT.

   The office, three times in one afternoon: *"我明明记得我有手动add record
   for U8-R"*, then *"又来了"*, then — over N17-R — *"我刚刚加了两行 然后
   approve了 我refresh 结果不见了 / 这是bugggg 以我为准！"*. And then the two
   sentences that killed the stale-tab diagnosis and found this one:
   *"根本没人开着另外一台"* and *"为什么只挡u8r n17r 其他我也有改啊"*.

   THEY WERE RIGHT. A wholesale overwrite takes everything that tab changed,
   not two plots, so the loss was SELECTIVE — and the selection is in the
   data: U8-R and N17-R are the only two -R plots in the company with
   NOTHING STANDING, while fourteen hand-keyed rows on the -R plots that
   still hold seedlings sat untouched.

   `autoSyncRecords` ends by keeping `mine.filter(r => !claimed.has(r) &&
   !r._src)` — a row with a slot has lost its tick and goes. Two notes in
   that function promise a hand-keyed row is never taken away because it
   carries no slot. **Neither was true:**

     · the chemical match a dozen lines up ADOPTS a row with no slot, so a
       hand row whose job, chemical and plot equal a generated one comes out
       of that pass carrying `_src`. Right in itself — it is what stops the
       plot drawing the row twice — and `saveRec` stamps the same pair onto
       a hand row that fills an empty scheduled row;
     · and then the next pass tests `_src` ALONE, so the row goes the moment
       the schedule stops generating that slot. For an ordinary plot that is
       the office unticking it. For a -R plot it needs nobody: `_replantEmpty`
       fails OPEN while the batch ledger is still landing, so the first sync
       of every load generates the plot's rows and claims the hand row, and
       the second sync — ledger in, plot empty — drops it. ONE page load, no
       second tab.

   SECTION 1 IS THE CONTROL and the rest means nothing without it: a row the
   schedule GENERATED and nobody typed into must still go when its tick is
   gone, or a build that simply kept everything would pass every check below
   and unticking a round would stop working.

   Run: NODE_PATH=/opt/node-tools/node_modules \
        node tests/a_hand_row_is_never_the_schedules_to_take_away.cjs
   with a static server on 8777 serving the repository root.               */
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

/* ── The rows, in the four shapes this rule has to tell apart ──────────── */
const ROWS = () => ([
  /* 1 · CONTROL — the schedule's own, nobody typed into it. Its slot is not
         ticked in the state below, so it MUST go. */
  { id: 801, _month: 'Dec 2026', plot: 'U8-R', jenis: 'Merumput',
    racun: 'Round 1: Merumput dalam polibeg', _src: 'wd|R1|U8-R',
    tarikh: '-', qty: null, carlos: 0, gaia: 0, remark: '' },
  /* 2 · THE FAULT — adopted: carries a slot AND the mark of the person who
         keyed it. This is the row the office lost, twice. */
  { id: 802, _month: 'Dec 2026', plot: 'U8-R', jenis: 'Penyemburan racun kulat dan serangga',
    racun: 'Round 1: Antracol 50gm + Bond 15mL', _src: 'pd|W1|D|U8-R', _byHand: 1,
    tarikh: '2026-12-06', qty: 120, carlos: 0, gaia: 0, remark: '' },
  /* 3 · a plain hand row, no slot — safe before this change and must stay so */
  { id: 803, _month: 'Dec 2026', plot: 'N17-R', jenis: 'Penyemburan racun kulat dan serangga',
    racun: 'Round 2: Antracol 50gm + Bond 15mL', _byHand: 1,
    tarikh: '2026-12-11', qty: 494, carlos: 0, gaia: 0, remark: '' },
  /* 4 · CONTROL — another month of the same nursery is never rebuilt */
  { id: 804, _month: 'Nov 2026', plot: 'U8-R', jenis: 'Merumput',
    racun: 'Round 1: Merumput dalam polibeg', _src: 'wd|R1|U8-R',
    tarikh: '2026-11-03', qty: 120, carlos: 0, gaia: 0, remark: '' },
  /* 5 · CONTROL — an adopted row on an ORDINARY plot. The office unticking
         a round must still take it away, so this one goes too. */
  { id: 805, _month: 'Dec 2026', plot: 'U9', jenis: 'Merumput',
    racun: 'Round 1: Merumput dalam polibeg', _src: 'wd|R1|U9',
    tarikh: '2026-12-04', qty: 120, carlos: 0, gaia: 0, remark: '' },
  /* 6 · THE SECOND HALF OF THE SAME FAULT — a row the PAGE built from a
         verified record (`_fromFieldRow`), adopted onto a slot exactly as
         802 was, and CHECKED. `_byHand` does not cover it, so the first fix
         left it going, and U8-R lost three of these the same evening:
         approved, checked, and rebuilt unchecked on the next load. */
  { id: 806, _month: 'Dec 2026', plot: 'U8-R', jenis: 'Penyemburan racun kulat dan serangga',
    racun: 'Round 1: Cyper 60mL + Bond 15mL', _src: 'pd|W1|P|U8-R', _fromFieldRow: 1,
    _fieldIds: [3894], checked: 1, qtyFrozen: 120,
    tarikh: '2026-12-06', qty: null, carlos: 0, gaia: 0, remark: '' },
]);

let DB;
function reset() {
  DB = {
    nops_maint_records: [{ id: 1, records: ROWS(), updated_at: '2026-12-31T00:00:00.000Z' }],
    nops_maint_field_records: [],
    /* NOTHING IS TICKED, which is the whole point: with no slot generated,
       every row carrying `_src` is a row whose tick has gone. It is the same
       state an emptied -R plot reaches by itself through `_replantEmpty`. */
    nops_maint_state: [],
    shared_plots: [
      { nursery_name: 'UNN 1', plot_name: 'U8' },
      { nursery_name: 'UNN 1', plot_name: 'U8-R' },
      { nursery_name: 'UNN 1', plot_name: 'N17' },
      { nursery_name: 'UNN 1', plot_name: 'N17-R' },
      { nursery_name: 'UNN 1', plot_name: 'U9' },
    ],
  };
}

function dbCall(req) {
  const { table, op, eqs, row, single } = req;
  const base = DB[table] || (DB[table] = []);
  const hit = () => base.filter((r) => (eqs || []).every(([c, v]) => String(r[c]) === String(v)));
  if (op === 'update') {
    const rows = hit();
    rows.forEach((r) => Object.assign(r, row));
    return { data: rows.map((r) => JSON.parse(JSON.stringify(r))), error: null };
  }
  if (op === 'upsert' || op === 'insert') {
    const list = Array.isArray(row) ? row : [row];
    list.forEach((one) => {
      const i = base.findIndex((r) => one.id !== undefined && String(r.id) === String(one.id));
      if (i >= 0) base[i] = JSON.parse(JSON.stringify(one)); else base.push(JSON.parse(JSON.stringify(one)));
    });
    return { data: list.map((r) => JSON.parse(JSON.stringify(r))), error: null };
  }
  if (op === 'delete') {
    const rows = hit();
    DB[table] = base.filter((r) => !rows.includes(r));
    return { data: rows, error: null };
  }
  const out = hit().map((r) => JSON.parse(JSON.stringify(r)));
  return single ? { data: out[0] || null, error: null } : { data: out, error: null };
}

const storedIds = () => (DB.nops_maint_records[0].records || [])
  .map((r) => r.id).sort((x, y) => x - y);

async function boot(browser) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  page.on('dialog', (d) => d.accept().catch(() => {}));
  page.on('pageerror', (e) => console.log('  [page error] ' + e.message));
  await page.exposeFunction('__dbCall', (req) => dbCall(req));

  await page.addInitScript(() => {
    try { localStorage.setItem('mjm_maint_nursery', 'UNN1');
          localStorage.setItem('mjm_maint_month', '2026-12'); } catch (_) {}
    window.Chart = class { constructor() {} update() {} destroy() {} resize() {} };
    function makeQuery(table) {
      const st = { table, eqs: [], single: false, op: 'select', row: null };
      const go = () => Promise.resolve(window.__dbCall({
        table: st.table, op: st.op, eqs: st.eqs, row: st.row, single: st.single }));
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => go().then(a, b);
        if (p === 'eq') return (c, v) => { st.eqs.push([c, v]); return q; };
        if (p === 'is') return (c, v) => { st.eqs.push([c, v]); return q; };
        if (p === 'maybeSingle' || p === 'single') return () => { st.single = true; return go(); };
        if (p === 'range') return () => go();
        if (p === 'upsert' || p === 'insert' || p === 'update') return (r) => { st.op = p; st.row = r; return q; };
        if (p === 'delete') return () => { st.op = 'delete'; return q; };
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

  await page.goto('http://localhost:8777/nursery_ops/nursery_ops_maintenance.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.persistRecords === 'function', { timeout: 20000 });
  await page.waitForTimeout(700);
  return page;
}

/* The sync, driven the way every nursery change and month step drives it.
   GUARDED: a throw here would otherwise be an unhandled rejection that takes
   the whole file down and leaves every check below unasked. */
const sync = (page) => page.evaluate(async () => {
  try {
    if (typeof autoSyncRecords !== 'function') return 'no autoSyncRecords';
    await autoSyncRecords('UNN1', 'Dec 2026');
    return 'ok';
  } catch (e) { return 'threw: ' + ((e && e.message) || e); }
});

const seen = (page) => page.evaluate(() => {
  try {
    return (typeof records === 'undefined' ? [] : records)
      .filter((r) => r.id >= 801 && r.id <= 806).map((r) => r.id).sort((x, y) => x - y);
  } catch (e) { return ['threw']; }
});

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  /* THE FIXTURE IS ASSERTED BEFORE THE PAGE OPENS, because the page runs a
     sync of its own as it boots — reading the rows off the page first would
     be measuring that sync rather than the fixture. */
  console.log('\n1 · THE CONTROL — the five rows are in the database');
  reset();
  check('the stored row holds all six', storedIds(), [801, 802, 803, 804, 805, 806]);

  console.log('\n2 · A SYNC WITH NO SLOT TICKED');
  const page = await boot(browser);
  check('the sync ran', await sync(page), 'ok');
  await page.waitForTimeout(400);

  console.log('\n3 · WHAT MUST GO — a row the schedule generated and nobody typed into');
  const after = await seen(page);
  check('801, the schedule own U8-R row whose tick is gone, is GONE', after.includes(801), false);
  check('805, the same shape on an ordinary plot, is GONE', after.includes(805), false);

  console.log('\n4 · WHAT MUST STAY — a row somebody keyed');
  check('802, the ADOPTED hand row, is still there', after.includes(802), true);
  check('803, the plain hand row with no slot, is still there', after.includes(803), true);
  check('804, another month of the same nursery, is untouched', after.includes(804), true);
  check('806, the ADOPTED row the page built from a record, is still there', after.includes(806), true);
  check('so the page holds exactly the four', after, [802, 803, 804, 806]);

  /* THE CHECK IS THE WHOLE POINT OF KEEPING IT. A row rebuilt from the same
     record would be there too, under a new id and with nothing ticked — which
     is what the office was looking at. */
  const chk = await page.evaluate(() => {
    try { const r = (typeof records === 'undefined' ? [] : records).find(x => x.id === 806);
          return r ? [r.checked || 0, r.qtyFrozen || 0] : 'gone'; }
    catch (e) { return ['threw']; }
  });
  check('and it kept its Check and its frozen figure', chk, [1, 120]);

  console.log('\n5 · AND THAT IS WHAT REACHED THE DATABASE');
  await page.waitForTimeout(600);
  check('the stored row holds the same four', storedIds(), [802, 803, 804, 806]);

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('HARNESS DIED: ' + (e && e.stack || e)); process.exit(1); });
