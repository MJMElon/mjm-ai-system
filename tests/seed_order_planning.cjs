/* Seeds Control: Seed Order Planning and the Seed Delivery Schedule.
   Section 1 drives the rules (nursery_ops/seed_plan.js). Section 2 drives the
   REAL page against an in-memory database, so a save is read back as a row. */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..');
const PAGE = 'nursery_ops/nursery_ops_seeds.html';

let pass = 0, fail = 0;
const ok = (c, m, got) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (got !== undefined ? '  -> got ' + JSON.stringify(got) : '')); } };
const safe = (f, d) => { try { return f(); } catch (e) { return d === undefined ? 'threw: ' + e.message : d; } };

console.log('\n1. the rules');
let SP = null;
try { SP = require(path.join(ROOT, 'nursery_ops/seed_plan.js')); } catch (e) { ok(false, 'nursery_ops/seed_plan.js loads', e.message); }
const R = (id, batch, date, qty, remark, breed) => ({ id, batch_name: batch, transaction_type: 'Seeds_Received', transaction_date: date, quantity_change: qty, remark, breed_name: breed || '' });
const LEDGER = [
  R(1, '281', '2026-11-17', 10500, 'Seeds received. Supplier: Applied Agricultural Resources Sdn. Bhd.. MPOB: 549080-021000. D/O: 014920. DO_Qty: 10000. Incl. 5% FOC.', 'AA Hybrida'),
  R(2, '282', '2026-11-30', 16050, 'Seeds received. Supplier: Tunas Services Enterprise. MPOB: 508134-619000. D/O: 01920. DO_Qty: 15000. Incl. 7% FOC.', 'UP'),
  R(3, '283', '2026-12-08', 10500, 'Seeds received. Supplier: Applied Agricultural Resources Sdn. Bhd.. MPOB: 549080-021000. D/O: 014940. DO_Qty: 10000. Incl. 5% FOC.', 'AA Hybrida'),
  R(4, '283', '2026-12-08', 10500, 'Seeds received. Supplier: Applied Agricultural Resources Sdn. Bhd.. MPOB: 549080-021000. D/O: 014940. DO_Qty: 10000. Incl. 5% FOC.', 'AA Hybrida'),
  R(5, '270', '2026-05-02', 10500, 'Seeds received. Supplier: Applied Agricultural Resources Sdn. Bhd.. MPOB: 1. DO_Qty: 10000.', 'AA Hybrida'),
  R(6, '284', '2026-12-11', 9000, 'Seeds received. Supplier: Applied Agricultural Resources Sdn. Bhd.. D/O: 015000.', 'AA Hybrida'),
];
const recs = safe(() => SP.receptions(LEDGER), []);
const rb = Object.fromEntries((recs || []).map(r => [r.batch, r]));
ok(Array.isArray(recs) && recs.length === 5, 'one reception per batch: 283 saved twice is ONE', recs.length);
ok(rb['281'] && rb['281'].supplier === 'Applied Agricultural Resources Sdn. Bhd.' && rb['281'].qty === 10000 && rb['281'].received === 10500, '281: supplier read up to MPOB, qty is the DO quantity, FOC not counted', rb['281']);
ok(rb['284'] && rb['284'].qty === 9000, '284: no DO_Qty in the remark, so the whole reception counts', rb['284'] && rb['284'].qty);
ok(rb['282'] && rb['282'].doNo === '01920', 'the D/O number is read too', rb['282'] && rb['282'].doNo);

const orders = [
  { id: 1, supplier: 'Applied Agricultural Resources Sdn Bhd', breed: 'AA Hybrida', order_date: '2026-10-20' },
  { id: 2, supplier: 'Tunas Services Enterprise', breed: '', order_date: '2026-10-25' },
  { id: 3, supplier: 'Applied Agricultural Resources Sdn Bhd', breed: '', order_date: '2026-10-01', cancelled_at: '2026-10-05T00:00:00Z' },
];
const dels = [
  { id: 11, order_id: 1, due_date: '2026-11-15', qty: 10000 },
  { id: 12, order_id: 1, due_date: '2026-12-10', qty: 20000 },
  { id: 21, order_id: 2, due_date: '2026-12-01', qty: 15000 },
  { id: 31, order_id: 3, due_date: '2026-11-20', qty: 50000 },
  { id: 13, order_id: 1, due_date: '2027-02-10', qty: 10000 },
];
const Mx = safe(() => SP.match(orders, dels, recs, []), null);
const on = id => Mx ? (Mx.byDelivery[id] || []).map(r => r.batch).join() : 'no match';
ok(on(11) === '281', '281 (17 Nov) is the 15 Nov delivery: same supplier spelled differently, nearest due day', on(11));
ok(on(12) === '283,284', '283 and 284 both arrived against the 10 Dec delivery of 20,000 (partial, then filled)', on(12));
ok(on(21) === '282', 'Tunas 282 is Tunas own delivery', on(21));
ok(on(31) === '', 'a CANCELLED order takes nothing, though its supplier and day fit', on(31));
ok(Mx && Mx.ofBatch['270'] === undefined, '270, received May before any order, is history and not asked', Mx && Mx.ofBatch['270']);
const today = '2026-12-17';
ok(safe(() => SP.deliveryState(dels[0], Mx.byDelivery[11], today)) === 'received', '15 Nov: 10,000 of 10,000 is Received');
ok(safe(() => SP.deliveryState(dels[1], Mx.byDelivery[12], today)) === 'partial', '10 Dec: 10,000 + 9,000 = 19,000 of 20,000 is Partially received', safe(() => SP.deliveryState(dels[1], Mx.byDelivery[12], today)));
const Mh = safe(() => SP.match(orders, dels, recs, [{ batch_name: '284', delivery_id: 13 }, { batch_name: '282', delivery_id: null }]), null);
ok(Mh && (Mh.byDelivery[13] || []).map(r => r.batch).join() === '284' && Mh.byDelivery[13][0].byHand === true, 'a HAND LINK wins: 284 linked to the Feb delivery is that delivery', Mh && Mh.byDelivery[13]);
ok(Mh && Mh.ofBatch['282'] === null && (Mh.byDelivery[21] || []).length === 0, 'a batch SET ASIDE by hand is on no delivery at all', Mh && Mh.ofBatch['282']);
ok(Mh && (Mh.byDelivery[12] || []).map(r => r.batch).join() === '283' && SP.deliveryState(dels[1], Mh.byDelivery[12], today) === 'partial', 'the 10 Dec delivery is Partial once 284 is taken off it', Mh && on(12));
ok(safe(() => SP.deliveryState({ due_date: '2026-12-01', qty: 5 }, [], today)) === 'late' && safe(() => SP.deliveryState({ due_date: '2027-01-01', qty: 5 }, [], today)) === 'scheduled', 'a day gone with nothing is Late, a day to come is Scheduled');

const S = { pnMonths: 3, damagePct: 3, cullPct: 10, bufferPct: 5, roundTo: 100 };
ok(safe(() => SP.seedsFor(8000, S)) === Math.ceil(8000 / 0.97 / 0.9 * 1.05 / 100) * 100, '8,000 seedlings: ÷0.97 ÷0.90 ×1.05, rounded up to the hundred', safe(() => SP.seedsFor(8000, S)));
ok(safe(() => SP.seedsFor(0, S)) === 0, 'no transplant target, no seeds');
const T = { '2027-02': { qty: 8000, plots: [{ nursery: 'BNN', plot: 'B1', qty: 8000 }] } };
const rows = safe(() => SP.monthRows(2026, T, [{ ym: '2026-12', qty: 12345, updated_by: 'Esther' }], orders, dels, recs, S), []);
const ry = Object.fromEntries((rows || []).map(r => [r.ym, r]));
ok(rows.length === 12, 'twelve seed-in months');
ok(ry['2026-11'] && ry['2026-11'].seedlings === 8000 && ry['2026-11'].transplantYM === '2027-02' && ry['2026-11'].suggested === SP.seedsFor(8000, S), 'Nov seeds are for the Feb transplant (3 months in the Pre Nursery)', ry['2026-11']);
ok(ry['2026-11'].planned === ry['2026-11'].suggested && ry['2026-11'].keyed === null, 'with nothing keyed, the plan IS the suggestion');
ok(ry['2026-12'].keyed === 12345 && ry['2026-12'].planned === 12345, 'a figure keyed by hand wins over the suggestion');
ok(ry['2026-11'].ordered === 10000 && ry['2026-12'].ordered === 35000, 'ordered = deliveries due that month, a cancelled order left out', [ry['2026-11'].ordered, ry['2026-12'].ordered]);
ok(ry['2026-11'].received === 25000 && ry['2026-12'].received === 19000, 'received = Seeds In of the month, DO quantity', [ry['2026-11'].received, ry['2026-12'].received]);
ok(ry['2026-12'].toOrder === 0 && ry['2026-11'].toOrder === Math.max(0, ry['2026-11'].planned - 10000), 'still to order = planned less ordered, never below nought');

console.log('\n2. the page');
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  const ext = path.extname(p);
  res.writeHead(200, { 'Content-Type': ext === '.html' ? 'text/html' : ext === '.js' ? 'application/javascript' : 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

(async () => {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { console.log('  playwright missing'); process.exit(1); }
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch();
  const DB = {
    shared_inventory_logs: LEDGER.concat([
      { id: 50, batch_name: '250', plot_name: 'B1', transaction_type: 'Transplanted', transaction_date: '2026-03-10', quantity_change: 8000, remark: 'Date: 2026-03-10' },
    ]),
    shared_plots: [{ plot_name: 'B1', nursery_name: 'BNN' }],
    shared_breeds: [{ name: 'AA Hybrida' }, { name: 'UP' }],
    nops_seed_orders: [], nops_seed_deliveries: [], nops_seed_delivery_links: [], nops_seed_plan_months: [], nops_maint_config: [],
  };
  async function open(perms, db) {
    const page = await browser.newPage({ viewport: { width: 1360, height: 1000 } });
    page.setDefaultTimeout(3000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept());
    // Tailwind cannot be fetched here; its .hidden is the one class the page leans on.
    // TWCSS=/path/out.css draws it with a real Tailwind build (for SHOT=/dir screenshots).
    const tw = process.env.TWCSS ? fs.readFileSync(process.env.TWCSS, 'utf8') : '.hidden{display:none!important}';
    await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'document.head.insertAdjacentHTML("beforeend", ' + JSON.stringify('<style>' + tw + '</style>') + ')' }));
    await page.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await page.route('**/fonts.googleapis.com/**', r => r.fulfill({ status: 200, body: '' }));
    await page.route('**/shared_nelos_dock.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await page.addInitScript(({ db, perms }) => {
      const DB = window.__DB = JSON.parse(JSON.stringify(db));
      let seq = 1000;
      function q(table) {
        const st = { f: [], op: 'select', payload: null, single: false, from: 0, to: 1e9, conflict: null, back: false };
        const rows = () => (DB[table] = DB[table] || []);
        const match = r => st.f.every(([k, v, how]) => how === 'in' ? v.map(String).includes(String(r[k])) : String(r[k]) === String(v));
        const run = () => {
          if (table === 'shared_profiles') return { data: { id: 'u1', full_name: 'Esther', email: 'e@x.com', user_type: 'system', permissions: perms }, error: null };
          if (DB[table] === undefined && !['nops_maint_config'].includes(table)) return st.single ? { data: null, error: null } : { data: [], error: null };
          if (st.op === 'insert') {
            const add = (Array.isArray(st.payload) ? st.payload : [st.payload]).map(x => Object.assign({ id: ++seq, created_at: new Date().toISOString() }, x));
            rows().push(...add);
            return { data: st.single ? add[0] : add, error: null };
          }
          if (st.op === 'upsert') {
            const k = st.conflict || 'id';
            (Array.isArray(st.payload) ? st.payload : [st.payload]).forEach(x => {
              const i = rows().findIndex(r => String(r[k]) === String(x[k]));
              if (i >= 0) rows()[i] = Object.assign({}, rows()[i], x); else rows().push(Object.assign({ id: ++seq }, x));
            });
            return { data: null, error: null };
          }
          if (st.op === 'update') { rows().forEach((r, i) => { if (match(r)) rows()[i] = Object.assign({}, r, st.payload); }); return { data: null, error: null }; }
          if (st.op === 'delete') { DB[table] = rows().filter(r => !match(r)); if (table === 'nops_seed_orders') { const ids = new Set(DB.nops_seed_orders.map(o => o.id)); DB.nops_seed_deliveries = DB.nops_seed_deliveries.filter(d => ids.has(d.order_id)); } return { data: null, error: null }; }
          const r = rows().filter(match).sort((a, b) => (a.id || 0) - (b.id || 0));
          if (st.single) return { data: r[0] || null, error: null };
          return { data: r.slice(st.from, Math.min(st.to, st.from + 999) + 1), error: null };
        };
        const self = {
          select() { if (st.op !== 'select') st.back = true; return self; },
          insert(p) { st.op = 'insert'; st.payload = p; return self; },
          upsert(p, o) { st.op = 'upsert'; st.payload = p; st.conflict = o && o.onConflict; return self; },
          update(p) { st.op = 'update'; st.payload = p; return self; },
          delete() { st.op = 'delete'; return self; },
          eq(k, v) { st.f.push([k, v]); return self; }, in(k, v) { st.f.push([k, v, 'in']); return self; },
          order() { return self; }, limit() { return self; }, neq() { return self; }, is() { return self; }, not() { return self; }, or() { return self; },
          range(a, b) { st.from = a; st.to = b; return self; },
          maybeSingle() { st.single = true; return Promise.resolve(run()); }, single() { st.single = true; return Promise.resolve(run()); },
          then(a, b) { return Promise.resolve(run()).then(a, b); },
        };
        return self;
      }
      window.supabase = { createClient: () => ({
        from: q, rpc: () => Promise.resolve({ data: [], error: null }),
        auth: {
          getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'e@x.com' } } }, error: null }),
          getUser: async () => ({ data: { user: { id: 'u1', email: 'e@x.com' } }, error: null }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
          signOut: async () => ({ error: null }),
        },
        channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: () => {},
      }) };
    }, { db, perms });
    await page.goto(`http://localhost:${port}/${PAGE}`, { waitUntil: 'load' }).catch(() => {});
    await page.waitForTimeout(1500);
    return { page, errors };
  }
  try {
    const { page, errors } = await open({ modules: { nursery_ops: 'admin' } }, DB);
    const shown = sel => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.classList.contains('hidden'); }, sel).catch(() => false);
    ok(await shown('#main'), 'the page opens');
    ok(errors.length === 0, 'no script errors', errors);
    const tabs = await page.$$eval('.seg button[data-tab]', b => b.map(x => x.textContent.trim())).catch(() => []);
    ok(tabs.join('|') === 'Seed Order Planning|Seed Delivery Schedule|Calculators', 'three parts: Seed Order Planning, Seed Delivery Schedule, Calculators', tabs);
    ok(await shown('#view-plan') && !(await shown('#view-delivery')), 'it opens on Seed Order Planning');
    ok((await page.$$eval('#plan-body tr', t => t.length).catch(() => 0)) === 12, 'twelve month rows');
    const st = await page.textContent('#target-state').catch(() => '');
    ok(/Suggestion =/.test(st), 'the Life of Plot transplant targets were read', st);
    const tgt = await page.evaluate(() => Object.keys(target).length ? target : null).catch(() => null);
    ok(!!tgt, 'a transplant target came back from Life of Plot for B1', tgt);
    const sugOk = await page.evaluate(() => SP.monthRows(YEAR - 1, target, [], [], [], [], settings).concat(SP.monthRows(YEAR, target, [], [], [], [], settings), SP.monthRows(YEAR + 1, target, [], [], [], [], settings))
      .filter(r => r.seedlings > 0).every(r => r.suggested === SP.seedsFor(r.seedlings, settings))).catch(() => false);
    ok(sugOk, 'every suggestion is that target turned into seeds');

    // A planned figure keyed by hand, and taken back off.
    await page.fill('[data-plan="' + (await page.evaluate(() => YEAR)) + '-03"]', '4,500').catch(() => {});
    await page.dispatchEvent('[data-plan$="-03"]', 'change').catch(() => {});
    await page.waitForTimeout(250);
    let pm = await page.evaluate(() => window.__DB.nops_seed_plan_months);
    ok(pm.length === 1 && pm[0].qty === 4500 && pm[0].updated_by === 'Esther', 'a planned figure is stored, with who keyed it', pm);
    ok(await page.evaluate(() => document.querySelector('[data-plan$="-03"]').classList.contains('keyed')), 'and the box shows it is keyed by hand');
    await page.fill('[data-plan$="-03"]', '').catch(() => {});
    await page.dispatchEvent('[data-plan$="-03"]', 'change').catch(() => {});
    await page.waitForTimeout(250);
    pm = await page.evaluate(() => window.__DB.nops_seed_plan_months);
    ok(pm.length === 0, 'emptying it puts the month back on the suggestion', pm);

    const SHOT = process.env.SHOT;
    if (SHOT) await page.screenshot({ path: path.join(SHOT, 'seed_plan.png'), fullPage: true });
    // An order with two deliveries.
    await page.click('.seg button[data-tab="delivery"]').catch(() => {});
    ok(await shown('#view-delivery') && !(await shown('#year-step')), 'Seed Delivery Schedule opens; the year stepper is only for planning');
    await page.click('#add-order-btn').catch(() => {});
    await page.fill('#o-po', 'PO-31').catch(() => {});
    await page.fill('#o-date', '2026-10-20').catch(() => {});
    await page.fill('#o-supplier', 'Applied Agricultural Resources Sdn Bhd').catch(() => {});
    await page.fill('#o-breed', 'AA Hybrida').catch(() => {});
    await page.fill('#o-dls .dl-row:nth-child(1) .dl-date', '2026-11-15').catch(() => {});
    await page.fill('#o-dls .dl-row:nth-child(1) .dl-qty', '10000').catch(() => {});
    await page.click('#o-add-dl').catch(() => {});
    await page.fill('#o-dls .dl-row:nth-child(2) .dl-date', '2026-12-10').catch(() => {});
    await page.fill('#o-dls .dl-row:nth-child(2) .dl-qty', '20000').catch(() => {});
    ok((await page.textContent('#o-total').catch(() => '')) === '30,000', 'the order total adds its deliveries', await page.textContent('#o-total').catch(() => ''));
    await page.click('#o-save').catch(() => {});
    await page.waitForTimeout(400);
    const db1 = await page.evaluate(() => window.__DB);
    ok(db1.nops_seed_orders.length === 1 && db1.nops_seed_orders[0].po_no === 'PO-31' && db1.nops_seed_orders[0].created_by === 'Esther', 'one order stored, with its PO and who keyed it', db1.nops_seed_orders);
    ok(db1.nops_seed_deliveries.length === 2 && db1.nops_seed_deliveries.every(d => d.order_id === db1.nops_seed_orders[0].id), 'its two deliveries stored against it', db1.nops_seed_deliveries);
    const card = await page.textContent('#order-list').catch(() => '');
    ok(/Batch 281/.test(card) && /Batch 283/.test(card) && /Batch 284/.test(card), 'what arrived is matched by itself off Seeds In: 281, 283 and 284', card);
    ok(/29,000 \/ 30,000 received/.test(card), 'the order reads 29,000 of 30,000 received', card.match(/[\d,]+ \/ [\d,]+ received/));
    const cal = await page.textContent('#cal').catch(() => '');
    ok(/Dec 2026/.test(cal) && /20,000/.test(cal), 'the coming-deliveries strip shows the December delivery', cal.slice(0, 200));
    const loose = await page.textContent('#loose-list').catch(() => '');
    ok(/282/.test(loose) && !/>281</.test(loose), 'Tunas 282, on no order, is listed as received on no order', loose.slice(0, 200));

    if (SHOT) { await page.click('[data-edit]').catch(() => {}); await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOT, 'seed_order_modal.png') }); await page.click('#order-modal [data-close]').catch(() => {}); await page.screenshot({ path: path.join(SHOT, 'seed_delivery.png'), fullPage: true }); }
    // Not this delivery: set aside, then undone.
    await page.click('[data-unlink="284"]').catch(() => {});
    await page.waitForTimeout(300);
    let lk = await page.evaluate(() => window.__DB.nops_seed_delivery_links);
    ok(lk.length === 1 && lk[0].batch_name === '284' && lk[0].delivery_id === null, 'pressing × on 284 sets it aside as on no order', lk);
    ok(/284/.test(await page.textContent('#loose-list').catch(() => '')), '284 moves to Received, on no order');
    await page.click('[data-unaside="284"]').catch(() => {});
    await page.waitForTimeout(300);
    lk = await page.evaluate(() => window.__DB.nops_seed_delivery_links);
    ok(lk.length === 0 && /Batch 284/.test(await page.textContent('#order-list').catch(() => '')), 'Undo matches it automatically again', lk);

    // Cancel keeps the record.
    await page.click('[data-cancel]').catch(() => {});
    await page.waitForTimeout(300);
    const o = await page.evaluate(() => window.__DB.nops_seed_orders[0]);
    ok(o && o.cancelled_at && o.cancelled_by === 'Esther', 'Cancel order is a record, never a deletion', o);
    errors.length = 0;

    // A plain user sees the planning settings and cannot save them.
    const p2 = await open({ modules: { nursery_ops: 'normal' } }, Object.assign({}, DB, { nops_seed_orders: undefined, nops_seed_deliveries: undefined, nops_seed_delivery_links: undefined, nops_seed_plan_months: undefined }));
    await p2.page.evaluate(() => { delete window.__DB.nops_seed_orders; });
    await p2.page.click('#set-open').catch(() => {});
    ok(await p2.page.evaluate(() => document.getElementById('set-save').disabled), 'a plain user sees the settings and cannot save them');
    await p2.page.close();
    await page.close();
  } catch (e) {
    ok(false, 'the browser half ran to the end', e.message);
  }
  await browser.close();
  server.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
