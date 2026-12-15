/* An Exchange DO links back to the DO it replaces (Review DO Details).

   A Sales Web order issue case names the original DO and, once approved,
   the EX AL; every DO on the EX AL is an Exchange DO. The page asks
   do_exchange_links() (shared/RUN_ME_do_exchange_link.sql) and draws an
   Exchange section on the original (case number, EX DO number, quantity,
   each EX DO a link that opens it) and an Exchange For section on the EX DO.
   A DO with no case draws nothing.

   Run: node tests/an_exchange_do_links_to_its_original.cjs
   with `python3 -m http.server 8783` serving the repository root.        */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
function check(name, ok, got) { if (ok) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (got !== undefined ? '  -> ' + JSON.stringify(got) : '')); } }

const ROWS = [
  { id: 'd1', do_number: 'DO-2FD8C501', al_number: '2FD8C5', delivery_date: '2026-12-01', total_qty: 500, status: 'Verified', remark: 'CUSTOMER A', plot_1: 'B1', breed_1: 'X', batch_1: '252', qty_1: 500, created_at: '2026-12-01T00:00:00Z' },
  { id: 'd2', do_number: 'DO-EX-0001001', al_number: 'EX-00010', delivery_date: '2026-12-03', total_qty: 20, status: 'Verified', remark: 'CUSTOMER A', plot_1: 'B1', breed_1: 'X', batch_1: '252', qty_1: 20, created_at: '2026-12-03T00:00:00Z' },
  { id: 'd3', do_number: 'DO-99999901', al_number: '999999', delivery_date: '2026-12-03', total_qty: 5, status: 'Verified', remark: 'B', plot_1: 'B1', breed_1: 'X', batch_1: '252', qty_1: 5, created_at: '2026-12-03T00:00:00Z' },
];
const ANSWER = {
  'DO-2FD8C501': { exchanges: [{ case_ref: 'MSG-00010-DPB9', nelos_case_no: 'NL-0042', ex_al: 'EX-00010', issue_qty: 30, decision: 'approved',
    ex_dos: [{ do_number: 'DO-EX-0001001', total_qty: 20, delivery_date: '2026-12-03', cancelled: false }, { do_number: 'DO-EX-0001002', total_qty: 10, delivery_date: null, cancelled: true }] }] },
  'DO-EX-0001001': { exchanges: [], exchange_for: { original_do: 'DO-2FD8C501', case_ref: 'MSG-00010-DPB9', nelos_case_no: 'NL-0042', ex_al: 'EX-00010' } },
  'DO-99999901': { exchanges: [] },
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(({ rows, answer }) => {
    window.__rpc = [];
    const OK = ' [APPROVED by Joyce on 2026-12-14]';
    window.__TABLES = {
      shared_return_notes: [{ rn_number: 'RN-DO-2FD8C501', do_number: 'DO-2FD8C501', return_date: '2026-12-14', reason: 'Wrong size',
        lines: [{ batch: '252', plot: 'B1', qty: 10 }], total_qty: 10 }],
      shared_inventory_logs: [
        { transaction_type: 'Return_Culled', plot_name: 'B1', batch_name: '252', quantity_change: 6, remark: 'Return culled. RN: RN-DO-2FD8C501. Date: 2026-12-14.' + OK },
        { transaction_type: 'Return_Transfer', plot_name: 'B1-R', batch_name: '252', quantity_change: 4, remark: 'Return transfer. RN: RN-DO-2FD8C501. From: [B1|return] To: [B1-R] Qty: 4.' + OK }
      ]
    };
    const chain = (res) => { const s = { select(){return s;}, order(){return s;}, eq(){return s;}, ilike(){return s;}, in(){return s;}, maybeSingle(){return Promise.resolve({data:null,error:null});}, single(){return Promise.resolve({data:null,error:null});}, then(a,b){return Promise.resolve(res).then(a,b);} }; return s; };
    window.supabase = { createClient: () => ({
      from: (t) => {
        if (t === 'shared_do_records') { const q = { select(){return q;}, order(){ return Promise.resolve({ data: rows, error: null }); }, eq(){ return { maybeSingle: () => Promise.resolve({ data: null, error: null }) }; } }; return q; }
        if (window.__TABLES && window.__TABLES[t]) return chain({ data: window.__TABLES[t], error: null });
        return chain({ data: [], error: null });
      },
      rpc: (fn, args) => { window.__rpc.push([fn, args]); return Promise.resolve({ data: fn === 'do_exchange_links' ? (answer[args.p_do] || null) : null, error: null }); },
      storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'o@x.com' } } }, error: null }), getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe(){} } } }) },
      channel: () => ({ on(){return this;}, subscribe(){return this;} }), removeChannel: () => {},
    }) };
  }, { rows: ROWS, answer: ANSWER });
  await page.route('**/shared_access.js', r => r.fulfill({ status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t,k){ if(k==='user') return () => ({id:'u1',email:'o@x.com'}); if(k==='load') return async () => true; if(k==='then') return undefined; return () => true; } });` }));
  await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ status: 200, body: '' }));
  await page.goto('http://localhost:8783/operation/operation_delivery.html', { waitUntil: 'load' }).catch(() => {});
  await page.addStyleTag({ content: '.hidden{display:none!important;}' });
  await page.waitForFunction(() => typeof window.openManageDOModal === 'function', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(600);

  const box = () => page.evaluate(() => (document.getElementById('mng-do-exchange') || {}).textContent || '');

  console.log('\n1. The ORIGINAL DO shows its exchange');
  await page.evaluate(() => window.openManageDOModal('d1')); await page.waitForTimeout(300);
  let t = await box();
  check('the page asks do_exchange_links with the DO number', (await page.evaluate(() => window.__rpc)).some(c => c[0] === 'do_exchange_links' && c[1].p_do === 'DO-2FD8C501'));
  check('an Exchange heading', /Exchange/.test(t), t);
  check('the website case number', t.includes('MSG-00010-DPB9'), t);
  check('the NELOS case number', t.includes('NL-0042'), t);
  check('the EX AL', t.includes('EX-00010'), t);
  check('the Exchange DO number', t.includes('DO-EX-0001001'), t);
  check('the exchanged quantity counts the live DO only (20)', /Exchanged\s*20/.test(t), t);
  check('a cancelled EX DO is struck through', await page.evaluate(() => !!document.querySelector('#mng-do-exchange li.line-through')));

  console.log('\n1b. The original DO shows its Return Note on the LEFT and its exchange on the RIGHT');
  const rx = await page.evaluate(() => {
    const ret = document.getElementById('mng-do-return'), ex = document.getElementById('mng-do-exchanges');
    const r = ret && ret.getBoundingClientRect(), e = ex && ex.getBoundingClientRect();
    return { ret: ret ? ret.textContent.replace(/\s+/g, ' ') : '', left: !!(r && e && r.left < e.left && Math.abs(r.top - e.top) < 4) };
  });
  check('a Return card', /RN-DO-2FD8C501/.test(rx.ret), rx.ret);
  check('saying approved, culled 6, plot reserved B1-R 4 and returned 10',
    /Approved/.test(rx.ret) && /Culling\s*6/.test(rx.ret) && /Plot Reserved B1-R\s*4/.test(rx.ret) && /Returned\s*10/.test(rx.ret), rx.ret);
  check('return on the left, exchange on the right, side by side', rx.left);

  console.log('\n2. Clicking the EX DO opens it, and it points back');
  await page.evaluate(() => document.querySelector('#mng-do-exchange button[data-no="DO-EX-0001001"]').click()); await page.waitForTimeout(300);
  check('the window now shows the EX DO', (await page.inputValue('#mng-do-num')) === 'DO-EX-0001001');
  t = await box();
  check('an Exchange For section naming the original DO', /Exchange For/.test(t) && t.includes('DO-2FD8C501'), t);
  check('and the case number', t.includes('MSG-00010-DPB9'), t);
  await page.evaluate(() => document.querySelector('#mng-do-exchange button[data-no="DO-2FD8C501"]').click()); await page.waitForTimeout(300);
  check('the original DO link opens it again', (await page.inputValue('#mng-do-num')) === 'DO-2FD8C501');

  console.log('\n3. A DO with no case draws nothing');
  await page.evaluate(() => window.openManageDOModal('d3')); await page.waitForTimeout(300);
  check('the Exchange box is empty', (await box()).trim() === '', await box());

  console.log('\n4. A DO with only a Return Note still shows both columns');
  await page.evaluate(() => { window.__TABLES.shared_return_notes[0].do_number = 'DO-99999901'; window.__TABLES.shared_return_notes[0].rn_number = 'RN-DO-99999901'; window.openManageDOModal('d3'); });
  await page.waitForTimeout(300);
  t = await box();
  check('Return card with its RN, and "No exchange" on the right', /RN-DO-99999901/.test(t) && /No exchange/.test(t), t);
  check('waiting review, since nothing has been reviewed under that RN', /Waiting review/.test(t), t);

  for (const e of errors) console.log('  [page error] ' + e);
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
