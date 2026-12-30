/* THE BAG JOBS GO AHEAD OF THE VERIFY, AND THERE IS ONE DOOR IN.
 *
 * A transplant reaches the FC Portal once its Tab 3 line is SIGNED, which is
 * right for the transplanting job -- the drone count is what the signature is
 * about. It is wrong for the other three: blanket spray, lining and polybag
 * filling are priced BY THE BAG (the office own Piece Rate table says Bag on
 * all three and Seedling on the fourth) and the bags are filled and lined
 * before anybody counts anything. The crew has to be paid this month.
 *
 * THIS SHIPPED WITH TWO DOORS AND THE OFFICE CANCELLED ONE:
 *   "直接取消入口A"
 * Entry A read the LEDGER -- a plot whose Tab 3 card was keyed and not yet
 * signed was listed by itself, offering three jobs at the card own figure with
 * nothing typed. It was answering the right question at the wrong moment: the
 * bags are filled BEFORE the transplant, so a Tab 3 figure does not exist in
 * the month the prep crew has to be paid.
 *
 * So the office picks the plot and types the figure, and that is the only way
 * a send is made. The ledger, the sign-offs, the three-job list, the
 * "号码变了 / Follow it" warning and the crew-correction writer all went with
 * entry A, and SECTION 5 asserts their absence as hard as the rest asserts
 * what is there.
 *
 * The office own words that still hold:
 *   "三个工都要, blanket spray 也要"
 *   "排除" (Premium Care, a holding tray, is not a field plot)
 *   "选了plot就会出现4个工作 可以tick有哪一些工作有做 做几个 最后send 给FC"
 *   "该plot的下一次出现 确实transplant了的话 FC 那边只会收到transplant"
 *
 * B6 IS THE CONTROL NOW, and it is the headline check: its own numbers off the
 * live ledger on 21 Dec 2026 -- batches 275 (257) + 277 (8,464) + 278 (624) =
 * 9,345, keyed 10 Dec 2026 and NOT signed -- is exactly the plot entry A used
 * to list, so it must not be on the section at all.
 *
 * Run with a static server on 8777 serving the repository root:
 *   node tests/three_jobs_go_ahead_of_the_verify.cjs                       */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
const yes = (name, got) => check(name, !!got, true);
const no  = (name, got) => check(name, !!got, false);
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

/* EVERY READER IS GUARDED. On the build before a rule exists its function is
   not defined, and an unguarded evaluate throws out of the whole file -- every
   check under it never asked, which proves nothing about what that build did. */
const ev = async (page, fn, arg) => {
  try { return await page.evaluate(fn, arg); }
  catch (e) { return 'threw: ' + String(e.message || e).split('\n')[0]; }
};

const MONTH_ABBR = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const monthLabel = (d) => `${MONTH_ABBR[d.getMonth()]} ${d.getFullYear()}`;
/* THE MONTH THE PAGE IS PINNED TO, not the clock own. `boot` writes this into
   #global-month, every fixture here is sent under it, and the section is
   scoped to it -- so a run in January asks exactly what a run in December
   asks. Read off the real clock this file passed by luck while the two
   happened to agree. */
const BOOT_YM    = '2026-12';
const THIS_MONTH = monthLabel(new Date(BOOT_YM + '-15T00:00:00'));

/* THE LEDGER IS ENTIRELY A CONTROL NOW. Not one of these plots may reach the
   section on its own: that is what cancelling entry A means, and a fixture
   with no ledger in it could not say so. */
const B6 = [
  { plot_name: 'B6', batch_name: '275', quantity_change: -257,  transaction_type: 'Transplanted', transaction_date: '2026-12-10' },
  { plot_name: 'B6', batch_name: '277', quantity_change: -8464, transaction_type: 'Transplanted', transaction_date: '2026-12-10' },
  { plot_name: 'B6', batch_name: '278', quantity_change: -624,  transaction_type: 'Transplanted', transaction_date: '2026-12-10' },
];
const LEDGER = [
  ...B6,
  { plot_name: 'B4', batch_name: '270', quantity_change: -6118, transaction_type: 'Transplanted', transaction_date: '2026-12-02' },
  { plot_name: 'PREMIUM CARE', batch_name: '275', quantity_change: -257, transaction_type: 'Transplanted', transaction_date: '2026-12-06' },
  { plot_name: 'U13', batch_name: '279', quantity_change: -2000, transaction_type: 'Transplanted', transaction_date: '2026-12-08' },
  { plot_name: 'B8', batch_name: '201', quantity_change: -1000, transaction_type: 'Transplanted', transaction_date: '2026-07-01' },
];
const STAGES = [{ batch_name: '270', stage: 'transplanting' }];

const WORKERS = [
  { id: 1, full_name: 'Haerul', section: 'BNN', role: 'General Worker', active: true },
  { id: 2, full_name: 'Wina',   section: 'BNN', role: 'General Worker', active: true },
];

function freshDb(extra) {
  return Object.assign({
    shared_inventory_logs: LEDGER.map(r => Object.assign({}, r)),
    operation_batch_verifications: STAGES.map(r => Object.assign({}, r)),
    nops_transplant_sends: [],
    nops_transplant_field_records: [],
    mjmnpayroll_workers: WORKERS.map(r => Object.assign({}, r)),
  }, extra || {});
}

async function boot(browser, db, opts) {
  opts = opts || {};
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
  const errs = [], dialogs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => {
    dialogs.push(d.type() + ': ' + d.message());
    if (d.type() === 'confirm') { (opts.refuse ? d.dismiss() : d.accept()); return; }
    d.dismiss();
  });
  await page.addInitScript((seed) => {
    window.__DB = seed.db;
    window.__PERMS = seed.perms;
    window.Chart = class { constructor() {} update() {} destroy() {} resize() {} };
    try { localStorage.setItem('mjm_maint_nursery', 'BNN'); localStorage.setItem('mjm_lang', 'en'); } catch (_) {}
    function makeQuery(table) {
      const st = { preds: [], single: false, op: 'select', patch: null };
      const tbl = () => (window.__DB[table] || (window.__DB[table] = []));
      const match = (r) => st.preds.every(f => f(r));
      const run = () => {
        if ((window.__DB.__MISSING || []).includes(table))
          return { data: null, error: { message: 'relation "' + table + '" does not exist' } };
        const o = tbl().filter(match);
        /* THE PATCH LANDS, and the filters are real. A stub that recorded an
           update and left the row as it was would sign off a pairing the
           database never made, and every check that re-reads afterwards --
           which is all of them -- would be asking about nothing. */
        if (st.op === 'update') { o.forEach(r => Object.assign(r, st.patch)); return { data: o, error: null }; }
        /* AND SO DOES THE DELETE, for the same reason: Unlock IS a delete, and
           a stub that recorded one and kept the row would re-read the same
           verification and report a sheet still shut -- which reads as the
           unlock being broken rather than the stub being blunt. */
        if (st.op === 'delete') { window.__DB[table] = tbl().filter(r => !match(r)); return { data: o, error: null }; }
        return st.single ? { data: o[0] || null, error: null } : { data: o, error: null };
      };
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => Promise.resolve(run()).then(a, b);
        if (p === 'eq') return (c, v) => { st.preds.push(r => String(r[c]) === String(v)); return q; };
        /* `in` and `is` are the pairing's own filters, and a stub blunter than
           the database would let a write reach rows the page never asked for.
           An absent column reads as NULL, which is what Postgres does. */
        if (p === 'in') return (c, l) => {
          st.preds.push(r => (l || []).map(String).includes(String(r[c]))); return q; };
        if (p === 'is') return (c, v) => {
          st.preds.push(r => (v === null ? r[c] == null : String(r[c]) === String(v))); return q; };
        if (p === 'maybeSingle' || p === 'single') return () => { st.single = true; return Promise.resolve(run()); };
        if (p === 'range') return () => Promise.resolve(run());
        /* THE INSERT LANDS. A stub that recorded it and kept nothing would
           pass "the send went in" over a table that is still empty, and the
           grey-row checks under it would be asking about nothing. */
        if (p === 'insert') return (rows) => {
          const list = Array.isArray(rows) ? rows : [rows];
          if ((window.__DB.__MISSING || []).includes(table))
            return Promise.resolve({ data: null, error: { message: 'relation "' + table + '" does not exist' } });
          (window.__WRITES = window.__WRITES || []).push(['insert', table, list]);
          let id = 1 + tbl().reduce((n, r) => Math.max(n, Number(r.id) || 0), 0);
          list.forEach(r => tbl().push(Object.assign({ id: id++ }, r)));
          return Promise.resolve({ data: list, error: null });
        };
        if (p === 'update' || p === 'upsert') return (patch) => {
          (window.__WRITES = window.__WRITES || []).push([p, table, patch]);
          st.op = 'update'; st.patch = patch;
          return q;
        };
        if (p === 'delete') return () => {
          (window.__WRITES = window.__WRITES || []).push(['delete', table, null]);
          st.op = 'delete';
          return q;
        };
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
  }, { db, perms: opts.perms || { modules: { nursery_ops: 'admin' } } });
  await page.route('**/shared_access.js', (r) => r.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id:'u1', email:'elon.mjm@gmail.com', full_name:'Elon Ting' });
      if (k === 'load') return async () => true;
      if (k === 'perms' || k === 'permissions' || k === 'profile') return () => (window.__PERMS || {});
      if (k === 'normalize') return (x) => x || {};
      if (k === 'then') return undefined;
      return () => true;
    } });`
  }));
  for (const host of ['**/cdn.jsdelivr.net/**', '**/cdnjs.cloudflare.com/**',
                      '**/fonts.googleapis.com/**', '**/fonts.gstatic.com/**']) {
    await page.route(host, (r) => r.fulfill({ status: 200, body: '' }));
  }
  await page.goto('http://localhost:8777/nursery_ops/nursery_ops_maintenance.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof _dbReady !== 'undefined' && _dbReady, { timeout: 25000 }).catch(() => {});
  /* THE MONTH IS PINNED, because the section is scoped to it. Every fixture
     here is sent under 'Dec 2026', and until this was set the page opened on
     whatever month the real clock said -- so the whole of section 6 passed by
     LUCK while it happened to be December and would have gone red on the 1st
     of January over a change it was never about. The trap this file own
     neighbour already names. */
  await ev(page, (ym) => {
    const el = document.getElementById('global-month');
    if (el) { el.value = ym; _syncMonthButtons(); }
  }, opts.month || BOOT_YM);
  /* Worker Activity -> Transplanting. */
  await ev(page, () => { switchTab(3); });
  await ev(page, () => { switchPayrollView('transplanting'); });
  await page.waitForTimeout(900);
  /* WAIT ON THE READ, NOT ON THE MARKUP. With nothing sent the section draws
     no rows at all -- and for a login that may not add, nothing whatever --
     so waiting for innerHTML would sit out the full timeout on exactly the
     fixtures this file is mostly made of. `_tpSendCache` is the honest signal
     that the section has read; a top-level `let` in a classic script is a
     global binding, which is how _dbReady is waited on above. */
  await page.waitForFunction(
    () => typeof _tpSendCache !== 'undefined' && _tpSendCache !== null,
    { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
  return { page, errs, dialogs };
}

/* The section as a person reads it: one entry per drawn row.
   FOUR COLUMNS NOW -- plot, work, quantity, the month it was sent -- because
   the tick column went with entry A: nothing on this table is pressed. */
const SECTION = () => {
  const h = document.getElementById('tp-send-section');
  if (!h) return 'no #tp-send-section on the page';
  const rows = [...h.querySelectorAll('tbody tr')];
  if (!rows.length) return [];
  /* THE CELL OWN FIRST TEXT NODE, never its textContent. A cell that carries
     a second line in a child element -- the plot with its batches, the sent
     figure with the ledger figure under it -- globs into `1,000Planted 800`
     out of textContent, and an equality check then passes or fails for a
     reason that has nothing to do with what it is about. The trap this file
     own header warns about, met twice now. */
  const txt = (el) => {
    if (!el) return '';
    const n = el.childNodes[0];
    return ((n && n.nodeType === 3 ? n.textContent : el.textContent) || '').trim();
  };
  let plot = '';
  return rows.map(tr => {
    const td = [...tr.children];
    let i = 0;
    if (td[0] && td[0].hasAttribute('rowspan')) { plot = txt(td[0]); i = 1; }
    /* The ledger line read off its OWN element: the sent figure and the
       comparison are two facts and a check has to be able to move one. */
    const g = (td[i + 1] || {}).querySelector ? td[i + 1].querySelector('div') : null;
    return { plot, work: txt(td[i]), qty: txt(td[i + 1]), month: txt(td[i + 2]),
             got: g ? g.textContent.trim().replace(/\s+/g, ' ') : '' };
  });
};

/* The card, its one door, and whether the panel is open. */
const ADD = () => {
  const h = document.getElementById('tp-send-section');
  if (!h) return 'no #tp-send-section on the page';
  return {
    card: !!h.querySelector('.card'),
    open: !!h.querySelector('#tp-add-open'),
    rows: h.querySelectorAll('tbody tr').length,
    panel: !!h.querySelector('#tp-add-panel'),
  };
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  try {
    /* ── 1 · THERE IS ONE DOOR IN ────────────────────────────────────── */
    console.log('\n-- 1 - THE LEDGER LISTS NOTHING: 直接取消入口A --');
    let { page, errs, dialogs } = await boot(browser, freshDb());
    check('the page threw nothing', errs, []);

    let sec = await ev(page, SECTION);
    check('nothing has been sent, so there is not a row on it', sec, []);
    check('and the card is still there with its Add button, which is the point',
          await ev(page, ADD), { card: true, open: true, rows: 0, panel: false });

    /* THE HEADLINE. B6 is keyed on Tab 3 and nobody has signed it -- exactly
       the plot entry A listed by itself. */
    no('B6, keyed and unsigned, is NOT listed by itself any more',
       Array.isArray(sec) && sec.some(r => r.plot === 'B6'));
    /* AND ASKED OF THE TEXT AS WELL, which no markup can fool: a plot cell
       that also carries its batches answers the row check above with a plot
       name nothing equals. */
    no('B6 is not named anywhere on the section',
       await ev(page, () => /\bB6\b/.test(
         (document.getElementById('tp-send-section') || {}).textContent || '')));
    no('there is no tickbox anywhere on the section',
       await ev(page, () => !!document.querySelector('#tp-send-section input[type=checkbox]')));
    no('and no Confirm send under a table nobody presses',
       await ev(page, () => !!document.querySelector('#tp-send-go')));

    /* THE CONTROL. A login that may not add sees nothing at all, which is what
       the section has always done with nothing to show. */
    const b0 = await boot(browser, freshDb(),
      { perms: { modules: { nursery_ops: 'normal' },
                 nursery_ops_actions: { maintenance: { tp_crew: false } } } });
    check('a login without the tick gets no section and no Add button',
          await ev(b0.page, ADD), { card: false, open: false, rows: 0, panel: false });
    await b0.page.close();

    /* ── 2 · THE ADD PANEL ───────────────────────────────────────────── */
    console.log('\n-- 2 - PICK A PLOT, FOUR JOBS, A FIGURE TYPED --');
    await ev(page, () => { tpAddToggle(); });
    await page.waitForTimeout(250);
    yes('pressing it opens the panel', (await ev(page, ADD)).panel);
    check('and it asks for a plot before anything else',
          await ev(page, () => {
            const s = document.getElementById('tp-add-plot');
            return s ? { has: true, picked: s.value, jobs: document.querySelectorAll('#tp-add-panel tbody tr').length }
                     : { has: false };
          }), { has: true, picked: '', jobs: 0 });
    no('a holding tray is not in the picker — the office: 排除',
       await ev(page, () => [...document.querySelectorAll('#tp-add-plot option')]
         .some(o => /premium|d.?tone/i.test(o.value))));

    await ev(page, () => { tpAddPlot('B7'); });
    await page.waitForTimeout(250);
    const offered = await ev(page, () => [...document.querySelectorAll('#tp-add-panel tbody tr')]
      .map(tr => tr.children[0].textContent.trim()));
    check('picking it draws FOUR jobs, the office own 4个工作',
          Array.isArray(offered) ? offered.length : offered, 4);
    yes('blanket spray is one of them — the office: 三个工都要',
        Array.isArray(offered) && offered.some(x => /blanket/i.test(x)));
    yes('and so is transplanting, there being no card and no signature coming',
        Array.isArray(offered) && offered.some(x => /transplant/i.test(x)));
    yes('each takes a quantity, which is the one place a figure is typed',
        await ev(page, () => document.querySelectorAll('#tp-add-panel .tp-add-qty').length === 4));

    /* ── 3 · THE PRESS ───────────────────────────────────────────────── */
    console.log('\n-- 3 - A TICK WITH NO FIGURE IS REFUSED, AND THEN THE THREE GO --');
    await ev(page, () => { tpAddTick('lining', true); tpAddGo(); });
    await page.waitForTimeout(300);
    check('a tick with no quantity writes nothing',
          await ev(page, () => (window.__DB.nops_transplant_sends || []).length), 0);
    yes('and it names the job',
        dialogs.some(d => /Key a quantity for/i.test(d) && /Lining/i.test(d)));

    await ev(page, () => {
      ['blanket_spray', 'lining', 'polybag_fill'].forEach(k => { tpAddTick(k, true); tpAddQty(k, '1000'); });
      tpAddGo();
    });
    await page.waitForTimeout(400);
    const went = await ev(page, () => (window.__DB.nops_transplant_sends || [])
      .map(r => [r.plot_name, r.work_type, r.qty, r.batch_name, r.schedule_month, r.nursery_name]));
    check('the three go in, under this month, filed under the nursery', went, [
      ['B7', 'blanket_spray', 1000, null, THIS_MONTH, 'BNN'],
      ['B7', 'lining',        1000, null, THIS_MONTH, 'BNN'],
      ['B7', 'polybag_fill',  1000, null, THIS_MONTH, 'BNN'],
    ]);
    /* BOTH OF THESE ASK FOR THE THREE AS WELL, because `[].some` is false and
       `[].every` is true: over a build that wrote nothing they would pass for
       the wrong reason, which is the trap this file own header warns about. */
    yes('transplanting is not one of them, nothing having been planted',
        Array.isArray(went) && went.length === 3 && !went.some(r => r[1] === 'transplanting'));
    yes('every row carries NO batch — the office: 不知道会出哪一个batch的苗',
        Array.isArray(went) && went.length === 3 && went.every(r => r[3] === null));
    no('and nothing was written to the records table — a send pays nobody',
       await ev(page, () => (window.__DB.nops_transplant_field_records || []).length > 0));

    /* ── 4 · WHAT HAS BEEN SENT IS THE LIST ──────────────────────────── */
    console.log('\n-- 4 - THE LIST IS WHAT WENT, AND IT CANNOT GO TWICE --');
    sec = await ev(page, SECTION);
    check('B7 is on it: three figures under this month, and the job nobody sent',
          Array.isArray(sec) ? sec.map(r => [r.plot, r.qty, r.month]) : sec, [
            ['B7', '1,000', THIS_MONTH], ['B7', '1,000', THIS_MONTH],
            ['B7', '1,000', THIS_MONTH], ['B7', '—', '—'],
          ]);
    yes('the sent rows say which month on the cell itself',
        await ev(page, () => [...document.querySelectorAll('#tp-send-section tbody td[title]')]
          .filter(x => /sent under/i.test(x.title)).length === 3));
    yes('and the unsent one says which door to use',
        await ev(page, () => !!document.querySelector('#tp-send-section tbody td span[title*="Add plot"]')));

    await ev(page, () => { tpAddToggle(); tpAddPlot('B7'); });
    await page.waitForTimeout(250);
    check('the panel shows a job already sent as its figure, with no box to retype it',
          await ev(page, () => [...document.querySelectorAll('#tp-add-panel tbody tr')]
            .map(tr => !!tr.querySelector('.tp-add-qty'))), [false, false, false, true]);
    await ev(page, () => { tpAddTick('lining', true); tpAddQty('lining', '555'); tpAddGo(); });
    await page.waitForTimeout(400);
    check('and sending it again writes nothing',
          await ev(page, () => (window.__DB.nops_transplant_sends || [])
            .filter(r => r.work_type === 'lining').map(r => Number(r.qty))), [1000]);

    /* ── 5 · ENTRY A IS GONE, AND SO IS EVERYTHING IT OWNED ──────────── */
    console.log('\n-- 5 - THE ABSENCES --');
    check('tpSendConfirm is gone',
          await ev(page, () => typeof tpSendConfirm), 'undefined');
    check('tpSendFollow is gone',
          await ev(page, () => typeof tpSendFollow), 'undefined');
    check('tpWriteCorrection is gone',
          await ev(page, () => typeof tpWriteCorrection), 'undefined');
    no('no "figure changed" warning is drawn anywhere',
       await ev(page, () => /figure changed/i.test(
         (document.getElementById('tp-send-section') || {}).textContent || '')));
    no('and nothing offers to follow a batch report figure',
       await ev(page, () => !!document.querySelector('#tp-send-section button[onclick^="tpSendFollow"]')));
    /* THE RULE RESTORED: the office writes the TICK and never the crew.
       tpWriteCorrection was the only thing on this page that ever wrote a
       nops_transplant_field_records row. */
    check('this page has written to the records table not once, all run',
          await ev(page, () => (window.__WRITES || [])
            .filter(w => w[1] === 'nops_transplant_field_records').length), 0);
    await page.close();

    /* ── 6 · THE GATES ───────────────────────────────────────────────── */
    console.log('\n-- 6 - WHO MAY SEND, AND A DATABASE THAT HAS NOT HAD THE FILE RUN --');
    const b2 = await boot(browser, freshDb(),
      { perms: { modules: { nursery_ops: 'normal' },
                 nursery_ops_actions: { maintenance: { tp_crew: false } } } });
    await ev(b2.page, () => {
      ['blanket_spray', 'lining'].forEach(k => { tpAddTick(k, true); tpAddQty(k, '1000'); });
      tpAddPlot('B7'); tpAddGo();
    });
    await b2.page.waitForTimeout(600);
    check('calling the writer straight out of the console writes nothing',
          await ev(b2.page, () => (window.__DB.nops_transplant_sends || []).length), 0);
    await b2.page.close();

    const b3 = await boot(browser, freshDb({ __MISSING: ['nops_transplant_sends'] }));
    yes('with the table absent the Add button is still there',
        (await ev(b3.page, ADD)).open);
    await ev(b3.page, () => {
      tpAddPlot('B7'); tpAddTick('lining', true); tpAddQty('lining', '1000'); tpAddGo();
    });
    await b3.page.waitForTimeout(500);
    yes('and the press says which file to run rather than failing silently',
        b3.dialogs.some(d => /RUN_ME_transplant_sends\.sql/.test(d)));
    await b3.page.close();

    /* ── 6b · IS IT REALLY 1,000? ─────────────────────────────────────
       The office: *"我这个月弄了B9 三个工作 1000 polybag 下次B9真的transplant
       了 你可以detect是不是真的1000"*. The send is the office own figure and
       nothing had ever compared it with what the ledger says went in.

       FIVE PLOTS AND EACH IS A DIFFERENT ANSWER, because one fixture cannot
       say anything about a rule with five states:
         B9  1,000 sent in December, 800 planted in January  -> 200 short
         B4  1,000 sent, 6,118 planted                       -> 5,118 OVER
         B5  1,000 sent, 1,000 planted                       -> agrees, SAID
         B8  1,000 sent, its only arrival is in JULY          -> before the
             floor, so the comparison has nothing to say and says nothing
         B7  1,000 sent and no arrival at all                -> says nothing

       B5, B7 AND B8 ARE THE CONTROLS and the section means nothing without
       them: a build that simply printed "short" on everything would pass
       every check about B9 on its own. */
    console.log('\n-- 6b - IS IT REALLY 1,000? THE LEDGER BESIDE THE SENT FIGURE --');
    const SENT = (plot, job, qty) => ({
      plot_name: plot, nursery_name: 'BNN', batch_name: null, work_type: job,
      qty, schedule_month: 'Dec 2026', sent_by: 'elon.mjm@gmail.com', removed_at: null });
    const THREE = (plot) => ['blanket_spray', 'lining', 'polybag_fill'].map(j => SENT(plot, j, 1000));
    const b4 = await boot(browser, freshDb({
      nops_transplant_sends: [...THREE('B9'), SENT('B5', 'lining', 1000),
                              SENT('B8', 'lining', 1000), SENT('B7', 'lining', 1000),
                              SENT('B4', 'lining', 1000)],
      shared_inventory_logs: [
        ...LEDGER.map(r => Object.assign({}, r)),
        { plot_name: 'B9', batch_name: '280', quantity_change: -800,  transaction_type: 'Transplanted', transaction_date: '2027-01-15' },
        { plot_name: 'B5', batch_name: '281', quantity_change: -1000, transaction_type: 'Transplanted', transaction_date: '2027-01-20' },
      ],
    }));
    const got4 = await ev(b4.page, SECTION);
    const gotOf = (plot, work) => Array.isArray(got4)
      ? ((got4.find(r => r.plot === plot && r.work === work) || {}).got ?? 'no such row drawn')
      : got4;
    check('B9: the office own 1,000 is still what the row says',
          Array.isArray(got4) ? (got4.find(r => r.plot === 'B9') || {}).qty : got4, '1,000');
    check('and under it, what actually went in and how far out it is',
          gotOf('B9', 'Lining & Arranging Polybag 15" x 18"'), 'Planted 800 · 200 short');
    check('asked of every sent job on the plot, not one of them',
          Array.isArray(got4) ? got4.filter(r => r.plot === 'B9' && /short/.test(r.got)).length : got4, 3);
    yes('the amber says somebody has to look',
        await ev(b4.page, () => [...document.querySelectorAll('#tp-send-section tbody td div')]
          .some(d => /short/.test(d.textContent) && /92400e/.test(d.getAttribute('style') || ''))));
    yes('and the hover names each arrival, so a second delivery can be seen coming',
        await ev(b4.page, () => [...document.querySelectorAll('#tp-send-section tbody td div[title]')]
          .some(d => /280/.test(d.title) && /800/.test(d.title))));
    /* A COMPARISON THAT ONLY SHOWS ITSELF WHEN IT FAILS cannot be told from
       one that was never made. */
    check('B5 agrees, and the row SAYS it agrees',
          gotOf('B5', 'Lining & Arranging Polybag 15" x 18"'), 'Planted 1,000');
    no('agreeing is not amber',
       await ev(b4.page, () => [...document.querySelectorAll('#tp-send-section tbody td div')]
         .some(d => d.textContent.trim() === 'Planted 1,000' && /92400e/.test(d.getAttribute('style') || ''))));
    /* AND IT RUNS BOTH WAYS. More seedlings than bags were sent across is
       just as much a figure somebody has to look at. */
    check('B4: more went in than was ever sent, and it says so',
          gotOf('B4', 'Lining & Arranging Polybag 15" x 18"'), 'Planted 6,118 · 5,118 over');
    /* NOUGHT AND "NOTHING YET" ARE OPPOSITE ANSWERS. A fresh send must not
       read "1,000 short" on the day it was made. */
    check('B7, sent and nothing arrived: the row says nothing about the ledger',
          gotOf('B7', 'Lining & Arranging Polybag 15" x 18"'), '');
    check('B8, whose only arrival is before the month it was sent under: nothing either',
          gotOf('B8', 'Lining & Arranging Polybag 15" x 18"'), '');
    /* IT REPORTS AND IT CHANGES NOTHING -- named by table, so a failure says
       WHICH writer fired rather than only that one did. */
    check('neither the sends nor the records were written, all run',
          await ev(b4.page, () => (window.__WRITES || [])
            .filter(w => /nops_transplant/.test(w[1])).map(w => w[0] + ' ' + w[1])), []);
    no('and nothing offers to follow the ledger',
       await ev(b4.page, () => /follow/i.test(
         (document.getElementById('tp-send-section') || {}).textContent || '')));
    /* SHOT=/path.png draws the section as the office reads it. A two-line
       cell in the narrowest column on the row is a width question as much as
       a content one, and a check cannot read a layout. */
    if (process.env.SHOT) {
      /* Clipped off the box rather than el.screenshot(): the section sits
         inside a pane Playwright reads as not stable, and a drawing step must
         never be able to fail a run. */
      try {
        /* The pane is display:none in the harness (the checks read the DOM,
           which does not care). Forced open for the drawing and for nothing
           else -- no check reads anything after this point. */
        await ev(b4.page, () => {
          const pane = document.getElementById('tab-payroll');
          if (pane) pane.style.display = 'block';
          const h = document.getElementById('tp-send-section');
          if (h) h.scrollIntoView({ block: 'center' });
        });
        await b4.page.waitForTimeout(350);
        const box = await ev(b4.page, () => {
          const h = document.getElementById('tp-send-section');
          if (!h) return null;
          const r = h.getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
        });
        console.log('  ..   box ' + JSON.stringify(box));
        await b4.page.screenshot(box && box.width > 1 && box.height > 1
          ? { path: process.env.SHOT, clip: box } : { path: process.env.SHOT, fullPage: true });
        console.log('  ..   drew ' + process.env.SHOT);
      } catch (e) { console.log('  ..   could not draw: ' + String(e.message || e).split('\n')[0]); }
    }
    await b4.page.close();

    /* ── 6c · THE RULE ITSELF, LIFTED ─────────────────────────────────
       tpPlanted is pure, so it is driven rather than read off a screen: the
       floor, the null-against-nought distinction and the order are each a way
       this goes quietly wrong. monthLabelToInput is lifted out of the shipped
       file too -- a second month parser written here would be testing this
       file own copy and not the page own. */
    console.log('\n-- 6c - THE RULE, DRIVEN DIRECTLY --');
    {
      const SS = read('nursery_ops', 'plot_maintenance_script.js');
      const a1 = SS.indexOf('const tpSendKey = ');
      const b1 = SS.indexOf('function tpSendRows(');
      const a2 = SS.indexOf('function monthInputToLabel(');
      const b2m = SS.indexOf('const getMonth   =');
      /* THE LIFT IS GUARDED AND THE GUARD ASKS FOR THE FUNCTION ITSELF, not
         only for the slice boundaries. Both of those exist on the build
         before this rule -- `const tpSendKey` and `function tpSendRows(` have
         been there all along -- so a boundary check passes, the runInContext
         throws `tpPlanted is not defined`, and the file DIES with sections 7,
         8 and 8b never asked. That is the trap this file own header warns
         about and it fired here on the first previous-build run. */
      let api = null, why = '';
      if (a1 < 0 || b1 < 0 || a2 < 0 || b2m < 0) why = 'the slice boundaries are not in the shipped file';
      else if (!/function tpPlanted\(/.test(SS.slice(a1, b1))) why = 'tpPlanted is not in the shipped file';
      else try {
        const ctx = { console, MONTH_ABBR };
        require('vm').createContext(ctx);
        require('vm').runInContext(
          SS.slice(a2, b2m) + '\n' + SS.slice(a1, b1) +
          '\nthis.api = { tpPlanted, tpSendFloor };', ctx);
        api = ctx.api;
      } catch (e) { why = 'the lift threw: ' + String(e.message || e).split('\n')[0]; }
      if (!api) {
        fail++; console.log('  FAIL the rule cannot be driven — ' + why);
      } else {
        const { tpPlanted, tpSendFloor } = api;
        const IX = { B9: [
          { batch: '281', name: '281', date: '2027-02-02', qty: 150 },
          { batch: '280', name: '280', date: '2027-01-15', qty: 800 },
          { batch: '201', name: '201', date: '2026-07-01', qty: 900 },
        ] };
        check('the month the job was sent under is the floor',
              tpSendFloor('Dec 2026'), '2026-12-01');
        check('a label it cannot read is no floor at all, never a wrong one',
              tpSendFloor('rubbish'), '');
        check('every arrival from that month on, added up',
              tpPlanted(IX, 'B9', '2026-12-01').qty, 950);
        check('and named in the order they came',
              tpPlanted(IX, 'B9', '2026-12-01').rows.map(r => r.name), ['280', '281']);
        check('an earlier arrival is another round bags and is not counted',
              tpPlanted(IX, 'B9', '2026-12-01').rows.some(r => r.name === '201'), false);
        check('no floor counts the lot', tpPlanted(IX, 'B9', '').qty, 1850);
        /* NULL, NOT NOUGHT: the caller draws nothing on null and would draw
           "1,000 short" on 0. */
        check('a plot the ledger has nothing for answers null',
              tpPlanted(IX, 'B4', '2026-12-01'), null);
        check('and so does a plot whose arrivals are all before the floor',
              tpPlanted(IX, 'B9', '2027-03-01'), null);
        check('an unread ledger answers null rather than throwing',
              tpPlanted(null, 'B9', '2026-12-01'), null);
        check('matched on letters and digits like every other plot key',
              tpPlanted({ B9: [{ name: '280', date: '2027-01-15', qty: 800 }] }, 'b 9', '').qty, 800);
      }
    }

    /* ── 6d · THE OFFICE PAIRS THE SEND WITH THE DELIVERY ─────────────
       *"例如B9 做了三个工作并且发出去了 然后下个月B9 transplant进来了 我可以
       drag 过去 你就会知道 原来这两个是一起的"*.

       WHY IT IS A CREW PAY AND NOT A TIDIER FIGURE: a send is made before
       anybody knows which batch will come, so the record the conductor saves
       carries NO BATCH -- and missingJobs reads that as covering EVERY batch,
       for ever. The second delivery into B9 would never ask for its new
       filling or its new lining. Pairing writes the batch down and the plot
       then reads exactly like B11.

       THE CONTROL IS blanket_spray, which already names batch 277: a record
       that carries a batch is somebody own answer and the pairing must not
       write over it. Without that row a build that stamped every record would
       pass every other check here. */
    console.log('\n-- 6d - THE OFFICE PAIRS THE SEND WITH THE DELIVERY --');
    const REC = (job, batch) => ({
      id: 900 + ['blanket_spray', 'lining', 'polybag_fill'].indexOf(job),
      plot_name: 'B9', nursery_name: 'BNN', work_type: job, source_qty: 1000,
      schedule_month: 'Dec 2026', work_date: '2026-12-20', batch_name: batch,
      workers: ['Haerul'], checked_at: '2026-12-21T00:00:00Z', checked_by: 'office' });
    const b5 = await boot(browser, freshDb({
      nops_transplant_sends: THREE('B9'),
      nops_transplant_field_records: [REC('blanket_spray', '277'),
                                      REC('lining', null), REC('polybag_fill', null)],
      shared_inventory_logs: [...LEDGER.map(r => Object.assign({}, r)),
        { plot_name: 'B9', batch_name: '280', quantity_change: -800, transaction_type: 'Transplanted', transaction_date: '2027-01-15' }],
    }));
    const CHIPS = () => {
      const h = document.getElementById('tp-send-section');
      if (!h) return 'no #tp-send-section on the page';
      return [...h.querySelectorAll('.tp-chip')].map(c => ({
        text: c.textContent.trim().replace(/\s+/g, ' '),
        on: c.classList.contains('on'),
        drag: c.getAttribute('draggable') === 'true',
      }));
    };
    check('the arrival is offered as a chip on the plot, draggable',
          await ev(b5.page, CHIPS), [{ text: '280 · 800', on: false, drag: true }]);
    yes('and the plot cell is what it is dropped on',
        await ev(b5.page, () => !!document.querySelector('#tp-send-section td[ondrop^="tpPairDrop"]')));
    await ev(b5.page, () => { tpPairBatch('B9', '280'); });
    await b5.page.waitForTimeout(700);
    check('pairing writes the batch onto every live send row of the plot',
          await ev(b5.page, () => (window.__DB.nops_transplant_sends || [])
            .map(r => r.work_type + ':' + String(r.batch_name))),
          ['blanket_spray:280', 'lining:280', 'polybag_fill:280']);
    /* THE POINT OF THE WHOLE THING. */
    check('and stamps it on the records that carried none',
          await ev(b5.page, () => (window.__DB.nops_transplant_field_records || [])
            .map(r => r.work_type + ':' + String(r.batch_name)).sort()),
          ['blanket_spray:277', 'lining:280', 'polybag_fill:280']);
    check('a month already agreed is still agreed — batch is not one of the six',
          await ev(b5.page, () => (window.__DB.nops_transplant_field_records || [])
            .filter(r => r.checked_at).length), 3);
    /* ONE COLUMN AND ONE WRITE. The first pairing has nothing to replace, so
       only the batchless records are touched; the key list is what says the
       crew, the figure, the day and the month were not sent. */
    check('nothing else on the record moved',
          await ev(b5.page, () => (window.__WRITES || [])
            .filter(w => w[1] === 'nops_transplant_field_records')
            .map(w => Object.keys(w[2]).join('+'))), ['batch_name']);
    check('the chip says it is paired, and carries the way back',
          await ev(b5.page, CHIPS), [{ text: '✓ 280 · 800✕', on: true, drag: false }]);
    /* A HAND PAIRING WINS over the month floor, so the comparison is now
       about that delivery and not about whatever happened to land after the
       send month. */
    check('and the comparison is now against that delivery',
          await ev(b5.page, () => {
            const d = [...document.querySelectorAll('#tp-send-section tbody td div')]
              .find(x => /Planted/.test(x.textContent));
            return d ? d.textContent.trim().replace(/\s+/g, ' ') : 'no line drawn';
          }), 'Planted 800 · 200 short');
    await ev(b5.page, () => { tpUnpairBatch('B9', '280'); });
    await b5.page.waitForTimeout(700);
    check('the ✕ takes it off the send',
          await ev(b5.page, () => (window.__DB.nops_transplant_sends || [])
            .every(r => r.batch_name == null)), true);
    check('and off exactly the records the pairing wrote, never the other one',
          await ev(b5.page, () => (window.__DB.nops_transplant_field_records || [])
            .map(r => r.work_type + ':' + String(r.batch_name)).sort()),
          ['blanket_spray:277', 'lining:null', 'polybag_fill:null']);
    await b5.page.close();

    /* ── 6e · AND A LOGIN THAT MAY NOT SEND CANNOT PAIR ───────────────
       The paint is never the gate: the chips are not drawn, AND the writer
       called straight out of the console writes nothing. */
    console.log('\n-- 6e - THE PAIRING IS A GATE, NOT A PAINT --');
    const b6 = await boot(browser, freshDb({
      nops_transplant_sends: THREE('B9'),
      shared_inventory_logs: [...LEDGER.map(r => Object.assign({}, r)),
        { plot_name: 'B9', batch_name: '280', quantity_change: -800, transaction_type: 'Transplanted', transaction_date: '2027-01-15' }],
    }), { perms: { modules: { nursery_ops: 'normal' },
                   nursery_ops_actions: { maintenance: { tp_crew: false } } } });
    check('no chip is drawn for somebody who may not send', await ev(b6.page, CHIPS), []);
    await ev(b6.page, () => { tpPairBatch('B9', '280'); });
    await b6.page.waitForTimeout(600);
    /* NAMED BY TABLE. Unscoped this catches the page own schedule sync, which
       fires on every load and has nothing to do with the pairing -- a check
       that failed on it would be reporting the wrong thing. */
    check('and calling it from the console writes nothing',
          await ev(b6.page, () => (window.__WRITES || [])
            .filter(w => /nops_transplant/.test(w[1])).map(w => w[0] + ' ' + w[1])), []);
    await b6.page.close();

    /* ── 6f · THE SECTION IS THE MONTH ON SCREEN ─────────────────────
       The office, over a NOVEMBER sheet carrying a December send:
       *"11月的画面就不要显示b9 那是12月的事情"*.

       FOUR SHAPES AND A FIXTURE OF ONE SEES NONE OF THEM:
         B9  both jobs sent under Dec   -> no row at all in Nov
         B5  lining Nov, blanket Dec    -> on BOTH screens, one job each
         B4  sent with NO month keyed   -> fail open, on both screens
         the ADD PANEL                  -> still refuses B9 lining in Nov

       B5 IS THE ONE THAT EARNS ITS PLACE. A rule that merely dropped the
       whole plot where its FIRST job is another month answers B9 correctly
       and files B5 wrong, and nothing else in this section could tell them
       apart. THE ADD PANEL IS THE CONTROL: the unique index is per month, so
       a panel scoped with the table would let one lot of bags be sent twice
       and paid to two crews, and every check above would stay green. */
    console.log('\n-- 6f - THE SECTION IS THE MONTH ON SCREEN --');
    {
      const ADDROWS = () => {
        const h = document.getElementById('tp-add-panel');
        if (!h) return 'no #tp-add-panel on the page';
        return [...h.querySelectorAll('tbody tr')].map(tr => {
          const td = [...tr.children];
          const box = tr.querySelector('input[type=checkbox]');
          return { work: ((td[0] || {}).textContent || '').trim(),
                   qty: ((td[1] || {}).textContent || '').trim(),
                   shut: !!(box && box.disabled) };
        });
      };
      const MONTHS = {
        nops_transplant_sends: [
          ...THREE('B9'),                                        // all Dec 2026
          Object.assign(SENT('B5', 'lining', 1000),        { schedule_month: 'Nov 2026' }),
          Object.assign(SENT('B5', 'blanket_spray', 1000), { schedule_month: 'Dec 2026' }),
          Object.assign(SENT('B4', 'lining', 1000),        { schedule_month: null }),
        ],
      };
      const plotsOn = (sec) => Array.isArray(sec)
        ? [...new Set(sec.map(r => r.plot))].sort() : sec;
      const jobsOn = (sec, plot) => Array.isArray(sec)
        ? sec.filter(r => r.plot === plot && r.qty !== '—').map(r => r.work).sort() : sec;

      const nov = await boot(browser, freshDb(MONTHS), { month: '2026-11' });
      const sNov = await ev(nov.page, SECTION);
      check('B9 is a December send, so the November sheet does NOT list it',
            plotsOn(sNov), ['B4', 'B5']);
      check('and B5, sent in two months, shows only the job sent in November',
            jobsOn(sNov, 'B5'), ['Lining & Arranging Polybag 15" x 18"']);
      yes('a job sent in another month reads as a dash, and its hover says where',
          await ev(nov.page, () => {
            const h = document.getElementById('tp-send-section');
            return [...h.querySelectorAll('tbody td')]
              .some(td => /Dec 2026/.test(td.querySelector('span[title]')
                ? td.querySelector('span[title]').getAttribute('title') : ''));
          }));
      /* THE CONTROL. Not scoped, on purpose: the index is per month. */
      await ev(nov.page, () => { tpAddToggle(); tpAddPlot('B9'); });
      await nov.page.waitForTimeout(400);
      check('and the Add panel in November still refuses every B9 job that went in December',
            (await ev(nov.page, ADDROWS) || [])
              .filter(r => r.shut).map(r => r.work).sort(),
            ['Blanket Spray', 'Lining & Arranging Polybag 15" x 18"',
             'Polybag Filling 15" x 18"']);
      await nov.page.close();

      const dec = await boot(browser, freshDb(MONTHS), { month: '2026-12' });
      const sDec = await ev(dec.page, SECTION);
      check('and the December sheet is where B9 is',
            plotsOn(sDec), ['B4', 'B5', 'B9']);
      check('with B5 showing the job sent in December and not the one sent in November',
            jobsOn(sDec, 'B5'), ['Blanket Spray']);
      check('a send naming no month at all is on EVERY month rather than none',
            jobsOn(sDec, 'B4'), ['Lining & Arranging Polybag 15" x 18"']);
      await dec.page.close();

      /* A MONTH WITH NOTHING SENT IS STILL THE MONTH THE ADD PANEL HAS TO BE
         REACHABLE IN -- the bend this section own rule already took. */
      const jan = await boot(browser, freshDb({ nops_transplant_sends: THREE('B9') }),
                             { month: '2027-01' });
      const aJan = await ev(jan.page, ADD);
      check('a month with nothing sent in it draws no rows', (aJan || {}).rows, 0);
      yes('and the card and its one door are still there', (aJan || {}).card && (aJan || {}).open);
      await jan.page.close();
    }

    /* ── 6g · A VERIFIED SHEET SHUTS IT ──────────────────────────────────
       The office, in one line: *"我evrify了就不能add plot 除非unverify"*.

       THE VERIFY STRIP WAS BUILT FOR THE EIGHT SHEETS AND THIS SECTION NEVER
       JOINED IT. Every other writer on them asks `wrAllows()`; this one asked
       only the permission, and nothing painted it either -- `#tp-send-section`
       is a SIBLING of the table in the markup, so `.wr-shut` never reached it
       and the Add button looked live because it was.

       EVERY CHECK HERE IS A PAIR, AND THE CONTROL COMES FIRST. An unverified
       sheet must still send, still pair, still carry a pressable door -- or a
       build that simply refused everything, or one that drew nothing at all,
       passes the whole section. The four that pass on BOTH builds are those
       controls; that is what they are for.

       MEASURED, NEVER READ OFF THE CLASS. `plot_maintenance_styles.css` is
       the page own stylesheet and is served from localhost, so the computed
       `pointer-events` is the honest question: a class says what somebody
       meant, a dead pointer is what the office finger meets. */
    console.log('\n-- 6g - A VERIFIED SHEET SHUTS IT: 我evrify了就不能add plot --');
    {
      const VER = (sheet, scope) => ({ month: BOOT_YM, sheet, scope,
        verified_by: 'esther@mjmnursery.com', verified_at: '2026-12-20T02:00:00Z' });
      /* B9 sent, plus an arrival, so the pairing chips are on the row as well
         as the Add door -- both are writes and both have to be asked. */
      const SENT9 = () => freshDb({
        nops_transplant_sends: THREE('B9'),
        shared_inventory_logs: [...LEDGER.map(r => Object.assign({}, r)),
          { plot_name: 'B9', batch_name: '280', quantity_change: -800,
            transaction_type: 'Transplanted', transaction_date: '2027-01-15' }],
      });
      const SHUT9 = (sheet, scope) => Object.assign(SENT9(),
        { mjmnpayroll_verifications: [VER(sheet || 'workrec:transplanting', scope || 'BNN')] });
      /* The door as a finger meets it: drawn, and can it be pressed. */
      const DOOR = () => {
        const b = document.querySelector('#tp-send-section #tp-add-open');
        if (!b) return 'no Add button on the section';
        const cs = getComputedStyle(b);
        return { dead: cs.pointerEvents === 'none', dim: Number(cs.opacity) < 0.9 };
      };
      const WROTE = () => (window.__WRITES || [])
        .filter(w => /nops_transplant/.test(w[1])).map(w => w[0] + ' ' + w[1]);
      /* THE SECTION OWN TABLE, with the Add panel left out. `SECTION` reads
         every tbody row of the section, and the panel is a table too -- so on
         a build that still draws it this check would report eight rows and
         read as the TABLE having changed, which is a control failing for a
         reason it is not about. */
      const TABLE = (want) => {
        const h = document.getElementById('tp-send-section');
        if (!h) return 'no #tp-send-section on the page';
        const first = (el) => { const n = el && el.childNodes[0];
          return ((n && n.nodeType === 3 ? n.textContent : (el || {}).textContent) || '').trim(); };
        let plot = '';
        return [...h.querySelectorAll('tbody tr')]
          .filter(tr => !tr.closest('#tp-add-panel'))
          .map(tr => { const c = [...tr.children];
            if (c[0] && c[0].hasAttribute('rowspan')) plot = first(c[0]);
            return { plot, line: first(c[c.length - 3]) + ' ' + first(c[c.length - 2]) }; })
          /* NAMED BY PLOT, because the console press above LANDS on a build
             with no gate: B7 then has rows of its own and this control would
             fail for that rather than for the table having changed. */
          .filter(r => r.plot === want).map(r => r.line);
      };

      /* A REAL PRESS, with a job ticked and a figure on it. Asked of a plot
         with nothing sent, because `tpAddGo` skips a job that has gone -- so
         the first version of this, which ticked nothing, was refused for
         having nothing ticked and passed on BOTH builds saying nothing. */
      const TRY = () => { _tpAdd = { open: true, plot: 'B7',
        jobs: { blanket_spray: { on: true, qty: '500' } } }; tpAddGo(); };
      const WENT = () => (window.__DB.nops_transplant_sends || [])
        .filter(r => r.plot_name === 'B7').map(r => r.work_type + ':' + r.qty);

      /* ── the door ─────────────────────────────────────────────────── */
      const open = await boot(browser, SENT9());
      check('CONTROL - an open sheet carries a door that can be pressed',
            await ev(open.page, DOOR), { dead: false, dim: false });
      await ev(open.page, TRY);
      await open.page.waitForTimeout(700);
      check('CONTROL - and the send goes in', await ev(open.page, WENT), ['blanket_spray:500']);
      await open.page.close();

      const shut = await boot(browser, SHUT9());
      check('a verified sheet carries the same door, greyed and dead',
            await ev(shut.page, DOOR), { dead: true, dim: true });

      /* ── the gate, called straight out of the console ──────────────── */
      await ev(shut.page, TRY);
      await shut.page.waitForTimeout(700);
      check('and the same press from the console sends nothing', await ev(shut.page, WENT), []);
      check('nothing whatever was written', await ev(shut.page, WROTE), []);
      yes('the refusal names the sheet and the way back',
          (shut.dialogs || []).some(d => /Transplanting/i.test(d) && /Unlock/i.test(d)));

      /* NOT DRAWN, never merely greyed: `.wr-shut` takes the pointer off
         Cancel, so a greyed panel is a form nobody can leave. */
      await ev(shut.page, () => { _tpAdd = { open: true, plot: 'B9', jobs: {} };
                                  renderTransplantSend(); });
      await shut.page.waitForTimeout(400);
      yes('the Add panel is not drawn at all on a verified sheet',
          !(await ev(shut.page, ADD) || {}).panel);

      /* ── the pairing ──────────────────────────────────────────────── */
      check('the chip is still DRAWN -- it says which delivery, and the row does not',
            await ev(shut.page, CHIPS), [{ text: '280 · 800', on: false, drag: false }]);
      yes('and the plot cell is no longer a drop target',
          await ev(shut.page, () =>
            !document.querySelector('#tp-send-section td[ondrop^="tpPairDrop"]')));
      await ev(shut.page, () => { tpPairBatch('B9', '280'); });
      await shut.page.waitForTimeout(700);
      check('pairing from the console writes nothing either', await ev(shut.page, WROTE), []);

      /* ── what must NOT change ──────────────────────────────────────── */
      /* ALL FOUR ROWS, the dash on transplanting included: a signed-off month
         is a thing people go on reading, so only the controls are dimmed. */
      check('CONTROL - the table is still every row and every figure',
            await ev(shut.page, TABLE, 'B9'),
            ['Blanket Spray 1,000', 'Lining & Arranging Polybag 15" x 18" 1,000',
             'Polybag Filling 15" x 18" 1,000',
             'Transplanting (Hy Plug to big polybag) —']);

      check('no page error', shut.errs, []);
      await shut.page.close();

      /* ── 除非unverify ──────────────────────────────────────────────────
         ON A PAGE OF ITS OWN, because the console presses above LAND on a
         build with no gate: the chip comes back paired there and this check
         would fail for that rather than for the unlock. A cascade is honest
         and it is not what this one is about. */
      const back = await boot(browser, SHUT9());
      await ev(back.page, () => unverifyWorkRec());
      await back.page.waitForFunction(
        () => !(window.__DB.mjmnpayroll_verifications || []).length, { timeout: 8000 }).catch(() => {});
      await back.page.waitForTimeout(500);
      check('Unlock puts the door back', await ev(back.page, DOOR), { dead: false, dim: false });
      check('and the gesture with it',
            await ev(back.page, CHIPS), [{ text: '280 · 800', on: false, drag: true }]);
      check('no page error on the unlock', back.errs, []);
      await back.page.close();

      /* ── IT IS THIS SHEET AND THIS NURSERY, and nothing wider ──────── */
      const other = await boot(browser, SHUT9('workrec:pd', 'BNN'));
      check('CONTROL - another SHEET verified leaves this one open',
            await ev(other.page, DOOR), { dead: false, dim: false });
      await other.page.close();

      const away = await boot(browser, SHUT9('workrec:transplanting', 'UNN1'));
      check('CONTROL - and another NURSERY verified leaves this one open',
            await ev(away.page, DOOR), { dead: false, dim: false });
      await away.page.close();

      /* FAIL OPEN. A lock module that could not read its tables answers no
         verification, so the section is exactly what it was. */
      const blind = await boot(browser, Object.assign(SHUT9(),
        { __MISSING: ['mjmnpayroll_month_locks', 'mjmnpayroll_lock_days',
                      'mjmnpayroll_verifications'] }));
      check('a lock that cannot be read shuts nothing',
            await ev(blind.page, DOOR), { dead: false, dim: false });
      await blind.page.close();
    }

    /* ── 7 · THE SOURCE ──────────────────────────────────────────────── */
    console.log('\n-- 7 - THE RULES THAT MUST NOT DRIFT --');
    const S = read('nursery_ops', 'plot_maintenance_script.js');
    const P = read('..', 'Barcode_Counter', 'src', 'modules', 'maintenance', 'transplantData.js');
    /* EVERY SOURCE READ ANSWERS A SENTENCE WHERE THE RULE IS ABSENT: a bare
       `.replace` on an unmatched group takes the whole file down. */
    const one = (src, re) => { const m = src.match(re); return m ? m[1] : 'NOT IN THE FILE'; };
    check('a plot is offered all four jobs, derived from TP_JOBS',
          one(S, /TP_ADD_JOBS\s*=\s*(.*)$/m).indexOf('TP_JOBS') >= 0, true);
    /* THE LEDGER DOOR LEFT NO DECLARATION BEHIND. A half-removal that keeps a
       const is how it comes back. */
    check('TP_SEND_JOBS is gone', /TP_SEND_JOBS\s*=/.test(S), false);
    check('TP_SEND_FROM is gone', /TP_SEND_FROM\s*=/.test(S), false);
    check('and so are the sign-off readers it needed',
          /function tpSignoffIndex|function tpRowSigned/.test(S), false);
    yes('both sides name the same table',
        /nops_transplant_sends/.test(S) && /nops_transplant_sends/.test(P));
    yes('the one writer is behind the tp_crew tick',
        /tpAddGo:\s*'tp_crew'/.test(S));
    no('and the toggle is NOT, so a refusal cannot trap somebody in the panel',
       /tpAddToggle:\s*'tp_crew'/.test(S));
    yes('the SQL that makes the table ships with it',
        fs.existsSync(path.join(__dirname, '..', 'shared', 'RUN_ME_transplant_sends.sql')));

    /* ── 8 · THE PHONE, WHOSE RULES DID NOT MOVE ─────────────────────── */
    console.log('\n-- 8 - THE BOARD READS A SEND THE SAME WAY IT ALWAYS DID --');
    const PEND = read('..', 'Barcode_Counter', 'src', 'components', 'verify', 'pending.js');
    const vm = require('vm');
    const grab = (name) => {
      const at = PEND.indexOf('export function ' + name);
      if (at < 0) return null;
      let d = 0;
      for (let i = PEND.indexOf('{', at); i < PEND.length; i++) {
        if (PEND[i] === '{') d++;
        else if (PEND[i] === '}' && --d === 0) return PEND.slice(at, i + 1).replace(/^export /, '');
      }
      return null;
    };
    const ctx = { TRANSPLANT_JOBS: [
      { key: 'blanket_spray' }, { key: 'lining' }, { key: 'polybag_fill' }, { key: 'transplanting' }] };
    vm.createContext(ctx);
    const src = [
      PEND.match(/^const batchKey = .*$/m) ? PEND.match(/^const batchKey = .*$/m)[0] : '',
      PEND.match(/^const batchList = .*$/m) ? PEND.match(/^const batchList = .*$/m)[0] : '',
      grab('missingJobs') || 'function missingJobs(){ return "NOT IN THE FILE"; }',
      grab('owedQty') || '', grab('owedBatches') || '',
      grab('owedForJob') || 'function owedForJob(){ return "NOT IN THE FILE"; }',
      ';globalThis.__m = missingJobs; globalThis.__o = owedForJob;',
    ].join('\n');
    try { vm.runInContext(src, ctx); } catch (e) { /* reported by the checks below */ }
    const mj = ctx.__m, of = ctx.__o;

    /* A FIGURE CAN STILL MOVE -- a row keyed straight into the table, or a
       correction the day the office asks for one -- so the board rule stays
       and this is what says it still works. */
    const RECS = [{ plot_name: 'B6', work_type: 'lining', source_qty: 9345, batch_name: '275, 277, 278' }];
    const ROW = { plot: 'B6', qty: 9345, batches: ['275', '277', '278'], byBatch: {},
                  sent: { lining: 9145 }, onlyJobs: ['blanket_spray', 'lining', 'polybag_fill'] };
    check('a job whose sent figure moved is owed again',
          typeof mj === 'function'
            ? mj('B6', RECS, ROW.batches, ROW.onlyJobs, ROW.sent).map(j => j.key)
            : 'missingJobs is NOT IN THE FILE',
          ['blanket_spray', 'lining', 'polybag_fill']);
    check('and it is owed the DIFFERENCE, never the whole figure again',
          typeof of === 'function' ? of(ROW, RECS, 'lining').qty : 'owedForJob is NOT IN THE FILE', -200);
    check('a job whose figures agree is not owed',
          typeof mj === 'function'
            ? mj('B6', [{ plot_name: 'B6', work_type: 'lining', source_qty: 9145, batch_name: '275, 277, 278' }],
                 ROW.batches, ROW.onlyJobs, ROW.sent).map(j => j.key)
            : 'missingJobs is NOT IN THE FILE',
          ['blanket_spray', 'polybag_fill']);

    console.log('\n-- 8b - AND WHEN THE SEEDLINGS DO COME, ONLY TRANSPLANTING --');
    /* The office third sentence: *"该plot的下一次出现 确实transplant了的话 FC
       那边只会收到transplant（就是上个月没被claim的工作）"*.

       NOTHING WAS BUILT FOR THIS. It falls out of two rules that were already
       there, which is why the send has to carry no batch. */
    const HAND = [
      { plot_name: 'B7', work_type: 'blanket_spray', source_qty: 1000, batch_name: null },
      { plot_name: 'B7', work_type: 'lining',        source_qty: 1000, batch_name: null },
      { plot_name: 'B7', work_type: 'polybag_fill',  source_qty: 1000, batch_name: null },
    ];
    const SENT3 = { blanket_spray: 1000, lining: 1000, polybag_fill: 1000 };
    check('with no seedlings yet, the three are recorded and nothing is owed',
          typeof mj === 'function'
            ? (mj('B7', HAND, [], ['blanket_spray', 'lining', 'polybag_fill'], SENT3) || []).map(j => j.key)
            : 'missingJobs is NOT IN THE FILE',
          []);
    check('batch 280 lands and ONLY transplanting is owed',
          typeof mj === 'function'
            ? (mj('B7', HAND, ['280'], null, SENT3) || []).map(j => j.key)
            : 'missingJobs is NOT IN THE FILE',
          ['transplanting']);
    /* THE CONTROL, and the two checks above mean nothing without it: the same
       arrival on a plot whose prep records name a batch of their own IS owed
       again -- that is the second-delivery rule, which this must not have
       turned off. */
    const NAMED = HAND.map(r => Object.assign({}, r, { batch_name: '279' }));
    check('a prep record that names another batch is still owed again',
          typeof mj === 'function'
            ? (mj('B7', NAMED, ['280'], null, SENT3) || []).map(j => j.key)
            : 'missingJobs is NOT IN THE FILE',
          ['blanket_spray', 'lining', 'polybag_fill', 'transplanting']);

    /* ── 8c · WHAT THE PAIRING BUYS, ON THE PHONE OWN RULE ────────────
       A batchless record covers EVERY batch, for ever. That is right while
       nobody can say which delivery the bags were filled for, and it is the
       hole: the SECOND delivery into that plot is a second filling and a
       second lining, and nobody would ever be asked to record them.

       The pairing is what shuts it, and this is driven through the SHIPPED
       missingJobs rather than claimed -- the office writes a batch on the
       office page and the consequence is entirely the phone's. */
    console.log('\n-- 8c - AND THE SECOND DELIVERY IS ASKED AGAIN --');
    const PAIRED = HAND.map(r => Object.assign({}, r, { batch_name: '280' }));
    check('BEFORE pairing, a second delivery asks for NOTHING but transplanting',
          typeof mj === 'function'
            ? (mj('B7', HAND, ['280', '281'], null, SENT3) || []).map(j => j.key)
            : 'missingJobs is NOT IN THE FILE',
          ['transplanting']);
    check('AFTER pairing, 281 asks for its own filling and lining — three crews',
          typeof mj === 'function'
            ? (mj('B7', PAIRED, ['280', '281'], null, SENT3) || []).map(j => j.key)
            : 'missingJobs is NOT IN THE FILE',
          ['blanket_spray', 'lining', 'polybag_fill', 'transplanting']);
    /* AND IT DOES NOT TURN THE FIRST DELIVERY BACK ON. Pairing says which
       delivery the bags were for; 280 on its own is still answered. */
    check('and 280 on its own is still finished',
          typeof mj === 'function'
            ? (mj('B7', PAIRED, ['280'], null, SENT3) || []).map(j => j.key)
            : 'missingJobs is NOT IN THE FILE',
          ['transplanting']);
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
