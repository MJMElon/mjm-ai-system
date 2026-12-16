/* CLOSE AL HAS A WAY BACK: REOPEN AL. The office: "Close AL create a
   function to reopen AL." A closed AL shows Reopen AL (same tick as Close,
   al_manage); it goes back to Unverified, its remark keeps who reopened it
   and why it had been closed, and the linked Sales Web order goes back to
   the status it had before Close, read off its own timeline.
   Run: node tests/a_closed_al_can_be_reopened.cjs */
const fs = require('fs'), http = require('http'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const { chromium } = require(fs.existsSync('/opt/node-tools/node_modules/playwright')
  ? '/opt/node-tools/node_modules/playwright' : 'playwright');
const ROOT = path.join(__dirname, '..');
const JSPDF = ['/home/user/FC-Portal/node_modules/jspdf/dist/jspdf.umd.min.js',
  path.join(ROOT, 'node_modules/jspdf/dist/jspdf.umd.min.js')].find(p => fs.existsSync(p));

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(p, (e, b) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(p)] || 'application/octet-stream' });
    res.end(b);
  });
});

const ADMIN = { id: 'u1', email: 'u1@m.t', full_name: 'Office', user_type: 'system',
  permissions: { manage_users: true, modules: { operation: 'admin' } } };
const AL = { id: 'al1', al_number: 'N2T596', order_number: 'N2T596', order_date: '2026-06-30',
  customer_name: 'TEST CUSTOMER', quantity_ordered: 1200, balance_quantity: 400,
  status: 'Closed', remark: '[CLOSED] Original credit order converted to Cash Term.', created_at: '2026-06-30T01:00:00Z' };
const ORDER = { id: 'o1', order_number: 'N2T596', status: 'Closed' };
const TL = [
  { order_id: 'o1', status: 'Paid', created_at: '2026-07-16T01:00:00Z' },
  { order_id: 'o1', status: 'DO Issued', created_at: '2026-11-03T01:00:00Z' },
  { order_id: 'o1', status: 'Closed', created_at: '2026-12-16T01:00:00Z' }];
const DOS = [
  { id: 1, do_number: '03578', al_number: 'BG8WA1', delivery_date: '2026-07-02', total_qty: 19, status: 'Delivered', remark: 'LEE YOK JIN', created_at: '2026-07-02T02:00:00Z', plot_1: 'U9', breed_1: 'IOI DxP HYBRID', qty_1: 19 },
  { id: 2, do_number: '03707', al_number: 'BG8WA1', delivery_date: '2026-08-14', total_qty: 181, status: 'Delivered', remark: 'LEE YOK JIN', created_at: '2026-08-14T02:00:00Z', plot_1: 'B4', breed_1: 'UPB PREMIER HYBRID', qty_1: 100, plot_2: 'B5', breed_2: 'UPB PREMIER HYBRID', qty_2: 81 },
  { id: 3, do_number: 'DO-BG8WA1XX', al_number: 'BG8WA1', delivery_date: '2026-09-01', total_qty: 50, status: 'Cancelled', remark: '[CANCELLED]', created_at: '2026-09-01T02:00:00Z', plot_1: 'N2', breed_1: 'IOI DxP HYBRID', qty_1: 50 },
  { id: 4, do_number: 'DO-BG8WA101', al_number: 'BG8WA1', delivery_date: null, total_qty: 80, status: 'Delivered', remark: 'LEE YOK JIN', created_at: '2026-10-05T03:00:00Z', plot_1: 'N12', breed_1: 'UPB PREMIER HYBRID', qty_1: 80 },
];


const SUPA = `(function(){
 const T = window.__T = { shared_profiles: [${JSON.stringify(ADMIN)}], shared_al_orders: [${JSON.stringify(AL)}],
   shared_do_records: [], salesweb_customer_orders: [${JSON.stringify(ORDER)}], salesweb_order_timeline: ${JSON.stringify(TL)} };
 window.__W = [];
 window.supabase={createClient:()=>({
  from(table){ const st={f:[],cols:'*',single:false,maybe:false,upd:null,ord:null,asc:true};
   const api=new Proxy({},{get(_,k){
    if(k==='then') return (res,rej)=>{
      let rows=(T[table]||[]).filter(r=>st.f.every(([c,v])=>String(r[c])===String(v)));
      if(st.upd){ rows.forEach(r=>Object.assign(r,st.upd)); window.__W.push([table,'update',st.upd]); }
      if(st.ord){ rows=[...rows].sort((a,b)=>(a[st.ord]<b[st.ord]?-1:1)*(st.asc?1:-1)); }
      const data=(st.single||st.maybe)?(rows[0]??null):rows;
      return new Promise(r=>setTimeout(()=>r({data,error:null}),5)).then(res,rej);};
    if(k==='select') return (c)=>{ if(c) st.cols=c; return api; };
    if(k==='update') return (u)=>{st.upd=u;return api;};
    if(k==='insert') return (rows)=>{ (T[table]=T[table]||[]).push(...rows.map(r=>Object.assign({created_at:new Date().toISOString()},r))); window.__W.push([table,'insert',rows]); return api; };
    if(k==='order') return (c,o)=>{st.ord=c; st.asc=!(o&&o.ascending===false); return api;};
    if(k==='eq') return (c,v)=>{st.f.push([c,v]);return api;};
    if(k==='single') return ()=>{st.single=true;return api;};
    if(k==='maybeSingle') return ()=>{st.maybe=true;return api;};
    return ()=>api; }});
   return api; },
  rpc(){ return Promise.resolve({data:null,error:null}); },
  functions:{ invoke:async()=>({data:null,error:null}) },
  storage:{ from(){ return { upload:async()=>({data:null,error:null}), getPublicUrl:()=>({data:{publicUrl:''}}) }; } },
  auth:{ getSession:()=>Promise.resolve({data:{session:{user:{id:'u1',email:'u1@m.t',user_metadata:{full_name:'Office'}}}}}),
         getUser:()=>Promise.resolve({data:{user:{id:'u1',email:'u1@m.t'}}}),
         onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}), signOut:async()=>({}) },
  channel(){ return {on(){return this;},subscribe(){return this;}}; }, removeChannel(){}
 })};
})();`;

let fails = 0;
const check = (name, got, want) => {
  const ok = typeof want === 'function' ? want(got) : JSON.stringify(got) === JSON.stringify(want);
  console.log((ok ? '  ok  ' : ' FAIL ') + name + (ok ? '' : '  -> got ' + JSON.stringify(got)));
  if (!ok) fails++;
};

(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }).catch(() => chromium.launch());
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
  page.on('pageerror', e => console.log('  [page error] ' + e.message));
  const dialogs = [];
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await page.route('**cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'text/javascript', body: SUPA }));
  await page.route('**cdn.tailwindcss.com**', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.route('**cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.route('**fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.route('**fonts.gstatic.com/**', r => r.abort());
  await page.goto(`http://127.0.0.1:${port}/operation/operation_booking.html`);
  await page.waitForTimeout(2000);
  await page.evaluate(() => openManageModal('al1'));
  await page.waitForTimeout(300);

  console.log('\n1. A closed AL offers Reopen, and Close is gone');
  const vis = await page.evaluate(() => ({
    reopen: (() => { const b = document.getElementById('reopen-btn'); return !!b && !b.classList.contains('hidden'); })(),
    close: (() => { const b = document.getElementById('close-al-btn'); return !!b && b.style.display !== 'none'; })() }));
  check('Reopen AL is shown on a closed AL', vis.reopen, true);
  check('Close AL is not', vis.close, false);

  console.log('\n2. Reopening puts the AL back to active and keeps the close as a record');
  const has = await page.evaluate(() => typeof reopenAL === 'function');
  check('reopenAL exists', has, true);
  if (has) {
    await page.evaluate(() => reopenAL());
    await page.waitForTimeout(800);
    const st = await page.evaluate(() => ({ al: window.__T.shared_al_orders[0], o: window.__T.salesweb_customer_orders[0],
      tl: window.__T.salesweb_order_timeline }));
    check('the AL is Unverified', st.al.status, 'Unverified');
    check('its remark no longer reads as closed', /\[CLOSED\]/.test(st.al.remark), false);
    check('its remark says who reopened it', /\[REOPENED by u1@m\.t on /.test(st.al.remark), true);
    check('and keeps why it was closed', /Was closed: Original credit order converted to Cash Term\./.test(st.al.remark), true);
    check('the Sales Web order goes back to its status before Closed', st.o.status, 'DO Issued');
    check('a timeline line says so', st.tl.some(t => t.status === 'DO Issued' && /reopened/i.test(t.note || '')), true);
    check('the alert names the order status', dialogs.some(d => /back to DO Issued/.test(d)), true);
  }

  console.log('\n3. An AL that is not closed is offered no Reopen');
  await page.evaluate(() => { window.__T.shared_al_orders[0].status = 'Verified'; window.__T.shared_al_orders[0].remark = ''; });
  await page.evaluate(() => fetchData()); await page.waitForTimeout(500);
  await page.evaluate(() => openManageModal('al1')); await page.waitForTimeout(300);
  check('no Reopen on a verified AL', await page.evaluate(() => { const b = document.getElementById('reopen-btn'); return !b || b.classList.contains('hidden'); }), true);

  console.log(`\n${fails ? fails + ' FAILED' : 'all checks passed'}`);
  await browser.close(); server.close();
  process.exit(fails ? 1 : 0);
})();
