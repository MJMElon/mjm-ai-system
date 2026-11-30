/* TRANSPLANTING FLOWS TO THE FC PORTAL — one window a month on Work
   Maintenance Settings, from last month to this month. The office: "这个部分放去setting 我要直接在里面调整日期 每次调整
   都要问我是全部月份都改 还是一次而已", and "一次而已" is ONLY THE MONTH ON
   SCREEN. The phone half (FC-Portal transplantData.js, tfFloorFor) reads the
   same nops_maint_config row; its own test holds the rule there.

   Run: NODE_PATH=/opt/node22/lib/node_modules node tests/transplant_flow_date_is_a_setting.cjs
   with a static server on 8777 serving the repository root. */
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

const JOBS = ['pd', 'manuring', 'weeding', 'interrow', 'loading_seedlings',
              'transplanting', 'cull_incentive', 'seed_planting'];

async function boot(browser, db, where) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => {
    if (d.type() === 'confirm') { d.accept(); return; }
    if (d.type() === 'prompt') errs.push('PROMPT: ' + d.message());
    else errs.push('ALERT: ' + d.message());
    d.dismiss();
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
  }, db);
  await page.route('**/shared_access.js', (r) => r.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id:'u1', email:'elon.mjm@gmail.com', full_name:'Elon Ting' });
      if (k === 'load') return async () => true;
      if (k === 'perms' || k === 'permissions' || k === 'profile') return () => ({});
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
  /* The scopes arrive with loadSettingLists, inside the boot's own
     Promise.all — so waiting on the page's own ready flag is waiting for
     them. Without it every circle check would read the markup. */
  await page.waitForFunction(() => window._dbReady === true
    || (typeof _dbReady !== 'undefined' && _dbReady), { timeout: 25000 }).catch(() => {});
  await page.evaluate(() => { try { isNopsAdmin = true; } catch (_) {} });
  if (where === 'setting') {
    await page.evaluate(() => { try { switchTab('setting', null); } catch (_) {} });
  } else {
    await page.evaluate(() => { try { switchTab('payroll', null); } catch (_) {} });
  }
  return { page, errs };
}

const ev = async (page, fn, arg) => {
  try { return await page.evaluate(fn, arg); }
  catch (e) { return 'threw: ' + String(e.message || e).split('\n')[0]; }
};
const cfgRow = (page) => ev(page, () => {
  const r = (window.__DB.nops_maint_config || []).find(x => x.key === 'transplant_flow_from');
  return r ? JSON.parse(r.txt_value) : null;
});

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  console.log('1. every month is its own window, 26th of last month to the 25th');
  const a = await boot(browser, { nops_maint_config: [] }, 'setting');
  const p = a.page;
  await ev(p, () => { document.getElementById('global-month').value = '2026-11'; renderTfSetting(); });
  check('November reads from 26 Oct to 25 Nov — never August',
    await ev(p, () => (document.getElementById('tf-cur') || {}).textContent), 'from 26 Oct 2026 to 25 Nov 2026');
  check('the every-month line says the two days',
    await ev(p, () => (document.getElementById('tf-all') || {}).textContent.replace(/\s+/g, ' ').trim()),
    'from the 26th of last month to the 25th of this month');
  check('January reaches back into December, February is clamped',
    await ev(p, () => [tfWindow(tfRule, '2027-01'), tfWindow({ fromDay: 31, toDay: 31, months: {} }, '2027-03')]),
    [{ from: '2026-12-26', to: '2027-01-25' }, { from: '2027-02-28', to: '2027-03-31' }]);

  console.log('2. only this month');
  await ev(p, () => tfEdit());
  check('Edit offers From and To, filled with the month window',
    await ev(p, () => [document.getElementById('tf-from').value, document.getElementById('tf-to').value]),
    ['2026-10-26', '2026-11-25']);
  await ev(p, () => { document.getElementById('tf-from').value = '2026-10-28'; });
  await ev(p, () => document.getElementById('tf-save-btn').click());
  check('Save asks: every month, or only the month on screen',
    await ev(p, () => [!!document.querySelector('#tf-ask.open'),
      (document.getElementById('tf-only-month') || {}).textContent,
      (document.getElementById('tf-all-months') || {}).textContent]),
    [true, 'Only November 2026', 'Every month']);
  check('nothing is written before an answer', await cfgRow(p), null);
  await ev(p, () => document.getElementById('tf-only-month').click());
  await p.waitForTimeout(100);
  check('Only November: November alone carries its two dates',
    await cfgRow(p), { fromDay: 26, toDay: 25, months: { '2026-11': { from: '2026-10-28', to: '2026-11-25' } } });
  check('…and December is still the 26th to the 25th',
    await ev(p, () => tfWindow(tfRule, '2026-12')), { from: '2026-11-26', to: '2026-12-25' });

  console.log('3. every month');
  await ev(p, () => { document.getElementById('global-month').value = '2026-12'; renderTfSetting(); tfEdit(); });
  await ev(p, () => { document.getElementById('tf-from').value = '2026-11-21'; document.getElementById('tf-to').value = '2026-12-20'; });
  await ev(p, () => document.getElementById('tf-save-btn').click());
  await ev(p, () => document.getElementById('tf-all-months').click());
  await p.waitForTimeout(100);
  check('Every month makes the DAYS the rule, and November keeps its own dates',
    await cfgRow(p), { fromDay: 21, toDay: 20, months: { '2026-11': { from: '2026-10-28', to: '2026-11-25' } } });
  await ev(p, () => tfDropMonth('2026-11'));
  await p.waitForTimeout(100);
  check('the × puts November back on every month', await cfgRow(p), { fromDay: 21, toDay: 20, months: {} });
  check('no page errors', a.errs.filter(e => !/^ALERT/.test(e)), []);
  await p.close();

  console.log('4. a saved row is read back; the earlier one-date shape is the default');
  const b = await boot(browser, { nops_maint_config: [{ key: 'transplant_flow_from',
    txt_value: JSON.stringify({ all: '2026-08-25', months: { '2026-11': '2026-11-10' } }) }] }, 'setting');
  check('the old one-date row reads as the 26th to the 25th',
    await ev(b.page, () => tfRule), { fromDay: 26, toDay: 25, months: {} });
  await b.page.close();

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
