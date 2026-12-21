/* THE PICTURE SAYS WHICH BAG IT IS, AND THE NEXT ONE IS ONE PRESS AWAY.

   The office, over the Seed Audit bag list: *"当我view放大的时候 图片上面会
   写MJ23 然后我可以左右按上按下 按上就上一张 MJ22"*. Opened full screen,
   twenty bags of seeds all look alike -- nothing in the picture said which
   bag it was, and the only way to the next one was to close the lightbox,
   find the row and press View again.

   This drives the REAL page with four saved bags, three of which carry a
   photo and one of which does not, and pages through them the way the
   office would -- by the arrows and by the keyboard.

   THE SKIPPED BAG IS THE FIXTURE THAT EARNS ITS PLACE. MJ24 has no photo,
   so MJ23 -> next must land on MJ25: a sequence built out of the ROWS
   rather than the PHOTOS would stop on a blank frame headed MJ24, and
   every other check here would pass just as green over it.

   Run: NODE_PATH=/opt/node-tools/node_modules node tests/the_bag_photo_names_its_bag.cjs
   with a static server on 8777 serving the repository root.              */
const { chromium } = require('playwright');

const BATCH = '283';
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
function checkTrue(name, got) { check(name, !!got, true); }

const SEEDS_ROW = {
  id: 'sr-1', batch_name: BATCH, transaction_type: 'Seeds_Received',
  breed_name: 'AA HYBRIDA 1S', quantity_change: 2000, plot_name: 'Pre-Nursery',
  transaction_date: '2026-09-01', created_at: '2026-09-01T02:00:00.000Z',
  workers: 4, remark: 'Supplier: AAR. MPOB: 123-456'
};

/* bag, ai count, photo, clean frame. MJ24 carries no count at all, which is
   a row nobody has photographed. */
const BAGS = [
  ['MJ22', 250, 'https://files.test/mj22.jpg', 'https://files.test/mj22-src.jpg'],
  ['MJ23', 146, 'https://files.test/mj23.jpg', 'https://files.test/mj23-src.jpg'],
  ['MJ24', null, null, null],
  ['MJ25', 117, 'https://files.test/mj25.jpg', null]
];

const AUDIT_ROWS = BAGS.map(([bag, ai, photo, src], i) => ({
  id: 'sa-' + i, batch_name: BATCH, transaction_type: 'Seed_Audit',
  plot_name: bag, quantity_change: 250,
  transaction_date: '2026-09-29', created_at: '2026-09-29T02:00:00Z',
  remark: `SupplierQty:250 ReceivedQty:250.`
    + (ai == null ? '' : ` AiCount:${ai}.`)
    + (photo ? ` PhotoUrl:${photo}` : '')
    + (src ? ` SrcUrl:${src}` : '')
}));

/* Seeds in rows, with a red dot on each unless the url is the clean frame,
   so a shot of the lightbox shows what Hide AI dots is actually for. */
function bagSvg(url) {
  const clean = /-src\./.test(url);
  let o = '';
  for (let r = 0; r < 12; r++) for (let c = 0; c < 17; c++) {
    const x = 70 + c * 46, y = 60 + r * 44;
    o += `<circle cx="${x}" cy="${y}" r="13" fill="#262019"/>`;
    if (!clean) o += `<circle cx="${x}" cy="${y}" r="4" fill="#d02020"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="620" viewBox="0 0 900 620">`
    + `<rect width="900" height="620" fill="#a9a49c"/>`
    + `<rect x="40" y="26" width="820" height="568" fill="#efece2" stroke="#78756f" stroke-width="3"/>`
    + o + `</svg>`;
}

async function safe(fn, d) { try { return await fn(); } catch (e) { console.log("  (threw: " + e.message + ")"); return d; } }
async function openPage(browser, audits) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  page.on('pageerror', e => { if (!/MJMReview/.test(e.message)) console.log('  [page error] ' + e.message); });

  await page.addInitScript(({ seedsRow, rows }) => {
    window.__SEEDS_ROWS = [seedsRow];
    window.__AUDIT_ROWS = rows;
    function makeQuery() {
      const st = { filters: {} };
      const data = () => {
        if (st.filters.transaction_type === 'Seed_Audit')     return window.__AUDIT_ROWS;
        if (st.filters.transaction_type === 'Seeds_Received') return window.__SEEDS_ROWS;
        return [];
      };
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => Promise.resolve({ data: data(), error: null }).then(a, b);
        if (p === 'eq') return (c, v) => { st.filters[c] = v; return q; };
        if (p === 'insert') return r => {
          const out = Promise.resolve({ data: [].concat(r), error: null });
          return { select: () => out, then: (a, b) => out.then(a, b) };
        };
        if (p === 'maybeSingle' || p === 'single')
          return () => Promise.resolve({ data: data()[0] || null, error: null });
        return () => q;
      } });
      return q;
    }
    const user = { id: 'u1', email: 'elon@mjm' };
    window.supabase = { createClient: () => ({
      from: makeQuery, rpc: () => Promise.resolve({ data: [], error: null }),
      auth: {
        getUser: async () => ({ data: { user }, error: null }),
        getSession: async () => ({ data: { session: { user } }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signOut: async () => ({ error: null })
      },
      storage: { from: () => ({
        upload: async (path) => ({ data: { path }, error: null }),
        getPublicUrl: (path) => ({ data: { publicUrl: 'https://files.test/' + path } }),
        remove: async () => ({ error: null }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }),
      removeChannel: () => {}
    }) };
  }, { seedsRow: SEEDS_ROW, rows: audits });

  await page.route('**/shared_access.js', r => r.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id: 'u1', email: 'elon@mjm', full_name: 'Elon' });
      if (k === 'load') return async () => true;
      if (k === 'perms' || k === 'profile') return () => ({});
      if (k === 'normalize') return (x) => x || {};
      if (k === 'then') return undefined;
      return () => true;
    } });`
  }));
  await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ status: 200, body: '' }));
  await page.route('**/cdn.jsdelivr.net/**',    r => r.fulfill({ status: 200, body: '' }));
  await page.route('**://*.supabase.co/**',     r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  /* A STAND-IN BAG, drawn rather than fetched: a broken image carries the
     src these checks read, but it draws at the size of its alt text, so
     SHOT= would measure nothing like the real lightbox. */
  await page.route('**/files.test/**', r => r.fulfill({
    status: 200, contentType: 'image/svg+xml', body: bagSvg(r.request().url())
  }));

  await page.goto('http://localhost:8777/operation/operation_batch_detail.html?id=' + BATCH,
                  { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.viewBagPhoto === 'function', { timeout: 15000 });
  await page.waitForFunction(n => document.querySelectorAll('.t8-bag-row').length >= n,
                             audits.length, { timeout: 10000 });
  return page;
}

/* Every reader is guarded and answers a SENTENCE where the thing is not
   there, so the previous build fails each check BY NAME instead of taking
   the harness down on the first missing element. */
async function lb(page) {
  return page.evaluate(() => {
    const el = document.getElementById('seed-photo-lightbox');
    if (!el) return { there: false };
    const txt = (s) => { const n = el.querySelector(s); return n ? (n.textContent || '').trim() : null; };
    const btn = (s) => {
      const n = el.querySelector(s);
      if (!n) return null;
      return { shown: getComputedStyle(n).display !== 'none', off: !!n.disabled };
    };
    const img = el.querySelector('img');
    return {
      there: true,
      open: el.style.display === 'flex',
      bag: txt('.seed-lb-bag'),
      src: img ? (img.getAttribute('src') || '') : null,
      compare: btn('.seed-lb-compare'),
      prev: btn('.seed-lb-prev'),
      next: btn('.seed-lb-next')
    };
  });
}

const rowOf = (page, bag) => page.evaluate(b => {
  const r = Array.from(document.querySelectorAll('.t8-bag-row'))
    .find(x => (x.querySelector('.t8-bag-no') || {}).value === b);
  return r ? r.id : null;
}, bag);

const press = (page, sel) => page.evaluate(s => {
  const n = document.querySelector('#seed-photo-lightbox ' + s);
  if (n) n.click();
  return !!n;
}, sel);

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  console.log('\n1. The picture is headed with the bag it is of');
  const page = await openPage(browser, AUDIT_ROWS);
  const mj23 = await rowOf(page, 'MJ23');
  checkTrue('the fixture drew MJ23', !!mj23);
  await page.evaluate(id => window.viewBagPhoto(id), mj23);
  let s = await lb(page);
  checkTrue('View opens the lightbox', s.there && s.open);
  check('…and the picture says which bag it is', s.bag, 'MJ23');
  checkTrue('…on MJ23’s own photo', (s.src || '').includes('mj23.jpg'));

  console.log('\n2. Both ways are offered, and neither wraps round');
  check('an arrow each side', [s.prev && s.prev.shown, s.next && s.next.shown], [true, true]);
  check('…both live, MJ23 being in the middle', [s.prev && s.prev.off, s.next && s.next.off], [false, false]);
  /* A check cannot read a layout. SHOT=/path.png draws it as the office
     sees it: the bag at the top, an arrow each side, the dots on. */
  if (process.env.SHOT) { await page.waitForTimeout(250); await page.screenshot({ path: process.env.SHOT }); }

  console.log('\n3. Back one is MJ22, the office’s own words');
  await press(page, '.seed-lb-prev');
  s = await lb(page);
  check('the bag on the picture', s.bag, 'MJ22');
  checkTrue('…and it is MJ22’s photo', (s.src || '').includes('mj22.jpg'));
  checkTrue('the lightbox did NOT close on the press', s.open);
  check('…back is dimmed at the first bag', s.prev && s.prev.off, true);
  check('…and forward is still live', s.next && s.next.off, false);

  console.log('\n4. A bag with no photo is SKIPPED, never drawn empty');
  await press(page, '.seed-lb-next');          // MJ22 -> MJ23
  await press(page, '.seed-lb-next');          // MJ23 -> MJ25, MJ24 having none
  s = await lb(page);
  check('forward twice from MJ22 lands on MJ25, not MJ24', s.bag, 'MJ25');
  checkTrue('…on MJ25’s photo', (s.src || '').includes('mj25.jpg'));
  check('…forward is dimmed at the last bag', s.next && s.next.off, true);

  console.log('\n5. It does not start again at the end');
  await press(page, '.seed-lb-next');
  s = await lb(page);
  check('forward at the last bag changes nothing', s.bag, 'MJ25');

  console.log('\n6. A bag with no clean frame still shows a picture');
  check('Hide AI dots is not offered on MJ25, which has no clean frame',
        s.compare && s.compare.shown, false);
  await press(page, '.seed-lb-prev');
  s = await lb(page);
  check('…and is offered again on MJ23, which has one',
        [s.bag, s.compare && s.compare.shown], ['MJ23', true]);

  console.log('\n7. 左右 and 上下 both');
  await page.keyboard.press('ArrowLeft');
  s = await lb(page);
  check('ArrowLeft is back one', s.bag, 'MJ22');
  await page.keyboard.press('ArrowDown');
  s = await lb(page);
  check('ArrowDown is forward one', s.bag, 'MJ23');
  await page.keyboard.press('ArrowUp');
  s = await lb(page);
  check('ArrowUp is back one', s.bag, 'MJ22');
  await page.keyboard.press('ArrowRight');
  s = await lb(page);
  check('ArrowRight is forward one', s.bag, 'MJ23');
  await page.keyboard.press('Escape');
  s = await lb(page);
  check('…and Escape still closes it', s.open, false);
  await page.close();

  console.log('\n7b. An arrow off a CHANGED bag asks: Save, Don\u2019t save or Cancel');
  {
    const pg = await openPage(browser, AUDIT_ROWS);
    const first = await rowOf(pg, 'MJ22');
    await pg.evaluate(id => window.viewBagPhoto(id), first);
    const dirtyAndNext = () => pg.evaluate(() => {
      const L = document.getElementById('seed-photo-lightbox');
      L._edit = Object.assign(L._edit || {}, { dirty: true });
      L.querySelector('.seed-lb-next').click();
      const a = L.querySelector('.seed-lb-ask');
      return { ask: a && getComputedStyle(a).display !== 'none',
               title: a ? a.querySelector('.seed-lb-ask-t').textContent : '',
               bag: L.querySelector('.seed-lb-bag').textContent.trim() };
    });
    let r = await safe(dirtyAndNext, {});
    check('pressing next with changes opens the question, not the next bag', [r.ask, r.bag], [true, 'MJ22']);
    checkTrue('…naming the bag', /MJ22/.test(r.title || ''));
    r = await safe(() => pg.evaluate(() => {
      const L = document.getElementById('seed-photo-lightbox');
      L.querySelector('.seed-lb-ask-cancel').click();
      return { ask: getComputedStyle(L.querySelector('.seed-lb-ask')).display !== 'none',
               bag: L.querySelector('.seed-lb-bag').textContent.trim(), open: L.style.display === 'flex' };
    }), {});
    check('Cancel stays on the bag, still open', [r.ask, r.bag, r.open], [false, 'MJ22', true]);
    r = await safe(dirtyAndNext, {});
    r = await safe(async () => {
      await pg.evaluate(() => {
        window.__saved = 0;
        window._seedEditSave = async o => { window.__saved = o && o.stay ? 2 : 1; return true; };
        document.querySelector('#seed-photo-lightbox .seed-lb-ask-save').click();
      });
      await pg.waitForTimeout(300);
      return pg.evaluate(() => { const L = document.getElementById('seed-photo-lightbox');
        return { saved: window.__saved, bag: L.querySelector('.seed-lb-bag').textContent.trim(),
                 ask: getComputedStyle(L.querySelector('.seed-lb-ask')).display !== 'none', open: L.style.display === 'flex' }; });
    }, {});
    check('Save saves (staying open) and goes on to the next bag', [r.saved, r.bag, r.ask, r.open], [2, 'MJ23', false, true]);
    r = await safe(dirtyAndNext, {});
    r = await safe(async () => {
      await pg.evaluate(() => { window.__saved = 0; document.querySelector('#seed-photo-lightbox .seed-lb-ask-drop').click(); });
      await pg.waitForTimeout(300);
      return pg.evaluate(() => ({ saved: window.__saved,
        bag: document.querySelector('#seed-photo-lightbox .seed-lb-bag').textContent.trim() }));
    }, {});
    check('Don\u2019t save writes nothing and goes on', [r.saved, r.bag], [0, 'MJ25']);
    r = await safe(async () => {
      await pg.evaluate(() => {
        const L = document.getElementById('seed-photo-lightbox');
        L._edit = Object.assign(L._edit || {}, { dirty: true });
        L.querySelector('.seed-lb-prev').click();
      });
      await pg.keyboard.press('Escape');
      return pg.evaluate(() => { const L = document.getElementById('seed-photo-lightbox');
        return { ask: getComputedStyle(L.querySelector('.seed-lb-ask')).display !== 'none', open: L.style.display === 'flex' }; });
    }, {});
    check('Escape over the question closes only the question', [r.ask, r.open], [false, true]);
    await pg.close();
  }

  console.log('\n8. One bag with a photo is no sequence at all');
  const one = await openPage(browser, [AUDIT_ROWS[1], AUDIT_ROWS[2]]);
  const only = await rowOf(one, 'MJ23');
  await one.evaluate(id => window.viewBagPhoto(id), only);
  s = await lb(one);
  check('it still says which bag', s.bag, 'MJ23');
  check('…and draws no arrows, there being nowhere to go',
        [s.prev && s.prev.shown, s.next && s.next.shown], [false, false]);
  await one.close();

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
