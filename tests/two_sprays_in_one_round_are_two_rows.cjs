/* TWO SPRAYS IN ONE ROUND ARE TWO ROWS, and the second one kept vanishing.

   The office, three times about the same row: *"我明明记得我有手动add record
   for U8-R, round 1 antracol 6/12 为什么不见了"*, then *"又来了"*, then
   *"我刚刚加回去了 也approve了 / 现在又这样 不见了"*.

   WHAT WAS WRONG IS THE PAIRING KEY, not the saving. The field index is
   (job, plot, ROUND), and P & D runs TWO sprays in one round — Cyper is the
   P and Antracol the D, which is the office's own rule. Both records
   therefore sit under one key, the first row to reach it took the WHOLE
   group and consumed the key, and the loop that BUILDS a row for a record
   nobody has paired never saw the second one. Read off the live database:
   U8-R 6 Dec carried `_fieldIds [3894, 3895]` on the Cyper row and the
   Antracol row had none — so it showed no date, no walk, no crew, and
   whatever put it there, nothing would ever rebuild it.

   The narrowing already existed (`_chemMatched`) and was asked only on a
   CHECKED row; the WALKS were already narrowed (`_rowWalks`). What changed
   is that the ids are narrowed too, the key is consumed only when the whole
   group went, and the leftovers reach the unpaired loop — which gives the
   second spray a row of its own, rebuilt on every load.

   SECTION 1 IS THE CONTROL and the rest means nothing without it: a round
   with ONE chemical must still take every record onto ONE row, or a build
   that simply split everything would pass every check below.

   Run: NODE_PATH=/opt/node-tools/node_modules \
        node tests/two_sprays_in_one_round_are_two_rows.cjs
   with a static server on 8777 serving the repository root.               */
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
function checkTrue(name, got) { check(name, !!got, true); }
function checkFalse(name, got) { check(name, !!got, false); }

async function boot(browser, field) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
  page.__asked = [];
  page.on('dialog', (d) => { page.__asked.push(d.message()); d.accept().catch(() => {}); });
  page.on('pageerror', (e) => console.log('  [page error] ' + e.message));

  await page.addInitScript((f) => { window.__FIELD = f; window.__NUR = 'UNN1';
    try { localStorage.setItem('mjm_maint_nursery', (window.__NUR || 'BNN'));
          localStorage.removeItem('mjm_maint_month'); } catch (_) {}
    window.__DB = { nops_maint_records: [{ id: 1, records: [] }],
                    nops_maint_field_records: (window.__FIELD || []),
                    /* Seedling Stock's own list, which is what puts U8-R on
                       UNN 1 at all — the hardcoded fallback ranges have no
                       -R plot in them, so without this the page is right to
                       build nothing and the suite would be testing nothing. */
                    shared_plots: [
                      { nursery_name: 'UNN 1', plot_name: 'U8' },
                      { nursery_name: 'UNN 1', plot_name: 'U8-R' },
                      { nursery_name: 'UNN 1', plot_name: 'U9' },
                    ] };
    window.__WRITES = [];
    window.Chart = class { constructor() {} update() {} destroy() {} resize() {} };
    function makeQuery(table) {
      const st = { eqs: [], single: false, op: 'select', row: null };
      const base = () => (window.__DB[table] || (window.__DB[table] = []));
      const rows = () => {
        let out = base().slice();
        st.eqs.forEach(([c, v]) => { out = out.filter((r) => String(r[c]) === String(v)); });
        return out;
      };
      const run = () => {
        if (st.op === 'upsert' || st.op === 'insert') {
          const list = Array.isArray(st.row) ? st.row : [st.row];
          list.forEach((one) => {
            window.__WRITES.push({ table, row: JSON.parse(JSON.stringify(one)) });
            const b = base();
            const i = b.findIndex((r) => one.id !== undefined && String(r.id) === String(one.id));
            if (i >= 0) b[i] = one; else b.push(one);
          });
          return { data: null, error: null };
        }
        const out = rows();
        return st.single ? { data: out[0] || null, error: null } : { data: out, error: null };
      };
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => Promise.resolve(run()).then(a, b);
        if (p === 'eq') return (c, v) => { st.eqs.push([c, v]); return q; };
        if (p === 'maybeSingle' || p === 'single') return () => { st.single = true; return Promise.resolve(run()); };
        if (p === 'range') return () => Promise.resolve(run());
        if (p === 'upsert' || p === 'insert') return (r) => { st.op = p; st.row = r; return q; };
        if (p === 'update' || p === 'delete') return () => q;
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
  }, field || []);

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

  await page.goto('http://localhost:8777/nursery_ops/nursery_ops_maintenance.html',
                  { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.saveRec === 'function'
                                && typeof window.openRecModal === 'function',
                             { timeout: 20000 });
  await page.click('.pn-tab[onclick*="\'record\'"]');
  await page.waitForSelector('#recview-list', { state: 'visible', timeout: 10000 });
  await page.waitForTimeout(250);
  return page;
}

/* Add a row the way the office does: open the blank form, type, Save.
   GUARDED, because a build that throws inside saveRec would otherwise be an
   unhandled rejection that takes the whole file down and leaves every
   section under it unasked. */
const addRow = (page, vals) => page.evaluate((v) => {
  try {
    openRecModal();
    const set = (id, val) => { const el = document.getElementById(id);
      if (!el) return; el.value = val; el.dispatchEvent(new Event('change', { bubbles: true })); };
    set('rf-jenis', v.jenis || 'Penyemburan racun kulat dan serangga');
    set('rf-racun', v.racun === undefined ? 'Antracol 50gm + Bond 15mL' : v.racun);
    set('rf-plot',  v.plot);
    set('rf-tarikh', v.tarikh || '');
    saveRec();
    return 'ok';
  } catch (e) { return 'threw: ' + ((e && e.message) || e); }
}, vals);

/* THE PLOTS OF THE ROWS THE OFFICE ADDED, and only those. The page boots
   with ten rows its own schedule generated, so an absolute list would be
   asserting the fixture rather than the save. `saveRec` is the only thing
   that marks a row `_byHand`, which is exactly "somebody typed this". */
const plotsStored = (page) => page.evaluate(() =>
  (typeof records === 'undefined' ? [] : records).filter((r) => r._byHand).map((r) => r.plot));

/* Which plot GROUPS the list is drawing — read on ALL, which holds both
   halves, so the check does not also depend on which tab a row lands in. */
const groupsOnScreen = async (page) => {
  await page.evaluate(() => { try {
    switchRecSection('all', document.getElementById('recsec-btn-all'));
  } catch (_) {} });
  await page.waitForTimeout(180);
  return page.evaluate(() =>
    [...document.querySelectorAll('#rec-body tr')]
      .map((tr) => (tr.textContent || '').replace(/\s+/g, ' ').trim())
      .filter((s) => /^Plot\s+\S+\s+Task/i.test(s))
      .map((s) => s.replace(/^Plot\s+(\S+).*$/i, '$1')));
};


/* Every row of this month on this plot, with what it is paired to. */
const rowsOn = (page, plot) => page.evaluate((p) => {
  const key = (v) => String(v || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  return (typeof records === 'undefined' ? [] : records)
    .filter((r) => key(r.plot) === key(p))
    .map((r) => ({
      racun: r.racun || '',
      ids: (r._fieldIds || []).map(Number).sort((a, b) => a - b),
      tracks: (r._fieldTracks || []).map((t) => Number(t.id)).sort((a, b) => a - b),
      tarikh: r.tarikh || '',
    }))
    .sort((a, b) => (a.racun < b.racun ? -1 : a.racun > b.racun ? 1 : 0));
}, plot);

const F = (id, plot, chem, jenis, dist) => ({
  id, plot_name: plot, nursery_name: 'UNN 1', work_date: '2026-12-06',
  work_type: jenis === 'Membaja' ? 'manuring' : 'pd',
  jenis, chemical: chem, week_no: 1, qty: 120, batch_name: '246',
  worked_by: 'Muhamad Fauzan', reported_by: 'Muhamad Fauzan',
  verified_at: '2026-12-08T00:00:00Z', verified_by: 'Akbar', rejected_at: null,
  gps_points: dist ? 9 : null, gps_distance_m: dist || null,
});

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  /* ── 1. THE CONTROL ────────────────────────────────────────────────────
     A round with ONE chemical still takes every record onto ONE row. This
     is what a build that split everything by chemical would fail, and
     without it every check below is meaningless. */
  console.log('\nThe control — one chemical in a round is still ONE row');
  {
    const page = await boot(browser, [
      F(4007, 'U8-R', 'Compound 55 20gm', 'Membaja', '18'),
      F(4008, 'U8-R', 'Compound 55 20gm', 'Membaja', '22'),
    ]);
    await page.waitForTimeout(900);
    const rows = (await rowsOn(page, 'U8-R')).filter((r) => /Compound/.test(r.racun));
    check('two records of one chemical make ONE row', rows.length, 1);
    check('and that row carries both of them', rows[0] && rows[0].ids, [4007, 4008]);
    await page.close();
  }

  /* ── 2. THE OFFICE’S OWN CASE ──────────────────────────────────────────
     U8-R, 6 Dec, Round 1: a Cyper record and an Antracol record. Both are
     verified, the office has no row for either, so the page must build TWO
     rows and give each its own record. */
  console.log('\nThe office’s own U8-R — Cyper and Antracol in Round 1');
  {
    const page = await boot(browser, [
      F(3894, 'U8-R', 'Cyper 60mL + Bond 15mL', 'Penyemburan racun kulat dan serangga', '663'),
      F(3895, 'U8-R', 'Antracol 50gm + Bond 15mL', 'Penyemburan racun kulat dan serangga', '452'),
    ]);
    await page.waitForTimeout(900);
    const rows = (await rowsOn(page, 'U8-R')).filter((r) => /Cyper|Antracol/.test(r.racun));
    check('both sprays get a row of their own', rows.length, 2);
    check('the Antracol row is drawn at all',
      rows.some((r) => /Antracol/.test(r.racun)), true);
    const ant = rows.find((r) => /Antracol/.test(r.racun)) || {};
    const cyp = rows.find((r) => /Cyper/.test(r.racun)) || {};
    check('Antracol carries its own record and not Cyper’s', ant.ids, [3895]);
    check('Cyper carries its own record and not Antracol’s', cyp.ids, [3894]);
    check('each row shows its own walk', [ant.tracks, cyp.tracks], [[3895], [3894]]);
    check('and each takes the worker’s own day', [ant.tarikh, cyp.tarikh],
      ['2026-12-06', '2026-12-06']);
    await page.close();
  }

  /* ── 3. A ROW THE OFFICE ALREADY HAS ───────────────────────────────────
     The office keyed the Cyper row themselves. It must take the Cyper
     record and NOT the Antracol one, and the Antracol record must still
     get a row of its own rather than being swallowed. */
  console.log('\nThe office keyed one of the two');
  {
    const page = await boot(browser, [
      F(3894, 'U8-R', 'Cyper 60mL + Bond 15mL', 'Penyemburan racun kulat dan serangga', '663'),
      F(3895, 'U8-R', 'Antracol 50gm + Bond 15mL', 'Penyemburan racun kulat dan serangga', '452'),
    ]);
    await page.waitForTimeout(900);
    await addRow(page, { plot: 'U8-R', racun: 'Round 1: Cyper 60mL + Bond 15mL' });
    await page.waitForTimeout(600);
    const rows = (await rowsOn(page, 'U8-R')).filter((r) => /Cyper|Antracol/.test(r.racun));
    /* NO RECORD IS ON TWO ROWS. That is the one that costs money — a record
       counted twice is a plot's capacity split among the wrong people — and
       it is the right question here rather than a row count, because this
       fixture verifies the records BEFORE the office keys their row, so the
       page has already built one of its own. */
    const all = rows.flatMap((r) => r.ids);
    check('no record is on two rows', all.length, new Set(all).size);
    const ant = rows.filter((r) => /Antracol/.test(r.racun)).flatMap((r) => r.ids);
    const cyp = rows.filter((r) => /Cyper/.test(r.racun)).flatMap((r) => r.ids);
    check('the Cyper record is on a Cyper row and only there', cyp, [3894]);
    check('and the Antracol record still has a row of its own', ant, [3895]);
    await page.close();
  }

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
