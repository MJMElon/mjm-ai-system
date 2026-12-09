/* LOADING SEEDLINGS — INCENTIVE on the Nursery Payroll, and the Rates
   tabs it is set on.

   The office: "make another part below for Loading Seedlings - Incentive,
   pull the data of DO number and include the unit price per seedling", the
   pay "based on percentage ... every person different, based on tenure:
   0-2 FC 0.15% Assistant FC 0.08%; 3-5 FC 0.25% AFC 0.13%; >5 FC 0.35% AFC
   0.18%", and Settings split into Piece Rate / Daily & Monthly Rate /
   Incentive with Machinery removed.

   Drives the REAL page. Run with a static server on 8777. */
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
const checkTrue = (name, got) => check(name, !!got, true);

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const _now = new Date();
const YM    = `${_now.getFullYear()}-${String(_now.getMonth() + 1).padStart(2, '0')}`;
const MONTH = `${MONTHS[_now.getMonth()]} ${_now.getFullYear()}`;
const WORKER = 'Siti Binti Abu';

/* B1 is BNN's own plot by shared_maint_plots.js's BASE list — no
   shared_plots/nops_maint_custom_plots fixture needed to resolve it. */
const DB_UNUSED = {
  mjmnpayroll_workers: [{ id: 1, full_name: WORKER, section: 'BNN', status: 'active' },
    /* Inactive, nothing loaded: the office asked for no line for such a name. */
    { id: 2, full_name: 'revi', section: 'BNN', role: 'General Worker', active: false, updated_at: '2026-12-25T00:00:00Z' }],
  mjmnpayroll_piece_rates: [
    { id: 1, job_desc: 'Loading Seedlings', rate: 0.05, unit: 'Bag',
      category: 'maintenance', group_code: 'MN', active: true }
  ],
  shared_do_records: [{
    do_number: 'DO-9001', delivery_date: `${YM}-12`, status: 'Delivered', remark: '',
    plot_1: 'B1', qty_1: 500, batch_1: '101',
    worked_by_by_nursery: { BNN: [WORKER] }
  }],
  /* The older manual sheet — "Keyed by hand" must still show this. */
  mjmnpayroll_work_entries: [{
    id: 1, month: YM, category: 'seedlings', work_date: `${YM}-05`, worker_id: 1,
    section: 'BNN', job_desc: 'Seedlings Collection (by hand)', qty: 10, unit: 'Bag',
    rate: 1, amount: 10
  }]
};


const DB = {
  mjmnpayroll_workers: [
    { id: 1, full_name: WORKER, section: 'BNN', role: 'General Worker', status: 'active' },
    { id: 2, full_name: 'Lalu', section: 'BNN', role: 'Field Conductor', status: 'active' },
    { id: 3, full_name: 'Amri 2', section: 'UNN2', role: 'Assistant Field Conductor', status: 'active' },
  ],
  mjmnpayroll_piece_rates: [
    { id: 1, job_desc: 'Loading Seedlings', rate: 0.05, unit: 'Bag', category: 'maintenance', group_code: 'MN', active: true },
    { id: 2, job_desc: 'Old tractor', rate: 1, unit: 'Hour', category: 'other', group_code: 'MC', active: true },
    { id: 3, job_desc: 'Guard', rate: 60, unit: 'Day', category: null, group_code: 'Daily', active: true },
  ],
  nops_maint_config: [
    { key: 'loading_incentive_groups', txt_value: 'BNN|Field Conductor,UNN2|Assistant Field Conductor' },
    { key: 'loading_incentive_rule', txt_value: JSON.stringify({ versions: [{ from: '2020-01',
        tiers: { t02: { fc: 0.15, afc: 0.08 }, t35: { fc: 0.25, afc: 0.13 }, t5: { fc: 0.35, afc: 0.18 } },
        people: { 'Lalu': { years: 4 }, 'Amri 2': { pct: 0.5 } } }] }) },
  ],
  shared_al_orders: [{ al_number: 'AL-1', price_per_unit: 8, customer_name: 'Kebun Ali' }],
  shared_do_records: [
    { do_number: 'DO-9001', al_number: 'AL-1', delivery_date: `${YM}-12`, status: 'Delivered', remark: '',
      plot_1: 'B1', qty_1: 500, batch_1: '101', worked_by_by_nursery: { BNN: [WORKER] } },
    { do_number: 'DO-9002', al_number: 'AL-X', delivery_date: `${YM}-13`, status: 'Delivered', remark: '',
      plot_1: 'B1', qty_1: 100, batch_1: '101', worked_by_by_nursery: { BNN: [WORKER] } },
    // A Pre Nursery DO: not on the incentive, but it IS a sale.
    { do_number: 'DO-9003', al_number: 'AL-1', delivery_date: `${YM}-14`, status: 'Delivered', remark: '',
      plot_1: 'P01', qty_1: 300, total_qty: 300, batch_1: '101' },
  ],
};

async function boot(browser) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => { errs.push('ALERT: ' + d.message()); d.dismiss(); });

  await page.addInitScript((seed) => {
    window.__DB = seed;
    window.__PDFS = [];
    /* A STRICT jsPDF — every co-ordinate must be a finite number, exactly
       as the real library refuses a bad one. A stub that takes anything
       would sign off a form that cannot actually be drawn; see
       claim_form_fits_its_jobs.cjs for the regression this guards. */
    const fin = (v) => typeof v === 'number' && isFinite(v);
    function guard(method, args) {
      args.forEach((a, i) => {
        if (!fin(a)) throw new Error('Invalid arguments passed to jsPDF.' + method
                                   + ' (argument ' + (i + 1) + ' is ' + String(a) + ')');
      });
    }
    window.jspdf = { jsPDF: class {
      constructor() { this.page = 1; this.rects = []; this.saved = null; window.__PDFS.push(this); }
      setFont() {} setFontSize(n) { this._s = n; } setTextColor() {}
      setFillColor() {} setDrawColor() {} setLineWidth() {}
      rect(x, y, w, h) { guard('rect', [x, y, w, h]); this.rects.push({ x, y, w, h, page: this.page }); }
      line(a, b, c, d) { guard('line', [a, b, c, d]); }
      addPage() { this.page++; }
      getTextWidth(t) { return String(t).length * (this._s || 9) * 0.5; }
      splitTextToSize(t) { return [String(t)]; }
      text(t, x, y) { guard('text', [x, y]); (this.texts = this.texts || []).push(String(t)); (this.tp = this.tp || []).push([this.page, String(t)]); }
      save(name) { this.saved = name; }
    } };
    function makeQuery(table) {
      const st = { eqs: [], gte: null, single: false };
      const rows = () => {
        let out = (window.__DB[table] || []).slice();
        st.eqs.forEach(([c, v]) => { out = out.filter((r) => String(r[c]) === String(v)); });
        if (st.gte) out = out.filter((r) => String(r[st.gte[0]] || '') >= st.gte[1]);
        return out;
      };
      const run = () => { const o = rows(); return st.single ? { data: o[0] || null, error: null } : { data: o, error: null }; };
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => Promise.resolve(run()).then(a, b);
        if (p === 'eq') return (c, v) => { st.eqs.push([c, v]); return q; };
        if (p === 'gte') return (c, v) => { st.gte = [c, v]; return q; };
        if (p === 'maybeSingle' || p === 'single') return () => { st.single = true; return Promise.resolve(run()); };
        if (p === 'range') return () => Promise.resolve(run());
        if (p === 'order' || p === 'in' || p === 'not') return () => q;
        if (p === 'upsert' || p === 'insert' || p === 'update' || p === 'delete') return () => q;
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
  }, DB);

  await page.route('**/shared_access.js', (r) => r.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id:'u1', email:'elon.mjm@gmail.com', full_name:'Elon Ting' });
      if (k === 'load') return async () => true;
      if (k === 'perms' || k === 'permissions' || k === 'profile') return () => ({});
      if (k === 'canDo') return () => true;
      if (k === 'normalize') return (x) => x || {};
      if (k === 'then') return undefined;
      return () => true;
    } });`
  }));
  for (const host of ['**/cdn.jsdelivr.net/**', '**/cdnjs.cloudflare.com/**',
                      '**/fonts.googleapis.com/**', '**/fonts.gstatic.com/**']) {
    await page.route(host, (r) => r.fulfill({ status: 200, body: '' }));
  }
  await page.route('**://*.supabase.co/**', (r) => r.fulfill({
    status: 200, contentType: 'application/json', body: '[]' }));

  await page.goto('http://localhost:8777/npayroll/npayroll_dashboard.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.renderLoading === 'function', { timeout: 20000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.getElementById('maint-nursery').value = 'BNN'; });
  await page.evaluate(() => { renderClaimPickers(); renderMaint(); renderLoading(); });
  await page.waitForTimeout(200);
  return { page, errs };
}

(async () => {
  const browser = await chromium.launch();
  const { page, errs } = await boot(browser);
  await page.evaluate(async () => { switchSub('seedling'); await loadLoadingIncentive(); renderLoading(); });
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const cells = id => [...document.querySelectorAll('#' + id + ' tbody tr')].map(tr => [...tr.cells].map(c => c.textContent.trim()));
    const foot = id => [...(document.querySelector('#' + id + ' tfoot tr') || { cells: [] }).cells].map(c => c.textContent.trim());
    return { box: !!document.querySelector('#loading-primary #loading-incentive #li-do-table'),
      dos: cells('li-do-table'), doFoot: foot('li-do-table'), pay: cells('li-pay-table'), payFoot: foot('li-pay-table'),
      note: (document.getElementById('li-sales-note') || {}).textContent || '',
      all: document.getElementById('loading-incentive').textContent,
      order: (() => { const a = document.getElementById('li-summary-label'), b = document.getElementById('li-pay-table'),
        c = document.getElementById('li-do-details');
        return !!(a && b && c && (a.compareDocumentPosition(b) & 4) && (b.compareDocumentPosition(c) & 4)); })(),
      open: !!(document.getElementById('li-do-details') || {}).open,
      head: [...document.querySelectorAll('#li-do-table thead th')].map(t => t.textContent.trim()),
      warn: (document.getElementById('loading-incentive').textContent.match(/(\d+) DO has no price/) || [])[1] };
  });
  check('the incentive sits under the Loading Seedlings claim', r.box, true);
  check('every DO of the month is listed, with its DO number', r.dos.map(x => x[2]), ['DO-9001', 'DO-9002']);
  check('Location sits before Qty (Palms)', r.head.slice(4, 6), ['Location', 'Qty (Palms)']);
  check('the Location is the nursery of the plot', r.dos[0][4], 'BNN');
  check('the unit price is the AL price', r.dos[0][6], '8.00');
  check('the value is qty x price', r.dos[0][7], '4,000.00');
  check('a DO with no AL price shows no price and is named', [r.dos[1][6], r.warn], ['—', '1']);
  check('the total sales remark is gone', [r.note, /total sales/i.test(r.all)], ['', false]);
  check('the Summary Claim comes first, the DO value table after it', r.order, true);
  check('the DO value table is folded until clicked', r.open, false);
  check('the total value', r.doFoot.slice(-1)[0], '4,000.00');
  const byName = Object.fromEntries(r.pay.map(x => [x[1], x]));
  check('an FC with 4 years takes the 3-5 year FC rate', byName['Lalu'] && [byName['Lalu'][5], byName['Lalu'][6]], ['0.25%', '10.00']);
  check('a keyed % wins over the tenure table', byName['Amri 2'] && [byName['Amri 2'][5], byName['Amri 2'][6]], ['0.5%', '20.00']);
  check('the total incentive', r.payFoot.slice(-1)[0], '30.00');

  await page.evaluate(() => { openSettings('rate'); });
  await page.waitForTimeout(200);
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.rate-tab')].map(b => b.textContent.trim()));
  check('Settings has three rate tabs', tabs, ['Piece Rate', 'Daily & Monthly Rate', 'Incentive']);
  const piece = await page.evaluate(() => document.getElementById('rate-groups').textContent);
  check('no Machinery group on the Piece Rate tab', /Machinery/.test(piece), false);
  check('a daily rate is not on the Piece Rate tab', /Guard/.test(piece), false);
  await page.evaluate(() => switchRateTab('time'));
  const time = await page.evaluate(() => document.getElementById('rate-groups').textContent);
  check('the Daily & Monthly tab carries the daily rate', /Guard/.test(time) && /Monthly/.test(time), true);
  await page.evaluate(() => switchRateTab('incentive'));
  await page.waitForTimeout(200);
  const inc = await page.evaluate(() => ({ tiers: [...document.querySelectorAll('#li-tier-table tbody tr')].map(tr => [...tr.cells].map(c => c.textContent.trim())),
    people: document.querySelectorAll('#li-people-table tbody tr').length, cull: /Culling Monitoring/.test(document.getElementById('rate-incentive').textContent) }));
  check('the tenure table', inc.tiers, [['0 – 2 years', '0.15%', '0.08%'], ['3 – 5 years', '0.25%', '0.13%'], ['More than 5 years', '0.35%', '0.18%']]);
  check('every person in charge is listed', inc.people, 2);
  check('the Culling Monitoring prices are on the Incentive tab', inc.cull, true);
  await page.evaluate(() => { liEdit(); liPerson('Lalu', 'pct', '0.4'); });
  await page.evaluate(async () => { await liSave(); });
  const saved = await page.evaluate(() => liRuleOn(monthValue()).people['Lalu']);
  check('a save is filed from the month on screen', saved && saved.pct, 0.4);
  const old = await page.evaluate(() => liRuleOn('2021-01').people['Lalu']);
  check('an earlier month keeps the rule it had', old && old.pct, undefined);
  /* THE INCENTIVE IS ITS OWN SECTION AND ITS OWN PAPER (the office: *"I want a
     title same with this"*, *"Print button must separate the Salary Claim and
     Incentive"*). */
  const bar = await page.evaluate(() => { const b = document.querySelector('#li-bar .bar-title');
    return b ? [b.textContent.trim(), b.closest('.bar') && b.closest('.bar').querySelector('.bar-sub').textContent] : null; });
  check('the incentive carries a title like the Salary Claim one', bar && bar[0], 'Loading Seedlings — Incentive');
  check('with the nurseries and the month under it', !!(bar && /BNN, UNN 1 and UNN 2 · \w+ \d{4}/.test(bar[1])), true);
  const rep = await page.evaluate(async () => {
    switchTab('report');
    const rows = [...document.querySelectorAll('#report-table .rep-row')].map(r => r.dataset.report);
    const before = window.__PDFS.length;
    await runReport('loading', 'save');
    const claim = window.__PDFS.slice(before).map(d => d.saved).filter(Boolean);
    const mid = window.__PDFS.length;
    await runReport('loadinc', 'save');
    const inc = window.__PDFS.slice(mid).map(d => ({ saved: d.saved, texts: d.texts || [] })).filter(d => d.saved);
    return { rows, claim, inc };
  });
  check('the Report has the Salary Claim and the Incentive as two rows',
    rep.rows.includes('loading') && rep.rows.includes('loadinc'), true);
  check('the Salary Claim prints on its own', rep.claim.length === 1 && !/Incentive/.test(rep.claim[0]), true);
  check('the Incentive prints on its own file', rep.inc.length === 1 && /Loading_Seedlings_Incentive_/.test(rep.inc[0].saved), true);
  const t = rep.inc[0] ? rep.inc[0].texts : [];
  check('the incentive paper carries its DOs and its people',
    ['LOADING SEEDLINGS — INCENTIVE', 'DO-9001', 'Lalu', '4,000.00'].every(x => t.includes(x)), true);
  /* ITS OWN LOCK, apart from the Salary Claim (which is signed on each
     nursery's Work Maintenance), and the paper says who verified it. */
  const lock = await page.evaluate(async () => {
    const out = { bar: !!document.querySelector('#loading-incentive #vb-loadinc'), sheet: LOCK_SHEETS.loadinc && LOCK_SHEETS.loadinc.page };
    let wrote = null;
    const dos = Array.from({ length: 50 }, (_, i) => ({ date: monthValue() + '-05', do: 'DOX-' + (i + 1), customer: 'C', location: 'BNN',
      qty: 10, price: 1, value: 10 }));
    MJMPayrollLock.ready = () => true;
    MJMPayrollLock.verify = async (sb, ym, sheet, scope, who, snap) => { wrote = { sheet, scope, snap }; return null; };
    window.confirm = () => true;
    await verifySheet('loadinc');
    out.wroteSheet = wrote && wrote.sheet;
    out.snapDos = wrote && wrote.snap && wrote.snap.dos.map(d => d.do);
    MJMPayrollLock.verificationOf = (ym, sheet, scope) => sheet === 'loadinc'
      ? { verified_by: 'elon.mjm@gmail.com', verified_at: '2026-12-01T03:00:00Z',
          snapshot: { v: 1, qty: 500, value: 500, total: 1, noPrice: 0, dos,
                      people: [{ name: 'Frozen Person', role: 'FC', section: 'BNN', years: 4, pct: 0.2, amount: 1 }] } }
      : null;
    MJMPayrollLock.lockReason = (ym, sheet) => sheet === 'loadinc' ? { kind: 'sheet', by: 'elon.mjm@gmail.com', at: '2026-12-01T03:00:00Z' } : null;
    renderLoading();
    await new Promise(r => setTimeout(r, 100));
    out.frozenName = /Frozen Person/.test(document.getElementById('li-pay-table').textContent);
    out.barTxt = document.getElementById('vb-loadinc').textContent;
    out.claimBar = document.getElementById('vb-loading').textContent;
    const before = window.__PDFS.length;
    await runReport('loadinc', 'save');
    const d = window.__PDFS.slice(before).find(x => x.saved);
    const per = {};
    (d.tp || []).forEach(([pg, t]) => { if (/^DOX-\d+$/.test(t)) per[pg] = (per[pg] || 0) + 1; });
    out.perPage = per;
    out.verified = (d.texts || []).some(t => /^Verified by .+ on /.test(t));
    switchTab('approval');
    out.approval = /Loading Seedlings — Incentive/.test(document.getElementById('approval-table').textContent);
    return out;
  });
  check('the incentive has its own lock bar', lock.bar, true);
  check('its Verify / Unlock ticks are the Work Maintenance ones', lock.sheet, 'maint');
  check('verifying writes the loadinc sheet, not the Salary Claim', lock.wroteSheet, 'loadinc');
  check('and freezes the DOs it was signed over', lock.snapDos, ['DO-9001', 'DO-9002']);
  check('a verified month shows the figures as signed', lock.frozenName, true);
  check('the bar says it is verified', /Verified/.test(lock.barTxt), true);
  check('the Salary Claim lock is untouched by it', /Verified/.test(lock.claimBar), false);
  check('the DO list carries 35 rows a page, from page two', lock.perPage, { 2: 35, 3: 15 });
  check('the paper says who verified it and when', lock.verified, true);
  check('the Approval page lists the incentive', lock.approval, true);
  check('no page errors', errs, []);
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
