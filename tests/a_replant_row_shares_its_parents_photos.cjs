/* THE PHOTOS ARE SHARED BETWEEN A REPLANT ROW AND ITS PARENT.

   The office, over their own 13 Dec on Work Records: *"U2-R 13/12 没有图没有
   地图, U2同样日期同样工作 没地图有图 所以U2-R也要共用图片"*, off the
   sentence behind it — *"除了地图以外 图片也是要[共享]"*.

   `_shareReplantWalks` has done this for the WALK since Dec 2026: where the
   -R plot and the main plot have the same job, round, day and chemical, a
   walk on EITHER side is shown on BOTH. The photo column never learned it —
   `_proofRecordIds` matched records on the row's OWN plot and nothing else —
   so U2 showed its pictures and U2-R, the same morning, read **No photo**.

   A -R plot is walked WITH its parent (the office's own *N5-R PxD do together
   with N5*), so one set of pictures is the honest answer for both rows.

   SECTION 1 IS THE CONTROL and the rest means nothing without it: the parent
   must still show its own photos, and a row that has its own must still show
   ONLY its own — or a build that handed every row every picture in the month
   would pass every check below.

   AND SECTION 4 IS THE OTHER HALF: a twin photographed on another day, or on
   another chemical of the same morning, shares NOTHING. A picture of the
   wrong morning against somebody's work is worse than an empty cell.

   Run: NODE_PATH=/opt/node-tools/node_modules \
        node tests/a_replant_row_shares_its_parents_photos.cjs
   with a static server on 8777 serving the repository root.               */
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

const PD = 'Penyemburan racun kulat dan serangga';
const ANT = 'Round 2: Antracol 50gm + Bond 15mL';
const CYP = 'Round 2: Cyper 60mL + Bond 15mL';

const row = (id, plot, tarikh, jenis, racun) => ({
  id, _month: 'Dec 2026', plot, tarikh, jenis, racun,
  batch: '', qty: 250, carlos: 0, gaia: 0, remark: '',
});

/* THE OFFICE'S OWN 13 DEC, plus the three shapes that must NOT share. */
const ROWS = () => ([
  row(901, 'U2',   '2026-12-13', PD, ANT),   // has photos
  row(902, 'U2-R', '2026-12-13', PD, ANT),   // none — must take 901's
  row(903, 'U9',   '2026-12-13', PD, ANT),   // CONTROL: no -R twin at all
  row(904, 'U3',   '2026-12-13', PD, ANT),   // CONTROL: has its OWN photos
  row(905, 'U3-R', '2026-12-13', PD, ANT),   // CONTROL: has its OWN photos too
  row(906, 'U4',   '2026-12-13', PD, ANT),   // CONTROL twin: photos on 13 Dec
  row(907, 'U4-R', '2026-12-14', PD, ANT),   // CONTROL: another DAY — no share
  row(908, 'U5',   '2026-12-13', PD, ANT),   // CONTROL twin: Antracol, photos
  row(909, 'U5-R', '2026-12-13', PD, CYP),   // CONTROL: another CHEMICAL — no share
]);

const rec = (id, plot, date, chem, photos) => ({
  id, plot_name: plot, work_date: date, jenis: PD, chemical: chem,
  nursery_name: 'UNN 1', week_no: 2, schedule_month: 'Dec 2026',
  qty: 250, worked_by: 'Jamal', reported_by: 'Amri',
  verified_at: '2026-12-15T02:00:00Z', verified_by: 'Akbar',
  rejected_at: null, photo_urls: photos,
  gps_points: null, gps_distance_m: null,
});

let DB;
function reset() {
  DB = {
    nops_maint_records: [{ id: 1, records: ROWS(), updated_at: '2026-12-31T00:00:00.000Z' }],
    nops_maint_field_records: [
      rec(5001, 'U2',   '2026-12-13', 'Antracol 50gm + Bond 15mL', 'u2a.jpg,u2b.jpg'),
      rec(5002, 'U2-R', '2026-12-13', 'Antracol 50gm + Bond 15mL', ''),
      rec(5004, 'U3',   '2026-12-13', 'Antracol 50gm + Bond 15mL', 'u3.jpg'),
      rec(5005, 'U3-R', '2026-12-13', 'Antracol 50gm + Bond 15mL', 'u3r.jpg'),
      rec(5006, 'U4',   '2026-12-13', 'Antracol 50gm + Bond 15mL', 'u4.jpg'),
      rec(5007, 'U4-R', '2026-12-14', 'Antracol 50gm + Bond 15mL', ''),
      rec(5008, 'U5',   '2026-12-13', 'Antracol 50gm + Bond 15mL', 'u5.jpg'),
      rec(5009, 'U5-R', '2026-12-13', 'Cyper 60mL + Bond 15mL', ''),
    ],
    nops_maint_state: [],
    shared_plots: ['U2', 'U2-R', 'U3', 'U3-R', 'U4', 'U4-R', 'U5', 'U5-R', 'U9']
      .map((p) => ({ nursery_name: 'UNN 1', plot_name: p })),
  };
}

function dbCall(req) {
  const { table, op, eqs, row: body, single } = req;
  const base = DB[table] || (DB[table] = []);
  const hit = () => base.filter((r) => (eqs || []).every(([c, v]) => String(r[c]) === String(v)));
  if (op === 'update') {
    const rows = hit(); rows.forEach((r) => Object.assign(r, body));
    return { data: rows.map((r) => JSON.parse(JSON.stringify(r))), error: null };
  }
  if (op === 'upsert' || op === 'insert') {
    const list = Array.isArray(body) ? body : [body];
    list.forEach((one) => {
      const i = base.findIndex((r) => one.id !== undefined && String(r.id) === String(one.id));
      if (i >= 0) base[i] = JSON.parse(JSON.stringify(one)); else base.push(JSON.parse(JSON.stringify(one)));
    });
    return { data: list.map((r) => JSON.parse(JSON.stringify(r))), error: null };
  }
  if (op === 'delete') {
    const rows = hit(); DB[table] = base.filter((r) => !rows.includes(r));
    return { data: rows, error: null };
  }
  const out = hit().map((r) => JSON.parse(JSON.stringify(r)));
  return single ? { data: out[0] || null, error: null } : { data: out, error: null };
}

async function boot(browser) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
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
  /* The photo files themselves are never fetched by the test; an <img> that
     404s still carries its src, which is what every check below reads. */
  await page.route('**/*.jpg', (r) => r.fulfill({ status: 200, body: '' }));

  await page.goto('http://localhost:8777/nursery_ops/nursery_ops_maintenance.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.persistRecords === 'function', { timeout: 20000 });
  /* THE WORK RECORDS TAB HAS TO BE OPEN, and that is not a formality: the
     photos are queued by the CELL as it draws, so on any other tab nothing
     is ever asked for and every row answers "no photos" — which reads
     exactly like the rule failing. */
  await page.click('.pn-tab[onclick*="\'record\'"]');
  await page.waitForSelector('#recview-list', { state: 'visible', timeout: 10000 });
  /* AND THE RIGHT HALF OF IT. The list opens on PENDING (`_recSection`), and
     every row here is approved — they carry a verified record — so on the
     tab it opens on, NOTHING IS DRAWN and no photo is ever asked for. */
  await page.click('button[onclick*="switchRecSection(\'all\'"]');
  /* THE PHOTOS ARE READ LAZILY, so a fixed wait reads a half-filled map and
     the checks then disagree with each other — the first version of this
     file had U2 answering [] while U2-R, asked a moment later, already
     carried U2's two pictures. Wait for every record to have been read, and
     then for the render the fetch sets off. */
  await page.waitForFunction(() => {
    try { return typeof _proofPhotos !== 'undefined' && _proofPhotos.size >= 8; }
    catch (_) { return false; }
  }, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1500);
  return page;
}

/* WHAT THE OFFICE SEES, read off the page rather than out of a function:
   the pictures the row's cell actually carries. GUARDED, so a build without
   the helper answers a sentence instead of taking the file down. */
const shots = (page, id) => page.evaluate((rid) => {
  try {
    const r = (typeof records === 'undefined' ? [] : records).find((x) => x.id === rid);
    if (!r) return 'no such row';
    if (typeof _proofUrlsOf !== 'function') return 'no _proofUrlsOf';
    return _proofUrlsOf(r).map((u) => String(u).split('/').pop()).sort();
  } catch (e) { return 'threw: ' + ((e && e.message) || e); }
}, id);

/* And the cell itself, so "No photo" is asked of the markup the office reads. */
const cellSaysNoPhoto = (page, id) => page.evaluate((rid) => {
  try {
    const r = (typeof records === 'undefined' ? [] : records).find((x) => x.id === rid);
    if (!r || typeof _proofCell !== 'function') return 'cannot read the cell';
    return /No photo/.test(_proofCell(r));
  } catch (e) { return 'threw: ' + ((e && e.message) || e); }
}, id);

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  reset();
  const page = await boot(browser);

  console.log('\n1 · THE CONTROL — the parent still shows its own');
  check('U2 carries its two pictures', await shots(page, 901), ['u2a.jpg', 'u2b.jpg']);
  check('and its cell does not read No photo', await cellSaysNoPhoto(page, 901), false);
  check('U9, which has no -R twin and no photos, still reads No photo',
        await cellSaysNoPhoto(page, 903), true);

  console.log("\n2 · THE OFFICE'S OWN ROW — U2-R takes U2's pictures");
  check("U2-R shows U2's two pictures", await shots(page, 902), ['u2a.jpg', 'u2b.jpg']);
  check('so U2-R no longer reads No photo', await cellSaysNoPhoto(page, 902), false);

  console.log('\n3 · A ROW THAT HAS ITS OWN KEEPS ONLY ITS OWN');
  check('U3 shows its own and not U3-R’s', await shots(page, 904), ['u3.jpg']);
  check('U3-R shows its own and not U3’s', await shots(page, 905), ['u3r.jpg']);

  console.log('\n4 · THE WRONG MORNING IS NEVER BORROWED');
  check('U4-R, photographed on another DAY, shares nothing', await shots(page, 907), []);
  check('…so it still reads No photo', await cellSaysNoPhoto(page, 907), true);
  check('U5-R, another CHEMICAL of the same morning, shares nothing', await shots(page, 909), []);
  check('…so it still reads No photo', await cellSaysNoPhoto(page, 909), true);

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('HARNESS DIED: ' + (e && e.stack || e)); process.exit(1); });
