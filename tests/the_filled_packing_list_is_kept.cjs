/* THE FILLED PACKING LIST IS KEPT WITH THE SEED AUDIT, FROM BATCH 281 ON.

   A box under the AI scan takes the supplier sheet after the count (photos or
   PDFs, several at once), writes them onto one Seed_Audit_PackingList row the
   moment they are picked, and a cross takes one off the record. Lifts the
   real code out of the shipped page; only the database, storage and toasts
   are stubbed.
   Run: NODE_PATH=/opt/node22/lib/node_modules node tests/the_filled_packing_list_is_kept.cjs */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'operation', 'operation_batch_detail.html'), 'utf8');
let failed = 0;
const ok = (c, m) => { if (c) console.log('pass  ' + m); else { console.log('FAIL  ' + m); failed++; } };

const slice = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i); return i < 0 || j < 0 ? null : SRC.slice(i, j); };
const code = slice('let t8FilledDocs = [];', 'function calcSeedAudit()');
const save = slice('async function saveSeedAudit()', '// ── Download Seed Audit Report as PDF');
ok(!!save, 'the Seed Audit save is in the page');
ok(/tabIdx === 8 && typeof window._t8FilledMissing === 'function' && window._t8FilledMissing\(\)/.test(SRC), 'a sign-off of Seed Audit asks for it too');
const codec = slice('const T6_DOC_SEP', 'let t6_plotData');
ok(!!code, 'the filled packing list code is in the page');
ok(/id="t8-filled-input"[^>]*\bmultiple\b/.test(SRC), 'its picker takes several files');
ok(SRC.indexOf('id="t8-filled-zone"') > SRC.indexOf('id="t8-dropzone"'), 'it sits under the AI scan box');
/* *"upload的东西直接进去该格子里 不然完全不知道谁是谁"*. The chips hung UNDER
   the dashed box, hard left, between it and the green AI scan box above, so
   by the look of them they belonged to neither. No closing div between the
   two ids is exactly "the list is inside the box". */
const zoneToList = slice('id="t8-filled-zone"', 'id="t8-filled-list"');
ok(!!zoneToList && !/<\/div>/.test(zoneToList), 'the files are drawn INSIDE the box, not hanging under it');
ok(/'Seed_Audit_Action', 'Seed_Audit_PackingList'\]/.test(SRC), 'the row belongs to the Seed Audit tab');
ok(/loadFilledPackingList\(batchId\)/.test(SRC), 'opening the tab loads it');
const REP = fs.readFileSync(path.join(__dirname, '..', 'operation', 'operation_reports.html'), 'utf8');
ok(/'Seed_Audit_PackingList'/.test(REP.slice(REP.indexOf('SUMMARY_SKIP_TYPES'), REP.indexOf('SUMMARY_SKIP_TYPES') + 300)), 'the summary report skips the row');
if (!code || !codec) { console.log(`\n${failed} failure(s)`); process.exit(1); }

(async () => {
  const browser = await chromium.launch();
  const pg = await browser.newPage();
  await pg.setContent(`<div id="tab-8"><input id="f-batchno"><input id="f-brand" value="AA"><input id="f-datereceived" value="2026-11-10">
    <div id="t8-filled-wrap" class="hidden"><div id="t8-filled-zone"><input type="file" id="t8-filled-input" multiple><p id="t8-filled-hint"></p>
    <div id="t8-filled-list"></div></div></div><button id="save-t8-btn">Save</button><div id="rowsbox"><div class="t8-bag-row" id="r1"><input class="t8-bag-no" value="14525"><input class="t8-supplier-qty" value="250"><input class="t8-received-qty" value="250"></div></div><textarea id="t8-batch-remark"></textarea></div>`);
  await pg.addScriptTag({ content: `
    window.rows = []; window.toasts = []; window.uploads = 0; window.viewed = null; window.ops = [];
    function showToast(m, t) { toasts.push({ m, t }); }
    function _escAttr(v) { return String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'); }
    function withEditMeta(p) { return p; }
    async function safeInsertLogs(list) { ops.push('insert'); list.forEach(r => rows.push(Object.assign({ created_at: new Date().toISOString() }, r))); return { error: null }; }
    async function _t3ReadFile(f) { return 'data:' + (f.type || 'image/jpeg') + ';base64,AAAA'; }
    async function _uploadBatchDoc(folder, b, label, d) { uploads++; if (label.endsWith('-1') && window.failSecond) return null; return 'https://x/' + folder + '/' + label + (d.startsWith('data:application/pdf') ? '.pdf' : '.jpg'); }
    function _openDocViewer(u, n) { viewed = { u, n }; }
    window.confirm = () => true;
    function q(type, batch) { return rows.filter(r => r.transaction_type === type && r.batch_name === batch); }
    const _supabase = { from() { const f = {}; let t, b, del = false;
      const b2 = { select() { return b2; }, delete() { del = true; return b2; },
        eq(c, v) { if (c === 'batch_name') b = v; if (c === 'transaction_type') t = v; if (del && b && t) { ops.push('delete'); window.rows = rows.filter(r => !(r.transaction_type === t && r.batch_name === b)); return Promise.resolve({ error: null }); } return b2; },
        order() { return b2; }, limit() { return Promise.resolve({ data: q(t, b).slice(-1), error: null }); } };
      return b2; } };
    ${codec}
    ${code}
    const seedAuditPhotoState = {}; let _seedAuditDirty = true;
    function readNumericInput(el) { return Number(el.value) || 0; }
    function setEditMetaUI() {}
    ${save || ''}
    window.save = typeof saveSeedAudit === 'function' ? saveSeedAudit : null;
    window.api = { load: loadFilledPackingList, up: uploadFilledPackingList, rm: removeFilledPackingList, open: openFilledPackingList, docs: () => t8FilledDocs, render: renderFilledPackingList };
    window.picked = 0;
    document.getElementById('t8-filled-input').click = () => { window.picked++; };
    window.f = (n, t) => new File(['x'], n, { type: t || 'image/jpeg' });
    window.setBatch = v => { document.getElementById('f-batchno').value = v; };
    window.shown = id => !document.getElementById(id).classList.contains('hidden');
  ` });

  await pg.evaluate(async () => { setBatch('280'); await api.load('280'); });
  ok(!(await pg.evaluate(() => shown('t8-filled-wrap'))), 'batch 280: no box');
  await pg.evaluate(async () => { await api.up([f('a.jpg')]); });
  let r = await pg.evaluate(() => ({ rows: rows.length, t: toasts.pop() }));
  ok(r.rows === 0 && /281/.test(r.t.m), 'batch 280: an upload is refused and nothing written');

  await pg.evaluate(async () => { setBatch('280'); await save(); });
  r = await pg.evaluate(() => ({ audits: rows.filter(x => x.transaction_type === 'Seed_Audit').length, t: toasts.pop() }));
  ok(r.audits === 1 && r.t.t === 'success', 'batch 280: saves without it');
  await pg.evaluate(() => { window.rows = []; });

  await pg.evaluate(async () => { setBatch('281'); await api.load('281'); await save(); });
  r = await pg.evaluate(() => ({ n: rows.filter(x => x.transaction_type === 'Seed_Audit').length, t: toasts.pop() }));
  ok(r.n === 1 && r.t.t === 'success', 'batch 281 with no filled packing list: Save still goes through -> ' + JSON.stringify(r.t));
  ok(await pg.evaluate(() => window._t8FilledMissing && window._t8FilledMissing() === true), 'and a sign-off is told it is missing');
  await pg.evaluate(async () => { setBatch('281'); await api.load('281'); });
  ok(await pg.evaluate(() => shown('t8-filled-wrap') && shown('t8-filled-zone')), 'batch 281: the box is there');
  await pg.evaluate(async () => { await api.up([f('page 1.jpg'), f('page 2.pdf', 'application/pdf')]); });
  r = await pg.evaluate(() => ({ rows: rows.filter(x => x.transaction_type === 'Seed_Audit_PackingList'), docs: api.docs(), t: toasts.pop(), chips: document.querySelectorAll('.t8-filled-open').length }));
  ok(r.rows.length === 1 && r.rows[0].transaction_type === 'Seed_Audit_PackingList' && r.rows[0].quantity_change === 0, 'two files, ONE row, quantity nought');
  ok(r.docs.length === 2 && r.docs[0].name === 'page 1.jpg', 'both files are on the record, names kept (a space included)');
  ok(r.t.t === 'success' && r.chips === 2, 'it says so and draws both');

  /* 不然完全不知道谁是谁 — the chip has to be IN the box it was dropped on. */
  ok(await pg.evaluate(() => document.getElementById('t8-filled-zone')
      .contains(document.querySelector('.t8-filled-open'))), 'the file sits inside the box, not under it');
  /* And then the box must not swallow it: the whole box opens the picker. */
  await pg.evaluate(() => { window.picked = 0; window.viewed = null; document.querySelector('.t8-filled-open').click(); });
  r = await pg.evaluate(() => ({ picked, viewed }));
  ok(r.picked === 0 && r.viewed && r.viewed.n === 'page 1.jpg', 'pressing a file opens it and does NOT open the picker');
  /* The cross is pressed with the confirm answering NO, so the guard is
     driven without moving the list the checks below are counting. */
  await pg.evaluate(() => { window.confirm = () => false; window.picked = 0;
    document.querySelector('.t8-filled-x').click(); });
  await pg.waitForTimeout(20);
  r = await pg.evaluate(() => { window.confirm = () => true; return { picked, n: api.docs().length }; });
  ok(r.picked === 0 && r.n === 2, '…and nor does pressing its cross');
  await pg.evaluate(() => { window.picked = 0; document.getElementById('t8-filled-hint').click(); });
  ok(await pg.evaluate(() => picked === 1), '…while the box itself still opens it');

  await pg.evaluate(async () => { await save(); });
  r = await pg.evaluate(() => ({ audits: rows.filter(x => x.transaction_type === 'Seed_Audit').length, t: toasts.pop() }));
  ok(r.audits === 1 && r.t.t === 'success', 'with it attached, Save goes through too');
  ok(await pg.evaluate(() => window._t8FilledMissing() === false), 'and a sign-off is no longer refused');
  await pg.evaluate(async () => { api.docs().length = 0; await api.load('281'); });
  ok(await pg.evaluate(() => api.docs().length === 2), 'reopening the batch reads both back');

  await pg.evaluate(async () => { await api.up([f('page 3.jpg')]); });
  ok(await pg.evaluate(() => api.docs().length === 3 && q('Seed_Audit_PackingList','281').length === 1), 'a later upload ADDS to the list, still one row');

  await pg.evaluate(() => api.open(1));
  ok(await pg.evaluate(() => viewed && /\.pdf$/.test(viewed.u) && viewed.n === 'page 2.pdf'), 'pressing a file opens it');

  await pg.evaluate(async () => { await api.rm(0); });
  r = await pg.evaluate(() => ({ docs: api.docs().map(d => d.name), rows: q('Seed_Audit_PackingList','281').length }));
  ok(r.docs.join() === 'page 2.pdf,page 3.jpg' && r.rows === 1, 'the cross takes ONE file off and leaves the rest');

  await pg.evaluate(async () => { window.failSecond = true; await api.up([f('p4.jpg'), f('p5.jpg')]); window.failSecond = false; });
  r = await pg.evaluate(() => ({ n: api.docs().length, t: toasts.pop() }));
  ok(r.n === 3 && r.t.t === 'warn', 'one file failing keeps the other and warns');

  await pg.evaluate(async () => { document.getElementById('tab-8').classList.add('mjm-locked'); api.rm(0); await api.up([f('p6.jpg')]); });
  r = await pg.evaluate(() => ({ n: api.docs().length, x: document.querySelectorAll('.t8-filled-x').length }));
  ok(r.n === 3, 'a signed-off report refuses adding and removing');
  await pg.evaluate(() => { api.load('281'); });
  await pg.waitForTimeout(50);
  ok(await pg.evaluate(() => document.querySelectorAll('.t8-filled-x').length === 0 && document.querySelectorAll('.t8-filled-open').length === 3), 'and draws no cross, while the files still open');

  /* THE ONE SCREEN WHERE THE CHIPS CANNOT BE IN THE BOX: a batch before 281
     holding files has the box hidden and the files shown all the same — a
     record is never hidden, only the prompt. One node, moved out to the wrap. */
  await pg.evaluate(() => { setBatch('280'); api.render(); });
  r = await pg.evaluate(() => ({ wrap: shown('t8-filled-wrap'), zone: shown('t8-filled-zone'),
    chips: document.querySelectorAll('.t8-filled-open').length,
    inZone: document.getElementById('t8-filled-zone').contains(document.querySelector('.t8-filled-open')) }));
  ok(r.wrap && !r.zone && r.chips === 3 && !r.inZone,
     'batch 280 holding files: the box is hidden and the files are still shown -> ' + JSON.stringify(r));

  await browser.close();
  console.log(failed ? `\n${failed} failure(s)` : '\nall good');
  process.exit(failed ? 1 : 0);
})();
