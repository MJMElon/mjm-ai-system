/* NURSERY MAINTENANCE ACCESS IS FOUR SECTIONS, AND EVERY TICK IS OBEYED.

   The office: "Assess for Nursery Maintenance Schedule & Work Record will
   divide into ... Work Record, Work Schedule, Worker Activity & Setting ...
   Make sure can separate the approval and edit part", then "split publish,
   one check per section, delete just go with edit".

   What this holds:
   1. The screen (nursery_ops_user_access.html) and the page's rule table
      (MAINT_ACT_RULE in plot_maintenance_script.js) are ONE list: the same
      keys, the same fallbacks, the same admin-only, the same section.
   2. Every section has an Open tick, edit ticks and approve ticks, and the
      four approve-side acts the office named are on the approve side.
   3. Over a set of saved rows, the page answers every key exactly as the
      screen draws it (effectiveActions, lifted out of the shared file), and
      a closed section refuses everything in it.
   4. FN_NEED, the table the gate and the paint are both made from, names
      real functions and real ticks.
   5. The REAL page refuses at the write, greys the button, hides a closed
      tab, and with no Publish tick saves a draft that never reaches
      nops_maint_published.
   6. The REAL access screen draws four sections, Edit apart from Approve.

   Run with static servers on 8777 and 8779 serving the repository root. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
const ROOT = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const SCRIPT = read('nursery_ops', 'plot_maintenance_script.js');
const SCREEN = read('nursery_ops', 'nursery_ops_user_access.html');
const SHARED = read('shared', 'shared_module_access.js');

/* The screen's own page list, by running its init call against a stub. */
function screenPages() {
  const m = SCREEN.match(/<script>\s*(MJMModuleAccess\.init\([\s\S]*?\);)\s*<\/script>/);
  if (!m) return null;
  const ctx = { MJMModuleAccess: { init: (cfg) => { ctx._cfg = cfg; } } };
  vm.createContext(ctx); vm.runInContext(m[1], ctx);
  return ctx._cfg.pages;
}
const PAGES = screenPages() || [];
const MAINT = PAGES.find(p => p.key === 'maintenance') || { actions: [] };
const ACTS = MAINT.actions || [];

/* The page's rule, lifted: the table through _nopsLevel. */
function runtime(perms, admin) {
  const a = SCRIPT.indexOf('const MAINT_ACT_RULE');
  const b = SCRIPT.indexOf('function _nopsLevel()');
  if (a < 0 || b < 0) return null;
  const end = SCRIPT.indexOf('\n}', b);
  const ctx = { MJMAccess: { permissions: () => perms }, isNopsAdmin: !!admin };
  vm.createContext(ctx);
  vm.runInContext(SCRIPT.slice(a, end + 2) + '; _rule = MAINT_ACT_RULE; _may = mayDo;', ctx);
  return ctx;
}
/* The screen's rule, lifted out of the shipped shared file. */
function screenSays(perms, lvl) {
  const at = SHARED.indexOf('function effectiveActions(perms, d)');
  const end = SHARED.indexOf('\n    }', at);
  const ctx = { ACT_KEY: 'nursery_ops_actions', MODULE: 'nursery_ops',
                P: Object.assign({ modules: { nursery_ops: lvl } }, perms), D: MAINT };
  vm.createContext(ctx);
  vm.runInContext(SHARED.slice(at, end + 6) + '; _r = effectiveActions(P, D);', ctx);
  return ctx._r;
}

console.log('\n-- 1. The screen and the page are ONE list --');
const R0 = runtime({}, false);
const RULE = R0 ? R0._rule : null;
check('the page carries the rule table', !!RULE, true);
if (RULE) {
  check('the same keys', Object.keys(RULE).sort(), ACTS.map(a => a.key).sort());
  const openOf = {};
  ACTS.filter(a => a.kind === 'open').forEach(a => { openOf[a.section] = a.key; });
  const bad = [];
  ACTS.forEach(a => {
    const r = RULE[a.key] || {};
    if ((r.fb || null) !== (a.fallbackTo || null)) bad.push(a.key + ' fallback');
    if (!!r.admin !== !!a.adminOnly) bad.push(a.key + ' admin');
    const sec = a.kind === 'open' ? undefined : openOf[a.section];
    if ((r.sec || undefined) !== sec) bad.push(a.key + ' section');
  });
  check('every key has the same fallback, admin-only and section on both', bad, []);
}

console.log('\n-- 2. Four sections, Open / Edit / Approve, as the office set them --');
const secs = [...new Set(ACTS.map(a => a.section))];
check('four sections in order', secs, ['Work Record', 'Work Schedule', 'Worker Activity', 'Setting']);
secs.forEach(s => {
  const kinds = ACTS.filter(a => a.section === s).map(a => a.kind);
  check(s + ': one Open, then Edit, then Approve', [kinds.filter(k => k === 'open').length,
    kinds.includes('edit'), kinds.includes('approve'),
    kinds.join(',') === [...kinds].sort((x, y) => ['open', 'edit', 'approve'].indexOf(x) - ['open', 'edit', 'approve'].indexOf(y)).join(',')],
    [1, true, true, true]);
});
const kindOf = (k) => (ACTS.find(a => a.key === k) || {}).kind;
check('Publish is its own tick, on the approve side', kindOf('publish_schedule'), 'approve');
check('saving the schedule is the edit side', kindOf('tick_schedule'), 'edit');
check('ONE Check per section: Work Record', kindOf('check_record'), 'approve');
check('ONE Check per section: Worker Activity', kindOf('check_activity'), 'approve');
check('no other check tick', ACTS.filter(a => /check/.test(a.key)).map(a => a.key).sort(), ['check_activity', 'check_record']);
check('delete goes with edit: no delete tick of its own', ACTS.filter(a => /delete/.test(a.key)).length, 0);
check('verify, unlock and lock are approve', ['verify', 'unverify', 'lock_do'].map(kindOf), ['approve', 'approve', 'approve']);

if (!RULE) check('section 3 needs the rule table (absent on the previous code)', false, true);
else {
console.log('\n-- 3. The page answers every key as the screen draws it --');
const ALL = (v) => Object.fromEntries(ACTS.map(a => [a.key, v]));
const rows = {
  'everything ticked': { view: true, ...ALL(true) },
  'edit, no approve': { view: true, ...Object.fromEntries(ACTS.map(a => [a.key, a.kind !== 'approve'])) },
  'approve, no edit': { view: true, ...Object.fromEntries(ACTS.map(a => [a.key, a.kind !== 'edit'])) },
  /* Saved before the split: only the old seven keys. */
  'an old row': { view: true, add_record: true, tick_schedule: false, worker_record: true,
                  approve: true, verify: false, unverify: true, setting: true },
  'older still': { view: true, add_record: true, tick_schedule: true, worker_record: false, setting: false }
};
Object.keys(rows).forEach(name => {
  const perms = { nursery_ops_actions: { maintenance: rows[name] } };
  const page = runtime(perms, false), scr = screenSays(perms, 'normal');
  const off = [];
  ACTS.forEach(a => {
    const sec = a.kind === 'open' ? null : (ACTS.find(x => x.section === a.section && x.kind === 'open') || {}).key;
    const want = scr[a.key] && (!sec || scr[sec]);
    if (page._may(a.key) !== want) off.push(a.key);
  });
  check(name + ': every key agrees', off, []);
});
{
  const perms = { nursery_ops_actions: { maintenance: { view: true, add_record: true, tick_schedule: false } } };
  const p = runtime(perms, false);
  check('an old row keeps merge through approve to view', p._may('merge_record'), true);
  check('...and Publish follows Tick the schedule', p._may('publish_schedule'), false);
  check('...and a sent-back edit follows Add & edit', p._may('edit_submission'), true);
}
{
  const perms = { nursery_ops_actions: { maintenance: { view: true, ...ALL(true), open_activity: false } } };
  const p = runtime(perms, false);
  check('a closed section refuses every tick in it',
    ACTS.filter(a => a.section === 'Worker Activity').map(a => p._may(a.key)), ACTS.filter(a => a.section === 'Worker Activity').map(() => false));
  check('...and only that section', p._may('check_record') && p._may('publish_schedule'), true);
}
{
  const n = runtime({ modules: { nursery_ops: 'normal' } }, false);
  const ad = runtime({ modules: { nursery_ops: 'admin' } }, true);
  check('no saved row, normal: every tick but Setting',
    ACTS.filter(a => n._may(a.key)).map(a => a.key).sort(), ACTS.filter(a => !a.adminOnly).map(a => a.key).sort());
  check('no saved row, admin: all of them', ACTS.filter(a => !ad._may(a.key)).map(a => a.key), []);
  const closed = runtime({ nursery_ops_actions: { maintenance: { view: false, ...ALL(true) } } }, true);
  check('page closed: nothing, admin or not', ACTS.filter(a => closed._may(a.key)).length, 0);
}

}
console.log('\n-- 4. The gate and the paint come off one table of real functions and real ticks --');
{
  const at = SCRIPT.indexOf('const FN_NEED = {');
  check('FN_NEED is in the page', at >= 0, true);
  if (at >= 0 && RULE) {
    const body = SCRIPT.slice(at, SCRIPT.indexOf('\n};', at) + 3);
    const ctx = {}; vm.createContext(ctx); vm.runInContext(body.replace('const FN_NEED', 'FN_NEED'), ctx);
    const T = ctx.FN_NEED;
    const noFn = Object.keys(T).filter(f => !new RegExp('(^|\\n)(async )?function ' + f + '\\(').test(SCRIPT));
    check('every function it guards exists', noFn, []);
    const noKey = [].concat(...Object.values(T).map(v => [].concat(v))).filter(k => !RULE[k]);
    check('every tick it names is a real tick', noKey, []);
    const used = new Set([].concat(...Object.values(T).map(v => [].concat(v))));
    const unused = ACTS.filter(a => a.kind !== 'open' && !used.has(a.key)
      && !['tick_schedule', 'publish_schedule'].includes(a.key)).map(a => a.key);
    check('every non-open tick guards at least one function (schedule ticks guard by their own flag)', unused, []);
    check('the schedule edit asks tick_schedule', /canEditSchedule = mayDo\('tick_schedule'\)/.test(SCRIPT), true);
    check('Save & Sync publishes only with the Publish tick',
      /if \(mayDo\('publish_schedule'\)\) \{\s*try \{ saveSchedule\(n, true\)/.test(SCRIPT), true);
  }
}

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
  }, {});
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

  console.log('\n-- 5. The REAL page: edit without approve, no Worker Activity, no Publish --');
  {
    const M = { view: true, open_record: true, add_record: true, edit_submission: true, merge_record: false,
      check_record: false, approve: false, open_schedule: true, tick_schedule: true, publish_schedule: false,
      open_activity: false, worker_record: true, tp_crew: true, seed_planting: true, cull_edit: true,
      custom_rows: true, check_activity: true, lock_do: true, verify: true, unverify: true, setting: false };
    const { page, errs, alerts } = await bootPage(browser,
      { modules: { nursery_ops: 'normal' }, nursery_ops_actions: { maintenance: M } }, false);
    const tabShown = (n) => page.evaluate((n) => {
      const b = n === 'setting' ? document.getElementById('tab-btn-setting')
        : document.querySelector(`#sm-nav .pn-tab[onclick*="'${n}'"]`);
      return !!b && b.style.display !== 'none';
    }, n);
    check('Work Record tab shown', await tabShown('record'), true);
    check('Work Schedule tab shown', await tabShown('schedule'), true);
    check('Worker Activity tab hidden', await tabShown('payroll'), false);
    check('Setting tab hidden', await tabShown('setting'), false);

    alerts.length = 0;
    await page.evaluate(() => switchTab('payroll', null));
    check('switching to Worker Activity is refused, naming the tick',
      [await page.evaluate(() => document.getElementById('tab-payroll').classList.contains('active')),
       alerts.some(a => a.includes('Open Worker Activity'))], [false, true]);

    const tryCall = async (expr, label) => {
      alerts.length = 0;
      await page.evaluate((e) => { try { eval(e); } catch (_) {} }, expr);
      await page.waitForTimeout(50);
      return alerts.some(a => a.includes(label));
    };
    check('Check on a record is refused at the write', await tryCall('toggleChecked(987654)', 'Check & uncheck a record'), true);
    check('Approve a sent-back submission is refused', await tryCall('approveSubmission(987654)', 'Approve a sent-back submission'), true);
    check('a sheet tick is refused while Worker Activity is closed', await tryCall("togglePayrollTick('x','y')", 'Tick workers on a sheet'), true);
    check('publishing the whole schedule is refused', await tryCall('saveAllSchedules()', 'Publish the schedule'), true);
    check('Add & edit is NOT refused (it opens the form)', await tryCall('openRecModal()', 'is not open to you'), false);
    await page.evaluate(() => { try { closeRecModal(); } catch (_) {} });

    const paint = await page.evaluate(() => {
      const mk = (oc) => { const b = document.createElement('button'); b.setAttribute('onclick', oc); b.textContent = 'x'; document.body.appendChild(b); return getComputedStyle(b).opacity; };
      return { check: mk('toggleChecked(1)'), edit: mk('editRec(1)') };
    });
    check('a Check button is greyed, an Edit button is not', paint, { check: '0.45', edit: '1' });
    check('the editor button says Save draft', await page.evaluate(() => (document.querySelector('[data-we-save-label]') || {}).textContent), 'Save draft');

    await page.evaluate(() => { window.__WRITES = []; _we = { n: 'BNN', kind: 'pd', before: {} }; syncCurrentWork(); _we = null; });
    await page.waitForTimeout(800);
    const wrote = await page.evaluate(() => (window.__WRITES || []).map(w => w[0]));
    check('Save draft keeps the schedule', wrote.includes('nops_maint_state'), true);
    check('...and publishes NOTHING to the phones', wrote.includes('nops_maint_published'), false);
    check('no page errors', errs, []);
    await page.close();
  }

  console.log('\n-- 5b. The same press with Publish ticked does publish --');
  {
    const M = { view: true, open_record: true, add_record: true, open_schedule: true, tick_schedule: true,
      publish_schedule: true, open_activity: true, worker_record: true, setting: false };
    const { page, errs } = await bootPage(browser,
      { modules: { nursery_ops: 'normal' }, nursery_ops_actions: { maintenance: M } }, false);
    check('the editor button says Save & Sync', await page.evaluate(() => (document.querySelector('[data-we-save-label]') || {}).textContent), 'Save & Sync');
    await page.evaluate(() => { window.__WRITES = []; _we = { n: 'BNN', kind: 'pd', before: {} }; syncCurrentWork(); _we = null; });
    await page.waitForTimeout(800);
    const wrote = await page.evaluate(() => (window.__WRITES || []).map(w => w[0]));
    check('Save & Sync publishes to the phones', wrote.includes('nops_maint_published'), true);
    check('no page errors', errs, []);
    await page.close();
  }

  console.log('\n-- 6. The REAL access screen: four sections, Edit apart from Approve --');
  {
    const NOPS_ADMIN = { id: 'u-nops-admin', email: 'nops.admin@example.com', full_name: 'Nops Admin', user_type: 'system',
      permissions: { modules: { nursery_ops: 'admin' }, manage_users: true } };
    const TARGET = { id: 'u-target', email: 'target@example.com', full_name: 'Target One', user_type: 'system',
      permissions: { modules: { nursery_ops: 'normal' },
        nursery_ops_actions: { maintenance: { view: true, open_record: true, add_record: true, open_schedule: false, tick_schedule: true } } } };
    const page = await browser.newPage({ viewport: { width: 1200, height: 1400 } });
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await mockSupabase(page, { meId: 'u-nops-admin', rowsSeed: [NOPS_ADMIN, TARGET] });
    await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ status: 200, body: '' }));
    await page.route('**fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.goto('http://localhost:8779/nursery_ops/nursery_ops_user_access.html', { waitUntil: 'load' }).catch(() => {});
    await page.waitForTimeout(700);
    await page.locator('.user-row:has-text("Target One") [data-action="edit"]').click();
    await page.waitForTimeout(200);
    const shape = await page.evaluate(() => [...document.querySelectorAll('#d-acts-maintenance .act-block')].map(b => ({
      sec: b.querySelector('.act-sec').textContent.trim(),
      kinds: [...b.querySelectorAll('.act-kind')].map(k => k.textContent.trim())
    })));
    check('four sections, each with Edit then Approve', shape, ['Work Record', 'Work Schedule', 'Worker Activity', 'Setting']
      .map(sec => ({ sec, kinds: ['Edit', 'Approve, lock & verify'] })));
    const op = await page.evaluate(() => {
      const o = (k) => getComputedStyle(document.getElementById('d-act-maintenance-' + k).closest('.act-row')).opacity;
      return { closedEdit: o('tick_schedule'), openEdit: o('add_record') };
    });
    check('a section whose Open is off greys its ticks', op, { closedEdit: '0.4', openEdit: '1' });
    await page.evaluate(() => {
      const el = document.getElementById('d-act-maintenance-publish_schedule');
      el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('d-save').click();
    });
    await page.waitForTimeout(400);
    const saved = await page.evaluate(() => window.__ROWS.find(r => r.id === 'u-target').permissions.nursery_ops_actions.maintenance);
    check('a new tick saves under its own key', [saved.publish_schedule, saved.check_record !== undefined], [true, true]);
    check('no page errors', errs, []);
    await page.close();
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
