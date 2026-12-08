/* THE LOADING SEEDLINGS SHEET KEEPS ITS HEADINGS AND ITS FOOT ON SCREEN.

   The office: sticky column titles, the sideways scrollbar fixed at the
   bottom of the screen, scrolling left and right without going to the end
   of the table, and nothing overlapping. The box was the window less the
   ribbon wherever it started, so with the page at the top its foot (the
   total and the scrollbar) was below the window, and a wheel over it
   scrolled the rows instead of the page, so the foot never arrived.

   45 DOs and 33 workers at 1366 x 768. Run with a static server on 8777.
   Built from loading_seedlings_has_no_lock_per_do.cjs's page boot. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
const SEED = {
  mjmnpayroll_workers: [{ id: 1, full_name: 'Ali', section: 'UNN2', role: 'General Worker', status: 'active' },
                        { id: 2, full_name: 'Yuyak', section: 'BNN', role: 'General Worker', status: 'active' },
                        { id: 3, full_name: 'Repi', section: 'UNN1', role: 'General Worker', status: 'active' },
   ...Array.from({length:30},(_,i)=>({id:10+i,full_name:'Worker Name '+i,section:['UNN2','BNN','UNN1'][i%3],role:'General Worker',status:'active'}))],
  shared_do_records: [
    { id: 11, do_number: 'DO-OPEN1', delivery_date: '2026-11-07', status: 'Delivered', remark: 'LEE', plot_1: 'N2', qty_1: 48, worked_by_by_nursery: {} },
    /* Locked by the old 🔒: the stamp is still in the database. */
    { id: 12, do_number: 'DO-WASLOCKED', delivery_date: '2026-11-08', status: 'Delivered', remark: 'MJM', plot_1: 'N3', qty_1: 263,
      worked_by_by_nursery: { UNN2: ['Ali'] }, worked_by_locked_at: '2026-11-20T00:00:00Z', worked_by_locked_by: 'x@example.com' },
    /* Loaded off a UNN 2 plot by a BNN and a UNN 1 worker: two more sections. */
    { id: 13, do_number: 'DO-VISIT', delivery_date: '2026-11-09', status: 'Delivered', remark: 'TAN', plot_1: 'N4', qty_1: 100,
      worked_by_by_nursery: { BNN: ['Yuyak'], UNN1: ['Repi'] } },
    ...Array.from({length:45},(_,i)=>({id:100+i,do_number:'DO-X'+i,delivery_date:'2026-11-'+String(1+(i%28)).padStart(2,'0'),status:'Delivered',remark:'CUSTOMER '+i,plot_1:'N'+(1+i%15),qty_1:100+i,worked_by_by_nursery:{UNN2:['Ali','Worker Name 0']}}))
  ]
};
function mockSupabase(page, { meId, rowsSeed }) {
  return page.addInitScript(({ meId, rowsSeed }) => {
    const rows = rowsSeed.map(r => ({ ...r, permissions: JSON.parse(JSON.stringify(r.permissions)) }));
    const me = rows.find(r => r.id === meId);
    window.__ROWS = rows;

    function profilesFrom() {
      function builder(state) {
        function resolveSingle() {
          const row = rows.find(r => String(r[state.eqCol]) === String(state.eqVal));
          return Promise.resolve({ data: row || null, error: null });
        }
        function exec() {
          if (state.update) {
            const row = rows.find(r => String(r[state.eqCol]) === String(state.eqVal));
            if (row) Object.assign(row, state.update);
            return Promise.resolve({ error: null });
          }
          if (state.eqCol) {
            const row = rows.find(r => String(r[state.eqCol]) === String(state.eqVal));
            return Promise.resolve({ data: row ? [row] : [], error: null });
          }
          return Promise.resolve({ data: rows, error: null });
        }
        return {
          select() { return builder(state); },
          eq(col, val) { return builder(Object.assign({}, state, { eqCol: col, eqVal: val })); },
          order() { return builder(state); },
          limit() { return builder(state); },
          maybeSingle() { return resolveSingle(); },
          single() { return resolveSingle(); },
          update(vals) { return builder(Object.assign({}, state, { update: vals })); },
          then(a, b) { return exec().then(a, b); },
          finally(f) { return exec().finally(f); },
        };
      }
      return builder({});
    }
    function chain(result) {
      const self = {
        select() { return self; }, eq() { return self; }, order() { return self; }, limit() { return self; },
        then(a, b) { return Promise.resolve(result).then(a, b); },
        finally(f) { return Promise.resolve(result).finally(f); },
      };
      return self;
    }

    window.supabase = {
      createClient: () => ({
        from: (table) => table === 'shared_profiles' ? profilesFrom() : chain({ data: [], error: null }),
        rpc: (fn, args) => {
          if (fn === 'mjm_set_module_access') {
            const row = rows.find(r => r.id === args.target_id);
            if (row) {
              row.permissions[args.p_module + '_pages'] = args.p_pages;
              row.permissions[args.p_module + '_actions'] = args.p_actions;
            }
          }
          return Promise.resolve({ error: null });
        },
        auth: {
          getSession: async () => ({ data: { session: { user: { id: me.id, email: me.email, user_metadata: { full_name: me.full_name } } } }, error: null }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
          signOut: async () => ({ error: null }),
        },
        channel: () => ({ on() { return this; }, subscribe() { return this; } }),
        removeChannel: () => {},
      }),
    };
  }, { meId, rowsSeed });
}


async function bootPage(browser, perms, admin) {
  const page = await browser.newPage({ viewport: { width: +(process.env.VW||1366), height: +(process.env.VH||768) } });
  const errs = [], alerts = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => {
    if (d.type() === 'confirm') { d.accept(); return; }
    alerts.push(d.message()); d.dismiss();
  });
  await page.addInitScript((seed) => {
    window.__DB = seed;
    window.Chart = class { constructor() {} update() {} destroy() {} resize() {} };
    try { localStorage.setItem('mjm_maint_nursery', 'BNN'); localStorage.setItem('mjm_lang', 'en'); } catch (_) {}
    function makeQuery(table) {
      const st = { eqs: [], single: false, op: 'select' };
      const tbl = () => (window.__DB[table] || (window.__DB[table] = []));
      const match = (r) => st.eqs.every(([c, v]) => String(r[c]) === String(v));
      const run = () => {
        if ((window.__DB.__MISSING || []).includes(table))
          return { data: null, error: { message: 'relation "' + table + '" does not exist' } };
        /* A COLUMN THE DATABASE HAS NOT GOT refuses the whole select, the
           way PostgREST does — which is the fail-open this card leans on. */
        const gone = (window.__DB.__NOCOL || {})[table] || [];
        if (gone.some(c => (st.cols || '').indexOf(c) >= 0))
          return { data: null, error: { message: 'column ' + table + '.' + gone[0]
                     + ' does not exist' } };
        if (st.op === 'delete') {
          window.__DB[table] = tbl().filter(r => !match(r));
          return { data: [], error: null };
        }
        const o = tbl().filter(match);
        return st.single ? { data: o[0] || null, error: null } : { data: o, error: null };
      };
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => Promise.resolve(run()).then(a, b);
        if (p === 'select') return (cols) => { st.cols = String(cols || ''); return q; };
        if (p === 'eq') return (c, v) => { st.eqs.push([c, v]); return q; };
        if (p === 'maybeSingle' || p === 'single') return () => { st.single = true; return Promise.resolve(run()); };
        if (p === 'range') return () => Promise.resolve(run());
        if (p === 'delete') return () => { st.op = 'delete'; return q; };
        /* The write LANDS, keyed on what onConflict names, so a read-back
           sees what the screen sent. A stub that recorded an upsert and
           kept nothing would pass a Save that saves nothing. */
        if (p === 'upsert') return (rows, opts) => {
          const list = Array.isArray(rows) ? rows : [rows];
          const on = (opts && opts.onConflict) || 'id';
          (window.__WRITES = window.__WRITES || []).push([table, on, list]);
          const gone = (window.__DB.__NOCOL || {})[table] || [];
          const bad = gone.find(c => list.some(r => Object.hasOwn(r, c)));
          if (bad) return Promise.resolve({ data: null,
            error: { message: 'column "' + bad + '" of relation "' + table + '" does not exist' } });
          const t = tbl();
          list.forEach(row => {
            const i = t.findIndex(r => String(r[on]) === String(row[on]));
            if (i >= 0) t[i] = Object.assign({}, t[i], row); else t.push(Object.assign({}, row));
          });
          return Promise.resolve({ data: list, error: null });
        };
        return () => q;
      } });
      return q;
    }
    const user = { id: 'u1', email: 'elon.mjm@gmail.com' };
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
  }, SEED);
  await page.route('**/shared_access.js', (r) => r.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id:'u1', email:'office@example.com', full_name:'Office' });
      if (k === 'load') return async () => true;
      if (k === 'perms' || k === 'permissions' || k === 'profile') return () => (${JSON.stringify(perms)});
      if (k === 'isAdminOf') return () => ${admin ? 'true' : 'false'};
      if (k === 'normalize') return (x) => x || {};
      if (k === 'then') return undefined;
      return () => true;
    } });`
  }));
  for (const host of ['**/cdn.jsdelivr.net/**', '**/cdnjs.cloudflare.com/**',
                      '**/fonts.googleapis.com/**', '**/fonts.gstatic.com/**']) {
    await page.route(host, (r) => r.fulfill({ status: 200, body: '' }));
  }
  await page.goto('http://localhost:8777/nursery_ops/nursery_ops_maintenance.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof _dbReady !== 'undefined' && _dbReady, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(300);
  return { page, errs, alerts };
}



(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const perms = { modules: { nursery_ops: 'normal' }, nursery_ops_actions: { maintenance: {
    view: true, open_activity: true, worker_record: true, verify: true, unverify: true } } };
  const { page, errs, alerts } = await bootPage(browser, perms, false);
  if (process.env.SHOT) await page.exposeFunction('SHOTFN', (n) => page.screenshot({ path: `${process.env.SHOT}/ls_${n}.png` }));
  await page.evaluate(async () => {
    document.getElementById('global-month').value = '2026-11';
    pickNursery('UNN2'); switchTab('payroll', null); switchPayrollView('loading_seedlings');
    for (let i = 0; i < 40 && !document.querySelector('td.check-td'); i++) await new Promise(r => setTimeout(r, 100));
  });
  await page.waitForTimeout(400);
  const st = () => page.evaluate(() => {
    const w = document.querySelector('.tbl-wrap.ls-freeze');
    if (!w) return null;
    const rib = document.getElementById('mjm-ribbon').getBoundingClientRect().bottom;
    return { sy: scrollY, box: w.scrollTop, rib, ih: innerHeight, sw: w.scrollWidth, cw: w.clientWidth,
             head: w.querySelector('thead th').getBoundingClientRect().top,
             foot: w.getBoundingClientRect().bottom,
             total: w.querySelector('tfoot td').getBoundingClientRect().bottom };
  });
  const a = await st();
  check('the sheet is drawn in a frozen box', !!a, true);
  check('with the page at the top, the foot of the box is on screen', !!a && a.foot <= a.ih, true);
  check('...and so is the total row', !!a && a.total <= a.ih, true);
  check('the table is wider than the box, so it scrolls sideways', !!a && a.sw > a.cw, true);
  await page.mouse.move(700, 600); await page.mouse.wheel(0, 800); await page.waitForTimeout(300);
  const b = await st();
  check('a wheel over the table moves the PAGE first', !!b && b.sy > 0 && b.box === 0, true);
  check('...until the headings sit under the ribbon', !!b && b.head >= b.rib && b.head <= b.rib + 12, true);
  check('...with the foot still on screen', !!b && b.foot <= b.ih, true);
  await page.mouse.wheel(0, 1500); await page.waitForTimeout(300);
  const c = await st();
  check('then the rows scroll inside the box', !!c && c.box > 0 && c.sy === b.sy, true);
  check('...the headings stay put', !!c && Math.round(c.head) === Math.round(b.head), true);
  check('...and the total and scrollbar stay at the window foot', !!c && c.foot <= c.ih && c.total <= c.ih, true);
  check('no page error', errs, []);
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
