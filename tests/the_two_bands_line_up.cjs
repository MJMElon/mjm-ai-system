/* THE TWO SEED PLANTING BANDS LINE UP.

   The office, over the two cards on Worker Activity -> Seed Planting &
   Hyplug: *"对齐"*.

   The sheet is TWO TABLES in two cards -- `#payroll-table` and
   `#sp-hy-table` -- and each sized its own columns, so the same column sat
   at a different x in each band. `_spAlignColumns` measures both unstretched
   and gives them one colgroup; `plot_maintenance_script.js` has the whole of
   why above that function.

   THIS FILE IS GEOMETRY, SO IT MUST BE MEASURED AND NOT READ. A class, a
   style or a colgroup in the source says nothing about where a column
   actually lands, which is what the office is looking at. Every check below
   reads `getBoundingClientRect` off the REAL page.

   TWO SHAPES, AND THE FIRST IS THE OFFICE'S OWN: both bands with no crew
   picked, which is the screenshot. The second gives the two bands DIFFERENT
   crews, which is the shape that proves the filler sits in the right place --
   with it parked at the end of the row, slot 3 is one band's first worker
   and the other band's Keyed by workers, so they would line up and say two
   different things.

   SECTION 1 IS THE CONTROL and the rest means nothing without it: the sheet
   has to still draw its rows, its figures and its two totals. A build that
   drew nothing, or one table, would pass every alignment check below.

   Run: NODE_PATH=/opt/node-tools/node_modules node tests/the_two_bands_line_up.cjs
   with a static server on 8777 serving the repository root.               */
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

const LOGS = [
  // Batch 277: sown 28 Sep, too late for September. Two trays.
  { id: 1, transaction_type: 'Planted', batch_name: '277', plot_name: 'P1', quantity_change: 2560, transaction_date: '2026-09-28', created_at: '2026-09-29T01:00:00Z' },
  { id: 2, transaction_type: 'Planted', batch_name: '277', plot_name: 'P2', quantity_change: 1200, transaction_date: '2026-09-28', created_at: '2026-09-29T01:00:00Z' },
  // Batch 278: two trays, one row, one total -- the trays are not the sheet's business.
  { id: 3, transaction_type: 'Planted', batch_name: '278', plot_name: 'P1', quantity_change: 2440, transaction_date: '2026-10-05', created_at: '2026-10-06T01:00:00Z' },
  { id: 4, transaction_type: 'Planted', batch_name: '278', plot_name: 'P3', quantity_change: 560,  transaction_date: '2026-10-05', created_at: '2026-10-06T01:00:00Z' },
  // Batch 279: no keyed date, so the day it went in decides.
  { id: 5, transaction_type: 'Planted', batch_name: '279', plot_name: 'P4', quantity_change: 800,  transaction_date: null, created_at: '2026-10-20T03:00:00Z' },
  // November's.
  { id: 6, transaction_type: 'Planted', batch_name: '280', plot_name: 'P5', quantity_change: 500,  transaction_date: '2026-11-01', created_at: '2026-11-01T03:00:00Z' }
];

async function boot(browser, opts) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
  const errs = [], dialogs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => {
    dialogs.push(d.type() + ': ' + d.message());
    if (d.type() === 'confirm') d.accept().catch(() => {}); else d.dismiss().catch(() => {});
  });
  await page.addInitScript((c) => { window.__CREW = c; }, opts.crew || null);
  await page.addInitScript((o) => {
    window.__PDFS = []; window.__WRITES = []; window.__NAMES = []; window.__MOVES = []; window.__CONFIG = [];
    const db = { config: (o.config || []).slice(), saved: o.saved.slice(), names: o.names.slice(), moves: (o.moves || []).slice() };
    window.__DB = db;
    const fin = (v) => typeof v === 'number' && isFinite(v);
    const guard = (m, a) => a.forEach((v, i) => {
      if (!fin(v)) throw new Error('Invalid arguments passed to jsPDF.' + m + ' (argument ' + (i + 1) + ' is ' + v + ')');
    });
    window.jspdf = { jsPDF: class {
      constructor(op) { this.o = op || {}; this.lines = []; this.saved = null; window.__PDFS.push(this); }
      setFont() {} setFontSize(n) { this._s = n; } setTextColor() {} setFillColor() {} setDrawColor() {} setLineWidth() {}
      rect(x, y, w, h) { guard('rect', [x, y, w, h]); }
      line(a, b, c, d) { guard('line', [a, b, c, d]); }
      addPage() {}
      getTextWidth(t) { return String(t).length * (this._s || 9) * 0.18; }
      splitTextToSize(t) { return [String(t)]; }
      text(t, x, y) { guard('text', [x, y]); this.lines.push(String(t)); }
      save(n) { this.saved = n; }
    } };
    window.Chart = class { constructor() {} update() {} destroy() {} resize() {} };
    const missing = (t) => ({ data: null, error: { message: 'relation "public.' + t + '" does not exist' } });
    const answer = (table, st) => {
      if (table === 'shared_inventory_logs' && st.eq.transaction_type === 'Planted') {
        const [a, b] = st.range || [0, 999];
        return { data: o.logs.slice(a, b + 1), error: null };
      }
      if (o.noTable && table.indexOf('nops_seed_planting') === 0) return missing(table);
      if (table === 'nops_maint_config') {
        if (st.op === 'upsert') {
          window.__CONFIG.push({ row: st.row, opt: st.opt });
          db.config = db.config.filter(r => r.key !== st.row.key).concat([st.row]);
          return { data: null, error: null };
        }
        return { data: db.config.filter(r => !st.eq.key || r.key === st.eq.key), error: null };
      }
      if (table === 'nops_seed_planting_batch_workers') {
        if (st.op === 'upsert') { window.__WRITES.push({ row: st.row, opt: st.opt }); return { data: null, error: null }; }
        const want = st.in.batch_name || [];
        return { data: db.saved.filter(r => want.includes(r.batch_name)), error: null };
      }
      if (table === 'nops_seed_planting_names') {
        if (st.op === 'upsert') { window.__NAMES.push({ row: st.row, opt: st.opt }); return { data: null, error: null }; }
        return { data: db.names.filter(r => (st.in.month || []).includes(r.month)), error: null };
      }
      if (table === 'nops_seed_planting_batch_month') {
        if (st.op === 'upsert') {
          window.__MOVES.push({ op: 'upsert', row: st.row, opt: st.opt });
          db.moves = db.moves.filter(r => r.batch_name !== st.row.batch_name).concat([st.row]);
          return { data: null, error: null };
        }
        if (st.op === 'delete') {
          window.__MOVES.push({ op: 'delete', batch: st.eq.batch_name });
          db.moves = db.moves.filter(r => r.batch_name !== st.eq.batch_name);
          return { data: null, error: null };
        }
        return { data: db.moves.slice(), error: null };
      }
      return { data: [], error: null };
    };
    const from = (table) => {
      const st = { op: 'select', eq: {}, in: {} };
      const p = new Proxy({}, { get(_, k) {
        if (k === 'then') return (a, b) => Promise.resolve(answer(table, st)).then(a, b);
        if (k === 'maybeSingle' || k === 'single') return () => Promise.resolve({ data: null, error: null });
        if (k === 'eq') return (c, v) => { st.eq[c] = v; return p; };
        if (k === 'in') return (c, v) => { st.in[c] = v; return p; };
        if (k === 'range') return (a, b) => { st.range = [a, b]; return p; };
        if (k === 'upsert') return (row, opt) => { st.op = 'upsert'; st.row = row; st.opt = opt; return p; };
        if (k === 'insert' || k === 'update' || k === 'delete') return () => { st.op = k; return p; };
        return () => p; } });
      return p;
    };
    const user = { id: 'u1', email: 'e@x' };
    window.supabase = { createClient: () => ({
      from, rpc: () => Promise.resolve({ data: [], error: null }),
      auth: { getUser: async () => ({ data: { user }, error: null }),
              getSession: async () => ({ data: { session: { user } }, error: null }),
              onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: () => {}
    }) };
  }, opts);
  await page.route('**/shared_access.js', (r) => r.fulfill({ status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id:'u1', email:'e@x', full_name:'Elon Ting' });
      if (k === 'load') return async () => true;
      if (k === 'perms' || k === 'permissions' || k === 'profile') return () => ({});
      if (k === 'normalize') return (x) => x || {};
      if (k === 'then') return undefined;
      return () => true; } });` }));
  for (const host of ['**/cdn.jsdelivr.net/**', '**/cdnjs.cloudflare.com/**', '**/cdn.tailwindcss.com/**',
                      '**/fonts.googleapis.com/**', '**/fonts.gstatic.com/**']) {
    await page.route(host, (r) => r.fulfill({ status: 200, body: '' }));
  }
  await page.goto('http://localhost:8777/nursery_ops/nursery_ops_maintenance.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.renderSeedPlantingPayroll === 'function', { timeout: 20000 });
  await page.waitForTimeout(300);
  await page.evaluate((month) => {
    document.getElementById('global-month').value = month;
    // The register says nothing about the Pre Nursery: the sheet must not care.
    _linkedRows.PN = [];
    _localWorkers.PN = (window.__CREW || ['Register Person']);
    _registerRows = [{ full_name: 'Siti', section: 'PN', active: true }, { full_name: 'Ani', section: 'PN', active: true },
                     { full_name: 'Nur Aina', section: 'UNN1', active: true }, { full_name: 'Gone', section: 'PN', active: false },
                     { full_name: 'Turned down', section: 'BNN', active: true, rejected_at: '2026-10-01' }];
    const btn = [...document.querySelectorAll('#sm-nav .pn-tab')].find(b => /switchTab\('payroll'/.test(b.getAttribute('onclick')));
    btn.click();
    switchPayrollView('seed_planting');
  }, opts.month || '2026-10');
  await page.waitForTimeout(400);
  return { page, errs, dialogs };
}

/* Read both bands off the page: where every column of the heading row lands,
   what each band's rows and totals say, and whether the table is wider than
   the card it sits in. Every reader is GUARDED and answers a sentence where
   the element is not there, or a build without one of the two tables takes
   the file down and the checks underneath go unasked. */
async function readSheet(page) {
  return page.evaluate(() => {
    const band = (id) => {
      const tb = document.getElementById(id);
      if (!tb) return { missing: 'no #' + id + ' on the page' };
      const head = tb.querySelector('tr.sp-head');
      if (!head) return { missing: 'no heading row in #' + id };
      let i = 0;
      const slots = [];
      [...head.children].forEach((c) => {
        const r = c.getBoundingClientRect();
        slots.push({ at: i, span: c.colSpan || 1, filler: c.classList.contains('sp-fill'),
                     txt: (c.textContent || '').trim(), x: Math.round(r.left), w: Math.round(r.width) });
        i += c.colSpan || 1;
      });
      const r = tb.getBoundingClientRect();
      const wrap = tb.closest('.tbl-wrap');
      return {
        slots, cols: i,
        tableX: Math.round(r.left), tableW: Math.round(r.width),
        wrapW: wrap ? Math.round(wrap.getBoundingClientRect().width) : null,
        over: wrap ? Math.max(0, Math.round(tb.scrollWidth - wrap.clientWidth)) : 0,
        pinned: tb.style.tableLayout === 'fixed',
        colgroups: tb.querySelectorAll('colgroup[data-sp-align]').length,
        rows: [...tb.querySelectorAll('tbody tr')].filter(tr => !tr.classList.contains('sp-names-row')).length,
        batches: [...tb.querySelectorAll('tbody tr')]
          .map(tr => (tr.children[1] ? (tr.children[1].textContent || '').trim() : '')).filter(Boolean),
        foot: (tb.querySelector('tfoot') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim()
      };
    };
    return { seed: band('payroll-table'), hy: band('sp-hy-table') };
  });
}

/* The office's question, asked of the geometry: does column N of one band
   start at the same x as column N of the other. Answered per SLOT, because a
   filler covers several at once -- a cell is compared only against the cell
   that starts at the same slot. */
function drift(a, b) {
  if (a.missing || b.missing) return [a.missing || b.missing];
  const at = (band, slot) => band.slots.find(s => s.at === slot);
  const out = [];
  for (let i = 0; i < Math.max(a.cols, b.cols); i++) {
    const x = at(a, i), y = at(b, i);
    if (!x || !y) continue;                 // a filler covers it in one band
    if (x.x !== y.x) out.push(i + ': ' + (x.txt || 'filler') + ' at ' + x.x
                             + ' vs ' + (y.txt || 'filler') + ' at ' + y.x);
  }
  return out;
}

(async () => {
  const browser = await chromium.launch();

  /* ── 1. THE CONTROL: the sheet draws, both bands, with its figures ───── */
  console.log('\n1. the sheet still draws both bands  [the CONTROL]');
  let { page } = await boot(browser, { logs: LOGS, saved: [], names: [], month: '2026-10', crew: [] });
  let s = await readSheet(page);
  check('the Seed Planting band is on the page', s.seed.missing || 'drawn', 'drawn');
  check('the Soil Filling band is on the page', s.hy.missing || 'drawn', 'drawn');
  check('both bands draw October\'s three batches', [s.seed.batches, s.hy.batches],
        [['278', '279'], ['278', '279']]);
  check('the Seed band totals its own job', /SEED PLANTING/i.test(s.seed.foot) && /3,800/.test(s.seed.foot), true);
  check('the Soil Filling band totals its own job',
        /SOIL FILLING/i.test(s.hy.foot) && /3,800/.test(s.hy.foot), true);
  check('each band has the same number of columns', s.seed.cols === s.hy.cols, true);

  /* ── 2. THE OFFICE'S OWN SHAPE: no crew picked on either job ─────────── */
  console.log('\n2. the office\'s own screen: every column at the same x');
  check('nothing is adrift', drift(s.seed, s.hy), []);
  check('both tables start at the same x', s.seed.tableX === s.hy.tableX, true);
  check('both tables are the same width', s.seed.tableW === s.hy.tableW, true);
  check('both carry exactly one alignment colgroup',
        [s.seed.colgroups, s.hy.colgroups], [1, 1]);
  /* A WIDTH IS NOT ALLOWED TO GROW INTO A SCROLLBAR. Both bands fitted their
     cards before this, so neither may need to scroll sideways now -- the
     first version maxed the STRETCHED columns and put 284px of nothing in. */
  check('neither band overflows its card', [s.seed.over, s.hy.over], [0, 0]);

  await page.close();

  /* ── 3. CREWS THAT DIFFER: the filler sits where the gap is ──────────── */
  console.log('\n3. one band has a worker the other has not');
  ({ page } = await boot(browser, { logs: LOGS, saved: [], names: [], month: '2026-10' }));
  s = await readSheet(page);
  check('the Soil Filling band has a crew column the Seed band has not',
        [s.hy.slots.some(c => c.txt === 'Register Person'),
         s.seed.slots.some(c => c.txt === 'Register Person')], [true, false]);
  check('nothing is adrift', drift(s.seed, s.hy), []);
  check('both tables are the same width', s.seed.tableW === s.hy.tableW, true);
  check('neither band overflows its card', [s.seed.over, s.hy.over], [0, 0]);
  /* THE SLOTS HAVE TO MEAN THE SAME THING IN BOTH BANDS, which is what the
     filler's position buys. Keyed by workers is the second-to-last slot in
     each; with the filler at the end of the row it was slot 3 in the Seed
     band against the Hyplug band's first worker. */
  const slotOf = (band, txt) => (band.slots.find(c => c.txt === txt) || {}).at;
  check('Keyed by workers is the same slot in both bands',
        [slotOf(s.seed, 'Keyed by workers'), slotOf(s.hy, 'Keyed by workers')],
        [s.seed.cols - 2, s.hy.cols - 2]);
  check('Checked is the same slot in both bands',
        [slotOf(s.seed, 'Checked'), slotOf(s.hy, 'Checked')],
        [s.seed.cols - 1, s.hy.cols - 1]);
  check('the filler sits before the Keyed / Checked pair, never after it',
        s.seed.slots.filter(c => c.filler).map(c => c.at + '+' + c.span), ['3+1']);

  await page.close();

  /* ── 4. ONE BAND ON ITS OWN IS LEFT ALONE ───────────────────────────── */
  console.log('\n4. a job switched off: the band left draws itself');
  ({ page } = await boot(browser, { logs: LOGS, saved: [], names: [], month: '2026-10', crew: [] }));
  /* THE REAL PRESS, never a config fixture: the stored shape of `sp_job_off`
     is the page's own business and a fixture that guessed it wrong is a
     section testing nothing. */
  await page.evaluate(() => setSeedPlantingJobOff('hyplug', true));
  await page.waitForTimeout(500);
  s = await readSheet(page);
  check('the Soil Filling band is drawing no sheet', s.hy.missing || 'drawn',
        'no heading row in #sp-hy-table');
  check('the Seed band is pinned to nothing', s.seed.pinned, false);
  check('and carries no alignment colgroup', s.seed.colgroups, 0);
  check('and still draws its rows', s.seed.batches, ['278', '279']);
  /* AND IT COMES BACK ALIGNED. A band switched off and on again must not be
     left with the widths it had on its own. */
  await page.evaluate(() => setSeedPlantingJobOff('hyplug', false));
  await page.waitForTimeout(500);
  s = await readSheet(page);
  check('switched back on, nothing is adrift', drift(s.seed, s.hy), []);
  check('and both are pinned again', [s.seed.pinned, s.hy.pinned], [true, true]);

  await page.close();
  await browser.close();
  console.log('\n' + pass + ' ok, ' + fail + ' FAIL');
  process.exit(fail ? 1 : 0);
})();
