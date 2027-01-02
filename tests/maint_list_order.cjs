/* A plot's jobs read in the order the office works through them.

   The Work Maintenance List is BUILT in the order the schedule generates it —
   every P & D round, then every manuring round, then weeding, then interrow —
   so it came out grouped by work type by accident. Anything added after that
   first build landed at the bottom: a row keyed by hand, a round ticked later,
   a plot whose rows were adopted on a later pass. The screenshot shows it —
   five P & D, manuring, weeding, interrow, and then ANOTHER manuring and
   interrow stranded at the end.

   Each plot's rows are now sorted for the screen: work type in PAYROLL_TYPES'
   order (P & D, Manuring, Weeding, Interrow), and inside each work type the
   days in the order they happened.

   Run: NODE_PATH=/opt/node22/lib/node_modules node tests/maint_list_order.cjs
   with a static server on 8777 serving the repository root.               */
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

const PD = 'Penyemburan racun kulat dan serangga';
const MN = 'Membaja';
const WD = 'Merumput';
const IR = 'Meracun rumput secara selingan';

let nextId = 500;
const row = (jenis, tarikh, racun, plot) => ({
  id: nextId++, tarikh, jenis, racun, plot: plot || 'B1',
  batch: '', qty: null, carlos: 0, gaia: 0, remark: ''
});

/* Deliberately jumbled, and shaped like the screenshot: the two strays at the
   end are a manuring and an interrow that arrived after the first build. */
const SEED = [
  row(PD, '2026-09-13', 'Round 2: Manzate 50gm + Bond 15mL'),
  row(IR, '2026-09-05', 'Round 1: Monex 200mL + Activator 15mL'),
  row(PD, '2026-09-04', 'Round 1: Antracol 50gm + Bond 15mL'),
  row(WD, '2026-09-19', 'Round 3: Merumput dalam polibeg'),
  row(MN, '2026-09-06', 'Round 1: Organic Matter 180gm'),
  row(PD, '2026-09-26', 'Round 4: Daconil 50gm + Bond 15mL'),
  row(WD, '2026-09-06', 'Round 1: Merumput dalam polibeg'),
  row(PD, '2026-09-04', 'Round 1: Becker 20mL + Bond 15mL'),
  row(IR, '2026-09-17', 'Round 3: Monex 200mL + Activator 15mL'),
  row(PD, '2026-09-18', 'Round 3: Thiram 50gm + Bond 15mL'),
  // The two that used to be stranded at the bottom.
  row(MN, '2026-09-02', 'Round 1: Compound 55 20gm'),
  row(IR, '2026-09-24', 'Round 3: Monex 200mL + Activator 15mL'),
  // Planned, no date keyed yet — it has not happened, so it goes last in P & D.
  row(PD, '-', 'Round 5: Not done yet'),
  // Another plot, to prove the sort is per plot and not across the table.
  row(IR, '2026-09-01', 'Round 1: Monex 200mL + Activator 15mL', 'B2'),
  row(PD, '2026-09-30', 'Round 4: Daconil 50gm + Bond 15mL', 'B2'),
  /* The transfer plots. These join the nursery's list by being added to it,
     so they used to land at the END of it and draw after B14 — B3-R is a
     plot that came off B3 and belongs beside it. B10 is here too: its number
     has to sort as a number, or it goes between B1 and B2. */
  row(MN, '2026-09-07', 'Round 1: Organic Matter 180gm', 'B3-R'),
  row(MN, '2026-09-07', 'Round 1: Yaramila 30gm', 'B4-R'),
  row(WD, '2026-09-08', 'Round 1: Merumput dalam polibeg', 'B10'),
  row(WD, '2026-09-08', 'Round 1: Merumput dalam polibeg', 'B3')
];

async function boot(browser) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
  page.on('dialog', (d) => d.accept().catch(() => {}));
  page.on('pageerror', (e) => console.log('  [page error] ' + e.message));

  await page.addInitScript((seed) => {
    try { localStorage.setItem('mjm_maint_nursery', 'BNN');
          localStorage.setItem('mjm_maint_month', 'Sep 2026'); } catch (_) {}
    window.__DB = {
      nops_maint_records: [{ id: 1, records: seed }],
      /* The transfer plots are BNN's, which is the only thing that puts them
         on its list — see _mergePlotsWithRows. */
      shared_plots: ['B1', 'B2', 'B3', 'B3-R', 'B4-R', 'B10']
        .map((p) => ({ nursery_name: 'BNN', plot_name: p })),
      operation_nurseries: [{ name: 'BNN' }]
    };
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
          window.__WRITES.push({ table, row: JSON.parse(JSON.stringify(st.row)) });
          const b = base();
          const i = b.findIndex((r) => String(r.id) === String(st.row.id));
          if (i >= 0) b[i] = st.row; else b.push(st.row);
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
  }, SEED);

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
  await page.waitForFunction(() => typeof window.renderRecords === 'function',
                             { timeout: 20000 });
  await page.click('.pn-tab[onclick*="\'record\'"]');
  await page.waitForSelector('#recview-list', { state: 'visible', timeout: 10000 });
  /* THE LIST OPENS ON PENDING NOW -- the office asked the Records list split
     into Pending and Approved -- and every row of this fixture is approved,
     so the default tab reads "nothing is waiting". The ORDER is what this
     file is about, and it is the same rule on either tab, so it switches to
     the tab the rows are on rather than asserting against an empty one. */
  await page.evaluate(() => { if (typeof switchRecSection === 'function') switchRecSection('all'); });
  await page.waitForTimeout(250);
  return page;
}

/* The table as it reads on the screen: the plot headers, and every work row as
   "<job> <date>" straight out of its own cells. Read off the page and not off
   `records`, because two rows of one job can carry the very same chemical on
   different days — which is exactly the pair the screenshot ends with. */
const table = (page) => page.evaluate(() =>
  [...document.querySelectorAll('#rec-body tr')].map((tr) => {
    const txt = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
    /* THE PLOT, not the whole group line. It read "📍 PLOT B1 13 TASKS ·
       0 DONE" and reads "PLOT B1 TASK : 13/13" now, and this file is about
       the ORDER: a check pinned to the spelling of a line fails on a change
       it was never about, which this codebase has a heading on. */
    if (tr.children.length <= 3) {
      const up = txt(tr).toUpperCase();
      const m = up.match(/PLOT\s+([A-Z0-9-]+)/);
      return m ? 'PLOT ' + m[1] : up;
    }
    return txt(tr.children[1].querySelector('.rc-work-t') || tr.children[1]) + ' ' + txt(tr.children[0]);
  }));

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  console.log('\nOne plot, four jobs, jumbled on the way in');
  {
    const page = await boot(browser);
    check('the whole table reads in order', await table(page), [
      'PLOT B1',
      'P & D Spraying 04 Sep 2026',
      'P & D Spraying 04 Sep 2026',
      'P & D Spraying 13 Sep 2026',
      'P & D Spraying 18 Sep 2026',
      'P & D Spraying 26 Sep 2026',
      'P & D Spraying -',
      'Manuring 02 Sep 2026',
      'Manuring 06 Sep 2026',
      'Weeding 06 Sep 2026',
      'Weeding 19 Sep 2026',
      'Interrow Spraying 05 Sep 2026',
      'Interrow Spraying 17 Sep 2026',
      'Interrow Spraying 24 Sep 2026',
      'PLOT B2',
      'P & D Spraying 30 Sep 2026',
      'Interrow Spraying 01 Sep 2026',
      // B3-R behind B3, B4-R where B4 would be, and B10 after both — not
      // between B1 and B2, and not stranded at the end of the table.
      'PLOT B3',
      'Weeding 08 Sep 2026',
      'PLOT B3-R',
      'Manuring 07 Sep 2026',
      'PLOT B4-R',
      'Manuring 07 Sep 2026',
      'PLOT B10',
      'Weeding 08 Sep 2026'
    ]);

    /* The list every other screen is built from — the four schedule editors,
       the Worker Record, the PDF — carries the same order, so a transfer plot
       is beside its parent there too and not appended after B14.

       IT IS THE WHOLE LIST, AND IT IS SIX PLOTS RATHER THAN FOURTEEN. This
       fixture keys exactly six into `shared_plots`, and Seedling Stock is
       the answer now where the office has keyed one — the four ranges are
       the fallback for a nursery nobody has been asked about, not a floor
       under the answer. So B4, B5 and B6, which this fixture never keyed,
       are deliberately absent, and the plot filter below expects the same
       six: the two screens agreeing is the point. What this check is about
       is the ORDER — B3-R behind B3, B4-R where B4 would be, B10 sorted as
       a number and not between B1 and B2 — and all three are still in it. */
    check('the nursery\'s own plot list is in order too', await page.evaluate(() =>
      NURSERY_PLOTS.BNN.slice()),
      ['B1', 'B2', 'B3', 'B3-R', 'B4-R', 'B10']);

    /* Two rows on 04 Sep: Round 1 Becker and Round 1 Antracol. Same job, same
       day, same round — they keep a settled order rather than swapping about
       between renders. */
    const twice = async () => {
      await page.evaluate(() => renderRecords());
      return (await table(page)).join('|');
    };
    const once = await twice();
    check('the order is stable across a redraw', await twice(), once);

    /* The sort is for the SCREEN. The saved list is not reordered — it is
       written back on every change, and rewriting it to match a view would be
       this page editing the data to suit itself. */
    check('the saved list is left in its own order', await page.evaluate(() =>
      records.filter((r) => r.plot === 'B1').map((r) => r.tarikh).slice(0, 4)),
      ['2026-09-13', '2026-09-05', '2026-09-04', '2026-09-19']);
    await page.close();
  }

  console.log('\nFiltering does not disturb it');
  {
    const page = await boot(browser);
    await page.evaluate(() => {
      const el = document.getElementById('rf-filter-jenis');
      el.value = 'Meracun rumput secara selingan';
      el.dispatchEvent(new Event('change', { bubbles: true }));
      renderRecords();
    });
    await page.waitForTimeout(150);
    check('one job, its days in order', await table(page), [
      'PLOT B1',
      'Interrow Spraying 05 Sep 2026',
      'Interrow Spraying 17 Sep 2026',
      'Interrow Spraying 24 Sep 2026',
      'PLOT B2',
      'Interrow Spraying 01 Sep 2026'
    ]);
    check('the plot filter offers them in order too', await page.evaluate(() =>
      [...document.querySelectorAll('#rf-filter-plot option')]
        .map((o) => o.value).filter(Boolean)),
      ['B1', 'B2', 'B3', 'B3-R', 'B4-R', 'B10']);
    await page.close();
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed\n`);
  process.exit(fail ? 1 : 0);
})();
