/* THE REMARK HEADING FILTERS ON THE PHOTO CHECK

   The office: "remark那边也要加和action一样的filter: photo provided,
   No photo, -". The same funnel and small menu as the Actions heading,
   on the Approved tab. Photo provided and No photo are the photo check
   answer for the row; - is a row the photo check does not cover.

   Run with a static server on 8777 serving the repository root.       */
const { chromium } = require('playwright');
const SHOT = process.env.SHOT || '';

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

async function boot(browser) {
  const page = await browser.newPage({ viewport: { width: +(process.env.VW || 1600), height: 1100 } });
  const asked = [];
  page.on('dialog', (d) => { asked.push(d.message()); d.accept().catch(() => {}); });
  page.on('pageerror', (e) => console.log('  [page error] ' + e.message));

  await page.addInitScript(() => {
    try { localStorage.setItem('mjm_maint_nursery', 'BNN');
          localStorage.removeItem('mjm_maint_month'); } catch (_) {}
    /* A saved blob, so the page's own demo seed is replaced. One row, on a
       plot no nursery claims, so it is never drawn and never in the way. */
    window.__DB = { nops_maint_records: [{ id: 1, records: [
      { id: 1, tarikh: '-', jenis: 'Merumput', racun: 'offstage', plot: 'ZZ',
        batch: '', qty: null, carlos: 0, gaia: 0, remark: '' }
    ] }] };
    window.__WRITES = [];
    window.Chart = class { constructor() {} update() {} destroy() {} resize() {} };
    function makeQuery(table) {
      const st = { eqs: [], single: false, op: 'select', row: null };
      const base = () => (window.__DB[table] || (window.__DB[table] = []));
      const rows = () => {
        let out = base().slice();
        st.eqs.forEach(([c, v]) => { out = out.filter((r) => String(r[c]) === String(v)); });
        return out;
      };
      const run = () => {
        if (st.op === 'upsert' || st.op === 'insert') {
          window.__WRITES.push({ table, row: JSON.parse(JSON.stringify(st.row)) });
          const b = base();
          const i = b.findIndex((r) => String(r.id) === String(st.row.id)
            || (r.nursery === st.row.nursery && r.month === st.row.month));
          if (i >= 0) b[i] = st.row; else b.push(st.row);
          return { data: null, error: null };
        }
        const out = rows();
        return st.single ? { data: out[0] || null, error: null } : { data: out, error: null };
      };
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => Promise.resolve(run()).then(a, b);
        if (p === 'eq') return (c, v) => { st.eqs.push([c, v]); return q; };
        if (p === 'maybeSingle' || p === 'single') return () => { st.single = true; return Promise.resolve(run()); };
        if (p === 'range') return () => Promise.resolve(run());
        if (p === 'upsert' || p === 'insert') return (r) => { st.op = p; st.row = r; return q; };
        if (p === 'update' || p === 'delete') return () => q;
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
  });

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
  await page.route('**://*.supabase.co/**', (r) => r.fulfill({ status: 200, body: '[]' }));

  await page.goto('http://localhost:8777/nursery_ops/nursery_ops_maintenance.html',
                  { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.autoSyncRecords === 'function'
                                && typeof window._scheduleTicksFor === 'function',
                             { timeout: 20000 });
  await page.click('.pn-tab[onclick*="\'record\'"]');
  await page.waitForSelector('#recview-list', { state: 'visible', timeout: 10000 });
  return { page, asked };
}


(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const { page } = await boot(browser);
  const ev = (fn, arg) => page.evaluate(fn, arg).catch((e) => 'ERR: ' + String(e.message).split('\n')[0]);

  await ev(() => {
    const m = getMonth();
    const row = (o) => Object.assign({ tarikh: '04-11-2026', jenis: 'Merumput', racun: 'Round 1: Manual',
      batch: '', qty: 100, carlos: 0, gaia: 0, remark: '', _month: m, checked: 1 }, o);
    records = [
      row({ id: 1, plot: 'B1', _fieldIds: ['11'] }),               // photos
      row({ id: 2, plot: 'B2', _fieldIds: ['12'] }),               // no photos
      row({ id: 3, plot: 'B3', _fieldIds: ['13'], _fieldTracks: [{ m: 800 }] }) // walked, no check
    ];
    _proofPhotos.set('11', ['https://x/a.jpg']);
    _proofPhotos.set('12', []);
    _proofPhotos.set('13', []);
    renderRecords();
  });
  await ev(() => document.getElementById('recsec-btn-approved').click());
  await page.waitForTimeout(150);
  /* WHAT THE CELL SAYS, not the text in it. A row WITH photos draws the
     first picture itself — the office asked for that — so its cell carries
     no text at all, and this read used to take the words off it and compare
     them with "Photo provided". The picture IS that answer, so the thumb is
     read as those words; the two red answers are words and are read as
     they are. */
  const plots = () => ev(() => [...document.querySelectorAll('#rec-body tr')]
    .filter((tr) => tr.querySelector('.rc-remark'))
    .map((tr) => {
      const td = tr.querySelector('.rc-remark');
      if (td.querySelector('.proof-thumb img')) return 'Photo provided';
      return (td.textContent || '').trim();
    }));

  console.log('\nThe funnel is on the Remark heading');
  check('there is a filter button on Remark', await ev(() => !!document.querySelector('th #rec-proof-btn')), true);
  check('all three rows are there to begin with', (await plots()).length, 3);

  const pick = async (v) => { await ev(() => document.getElementById('rec-proof-btn').click());
    await ev((x) => document.querySelector('#rec-proof-menu button[data-v="' + x + '"]').click(), v);
    await page.waitForTimeout(120); };

  console.log('\nEach answer');
  await pick('photo');
  check('Photo provided keeps only the row with photos', await plots(), ['Photo provided']);
  check('…and the funnel says a filter is on', await ev(() => document.getElementById('rec-proof-btn').classList.contains('on')), true);
  await pick('nophoto');
  check('No photo keeps only the row without', await plots(), ['No photo']);
  await pick('none');
  check('- keeps the row the photo check does not cover', await plots(), ['—']);
  await pick('');
  check('All brings them all back', (await plots()).length, 3);
  check('…and the funnel is off', await ev(() => document.getElementById('rec-proof-btn').classList.contains('on')), false);

  /* FIVE, since Photo removed joined them. The heading said four and the
     list said five for as long as that answer has existed. */
  console.log('\nThe menu offers exactly the five answers');
  check('All, Photo provided, No photo, Photo removed, -', await ev(() =>
    [...document.querySelectorAll('#rec-proof-menu button')].map((b) => b.textContent.trim())),
    ['All', 'Photo provided', 'No photo', 'Photo removed', '-']);

  console.log('\nRemove photos: the titles matched, the pictures did not');
  await ev(() => { window.persistRecords = () => {}; window.confirm = () => true; });
  await ev(() => openProofPhotos(1));
  check('the photo viewer offers Remove photos', await ev(() => !!document.querySelector('button[data-rm]')), true);
  await ev(() => document.querySelector('button[data-rm]').click());
  await page.waitForTimeout(100);
  check('it asks for a remark', await ev(() => !!document.getElementById('proof-rm-note')), true);
  await ev(() => document.querySelector('#proof-rm-box button[data-ok]').click());
  check('…and refuses to remove without one', await ev(() => !!records.find((r) => r.id === 1).proofOff), false);
  check('…saying so', await ev(() => document.getElementById('proof-rm-err').textContent), 'Write a remark first.');
  await ev(() => { document.getElementById('proof-rm-note').value = 'Photos are of B2';
    document.querySelector('#proof-rm-box button[data-ok]').click(); });
  await page.waitForTimeout(150);
  check('…the viewer closes', await ev(() => !document.querySelector('button[data-rm]') && !document.getElementById('proof-rm-box')), true);
  check('…and B1 now reads Photo removed, with the remark under it',
    (await plots())[0].replace(/\s+/g, ' '), 'Photo removedPhotos are of B2');
  check('…an undo icon beside it, and no Undo line underneath',
    await ev(() => { const c = document.querySelector('.rc-remark'); return [!!c.querySelector('button[aria-label="Undo"] svg'), /Photos removed ·/.test(c.textContent)]; }), [true, false]);
  check('…the remark is kept on the row', await ev(() => records.find((r) => r.id === 1).proofOff.note), 'Photos are of B2');
  check('…the row keeps who removed them', await ev(() => !!records.find((r) => r.id === 1).proofOff), true);
  check('…the photos themselves are untouched', await ev(() => _proofPhotos.get('11').length), 1);
  await pick('photo');
  check('Photo provided no longer finds it', await plots(), []);
  await pick('nophoto');
  check('No photo does not either, it is its own answer', await plots(), ['No photo']);
  await pick('removed');
  check('Photo removed finds it', (await plots()).map((x) => x.slice(0, 13)), ['Photo removed']);
  await pick('');
  await ev(() => document.querySelector('.rc-remark .proof-btn').click());
  await page.waitForTimeout(150);
  check('Undo puts the photos back', (await plots())[0], 'Photo provided');
  check('…and clears the mark', await ev(() => !!records.find((r) => r.id === 1).proofOff), false);

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
