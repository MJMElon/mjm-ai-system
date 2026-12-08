/* LOADING SEEDLINGS INCENTIVE: the month of three nurseries, and its people
   come off a Settings drag.

   The office: "Add a Loading Seedlings Incentive below. Qty always link the
   sum of 3 nursery in that month. And when you add this section, it must
   show at the settings part so I able to drag the relevant person in
   charge."

   Drives the REAL page: the section sits under the Loading Seedlings sheet
   and nowhere else, its qty is the three sheets added up (the Pre Nursery
   never), the people are whoever stands in the dragged group today, and the
   row on Worker List for Each Job takes a drop and saves one config row.

   Run with a static server on 8777 serving the repository root. */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
const SEED = {
  mjmnpayroll_workers: [
    { id: 1, full_name: 'Ali', section: 'BNN', role: 'General Worker', status: 'active' },
    { id: 2, full_name: 'Abu', section: 'UNN1', role: 'General Worker', status: 'active' },
    { id: 3, full_name: 'Siti', section: 'UNN2', role: 'General Worker', status: 'active' },
    { id: 4, full_name: 'Esther', section: 'OTHERS', role: 'Admin', status: 'active' },
    { id: 5, full_name: 'Lalu', section: 'BNN', role: 'Field Conductor', status: 'active' },
  ],
  nops_maint_config: [{ key: 'loading_incentive_groups', txt_value: 'OTHERS|Admin' }],
  shared_do_records: [
    { id: 11, do_number: 'DO-B', delivery_date: '2026-11-07', status: 'Delivered', remark: 'A', plot_1: 'B1', qty_1: 500, worked_by_by_nursery: { BNN: ['Ali'] } },
    { id: 12, do_number: 'DO-U1', delivery_date: '2026-11-08', status: 'Delivered', remark: 'B', plot_1: 'U1', qty_1: 300, worked_by_by_nursery: { UNN1: ['Abu'] } },
    { id: 13, do_number: 'DO-U2', delivery_date: '2026-11-09', status: 'Delivered', remark: 'C', plot_1: 'N2', qty_1: 200, worked_by_by_nursery: { UNN2: ['Siti'] } },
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
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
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
  const perms = { modules: { nursery_ops: 'admin' } };
  const { page, errs } = await bootPage(browser, perms, true);
  const r = await page.evaluate(async () => {
    document.getElementById('global-month').value = '2026-11';
    pickNursery('BNN'); switchTab('payroll', null); switchPayrollView('loading_seedlings');
    const box = () => document.getElementById('li-section');
    for (let i = 0; i < 60 && !(box() && /1,000/.test(box().textContent)); i++) await new Promise(r => setTimeout(r, 100));
    const out = { text: box() ? box().textContent.replace(/\s+/g, ' ') : null };
    out.people = box() ? [...box().querySelectorAll('.li-ptbl tbody td.li-name')].map(td => td.textContent) : [];
    /* The office: name on the left, Qty over its figures, no Group, and a total. */
    const pt = box() && box().querySelector('.li-ptbl');
    out.heads = pt ? [...pt.querySelectorAll('thead th')].map(th => th.textContent.trim()) : [];
    out.align = pt ? [...pt.querySelectorAll('thead th')].map(th => getComputedStyle(th).textAlign) : [];
    out.nameAlign = pt && pt.querySelector('tbody td.li-name') ? getComputedStyle(pt.querySelector('tbody td.li-name')).textAlign : null;
    out.foot = pt && pt.tFoot ? pt.tFoot.textContent.replace(/\s+/g, ' ').trim() : null;
    switchPayrollView('pd');
    await new Promise(r => setTimeout(r, 100));
    out.offPd = box() ? box().innerHTML : null;
    switchTab('setting', null);
    await new Promise(r => setTimeout(r, 300));
    const row = document.querySelector('tr.jc-li');
    out.row = row ? row.textContent.replace(/\s+/g, ' ') : null;
    jcEdit();
    _jcDrag = 'BNN|Field Conductor';
    const cell = document.querySelector('tr.jc-li td.jc-cell');
    jcLiDrop({ preventDefault() {}, currentTarget: cell });
    out.draft = loadingIncGroupsDraft.slice();
    await jcSave();
    const w = (window.__WRITES || []).flatMap(x => x[2]).filter(x => x.key === 'loading_incentive_groups');
    out.saved = w.length ? w[w.length - 1].txt_value : null;
    return out;
  });
  check('the section is drawn under Loading Seedlings', !!(r.text && /Loading Seedlings Incentive/.test(r.text)), true);
  check('its qty is BNN + UNN 1 + UNN 2 for the month (500 + 300 + 200)', /1,000/.test(r.text || ''), true);
  check('the people are the dragged group, read off the register', r.people, ['Esther']);
  check('the person table has no Group column', r.heads, ['Person in charge', 'Qty']);
  check('...the name heading is on the left and Qty on the right', r.align, ['left', 'right']);
  check('...and so are the names', r.nameAlign, 'left');
  check('...with a total under them', r.foot, 'Total 1,000');
  check('it is not under another sheet', r.offPd, '');
  check('Settings has a Loading Seedlings Incentive row', !!(r.row && /Loading Seedlings Incentive/.test(r.row)), true);
  check('a drop adds the group to the draft', r.draft, ['OTHERS|Admin', 'BNN|Field Conductor']);
  check('Save writes one config row', r.saved, 'OTHERS|Admin,BNN|Field Conductor');
  check('no page errors', errs, []);
  await page.close();
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
