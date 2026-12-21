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
const THIS_MONTH = monthLabel(new Date());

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
      const st = { eqs: [], single: false, op: 'select' };
      const tbl = () => (window.__DB[table] || (window.__DB[table] = []));
      const match = (r) => st.eqs.every(([c, v]) => String(r[c]) === String(v));
      const run = () => {
        if ((window.__DB.__MISSING || []).includes(table))
          return { data: null, error: { message: 'relation "' + table + '" does not exist' } };
        const o = tbl().filter(match);
        return st.single ? { data: o[0] || null, error: null } : { data: o, error: null };
      };
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => Promise.resolve(run()).then(a, b);
        if (p === 'eq') return (c, v) => { st.eqs.push([c, v]); return q; };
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
  let plot = '';
  return rows.map(tr => {
    const td = [...tr.children];
    let i = 0;
    /* THE FIRST TEXT NODE, not the cell. A build where the plot cell also
       carries a batch list or a mark reads `B6\n275, 277, 278` out of
       textContent, and an equality check against 'B6' then passes for the
       wrong reason -- which is the trap this file own header warns about, and
       it caught exactly that on the previous build. */
    if (td[0] && td[0].hasAttribute('rowspan')) {
      const first = td[0].childNodes[0];
      plot = (first && first.textContent ? first.textContent : td[0].textContent).trim();
      i = 1;
    }
    const cell = (k) => ((td[k] || {}).textContent || '').trim().split('\n')[0].trim();
    return { plot, work: cell(i), qty: cell(i + 1), month: cell(i + 2) };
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
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
