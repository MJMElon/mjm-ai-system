/* Goods Delivery Acknowledgment (GDA), Customer Order Monitoring tab 5.

   The office: find the original DO by its number, tick the plots (each
   links its batch), key the quantity, keep the remark, Print a copy. One DO
   one GDA, GDA- plus the DO number. It is a record only: no stock moves.
   The FC Portal signs it (FC-Portal tests/a_gda_is_signed_after_the_scan.cjs).

   Drives the REAL page with a stubbed database that APPLIES its writes.
   Run: node tests/a_gda_records_a_shortage.cjs
   with `python3 -m http.server 8777` serving the repository root.        */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
const yes = (n, v) => check(n, !!v, true);

console.log('\n1. The tab is on every page of Customer Order Monitoring, after Return Note');
for (const f of ['operation_delivery.html', 'operation_ba.html', 'operation_booking.html', 'operation_return_note.html']) {
  const h = fs.readFileSync(path.join(ROOT, 'operation', f), 'utf8');
  const rn = h.indexOf('id="tab-rn"'), gda = h.indexOf('id="tab-gda"');
  yes(f + ' has the GDA tab after Return Note', rn > 0 && gda > rn && /operation_gda\.html/.test(h));
}

console.log('\n2. The SQL pastes, and keeps only what nothing else holds');
const sql = fs.readFileSync(path.join(ROOT, 'shared/RUN_ME_goods_delivery_acknowledgment.sql'), 'utf8');
yes('one GDA per DO, by a unique index', /UNIQUE INDEX IF NOT EXISTS shared_gda_one_per_do/.test(sql));
yes('it is closed with _mjm_ops_staff', /USING \(\(SELECT public\._mjm_ops_staff\(\)\)\)/.test(sql));
yes('it copies no customer, plot, breed or batch', !/^\s+(customer_name|plot|breed|batch)\b/m.test(sql.split('CREATE UNIQUE INDEX')[0]));
yes('the booking figure adds the open GDA', /g\.status='open'/.test(sql));
check('no backslash, no apostrophe or semicolon in a comment, ends at a semicolon',
  [/\\/.test(sql), sql.split('\n').filter(l => l.trim().startsWith('--') && /['’;]/.test(l)).length, sql.trim().endsWith(';')], [false, 0, true]);

const DOS = [
  { id: 1, do_number: 'DO-47935901', al_number: '479359', delivery_date: '2026-12-16', status: 'Issued', remark: 'FOZDER ANAK MUPONG', total_qty: 100,
    plot_1: 'B3', breed_1: 'AAR', qty_1: 60, batch_1: '271', plot_2: 'U4', breed_2: 'UPB', qty_2: 40, batch_2: '259' },
];
const PLOTS = [];

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.addInitScript(({ DOS, PLOTS }) => {
    let nextId = 500;
    const data = { shared_do_records: DOS, shared_plots: PLOTS, shared_inventory_logs: [], shared_return_notes: [], shared_gda: [],
      shared_al_orders: [{ al_number: '479359', customer_name: 'FOZDER ANAK MUPONG', order_number: 'ORD-479359' }] };
    window.__db = data;
    function q(table) {
      let op = null, row = null; const f = [];
      const rows = () => (data[table] || []).filter(r => f.every(fn => fn(r)));
      const res = () => {
        if (op === 'insert') {
          const list = Array.isArray(row) ? row : [row];
          if ((table === 'shared_return_notes' || table === 'shared_gda') && list.some(n => data[table].some(x => x.do_number.toUpperCase() === n.do_number.toUpperCase())))
            return { data: null, error: { code: '23505', message: 'duplicate' } };
          list.forEach(r => data[table].push({ id: nextId++, created_at: new Date().toISOString(), ...r }));
          return { data: list, error: null };
        }
        if (op === 'update') { const hit = rows(); hit.forEach(r => Object.assign(r, row)); return { data: hit, error: null }; }
        if (op === 'delete') { const gone = rows(); data[table] = data[table].filter(r => !gone.includes(r)); return { data: gone, error: null }; }
        return { data: rows(), error: null };
      };
      const p = new Proxy({}, { get(_, k) {
        if (k === 'then') return (a, b) => Promise.resolve(res()).then(a, b);
        if (k === 'maybeSingle' || k === 'single') return () => Promise.resolve(res()).then(r => ({ ...r, data: (r.data || [])[0] || null }));
        if (k === 'insert') return (r) => { op = 'insert'; row = r; return p; };
        if (k === 'delete') return () => { op = 'delete'; return p; };
        if (k === 'update') return (r) => { op = 'update'; row = r; return p; };
        if (k === 'eq') return (c, v) => { f.push(r => String(r[c]) === String(v)); return p; };
        if (k === 'in') return (c, v) => { f.push(r => v.includes(r[c])); return p; };
        if (k === 'ilike') return (c, v) => { f.push(r => String(r[c] || '').toUpperCase() === String(v).toUpperCase()); return p; };
        return () => p;
      } });
      return p;
    }
    window.supabase = { createClient: () => ({
      from: q, rpc: () => Promise.resolve({ data: [], error: null }),
      auth: {
        getUser: async () => ({ data: { user: { id: 'u1', email: 'coco@mjmnursery.com' } }, error: null }),
        getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'coco@mjmnursery.com' } } }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      },
      storage: { from: () => ({ upload: async () => ({}), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: () => {},
    }) };
  }, { DOS, PLOTS });
  await page.route('**/shared_access.js', r => r.fulfill({ status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id: 'u1', email: 'coco@mjmnursery.com' });
      if (k === 'load') return async () => true;
      if (k === 'isAdminOf') return () => !window.__notAdmin;
      if (k === 'then') return undefined;
      return () => true; } });` }));
  await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ status: 200, body: '' }));
  await page.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ status: 200, body: '' }));
  await page.route('**://*.supabase.co/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));


  await page.goto('http://localhost:8777/operation/operation_gda.html', { waitUntil: 'load' });
  await page.waitForTimeout(400);

  console.log('\n3. A new GDA off the DO');
  await page.click('#g-new');
  await page.fill('#g-do', 'do-47935901');
  await page.click('#g-find');
  await page.waitForSelector('.g-tick');
  check('the DO lines are offered with their plots and batches', await page.$$eval('#g-m-body tbody tr', rs => rs.map(r => [...r.cells].slice(1, 4).map(c => c.textContent))), [['B3', 'AAR', '271'], ['U4', 'UPB', '259']]);
  yes('the customer is read off the AL', (await page.textContent('#g-m-body')).includes('FOZDER ANAK MUPONG'));
  check('the remark is the office sentence', await page.inputValue('#g-remark'), 'Shortage balance from DO No. DO-47935901 \u2014 Supplied. No additional stock deduction or billing.');
  await page.click('#g-save');
  yes('nothing ticked is refused', (await page.textContent('#g-m-err')).includes('Tick at least one'));
  await page.check('.g-tick[data-line="2"]');
  await page.fill('.g-qty[data-line="2"]', '10');
  check('the total follows', await page.textContent('#g-total'), '10');
  await page.click('#g-save');
  await page.waitForTimeout(300);
  const db = await page.evaluate(() => window.__db.shared_gda);
  check('one row, GDA- plus the DO number', db.map(g => [g.gda_number, g.do_number, g.al_number, g.total_qty]), [['GDA-DO-47935901', 'DO-47935901', '479359', 10]]);
  check('the row keeps only the DO line and the quantity', db[0].lines, [{ line: 2, qty: 10 }]);
  check('nothing else was written: no ledger row, no DO change', await page.evaluate(() => [window.__db.shared_inventory_logs.length, window.__db.shared_do_records[0].total_qty]), [0, 100]);
  check('the list shows it waiting for signature', await page.$$eval('#g-body tr', rs => rs.map(r => [r.cells[0].textContent, r.cells[3].textContent, r.cells[5].textContent, r.cells[6].textContent])),
    [['GDA-DO-47935901', 'FOZDER ANAK MUPONG', '10', 'Waiting signature']]);

  console.log('\n4. One DO, one GDA');
  await page.click('#g-new');
  await page.fill('#g-do', 'DO-47935901');
  await page.click('#g-find');
  await page.waitForTimeout(200);
  yes('a second GDA for the DO is refused', (await page.textContent('#g-m-err')).includes('already has GDA-DO-47935901'));
  await page.click('.g-modal .g-btn');

  console.log('\n5. The printed copy');
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.click('#g-body button:text("Print")')]);
  await pop.waitForLoadState();
  const txt = await pop.textContent('body');
  yes('it is headed Goods Delivery Acknowledgment', txt.includes('GOODS DELIVERY ACKNOWLEDGMENT'));
  yes('it names the original DO and the customer', txt.includes('DO-47935901') && txt.includes('FOZDER ANAK MUPONG'));
  yes('it carries the plot and batch of the line', txt.includes('U4') && txt.includes('259'));
  yes('it carries the remark', txt.includes('No additional stock deduction or billing.'));

  console.log('\n6. A signed GDA cannot be edited or deleted here');
  await page.evaluate(() => { window.__db.shared_gda[0].status = 'signed'; window.__db.shared_gda[0].signed_at = '2026-12-21T03:00:00Z'; });
  await page.evaluate(() => loadAll());
  await page.waitForTimeout(200);
  check('only Print is offered', await page.$$eval('#g-body button', bs => bs.map(b => b.textContent)), ['Print']);

  check('no page error', errors, []);
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
