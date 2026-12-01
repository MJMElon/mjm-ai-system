/* The plot panel on the PALMS Monitoring Board shows every stage's START
   and END date, each in a column of its own, NEWEST AT THE TOP, numbered by
   position with the oldest at the foot as 1 — never the stage's own code.

   It used to be one sentence per stage, newest first, carrying the END date
   only — so "when did Culling start" had to be worked out backwards from a
   day count. The office looked at U17 and said they want to see each job's
   start date and end date. This drives the real page with U17's own round.

   Run: NODE_PATH=/opt/node22/lib/node_modules node tests/palms_round_shows_start_and_end.cjs
   with a static server on 8777 serving the repository root.               */
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

// U17's opening stages as the office's screenshot has them, then one still running.
const LOG = [
  [1, '2026-08-17', '2026-08-18', 2, 'Contoh'],
  [2, '2026-08-18', '2026-08-23', 3, 'Contoh'],
  [3, '2026-08-23', '2026-08-27', 2, 'Contoh'],
  [8, '2026-09-01', '2026-09-03', 2, 'Handan'],
  [9, '2026-09-03', null, 2, 'Handan']
].map(([n, s, e, i, by], k) => ({ client_uid: 'u' + k, plot_name: 'U17', act_n: n, start_date: s,
  end_date: e, ideal_days: i, recorded_by: by, seq_no: k }));

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => d.dismiss());
  await page.addInitScript((log) => {
    const q = (rows) => {
      const p = new Proxy({}, { get(_, k) {
        if (k === 'then') return (a, b) => Promise.resolve({ data: rows, error: null }).then(a, b);
        if (k === 'insert') return (r) => { (window.__ins = window.__ins || []).push(r); return p; };
        if (k === 'update') return (r) => { (window.__upd = window.__upd || []).push(r); return p; };
        if (k === 'delete') return () => { (window.__del = window.__del || []).push(true); return p; };
        if (k === 'eq') return (c, v) => { (window.__eq = window.__eq || []).push([c, v]); return p; };
        if (k === 'range' || k === 'maybeSingle' || k === 'single')
          return () => Promise.resolve({ data: k === 'range' ? rows : null, error: null });
        return () => p;
      } });
      return p;
    };
    const user = { id: 'u1', email: 'elon.mjm@gmail.com' };
    window.supabase = { createClient: () => ({
      from: (t) => q(t === 'fcportal_palms_plot_logs' ? log : []),
      rpc: () => Promise.resolve({ data: [], error: null }),
      auth: { getUser: async () => ({ data: { user }, error: null }),
              getSession: async () => ({ data: { session: { user } }, error: null }),
              onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }),
      removeChannel: () => {}
    }) };
  }, LOG);
  await page.route('**/shared_access.js', (r) => r.fulfill({ status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id:'u1', email:'elon.mjm@gmail.com' });
      if (k === 'load') return async () => true;
      if (k === 'permissions' || k === 'profile') return () => ({});
      if (k === 'then') return undefined;
      return () => true; } });` }));
  for (const host of ['**/cdn.jsdelivr.net/**', '**/cdnjs.cloudflare.com/**', '**/cdn.tailwindcss.com/**',
                      '**/fonts.googleapis.com/**', '**/fonts.gstatic.com/**', '**/unpkg.com/**']) {
    await page.route(host, (r) => r.fulfill({ status: 200, body: '' }));
  }
  await page.goto('http://localhost:8777/nursery_ops/nursery_ops_palms_board.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof drawPvRound === 'function' && Object.keys(LOGS).length > 0,
                             { timeout: 20000 });

  const rows = await page.evaluate(() => {
    // The map is not what is under test: hand the panel U17 as one unit.
    pvUnits = () => [{ key: 'U17', label: 'U17', plot: 'U17' }];
    PV_PLOT = 'U17';
    document.getElementById('pv-modal').classList.remove('hidden');
    drawPvRound();
    const t = document.querySelector('#pv-round table.pv-st');
    if (!t) return null;
    return {
      head: [...t.querySelectorAll('thead th')].map(th => th.textContent.trim()),
      body: [...t.querySelectorAll('tbody tr')].map(tr =>
        [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/\s+/g, ' ').trim()))
    };
  });
  check('the round is a table with Start and End columns',
    rows && rows.head, ['', 'Stage', 'Start', 'End', 'Days', 'Ideal', 'Result']);
  check('newest at the top',
    rows && rows.body.map(r => r[1].split(' ')[0]), ['Transplanting', 'Lining', 'Culling', 'Tunggu', 'Saringan']);
  check('numbered by position, the oldest at the foot being 1 — not 9, 8, 3, 2, 1',
    rows && rows.body.map(r => r[0]), ['5', '4', '3', '2', '1']);
  check('Culling: started 23 Aug, ended 27 Aug, 4 days against 2',
    rows && rows.body[2], ['3', 'Culling Contoh', '23 Aug 2026', '27 Aug 2026', '4d', '2d', '2d over']);
  check('Lining carries its own start as well as its end',
    rows && rows.body[1].slice(2, 6), ['01 Sep 2026', '03 Sep 2026', '2d', '2d']);
  check('a stage still running says so in the End column, and counts its days so far',
    rows && [rows.body[0][2], rows.body[0][3], /d so far$/.test(rows.body[0][4])], ['03 Sep 2026', 'running', true]);

  /* ── THE ROUND THE PLOT IS IN, never the one it finished ───────────────
     The office: "根本就不对" over U6, then "里面外面不一样" over U17. The
     board line said Membesar running; the panel showed only the closed
     round. U6: Membesar keyed AFTER Pengambilan closed is the next round.
     U17: Membesar started before Pengambilan closed is in that round. */
  const panel = (rows) => page.evaluate((rows) => {
    const A = (nm) => MJMPalms.ACTIVITIES.find((a) => a.name.toLowerCase().indexOf(nm) === 0).n;
    const r = rows.map(([act, s, e, k]) => ({ client_uid: 'x' + k, plot_name: 'P1', act_n: A(act),
      start_date: s, end_date: e, ideal_days: null, recorded_by: 'Handan', seq_no: k }));
    LOGS = MJMPalms.logsFromRows(r);
    pvUnits = () => [{ key: 'P1', label: 'P1', plot: 'P1' }];
    PV_PLOT = 'P1';
    drawPvRound();
    return {
      stages: [...document.querySelectorAll('#pv-round tbody tr')].map((tr) => tr.querySelector('.pv-st-name').firstChild.textContent.trim() + (tr.classList.contains('now') ? '*' : '')),
      head: document.querySelector('#pv-round .pv-round-h').textContent,
    };
  }, rows);
  const round = [['saringan', '2026-08-11', '2026-08-28', 0], ['transplanting', '2026-08-12', '2026-08-28', 1],
                 ['lining', '2026-09-01', '2026-09-03', 2], ['pengambilan', '2026-09-01', '2026-09-27', 3]];
  const all = await panel(round.concat([['membesar', '2026-11-13', null, 4]]));
  check('every stage of the plot in one list, newest first — no rounds',
    all.stages, ['Membesar*', 'Pengambilan', 'Lining', 'Transplanting', 'Saringan Anak Bibit']);
  check('…headed Stages, not This round', /^Stages/.test(all.head), true);

  /* ── EDIT: ADD A ROW ── "加一个edit button 我要可以加row" */
  const ed = await page.evaluate(async () => {
    CAN_UPDATE = false; drawPvRound();
    const noBtn = !document.querySelector('#pv-round .pv-edit-btn');
    CAN_UPDATE = true; drawPvRound();
    const btn = [...document.querySelectorAll('#pv-round .pv-edit-btn')].find((b) => b.textContent === 'Edit');
    if (!btn) return { noBtn, edit: false };
    btn.click();
    const form = !!document.getElementById('pv-add-act');
    const A = (nm) => MJMPalms.ACTIVITIES.find((a) => a.name.toLowerCase().indexOf(nm) === 0).n;
    document.getElementById('pv-add-act').value = String(A('membesar'));
    document.getElementById('pv-add-save').click();
    await new Promise((r) => setTimeout(r, 50));
    const refused = document.getElementById('pv-add-msg').textContent;
    document.getElementById('pv-add-start').value = '2026-09-28';
    window.__ins = [];
    await pvAddRow('P1');
    const row = (window.__ins[0] || [])[0] || null;
    return { noBtn, edit: true, form, refused, row: row && [row.plot_name, row.act_n === A('membesar'), row.start_date, row.end_date, row.recorded_by != null] };
  });
  check('no Edit for a login that may not change a plot', ed.noBtn, true);
  check('Edit opens an add-row form', ed.edit && ed.form, true);
  check('a row with no start is refused, by name', ed.refused, 'Key the start date.');
  check('Save row writes one plot log entry: plot, stage, start, open end, who',
    ed.row, ['P1', true, '2026-09-28', null, true]);
  check('a row added later but dated inside the round is placed by its date',
    await page.evaluate(() => {
      const A = (nm) => MJMPalms.ACTIVITIES.find((a) => a.name.toLowerCase().indexOf(nm) === 0).n;
      const R = (act, st, en, k) => ({ uid: 'r' + k, no: k, actN: A(act), start: st, end: en, ideal: 2, by: 'x' });
      LOGS = { P1: [R('saringan', '2026-08-11', '2026-08-28', 0), R('transplanting', '2026-08-12', '2026-08-28', 1),
                    R('lining', '2026-09-01', '2026-09-03', 2), R('pengambilan', '2026-09-01', '2026-09-27', 3),
                    { uid: 'z', no: 99, actN: A('membesar'), start: '2026-08-29', end: '2026-08-31', ideal: 270, by: 'x' }] };
      drawPvRound();
      return [...document.querySelectorAll('#pv-round tbody tr .pv-st-name')].some((td) => /^Membesar/.test(td.textContent));
    }), true);
  /* ── EDIT AND DELETE A ROW ── "可以改和删" */
  const ch = await page.evaluate(async () => {
    const A = (nm) => MJMPalms.ACTIVITIES.find((a) => a.name.toLowerCase().indexOf(nm) === 0).n;
    const R = (act, st, en, k) => ({ uid: 'r' + k, no: k, actN: A(act), start: st, end: en, ideal: 2, by: 'x' });
    // Two Membesar parts back to back: one row as a spell, two while editing.
    LOGS = { P1: [R('saringan', '2026-08-11', '2026-08-28', 0), R('membesar', '2026-08-28', '2026-09-10', 1),
                  R('membesar', '2026-09-10', null, 2)] };
    const loadLogs_ = MJMPalms.loadLogs;
    MJMPalms.loadLogs = async () => LOGS;      // the reload hands back what is there
    PV_EDIT = null; PV_ROW = null; drawPvRound();
    const viewRows = document.querySelectorAll('#pv-round tbody tr').length;
    const viewBtns = document.querySelectorAll('#pv-round .pv-row-btn').length;
    pvEditOpen('P1');
    const editRows = document.querySelectorAll('#pv-round tbody tr').length;
    const perRow = [...document.querySelectorAll('#pv-round tbody tr')].every((tr) =>
      tr.querySelector('.pv-row-btn:not(.pv-row-del)') && tr.querySelector('.pv-row-del'));
    // edit: the form is filled with the row
    pvEditRow('P1', 'r1');
    const inPlace = [!!document.querySelector('#pv-round tr.pv-inline #pv-add-act'),
      document.querySelectorAll('#pv-round .pv-add').length, document.querySelectorAll('#pv-add-act').length];
    const filled = [document.getElementById('pv-add-act').value === String(A('membesar')),
      document.getElementById('pv-add-start').value, document.getElementById('pv-add-end').value,
      document.getElementById('pv-add-save').textContent];
    document.getElementById('pv-add-end').value = '2026-09-09';
    window.__upd = []; window.__eq = []; window.__ins = [];
    await pvAddRow('P1');
    const upd = window.__upd[0] || null;
    const updOut = upd && [upd.start_date, upd.end_date, upd.act_n === A('membesar'), JSON.stringify(window.__eq.slice(-1)[0]), window.__ins.length];
    // delete asks first; cancelled deletes nothing
    window.__del = []; window.__eq = [];
    window.confirm = () => false;
    await pvDeleteRow('P1', 'r2');
    const cancelled = window.__del.length;
    window.confirm = () => true;
    await pvDeleteRow('P1', 'r2');
    const del = [window.__del.length, JSON.stringify(window.__eq.slice(-1)[0])];
    CAN_UPDATE = false; window.__del = [];
    await pvDeleteRow('P1', 'r2');
    const gated = window.__del.length;
    CAN_UPDATE = true;
    MJMPalms.loadLogs = loadLogs_;
    return { viewRows, viewBtns, editRows, perRow, filled, inPlace, updOut, cancelled, del, gated };
  });
  check('outside Edit a spell of two parts is one row, with no row buttons', [ch.viewRows, ch.viewBtns], [2, 0]);
  check('in Edit every log entry is its own row, each with edit and delete', [ch.editRows, ch.perRow], [3, true]);
  check('edit fills the form with that row', ch.filled, [true, '2026-08-28', '2026-09-10', 'Save change']);
  check('the row being changed IS the form, in place, with no second form at the foot', ch.inPlace, [true, 0, 1]);
  check('Save change UPDATES that entry by its client_uid, inserting nothing',
    ch.updOut, ['2026-08-28', '2026-09-09', true, '["client_uid","r1"]', 0]);
  check('delete asks first, and a cancel deletes nothing', ch.cancelled, 0);
  check('delete removes that entry by its client_uid', ch.del, [1, '["client_uid","r2"]']);
  check('a login that may not change a plot cannot delete', ch.gated, 0);

  /* ── ON GOING ── "end date也可以要是on going" */
  const og = await page.evaluate(async () => {
    const A = (nm) => MJMPalms.ACTIVITIES.find((a) => a.name.toLowerCase().indexOf(nm) === 0).n;
    LOGS = { P1: [{ uid: 'g1', no: 1, actN: A('membesar'), start: '2026-11-01', end: '2026-11-01', ideal: 270, by: 'x' },
                  { uid: 'g2', no: 2, actN: A('lining'), start: '2026-10-01', end: null, ideal: 2, by: 'x' }] };
    const loadLogs_ = MJMPalms.loadLogs; MJMPalms.loadLogs = async () => LOGS;
    pvEditRow('P1', 'g2');
    const runRow = [document.getElementById('pv-add-running') && document.getElementById('pv-add-running').checked,
                    document.getElementById('pv-add-end').disabled];
    pvEditRow('P1', 'g1');
    const tick = document.getElementById('pv-add-running');
    const before = tick && tick.checked;
    tick.checked = true; tick.dispatchEvent(new Event('change'));
    window.__upd = [];
    await pvAddRow('P1');
    MJMPalms.loadLogs = loadLogs_;
    const u = window.__upd[0] || {};
    return { runRow, before, sentEnd: 'end_date' in u ? u.end_date : 'none' };
  });
  check('a running row opens with On going ticked and the End shut', og.runRow, [true, true]);
  check('a closed row opens with On going unticked', og.before, false);
  check('ticking On going saves the row with no End', og.sentEnd, null);

  /* ── ONE LIST 1 TO N ── "不用分round 直接show完1-100" */
  const one = await page.evaluate(() => {
    const A = (nm) => MJMPalms.ACTIVITIES.find((a) => a.name.toLowerCase().indexOf(nm) === 0).n;
    const R = (act, st, en, k) => ({ uid: 'e' + k, no: k, actN: A(act), start: st, end: en, ideal: 2, by: 'x' });
    LOGS = { P1: [R('saringan', '2026-01-05', '2026-01-20', 0), R('pengambilan', '2026-06-01', '2026-08-30', 1),
                  R('saringan', '2026-10-01', '2026-10-21', 2), R('culling', '2026-10-21', '2026-10-23', 3),
                  R('lining', '2026-11-09', null, 4)] };
    PV_EDIT = null; drawPvRound();
    return { nums: [...document.querySelectorAll('#pv-round tbody tr')].map((tr) => tr.firstElementChild.textContent.trim()),
             tables: document.querySelectorAll('#pv-round table.pv-st').length,
             button: !!document.querySelector('#pv-round .pv-old-btn') };
  });
  check('two rounds read as ONE list numbered 5 down to 1, no button', one, { nums: ['5', '4', '3', '2', '1'], tables: 1, button: false });

  /* ── A LONG STAGE NAME stays in its own cell ── over "Meracun secara selingan" */
  check('a long stage name does not run over the Start date', await page.evaluate(() => {
    const A = (nm) => MJMPalms.ACTIVITIES.find((a) => a.name.toLowerCase().indexOf(nm) === 0).n;
    LOGS = { P1: [{ uid: 'm', no: 1, actN: A('meracun'), start: '2026-08-07', end: '2026-08-10', ideal: 2, by: 'Handan' }] };
    PV_EDIT = null; drawPvRound();
    const td = document.querySelector('#pv-round .pv-st-name');
    return td.scrollWidth <= td.clientWidth;
  }), true);

  if (process.env.SHOT) await page.locator('#pv-round').screenshot({ path: process.env.SHOT });
  check('no page errors', errs, []);

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
