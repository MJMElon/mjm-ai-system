/* EVERY PAYROLL RECORD HOLDS WHAT WAS SIGNED.

   The office, once Work Maintenance and Loading Seedlings had learned it:
   *"Nursery Reporting System 里面都需要有这个 … 全部的payroll Record"*. So
   Seed Planting, Transplanting and the Monthly Payroll are verified, the
   figures under them move, and each must go on showing what was signed,
   name what moved, and offer Re-verify. The Loading Incentive (already
   frozen) must say when it moved too.

   Below is the harness of the Loading Seedlings test, unchanged.

   ---- */
/* A VERIFIED CLAIM DOES NOT MOVE, AND IT SAYS WHEN OPERATION HAS.

   The office: *"如果我已经Verify meaning locked了loading seedlings - Salary
   claim那边，如果Operation这里有任何改动，那边应该要Show一个notification就
   是有改变，然后需要我重新verify ... 不应该直接更改我已经lock的Data。"*

   Verify a nursery, then tick another gang on one of its DOs (Operation
   changing after the sign-off). The Loading Seedlings claim must go on
   showing the verified figures, the strip must say Operation has changed and
   name the figures, and Re-verify must be offered.

   Run with a static server on 8777 serving the repository root. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => { errs.push('ALERT: ' + d.message()); d.dismiss(); });

  await page.addInitScript(() => {
    window.__PDFS = [];
    const fin = (v) => typeof v === 'number' && isFinite(v);
    function guard(method, args) {
      args.forEach((a, i) => {
        if (!fin(a)) throw new Error('Invalid arguments passed to jsPDF.' + method
                                   + ' (argument ' + (i + 1) + ' is ' + String(a) + ')');
      });
    }
    window.jspdf = { jsPDF: class {
      constructor() { this.page = 1; this.lines = []; this.rects = []; this.saved = null; window.__PDFS.push(this); }
      setFont() {} setFontSize(n) { this._s = n; } setTextColor() {}
      setFillColor() {} setDrawColor() {} setLineWidth() {}
      rect(x, y, w, h) { guard('rect', [x, y, w, h]); this.rects.push({ x, y, w, h, page: this.page }); }
      roundedRect(x, y, w, h, rx, ry) { guard('roundedRect', [x, y, w, h, rx, ry]); }
      line(a, b, c, d) { guard('line', [a, b, c, d]); }
      addPage() { this.page++; }
      // About what helvetica measures, in mm.
      getTextWidth(t) { return String(t).length * (this._s || 9) * 0.19; }
      splitTextToSize(t) { return [String(t)]; }
      text(t, x, y) { guard('text', [x, y]); this.lines.push({ t: String(t), x, y, page: this.page, s: this._s }); }
      addImage(im, fmt, x, y, w, h) { guard('addImage', [x, y, w, h]); }
      autoPrint() {} output() { return ''; }
      save(name) { this.saved = name; }
    } };
    function makeQuery() {
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => Promise.resolve({ data: [], error: null }).then(a, b);
        if (p === 'maybeSingle' || p === 'single') return () => Promise.resolve({ data: null, error: null });
        return () => q;
      } });
      return q;
    }
    const user = { id: 'u1', email: 'office@example.com' };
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
      if (k === 'user') return () => ({ id:'u1', email:'office@example.com', full_name:'Office' });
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
  await page.route('**://*.supabase.co/**', (r) => r.fulfill({
    status: 200, contentType: 'application/json', body: '[]' }));

  await page.goto('http://localhost:8777/npayroll/npayroll_dashboard.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.downloadLoadingPDF === 'function', { timeout: 20000 });
  await page.waitForTimeout(1000);

  const out = await page.evaluate(async () => {
    const ym = monthValue();
    const day = ym + '-05';
    const S = (n) => { try { return n(); } catch (e) { return 'THREW ' + e.message; } };
    const need = (n) => typeof window[n] === 'function' || (() => { try { return typeof eval(n) === 'function'; } catch (_) { return false; } })();
    workers.length = 0;
    ['Ali', 'Abu'].forEach(n => workers.push({ id: n, full_name: n, section: 'BNN', role: 'General Worker', active: true }));
    rates.length = 0;
    rates.push({ id: 1, job_desc: 'Transplanting', category: 'transplanting', rate: 0.1, unit: 'Bag', active: true });
    rates.push({ id: 2, job_desc: 'Seed Planting', category: 'seed_planting', rate: 0.02, unit: 'Seed', active: true });
    window.PlotMovement = Object.assign(window.PlotMovement || {}, { ready: () => true });
    const store = {};
    window.MJMPayrollLock = Object.assign(window.MJMPayrollLock || {}, {
      ready: () => true,
      verificationOf: (m, sheet, g) => store[sheet + '|' + (g || '')] || null,
      lockReason: (m, sheet, g) => store[sheet + '|' + (g || '')] ? { kind: 'verified', by: 'office@example.com', at: '2026-12-01' } : null,
      isSheetLocked: () => false, isMonthLockedStr: () => false, verificationsFor: () => []
    });
    const sign = (sheet, scope) => {
      const snap = S(() => sheetSnapshotOf(sheet, scope, ym));
      store[sheet + '|' + scope] = { snapshot: snap, scope, verified_by: 'office@example.com' };
      return snap;
    };
    const notice = (sheet) => {
      S(() => renderVerifyBar(sheet));
      const box = document.getElementById('vb-' + sheet + '-drift');
      return { text: box ? box.textContent : null,
               re: !!(box && box.querySelector(`button[onclick="reverifySheet('${sheet}')"]`)) };
    };
    const r = {};
    r.has = ['sheetSnapshotOf', 'sheetDrift', 'seedPlantView', 'monthlyView', 'withFrozenTranspl', 'reverifySheet'].map(need);

    /* ── Seed Planting ── */
    const sp = { batch_name: '280', job: 'seed', planted_date: day, workers: { Ali: 1000 }, checked_at: '2026-12-01' };
    _seedPlant.month = maintMonthLabel(ym); _seedPlant.rows = [sp]; _seedPlant.err = '';
    sign('seedplant', '');
    r.spClean = S(() => sheetDrift('seedplant', '', ym));
    sp.workers = { Ali: 1500 };                    // re-keyed on Work Maintenance after the sign-off
    r.spShown = S(() => seedPlantView().people.map(p => [p.name, p.amount]));
    r.spDrift = S(() => sheetDrift('seedplant', '', ym));
    r.spNotice = notice('seedplant');

    /* ── Transplanting ── */
    const tp = { id: 9, work_type: 'transplanting', jenis: 'Transplanting', plot_name: 'B7', nursery_name: 'BNN',
                 work_date: day, source_qty: 1000, workers: [{ name: 'Ali' }, { name: 'Abu' }], checked_at: '2026-12-01' };
    transplantRowsAll = [tp]; transplantGateOff = false; transplantLoadedFor = ym;
    $('transpl-section').value = '';
    sign('transpl', '');
    r.tpClean = S(() => sheetDrift('transpl', '', ym));
    tp.source_qty = 2000;                          // the FC corrected the quantity
    rates[0].rate = 0.2;                           // and the rate was raised
    r.tpShown = S(() => withFrozenTranspl(() => transplantFieldLines().map(l => [l.worker_name, l.amount])));
    r.tpLive = S(() => transplantFieldLines().map(l => [l.worker_name, l.amount]));
    r.tpDrift = S(() => sheetDrift('transpl', '', ym));
    r.tpNotice = notice('transpl');

    /* ── Monthly Payroll (it reads the live transplanting) ── */
    tp.source_qty = 1000; rates[0].rate = 0.1;
    li.loaded = true; li.groups = []; maint.doRecords = [];
    sp.workers = { Ali: 1000 };
    /* The Payroll Summary is linked to the Payroll Records and is never
       verified on its own: no Verify strip, and a live change shows at once. */
    r.moBefore = S(() => monthlyView('').map(x => [x.name, x.all]));
    tp.source_qty = 3000;
    r.moShown = S(() => monthlyView('').map(x => [x.name, x.all]));
    r.moNoBar = !document.getElementById('vb-monthly');
    r.moNoLock = S(() => !('monthly' in LOCK_SHEETS));

    /* ── Operation Payroll Summary: a column per Payroll Record, a table per nursery ── */
    workers.push({ id: 'Cici', full_name: 'Cici', section: 'UNN2', role: 'General Worker', active: true });
    /* A rejected duplicate signup sharing a name with a real worker (Muhamad
       Azhar): his money must stay under the real row's section. */
    workers.push({ id: 'Ali2', full_name: 'Ali', section: null, role: null, active: false, rejected_at: '2026-10-21' });
    tp.source_qty = 1000;
    $('monthly-section').value = '';
    S(() => renderMonthly());
    r.title = (document.querySelector('#sub-monthly .bar-title') || {}).textContent;
    r.side = !!([...document.querySelectorAll('.side-btn')].find(b => b.textContent.trim() === 'Payroll Summary'));
    const heads = [...document.querySelectorAll('#sub-monthly .sum-sec')];
    r.secTitles = heads.map(h => h.querySelector('.sum-title').textContent.trim());
    /* Every gap between two parts is the same as the gap above BNN. */
    r.gaps = heads.slice(1).map(h => getComputedStyle(h).marginTop);
    r.titleOutside = heads.every(h => !h.querySelector('.sum-card .sum-title') && !!h.querySelector('.sum-head + .sum-card'));
    const bnnHead = heads.find(h => h.dataset.key === 'BNN');
    if (bnnHead) bnnHead.querySelector('.sum-head').click();
    const bnnAfter = [...document.querySelectorAll('#sub-monthly .sum-sec')].find(h => h.dataset.key === 'BNN');
    r.collapse = bnnAfter ? [bnnAfter.classList.contains('shut'), bnnAfter.querySelector('.sum-card').hidden] : null;
    if (bnnAfter) bnnAfter.querySelector('.sum-head').click();
    r.twoLine = [...document.querySelectorAll('#monthly-table thead th')].map(th => th.querySelectorAll('br').length);
    const t = document.getElementById('monthly-table');
    r.overHead = t ? [...t.querySelectorAll('thead th')].map(th => th.innerHTML.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()) : null;
    r.groups = [...document.querySelectorAll('#monthly-groups .sum-table')].map(tb => ({
      sec: tb.dataset.section,
      head: [...tb.querySelectorAll('thead th')].map(th => th.innerHTML.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()),
      rows: [...tb.querySelectorAll('tbody tr')].map(tr => tr.children[1].textContent.trim()) }));
    try {
      const keep = maintCustomJobs;
      maintCustomJobs = [{ key: 'cj_mwwvr3o7', label: 'Seedling incentive', desc: 'Transfer seedlings to big polybag' }];
      const c = summaryColumns([{ cols: { 'cj:cj_mwwvr3o7': 5 } }]).pop();
      const div = document.createElement('div'); div.innerHTML = summaryHeadHtml(c);
      r.cjHead = [c.label, div.querySelector('.sum-desc') ? div.querySelector('.sum-desc').textContent : null];
      maintCustomJobs = keep;
    } catch (e) { r.cjHead = 'threw: ' + e.message; }
    const before = window.__PDFS.length;
    const keepJobs = maintCustomJobs;
    S(() => _downloadMonthlyPDF());
    const d = window.__PDFS[before];
    const has = t => !!d && d.lines.some(l => l.t === t);
    r.pdf = d ? { saved: /^Payroll_Summary_/.test(d.saved || ''), title: has('PAYROLL SUMMARY'),
                  bnn: has('Main Nursery — BNN'), titles: ['MJM Nursery', 'Main Nursery — BNN', 'Main Nursery — UNN2'].map(has),
                  noOldLabel: !d.lines.some(l => /· \d+ workers?$/.test(l.t) && /Main Nursery/.test(l.t)),
                  section: has('Section'), noNursery: !has('Nursery'), worker: has('Worker'),
                  twoLine: has('Seed') && has('Planting') && has('Total') && has('(RM)'),
                  subtotal: has('Subtotal — Main Nursery — BNN'),
                  noVerify: !d.lines.some(l => /Verified by|Not yet verified/.test(l.t)) } : null;
    /* An added job is its name over its description on paper too. */
    try {
      maintCustomJobs = [{ key: 'cj_mwwvr3o7', label: 'Seedling incentive', desc: 'Transfer seedlings to big polybag' }];
      const h = summaryHeadLines({ k: 'cj:cj_mwwvr3o7', label: 'Seedling incentive' });
      r.cjLines = h.lines;
    } catch (e) { r.cjLines = 'threw: ' + e.message; }
    maintCustomJobs = keepJobs;
    return r;
  });
  console.log('\nThe pieces are there');
  check('snapshot, drift, frozen views and re-verify exist', out.has, [true, true, true, true, true, true]);
  console.log('\nSeed Planting');
  check('nothing changed: no drift', out.spClean, []);
  check('the signed figure stands after a re-key', out.spShown, [['Ali', 20]]);
  check('the change is named', out.spDrift, ['Ali: RM 20.00 → RM 30.00']);
  check('the strip says so', /changed since this was verified/.test((out.spNotice || {}).text || ''), true);
  check('Re-verify is offered', (out.spNotice || {}).re, true);
  console.log('\nTransplanting');
  check('nothing changed: no drift', out.tpClean, []);
  check('the signed figures stand after a new quantity and a new rate', out.tpShown, [['Abu', 50], ['Ali', 50]]);
  check('the live figures did move', out.tpLive, [['Abu', 200], ['Ali', 200]]);
  check('the change is named per worker', out.tpDrift, ['Abu: RM 50.00 → RM 200.00', 'Ali: RM 50.00 → RM 200.00']);
  check('the strip says so', /changed since this was verified/.test((out.tpNotice || {}).text || ''), true);
  check('Re-verify is offered', (out.tpNotice || {}).re, true);
  console.log('\nMonthly Payroll');
  check('it has no Verify of its own', [out.moNoBar, out.moNoLock], [true, true]);
  check('it is always live: a change in a Payroll Record shows at once',
    JSON.stringify(out.moShown) !== JSON.stringify(out.moBefore), true);
  console.log('\nPayroll Summary');
  check('it is called Payroll Summary', [out.title, out.side], ['Payroll Summary', true]);
  check('the sections follow the Worker System: location, then section', out.secTitles,
    ['MJM Nursery', 'Main Nursery — BNN', 'Main Nursery — UNN2']);
  check('each title sits OUTSIDE its table', out.titleOutside, true);
  check('every gap between parts is the same as the one above BNN',
    (out.gaps || []).length > 1 && new Set(out.gaps).size === 1, true);
  check('a section collapses on its title', out.collapse, [true, true]);
  check('a two-word heading is on two lines', out.twoLine, [0, 0, 1, 0, 0]);
  check('the overview carries every column with money', out.overHead,
    ['Section', 'Workers', 'Seed Planting', 'Transplanting', 'Total']);
  check('a rejected duplicate of a name does not take the money to No section',
    (out.secTitles || []).includes('No section'), false);
  check('one table per nursery, only the columns it has money in, every active worker',
    out.groups, [
      { sec: 'BNN', head: ['No.', 'Worker', 'Seed Planting', 'Transplanting', 'Total'], rows: ['Abu', 'Ali'] },
      { sec: 'UNN2', head: ['No.', 'Worker', 'Total'], rows: ['Cici'] }]);
  check('an added job is headed by its name, with its description under it', out.cjHead, ['Seedling incentive', 'Transfer seedlings to big polybag']);
  check('the paper has the same shape', out.pdf, { saved: true, title: true, bnn: true,
    titles: [true, true, true], noOldLabel: true, section: true, noNursery: true, worker: true,
    twoLine: true, subtotal: true, noVerify: true });
  check('the paper puts an added job over its description', out.cjLines, ['Seedling incentive', 'Transfer seedlings to big polybag']);
  if (errs.length) console.log('\npage errors:\n  ' + errs.join('\n  '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
