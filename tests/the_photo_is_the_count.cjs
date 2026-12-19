/* THE PHOTO IS THE COUNT: tick a dot off, move a corner, and the audited
   figure follows.

   Three asks in one message, and they are one change:

     1. *"当我按进去这个招牌 我可以tick and untick 那个红点 也可以adjust
        四个角落"*
     2. *"所以当我按recount进入图二的界面是 只需要保留count this photo
        again, take a new photo, upload photo, 因为mark corner 已经换去
        步骤一了"*
     3. *"图三的号码也不需要手动key了 直接用red dot的数量"*

   WHAT IS DRIVEN HERE IS THE REAL PAGE. The only stubs are the counter
   itself (so the dots land where this file can tap them) and the board
   finder (so the outline is a known square); the canvas, the hit testing,
   the corner dragging, the re-bake, the save and the reload are the
   shipped ones.

   THE TAPS ARE REAL MOUSE PRESSES, never `el.click()` and never a
   synthetic event built in the page. This screen is a canvas: what is
   under the finger is decided by arithmetic on the box the picture is
   painted in, and an event dispatched at an element proves nothing about
   that. The same lesson the Transfer Data card's Show button taught one
   tab along.

   EVERY SECTION OPENS WITH A CONTROL, because almost every check here is
   about a figure CHANGING — and a page that simply drew nothing, or one
   that locked every box, would pass a careless version of all of them.

   Run: NODE_PATH=/opt/node-tools/node_modules node tests/the_photo_is_the_count.cjs
   with a static server on 8777 serving the repository root.              */
const fs = require('fs');
const { chromium } = require('playwright');

const BATCH = '242';
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}
function checkTrue(name, got) { check(name, !!got, true); }
/* A reader that throws takes the file down and leaves every check under it
   unasked, which proves nothing about the build it was run against. */
async function safe(fn, dflt) { try { return await fn(); } catch (e) { return dflt; } }

const SEEDS_ROW = {
  id: 'sr-1', batch_name: BATCH, transaction_type: 'Seeds_Received',
  breed_name: 'AA HYBRIDA 1S', quantity_change: 2000, plot_name: 'Pre-Nursery',
  transaction_date: '2026-09-01', created_at: '2026-09-01T02:00:00.000Z',
  workers: 4, remark: 'Supplier: AAR. MPOB: 123-456'
};

/* Nine seeds on a three-by-three grid, well clear of each other, inside an
   outline that is a plain square. Both are what let a tap in this file name
   the dot it is aiming at. */
const GRID = [];
for (const y of [200, 500, 800]) for (const x of [200, 500, 800]) GRID.push([y, x]);
const QUAD = [[100, 100], [100, 900], [900, 900], [900, 100]];

/* One real PNG, served for every stored photo. The editor LOADS the clean
   frame — an eleven-byte pretend JPEG decodes to nothing, the Image fails,
   and the canvas would never appear. */
let PNG_BYTES = null;

async function openPage(browser, auditRows) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
  page.on('pageerror', e => { if (!/MJMReview/.test(e.message)) console.log('  [page error] ' + e.message); });

  await page.addInitScript(({ seedsRow, audits }) => {
    window.__INSERTS = []; window.__DELETES = []; window.__TOASTS = [];
    window.__SEEDS_ROWS = [seedsRow];
    window.__AUDIT_ROWS = audits;
    function makeQuery() {
      const st = { filters: {}, types: null, del: false };
      const rows = () => {
        if (st.filters.transaction_type === 'Seed_Audit')     return window.__AUDIT_ROWS;
        if (st.filters.transaction_type === 'Seeds_Received') return window.__SEEDS_ROWS;
        return [];
      };
      const q = new Proxy({}, { get(_, p) {
        if (p === 'then') return (a, b) => Promise.resolve({ data: rows(), error: null }).then(a, b);
        if (p === 'in') return (c, v) => { if (c === 'transaction_type') st.types = v; return q; };
        if (p === 'delete') return () => { st.del = true; return q; };
        if (p === 'insert') return r => {
          const list = [].concat(r);
          window.__INSERTS.push(...list);
          const out = Promise.resolve({ data: list, error: null });
          return { select: () => out, then: (a, b) => out.then(a, b) };
        };
        if (p === 'eq') return (c, v) => {
          st.filters[c] = v;
          if (st.del && c === 'transaction_type') window.__DELETES.push(v);
          return q;
        };
        if (p === 'maybeSingle' || p === 'single')
          return () => Promise.resolve({ data: rows()[0] || null, error: null });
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
  }, { seedsRow: SEEDS_ROW, audits: auditRows });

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
  /* The stored photo, read back as a real picture. Without a body the
     editor's own fetch fails and the row quietly stays a flat image —
     which is the fallback under test in section 7 and would then pass
     everywhere by accident. */
  await page.route('**files.test/**', r => r.fulfill({
    status: 200, contentType: 'image/png', body: PNG_BYTES,
    headers: { 'access-control-allow-origin': '*' } }));
  await page.route('**://*.supabase.co/**',     r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));

  await page.goto('http://localhost:8777/operation/operation_batch_detail.html?id=' + BATCH,
                  { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.saveSeedAudit === 'function', { timeout: 15000 });
  await page.evaluate(({ grid, quad }) => {
    window.showToast = (m, t) => { window.__TOASTS.push({ m, t }); };
    /* The counter and the board finder, and nothing else. The real counter
       reads pixels, so where its dots land is not a thing this file could
       aim a tap at. */
    /* It honours the outline it is handed, as the real one does
       (_seedCountLocal filters with _seedInsidePoly), so a Recount after a
       corner moved counts only what is inside. */
    window._seedCountLocal  = async (_src, q) => {
      const poly = q ? window._seedQuadPx(q, 1000, 1000) : null;
      const pts = grid.filter(([y, x]) => !poly || window._seedInsidePoly(poly, x, y)).map(p => [p[0], p[1]]);
      return { count: pts.length, points: pts };
    };
    window._seedFindBoard   = async () => quad.map(p => [p[0], p[1]]);
  }, { grid: GRID, quad: QUAD });
  await page.waitForSelector('.t8-bag-row', { state: 'attached', timeout: 10000 });
  return page;
}

/* A photograph taken the way the camera path takes one: a real canvas, a
   real blob, through the shipped handler. */
async function countOneBag(page, rowId) {
  await page.evaluate(async (id) => {
    const c = document.createElement('canvas');
    c.width = 600; c.height = 600;
    const x = c.getContext('2d');
    x.fillStyle = '#efe7d8'; x.fillRect(0, 0, 600, 600);
    x.fillStyle = '#2a2018';
    for (let i = 0; i < 9; i++) x.fillRect(40 + (i % 3) * 180, 40 + ((i / 3) | 0) * 180, 60, 60);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    await window.handleBagPhoto({ files: [new File([blob], 'bag.png', { type: 'image/png' })], value: '' }, id);
  }, rowId);
  await page.waitForFunction(id => {
    const el = document.getElementById(id).querySelector('.t8-verify-result');
    return el && /counted/i.test(el.textContent);
  }, rowId, { timeout: 15000 });
}

// Where an image point (0–1000 space) lands on the screen right now.
async function atPoint(page, y, x) {
  return await page.evaluate(([yy, xx]) => {
    const cv = document.querySelector('.seed-lb-canvas');
    if (!cv || cv.style.display === 'none') return null;
    const b = cv.getBoundingClientRect();
    if (!b.width || !b.height) return null;
    return [b.left + (xx / 1000) * b.width, b.top + (yy / 1000) * b.height];
  }, [y, x]);
}
async function tapAt(page, y, x) {
  const p = await atPoint(page, y, x);
  if (!p) return false;
  await page.mouse.click(p[0], p[1]);
  await page.waitForTimeout(60);
  return true;
}
async function dragFromTo(page, y1, x1, y2, x2) {
  const a = await atPoint(page, y1, x1), b = await atPoint(page, y2, x2);
  if (!a || !b) return false;
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  await page.mouse.move(b[0], b[1], { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(60);
  return true;
}
// What the lightbox is showing, read off the screen and nothing else.
function lbState() {
  const lb = document.getElementById('seed-photo-lightbox');
  if (!lb) return { open: false };
  const cv = lb.querySelector('.seed-lb-canvas');
  const img = lb.querySelector('img');
  const count = (lb.querySelector('.seed-lb-count') || {}).textContent || '';
  const m = count.match(/^([\d,]+)\s*seeds/);
  const out = count.match(/([\d,]+)\s*outside/);
  return {
    open: lb.style.display === 'flex',
    canvas: !!cv && cv.style.display !== 'none',
    image: !!img && img.style.display !== 'none' && !!img.getAttribute('src'),
    seeds: m ? Number(m[1].replace(/,/g, '')) : null,
    outside: out ? Number(out[1].replace(/,/g, '')) : 0,
    save: !!lb.querySelector('.seed-lb-save') && lb.querySelector('.seed-lb-save').style.display !== 'none',
    recount: !!lb.querySelector('.seed-lb-recount') && lb.querySelector('.seed-lb-recount').style.display !== 'none',
    cap: (lb.querySelector('.seed-lb-cap') || {}).textContent || ''
  };
}
function rowState(id) {
  const r = document.getElementById(id);
  if (!r) return null;
  const rec = r.querySelector('.t8-received-qty');
  const sup = r.querySelector('.t8-supplier-qty');
  const thumb = r.querySelector('.t8-photo-thumb');
  return {
    rec: rec.value, recLocked: !!rec.readOnly, supLocked: !!sup.readOnly,
    /* ASSERTED AS AN ABSENCE. A line under the box saying "from the photo
       count" or "keyed by hand" was the same answer the box already gives by
       being green and shut, or white and open — the office: *"那些字不需要"*.
       A later hand drawing it back is how a removal like this comes round
       again, so the row is asked for the element itself. */
    note: !!r.querySelector('.t8-rec-note'),
    /* The chip is a DOOR, the size Transplanting's own map chip is. */
    thumbBox: thumb ? [thumb.clientWidth, thumb.clientHeight] : null,
    thumbShown: !!thumb && !thumb.classList.contains('hidden'),
    said: (r.querySelector('.t8-verify-result').textContent || '').trim(),
    recountBtn: !!r.querySelector('.t8-photo-btn') && !r.querySelector('.t8-photo-btn').classList.contains('hidden')
  };
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

  /* One real PNG for every stored photo, made the same way the page makes
     one, so nothing in this file carries a picture pasted in as base64. */
  {
    const p = await browser.newPage();
    const b64 = await p.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 600; c.height = 600;
      const x = c.getContext('2d'); x.fillStyle = '#efe7d8'; x.fillRect(0, 0, 600, 600);
      return c.toDataURL('image/png').split(',')[1];
    });
    PNG_BYTES = Buffer.from(b64, 'base64');
    await p.close();
  }

  // ───────────────────────────────────────────────────────────────────
  console.log('\n1. A counted bag opens as a picture you can tick');
  const page = await openPage(browser, []);
  const rowId = await page.evaluate(() => {
    const r = document.querySelector('.t8-bag-row');
    r.querySelector('.t8-bag-no').value = 'MJ23';
    const sup = r.querySelector('.t8-supplier-qty');
    sup.value = '9'; sup.dispatchEvent(new Event('input', { bubbles: true }));
    return r.id;
  });
  await countOneBag(page, rowId);

  const afterCount = await safe(() => page.evaluate(rowState, rowId), null);
  /* ASK 3. The office never keyed 9 — the count did. */
  check('the audited figure is the count, not something keyed', afterCount && afterCount.rec, '9');
  check('…and the box no longer takes keystrokes', afterCount && afterCount.recLocked, true);
  check('…with no line under it saying so as well', afterCount && afterCount.note, false);
  check('no Recount on the row once the photo can be ticked (the photo itself does it)', afterCount && afterCount.recountBtn, false);
  /* 我可以直接按图片 把垃圾桶放小小在图片左边: no View button, a small bin to
     the LEFT of the chip, and the chip is what opens the photo. */
  const lay = await safe(() => page.evaluate(id => {
    const r = document.getElementById(id);
    const act = r.querySelector('.t8-photo-actions');
    const words = Array.from(act.querySelectorAll('button')).map(b => b.textContent.trim()).join('|');
    const del = act.querySelector('.t8-photo-del').getBoundingClientRect();
    const th  = r.querySelector('.t8-photo-thumb').getBoundingClientRect();
    return { words, binLeft: del.right <= th.left + 1, binSmall: del.width <= 32 && del.height <= 32 };
  }, rowId), {});
  check('no View button on the row', /view/i.test(lay.words || ''), false);
  check('the bin sits to the LEFT of the photo', lay.binLeft, true);
  check('…and is small', lay.binSmall, true);
  /* THE CONTROL. A build that simply locked the row would pass every check
     above it and be useless: the supplier figure is the office's own and
     must stay keyable. */
  check('CONTROL · the supplier figure is still keyed by hand', afterCount && afterCount.supLocked, false);

  await safe(() => page.evaluate(id => window.viewBagPhoto(id), rowId));
  await page.waitForTimeout(500);
  const opened = await safe(() => page.evaluate(lbState), { open: false });
  checkTrue('pressing View opens it', opened.open);
  check('…on a canvas, which is what can be tapped', opened.canvas, true);
  check('…and not on the flat picture', opened.image, false);
  check('…reading the nine seeds it counted', opened.seeds, 9);
  checkTrue('…and saying what to do with them',
            /tap a seed to add or remove/i.test(opened.cap));
  check('CONTROL · nothing is offered to save before anything is changed', opened.save, false);
  // THE BAR IS UNDER THE PHOTO, never over it -- the office: 底下的挡住我视线.
  const vp0 = page.viewportSize();
  await safe(() => page.setViewportSize({ width: 900, height: 620 }));
  await page.waitForTimeout(150);
  const overlap = await safe(() => page.evaluate(() => {
    const lb = document.getElementById('seed-photo-lightbox');
    const cv = lb.querySelector('.seed-lb-canvas').getBoundingClientRect();
    const bar = lb.querySelector('.seed-lb-bar').getBoundingClientRect();
    return Math.round(cv.bottom - bar.top);
  }), 999);
  checkTrue('the button bar does not cover the photo (overlap ' + overlap + 'px)', overlap <= 0);
  if (vp0) await safe(() => page.setViewportSize(vp0));
  await page.waitForTimeout(150);

  // ───────────────────────────────────────────────────────────────────
  console.log('\n2. Tap a seed to take it off, tap again to put one on');
  const tappedOff = await tapAt(page, 200, 200);
  const off = await safe(() => page.evaluate(lbState), {});
  checkTrue('the tap landed on the picture', tappedOff);
  check('a tapped seed leaves the count', off.seeds, 8);
  check('…and Save is offered once something has changed', off.save, true);
  /* THE CONTROL for the half above: the ROW must not have moved. Nothing
     is written until Save, so a build that wrote on every tap would be
     caught here and nowhere else. */
  const midRow = await safe(() => page.evaluate(rowState, rowId), null);
  check('CONTROL · the row still reads 9 — nothing is written on a tap', midRow && midRow.rec, '9');

  await tapAt(page, 350, 350);
  const on = await safe(() => page.evaluate(lbState), {});
  check('a tap on bare tray puts a seed on', on.seeds, 9);

  await safe(() => page.evaluate(() => document.querySelector('.seed-lb-cancel').click()));
  await page.waitForTimeout(80);
  const undone = await safe(() => page.evaluate(lbState), {});
  check('Undo all goes back to the dots it opened on', undone.seeds, 9);
  check('…and takes Save away again', undone.save, false);

  // ───────────────────────────────────────────────────────────────────
  console.log('\n3. A corner moved takes seeds out of the count — and gives them back');
  const back0recount = (await safe(() => page.evaluate(lbState), {})).recount;
  const dragged = await dragFromTo(page, 100, 100, 600, 600);
  const pulled = await safe(() => page.evaluate(lbState), {});
  checkTrue('the corner could be dragged', dragged);
  check('CONTROL · Recount was not offered before a corner moved', back0recount, false);
  check('a corner moved offers Recount', pulled.recount, true);
  checkTrue('seeds outside the outline leave the count', pulled.seeds < 9);
  checkTrue('…and are counted as outside rather than deleted', pulled.outside > 0);
  check('…outside plus inside is still every dot', (pulled.seeds + pulled.outside), 9);

  await dragFromTo(page, 600, 600, 100, 100);
  const back = await safe(() => page.evaluate(lbState), {});
  /* THE WHOLE ARGUMENT FOR FILTERING RATHER THAN DELETING: a corner pulled
     in by mistake costs nothing. */
  check('dragging it back brings them back', back.seeds, 9);
  check('…with nothing left outside', back.outside, 0);
  check('…and Recount goes away, the outline being the one it was counted with', back.recount, false);

  // ───────────────────────────────────────────────────────────────────
  console.log('\n3b. Recount counts again inside the outline as it now stands');
  await dragFromTo(page, 100, 100, 600, 600);
  await safe(() => page.evaluate(() => document.querySelector('.seed-lb-recount').click()));
  await page.waitForFunction(() => {
    const b = document.querySelector('.seed-lb-recount');
    return b && b.style.display === 'none';
  }, null, { timeout: 10000 }).catch(() => {});
  const rec = await safe(() => page.evaluate(lbState), {});
  check('after Recount every dot is inside the new outline', rec.outside, 0);
  checkTrue('…the count is what lies inside it', rec.seeds != null && rec.seeds < 9);
  check('…Recount is taken away again', rec.recount, false);
  check('…and Save is offered to keep it', rec.save, true);
  const recRow = await safe(() => page.evaluate(rowState, rowId), null);
  check('CONTROL · the row still reads 9 — Recount writes nothing', recRow && recRow.rec, '9');
  await safe(() => page.evaluate(() => document.querySelector('.seed-lb-cancel').click()));
  await page.waitForTimeout(80);
  const recUndo = await safe(() => page.evaluate(lbState), {});
  check('Undo all puts back the nine it opened on', recUndo.seeds, 9);
  check('…inside the outline it opened on', recUndo.outside, 0);

  // ───────────────────────────────────────────────────────────────────
  console.log('\n4. Save puts the new count on the row');
  await tapAt(page, 800, 800);
  await safe(() => page.evaluate(() => document.querySelector('.seed-lb-save').click()));
  await page.waitForFunction(() => {
    const lb = document.getElementById('seed-photo-lightbox');
    return !lb || lb.style.display !== 'flex';
  }, null, { timeout: 10000 }).catch(() => {});
  const saved = await safe(() => page.evaluate(rowState, rowId), null);
  check('the audited figure follows the dots', saved && saved.rec, '8');
  check('…and is still the count rather than a keyed figure', saved && saved.recLocked, true);
  checkTrue('…the row says so', saved && /counted\s*8\b/i.test(saved.said));
  checkTrue('…and it is a mismatch now, the supplier having said 9',
            saved && /Mismatch/i.test(saved.said));
  /* A mismatch is the row to look at, so it keeps its picture open — that
     half is unchanged and is the control for the size check in section 6. */
  check('…and a mismatch still shows its picture', saved && saved.thumbShown, true);

  // ───────────────────────────────────────────────────────────────────
  console.log('\n5. The dots survive a save and come back tickable');
  await safe(() => page.evaluate(() => { window.__INSERTS = []; }));
  await safe(() => page.evaluate(() => window.saveSeedAudit()));
  await page.waitForFunction(() => window.__INSERTS.length > 0, { timeout: 10000 }).catch(() => {});
  const written = await safe(() => page.evaluate(() =>
    window.__INSERTS.filter(r => r.transaction_type === 'Seed_Audit')), []);
  checkTrue('the save carries the edited count', written[0] && /AiCount:8\b/.test(written[0].remark));
  checkTrue('…AND THE DOTS THEMSELVES', written[0] && /\sDots:[0-9a-z]+/.test(written[0].remark));
  checkTrue('…and the outline they are counted inside', written[0] && /\sQuad:[0-9a-z]+/.test(written[0].remark));
  checkTrue('…and the audited quantity is the count', written[0] && /ReceivedQty:8\b/.test(written[0].remark));
  await page.close();

  const back2 = await openPage(browser, [{
    id: 'sa-1', batch_name: BATCH, transaction_type: 'Seed_Audit',
    plot_name: written[0] ? written[0].plot_name : 'MJ23',
    quantity_change: written[0] ? written[0].quantity_change : 8,
    transaction_date: '2026-09-01', created_at: '2026-09-29T02:00:00Z',
    remark: written[0] ? written[0].remark : ''
  }]);
  const reRow = await safe(() => back2.evaluate(() => document.querySelector('.t8-bag-row').id), null);
  await safe(() => back2.evaluate(id => window.viewBagPhoto(id), reRow));
  await back2.waitForTimeout(900);
  const reopened = await safe(() => back2.evaluate(lbState), { open: false });
  checkTrue('the photo opens again after a reload', reopened.open);
  check('…still on the canvas, so it can still be ticked', reopened.canvas, true);
  check('…with the dots that were saved', reopened.seeds, 8);
  await safe(() => back2.evaluate(() => document.getElementById('seed-photo-lightbox').click()));
  await back2.close();

  // ───────────────────────────────────────────────────────────────────
  console.log('\n6. Recount no longer offers to mark the corners');
  const r6 = await openPage(browser, []);
  const r6Row = await r6.evaluate(() => document.querySelector('.t8-bag-row').id);
  await countOneBag(r6, r6Row);
  const chooser = await safe(() => r6.evaluate(id => {
    window.onBagCountBtn(id);
    const el = document.getElementById('recount-chooser');
    return {
      shown: el ? el.style.display : null,
      manual: el ? !!el.querySelector('#recount-manual') : null,
      same:   el ? /count this photo again/i.test(el.querySelector('#recount-same').textContent) : false,
      fresh:  el ? /take a new photo/i.test(el.querySelector('#recount-new').textContent) : false,
      upload: el ? /upload photo/i.test(el.querySelector('#recount-upload').textContent) : false
    };
  }, r6Row), {});
  check('the dialog opens', chooser.shown, 'flex');
  check('…AND MARK THE CORNERS IS GONE — they are on the photo now', chooser.manual, false);
  checkTrue('…count this photo again stays', chooser.same);
  checkTrue('…take a new photo stays', chooser.fresh);
  checkTrue('…upload photo stays', chooser.upload);
  await safe(() => r6.evaluate(() => document.getElementById('recount-cancel').click()));
  await r6.close();

  /* THE FALLBACK IS NOT THE BUTTON AND MUST NOT HAVE GONE WITH IT. A photo
     whose tray cannot be found still has to ask, or it cannot be counted at
     all. Read off the shipped file WITH THE COMMENTS STRIPPED, because the
     comment where the button stood quotes the office saying the words. */
  const src = fs.readFileSync(__dirname + '/../operation/operation_batch_detail.html', 'utf8');
  /* STRIPPING COMMENTS OUT OF AN HTML FILE IS NOT STRIPPING THEM OUT OF JS,
     and the plain block-comment sweep this repository is full of ATE 38% OF
     THIS PAGE — 503,062 characters of 1,320,553. `accept="image/*"` is an
     attribute, not a comment opener, and the fake comment it opens runs to
     the next real one, taking the bag row's own markup with it. An ABSENCE
     asked of a swallowed region passes for the wrong reason, which is the
     worst way for a check like this to be green.

     So: HTML comments first — this file's prose quotes the office saying the
     very words these checks forbid — then a block comment only where it does
     not open against a quote or a word character, then line comments. */
  const bare = src
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/(^|[^"'\w])\/\*[\s\S]*?\*\//g, '$1 ')
    .replace(/^\s*\/\/.*$/gm, '');
  /* The sweep must not have eaten the page again. Without this the four
     checks under it are asked of whatever survived. */
  checkTrue('the comment sweep left the bag row standing',
            /class="[^"]*t8-bag-row/.test(bare) && /class="[^"]*t8-received-qty/.test(bare));
  check('the button is gone from the page, not only from the screen',
        /recount-manual/.test(bare), false);
  checkTrue('…and a tray that cannot be found still asks for its corners',
            /_seedPickBoard\(\s*source\s*,\s*null/.test(bare));
  checkTrue('…and so does a brand-new photo', /_seedPickBoard\(\s*dataUrl\s*,\s*null/.test(bare));

  /* THE CHIP IS THE SIZE OF THE ONE IT WAS TOLD TO MATCH — the office:
     *"图片我也要缩小 太大了 小图就好 像transplant那样小"*. Asked of the SOURCE
     and against Transplanting's own chip rather than against a number typed
     in here, because "like transplant" is the ask: pin it to 80 and the two
     drift apart the day that one is re-sized. The harness serves an empty
     Tailwind, so there is nothing to measure — `w-20` paints nothing here. */
  const sizeOf = cls => {
    const m = bare.match(new RegExp('class="[^"]*' + cls + '[^"]*"'));
    const w = m && m[0].match(/\bw-(\d+)\b/), h = m && m[0].match(/\bh-(\d+)\b/);
    return (w && h) ? [w[1], h[1]] : null;
  };
  const tp = sizeOf('t3-map-open'), bag = sizeOf('t8-photo-thumb');
  checkTrue('Transplanting still has a chip to match', !!tp);
  check('the bag photo is the same size as it', bag, tp);
  check('…and square, which is what makes it a chip', bag && bag[0] === bag[1], true);
  check('…with the full-width 160px picture gone', /max-height:160px/.test(bare), false);

  // ───────────────────────────────────────────────────────────────────
  console.log('\n7. CONTROL · a photo whose dots were never kept opens as a picture');
  /* Everything above would pass just as green on a build that turned EVERY
     photo into a canvas. A row counted before the dots were stored has
     none, and nothing can take them back out of a JPEG. */
  const old = await openPage(browser, [{
    id: 'sa-2', batch_name: BATCH, transaction_type: 'Seed_Audit',
    plot_name: 'MJ09', quantity_change: 250, transaction_date: '2026-09-01',
    created_at: '2026-09-29T02:00:00Z',
    remark: 'Seed audit. SupplierQty:250. ReceivedQty:250. AiCount:250. PhotoUrl:https://files.test/a.png SrcUrl:https://files.test/b.png'
  }]);
  const oldRow = await safe(() => old.evaluate(() => document.querySelector('.t8-bag-row').id), null);
  await safe(() => old.evaluate(id => window.viewBagPhoto(id), oldRow));
  await old.waitForTimeout(900);
  const flat = await safe(() => old.evaluate(lbState), { open: false });
  checkTrue('it still opens', flat.open);
  check('…as the flat picture it has always been', flat.image, true);
  check('…and not as a canvas with nothing on it', flat.canvas, false);
  checkTrue('…saying how to make it tickable', /recount/i.test(flat.cap));
  /* THE ROW HAS NO RECOUNT ANY MORE, so the way to tick an old photo is on
     the photo itself -- the office: 那些我还没按recount的 怎么办. */
  const makeBtn = await safe(() => old.evaluate(() => {
    const b = document.querySelector('#seed-photo-lightbox .seed-lb-makebar');
    return !!b && getComputedStyle(b).display !== 'none' && /recount/i.test(b.textContent);
  }), false);
  check('the photo has a bar under it with Recount', makeBtn, true);
  const ticked = await safe(() => old.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 200;
    const png = c.toDataURL('image/png');
    window._seedUrlToDataUrl = async () => png;
    window._uploadBagPhotos = async () => {};
    document.querySelector('#seed-photo-lightbox .seed-lb-make').click();
    await new Promise(r => setTimeout(r, 900));
    const lb = document.getElementById('seed-photo-lightbox');
    return { canvas: getComputedStyle(lb.querySelector('.seed-lb-canvas')).display !== 'none',
             make: getComputedStyle(lb.querySelector('.seed-lb-makebar')).display !== 'none' };
  }), {});
  check('…and pressing it makes the dots tickable', ticked.canvas, true);
  check('…and the button goes once they are', ticked.make, false);
  const oldRowState = await safe(() => old.evaluate(rowState, oldRow), null);
  check('no Recount on the row of an old photo either: delete it and count again', oldRowState && oldRowState.recountBtn, false);
  const afterDel = await safe(() => old.evaluate(id => {
    window.confirm = () => true;
    window.deleteBagPhoto(id);
    const r = document.getElementById(id);
    const btn = r.querySelector('.t8-photo-btn');
    return { btn: !btn.classList.contains('hidden'), label: btn.textContent.trim(),
             chip: !r.querySelector('.t8-photo-actions').classList.contains('hidden') };
  }, oldRow), {});
  check('deleting the photo brings back the button for a new one', afterDel.btn, true);
  checkTrue('…which counts a new photo', /count seeds/i.test(afterDel.label || ''));
  check('…and the chip goes', afterDel.chip, false);
  await safe(() => old.evaluate(() => document.getElementById('seed-photo-lightbox').click()));

  // ───────────────────────────────────────────────────────────────────
  console.log('\n8. CONTROL · a figure somebody keyed before this is KEPT');
  /* The rule is *the count is the audit figure*, and the exception is the
     one this file already has one tab along: the field fills an empty cell,
     it never writes over a full one. A row saved reading 248 against a
     count of 250 is somebody's own correction. */
  const kept = await openPage(browser, [{
    id: 'sa-3', batch_name: BATCH, transaction_type: 'Seed_Audit',
    plot_name: 'MJ10', quantity_change: 248, transaction_date: '2026-09-01',
    created_at: '2026-09-29T02:00:00Z',
    remark: 'Seed audit. SupplierQty:250. ReceivedQty:248. AiCount:250. PhotoUrl:https://files.test/a.png'
  }]);
  const keptRow = await safe(() => kept.evaluate(() => document.querySelector('.t8-bag-row').id), null);
  const keptState = await safe(() => kept.evaluate(rowState, keptRow), null);
  check('the figure the office keyed is still on the row', keptState && keptState.rec, '248');
  check('…and is still theirs to change', keptState && keptState.recLocked, false);
  check('…with no line under it explaining itself', keptState && keptState.note, false);
  /* The count it disagrees with is not lost with the line: it is two columns
     along on the verify line, where it has always been, and that is the whole
     reason the line could go. */
  checkTrue('…and the photo count is still on the row, where it always was',
            keptState && /counted\s*250\b/i.test(keptState.said));
  await kept.close();
  await old.close();

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
