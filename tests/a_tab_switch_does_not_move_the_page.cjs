/* A TAB SWITCH DOES NOT MOVE THE PAGE

   The office, after the 2nd cull month step stopped jumping:

     "可以了 请apply去全部换tab会出现跳的地方 现在2nd cull切换月份不跳了
      但是其他的例如说 2nd cull切换 batches to check 或 to check list
      切换 to do list 都还是跳"

   ONE CAUSE, TWO SYMPTOMS, both measured on the shipped page before anything
   was changed, parked where their own screenshot is - the tab bar 40px down
   the window:

     To Check List -> To Do List   the tab bar moved 149px   (15 rows -> 3:
       the document lost 804px, so the browser CLAMPED the scroll)
     To Do List -> Active          the tab bar moved 147px   (3 rows -> 15:
       the document GREW, and Chrome's scroll anchoring held a node BELOW the
       table still, which moves everything above it)

   So the fix is not one branch: it is that the number of rows decides the
   height of the page, and the page is under a scroll position that was fine a
   moment ago. THE RULE IS THAT THE TAB BAR IS WHERE IT WAS.

   Run with a static server on 8777 serving the repository root:
       python3 -m http.server 8777
       NODE_PATH=/opt/node-tools/node_modules node tests/a_tab_switch_does_not_move_the_page.cjs

   SECTION 1 IS THE CONTROL and nothing below it means anything without it: a
   page that drew no rows at all, or drew the same rows on every tab, would
   pass every "nothing moved" check in this file.  */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const is = (got, want, name) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
};
const ok = (cond, name) => is(cond === true, true, name);
/* Every reader is guarded. A check that DIES takes the file with it and
   leaves everything under it unasked, which proves nothing about the build it
   was written to fail on. */
const safe = async (fn, fallback) => { try { return await fn(); } catch (e) { return fallback === undefined ? 'threw: ' + e.message : fallback; } };

/* ── the fixture ──────────────────────────────────────────────────────────
   It has to hold a LONG tab and a SHORT one, or there is no height change to
   look at and every check passes over the fault:
     Active        24 batches, a full page of 15 drawn
     To Check      3   (the three whose Seeds In nobody has signed)
     To Do List    8   (the ones carrying a rejection)
     2nd Cull Dec  20 due, a full page of 15 drawn
     2nd Cull Jan  3 due

   EVERY PAIR THE OFFICE NAMED HAS TO DIFFER IN LENGTH, IN THE DIRECTION THEY
   PRESS, or this file passes over the fault. The first draft gave 2nd Cull
   and To Check fifteen rows each, so "2nd cull 切换 batches to check" came
   back 0px on the UNFIXED page and proved nothing; the second gave 2nd Cull
   six, which GROWS into To Check and does not clamp. It is a full page
   against three now, which is the shape their own data has - about fifteen
   plots are due a 2nd cull in a month, and only a report nobody has signed
   is waiting to be checked.                                                 */
let id = 1;
const LOGS = [];
const T = (plot, batch, date) => LOGS.push({ id: id++, transaction_type: 'Transplanted',
  plot_name: plot, batch_name: batch, transaction_date: date, quantity_change: 1000, breed_name: 'AAR' });

/* C2_AFTER_MONTHS is 4: August is due December, September is due January. */
const DEC = ['B1','B2','B3','B4','B5','B6','B7','B8','B9','B10',
             'U1','U2','U3','U4','U5','U6','U7','U8','U9','U10'];
const JAN = ['N1', 'N2', 'N3'];
DEC.forEach((p, i) => T(p, String(300 + i), '2026-08-04'));
JAN.forEach((p, i) => T(p, String(320 + i), '2026-09-04'));

const RECV = [], REJ = [], SIGNED = [];
for (let i = 0; i < 24; i++) RECV.push({ id: id++, transaction_type: 'Seeds_Received',
  batch_name: String(300 + i), quantity_change: 10000, transaction_date: '2026-01-10',
  breed_name: 'AAR', supplier_name: 'ACME', remark: '' });
/* EVERY To Check stage signed on all but three, so that list is SHORT. It
   has to be every one of them, not just Seeds In: a batch with a transplant
   row has its transplanting stage filled too, and one unsigned stage keeps
   the batch on the list. */
const TOCHECK_STAGES = ['seeds_in', 'seed_audit', 'planting', 'transplanting', 'cull_1', 'cull_3'];
for (let i = 3; i < 24; i++) TOCHECK_STAGES.forEach(stage =>
  SIGNED.push({ id: id++, batch_name: String(300 + i), stage }));
/* Eight rejections, on batches whose Seeds In is signed - a rejected stage
   is off the To Check List by its own rule, so the two lists stay apart. */
for (let i = 10; i < 18; i++) REJ.push({ id: id++, transaction_type: 'Review_Rejection',
  batch_name: String(300 + i), plot_name: 'cull_3', remark: 'Please fix' });

const row = (n, o) => Object.assign({ nursery: n, opened: false, nelos_case_id: null, case_no: null,
  case_status: null, drone_case_id: null, drone_case_no: null, drone_status: null }, o || {});
const STATUS = {
  '2026-12': [row('BNN', { opened: true }), row('UNN1', { opened: true }), row('UNN2', { opened: true })],
  '2027-01': [row('BNN'), row('UNN1'), row('UNN2')],
};

async function open(browser, viewport) {
  const page = await browser.newPage({ viewport: viewport || { width: 1400, height: 700 } });
  await page.addInitScript(([logs, status, signed]) => {
    const RealDate = Date;
    const fixed = new RealDate(2026, 11, 9, 10, 0, 0).getTime();   // 9 December 2026
    window.Date = class extends RealDate {
      constructor(...a) { super(...(a.length ? a : [fixed])); }
      static now() { return fixed; }
    };
    const q = (table) => {
      let rows = table === 'shared_inventory_logs' ? logs.slice()
               : table === 'operation_batch_verifications' ? signed.slice() : [];
      const w = {
        select: () => w, order: () => w, like: () => w, not: () => w, limit: () => w, is: () => w,
        in: (c, v) => { rows = rows.filter(r => v.indexOf(r[c]) >= 0); return w; },
        eq: (c, v) => { rows = rows.filter(r => String(r[c]) === String(v)); return w; },
        range: async (a, b) => ({ data: rows.slice(a, b + 1), error: null }),
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
        single: () => Promise.resolve({ data: null, error: null }),
        then: (good, bad) => Promise.resolve({ data: rows, error: null }).then(good, bad),
      };
      return w;
    };
    window.__stub = { from: q,
      rpc: async (fn, args) => (fn === 'nops_2nd_cull_status'
        ? { data: status[args.p_month] || [], error: null } : { data: 1, error: null }),
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', email: 't@t' } } } }),
        getUser: async () => ({ data: { user: { id: 'u1', email: 't@t' } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
  }, [LOGS.concat(RECV, REJ), STATUS, SIGNED]);
  await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ body: '', contentType: 'text/javascript' }));
  await page.route('**/fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('**/@supabase/supabase-js**', r => r.fulfill({ contentType: 'text/javascript',
    body: 'window.supabase={createClient:()=>window.__stub};' }));
  await page.route('**/shared/shared_access.js', r => r.fulfill({ contentType: 'text/javascript',
    body: `window.MJMAccess={load:async()=>{},user:()=>({email:'t@t'}),canAccess:()=>true,
      canOpenOperationPage:()=>true,canDoOperation:()=>true,canOpenPage:()=>true,canDo:()=>true};` }));
  await page.goto('http://localhost:8777/operation/operation_batch_record.html', { waitUntil: 'load' });
  await page.waitForTimeout(2200);
  return page;
}

/* The tab bar's own position in the WINDOW. That is the thing the office is
   looking at when they press, so it is the thing this file measures. */
const look = (page) => page.evaluate(() => {
  const tabs = document.getElementById('list-tabs') || document.getElementById('tab-active');
  const r = tabs ? tabs.getBoundingClientRect() : null;
  return {
    tab: typeof currentListTab !== 'undefined' ? currentListTab : '?',
    y: Math.round(window.scrollY),
    h: Math.round(document.documentElement.scrollHeight),
    rows: document.querySelectorAll('#ledger-body tr').length,
    tabTop: r ? Math.round(r.top) : null,
    heads: [...document.querySelectorAll('#ledger-head-row th')].map(t => t.textContent.trim()),
  };
});

/* Where the office is: the tab bar 40px down the window. Their crop is
   exactly this. */
const parkOnTabs = async (page) => {
  await page.evaluate(() => {
    const el = document.getElementById('list-tabs') || document.getElementById('tab-active');
    if (el) window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - 40);
  });
  await page.waitForTimeout(220);
};
const go = async (page, tab) => {
  await safe(() => page.evaluate((x) => switchListTab(x), tab));
  await page.waitForTimeout(700);
};
/* A switch measured from where the office sits: what the tab bar did. */
const step = async (page, from, to) => {
  await go(page, from);
  await parkOnTabs(page);
  const b = await safe(() => look(page), {});
  await safe(() => page.evaluate((x) => switchListTab(x), to));
  await page.waitForTimeout(60);
  const d = await safe(() => look(page), {});          // mid-switch
  await page.waitForTimeout(900);
  const a = await safe(() => look(page), {});          // settled
  const moved = (typeof a.tabTop === 'number' && typeof b.tabTop === 'number') ? a.tabTop - b.tabTop : null;
  const movedDuring = (typeof d.tabTop === 'number' && typeof b.tabTop === 'number') ? d.tabTop - b.tabTop : null;
  return { b, d, a, moved, movedDuring };
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await open(browser);

  // ── 1. THE CONTROL ────────────────────────────────────────────────────
  // Each tab really does draw its own rows and its own columns. Without
  // this, a page that drew nothing would pass the whole file.
  console.log('\n1. CONTROL — the tabs still draw different lists');
  await go(page, 'active');
  let v = await safe(() => look(page), {});
  is(v.rows, 15, 'CONTROL: Active draws a full page of 15');
  is((v.heads || [])[0], 'Batch', 'CONTROL: and the batch columns');
  await go(page, 'amendment');
  v = await safe(() => look(page), {});
  is(v.rows, 8, 'CONTROL: the To Do List draws its 8 rejected batches');
  ok((v.heads || []).includes('To Do'), 'CONTROL: and asks for its own To Do column');
  await go(page, 'tocheck');
  v = await safe(() => look(page), {});
  is(v.rows, 3, 'CONTROL: the To Check List draws the 3 nobody has signed');
  await go(page, 'cull2');
  v = await safe(() => look(page), {});
  is(v.rows, 15, 'CONTROL: 2nd Cull draws December in full');
  ok((v.heads || []).includes('Due Date'), 'CONTROL: and asks for the 2nd cull columns');

  // ── 2. THE OFFICE'S OWN TWO SENTENCES ─────────────────────────────────
  console.log('\n2. parked on the tabs, the tab bar does not move');
  let s = await step(page, 'cull2', 'tocheck');
  is(s.moved, 0, '2nd Cull -> Batches to check does not move the tab bar');
  is(s.movedDuring, 0, '   and does not move it mid-switch either');
  is(s.a.rows, 3, '   the list underneath really did change to the 3 To Check rows');
  is(s.b.y, s.a.y, '   the scroll is the one it started at');
  s = await step(page, 'tocheck', 'amendment');
  is(s.moved, 0, 'To Check List -> To Do List does not move the tab bar');
  is(s.movedDuring, 0, '   and does not move it mid-switch either');

  // Both directions, and the pairs the office did not name.
  for (const [from, to] of [['amendment', 'tocheck'], ['tocheck', 'cull2'],
                            ['active', 'amendment'], ['amendment', 'active'],
                            ['active', 'completed'], ['completed', 'active']]) {
    const r = await step(page, from, to);
    is(r.moved, 0, `${from} -> ${to} does not move the tab bar`);
  }

  // ── 3. THE FLOOR, which is what makes the above POSSIBLE ──────────────
  // A three-row tab took 800px off the page, so the browser had nowhere to
  // keep the scroll. The frame now reaches the foot of the window.
  console.log('\n3. the list frame reaches the foot of the window');
  await go(page, 'tocheck');
  await parkOnTabs(page);
  const frame = await safe(() => page.evaluate(() => {
    const f = document.getElementById('ledger-frame');
    if (!f) return 'no #ledger-frame on the page';
    const r = f.getBoundingClientRect();
    return { bottom: Math.round(r.bottom), win: window.innerHeight, minH: f.style.minHeight };
  }), 'threw');
  ok(typeof frame === 'object' && frame.bottom >= frame.win - 2,
     'a 3-row tab still fills the window down to its foot');
  ok(typeof frame === 'object' && /px$/.test(frame.minH || ''),
     'the floor is a measured minHeight and not a number written into the page');

  // And it is NOT padding a list that already fills the window — a full
  // page must read exactly as it did before any of this.
  await go(page, 'active');
  const full = await safe(() => page.evaluate(() => {
    const f = document.getElementById('ledger-frame');
    if (!f) return null;
    const floor = parseFloat(f.style.minHeight || '0');
    return { h: Math.round(f.getBoundingClientRect().height), floor: Math.round(floor) };
  }), null);
  ok(!!full && full.h > full.floor, 'a full page of rows is taller than the floor, so nothing is padded');

  // ── 4. THE MONTH STEP, where the row count changes too ────────────────
  console.log('\n4. the 2nd cull month step, December (15) to January (3)');
  await go(page, 'cull2');
  await parkOnTabs(page);
  const mb = await safe(() => look(page), {});
  await safe(() => page.evaluate(() => c2mStep(1)));
  await page.waitForTimeout(1200);
  const ma = await safe(() => look(page), {});
  is(ma.rows, 3, 'the step really did change the list to January\'s 3 rows');
  is((typeof ma.tabTop === 'number' && typeof mb.tabTop === 'number') ? ma.tabTop - mb.tabTop : null, 0,
     'and the tab bar did not move');

  // ── 5. WHAT IT COSTS, named rather than buried ────────────────────────
  // Scrolled DEEP into a long list, a three-row tab has nowhere to be at
  // that depth. It lands with the tab bar at the TOP of the window - the
  // list read from its start - instead of wherever the clamp fell.
  console.log('\n5. scrolled deep into the rows');
  await go(page, 'active');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(220);
  const db = await safe(() => look(page), {});
  ok(typeof db.tabTop === 'number' && db.tabTop < -200, 'the tab bar starts well off the top of the window');
  await go(page, 'tocheck');
  const da = await safe(() => look(page), {});
  ok(typeof da.tabTop === 'number' && Math.abs(da.tabTop) <= 8,
     'a short tab lands with the tab bar at the top of the window, not at the clamp');
  is(da.rows, 3, '   and the three rows are under it');

  // ── 6. A NARROW WINDOW ────────────────────────────────────────────────
  // The floor is measured, so it has to follow the window rather than a
  // number that was right on one screen.
  console.log('\n6. a shorter window');
  const small = await open(browser, { width: 1100, height: 520 });
  await go(small, 'active');
  await parkOnTabs(small);
  const sb = await safe(() => look(small), {});
  await safe(() => small.evaluate(() => switchListTab('tocheck')));
  await small.waitForTimeout(900);
  const sa = await safe(() => look(small), {});
  is((typeof sa.tabTop === 'number' && typeof sb.tabTop === 'number') ? sa.tabTop - sb.tabTop : null, 0,
     'the tab bar does not move on a 520px window either');
  const sf = await safe(() => small.evaluate(() => {
    const f = document.getElementById('ledger-frame');
    return f ? { bottom: Math.round(f.getBoundingClientRect().bottom), win: window.innerHeight } : null;
  }), null);
  ok(!!sf && sf.bottom >= sf.win - 2, 'and the frame still reaches the foot of that window');
  await small.close();

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
