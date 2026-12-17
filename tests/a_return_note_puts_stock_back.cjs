/* Return Note (Seedling Sales Control, Customer Order Monitoring).

   The office: a Return Note tab with a +, so returned seedlings come back
   into stock, and later go out again as Proceed Culling or to a reserved
   (-R) plot. One DO, one Return Note. Sales and the DO are not touched.
   On the batch report, a culled return shows under 3rd Culling and a moved
   one under Transfer.

   Drives the REAL page with a stubbed database that APPLIES its writes, so
   the list redraws from what was written. Also drives the shared rule file
   directly, and the Summary Report's column list.
   Run: node tests/a_return_note_puts_stock_back.cjs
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
const safe = (f, d) => { try { return f(); } catch (e) { return d === undefined ? 'threw: ' + e.message : d; } };

console.log('\n1. The rule file');
const src = safe(() => fs.readFileSync(path.join(ROOT, 'shared/shared_return_notes.js'), 'utf8'), '');
yes('shared/shared_return_notes.js exists', src);
const R = safe(() => { const g = {}; new Function('globalThis', 'window', src)(g, g); return g.MJMReturnNotes; }, null);
check('the number is RN- plus the DO number', safe(() => R.rnNumber(' do-2fd8c502 '), null), 'RN-DO-2FD8C502');
check('the holding area is per nursery', safe(() => R.holdPlace('UNN 1'), null), 'RETURN-UNN1');
check('and reads back to its nursery', safe(() => R.holdNursery('RETURN-UNN1'), null), 'UNN1');
const L = (t, plot, q, remark) => ({ transaction_type: t, plot_name: plot, batch_name: '271', quantity_change: q, remark });
const st = safe(() => R.statusOf('RN-DO-X01', [
  L('Return_In', 'RETURN-BNN', 100, 'Return. RN: RN-DO-X01. DO: DO-X01. Taken from: B3. Date: 2026-12-01.'),
  L('Return_Culled', 'RETURN-BNN', 30, 'Return culled. RN: RN-DO-X01. Date: 2026-12-02.'),
  L('Return_Transfer', 'B3-R', 50, 'Return transfer. RN: RN-DO-X01. From: [RETURN-BNN|return] To: [B3-R] Qty: 50. Date: 2026-12-03.'),
  L('Return_In', 'RETURN-BNN', 999, 'Return. RN: RN-DO-OTHER. Date: 2026-12-01.'),
]), []);
check('returned / culled / moved / left, off the ledger, this note only',
  safe(() => [st[0].returned, st[0].culled, st[0].movedQty, st[0].left, st[0].moved[0].to], null), [100, 30, 50, 20, 'B3-R']);
check('stage: partly decided', safe(() => R.stageOf(st), null), 'part');

console.log('\n1b. A note counts only once APPROVED');
{
  const rows = [
    L('Transplanted', 'B1', 100, ''),
    L('Return_In', 'B1', 10, 'Return. RN: RN-DO-A. DO: DO-A. Taken from: B1. Date: 2026-12-14.'),
    L('Return_Culled', 'B1', 6, 'Return culled. RN: RN-DO-A. Date: 2026-12-14. [APPROVED by X on 2026-12-14]'),
    L('Return_Transfer', 'B1-R', 4, 'Return transfer. RN: RN-DO-A. From: [B1|return] To: [B1-R] Qty: 4. Date: 2026-12-14.'),
    L('Return_In', 'B1', 5, 'Return. RN: RN-DO-B. DO: DO-B. Taken from: B1. Date: 2026-12-14.'),
    L('Return_In', 'B1', 7, 'Return. RN: RN-DO-C. DO: DO-C. Taken from: B1. Date: 2026-12-14.'),
    L('Return_Culled', 'B1', 7, 'Return culled. RN: RN-DO-C. Date: 2026-12-14. [APPROVED by X on 2026-12-14]'),
  ];
  check('approved: every review row stamped (C), not A (one row unstamped), not B (never reviewed)',
    safe(() => [...R.approvedRns(rows)], null), ['RN-DO-C']);
  check('onlyApproved keeps other rows and the approved note only',
    safe(() => R.onlyApproved(rows).map(r => r.transaction_type + ':' + r.quantity_change), null),
    ['Transplanted:100', 'Return_In:7', 'Return_Culled:7']);
}
const _bd = fs.readFileSync(path.join(ROOT, 'operation/operation_batch_detail.html'), 'utf8');
const _rp = fs.readFileSync(path.join(ROOT, 'operation/operation_reports.html'), 'utf8');
check('the batch report asks onlyApproved at all three return reads', (_bd.match(/MJMReturnNotes\.onlyApproved\(/g) || []).length, 3);
// One reader now: the Life of Plot report that was the second came off
// Operation Reports at the office request.
check('the report asks it of its ledger', (_rp.match(/logsRes\.data = _rnOnlyApproved\(logsRes\.data\)/g) || []).length, 1);
yes('the maintenance link drops an unapproved return transfer',
  /t === 'Return_Transfer' && !APPROVED\.test/.test(fs.readFileSync(path.join(ROOT, 'shared/shared_plot_movement.js'), 'utf8')));
yes('Stock & Sales drops an unapproved return transfer, both reads',
  (fs.readFileSync(path.join(ROOT, 'operation/operation_stock_sales.js'), 'utf8').match(/filter\(_retApproved\)/g) || []).length === 2);
const sql3 = fs.readFileSync(path.join(ROOT, 'shared/RUN_ME_return_counts_once_approved.sql'), 'utf8');
check('the view gates the three return branches on approved, and pastes',
  [(sql3.match(/rn IN \(SELECT rn FROM approved\)/g) || []).length, /\\/.test(sql3),
   sql3.split('\n').filter(l => l.trim().startsWith('--') && /['’;]/.test(l)).length, sql3.trim().endsWith(';')], [4, false, 0, true]);

console.log('\n2. The reports and the stock readers know the three types');
const reports = fs.readFileSync(path.join(ROOT, 'operation/operation_reports.html'), 'utf8');
yes('the Summary Report has no Returned column: the return takes back the sale', !/key:\s*'retIn'/.test(reports));
yes('a return is matched to its plot and batch and comes off Sold', /col: 'sold', qty: -r\.qty/.test(reports));
yes('the batch report takes returns off sales and off what is left to cull',
  /salesMap\[k\] = \(salesMap\[k\] \|\| 0\) - q/.test(fs.readFileSync(path.join(ROOT, 'operation/operation_batch_detail.html'), 'utf8'))
  && /- \(moved \|\| 0\) - retOut \+ lost/.test(fs.readFileSync(path.join(ROOT, 'operation/operation_batch_detail.html'), 'utf8')));
const sql2 = fs.readFileSync(path.join(ROOT, 'shared/RUN_ME_return_on_the_original_plot.sql'), 'utf8');
check('the DO SQL carries no backslash and no apostrophe or semicolon in a comment',
  [/\\/.test(sql2), sql2.split('\n').filter(l => l.trim().startsWith('--') && /['’;]/.test(l)).length], [false, 0]);
yes('a culled return lands in the 3rd Culled column', /t === 'Return_Culled'[\s\S]{0,200}'cull3'/.test(reports));
yes('a moved return is a transfer in and out', /t === 'Cull3_Transfer' \|\| t === 'Return_Transfer'/.test(reports));
const ss = fs.readFileSync(path.join(ROOT, 'operation/operation_stock_sales.js'), 'utf8');
yes('the Plot-R tab reads Return_Transfer', /\['Cull3_Transfer', 'Return_Transfer'\]/.test(ss));
const pm = fs.readFileSync(path.join(ROOT, 'shared/shared_plot_movement.js'), 'utf8');
yes('the maintenance link counts a return moved onto a -R plot', /'Return_Transfer'/.test(pm));
const bd = fs.readFileSync(path.join(ROOT, 'operation/operation_batch_detail.html'), 'utf8');
yes('the batch report draws culled returns under 3rd Culling', /id="t6-returns-culled"/.test(bd) &&
  bd.indexOf('id="t6-returns-culled"') > bd.indexOf('id="t6-subpanel-main"') && bd.indexOf('id="t6-returns-culled"') < bd.indexOf('id="t6-subpanel-transferdata"'));
yes('and moved returns under Transfer Data', bd.indexOf('id="t6-returns-moved"') > bd.indexOf('id="t6-subpanel-transferdata"') &&
  bd.indexOf('id="t6-returns-moved"') < bd.indexOf('id="t6-subpanel-transferplot"'));
yes('Tab 6 still replaces only Cull3_Transfer, so a return is never wiped by its save',
  /safeReplaceLogs\(batchId, \['Cull3_Transfer'\]/.test(bd));
const sql = fs.readFileSync(path.join(ROOT, 'shared/RUN_ME_return_notes.sql'), 'utf8');
yes('the view counts the three types', /'Return_In'[\s\S]*'Return_Culled'[\s\S]*'Return_Transfer'/.test(sql));
yes('one note per DO, by a unique index', /UNIQUE INDEX IF NOT EXISTS shared_return_notes_one_per_do/.test(sql));
const code = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n');
check('the SQL carries no regular expression and no backslash', [/~/.test(code), /\\/.test(sql)], [false, false]);
check('no apostrophe or semicolon in a comment', sql.split('\n').filter(l => l.trim().startsWith('--') && /['’;]/.test(l)), []);

const DOS = [
  { id: 1, do_number: 'DO-2FD8C502', al_number: '2FD8C5', delivery_date: '2026-11-20', status: 'Issued', remark: 'Testing 123', total_qty: 300,
    plot_1: 'B3', qty_1: 200, batch_1: '271', plot_2: 'U4', qty_2: 100, batch_2: '259 (U3)' },
  { id: 2, do_number: 'DO-CANCEL01', al_number: 'X', status: 'Cancelled', remark: '', total_qty: 10, plot_1: 'B3', qty_1: 10, batch_1: '271' },
];
const PLOTS = [{ plot_name: 'B3', nursery_name: 'BNN' }, { plot_name: 'B3-R', nursery_name: 'BNN' }, { plot_name: 'B9-R', nursery_name: 'BNN' },
  { plot_name: 'U4', nursery_name: 'UNN 1' }, { plot_name: 'U4-R', nursery_name: 'UNN 1' }];

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());

  await page.addInitScript(({ DOS, PLOTS }) => {
    let nextId = 500;
    const data = { shared_do_records: DOS, shared_plots: PLOTS, shared_inventory_logs: [], shared_return_notes: [],
      shared_al_orders: [{ al_number: '2FD8C5', customer_name: 'TESTING 123 SDN BHD' }] };
    window.__db = data;
    function q(table) {
      let op = null, row = null; const f = [];
      const rows = () => (data[table] || []).filter(r => f.every(fn => fn(r)));
      const res = () => {
        if (op === 'insert') {
          const list = Array.isArray(row) ? row : [row];
          if (table === 'shared_return_notes' && list.some(n => data[table].some(x => x.do_number.toUpperCase() === n.do_number.toUpperCase())))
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

  await page.goto('http://localhost:8777/operation/operation_stock_sales.html', { waitUntil: 'load' });
  await page.waitForTimeout(500);

  console.log('\n3. Seedling Sales Control SHOWS the records and writes nothing');
  yes('Customer Order Management has a Return Note tab', await page.locator('#cust-main-tabs [data-main-tab="return"]').count());
  const opened = await page.evaluate(() => { try { selectCustMainTab('return'); return true; } catch (e) { return e.message; } });
  check('pressing it opens the Return Note view', opened, true);
  await page.waitForSelector('#rn-table', { timeout: 5000 }).catch(() => {});
  yes('the view is shown and Booking is hidden', await page.evaluate(() =>
    !document.getElementById('cust-view-return').classList.contains('hidden') &&
    document.getElementById('cust-view-booking').classList.contains('hidden')));
  check('it has NO + New Return Note button', await page.locator('#rn-new-btn').count(), 0);
  yes('it points to Customer Order Monitoring instead', (await page.getAttribute('#rn-edit-link', 'href').catch(() => '')) === 'operation_return_note.html');
  await page.evaluate(() => MJMReturnTab.openNew()).catch(() => {});
  check('and the writer refuses in code, not only by a missing button', await page.locator('#rn-new-modal').count(), 0);

  console.log('\n3b. Customer Order Monitoring has Return Note after AL, and writes');
  for (const f of ['operation_booking.html', 'operation_delivery.html', 'operation_ba.html']) {
    const h = fs.readFileSync(path.join(ROOT, 'operation', f), 'utf8');
    const al = h.indexOf('Approval Letter (AL)</button>'), rn = h.indexOf('id="tab-rn"');
    yes(f + ' has a Return Note tab after AL', al > 0 && rn > al && /operation_return_note\.html/.test(h));
  }
  await page.goto('http://localhost:8777/operation/operation_return_note.html', { waitUntil: 'load' });
  await page.waitForSelector('#rn-new-btn', { timeout: 5000 }).catch(() => {});
  yes('the Return Note tab is the lit one', await page.locator('#tab-rn.active-rn').count());
  yes('it has a + New Return Note button', await page.locator('#rn-new-btn').count());

  console.log('\n4. A cancelled DO cannot be returned against');
  await page.click('#rn-new-btn').catch(() => {});
  await page.fill('#rn-do', 'do-cancel01').catch(() => {});
  await page.evaluate(() => MJMReturnTab.findDo()).catch(() => {});
  await page.waitForTimeout(200);
  yes('it says the DO is cancelled', /cancelled/i.test(await page.textContent('#rn-do-out').catch(() => '')));

  console.log('\n5. A Return Note puts the seedlings back onto the plot they were sold from');
  await page.fill('#rn-do', 'do-2fd8c502').catch(() => {});
  await page.evaluate(() => MJMReturnTab.findDo()).catch(() => {});
  await page.waitForSelector('#rn-q-0', { timeout: 3000 }).catch(() => {});
  yes('it names the number it will get', /RN-DO-2FD8C502/.test(await page.textContent('#rn-do-out').catch(() => '')));
  await page.fill('#rn-q-0', '250').catch(() => {});
  await page.fill('#rn-reason', 'Too small').catch(() => {});
  await page.evaluate(() => MJMReturnTab.saveNew()).catch(() => {});
  yes('more than went out on the line is refused', /0 to 200/.test(await page.textContent('#rn-save-err').catch(() => '')));
  await page.fill('#rn-q-0', '100').catch(() => {});
  await page.fill('#rn-q-1', '40').catch(() => {});
  await page.evaluate(() => MJMReturnTab.saveNew()).catch(() => {});
  await page.waitForTimeout(300);
  const db1 = await page.evaluate(() => JSON.parse(JSON.stringify(window.__db)));
  check('one note, numbered off the DO', db1.shared_return_notes.map(n => [n.rn_number, n.total_qty, n.customer_name]), [['RN-DO-2FD8C502', 140, 'TESTING 123 SDN BHD']]);
  check('two Return_In rows, back onto each DO line plot, batch as on the DO',
    db1.shared_inventory_logs.map(l => [l.transaction_type, l.plot_name, l.batch_name, l.quantity_change]),
    [['Return_In', 'B3', '271', 100], ['Return_In', 'U4', '259 (U3)', 40]]);
  check('the DO is not touched', db1.shared_do_records.length === 2 && db1.shared_do_records[0].total_qty, 300);
  const row1 = await page.textContent('#rn-table tbody').catch(() => '');
  yes('the list shows it waiting review', /RN-DO-2FD8C502/.test(row1) && /Waiting review/.test(row1));
  check('a note not yet reviewed offers Review and Delete, as icons', await page.evaluate(() =>
    [...document.querySelectorAll('#rn-table tbody tr[data-rn="RN-DO-2FD8C502"] button')].map(b => [b.title, !!b.querySelector('svg')])).catch(() => []),
    [['Review', true], ['Delete', true]]);

  console.log('\n6. One DO, one Return Note');
  await page.click('#rn-new-btn').catch(() => {});
  await page.fill('#rn-do', 'DO-2FD8C502').catch(() => {});
  await page.evaluate(() => MJMReturnTab.findDo()).catch(() => {});
  await page.waitForTimeout(200);
  yes('a second one on the same DO is refused', /already has Return Note RN-DO-2FD8C502/.test(await page.textContent('#rn-do-out').catch(() => '')));
  await page.evaluate(() => MJMReturnTab.close('rn-new-modal'));

  console.log('\n7. Decide: cull part, move part to a reserved plot');
  await page.evaluate(() => MJMReturnTab.openDecide('RN-DO-2FD8C502')).catch(() => {});
  await page.waitForSelector('#rn-c-0', { timeout: 3000 }).catch(() => {});
  check('the reserved plots offered are that nursery -R plots, the parent first',
    await page.$$eval('#rn-p-0 option', os => os.map(o => o.value)).catch(() => []), ['B3-R', 'B9-R']);
  yes('the headings read Culling and Plot Reserved', await page.evaluate(() => {
    const t = [...document.querySelectorAll('#rn-decide-modal th')].map(h => h.textContent.trim());
    return t.includes('Culling') && t.includes('Plot Reserved') && !t.some(x => /Proceed|To Plot/.test(x));
  }).catch(() => false));
  yes('with no Plot Reserved keyed there is no reserved plot column',
    await page.evaluate(() => { const h = document.querySelector('#rn-d-table th.rn-pcol'); return !!h && h.hidden; }).catch(() => false));
  await page.fill('#rn-c-0', '60').catch(() => {});
  yes('a Culling quantity alone still asks no plot',
    await page.evaluate(() => document.querySelector('#rn-d-table th.rn-pcol').hidden).catch(() => false));
  await page.fill('#rn-t-0', '50').catch(() => {});
  yes('a Plot Reserved quantity shows that line plot pick and not the other',
    await page.evaluate(() => !document.querySelector('#rn-d-table th.rn-pcol').hidden
      && getComputedStyle(document.getElementById('rn-pc-0')).visibility === 'visible'
      && getComputedStyle(document.getElementById('rn-pc-1')).visibility === 'hidden').catch(() => false));
  await page.evaluate(() => MJMReturnTab.saveDecide()).catch(() => {});
  yes('more than is in the RETURN area is refused', /more than the 100/.test(await page.textContent('#rn-d-err').catch(() => '')));
  await page.fill('#rn-t-0', '40').catch(() => {});
  await page.fill('#rn-t-1', '40').catch(() => {});
  await page.evaluate(() => MJMReturnTab.saveDecide()).catch(() => {});
  await page.waitForTimeout(300);
  const db2 = await page.evaluate(() => JSON.parse(JSON.stringify(window.__db)));
  check('a Return_Culled and two Return_Transfer rows were written',
    db2.shared_inventory_logs.filter(l => l.transaction_type !== 'Return_In').map(l => [l.transaction_type, l.plot_name, l.batch_name, l.quantity_change]),
    [['Return_Culled', 'B3', '271', 60], ['Return_Transfer', 'B3-R', '271', 40], ['Return_Transfer', 'U4-R', '259 (U3)', 40]]);
  yes('a transfer names the plot it left, in the shape every transfer reader parses',
    db2.shared_inventory_logs.some(l => /From: \[B3\|return\] To: \[B3-R\]/.test(l.remark)));
  const row2 = await page.textContent('#rn-table tbody').catch(() => '');
  yes('a note with nothing left leaves the waiting list', !/RN-DO-2FD8C502/.test(row2));
  const out2 = await page.textContent('#rn-out-table tbody').catch(() => '');
  yes('and its moves are on the Plot Reserved / Culling list', /Culling/.test(out2) && /To B3-R/.test(out2) && /To U4-R/.test(out2));
  check('one row per move', await page.locator('#rn-out-table tbody tr').count(), 3);
  check('and no Review or Delete is offered once reviewed', await page.locator('#rn-table button').count(), 0);

  console.log('\n7b. Approve locks a row, an admin may unlock and edit, a normal user nothing');
  const outId = (t, plot) => page.evaluate(([t, plot]) => (window.__db.shared_inventory_logs.find(l => l.transaction_type === t && l.plot_name === plot) || {}).id, [t, plot]);
  const cullId = await outId('Return_Culled', 'B3');
  const btns = () => page.evaluate(() => [...document.querySelectorAll('#rn-out-table tbody tr')].map(tr =>
    [...tr.querySelectorAll('button')].map(b => b.title).join('|'))).catch(() => []);
  check('one Approve for the review, on its first row; Edit and Delete on every row, as icons', await btns(),
    ['Approve|Edit|Delete', 'Edit|Delete', 'Edit|Delete']);
  await page.evaluate(id => MJMReturnTab.approveOut(id), cullId).catch(() => {});
  await page.waitForTimeout(200);
  const rems = await page.evaluate(() => window.__db.shared_inventory_logs.filter(l => l.transaction_type !== 'Return_In').map(l => l.remark));
  yes('one Approve approves every row of the review', rems.length === 3 && rems.every(r => /\[APPROVED by .+ on \d{4}-\d{2}-\d{2}\]$/.test(r)));
  yes('approved rows read Approved', await page.textContent('#rn-out-table tbody').then(t => (t.match(/Approved/g) || []).length >= 3).catch(() => false));
  check('and the review offers only one Unlock', await btns(), ['Unlock', '', '']);
  await page.evaluate(id => MJMReturnTab.editOut(id), cullId).catch(() => {});
  check('an approved row cannot be edited', await page.locator('#rn-edit-modal').count(), 0);
  await page.evaluate(id => MJMReturnTab.unlockOut(id), cullId).catch(() => {});
  await page.waitForTimeout(200);
  yes('Unlock takes the approval off every row of the review', await page.evaluate(() =>
    window.__db.shared_inventory_logs.filter(l => l.transaction_type !== 'Return_In').every(l => !/APPROVED/.test(l.remark))));
  await page.evaluate(id => MJMReturnTab.editOut(id), cullId).catch(() => {});
  await page.waitForSelector('#rn-e-qty', { timeout: 3000 }).catch(() => {});
  await page.fill('#rn-e-qty', '70').catch(() => {});
  await page.evaluate(() => MJMReturnTab.saveEdit()).catch(() => {});
  yes('Edit refuses more than the row can hold', /more than the 60/.test(await page.textContent('#rn-e-err').catch(() => '')));
  await page.selectOption('#rn-e-kind', 'move').catch(() => {});
  await page.evaluate(() => MJMReturnTab.editKind()).catch(() => {});
  await page.fill('#rn-e-qty', '50').catch(() => {});
  await page.evaluate(() => MJMReturnTab.saveEdit()).catch(() => {});
  await page.waitForTimeout(300);
  const ed = await page.evaluate(id => window.__db.shared_inventory_logs.find(l => l.id === id), cullId);
  check('Edit turns the culling into a move of 50 to the reserved plot',
    [ed.transaction_type, ed.plot_name, ed.quantity_change, /From: \[B3\|return\] To: \[B3-R\]/.test(ed.remark)], ['Return_Transfer', 'B3-R', 50, true]);
  yes('the buttons are vector icons with a tooltip', await page.evaluate(id =>
    [...document.querySelectorAll(`#rn-out-table tr[data-out="${id}"] button`)].every(b => b.querySelector('svg') && b.title), cullId).catch(() => false));
  const movId = await outId('Return_Transfer', 'U4-R');
  await page.evaluate(id => MJMReturnTab.deleteOut(id), movId).catch(() => {});
  await page.waitForTimeout(300);
  yes('Delete removes the row and the seedlings wait review again',
    await page.evaluate(id => !window.__db.shared_inventory_logs.some(l => l.id === id), movId) &&
    /RN-DO-2FD8C502/.test(await page.textContent('#rn-table tbody').catch(() => '')));
  check('a note already reviewed offers no Review or Delete, even with some waiting', await page.locator('#rn-table button').count(), 0);
  await page.evaluate(() => { window.__notAdmin = true; return MJMReturnTab.reload(); }).catch(() => {});
  await page.waitForTimeout(200);
  check('a normal user sees no button on a reviewed row', await page.locator('#rn-out-table button').count(), 0);
  await page.evaluate(id => MJMReturnTab.approveOut(id), cullId).catch(() => {});
  await page.waitForTimeout(200);
  yes('and the writer refuses in code', !/APPROVED/.test(await page.evaluate(id => window.__db.shared_inventory_logs.find(l => l.id === id).remark, cullId)));
  await page.evaluate(() => { window.__notAdmin = false; });

  console.log('\n8. Seedling Sales Control draws no write button on a row');
  await page.goto('http://localhost:8777/operation/operation_stock_sales.html', { waitUntil: 'load' });
  await page.waitForTimeout(400);
  await page.evaluate(() => { selectCustMainTab('return'); }).catch(() => {});
  await page.waitForSelector('#rn-table', { timeout: 5000 }).catch(() => {});
  check('with no Decide and no Delete on it', await page.locator('#rn-table .rn-btn').count(), 0);

  console.log('\n9. No page errors');
  check('page errors', errors, []);
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
