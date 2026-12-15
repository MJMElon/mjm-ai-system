// Nursery Dashboard → Audit & Compliance → Site Audit
// (reporting/nursery_dashboard.html, #audit).
//
// The office sheet "Site Audit Lines by EW" in [01] Nursery Dashboard 2026,
// read off the system: per plot and month, Collection (DO lines out of the
// plot) and its % of the plot capacity rounded DOWN, Collection plan = 90%
// of the transplant 9 months earlier, Transplanting (Transplanted rows) and
// its plan = the transplant 10 months earlier; and seedling height, a plot
// being the mean of its readings on its LAST audit day of the month.
// B1's own 2026 figures from the office screenshot are the fixture.
//
// Run: node tests/the_site_audit_dashboard.cjs   (starts its own server)
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..');
const PAGE = 'reporting/nursery_dashboard.html';

let pass = 0, fail = 0;
const ok = (c, m, got) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (got !== undefined ? '  -> got ' + JSON.stringify(got) : '')); } };

let id = 1;
const T = (plot, d, q, viaRemark, batch) => ({ id: id++, transaction_type: 'Transplanted', plot_name: plot, batch_name: batch || '', quantity_change: q,
  transaction_date: viaRemark ? null : d, created_at: '2027-01-01T00:00:00Z',
  remark: `Transplanted from tray [P1] to Main Plot [${plot}]. Date: ${d}` });
const DB = {
  shared_plots: [
    { plot_name: 'B1', nursery_name: 'BNN' }, { plot_name: 'B2', nursery_name: 'BNN' },
    { plot_name: 'B4-R', nursery_name: 'BNN' }, { plot_name: 'U1', nursery_name: 'UNN 1' },
  ],
  nops_maint_plot_qty: [ { nursery: 'BNN', plot: 'B1', qty: 2352 }, { nursery: 'BNN', plot: 'B2', qty: 3152 } ],
  // the Plot maximum capacity keyed at the same figures, so the % below divide by them
  nops_maint_config: [{ key: 'life_of_plot_settings', txt_value: JSON.stringify({ maxCap: { B1: 2352, B2: 3152 } }) }],
  shared_inventory_logs: [
    T('B1', '2025-03-11', 1734, false, '213'), T('B1', '2025-09-20', 612, false, '234'), T('B1', '2025-12-02', 1740, true, '237'),
    T('B1', '2026-06-15', 599, false, '252'), T('B1', '2026-08-03', 1754, false, '256'), T('B2', '2026-03-01', 3151, false, '242'),
  ],
  shared_do_records: [
    { id: 1, delivery_date: '2026-04-10', status: 'Completed', remark: '', plot_1: 'B1', qty_1: 87, batch_1: '234' },
    { id: 2, delivery_date: '2026-05-10', status: 'Completed', remark: '', plot_1: 'B1', qty_1: 400, batch_1: '234', plot_2: 'B1', qty_2: 39, batch_2: '237 (B1)' },
    { id: 3, delivery_date: '2026-07-01', status: 'Completed', remark: '', plot_1: 'B1', qty_1: 1480, batch_1: '237' },
    // batch 213 went in March 2025: more than 12 months before, so it is the round before
    { id: 6, delivery_date: '2026-07-20', status: 'Completed', remark: '', plot_1: 'B1', qty_1: 300, batch_1: '213' },
    { id: 7, delivery_date: '2026-09-05', status: 'Completed', remark: '', plot_1: 'B1', qty_1: 250, batch_1: '213' },
    { id: 4, delivery_date: '2026-07-02', status: 'Cancelled', remark: '', plot_1: 'B1', qty_1: 9999 },
    { id: 5, delivery_date: '2026-07-03', status: 'Completed', remark: 'x [CANCELLED]', plot_1: 'B1', qty_1: 5555 },
    { id: 8, delivery_date: '2026-07-04', status: 'Delivered', remark: 'Testing 123', plot_1: 'B1', qty_1: 7777, batch_1: '237' },
  ],
  audit_height_records: [
    { nursery: 'BNN', plot: 'B01', avg_height: 80, date: '2026-10-05' },
    { nursery: 'BNN', plot: 'B01', avg_height: 86, date: '2026-10-05' },
    { nursery: 'BNN', plot: 'B01', avg_height: 83, date: '2026-10-20' },
    { nursery: 'BNN', plot: 'B02', avg_height: 160, date: '2026-10-20' },
    { nursery: 'BNN', plot: 'B02', avg_height: null, date: '2026-10-25' },
  ],
};

console.log('\n1. the rules, lifted out of the shipped page');
const html = fs.readFileSync(path.join(ROOT, PAGE), 'utf8');
const firstScript = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => /function saPlotsOf/.test(s));
const mod = { exports: {} };
if (!firstScript) { ok(false, 'the page carries its Site Audit helpers'); }
else new Function('module', firstScript)(mod);
const R = mod.exports;
// The Site Audit grid and its card figures are now lpRotation over the shared
// Life of Plot builder (the page's own copy of buildRotation is gone). This adapter
// keeps the rule checks below on the SAME function the page draws with.
const SHARED_SRC = fs.readFileSync(path.join(ROOT, 'shared/shared_life_of_plot_build.js'), 'utf8');
const sharedBlk = SHARED_SRC.slice(SHARED_SRC.indexOf('// ── BEGIN build'), SHARED_SRC.indexOf('// ── END build'));
const SH = new Function('NURSERY_LABEL', 'NURSERY_ORDER', sharedBlk + '\nreturn { buildPlotHistory, lpRotation };')(
  { BNN: 'BNN', UNN1: 'UNN 1', UNN2: 'UNN 2', OTHER: 'Other' }, ['BNN', 'UNN1', 'UNN2', 'OTHER']);
let SRC_LOGS = DB.shared_inventory_logs;
R.buildRotation = o => SH.lpRotation(
  SH.buildPlotHistory(o.plots.map(p => ({ plot_name: p, nursery_name: 'BNN' })), SRC_LOGS),
  'BNN', o.year, o.sales || [], o.capacity || {}, o.todayYM, o.plan || {});
if (R.buildRotation) {
  ok(R.saPlotsOf(DB.shared_plots, 'BNN').join() === 'B1,B2', 'BNN plots come off Seedling Stock, and B4-R (a replant plot) is left off', R.saPlotsOf(DB.shared_plots, 'BNN'));
  ok(R.saPlotsOf([], 'UNN2').length === 20, 'a nursery Seedling Stock holds nothing for falls back to its range');
  const tr = R.saTransplants(DB.shared_inventory_logs);
  const sa = []; DB.shared_do_records.forEach(d => { if (d.status === 'Cancelled' || /\[CANCELLED\]/.test(d.remark) || /test/i.test(d.remark)) return; for (let i = 1; i <= 5; i++) if (d['qty_' + i]) sa.push({ plot: d['plot_' + i], batch: d['batch_' + i], day: d.delivery_date, qty: d['qty_' + i] }); });
  const rows = R.buildRotation({ plots: ['B1', 'B2'], capacity: { B1: 2352, B2: 3152 }, transplants: tr, sales: sa, year: '2026', todayYM: '2026-10' });
  const b1 = rows[0].months;
  ok(b1[3].col === 87 && b1[3].colPct === 14, 'B1 April: 87 collected, 14% of the transplant qty (rounded down, the same as its hover)', [b1[3].col, b1[3].colPct]);
  ok(b1[4].col === 439 && b1[4].colPct === 22, 'B1 May: two DO lines add to 439; the % is CUMULATIVE since the plot was last filled (87 + 439 = 526, 22%)', [b1[4].col, b1[4].colPct]);
  ok(b1[6].col === 1780 && b1[6].colCum === 2006 && b1[6].colPct === 85 && b1[6].colOlder === 300,
     'B1 July: this round (234, 237, 252) has sold 87 + 439 + 1,480 = 2,006 (85%); the 300 of batch 213 is the round before and not counted; both cancelled DOs left out', [b1[6].col, b1[6].colCum, b1[6].colPct, b1[6].colOlder]);
  // "要用batch来看": September sold only batch 213, so the cell reads 213's own
  // round, cumulative however long it took: 300 + 250 = 550, 23%.
  ok(b1[8].col === 250 && b1[8].colMine === 250 && b1[8].colCum === 550 && b1[8].colPct === 31 && b1[8].colOlder === 0,
     'B1 September: only batch 213 sold, so the cell reads sold over the transplant qty (the same as its hover): 550, 31%', [b1[8].col, b1[8].colMine, b1[8].colCum, b1[8].colPct, b1[8].colOlder]);
  ok(b1[5].colPlan === 551, 'B1 June collection plan = 90% of September 2025 transplant 612 = 551', b1[5].colPlan);
  ok(b1[8].colPlan === 1566, 'B1 September collection plan = 90% of December 2025 transplant 1,740', b1[8].colPlan);
  ok(b1[0].trPlan === 1734, 'B1 January transplanting plan = the March 2025 transplant, 10 months earlier', b1[0].trPlan);
  ok(b1[6].trPlan === 612 && b1[9].trPlan === 1740, 'B1 transplanting plans: July 612, October 1,740 (dated by its remark)', [b1[6].trPlan, b1[9].trPlan]);
  ok(b1[5].tr === 599 && b1[7].tr === 1754, 'B1 transplanted: June 599, August 1,754', [b1[5].tr, b1[7].tr]);
  ok(b1[10].future && !b1[9].future, 'November is in the future, October is not', [b1[9].future, b1[10].future]);
  // The transplant figures are Life of Plot own record, month by month.
  const lop = fs.readFileSync(path.join(ROOT, 'shared', 'shared_life_of_plot_build.js'), 'utf8');
  const blk = lop.slice(lop.indexOf('// ── BEGIN build'), lop.indexOf('// ── END build'));
  const L = new Function('NURSERY_LABEL', 'NURSERY_ORDER', blk + '\nreturn { buildPlotHistory, buildTransplantYear };')(
    { BNN: 'BNN', UNN1: 'UNN 1', UNN2: 'UNN 2', OTHER: 'Other' }, ['BNN', 'UNN1', 'UNN2', 'OTHER']);
  const LR = [
    ...DB.shared_inventory_logs.map(r => Object.assign({ batch_name: '250' }, r)),
    // Tab 3 day: the Date: in the remark wins over transaction_date
    { id: 90, transaction_type: 'Transplanted', plot_name: 'B2', batch_name: '260', quantity_change: 500, transaction_date: '2026-05-30', created_at: '2026-05-30T00:00:00Z', remark: 'Transplanted from tray [P3] to Main Plot [B2]. Date: 2026-04-28' },
    { id: 91, transaction_type: 'Stock_Calibration', plot_name: 'B2', batch_name: '260', quantity_change: -20, transaction_date: '2026-07-01', remark: 'Report: Transplanting. Plot: B2. [APPROVED by x]' },
    { id: 92, transaction_type: 'Stock_Calibration', plot_name: 'B2', batch_name: '260', quantity_change: -99, transaction_date: '2026-07-01', remark: 'Report: Transplanting. Plot: B2. waiting' },
  ];
  const pl = [{ plot_name: 'B1', nursery_name: 'BNN' }, { plot_name: 'B2', nursery_name: 'BNN' }];
  SRC_LOGS = LR;
  const SAT = R.saTransplants(LR);
  const same = ['2025', '2026'].every(y => {
    const lp = L.buildTransplantYear(L.buildPlotHistory(pl, LR), y).groups.find(g => g.key === 'BNN').plots;
    const sa = R.buildRotation({ plots: ['B1', 'B2'], capacity: {}, transplants: SAT, sales: [], year: y });
    return lp.every((p, i) => p.months.join() === sa[i].months.map(m => m.tr).join());
  });
  ok(same, 'every plot and month of Pusingan Transplant is the Life of Plot transplant record');
  const L2 = new Function('NURSERY_LABEL', 'NURSERY_ORDER', blk + '\nreturn { buildPlotHistory, lpRotation: typeof lpRotation === "function" ? lpRotation : null };')(
    { BNN: 'BNN', UNN1: 'UNN 1', UNN2: 'UNN 2', OTHER: 'Other' }, ['BNN', 'UNN1', 'UNN2', 'OTHER']);
  const SALES = [{ plot: 'B1', day: '2026-04-10', qty: 87 }, { plot: 'B1', day: '2026-07-01', qty: 1480 }, { plot: 'B2', day: '2026-05-02', qty: 300 }];
  const lr = L2.lpRotation ? L2.lpRotation(L2.buildPlotHistory(pl, LR), 'BNN', '2026', SALES, { B1: 2352, B2: 3152 }, '2026-10') : null;
  const dr = R.buildRotation({ plots: ['B1', 'B2'], capacity: { B1: 2352, B2: 3152 }, transplants: SAT, sales: SALES, year: '2026', todayYM: '2026-10' });
  ok(lr && JSON.stringify(lr.map(r => r.months)) === JSON.stringify(dr.map(r => r.months)), 'the Site Audit grid is Life of Plot rows, field for field (one function, one set of inputs)', [lr && lr.length, dr.length]);
  const b2 = R.buildRotation({ plots: ['B2'], capacity: {}, transplants: SAT, sales: [], year: '2026' })[0].months;
  ok(b2[3].tr === 480 && b2[4].tr === 0, 'B2: 500 on the Tab 3 day (28 Apr, not 30 May) less the approved -20; the unapproved -99 counts for nothing', [b2[3].tr, b2[4].tr]);
  const H = R.buildHeights(DB.audit_height_records, 'BNN', '2026');
  ok(H.B1 && H.B1['2026-10'] === 0.83, 'B1 October height = its last audit day (20 Oct, 83 cm) = 0.83 m', H.B1);
  ok(H.B2 && H.B2['2026-10'] === 1.6, 'B2 October 1.60 m; a declined reading (no height) is skipped', H.B2);
}

console.log('\n2. the page');
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  const ext = path.extname(p);
  res.writeHead(200, { 'Content-Type': ext === '.html' ? 'text/html' : ext === '.js' ? 'application/javascript' : ext === '.css' ? 'text/css' : 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
(async () => {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { console.log('  playwright missing'); process.exit(1); }
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ status: 200, body: '' }));
  await page.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await page.route('**://*.supabase.co/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.addInitScript(({ DB }) => {
    function q(table) {
      const st = { from: 0, to: 1e9, eq: null };
      const rows = () => {
        if (table === 'shared_profiles') return { data: { id: 'u1', full_name: 'Esther', email: 'e@x.com', user_type: 'system', permissions: { modules: { npayroll: 'normal' } } }, error: null };
        let r = (DB[table] || []).slice();
        if (st.eq) r = r.filter(x => x[st.eq[0]] === st.eq[1]);
        return { data: r.slice(st.from, Math.min(st.to, st.from + 999) + 1), error: null };
      };
      const self = {
        select() { return self; }, order() { return self; }, limit() { return self; }, or() { return self; }, neq() { return self; },
        is() { return self; }, not() { return self; }, in() { return self; },
        eq(c, v) { if (table !== 'shared_profiles') st.eq = [c, v]; return self; },
        range(a, b) { st.from = a; st.to = b; return self; },
        maybeSingle() { const x = rows(); return Promise.resolve(Array.isArray(x.data) ? { data: x.data[0] || null, error: null } : x); }, single() { return self.maybeSingle(); },
        then(a, b) { return Promise.resolve(rows()).then(a, b); },
      };
      return self;
    }
    window.supabase = { createClient: () => ({
      from: q, rpc: () => Promise.resolve({ data: [], error: null }),
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'e@x.com' } } }, error: null }),
              getUser: async () => ({ data: { user: { id: 'u1', email: 'e@x.com' } }, error: null }),
              onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({ error: null }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: () => {},
    }) };
  }, { DB });
  await page.goto(`http://localhost:${port}/${PAGE}`, { waitUntil: 'load' }).catch(() => {});
  await page.waitForTimeout(900);
  ok(await page.$('#card-audit') !== null, 'the Dashboard has a Site Audit card');
  await page.click('#rs [data-rs-cat="audit"]').catch(() => {}); await page.waitForTimeout(200);
  const item = await page.$('#rs [data-rs-item="site-audit"]');
  ok(!!item, 'Audit & Compliance in the sidebar holds Site Audit');
  if (item) { await item.click(); await page.waitForTimeout(300); }
  ok(await page.evaluate(() => location.hash) === '#audit' && await page.textContent('#page-title') === 'Site Audit'
     && await page.textContent('#page-crumb') === 'Audit & Compliance', 'Site Audit opens under Audit & Compliance');
  /* The filters, the office: no tiles, the nurseries as buttons, Year and
     Height month as up-down steppers. */
  const F0 = await page.evaluate(() => ({ kpis: !!document.getElementById('sa-kpis'), nur: [...document.querySelectorAll('#sa-nur [data-nur]')].map(b => b.textContent), steps: document.querySelectorAll('.sa-step').length, year: (document.querySelector('.sa-step[data-for="sa-year"] b') || {}).textContent }));
  ok(F0 && !F0.kpis, 'no tiles above the grid (the office: "那四个tile不需要")', F0);
  ok(F0 && F0.nur.join() === 'BNN,UNN 1,UNN 2', 'BNN, UNN 1 and UNN 2 are all out as buttons', F0 && F0.nur);
  ok(F0 && F0.steps === 2 && /^\d{4}$/.test(F0.year), 'Year and Height month are steppers showing their value', F0);
  // Step the year to 2026 and the month to Oct with the arrows.
  for (let k = 0; k < 6 && await page.evaluate(() => document.getElementById('sa-year').value) !== '2026'; k++)
    await page.click(await page.evaluate(() => document.getElementById('sa-year').value) > '2026' ? '.sa-step[data-for="sa-year"] [data-step="-1"]' : '.sa-step[data-for="sa-year"] [data-step="1"]');
  for (let k = 0; k < 12 && await page.evaluate(() => document.getElementById('sa-hmonth').value) !== '10'; k++)
    await page.click(await page.evaluate(() => document.getElementById('sa-hmonth').value) > '10' ? '.sa-step[data-for="sa-hmonth"] [data-step="-1"]' : '.sa-step[data-for="sa-hmonth"] [data-step="1"]');
  ok(await page.evaluate(() => document.querySelector('.sa-step[data-for="sa-hmonth"] b').textContent) === 'Oct', 'the month stepper reads the month it moved to');
  await page.waitForTimeout(200);
  /* The grid IS Life of Plot own: one grid, each plot a Target and an Actual
     row, $ for sales and a seedling for transplant, % of the plot capacity. */
  const G = await page.evaluate(() => {
    const el = document.getElementById('sa-rot-all');
    if (!el) return null;
    const g = [...el.children];
    const row = plot => { const i = g.findIndex(x => x.classList.contains('lp-rot-plot') && x.querySelector('b').textContent === plot); if (i < 0) return null;
      const yms = [...el.querySelectorAll('.lp-rot-mh[data-ym]')].map(x => x.dataset.ym), nM = yms.length, o = Math.max(0, yms.indexOf('2026-01'));
      const cells = a => g.slice(a + 1 + o, a + 13 + o).map(c => ({ s: (c.querySelector('.ln.s') || {}).textContent || '', t: (c.querySelector('.ln.t') || {}).textContent || '', cls: ((c.querySelector('.ln.s') || {}).className || ''), l: [...c.querySelectorAll('.lag')].map(x => x.textContent).join('|') }));
      return { tg: cells(i + 1), ac: cells(i + 2 + nM), lab: [g[i + 1].textContent, g[i + 2 + nM].textContent] }; };
    return { old: !!document.getElementById('sa-grid-sales') || !!document.getElementById('sa-grid-tr'),
      months: g.filter(k => k.classList.contains('lp-rot-mh') && (k.dataset.ym || '').startsWith('2026')).map(k => k.textContent.replace(/^\d{4}/, '').trim()),
      fits: (() => { const w = el.closest('.sa-grid-wrap'); const d = [...el.querySelectorAll('.lp-rot-mh[data-ym]')].pop(); return !!w && w.scrollWidth <= w.clientWidth + 1 && !!d && d.getBoundingClientRect().right <= w.getBoundingClientRect().right + 1; })(),
      charts: document.querySelectorAll('#sa-cyc-charts .lp-cyc-chart').length,
      printBtn: (() => { const b = document.getElementById('sa-print'); return !!b && !b.classList.contains('hidden') && b.getBoundingClientRect().width > 0; })(),
      years: [...new Set([...el.querySelectorAll('.lp-rot-mh[data-ym]')].map(x => x.dataset.ym.slice(0, 4)))],
      plots: g.filter(k => k.classList.contains('lp-rot-plot')).map(k => k.textContent), b1: row('B1') };
  });
  ok(G && !G.old, 'Jualan and Transplant are ONE grid, as on Life of Plot', G && G.old);
  ok(G && G.years.join() === '2026', 'the grid is ONE year, the one picked (the office: "我要一个页面show 12个月")', G && G.years);
  ok(G && G.fits, 'all twelve months fit the card, December not cut off, no sideways scroll', G && G.fits);
  ok(G && G.charts === 2, 'Cycles per plot is on the Site Audit, the two Life of Plot charts', G && G.charts);
  ok(G && G.printBtn, 'a Print button stands beside the Site Audit heading', G && G.printBtn);
  {
    const P = await page.evaluate(() => { const nur = document.getElementById('sa-nursery').value; window.dispatchEvent(new Event('beforeprint')); const a = document.getElementById('print-area');
      const r = { t: [...a.querySelectorAll('.sa-ptitle')].map(t => t.textContent), head: (a.querySelector('.sa-phead') || {}).textContent || '', sign: (a.querySelector('.sa-psign') || {}).textContent || '', back: document.getElementById('sa-nursery').value === nur };
      a.innerHTML = ''; return r; });
    // Each nursery: its sales cycle, then its transplant cycle; every title is its own page.
    const want = ['BNN', 'UNN1', 'UNN2'].map(n => 'STATUS PUSINGAN JUALAN DAN PENANAMAN BIBIT (' + n + ')').concat(['BNN', 'UNN1', 'UNN2'].flatMap(n => ['PUSINGAN JUALAN DI ' + n + ' (TAHUNAN)', 'PUSINGAN PENANAMAN DI ' + n + ' (TAHUNAN)']), ['BNN', 'UNN1', 'UNN2'].map(n => 'KETINGGIAN BIBIT (' + n + ')'));
    ok(P.t.join('|') === want.join('|'), 'Print is the nine sections, all three nurseries, in the office order and words', P.t);
    ok(/MEGA JUTAMAS SDN BHD/.test(P.head) && /MJM NURSERY/.test(P.head) && /Audit Tapak Semaian \(/.test(P.head), 'the office heading heads the printout', P.head);
    ok(['Disediakan oleh', 'Disahkan Oleh', 'Esther Wong', 'Joyce Yii', 'Coco Lau', 'Goh Poh Jee', 'Ryan Lau', 'Pui Yuh Tzer'].every(x => P.sign.includes(x)), 'the signatures close it', P.sign);
    ok(P.back, 'the nursery picked on screen is put back after printing');
  }
  ok(G && G.months.join() === 'Jan,Feb,Mac,Apr,Mei,Jun,Jul,Ogos,Sep,Okt,Nov,Dis', 'twelve month columns, in Bahasa Malaysia', G && G.months);
  ok(G && G.plots[0] === 'B1' && G.plots.length === 2, 'B1 named by its plot only; two BNN plots', G && G.plots);
  if (G && G.b1) {
    const T = G.b1.tg, A = G.b1.ac;
    ok(G.b1.lab.join() === 'Sasaran,Sebenar', 'each plot is a Sasaran row and a Sebenar row', G.b1.lab);
    ok(!A[10].s && !A[10].t && !A[11].s && !A[11].t && T.length === 12, 'Month Oct: the Actual row stops at October, the Target row runs to December (the office: "actual部分就show到11月 但是target可以到12月")', { nov: A[10], dec: A[11] });
    // (this fixture has no culling, so B1 is ONE cycle of five transplants and each round
    // is only a PART of it: the cell is read as a share of that part, 100 for a whole cycle)
    ok(A[3].s === '14%' && /s1/.test(A[3].cls), 'B1 April sales: 87 of the transplant qty, 14%, in the one sales colour', A[3]);
    ok(A[6].s === '85%' && /s1/.test(A[6].cls), 'B1 July: this round so far 2,006 of what it put in: 85%', A[6]);
    ok(A[8].s === '31%', 'B1 September: sold 550 over the transplant qty (the same as its hover): 31%', A[8]);
    ok(T[5].s === '9%', 'B1 June sales target: 612 of the cycle 6,439 (no culling in the fixture, so one cycle) x 90% is 9%', T[5]);
    ok(T[0].t === '27%', 'B1 January transplant target: 1,734 is 27% of its cycle (the office: the share of the cycle, never of the capacity)', T[0]);
    ok(A[5].t === '25%', 'B1 June transplanted 599: 25% of the 2,352 capacity (actual transplant is the one figure read against the capacity)', A[5]);
    ok(T[9].t === '27%', 'B1 October transplant target: 1,740 is 27% of its cycle', T[9]);
  }
  /* The same grid as Life of Plot draws: the shared builder and drawing,
     nothing worked out here again. */
  { const html = fs.readFileSync(path.join(ROOT, 'reporting', 'nursery_dashboard.html'), 'utf8');
    ok(/shared_life_of_plot_build\.js/.test(html) && /lpRotationGridHtml\((lr|all)/.test(html) && /lpRotation\(SA\.model/.test(html),
      'the Site Audit grid is the Life of Plot grid: the same builder and the same drawing'); }
  /* Seedling Height is the month AFTER the one picked (the office: "选 11 月时
     Pusingan 显示到 11 月 Seedling Height 显示 12 月"): pick September, read October. */
  await page.click('.sa-step[data-for="sa-hmonth"] [data-step="-1"]');
  await page.waitForTimeout(150);
  ok(/Sep 2026$/.test(await page.textContent('#sa-rot-title')) && /Sep 2026$/.test(await page.textContent('#sa-h-title')), 'Month Sep: both titles say Sep, and the height bars are the October audits (checked below)', [await page.textContent('#sa-rot-title'), await page.textContent('#sa-h-title')]);
  const Hh = await page.evaluate(() => ({
    bars: document.querySelectorAll('#sa-hchart svg .hit').length,
    suit: !!document.querySelector('#sa-hchart svg line.suit'),
    table: !!document.getElementById('sa-htable'),
    labels: [...document.querySelectorAll('#sa-hchart svg text')].map(t => t.textContent),
  }));
  ok(Hh.bars === 2 && Hh.suit, 'the height chart draws a bar per plot and the 1.5 m line', Hh);
  ok(!Hh.table, 'no table under the height chart, the chart carries the figures', Hh.table);
  ok(Hh.labels.includes('0.83') && Hh.labels.includes('1.60'), 'the chart labels B1 0.83 and B2 1.60', Hh.labels);
  ok(await page.textContent('#card-audit-tr') === '5,504', 'the card counts 2026 transplants across the nurseries (599 + 1,754 + 3,151)', await page.textContent('#card-audit-tr'));
  ok(errors.length === 0, 'no page errors', errors);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
  if (process.env.PDF) { if (process.env.MANY) await page.evaluate(() => { const g = window.saPrintGrid; g.lr = Array.from({ length: 12 }, () => g.lr).flat(); }); await page.evaluate(() => window.dispatchEvent(new Event('beforeprint'))); await page.pdf({ path: process.env.PDF, preferCSSPageSize: true, printBackground: true }); }
  await browser.close(); server.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
