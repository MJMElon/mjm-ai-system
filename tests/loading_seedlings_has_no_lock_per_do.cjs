
/* LOADING SEEDLINGS HAS NO LOCK PER DO, AND THE OPEN STRIP SAYS NOTHING.

   The office: "for worker activity - loading seedlings, 不必一条一条lock.
   反正DO是link的，其他tick untick可以改，unless我verify & lock掉。然后不用
   show open. Remove 这个Wording: Open — Loading Seedlings · ..."

   Drives the REAL page as a NORMAL user (an admin was never stopped by the
   old lock, so an admin fixture passes over it): a DO the old lock saved
   as locked must tick and untick, no 🔒 is drawn anywhere on the sheet,
   no lock button is offered, and the open strip carries the Verify button
   and no words.

   Run with a static server on 8777 serving the repository root. */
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
                        { id: 3, full_name: 'Repi', section: 'UNN1', role: 'General Worker', status: 'active' }],
  shared_do_records: [
    { id: 11, do_number: 'DO-OPEN1', delivery_date: '2026-11-07', status: 'Delivered', remark: 'LEE', plot_1: 'N2', qty_1: 48, worked_by_by_nursery: {} },
    /* Locked by the old 🔒: the stamp is still in the database. */
    { id: 12, do_number: 'DO-WASLOCKED', delivery_date: '2026-11-08', status: 'Delivered', remark: 'MJM', plot_1: 'N3', qty_1: 263,
      worked_by_by_nursery: { UNN2: ['Ali'] }, worked_by_locked_at: '2026-11-20T00:00:00Z', worked_by_locked_by: 'x@example.com' },
    /* Loaded off a UNN 2 plot by a BNN and a UNN 1 worker: two more sections. */
    { id: 13, do_number: 'DO-VISIT', delivery_date: '2026-11-09', status: 'Delivered', remark: 'TAN', plot_1: 'N4', qty_1: 100,
      worked_by_by_nursery: { BNN: ['Yuyak'], UNN1: ['Repi'] } }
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
  const perms = { modules: { nursery_ops: 'normal' }, nursery_ops_actions: { maintenance: {
    view: true, open_activity: true, worker_record: true, verify: true, unverify: true } } };
  const { page, errs, alerts } = await bootPage(browser, perms, false);
  if (process.env.SHOT) await page.exposeFunction('SHOTFN', (n) => page.screenshot({ path: `${process.env.SHOT}/ls_${n}.png` }));
  const r = await page.evaluate(async () => {
    document.getElementById('global-month').value = '2026-11';
    pickNursery('UNN2'); switchTab('payroll', null); switchPayrollView('loading_seedlings');
    for (let i = 0; i < 40 && !document.querySelector('td.check-td'); i++) await new Promise(r => setTimeout(r, 100));
    const tbl = document.getElementById('payroll-table');
    const row = (dn) => [...tbl.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes(dn));
    const cell = (dn) => { const tr = row(dn); return tr && tr.querySelector('td.check-td'); };
    const out = {};
    out.lockGlyph = (tbl.textContent.match(/🔒/g) || []).length;
    out.lockButton = !!tbl.querySelector('[onclick^="lockDoWorkers("]');
    out.lockedClass = !!tbl.querySelector('.locked, .pay-row-locked');
    out.before = cell('DO-WASLOCKED') && cell('DO-WASLOCKED').classList.contains('ticked');
    cell('DO-WASLOCKED').click();
    await new Promise(r => setTimeout(r, 100));
    out.afterUntick = cell('DO-WASLOCKED').classList.contains('ticked');
    cell('DO-WASLOCKED').click();
    await new Promise(r => setTimeout(r, 100));
    out.afterRetick = cell('DO-WASLOCKED').classList.contains('ticked');
    cell('DO-OPEN1').click();
    await new Promise(r => setTimeout(r, 100));
    out.openTicked = cell('DO-OPEN1').classList.contains('ticked');
    const bar = document.querySelector('.verify-bar');
    out.barText = bar ? bar.textContent.trim() : null;
    out.barHasVerify = !!(bar && bar.querySelector('[onclick^="verifyWorkRec("]'));
    out.openStyle = bar ? getComputedStyle(bar).borderTopWidth : null;
    return out;
  });
  check('no 🔒 anywhere on the Loading Seedlings sheet', r.lockGlyph, 0);
  check('no lock button beside a figure', r.lockButton, false);
  check('no row or cell drawn as locked', r.lockedClass, false);
  check('a DO the old lock froze reads as it was saved', r.before, true);
  check('...and a normal user can untick it', r.afterUntick, false);
  check('...and tick it again', r.afterRetick, true);
  check('an open DO ticks as before', r.openTicked, true);
  check('no lock alert was raised', alerts.filter(a => /locked/i.test(a)), []);
  check('the open strip carries no "Open —" wording', /Open\s*—/.test(r.barText || ''), false);
  check('...it is only the Verify button', [r.barHasVerify, (r.barText || '').replace(/\s+/g, ' ')], [true, '✔ Verify & lock']);
  check('...with no box drawn round it', r.openStyle, '0px');
  /* The office: one section per nursery, labelled above the names, each
     foldable; no nursery code under a name any more. */
  const g = await page.evaluate(async () => {
    const tbl = document.getElementById('payroll-table');
    const heads = () => [...tbl.querySelectorAll('th.ls-grp')].map(th => th.textContent.replace(/\s+/g, ' ').trim());
    const out = { heads: heads(), codeUnder: tbl.querySelectorAll('.ls-gang').length,
                  names: [...tbl.querySelectorAll('.ls-name')].map(e => e.textContent) };
    if (window.SHOTFN) await window.SHOTFN('open');
    [...tbl.querySelectorAll('.ls-grp-btn')].find(b => /BNN/.test(b.textContent)).click();
    await new Promise(r => setTimeout(r, 100));
    const t2 = document.getElementById('payroll-table');
    out.afterFold = [...t2.querySelectorAll('.ls-name')].map(e => e.textContent);
    out.foldCount = [...t2.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes('DO-VISIT')).querySelector('td.ls-shut').textContent;
    if (window.SHOTFN) await window.SHOTFN('folded');
    [...t2.querySelectorAll('.ls-grp-btn')].find(b => /BNN/.test(b.textContent)).click();
    await new Promise(r => setTimeout(r, 100));
    out.afterOpen = [...document.querySelectorAll('#payroll-table .ls-name')].map(e => e.textContent);
    return out;
  });
  check('a section per nursery, this one first', g.heads, ['▾ UNN2 1', '▾ BNN 1', '▾ UNN1 1']);
  check('no nursery code under a name', g.codeUnder, 0);
  check('the names sit under their section', g.names, ['Ali', 'Yuyak', 'Repi']);
  check('folding BNN takes its names off the sheet', g.afterFold, ['Ali', 'Repi']);
  check('...and its folded column counts the ticks on the row', g.foldCount, '1');
  check('...and opening it brings them back', g.afterOpen, ['Ali', 'Yuyak', 'Repi']);
  check('no page errors', errs, []);
  await page.close();
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
