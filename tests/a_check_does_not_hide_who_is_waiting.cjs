/* A CHECK DOES NOT HIDE WHO IS STILL WAITING, AND THE ROUND DECIDES, NOT
   THE CHEMICAL NAME.

   The office put a Verify Hub card and the Work Record side by side and
   asked how the two could disagree:

     *"现在的意思是 在FC portal还没被approved的case居然出现在approved那边
      并且被checked了"*

   The chain was: their own Check moved the row to Approved (`_recApproved`
   reads `checked`), and `_coveredByChecked` then dropped the worker
   submission off Pending because the round was checked — so the amber chip
   that had been naming the day and the worker disappeared at the moment it
   was most needed, and no office screen mentioned the record again. The FC
   portal went on holding the card, because nothing had verified it.

   That conflated two signatures. CHECK is the office agreeing the capacity;
   VERIFY is the conductor agreeing the work was done.

   And the second half, settled by the office in two sentences —
   *"chemical就跟着operation那边的 … 后面的药水名字不用一致 因为可能会被改"*
   and then *"PxD要看药水"*. The chemical NAME is not evidence, because they
   edit it; the exception is a round carrying two rows, which is P & D, where
   the chemical is the only thing telling the two apart. So `_chemMatched`
   asks it only where the round cannot answer.

   WHAT THE CHECK THEY RAN SAID, and why one proposed change was dropped:
   *22 waiting, 0 hidden by this rule, 0 of them on a DIFFERENT round*. So
   `_coveredByVerifiedMorning` hides nothing today and is untouched, and the
   FC-side duplicate notice was not built — a feature for a case the data
   says happens nought times.

   Run with a static server on 8777 serving the repository root.          */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

async function boot(browser) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
  const asked = [];
  /* EVERY dialog is recorded AND the answer is decided by the test, because
     the whole of section 2 is about what the press asks before it acts. */
  let answer = true;
  page.on('dialog', (d) => { asked.push(d.message()); (answer ? d.accept() : d.dismiss()).catch(() => {}); });
  page.on('pageerror', (e) => console.log('  [page error] ' + e.message));

  await page.addInitScript(() => {
    try { localStorage.setItem('mjm_maint_nursery', 'BNN');
          localStorage.removeItem('mjm_maint_month'); } catch (_) {}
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
                                && typeof window.toggleChecked === 'function',
                             { timeout: 20000 });
  await page.click('.pn-tab[onclick*="\'record\'"]');
  await page.waitForSelector('#recview-list', { state: 'visible', timeout: 10000 });
  return { page, asked, say: (v) => { answer = v; } };
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const { page, asked, say } = await boot(browser);
  const ev = (fn, arg) => page.evaluate(fn, arg).catch((e) => 'ERR: ' + String(e.message).split('\n')[0]);

  /* ── The office's own two mornings ──────────────────────────────────────
     B1 is their N15: one P & D row, one worker record waiting on it, nobody
     has verified anything. B2 is their U1 P & D pair — TWO rows in ONE
     round, Antracol and Cyper, which is the only shape where the chemical
     has to be asked. */
  await ev(() => {
    const m = getMonth();
    const row = (o) => Object.assign({
      tarikh: '-', jenis: 'Penyemburan racun kulat dan serangga',
      racun: 'Round 1: Antracol 50gm + Bond 15mL', batch: '', qty: null,
      carlos: 0, gaia: 0, remark: '', _month: m , _src: 'sched|' + (o && o.id) }, o);
    records = [
      row({ id: 701, plot: 'B1' }),
      row({ id: 702, plot: 'B2' }),
      row({ id: 703, plot: 'B2', racun: 'Round 1: Cyper 60mL + Bond 15mL' }),
      row({ id: 704, plot: 'B3', jenis: 'Merumput', racun: 'Round 1: Manual' }),
    ];
    pendingFieldRecords = [
      { id: 9201, plot_name: 'B1', work_type: 'pd',
        jenis: 'Penyemburan racun kulat dan serangga',
        chemical: 'Antracol 50gm + Bond 15mL', qty: 800,
        work_date: '2026-11-27', week_no: 1, schedule_month: m,
        worked_by: 'Mustafa', reported_by: 'Mustafa',
        verified_at: null, rejected_at: null },
    ];
    renderRecords();
  });

  // ── 1. The chemical is asked only where the round cannot answer ────────
  console.log('\n1. the round decides; the chemical only where two rows share one');

  const chem = await ev(() => {
    const one = { racun: 'Round 1: Antracol 50gm + Bond 15mL' };
    const list = [{ chemical: 'Cyper 60mL + Bond 15mL' },
                  { chemical: 'Antracol 50gm + Bond 15mL' },
                  { chemical: '' }];
    return {
      loose: _chemMatched(one, list, false).length,
      tight: _chemMatched(one, list, true).length,
      renamed: _chemMatched({ racun: 'Round 1: Monex 120mL' },
                            [{ chemical: 'Acosta 120mL' }], false).length,
      noRowChem: _chemMatched({ racun: '' }, list, true).length,
      labelOnly: _chemMatched({ racun: 'Round 2: Acosta 120mL + Activator 15mL' },
                              [{ chemical: 'Acosta 120mL + Activator 15mL' }], true).length,
    };
  });
  check('one row on the round: every record of it belongs to that row', chem.loose, 3);
  check('   so a chemical the office RENAMED still matches',             chem.renamed, 1);
  check('two rows on the round: the chemical narrows it',                chem.tight, 2);
  check('   a row with no chemical asks nothing',                        chem.noRowChem, 3);
  check('   and the Round N label is not part of the name',             chem.labelOnly, 1);

  // ── 2. The press says who is waiting ───────────────────────────────────
  console.log('\n2. pressing Check on a row somebody is waiting on');

  check('the submission pairs to B1 round 1',
        await ev(() => _waitingOnRow(records.find((r) => r.id === 701)).length), 1);
  check('and to no other row',
        await ev(() => records.filter((r) => _waitingOnRow(r).length).map((r) => r.id)), [701]);

  asked.length = 0;
  say(false);                                   // the office reads it and backs out
  await ev(() => toggleChecked(701));
  check('pressing Check asks first',       asked.length, 1);
  check('   and names the worker',         /Mustafa/.test(asked[0] || ''), true);
  check('   and the day he says he did it', /27 Nov/.test(asked[0] || ''), true);
  check('   and says the names arrive when the conductor verifies',
        /conductor verifies/.test(asked[0] || ''), true);
  check('cancelling leaves the row unchecked',
        await ev(() => !!records.find((r) => r.id === 701).checked), false);

  asked.length = 0;
  say(true);
  await ev(() => toggleChecked(701));
  check('saying yes checks it',
        await ev(() => !!records.find((r) => r.id === 701).checked), true);

  /* THE ROW IS CHECKED AND THE SUBMISSION IS STILL THERE. That is the whole
     of what `_coveredByChecked` used to take away: the record stayed in the
     table and left every office screen at once. */
  check('the submission is NOT swallowed by the Check',
        await ev(() => _waitingOnRow(records.find((r) => r.id === 701)).length), 1);
  check('and the row has moved to Approved',
        await ev(() => { _recSection = 'approved'; renderRecords();
          return [...document.querySelectorAll('#rec-body .rc-plot')].some((td) => td.textContent.trim() === 'B1'); }), true);

  asked.length = 0;
  await ev(() => { _recSection = 'pending'; renderRecords(); toggleChecked(701); });
  check('unchecking asks its own question, not this one',
        /waiting for the Field Conductor/.test(asked[0] || ''), false);
  check('   and it is the untick question', /back to unchecked/.test(asked[0] || ''), true);

  /* A row nobody is waiting on is not asked at all — a confirm on every
     press is a confirm nobody reads by the fourth row. */
  asked.length = 0;
  await ev(() => toggleChecked(704));
  check('a row with nothing waiting is checked without a question', asked.length, 0);
  check('   and it really was checked',
        await ev(() => !!records.find((r) => r.id === 704).checked), true);

  // ── 3. The rule that hid it is gone, and the one beside it is not ──────
  console.log('\n3. the source');

  const SRC = fs.readFileSync(path.join(__dirname, '..', 'nursery_ops',
                                        'plot_maintenance_script.js'), 'utf8');
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

  check('_coveredByChecked is gone, not merely unused',
        /_coveredByChecked/.test(code), false);
  check('_coveredByVerifiedMorning stays — the check says it hides nothing',
        /_coveredByVerifiedMorning\(f, fieldRecords\)/.test(code), true);
  check('the rounds-per-row count is built',
        /roundRows\[k\] = \(roundRows\[k\] \|\| 0\) \+ 1/.test(code), true);
  check('and _chemMatched is asked with it',
        /_chemMatched\(r, gc\.list, \(roundRows\[key\] \|\| 0\) > 1\)/.test(code), true);
  check('_checkedRoundKeys has one reader left, the unpaired report',
        (code.match(/_checkedRoundKeys\(/g) || []).length, 2);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
