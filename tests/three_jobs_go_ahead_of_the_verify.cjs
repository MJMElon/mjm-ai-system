/* THE THREE BAG JOBS GO AHEAD OF THE VERIFY.
 *
 * A transplant reaches the FC Portal once its Tab 3 line is SIGNED, which is
 * right for the transplanting job -- the drone count is what the signature is
 * about. It is wrong for the other three: blanket spray, lining and polybag
 * filling are priced BY THE BAG (the office own Piece Rate table says Bag on
 * all three and Seedling on the fourth) and the bags are filled and lined
 * before anybody counts anything. The crew has to be paid this month.
 *
 * The office:
 *   "一旦admin填进去了图一 (图二假设我还没填) 图三这里要show admin填了我还没填
 *    的plot ... 如果是我填了的照常直接flow过去FC portal"
 *   "三个工都要, blanket spray 也要"
 *   "排除" (Premium Care, a holding tray, is not a field plot)
 *   "admin那边如果有换到别的号码 这里就要detect到 然后一个感叹号说 号码变了
 *    问我需要改吗"
 *
 * THE FIXTURE IS B6 OWN NUMBERS, read off the live ledger on 21 Dec 2026:
 * batches 275 (257) + 277 (8,464) + 278 (624) = 9,345, keyed 10 Dec 2026 and
 * not signed off. U6 is the control -- 6,118 and SIGNED, so it flows by
 * itself and must NOT be in this section.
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

/* EVERY READER IS GUARDED. On the build before this section exists none of
   these functions is defined, and an unguarded evaluate throws out of the
   whole file -- every check under it never asked, which proves nothing about
   what the previous build did. */
const ev = async (page, fn, arg) => {
  try { return await page.evaluate(fn, arg); }
  catch (e) { return 'threw: ' + String(e.message || e).split('\n')[0]; }
};

const MONTH_ABBR = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const monthLabel = (d) => `${MONTH_ABBR[d.getMonth()]} ${d.getFullYear()}`;
const THIS_MONTH = monthLabel(new Date());

/* B6 as the ledger actually holds it, plus the two controls. */
const B6 = [
  { plot_name: 'B6', batch_name: '275', quantity_change: -257,  transaction_type: 'Transplanted', transaction_date: '2026-12-10' },
  { plot_name: 'B6', batch_name: '277', quantity_change: -8464, transaction_type: 'Transplanted', transaction_date: '2026-12-10' },
  { plot_name: 'B6', batch_name: '278', quantity_change: -624,  transaction_type: 'Transplanted', transaction_date: '2026-12-10' },
];
const LEDGER = [
  ...B6,
  /* SIGNED, so it flows by itself and is NOT in this section. */
  { plot_name: 'B4', batch_name: '270', quantity_change: -6118, transaction_type: 'Transplanted', transaction_date: '2026-12-02' },
  /* A HOLDING TRAY. Nothing is lined or filled here. */
  { plot_name: 'PREMIUM CARE', batch_name: '275', quantity_change: -257, transaction_type: 'Transplanted', transaction_date: '2026-12-06' },
  /* ANOTHER NURSERY: unsigned, but not this sheet. */
  { plot_name: 'U13', batch_name: '279', quantity_change: -2000, transaction_type: 'Transplanted', transaction_date: '2026-12-08' },
  /* BEFORE THE FLOOR. A plot finished long before this screen existed is not
     a plot anybody is about to send. */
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
  /* The section reads on its own and redraws; give that one settle. */
  await page.waitForFunction(() => {
    const h = document.getElementById('tp-send-section');
    return !!h && (h.innerHTML.length > 0 || window.__sendSettled);
  }, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  return { page, errs, dialogs };
}

/* The section as a person reads it: one entry per drawn row. */
const SECTION = () => {
  const h = document.getElementById('tp-send-section');
  if (!h) return 'no #tp-send-section on the page';
  const rows = [...h.querySelectorAll('tbody tr')];
  if (!rows.length) return [];
  let plot = '';
  return rows.map(tr => {
    const td = [...tr.children];
    let i = 0;
    /* The plot NAME, which is the first text node: the cell can also carry
       its batches and an added-by-hand mark, each in a div of its own. */
    if (td[0] && td[0].hasAttribute('rowspan')) { plot = (td[0].childNodes[0] || {}).textContent
      ? td[0].childNodes[0].textContent.trim() : td[0].textContent.trim(); i = 1; }
    const box = tr.querySelector('input[type=checkbox]');
    return {
      plot,
      work: (td[i] || {}).textContent ? td[i].textContent.trim() : '',
      qty: (td[i + 1] || {}).textContent ? td[i + 1].textContent.trim().split('\n')[0].trim() : '',
      box: !box ? 'none' : (box.disabled ? 'grey' : 'live'),
      warn: /figure changed/i.test(tr.textContent),
    };
  });
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  try {
    /* ── 1 · WHICH PLOTS ARE ON IT ───────────────────────────────────── */
    console.log('\n-- 1 - ADMIN KEYED IT AND THE CHECKER HAS NOT SIGNED IT --');
    let { page, errs } = await boot(browser, freshDb());
    check('the page threw nothing', errs, []);

    let sec = await ev(page, SECTION);
    const plots = Array.isArray(sec) ? [...new Set(sec.map(r => r.plot))] : sec;
    check('B6 is on the section, and nothing else of BNN is', plots, ['B6']);
    no('the SIGNED plot is not — it flows by itself',
       Array.isArray(sec) && sec.some(r => r.plot === 'B4'));
    no('the holding tray is not — the office: 排除',
       Array.isArray(sec) && sec.some(r => /premium/i.test(r.plot)));
    no('another nursery plot is not on this sheet',
       Array.isArray(sec) && sec.some(r => r.plot === 'U13'));
    no('a plot from before the floor is not',
       Array.isArray(sec) && sec.some(r => r.plot === 'B8'));

    console.log('\n-- 2 - THREE JOBS, AND THE FOURTH IS NOT ONE OF THEM --');
    const works = Array.isArray(sec) ? sec.map(r => r.work) : sec;
    check('blanket spray, lining and polybag filling — the office: 三个工都要',
          Array.isArray(works) ? works.length : works, 3);
    yes('blanket spray is there', Array.isArray(works) && works.some(w => /blanket/i.test(w)));
    yes('lining is there',        Array.isArray(works) && works.some(w => /lining/i.test(w)));
    yes('polybag filling is there', Array.isArray(works) && works.some(w => /polybag fill/i.test(w)));
    no('TRANSPLANTING is NOT — that is what the drone count is for',
       Array.isArray(works) && works.some(w => /hy plug|memindah/i.test(w)));

    console.log('\n-- 3 - THE FIGURE IS THE ADMIN OWN, NEVER TYPED HERE --');
    check('every row carries B6 own 9,345',
          Array.isArray(sec) ? [...new Set(sec.map(r => r.qty))] : sec, ['9,345']);
    no('there is no box to type a quantity into',
       await ev(page, () => !!document.querySelector('#tp-send-section input[type=number], #tp-send-section input[type=text]')));

    /* ── 4 · THE PRESS ──────────────────────────────────────────────── */
    console.log('\n-- 4 - TICK TWO, CONFIRM SEND --');
    await ev(page, () => {
      const b = [...document.querySelectorAll('#tp-send-section .tp-send-box')];
      b.forEach(x => { x.checked = false; });
      b.filter(x => /lining|polybag/.test(x.dataset.id)).forEach(x => { x.checked = true; });
    });
    await ev(page, () => tpSendConfirm());
    await page.waitForTimeout(900);
    const sent = await ev(page, () => (window.__DB.nops_transplant_sends || [])
      .map(r => [r.plot_name, r.work_type, Number(r.qty), r.schedule_month, r.nursery_name]));
    check('two rows went in, at the admin figure, under this month', sent,
          [['B6', 'lining', 9345, THIS_MONTH, 'BNN'],
           ['B6', 'polybag_fill', 9345, THIS_MONTH, 'BNN']]);
    no('nothing was written to the records table — a send pays nobody',
       await ev(page, () => (window.__DB.nops_transplant_field_records || []).length > 0));

    console.log('\n-- 5 - A SENT JOB IS GREY AND CANNOT BE SENT AGAIN --');
    sec = await ev(page, SECTION);
    const state = Array.isArray(sec)
      ? Object.fromEntries(sec.map(r => [r.work.replace(/\s+/g, ' ').slice(0, 14), r.box])) : sec;
    check('the two that went are grey, the one left is live', state, {
      'Blanket Spray': 'live',
      'Lining & Arran': 'grey',
      'Polybag Fillin': 'grey',
    });
    yes('and the grey ones say which month they were paid in',
        await ev(page, () => {
          const d = [...document.querySelectorAll('#tp-send-section input:disabled')];
          return d.length === 2 && d.every(x => /already sent and paid/i.test(x.title || ''));
        }));

    /* ── 6 · THE ADMIN MOVES THE FIGURE ─────────────────────────────── */
    console.log('\n-- 6 - THE ADMIN CHANGES TAB 3, AND THIS SAYS SO --');
    /* 9,345 becomes 9,145: the admin corrects batch 278 from 624 to 424. */
    await ev(page, () => {
      const r = (window.__DB.shared_inventory_logs || [])
        .find(x => x.plot_name === 'B6' && x.batch_name === '278');
      if (r) r.quantity_change = -424;
    });
    await ev(page, async () => { await tpSendLoad(true); renderTransplantSend(); });
    await page.waitForTimeout(600);
    sec = await ev(page, SECTION);
    const warned = Array.isArray(sec) ? sec.filter(r => r.warn).map(r => r.work.slice(0, 6)) : sec;
    check('the two SENT jobs raise it; the one not yet sent simply reads the new figure',
          warned, ['Lining', 'Polyba']);
    yes('and it names both numbers',
        await ev(page, () => /9,345/.test(document.getElementById('tp-send-section').textContent)
                          && /9,145/.test(document.getElementById('tp-send-section').textContent)));

    console.log('\n-- 7 - FOLLOWING IT WRITES THE DIFFERENCE, AND LEAVES THE PAID MONTH ALONE --');
    /* The conductor recorded both jobs at 9,345 last month, and the office
       agreed them. That is the state a correction has to be safe against. */
    await ev(page, (m) => {
      const crew = [{ name: 'Haerul', qty: null }, { name: 'Wina', qty: null }];
      window.__DB.nops_transplant_field_records = [
        { id: 11, plot_name: 'B6', work_type: 'lining', jenis: 'Menyusun dan mengatur polibeg 15" X 18"',
          nursery_name: 'BNN', batch_name: '275, 277, 278', schedule_month: m,
          source_qty: 9345, workers: crew, work_date: '2026-11-20', checked_at: '2026-11-30' },
        { id: 12, plot_name: 'B6', work_type: 'polybag_fill', jenis: 'Mengisi polibeg 15" X 18"',
          nursery_name: 'BNN', batch_name: '275, 277, 278', schedule_month: m,
          source_qty: 9345, total_qty: 9345, work_date: '2026-11-20', checked_at: '2026-11-30',
          workers: [{ name: 'Haerul', qty: 5000 }, { name: 'Wina', qty: 4345 }] },
      ];
    }, 'Nov 2026');

    const before = await ev(page, () => (window.__DB.nops_transplant_sends || [])
      .map(r => [r.work_type, Number(r.qty), r.schedule_month]));
    await ev(page, () => tpSendFollow('B6|lining'));
    await page.waitForTimeout(1200);
    const after = await ev(page, () => (window.__DB.nops_transplant_sends || [])
      .map(r => [r.work_type, Number(r.qty), r.schedule_month]));
    check('a -200 row is ADDED under this month', after,
          [...before, ['lining', -200, THIS_MONTH]]);
    yes('the row that was already paid is untouched',
        JSON.stringify(after.slice(0, before.length)) === JSON.stringify(before));
    check('so the job now stands at the admin own figure',
          await ev(page, () => (window.__DB.nops_transplant_sends || [])
            .filter(r => r.work_type === 'lining')
            .reduce((n, r) => n + Number(r.qty), 0)), 9145);

    console.log('\n-- 7b - AND THE MONEY FOLLOWS: 平除的就除, 手填的送回给FC --');
    check('a correction record is written for lining: the SAME crew, -200, this month',
          await ev(page, () => (window.__DB.nops_transplant_field_records || [])
            .filter(r => r.work_type === 'lining' && Number(r.source_qty) < 0)
            .map(r => [r.plot_name, Number(r.source_qty), r.schedule_month,
                       (r.workers || []).map(w => w.name)])),
          [['B6', -200, THIS_MONTH, ['Haerul', 'Wina']]]);
    check('the record that was already paid is untouched',
          await ev(page, () => { const r = (window.__DB.nops_transplant_field_records || [])
            .find(x => x.id === 11); return r ? [Number(r.source_qty), r.schedule_month, r.checked_at] : 'gone'; }),
          [9345, 'Nov 2026', '2026-11-30']);
    yes('and the correction is NOT pre-agreed — the office still has to Check it',
        await ev(page, () => (window.__DB.nops_transplant_field_records || [])
          .filter(r => Number(r.source_qty) < 0).every(r => !r.checked_at)));

    await ev(page, () => tpSendFollow('B6|polybag_fill'));
    await page.waitForTimeout(1200);
    no('polybag filling writes NO record — whose figure moves is the conductor own answer',
       await ev(page, () => (window.__DB.nops_transplant_field_records || [])
         .some(r => r.work_type === 'polybag_fill' && Number(r.source_qty) < 0)));
    check('its send row is there all the same, so his board asks him for it',
          await ev(page, () => (window.__DB.nops_transplant_sends || [])
            .filter(r => r.work_type === 'polybag_fill').map(r => Number(r.qty))),
          [9345, -200]);
    await page.close();

    console.log('\n-- 7c - AND THE PHONE ASKS FOR EXACTLY THAT DIFFERENCE --');
    /* The shipped board rule, driven over the state section 7 leaves behind.
       A job recorded at 9,345 against a send that now totals 9,145 is owed
       again, for -200 and not for 9,145. */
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

    /* ── 8 · THE GATES ──────────────────────────────────────────────── */
    console.log('\n-- 8 - WHO MAY SEND, AND A DATABASE THAT HAS NOT HAD THE FILE RUN --');
    let b2 = await boot(browser, freshDb(), {
      perms: { modules: { nursery_ops: 'normal' },
               nursery_ops_actions: { maintenance: { tp_crew: false } } } });
    const boxes = await ev(b2.page, () => [...document.querySelectorAll('#tp-send-section .tp-send-box')]
      .map(x => x.disabled));
    yes('a login without the tick gets no live tickbox',
        Array.isArray(boxes) && boxes.length > 0 && boxes.every(Boolean));
    await ev(b2.page, () => { const b = document.querySelector('#tp-send-section .tp-send-box');
                              if (b) b.disabled = false, b.checked = true; });
    await ev(b2.page, () => tpSendConfirm());
    await b2.page.waitForTimeout(600);
    check('and calling the writer straight out of the console still writes nothing',
          await ev(b2.page, () => (window.__DB.nops_transplant_sends || []).length), 0);
    await b2.page.close();

    let b3 = await boot(browser, freshDb({ __MISSING: ['nops_transplant_sends'] }));
    yes('with the table absent the section still draws the plot',
        await ev(b3.page, () => /B6/.test((document.getElementById('tp-send-section') || {}).textContent || '')));
    yes('and says which file to run',
        await ev(b3.page, () => /RUN_ME_transplant_sends\.sql/.test(
          (document.getElementById('tp-send-section') || {}).textContent || '')));
    await b3.page.close();

    /* ── 9 · THE SOURCE ─────────────────────────────────────────────── */
    console.log('\n-- 9 - THE RULES THAT MUST NOT DRIFT --');
    const S = read('nursery_ops', 'plot_maintenance_script.js');
    const P = read('..', 'Barcode_Counter', 'src', 'modules', 'maintenance', 'transplantData.js');
    /* EVERY SOURCE READ ANSWERS A SENTENCE WHERE THE RULE IS ABSENT. On the
       build before this section exists none of these constants is there, and
       a bare `.replace` on an unmatched group takes the whole file down --
       the house trap, which leaves every check above it unreported. */
    const one = (src, re) => { const m = src.match(re); return m ? m[1] : 'NOT IN THE FILE'; };
    check('the office floor is the same date the phone counts from',
          one(S, /TP_SEND_FROM\s*=\s*'([\d-]+)'/),
          one(P, /TRANSPLANT_FLOW_FROM\s*=\s*'([\d-]+)'/));
    check('the office sends exactly three jobs, and transplanting is not one',
          one(S, /TP_SEND_JOBS\s*=\s*\[([^\]]*)\]/).replace(/['\s]/g, '').split(','),
          ['blanket_spray', 'lining', 'polybag_fill']);
    yes('both sides name the same table',
        /nops_transplant_sends/.test(S) && /nops_transplant_sends/.test(P));
    yes('the writer is behind the tp_crew tick',
        /tpSendConfirm:\s*'tp_crew'/.test(S) && /tpSendFollow:\s*'tp_crew'/.test(S));
    yes('the SQL that makes the table ships with it',
        fs.existsSync(path.join(__dirname, '..', 'shared', 'RUN_ME_transplant_sends.sql')));
    check('a plot added by hand is offered all four jobs',
          one(S, /TP_ADD_JOBS\s*=\s*(.*)$/m).indexOf('TP_JOBS') >= 0, true);

    /* ── 10 · A PLOT WITH NO SEEDLINGS, ADDED BY HAND ────────────────── */
    console.log('\n-- 10 - ADD PLOT - A PLOT THAT NEVER TOOK A SEEDLING --');
    /* The office, once the three-job send had shipped:
         "有一个问题 假如说某个plot 全部工作做了 除了transpalnt 因为pre 没有苗
          那admin怎么填数量?"
         "就算有苗 我们也不知道会出哪一个batch的苗"
         "我想要改成 我在worker activity那边直接是手动加的 Add plot / 选了plot
          就会出现4个工作 可以tick有哪一些工作有做 做几个 最后send 给FC"

       THE FIXTURE IS A MONTH WITH NOTHING OUTSTANDING, which is the whole
       point: B6 is SIGNED here, so the section used to hide itself and there
       was no door at all. A fixture with something outstanding would draw the
       card anyway and every check below would pass on the previous build. */
    const SIGNED_ALL = freshDb({ operation_batch_verifications: [
      { batch_name: '270', stage: 'transplanting' },
      { batch_name: '275', stage: 'transplanting' },
      { batch_name: '277', stage: 'transplanting' },
      { batch_name: '278', stage: 'transplanting' },
    ] });
    let a = await boot(browser, SIGNED_ALL);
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
    check('nothing is outstanding, and the card is still there with its Add button',
          await ev(a.page, ADD), { card: true, open: true, rows: 0, panel: false });

    /* THE CONTROL. A login that may not send sees nothing at all, which is
       what the section has always done when there is nothing outstanding. */
    const b = await boot(browser, SIGNED_ALL,
      { perms: { modules: { nursery_ops: 'normal' },
                 nursery_ops_actions: { maintenance: { tp_crew: false } } } });
    check('a login without the tick gets no section and no Add button',
          await ev(b.page, ADD), { card: false, open: false, rows: 0, panel: false });
    await b.page.close();

    await ev(a.page, () => { tpAddToggle(); });
    await a.page.waitForTimeout(250);
    yes('pressing it opens the panel', (await ev(a.page, ADD)).panel);
    check('and it asks for a plot before anything else',
          await ev(a.page, () => {
            const s = document.getElementById('tp-add-plot');
            return s ? { has: true, picked: s.value, jobs: document.querySelectorAll('#tp-add-panel tbody tr').length }
                     : { has: false };
          }), { has: true, picked: '', jobs: 0 });

    /* B7 IS ON NO LEDGER AT ALL -- no Tab 3 card, no batch, no figure. It is
       in the plot list because Seedling Stock lists it. */
    await ev(a.page, () => { tpAddPlot('B7'); });
    await a.page.waitForTimeout(250);
    const offered = await ev(a.page, () => [...document.querySelectorAll('#tp-add-panel tbody tr')]
      .map(tr => tr.children[0].textContent.trim()));
    check('picking it draws FOUR jobs, the office own 4个工作',
          Array.isArray(offered) ? offered.length : offered, 4);
    yes('and transplanting is one of them, which the ledger half never offers',
        Array.isArray(offered) && offered.some(x => /transplant/i.test(x)));
    yes('each of them takes a quantity, which is the one place a figure is typed',
        await ev(a.page, () => document.querySelectorAll('#tp-add-panel .tp-add-qty').length === 4));

    /* A TICK WITH NO FIGURE IS REFUSED AND NAMED. A job sent at nought opens
       on the conductor board and pays his crew nothing, which is worse than
       not being sent. */
    await ev(a.page, () => { tpAddTick('lining', true); tpAddGo(); });
    await a.page.waitForTimeout(300);
    check('a tick with no quantity writes nothing',
          await ev(a.page, () => (window.__DB.nops_transplant_sends || []).length), 0);
    yes('and it names the job',
        a.dialogs.some(d => /Key a quantity for/i.test(d) && /Lining/i.test(d)));

    /* THE OFFICE OWN PRESS: the three paid by the bag, 1,000 each, and
       transplanting left alone because no seedling ever came. */
    await ev(a.page, () => {
      ['blanket_spray', 'lining', 'polybag_fill'].forEach(k => { tpAddTick(k, true); tpAddQty(k, '1000'); });
      tpAddGo();
    });
    await a.page.waitForTimeout(400);
    const went = await ev(a.page, () => (window.__DB.nops_transplant_sends || [])
      .map(r => [r.plot_name, r.work_type, r.qty, r.batch_name, r.schedule_month]));
    check('the three go in, under this month', went, [
      ['B7', 'blanket_spray', 1000, null, THIS_MONTH],
      ['B7', 'lining',        1000, null, THIS_MONTH],
      ['B7', 'polybag_fill',  1000, null, THIS_MONTH],
    ]);
    /* BOTH OF THESE ASK FOR THE THREE AS WELL, because `[].some` is false and
       `[].every` is true: over a build that wrote nothing they would pass for
       the wrong reason, which is the trap this file own header warns about. */
    yes('and transplanting is not one of them, nothing having been planted',
        went.length === 3 && !went.some(r => r[1] === 'transplanting'));
    /* NO BATCH, and that is not a gap -- it is the office own second sentence
       and the whole reason their third one works. */
    yes('every row carries NO batch',
        went.length === 3 && went.every(r => r[3] === null));

    const onList = await ev(a.page, SECTION);
    check('the plot is now on the list, marked, its three sent and greyed',
          Array.isArray(onList) ? onList.map(r => [r.plot, r.qty, r.box]) : after, [
            ['B7', '1,000', 'grey'], ['B7', '1,000', 'grey'],
            ['B7', '1,000', 'grey'], ['B7', '—', 'none'],
          ]);
    yes('the row says it was added by hand',
        await ev(a.page, () => /added by hand/i.test(
          (document.getElementById('tp-send-section') || {}).textContent || '')));
    /* NEVER A FOLLOW IT ON A HAND-ADDED PLOT. There is no Tab 3 figure to
       follow, so the gap would be minus the whole send -- a button that wipes
       what was paid. */
    no('nothing offers to follow a batch report figure that does not exist',
       await ev(a.page, () => !!document.querySelector('#tp-send-section button[onclick^="tpSendFollow"]')));
    no('and the unsent job has no tickbox, there being no figure to send',
       Array.isArray(onList) && onList.some(r => r.qty === '—' && r.box === 'live'));
    await a.page.close();

    /* ── 10b · AND THE NEXT TIME, THE FC GETS ONLY TRANSPLANTING ─────── */
    console.log('\n-- 10b - WHEN THE SEEDLINGS DO COME --');
    /* The office third sentence: *"该plot的下一次出现 确实transplant了的话 FC
       那边只会收到transplant（就是上个月没被claim的工作）"*.

       NOTHING WAS BUILT FOR THIS. It falls out of two rules that were already
       there, which is why the send has to carry no batch, and this is what
       says so rather than a comment claiming it. */
    const HAND = [
      { plot_name: 'B7', work_type: 'blanket_spray', source_qty: 1000, batch_name: null },
      { plot_name: 'B7', work_type: 'lining',        source_qty: 1000, batch_name: null },
      { plot_name: 'B7', work_type: 'polybag_fill',  source_qty: 1000, batch_name: null },
    ];
    const SENT3 = { blanket_spray: 1000, lining: 1000, polybag_fill: 1000 };
    check('with no seedlings yet, the three are recorded and nothing is owed',
          (mj('B7', HAND, [], ['blanket_spray', 'lining', 'polybag_fill'], SENT3) || []).map(j => j.key),
          []);
    /* Batch 280 arrives and the office signs it, so the plot offers all four
       (onlyJobs null) -- and the three batchless records cover it. */
    check('batch 280 lands and ONLY transplanting is owed',
          (mj('B7', HAND, ['280'], null, SENT3) || []).map(j => j.key),
          ['transplanting']);
    /* THE CONTROL, and the file means nothing without it: the same arrival on
       a plot whose prep records name a batch of their own IS owed again --
       that is the second-delivery rule, and this must not have turned it off. */
    const NAMED = HAND.map(r => Object.assign({}, r, { batch_name: '279' }));
    check('a prep record that names another batch is still owed again',
          (mj('B7', NAMED, ['280'], null, SENT3) || []).map(j => j.key),
          ['blanket_spray', 'lining', 'polybag_fill', 'transplanting']);
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
