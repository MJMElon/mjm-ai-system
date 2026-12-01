/* A VERIFIED RECORD THAT FOUND NO ROW IS ON THE SCREEN, AND CAN BE DRAGGED

   The office, over the Worker Record banner *"Verified in the field but
   matched no row on this month's schedule … N12 P & D Spraying (Round 2)"*:
   "？". The schedule HAS a Round 2 row for N12 — slotted in week 3 — and the
   worker recorded the spray in week 2, so the two never paired. The banner
   said to add the row to the schedule, which already had it, and the record
   was on no list the office could drag from: the loose rows on Pending were
   only ever the UNVERIFIED ones.

   Now a verified record that no row claims sits under its plot as well,
   the drag files it on the round (week_no), and the sync ticks its worker.
   Drives the real page; the boot is lifted out of
   a_record_is_dragged_onto_its_round.cjs so the two stubs cannot drift.
   Run with a static server on 8777 serving the repository root.         */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const SRC = fs.readFileSync(path.join(__dirname, 'a_record_is_dragged_onto_its_round.cjs'), 'utf8');
const bootSrc = SRC.slice(SRC.indexOf('async function boot('), SRC.indexOf("/* The office's own month"));
const boot = eval('(' + bootSrc.replace(/^async function boot/, 'async function') + ')');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await boot(browser, 'full');
  await page.evaluate(() => {
    const m = getMonth();
    workers.BNN = ['Siti Aminah'];
    window.__DB.nops_maint_field_records = [
      { id: 7001, plot_name: 'B1', work_type: 'pd', jenis: 'Penyemburan racun kulat dan serangga',
        chemical: 'Antracol 50gm + Bond 15mL', work_date: '2026-11-10', week_no: 2,
        schedule_month: m, worked_by: 'Siti Aminah', reported_by: 'Akbar',
        verified_at: '2026-11-11T00:00:00Z', rejected_at: null },
    ];
    /* Round 1 carries the same chemical, so the chemical cannot pick a row
       either — which is the office's shape, or the fallback would pair it. */
    records = [{ id: 800, _month: m, _src: 'pd|W1|P|B1', tarikh: '-',
      jenis: 'Penyemburan racun kulat dan serangga',
      racun: 'Round 1: Antracol 50gm + Bond 15mL', plot: 'B1', batch: '', qty: null,
      carlos: 0, gaia: 0, remark: '' }, { id: 801, _month: m, _src: 'pd|W3|P|B1', tarikh: '-',
      jenis: 'Penyemburan racun kulat dan serangga',
      racun: 'Round 2: Antracol 50gm + Bond 15mL', plot: 'B1', batch: '', qty: null,
      carlos: 0, gaia: 0, remark: '' }];
    fieldRecords = window.__DB.nops_maint_field_records.map((r) => Object.assign({}, r));
    pendingFieldRecords = []; rejectedFieldRecords = [];
    try { applyFieldRecords(getNursery(), m); } catch (e) { window.__err = e.message; }
    renderRecords();
  });
  await page.click('[onclick*="pending"]').catch(() => {});
  await page.evaluate(() => { try { switchRecSection('pending'); } catch (_) {} });
  const loose = await page.evaluate(() => {
    const tr = document.querySelector('#rec-body tr.rec-row-loose');
    return tr ? { drag: tr.getAttribute('draggable'), text: tr.textContent.replace(/\s+/g, ' ') } : null;
  });
  check('the verified record that found no row is on Pending', !!loose, true);
  check('and it can be dragged', loose && loose.drag, 'true');
  const banner = await page.evaluate(() => (typeof t === 'function' ? t('pay.unpaired') : ''));
  check('the banner sends the office to the drag, not to the schedule',
        /drag it onto its round/.test(banner) && !/Add the row to the schedule/.test(banner), true);

  // The drop: the merge dialog opens, Apply files the round and the sync ticks the worker.
  await page.evaluate(async () => {
    const f = _pendingById(7001);
    const row = records.find((r) => r.id === 801);
    await recPinRecord(f, row);
    await recMergeApply();
  });
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => {
    const w = (window.__WRITES || []).find((x) => x.table === 'nops_maint_field_records' && 'week_no' in x.patch);
    const row = records.find((r) => r.id === 801);
    const ticks = Object.keys(payrollData || {}).filter((k) => /_pd$/.test(k))
      .map((k) => payrollData[k][801]).filter(Boolean)[0] || {};
    const loose = document.querySelectorAll('#rec-body tr.rec-row-loose').length;
    /* The fixture's register is reloaded empty by the drop's sync, so the
       name has no column to land in: what is asked is that the sync TRIED
       to credit her — a tick, or her name named as having no column. */
    const named = Object.values(_fieldUnmatched || {}).some((l) => (l || []).includes('Siti Aminah'));
    return { week: w && w.patch.week_no, ids: row && row._fieldIds,
             ticked: Object.keys(ticks).length ? ['tick'] : (named ? ['named'] : []), loose };
  });
  check('the drop files it on the row\'s round', after.week, 3);
  check('the row now carries the record', (after.ids || []).map(String), ['7001']);
  check('the worker is credited on it', after.ticked.length > 0, true);
  check('and it is no longer loose', after.loose, 0);

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL harness: ' + e.message); process.exit(1); });
