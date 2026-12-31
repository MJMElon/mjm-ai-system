/* A ROW THAT IS SAVED MUST NOT BE A ROW THAT CANNOT BE SEEN.

   The office, three times over, about the same row: *"我明明记得我有手动add
   record for U8-R, round 1 antracol 6/12 为什么不见了"*, then *"又来了"*,
   then *"我刚刚加回去了 也approve了 / 现在又这样 不见了"*.

   It was never deleted. The Plot box on the add form is FREE TEXT, so what
   was typed was stored as typed — and `renderRecords` filters on
       nurseryPlots.includes(r.plot)
   which is an EXACT, case-sensitive match. So `u8-r` was stored perfectly
   well against everybody else's `U8-R` and then appeared on NO screen: not
   on the list, not in the counts, and `applyFieldRecords` drops every phone
   record that would have paired with it. Read off the live database before
   anything was changed: ONE element in 2669 was not upper case, and it was
   that row.

   The rule it was missing is this file's own, two thousand lines up: when
   `applyFieldRecords` makes a row for an unpaired verified record it matches
   the plot through `plotKey` and stores the LIST's spelling, and builds no
   row at all where that answers nothing. `saveRec` was the one writer of a
   plot that did not obey it.

   SECTION 1 IS THE CONTROL and the rest means nothing without it: a plot
   typed the way the list spells it must still save and must still show, or
   a build that simply refused everything would pass every check below.

   Run: NODE_PATH=/opt/pw-browsers/../node-tools/node_modules \
        node tests/a_row_spells_its_plot_like_the_list.cjs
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

async function boot(browser) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
  page.__asked = [];
  page.on('dialog', (d) => { page.__asked.push(d.message()); d.accept().catch(() => {}); });
  page.on('pageerror', (e) => console.log('  [page error] ' + e.message));

  await page.addInitScript(() => {
    try { localStorage.setItem('mjm_maint_nursery', 'BNN');
          localStorage.removeItem('mjm_maint_month'); } catch (_) {}
    window.__DB = { nops_maint_records: [{ id: 1, records: [] }] };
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

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  /* ── 1. THE CONTROL ────────────────────────────────────────────────────
     A plot typed exactly as the list spells it must save and must show.
     Without this every check below passes just as green on a build that
     refuses everything, or one that draws nothing at all. */
  console.log('\nThe control — the list’s own spelling still saves and still shows');
  let LISTED = null;
  {
    const page = await boot(browser);
    LISTED = await page.evaluate(() => (NURSERY_PLOTS[getNursery()] || [])[0] || null);
    checkTrue('the nursery has a plot list to match against', !!LISTED);

    page.__asked.length = 0;
    const r = await addRow(page, { plot: LISTED, tarikh: '2026-12-06' });
    check('the save runs', r, 'ok');
    check('…and stores the row under that plot', await plotsStored(page), [LISTED]);
    check('…saying nothing', page.__asked, []);
    await page.waitForTimeout(150);
    checkTrue('…and the list draws its group', (await groupsOnScreen(page)).includes(LISTED));
    await page.close();
  }

  /* ── 2. THE OFFICE’S OWN ROW ───────────────────────────────────────────
     Typed in another case it is the SAME plot, so it is stored under the
     list’s spelling and lands in that plot’s own group. On the previous
     build it is stored as typed and the group is not drawn at all. */
  console.log('\nTyped in another case — stored as the list spells it');
  {
    const page = await boot(browser);
    const lower = LISTED.toLowerCase();
    page.__asked.length = 0;
    const r = await addRow(page, { plot: lower, tarikh: '2026-12-06' });
    check('the save runs', r, 'ok');
    check(`typing "${lower}" stores "${LISTED}"`, await plotsStored(page), [LISTED]);
    check('…and refuses nothing — it is the same plot', page.__asked, []);
    await page.waitForTimeout(150);
    const gps = await groupsOnScreen(page);
    checkTrue('IT IS ON THE LIST — the plot draws its group', gps.includes(LISTED));
    checkFalse('…and there is no second group in the other case', gps.includes(lower));
    await page.close();
  }

  /* Spacing is the same question asked another way. */
  console.log('\n…and so is a stray space');
  {
    const page = await boot(browser);
    page.__asked.length = 0;
    await addRow(page, { plot: '  ' + LISTED.toLowerCase() + ' ', tarikh: '2026-12-06' });
    check('a plot typed with spaces round it stores clean',
          await plotsStored(page), [LISTED]);
    check('…and is not refused', page.__asked, []);
    await page.close();
  }

  /* ── 3. A PLOT ON NO LIST ──────────────────────────────────────────────
     Stored, it is exactly what the office met: saved and invisible. So it
     is refused, and the message names the plot and the one door a plot is
     added by. */
  console.log('\nA plot the nursery has no row for — refused, never stored');
  {
    const page = await boot(browser);
    page.__asked.length = 0;
    const r = await addRow(page, { plot: 'zz9', tarikh: '2026-12-06' });
    check('the save runs', r, 'ok');
    check('NOTHING IS STORED', await plotsStored(page), []);
    checkTrue('…it says so', page.__asked.length > 0);
    checkTrue('…naming the plot that was typed',
              /zz9/i.test(page.__asked.join(' ')));
    checkTrue('…saying why: a row nobody could see',
              /no screen/i.test(page.__asked.join(' ')));
    checkTrue('…and naming the one door a plot is added by',
              /Add Plot/i.test(page.__asked.join(' ')));
    await page.close();
  }

  /* ── 4. IT FAILS OPEN ──────────────────────────────────────────────────
     An empty plot list is the list not having been read, never a plot that
     is not on it. A check that cannot run must not take the screen away. */
  console.log('\nThe plot list could not be read — nothing is refused');
  {
    const page = await boot(browser);
    await page.evaluate(() => { (NURSERY_PLOTS[getNursery()] || []).length = 0; });
    page.__asked.length = 0;
    const r = await addRow(page, { plot: 'u8-r', tarikh: '2026-12-06' });
    check('the save runs', r, 'ok');
    check('…and stores what was typed, untouched', await plotsStored(page), ['u8-r']);
    check('…refusing nothing', page.__asked, []);
    await page.close();
  }

  /* ── 5. THE ROUND IS NUMBERED AGAINST THE REAL PLOT ────────────────────
     `nextRoundFor` scans the other rows of this plot. Asked in the wrong
     case it matches none of them and answers Round 1 over a plot that is
     already on its second — which is why the normalising is done BEFORE
     the round is worked out and not after. */
  console.log('\nThe round counts the rows this plot already has');
  {
    const page = await boot(browser);
    await addRow(page, { plot: LISTED, tarikh: '2026-12-06' });
    await page.waitForTimeout(100);
    await addRow(page, { plot: LISTED.toLowerCase(), racun: 'Cyper 60mL + Bond 15mL',
                         tarikh: '2026-12-06' });
    await page.waitForTimeout(100);
    const rounds = await page.evaluate(() =>
      records.filter((r) => r._byHand).map((r) => r.racun));
    check('the second row is Round 2, not Round 1 again',
          rounds.map((s) => (String(s).match(/^Round\s+(\d+)/) || [])[1]), ['1', '2']);
    check('…on one plot and not two', [...new Set(await plotsStored(page))], [LISTED]);
    await page.close();
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
