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

let pass = 0, fail = 0;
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
    { plot_name: null, transaction_type: 'Seeds_Received', transaction_date: '2026-02-01', quantity_change: 9000, batch_name: '270', breed_name: 'IOI DxP', created_at: '2026-02-02T00:00:00Z' },
  ],
  // Bird Eye View: what the Summary Report says stands, and the latest height audit.
  shared_plot_batch_balance: [{ plot_name: 'U17', batch_name: '270', qty: 4500 }, { plot_name: 'U17', batch_name: '275', qty: 2000 }, { plot_name: 'B11', batch_name: '269', qty: 0 }],
  audit_height_records: [{ plot: 'U17', batch: '270', sample_1: 100, sample_2: 110, sample_3: 120, date: '2026-12-01' },
                         { plot: 'U17', batch: '270', sample_1: 50, sample_2: 50, sample_3: 50, date: '2026-10-01' }],
};

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const B = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  async function openPage(data, errs) {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
    page.on('pageerror', e => errs.push(e.message));
    // Tailwind is refused here; .hidden is the one class the page shows and hides with.
    await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ contentType: 'text/javascript',
      body: "document.head.insertAdjacentHTML('beforeend','<style>.hidden{display:none!important}</style>');" }));
    /* Life of Plot reads each batch's Tab 6 in a hidden frame. That frame loads the batch
       page with the same route, and gets an inert client (every call answers nothing), so
       the frame finishes instead of throwing. Every other page keeps the stub it always had. */
    const INERT = 'var P=function(){return new Proxy(function(){},{get:function(t,k){return k===\'then\'?function(res){res({data:[],error:null});}:P();},apply:function(){return P();}});};';
    await page.route('**/@supabase/supabase-js**', r => r.fulfill({ contentType: 'text/javascript', body: INERT + 'window.supabase={createClient:function(){return /operation_batch_detail/.test(location.pathname)?P():window.__stub;}};' }));
    await page.route('**/shared/shared_staff_gate.js', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.route('**/shared/shared_access.js', r => r.fulfill({ contentType: 'text/javascript',
      body: `window.MJMAccess={load:async()=>{},user:()=>({email:'t@t'}),canOpenOperationPage:()=>true,isAdminOf:()=>!window.__notAdmin,canAccess:()=>true,canOpenPage:()=>true,permissions:()=>({}),canDo:()=>true};` }));
    await page.addInitScript(() => { window.LP_NO_FRAMES = true; });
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
  const errs = [];
  const page = await openPage(DATA, errs);

  await page.goto(B + '/operation/operation_life_of_plot.html#plot=B11');
  await page.waitForSelector('#lp-timeline-box .lp-cyc', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(600);

  console.log('0. completed cycles are hidden every time the page is opened');
  const hd00 = await page.evaluate(() => { const i = document.getElementById('lp-hide-done'); return (i ? i.checked : null) + '|' + [...document.querySelectorAll('#lp-timeline-box .lp-cyc')].map(c => c.dataset.cycle).join(); });
  ok(hd00 === 'true|2', 'opened: the Hide completed cycles tick is on and only the on going cycle shows', hd00);
  ok(!/localStorage[^\n]*lp_hide_done/.test(fs.readFileSync(path.join(ROOT, 'operation/operation_life_of_plot.html'), 'utf8')), 'the tick is not kept between page loads');
  await page.evaluate(() => { const i = document.getElementById('lp-hide-done'); i.checked = false; i.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(200);

  console.log('1. a plot opens as its cycles, newest first');
  const cyc = await page.evaluate(() => [...document.querySelectorAll('#lp-timeline-box .lp-cyc')].map(c => ({
    n: c.dataset.cycle, head: c.querySelector('.lp-cyc-h').textContent.replace(/\s+/g, ' ').trim(),
    secs: [...c.querySelectorAll('table.lp-x thead tr.grp-h th')].map(x => x.textContent.trim()),
    heads: [...c.querySelectorAll('table.lp-x thead tr:not(.grp-h) th')].map(x => x.textContent.trim()).join(),
    batches: [...c.querySelectorAll('table.lp-x tbody td.batch')].map(td => td.textContent.trim()),
    rows: [...c.querySelectorAll('table.lp-x tbody tr')].map(tr => [...tr.children].map(td => td.textContent.trim()).join('|')),
    foot: [...c.querySelectorAll('table.lp-x tfoot td')].map(td => td.textContent.trim()).join('|'),
  })));
  ok(cyc.length === 2, 'B11 shows two cycle cards', cyc.length);
  ok(cyc[0] && cyc[0].n === '2' && /On going/.test(cyc[0].head) && /12,275/.test(cyc[0].head) && !/→|days/.test(cyc[0].head),
     'the current cycle is on top, 12,275 transplanted this cycle, and no date span or day count on its head', cyc[0] && cyc[0].head);
  ok(cyc[0] && cyc[0].batches.join() === '263,265,269,271', '…holding only its own batches', cyc[0] && cyc[0].batches);
  ok(cyc[1] && /Completed/.test(cyc[1].head) && /12,121/.test(cyc[1].head) && !/→|days/.test(cyc[1].head) && cyc[1].batches.join() === '228,229',
     'cycle 1 under it: 228 + 229, 12,121', cyc[1] && cyc[1].head);
  ok(cyc[0] && cyc[0].secs.join() === 'Batch,Transplanting,2nd Culling,3rd Culling' && cyc[0].heads === 'Date,Transplanted,Date,Alive,Dead,Culling rate (%),Date,Pending culling,Drone Count,Variance,Culling rate (%)', 'one table read across: Batch, then Transplanting, 7th Month 2nd Culling, 3rd Culling side by side', cyc[0] && cyc[0].secs);
  const r265 = cyc[0] && cyc[0].rows.find(r => r.startsWith('265|'));
  ok(r265 && r265.split('|')[2] === '7,326' && r265.split('|')[3] === '7,285' && r265.split('|')[4] === '41',
     'Alive is worked out live: 7,326 transplanted (after the -127) less 41 dead is 7,285, never the stale 7,412 saved in the remark', r265);
  ok(cyc[1] && cyc[1].rows[0] === '228|2025-05-22|3,074|2025-09-14|2,979|95|3.09%|2026-06-12|178|178|0|5.79%',
     'batch 228 on one line: date and 3,074 transplanted; 2nd alive 2,979, dead 95, 3.09%; 3rd pending 178, drone 178, variance 0, 5.79%', cyc[1] && cyc[1].rows[0]);
  const sp = await page.evaluate(() => [...document.querySelectorAll('.lp-cyc')].map(c => [...c.querySelectorAll('tbody td[rowspan]')].filter(td => /^\d{4}-\d\d-\d\d$/.test(td.textContent.trim())).map(td => td.textContent.trim() + 'x' + td.rowSpan).join()).join(';'));
  ok(sp === '2026-11-12x2;2025-09-14x2,2026-06-12x2', 'the 2nd and 3rd culling dates of batches culled the same day are one merged cell', sp);
  ok(cyc[1] && cyc[1].rows[1] === '229|2025-05-22|9,047|8,978|69|0.76%|2,884|2,884|0|31.88%', 'batch 229 below it, its 2nd and 3rd culling dates merged into 228\'s (same day)', cyc[1] && cyc[1].rows[1]);
  ok(cyc[1] && cyc[1].foot === 'Total · plot||12,121||11,957|164|1.35%||3,062|3,062|0|25.26%', 'the cycle 1 total is the office B11 sheet: 11,957 / 164 / 1.35%, 3,062 / 25.26%', cyc[1] && cyc[1].foot);
  ok(cyc[0] && cyc[0].rows[1] === '265|2026-07-24|7,326|7,285|41|0.56%', 'batch 265 (2nd culling date merged with 263): census 7,326 after its -127 calibration; its Est. Apr 2027 is the cell above, shared', cyc[0] && cyc[0].rows[1]);
  const est1 = await page.evaluate(() => { const c = [...document.querySelectorAll('#lp-timeline-box .lp-cyc')][0].querySelector('td.est[rowspan]'); return c ? c.textContent + '|' + c.rowSpan : null; });
  ok(est1 === 'Est. Apr 2027|2', 'rows due in the same month share one estimate cell (263 and 265: Est. Apr 2027 over two rows)', est1);
  ok(cyc[0] && cyc[0].rows[3] === '271|2026-10-24|135|Est. Feb 2027|Est. Jul 2027', 'a culling not keyed yet is one blank cell with when it is due: 2nd the 4th month, 3rd the 9th month after transplant', cyc[0] && cyc[0].rows[3]);
  ok(cyc[0] && cyc[0].foot.startsWith('Total · plot||12,275||12,174|101|0.82%|') && cyc[0].foot.endsWith('0.82%|'), 'cycle 2 total: transplanted 12,275, alive 12,174, dead 101, 0.82%', cyc[0] && cyc[0].foot);
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'lop_cycles.png'), fullPage: true });
  const hd0 = await page.evaluate(() => { const l = document.querySelector('.lp-hide-done'); return l ? l.textContent.trim() + '|' + document.getElementById('lp-hide-done').checked : null; });
  ok(hd0 === 'Hide completed cycles (1)|false', 'a Hide complete cycles tick, counting the complete cycles (unticked above)', hd0);
  await page.evaluate(() => { const i = document.getElementById('lp-hide-done'); i.checked = true; i.dispatchEvent(new Event('change')); });
  const hd1 = await page.evaluate(() => [...document.querySelectorAll('#lp-timeline-box .lp-cyc')].map(c => c.dataset.cycle).join() + '|' + document.getElementById('lp-hide-done').checked + '|' + localStorage.getItem('lp_hide_done'));
  ok(hd1 === '2|true|null', 'ticked: only the on going cycle is shown, nothing stored on the device', hd1);
  await page.evaluate(() => { const i = document.getElementById('lp-hide-done'); i.checked = false; i.dispatchEvent(new Event('change')); });
  const hd2 = await page.evaluate(() => [...document.querySelectorAll('#lp-timeline-box .lp-cyc')].map(c => c.dataset.cycle).join());
  ok(hd2 === '2,1', 'unticked: both cycles again', hd2);

  console.log('2. the side bar opens the transplant record by year');
  const side = await page.evaluate(() => [...document.querySelectorAll('#lp-side .lp-side-b')].map(b => b.lastChild.textContent.replace(/\s+/g, ' ').trim()));
  ok(side.join('|') === 'PN|BNN|UNN 1|UNN 2|Annual Transplanting Records|PALMS|Plot & Cycle Records|Sales & Transplanting Performance|Life of Seedlings|Settings', 'the side bar: Bird Eye View PN, BNN, UNN 1, UNN 2 (the office order), Life of Plot (Main Nursery) A to Z, Life of Seedlings, and Settings at the foot', side);
  const lines2 = await page.evaluate(() => [...document.querySelectorAll('#lp-side .lp-side-b')].filter(b => /record|Cycles/.test(b.textContent)).map(b => {
    const r = document.createRange(), node = b.lastChild, words = [], txt = node.textContent; let i = 0;
    for (const w of txt.split(/[ \u00a0]/)) { const at = txt.indexOf(w, i); r.setStart(node, at); r.setEnd(node, at + w.length); words.push([w, Math.round(r.getBoundingClientRect().top)]); i = at + w.length; }
    const byTop = {}; words.forEach(([w, top]) => (byTop[top] = byTop[top] || []).push(w));
    return Object.keys(byTop).sort((a, b) => a - b).map(k => byTop[k].join(' ')); }));
  ok(lines2.length === 0 || lines2.every(l => l.every(x => x.trim())), 'every side bar label reads as whole words, line by line', lines2);
  await page.click('#lp-side button[data-view="record"]');
  await page.waitForTimeout(200);
  const rec = await page.evaluate(() => {
    const t = document.getElementById('lp-rec-table');
    const rowOf = n => { const tr = [...t.querySelectorAll('tbody tr')].find(r => r.firstElementChild && (r.dataset.plot === n || r.firstElementChild.textContent.trim() === n)); return tr ? [...tr.children].slice(1).map(td => td.textContent.trim()) : null; };
    return { shown: !document.getElementById('lp-record').classList.contains('hidden') && document.getElementById('lp-plots-view').classList.contains('hidden'),
      head: [...t.querySelectorAll('thead th')].map(th => th.textContent.trim()),
      b11: rowOf('B11'), b13: rowOf('B13'), totBNN: rowOf('Total BNN'), sum26: rowOf('Total transplanted 2026'), sum25: rowOf('Total transplanted 2025'),
      years: [...document.querySelectorAll('#lp-head-year option')].map(o => o.value + (o.selected ? '*' : '')),
      yearBox: !document.getElementById('lp-head-year-wrap').classList.contains('hidden') && !!document.getElementById('lp-head-year').closest('.lp-head') };
  });
  ok(rec.shown, 'the record replaces the plot list');
  ok(rec.head.join() === 'Month,Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec,Total', 'a column per month, then the year total', rec.head);
  ok(rec.b11 && rec.b11.join('|') === '||||||8,972||3,168|135|||12,275', 'B11: Jul 8,972, Sep 3,168, Oct 135 — the office sheet, calibration included', rec.b11);
  ok(rec.b13 && rec.b13.every(v => v === ''), 'B13, never transplanted, keeps its empty row', rec.b13);
  ok(rec.totBNN && rec.totBNN[6] === '8,972' && rec.totBNN[12] === '12,275', 'BNN has a total row', rec.totBNN);
  ok(rec.sum26 && rec.sum26[0] === '6,872' && rec.sum25 && rec.sum25[4] === '12,121', 'summary on top: 2026 by month, and 2025 beside it', [rec.sum26, rec.sum25]);
  { const ny = new Date().getFullYear(); ok(rec.years[0] === String(ny + 1) && rec.years[1] === ny + '*' && rec.years.includes('2025'), 'the year dropdown beside the location: next year too, this year picked', rec.years); ok(rec.yearBox, 'the year is a dropdown in the header, beside the location', rec.yearBox); }
  { const sk = await page.evaluate(() => { const w = document.querySelector('#lp-head-year-wrap .cf-wrap'); const b = w && w.querySelector('.cf-btn');
      return { skinned: !!b, label: b ? b.textContent.trim() : '', nativeHidden: getComputedStyle(document.getElementById('lp-head-year')).display === 'none' }; });
    ok(sk.skinned && sk.nativeHidden && sk.label === String(new Date().getFullYear()), 'the Year dropdown wears the Customer Order Documentation skin (shared_cf_select)', sk); }
  { await page.click('#lp-head-year-wrap .cf-btn'); await page.waitForTimeout(150);
    const op = await page.evaluate(() => { const m = document.querySelector('#lp-head-year-wrap .cf-menu'); if (!m) return 'no menu'; const r = m.getBoundingClientRect();
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + 12); return { h: Math.round(r.height), onTop: !!(at && m.contains(at)) }; });
    ok(op && op.h > 20 && op.onTop, 'the Year menu opens over the page, not cut off by the header card', op);
    await page.keyboard.press('Escape'); await page.mouse.click(5, 900); }
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'lop_record.png'), fullPage: true });
  const frz = await page.evaluate(() => {
    const w = document.querySelector('#lp-record .lp-rec-wrap'); if (!w) return 'no frame';
    w.style.maxHeight = '160px'; w.scrollTop = 120;
    const th = w.querySelector('thead th'); if (!th) return 'no head';
    return { scrolled: w.scrollTop, gap: Math.round(th.getBoundingClientRect().top - w.getBoundingClientRect().top) };
  });
  const frzL = await page.evaluate(() => {
    const w = document.querySelector('#lp-record .lp-rec-wrap'); if (!w) return 'no frame';
    w.style.maxWidth = '420px'; w.scrollLeft = 200;
    const td = w.querySelector('tbody tr.plotrow td:first-child'); if (!td) return 'no plot cell';
    const r = { scrolled: w.scrollLeft, gap: Math.round(td.getBoundingClientRect().left - w.getBoundingClientRect().left) };
    w.style.maxWidth = ''; w.scrollLeft = 0; return r;
  });
  // The office: "为什么有些电脑要左右scroll" — on a laptop or a desk screen the
  // record fits its panel; only a phone may scroll sideways.
  for (const vw of [1280, 1366, 1440, 1920]) {
    await page.setViewportSize({ width: vw, height: 900 });
    const fit = await page.evaluate(() => { const w = document.querySelector('#lp-record .lp-rec-wrap'); if (!w) return 'no frame';
      const cut = [...w.querySelectorAll('td,th')].filter(c => c.scrollWidth > c.clientWidth + 1).length;
      return { over: w.scrollWidth - w.clientWidth, cut, which: [...w.querySelectorAll('td,th')].filter(c => c.scrollWidth > c.clientWidth + 1).map(c => c.textContent.trim().slice(0,30)) }; });
    ok(fit && fit.over <= 1 && fit.cut === 0, 'at ' + vw + 'px the transplant record fits with no sideways scroll and no figure cut', fit);
  }
  await page.setViewportSize({ width: 1500, height: 1000 });
  ok(frzL && frzL.scrolled > 0 && Math.abs(frzL.gap) <= 2, 'the plot column stays on the left while the record scrolls sideways', frzL);
  ok(frz && frz.scrolled > 0 && Math.abs(frz.gap) <= 2, 'the month row stays at the top while the record scrolls', frz);
  await page.evaluate(() => { const w = document.querySelector('#lp-record .lp-rec-wrap'); if (w) { w.style.maxHeight = ''; w.scrollTop = 0; } });

  await page.evaluate(y => { const s = document.getElementById('lp-head-year'); s.value = y; s.dispatchEvent(new Event('change', { bubbles: true })); }, '2025');
  const b11_25 = await page.evaluate(() => { const tr = document.querySelector('#lp-rec-table tbody tr.plotrow[data-plot="B11"]'); return [...tr.children].slice(1).map(td => td.textContent.trim()); });
  ok(b11_25[4] === '12,121', 'picking 2025 shows May 2025: 12,121', b11_25);
  const maxB11 = await page.evaluate(() => { const s = document.querySelector('#lp-rec-table tr.plotrow[data-plot="B11"] td.batch .lp-maxcap'); return s ? s.textContent : null; });
  const cyclesB11 = await page.evaluate(() => { const p = MODEL.groups.flatMap(g => g.plots).find(x => x.plot === 'B11'); return p ? p.cycles.map(c => c.tAdj) : null; });
  ok(maxB11 === 'Max ' + Math.max(...(cyclesB11 || [0])).toLocaleString('en-MY'), 'under B11 its max capacity: the most it took in one cycle', [maxB11, cyclesB11]);

  const before = await page.evaluate(() => { document.querySelector('#lp-rec-table tr.plotrow[data-plot="B11"] td:nth-child(5)').click(); return location.hash; });
  ok(!/plot=/.test(before), 'clicking a figure in the row does not open the plot', before);
  await page.hover('#lp-rec-table tr.plotrow[data-plot="B11"] td:nth-child(6)');
  const tip = await page.evaluate(() => { const e = document.getElementById('lp-tip'); return e && getComputedStyle(e).display !== 'none' ? e.textContent : ''; });
  ok(/^Batch 228: 3,074\nBatch 229: 9,047$/.test(tip), 'hovering a figure floats only the batches it is made of, no plot or month (both are frozen on screen)', tip);
  await page.click('#lp-rec-table tr.plotrow[data-plot="B11"] td.batch');
  await page.waitForTimeout(200);
  const back = await page.evaluate(() => !document.getElementById('lp-detail').classList.contains('hidden') && document.querySelectorAll('#lp-timeline-box .lp-cyc').length);
  ok(back === 2, 'a plot in the record opens its cycles', back);

  console.log('3. PALMS opens inside this page, under the same side bar');
  const pageErrs = errs.length;
  await page.waitForTimeout(1500);
  const pre = await page.evaluate(() => document.getElementById('lp-palms-frame').getAttribute('src'));
  ok(/^\.\.\/nursery_ops\/nursery_ops_palms_board\.html\?embed=1&t=\d+$/.test(pre), 'PALMS is loaded in the background before anybody presses it', pre);
  await page.evaluate(() => { window.__boardLoads = 0; document.getElementById('lp-palms-frame').addEventListener('load', () => window.__boardLoads++); });
  await page.click('#lp-side button[data-view="palms-board"]');
  await page.waitForTimeout(300);
  const pb = await page.evaluate(() => ({
    shown: !document.getElementById('lp-palms').classList.contains('hidden'),
    others: ['lp-record', 'lp-plots-view'].every(id => document.getElementById(id).classList.contains('hidden')),
    src: document.getElementById('lp-palms-frame').getAttribute('src'),
    on: [...document.querySelectorAll('#lp-side .lp-side-b.on')].map(b => b.dataset.view),
    side: (s => !!s && getComputedStyle(s).display !== 'none' && s.getBoundingClientRect().width > 0)(document.getElementById('lp-side')),
    hash: location.hash }));
  const heads = await page.evaluate(() => [...document.querySelectorAll('#lp-side .lp-side-h')].map(h => h.textContent.trim()));
  ok(heads.join('|') === 'Bird Eye View|Life of Plot (Main Nursery)|Life of Seedlings', 'three headings, A to Z; PALMS is inside Life of Plot (Main Nursery)', heads);
  ok(pb.shown && pb.others, 'the Plot Status Map replaces the plot list and the record', pb);
  ok(/^\.\.\/nursery_ops\/nursery_ops_palms_board\.html\?embed=1&t=\d+$/.test(pb.src), 'the frame opens the real PALMS board, embedded', pb.src);
  ok(pb.on.join() === 'palms-board' && pb.side, 'the side bar stays, with Plot Status Map lit', pb.on);
  ok(pb.hash === '#view=palms-board', 'the address says which, so a reload comes back to it', pb.hash);
  await page.click('#lp-side button[data-view="palms-stages"]');
  const ps = await page.evaluate(() => ({ st: document.getElementById('lp-palms-frame-st').getAttribute('src'), board: document.getElementById('lp-palms-frame').getAttribute('src'),
    stShown: getComputedStyle(document.getElementById('lp-palms-frame-st')).display !== 'none', boardShown: getComputedStyle(document.getElementById('lp-palms-frame')).display !== 'none' }));
  ok(/^\.\.\/nursery_ops\/nursery_ops_palms_stages\.html\?embed=1&t=\d+$/.test(ps.st) && ps.stShown && !ps.boardShown, 'PALMS Settings opens the stage list in a frame of its own', ps);
  ok(/^\.\.\/nursery_ops\/nursery_ops_palms_board\.html\?embed=1&t=\d+$/.test(ps.board), 'the board frame is left as it was', ps.board);
  await page.click('#lp-side button[data-view="plots"]');
  await page.click('#lp-side button[data-view="palms-board"]');
  await page.waitForTimeout(400);
  const reload = await page.evaluate(() => window.__boardLoads);
  ok(reload === 0, 'opening PALMS again after Settings and Plots does not load it again', reload);
  await page.click('#lp-side button[data-view="plots"]');
  const backToPlots = await page.evaluate(() => document.getElementById('lp-palms').classList.contains('hidden') && !document.getElementById('lp-plots-view').classList.contains('hidden'));
  ok(backToPlots, 'and Plots & cycles comes back');
  // Nursery Overview: Bird Eye View is a location each, and Life of Seedlings is the
  // Operation Reports report opened alone (?view=los) in a frame.
  await page.click('#lp-side button[data-view="bev-unn1"]');
  const bev = await page.evaluate(() => ({ shown: !document.getElementById('lp-bev').classList.contains('hidden'),
    t: document.getElementById('lp-title').textContent, plots: document.getElementById('lp-plots-view').classList.contains('hidden'), hash: location.hash }));
  ok(bev.shown && bev.t === 'Bird Eye View' && bev.plots && bev.hash === '#view=bev-unn1', 'Bird Eye View opens its location', bev);
  await page.waitForFunction(() => /seedlings/.test(document.getElementById('lp-sub').textContent), null, { timeout: 8000 }).catch(() => {});
  // No table under the map (the office: "不要Table在下面的"): pointing at a plot floats it all.
  const bt = await page.evaluate(() => {
    const tip = document.createElement('div'); tip.innerHTML = bevTipHtml('U17');
    return { table: !!document.querySelector('#lp-bev table, #lp-bev-table'), sub: document.getElementById('lp-sub').textContent,
      heads: [...tip.querySelectorAll('thead th')].map(t => t.textContent.trim()).join('|'),
      rows: [...tip.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => td.textContent.replace(/\s+/g, ' ').trim()).join('|')),
      head: tip.querySelector('.tt-h').textContent.replace(/\s+/g, ' ').trim() };
  });
  ok(!bt.table, 'no table under the map', bt.table);
  ok(bt.heads === 'Batch|Breed|Qty|Matured|Avg height|Age', 'pointing at a plot: batch, breed, qty, matured, average height, age', bt.heads);
  const ageNow = Math.floor(Math.max(0, Math.floor((new Date() - new Date('2026-02-01')) / 86400000)) / 30.44);
  ok(bt.rows[0] === '270|IOI|4,500|Jun2027|110.0 cm1 Dec 2026|' + ageNow + 'm',
     'a row: breed as IOI, the Summary Report qty, first transplant + 9 months, the latest audit day averaged, months since seed in', bt.rows);
  ok(bt.rows.length === 2 && /^275\|–\|2,000\|Jul2027\|–\|–$/.test(bt.rows[1]), 'a batch with no breed, height or seed-in reads a dash, never a guess', bt.rows[1]);
  ok(/^U176,500 seedlings$/.test(bt.head) && /^UNN 1 · 6,500 seedlings · 1 plot · 2 batches$/.test(bt.sub), 'the plot total on the card, the location total under the heading', bt);
  // Matured and Age follow the Monthly Maturity Allocation: the age and maturity
  // rules are lifted out of operation_stock_sales.js and must agree.
  const SS = fs.readFileSync(path.join(ROOT, 'operation/operation_stock_sales.js'), 'utf8');
  const lift = n => { const i = SS.indexOf('function ' + n + '('); let d = 0, j = SS.indexOf('{', i); for (; j < SS.length; j++) { if (SS[j] === '{') d++; else if (SS[j] === '}' && !--d) break; } return SS.slice(i, j + 1); };
  const mmaAge = new Function(lift('seedlingAgeMonths') + '; return seedlingAgeMonths;')();
  require(path.join(ROOT, 'shared/shared_bird_eye.js'));
  const BE = globalThis.MJMBirdEye;
  const agree = ['2026-02-01', '2025-05-31T10:00:00Z', '2024-12-31', '2026-12-01'].every(d => mmaAge(d) === BE.ageFrom(d));
  ok(agree, 'Age is the Monthly Maturity Allocation age (seedlingAgeMonths), on every date tried');
  // PN age counts from the day the tray was sown (the office: PN的Age从Planting date算); BNN/UNN from seed in.
  const pnAge = BE.build({ seeds: [{ batch_name: '280', transaction_date: '2026-06-01' }],
    planted: [{ batch_name: '280', plot_name: 'P1', transaction_date: '2026-10-10' }],
    trays: [{ tray: 'P1', batches: [{ batch: '280', qty: 500 }] }],
    plots: [{ plot_name: 'U1', nursery_name: 'UNN 1' }], balance: [{ plot_name: 'U1', batch_name: '280', qty: 100 }] }, '2026-12-17');
  const pnR = pnAge.find(r => r.nursery === 'PN'), mnR = pnAge.find(r => r.plot === 'U1');
  ok(pnR && pnR.age === 2 && mnR && mnR.age === 6, 'PN age from its planting date (2m), a main-nursery row from seed in (6m)', pnAge.map(r => r.plot + ':' + r.age));
  // Height is by BATCH (the office: 高度是by batch的, 有一个Data就全部都是): one audit answers every row of that batch.
  const hB = BE.build({ trays: [{ tray: 'P1', batches: [{ batch: '280', qty: 500 }] }, { tray: 'P2', batches: [{ batch: '280', qty: 300 }, { batch: '281', qty: 200 }] }],
    heights: [{ plot: 'P1', batch: '280', date: '2026-12-01', sample_1: 40, sample_2: 50, sample_3: 45 }] }, '2026-12-17');
  const hOf = (t, b) => { const r = hB.find(x => x.plot === t && x.batch === b); return r && r.height ? r.height.avg : null; };
  ok(hOf('P1', '280') === 45 && hOf('P2', '280') === 45 && hOf('P2', '281') === null, 'one audit of batch 280 is its height in every tray, batch 281 has none', hB.map(r => r.plot + '/' + r.batch + ':' + (r.height ? r.height.avg : '-')));
  const mmaMat = d => { const m = new Date(d); m.setMonth(m.getMonth() + 9); return m.getFullYear() + '-' + String(m.getMonth() + 1).padStart(2, '0'); };
  const ymOf = d => { const m = BE.plus9(d); return m.getFullYear() + '-' + String(m.getMonth() + 1).padStart(2, '0'); };
  ok(['2026-09-20', '2026-05-31', '2025-12-31'].every(d => mmaMat(d) === ymOf(d)), 'Matured is the Monthly Maturity Allocation maturity date (first transplant, setMonth + 9), 31 May included');
  const prBE = BE.build({ balance: [{ plot_name: 'B4-R', batch_name: '233', qty: 50 }, { plot_name: 'B9-R', batch_name: '999', qty: 7 }],
    transplants: [{ plot_name: 'B9', batch_name: '233', transaction_type: 'Transplanted', transaction_date: '2025-03-10' }, { plot_name: 'B2', batch_name: '233', transaction_type: 'Transplanted', transaction_date: '2025-01-05' }],
    transfers: [{ plot_name: 'B4-R', batch_name: '233', transaction_type: 'Cull3_Transfer', transaction_date: '2026-01-01' }, { plot_name: 'B9-R', batch_name: '999', transaction_type: 'Cull3_Transfer', transaction_date: '2026-03-15' }] });
  ok(prBE[0].matured === '2025-10' && prBE[1].matured === '2026-03', 'a Plot-R row takes the batch earliest maturity, else the day it arrived, as on the Plot-R tab', prBE);
  ok(['AA Hybrida 1S', 'UPB PREMIER HYBRID', 'IOI DxP HYBRID'].map(BE.breedShort).join() === 'AAR,UPB,IOI', 'breed as the office writes it: AAR, UPB, IOI');
  ok(BE.plus3Month('2026-07-18') === '2026-10' && BE.plus3Month('2026-11-30') === '2027-02', 'a PN tray matures the month it was sown plus three, the 30th included');
  const pnBE = BE.build({ trays: [{ tray: 'P1', batches: [{ batch: '271', qty: 2560 }] }], planted: [{ plot_name: 'P1', batch_name: '271', transaction_date: '2026-07-18' }] });
  ok(pnBE[0].nursery === 'PN' && pnBE[0].matured === '2026-10' && pnBE[0].planted === '2026-07-18', 'a PN row carries its sown day and its maturity', pnBE);
  const pnLay = await page.evaluate(() => pnDefault([{ tray: 'P1' }, { tray: 'P8' }, { tray: 'P9' }, { tray: 'P10' }, { tray: 'P30' }, { tray: 'P31' }, { tray: '1' }, { tray: '2' }, { tray: 'PREMIUM CARE' }, { tray: 'DOUBLE-TONE' }, { tray: 'X9' }]));
  ok(pnLay.P1.o === 'h' && pnLay.P1.x === 0 && pnLay.P8.o === 'h' && pnLay.P8.y > pnLay.P1.y && pnLay.P9.o === 'v' && pnLay.P9.y === 0 && pnLay.P30.x > pnLay.P9.x
     && pnLay.P31.o === 'v' && pnLay.P31.y > pnLay.P9.y && pnLay.P31.x === pnLay.P9.x && pnLay['2'].y > pnLay.P31.y,
     'PN is laid out like the office sheet: P1 to P8 across down the left, P9 to P30 upright along the top, P31 to P52 under them, the rest below', pnLay);
  ok(pnLay['1'].x === pnLay.P31.x && pnLay['2'].x === pnLay.P10.x && pnLay['1'].y > pnLay.P31.y && pnLay.PREMIUMCARE.o === 'h' && pnLay.PREMIUMCARE.y > pnLay.P8.y
     && pnLay.DOUBLETONE.y > pnLay.PREMIUMCARE.y && pnLay.DOUBLETONE.x === 0 && pnLay.X9.y > pnLay['1'].y,
     'the numbered trays 1, 2 ... in their own row under P31, Premium Care and Double-Tone across under P8, anything else below', pnLay);
  const pnCells = await page.evaluate(() => { BEV_TRAYS = [{ tray: 'P1', batches: [] }, { tray: 'P9', batches: [] }]; renderBevPn();
    return [...document.querySelectorAll('.lp-pn-card')].map(c => c.dataset.tray + ':' + c.querySelectorAll('.lp-pn-cell').length + ':' + c.offsetHeight); });
  ok(pnCells.length === 2 && pnCells.every(c => c.split(':')[1] === '0'), 'an empty tray carries no empty cells, only its name', pnCells);
  /* PN: a cell is "Batch : Breed, Qty, Planting Date, height, Age", and under the plan
     a summary by age (0m, 1m, 2m, 3m, > 3m) then the details by age group. */
  const pns = await page.evaluate(() => {
    BEV_ROWS = [{ nursery: 'PN', plot: 'P1', batch: '280', breed: 'UPB PREMIER HYBRID', qty: 2000, age: 0, planted: '2026-12-01', height: null },
                { nursery: 'PN', plot: 'P9', batch: '270', breed: 'IOI DxP HYBRID', qty: 1500, age: 5, planted: '2026-06-25', height: { date: '2026-12-01', avg: 48.5, n: 3 } },
                { nursery: 'PN', plot: 'P9', batch: '271', breed: 'AA Hybrida 1S', qty: 500, age: 3, planted: '2026-07-18', height: null }];
    PN_SUM_PICK = 'all'; renderBevPn(); renderPnSummary();
    const parts = el => [el.querySelector('.br')].concat([...el.querySelectorAll('b, .q, .d, .h, .a')]).map(x => x.textContent.trim()).join(' | ');
    const cell = [...document.querySelectorAll('.lp-pn-card[data-tray="P9"] .lp-pn-cell')].map(parts);
    const card = k => { const c = document.querySelector('.lp-pns-card[data-bucket="' + k + '"]'); return c ? c.querySelector('.v').textContent + '|' + c.querySelector('.s').textContent : 'none'; };
    return { cell, sum: ['0', '1', '2', '3', '4'].map(card), tot: card('all'), heads: [...document.querySelectorAll('.lp-pns-tbl tr.g')].map(t => t.innerText.replace(/\s+/g, ' ').trim()),
      rows: [...document.querySelectorAll('.lp-pns-tbl tbody tr:not(.g)')].map(t => [...t.cells].map(c => c.textContent.trim()).join(' | ')),
      _: (PN_SUM_PICK = null, renderPnSummary()) };
  });
  ok(pns.cell.length === 2 && pns.cell[0] === 'IOI | Batch 270 | 1,500 | 25 Jun 2026 | 48.5 cm | 5m' && pns.cell[1] === 'AAR | Batch 271 | 500 | 18 Jul 2026 | – | 3m', 'a PN cell is the breed down the left, then Batch N, Qty, Planting date, height, Age (– when never measured)', pns.cell);
  ok(pns.sum.join(',') === '2,000|seedlings · 1 batch,0|seedlings · 0 batches,0|seedlings · 0 batches,500|seedlings · 1 batch,1,500|seedlings · 1 batch', 'the summary leads with the seedlings in 0m, 1m, 2m, 3m and > 3m', pns.sum);
  // The details show only once a card is pressed; pressing it again closes them.
  const pick = await page.evaluate(() => {
    const rowsNow = () => [...document.querySelectorAll('.lp-pns-tbl tbody tr:not(.g)')].map(t => t.cells[1].textContent.trim());
    const press = k => document.querySelector('.lp-pns-card[data-bucket="' + k + '"]').click();
    const out = { none: document.querySelectorAll('.lp-pns-tbl').length };
    press('3'); out.three = rowsNow(); out.lit = document.querySelector('.lp-pns-card[data-bucket="3"]').classList.contains('on');
    press('all'); out.all = rowsNow();
    press('1'); out.empty = !!document.querySelector('.lp-pns-none');
    press('1'); out.closed = document.querySelectorAll('.lp-pns-tbl, .lp-pns-none').length;
    return out;
  });
  ok(pick.none === 0 && pick.three.join() === '271' && pick.lit && pick.all.length === 3 && pick.empty && pick.closed === 0,
     'the details show only after a card is pressed: 3m shows its batch, Total shows all, an empty group says so, pressing again closes', pick);
  if (process.env.SHOT) { await page.click('#lp-side button[data-view="bev-pn"]'); await page.waitForTimeout(400); await page.evaluate(() => { renderBevPn(); renderPnSummary(); document.querySelector('.lp-pns-card[data-bucket="0"]').click(); }); await page.screenshot({ path: path.join(process.env.SHOT, 'lop_pn.png') }); await page.evaluate(() => document.getElementById('lp-bev-pnsum').scrollIntoView()); await page.screenshot({ path: path.join(process.env.SHOT, 'lop_pnsum.png') }); }
  // Edit layout: drop a card on its neighbour and the two swap places.
  const sw = await (async () => {
    await page.click('#lp-side button[data-view="bev-pn"]'); await page.waitForTimeout(300);
    await page.evaluate(() => { BEV_PN_ZOOM = 1; BEV_PN_PAN = { x: 0, y: 0 }; BEV_PN_DRAFT = pnPos(); renderBevPn(); document.getElementById('lp-pn-scroll').scrollIntoView(); });
    const at = k => page.evaluate(k => { const p = BEV_PN_DRAFT[k]; return p ? p.x + ',' + p.y : 'none'; }, k);
    const [ka, kb] = await page.evaluate(() => [...document.querySelectorAll('.lp-pn-card')].slice(0, 2).map(c => c.dataset.tray));
    const a0 = await at(ka), b0 = await at(kb);
    const box = async k => (await page.$('.lp-pn-card[data-tray="' + k + '"]')).boundingBox();
    const A = await box(ka), B = await box(kb);
    await page.mouse.move(A.x + A.width / 2, A.y + A.height / 2); await page.mouse.down();
    await page.mouse.move(B.x + B.width / 2, B.y + B.height / 2, { steps: 8 });
    const lit = await page.evaluate(k => !!document.querySelector('.lp-pn-card[data-tray="' + k + '"].swap'), kb);
    await page.mouse.up(); await page.waitForTimeout(100);
    const r = { ka, kb, a0, b0, a1: await at(ka), b1: await at(kb), lit };
    await page.evaluate(() => { BEV_PN_DRAFT = null; renderBevPn(); });
    return r;
  })().catch(e => ({ err: String(e) }));
  ok(sw.lit && sw.a1 === sw.b0 && sw.b1 === sw.a0 && sw.a0 !== sw.b0, 'Edit layout: a card dropped on its neighbour swaps places with it', sw);
  ok(pns.tot === '4,000|3 batches', 'a Total seedlings card comes first', pns.tot);
  ok(pns.heads.length === 3 && /^0m/.test(pns.heads[0]) && /^3m/.test(pns.heads[1]) && /^> 3m/.test(pns.heads[2]) && pns.rows.length === 3 && pns.rows[0].startsWith('P1 | 280 | UPB | 2,000 | 1 Dec 2026 | – | 0m | '),
    'then the details, by age group, youngest first', pns);
  /* A status per tray and batch: Pending Culling comes off the age cards and the
     Total card only; the table keeps the row and its own group total. */
  const st = await page.evaluate(async () => {
    BEV_ROWS = [{ nursery: 'PN', plot: 'P1', batch: '280', breed: 'UPB', qty: 2000, age: 0, planted: '2026-12-01', height: null },
                { nursery: 'PN', plot: 'P2', batch: '281', breed: 'UPB', qty: 600, age: 0, planted: '2026-12-02', height: null },
                { nursery: 'PN', plot: 'P9', batch: '270', breed: 'IOI', qty: 1500, age: 5, planted: '2026-06-25', height: null }];
    BEV_PN_STATUS = { 'B|999': { s: 'pending' } };
    PN_SUM_PICK = 'all'; renderPnSummary();
    const v = k => document.querySelector('.lp-pns-card[data-bucket="' + k + '"] .v').textContent;
    const out = { before: [v('all'), v('0')], opts: [...document.querySelectorAll('[data-pnst="B|281"] option')].map(o => o.textContent),
      def: document.querySelector('[data-pnst="B|281"]').value };
    const sel = document.querySelector('[data-pnst="B|281"]'); sel.value = 'pending'; sel.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 40 && !(BEV_PN_STATUS['B|281']); i++) await new Promise(r => setTimeout(r, 50));
    out.after = [v('all'), v('0')];
    out.note = document.querySelector('.lp-pns-card[data-bucket="0"] .s.pend')?.textContent || '';
    out.rows = document.querySelectorAll('.lp-pns-tbl tbody tr:not(.g)').length;
    out.pendRow = !!document.querySelector('.lp-pns-tbl tr.pend');
    out.head0 = document.querySelector('.lp-pns-tbl tr.g').innerText.replace(/\s+/g, ' ');
    out.saved = Object.keys(BEV_PN_STATUS);
    PN_SUM_PICK = null; BEV_PN_STATUS = {}; renderPnSummary();
    return out;
  });
  ok(st.def === 'active' && st.opts.join() === 'Active,Pending Culling', 'every batch row has a status, Active by default', st);
  ok(st.before.join() === '4,100,2,600' && st.after.join() === '3,500,2,000' && /600 pending culling/.test(st.note), 'Pending Culling comes off the Total and the age card, and the card says how many', st);
  ok(st.rows === 3 && st.pendRow && /2,600 seedlings/.test(st.head0), 'the table keeps the row and its group total', st);
  ok(st.saved.join() === 'B|281', 'the status is saved per batch, and a batch no longer standing is dropped', st);
  /* By BATCH: one answer for a batch in every numbered tray; Premium Care and
     Double-Tone keep their own; a key saved per tray before reads as the batch. */
  const pst = await page.evaluate(() => {
    BEV_ROWS = [{ nursery: 'PN', plot: 'P2', batch: '281', breed: 'UPB', qty: 600, age: 0, planted: '2026-12-02', height: null },
                { nursery: 'PN', plot: 'P3', batch: '281', breed: 'UPB', qty: 400, age: 0, planted: '2026-12-02', height: null },
                { nursery: 'PN', plot: 'PREMIUM CARE', batch: '281', breed: 'UPB', qty: 50, age: 0, planted: '2026-12-02', height: null },
                { nursery: 'PN', plot: 'DOUBLE-TONE', batch: '281', breed: 'UPB', qty: 30, age: 0, planted: '2026-12-02', height: null }];
    BEV_PN_STATUS = pnStNorm({ 'P2|281': { s: 'pending', at: '2026-12-01' }, 'DOUBLETONE|281': { s: 'pending', at: '2026-12-01' } });
    PN_SUM_PICK = 'all'; renderPnSummary();
    const pend = [...document.querySelectorAll('.lp-pns-tbl tbody tr:not(.g)')].map(tr => tr.cells[0].textContent + '=' + (tr.classList.contains('pend') ? 'P' : 'A'));
    const keys = [...document.querySelectorAll('select.lp-pns-st')].map(x => x.dataset.pnst);
    const w = [...document.querySelectorAll('.lp-pns-tbl thead th')].map(th => Math.round(th.getBoundingClientRect().width));
    const al = [...document.querySelectorAll('.lp-pns-tbl tbody tr:not(.g) td')].map(td => getComputedStyle(td).textAlign);
    PN_SUM_PICK = null; BEV_PN_STATUS = {}; renderPnSummary();
    return { pend, keys, w, al: [...new Set(al)] };
  });
  ok(pst.pend.join() === 'P2=P,P3=P,DOUBLE-TONE=P,PREMIUM CARE=A' && pst.keys.join() === 'B|281,B|281,DOUBLETONE|281,PREMIUMCARE|281',
    'the status is by batch across the numbered trays; Premium Care and Double-Tone keep their own; an old per-tray key reads as the batch', pst);
  ok(pst.w.length === 8 && Math.max(...pst.w) - Math.min(...pst.w) <= 1 && pst.al.join() === 'center', 'every column of the details table is one width and every cell centred', pst);
  await page.click('#lp-side button[data-view="bev-bnn"]');
  await page.waitForTimeout(300);
  const bb = await page.evaluate(() => document.getElementById('lp-bev-msg').textContent.trim());
  ok(/Nothing standing in BNN/.test(bb), 'a plot reading nought in the report is not listed', bb);
  await page.route('**/operation/operation_reports.html*', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>reports</p>' }));
  await page.click('#lp-side button[data-view="los"]');
  const los = await page.evaluate(() => ({ shown: !document.getElementById('lp-los').classList.contains('hidden'),
    src: document.getElementById('lp-los-frame').getAttribute('src'), sub: document.getElementById('lp-sub').textContent, title: document.getElementById('lp-title').textContent }));
  ok(los.shown && /^operation_reports\.html\?view=los&t=\d+$/.test(los.src) && los.title === 'Life of Seedlings', 'Life of Seedlings opens Operation Reports, that report alone, in a frame', los);
  const pt = await page.evaluate(() => document.querySelector('#lp-side button[data-view="palms-board"]').title);
  ok(pt === 'Plot Activity Log Monitoring System (PALMS)', 'the PALMS tab carries its full title', pt);
  const brand = await page.evaluate(() => ({ t: (document.querySelector('#lp-side .lp-brand') || {}).textContent || '', img: !!document.querySelector('#lp-side .lp-brand img') }));
  ok(brand.t.trim() === 'Nursery Overview' && !brand.img, 'the side bar top reads Nursery Overview, in place of the logo', brand);
  const backTo = await page.evaluate(() => document.getElementById('lp-back').getAttribute('href'));
  ok(backTo === '../nursery_ops/nursery_ops_dashboard.html', 'Back goes to the Nursery Operation Management home', backTo);
  const pal = await page.evaluate(() => { document.querySelector('#lp-side [data-view="palms-board"]').click();
    return { title: document.getElementById('lp-title').textContent, sub: document.getElementById('lp-sub').textContent }; });
  ok(pal.title === 'PALMS' && pal.sub === 'Plot Activity Log Monitoring System (PALMS)', 'PALMS opens headed PALMS, with its full title under it', pal);
  const recH = await page.evaluate(() => { document.querySelector('#lp-side [data-view="record"]').click();
    return { title: document.getElementById('lp-title').textContent, sub: document.getElementById('lp-sub').textContent }; });
  ok(recH.title === 'Annual Transplanting Records' && /^\d{4}$/.test(recH.sub), 'Annual Transplanting Records is the heading, the year under it', recH);
  await page.click('#lp-side button[data-view="plots"]');

  // The embedded PALMS page drops its own navigation, so there is ONE side bar.
  const p2 = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  await p2.route('**/*', r => { const u = r.request().url(); return u.startsWith(B) ? r.continue() : r.fulfill({ body: '', contentType: 'text/javascript' }); });
  const look = async (q) => { await p2.goto(B + '/nursery_ops/nursery_ops_palms_board.html' + q); await p2.waitForTimeout(500);
    return p2.evaluate(() => { const v = id => { const e = document.getElementById(id); return e ? getComputedStyle(e).display : 'absent'; }; return { nav: v('palms-nav'), ribbon: v('mjm-ribbon') }; }); };
  const emb = await look('?embed=1'), alone = await look('');
  ok(emb.nav === 'none' && emb.ribbon === 'none', 'embedded, the PALMS page hides its own side bar and ribbon', emb);
  ok(alone.nav !== 'none' && alone.ribbon !== 'none', 'opened on its own it is exactly as before', alone);
  await p2.close();
  ok(pageErrs === 0, 'no page errors on Life of Plot', errs.slice(0, pageErrs));

  console.log('4. with a nursery map on screen, the tabs top right choose the nursery; the Plot row stays');
  const pm = await openPage(Object.assign({}, DATA, { operation_nurseries: [{ name: 'BNN', map_image_url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }] }), []);
  /* The zoom is kept (the office: "Zoom到多少%, 那个%一直都Remain"): the BNN
     map and the PN plan open at the zoom left on them, after another tab and
     after a reload. */
  await pm.goto(B + '/operation/operation_life_of_plot.html#view=bev-bnn'); await pm.reload();
  await pm.waitForSelector('#lp-bev-map .pm-in', { timeout: 8000 }).catch(() => {});
  const zv = sel => pm.evaluate(s => (document.querySelector(s) || {}).textContent || 'none', sel);
  await pm.evaluate(() => { const b = document.querySelector('#lp-bev-map .pm-in'); if (b) { b.click(); b.click(); } });
  const z1 = await zv('#lp-bev-map .pm-zlvl');
  await pm.click('#lp-side button[data-view="bev-pn"]'); await pm.waitForTimeout(300);
  await pm.evaluate(() => { const b = document.querySelector('#lp-bev-pnbox [data-pn="in"]'); b.click(); b.click(); });
  const zp = await zv('#lp-pn-zoom');
  await pm.click('#lp-side button[data-view="bev-bnn"]'); await pm.waitForTimeout(300);
  const z1b = await zv('#lp-bev-map .pm-zlvl');
  ok(z1 === '150%' && z1b === '150%', 'the BNN map keeps its zoom after another tab', [z1, z1b]);
  await pm.reload(); await pm.waitForSelector('#lp-bev-map .pm-in', { timeout: 8000 }).catch(() => {}); await pm.waitForTimeout(300);
  const z1c = await zv('#lp-bev-map .pm-zlvl');
  await pm.click('#lp-side button[data-view="bev-pn"]'); await pm.waitForTimeout(300);
  const zpc = await zv('#lp-pn-zoom');
  ok(z1c === '150%' && zp === '90%' && zpc === '90%', 'and both keep it after a reload', [z1c, zp, zpc]);
  /* LIVE on every map (the office: "每个Map上面有一个Live的闪闪闪的东西"), with the
     time it was read, and the figures read again once a minute has gone by. */
  const lv = await pm.evaluate(() => [...document.querySelectorAll('#lp-bev-pnbox [data-live], #lp-bev-mapbox [data-live]')].map(el => ({
    vis: el.offsetParent !== null, t: el.textContent.trim(), anim: getComputedStyle(el.querySelector('.lp-live-dot')).animationName })));
  ok(lv.length === 2 && lv.some(x => x.vis && /^LIVE · \d\d:\d\d$/.test(x.t) && x.anim === 'lpLiveBlink'), 'the PN plan carries a flashing LIVE with the time it was read', lv);
  await pm.click('#lp-side button[data-view="bev-bnn"]'); await pm.waitForTimeout(300);
  const lm = await pm.evaluate(() => { const el = document.querySelector('#lp-bev-mapbox [data-live]'); const r = el.getBoundingClientRect(), m = document.getElementById('lp-bev-mapbox').getBoundingClientRect();
    return { vis: el.offsetParent !== null, t: el.textContent.trim(), inside: r.left >= m.left && r.top >= m.top && r.right <= m.right }; });
  ok(lm.vis && /^LIVE/.test(lm.t) && lm.inside, 'and so does the BNN map, on the map itself', lm);
  const at0 = await pm.evaluate(() => { BEV_AT = Date.now() - 60000; return BEV_AT; });
  await pm.waitForFunction(a => BEV_AT > a + 30000, at0, { timeout: 20000 }).catch(() => {});
  const at1 = await pm.evaluate(() => BEV_AT);
  ok(at1 > at0 + 30000, 'a minute on, the figures are read again by themselves', [at0, at1]);
  await pm.goto(B + '/operation/operation_life_of_plot.html');
  await pm.waitForSelector('#lp-head-nur button', { timeout: 8000 }).catch(() => {});
  const nr = await pm.evaluate(() => ({ row: getComputedStyle(document.getElementById('lp-nursery-row')).display,
    label: getComputedStyle(document.getElementById('lp-nursery-label')).display,
    plots: [...document.querySelectorAll('#lp-plot-row button')].map(b => b.textContent.trim()),
    plotRow: getComputedStyle(document.getElementById('lp-plot-row')).display,
    opened: (document.querySelector('#lp-timeline-box .lp-cyc') ? document.getElementById('lp-sub').textContent : ''),
    list: document.getElementById('lp-plots') ? 'a list' : 'none' }));
  ok(nr.row === 'none' && nr.label === 'none', 'the Nursery row below is not drawn; the tabs top right choose it', nr);
  ok(nr.plotRow !== 'none' && nr.plots.join() === 'B11,B13', 'the Plot row stays, following the nursery, with no All plots chip', nr.plots);
  ok(nr.list === 'none' && /· B11$/.test(nr.opened), 'no list of every plot: it opens straight on the first plot of the nursery (B11)', nr);
  const tabsOf = () => pm.evaluate(() => ({ head: [...document.querySelectorAll('#lp-head-nur button')].map(b => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')),
    inMap: document.getElementById('lp-map') ? 'a map panel' : 0 }));
  const t1 = await tabsOf();
  {
    /* The header and the plot choice are ONE card: title and BNN · plot on top, the
       nursery as a full-width segmented control, the plots in one row that scrolls
       sideways on a phone and never widens the card. */
    await pm.setViewportSize({ width: 390, height: 760 });
    await pm.evaluate(() => { document.getElementById('lp-plot-row').innerHTML += Array.from({ length: 14 }, (_, i) => '<button type="button" class="lp-chip">X' + i + '</button>').join(''); });
    const hc = await pm.evaluate(() => { const h = document.querySelector('.lp-head'), n = document.getElementById('lp-head-nur'), r = document.getElementById('lp-plot-row');
      return { inHead: h.contains(r) && h.contains(n), sub: document.getElementById('lp-sub').textContent, fits: h.scrollWidth <= h.clientWidth + 1,
        nurFull: n.getBoundingClientRect().width > h.getBoundingClientRect().width - 40, scrolls: getComputedStyle(r).overflowX, wrap: getComputedStyle(r).flexWrap,
        oldPanel: !!document.querySelector('#lp-plots-view #lp-pick') }; });
    ok(hc.inHead && !hc.oldPanel && hc.sub === 'BNN · B11', 'one card: the title, BNN · the plot, the nursery and the plot row', hc);
    ok(hc.fits && hc.nurFull && hc.scrolls === 'auto' && hc.wrap === 'nowrap', 'on a phone the nursery spans the card and the plot row scrolls inside it', hc);
    await pm.evaluate(() => fillPlotSelect('B11'));
    await pm.setViewportSize({ width: 1200, height: 900 });
  }
  if (process.env.SHOT) { for (const [w, n] of [[1280, 'desk'], [820, 'tab'], [390, 'phone']]) { await pm.setViewportSize({ width: w, height: 760 }); await pm.waitForTimeout(150); await pm.locator('.lp-head').screenshot({ path: path.join(process.env.SHOT, 'lop_head_' + n + '.png') }); } await pm.setViewportSize({ width: 1200, height: 900 }); }
  ok(t1.head.join() === 'BNN*' && t1.inMap === 0, 'the nursery tabs are top right, once, and Plots & cycles draws no map of its own', t1);
  await pm.click('#lp-side button[data-view="palms-board"]');
  const t2 = await tabsOf();
  ok(t2.head.join() === 'BNN*', 'PALMS keeps the same tabs top right', t2);
  await pm.click('#lp-side button[data-view="record"]');
  const t3 = await tabsOf();
  ok(t3.head.join() === 'All,BNN*', 'Annual Transplanting has the nursery tabs too, with All first, one nursery at a time', t3);
  {
    /* Annual Transplanting, PALMS and Sales & Transplanting: the title on the left,
       the nursery and (where there is one) the year beside it on the SAME row,
       as PALMS had it. Plot & Cycle Records keeps its full-width row. */
    const lay = async () => pm.evaluate(() => { const h = document.querySelector('.lp-head'), t = document.getElementById('lp-title').getBoundingClientRect(),
      n = document.getElementById('lp-head-nur').getBoundingClientRect(), yw = document.getElementById('lp-head-year-wrap');
      return { inline: h.classList.contains('lp-head-inline'), sameRow: Math.abs((n.top + n.bottom) / 2 - (t.top + t.bottom) / 2) < 24 && n.left > t.right,
        year: !yw.classList.contains('hidden'), groups: [...document.querySelectorAll('#lp-rec-table tr.grp td')].map(td => td.textContent.trim()) }; });
    const lr = await lay();
    ok(lr.inline && lr.sameRow && lr.year && !lr.groups.includes('UNN 1'), 'Annual Transplanting: BNN on the right of the title, the year dropdown beside it, the record that nursery only', lr);
    await pm.click('#lp-head-nur button[data-map="ALL"]');
    const la = await lay(), aSub = await pm.textContent('#lp-sub'), aTabs = (await tabsOf()).head.join();
    ok(la.groups.includes('BNN') && la.groups.includes('UNN 1') && /^All nurseries · /.test(aSub) && aTabs === 'All*,BNN', 'All shows every nursery on the record', { la, aSub, aTabs });
    await pm.click('#lp-side button[data-view="palms-board"]');
    const pAll = (await tabsOf()).head.join();
    ok(pAll === 'BNN*', 'PALMS offers no All, and its nursery is still on', pAll);
    await pm.click('#lp-side button[data-view="record"]');
    await pm.click('#lp-head-nur button[data-map="BNN"]');
    const lb = await lay();
    ok(!lb.groups.includes('UNN 1') && (await tabsOf()).head.join() === 'All,BNN*', 'pressing BNN goes back to that nursery only', lb);
    await pm.click('#lp-side button[data-view="palms-board"]');
    const lpb = await lay();
    ok(lpb.inline && lpb.sameRow && !lpb.year, 'PALMS: the nursery on the right of the title, no year', lpb);
    await pm.click('#lp-side button[data-view="plots"]');
    const lpl = await lay();
    ok(!lpl.inline && !lpl.year, 'Plot & Cycle Records keeps its own card', lpl);
    await pm.click('#lp-side button[data-view="record"]');
  }
  const navSrc = fs.readFileSync(path.join(ROOT, 'shared', 'shared_palms_nav.js'), 'utf8');
  ok(/EMBED_CSS[\s\S]{0,400}\.pm-tabs\{display:none/.test(navSrc), 'embedded, PALMS does not draw its own nursery tabs');
  await pm.close();

  console.log('5. Pusingan Jualan & Transplant, off this page transplant record');
  const re = [];
  const pr = await openPage(Object.assign({}, DATA, {
    shared_do_records: [
      { id: 1, delivery_date: '2026-04-10', status: 'Completed', remark: '', plot_1: 'B11', qty_1: 1200, batch_1: '229' },
      { id: 3, delivery_date: '2026-05-10', status: 'Completed', remark: '', plot_1: 'B11', qty_1: 600, batch_1: '228 (B11)' },
      { id: 2, delivery_date: '2026-04-12', status: 'Cancelled', remark: '', plot_1: 'B11', qty_1: 9999 } ],
    // the Plot maximum capacity is keyed at 12,000, so the % below divide by it
    nops_maint_config: [{ key: 'life_of_plot_settings', txt_value: JSON.stringify({ maxCap: { B11: 12000 } }) }],
    nops_maint_plot_qty: [{ nursery: 'BNN', plot: 'B11', qty: 12000 }] }), re);
  await pr.goto(B + '/operation/operation_life_of_plot.html#view=rotation');
  await pr.waitForSelector('#lp-rot-all .lp-rot-plot', { timeout: 8000 }).catch(() => {});
  await pr.evaluate(y => { const s = document.getElementById('lp-head-year'); s.value = y; s.dispatchEvent(new Event('change', { bubbles: true })); }, '2026').catch(() => {});
  const rot = await pr.evaluate(() => {
    const row = (plot) => { const g = [...document.getElementById('lp-rot-all').children]; const i = g.findIndex(x => x.classList.contains('lp-rot-plot') && x.querySelector('b').textContent === plot); if (i < 0) return null; const yms = [...document.querySelectorAll('#lp-rot-all .lp-rot-mh[data-ym]')].map(x => x.dataset.ym); const nM = yms.length, o = Math.max(0, yms.indexOf('2026-01')); const cells = (a) => g.slice(a + 1 + o, a + 13 + o).map(c => ({ s: (c.querySelector('.ln.s') || {}).textContent || '', t: (c.querySelector('.ln.t') || {}).textContent || '', l: [...c.querySelectorAll('.lag')].map(x => x.textContent).join('|') })); return { tg: cells(i + 1), ac: cells(i + 2 + nM), lab: [g[i + 1].textContent, g[i + 2 + nM].textContent], yms }; };
    return { shown: !document.getElementById('lp-rot').classList.contains('hidden'), on: [...document.querySelectorAll('#lp-side .lp-side-b.on')].map(b => b.dataset.view),
      b11: row('B11'), panels: document.querySelectorAll('#lp-rot .lp-rot-grid').length, title: document.getElementById('lp-title').textContent, sub: document.getElementById('lp-sub').textContent };
  });
  ok(rot.shown && rot.on.join() === 'rotation' && rot.title === 'Sales & Transplanting Performance', 'the side bar opens Sales & Transplanting Performance, and the heading is its title', rot);
  const R = rot.b11 || { tg: [], ac: [], lab: [] };
  ok(rot.panels === 1, 'Jualan and Transplant are ONE grid', rot.panels);
  // No hover on the grid ("我不要hover了"): a figure with more to say LIFTS under the
  // mouse and a CLICK opens it ("稍微立体一点 让人家知道可以按 然后按下去才显现").
  {
    const noTitle = await pr.evaluate(() => document.querySelectorAll('#lp-rot .lp-rot-grid [title]').length);
    ok(noTitle === 0, 'no figure on the grid carries a browser hover (title)', noTitle);
    const sel = '#lp-rot .lp-rot-grid .ln[data-rtip]';
    const has = await pr.evaluate(s => !!document.querySelector(s), sel);
    ok(has, 'a figure carries what the hover used to say, for the click', has);
    if (has) {
      await pr.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center', inline: 'center' }), sel);
      const el = pr.locator(sel).first();
      await el.hover(); await pr.waitForTimeout(250);
      const lift = await el.evaluate(e => getComputedStyle(e).transform);
      ok(lift && lift !== 'none', 'under the mouse the figure lifts, so it reads as something to press', lift);
      const before = await pr.evaluate(() => { const b = document.getElementById('lp-rtip'); return b ? getComputedStyle(b).display : 'none'; });
      ok(before === 'none', 'nothing is shown until it is pressed', before);
      await el.click();
      const card = await pr.evaluate(() => { const b = document.getElementById('lp-rtip'); return b ? { d: getComputedStyle(b).display, t: b.textContent } : null; });
      ok(card && card.d === 'block' && card.t.length > 3, 'pressing it shows what the hover said', card);
      await pr.click('#lp-title');
      const after = await pr.evaluate(() => getComputedStyle(document.getElementById('lp-rtip')).display);
      ok(after === 'none', 'a click anywhere else closes it', after);
    }
  }
  ok(R.yms && R.yms[0] === '2025-01' && R.yms[R.yms.length - 1] === '2027-12', 'every year is one strip, 2025 through next year, to scroll sideways', R.yms && [R.yms[0], R.yms[R.yms.length - 1]]);
  // The wheel scrolls the PAGE, not the strip (the office: "scroll上下不要控制左右"): a wheel
  // turn over the strip leaves its scrollLeft where it was. Sideways is a mouse drag.
  const wh = await pr.evaluate(async () => { const w = document.querySelector('#lp-rot .lp-rot-wrap'); w.scrollLeft = 0; await new Promise(r => setTimeout(r, 250)); const a = w.scrollLeft;
    const pageY = window.scrollY;
    w.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })); const b = w.scrollLeft;
    w.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true })); const c = w.scrollLeft;
    // a mouse drag to the left moves the strip to the right
    const r0 = w.getBoundingClientRect(), x0 = r0.left + 200, y0 = r0.top + 60;
    w.dispatchEvent(new PointerEvent('pointerdown', { clientX: x0, clientY: y0, button: 0, pointerType: 'mouse', bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: x0 - 150, clientY: y0, pointerType: 'mouse', bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointerup', { clientX: x0 - 150, clientY: y0, pointerType: 'mouse', bubbles: true }));
    const d = w.scrollLeft;
    const edge = document.querySelector('#lp-rot-all .lp-rot-stk.b').getBoundingClientRect().right, wr = w.getBoundingClientRect().right;
    const cut = [...document.querySelectorAll('#lp-rot-all .lp-rot-mh[data-ym]')].filter(m => { const r = m.getBoundingClientRect(); return (r.left < edge - 1 && r.right > edge + 1) || (r.left < wr - 1 && r.right > wr + 1); }).map(m => m.dataset.ym);
    return [a, b, c, d, cut, pageY, window.scrollY]; });
  ok(wh[1] === wh[0] && wh[2] === wh[0], 'the wheel does not move the strip sideways', wh);
  ok(wh[3] > wh[0], 'dragging the strip left with the mouse moves it sideways', wh);
  ok(wh[6] === wh[5], 'the wheel is left to scroll the page', wh);
  wh[4] = wh[4];
  ok(wh[4] && wh[4].length === 0, 'no month column is cut in half at either edge', wh[4]);
  await pr.evaluate(y => { const s = document.getElementById('lp-head-year'); s.value = y; s.dispatchEvent(new Event('change', { bubbles: true })); }, '2026').catch(() => {});
  await pr.waitForTimeout(150);
  ok(await pr.evaluate(() => document.getElementById('lp-rot-t').textContent.endsWith(', 2026')), 'a year chip brings that year back into view');
  ok(R.lab.map(x => x.replace(/\s*Edit$/, '')).join() === 'Target,Actual', 'each plot has two rows, Target then Actual', R.lab);
  ok(R.ac[6] && R.ac[6].t === '75%' && R.ac[8].t === '26%' && R.ac[9].t === '1%', 'Actual transplant B11 2026 is read against the 12,000 maximum capacity (the office: "跟 max capacity 比的只有actual transplant"): Jul 75% (8,972 is 74.8, rounded), Sep 26% (3,168), Oct 1% (135)', R.ac.map(c => c.t));
  const capWords = await pr.evaluate(() => [...document.querySelectorAll('.lp-rot-plot')].some(e => /capacity/i.test(e.textContent)));
  ok(!capWords, 'the plot cell carries no capacity line', capWords);
  ok(R.tg[2] && R.tg[2].t === '100%', 'Transplant target March: what went in 10 months earlier (May 2025, 12,121, the whole of its cycle: 100%)', R.tg[2]);
  ok(R.ac[4] && R.ac[4].s === '14%', 'Actual sales May reads CUMULATIVE: 1,200 + 600 = 1,800 collected, 14% of the 12,121 the round put in (the office: over what this round put in, not the capacity)', R.ac[4]);
  ok(R.ac[3] && R.ac[3].s === '9%' && R.tg[1].s === '90%', 'Sales B11: April actual 1,200 (9% of the 12,121 its February target group put in; the cancelled DO left out), February target 90% of 12,121', [R.ac[3], R.tg[1]]);
  ok(R.ac[3] && R.ac[3].l === '2 mo late', 'FAST OR SLOW: the May 2025 cycle first sold in April 2026, the 11th month against 9, 2 months late', R.ac.map(c => c.l));
  ok(R.ac[6] && R.ac[6].l === '4 mo late', '…and the next cycle went in July 2026, 14 months after the last against 10, 4 months late', R.ac[6]);
  ok(R.ac.filter(c => c.l).length === 2, '…and only on the month it happened', R.ac.map(c => c.l));
  ok(R.ac.every(c => !/,/.test(c.s + c.t)), 'only percentages, no numbers', R.ac);
  ok(await pr.evaluate(() => !document.querySelector('#lp-rot .lp-cur') && !/🌱/.test(document.getElementById('lp-rot-all').textContent)), 'no $ and no 🌱 on the grid (the office: "把icon removed")');
  ok(await pr.evaluate(() => { const l = document.querySelector('#lp-rot-legend .lp-rot-legend'); return !!l && ['Sales target','Transplant target','Actual sales','Actual transplanted'].every(w => l.textContent.includes(w)); }), 'a colour legend sits top right of the grid');
  ok(await pr.evaluate(() => new Set([...document.querySelectorAll('#lp-rot-all .ln.s')].filter(e => e.closest('.act')).map(e => getComputedStyle(e).backgroundColor)).size <= 1), 'every sales actual is one fixed colour');
  ok(re.length === 0, 'no page errors', re);
  const band = await pr.evaluate(() => { const g = document.getElementById('lp-rot-all'), b = g.querySelector('.lp-rot-band'); if (!b) return null; const mh = [...g.querySelectorAll('.lp-rot-mh')].pop(); return { bandR: Math.round(b.getBoundingClientRect().right), lastR: Math.round(mh.getBoundingClientRect().right) }; });
  ok(band && band.bandR >= band.lastR, 'the lighter band of every second plot runs to the last month of the strip, not half way (the office: "浅紫色怎么一半一半的")', band);
  if (process.env.SHOT) await pr.screenshot({ path: path.join(process.env.SHOT, 'lop_rotation.png'), fullPage: true });
  if (process.env.SHOT) { await pr.evaluate(() => { const w = document.querySelector('#lp-rot .lp-rot-wrap'); window.__sl = w.scrollLeft; w.scrollLeft += 260; }); await pr.waitForTimeout(100); await pr.screenshot({ path: path.join(process.env.SHOT, 'lop_rotation_scrolled.png'), fullPage: true }); await pr.evaluate(() => { const w = document.querySelector('#lp-rot .lp-rot-wrap'); w.scrollLeft = window.__sl; }); await pr.waitForTimeout(300); }
  /* Pusingan Printed Version: at the FOOT of Pusingan Jualan & Transplant, no side bar entry. */
  const pv = await pr.evaluate(() => { const g = document.querySelector('#lp-rot .lp-rot-wrap').closest('.panel'), p = document.getElementById('lp-rotp');
    return { noSide: !document.querySelector('#lp-side .lp-side-b[data-view="rotprint"]'),
      below: !!p && p.parentElement.id === 'lp-rot' && p === p.parentElement.lastElementChild && !!(g.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING),
      btn: !document.querySelector('#lp-rotp .lp-rotp-print, #lp-rotp .lp-rotp-bar'),
      sub: document.getElementById('lp-rotp-sub').textContent }; });
  ok(pv.noSide && pv.below && pv.btn, 'the printed version is the last panel of Pusingan Jualan & Transplant, with no Print button (the office: print removed), and no side bar entry', pv);
  ok(pv.sub === 'BNN · 2026', '…the page names the nursery and year', pv);
  const cy = await pr.evaluate(() => {
    const ch = [...document.querySelectorAll('#lp-cyc-charts .lp-cyc-chart')];
    const read = c => { const g = [...c.querySelectorAll('.lp-cyc-g > *')]; const out = {};
      g.forEach((e, i) => { if (e.classList.contains('lp-cyc-p')) out[e.textContent] = { v: g[i + 1].dataset.n, w: parseFloat(g[i + 1].querySelector('.lp-cyc-b').style.width) }; });
      return { title: c.querySelector('.lp-cyc-ct').textContent, axis: [...c.querySelectorAll('.lp-cyc-ax span')].map(x => x.textContent), plots: out }; };
    return { n: ch.length, gridShown: getComputedStyle(document.querySelector('#lp-rot .lp-rot-wrap')).display !== 'none', charts: ch.map(read) };
  });
  ok(cy.n === 2 && cy.gridShown, 'the printed version is two charts, under the grid which stays on screen', cy);
  ok(cy.charts[0] && cy.charts[0].title === 'Sales cycle — BNN, 2026' && cy.charts[1].title === 'Transplant cycle — BNN, 2026', '…a Sales cycle and a Transplant cycle', cy.charts.map(c => c.title));
  // B11 2026: transplanted 8,972 + 3,168 + 135 = 12,275 into 12,000 capacity = 1.0 cycle (1.02);
  // sold 1,200 + 600 = 1,800 = 0.15.
  ok(cy.charts[1] && cy.charts[1].plots.B11 && cy.charts[1].plots.B11.v === '1' && cy.charts[1].plots.B11.w === 50, 'B11 transplant: one cycle went in during 2026, so 1, the bar to Cycle 1', cy.charts[1] && cy.charts[1].plots.B11);
  ok(cy.charts[0] && cy.charts[0].plots.B11 && cy.charts[0].plots.B11.v === '1', 'B11 sales: one cycle sold in 2026 (the May 2025 one), so 1, never a fraction', cy.charts[0] && cy.charts[0].plots.B11);
  ok(await pr.evaluate(() => !document.querySelector('#lp-cyc-charts .lp-cyc-v')), 'no figure column after the bars');
  {
    const lr = await pr.evaluate(() => { const c = [...document.querySelectorAll('#lp-cyc-charts .lp-cyc-chart')].map(e => e.getBoundingClientRect()); return c.length === 2 ? { sameTop: Math.abs(c[0].top - c[1].top) < 2, leftFirst: c[0].right <= c[1].left } : null; });
    ok(lr && lr.sameTop && lr.leftFirst, 'the two charts sit LEFT and RIGHT, not one under the other ("不要上下 要变成左右")', lr);
  }
  ok(cy.charts[0] && cy.charts[0].axis.join() === 'Cycle 1,Cycle 2', 'a finishing line at each full capacity: Cycle 1, Cycle 2', cy.charts[0] && cy.charts[0].axis);
  ok(cy.charts[0] && cy.charts[0].plots.B13 && cy.charts[0].plots.B13.v === '0' && cy.charts[0].plots.B13.w === 0, 'a plot with no cycle sold reads 0, no bar', cy.charts[0] && cy.charts[0].plots.B13);
  if (process.env.SHOT) await pr.screenshot({ path: path.join(process.env.SHOT, 'lop_rotprint.png'), fullPage: true });
  if (process.env.SHOT) { await pr.emulateMedia({ media: 'print' }); await pr.pdf({ path: path.join(process.env.SHOT, 'lop_rotprint.pdf'), format: 'A4', landscape: true, printBackground: true }); await pr.emulateMedia({ media: 'screen' }); }
  await pr.goto(pr.url().split('#')[0] + '#view=rotprint'); await pr.reload(); await pr.waitForTimeout(1200);
  ok(await pr.evaluate(() => location.hash === '#view=rotation' && !document.getElementById('lp-rot').classList.contains('hidden')), 'an old #view=rotprint link opens Pusingan Jualan & Transplant');
  await pr.close();

  console.log('6. Plots & cycles draws no map; the cats are drawn on the PALMS map');
  const SQ = (x, y) => JSON.stringify([{ x, y }, { x: x + 20, y }, { x: x + 20, y: y + 20 }, { x, y: y + 20 }]);
  const ago = m => { const d = new Date(); d.setDate(d.getDate() - Math.round(m * 30.44)); return d.toISOString().slice(0, 10); };
  const L = (plot, n, start, end) => ({ client_uid: plot + n + start, plot_name: plot, act_n: n, start_date: start, end_date: end || null, ideal_days: 1, recorded_by: 'x', seq_no: 0 });
  const palmsFrame = pg => pg.frames().find(f => /nursery_ops_palms_board/.test(f.url()));
  async function catsOn(pg) {
    await pg.click('#lp-side button[data-view="palms-board"]');
    for (let i = 0; i < 40; i++) {
      const fr = palmsFrame(pg);
      const n = fr ? await fr.evaluate(() => document.querySelectorAll('.pm-deco .lp-cat-set').length).catch(() => 0) : 0;
      if (n) break;
      await pg.waitForTimeout(250);
    }
    await pg.waitForTimeout(400);
    const fr = palmsFrame(pg);
    return fr ? fr.evaluate(() => Object.fromEntries([...document.querySelectorAll('.pm-deco .lp-cat-set')].map(s => [s.dataset.catPlot, s.dataset.catStage]))) : null;
  }
  const me = [];
  const pm6 = await openPage(Object.assign({}, DATA, {
    shared_plots: [{ plot_name: 'B11', nursery_name: 'BNN', map_top: SQ(5, 5) }, { plot_name: 'B13', nursery_name: 'BNN', map_top: SQ(30, 5) },
                   { plot_name: 'B12', nursery_name: 'BNN', map_top: SQ(55, 5) }, { plot_name: 'B14', nursery_name: 'BNN', map_top: SQ(5, 40) }],
    operation_nurseries: [{ name: 'BNN', map_image_url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }],
    shared_inventory_logs: DATA.shared_inventory_logs.concat([
      { plot_name: 'B12', transaction_type: 'Transplanted', transaction_date: ago(8), quantity_change: 2000, batch_name: '250', remark: '', created_at: ago(8) + 'T00:00:00Z' },
      { plot_name: 'B14', transaction_type: 'Transplanted', transaction_date: ago(10), quantity_change: 3000, batch_name: '248', remark: '', created_at: ago(10) + 'T00:00:00Z' } ]),
    shared_do_records: [{ id: 1, delivery_date: ago(1), status: 'Completed', remark: '', plot_1: 'B14', qty_1: 500, batch_1: '248' }] }), me);
  await pm6.goto(B + '/operation/operation_life_of_plot.html#plot=B11');
  await pm6.waitForSelector('#lp-timeline-box .lp-cyc', { timeout: 8000 }).catch(() => {});
  const noMap6 = await pm6.evaluate(() => ({ panel: !!document.getElementById('lp-map'), svg: document.querySelectorAll('#lp-plots-view svg polygon').length, cats: document.querySelectorAll('#lp-plots-view .lp-cat').length }));
  ok(!noMap6.panel && noMap6.svg === 0 && noMap6.cats === 0, 'Plots & cycles draws no map: the plot row and the cycles only', noMap6);
  const st6 = await catsOn(pm6);
  ok(st6 && st6.B13 === 'empty' && st6.B11 === 'growing' && st6.B12 === 'soon' && st6.B14 === 'selling',
     'on the PALMS map, a plot PALMS has nothing open for reads the ledger: B13 Empty, B11 Growing, B12 8 months Collect soon, B14 on a DO Collecting', st6);
  const fr6 = palmsFrame(pm6);
  const sc = fr6 ? await fr6.evaluate(() => [...document.querySelectorAll('.pm-deco .lp-cat')].map(c => c.dataset.scene)) : [];
  const cnt = k => sc.filter(x => x === k).length;
  ok(cnt('growing') === 3 && cnt('empty') >= 2 && cnt('empty') <= 3 && cnt('soon') === 1 && cnt('selling') === 1, 'Membesar three cats (one per job), Empty two or three, one sitting, one lorry', sc);
  const where6 = fr6 ? await fr6.evaluate(() => ({ inLabels: !!document.querySelector('.pm-labels .lp-cat'), under: (() => { const d = document.querySelector('.pm-deco'), l = document.querySelector('.pm-labels'); return !!(d && l && (d.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING)); })(),
    clicks: getComputedStyle(document.querySelector('.pm-deco')).pointerEvents, css: !!document.getElementById('lp-cat-css') })) : null;
  ok(where6 && !where6.inLabels && where6.under && where6.clicks === 'none' && where6.css, 'the cats are a layer on the map, under the labels, taking no click', where6);
  const anim = fr6 ? await fr6.evaluate(() => [...document.querySelectorAll('.pm-deco img')].every(i => /\/operation\/lifeplot\/cat_\w+\.webp$/.test(i.getAttribute('src')))) : false;
  ok(anim, 'every cat is the office animation, found from inside the PALMS frame', anim);
  const cats = fr6 ? await fr6.evaluate(() => Promise.all([...document.querySelectorAll('.pm-deco img')].map(i => i.decode().then(() => i.naturalWidth > 0, () => false)))) : [];
  ok(cats.length >= 6 && cats.every(Boolean), 'every cat picture loads', cats);
  if (process.env.SHOT) await pm6.screenshot({ path: path.join(process.env.SHOT, 'lop_stages.png'), fullPage: true });
  const h1 = fr6 ? await fr6.evaluate(() => document.querySelector('.lp-cat[data-scene="soon"]').getBoundingClientRect().height) : 0;
  if (fr6) for (let i = 0; i < 4; i++) await fr6.click('.pm-in');
  const h2 = fr6 ? await fr6.evaluate(() => document.querySelector('.lp-cat[data-scene="soon"]').getBoundingClientRect().height) : 0;
  ok(h2 > h1 * 1.3, 'the cats grow when the PALMS map is zoomed in', { h1, h2 });
  ok(me.length === 0, 'no page errors', me);
  if (process.env.SHOT) await pm6.screenshot({ path: path.join(process.env.SHOT, 'lop_stages_zoomed.png'), fullPage: true });
  await pm6.close();

  console.log('7. the cats follow PALMS: Saringan to Transplanting Empty, Membesar Growing, the 8th month Collect soon, Pengambilan Collecting');
  const me7 = [];
  const pm7 = await openPage(Object.assign({}, DATA, {
    shared_plots: ['B11', 'B12', 'B13', 'B14', 'B15', 'B16', 'B17'].map((p, i) => ({ plot_name: p, nursery_name: 'BNN', map_top: SQ(5 + (i % 4) * 24, 5 + Math.floor(i / 4) * 30) })),
    operation_nurseries: [{ name: 'BNN', map_image_url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }],
    shared_inventory_logs: DATA.shared_inventory_logs.concat([
      { plot_name: 'B12', transaction_type: 'Transplanted', transaction_date: ago(7.5), quantity_change: 2000, batch_name: '250', remark: '', created_at: ago(7.5) + 'T00:00:00Z' },
      { plot_name: 'B16', transaction_type: 'Transplanted', transaction_date: ago(6.5), quantity_change: 2000, batch_name: '251', remark: '', created_at: ago(6.5) + 'T00:00:00Z' },
      { plot_name: 'B14', transaction_type: 'Transplanted', transaction_date: ago(10), quantity_change: 3000, batch_name: '248', remark: '', created_at: ago(10) + 'T00:00:00Z' },
      { plot_name: 'B17', transaction_type: 'Transplanted', transaction_date: ago(7.5), quantity_change: 3000, batch_name: '252', remark: '', created_at: ago(7.5) + 'T00:00:00Z' } ]),
    shared_do_records: [{ id: 1, delivery_date: ago(1), status: 'Completed', remark: '', plot_1: 'B14', qty_1: 500, batch_1: '248' }],
    fcportal_palms_plot_logs: [
      L('B11', 10, ago(4), ago(1)), L('B11', 11, ago(1)),          // ledger young, PALMS Pengambilan
      L('B12', 10, ago(7.5)),                                       // Membesar, 8th month
      L('B13', 10, ago(3)),                                         // Membesar, no ledger
      L('B14', 11, ago(3), ago(0.5)), L('B14', 4, ago(0.5)),        // sold out, Membersih now
      L('B15', 8, ago(0.2)),                                        // Lining
      L('B16', 10, ago(6.5)),                                       // Membesar, 7th month
    ] }), me7);
  await pm7.goto(B + '/operation/operation_life_of_plot.html#plot=B11');
  await pm7.waitForSelector('#lp-timeline-box .lp-cyc', { timeout: 8000 }).catch(() => {});
  const st7 = (await catsOn(pm7)) || {};
  ok(st7.B11 === 'selling', 'PALMS on Pengambilan is Collecting, whatever the ledger says', st7);
  ok(st7.B12 === 'soon', 'Membesar in the 8th month after transplant is Collect soon', st7);
  ok(st7.B16 === 'growing', 'Membesar in the 7th month is still Growing', st7);
  ok(st7.B13 === 'growing', 'Membesar with no ledger cycle is Growing', st7);
  ok(st7.B14 === 'empty', 'back on Membersih is Empty, though the ledger still has a sale', st7);
  ok(st7.B15 === 'empty', 'Lining is Empty', st7);
  ok(st7.B17 === 'soon', 'a plot PALMS has nothing open for reads the ledger: 8th month, Collect soon', st7);
  const pal7 = palmsFrame(pm7) ? await palmsFrame(pm7).evaluate(() => [...document.querySelectorAll('.pm-shape')].length) : 0;
  ok(pal7 === 7, 'the colours are PALMS own: every plot is a PALMS shape', pal7);
  if (process.env.SHOT) await pm7.screenshot({ path: path.join(process.env.SHOT, 'lop_palms_cats.png'), fullPage: true });
  ok(me7.length === 0, 'no page errors with PALMS on the map', me7);
  await pm7.close();

  console.log('8. the 3rd culling opens once the batch has started selling, and only then');
  const e8 = [];
  const nomap = (plot, b, at, qty) => ({ plot_name: plot, transaction_type: '3rd_Culling', transaction_date: null, quantity_change: qty, batch_name: b, remark: 'Culled. 2ndCulled: 0, Sales: 0', created_at: at + 'T00:00:00Z' });
  const p8 = await openPage(Object.assign({}, DATA, {
    shared_inventory_logs: DATA.shared_inventory_logs.concat([nomap('U17', '270', '2026-11-05', 4877), nomap('U17', '275', '2026-11-05', 0)]),
    shared_do_records: [{ id: 1, delivery_date: '2026-11-01', status: 'Completed', remark: '', plot_1: 'U17', qty_1: 100, batch_1: '275' }] }), e8);
  await p8.goto(B + '/operation/operation_life_of_plot.html#plot=U17');
  await p8.waitForSelector('.lp-cyc tbody tr', { timeout: 8000 }).catch(() => {});
  await p8.waitForTimeout(600);
  const r8 = await p8.evaluate(() => {
    const o = {};
    document.querySelectorAll('.lp-cyc tbody tr').forEach(tr => { const c = [...tr.children].map(x => x.textContent.trim()); o[c[0]] = c; });
    return o;
  });
  ok(r8['270'] && /^Est\. /.test(r8['270'][r8['270'].length - 1] || '') && !r8['270'].includes('4,877', 3), '270 saved a 3rd culling of 4,877 and nothing is sold: the cell is the estimate, not 4,877', r8['270']);
  const tag8 = await p8.evaluate(() => [...document.querySelectorAll('.lp-cyc')].filter(c => [...c.querySelectorAll('td.batch')].some(td => td.textContent.trim() === '270')).map(c => c.querySelector('.lp-cyc-tag').textContent.trim()).join());
  ok(tag8 === 'On going', 'a cycle whose 3rd culling still reads Est. is On going, not Completed (the office: 255 on N1)', tag8);
  ok(r8['275'] && !/Est\./.test((r8['275'] || []).slice(4).join('|')) && r8['275'][5] === '0', '275 has started selling, so its 3rd culling shows', r8['275']);
  ok(e8.length === 0, 'no page errors', e8);
  await p8.close();

  console.log('8b. a 3rd culling with no drone count does not complete the cycle');
  const e8b = [];
  const p8b = await openPage(Object.assign({}, DATA, {
    shared_inventory_logs: DATA.shared_inventory_logs.map(r => r.transaction_type === '3rd_Culling' && r.plot_name === 'B11' && r.batch_name === '229'
      ? Object.assign({}, r, { remark: 'Culled. CullDate: 2026-06-12' }) : r) }), e8b);
  await p8b.goto(B + '/operation/operation_life_of_plot.html#plot=B11');
  await p8b.waitForSelector('.lp-cyc', { timeout: 8000 }).catch(() => {});
  await p8b.waitForTimeout(600);
  const tag8b = await p8b.evaluate(() => [...document.querySelectorAll('.lp-cyc')].filter(c => [...c.querySelectorAll('td.batch')].some(td => td.textContent.trim() === '229')).map(c => c.querySelector('.lp-cyc-tag').textContent.trim()).join());
  ok(tag8b === 'On going', 'B11 cycle 1 with 229 not flown reads On going, not Completed (the office: "3rd 没有drone count的话不算complete")', tag8b);
  const p8c = await openPage(Object.assign({}, DATA, {
    shared_inventory_logs: DATA.shared_inventory_logs.map(r => r.transaction_type === '3rd_Culling' && r.plot_name === 'B11' && r.batch_name === '229'
      ? Object.assign({}, r, { quantity_change: 0, remark: 'Culled. CullDate: 2026-06-12' }) : r) }), e8b);
  await p8c.goto(B + '/operation/operation_life_of_plot.html#plot=B11');
  await p8c.waitForSelector('.lp-cyc', { timeout: 8000 }).catch(() => {});
  await p8c.waitForTimeout(600);
  await showDone(p8c);
  const tag8c = await p8c.evaluate(() => [...document.querySelectorAll('.lp-cyc')].filter(c => [...c.querySelectorAll('td.batch')].some(td => td.textContent.trim() === '229')).map(c => c.querySelector('.lp-cyc-tag').textContent.trim()).join());
  ok(tag8c === 'Completed', 'a 3rd culling of 0 needs no drone, so the cycle is Completed (the office: "如果是0 也是算complete")', tag8c);
  await p8c.close();
  ok(e8b.length === 0, 'no page errors', e8b);
  await p8b.close();

  console.log('9. Settings: the estimates, the map stages and the plans are the office own');
  const e9 = [];
  const SETV = { maxCap: { B11: 12000 }, est2: 5, est3: 10, soonMonth: 8, colMonths: 8, colPct: 80, trMonths: 11, stages: { soon: { label: 'Ready soon', color: '#ff0000' } } };
  const d9 = Object.assign({}, DATA, {
    nops_maint_config: [{ key: 'life_of_plot_settings', txt_value: JSON.stringify(SETV) }],
    shared_do_records: [{ id: 1, delivery_date: '2026-04-10', status: 'Completed', remark: '', plot_1: 'B11', qty_1: 1200, batch_1: '229' }],
    nops_maint_plot_qty: [{ nursery: 'BNN', plot: 'B11', qty: 12000 }]
    });
  const p9 = await openPage(d9, e9);
  await p9.goto(B + '/operation/operation_life_of_plot.html#plot=U17');
  await p9.waitForSelector('.lp-cyc tbody tr', { timeout: 8000 }).catch(() => {});
  await p9.waitForTimeout(500);
  const est9 = await p9.evaluate(() => { const tr = [...document.querySelectorAll('.lp-cyc tbody tr')].find(r => r.children[0].textContent.trim() === '275'); return tr ? [...tr.children].map(c => c.textContent.trim()) : null; });
  ok(est9 && est9[3] === 'Est. Mar 2027' && est9[4] === 'Est. Aug 2027', '275 (Oct 2026): 2nd culling +5 months = Mar 2027, 3rd +10 = Aug 2027', est9);
  await p9.goto(B + '/operation/operation_life_of_plot.html#view=rotation');
  await p9.reload();
  await p9.waitForSelector('#lp-rot-all .lp-rot-plot', { timeout: 8000 }).catch(() => {});
  await p9.evaluate(y => { const s = document.getElementById('lp-head-year'); s.value = y; s.dispatchEvent(new Event('change', { bubbles: true })); }, '2026').catch(() => {});
  const rot9 = await p9.evaluate(() => { const plot = 'B11'; const g = [...document.getElementById('lp-rot-all').children]; const i = g.findIndex(x => x.classList.contains('lp-rot-plot') && x.querySelector('b').textContent === plot); if (i < 0) return null; const yms = [...document.querySelectorAll('#lp-rot-all .lp-rot-mh[data-ym]')].map(x => x.dataset.ym); const nM = yms.length, o = Math.max(0, yms.indexOf('2026-01')); const cells = (a) => g.slice(a + 1 + o, a + 13 + o).map(c => ({ s: (c.querySelector('.ln.s') || {}).textContent || '', t: (c.querySelector('.ln.t') || {}).textContent || '', l: [...c.querySelectorAll('.lag')].map(x => x.textContent).join('|') })); return { tg: cells(i + 1), ac: cells(i + 2 + nM), lab: [g[i + 1].textContent, g[i + 2 + nM].textContent] }; });
  ok(rot9 && rot9.tg[3].t === '100%', 'Transplanting target 11 months earlier: April 2026 targets the May 2025 12,121', rot9 && rot9.tg[3]);
  await p9.goto(B + '/operation/operation_life_of_plot.html#view=palms-stages');
  await p9.reload();
  await p9.waitForSelector('#lp-set .lp-set-sec', { timeout: 8000 }).catch(() => {});
  const mcT = await p9.evaluate(() => [...document.querySelectorAll('#lp-set table.lp-mc')].map(t => ({ sum: [...t.querySelectorAll('[data-mc]')].reduce((a, i) => a + (Number(i.value) || 0), 0), shown: (t.querySelector('[data-mc-total]') || {}).textContent || '' })));
  ok(await p9.evaluate(() => !document.getElementById('ls-trhide') && !document.getElementById('ls-trshow')), 'Settings carries no Small month under and no Show small months: small months are always shown (the office: "这个我以后会永远show 所以remove她")');
  ok(mcT.length && mcT.every(x => x.shown === x.sum.toLocaleString('en-MY')), 'each nursery maximum capacity column carries its Total (the office: "要有total")', mcT);
  if (process.env.SHOT) { const el = await p9.$('[data-ls-sec="maxcap"]'); if (el) await el.screenshot({ path: path.join(process.env.SHOT, 'lop_mc.png') }); }
  if (process.env.SHOT) { const el = await p9.$('#lp-set'); if (el) await el.screenshot({ path: path.join(process.env.SHOT, 'lop_settings_all.png') }); }
  if (process.env.SHOT) await p9.locator('#lp-set').screenshot({ path: path.join(process.env.SHOT, 'lop_settings.png') }).catch(() => {});
  const s9 = await p9.evaluate(() => ({
    shown: !document.getElementById('lp-set').classList.contains('hidden'),
    est2: (document.getElementById('ls-est2') || {}).value, soon: (document.getElementById('ls-soon') || {}).value,
    selects: document.querySelectorAll('#lp-set select').length,
    save: document.querySelectorAll('[data-ls-save]').length, edit: document.querySelectorAll('[data-ls-edit]').length, locked: !!(document.getElementById('ls-est2') || {}).disabled }));
  ok(s9.shown && s9.est2 === '5' && s9.soon === undefined && s9.save === 0 && s9.edit === 4 && s9.locked, 'Settings shows what is saved, LOCKED, with an Edit per section for an admin, and no Map section', s9);
  const sw9 = await p9.evaluate(() => ({ swatch: document.querySelectorAll('#lp-set .lp-set-sw input[type=color]').length, loose: document.querySelectorAll('#lp-set input[type=color]').length }));
  ok(sw9.swatch === 0 && sw9.loose === 0, 'no stage colours or names to set: the PALMS map paints the colours', sw9);
  ok(s9.selects === 0, 'no PALMS stage dropdowns on Settings', s9.selects);
  await p9.click('[data-ls-edit="cycles"]');
  await p9.click('[data-ls-edit="sales"]');
  await p9.click('[data-ls-edit="transplant"]');
  if (process.env.SHOT) { const el = await p9.$('[data-ls-sec="sales"]'); if (el) await el.screenshot({ path: path.join(process.env.SHOT, 'lop_settings_s.png') }); }
  if (process.env.SHOT) { const el = await p9.$('[data-ls-sec="cycles"]'); if (el) await el.screenshot({ path: path.join(process.env.SHOT, 'lop_settings_c.png') }); }
  if (process.env.SHOT) { const el = await p9.$('[data-ls-sec="transplant"]'); if (el) await el.screenshot({ path: path.join(process.env.SHOT, 'lop_settings.png') }); }
  const ed9 = await p9.evaluate(() => ({ est: document.getElementById('ls-est2').disabled, col: !!(document.querySelector('[data-mc]') || {}).disabled, saves: document.querySelectorAll('[data-ls-save]').length }));
  ok(!ed9.est && ed9.col && ed9.saves === 3, 'Edit opens that section only; the others stay locked', ed9);
  await p9.fill('#ls-est3', '12');
  const words9 = await p9.evaluate(() => [...document.querySelectorAll('#lp-set .lp-set-row')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
  // One short line each, the sentence in the hover: "这世界上没有那么多字的setting".
  ok(words9.length && words9.every(w => w.length <= 44) && words9.some(w => w === 'Transplant targetmonths after planting'),
     'every setting row is a short label, a box and a unit', words9);
  ok(await p9.evaluate(() => [...document.querySelectorAll('#lp-set .lp-set-row')].every(r => (r.title || '').length > 10)),
     'every setting row carries its explanation as a hover');
  // The Map section (Collect soon from N months) came off Settings: "可以remove了".
  ok(!(await p9.$('[data-ls-sec="map"]')) && !(await p9.$('#ls-soon')), 'there is no Map section on Settings');
  
  await p9.fill('#ls-trm', '7');   // edited and NOT saved: another section
  await p9.click('[data-ls-save="cycles"]');
  await p9.waitForTimeout(300);
  const after9 = await p9.evaluate(() => ({ est: document.getElementById('ls-est3').disabled, trm: document.getElementById('ls-trm').value, trmOn: !document.getElementById('ls-trm').disabled }));
  ok(after9.est && after9.trm === '7' && after9.trmOn, 'after Save the section locks again; the other open section keeps what was typed', after9);
  const w9 = await p9.evaluate(() => (window.__writes || []).filter(w => w.table === 'nops_maint_config').map(w => w.row));
  const saved = w9.length ? JSON.parse(w9[w9.length - 1].txt_value) : null;
  ok(w9.length === 1 && w9[0].key === 'life_of_plot_settings' && saved && saved.est3 === 12 && saved.trMonths === 11 && saved.stages.soon.label === 'Ready soon', 'a section Save writes ONE row carrying its own change; another section unsaved edit is not written', saved);
  await p9.fill('#ls-colpct', '150');
  await p9.click('[data-ls-save="sales"]');
  await p9.waitForTimeout(200);
  const w9b = await p9.evaluate(() => (window.__writes || []).length);
  ok(w9b === 1, 'a figure out of range is refused, nothing written', w9b);
  ok(e9.length === 0, 'no page errors', e9);
  await p9.close();
  const p9n = await openPage(d9, []);
  await p9n.addInitScript(() => { window.__notAdmin = true; });
  await p9n.goto(B + '/operation/operation_life_of_plot.html#view=palms-stages');
  await p9n.waitForSelector('#lp-set .lp-set-sec', { timeout: 8000 }).catch(() => {});
  const n9 = await p9n.evaluate(() => ({ save: !!document.querySelector('[data-ls-save], [data-ls-edit]'), dis: (document.getElementById('ls-est2') || {}).disabled }));
  ok(!n9.save && n9.dis === true, 'not an Operation admin: Settings is read only', n9);
  const p9s = await openPage(DATA, []);
  await p9s.addInitScript(() => { window.__notAdmin = true; });
  await p9s.goto(B + '/operation/operation_life_of_plot.html#view=bev-bnn');
  await p9s.waitForTimeout(400);
  await p9s.click('#lp-side button[data-view="bev-pn"]').catch(() => {}); await p9s.waitForTimeout(400);
  const n9s = await p9s.evaluate(async () => { BEV_ROWS = [{ nursery: 'PN', plot: 'P1', batch: '280', breed: 'UPB', qty: 2000, age: 0, planted: '2026-12-01', height: null }]; PN_SUM_PICK = 'all'; renderPnSummary(); return { sel: document.querySelectorAll('select.lp-pns-st').length, pill: document.querySelectorAll('.lp-pns-pill').length }; });
  ok(n9s.sel > 0 && n9s.pill === 0, 'not an Operation admin: the PN batch Status can still be changed', n9s);
  await p9s.close();
  await p9n.close();

  console.log('10. cycles set by hand: add a cycle and drag a batch into it');
  const e10 = [];
  const p10 = await openPage(DATA, e10);
  await p10.goto(B + '/operation/operation_life_of_plot.html#plot=U17');
  await p10.waitForSelector('.lp-cyc', { timeout: 8000 }).catch(() => {});
  await p10.waitForTimeout(500);
  const before10 = await p10.evaluate(() => document.querySelectorAll('#lp-timeline-box .lp-cyc').length);
  const bgOf = () => p10.evaluate(() => { const td = document.querySelector('table.lp-x tbody tr td.batch'); return td ? getComputedStyle(td).backgroundColor : 'no row'; });
  const bg0 = await bgOf();
  await p10.hover('table.lp-x tbody tr td.batch').catch(() => {});
  const bg1 = await bgOf();
  ok(bg0 !== 'no row' && bg0 === bg1, 'outside Edit cycles a row does not change colour under the pointer', [bg0, bg1]);
  await p10.mouse.move(0, 0);
  await p10.click('#lp-cyc-edit').catch(() => {});
  await p10.click('#lp-ce-add').catch(() => {});
  const boxes10 = await p10.evaluate(() => document.querySelectorAll('.lp-ce-cyc').length);
  ok(before10 === 1 && boxes10 === 2, 'Edit cycles turns the cycle cards into drop targets; + Add cycle adds an empty one', [before10, boxes10]);
  // A real mouse drag: press the 275 row, move, release over the new (empty) cycle card.
  {
    const src = await p10.locator('.lp-ce-cyc tr[data-b="275"]').boundingBox();
    const dst = await p10.locator('.lp-ce-cyc[data-ci="1"]').boundingBox();
    await p10.mouse.move(src.x + 40, src.y + src.height / 2);
    await p10.mouse.down();
    await p10.mouse.move(src.x + 60, src.y + src.height / 2 + 10, { steps: 3 });
    await p10.mouse.move(dst.x + 200, dst.y + 40, { steps: 12 });
    await p10.mouse.up();
  }
  if (process.env.SHOT) await p10.screenshot({ path: path.join(process.env.SHOT, 'lop_cycle_edit.png'), fullPage: true });
  const moved10 = await p10.evaluate(() => [...document.querySelectorAll('.lp-ce-cyc')].sort((a, b) => a.dataset.ci - b.dataset.ci).map(c => [...c.querySelectorAll('tbody tr[data-b]')].map(x => x.dataset.b).join()));
  ok(moved10.join('|') === '240,270|275', 'dragging the whole 275 row onto the new cycle moves it there', moved10);
  await p10.click('#lp-ce-save');
  await p10.waitForTimeout(400);
  const w10 = await p10.evaluate(() => (window.__writes || []).filter(w => w.table === 'nops_maint_config').map(w => w.row));
  const after10 = await p10.evaluate(() => [...document.querySelectorAll('#lp-timeline-box .lp-cyc')].map(c => c.querySelector('.lp-cyc-n').textContent));
  ok(w10.length === 1 && w10[0].key === 'life_of_plot_cycles' && JSON.parse(w10[0].txt_value).U17.join('|') === '240,270|275', 'Save writes the plot cycles, one row', w10.map(r => r.txt_value));
  ok(after10.length === 2, 'the plot now reads two cycles', after10);
  ok(e10.length === 0, 'no page errors', e10);
  await p10.close();

  console.log('11. a 3rd culling variance floats the batch report explanation');
  const e11 = [];
  const d11 = Object.assign({}, DATA, { shared_inventory_logs: DATA.shared_inventory_logs.map(r =>
    r.transaction_type === '3rd_Culling' && r.batch_name === '228'
      ? Object.assign({}, r, { remark: 'Culled. MapQty: 200 CullDate: 2026-06-12 MismatchNote:' + encodeURIComponent('22 dead found after the drone flew') }) : r) });
  const p11 = await openPage(d11, e11);
  await p11.goto(B + '/operation/operation_life_of_plot.html#plot=B11');
  await p11.waitForSelector('.lp-cyc', { timeout: 8000 }).catch(() => {});
  await p11.waitForTimeout(500);
  await showDone(p11);
  const v11 = await p11.evaluate(() => [...document.querySelectorAll('#lp-timeline-box td.var-tip')].map(td => td.textContent + '|' + td.dataset.tip));
  ok(v11.length === 2 && v11[0] === '+22|Batch 228\n22 dead found after the drone flew', 'the 228 variance (+22) carries the batch report reason on hover', v11);
  ok(v11[1] === '+22|Batch 228: 22 dead found after the drone flew', 'the plot total variance lists the reason too', v11[1]);
  await p11.hover('#lp-timeline-box td.var-tip');
  const t11 = await p11.evaluate(() => { const t = document.getElementById('lp-tip'); return t && t.style.display === 'block' ? t.textContent : null; });
  ok(t11 && /22 dead found/.test(t11), 'hovering shows it', t11);
  const z11 = await p11.evaluate(() => [...document.querySelectorAll('#lp-timeline-box tbody tr[data-b="229"] td.var-tip')].length);
  ok(z11 === 0, 'a variance of nought carries no hover', z11);
  ok(e11.length === 0, 'no page errors', e11);
  await p11.close();

  /* The office unticked it on one plot and found every other plot unticked
     with it: "当我unhide B14的时候 我发现其他plot也被unhide了 我不要". One flag
     for the whole page could not say anything else.
     THE FIXTURE NEEDS A SECOND PLOT WITH A COMPLETED CYCLE, which is why B13
     is given one here: a plot with none draws no tick at all, so every check
     below would pass just as green on a page that leaks. */
  console.log('12. Hide completed cycles is PER PLOT, and starts hidden on every one of them');
  const e12 = [];
  const p12 = await openPage(Object.assign({}, DATA, {
    shared_inventory_logs: DATA.shared_inventory_logs.concat([
      T('B13', '230', '2025-05-22', 5000),
      C('2nd_Culling', 'B13', '230', '2025-09-14', 50),
      C('3rd_Culling', 'B13', '230', '2026-06-12', 1000),
      T('B13', '266', '2026-07-22', 4000),
    ]),
    shared_do_records: DATA.shared_do_records.concat([
      { id: 92, delivery_date: '2026-02-10', status: 'Completed', remark: '', plot_1: 'B13', qty_1: 500, batch_1: '230' },
    ]),
  }), e12);
  await p12.goto(B + '/operation/operation_life_of_plot.html#plot=B11');
  await p12.waitForSelector('#lp-timeline-box .lp-cyc', { timeout: 8000 }).catch(() => {});
  await p12.waitForTimeout(700);
  const state12 = () => p12.evaluate(() => {
    const i = document.getElementById('lp-hide-done');
    return { plot: String(document.getElementById('lp-sub').textContent).split('· ').pop().trim(),
      tick: i ? i.checked : 'no tick drawn',
      cycles: [...document.querySelectorAll('#lp-timeline-box .lp-cyc')].map(c => c.dataset.cycle).join() };
  });
  /* The plot chips are the way between plots, which is the gesture the office
     made; a chip that is not there must fail the check under it by NAME and
     not take the harness down. */
  const open12 = async (plot) => {
    const hit = await p12.evaluate((p) => {
      const b = [...document.querySelectorAll('#lp-plot-row button')].find(x => x.textContent.trim() === p);
      if (b) b.click();
      return !!b;
    }, plot);
    await p12.waitForTimeout(450);
    return hit;
  };
  const a12 = await state12();
  ok(a12.plot === 'B11' && a12.tick === true && a12.cycles === '2', 'B11 opens with its completed cycle hidden', a12);
  const hit13 = await open12('B13');
  const b12 = await state12();
  ok(hit13 && b12.plot === 'B13' && b12.tick === true && b12.cycles === '2', 'and so does B13, which has a completed cycle of its own', { hit13, b12 });
  await p12.evaluate(() => { const i = document.getElementById('lp-hide-done'); i.checked = false; i.dispatchEvent(new Event('change')); });
  await p12.waitForTimeout(400);
  const c12 = await state12();
  ok(c12.plot === 'B13' && c12.tick === false && c12.cycles === '2,1', 'unticked on B13: its completed cycle shows', c12);
  await open12('B11');
  const d12 = await state12();
  ok(d12.plot === 'B11' && d12.tick === true && d12.cycles === '2', 'B11 is STILL hidden -- unticking one plot unticks no other', d12);
  await open12('B13');
  const f12 = await state12();
  ok(f12.plot === 'B13' && f12.tick === false && f12.cycles === '2,1', 'and B13 keeps what was chosen on it', f12);
  ok(e12.length === 0, 'no page errors', e12);
  await p12.close();

  console.log('16. a batch that went in on two days shows each delivery on its own line');
  const e16 = [];
  const p16 = await openPage(Object.assign({}, DATA, { shared_inventory_logs: DATA.shared_inventory_logs.concat([T('U17', '240', '2026-03-12', 707)]) }), e16);
  await p16.goto(B + '/operation/operation_life_of_plot.html#plot=U17');
  await p16.waitForSelector('.lp-cyc tbody tr', { timeout: 8000 }).catch(() => {});
  await p16.waitForTimeout(600);
  const r16 = await p16.evaluate(() => { const tr = [...document.querySelectorAll('.lp-cyc tbody tr')].find(t => (t.children[0] || {}).textContent.trim() === '240');
    return tr ? [...tr.children[1].querySelectorAll('div')].map(d => d.textContent.trim()).join('|') + ' / ' + [...tr.children[2].querySelectorAll('div')].map(d => d.textContent.trim()).join('|') : null; });
  ok(r16 === '2026-01-09|2026-03-12 / 6,872|707', 'B1 237 shape: 240 in on 09 Jan and 12 Mar reads each day beside its quantity, and no total line (the office: "1182 不需要写")', r16);
  const r16b = await p16.evaluate(() => { const tr = [...document.querySelectorAll('.lp-cyc tbody tr')].find(t => (t.children[0] || {}).textContent.trim() === '270'); return tr ? tr.children[1].querySelectorAll('div').length : -1; });
  ok(r16b === 0, 'a batch that went in on one day is one plain cell, as before', r16b);
  ok(e16.length === 0, 'no page errors', e16);
  if (process.env.SHOT16) await p16.screenshot({ path: process.env.SHOT16, fullPage: true });
  await p16.close();

  console.log('17. no figure in the Pusingan grid sits on another, at any width (the office: "不要讲一个改一个")');
  // Every shape the grid draws: grace windows of one to four months with the sales figure
  // in the first, a middle and the last month, a window over the year end, an early and
  // an on-time plot, a target cell carrying both figures, and actual cells with both bars
  // and their early / late tags. Drawn on the REAL page, under its real CSS and font.
  for (const w of [1100, 1280, 1440, 1920]) {
    const e17 = [], p17 = await openPage(DATA, e17);
    await p17.setViewportSize({ width: w, height: 1000 });
    await p17.goto(B + '/operation/operation_life_of_plot.html#view=rotation');
    await p17.waitForSelector('#lp-rot-all .lp-rot-plot', { timeout: 8000 }).catch(() => {});
    await p17.waitForTimeout(400);
    const bad = await p17.evaluate((only) => {
      const Bt = (batch, tDate, m) => ({ batch, tDate, tByMonth: m });
      const mk = (plot, cycles) => ({ plot, batches: cycles.flat(), cycles: cycles.map(c => ({ batches: c })) });
      const plots = [];
      [1, 2, 3, 4, 5].forEach((late, i) => plots.push(mk('L' + late, [[Bt('a' + i, '2025-02-05', { '2025-02': 5000 })], [Bt('b' + i, '2026-0' + (1 + late - 1) + '-05', { ['2026-0' + (1 + late - 1)]: 5000 })]])));
      plots.push(mk('E1', [[Bt('e1', '2025-02-05', { '2025-02': 5000 })], [Bt('e2', '2025-10-05', { '2025-10': 5000 })]]));
      plots.push(mk('S1', [[Bt('s1', '2025-01-05', { '2025-01': 3000 }), Bt('s2', '2025-03-05', { '2025-03': 2000 })], [Bt('s3', '2025-12-05', { '2025-12': 3000 }), Bt('s4', '2026-04-05', { '2026-04': 2000 })]]));
      plots.push(mk('Y1', [[Bt('y1', '2025-04-05', { '2025-04': 4000 })], [Bt('y2', '2026-07-05', { '2026-07': 4000 })]]));
      plots.push(mk('T1', [[Bt('t1', '2025-06-05', { '2025-06': 4000 })], [Bt('t2', '2026-04-05', { '2026-04': 4000 })]]));
      const caps = {}; plots.forEach(x => caps[x.plot] = 5000);
      const dos = [];
      plots.forEach((x, i) => x.batches.forEach((b, j) => { const d = new Date(b.tDate); d.setMonth(d.getMonth() + 8); dos.push({ id: 900 + i * 10 + j, delivery_date: d.toISOString().slice(0, 10), status: 'Completed', remark: '', plot_1: x.plot, qty_1: 2500, batch_1: b.batch }); }));
      const model = { groups: [{ key: 'BNN', plots }] };
      const out = [];
      for (const y of (only ? [only] : ['2026', '2027'])) {
        const rows = lpRotation(model, 'BNN', y, dos, caps, '2026-12', { trMonths: 10, colMonths: 9 });
        const g = document.getElementById('lp-rot-all');
        g.innerHTML = lpRotationGridHtml(rows, { year: y, todayYM: '2026-12' });
        const R = e => e.getBoundingClientRect();
        const lns = [...g.querySelectorAll('.ln, .lag')].filter(e => R(e).width > 0 && e.textContent.trim());
        for (let i = 0; i < lns.length; i++) for (let j = i + 1; j < lns.length; j++) {
          if (lns[i].contains(lns[j]) || lns[j].contains(lns[i])) continue;
          const a = R(lns[i]), c = R(lns[j]);
          if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push(y + ' overlap ' + lns[i].textContent + ' / ' + lns[j].textContent);
        }
        lns.forEach(e => { const h = e.closest('.lp-rot-cc, .lp-rot-gbox'); if (!h) return; const a = R(e), hb = R(h); if (a.left < hb.left - 1 || a.right > hb.right + 1 || a.top < hb.top - 1 || a.bottom > hb.bottom + 1) out.push(y + ' outside ' + e.textContent); });
        // grace period removed: a year with no grace box has nothing to measure, so nothing can fail here
        g.querySelectorAll('.lp-rot-gbox').forEach(b => { if (!b.querySelector('.ln.t')) out.push(y + ' a grace box with no transplant target in it: ' + b.getAttribute('style')); });
      }
      return out;
    }, process.env.Y17 || null);
    ok(bad.length === 0, w + ' wide: every figure sits clear of every other and inside its own cell', bad.slice(0, 6));
    ok(e17.length === 0, 'no page errors', e17);
    if (process.env.SHOT17) await p17.screenshot({ path: process.env.SHOT17.replace('.png', '_' + w + '.png'), fullPage: true });
    await p17.close();
  }

  await browser.close(); server.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL harness: ' + e.message); server.close(); process.exit(1); });
