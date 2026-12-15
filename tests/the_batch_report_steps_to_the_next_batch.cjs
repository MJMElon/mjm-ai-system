/* ‹ BATCH: 283 › — stepping between batches without closing the report.

   The office: "在batch: xxx 的左右两边加上 < batch: xxx > 我可以左右切换batch
   不需要一直关掉".

   WHAT THIS IS REALLY ABOUT IS THE UNSAVED GUARD. This report is eight tabs
   deep and every one of them can be half keyed, so an arrow that set
   window.location would throw a morning's counting away without a word --
   which is the one thing this page already has a dialog for. Stepping is
   LEAVING, so it goes through the same closeBatchRecord the X goes through,
   and sections 3 and 4 are that.

   THE ORDER IS THE LIST'S OWN and is handed over, never worked out again on
   the report. Section 1 drives the REAL renderLedgerTable over twenty
   batches -- more than one page -- because the one thing a fixture of five
   cannot see is whether the arrows stop at the page boundary, which is the
   thing they must not do.

   Section 5 is the trap the destination variable creates: press ‹, say Stay,
   then press X. The X must still go to the LIST.

   Run: NODE_PATH=/opt/node-tools/node_modules node tests/the_batch_report_steps_to_the_next_batch.cjs
   with `python3 -m http.server 8777` serving the repository root.          */
const { chromium } = require('playwright');

const HOST = 'http://localhost:8777';
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
const checkTrue = (name, got) => check(name, !!got, true);
/* Every reader answers a SENTENCE where the thing is not there, so the
   previous build fails by name instead of taking the harness down with it
   and leaving every check underneath unasked. */
const safe = async (name, fn, fallback) => {
  try { return await fn(); }
  catch (e) { fail++; console.log('  FAIL ' + name + '  -> threw: ' + e.message); return fallback; }
};

// Twenty batches: PAGE_SIZE on the list is 15, so page one cannot hold them.
const NAMES = Array.from({ length: 20 }, (_, i) => String(270 + i));
const FIXTURE = NAMES.map((n, i) => ({
  batch_name: n, breed_name: 'AA HYBRIDA 1S',
  transaction_date: '2026-01-05', created_at: '2026-01-05T02:00:00.000Z',
  plantedOn: '2026-01-07', actualPlanted: 10000, cullRate: 0,
  progressPct: 50, progressText: 'Halfway', stageName: 'Pre-Nursery',
  stageColor: '#6aa83c', rejectedStages: [], toCheck: [],
  hasRejection: false, isCompleted: false, quantity_change: 10000,
  _i: i
}));

const SEEDS_ROW = (b) => ({
  id: 'sr-' + b, batch_name: b, transaction_type: 'Seeds_Received',
  breed_name: 'AA HYBRIDA 1S', quantity_change: 10000, plot_name: 'Pre-Nursery',
  transaction_date: '2026-01-05', created_at: '2026-01-05T02:00:00.000Z',
  workers: 4, remark: 'Supplier: AAR. MPOB: 123-456'
});

process.on('unhandledRejection', e => {
  fail++; console.log('  FAIL  unhandled: ' + (e && e.message || e));
});

(async () => {
  let browser;
  try {
  browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  page.on('pageerror', e => { if (!/MJMReview|Tailwind/.test(e.message)) console.log('  [page error] ' + e.message); });

  await page.addInitScript((rows) => {
    /* A SEEDS ROW FOR EVERY BATCH ON THE LIST. With only the one being
       opened, the very next report finds nothing, alerts "Batch record not
       found" and bounces to the list -- so a step that worked read as a
       step that went to the list, which is the fault this file is about. */
    window.__SEEDS = rows;
    window.__READS = [];
    /* EVERY READ ANSWERS INSTANTLY UNLESS A SECTION SAYS OTHERWISE. A stub
       with no latency cannot see the fault section 7c is about — seven
       questions asked one after another and seven asked together take the
       same nought milliseconds — so `__READ_MS` puts the nursery signal
       back in. `maybeSingle` waits too: three of the seed audit's four
       reads come back that way, and a chain with three free links is not
       the chain. */
    function makeQuery(table) {
      const st = { filters: {}, table: table };
      const rows = () => st.filters.transaction_type === 'Seeds_Received'
        ? window.__SEEDS.filter(r => !st.filters.batch_name || r.batch_name === st.filters.batch_name)
        : [];
      const slow = (out) => {
        const ms = Number(window.__READ_MS) || 0;
        return ms ? new Promise(r => setTimeout(() => r(out), ms)) : Promise.resolve(out);
      };
      const res = () => {
        window.__READS.push(st.table + (st.filters.transaction_type ? ':' + st.filters.transaction_type : ''));
        return slow({ data: rows(), error: null });
      };
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => res().then(a, b);
        if (p === 'eq') return (c, v) => { st.filters[c] = v; return q; };
        // Not recorded, as it never has been — only delayed.
        if (p === 'maybeSingle' || p === 'single') return () => slow({ data: rows()[0] || null, error: null });
        return () => q;
      } });
      return q;
    }
    const user = { id: 'u1', email: 'tester@mjmnursery.com' };
    window.supabase = { createClient: () => ({
      from: makeQuery,
      rpc: () => Promise.resolve({ data: [], error: null }),
      auth: {
        getUser: async () => ({ data: { user }, error: null }),
        getSession: async () => ({ data: { session: { user } }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signOut: async () => ({ error: null })
      },
      storage: { from: () => ({
        upload: async () => ({ data: { path: 'x' }, error: null }),
        getPublicUrl: () => ({ data: { publicUrl: 'http://x/y.jpg' } }),
        remove: async () => ({ error: null })
      }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }),
      removeChannel: () => {}
    }) };
  }, NAMES.concat(['290']).map(SEEDS_ROW));   // 290 is a report off the list

  await page.route('**/shared_access.js', r => r.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user')   return () => ({ id: 'u1', email: 'tester@mjmnursery.com', full_name: 'Tester' });
      if (k === 'load')   return async () => true;
      if (k === 'perms' || k === 'profile') return () => ({});
      if (k === 'normalize') return (x) => x || {};
      if (k === 'then')   return undefined;
      return () => true;
    } });`
  }));
  await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ status: 200, body: '' }));
  await page.route('**/cdn.jsdelivr.net/**',    r => r.fulfill({ status: 200, body: '' }));
  await page.route('**://*.supabase.co/**',     r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));

  const detailUrl = (b) => `${HOST}/operation/operation_batch_detail.html?id=${b}`;

  /* A BUILD WITH NO stepBatch MUST STILL BE ASKED THE REST OF THE FILE.
     Waiting for it bare is a 30-second throw that takes the harness down and
     leaves sections 4, 5 and 6 unasked — the trap this codebase already has
     a heading about. So the wait is swallowed and every later check fails by
     NAME instead. */
  async function openReport(b) {
    await page.goto(detailUrl(b), { waitUntil: 'load' });
    try {
      await page.waitForFunction(() => typeof window.closeBatchRecord === 'function', { timeout: 20000 });
    } catch (_) { /* the page is broken; the checks below will say so */ }
    await page.waitForTimeout(400);     // the load handler wraps the save functions
  }

  const guard = async (fn, whenGone) => {
    try { return await fn(); }
    catch (e) { return /context was destroyed|Execution context/i.test(e.message) ? whenGone : 'threw: ' + e.message; }
  };
  const arrows = () => guard(() => page.evaluate(() => {
    const one = (id) => {
      const el = document.getElementById(id);
      if (!el) return 'no such button';
      return { shown: !el.classList.contains('hidden'), disabled: !!el.disabled, title: el.title };
    };
    return { prev: one('batch-prev'), next: one('batch-next') };
  }), { prev: 'the page navigated', next: 'the page navigated' });
  const titleText = () => guard(() => page.evaluate(() =>
    (document.getElementById('window-title') || {}).textContent || 'no title'), 'the page navigated');
  const modalOpen = () => guard(() => page.evaluate(() => {
    const m = document.getElementById('unsaved-modal');
    return m ? !m.classList.contains('hidden') : 'no modal';
  }), 'the page navigated');
  const here = () => { const u = new URL(page.url()); return (u.pathname.split('/').pop()) + (u.search || ''); };

  /* ── 1. the list hands the order over ──────────────────────────────── */
  console.log('\n1. the LIST hands over the order it drew\n');

  await page.goto(`${HOST}/operation/operation_batch_record.html`, { waitUntil: 'load' });
  await safe('the list page is up', () =>
    page.waitForFunction(() => typeof window.openBatchDetail === 'function', { timeout: 15000 }));

  const drawn = await safe('the real renderLedgerTable draws the fixture', async () => {
    return page.evaluate((rows) => {
      masterBatches = rows;              // script-scope let, reachable here
      currentListTab = 'active';
      currentPage = 1;
      renderLedgerTable();
      return document.querySelectorAll('#ledger-body tr').length;
    }, FIXTURE);
  }, 0);
  checkTrue('it draws ONE page of rows, not all twenty', drawn > 0 && drawn < 20);

  /* Read back in the SAME evaluate as the press: openBatchDetail writes the
     state and then sets location, and the navigation only starts after this
     task ends — so this is what it handed over, read on the page that wrote
     it rather than across a page load. */
  const handed = await safe('openBatchDetail hands the order over', () =>
    page.evaluate(() => {
      openBatchDetail('275');
      return JSON.parse(sessionStorage.getItem('mjm_batchlist_state') || 'null');
    }), null);

  check('the order is the WHOLE filtered list, not the page drawn',
    handed && handed.order, NAMES);
  check('…and the page size comes with it, so a step can work out its page',
    handed && handed.pageSize, 15);

  /* The batch is on page one, so nothing about the remembered spot moves. */
  check('the tab and page it was left on are still remembered',
    handed && [handed.tab, handed.page], ['active', 1]);

  /* That press started a navigation. Let it land before section 2 goes
     anywhere, or the next goto is ERR_ABORTED and the whole file stops. */
  await page.waitForURL(/operation_batch_detail/, { timeout: 15000 }).catch(() => {});

  /* ── 2. the arrows ─────────────────────────────────────────────────── */
  console.log('\n2. ‹ and › on the title, and they CLAMP\n');

  await openReport('275');
  check('the report opens on the batch that was pressed', await titleText(), 'Batch: 275');

  let a = await arrows();
  check('both arrows are shown in the middle of the list',
    [a.prev.shown, a.next.shown], [true, true]);
  check('neither is dimmed there',
    [a.prev.disabled, a.next.disabled], [false, false]);
  check('and each says which batch it goes to',
    [a.prev.title, a.next.title],
    ['Previous batch — 274', 'Next batch — 276']);

  await openReport(NAMES[0]);
  a = await arrows();
  check('on the FIRST batch ‹ is dimmed and still there',
    [a.prev.shown, a.prev.disabled], [true, true]);
  check('…and says so rather than naming a batch', a.prev.title,
    'This is the first batch on the list');
  check('…while › is live', a.next.disabled, false);

  await openReport(NAMES[NAMES.length - 1]);
  a = await arrows();
  check('on the LAST batch › is dimmed and still there',
    [a.next.shown, a.next.disabled], [true, true]);
  check('…and ‹ is live', a.prev.disabled, false);

  /* IT DOES NOT WRAP. Pressing a dimmed arrow must change nothing at all --
     the disabled attribute is the paint, and stepBatch is the gate. */
  await safe('a press past the end is refused', () => page.evaluate(() => stepBatch(1)));
  await page.waitForTimeout(400);
  check('the last batch does not roll round to the first', here(),
    'operation_batch_detail.html?id=' + NAMES[NAMES.length - 1]);

  /* A report nobody opened from the list has nothing to step through. */
  await page.evaluate(() => { try { sessionStorage.removeItem('mjm_batchlist_state'); } catch (_) {} });
  await openReport('290');
  a = await arrows();
  check('a report opened cold draws NO arrows at all',
    [a.prev.shown, a.next.shown], [false, false]);

  /* ── 3. a clean report steps straight there ────────────────────────── */
  console.log('\n3. a clean report steps straight to the next batch\n');

  await page.evaluate((order) => {
    sessionStorage.setItem('mjm_batchlist_state',
      JSON.stringify({ tab: 'active', page: 1, scrollY: 0, order, pageSize: 15 }));
  }, NAMES);
  await openReport('275');

  await safe('› navigates', async () => {
    await Promise.all([
      page.waitForURL(/id=276/, { timeout: 15000 }),
      page.evaluate(() => stepBatch(1))
    ]);
  });
  check('› goes to the next batch on the list, not back to the list',
    here(), 'operation_batch_detail.html?id=276');

  await safe('the report is up again', () =>
    page.waitForFunction(() => typeof window.stepBatch === 'function', { timeout: 15000 }));
  await page.waitForTimeout(300);
  await safe('‹ navigates', async () => {
    await Promise.all([
      page.waitForURL(/id=275/, { timeout: 15000 }),
      page.evaluate(() => stepBatch(-1))
    ]);
  });
  check('‹ goes back to the one before', here(), 'operation_batch_detail.html?id=275');

  /* Stepping past the fifteenth is a page the list was never on, so the
     remembered page has to move with it or closing lands somewhere else. */
  await page.evaluate((order) => {
    sessionStorage.setItem('mjm_batchlist_state',
      JSON.stringify({ tab: 'active', page: 1, scrollY: 480, order, pageSize: 15 }));
  }, NAMES);
  await openReport(NAMES[14]);            // the 15th, last on page one
  await safe('stepping over the page boundary', async () => {
    await Promise.all([
      page.waitForURL(new RegExp('id=' + NAMES[15]), { timeout: 15000 }),
      page.evaluate(() => stepBatch(1))
    ]);
  });
  const moved = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem('mjm_batchlist_state') || 'null'));
  check('the remembered page follows the batch over the boundary',
    moved && moved.page, 2);
  check('…and the remembered scroll is dropped, being about the old page',
    moved && moved.scrollY, 0);

  /* ── 4. stepping is LEAVING, so the guard runs ─────────────────────── */
  console.log('\n4. a half-keyed tab is not thrown away by an arrow\n');

  await page.evaluate((order) => {
    sessionStorage.setItem('mjm_batchlist_state',
      JSON.stringify({ tab: 'active', page: 1, scrollY: 0, order, pageSize: 15 }));
  }, NAMES);
  await openReport('275');

  check('nothing is unsaved to begin with',
    await page.evaluate(() => window._dirtyTabNames()), []);
  await page.fill('#f-dono', '014940');
  await page.waitForTimeout(250);
  checkTrue('typing a delivery note makes a tab unsaved',
    (await page.evaluate(() => window._dirtyTabNames())).length > 0);

  await safe('pressing ›', () => page.evaluate(() => stepBatch(1)));
  await page.waitForTimeout(700);       // the presses add up for a moment first
  check('› ASKS rather than navigating', await modalOpen(), true);
  check('…and the report has not moved', here(), 'operation_batch_detail.html?id=275');

  /* Leave takes the step, not the way out to the list -- that is the whole
     reason the destination is remembered rather than passed as an argument,
     because the dialog comes back through closeBatchRecord() with none. */
  await safe('Leave', async () => {
    await Promise.all([
      page.waitForURL(/id=276/, { timeout: 15000 }),
      page.evaluate(() => {
        document.querySelectorAll('#unsaved-modal-list .unsaved-row')
                .forEach(r => r.setAttribute('data-choice', 'drop'));
        window.confirmCloseBatchRecord();
      })
    ]);
  });
  check('Leave goes to the NEXT BATCH, not back to the list',
    here(), 'operation_batch_detail.html?id=276');

  /* ── 5. the trap: a step offered, cancelled, then the X ────────────── */
  console.log('\n5. a step cancelled must not become the way out\n');

  await openReport('275');
  await page.fill('#f-dono', '014940');
  await page.waitForTimeout(250);
  await safe('pressing › then Stay', async () => {
    await page.evaluate(() => stepBatch(1));
    await page.waitForTimeout(700);     // past the quiet period, so the dialog is really up
    await page.evaluate(() => window.closeUnsavedModal());
    await page.waitForTimeout(150);
  });
  check('Stay leaves the report where it was', here(),
    'operation_batch_detail.html?id=275');

  await safe('then pressing X and leaving', async () => {
    await Promise.all([
      page.waitForURL(/operation_batch_record/, { timeout: 15000 }),
      page.evaluate(() => {
        window.closeBatchRecord(null);
        document.querySelectorAll('#unsaved-modal-list .unsaved-row')
                .forEach(r => r.setAttribute('data-choice', 'drop'));
        window.confirmCloseBatchRecord();
      })
    ]);
  });
  check('X goes to the LIST, not to the batch the cancelled arrow named',
    here(), 'operation_batch_record.html');

  /* ── 6. the stage the list was dropping ────────────────────────────── */
  console.log('\n6. openBatchDetail no longer drops the stage\n');

  await safe('the list page is up', () =>
    page.waitForFunction(() => typeof window.openBatchDetail === 'function', { timeout: 15000 }));
  await safe('opening a To Do row', async () => {
    await Promise.all([
      page.waitForURL(/operation_batch_detail/, { timeout: 15000 }),
      page.evaluate(() => openBatchDetail('281', 'cull_3'))
    ]);
  });
  check('the stage reaches the report', here(),
    'operation_batch_detail.html?id=281&stage=cull_3');

  /* ── 7. pressing ‹ many times in a row ─────────────────────────────── */
  console.log('\n7. the presses add up, and the page is read ONCE\n');

  /* Every main-frame navigation, so "four presses, one load" is counted
     rather than inferred from where it ended up. */
  const navs = [];
  page.on('framenavigated', f => { if (f === page.mainFrame()) navs.push(f.url()); });

  await page.evaluate((order) => {
    sessionStorage.setItem('mjm_batchlist_state',
      JSON.stringify({ tab: 'active', page: 1, scrollY: 0, order, pageSize: 15 }));
  }, NAMES);
  await openReport('275');                      // index 5

  navs.length = 0;
  /* THE FIRST PRESS IS A REAL CLICK, with the rest sent straight after.
     A real click proves the veil does not block the arrow — the header
     paints over it, which is the whole point — and it has to go FIRST
     because Playwright's own actionability wait is longer than the quiet
     period, so a click sent last lands on the page that has already
     started loading. */
  await safe('a real click on ‹', () => page.click('#batch-prev', { timeout: 8000 }));
  await safe('three more presses straight after', () => page.evaluate(() => {
    stepBatch(-1); stepBatch(-1); stepBatch(-1);
  }));

  /* INSTANT, before anything is read: the title names where the presses
     have got to, and the veil covers the batch being left. */
  check('the title already names the batch pressed to', await titleText(), 'Batch: 271');
  check('…and the veil is up over the one being left',
    await guard(() => page.evaluate(() => {
      const v = document.getElementById('batch-loading');
      return v ? (v.style.display !== 'none') : 'no veil';
    }), 'the page navigated'), true);
  check('…saying which batch is coming',
    await guard(() => page.evaluate(() =>
      (document.getElementById('bl-batch') || {}).textContent || 'no span'), 'the page navigated'),
    'batch 271');
  a = await arrows();
  check('…and the arrows read from THERE, not from the batch on screen',
    [a.prev.title, a.next.title],
    ['Previous batch — 270', 'Next batch — 272']);
  check('nothing has been read yet', navs.length, 0);

  await safe('the one load', () =>
    page.waitForURL(/id=271/, { timeout: 15000 }));
  check('four presses land four batches back', here(),
    'operation_batch_detail.html?id=271');
  check('…in ONE page load, not four', navs.length, 1, navs);

  /* It still clamps while they add up — four presses with two batches left
     stop at the first, rather than running off the end of the list. */
  await openReport(NAMES[1]);                   // the second batch
  await safe('four presses with two batches left', () => page.evaluate(() => {
    stepBatch(-1); stepBatch(-1); stepBatch(-1); stepBatch(-1);
  }));
  check('the title stops at the first batch', await titleText(), 'Batch: ' + NAMES[0]);
  await safe('…and goes there', () =>
    page.waitForURL(new RegExp('id=' + NAMES[0]), { timeout: 15000 }));
  check('…and that is where it lands', here(),
    'operation_batch_detail.html?id=' + NAMES[0]);

  /* STAY PUTS THE PRESSES BACK. The screen was already naming the batch
     being pressed to; refusing to go means it has to name this one again. */
  await openReport('275');
  await page.fill('#f-dono', '014940');
  await page.waitForTimeout(250);
  await safe('two presses with a tab half keyed', async () => {
    await page.evaluate(() => { stepBatch(-1); stepBatch(-1); });
    await page.waitForTimeout(700);             // past the quiet period
  });
  check('it asks before going anywhere', await modalOpen(), true);
  check('…about the batch the presses reached', await titleText(), 'Batch: 273');

  await safe('Stay', async () => {
    await page.evaluate(() => window.closeUnsavedModal());
    await page.waitForTimeout(200);
  });
  check('Stay puts the title back to the batch really on screen',
    await titleText(), 'Batch: 275');
  check('…and takes the veil away',
    await guard(() => page.evaluate(() => {
      const v = document.getElementById('batch-loading');
      return v ? (v.style.display === 'none') : 'no veil';
    }), 'the page navigated'), true);
  a = await arrows();
  check('…and the arrows read from here again',
    [a.prev.title, a.next.title],
    ['Previous batch — 274', 'Next batch — 276']);
  check('and it did not go anywhere', here(),
    'operation_batch_detail.html?id=275');

  /* ── 7b. why it needed a loading screen at all ─────────────────────── */
  console.log('\n7b. a step does not read the whole ledger again\n');

  /* The office: "为什么需要loading？" — because NONE of the nine queries
     initDetail opens with is about the batch. They are every breed, tray,
     plot, Planted row, Transplanted row, 1st Culling, Stock Calibration and
     delivery order, and a step was downloading all of it again. */
  const readsHere = () => guard(() => page.evaluate(() =>
    (window.__READS || []).slice()), ['the page navigated']);

  await page.evaluate(() => { try { sessionStorage.removeItem('mjm_batch_walk_cache'); } catch (_) {} });
  await openReport('275');
  const cold = await readsHere();
  checkTrue('opening from the list reads the ledger', cold.length >= 5);

  await safe('one step', async () => {
    await Promise.all([
      page.waitForURL(/id=276/, { timeout: 15000 }),
      page.evaluate(() => stepBatch(1))
    ]);
  });
  await page.waitForTimeout(600);
  const warm = await readsHere();
  checkTrue('a step reads far less — the ledger came with it',
    Array.isArray(warm) && warm.length < cold.length, { cold: cold.length, warm: warm.length });
  /* NINE FEWER, which is exactly the nine that are not about the batch.
     Counted rather than named: the per-batch loaders further down the page
     read some of the same TABLES on their own account, so a check that
     forbade the table name would be forbidding work that has to happen. */
  const saved = (cold || []).length - (warm || []).length;
  console.log('       cold ' + (cold || []).length + ' reads, stepped ' + (warm || []).length + ' — ' + saved + ' saved');
  /* AT LEAST EIGHT FEWER ROUND TRIPS. Not exactly nine: the per-batch
     loaders further down the page differ a little between a cold open and a
     stepped one, so pinning the number would be pinning the fixture rather
     than the rule. The nine shared reads are what the drop is made of. */
  check('…by the shared reads that were never about the batch', saved >= 8, true);

  /* A RELOAD IS NOT A STEP. F5 is always the way to a fresh page, which is
     the one rule somebody can hold in their head about this. */
  await safe('reloading', () => page.reload({ waitUntil: 'load' }));
  await page.waitForTimeout(900);
  const reloaded = await readsHere();
  checkTrue('a reload reads the database again',
    Array.isArray(reloaded) && reloaded.length >= cold.length,
    { cold: cold.length, reloaded: (reloaded || []).length });

  /* ANY SAVE DROPS IT. The copy was taken before the save, so carrying it
     would put a ledger that is missing somebody's own keying onto the next
     batch. */
  await openReport('275');
  await safe('a save', () => page.evaluate(() => {
    window.__fakeSave = function () { window.showToast('Saved.', 'success'); };
    window._trackTabSave('__fakeSave', 1);
    window.__fakeSave();
  }));
  check('a save throws the carried ledger away',
    await guard(() => page.evaluate(() =>
      sessionStorage.getItem('mjm_batch_walk_cache')), 'the page navigated'), null);

  /* ── 7c. the questions go out TOGETHER ───────────────────────────── */
  console.log('\n7c. the batch is asked everything at once, not in a queue\n');

  /* The office, a third time: "能够顺滑嘛 不要一直load".
   *
   * COUNTING THE READS IS NOT MEASURING THE WAIT, and 7b above can only
   * count. The nine shared reads were one `Promise.all` — nine questions
   * and ONE round trip — so carrying them took the biggest payloads off
   * and barely moved the clock. What was left was a CHAIN: the seeds row,
   * the month lock, the planting report, the empty holes, the seed audit,
   * the double-tone figure and the transplant check, each awaited before
   * the next was asked, so the page waited for the signal seven times in
   * a row. That is the loading.
   *
   * So this section is the only one in the file that measures TIME, and
   * it is the only honest way to ask the office's question. Every read is
   * given a fixed latency and the veil is timed from the new document's
   * own navigation start — which leaves the 320ms the presses are
   * deliberately given out of it. One round trip is the answer; seven is
   * the fault. */
  /* 300ms a read, which is about what a bar of signal in a nursery costs.
     TWO ROUNDS IS THE LIMIT and one is the answer: measured, the page
     draws in one read plus about 105ms of parsing, so a build that waited
     for the signal even TWICE fails here. On the chain it was eight — a
     step measured 976ms at 120ms a read and would be 2.4 seconds at this
     one, which is the office's own "一直load". */
  const READ_MS = 300;
  const ROUNDS_ALLOWED = 2;

  await page.addInitScript((ms) => {
    window.__READ_MS = ms;
    /* Stamped from INSIDE the page, at document start, because with the
       chain fixed the veil can be gone before a test's own evaluate
       lands. performance.now() is measured from this document's
       navigation, so the number IS the load. */
    window.__VEIL_GONE = null;
    const tick = () => {
      const v = document.getElementById('batch-loading');
      if (v && v.style.display === 'none') { window.__VEIL_GONE = performance.now(); return; }
      if (performance.now() > 25000) return;
      setTimeout(tick, 5);
    };
    setTimeout(tick, 0);
  }, READ_MS);

  const veilMs = () => guard(() => page.evaluate(() => new Promise(r => {
    const t = setInterval(() => {
      if (window.__VEIL_GONE != null) { clearInterval(t); r(window.__VEIL_GONE); }
    }, 10);
    setTimeout(() => { clearInterval(t); r(null); }, 25000);
  })), null);

  await page.evaluate(() => { try { sessionStorage.removeItem('mjm_batch_walk_cache'); } catch (_) {} });
  await safe('a cold open with the signal back', () => openReport('275'));
  const coldMs = await veilMs();
  console.log('       a read takes ' + READ_MS + 'ms; ' + ROUNDS_ALLOWED + ' rounds is '
    + (READ_MS * ROUNDS_ALLOWED) + 'ms');
  console.log('       cold open: ' + (coldMs == null ? 'the veil never lifted' : Math.round(coldMs) + 'ms'));
  const under = (ms) => (ms == null ? 'the veil never lifted'
    : ms < READ_MS * ROUNDS_ALLOWED ? 'under ' + (READ_MS * ROUNDS_ALLOWED) + 'ms'
    : Math.round(ms) + 'ms');
  check('a cold open asks everything at once too',
    under(coldMs), 'under ' + (READ_MS * ROUNDS_ALLOWED) + 'ms');

  await safe('one step with the signal back', async () => {
    await Promise.all([
      page.waitForURL(/id=276/, { timeout: 20000 }),
      page.evaluate(() => stepBatch(1))
    ]);
  });
  const stepMs = await veilMs();
  console.log('       a step:    ' + (stepMs == null ? 'the veil never lifted' : Math.round(stepMs) + 'ms'));
  /* SEVEN SEQUENTIAL READS CANNOT PASS THIS. At 120ms each the chain is
     840ms before the page has drawn anything; one round trip is 120. */
  check('a step waits for the signal ONCE, not seven times',
    under(stepMs), 'under ' + (READ_MS * ROUNDS_ALLOWED) + 'ms');

  /* ── 8. the transition the office called a 转场 ────────────────────── */
  console.log('\n8. no NEW BATCH RECORD between batches\n');

  /* The page's own markup says "New Batch Record" with an empty form, and
     initDetail only corrects it after nine queries — so that was the screen
     between every batch. The inline script at the top of the page is what
     answers it, so this is read with the page still LOADING. */
  await page.addInitScript(() => {
    /* The stub answers in a millisecond, so the veil has already lifted
       before a test can look. A real read is a second or two — which is the
       whole of what the office was watching — so for this one navigation
       every query takes 1.5s. Same shape as the stub above it; only `then`
       is slow. */
    const SLOW = 1500;
    function makeSlowQuery() {
      const st = { filters: {} };
      const rows = () => st.filters.transaction_type === 'Seeds_Received'
        ? window.__SEEDS.filter(r => !st.filters.batch_name || r.batch_name === st.filters.batch_name)
        : [];
      const wait = (v) => new Promise(r => setTimeout(() => r(v), SLOW));
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => wait({ data: rows(), error: null }).then(a, b);
        if (p === 'eq') return (c, v) => { st.filters[c] = v; return q; };
        if (p === 'maybeSingle' || p === 'single')
          return () => wait({ data: rows()[0] || null, error: null });
        return () => q;
      } });
      return q;
    }
    const user = { id: 'u1', email: 'tester@mjmnursery.com' };
    window.supabase = { createClient: () => ({
      from: makeSlowQuery,
      rpc: () => Promise.resolve({ data: [], error: null }),
      auth: {
        getUser: async () => ({ data: { user }, error: null }),
        getSession: async () => ({ data: { session: { user } }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signOut: async () => ({ error: null })
      },
      storage: { from: () => ({
        upload: async () => ({ data: { path: 'x' }, error: null }),
        getPublicUrl: () => ({ data: { publicUrl: 'http://x/y.jpg' } }),
        remove: async () => ({ error: null })
      }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }),
      removeChannel: () => {}
    }) };
  });

  const early = await safe('reading the page mid-load', async () => {
    await page.goto(detailUrl('283'), { waitUntil: 'commit' });
    // The first moment the header exists at all — long before the nine
    // queries behind initDetail have answered.
    await page.waitForSelector('#window-title', { timeout: 15000 });
    return page.evaluate(() => ({
      title: (document.getElementById('window-title') || {}).textContent || '',
      veil: (() => {
        const v = document.getElementById('batch-loading');
        return v ? (getComputedStyle(v).display !== 'none') : 'no veil';
      })(),
      // The form IS there, under the veil, so nothing it measures is zero.
      bodyStillInFlow: !!document.getElementById('batch-body')
    }));
  }, { title: '(not read)', veil: '(not read)', bodyStillInFlow: '(not read)' });

  check('the title says which batch from the first frame', early.title, 'Batch: 283');
  check('…and the empty form is covered, not shown', early.veil, true);
  check('…but still in the flow, so nothing it measures is zero',
    early.bodyStillInFlow, true);

  } catch (e) {
    fail++; console.log('\n  FAIL  the run stopped early: ' + (e && e.message || e));
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
  console.log('\n' + (fail ? `FAILED  ${pass} passed, ${fail} failed` : `all correct  (${pass} checks)`));
  process.exit(fail ? 1 : 0);
})();
