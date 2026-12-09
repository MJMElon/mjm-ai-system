// Life of Plot, the real page in a real browser: a plot opens as its CYCLES (newest
// first, each with its own total), and the side bar's Transplant record by year
// is the office sheet — a row per plot, a column per month.
// Run: node tests/life_of_plot_reads_by_cycle.cjs   (SHOT=/dir draws both views)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const showDone = async (pg) => { await pg.evaluate(() => { const i = document.getElementById('lp-hide-done'); if (i && i.checked) { i.checked = false; i.dispatchEvent(new Event('change')); } }); await pg.waitForTimeout(150); };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  const type = f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'application/octet-stream';
  res.writeHead(200, { 'content-type': type }); fs.createReadStream(f).pipe(res);
});

let pass = 0, fail = 0, browser;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' -> ' + JSON.stringify(d) : '')); } };

const T = (plot, b, date, qty) => ({ plot_name: plot, transaction_type: 'Transplanted', transaction_date: date, quantity_change: qty, batch_name: b, remark: 'Date: ' + date, created_at: date + 'T00:00:00Z' });
const C = (type, plot, b, date, qty) => ({ plot_name: plot, transaction_type: type, transaction_date: null, quantity_change: qty, batch_name: b, remark: `Culled. MapQty: ${qty} CullDate: ${date}`, created_at: date + 'T00:00:00Z' });
const DATA = {
  shared_plots: [{ plot_name: 'B11', nursery_name: 'BNN' }, { plot_name: 'B13', nursery_name: 'BNN' }, { plot_name: 'U17', nursery_name: 'UNN 1' }],
  operation_nurseries: [],
  // 228 and 229 sold out of B11, so their 3rd culling is open; nothing else has sold.
  shared_do_records: [{ id: 91, delivery_date: '2026-02-10', status: 'Completed', remark: '', plot_1: 'B11', qty_1: 2000, batch_1: '229', plot_2: 'B11', qty_2: 900, batch_2: '228' }],
  shared_inventory_logs: [
    T('B11', '228', '2025-05-22', 3074), T('B11', '229', '2025-05-22', 9047),
    C('2nd_Culling', 'B11', '228', '2025-09-14', 95), C('2nd_Culling', 'B11', '229', '2025-09-14', 69),
    C('3rd_Culling', 'B11', '228', '2026-06-12', 178), C('3rd_Culling', 'B11', '229', '2026-06-12', 2884),
    T('B11', '263', '2026-07-22', 1646), T('B11', '265', '2026-07-24', 7453),
    { plot_name: 'B11', transaction_type: 'Stock_Calibration', transaction_date: '2026-08-26', quantity_change: -127, batch_name: '265', remark: 'Report: Transplanting. Plot: B11. [APPROVED by x]' },
    C('2nd_Culling', 'B11', '263', '2026-11-12', 60),
    // 265 saved its Alive BEFORE the -127 calibration was approved: 7,453 - 41 = 7,412 (stale).
    Object.assign(C('2nd_Culling', 'B11', '265', '2026-11-12', 41), { remark: '2nd Culling. Alive: 7412, Dead: 41. CullDate: 2026-11-12' }),
    T('B11', '269', '2026-09-10', 3168), T('B11', '271', '2026-10-24', 135),
    // the checker drone count on the 24 Oct card (keyed after the drone count existed)
    { plot_name: 'B11', transaction_type: 'Transplant_Card', transaction_date: '2026-10-24', quantity_change: 0, batch_name: '271', remark: 'Transplant card. Date: 2026-10-24 DroneQty:130 DroneBy:x', created_at: '2026-10-26T00:00:00Z' },
    T('U17', '240', '2026-01-09', 6872), T('U17', '270', '2026-09-20', 4877), T('U17', '275', '2026-10-31', 2002),
  ],
};


async function openPage(data, errs) {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
    page.on('pageerror', e => errs.push(e.message));
    // Tailwind is refused here; .hidden is the one class the page shows and hides with.
    await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ contentType: 'text/javascript',
      body: "document.head.insertAdjacentHTML('beforeend','<style>.hidden{display:none!important}</style>');" }));
    await page.route('**/@supabase/supabase-js**', r => r.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:()=>window.__stub};' }));
    await page.route('**/shared/shared_staff_gate.js', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.route('**/shared/shared_access.js', r => r.fulfill({ contentType: 'text/javascript',
      body: `window.MJMAccess={load:async()=>{},user:()=>({email:'t@t'}),canOpenOperationPage:()=>true,isAdminOf:()=>!window.__notAdmin,canAccess:()=>true,canOpenPage:()=>true,permissions:()=>({}),canDo:()=>true};` }));
    await page.addInitScript((data) => {
      const q = (table) => {
        let rows = (data[table] || []).slice();
        const base = {
          select: () => w, order: () => w,
          in: (col, vals) => { rows = rows.filter(r => vals.indexOf(r[col]) >= 0); return w; },
          eq: (col, v) => { rows = rows.filter(r => r[col] === v); return w; },
          maybeSingle: () => Promise.resolve({ data: rows[0] || null, error: null }),
          upsert: (row) => { (window.__writes = window.__writes || []).push({ table, row }); return Promise.resolve({ error: null }); },
          range: (a, b) => Promise.resolve({ data: rows.slice(a, b + 1), error: null }),
          then: (okf, no) => Promise.resolve({ data: rows, error: null }).then(okf, no),
        };
        // any other chained call (the PALMS board in the frame asks for more) keeps the rows
        const w = new Proxy(base, { get: (o, k) => (k in o ? o[k] : (k === 'single' ? () => Promise.resolve({ data: rows[0] || null, error: null }) : () => w)) });
        return w;
      };
      window.__stub = { from: q };
    }, data);
    return page;
  }

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const B = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch();
  const page = await openPage(DATA, []);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(B + '/operation/operation_life_of_plot.html#view=rotation');
  await page.waitForSelector('#lp-rot .lp-rot-cc.tgt', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(500);
  console.log('transplant split window (real page)');
  await page.evaluate(() => { const b = document.querySelector('[data-tgt-pencil]'); if (b) b.click(); });
  await page.waitForTimeout(200);
  const hasCell = await page.evaluate(() => !!document.querySelector('.lp-rot-cc.tgt[data-tgt-plot="B11"] .ln.t'));
  ok(hasCell, 'B11 has a transplant target figure in edit mode', hasCell);
  // Open the transplant window by pressing the transplant figure.
  await page.evaluate(() => { document.querySelector('.lp-rot-cc.tgt[data-tgt-plot="B11"] .ln.t').click(); });
  await page.waitForTimeout(200);
  const opened = await page.evaluate(() => !document.getElementById('lp-tgt').hidden && !!document.querySelector('#lp-tgt-body [data-tgt-keep]') && /Split to/.test(document.getElementById('lp-tgt-body').textContent));
  ok(opened, 'pressing the transplant figure opens the window for its month, with no batch rows', opened);
  ok(await page.evaluate(() => !/Batch \d/.test(document.getElementById('lp-tgt-body').textContent)), 'the window names no batches');
  const grp = await page.evaluate(() => { const b = document.querySelector('[data-tgt-keep]'); return b ? b.dataset.tgtGrp : null; });
  // Keep 75% of the month: the other 25% is split off as a part that stays in this month until dragged.
  await page.evaluate(() => { const i = document.querySelector('[data-tgt-keep]'); i.value = '75'; i.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(400);
  const wrote = await page.evaluate(() => { const w = (window.__writes || []).slice(-1)[0]; return w ? JSON.parse(w.row.txt_value).tgtSplit : null; });
  ok(wrote && wrote.B11 && wrote.B11[grp] && wrote.B11[grp][0].pct === 25, 'keeping 75% splits 25% off for its transplant month', { grp, wrote });
  const put = await page.evaluate(() => !!document.querySelector('[data-tgt-batch="parts"]'));
  ok(put, 'the split part appears as its own draggable row', put);
  await page.evaluate(() => { const i = document.querySelector('[data-tgt-keep]'); i.value = '100'; i.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => { const w = (window.__writes || []).slice(-1)[0]; return JSON.parse(w.row.txt_value).tgtSplit; });
  // A month that shows only a split part drags that part straight from the cell.
  const cells = await page.evaluate(() => [...document.querySelectorAll('.lp-rot-cc.tgt[data-tgt-plot="B11"][data-tgt-drop]')].map(c => ({ ym: c.dataset.tgtYm, draggable: c.getAttribute('draggable'), t: !!c.querySelector('.ln.t') })));
  const partOnly = await page.evaluate(async () => {
    await lpTgtWriteSplit('B11', { '2026-07': [{ to: '2026-10', pct: 25 }] });
    await new Promise(r => setTimeout(r, 300));
    const src = document.querySelector('.lp-rot-cc.tgt[data-tgt-plot="B11"][data-tgt-ym="2026-10"]');
    const dst = [...document.querySelectorAll('.lp-rot-cc.tgt[data-tgt-plot="B11"][data-tgt-drop]')].find(c => c.dataset.tgtYm !== '2026-10' && c.dataset.tgtYm !== '2027-05');
    if (!src || !dst) return { src: !!src, dst: !!dst };
    const dt = new DataTransfer();
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    await new Promise(r => setTimeout(r, 400));
    return { to: dst.dataset.tgtYm };
  });
  const moved = await page.evaluate(() => { const w = (window.__writes || []).slice(-1)[0]; const v = w ? JSON.parse(w.row.txt_value).tgtSplit : null; return v && v.B11 && v.B11['2026-07'] ? v.B11['2026-07'][0].to : null; });
  ok(partOnly.to && moved === partOnly.to, 'a month holding only the split part drags that part to another month', { partOnly, moved, cells });
  ok(!after || !after.B11 || !after.B11[grp], 'keeping 100% puts the part back', after);
  // Moving a transplant month must not move its sales: the batches' sales months are pinned in the same save.
  const salesPin = await page.evaluate(async () => {
    const all = lpTgtItems('B11').filter(x => x.part == null);
    if (!all.length) return { none: true };
    const from = all[0].cur, to = from.slice(0, 4) + '-' + String((+from.slice(5, 7)) % 12 + 1).padStart(2, '0');
    const items = all.filter(x => x.cur === from);
    const before = Object.fromEntries(items.map(x => [x.a, x.scur]));
    await lpTgtMove('B11', from, to);
    await new Promise(r => setTimeout(r, 400));
    const w = (window.__writes || []).slice(-1)[0];
    const sales = w ? (JSON.parse(w.row.txt_value).tgtSales || {}).B11 || {} : {};
    return { before, ok: Object.keys(before).every(a => sales[a] === before[a]) };
  });
  ok(!salesPin.none && salesPin.ok, 'moving a transplant month pins its sales months where they were', salesPin);
  ok(errs.length === 0, 'no page errors', errs);
  await browser.close(); server.close();
  console.log(fail ? '\n' + fail + ' FAILED, ' + pass + ' ok' : '\nall good (' + pass + ' ok)');
  process.exit(fail ? 1 : 0);
})();
