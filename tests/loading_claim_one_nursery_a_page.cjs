/* THE LOADING SEEDLINGS CLAIM FORM: ONE NURSERY, ONE PAGE.

   The office: *"一个nursery show 一页，到Sub total for that nursery。结尾的
   verify Details，就和UNN2的一起。Title Row size 要一样。Title的Font size也
   要一样。"*

   So: BNN on page 1 ending at its Sub Total, UNN 1 on page 2, UNN 2 on
   page 3 with the Grand Total and the verified line UNDER it (never on a
   page of their own), and every title cell of the table head one size, in
   rows of one height.

   It drives the REAL _downloadLoadingPDF over a stubbed loadingClaimData
   (the figures are not the question here, the pages are), with a jsPDF stub
   that records the page and the font size of every string.

   Run: node tests/loading_claim_one_nursery_a_page.cjs
   with a static server on 8777 serving the repository root.
*/
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
const checkTrue = (name, got) => check(name, !!got, true);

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
    const NS = ['BNN', 'UNN1', 'UNN2'];
    const z = () => ({ BNN: 0, UNN1: 0, UNN2: 0 });
    const rows = [];
    /* BNN carries TWELVE workers: with room kept on every page for the
       Grand Total and the verified line, its Sub Total went onto a page of
       its own (*"为什么BNN的Subtotal在第二页，放在同一页"*). */
    const COUNT = { BNN: 12, UNN1: 2, UNN2: 2 };
    NS.forEach((g, k) => Array.from({ length: COUNT[g] }, (_, j) => j + 1).forEach(i => {
      const caps = z(); caps[g] = 100 * (k + 1);
      rows.push({ g, w: `${g} Worker ${i}`, caps, cap: caps[g], worked: caps[g], pay: caps[g] / 10,
                  paid: true, capCal: null, rmCal: null });
    }));
    const sub = {};
    NS.forEach((g, k) => { const caps = z(); caps[g] = 200 * (k + 1);
      sub[g] = { caps, cap: caps[g], rm: caps[g] / 10, n: COUNT[g] }; });
    const D = { t: { label: 'Loading Seedlings', code: 'loading_seedlings' }, code: 'loading_seedlings', NS, rows,
      notes: [], capTot: { BNN: 200, UNN1: 400, UNN2: 600 }, capGrand: 1200, unc: z(), anyUnc: false,
      capBy: { BNN: 200, UNN1: 400, UNN2: 600 }, wdBy: {}, rmTotal: 120, capAllSum: 1200, wd: 120, gap: 0,
      rateText: 'RM 0.10 / seedling', sub, gangUnc: z(), collect: { BNN: 200, UNN1: 400, UNN2: 600 },
      collectWd: { BNN: 20, UNN1: 40, UNN2: 60 } };
    window.loadingClaimData = () => D;
    try { await window.downloadLoadingPDF(); }
    catch (e) { return { err: String(e && e.message || e) }; }
    const d = window.__PDFS[window.__PDFS.length - 1];
    return d ? { pages: d.page, lines: d.lines, rects: d.rects } : { err: 'no PDF made' };
  });

  if (out.err) { check('the form is produced', out.err, null); }
  const lines = out.lines || [];
  const pageOf = (t) => (lines.find(l => l.t === t) || {}).page;
  const pagesOf = (re) => [...new Set(lines.filter(l => re.test(l.t)).map(l => l.page))];

  console.log('\nOne nursery, one page');
  check('three pages for three nurseries', out.pages, 3);
  check('BNN ends at its Sub Total on page 1', pageOf('Sub Total (BNN)'), 1);
  check('UNN 1 ends at its Sub Total on page 2', pageOf('Sub Total (UNN 1)'), 2);
  check('UNN 2 ends at its Sub Total on page 3', pageOf('Sub Total (UNN 2)'), 3);
  check('each nursery’s workers are on its own page',
        ['BNN', 'UNN1', 'UNN2'].map(g => pagesOf(new RegExp('^' + g + ' Worker'))), [[1], [2], [3]]);

  check('no table row runs past the foot of a page (A4 landscape is 210 tall)',
        (out.rects || []).filter(r => r.y + r.h > 210 - 5).length, 0);

  console.log('\nThe verify details go with UNN 2');
  check('the Grand Total is on the UNN 2 page', pageOf('Grand Total'), 3);
  check('the verified line is on the UNN 2 page', pagesOf(/^(Verified by|Not yet verified)/), [3]);

  console.log('\nOne title-row height and one title size');
  const HEADS = ['No.', 'Location', 'Worker', 'Loading Seedlings', 'RM 0.10 / seedling',
                 'Capacity (BNN)', 'Capacity (UNN 1)', 'Capacity (UNN 2)', 'Total Capacity', 'Subtotal (RM)'];
  const sizes = [...new Set(lines.filter(l => HEADS.includes(l.t)).map(l => l.s))];
  check('every title of the table head is one font size', sizes.length, 1);
  checkTrue('every title is printed on every page',
            HEADS.every(h => [1, 2, 3].every(p => lines.some(l => l.t === h && l.page === p))));

  check('nothing was thrown past a button', errs, []);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
