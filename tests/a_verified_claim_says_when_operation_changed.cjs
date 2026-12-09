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
    workers.length = 0;
    ['Ali', 'Abu'].forEach(n => workers.push({ id: n, full_name: n, section: 'BNN', role: 'General Worker', active: true }));
    ['Cici', 'Dodo'].forEach(n => workers.push({ id: n, full_name: n, section: 'UNN2', role: 'General Worker', active: true }));
    maint.plotIndex = { B7: 'BNN', N17: 'UNN2' };
    maint.crews = {}; maint.rows = {}; maint.workers = { BNN: ['Ali', 'Abu'], UNN2: ['Cici', 'Dodo'], UNN1: [] };
    const DO = { id: 1, do_number: 'DO-X1', delivery_date: day, total_qty: 1200, plot_1: 'B7', qty_1: 1200,
                 worked_by_by_nursery: { BNN: ['Ali', 'Abu'] } };
    maint.doRecords = [DO];
    window.PlotMovement = Object.assign(window.PlotMovement || {}, { ready: () => true });
    const snap = S(() => maintSnapshotOf('BNN', ym));
    const store = {};
    window.MJMPayrollLock = Object.assign(window.MJMPayrollLock || {}, {
      ready: () => true,
      verificationOf: (m, sheet, g) => (sheet === 'maint' && store[g]) ? store[g] : null,
      lockReason: (m, sheet, g) => (sheet === 'maint' && store[g]) ? { kind: 'verified', by: 'office@example.com', at: '2026-12-01' } : null,
      isSheetLocked: () => false
    });
    const r = {};
    r.snapHasSplit = !!(snap && snap.loadSplit); r.snap = snap; r.wk = S(() => maintJobNames("BNN", ym, "loading_seedlings"));
    r.beforeCap = S(() => loadingClaimData(ym).rows.filter(x => x.g === 'BNN').map(x => [x.w, x.cap]));
    store.BNN = { snapshot: snap, scope: 'BNN', verified_by: 'office@example.com' };
    r.driftClean = S(() => maintDrift('BNN', ym));
    // Operation changes after the sign-off: the UNN 2 gang is ticked too.
    DO.worked_by_by_nursery = { BNN: ['Ali', 'Abu'], UNN2: ['Cici', 'Dodo'] };
    r.drift = S(() => maintDrift('BNN', ym));
    const D = S(() => loadingClaimData(ym));
    r.afterCap = D.rows ? D.rows.filter(x => x.g === 'BNN').map(x => [x.w, x.cap]) : D;
    r.afterSplit = D.rows ? D.rows.filter(x => x.g === 'BNN').map(x => x.caps.BNN) : D;
    S(() => renderLoadingVerifyLine(ym));
    const box = document.getElementById('vb-loading-drift');
    r.notice = box ? box.textContent : null;
    r.reverify = !!(box && box.querySelector('button[onclick^="reverifyMaint"]'));
    return r;
  });
  console.log('\nVerify stores the whole sheet');
  check('the snapshot carries the loading split', out.snapHasSplit, true);
  check('nothing changed: no drift', out.driftClean, []);
  console.log('\nOperation changes after the sign-off');
  check('the verified capacities do not move', out.afterCap, out.beforeCap);
  check('the per-nursery split does not move either', out.afterSplit, [600, 600]);
  check('the change is named, once per worker', out.drift, ['Ali · Loading Seedlings: capacity 600 → 300', 'Abu · Loading Seedlings: capacity 600 → 300']);
  check('the strip says Operation has changed', /Operation has changed since this was verified/.test(out.notice || ''), true);
  check('Re-verify is offered', out.reverify, true);
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
