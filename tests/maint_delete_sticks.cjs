/* A row deleted off the Work Maintenance list stays deleted.

   The list is not a list somebody keyed. autoSyncRecords REBUILDS it from the
   schedule — on every page load and on every "Sync from Schedule" — replacing
   the nursery's rows with exactly the rows the schedule's ticks call for. So
   deleting a row the schedule still plans took it off the screen and the next
   rebuild put it straight back, with nothing on either screen saying why.

   Del now clears the tick that produces the row, which is the only way the
   row can stay gone and is what deleting a planned job means. The confirm
   says so, because the schedule is also what the Field Conductors' week board
   is built from.

   Run: NODE_PATH=/opt/node22/lib/node_modules node tests/maint_delete_sticks.cjs
   with a static server on 8777 serving the repository root.               */
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
function checkTrue(name, got) { check(name, !!got, true); }
function checkFalse(name, got) { check(name, !!got, false); }

async function boot(browser) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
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
  /* A row keyed by hand sits on the Approved tab and a scheduled one on
     Pending; this file asks whether a row is DRAWN, so it reads both. */
  await page.evaluate(() => { try { _recSection = 'all'; } catch (e) {} });
  await page.click('.pn-tab[onclick*="\'record\'"]');
  await page.waitForSelector('#recview-list', { state: 'visible', timeout: 10000 });
  return { page, asked };
}

/* Tick one plot's week-1 P spray with a named chemical, then build the list
   from it — which is exactly how a row gets onto this screen. */
async function planAndSync(page, plot, chem) {
  await page.evaluate(([p, c]) => {
    const n = getNursery(), m = getMonth();
    const s = getState(n, m);
    /* A month with no weeks set has no rounds, so nothing syncs and there is
       nothing to delete. One week, the way the Schedule tab sets them. */
    if (!weekKeys(n, m, 'W').length) s.weeks = [{ from: 1, to: 7 }];
    const w = weekKeys(n, m, 'W')[0];
    s.pdConfig[w].P = c;
    s.pdConfig[w].P_dose = 50;
    s.pdConfig[w].P_unit = 'gm';
    s.pdConfig[w].P_sticker = '—';
    s.pd[w] = s.pd[w] || {};
    s.pd[w][p] = Object.assign({}, s.pd[w][p], { P: 1 });
    s._touched = 1;
    autoSyncRecords();
  }, [plot, chem]);
  await page.waitForTimeout(120);
}

/* The chemical of each work row. The group headers and the "no records"
   line have one cell, so they are not rows of work. */
const rows = (page) => page.evaluate(() =>
  [...document.querySelectorAll('#rec-body tr')]
    .filter((tr) => !tr.classList.contains('plot-group-row') && tr.children.length > 3)
    .map((tr) => ((tr.children[1].querySelector('.rc-work-s') || tr.children[1]).textContent || '').replace(/\s+/g, ' ').trim()));

const ticked = (page, plot) => page.evaluate((p) => {
  const n = getNursery(), m = getMonth();
  const s = getState(n, m);
  const w = weekKeys(n, m, 'W')[0];
  return !!(w && s.pd[w] && s.pd[w][p] && s.pd[w][p].P);
}, plot);

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  console.log('\nA row the schedule still asks for');
  {
    const { page, asked } = await boot(browser);
    await planAndSync(page, 'B1', 'Antracol');
    const before = await rows(page);
    check('the schedule put the row on the list', before, ['Round 1: Antracol 50gm']);
    checkTrue('…and the tick is on the plot', await ticked(page, 'B1'));

    asked.length = 0;
    await page.evaluate(() => {
      const r = [...document.querySelectorAll('#rec-body tr')]
        .find((tr) => tr.children.length > 3 && /Antracol/.test(tr.textContent));
      r.querySelector('.btn-danger').click();
    });
    await page.waitForTimeout(150);

    /* ASKED OF WHAT THE SENTENCE SAYS, never of its exact words. These three
       were pinned to the spelling — *bring it straight back*, *will be
       cleared* — and the wording was rewritten (*so the schedule does not
       rebuild it*, *is cleared as well*) without one thing about the
       behaviour moving: the row goes and the tick goes with it, which is
       what the two checks under this still drive. A check that fails over a
       change it was never about is a check nobody can read their own red
       out of. */
    checkTrue('the confirm says the job is on the schedule',
              /on .* SCHEDULE/i.test(asked[0] || ''));
    checkTrue('…and that the row would otherwise come straight back',
              /(come back|comes back|rebuild it|straight back)/i.test(asked[0] || ''));
    checkTrue('…and that the tick goes with it',
              /tick on plot B1[^.]*clear/i.test(asked[0] || ''));
    checkTrue('…and what else that means — the FC’s board is built from it',
              /week board/i.test(asked[0] || ''));

    check('the row is gone', await rows(page), []);
    checkFalse('…AND THE TICK THAT MADE IT IS GONE', await ticked(page, 'B1'));

    /* The whole point: a rebuild is what used to bring it back. */
    await page.evaluate(() => autoSyncRecords());
    await page.waitForTimeout(120);
    check('IT DOES NOT COME BACK ON THE NEXT SYNC', await rows(page), []);
    await page.close();
  }

  console.log('\nA row the schedule does not ask for');
  {
    const { page, asked } = await boot(browser);
    await page.evaluate(() => {
      openRecModal();
      const set = (id, v) => { const el = document.getElementById(id);
                               el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
      set('rf-tarikh', '');
      set('rf-jenis', 'Penyemburan racun kulat dan serangga');
      set('rf-racun', 'Keyed by hand');
      set('rf-plot', 'B2');
      set('rf-batch', '');
      set('rf-qty', '');
      saveRec();
    });
    await page.waitForTimeout(120);
/* A hand-keyed chemical is drawn with the round in front of it now -- see
   "A round is the Nth the plot does, not the week it falls in". The row and
   what was keyed into it are what this is about, so the chemical is matched
   by what was typed rather than by the whole cell. */
    checkTrue('it is on the list',
              (await rows(page)).some((c) => c.includes('Keyed by hand')));

    asked.length = 0;
    await page.evaluate(() => {
      const r = [...document.querySelectorAll('#rec-body tr')]
        .find((tr) => tr.children.length > 3 && /Keyed by hand/.test(tr.textContent));
      r.querySelector('.btn-danger').click();
    });
    await page.waitForTimeout(150);
    checkFalse('the confirm says nothing about the schedule, because it is not on it',
               /SCHEDULE/i.test(asked[0] || ''));
    check('…and it is deleted', await rows(page), []);
    await page.close();
  }

  console.log('\nOne plot’s tick, not the whole week’s');
  {
    const { page } = await boot(browser);
    await planAndSync(page, 'B1', 'Antracol');
    await page.evaluate(() => {
      const n = getNursery(), m = getMonth(), s = getState(n, m);
      const w = weekKeys(n, m, 'W')[0];
      s.pd[w].B2 = Object.assign({}, s.pd[w].B2, { P: 1 });
      autoSyncRecords();
    });
    await page.waitForTimeout(120);
    check('both plots are planned', (await rows(page)).length, 2);

    await page.evaluate(() => {
      const r = [...document.querySelectorAll('#rec-body tr')]
        .find((tr) => tr.children.length > 3 && /B1/.test(tr.children[2].textContent));
      r.querySelector('.btn-danger').click();
    });
    await page.waitForTimeout(150);
    checkFalse('B1’s tick is cleared', await ticked(page, 'B1'));
    checkTrue('…and B2’s is NOT — the same week, a different plot',
              await ticked(page, 'B2'));
    await page.evaluate(() => autoSyncRecords());
    await page.waitForTimeout(120);
    check('…so B2’s row survives the next sync', (await rows(page)).length, 1);
    await page.close();
  }

  console.log('\nA record somebody added by hand');
  {
    /* It used to be thrown away: the sync replaced the nursery's rows with
       the schedule's, and a row nobody scheduled was not among them. B3-R and
       B4-R vanished between one page load and the next. */
    const { page } = await boot(browser);
    await planAndSync(page, 'B1', 'Antracol');
    await page.evaluate(() => {
      openRecModal();
      const set = (id, v) => { const el = document.getElementById(id);
                               el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
      /* IT CARRIES A WORK DATE, and that is not decoration: a row with no
         date is work nobody did, so its quantity reads 0 whatever was keyed
         (*"没有日期的就是当作没做 没做=0"*). This used to key an empty date
         and then ask for 4,755 back, which is the page obeying the office
         and the check calling it a fault. */
      set('rf-tarikh', '2026-11-04'); set('rf-jenis', 'Merumput');
      set('rf-racun', 'Keyed by hand'); set('rf-plot', 'B3');
      set('rf-batch', '268'); set('rf-qty', '4755');
      saveRec();
    });
    await page.waitForTimeout(120);
/* A hand-keyed chemical is drawn with the round in front of it now -- see
   "A round is the Nth the plot does, not the week it falls in". The row and
   what was keyed into it are what this is about, so the chemical is matched
   by what was typed rather than by the whole cell. */
    checkTrue('it is on the list',
              (await rows(page)).some((c) => c.includes('Keyed by hand')));

    await page.evaluate(() => autoSyncRecords());
    await page.waitForTimeout(120);
    checkTrue('IT IS STILL THERE AFTER A SYNC',
              (await rows(page)).some((c) => c.includes('Keyed by hand')));
    const kept = await page.evaluate(() => {
      const r = [...document.querySelectorAll('#rec-body tr')]
        .find((tr) => tr.children.length > 3 && /Keyed by hand/.test(tr.textContent));
      return r ? [...r.children].slice(2, 5).map((td) => td.textContent.replace(/\s+/g, ' ').trim()) : null;
    });
    check('…with what was keyed into it', kept, ['B3', '268', '4,755']);
    await page.close();
  }

  console.log('\nA chemical changed by hand');
  {
    const { page } = await boot(browser);
    await planAndSync(page, 'B1', 'Antracol');
    await page.evaluate(() => {
      const r = [...document.querySelectorAll('#rec-body tr')]
        .find((tr) => tr.children.length > 3 && /Antracol/.test(tr.textContent));
      r.querySelector('.btn:not(.btn-danger):not(.btn-check)').click();
      document.getElementById('rf-racun').value = 'Round 3: Monex 200mL + Activator 15mL';
      saveRec();
    });
    await page.waitForTimeout(120);
    check('the change is on the list', await rows(page),
          ['Round 3: Monex 200mL + Activator 15mL']);

    await page.evaluate(() => autoSyncRecords());
    await page.waitForTimeout(120);
    check('IT IS STILL THE CHANGE AFTER A SYNC — and the schedule\u2019s wording '
        + 'is not put back beside it', await rows(page),
          ['Round 3: Monex 200mL + Activator 15mL']);
    await page.close();
  }

  console.log('\nA chemical changed on the SCHEDULE');
  {
    const { page } = await boot(browser);
    await planAndSync(page, 'B1', 'Antracol');
    await planAndSync(page, 'B1', 'Becker');
    const r = await rows(page);
    check('the row follows the schedule…', r, ['Round 1: Becker 50gm']);
    checkFalse('…and the old chemical is not left beside it',
               r.some((x) => /Antracol/.test(x)));
    await page.close();
  }

  console.log('\nWhat was filled in survives the schedule changing');
  {
    const { page } = await boot(browser);
    await planAndSync(page, 'B1', 'Antracol');
    await page.evaluate(() => {
      const row = [...document.querySelectorAll('#rec-body tr')]
        .find((tr) => tr.children.length > 3 && /Antracol/.test(tr.textContent));
      row.querySelector('.btn:not(.btn-danger):not(.btn-check)').click();
      /* The date as well, for the reason the section above gives: a row
         with none reads 0 however much was keyed into it. */
      document.getElementById('rf-tarikh').value = '2026-11-04';
      document.getElementById('rf-batch').value = '268';
      document.getElementById('rf-qty').value = '4755';
      saveRec();
    });
    await page.waitForTimeout(120);
    await planAndSync(page, 'B1', 'Becker');
    const cells = await page.evaluate(() => {
      const r = [...document.querySelectorAll('#rec-body tr')]
        .find((tr) => tr.children.length > 3 && /Becker/.test(tr.textContent));
      return r ? [...r.children].slice(2, 5).map((td) => td.textContent.replace(/\s+/g, ' ').trim()) : null;
    });
    check('the batch and the quantity are still on the row', cells, ['B1', '268', '4,755']);
    await page.close();
  }

  console.log('\nChecking a row, and unchecking it again');
  {
    /* Anybody could tick a row and only an admin could untick it, so one
       mis-click locked the row until somebody with the module admin tick
       could be found. A one-way button is not a lock, it is a trap. */
    const { page, asked } = await boot(browser);
    await planAndSync(page, 'B1', 'Antracol');

    const btns = () => page.evaluate(() => {
      const r = [...document.querySelectorAll('#rec-body tr')]
        .find((tr) => tr.children.length > 3 && /Antracol/.test(tr.textContent));
      return r ? [...r.lastElementChild.querySelectorAll('.btn, .rec-checked-badge')]
        .map((b) => b.textContent.replace(/\s+/g, ' ').trim()) : null;
    });
    const isChecked = () => page.evaluate(() =>
      /Checked/.test(document.querySelector('#rec-body').textContent));
    /* CHECKING MOVES THE ROW, so this section has to follow it. Checked is
       the office agreeing the row, which is exactly what Pending means a
       row is still waiting for — so the row leaves that tab the moment it
       is pressed, the same way an answered chip leaves the audit board,
       and the counts on the two tabs move with it. Uncheck is then one tab
       along rather than one press, which is the cost of it. */
    const openTab = (w) => page.evaluate((x) => {
      const b = document.getElementById('recsec-btn-' + x); if (b) b.click();
    }, w);

    await openTab('pending');
    await page.waitForTimeout(120);
    check('an unchecked row offers Check, Edit and Del',
          await btns(), ['✓ Check', 'Edit', 'Del']);

    await page.evaluate(() => {
      const r = [...document.querySelectorAll('#rec-body tr')]
        .find((tr) => tr.children.length > 3 && /Antracol/.test(tr.textContent));
      r.querySelector('.btn-check').click();
    });
    await page.waitForTimeout(120);
    check('the row LEAVES Pending the moment it is checked', await btns(), null);
    await openTab('approved');
    await page.waitForTimeout(120);
    checkTrue('it checks', await isChecked());
    /* THE WAY BACK IS THE CHIP ITSELF, which is what stops it being a dead
       end. It was an `Uncheck` icon button of this table's own; the office
       asked for one look across the five sheets — *"我要和work record一样"* —
       so a checked row now wears the shared green ✓ CHECKED, and pressing
       THAT is what unchecks. The check asks for one control that undoes it,
       rather than for the word, and the press below finds it the same way —
       looking for /Uncheck/ found nothing and took the harness down on a
       `.click` of undefined, with everything under it unasked. */
    /* THE CHIP SITS IN THE STATUS COLUMN since the Work Records redesign,
       and pressing it still unchecks. */
    checkTrue('…AND THE CHIP IS THE WAY BACK, not a dead end',
              await page.evaluate(() => {
                const r = [...document.querySelectorAll('#rec-body tr')]
                  .find((tr) => tr.children.length > 3 && /Antracol/.test(tr.textContent));
                const c = r && r.querySelector('td.rc-status .rec-checked-badge');
                return !!c && /CHECKED/i.test(c.textContent)
                  && /toggleChecked/.test(c.getAttribute('onclick') || '');
              }));

    asked.length = 0;
    await page.evaluate(() => {
      const r = [...document.querySelectorAll('#rec-body tr')]
        .find((tr) => tr.children.length > 3 && /Antracol/.test(tr.textContent));
      r.querySelector('.rec-checked-badge').click();
    });
    await page.waitForTimeout(120);
    checkTrue('it asks first, saying what unchecking undoes',
              /back to unchecked/i.test(asked[0] || ''));
    /* Unchecking gives the QUANTITY back to the batch report. It no longer
       says the sync will fill the date and batch in again, because it will
       not: the field fills an empty cell and never writes over a full one. */
    checkTrue('…including that the quantity goes back to being read live',
              /read live from the batch report/i.test(asked[0] || ''))
    checkFalse('AND IT IS UNCHECKED', await isChecked());
    await openTab('pending');
    await page.waitForTimeout(120);
    check('…and it is back on Pending, with the three buttons it started with',
          await btns(), ['✓ Check', 'Edit', 'Del']);
    await page.close();
  }

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
