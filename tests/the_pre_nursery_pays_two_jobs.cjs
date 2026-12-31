/* THE PRE NURSERY HAS TWO JOBS, AND ONE CLAIM.

   It had one, tanam biji benih, and the office added a second:
   *"这个工作是tanam biji benih 现在我要加多一个工作是Mengisi tanah ke hyplug
   RM0.027 per biji"* -- filling the hyplug trays with soil, which happens
   BEFORE the seeds go in and is paid by the same unit, a biji.

   Asked where it should go, the office chose both halves:

     Work Maintenance  ITS OWN SHEET beside Seed Planting. The table already
                       scrolls sideways at eight workers, so a second group
                       of eight would be sixteen columns nobody reads across.
     Nursery Payroll   ONE claim carrying both, one sheet of paper and one
                       signature, each job at its own rate with a grand
                       total under them.

   What the two sheets share is everything except the figures: the same
   batch rows, the same month moves, the same list of names. What differs is
   the figures, the Check and the rate. The job is a COLUMN on the record,
   so the key is (batch_name, job).

   Run: NODE_PATH=/opt/node22/lib/node_modules node tests/the_pre_nursery_pays_two_jobs.cjs
   with a static server on 8777 serving the repository root.               */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function check(name, gotIn, want) {
  let got;
  try { got = typeof gotIn === 'function' ? gotIn() : gotIn; }
  catch (e) { fail++; console.log('  FAIL ' + name + '\n         threw ' + e.message); return; }
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

/* ── The SHIPPED claim arithmetic, lifted ─────────────────────────────────
   A restatement of it here would be a second copy of the thing under test,
   which is the fault this codebase has a heading about. The scanner takes a
   body from after the PARAMETER LIST rather than the first brace on the
   line -- a default argument matches first and hands back half a signature. */
function liftFrom(file, names) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const missing = [];
  let out = '';
  for (const n of names) {
    const m = new RegExp('^(?:function|const)\\s+' + n + '\\b', 'm').exec(src);
    if (!m) { missing.push(n); continue; }
    let i = m.index;
    let j = src.indexOf(n, i) + n.length;
    if (src.slice(i).startsWith('function')) {
      while (src[j] !== '(') j++;                 // the parameter list
      let d = 0; for (; j < src.length; j++) { if (src[j] === '(') d++; else if (src[j] === ')') { d--; if (!d) { j++; break; } } }
      while (src[j] !== '{') j++;                 // the body opens HERE
      d = 0; for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (!d) { j++; break; } } }
    } else {
      while (src[j] !== '=') j++;                 // a const: to its own semicolon
      let d = 0;
      for (; j < src.length; j++) {
        const c = src[j];
        if ('([{'.includes(c)) d++;
        else if (')]}'.includes(c)) d--;
        else if (c === ';' && d === 0) { j++; break; }
      }
    }
    out += src.slice(i, j) + '\n';
  }
  return { code: out, missing };
}

const WANT = ['SEED_PLANTING_DEFAULT_RATE', 'HYPLUG_SOIL_DEFAULT_RATE', 'PN_JOBS',
              'pnJobRate', 'pnJobOf', 'seedPlantingClaim', 'preNurseryClaim'];
const lifted = liftFrom('npayroll/npayroll_script.js', WANT);
let PN = null, liftErr = '';
if (lifted.missing.length) liftErr = 'not in npayroll_script.js: ' + lifted.missing.join(', ');
else {
  try {
    PN = new Function('rates', lifted.code + '\nreturn { preNurseryClaim, pnJobOf, pnJobRate, PN_JOBS };');
  } catch (e) { liftErr = e.message; }
}
const api = (rateRows) => {
  if (!PN) throw new Error(liftErr || 'nothing lifted');
  return PN(rateRows || []);
};

/* One batch sown and filled, one sown only, one filled only, one HELD, and
   one record from before the job column existed. */
const RECS = [
  { batch_name: '277', job: 'seed',   planted_date: '2026-09-28', checked_at: 'x', checked_by: 'esther@mjm',
    workers: { Siti: 2000, Rina: 1760 } },
  { batch_name: '278', job: 'seed',   planted_date: '2026-10-05', checked_at: 'x', checked_by: 'esther@mjm',
    workers: { Siti: 1000, Ani: 2000 } },
  { batch_name: '277', job: 'hyplug', planted_date: '2026-09-28', checked_at: 'x', checked_by: 'office@mjm',
    workers: { Siti: 3000, Ani: 1000 } },
  { batch_name: '279', job: 'hyplug', planted_date: '2026-10-20', checked_at: null,
    workers: { Ani: 500 } },                                   // keyed, not Checked
  { batch_name: '280',                planted_date: '2026-10-21', checked_at: 'x', checked_by: 'esther@mjm',
    workers: { Ani: 100 } },                                   // NO job: it is a seed row
];

(async () => {
  console.log('\n1. The claim: each job at its own rate, and one figure underneath');

  check('a record written before the job column reads as SEED, which is what it is',
    () => api().pnJobOf(RECS[4]), 'seed');
  check('…and an empty job reads the same way, never as a job of its own',
    () => [api().pnJobOf({}), api().pnJobOf({ job: '' }), api().pnJobOf(null)], ['seed', 'seed', 'seed']);

  check('the office figures: RM 0.02 a seed, RM 0.027 a hole',
    () => api().PN_JOBS.map(j => [j.job, j.fallback, j.unit, j.category]),
    [['seed', 0.02, 'seed', 'seed_planting'], ['hyplug', 0.027, 'hole', 'hyplug_soil']]);

  const c = () => api().preNurseryClaim(RECS);
  check('each job carries its OWN rate and its own total',
    () => c().jobs.map(j => [j.job, j.rate, j.claim.qty, j.claim.amount]),
    [['seed', 0.02, 6860, 137.2], ['hyplug', 0.027, 4000, 108]]);
  /* 6,860 seeds is 277 and 278 and the record with no job on it; 4,000 biji
     is 277 alone, since 279 has not been Checked. */
  check('…and the arithmetic is the office’s own, by hand',
    () => [Math.round(6860 * 0.02 * 100) / 100, Math.round(4000 * 0.027 * 100) / 100],
    [137.2, 108]);

  check('THE GRAND TOTAL is the two added, and it is what the month pays',
    () => [c().qty, c().amount], [10860, 245.2]);
  check('…and the people column adds up to exactly that',
    () => Math.round(c().people.reduce((a, p) => a + p.amount, 0) * 100) / 100, 245.2);

  /* A WORKER IS PAID ACROSS BOTH JOBS and the claim says so on one line,
     which is the whole reason the office asked for one sheet. */
  check('a worker who did both is ONE line, carrying both jobs',
    () => c().people.map(p => [p.name, p.qty, p.amount,
                               (p.byJob.seed || {}).qty || 0, (p.byJob.hyplug || {}).qty || 0]),
    [['Ani',  3100, 69,    2100, 1000],
     ['Rina', 1760, 35.2,  1760, 0],
     ['Siti', 6000, 141,   3000, 3000]]);
  /* Ani: 2,100 seeds at 0.02 is RM 42.00, 1,000 biji at 0.027 is RM 27.00.
     Siti: 3,000 seeds at 0.02 is RM 60.00, 3,000 biji at 0.027 is RM 81.00. */
  check('…Siti’s two halves priced at two different rates',
    () => Math.round((3000 * 0.02 + 3000 * 0.027) * 100) / 100, 141);

  check('HELD WORK IS NAMED, with the job it is waiting on',
    () => c().held.map(h => [h._label, h.batch_name]), [['Soil Filling to Hyplug', '279']]);
  check('…and it is on no claim line', () => c().jobs[1].claim.checked.length, 1);

  /* A JOB WITH NOTHING ON IT IS NOT DRAWN, which is what `shown` is for --
     an empty table under a heading is a section somebody reads past. One
     that is entirely HELD still is, because a claim short of work reads
     exactly like a quiet month. */
  check('a job with nothing keyed at all is not drawn',
    () => api().preNurseryClaim(RECS.filter(r => api().pnJobOf(r) === 'seed')).shown.map(j => j.job), ['seed']);
  check('…but a job that is entirely HELD is, so the month can say so',
    () => {
      const only = api().preNurseryClaim([RECS[0], RECS[3]]);
      return [only.shown.map(j => j.job), only.held.map(h => h.batch_name)];
    }, [['seed', 'hyplug'], ['279']]);
  check('nothing at all is no sections and nought',
    () => { const n = api().preNurseryClaim([]); return [n.shown.length, n.qty, n.amount]; }, [0, 0, 0]);

  /* THE PIECE RATE THE OFFICE KEYS WINS over the figure in the code. */
  check('a Piece Rate row filed under the job prices it',
    () => api([{ id: 9, job_desc: 'Isi Tanah', unit: 'biji', rate: 0.03,
                 category: 'hyplug_soil', active: true }])
          .preNurseryClaim(RECS).jobs[1].claim.amount,
    120);
  check('…and an INACTIVE one is not a setting, so the default stands',
    () => api([{ id: 9, rate: 0.03, category: 'hyplug_soil', active: false }])
          .preNurseryClaim(RECS).jobs[1].rate, 0.027);
  check('…and the two rates cannot be read off one another',
    () => { const a = api([{ id: 9, rate: 0.05, category: 'seed_planting', active: true }]);
            return a.preNurseryClaim(RECS).jobs.map(j => j.rate); },
    [0.05, 0.027]);

  console.log('\n2. The office’s own screens');

  const SRC = {
    maintHtml: fs.readFileSync(path.join(ROOT, 'nursery_ops/nursery_ops_maintenance.html'), 'utf8'),
    maintJs:   fs.readFileSync(path.join(ROOT, 'nursery_ops/plot_maintenance_script.js'), 'utf8'),
    payHtml:   fs.readFileSync(path.join(ROOT, 'npayroll/npayroll_dashboard.html'), 'utf8'),
    payJs:     fs.readFileSync(path.join(ROOT, 'npayroll/npayroll_script.js'), 'utf8'),
    css:       fs.readFileSync(path.join(ROOT, 'npayroll/npayroll_styles.css'), 'utf8'),
    maintCss:  fs.readFileSync(path.join(ROOT, 'nursery_ops/plot_maintenance_styles.css'), 'utf8'),
    sql:       fs.existsSync(path.join(ROOT, 'shared/RUN_ME_hyplug_soil.sql'))
                 ? fs.readFileSync(path.join(ROOT, 'shared/RUN_ME_hyplug_soil.sql'), 'utf8') : '',
  };
  /* ONE ENTRY, BOTH JOBS. They were two in the side bar for a day and the
     office asked for them together -- *"不要分开 放一起 分上下两部分就好"*. */
  check('the Pre Nursery has ONE entry, not one per job',
    [/pn-subtab-seed_planting/.test(SRC.maintHtml), /pn-subtab-hyplug_soil/.test(SRC.maintHtml)],
    [true, false]);
  check('…and the view key did not move, so a link carrying it still opens this',
    /switchPayrollView\('seed_planting'\)/.test(SRC.maintHtml), true);
  check('…and the figures are keyed by (batch, job), never by the batch alone',
    [/function _spKey\(batch, job\)/.test(SRC.maintJs),
     /'batch_name,job'/.test(SRC.maintJs)], [true, true]);

  /* THE PIECE RATE SCREEN HAS TO OFFER IT, or the office cannot set the
     RM 0.027 anywhere and the claim is stuck on the figure in the code. */
  check('Settings → Piece Rate offers the new Used For',
    /<option value="hyplug_soil">/.test(SRC.payHtml), true);
  /* `seed_planting` was written by the SQL and never named on that list, so
     that row read as the raw key. Named now, and its neighbour with it. */
  check('…and both Pre Nursery jobs are NAMED on that list rather than shown as keys',
    [/seed_planting:'Seed Planting'/.test(SRC.payJs),
     /hyplug_soil:'Soil Filling to Hyplug'/.test(SRC.payJs)], [true, true]);

  check('the claim tab reads Seed Planting, as the office renamed it',
    /data-sub="seedplant" onclick="switchSub\('seedplant'\)">(<svg[\s\S]*?<\/svg>)?Seed Planting</.test(SRC.payHtml), true);
  /* THE KEY DID NOT MOVE. `seedplant` is what the verification, the
     permission and every saved row are filed under; only the word somebody
     reads changed, or every tick the office ever set reads as unset. */
  check('…and the KEY did not move with the label',
    [/data-sub="seedplant"/.test(SRC.payHtml),
     /seedplant: \{ label: 'Seed Planting'/.test(SRC.payJs),
     /pdfVerifiedNote\(doc, y, 'seedplant'/.test(SRC.payJs)], [true, true, true]);

  /* The section head cannot be a <thead> -- there are two of them -- so it
     needs its own rule, or a head reads as an ordinary body row. */
  check('the job band and its head are styled on BOTH screens',
    [/tbody tr\.pn-job-row td\.pn-job/.test(SRC.css),
     /th\.wk-th\.sp-title/.test(SRC.maintCss),
     /tr\.sp-head th/.test(SRC.maintCss)], [true, true, true]);

  check('the SQL is handed over, and it moves the key',
    [SRC.sql.length > 0, /ADD COLUMN IF NOT EXISTS job TEXT NOT NULL DEFAULT 'seed'/.test(SRC.sql),
     /PRIMARY KEY \(batch_name, job\)/.test(SRC.sql),
     /0\.027/.test(SRC.sql)], [true, true, true, true]);

  console.log('\n3. One sheet, the two jobs one under the other');

  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const { page, errs } = await bootMaint(browser);

  /* A JOB IS A TABLE NOW — *"我要向transplanting的format"* — so its title
     row and its column headings are the `<thead>`, its rows the `<tbody>`
     and its own total the `<tfoot>`, and the soil filling is a card of its
     own under the first (`#sp-hy-table`). It was ONE table banded in the
     tbody with `sp-job-row` / `sp-head` / `sp-sub-row`, which is what this
     reader walked. The filler that pads the shorter band out to the sheet's
     width is dropped: it is not a cell anybody reads. */
  const SP_TABLES = ['payroll-table', 'sp-hy-table'];
  const sheet = () => page.evaluate((ids) => {
    const cells = (tr) => [...tr.children].filter(td => !td.classList.contains('sp-fill')).map(td => {
      const i = td.querySelector('input'); return i ? (i.value || '_') : td.textContent.trim().replace(/\s+/g, ' '); });
    const secs = [];
    ids.forEach((id) => {
      const tbl = document.getElementById(id);
      const title = tbl && tbl.querySelector('thead th.sp-title');
      if (!title) return;
      const head = tbl.querySelector('thead tr.sp-head');
      const foot = tbl.querySelector('tfoot tr');
      secs.push({
        band: (title.querySelector('.sp-job-name') || title).textContent.trim(),
        head: head ? [...head.children].filter(th => !th.classList.contains('sp-fill')).map(th => th.textContent.trim()) : [],
        body: [...tbl.querySelectorAll('tbody tr')].filter(tr => !tr.classList.contains('sp-names-row')).map(cells),
        foot: foot ? cells(foot) : []
      });
    });
    return { secs,
      title: (document.getElementById('payroll-form-line') || {}).textContent || '',
      /* The two tables are two cards in the ONE Worker Activity view. */
      views: new Set(ids.map(id => { const t = document.getElementById(id);
        return t ? (t.closest('[id^="tab-"]') || {}).id || '?' : null; }).filter(Boolean)).size,
      hint: (document.getElementById('payroll-hint') || {}).textContent || '' };
  }, SP_TABLES);

  let s3 = await sheet();
  /* ONE SHEET is one VIEW now rather than one table: the office asked for
     the transplanting layout, which is a card per job, and what must not
     come back is a second side-bar entry for the soil filling. */
  check('ONE sheet, headed Pre Nursery, both jobs in the one view',
    [/Pre Nursery/.test(s3.title), s3.views], [true, 1]);
  check('…with TWO sections, each naming its own job',
    s3.secs.map(x => x.band), ['Seed Planting', 'Soil Filling to Hyplug']);
  check('…over the SAME batch rows off the same ledger',
    s3.secs.map(x => x.body.map(r => r[1])), [['277', '278'], ['277', '278']]);
  /* THE WHOLE POINT: one batch, two jobs, two sets of figures that cannot
     see each other. Keyed on the batch alone the second would overwrite the
     first and a crew would be paid for the wrong work. */
  check('…and each half carries its OWN figures, not the other half’s',
    s3.secs.map(x => x.body.map(r => [r[1], r[3]])),
    [[['277', '2000'], ['278', '_']], [['277', '900'], ['278', '_']]]);
  /* EACH JOB CARRIES ITS OWN WORKERS. They were one shared list across both
     bands; the office asked for Edit workers per job, so a name picked for
     the sowing is not a column on the soil filling, and the shorter band is
     padded out to the sheet's width instead (`td.sp-fill`). */
  /* A page with no sections at all must FAIL these by name and not take the
     harness down on `secs[0]` being undefined. */
  const sec = (i) => s3.secs[i] || { band: '', head: [], body: [], foot: [] };
  /* Not padded: each section is its own width now. */
  check('…and each half carries its OWN worker columns, each at its own width',
    [sec(0).head.slice(3, 5), sec(1).head.slice(3, 4),
     await page.evaluate(() => !!document.querySelector('#sp-hy-table .sp-fill'))],
    [['Siti', 'Ani'], ['Siti'], false]);
  check('…while the quantity heading says what each job is counting',
    [sec(0).head[2], sec(1).head[2]], ['Qty planted', 'Qty to fill']);
  check('…and each closes with its OWN total, naming the job',
    s3.secs.map(x => x.foot[0]),
    ['Seed Planting — Total (Capacity)', 'Soil Filling to Hyplug — Total (Capacity)']);

  // Keying in the lower half writes the job on the row.
  /* The lower half's own first column, which is its own worker and not the
     upper half's second one: the two lists are no longer the same list. */
  try {
    await page.fill('#sp-hyplug-1-0', '750', { timeout: 4000 });
    await page.dispatchEvent('#sp-hyplug-1-0', 'change');
  } catch (e) { /* no such box: the check below says so by name */ }
  await page.waitForTimeout(900);
  check('a figure keyed in the lower half is saved AS HYPLUG, on (batch, job)',
    await page.evaluate(() => (window.__WRITES || []).map(w =>
      [w.row.batch_name, w.row.job, w.row.workers, w.opt && w.opt.onConflict])),
    [['278', 'hyplug', { Siti: 750 }, 'batch_name,job']]);

  /* THE TWO CHECKS ARE INDEPENDENT. They are different work, agreed by
     different people on different days, and the claim prices them apart. */
  await page.evaluate(() => { window.__WRITES.length = 0; });
  try { await page.evaluate(() => toggleSeedPlantingCheck('hyplug', 0)); } catch (e) {}
  await page.waitForTimeout(500);
  check('Checking in the lower half ticks the HYPLUG record and not the seed one',
    await page.evaluate(() => (window.__WRITES || []).map(w =>
      [w.row.batch_name, w.row.job, !!w.row.checked_at])),
    [['277', 'hyplug', true]]);

  /* A NAME WITH FIGURES ON THAT JOB IS NOT TAKEN OFF THAT JOB'S LIST -- its
     figures would be left in a column nobody can place. It was one SHARED
     list and a name in use on either half held it on both; each job owns
     its own list now, and `removeSeedPlantingWorker` says so in its own
     words, so the rule is asked of the job the name is being taken off. */
  const said = await page.evaluate(() => {
    const st = _spCache[getMonth()];
    if (!st || !st.names) return ['no sheet', false];
    const was = window.alert; let msg = '';
    window.alert = (m) => { msg = String(m); };
    // "Siti" has 2,000 of sowing against her on 277.
    removeSeedPlantingWorker(st.names.indexOf('Siti'), 'seed');
    window.alert = was;
    return [msg, st.names.includes('Siti')];
  });
  check('a name carrying figures on that job is not taken off its list',
    [/Siti/.test(said[0]), said[1]], [true, true]);

  check('no page errors', errs, []);
  await page.close();

  /* ── A DATABASE STILL WAITING ON THE SQL ────────────────────────────────
     Naming a column the table has not got is not an empty cell, it is the
     whole row refused. So the seed half goes on saving exactly as it did,
     and the lower half is the one that says to run the file rather than
     taking figures all morning and storing none of them. */
  const old = await bootMaint(browser, { noJob: true });
  try {
    await old.page.fill('#sp-seed-1-1', '123', { timeout: 4000 });
    await old.page.dispatchEvent('#sp-seed-1-1', 'change');
  } catch (e) {}
  await old.page.waitForTimeout(900);
  check('without the column, the seed half writes the row it always wrote',
    await old.page.evaluate(() => (window.__WRITES || []).map(w =>
      [w.row.batch_name, 'job' in w.row, w.opt && w.opt.onConflict])),
    [['278', false, 'batch_name']]);
  const shut = await old.page.evaluate(() => ({
    hint: (document.getElementById('payroll-hint') || {}).textContent || '',
    shutLower: [...document.querySelectorAll('#payroll-table .sp-in')]
                 .filter(i => /^sp-hyplug-/.test(i.id)).every(i => i.disabled),
    openUpper: [...document.querySelectorAll('#payroll-table .sp-in')]
                 .filter(i => /^sp-seed-/.test(i.id)).some(i => !i.disabled),
  }));
  check('…the lower half refuses and names the file, while the upper one keys on',
    [/RUN_ME_hyplug_soil\.sql/.test(shut.hint), shut.shutLower, shut.openUpper], [true, true, true]);
  await old.page.close();

  console.log('\n4. One claim, both jobs, on the paper');

  const { page: pay, errs: payErrs } = await bootPayroll(browser, RECS);
  const v = await pay.evaluate(() => {
    const t = document.getElementById('seedplant-table');
    if (!t) return { bands: [], subs: [], foot: [], note: '' };
    const cells = (tr) => [...tr.children].map(td => td.textContent.trim());
    const out = { bands: [], subs: [], foot: [], note: '' };
    [...t.querySelectorAll('tbody tr')].forEach(tr => {
      if (tr.classList.contains('pn-job-row')) out.bands.push(tr.textContent.replace(/\s+/g, ' ').trim());
      else if (tr.classList.contains('pn-sub-row')) out.subs.push(cells(tr));
    });
    out.foot = [...t.querySelectorAll('tfoot tr')].map(cells);
    out.note = (document.getElementById('seedplant-note') || {}).textContent.replace(/\s+/g, ' ').trim();
    return out;
  });
  check('one table, a band per job, each naming its own rate', v.bands,
    ['Seed Planting · RM 0.02 a seed', 'Soil Filling to Hyplug · RM 0.027 a hole']);
  check('…a total per job', v.subs.map(r => [r[0], r[r.length - 1]]),
    [['Subtotal', '137.20'], ['Subtotal', '108.00']]);
  /* THE GRAND TOTAL carries a figure per batch now -- section 6 is what it
     is for and why the cards above deliberately do not. */
  check('…and ONE figure under both, which is what the month pays',
    v.foot, [['GRAND TOTAL', '7,760', '3,000', '100', '10,860', '', '245.20']]);
  check('…the note names both rates', [/Seed Planting: RM 0\.02 a seed/.test(v.note),
    /Soil Filling to Hyplug: RM 0\.027 a hole/.test(v.note)], [true, true]);
  check('…and names the held batch WITH the job it is waiting on',
    /Soil Filling to Hyplug batch 279 is keyed and not yet Checked/.test(v.note), true);

  const dl = await pay.evaluate(() => {
    window.__PDFS.length = 0;
    if (typeof window.downloadSeedPlantingPDF !== 'function') return null;
    window.downloadSeedPlantingPDF();
    const d = window.__PDFS[0];
    return d ? { lines: d.lines, marks: d.marks, saved: d.saved } : null;
  });
  check('the claim form draws both jobs and totals them',
    dl && [dl.lines.some(t => /^Seed Planting {2}·  RM 0\.02 a seed$/.test(t)),
           dl.lines.some(t => /^Soil Filling to Hyplug {2}·  RM 0\.027 a hole$/.test(t)),
           dl.lines.filter(t => t === 'Subtotal').length,
           dl.lines.includes('GRAND TOTAL'),
           dl.lines.includes('RM 245.20')],
    [true, true, 2, true, true]);
  check('…and the column reads Biji filled on the one, Seeds planted on the other',
    dl && [dl.lines.includes('Seeds planted'), dl.lines.includes('Biji filled')], [true, true]);
  check('…and it is the Seed Planting claim it saves',
    dl && /^Salary_Claim_Seed_Planting_/.test(dl.saved || ''), true);

  console.log('\n5. The summary at the top, which is a card per JOB');
  /* *"Payroll那里的seed planting我要像transplanting那样，上边有summary 有
     batch, amount, total workdone"*, and then, over a ribbon of eight cards:
     *"我想要精简 目前batch重复 工作名称重复 最多一个东西重复而已"*, and,
     asked which of the two should be the one: *"我要batch重复 工作不重复"*.

     SO A CARD IS ONE JOB, with its batches listed inside it -- the office
     own drawing, a line per batch with the figure hard right and the job
     total at the foot.

     THE SAME SEEDLINGS ARE WORKED TWICE, so a quantity added across the two
     JOBS counts one lot of seedlings twice and is not a count of anything:
     *"把seed planting和mengisi tanah分开 不要10326 x 2 会看不懂哪里来的"*.
     That is true by construction now -- a card is one job, so there is no
     second one on it to add. Across BATCHES it is a real sum and the card
     carries it. */
  check('the arithmetic answers one card per job, in the order the bands are drawn',
    () => (c().cards || []).map(x => [x.job, x.qty, x.amount]),
    [['seed', 6860, 137.2], ['hyplug', 4000, 108]]);
  check('...each listing its own batches, planted day first',
    () => (c().cards || []).map(x => (x.batches || []).map(b => [b.batch, b.qty, b.amount])),
    [[['277', 3760, 75.2], ['278', 3000, 60], ['280', 100, 2]],
     [['277', 4000, 108]]]);
  /* 277 is 3,760 seeds at 0.02 and 4,000 biji at 0.027 -- RM 75.20 and
     RM 108.00, two rates, which is why 7,760 is a figure no card may draw
     however the ribbon is grouped. */
  check('...and the arithmetic is the office own, by hand',
    () => [Math.round(3760 * 0.02 * 100) / 100, Math.round(4000 * 0.027 * 100) / 100,
           Math.round(6860 * 0.02 * 100) / 100],
    [75.2, 108, 137.2]);
  /* NO CARD CARRIES A FIGURE SUMMED ACROSS THE JOBS -- the office own
     sentence, asked of their own number, of every figure on the ribbon. */
  check('...and nothing on the ribbon reads the two jobs added together',
    () => JSON.stringify(c().cards || []).includes('7760'), false);
  /* THE CARDS CANNOT DISAGREE WITH THE FOOT, which is the whole reason the
     ribbon is collected off `j.claim` rather than walked again. */
  check('the cards add up to exactly what the month pays',
    () => { const g = c(); const b = g.cards || [];
            return [b.reduce((a, x) => a + x.qty, 0),
                    Math.round(b.reduce((a, x) => a + x.amount, 0) * 100) / 100,
                    g.qty, g.amount]; },
    [10860, 245.2, 10860, 245.2]);
  /* ...AND SO DO THE LINES INSIDE EACH CARD, which is the half a card total
     could hide: a job whose batch lines did not come to its own total would
     be the ribbon arguing with itself. */
  check('...and each card own lines add up to its own total',
    () => (c().cards || []).map(x => [
            (x.batches || []).reduce((a, b) => a + b.qty, 0) === x.qty,
            Math.round((x.batches || []).reduce((a, b) => a + b.amount, 0) * 100) / 100 === x.amount]),
    [[true, true], [true, true]]);
  /* A BATCH KEYED AND NOT CHECKED IS ON NO CARD. 279 is held, and a summary
     that counted it would be the one figure on the page claiming money the
     claim underneath does not pay. */
  check('a held batch is on no card',
    () => (c().cards || []).some(x => (x.batches || []).some(b => b.batch === '279')), false);
  check('nothing checked is no cards at all, rather than a row of dashes',
    () => (api().preNurseryClaim([RECS[3]]).cards || []).length, 0);
  /* `byBatch` STAYS, and it is the across-jobs sum, because the SHEET own
     grand-total row carries it -- see section 6. */
  check('...and byBatch still answers the across-jobs sum, for the total row',
    () => (c().byBatch || []).map(b => [b.batch, b.qty, b.amount]),
    [['277', 7760, 183.2], ['278', 3000, 60], ['280', 100, 2]]);

  const cards = await pay.evaluate(() => {
    const box = document.getElementById('seedplant-glance');
    if (!box) return 'no #seedplant-glance on the page';
    const txt = el => ((el || {}).textContent || '').replace(/\s+/g, ' ').trim();
    return [...box.querySelectorAll('.pt-card')].map(el => ({
      /* The card's own title is the FIRST `.pt-label`; the total block
         carries a second one of its own. */
      job:  txt(el.querySelector('.pt-label')),
      rows: [...el.querySelectorAll('.pn-row')].map(r =>
              [txt(r.querySelector('.pn-bt')), txt(r.querySelector('.pn-q'))]),
      totLabel: txt(el.querySelector('.pn-tot .pt-label')),
      tot:  txt(el.querySelector('.pn-tot .pt-val')),
      wd:   [...((el.querySelector('.pn-tot .pt-wd') || {}).children || [])].map(txt),
      sub:  txt(el.querySelector('.pt-sub')),
      job2: !!el.querySelector('.pt-job')
    }));
  });
  /* THE JOB IS SAID ONCE, which is the whole ask: two cards, not eight. */
  check('the ribbon is two cards on the screen, one per job',
    Array.isArray(cards) ? cards.map(x => x.job) : cards,
    ['Seed Planting', 'Soil Filling to Hyplug']);
  /* AND THE BATCH IS WHAT REPEATS, a line apiece, with the planted day
     beside it -- the same fact that batch own column heading carries, so a
     reader going from a line to its column travels in a straight line. */
  check('...each listing its batches, the number and its day then the figure',
    Array.isArray(cards)
      ? cards.map(x => x.rows.map(([b, q]) => [b.split(' · ')[0], / · \d/.test(b), q]))
      : cards,
    [[['277', true, '3,760'], ['278', true, '3,000'], ['280', true, '100']],
     [['277', true, '4,000']]]);
  /* THE WORD `Batch` IS NOT ON EVERY LINE. The card is a list of them. */
  check('...without the word Batch on each of them',
    Array.isArray(cards) ? cards.some(x => x.rows.some(([b]) => /Batch/i.test(b))) : cards, false);
  check('...and the total block is the job own quantity and its money',
    Array.isArray(cards) ? cards.map(x => [x.totLabel, x.tot, x.wd]) : cards,
    [['Total', '6,860', ['Total Workdone (RM)', 'RM 137.20']],
     ['Total', '4,000', ['Total Workdone (RM)', 'RM 108.00']]]);
  /* EVERY FIGURE ON A CARD READS DOWN ONE RIGHT-HAND COLUMN -- the batch
     lines, the TOTAL and the money (*"51637 搬去右边 align"*). The TOTAL sat
     under its own label, hard left, so a card carrying six figures had five
     in one column and one out of it.

     IT IS MEASURED AND NOT READ. The office saw this on the screen; the
     checks above read the TEXT of every one of those cells and were green
     the whole time, because where a cell lands is not in its text. Within a
     pixel, because a right edge is a float and a sub-pixel difference is
     not a thing anybody can see.

     AND IT IS THE INK THAT IS MEASURED, never the element. The TOTAL used
     to be a block-level `div`, so its BOX ran the whole width of the card
     and its right edge sat exactly where the figures beside it do -- with
     the number itself hard left inside it. Asked of the box this check
     passed on the very build the office was complaining about. A `Range`
     over the contents is where the digits actually are. */
  const edges = await pay.evaluate(() => {
    const box = document.getElementById('seedplant-glance');
    if (!box) return 'no #seedplant-glance on the page';
    const r = (el) => {
      if (!el) return null;
      const g = document.createRange(); g.selectNodeContents(el);
      return Math.round(g.getBoundingClientRect().right);
    };
    return [...box.querySelectorAll('.pt-card')].map(el => {
      const wd = el.querySelector('.pn-tot .pt-wd');
      return {
        batches: [...el.querySelectorAll('.pn-q')].map(r),
        tot: r(el.querySelector('.pn-tot .pt-val')),
        money: r(wd && wd.lastElementChild)
      };
    });
  });
  check('every figure on a card lines up on one right-hand edge',
    Array.isArray(edges)
      ? edges.map(x => {
          const all = x.batches.concat([x.tot, x.money]);
          return all.some(v => v === null) ? all
            : [all.length, Math.max(...all) - Math.min(...all)];
        })
      : edges,
    [[5, 0], [3, 0]]);
  /* AND ON THE PAPER, for the same reason and asked the same way. The
     window is the card title to its own money line, which is the LAST thing
     drawn on a card -- never a count of marks typed in here, or a third job
     would make this red over a change it was not about. */
  const paperCols = (title) => {
    const m = (dl && dl.marks) || [];
    const a = m.findIndex(k => k.t === title);
    if (a < 0) return 'no ' + title + ' on the paper';
    const w = m.findIndex((k, i) => i > a && k.t === 'Total Workdone (RM)');
    if (w < 0) return 'no money line under ' + title;
    const xs = m.slice(a, w + 2).filter(k => k.a === 'right')
                .map(k => Math.round(k.x * 10) / 10);
    return [xs.length, new Set(xs).size];
  };
  check('...and so does every figure on the printed card',
    [paperCols('SEED PLANTING'), paperCols('SOIL FILLING TO HYPLUG')],
    [[5, 1], [3, 1]]);
  /* ABSENCES, asserted as hard as the figures: a hook for the muted split
     line, and the class the per-job-per-batch card named its job with, are
     both lines somebody adds back. */
  check('...and no card carries a job-split line or a stray job label',
    Array.isArray(cards) ? cards.map(x => [x.sub, x.job2]) : cards,
    [['', false], ['', false]]);
  check('...nor the two jobs added, anywhere on the ribbon',
    Array.isArray(cards)
      ? cards.some(x => /7,760/.test(x.tot) || x.rows.some(([, q]) => /7,760/.test(q)))
      : cards, false);

  /* AND ON THE PAPER, because a figure on the screen belongs on the paper --
     the rule this module learned when Transplanting own four cards were
     nowhere on its form. */
  check('the claim form carries the same cards',
    dl && [dl.lines.includes('277  ·  28 SEP'),
           dl.lines.includes('278  ·  05 OCT'),
           dl.lines.includes('SEED PLANTING'),
           dl.lines.includes('SOIL FILLING TO HYPLUG'),
           dl.lines.includes('3,760'),
           dl.lines.includes('6,860'),
           dl.lines.includes('TOTAL'),
           dl.lines.includes('RM 137.20'),
           dl.lines.includes('RM 108.00')],
    [true, true, true, true, true, true, true, true, true]);
  check('...and the paper does not add the two jobs on a card either',
    dl && [dl.lines.includes('RM 183.20'),
           dl.lines.some(t => /^Seed Planting: /.test(t))],
    [false, false]);
  /* SAID ONCE. These are the month totals and not this page of them, so a
     second copy overleaf invites somebody to add the two pages together --
     exactly what Transplanting own band does.

     COUNTED ON THE TWO STRINGS THE RIBBON ALONE DRAWS: the money figure
     itself is no probe, because the band's own Subtotal row underneath
     reads the same RM 137.20 and should. 277 is on both cards, so its
     line is twice and not once. */
  check('...once, not on every page',
    dl && [dl.lines.filter(t => t === 'Total Workdone (RM)').length,
           dl.lines.filter(t => t === '277  ·  28 SEP').length], [2, 2]);

  console.log('\n6. The GRAND TOTAL row carries each batch');
  /* *"pre nursery total 那里 也要有Batch 280 两个工作的total batch 281 的
     total"*. The batch cells were a blank colspan, so the one row that adds
     the two jobs up said nothing about where its figure came from.

     THIS IS THE SUM THE CARDS DELIBERATELY DO NOT DRAW, and the difference
     is WHERE it is read: here the two band feet are stacked directly above
     it, so the sum is one glance from both the figures that make it. */
  const foot = await pay.evaluate(() => {
    const t = document.getElementById('seedplant-table');
    if (!t) return 'no #seedplant-table on the page';
    const row = t.querySelector('tfoot tr');
    if (!row) return 'no tfoot row on the sheet';
    const cell = el => (el.textContent || '').replace(/\s+/g, ' ').trim();
    return { cells: [...row.querySelectorAll('td')].map(cell),
             spans: [...row.querySelectorAll('td')].map(td => td.colSpan),
             /* The planted day is a <div> inside the <th>, so textContent
                runs it onto the batch: the nodes are read apart. */
             heads: [...t.querySelectorAll('tr.pn-head')].map(r =>
                      [...r.querySelectorAll('th')].map(th =>
                        [...th.childNodes].map(n => (n.textContent || '').replace(/\s+/g, ' ').trim())
                          .filter(Boolean).join(' '))),
             subs:  [...t.querySelectorAll('tr.pn-sub-row')].map(r =>
                      [...r.querySelectorAll('td')].map(cell)) };
  });
  const F = (k) => (foot && foot[k]) || foot;
  check('the total row carries a figure per batch, and they are the two jobs added',
    F('cells'), ['GRAND TOTAL', '7,760', '3,000', '100', '10,860', '', '245.20']);
  check('...no cell of it spans the batch columns any more',
    F('spans'), [1, 1, 1, 1, 1, 1, 1]);
  /* EVERY BAND DRAWS THE SAME BATCH COLUMNS, which is what lets the total
     line up under them. Hyplug has only 277, so 278 and 280 are dashes in
     its band rather than the band being one column wide and starting on a
     different batch from the one above it. */
  check('...and both bands head the same three batches, in the same order',
    F('heads'),
    [['Worker', 'Batch 277 28 Sep', 'Batch 278 05 Oct', 'Batch 280 21 Oct', 'Seeds planted', 'Rate (RM)', 'Amount (RM)'],
     ['Worker', 'Batch 277 28 Sep', 'Batch 278 05 Oct', 'Batch 280 21 Oct', 'Biji filled', 'Rate (RM)', 'Amount (RM)']]);
  check('...a job with nothing on a batch reads a dash in that column',
    F('subs'),
    [['Subtotal', '3,760', '3,000', '100', '6,860', '', '137.20'],
     ['Subtotal', '4,000', '—', '—', '4,000', '', '108.00']]);
  /* AND THE SAME BATCH IS ALIGNED THE SAME WAY IN BOTH BANDS. A column of
     nothing but dashes used to type as TEXT, because `tidyTable` reads a
     heading naming "batch" as words -- so Batch 278 sat right in the upper
     band and left in the lower one, which is the one thing shared columns
     are for. A heading carrying a number of its own is about ONE batch, so
     the word list does not apply to it. */
  const align = await pay.evaluate(() => {
    const t = document.getElementById('seedplant-table');
    if (!t) return 'no #seedplant-table on the page';
    return [...t.querySelectorAll('tr.pn-head')].map(r =>
      [...r.querySelectorAll('th')].slice(1, 4)
        .map(th => getComputedStyle(th).textAlign));
  });
  check('...and the same batch is aligned the same way in both bands',
    align, [['right', 'right', 'right'], ['right', 'right', 'right']]);
  check('...and the three batch cells add up to the Seeds planted total',
    [7760 + 3000 + 100, foot && foot.cells ? foot.cells[4] : foot], [10860, '10,860']);
  /* COUNTED, because the stub records lines and not cells. 7,760 is the two
     jobs added and section 5 has just asserted it is on no card, so its one
     appearance IS the grand total. 100 is drawn four times -- 280's card,
     its worker row, the Seed Planting foot and now the grand total -- where
     it was three; and the em dash is ten rather than four, which is the
     shared columns filling the Hyplug band in. Both move only if the total
     row really carries its batches. */
  check('the claim form carries the batch figures on its total row too',
    dl && [dl.lines.includes('GRAND TOTAL'),
           dl.lines.filter(t => t === '7,760').length,
           dl.lines.filter(t => t === '100').length,
           dl.lines.filter(t => t === '\u2014').length],
    [true, 1, 4, 10]);

  /* SHOT=/path/to.png draws the tab as the office sees it. The ribbon is a
     layout and a check cannot read a layout; this is how it was judged. */
  if (process.env.SHOT) {
    const el = await pay.$('#sub-seedplant');
    if (el) await el.screenshot({ path: process.env.SHOT });
  }
  check('no page errors on the claim', payErrs, []);
  await pay.close();

  await browser.close();
  console.log(fail ? `\n${fail} FAILED, ${pass} passed\n` : `\nAll ${pass} good.\n`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

/* ── the two harnesses ───────────────────────────────────────────────── */

const LOGS = [
  { id: 1, transaction_type: 'Planted', batch_name: '277', plot_name: 'P1', quantity_change: 5000, transaction_date: '2026-10-02' },
  { id: 2, transaction_type: 'Planted', batch_name: '277', plot_name: 'P2', quantity_change: 5461, transaction_date: '2026-10-02' },
  { id: 3, transaction_type: 'Planted', batch_name: '278', plot_name: 'P3', quantity_change: 10173, transaction_date: '2026-10-14' },
];
/* One batch keyed on BOTH jobs with different figures, which is the whole
   thing: 2,000 sown and 900 filled on 277. */
const SAVED = [
  { batch_name: '277', job: 'seed',   month: 'Oct 2026', planted_date: '2026-10-02', qty_planted: 10461, workers: { Siti: 2000 } },
  { batch_name: '277', job: 'hyplug', month: 'Oct 2026', planted_date: '2026-10-02', qty_planted: 10461, workers: { Siti: 900 } },
  { batch_name: '279', job: 'hyplug', month: 'Oct 2026', planted_date: '2026-10-20', qty_planted: 800,  workers: { Ani: 500 } },
];

async function bootMaint(browser, opts) {
  const o = Object.assign({ noJob: false }, opts || {});
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
  const errs = [];
  page.on('dialog', (d) => d.accept().catch(() => {}));
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript((seed) => {
    window.__WRITES = [];
    window.jspdf = { jsPDF: class { constructor() { this.lines = []; } setFont() {} setFontSize() {} setTextColor() {}
      setFillColor() {} setDrawColor() {} setLineWidth() {} rect() {} line() {} addPage() {}
      getTextWidth(t) { return String(t).length * 2; } splitTextToSize(t) { return [String(t)]; }
      text(t) { this.lines.push(String(t)); } save() {} } };
    window.Chart = class { constructor() {} update() {} destroy() {} resize() {} };
    const db = { saved: seed.saved.slice() };
    const answer = (table, st) => {
      if (table === 'shared_inventory_logs' && st.eq.transaction_type === 'Planted') {
        const [a, b] = st.range || [0, 999];
        return { data: seed.logs.slice(a, b + 1), error: null };
      }
      if (table === 'nops_seed_planting_batch_workers') {
        if (st.op === 'upsert') { window.__WRITES.push({ row: st.row, opt: st.opt }); return { data: null, error: null }; }
        /* THE PROBE for the job column. A read cannot find it out --
           select('*') is happy on a table without it -- so the page asks
           for the column by name, and a database that has not had the SQL
           run refuses exactly this one call. */
        if (st.sel && /\bjob\b/.test(st.sel)) {
          return seed.noJob
            ? { data: null, error: { message: 'column nops_seed_planting_batch_workers.job does not exist' } }
            : { data: [], error: null };
        }
        const want = st.in.batch_name || [];
        /* Without the column the rows come back WITHOUT a job, which is how
           a month of records written before it reads. */
        const rows = db.saved.filter(r => want.includes(r.batch_name))
          .filter(r => !seed.noJob || (r.job || 'seed') === 'seed')
          .map(r => seed.noJob ? Object.assign({}, r, { job: undefined }) : r);
        return { data: rows, error: null };
      }
      if (table === 'nops_seed_planting_names') {
        if (st.op === 'upsert') return { data: null, error: null };
        return { data: [{ month: 'Oct 2026', names: ['Siti', 'Ani'] }], error: null };
      }
      if (table === 'nops_seed_planting_batch_month') return { data: [], error: null };
      return { data: [], error: null };
    };
    const from = (table) => {
      const st = { op: 'select', eq: {}, in: {} };
      const p = new Proxy({}, { get(_, k) {
        if (k === 'then') return (a, b) => Promise.resolve(answer(table, st)).then(a, b);
        if (k === 'maybeSingle' || k === 'single') return () => Promise.resolve({ data: null, error: null });
        if (k === 'select') return (s) => { st.sel = s; return p; };
        if (k === 'eq') return (c, v) => { st.eq[c] = v; return p; };
        if (k === 'in') return (c, v) => { st.in[c] = v; return p; };
        if (k === 'range') return (a, b) => { st.range = [a, b]; return p; };
        if (k === 'upsert') return (row, opt) => { st.op = 'upsert'; st.row = row; st.opt = opt; return p; };
        if (k === 'insert' || k === 'update' || k === 'delete') return () => { st.op = k; return p; };
        return () => p; } });
      return p;
    };
    const user = { id: 'u1', email: 'e@x' };
    window.supabase = { createClient: () => ({
      from, rpc: () => Promise.resolve({ data: [], error: null }),
      auth: { getUser: async () => ({ data: { user }, error: null }),
              getSession: async () => ({ data: { session: { user } }, error: null }),
              onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: () => {}
    }) };
  }, { logs: LOGS, saved: SAVED, noJob: o.noJob });
  await page.route('**/shared_access.js', (r) => r.fulfill({ status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id:'u1', email:'e@x', full_name:'Elon Ting' });
      if (k === 'load') return async () => true;
      if (k === 'perms' || k === 'permissions' || k === 'profile') return () => ({});
      if (k === 'normalize') return (x) => x || {};
      if (k === 'then') return undefined;
      return () => true; } });` }));
  for (const host of ['**/cdn.jsdelivr.net/**', '**/cdnjs.cloudflare.com/**', '**/cdn.tailwindcss.com/**',
                      '**/fonts.googleapis.com/**', '**/fonts.gstatic.com/**']) {
    await page.route(host, (r) => r.fulfill({ status: 200, body: '' }));
  }
  await page.goto('http://localhost:8777/nursery_ops/nursery_ops_maintenance.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.renderSeedPlantingPayroll === 'function', { timeout: 20000 });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    document.getElementById('global-month').value = '2026-10';
    _linkedRows.PN = []; _localWorkers.PN = [];
    _registerRows = [{ full_name: 'Siti', section: 'PN', active: true }, { full_name: 'Ani', section: 'PN', active: true }];
    const btn = [...document.querySelectorAll('#sm-nav .pn-tab')].find(b => /switchTab\('payroll'/.test(b.getAttribute('onclick')));
    btn.click();
    switchPayrollView('seed_planting');
  });
  await page.waitForTimeout(700);
  return { page, errs };
}

async function bootPayroll(browser, recs) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
  const errs = [];
  page.on('dialog', (d) => d.accept().catch(() => {}));
  page.on('pageerror', (e) => errs.push(e.message));
  const M = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const now = new Date();
  const month = `${M[now.getMonth()]} ${now.getFullYear()}`;
  await page.addInitScript((seed) => {
    window.__PDFS = [];
    /* A STRICT jsPDF: one that takes anything signs off a form that cannot
       be drawn, which is how the Work Maintenance claim stayed unprintable. */
    const fin = (v) => typeof v === 'number' && isFinite(v);
    const guard = (m, a) => a.forEach((v, i) => {
      if (!fin(v)) throw new Error('Invalid arguments passed to jsPDF.' + m + ' (argument ' + (i + 1) + ' is ' + v + ')');
    });
    window.jspdf = { jsPDF: class {
      constructor(op) { this.o = op || {}; this.lines = []; this.marks = []; this.saved = null; window.__PDFS.push(this); }
      setFont() {} setFontSize(n) { this._s = n; } setTextColor() {} setFillColor() {} setDrawColor() {} setLineWidth() {}
      rect(x, y, w, h) { guard('rect', [x, y, w, h]); }
      line(a, b, c, d) { guard('line', [a, b, c, d]); }
      addPage() {} autoPrint() { this.printed = true; } output() { return 'blob:x'; }
      getTextWidth(t) { return String(t).length * (this._s || 9) * 0.18; }
      splitTextToSize(t) { return [String(t)]; }
      /* `lines` is the text alone and every older check reads it. `marks`
         carries WHERE each one landed, which is the only way to ask
         whether a column of figures lines up -- the office read that off
         the screen and no reading of the strings could have seen it. */
      text(t, x, y, o) { guard('text', [x, y]); this.lines.push(String(t));
        this.marks.push({ t: String(t), x, y, a: (o && o.align) || 'left' }); }
      save(n) { this.saved = n; }
    } };
    window.Chart = class { constructor() {} update() {} destroy() {} resize() {} };
    const answer = (table, st) => {
      if (table === 'nops_seed_planting_batch_workers')
        return { data: seed.recs.map(r => Object.assign({ month: seed.month }, r)), error: null };
      if (table === 'mjmnpayroll_piece_rates') return { data: [], error: null };
      return { data: [], error: null };
    };
    const from = (table) => {
      const st = { op: 'select', eq: {}, in: {} };
      const p = new Proxy({}, { get(_, k) {
        if (k === 'then') return (a, b) => Promise.resolve(answer(table, st)).then(a, b);
        if (k === 'maybeSingle' || k === 'single') return () => Promise.resolve({ data: null, error: null });
        if (k === 'eq') return (c, v) => { st.eq[c] = v; return p; };
        if (k === 'in') return (c, v) => { st.in[c] = v; return p; };
        if (k === 'insert' || k === 'update' || k === 'delete' || k === 'upsert') return () => { st.op = k; return p; };
        return () => p; } });
      return p;
    };
    const user = { id: 'u1', email: 'e@x' };
    window.supabase = { createClient: () => ({
      from, rpc: () => Promise.resolve({ data: [], error: null }),
      auth: { getUser: async () => ({ data: { user }, error: null }),
              getSession: async () => ({ data: { session: { user } }, error: null }),
              onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: () => {}
    }) };
  }, { recs, month });
  await page.route('**/shared_access.js', (r) => r.fulfill({ status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id:'u1', email:'e@x', full_name:'Elon Ting' });
      if (k === 'load') return async () => true;
      if (k === 'perms' || k === 'permissions' || k === 'profile') return () => ({});
      if (k === 'normalize') return (x) => x || {};
      if (k === 'then') return undefined;
      return () => true; } });` }));
  for (const host of ['**/cdn.jsdelivr.net/**', '**/cdnjs.cloudflare.com/**', '**/cdn.tailwindcss.com/**',
                      '**/fonts.googleapis.com/**', '**/fonts.gstatic.com/**']) {
    await page.route(host, (r) => r.fulfill({ status: 200, body: '' }));
  }
  await page.goto('http://localhost:8777/npayroll/npayroll_dashboard.html', { waitUntil: 'load' });
  await page.waitForTimeout(600);
  await page.click('[data-sub="seedplant"]');
  await page.waitForFunction(() => !/Loading/.test(document.getElementById('seedplant-table').textContent || 'Loading'),
                             { timeout: 15000 });
  await page.waitForTimeout(300);
  return { page, errs };
}
