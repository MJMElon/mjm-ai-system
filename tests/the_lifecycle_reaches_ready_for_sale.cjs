/* THE LIFECYCLE RING MOVES, AND IT COUNTS FROM THE DAY THE SEEDS CAME IN

   The office, over batch 226: "然后这个lifecycle status都不动".

   TWO FAULTS ON ONE CARD, and the second is why the first was never obvious:

   1. updateTracker is only ever called with 0, 1 or 2. Nothing anywhere
      calls it with 3, and the line where it would have said so reads
      "Ready for Sale (stage 3) will be triggered by the Audit module
      (future)". So every batch ever transplanted has sat on MAIN NURSERY
      for good.
   2. The REC line under it read `created_at`, the day somebody pressed
      Save, while the save beside it writes the day they KEYED. On batch
      226 that is 02 Jan 2025 against 12 Jul 2026 -- eighteen months -- so
      the card called a 23-month-old batch five months old. 22 of the 61
      batches in the ledger have a keyed date that differs from the day it
      was saved.

   WHAT LIGHTS THE LAST NODE IS THE COMPANY'S OWN RULE, read out of
   shared_stock_analysis.js rather than copied: 10 months old OR 1.5 m
   tall. Section 4 is the control for that -- a batch that is neither must
   NOT light, or every check above it passes on a ring that is simply
   always green.

   Run: NODE_PATH=/opt/node-tools/node_modules node tests/the_lifecycle_reaches_ready_for_sale.cjs
   with `python3 -m http.server 8777` serving the repository root.        */
const { chromium } = require('playwright');
const fs = require('fs');

const HOST = 'http://localhost:8777';
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
process.on('unhandledRejection', e => {
  fail++; console.log('  FAIL  unhandled: ' + (e && e.message || e));
});

const day = (back) => {
  const d = new Date(Date.now() - back * 86400000);
  return d.toISOString().slice(0, 10);
};

/* keyed is the day Tab 1 was filled in; saved is the day somebody pressed
   Save. The office's batch 226 is eighteen months apart. */
const SEEDS = (b, keyed, saved) => ({
  id: 'sr-' + b, batch_name: b, transaction_type: 'Seeds_Received',
  breed_name: 'AA HYBRIDA 1S', quantity_change: 10000, plot_name: 'Pre-Nursery',
  transaction_date: keyed, created_at: (saved || keyed) + 'T02:00:00.000Z',
  workers: 4, remark: 'Supplier: AAR. MPOB: 123-456'
});

const HEIGHT = (b, plot, cm, d) => ({
  plot: plot, batch: b, sample_1: cm, sample_2: cm, sample_3: cm, date: d || day(3)
});

(async () => {
  let browser;
  try {
    browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
    const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
    page.on('pageerror', e => { fail++; console.log('  FAIL  page error: ' + e.message); });

    await page.addInitScript(({ seeds, heights, transplanted, heightsFail }) => {
      window.__SEEDS = seeds;
      window.__HEIGHTS = heights;
      window.__TRANSPLANTED = transplanted;
      window.__HEIGHTS_FAIL = heightsFail;
      function makeQuery(table) {
        const st = { filters: {}, table: table };
        const rows = () => {
          if (table === 'audit_height_records') {
            return window.__HEIGHTS.filter(r => !st.filters.batch || r.batch === st.filters.batch);
          }
          if (table !== 'shared_inventory_logs') return [];
          const t = st.filters.transaction_type;
          if (t === 'Seeds_Received') {
            return window.__SEEDS.filter(r => !st.filters.batch_name || r.batch_name === st.filters.batch_name);
          }
          /* The transplant check is an `in`, not an `eq`, so it arrives with
             no transaction_type filter set — the one read that decides
             whether the ring ever leaves Pre-Nursery. */
          if (!t && window.__TRANSPLANTED) {
            return [{ id: 't1', batch_name: st.filters.batch_name, transaction_type: 'Transplanted' }];
          }
          return [];
        };
        const out = () => (table === 'audit_height_records' && window.__HEIGHTS_FAIL)
          ? { data: null, error: { message: 'permission denied for table audit_height_records' } }
          : { data: rows(), error: null };
        const q = new Proxy({}, { get(_, p) {
          if (p === 'then') return (a, b) => Promise.resolve(out()).then(a, b);
          if (p === 'eq') return (c, v) => { st.filters[c] = v; return q; };
          if (p === 'maybeSingle' || p === 'single') return () => Promise.resolve({ data: rows()[0] || null, error: null });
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
    }, { seeds: [], heights: [], transplanted: true, heightsFail: false });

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

    /* Every reader is guarded. On a build with no _readyForSale the ring
       simply stops where it always did, and each check has to say so BY
       NAME rather than the file dying with the rest unasked. */
    const guard = async (fn, whenGone) => {
      try { return await fn(); } catch (e) { return whenGone + ' (' + e.message.split('\n')[0] + ')'; }
    };

    async function openBatch(b, opts) {
      opts = opts || {};
      await page.evaluate((o) => {
        window.__SEEDS = o.seeds;
        window.__HEIGHTS = o.heights;
        window.__TRANSPLANTED = o.transplanted;
        window.__HEIGHTS_FAIL = o.heightsFail;
      }, {
        seeds: opts.seeds || [], heights: opts.heights || [],
        transplanted: opts.transplanted !== false, heightsFail: !!opts.heightsFail
      }).catch(() => {});
      await page.addInitScript((o) => {
        window.__SEEDS = o.seeds; window.__HEIGHTS = o.heights;
        window.__TRANSPLANTED = o.transplanted; window.__HEIGHTS_FAIL = o.heightsFail;
      }, {
        seeds: opts.seeds || [], heights: opts.heights || [],
        transplanted: opts.transplanted !== false, heightsFail: !!opts.heightsFail
      });
      await page.goto(`${HOST}/operation/operation_batch_detail.html?id=${b}`, { waitUntil: 'load' });
      try {
        await page.waitForFunction(() => {
          const el = document.getElementById('node-mn');
          return el && !el.classList.contains('prog-node-locked');
        }, { timeout: 15000 });
      } catch (_) { /* the checks below say so */ }
      await page.waitForTimeout(500);
    }

    /* Which node the ring is standing on, read off the classes the page
       itself writes — never off a variable, because what the office is
       looking at is the picture. */
    const ringAt = () => guard(() => page.evaluate(() => {
      const names = ['received', 'pn', 'mn', 'sale'];
      const state = names.map(n => {
        const el = document.getElementById('node-' + n);
        if (!el) return 'missing';
        if (el.classList.contains('prog-node-active')) return 'active';
        if (el.classList.contains('prog-node-done')) return 'done';
        return 'locked';
      });
      const i = state.indexOf('active');
      return i < 0 ? 'nothing active: ' + state.join(',') : names[i];
    }), 'the page did not load');

    const recLine = () => guard(() => page.evaluate(() =>
      (document.getElementById('time-received') || {}).innerText || 'no rec line'), 'the page did not load');

    // ── 1. The office's own batch 226: keyed Jan 2025, saved Jul 2026 ────
    console.log('\n1. the office\'s own batch 226');
    await openBatch('226', { seeds: [SEEDS('226', '2025-01-02', '2026-07-12')] });
    check('the ring reaches Ready for Sale', await ringAt(), 'sale');
    check('and the Rec line is the day the seeds came in, not the day it was saved',
      await recLine(), 'Rec: 02 Jan 2025');

    // ── 2. Ten months is the floor, off the keyed date ───────────────────
    console.log('\n2. ten months is the floor');
    await openBatch('300', { seeds: [SEEDS('300', day(320))] });
    check('a batch past ten months is ready', await ringAt(), 'sale');
    await openBatch('301', { seeds: [SEEDS('301', day(280))] });
    check('one a month short is still Main Nursery', await ringAt(), 'mn');

    // ── 3. …or 1.5 m, whichever comes first ──────────────────────────────
    console.log('\n3. or 1.5 m, whichever comes first');
    await openBatch('302', {
      seeds: [SEEDS('302', day(150))],
      heights: [HEIGHT('302', 'B3', 155)]
    });
    check('a young batch measured at 1.5 m is ready', await ringAt(), 'sale');
    await openBatch('303', {
      seeds: [SEEDS('303', day(150))],
      heights: [HEIGHT('303', 'B3', 120)]
    });
    check('one measured under it is not', await ringAt(), 'mn');
    /* The latest audit day decides, which is latestHeights' own rule: a
       plot measured short in March and tall in December is tall. */
    await openBatch('304', {
      seeds: [SEEDS('304', day(150))],
      heights: [HEIGHT('304', 'B3', 100, day(200)), HEIGHT('304', 'B3', 160, day(2))]
    });
    check('the newest audit day decides, not the first', await ringAt(), 'sale');

    // ── 4. THE CONTROLS: what must not move ──────────────────────────────
    console.log('\n4. the controls');
    await openBatch('305', { seeds: [SEEDS('305', day(100))] });
    check('a young batch nobody has measured stays on Main Nursery', await ringAt(), 'mn');
    await openBatch('306', { seeds: [SEEDS('306', day(400))], transplanted: false });
    check('a batch never transplanted stays on Pre-Nursery however old', await ringAt(), 'pn');
    /* A height read refused must leave the age half standing: the ring is a
       picture and not a gate, so the worst it may do is lag the dashboard. */
    await openBatch('307', { seeds: [SEEDS('307', day(400))], heightsFail: true });
    check('a height the login may not read leaves the age half standing', await ringAt(), 'sale');
    await openBatch('308', { seeds: [SEEDS('308', day(100))], heightsFail: true });
    check('and refuses nothing it cannot prove', await ringAt(), 'mn');

    // ── 5. The label cannot contradict the rule that lights it ───────────
    console.log('\n5. the label says the rule');
    const label = await guard(() => page.evaluate(() => {
      const n = document.getElementById('node-sale');
      const p = n && n.parentElement ? n.parentElement.querySelectorAll('p') : [];
      return [...p].map(x => x.textContent.trim());
    }), 'the page did not load');
    check('Ready for Sale is labelled with the rule that lights it',
      Array.isArray(label) && label.some(t => /10\s*mo/i.test(t)) && label.some(t => /1\.5\s*m/i.test(t)), true);
    check('and no longer says 12 months, which nothing tests',
      Array.isArray(label) && label.some(t => /12\s*mo/i.test(t)), false);

    // ── 6. The rule is READ, never copied ────────────────────────────────
    console.log('\n6. one rule, not a copy');
    const shared = await guard(() => page.evaluate(() => {
      const SA = window.MJMStockAnalysis;
      return SA ? { months: SA.AGE_MONTHS, cm: SA.HEIGHT_CM } : 'MJMStockAnalysis is not on the page';
    }), 'the page did not load');
    check('the page reads the shared stock rule', shared, { months: 10, cm: 150 });

    /* ── 7. The two stubs of line are the same length ──────────────────
       The office, over this ring: "超出received的线 和 超出ready for sales
       的线 不一样长".

       IT IS A SOURCE CHECK AND NOT A MEASUREMENT, deliberately. The ring is
       laid out entirely by Tailwind, which this harness serves as an empty
       body because the CDN is unreachable here -- so in this browser the
       track is not positioned at all and there is nothing to measure. What
       the real layout does was measured once, against the page's own
       Tailwind 3.4.19 built locally from the page itself:

           vw 1400   containers 212/212/212/212   left 40.4   right 34.0
           vw 1024   containers 203 each          left 39.5   right 29.5
           vw  700   containers 122 each          left 31.4   right -3.0

       -- so at 700px the track ENDED BEFORE the last node's centre. The
       cause is two different UNITS on the two sides, and the three things
       below are what the symmetry rests on. */
    console.log('\n7. the two stubs are the same length');
    const src = fs.readFileSync(__dirname + '/../operation/operation_batch_detail.html', 'utf8');
    const trackTag = (src.match(/<div class="([^"]*prog-line-bg[^"]*)"/) || [])[1] || '';
    const offsets = (side) => {
      const re = new RegExp('(?:^|\\s)([a-z]+:)?' + side + '-\\[([^\\]]+)\\]', 'g');
      const out = []; let m;
      while ((m = re.exec(trackTag))) out.push((m[1] || '') + m[2]);
      return out;
    };
    const L = offsets('left'), R = offsets('right');
    check('the track names exactly one left offset', L.length, 1);
    /* Printed as the two lists, so a failure reads ["6rem","md:6rem"] against
       ["10%"] rather than a bare false. */
    check('and the right offset is the same value, in the same unit', R, L);

    /* The four nodes have to come out EQUAL, or their centres are not
       symmetric about the box and an equal left/right would not give equal
       stubs. `flex: 1` is a basis of 0, which is what makes them equal --
       and is also why a width class on one of them does nothing. */
    const nodeTags = (src.match(/class="prog-node-container[^"]*"/g) || [])
      .map(t => t.replace(/^class="|"$/g, '').trim());
    check('every node container is drawn alike, so the centres stay symmetric',
      nodeTags, nodeTags.map(() => 'prog-node-container'));
    const nodeRule = (src.match(/\.prog-node-container\s*\{[^}]*\}/) || [''])[0];
    check('and they share the row equally', /flex:\s*1\b/.test(nodeRule), true);

    await page.close();
  } catch (e) {
    fail++; console.log('  FAIL  harness: ' + e.message);
  } finally {
    if (browser) await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
