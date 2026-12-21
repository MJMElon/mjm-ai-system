/* THE 2ND CULL STRIP FOLLOWS THE MONTH, AND A STEP CHANGES THE ROWS AND
   NOTHING ELSE

   Two sentences from the office about one screen, To Check List -> 2nd Cull:

     "我如果换Jan 2027 上面也要换 然后写 not yet complete"

     "不要按下一个就跳" ... "只需要底下data变就好 不需要整个页面重新loading"

   The strip read sc2Month(now), so it said DECEMBER 2026 - COMPLETED over a
   January list: December's answer under January's label. And a step replaced
   fifteen rows with ONE "Reading..." row, so the document lost several hundred
   pixels, the browser clamped the scroll and the page jumped to the top.

   Drives the REAL Batch Record page with a stub database whose reads can be
   held open (window.__hold), which is the only way to look at the screen
   DURING a step - which is what the office filmed. Run with a static server
   on 8777 serving the repository root:
       python3 -m http.server 8777
       NODE_PATH=/opt/node-tools/node_modules node tests/the_2nd_cull_month_step_changes_the_rows.cjs

   SECTION 1 IS THE CONTROL and the rest means nothing without it: December
   must still read Completed, as it does on the screen the office approved.

   THE FIXTURE IS PINNED TO THE REAL CLOCK AND WILL GO STALE, which is worth
   knowing before anybody reads a red run here as a fault in the page. The
   months are hard dates — November and December 2026, January 2027 — and the
   page opens on whatever month it is today, so section 1 only lands while
   that is December 2026 (from the 7th). Section 2 leans on it twice over:
   January is a month that has NOT OPENED YET only while today is before
   7 January 2027. Re-dating the three lists, or installing a fixed clock,
   is what brings it back; the rules under test have not moved.             */
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const is = (got, want, name) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
};
const ok = (cond, name) => is(cond === true, true, name);
/* Every reader is guarded. A check that DIES takes the file with it and
   leaves everything under it unasked, which proves nothing about the build
   it was written to fail on. */
const safe = async (fn, fallback) => { try { return await fn(); } catch (e) { return fallback === undefined ? 'threw: ' + e.message : fallback; } };

/* C2_AFTER_MONTHS is 4: a transplant in July is due in November, August in
   December, September in January. Nothing in October, so February 2027 has
   nothing due - which is the third answer the pill needs. */
let id = 1;
const LOGS = [];
const T = (plot, batch, date) => LOGS.push({ id: id++, transaction_type: 'Transplanted',
  plot_name: plot, batch_name: batch, transaction_date: date, quantity_change: 1000, breed_name: 'AAR' });

const NOV = ['N5', 'N6'];                         // November 2026, nothing culled
const DEC = ['B1','B2','B3','B4','B5','B6','B7','B8','B9','B10','B11','B12','B13','B14','U1','U2','U3','U4','U5','U6'];
const JAN = ['U7', 'U8', 'N1'];                   // January 2027, one of three culled
NOV.forEach((p, i) => T(p, String(200 + i), '2026-07-04'));
DEC.forEach((p, i) => T(p, String(300 + i), '2026-08-04'));
JAN.forEach((p, i) => T(p, String(400 + i), '2026-09-04'));

const CULLS = [];
const C = (plot, batch, day) => CULLS.push({ id: id++, transaction_type: '2nd_Culling',
  plot_name: plot, batch_name: batch, quantity_change: 10,
  remark: `2nd Culling. Alive: 990, Dead: 10, Cull: 1%. Transplanted: 1000. CullDate: ${day}` });
DEC.forEach((p, i) => C(p, String(300 + i), '2026-12-08'));   // every December row logged -> Completed
C('U7', '400', '2027-01-08');                                  // one of January's three -> Not yet complete

const row = (n, o) => Object.assign({ nursery: n, opened: false, nelos_case_id: null, case_no: null,
  case_status: null, drone_case_id: null, drone_case_no: null, drone_status: null }, o || {});
/* November has its own cases, open; December's are resolved; the two months
   to come have none yet. */
const STATUS = {
  '2026-11': [row('BNN', { opened: true }), row('UNN1', { opened: true }),
              row('UNN2', { opened: true, nelos_case_id: 9, case_no: 'NLS-0009', case_status: 'open' })],
  '2026-12': [row('BNN', { opened: true, nelos_case_id: 11, case_no: 'NLS-0011', case_status: 'resolved' }),
              row('UNN1', { opened: true, nelos_case_id: 12, case_no: 'NLS-0012', case_status: 'resolved' }),
              row('UNN2', { opened: true })],
  '2027-01': [row('BNN'), row('UNN1'), row('UNN2')],
  '2027-02': [row('BNN'), row('UNN1'), row('UNN2')],
};

async function open(browser) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 700 } });
  await page.addInitScript(([logs, status]) => {
    const RealDate = Date;
    const fixed = new RealDate(2026, 11, 9, 10, 0, 0).getTime();   // 9 December 2026
    window.Date = class extends RealDate {
      constructor(...a) { super(...(a.length ? a : [fixed])); }
      static now() { return fixed; }
    };
    window.__hold = 0;                 // ms every read is held open for
    window.__reads = [];               // what was asked of shared_inventory_logs
    window.__statusMonths = [];        // which months the strip asked about
    const hold = () => new Promise(r => setTimeout(r, window.__hold || 0));
    const q = (table) => {
      let rows = table === 'shared_inventory_logs' ? logs.slice() : [];
      /* The batch list reads the same three transplant types for its own
         table (line 378), so the 2nd cull's read is told apart by the
         columns it asks for, not by the types. */
      const note = { k: '?', b: '', sel: '' };
      const w = {
        select: (cols) => { note.sel = String(cols || ''); return w; },
        order: () => w, like: () => w, not: () => w, limit: () => w, is: () => w,
        in: (c, v) => {
          if (c === 'transaction_type') note.k = 'T';
          if (c === 'batch_name') note.b = '+batch';
          rows = rows.filter(r => v.indexOf(r[c]) >= 0); return w;
        },
        eq: (c, v) => {
          if (c === 'transaction_type') note.k = String(v);
          rows = rows.filter(r => String(r[c]) === String(v)); return w;
        },
        range: async (a, b) => {
          if (table === 'shared_inventory_logs')
            window.__reads.push(note.k + note.b + (/created_at/.test(note.sel) ? '|c2' : ''));
          await hold();
          return { data: rows.slice(a, b + 1), error: null };
        },
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
        single: () => Promise.resolve({ data: null, error: null }),
        then: (good, bad) => Promise.resolve({ data: rows, error: null }).then(good, bad),
      };
      return w;
    };
    window.__stub = { from: q,
      rpc: async (fn, args) => {
        if (fn === 'nops_2nd_cull_status') {
          window.__statusMonths.push(args.p_month);
          await hold();
          return { data: status[args.p_month] || [], error: null };
        }
        return { data: 1, error: null };
      },
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', email: 't@t' } } } }),
        getUser: async () => ({ data: { user: { id: 'u1', email: 't@t' } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
  }, [LOGS.concat(CULLS), STATUS]);
  await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ body: '', contentType: 'text/javascript' }));
  await page.route('**/fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.route('**/@supabase/supabase-js**', r => r.fulfill({ contentType: 'text/javascript',
    body: 'window.supabase={createClient:()=>window.__stub};' }));
  await page.route('**/shared/shared_access.js', r => r.fulfill({ contentType: 'text/javascript',
    body: `window.MJMAccess={load:async()=>{},user:()=>({email:'t@t'}),canAccess:()=>true,
      canOpenOperationPage:()=>true,canDoOperation:()=>true,canOpenPage:()=>true,canDo:()=>true};` }));
  await page.goto('http://localhost:8777/operation/operation_batch_record.html', { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  return page;
}

const settle = async (page) => {
  await page.waitForFunction(
    () => typeof cull2Loading !== 'undefined' && !cull2Loading
       && typeof cull2Rows !== 'undefined' && cull2Rows !== null,
    { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(400);   // the strip's own read lands after the list's
};

/* What the strip says, guarded: a build without the status slot answers a
   sentence rather than taking the file down. */
const strip = (page) => page.evaluate(() => {
  const t = (id2) => { const el = document.getElementById(id2); return el ? el.textContent.trim() : 'no #' + id2; };
  return { month: t('sc2-month'), status: t('sc2-status'), cells: t('sc2-cells') };
});
const listed = (page) => page.evaluate(() =>
  [...document.querySelectorAll('#ledger-body tr')].map(tr => tr.innerText.replace(/\s+/g, ' ').trim()));

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await open(browser);

  // ---- 1. THE CONTROL: December is what the office already has on screen.
  await page.evaluate(() => switchListTab('cull2'));
  await settle(page);
  let s = await safe(() => strip(page), {});
  is(s.month, 'December 2026', 'CONTROL: the strip opens on the month the list opens on');
  is(s.status, 'Completed', 'CONTROL: and December, every row logged, reads Completed');
  is(s.cells, '', 'CONTROL: Completed drops the case cells, as it always has');
  let rows = await safe(() => listed(page), []);
  ok(rows.length === 15, 'CONTROL: a full page of December rows is drawn');

  // ---- 2. THE OFFICE'S OWN SENTENCE: step to January.
  await page.evaluate(() => c2mStep(1));
  await settle(page);
  s = await safe(() => strip(page), {});
  is(s.month, 'January 2027', 'the strip follows the stepper to January 2027');
  /* The office, over this very screen: *"还没到的不可以写not yet complete
     要写 task not yet open"*. NOT YET COMPLETE is an accusation about a month
     nobody is late for and nobody can start, and it sat in amber over three
     cells saying OPENS ON THE 7TH — the pill and the cells beside it answering
     the same question two ways. */
  is(s.status, 'Task not yet open', 'a month that has not opened yet is NOT "not yet complete"');
  ok(/Opens on the 7th/.test(s.cells || ''), 'January, whose cases are not open yet, says when they open');
  ok(!/NLS-0011/.test(s.cells || ''), 'and December\u2019s case is NOT left standing under January');
  ok((await safe(() => page.evaluate(() => window.__statusMonths), [])).includes('2027-01'),
     'the status was asked of the database for January, not for today');

  // ---- 3. A MONTH WITH NOTHING DUE IS NOT "not yet complete".
  await page.evaluate(() => c2mStep(1));
  await settle(page);
  s = await safe(() => strip(page), {});
  is(s.month, 'February 2027', 'the strip follows on to February 2027');
  is(s.status, 'Nothing due', 'a month with nothing due has nothing to complete, and says that instead');
  rows = await safe(() => listed(page), []);
  ok(rows.some(t => /Nothing is due for 2nd cull in February 2027/.test(t)),
     'and the list under it agrees');

  // ---- 4. THE CASES FOLLOW THE MONTH TOO, which Completed alone cannot show.
  await page.evaluate(() => { c2mStep(-1); });
  await settle(page);
  await page.evaluate(() => { c2mStep(-1); });
  await settle(page);
  await page.evaluate(() => { c2mStep(-1); });
  await settle(page);
  s = await safe(() => strip(page), {});
  is(s.month, 'November 2026', 'stepping back reaches November 2026');
  /* THE CONTROL for the answer above. A month that HAS opened and still owes
     work is genuinely not complete, and must go on saying so — a build that
     simply renamed the amber pill would pass section 2 and be wrong here. */
  is(s.status, 'Not yet complete', 'CONTROL: November, open and nothing culled, IS not complete');
  ok(/NLS-0009/.test(s.cells || ''), 'and the strip shows NOVEMBER\u2019s own case');
  ok(!/NLS-0011|NLS-0012/.test(s.cells || ''), 'and not December\u2019s');

  // ---- 5. THE STEP: the rows change and nothing else.
  await page.evaluate(() => c2mStep(1));          // back to December, the tall month
  await settle(page);
  await page.evaluate(() => { window.__hold = 1500; });
  const before = await safe(() => page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    return { y: window.scrollY, h: document.documentElement.scrollHeight,
             rows: document.querySelectorAll('#ledger-body tr').length,
             bars: !document.getElementById('ledger-pagination').classList.contains('hidden') };
  }), {});
  ok(before.y > 0, 'the page is scrolled down before the press, or the check proves nothing');
  await page.evaluate(() => c2mStep(1));
  await page.waitForTimeout(500);
  const during = await safe(() => page.evaluate(() => {
    const body = document.getElementById('ledger-body');
    const say = document.getElementById('c2m-reading');
    const st = document.getElementById('sc2-status');
    const mo = document.getElementById('sc2-month');
    /* cull2Loading is a script-scope let and so is NOT on window: reading it
       there answers undefined, and the control passes for the wrong reason. */
    return { loading: typeof cull2Loading !== 'undefined' && cull2Loading === true,
             y: window.scrollY, h: document.documentElement.scrollHeight,
             rows: body ? body.querySelectorAll('tr').length : -1,
             reading: body ? body.classList.contains('c2-reading') : false,
             say: say ? say.textContent.trim() : 'no #c2m-reading',
             status: st ? st.textContent.trim() : 'no #sc2-status',
             month: mo ? mo.textContent.trim() : 'no #sc2-month',
             bars: !document.getElementById('ledger-pagination').classList.contains('hidden') };
  }), {});
  ok(during.loading === true, 'CONTROL: the step is still being read when the screen is looked at');
  is(during.y, before.y, 'the page did not move under the press');
  is(during.h, before.h, 'because the document did not lose its height');
  is(during.rows, before.rows, 'the rows are still on screen - only the data below changes');
  is(during.bars, before.bars, 'and the pagination is not thrown away either');
  ok(during.reading === true, 'the kept rows are dimmed: they are the month before\u2019s, not the answer');
  ok(/Reading January 2027/.test(during.say || ''), 'and the bar says which month is being read');
  is(during.month, 'January 2027', 'the strip already names the month that was pressed');
  is(during.status, '', 'and says NOTHING about it rather than carrying December\u2019s pill over');
  await page.evaluate(() => { window.__hold = 0; });
  await settle(page);
  is((await safe(() => strip(page), {})).status, 'Task not yet open', 'and answers once the rows land');

  // ---- 6. THE LEDGER IS READ ONCE, not once a month. This is what makes the
  //         step quick enough that most presses never reach the dim at all.
  const reads = await safe(() => page.evaluate(() => window.__reads), []);
  is(reads.filter(r => r === 'T|c2').length, 1, 'the whole transplant ledger was read ONCE across six month steps');
  is(reads.filter(r => r === 'T+batch').length, 0, 'and the second read of those same rows is gone');
  ok(reads.filter(r => r === '2nd_Culling+batch').length >= 6,
     'only the month\u2019s own culling rows are re-read, which is the read that must stay fresh');
  /* December is asked about twice on purpose - once by the strip and once by
     sc2OpenCases, which is about today and not about the stepper. January is
     the month the cache can be asked of: it is visited in section 2 and again
     in section 5. */
  const months = await safe(() => page.evaluate(() => window.__statusMonths), []);
  is(months.filter(m => m === '2027-01').length, 1, 'and a month the strip has read is not read again');

  await page.close();
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL harness: ' + e.message); process.exit(1); });
