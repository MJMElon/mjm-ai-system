/* A STALE TAB DOES NOT WIPE A MORNING.

   The office, over U8-R: *"不要自作聪明可以吗 ... 我approve了你干嘛又不
   save"*, and the day before *"不要再把我手动改的东西弄不见！"*.

   `nops_maint_records` is ONE row carrying every work record in the system
   and this page is its ONLY writer — which is what kept this invisible, as
   no other screen could be blamed. It wrote the whole array on every press
   and took no notice of what was in the row, so THE LAST TAB TO SAVE WON,
   with whatever copy it had loaded. Two tabs open, or two people, and one
   of them presses anything: the other's morning is gone, silently.

   SO THE TWO PAGES HAVE TO SHARE ONE ROW, which is the whole reason this
   file keeps its database on the NODE side behind an exposed function
   rather than in `window.__DB`. Two Playwright pages are two JavaScript
   contexts: a per-page stub cannot see the other page's write, so the bug
   cannot happen in front of it and every check would pass.

   SECTION 1 IS THE CONTROL and the rest means nothing without it: an
   ordinary save by one page must still land, or a build that simply
   refused every write would pass every check below.

   Run: NODE_PATH=/opt/node-tools/node_modules \
        node tests/a_stale_tab_does_not_wipe_a_morning.cjs
   with a static server on 8777 serving the repository root.               */
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
function checkTrue(name, got) { check(name, !!got, true); }

/* ── THE ONE DATABASE, on this side, so both pages write to the same row ── */
const ROW = (recs, stamp) => ({ id: 1, records: recs, updated_at: stamp });
let DB, refuse = null;
function reset() {
  DB = {
    nops_maint_records: [ROW([
      { id: 901, _month: 'Dec 2026', plot: 'U8-R', jenis: 'Penyemburan racun kulat dan serangga',
        racun: 'Round 1: Antracol 50gm + Bond 15mL', tarikh: '2026-12-06', qty: 120, carlos: 0, gaia: 0, remark: '' },
      { id: 902, _month: 'Dec 2026', plot: 'U9', jenis: 'Merumput',
        racun: 'Round 1: Merumput dalam polibeg', tarikh: '2026-12-04', qty: 120, carlos: 0, gaia: 0, remark: '' },
    ], '2026-12-31T00:00:00.000Z')],
    nops_maint_field_records: [],
    shared_plots: [
      { nursery_name: 'UNN 1', plot_name: 'U8' },
      { nursery_name: 'UNN 1', plot_name: 'U8-R' },
      { nursery_name: 'UNN 1', plot_name: 'U9' },
    ],
  };
  refuse = null;
}
const WRITES = [];

/* A PostgREST of the shape this page actually speaks: eq filters, update
   returning what it patched, upsert, and a select that answers the row. */
function dbCall(req) {
  const { table, op, eqs, row, single } = req;
  if (refuse && (op === 'update' || op === 'upsert') && table === 'nops_maint_records') {
    return { data: null, error: { message: refuse } };
  }
  const base = DB[table] || (DB[table] = []);
  const hit = () => base.filter((r) => (eqs || []).every(([c, v]) => String(r[c]) === String(v)));
  if (op === 'update') {
    const rows = hit();
    WRITES.push({ table, op, n: rows.length });
    rows.forEach((r) => Object.assign(r, row));
    return { data: rows.map((r) => JSON.parse(JSON.stringify(r))), error: null };
  }
  if (op === 'upsert' || op === 'insert') {
    const list = Array.isArray(row) ? row : [row];
    WRITES.push({ table, op, n: list.length });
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
const stored = () => JSON.parse(JSON.stringify(DB.nops_maint_records[0]));
/* BY ID, NEVER BY POSITION. A merge puts this page's own rows back at the
   end of the stored array, and the order of that list is nothing anybody
   reads — every screen sorts it for itself. */
const checkedOf = () => stored().records.map((r) => [r.id, r.checked || 0])
  .sort((x, y) => x[0] - y[0]);
const idsOf = () => stored().records.map((r) => r.id).sort((x, y) => x - y);
const bump = (t) => { DB.nops_maint_records[0].updated_at = t; };

async function boot(browser) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  page.__asked = [];
  page.on('dialog', (d) => { page.__asked.push(d.message()); d.accept().catch(() => {}); });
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

/* Change one row and save it the way every press on this page does.
   GUARDED: a build that throws inside persistRecords would otherwise be an
   unhandled rejection that takes the whole file down. */
const checkRow = (page, id) => page.evaluate((rid) => {
  try {
    const r = (typeof records === 'undefined' ? [] : records).find((x) => String(x.id) === String(rid));
    if (!r) return 'no such row';
    r.checked = 1; r.qtyFrozen = 120;
    persistRecords();
    return 'ok';
  } catch (e) { return 'threw: ' + ((e && e.message) || e); }
}, id);

const rowsSeen = (page) => page.evaluate(() =>
  (typeof records === 'undefined' ? [] : records)
    .filter((r) => r.id === 901 || r.id === 902)
    .map((r) => [r.id, r.checked || 0]).sort((x, y) => x[0] - y[0]));

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  /* ── 1 · THE CONTROL ─────────────────────────────────────────────────── */
  console.log('\n1 · ONE PAGE SAVES, AND THE SAVE LANDS');
  reset();
  let a = await boot(browser);
  check('the page starts from the stored rows', await rowsSeen(a), [[901, 0], [902, 0]]);
  check('a change is taken', await checkRow(a, 901), 'ok');
  await a.waitForTimeout(1400);
  check('…and it is in the database', checkedOf(), [[901, 1], [902, 0]]);
  check('…and nothing was alerted', a.__asked, []);
  await a.close();

  /* ── 2 · THE OFFICE'S OWN SHAPE ──────────────────────────────────────── */
  console.log('\n2 · A TAB LOADED EARLIER SAVES LAST, AND THE FIRST ONE KEEPS ITS WORK');
  reset();
  const A = await boot(browser);
  const B = await boot(browser);          // both loaded at the same stamp
  check('both pages opened on the same rows', await rowsSeen(B), [[901, 0], [902, 0]]);

  check('A checks the U8-R row', await checkRow(A, 901), 'ok');
  await A.waitForTimeout(1400);
  check('…and A\'s check is stored', checkedOf(), [[901, 1], [902, 0]]);

  /* B has been sitting on the copy it loaded. It touches a DIFFERENT row —
     which is the commonest shape of this: two people, two plots. */
  check('B, which is stale, checks the U9 row', await checkRow(B, 902), 'ok');
  await B.waitForTimeout(1800);

  check('BOTH are in the database — A\'s row was not wiped', checkedOf(), [[901, 1], [902, 1]]);
  check('…and B was not told anything was wrong', B.__asked, []);
  check('…and B\'s own screen now carries A\'s row as well', await rowsSeen(B), [[901, 1], [902, 1]]);

  /* And the other direction: B saves again, A saves again. Neither loses. */
  check('A changes its row once more', await checkRow(A, 901), 'ok');
  await A.waitForTimeout(1400);
  check('…and the U9 row B saved is still there', checkedOf(), [[901, 1], [902, 1]]);
  await A.close(); await B.close();

  /* ── 3 · A WRITE THAT DOES NOT LAND IS SAID ──────────────────────────── */
  console.log('\n3 · A REFUSED SAVE IS SAID OUT LOUD, NOT A CONSOLE WARNING');
  reset();
  const c = await boot(browser);
  refuse = 'permission denied for table nops_maint_records';
  check('the press is taken', await checkRow(c, 901), 'ok');
  await c.waitForTimeout(1600);
  checkTrue('the office is told the page could not save',
            c.__asked.some((m) => /could not save/i.test(m)));
  checkTrue('…and told that what is on screen is not stored',
            c.__asked.some((m) => /NOT stored/i.test(m)));
  check('…and the database really did not take it', checkedOf(), [[901, 0], [902, 0]]);
  await c.close();

  /* ── 4 · THE OFFICE'S U8-R, WHICH IS THE OTHER HALF OF IT ───────────── */
  console.log('\n4 · A ROW THIS PAGE NEVER SAW IS NOT A ROW SOMEBODY DELETED');
  reset();
  const d = await boot(browser);
  /* Another tab builds a row for a verified record and the office Checks
     it, while d has been sitting on the copy it loaded. */
  DB.nops_maint_records[0].records.push({
    id: 903, _month: 'Dec 2026', plot: 'U8-R', jenis: 'Membaja',
    racun: 'Round 1: Compound 55 20gm', tarikh: '2026-12-06', qty: null,
    carlos: 0, gaia: 0, remark: '', _fromFieldRow: 1, _fieldIds: [3895],
    checked: 1, checkedBy: 'Esther Wong Sze Qi', qtyFrozen: 120 });
  bump('2026-12-31T09:00:00.000Z');

  check('d presses something of its own', await checkRow(d, 901), 'ok');
  await d.waitForTimeout(1800);
  check('the row d never saw is still there', idsOf(), [901, 902, 903]);
  check('…and it still carries its Check', checkedOf(), [[901, 1], [902, 0], [903, 1]]);

  /* And now the rebuild: d, which never saw 903, builds a row of its own
     for the very same verified record. The stored row has the Check on it. */
  bump('2026-12-31T09:30:00.000Z');
  await d.evaluate(() => {
    records.push({ id: 904, _month: 'Dec 2026', plot: 'U8-R', jenis: 'Membaja',
      racun: 'Round 1: Compound 55 20gm', tarikh: '2026-12-06', qty: null,
      carlos: 0, gaia: 0, remark: '', _fromFieldRow: 1, _fieldIds: [3895] });
    persistRecords();
  });
  await d.waitForTimeout(1800);
  check('the rebuild does not stand beside the stored row', idsOf(), [901, 902, 903]);
  check('…and the Check on it did not move', checkedOf(), [[901, 1], [902, 0], [903, 1]]);
  await d.close();

  /* ── 5 · THE CONTROL: a delete somebody pressed still deletes ────────── */
  console.log('\n5 · AND A ROW SOMEBODY DELETED STAYS DELETED THROUGH A MERGE');
  reset();
  const e = await boot(browser);
  bump('2026-12-31T09:00:00.000Z');          // somebody else saved first
  await e.evaluate(() => { try { deleteRec(902); } catch (_) {} });
  await e.waitForTimeout(1800);
  check('the row the office deleted is gone', idsOf(), [901]);
  await e.close();

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
