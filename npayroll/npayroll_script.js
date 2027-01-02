/* ════════════════════════════════════════════════════════════════
   MJM NURSERY — Payroll System
   npayroll_script.js

   Three tabs:
     Payroll       Work Maintenance · Transplanting · Seedlings Collection
                   · Monthly Payroll
     Worker System — moved to the 555 FC Portal's Manage page
     Piece Rate    job description · unit · rate

   Work Maintenance is READ from the Worker Record in the Nursery Operation
   module. That sheet records the capacity each worker completed and carries
   no money; this one prices it. One place records the work, one place pays
   for it. Transplanting and Seedlings Collection are keyed here, priced from
   the Piece Rate list.
════════════════════════════════════════════════════════════════ */

const _supabase = supabase.createClient(SHARED_SUPA_URL, SHARED_SUPA_KEY);
const $  = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

/* Sections the payroll is filed under. The first four match the nurseries;
   UNE and Driver exist only here. */
const SECTIONS = [
  { code:'PN',     name:'PN — Pre Nursery'     },
  { code:'BNN',    name:'BNN — Batu Niah'      },
  { code:'UNN1',   name:'UNN1 — Ulu Niah 1'    },
  { code:'UNN2',   name:'UNN2 — Ulu Niah 2'    },
  { code:'UNE',    name:'UNE'                  },
  { code:'Driver', name:'Driver'               }
];
const SECTION_NAME = Object.fromEntries(SECTIONS.map(s => [s.code, s.name]));
/* The names shown on the claim and its PDF.
 
   The written-out name wins where there is one. Facility Management stores a
   nursery's CODE as its name — the cards read "BNN", "UNN 1" — so preferring
   the register turned "BNN — Batu Niah Nursery" into "BNN — BNN" and told the
   reader nothing. The register answers for nurseries this module has never
   heard of, which is the case that needed it: a UNN 3 created there gets
   "UNN3 — UNN 3" rather than no name at all. */
const NURSERY_FULL_BUILTIN = { PN:'Pre Nursery', BNN:'Batu Niah Nursery',
                               UNN1:'Ulu Niah Nursery 1', UNN2:'Ulu Niah Nursery 2' };
const NURSERY_FULL = new Proxy({}, {
  get: (_, k) => NURSERY_FULL_BUILTIN[k] || NURSERY_REGISTER[k],
  has: (_, k) => k in NURSERY_FULL_BUILTIN || k in NURSERY_REGISTER,
});
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
/* Full names, for the one place a short month reads wrong: the printed
   claim's own title block. Everywhere else — tabs, keys, the "Sep 2026" on
   screen — stays MONTHS_SHORT; this is additive, not a replacement. */
const MONTHS_FULL = ['January','February','March','April','May','June','July',
                      'August','September','October','November','December'];
function monthLabelFull(m) {
  const [y, mo] = String(m).split('-');
  return `${MONTHS_FULL[+mo - 1] || mo} ${y}`;
}

let workers   = [];    // mjmnpayroll_workers
let rates     = [];    // mjmnpayroll_piece_rates
let entries   = [];    // mjmnpayroll_work_entries for the open month
let userEmail = '';
let isAdmin   = false;
let _tablesOk = true;

/* Work-maintenance data, mirrored from the Nursery Operation module. */
let maint = { records: [], ticks: {}, rates: {}, workers: {}, localWorkers: {},
              plotIndex: {}, orphanPlots: [], linked: {} };

/* The Work Maintenance tick sheets take their worker names from the Worker
   System below — a nursery's own section, general workers only. Resolve it the
   same way here, or the salary claim would price a different set of names than
   the sheet it is priced from shows. Kept identical to isGeneralWorker in
   nursery_ops/plot_maintenance_script.js. */
/* WHICH NURSERIES THERE ARE.
 
   The register is Facility Management — Manage Nurseries & Base Maps, which
   writes operation_nurseries. That is the one place a nursery is created, so
   it is the one place this list should come from: add UNN 3 there next year
   and it appears here, on the claim and in its dropdown, without anybody
   editing a file.
 
   The four below are a FLOOR, not the list. They are what this module has
   always had, kept so a register that cannot be read — RLS, a dropped
   connection, a table not created yet — leaves the payroll working on the
   nurseries it already knew rather than showing an empty dropdown. A nursery
   in the register is added to them; none is ever taken away by a failed read.
 
   The code is the name with the spaces taken out, which is how the rest of
   the system keys a nursery: "UNN 1" in the register is UNN1 here, and
   matches the section on a worker's row. Same rule as registerNurseryKey
   below. */
const MAINT_NURSERIES_FLOOR = ['PN', 'BNN', 'UNN1', 'UNN2'];
let MAINT_NURSERIES = MAINT_NURSERIES_FLOOR.slice();

/* code → the name Facility Management gave it, for headings and the PDF. */
let NURSERY_REGISTER = {};

const nurseryCode = (name) =>
  String(name == null ? '' : name).replace(/[^a-z0-9]/gi, '').toUpperCase();

/* Is this one a place maintenance work is done?

   The Estate and Admin are sections of the payroll register and locations
   on System Setting, but neither is a nursery sheet — there are no plots on
   either and no rounds to spray. Decided by shared_worker_locations.js, the
   file the Team Board and the Location card already use, so all three agree
   about where a section sits. Without that file loaded, everything in the
   register counts, which is the old behaviour.

   IT ASKS THE FLAG, NOT THE NAME. This used to read `loc.key !== 'estate'`,
   which was right for exactly as long as the estate was the only place in
   the company with no plots in it — Admin was the second, and on that test
   it would have arrived as a nursery to be sprayed, with a maintenance
   sheet and a claim. A location says whether work is done there; this does
   not keep a list of the ones where it is not. */
function isMaintNursery(code) {
  const L = window.MJMWorkerLocations;
  if (L && typeof L.isMaintSection === 'function') return L.isMaintSection(code);
  /* An older copy of the shared file, still cached on somebody's machine:
     fall back to what it can answer, then to counting everything. */
  if (!L || typeof L.locationOf !== 'function') return true;
  const loc = L.locationOf(code);
  return !!loc && loc.key !== 'estate' && loc.key !== 'admin';
}

async function loadNurseryRegister() {
  const res = await _supabase.from('operation_nurseries').select('name, license')
    .order('name').then(r => r, e => ({ error: e }));
  if (res.error || !res.data) {
    console.warn('[npayroll] the nursery register could not be read, so the '
      + 'built-in list stands:', res.error && res.error.message);
    return;
  }
  const reg = {};
  res.data.forEach((r) => {
    const c = nurseryCode(r.name);
    if (c) reg[c] = String(r.name || '').trim();
  });
  NURSERY_REGISTER = reg;
  /* The floor first, so nothing this module has always offered disappears
     because somebody has not added it to Facility Management yet. */
  const all = MAINT_NURSERIES_FLOOR.concat(Object.keys(reg));
  MAINT_NURSERIES = [...new Set(all)].filter(isMaintNursery);
  fillMaintNurseries();
}

/* ── THE CLAIM'S NURSERY PICKER: CIRCLES, NOT A DROPDOWN ────────────────────

   A salary claim is read one nursery at a time — you check BNN, sign it, then
   check UNN 1 — so the nurseries belong on the bar where you can see all of
   them and which one you are in. A dropdown hid two of the three answers
   behind a click and never said how many there were.

   THE <select> IS STILL THERE, HIDDEN, and is still the value. Roughly a
   dozen lines on this page ask it what is chosen — renderMaint, the PDF, the
   lock scope, renderEntries' filter — and a picker that changed shape must
   not also change what any of them read. The circles set it and fire its
   change, exactly as a finger on the dropdown did.

   THE THREE ARE A FLOOR, NOT A CEILING. Anything else that actually has work
   filed against it this month gets a circle of its own after them. A nursery
   with a real claim must never become unreachable because it is not one of
   the three named — that is how a claim goes unpaid with nobody the wiser. */
const CLAIM_NURSERIES  = ['BNN', 'UNN1', 'UNN2'];
const CLAIM_PILL_LABEL = { PN:'PN', BNN:'BNN', UNN1:'UNN 1', UNN2:'UNN 2',
                           UNE:'UNE', Driver:'Driver', __none:'No section' };
/* The circle for work whose plot matched no payroll section at all. It only
   ever appears when there IS such work: without it that work is invisible
   under every circle, which is a claim quietly going short. */
const NO_SECTION = '__none';

/* Does this row belong under the chosen circle? */
const inSection = (sec, v) => sec === NO_SECTION ? !(v || '') : (v || '') === sec;

function renderClaimPills(wrapId, selId, extras, onPick) {
  const wrap = $(wrapId), sel = $(selId);
  if (!wrap || !sel) return;
  const codes = CLAIM_NURSERIES.concat(
    (extras || []).filter((c, i, a) => c && !CLAIM_NURSERIES.includes(c) && a.indexOf(c) === i));
  /* Keep what was chosen where it still exists — the field read lands after
     the first paint, and a redraw must not quietly move somebody to another
     nursery mid-check. */
  const want = codes.includes(sel.value) ? sel.value : codes[0];
  sel.innerHTML = codes.map(c =>
    `<option value="${esc(c)}">${esc(c === NO_SECTION ? 'No section'
                                   : c + ' — ' + (NURSERY_FULL[c] || c))}</option>`).join('');
  sel.value = want;
  wrap.innerHTML = codes.map(c => `
    <button type="button" class="npill${c === want ? ' on' : ''}${c === NO_SECTION ? ' npill-odd' : ''}"
            data-code="${esc(c)}"
            title="${esc(c === NO_SECTION
                        ? 'Work whose plot matches no payroll section. Check the plot’s nursery in Facility Management.'
                        : (NURSERY_FULL[c] || c))}"
      >${esc(CLAIM_PILL_LABEL[c] || c)}</button>`).join('');
  wrap.querySelectorAll('.npill').forEach(b => b.onclick = () => {
    if (sel.value === b.dataset.code) return;
    sel.value = b.dataset.code;
    renderClaimPills(wrapId, selId, extras, onPick);
    try { onPick(); } catch (_) {}
  });
}

/* Nurseries outside the three that have a Work Maintenance claim this month —
   PN, whose P01–P52 are maintained like any other plot, and anything
   Facility Management has since added. */
function maintExtraNurseries() {
  const m = monthValue();
  return MAINT_NURSERIES.filter(c => {
    if (CLAIM_NURSERIES.includes(c)) return false;
    try { return maintClaimNames(c, m).length > 0; } catch (_) { return false; }
  });
}

/* Sections outside the three with transplanting this month — the field's own
   rows and anything keyed by hand, including work that matched no section. */
function transplantExtraSections() {
  const seen = new Set();
  try { transplantFieldLines().forEach(l => seen.add(l.section || NO_SECTION)); } catch (_) {}
  /* HELD WORK STILL EARNS ITS CIRCLE. This is which sections to offer, not
     what is paid — and a nursery whose only transplanting is waiting to be
     Checked would otherwise have no pill to press, so the one sentence saying
     it is being held could not be reached. */
  try { transplantHeldLines().forEach(l => seen.add(l.section || NO_SECTION)); } catch (_) {}
  try {
    entries.filter(e => e.category === 'transplanting')
           .forEach(e => seen.add(e.section || NO_SECTION));
  } catch (_) {}
  return [...seen].filter(c => c && !CLAIM_NURSERIES.includes(c));
}

/* Both pickers, redrawn. Called wherever the month or the data changes, so
   the extra circles follow what is actually filed rather than what was
   filed when the page opened. */
function renderClaimPickers() {
  const nExtras = maintExtraNurseries();
  /* Work Maintenance's own circles AND Loading Seedlings' are two rows of
     pills bound to the SAME select (#maint-nursery) — there is only one
     nursery scope for this sheet, because Loading Seedlings is one of its
     five jobs (see MAINT_TYPES) and verifying one verifies the other.
     Picking a pill in either row has to move both, or the two screens
     would read as two different nurseries for one sheet. */
  renderClaimPills('maint-nursery-pills',   'maint-nursery', nExtras, onMaintNurseryPicked);
  renderClaimPills('transpl-section-pills', 'transpl-section', transplantExtraSections(),
                   () => renderEntries('transplanting'));
}
function onMaintNurseryPicked() {
  renderClaimPickers();
  renderMaint();
  renderLoading();
}

/* Kept as its own name because loadNurseryRegister calls it: the register
   read is what adds a nursery this module had never heard of. */
function fillMaintNurseries() { try { renderClaimPickers(); } catch (_) {} }

/* The roles a worker can hold. One list, offered in every section. */
const ROLES = [
  'Field Conductor',
  'Assistant Field Conductor',
  'Water Pump Operator',
  'General Worker',
  'Driver',
  'Gardener'
];
/* Of those, the ones the Work Maintenance tick sheets take. Anything else on
   the list is a known role and is simply not general nursery work — a Gardener
   or a Water Pump Operator who does spray a plot is handled by the per-worker
   switch, not by widening this. */
const MAINT_ROLE       = /^general\s*worker$|pekerja am|buruh am/i;
/* Only reached by rows keyed before the list existed, where the role is free
   text or blank. */
const NON_GENERAL_ROLE = /driver|pemandu|conductor|kondektor|konduktor|supervisor|penyelia|mandor|mandur|kepala|kerani|clerk|admin|manager|pengurus|executive|eksekutif|mekanik|mechanic|technician|juruteknik|security|pengawal|jaga|foreman|operator|storekeeper|storeman/i;

/* WHICH SHEET A REGISTER ROW BELONGS TO.
 
   Compared on letters and digits alone, and NOT as an exact string. The two
   sides have always spelt a nursery differently: the sheets key on UNN1, and
   the register is filled in by hand and says "UNN 1". An exact match therefore
   found BNN and PN — which have no space in them — and silently found NOBODY
   for UNN 1 or UNN 2, so those two nurseries priced an empty claim while
   looking perfectly normal.
 
   `nursery` answers when `section` has not been filled in: the register copies
   one into the other, but a row added since is only guaranteed to have the one
   whoever keyed it happened to use.
 
   SHARED RULE. The same comparison is _registerNurseryKey in
   nursery_ops/plot_maintenance_script.js, which resolves the very same list
   for the Worker Record these claims are priced from. Change one, change the
   other — two spellings of this rule is two different worker lists. */
function registerNurseryKey(w) {
  const key = (x) => String(x == null ? '' : x).replace(/[^a-z0-9]/gi, '').toUpperCase();
  return key(w && w.section) || key(w && w.nursery);
}

const roleOf = w => String(w.role || w.job_title || '').trim();
const isKnownRole = r => ROLES.some(x => x.toLowerCase() === String(r).trim().toLowerCase());

/* In order: the worker's own switch settles it; then the role, which since the
   list exists answers outright; and only for a role keyed before the list —
   free text or blank — the two older guesses. */
function isGeneralWorker(w, nurseryNamesTheRole) {
  if (w.active === false) return false;
  if (w.maint_general === true)  return true;
  if (w.maint_general === false) return false;
  const r = roleOf(w);
  if (MAINT_ROLE.test(r))  return true;    // General Worker
  if (isKnownRole(r))      return false;   // another role off the list
  if (nurseryNamesTheRole) return false;   // nursery labels its people; this one is not labelled
  return !NON_GENERAL_ROLE.test(r);
}
/* Does this nursery label its general workers by role? */
function nurseryNamesRole(n) {
  return workers.some(w => registerNurseryKey(w) === n &&
                           w.active !== false && MAINT_ROLE.test(roleOf(w)));
}
/* Is this worker on the Work Maintenance sheets? Used by the list and the
   worker form, so what is shown is what the sheets actually do. */
function onMaintSheet(w) {
  const n = registerNurseryKey(w);
  if (!MAINT_NURSERIES.includes(n)) return false;
  return isGeneralWorker(w, nurseryNamesRole(n));
}

/* WHO THE CLAIM PRICES, nursery by nursery, straight off the Worker System
   register: the people filed under that nursery who are on the Work
   Maintenance sheets. Same rules and same nursery-name comparison the
   schedule's own Worker Record uses (generalWorkersByNursery in
   nursery_ops/plot_maintenance_script.js), so the two always list the same
   names — a name the claim does not hold is a worker whose ticks nobody
   prices.

   maint.rows[n] keeps their register rows, not just their names, because
   whether somebody belongs on THIS month's claim depends on when they left —
   see maintWorkerNames() below. maint.workers[n] stays as the plain name
   list for anything that wants every name the nursery has. */
/* THE TICKS ARE KEYED BY NAME, AND A NAME ON THE REGISTER CAN BE CORRECTED.

   The register ROW is the person: an edit keeps its id whatever is done to
   the name or the PIN. So a tick saved under an older spelling has to resolve
   to whoever that row is today, or the claim stops paying work that was done
   -- "Fauzan" became "Muhamad Fauzan" and every month before the correction
   read as a worker who does not exist.

   SHARED RULE. The Work Maintenance Worker Record resolves the same ticks
   through the same file, because those two disagreeing is one plot divided
   among different numbers of people on the sheet and on the claim. See
   shared/shared_maint_workers.js.

   Here rather than in loadMaint because that runs in the same Promise.all as
   loadWorkers, so the register is not in yet when the ticks land. */
function canonicaliseMaintTicks() {
  if (!window.MJMMaintWorkers || !workers || !workers.length) return 0;
  const idx = MJMMaintWorkers.index(workers);
  let moved = 0;
  Object.keys(maint.ticks || {}).forEach((k) => {
    const res = MJMMaintWorkers.canonicalStore(idx, maint.ticks[k]);
    if (res.moved) { maint.ticks[k] = res.store; moved += res.moved; }
  });
  if (moved) console.info(`[claim] ${moved} tick row(s) read under a name the register has since changed`);
  return moved;
}

function resolveMaintWorkers() {
  try { canonicaliseMaintTicks(); } catch (e) { console.warn('[claim] worker names:', e); }
  maint.workers = {};
  maint.rows    = {};
  maint.linked  = {};
  MAINT_NURSERIES.forEach(n => {
    const named = nurseryNamesRole(n);
    const mine = workers
      .filter(w => registerNurseryKey(w) === n)   // UNE, Driver excluded
      /* Asked as if they were still here. isGeneralWorker() says no to
         anybody Inactive, which is the right answer to "is this person on the
         sheets today" and the wrong one to "were they on them in September" —
         and September is what a September claim pays. Whether a leaver
         belongs on THIS month is maintWorkerNames()'s question, below. */
      .filter(w => isGeneralWorker({ ...w, active: true }, named))
      .filter(w => String(w.full_name || '').trim());
    // One row per name — a register with the same person twice must not give
    // the claim two lines to pay.
    const seen = new Set();
    const rows = mine.filter(w => {
      const k = String(w.full_name).trim().toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k); return true;
    }).sort((a, b) => String(a.full_name).localeCompare(String(b.full_name)));

    maint.linked[n] = rows.length > 0;
    maint.rows[n]   = rows;
    // The plain list is who is on the sheets TODAY — the leavers live in
    // maint.rows and are put back a month at a time.
    maint.workers[n] = rows.length
      ? rows.filter(w => w.active !== false).map(w => String(w.full_name).trim())
      /* Only when the register has nobody at all for this nursery. The
         maintenance module's own old list (nops_maint_workers) is the same
         fallback the schedule falls back to, so the two still agree — but the
         claim says which list it is showing rather than letting an unmanaged
         one pass for the register. */
      : (maint.localWorkers[n] || []);
  });
}

/* THE NAMES ON ONE MONTH'S CLAIM.

   A worker who left in September worked in September, and a claim for
   September has to pay them. Marking them Inactive used to take them off
   every month at once, including the ones they were here for — so a last day,
   now that the register keeps one, is what decides:

     still active          on every month's claim
     left, last day known  on every month up to and including the one they
                           left in, and off it after
     left, no last day     off, as before — "inactive" is all the register
                           says and there is no date to reason from

   The registered date is deliberately NOT used to take anybody off an earlier
   month. It was backfilled from when the row was written for every worker
   already on the register, which for anybody typed up from an older paper
   list is years after they actually started — dropping them off those months
   on the strength of a guess is worse than carrying them. */
function _rowsOnMonth(rows, ym) {
  const monthStart = `${ym}-01`;
  return rows.filter(w => {
    if (w.active !== false) return true;
    const last = /* Inactive with no last day keyed: the day the row was last saved is
       when it was made inactive, so the months before it still carry them
       (Asriawan, set inactive 3 Dec, still worked September). */
    (w.last_day || w.updated_at) ? String(w.last_day || w.updated_at).slice(0, 10) : '';
    return !!last && last >= monthStart;
  }).map(w => String(w.full_name).trim());
}
function maintWorkerNames(nursery, ym) {
  const rows = maint.rows && maint.rows[nursery];
  if (!rows || !rows.length) return maint.workers[nursery] || [];
  return _rowsOnMonth(rows, ym);
}

/* WHO IS ON ONE JOB'S SHEET. Settings → Worker List for Each Job on Work
   Maintenance can give a job, in a nursery, the people of any Team Board
   group. SHARED RULE: jobWorkers() in nursery_ops/plot_maintenance_script.js
   asks the same file, shared/shared_job_crew.js, for the same answer — a
   sheet with eight columns and a claim pricing seven is one plot divided
   among different numbers of people. Nothing keyed is the old list. */
function maintJobNames(nursery, ym, code) {
  const k = `${nursery}:${code}`;
  const groups = (maint.crews && Object.prototype.hasOwnProperty.call(maint.crews, k)) ? maint.crews[k] : null;
  if (!groups || !window.MJMJobCrew || !workers || !workers.length) return maintWorkerNames(nursery, ym);
  return _rowsOnMonth(MJMJobCrew.crewRows(workers, groups, {
    isGeneral: (w, named) => isGeneralWorker(w, named), sectionKey: registerNurseryKey }), ym);
}
/* Everybody on ANY job of this nursery: the people a claim has a line for. */
function maintClaimNames(nursery, ym) {
  const out = maintWorkerNames(nursery, ym).slice();
  MAINT_TYPES.forEach(t => maintJobNames(nursery, ym, t.code).forEach(w => {
    if (!out.includes(w)) out.push(w);
  }));
  return out;
}

/* "RM 1,000.00", not "RM 1000.00". A payroll sheet is read down a column at
   speed and four digits with no break in them is where a 1,000 and a 10,000
   start looking alike. Two decimals always — money with a ragged number of
   them does not line up. moneyFig is the same figure without the prefix, for
   the PDF, so the printed form and the screen group their digits the same. */
const moneyFig = v => (Number(v) || 0).toLocaleString('en-MY',
  { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = v => 'RM ' + moneyFig(v);
/* A rate may carry more than two decimals (0.015). Printing it as "0.01"
   next to money worked out from 0.015 makes the sheet look wrong. */
function rateTxt(v) {
  if (v == null) return '—';
  const n = Number(v) || 0;
  // Grouped like every other figure on the sheet. A rate is rarely four
  // digits, but the one that is must not be the only money on the page
  // without a comma in it.
  const grouped = (d) => n.toLocaleString('en-MY',
    { minimumFractionDigits: d, maximumFractionDigits: d });
  for (let d = 2; d <= 4; d++) if (Math.abs(n - Number(n.toFixed(d))) < 1e-9) return 'RM ' + grouped(d);
  return 'RM ' + grouped(4);
}
const num   = v => (Number(v) || 0).toLocaleString();
/* _monthOverride is set ONLY inside monthTotals(), for the length of one
   synchronous pass, so the dashboard trend can price another month with the
   same monthlyRows() the Monthly Payroll uses. Nothing awaits while it is set. */
let _monthOverride = null;
function monthValue() { return _monthOverride || $('global-month').value || todayMonth(); }
function todayMonth() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; }
function monthLabel(m) { const [y, mo] = String(m).split('-'); return `${MONTHS_SHORT[+mo-1] || mo} ${y}`; }
/* The maintenance module stores its month as "Apr 2026". */
function maintMonthLabel(m) { return monthLabel(m); }

/* ════════════ TABS ════════════ */
/* Can this user open a tab or use a function on it? Set on this module's
   own Module Assess Control page; unset means the module level decides, as before. */
function may(page, action) {
  // Fail OPEN if the helper is an older cached copy without canDo: this
  // module has always been governed by the module level, and a stale script
  // must not lock everybody out of a payroll they are entitled to.
  if (typeof MJMAccess === 'undefined' || typeof MJMAccess.canDo !== 'function') return true;
  return MJMAccess.canDo('npayroll', page, action || 'view');
}
/* Guard a write. Allows it when the helper is too old to know about it,
   matching `may` above. */
function mayDo(page, action, message) {
  if (typeof MJMAccess === 'undefined' || typeof MJMAccess.requireAction !== 'function') return true;
  return MJMAccess.requireAction('npayroll', page, action, message);
}
/* Hide every tab and sub-tab this user may not open, and land them on one
   they can. */
function applyPageAccess() {
  document.querySelectorAll('.subtab[data-sub]').forEach(b => {
    if (!may(b.dataset.sub)) b.style.display = 'none';
  });
  /* Settings is hidden rather than shown disabled: it is two screens with
     one job each, and an empty one would only invite the question. The TAB
     shows if either Piece Rate or Lock Controls is open; each section
     inside it then shows or hides on its own permission, so someone with
     only one of the two sees only that one. */
  const canRates = may('rates'), canLocks = may('locks');
  const lk = $('tab-btn-locks');
  if (lk) lk.classList.toggle('hidden', !(canRates || canLocks));
  const rs = $('settings-rate-section'), rb = $('settings-tab-rate');
  if (rs) rs.classList.toggle('hidden', !canRates);
  if (rb) rb.classList.toggle('hidden', !canRates);
  const ls = $('settings-lock-section'), lb = $('settings-tab-lock');
  if (ls) ls.classList.toggle('hidden', !canLocks);
  if (lb) lb.classList.toggle('hidden', !canLocks);
  const tabPages = { workers: 'workers' };
  Object.entries(tabPages).forEach(([tab, page]) => {
    if (!may(page)) {
      const b = document.querySelector(`.tab[data-tab="${tab}"]`);
      if (b) b.style.display = 'none';
    }
  });
  /* The side bar: the Payroll Record group goes when no sheet in it is
     open to this login; Approval shows to anybody who may open a sheet;
     Report to anybody who may export one of the forms on it. */
  const g = $('side-group-record');
  if (g) g.style.display = PAYROLL_SUBS.some(may) ? '' : 'none';
  const ap = $('tab-btn-approval');
  if (ap) ap.style.display = PAYROLL_SUBS.some(may) ? '' : 'none';
  const rp = $('tab-btn-report');
  if (rp) rp.style.display = REPORTS.some(r => may(r.page, 'export')) ? '' : 'none';
  /* A heading over nothing is a group nobody can use, so it goes with
     its last entry. */
  const so = $('side-group-signoff');
  if (so) so.style.display = (ap && ap.style.display === 'none' && rp && rp.style.display === 'none') ? 'none' : '';
  /* Who is signed in, at the foot of the bar. A name, never the address. */
  const acct = $('side-account');
  if (acct) { try { acct.textContent = userEmail ? whoName(userEmail) : ''; } catch (_) {} }
}
/* The five sheets of the Payroll Record, in side-bar order. Others came off
   the day the side bar went in: not one entry had ever been keyed on it. */
const PAYROLL_SUBS = ['maint', 'seedplant', 'transpl', 'seedling', 'monthly'];
/* The middle of the side bar scrolls, so the page that is open could be
   scrolled out of sight: bring it into view, inside the bar only. */
function sideShowActive() {
  const mid = document.querySelector('#side-nav .side-mid');
  if (!mid) return;
  const t = document.body.dataset.tab;
  const on = t === 'payroll' ? mid.querySelector('.subtab.active') : mid.querySelector('.tab.active');
  if (!on) return;
  const m = mid.getBoundingClientRect(), r = on.getBoundingClientRect();
  if (r.top < m.top) mid.scrollTop -= (m.top - r.top) + 8;
  else if (r.bottom > m.bottom) mid.scrollTop += (r.bottom - m.bottom) + 8;
}
/* The first tab or sub-tab this user can actually open. */
function firstOpen(candidates) { return candidates.find(may) || null; }

function switchTab(name) {
  // A tab remembered from before Piece Rate moved into Settings — see
  // applyPageAccess() — opens Settings instead of a panel that no longer
  // exists on its own.
  if (name === 'rates') name = 'locks';
  if (!$('tab-' + name)) name = 'payroll';
  document.body.dataset.tab = name;
  setTimeout(sideShowActive, 0);
  /* A Settings entry is lit only while Settings is the page open. */
  if (name !== 'locks') document.querySelectorAll('.settings-menu-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  $('tab-' + name).classList.add('active');
  try { localStorage.setItem('npayroll_tab', name); } catch (_) {}
  if (name === 'payroll') refreshPayrollTab();
  if (name === 'dash')     renderDashboard();
  if (name === 'approval') renderApproval();
  if (name === 'report')   renderReport();
  // Lock Controls and Piece Rate both live on this one tab now, switched by
  // their own menu — reopen whichever this user had open last (or Lock
  // Controls first, then Piece Rate, if neither is remembered or the
  // remembered one is no longer theirs to see).
  if (name === 'locks') {
    let sec = null;
    try { sec = localStorage.getItem('npayroll_settings_sub'); } catch (_) {}
    if (!sec || !may(sec === 'lock' ? 'locks' : 'rates')) sec = may('locks') ? 'lock' : 'rate';
    switchSettingsSection(sec);
  }
}
/* Settings' own menu — Lock Controls and Piece Rate, switched like the
   work-type pills are, just one level in. */
/* A Settings entry in the side bar: open the Settings page on that
   section. switchTab('locks') reopens the remembered section, so the
   one pressed is chosen after it. */
function openSettings(which) {
  switchTab('locks');
  switchSettingsSection(which);
}
function switchSettingsSection(which) {
  document.querySelectorAll('.settings-menu-btn').forEach(b =>
    b.classList.toggle('active', b.id === 'settings-tab-' + which));
  document.querySelectorAll('.settings-section').forEach(s => s.classList.remove('active'));
  const el = $('settings-' + which + '-section');
  if (el) el.classList.add('active');
  try { localStorage.setItem('npayroll_settings_sub', which); } catch (_) {}
  if (which === 'lock') renderLockCalendar();
  if (which === 'rate') renderRates();
}
function switchSub(name) {
  document.querySelectorAll('.subtab').forEach(b => b.classList.toggle('active', b.dataset.sub === name));
  document.querySelectorAll('.subpanel').forEach(p => p.classList.remove('active'));
  $('sub-' + name).classList.add('active');
  try { localStorage.setItem('npayroll_sub', name); } catch (_) {}
  if (document.body.dataset.tab !== 'payroll') switchTab('payroll');
  else refreshPayrollTab();
  setTimeout(sideShowActive, 0);
}
function activeSub() {
  const b = document.querySelector('.subtab.active');
  return b ? b.dataset.sub : 'maint';
}
function refreshPayrollTab() {
  const s = activeSub();
  /* Before anything reads a picker: the extra circles depend on the month's
     own data, so a month change has to redraw them before the sheet under
     them is drawn. */
  try { renderClaimPickers(); } catch (_) {}
  /* Every strip, not only the visible one. They are cheap, the month picker
     changes all five at once, and a stale strip on the sub-tab somebody
     switches to is exactly the thing that invites them to start keying into
     a month that is shut. Array.forEach's own second argument is the INDEX,
     so this cannot be `forEach(renderVerifyBar)` — that would hand
     renderVerifyBar a number as its targetId. #vb-loading is a second copy
     of 'maint''s own bar (see renderVerifyBar's comment), so it is drawn
     here too rather than waiting for renderLoading(). */
  try {
    Object.keys(LOCK_SHEETS).forEach(s => renderVerifyBar(s));
    renderLoadingVerifyLine(monthValue());
  } catch (_) {}
  if (s === 'maint')    renderMaint();
  if (s === 'transpl')  renderEntries('transplanting');
  if (s === 'seedling') { renderLoading(); }
  if (s === 'seedplant') renderSeedPlanting();
  if (s === 'monthly')  renderMonthly();
  /* The month picker redraws whichever page is open, not only a sheet. */
  const t = document.body.dataset.tab;
  try { if (t === 'dash') renderDashboard(); } catch (_) {}
  try { if (t === 'approval') renderApproval(); } catch (_) {}
  try { if (t === 'report') renderReport(); } catch (_) {}
}

/* ════════════ SEED PLANTING ════════════
   The Pre Nursery's seed planting, priced. The figures are keyed on Work
   Maintenance, Worker Activity, Seed Planting -- one record per BATCH, each
   worker keying how many seeds they planted -- and only a batch somebody has
   CHECKED there reaches this claim. A batch keyed and not checked is NAMED
   under the table, because a claim short of work reads exactly like a quiet
   month. This page writes nothing.

   The rate is the Piece Rate row filed under Seed Planting (category
   seed_planting). With none set it is RM 0.02 a seed, the figure the office
   gave, and the note says it is the default rather than a setting. */
const SEED_PLANTING_DEFAULT_RATE = 0.02;
const _seedPlant = { month: null, rows: null, err: '', at: 0, loading: false };

/* ── THE PRE NURSERY HAS TWO JOBS, AND ONE CLAIM ──────────────────────────
   Sowing the seed (tanam biji benih) and filling the hyplug trays with soil
   before it (mengisi tanah ke hyplug), which the office added at RM 0.027 a
   biji. They are two SHEETS on Work Maintenance -- see the note there -- and
   ONE claim here, which is what the office chose when asked: one sheet of
   paper, one signature, the two jobs one under the other and a grand total
   at the foot.

   Each job keeps its OWN RATE and its own Check, so the two figures can
   never be priced off one another. `job` on the record is what tells them
   apart, and a record written before that column existed has none and reads
   as `seed` -- which is what it is, that being the only job there was.

   PN_JOBS is the list, and everything on this tab and on the printed form
   walks it rather than naming either job. A third Pre Nursery job is a row
   here and nothing else. */
const HYPLUG_SOIL_DEFAULT_RATE = 0.027;
const PN_JOBS = [
  { job: 'seed',   label: 'Seed Planting',            unit: 'seed',
    category: 'seed_planting', fallback: SEED_PLANTING_DEFAULT_RATE, usedFor: 'Seed Planting' },
  /* THE LABEL IS ENGLISH BECAUSE THE PAGE IS. It shipped as the office's own
     Malay — *Mengisi Tanah ke Hyplug* — beside *Seed Planting*, and they
     asked for it in one line: "是马来文 但是这个页面是英文 换成 Soil filling
     to hyplug". The KEY did not move: `hyplug_soil` is what every record,
     every rate row and every saved crew is filed under, and a label that
     took its key with it would read every one of them as unset. */
  { job: 'hyplug', label: 'Soil Filling to Hyplug',   unit: 'hole',
    category: 'hyplug_soil',   fallback: HYPLUG_SOIL_DEFAULT_RATE,   usedFor: 'Soil Filling to Hyplug' },
];

/* The Piece Rate row filed under a job's category. With none set it is the
   figure the office gave, and the note says it is the default rather than a
   setting somebody chose. */
function pnJobRate(job) {
  const j = PN_JOBS.find(x => x.job === job) || PN_JOBS[0];
  const set = (rates || []).filter(r => r.active !== false && r.category === j.category);
  /* THE UNIT IS THE OFFICE'S OWN WORD, off the rate row they keyed. They
     filed this job as RM 0.027 a *Hole*, not a biji, and a claim that
     printed a unit of its own would be the screen disagreeing with the
     setting it was priced from. The figure in the code is the fallback for
     both, so a job nobody has filed still reads sensibly. */
  if (set.length) return { rate: Number(set[0].rate) || 0, from: set[0].job_desc || 'Piece Rate',
                           unit: String(set[0].unit || '').trim() || j.unit, many: set.length > 1 };
  return { rate: j.fallback, from: null, unit: j.unit, many: false };
}
function seedPlantingRate() { return pnJobRate('seed'); }

/* A record's job. One place, because `job` being absent has to mean `seed`
   everywhere or a month of old records lands on neither half of the claim. */
function pnJobOf(r) { return String((r && r.job) || 'seed'); }

/* Pure: the month's records in, the claim out. Exposed for the test. */
function seedPlantingClaim(recs, rate) {
  const checked = (recs || []).filter(r => r.checked_at)
    .sort((a, b) => String(a.planted_date || '').localeCompare(String(b.planted_date || ''))
      || String(a.batch_name).localeCompare(String(b.batch_name), undefined, { numeric: true }));
  const held = (recs || []).filter(r => !r.checked_at
    && Object.values(r.workers || {}).some(v => Number(v) > 0));
  const people = {};
  checked.forEach(r => Object.entries(r.workers || {}).forEach(([w, v]) => {
    const n = Number(v) || 0;
    if (!n) return;
    const p = people[w] || (people[w] = { name: w, byBatch: {}, qty: 0 });
    p.byBatch[r.batch_name] = (p.byBatch[r.batch_name] || 0) + n;
    p.qty += n;
  }));
  const list = Object.values(people).sort((a, b) => a.name.localeCompare(b.name));
  list.forEach(p => { p.amount = Math.round(p.qty * rate * 100) / 100; });
  /* A WORKER IS THE ROW AND A BATCH IS THE COLUMN, which is the way round
     this sheet was first drawn. It was turned over for a day — *"我要横向的
     batch是row 工人是column"* — and the office looked at it and asked for it
     back in the plainest words there are: *"算了做回之前的 batch和人名交换"*.
     They are the ones reading it; that is their call to make.

     `batches` is the COLUMN list and `rows` the per-batch figures behind
     those columns — the planted day in the heading, and the batch total in
     the foot. Both are built here rather than one being worked out again on
     the page, because a screen and a PDF deriving the same thing separately
     is two chances to get it wrong. */
  const seen = {};
  const rows = [];
  checked.forEach(r => {
    const row = seen[r.batch_name] || (seen[r.batch_name] = { batch: r.batch_name,
      date: r.planted_date || '', by: r.checked_by || '', at: r.checked_at || '',
      byWorker: {}, qty: 0 });
    if (!row._in) { row._in = true; rows.push(row); }
    Object.entries(r.workers || {}).forEach(([w, v]) => {
      const n = Number(v) || 0;
      if (!n) return;
      row.byWorker[w] = (row.byWorker[w] || 0) + n;
      row.qty += n;
    });
  });
  rows.forEach(r => { delete r._in; r.amount = Math.round(r.qty * rate * 100) / 100; });
  return { batches: rows.map(r => r.batch), checked, held, people: list, rows,
           qty: list.reduce((a, p) => a + p.qty, 0),
           amount: list.reduce((a, p) => a + p.amount, 0) };
}

/* THE WHOLE PRE NURSERY CLAIM: every job's own claim, and the one figure
   underneath that is what the month pays.

   It CALLS seedPlantingClaim once per job rather than summing the records
   itself. Two jobs priced by two walks of the same rows is two chances to
   divide a batch differently, which is the fault this codebase has a
   heading about -- so there is one piece of arithmetic and this only
   collects what it answered.

   `people` is the per-person total ACROSS both jobs, which is what somebody
   signing a claim adds up, and each person carries `byJob` so the paper can
   show where their money came from. */
function preNurseryClaim(recs, rateOf) {
  const rate = rateOf || (j => pnJobRate(j).rate);
  const jobs = PN_JOBS.map(j => {
    const set = pnJobRate(j.job);
    const r = Number(rate(j.job)) || 0;
    return Object.assign({}, j, { rate: r, unit: set.unit || j.unit,
      claim: seedPlantingClaim((recs || []).filter(x => pnJobOf(x) === j.job), r) });
  });
  const people = {};
  jobs.forEach(j => j.claim.people.forEach(p => {
    const who = people[p.name] || (people[p.name] = { name: p.name, byJob: {}, qty: 0, amount: 0 });
    who.byJob[j.job] = { qty: p.qty, amount: p.amount };
    who.qty += p.qty;
    who.amount = Math.round((who.amount + p.amount) * 100) / 100;
  }));
  const list = Object.values(people).sort((a, b) => a.name.localeCompare(b.name));
  /* A job with nothing keyed AND nothing held is not drawn at all -- an
     empty table under a heading is a section somebody has to read past. One
     that is entirely HELD still is, because a claim short of work reads
     exactly like a quiet month. */
  const shown = jobs.filter(j => j.claim.people.length || j.claim.held.length);
  /* ── THE SUMMARY AT THE TOP IS ONE CARD PER JOB ──────────────────────
     *"Payroll那里的seed planting我要像transplanting那样，上边有summary 有
     batch, amount, total workdone"*. Transplanting opens with one card per
     JOB -- its label, its capacity, and `Total Workdone (RM)` -- and this
     sheet now does too, with its batches listed inside each card.

     AT MOST ONE THING MAY REPEAT DOWN THE RIBBON, which is the office's own
     rule: *"我想要精简 目前batch重复 工作名称重复 最多一个东西重复而已"*. A
     card per (job, batch) repeats BOTH -- Batch 282 twice and SEED PLANTING
     four times, which on their own December is eight cards saying four
     batches and two jobs. Asked which of the two should repeat, they chose:
     *"我要batch重复 工作不重复"*. So the JOB is the card and the batch is
     what repeats, once inside each of the two.

     IT IS COLLECTED, NEVER RECOMPUTED. Every figure here comes off
     `j.claim`, which seedPlantingClaim already worked out for the column
     feet -- so a card cannot disagree with the column under it. Two walks
     of the same records is the fault this file has a heading about.

     AND NOTHING ON A CARD IS SUMMED ACROSS THE TWO JOBS, which is still the
     rule and is now true by construction: a card IS one job, so there is no
     second one on it to add. That sentence was settled over their own
     November -- *"把seed planting和mengisi tanah分开 不要10326 x 2 会看不懂
     哪里来的"* -- and the reason stands: 10,326 seeds planted and the same
     10,326 holes filled is one lot of seedlings counted twice, not a count
     of anything standing anywhere. ACROSS BATCHES it is a real sum, and
     that one the card carries (`qty`), because 15,569 + 10,321 + 15,327 +
     10,420 really is 51,637 seeds sown.

     IT WAS A CARD PER JOB ONCE BEFORE and came off (*"还是上一个版本比较好
     有四个tile的"*), with the batches squeezed into one muted line under a
     headline. What differs now is the inside: a line per batch, the day
     beside it and its figure at the right edge, which is the office's own
     drawing -- so the number a reader wants is on a line of its own rather
     than inside a sentence.

     `byBatch` stays, and so does its across-jobs `qty`, because the SHEET's
     own grand-total row carries that sum -- see below, where the two bands
     stacked above it are what make it traceable. */
  const bat = {};
  const byBatch = [];
  jobs.forEach(j => j.claim.rows.forEach(r => {
    const b = bat[r.batch] || (bat[r.batch] = { batch: r.batch, date: r.date || '',
      qty: 0, amount: 0, byJob: {} });
    if (!bat[r.batch]._in) { bat[r.batch]._in = true; byBatch.push(b); }
    b.byJob[j.job] = { label: j.label, qty: r.qty, amount: r.amount, rate: j.rate };
    b.qty += r.qty;
    b.amount = Math.round((b.amount + r.amount) * 100) / 100;
    // The planted day is the batch's own and both jobs report it; the
    // earliest stands, so a blank on one of them cannot wipe it.
    if (!b.date || (r.date && String(r.date) < String(b.date))) b.date = r.date || b.date;
  }));
  byBatch.forEach(b => { delete b._in; });
  /* The column order of the sheet itself -- planted day, then the batch --
     so a reader going from a card's line to its column travels in a
     straight line. The cards are in `jobs`' own order, which is the order
     the two bands under them are drawn in. */
  const byDay = (a, b) => String(a.date || '').localeCompare(String(b.date || ''))
    || String(a.batch).localeCompare(String(b.batch), undefined, { numeric: true });
  byBatch.sort(byDay);
  /* A JOB WITH NOTHING CHECKED IS NOT A CARD. It has no figures, and a card
     of dashes over a table that already says the month is empty is the same
     sentence in a worse place. Held work is named in the note underneath. */
  const cards = jobs.filter(j => j.claim.rows.length).map(j => ({
    job: j.job, label: j.label, rate: j.rate, unit: j.unit,
    qty: j.claim.qty, amount: j.claim.amount,
    batches: j.claim.rows.slice().sort(byDay).map(r => ({
      batch: r.batch, date: r.date || '', qty: r.qty, amount: r.amount })) }));
  return { jobs, shown, people: list, byBatch, cards,
           held: jobs.reduce((a, j) => a.concat(j.claim.held.map(h =>
             Object.assign({ _job: j.job, _label: j.label }, h))), []),
           qty: jobs.reduce((a, j) => a + j.claim.qty, 0),
           amount: Math.round(jobs.reduce((a, j) => a + j.claim.amount, 0) * 100) / 100 };
}

async function loadSeedPlanting(month) {
  _seedPlant.loading = true; _seedPlant.month = month; _seedPlant.err = '';
  const { data, error } = await _supabase.from('nops_seed_planting_batch_workers')
    .select('*').eq('month', month);
  _seedPlant.loading = false; _seedPlant.at = Date.now();
  if (_seedPlant.month !== month) return;          // the month moved on while asking
  if (error) { _seedPlant.rows = []; _seedPlant.err = error.message || String(error); }
  else _seedPlant.rows = data || [];
  if (activeSub() === 'seedplant') renderSeedPlanting(true);
}

/* THE SUMMARY RIBBON, the same cards Transplanting opens with.

   `.pt-glance` / `.pt-card` are that sheet's own classes, reused rather than
   copied: one office reads both claims, and a summary that answers the same
   question in a different shape is a shape somebody has to learn twice.
   What differs is the UNIT -- Transplanting's cards are its four jobs, and
   this sheet is TWO jobs over a row of batches, so a card is ONE JOB with
   its batches listed inside it. It was a card per job per batch until the
   office counted the repeats and said which of the two should be the one:
   *"我要batch重复 工作不重复"*.

   Seven things in it, and the first four are rules this file already has:

     · THE FIGURES ARE `preNurseryClaim`'s, handed in rather than
       re-derived. A card that disagreed with the column foot under it would
       be the worse of the two faults, because the card is what somebody
       reads first.
     · NO QUANTITY IS SUMMED ACROSS THE TWO JOBS -- the office's own
       sentence, and `preNurseryClaim` has the whole of why. It is true by
       construction now: a card IS one job, so there is no second one on it
       to add, and `.pt-sub` is not drawn here.
     · ACROSS BATCHES IT IS A REAL SUM and the card carries it. 15,569 +
       10,321 + 15,327 + 10,420 is 51,637 seeds sown, which is the figure
       the band's own Subtotal row under it reads.
     · NOTHING CHECKED DRAWS NOTHING, rather than a row of empty cards.
       The table underneath already says why the month is empty, and a
       ribbon of dashes over it is the same sentence in a worse place.
     · A BATCH LINE IS HORIZONTAL -- the batch and its day on the left, the
       figure hard right -- which is the office's own drawing. A list of
       four batches stacked label-over-figure is eight lines for four
       facts, and the figures then start in four different places.
     · THE TOTAL BLOCK IS PUSHED TO THE FOOT (`.pn-card`, a flex column),
       so the two cards line their money up however many batches each
       carries. Left to flow, a one-batch card would put its total halfway
       up the row and the ribbon would read as ragged.
     · AND THE TOTAL IS IN THE SAME RIGHT-HAND COLUMN as everything else on
       the card. It sat under its own label, hard left, so a card carrying
       six figures had five in one column and one out of it -- which the
       office read off the screen and nothing in the text of these checks
       could have seen. The paper does it too, and both are MEASURED. */
function renderPreNurseryGlance(c) {
  const box = document.getElementById('seedplant-glance');
  if (!box) return;
  const list = (c && c.cards) || [];
  if (!list.length) { box.innerHTML = ''; return; }
  const fig = v => Number(v || 0).toLocaleString('en-MY');
  const dayTxt = (d) => {
    if (!d) return '';
    const t = new Date(d);
    return isNaN(t) ? String(d) : t.toLocaleDateString('en-MY', { day: '2-digit', month: 'short' });
  };
  box.innerHTML = list.map(x => {
    /* The batch NUMBER and its day, without the word Batch: the card is a
       list of them, so the word would be on every line of it. */
    const rows = (x.batches || []).map(b => {
      const d = dayTxt(b.date);
      return `<div class="pn-row">
            <span class="pn-bt">${esc(b.batch)}${d ? ` · ${esc(d)}` : ''}</span>
            <span class="pn-q">${fig(b.qty)}</span>
          </div>`;
    }).join('');
    return `<div class="pt-card pn-card">
        <div class="pt-label">${esc(x.label)}</div>
        <div class="pn-rows">${rows}</div>
        <div class="pn-tot">
          <div class="pn-tot-row">
            <div class="pt-label">Total</div>
            <div class="pt-val">${fig(x.qty)}</div>
          </div>
          <div class="pt-wd"><span>Total Workdone (RM)</span><span>${money(x.amount)}</span></div>
        </div>
      </div>`;
  }).join('');
}

function renderSeedPlanting(fromLoad) {
  try { renderCustomJobClaims('seedplant', null, 'Pre Nursery'); } catch (e) { console.warn('[payroll] added jobs:', e); }
  const tbl = $('seedplant-table'), note = $('seedplant-note'), sub = $('seedplant-sub');
  if (!tbl) return;
  const month = maintMonthLabel(monthValue());
  if (sub) sub.textContent = `Pre Nursery — ${monthLabelFull(monthValue())}`;
  /* Read again on every visit: the checks are made on another page, and a
     tab that showed what it read an hour ago would be a claim missing the
     batch somebody has just checked. */
  if (!fromLoad && !_seedPlant.loading) { loadSeedPlanting(month); }
  if (_seedPlant.month !== month || _seedPlant.rows === null) {
    tbl.innerHTML = '<tbody><tr><td style="padding:2rem;text-align:center;color:var(--text-light);">Loading…</td></tr></tbody>';
    if (note) note.textContent = '';
    /* THE RIBBON GOES WITH IT. Left standing it is last month's figures
       over this month's Loading, which is the one kind of wrong a summary
       must not be. */
    renderPreNurseryGlance(null);
    return;
  }
  if (_seedPlant.err) {
    tbl.innerHTML = `<tbody><tr><td style="padding:2rem;text-align:center;color:#b91c1c;">Could not read the Seed Planting records: ${esc(_seedPlant.err)}</td></tr></tbody>`;
    if (note) note.textContent = 'If this says the table does not exist, run shared/RUN_ME_seed_planting_workers.sql in Supabase.';
    renderPreNurseryGlance(null);
    return;
  }
  try { renderVerifyBar('seedplant'); } catch (_) {}
  const c = seedPlantView();
  const fig = v => v ? Number(v).toLocaleString('en-MY') : '\u2014';
  renderPreNurseryGlance(c);
  /* A WORKER A ROW, A BATCH A COLUMN \u2014 the office asked for it back.
     The planted day rides UNDER the batch in its own HEADING, which is the
     one thing the turn is worth keeping: the columns are in date order, so a
     reader needs the day to see why they are in that order, and a heading is
     where a fact about a whole column belongs. */
  const dayTxt = (d) => {
    if (!d) return '';
    const t = new Date(d);
    return isNaN(t) ? String(d) : t.toLocaleDateString('en-MY', { day: '2-digit', month: 'short' });
  };

  /* EVERY BAND DRAWS THE SAME BATCH COLUMNS, which is `c.byBatch` -- every
     batch EITHER job was Checked on, in the sheet's own day-then-batch
     order. Each band used to draw its OWN batches, so where the two jobs
     differ (a batch Checked on one of them and not the other) the second
     band's first column was a different batch from the first band's, and
     the band ended short of the table's right edge. One list for both is
     what makes a figure in column two mean the same batch wherever it is
     read -- and it is what lets the grand total carry a per-batch figure at
     all, which is what the office asked for.

     A JOB WITH NOTHING ON A BATCH DRAWS A DASH THERE, which is the truth
     about it and is what `fig` already prints for a worker's empty cell. */
  const cols = c.byBatch || [];

  /* ONE TABLE PER JOB, drawn by the one function, so the two halves of the
     claim cannot come to be laid out differently. */
  const jobTable = (j) => {
    const cj = j.claim;
    const mine = {}; cj.rows.forEach(r => { mine[r.batch] = r; });
    let x = `<tr class="pn-job-row"><td class="pn-job" colspan="${4 + cols.length}">${esc(j.label)}
        <span style="font-weight:600;opacity:.7;">\u00b7 ${rateTxt(j.rate)} a ${esc(j.unit)}</span></td></tr>
      <tr class="pn-head">
        <th style="text-align:left;">Worker</th>
        ${cols.map(b => {
          const d = dayTxt(b.date);
          return `<th>Batch ${esc(b.batch)}${d ? `<div class="sp-day" style="font-size:10px;font-weight:600;opacity:.75;">${esc(d)}</div>` : ''}</th>`;
        }).join('')}
        <th>${esc(j.job === 'hyplug' ? 'Biji filled' : 'Seeds planted')}</th><th>Rate</th><th>Amount</th>
      </tr>`;
    if (!cj.people.length) {
      x += `<tr><td colspan="${4 + cols.length}" style="padding:1.2rem;text-align:center;color:var(--text-light);">${
        cj.held.length ? 'Nothing is Checked yet for ' + esc(monthLabelFull(monthValue())) + '.'
                       : 'Nothing was keyed for ' + esc(monthLabelFull(monthValue())) + '.'}</td></tr>`;
    } else {
      cj.people.forEach(p => {
        x += `<tr><td style="text-align:left;font-weight:700;">${esc(p.name)}</td>
          ${cols.map(b => `<td>${fig(p.byBatch[b.batch])}</td>`).join('')}
          <td style="font-weight:700;">${fig(p.qty)}</td>
          <td>${rateTxt(j.rate)}</td>
          <td style="font-weight:700;">${money(p.amount)}</td></tr>`;
      });
      /* SUBTOTAL, not the job's name -- *"Seed Planting total 改去
         Subtotal"*. The band heading sits directly above it with the job
         and its rate on it, so the row was saying the same thing twice in
         the place with the least room for it; what tells the two feet
         apart now is the light green against the foot's dark. */
      x += `<tr class="pn-sub-row">
        <td style="text-align:left;">Subtotal</td>
        ${cols.map(b => `<td>${fig(mine[b.batch] ? mine[b.batch].qty : 0)}</td>`).join('')}
        <td>${fig(cj.qty)}</td><td></td><td>${money(cj.amount)}</td></tr>`;
    }
    return x;
  };

  let h = '<tbody>';
  if (!c.shown.length) {
    h += `<tr><td style="padding:1.6rem;text-align:center;color:var(--text-light);">No Pre Nursery work was keyed for ${esc(monthLabelFull(monthValue()))}.</td></tr>`;
  } else {
    h += c.shown.map(jobTable).join('');
  }
  h += '</tbody>';
  /* THE GRAND TOTAL IS THE ONE FIGURE THE MONTH PAYS, so it is drawn even
     where only one job has anything on it \u2014 a claim whose foot is the
     same number as the section above it still has to say that is the whole
     of it.

     AND IT CARRIES EACH BATCH, which the office asked for over this very
     row: *"pre nursery total \u90a3\u91cc \u4e5f\u8981\u6709Batch 280 \u4e24\u4e2a\u5de5\u4f5c\u7684total batch 281
     \u7684total"*. The batch cells were a blank colspan, so the one row that
     adds the two jobs up said nothing about where its 41,068 came from.

     THIS IS THE SUM THE CARDS DELIBERATELY DO NOT DRAW, and the difference
     is WHERE it is read. On a card 20,652 stands alone and reads as a batch
     of 20,652 seedlings, which is why the office took it off. HERE the two
     band feet are stacked directly above it, each reading 10,326, so the
     sum is one glance from both the figures that make it. A total nobody
     can derive is the fault; a total you can see being made is a total. */
  if (c.shown.length) {
    h += `<tfoot><tr class="total-row">
        <td style="text-align:left;">GRAND TOTAL</td>
        ${cols.length ? cols.map(b => `<td>${fig(b.qty)}</td>`).join('') : '<td></td>'}
        <td>${fig(c.qty)}</td><td></td><td>${money(c.amount)}</td>
      </tr></tfoot>`;
  }
  tbl.innerHTML = h;
  if (note) {
    const bits = [];
    /* A LINE PER JOB, because each carries its own rate and its own held
       work, and one sentence covering both would have to name a rate that
       is only half true. */
    c.jobs.forEach(j => {
      const set = pnJobRate(j.job);
      bits.push(set.from
        ? `${esc(j.label)}: ${rateTxt(j.rate)} a ${esc(j.unit)}, from Piece Rate (${esc(set.from)})${set.many ? ' — more than one rate is active for it, the first is used' : ''}.`
        : `${esc(j.label)}: ${rateTxt(j.rate)} a ${esc(j.unit)}, the default. Set it on Settings → Piece Rate with Used For "${esc(j.usedFor)}".`);
    });
    c.jobs.forEach(j => {
      if (!j.claim.held.length) return;
      bits.push(`<b style="color:#b45309;">Not on this claim:</b> ${esc(j.label)} batch ${j.claim.held.map(x => esc(x.batch_name)).join(', ')} ${j.claim.held.length === 1 ? 'is' : 'are'} keyed and not yet Checked on Work Maintenance.`);
    });
    note.innerHTML = bits.join('<br>');
  }
}

function closeModal(id) {
  $(id).classList.remove('open');
  /* THE MAP IS DROPPED AS IT CLOSES, and it is done HERE because there are
     three ways out — the cross, the backdrop and Esc — and a picture left
     behind on one of them is a picture that flashes up under the next plot
     somebody opens, for as long as the new one takes to arrive. */
  if (id === 'map-modal') { const i = $('map-modal-img'); if (i) i.removeAttribute('src'); }
}

/* The section picker on this module's own entry forms. It lived in the Worker
   System block and moved out with it, which broke every form that fills one —
   so it stays here, where the forms that need it are. The Worker System page
   carries its own copy for the same reason: the two pages cannot see each
   other's scripts. */
function fillSectionSelect(el, includeAll, selected) {
  if (!el) return;
  el.innerHTML = (includeAll ? '<option value="">All sections</option>' : '')
    + SECTIONS.map(s => `<option value="${s.code}">${esc(s.name)}</option>`).join('');
  if (selected != null) el.value = selected;
}

/* ════════════ WORKER SYSTEM ════════════ */
/* Moved to the 555 FC Portal's Manage page — scan/scan_workers.html.
   Same screen and the same table; only where you reach it from changed.

   `workers` is still loaded here and still needed here: the salary claim
   prices names off it, the entry forms pick from it, and the Work
   Maintenance tick sheets take their columns from it. What left is the
   editing screen, not the register. */

/* ════════════ PIECE RATE ════════════ */
/* Used For, as the Piece Rate list prints it. `seed_planting` was keyed by
   RUN_ME_seed_planting_workers.sql and never named here, so that row read as
   the raw key; it is named now, and the Pre Nursery's second job beside it. */
const CAT_LABEL = { transplanting:'Transplanting', seedlings:'Seedlings Collection',
                    maintenance:'Work Maintenance', other:'Other', '':'Any sheet',
                    seed_planting:'Seed Planting', hyplug_soil:'Soil Filling to Hyplug' };

/* The three groups a job is filed under. A separate question from `category`
   above, which says which sheet offers the job — a Main Nursery job can be a
   transplanting job, so both are kept. */
const RATE_GROUPS = [
  { code:'MN',        name:'MN — Main Nursery' },
  { code:'PN',        name:'PN — Pre Nursery'  }
];
/* DAILY AND MONTHLY RATES are rows of the same table filed under their own
   group_code (the office: "I need a Daily rate as well"). Keyed by hand:
   they are jobs Nursery Operation has no list of. No claim reads them yet. */
const TIME_GROUPS = [
  { code:'Daily',   name:'Daily Rate',   unit:'Day'   },
  { code:'Monthly', name:'Monthly Rate', unit:'Month' }
];
const RATE_GROUP_NAME = Object.fromEntries(RATE_GROUPS.concat(TIME_GROUPS).map(g => [g.code, g.name]));
const isTimeGroup = (code) => TIME_GROUPS.some(g => g.code === code);

/* NURSERY OPERATION'S OWN JOB LIST, which is what a piece rate is picked
   from (the office: "the job title is from the Operation one. Cannot amend
   but select manually, so both side able to link"). The label is written as
   the rate's job_desc and the category as its Used For, so the matching the
   claims already do (maintRateCode, transplantRate, pnJobRate, the added
   jobs' own key) finds it by construction. */
function operationJobs() {
  const out = [];
  MAINT_TYPES.forEach(t => out.push({ v: 'maintenance|' + t.code, label: t.label, category: 'maintenance', group: 'Work Maintenance' }));
  TRANSPLANT_JOBS.forEach(j => out.push({ v: 'transplanting|' + j.key, label: j.label, category: 'transplanting', group: 'Transplanting' }));
  PN_JOBS.forEach(j => out.push({ v: j.category + '|' + j.job, label: j.label, category: j.category, group: 'Pre Nursery' }));
  (maintCustomJobs || []).forEach(j => out.push({ v: j.key + '|' + j.key, label: j.label, category: j.key, group: 'Added on Work Maintenance' }));
  return out;
}
/* Which Operation job a saved row is: its Used For first, then its words,
   by the rule each claim reads it with. */
function operationJobOf(r) {
  if (!r) return null;
  const jobs = operationJobs(), cat = r.category || '';
  if (cat === 'maintenance') { const c = maintRateCode(r.job_desc); return jobs.find(j => j.v === 'maintenance|' + c) || null; }
  if (cat === 'transplanting') {
    const d = _tpNorm(r.job_desc);
    const hit = TRANSPLANT_JOBS.find(j => [j.jenis, j.label].concat(j.aka || []).map(_tpNorm).includes(d))
      || TRANSPLANT_JOBS.find(j => (j.mark || []).some(m => d.includes(m)));
    return hit ? jobs.find(j => j.v === 'transplanting|' + hit.key) : null;
  }
  return jobs.find(j => j.category === cat) || null;
}
let _rateTab = 'piece';
function switchRateTab(t) {
  _rateTab = t;
  document.querySelectorAll('.rate-tab').forEach(b => b.classList.toggle('active', b.dataset.rtab === t));
  renderRates();
}
/* False until the group_code column exists — see loadRates. */
let _rateGroupCol = true;

/* JOBS ADDED ON WORK MAINTENANCE WAIT HERE FOR A PRICE. The office adds a
   job on Work Maintenance → Settings → Where Each Job Is Done, and says
   "价钱在这里订 … 这边要detect到 然后add job那边要有一个pending". So the
   jobs are read from the same nops_maint_config row that card writes
   (`custom_jobs`), and one with no rate filed under its key is listed as
   PENDING above the groups, with Set price opening the ordinary Add Job
   form already filled in. The rate is an ordinary row of this table whose
   Used For IS the job key, so nothing new is stored and nothing to run. */
let maintCustomJobs = [];     // [{ key, label, sidebar, under, qtyFrom, scope }]
async function loadMaintCustomJobs() {
  maintCustomJobs = [];
  const { data, error } = await _supabase.from('nops_maint_config').select('key, txt_value')
    .then(r => r, e => ({ error: e }));
  if (error || !data) return;
  const cj = data.find(r => r && r.key === 'custom_jobs');
  let list = [];
  try { list = JSON.parse(String((cj && cj.txt_value) || '[]')); } catch (_) { list = []; }
  if (!Array.isArray(list)) list = [];
  const scope = {};
  data.forEach(r => { const k = String((r && r.key) || ''); if (k.indexOf('job_scope:') === 0) scope[k.slice(10)] = String(r.txt_value || ''); });
  maintCustomJobs = list.filter(j => j && /^cj_[a-z0-9]+$/.test(String(j.key || '')) && String(j.label || '').trim())
    .map(j => Object.assign({}, j, { scope: scope[j.key] || 'main' }));
  /* Used For names the job, and the form offers it. */
  maintCustomJobs.forEach(j => { CAT_LABEL[j.key] = j.label; });
  const sel = $('rf-cat');
  if (sel) {
    [...sel.querySelectorAll('option[data-cj]')].forEach(o => o.remove());
    maintCustomJobs.forEach(j => {
      const o = document.createElement('option');
      o.value = j.key; o.textContent = j.label; o.dataset.cj = '1';
      sel.appendChild(o);
    });
  }
}
function pendingMaintJobs() {
  return maintCustomJobs.filter(j => !rates.some(r => r.category === j.key));
}
/* The Work Maintenance sheet a job sits under, in that page's own words. */
const MAINT_SHEET_LABEL = { pd: 'P & D — Spraying', manuring: 'Manuring', weeding: 'Weeding',
  interrow: 'Interrow Spray', loading_seedlings: 'Loading Seedlings', transplanting: 'Transplanting',
  cull_incentive: 'Culling Monitoring', seed_planting: 'Seed Planting & Hyplug' };
function _pendingHtml() {
  const list = pendingMaintJobs();
  if (!list.length) return '';
  const where = { pre: 'Pre Nursery', main: 'Main Nursery', both: 'Pre & Main Nursery' };
  const can = may('rates', 'manage');
  return `<div class="wsec wsec-pending" id="rate-pending">
      <div class="wsec-head">
        <span class="wsec-name">Pending — no price yet</span>
        <span class="wsec-count">${list.length} job${list.length === 1 ? '' : 's'}</span>
      </div>
      <div class="wsec-body"><div class="tbl-wrap"><table>
        <thead><tr><th style="width:44px;">No.</th><th class="l">Job</th><th style="width:220px;">Where</th>
          <th style="width:200px;">Side bar</th><th style="width:150px;"></th></tr></thead>
        <tbody>${list.map((j, i) => `<tr data-pending="${esc(j.key)}">
          <td style="color:var(--text-faint);">${i + 1}</td>
          <td class="l" style="font-weight:700;color:var(--text-head);">${esc(j.label)}</td>
          <td>${esc(where[j.scope] || where.main)}</td>
          <td>${j.sidebar === false && j.under ? 'Under ' + esc(MAINT_SHEET_LABEL[j.under] || j.under) : 'Its own entry'}</td>
          <td class="r">${can ? `<button class="btn btn-sm btn-primary" onclick="openRateForJob('${esc(j.key)}')">Set price</button>` : ''}</td>
        </tr>`).join('')}</tbody></table></div></div>
    </div>`;
}
function openRateForJob(key) {
  const j = maintCustomJobs.find(x => x.key === key);
  if (!j) return;
  openRate(null, j.scope === 'pre' ? 'PN' : 'MN');
  if (!$('rate-modal').classList.contains('open')) return;
  $('rf-job').value = j.label;
  $('rf-cat').value = j.key;
  $('rf-rate').focus();
}

/* THE UNIT IS SHOWN WITH ITS FIRST LETTER UP, and what is STORED is left
   exactly as it was keyed — *"seedling plot plot 第一个字母大写"*. The column
   carried `Polybag`, `Seedling`, `seedling` and `plot` one under the other,
   which reads as four different kinds of thing rather than one column. It is
   the SHOWING and nothing else: the claim prints the office's own spelling
   (`pnJobRate` hands back the stored unit), and rewriting the rows would be
   this file deciding how somebody else spelled their own job. A row keyed
   lowercase next month reads right without anybody tidying it. */
function unitTxt(u) {
  const s = String(u == null ? '' : u).trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '—';
}

/* ════ CULLING MONITORING ON PIECE RATE ════
   The two Culling Monitoring prices are the 11th and 12th rows of the MN
   list, and they are edited HERE. The price is still dated: a save writes
   nops_cull_monitoring_rate for the month on screen, so a month already
   paid keeps the figure it had. Work Maintenance shows the price and no
   longer edits it. The people and the target stay where they were. */
let _cullRateEdit = null;   // { kind, value } while a price is being keyed

function _cullRateRows(n) {
  const CI = window.MJMCullIncentive;
  const M = monthValue();
  const can = may('rates', 'manage');
  const kinds = [
    { kind: 'admin', job: 'Culling Incentive - Admin', dflt: 20, note: 'Every nursery' },
    { kind: 'fc',    job: 'Culling Incentive - FC',    dflt: 50, note: 'Own nursery only' }
  ];
  return kinds.map((k, i) => {
    const live = CI && CI.rateOn ? CI.rateOn(k.kind, M) : null;
    const rm = live == null ? k.dflt : live;
    const editing = !!(_cullRateEdit && _cullRateEdit.kind === k.kind);
    const money = editing
      ? `<input type="number" min="0" step="0.01" value="${esc(String(_cullRateEdit.value))}"
                style="width:110px;text-align:right;" oninput="cullRateInput(this.value)">`
      : rateTxt(rm);
    const act = editing
      ? `<button class="btn btn-sm btn-primary" onclick="cullRateSave()">Save</button>
         <button class="btn btn-sm" onclick="cullRateCancel()">Cancel</button>`
      : (can ? `<button class="btn btn-sm" onclick="cullRateEditStart('${k.kind}')">Edit</button>` : '')
        + (!editing && may('rates', 'remove') ? ` <button class="btn btn-sm btn-danger" onclick="cullRateRemove('${k.kind}')">Remove</button>` : '');
    return `<tr data-cull="${k.kind}">
        <td style="color:var(--text-faint);width:44px;">${n + i + 1}</td>
        <td class="l" style="font-weight:700;color:var(--text-head);">${esc(k.job)}</td>
        <td>${esc(unitTxt('plot'))}</td>
        <td class="money">${money}</td>
        <td>Culling Monitoring</td>
        <td><span class="pill pill-on">Active</span></td>
        <td class="r" style="white-space:nowrap;">${act}</td>
      </tr>`;
  }).join('');
}
function cullRateEditStart(kind) {
  if (!mayDo('rates', 'manage', 'You do not have permission to set piece rates. Ask an admin to grant it in Module Assess Control.')) return;
  const CI = window.MJMCullIncentive;
  const live = CI && CI.rateOn ? CI.rateOn(kind, monthValue()) : null;
  _cullRateEdit = { kind, value: live == null ? (kind === 'admin' ? 20 : 50) : live };
  renderRates();
}
function cullRateInput(v) { if (_cullRateEdit) _cullRateEdit.value = v; }
function cullRateCancel() { _cullRateEdit = null; renderRates(); }
async function cullRateSave() {
  if (!_cullRateEdit) return;
  if (!mayDo('rates', 'manage', 'You do not have permission to set piece rates.')) return;
  const { kind } = _cullRateEdit;
  const v = Number(_cullRateEdit.value);
  if (!(v >= 0)) { alert('A price has to be a number, and not less than nought.'); return; }
  const M = monthValue();
  const who = (typeof userEmail !== 'undefined' && userEmail) || '';
  const T = 'nops_cull_monitoring_rate';
  try {
    const found = await _supabase.from(T).select('id').eq('kind', kind).eq('from_month', M).maybeSingle();
    if (found.error) throw found.error;
    const r = found.data
      ? await _supabase.from(T).update({ rm: v, updated_by: who, updated_at: new Date().toISOString() }).eq('id', found.data.id)
      : await _supabase.from(T).insert({ kind, from_month: M, rm: v, updated_by: who });
    if (r.error) throw r.error;
    if (window.MJMCullIncentive) await MJMCullIncentive.loadRule(_supabase, M);
    _cullRateEdit = null;
    renderRates();
  } catch (e) {
    console.warn('[payroll] Culling Monitoring price not saved:', e);
    alert('The price was NOT saved.\n\n' + ((e && e.message) || e));
  }
}

/* Remove takes out THIS MONTH's price for the kind only. Earlier months keep
   their own rows, and once it is gone the price falls back to the latest
   earlier month, or to the built-in figure if there is none. */
async function cullRateRemove(kind) {
  if (!mayDo('rates', 'remove', 'You do not have permission to remove a piece rate. Ask an admin to grant it in Module Assess Control.')) return;
  const M = monthValue();
  const label = kind === 'admin' ? 'Culling Incentive - Admin' : 'Culling Incentive - FC';
  if (!confirm(`Remove the ${label} price for ${M}?\n\nEarlier months are not changed.`)) return;
  const T = 'nops_cull_monitoring_rate';
  try {
    const found = await _supabase.from(T).select('id').eq('kind', kind).eq('from_month', M).maybeSingle();
    if (found.error) throw found.error;
    if (!found.data) { alert(`There is no price set for ${M}, so there is nothing to remove.`); return; }
    const r = await _supabase.from(T).delete().eq('id', found.data.id);
    if (r.error) throw r.error;
    if (window.MJMCullIncentive) await MJMCullIncentive.loadRule(_supabase, M);
    renderRates();
  } catch (e) {
    console.warn('[payroll] Culling Monitoring price not removed:', e);
    alert('The price was NOT removed.\n\n' + ((e && e.message) || e));
  }
}

function renderRates() {
  document.querySelectorAll('.rate-tab').forEach(b => b.classList.toggle('active', b.dataset.rtab === _rateTab));
  const inc = $('rate-incentive');
  if (inc) inc.classList.toggle('hidden', _rateTab !== 'incentive');
  $('rate-groups').classList.toggle('hidden', _rateTab === 'incentive');
  if (_rateTab === 'incentive') { $('rate-groups').innerHTML = ''; renderIncentiveRates(); return; }
  const time = _rateTab === 'time';
  const known = RATE_GROUPS.concat(TIME_GROUPS).map(g => g.code);
  /* A row under a code no tab knows (the old Machinery group) is shown on the
     Piece Rate tab as "Not grouped yet", so nothing saved is out of sight. */
  const ungrouped = rates.filter(r => !known.includes(r.group_code));
  const blocks = time ? TIME_GROUPS
    : RATE_GROUPS.concat(ungrouped.length ? [{ code:'', name:'Not grouped yet' }] : []);
  const rateHead = time ? 'Rate (RM)' : 'Piece Rate';

  $('rate-groups').innerHTML = (time ? '' : _pendingHtml()) + blocks.map(g => {
    const list = g.code ? rates.filter(r => r.group_code === g.code) : ungrouped;
    const cols = time ? 6 : 7;
    const rows = list.length ? list.map((r, i) => `
      <tr>
        <td style="color:var(--text-faint);width:44px;">${i + 1}</td>
        <td class="l" style="font-weight:700;color:var(--text-head);">${esc(r.job_desc)}</td>
        <td>${esc(unitTxt(r.unit))}</td>
        <td class="money">${rateTxt(r.rate)}</td>
        ${time ? '' : `<td>${esc(CAT_LABEL[r.category || ''] || r.category)}${
          r.category === 'maintenance'
            ? (maintRateIsLinked(r)
                ? `<div style="color:var(--green,#16a34a);font-weight:700;font-size:10.5px;margin-top:2px;">✓ linked — prices the claim</div>`
                : `<div style="color:var(--danger,#c0392b);font-weight:700;font-size:10.5px;margin-top:2px;">⚠ not linked — pick the job again</div>`)
            : ''}</td>`}
        <td><span class="pill ${r.active === false ? 'pill-off' : 'pill-on'}">${r.active === false ? 'Inactive' : 'Active'}</span></td>
        <td class="r" style="white-space:nowrap;">
          <button class="btn btn-sm" onclick="openRate(${r.id})">Edit</button>
          ${may('rates','remove') ? `<button class="btn btn-sm btn-danger" onclick="removeRate(${r.id})">Remove</button>` : ''}
        </td>
      </tr>`).join('')
      : `<tr><td colspan="${cols}" class="empty">No job in this group yet.${
          g.code ? ` <button class="btn btn-sm wsec-add-inline" onclick="openRate(null,'${g.code}')">+ Add to ${esc(g.name)}</button>` : ''}</td></tr>`;
    return `
      <div class="wsec">
        <div class="wsec-head">
          <span class="wsec-name">${esc(g.name)}</span>
          <span class="wsec-count">${list.length} job${list.length === 1 ? '' : 's'}</span>
          ${g.code ? `<button class="btn btn-sm wsec-add" onclick="openRate(null,'${g.code}')">+ Add ${time ? 'Rate' : 'Job'}</button>` : ''}
        </div>
        <div class="wsec-body"><div class="tbl-wrap"><table>
          <thead><tr>
            <th style="width:44px;">No.</th><th class="l">Job Description</th><th style="width:110px;">Unit</th>
            <th style="width:130px;">${rateHead}</th>${time ? '' : '<th style="width:170px;">Used For</th>'}
            <th style="width:100px;">Status</th><th style="width:150px;"></th>
          </tr></thead><tbody>${rows}</tbody>
        </table></div></div>
      </div>`;
  }).join('');
}

let editRateId  = null;
let rateGroup   = 'MN';
/* `group` is the group whose Add Job button was pressed, so the group is
   settled before the form opens — same as a worker's section. */
function openRate(id, group) {
  if (!mayDo('rates', 'manage',
      'You do not have permission to set piece rates. Ask an admin to grant it in Module Assess Control.')) return;
  if (!_tablesOk) { alert('Set the database up first — see the notice at the top.'); return; }
  const r = id ? rates.find(x => x.id === id) : null;
  editRateId = r ? r.id : null;
  rateGroup  = (r && r.group_code) || group || RATE_GROUPS[0].code;
  const time = isTimeGroup(rateGroup);
  const label = RATE_GROUP_NAME[rateGroup] || rateGroup || 'Not grouped yet';
  $('rate-modal-title').textContent = `${r ? 'Edit' : 'Add'} ${time ? 'Rate' : 'Job'} — ${label}`;
  $('rf-group-hint').textContent = _rateGroupCol
    ? `Filed under ${label}.`
    : `Grouping is off until shared/fix_npayroll_rate_groups.sql is run.`;
  $('rf-group-row').classList.add('hidden');
  $('rf-move-btn').classList.toggle('hidden', !r || !_rateGroupCol);
  const groups = time ? TIME_GROUPS : RATE_GROUPS;
  $('rf-group').innerHTML = groups.map(g => `<option value="${g.code}">${esc(g.name)}</option>`).join('');
  $('rf-group').value  = rateGroup;
  /* Piece rate: the job is PICKED. Daily / monthly: typed. */
  $('rf-pick-row').classList.toggle('hidden', time);
  $('rf-job-row').classList.toggle('hidden', !time);
  $('rf-cat-row').classList.add('hidden');   // Used For follows the job picked; a daily or monthly rate has none
  $('rf-rate-label').textContent = time ? 'Rate (RM) *' : 'Piece Rate (RM) *';
  if (!time) {
    const jobs = operationJobs(), cur = operationJobOf(r);
    const groupsOf = [...new Set(jobs.map(j => j.group))];
    $('rf-pick').innerHTML = `<option value="">Pick the job…</option>`
      + (r && !cur ? `<option value="__keep" selected>${esc(r.job_desc)} (as saved — pick the job to link it)</option>` : '')
      + groupsOf.map(gn => `<optgroup label="${esc(gn)}">${jobs.filter(j => j.group === gn)
          .map(j => `<option value="${esc(j.v)}"${cur && cur.v === j.v ? ' selected' : ''}>${esc(j.label)}</option>`).join('')}</optgroup>`).join('');
  }
  $('rf-job').value    = time ? (r?.job_desc || '') : '';
  $('rf-unit').value   = r?.unit || (time ? (TIME_GROUPS.find(g => g.code === rateGroup) || {}).unit : '') || '';
  $('rf-rate').value   = (r && r.rate != null) ? r.rate : '';
  $('rf-cat').value    = r?.category || '';
  $('rf-active').value = (r && r.active === false) ? '0' : '1';
  $('rate-modal').classList.add('open');
  (time ? $('rf-job') : $('rf-pick')).focus();
}
function onRatePick() {
  const j = operationJobs().find(x => x.v === $('rf-pick').value);
  if (j && !$('rf-unit').value) {
    const unit = j.category === 'maintenance' ? 'Bag' : (PN_JOBS.find(p => p.category === j.category) || {}).unit || '';
    $('rf-unit').value = unit ? unit.charAt(0).toUpperCase() + unit.slice(1) : '';
  }
}

function onRateGroupChange() {
  rateGroup = $('rf-group').value;
  const label = RATE_GROUP_NAME[rateGroup] || rateGroup;
  $('rate-modal-title').textContent = `${editRateId ? 'Edit' : 'Add'} Job — ${label}`;
  $('rf-group-hint').textContent = `Filed under ${label}.`;
}
function showRateGroupSelect() {
  $('rf-group-row').classList.remove('hidden');
  $('rf-move-btn').classList.add('hidden');
  $('rf-group').focus();
}

async function saveRate() {
  const time = isTimeGroup(rateGroup);
  let job, category;
  if (time) {
    job = $('rf-job').value.trim();
    if (!job) { alert('Enter the job description.'); return; }
    category = null;
  } else {
    const pick = $('rf-pick').value;
    if (!pick) { alert('Pick the job from the list.'); return; }
    if (pick === '__keep') {
      const r = rates.find(x => x.id === editRateId) || {};
      job = r.job_desc; category = r.category || null;
    } else {
      const j = operationJobs().find(x => x.v === pick);
      if (!j) { alert('Pick the job from the list.'); return; }
      job = j.label; category = j.category;
    }
  }
  const raw = ($('rf-rate').value ?? '').trim();
  if (raw === '') { alert('Enter the rate.'); return; }
  const row = {
    job_desc: job,
    unit:     $('rf-unit').value.trim() || null,
    rate:     Math.max(0, parseFloat(raw) || 0),
    category: category,
    active:   $('rf-active').value === '1',
    updated_at: new Date().toISOString(),
    updated_by: userEmail || null
  };
  // Writing a column the table does not have fails the whole save, so hold
  // the group back until the migration has been run.
  if (_rateGroupCol) row.group_code = rateGroup;
  $('rf-save').disabled = true;
  try {
    let error;
    if (editRateId) ({ error } = await _supabase.from('mjmnpayroll_piece_rates').update(row).eq('id', editRateId));
    else { row.created_by = userEmail || null; ({ error } = await _supabase.from('mjmnpayroll_piece_rates').insert(row)); }
    if (error) throw error;
    closeModal('rate-modal');
    await loadRates();
    renderRates();
  } catch (e) {
    alert('Could not save the job.\n\n' + (e.message || e));
  } finally { $('rf-save').disabled = false; }
}

async function removeRate(id) {
  const r = rates.find(x => x.id === id);
  if (!r) return;
  if (!mayDo('rates', 'remove',
      'You do not have permission to remove a job. Ask an admin to grant it in Module Assess Control.')) return;
  // Entries keep their own copy of the rate, so removing the job here cannot
  // change a month that has already been keyed.
  if (!confirm(`Remove "${r.job_desc}"?\n\nWork already keyed against it keeps its own rate and stays correct.`)) return;
  const { error } = await _supabase.from('mjmnpayroll_piece_rates').delete().eq('id', id);
  if (error) { alert('Could not remove: ' + error.message); return; }
  await loadRates();
  renderRates();
}

/* ════════════ ADJUSTING WHAT A JOB EARNED ════════════
   The claims work the money out — capacity from the field, rate from Piece
   Rate, one times the other — and usually that is the answer. Sometimes it
   is not: a plot half done, a rate that was wrong all month, something
   agreed with a worker on the day. The office has to be able to pay a
   different figure WITHOUT going back and falsifying what was done.

   So an adjustment overrides the money and touches nothing else. The
   capacity, the rate and the figure they come to all stay on the sheet, with
   the new number over them and the reason beside — a month reads back as
   "this is what it came to, this is what we paid, this is why they differ".

   Storage is mjmnpayroll_earn_adjustments; see
   shared/RUN_ME_earn_adjustments.sql in this repository. */
let earnAdj = [];            // this month's overrides, both sheets

/* Its own tick on Module Assess Control, per sheet — 'maint' or 'transpl'. Reading what
   a month pays and changing it are different jobs, so holding the sheet is
   not holding this.

   This one does NOT fail open, and that is a deliberate exception to the rule
   above it. `may()` answers yes for a user nobody has configured, because the
   thing it is asked about existed before per-function access did and taking it
   away on a deploy would be the bug. Typing over what a month pays has never
   existed, so there is no earlier behaviour to fall back to — falling open
   here would hand a power to everybody on the day it shipped. Where nobody has
   been asked, the answer is the module admin, which is where it would sit if
   the tick were never used at all. */
function mayAdjust(page) {
  if (!may(page)) return false;              // sheet closed to them → so is this
  let acts = null;
  try { acts = (MJMAccess.permissions() || {}).npayroll_actions; } catch (_) {}
  const set = acts && acts[page];
  return set ? !!set.adjust : !!isAdmin;
}

const _adjKey = (sheet, section, name, code) =>
  [sheet, section || '', name, code].join('\u0001');

async function fetchEarnAdj(ym) {
  const res = await _supabase.from('mjmnpayroll_earn_adjustments')
    .select('*').eq('month', ym)
    .then(r => r, () => ({ data: [] }));
  // A database without the table is not an error: the payroll ran before
  // this existed and must go on running.
  return (res && !res.error && res.data) ? res.data : [];
}
async function loadEarnAdj() { earnAdj = await fetchEarnAdj(monthValue()); }

function adjOf(sheet, section, name, code) {
  return earnAdj.find(a => _adjKey(a.sheet, a.section, a.worker_name, a.work_code)
                        === _adjKey(sheet, section, name, code)) || null;
}

/* One Earned cell, with whatever has been decided about it.
   `worked` is what the sheet worked out. Where an adjustment exists it is
   the figure shown, the worked-out one is kept underneath, and the reason is
   on hover — nothing is hidden by paying something else. */
function earnedCell(sheet, page, section, name, code, jobLabel, worked) {
  const a = adjOf(sheet, section, name, code);
  const shown = a ? Number(a.amount || 0) : worked;
  /* A closed month offers no pencil. The click refuses anyway, but a cell
     that invites an edit it will not take is worse than one that does not
     invite it. */
  const canEdit = mayAdjust(page) && !sheetLocked(page);
  /* What the sheet worked out, where it is not what is being paid. It used to
     be a red line under the figure, and on a sheet where every row carries a
     cent of calibration that is eight red lines saying the same thing — the
     line under the WORKER's name already says how much, which is the question
     somebody asks. So it moved to the tooltip: still there, no longer in the
     way of reading the column. */
  const tip = a
    ? `Sheet worked out ${money(worked)} — ${a.reason || 'adjusted'}`
      + (a.adjusted_by ? ' (' + a.adjusted_by + ')' : '')
    : 'Adjust what this job earned';
  const open  = canEdit
    ? ` onclick="openAdjust('${sheet}','${page}','${_esc1(section)}','${_esc1(name)}','${_esc1(code)}','${_esc1(jobLabel)}',${worked})"`
      + ` style="cursor:pointer;" title="${esc(tip)}"`
    : (a ? ` title="${esc(tip)}"` : '');
  if (!a && !worked) return `<td${open}>—</td>`;
  /* THE PENNY STEPPER.
     A capacity divided among seven people does not land on a whole cent, so
     a cell comes out a cent or two from the field's own total. Nudging it
     meant opening a form, typing a figure and writing a reason for ONE CENT,
     which is why the cent never got nudged and the two totals never agreed.
     So the cell carries minus and plus, and each press is RM 0.01.

     The AMOUNT is still the way to the full form: an adjustment that is a
     real decision still wants its own figure and its own reason. That has
     not moved; it has only stopped being the only way in. Which is why the
     buttons stop the click rather than letting it reach the cell. */
  /* No stepper here. The cents are nudged on the CAPACITY, where a share of
     a plot divided among eight people actually lands on a hundredth — the
     money then follows the capacity it is worked out from. A second stepper
     on the money would be two ways to move the same figure, disagreeing. */
  return `<td class="money"${open}>${money(shown)}`
       + (canEdit && !a ? '<span class="pen" aria-hidden="true">\u270e</span>' : '')
       + '</td>';
}

function calStepHtml(sheet, page, section, name, code, worked) {
  const go = (dir) => `calibrateStep('${sheet}','${page}','${_esc1(section)}','${_esc1(name)}',`
                    + `'${_esc1(code)}',${Number(worked || 0)},${dir})`;
  return '<span class="cal-step">'
    + `<button type="button" class="cal-btn" title="Take RM 0.01 off"`
    + ` onclick="event.stopPropagation();${go(-1)}">\u2212</button>`
    + `<button type="button" class="cal-btn" title="Add RM 0.01"`
    + ` onclick="event.stopPropagation();${go(1)}">+</button>`
    + '</span>';
}

/* ════════════ CALIBRATING BY THE CENT ════════════
   One press is one cent on one job. Applied HERE first and written to the
   database a moment later, because the office presses it four or five times
   in a row to close a gap, and a round trip per press is a sheet that limps.

   What gets written is an ordinary earn adjustment — the same row in the same
   table as the form writes — so a calibrated cent reads back exactly like any
   other adjustment and the monthly claim picks it up without having to know
   the difference. Its reason says what it is, because the reason is required
   and that IS the reason.

   Stepping back onto the figure the sheet worked out REMOVES the override
   rather than storing an adjustment to the same number. */
const _round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const _calTimers = {};

function calibrateStep(sheet, page, section, name, code, worked, dir) {
  /* The same two questions the cell asked before it drew the buttons, asked
     again at the press — the two must not be able to disagree. */
  if (!mayAdjust(page)) {
    alert('You do not have permission to change what a job earned.\n\n'
        + 'Ask an admin to grant Adjust Pay in Module Assess Control.');
    return;
  }
  if (!lockAllowsAt(page, section)) return;

  const a = adjOf(sheet, section, name, code);
  const back = _round2(worked);
  const from = a ? Number(a.amount || 0) : back;
  const next = _round2(from + dir * 0.01);
  // Nothing is paid below nothing: a stepper that walks past zero into a
  // negative wage is a keystroke nobody meant.
  if (next < 0) return;

  const key = _adjKey(sheet, section, name, code);
  earnAdj = earnAdj.filter(x =>
    _adjKey(x.sheet, x.section, x.worker_name, x.work_code) !== key);
  if (next !== back) {
    earnAdj.push({
      month: monthValue(), sheet, section: section || '', worker_name: name, work_code: code,
      amount: next, reason: calReason(back, code),
      adjusted_by: userEmail || null, adjusted_at: new Date().toISOString()
    });
  }
  redrawClaim(page);

  /* Written once the pressing stops. Five presses are one row either way —
     it is keyed on (month, sheet, section, worker, job), so every press would
     upsert the same one. */
  clearTimeout(_calTimers[key]);
  _calTimers[key] = setTimeout(function () {
    _calSave(sheet, page, section, name, code, next, back);
  }, 500);
}

const calReason = (worked, code) => isCapCode(code)
  ? `Calibrated (the field divided out ${capFmt(worked)})`
  : `Calibrated to the cent (sheet worked out ${money(worked)})`;

async function _calSave(sheet, page, section, name, code, amount, worked) {
  try {
    let error;
    if (amount === worked) {
      ({ error } = await _supabase.from('mjmnpayroll_earn_adjustments').delete()
        .eq('month', monthValue()).eq('sheet', sheet).eq('section', section || '')
        .eq('worker_name', name).eq('work_code', code));
    } else {
      ({ error } = await _supabase.from('mjmnpayroll_earn_adjustments').upsert({
        month: monthValue(), sheet, section: section || '', worker_name: name, work_code: code,
        amount, reason: calReason(worked, code),
        adjusted_by: userEmail || null, adjusted_at: new Date().toISOString()
      }, { onConflict: 'month,sheet,section,worker_name,work_code' }));
    }
    if (error) throw error;
  } catch (e) {
    /* The screen is showing a figure the database does not hold. Put it back
       to what IS held rather than leaving one nobody will be paid. */
    alert('That calibration did not save, so it has been put back.\n\n' + (e.message || e));
    await loadEarnAdj();
    redrawClaim(page);
  }
}

/* Redraw one claim without losing where it was scrolled to. These tables are
   wider than the screen and the cent being nudged is usually off to the
   right — a redraw that jumps back to the left takes the cell with it. */
function redrawClaim(page) {
  const wrap = document.querySelector(`#sub-${page} .tbl-wrap`);
  const x = wrap ? wrap.scrollLeft : 0;
  /* Loading Seedlings calibrates the SAME 'maint' sheet (it is one of
     MAINT_TYPES' five jobs, see loadingJob()) through its own screen, so a
     cent stepped there has to redraw both — whichever is on screen, and
     the other the next time it is opened. */
  if (page === 'maint') { renderMaint(); renderLoading(); } else renderTransplantClaim();
  const after = document.querySelector(`#sub-${page} .tbl-wrap`);
  if (after) after.scrollLeft = x;
}

/* ── A WORKER'S CAPACITY, CALIBRATED ───────────────────────────────────
   A plot's capacity divided among eight workers lands on 696.63 each and
   adds back to 5,573.04 where the field reported 5,573. The hundredths are
   arithmetic, not work, and the claim form carries a total somebody is asked
   to agree with — so a worker's share can be nudged by a hundredth until the
   column agrees with the field.

   ON THE CAPACITY AND NOWHERE ELSE. The money is capacity times rate, so it
   follows: nudge the share, the ringgit beside it and the column total and
   the grand total all move with it, and the sheet goes on multiplying out.
   A second stepper on the money would be two ways to move one figure, able
   to disagree.

   Stored in the same table as the money overrides the adjustment form
   writes, under a job code that cannot be a real one (`cap:` and the job).
   The row is keyed on (month, sheet, section, worker, job), the lookup is
   exact, and nothing walks that array without a key — so there is nothing
   new to run. */
const capCode   = (code) => 'cap:' + code;
const isCapCode = (code) => String(code == null ? '' : code).slice(0, 4) === 'cap:';

/* The capacity to use: the calibrated one where there is one. */
function capPaid(sheet, section, name, code, worked) {
  const a = adjOf(sheet, section, name, capCode(code));
  return a ? Number(a.amount || 0) : Number(worked || 0);
}
/* …and by how much, for the line under the name. */
function capDelta(sheet, section, name, code, worked) {
  const a = adjOf(sheet, section, name, capCode(code));
  return a ? _round2(Number(a.amount || 0) - Number(worked || 0)) : 0;
}
/* What a worker's hundredths come to across this sheet. */
function capCalibrationOf(sheet, section, name, codes, workedOf) {
  return _round2(codes.reduce((t, c) => t + capDelta(sheet, section, name, c, workedOf(c)), 0));
}

/* One capacity cell, with its stepper. `worked` is the share the field
   divided out; `shown` is what is being paid on. */
function capCell(sheet, page, section, name, code, worked) {
  const shown = capPaid(sheet, section, name, code, worked);
  const canEdit = mayAdjust(page) && !sheetLocked(page) && !!worked;
  const d = capDelta(sheet, section, name, code, worked);
  const tip = d ? `The field divided out ${capFmt(worked)}` : '';
  /* The stepper goes UNDER the figure, not beside it. Beside it, the number
     moved left as the buttons appeared on hover and the column stopped
     lining up down the sheet; under it, the figure holds its place and the
     buttons are a bigger target for a thumb. */
  return `<td${tip ? ` title="${esc(tip)}"` : ''}>${capFmt(shown)}`
       + (canEdit ? calStepHtml(sheet, page, section, name, capCode(code), worked) : '')
       + '</td>';
}

/* ── LOADING SEEDLINGS: CALIBRATED BY NURSERY COLUMN ─────────────────
   The office: *"I want to do the calibrate at BNN / UNN1 / UNN2 capacity
   column"*, not at the Total. Two rows move together on each press:
   - cap:<job> is the worker total, the SAME row the Work Maintenance
     stepper writes, so the money and that claim follow;
   - capcol:<job>:<nursery> is which column the hundredth sits in, so it
     shows under the column pressed rather than the worker own nursery.
   Both live in mjmnpayroll_earn_adjustments and nothing walks that table
   without a key, so nothing new to run. A total calibration made before
   this has no column and still lands in the worker own nursery. */
const capColCode = (code, o) => 'capcol:' + code + ':' + o;
function capColDelta(section, name, code, o) {
  const a = adjOf('maint', section, name, capColCode(code, o));
  return a ? Number(a.amount || 0) : 0;
}
function loadColCapCell(r, code, o) {
  const v = r.caps[o];
  const canEdit = mayAdjust('maint') && withMaintScope(r.g, () => !sheetLocked('maint')) && !!r.capWorked;
  const d = capColDelta(r.g, r.w, code, o);
  const tip = d ? `Calibrated ${d > 0 ? '+' : ''}${d.toFixed(2)} in this column` : '';
  const go = (dir) => `loadColStep('${_esc1(r.g)}','${_esc1(r.w)}','${_esc1(code)}','${_esc1(o)}',${Number(r.capWorked || 0)},${dir})`;
  return `<td${tip ? ` title="${esc(tip)}"` : ''}>${v ? capFmt(v) : '—'}`
    + (canEdit ? '<span class="cal-step">'
      + `<button type="button" class="cal-btn" title="Take 0.01 off" onclick="event.stopPropagation();${go(-1)}">\u2212</button>`
      + `<button type="button" class="cal-btn" title="Add 0.01" onclick="event.stopPropagation();${go(1)}">+</button>`
      + '</span>' : '')
    + '</td>';
}
function loadColStep(section, name, code, o, worked, dir) {
  if (!mayAdjust('maint')) {
    alert('You do not have permission to change what a job earned.\n\n'
        + 'Ask an admin to grant Adjust Pay in Module Assess Control.');
    return;
  }
  if (!lockAllowsAt('maint', section)) return;
  const tCode = capCode(code), cCode = capColCode(code, o);
  const t = adjOf('maint', section, name, tCode);
  const back = _round2(worked);
  const tNext = _round2((t ? Number(t.amount || 0) : back) + dir * 0.01);
  const c = adjOf('maint', section, name, cCode);
  const cNext = _round2((c ? Number(c.amount || 0) : 0) + dir * 0.01);
  if (tNext < 0) return;
  const row = (loadingClaimData(monthValue()).rows || []).find(x => x.g === section && x.w === name);
  if (row && _round2((row.caps[o] || 0) + dir * 0.01) < 0) return;
  const put = (wc, amount, keep, reason) => {
    const key = _adjKey('maint', section, name, wc);
    earnAdj = earnAdj.filter(x => _adjKey(x.sheet, x.section, x.worker_name, x.work_code) !== key);
    if (!keep) earnAdj.push({ month: monthValue(), sheet: 'maint', section: section || '', worker_name: name,
      work_code: wc, amount, reason, adjusted_by: userEmail || null, adjusted_at: new Date().toISOString() });
  };
  put(tCode, tNext, tNext === back, calReason(back, tCode));
  put(cCode, cNext, cNext === 0, `Calibrated in the ${CLAIM_PILL_LABEL[o] || o} column`);
  redrawClaim('maint');
  const key = _adjKey('maint', section, name, cCode);
  clearTimeout(_calTimers[key]);
  _calTimers[key] = setTimeout(async function () {
    try {
      await _calSave('maint', 'maint', section, name, tCode, tNext, back);
      let error;
      if (cNext === 0) {
        ({ error } = await _supabase.from('mjmnpayroll_earn_adjustments').delete()
          .eq('month', monthValue()).eq('sheet', 'maint').eq('section', section || '')
          .eq('worker_name', name).eq('work_code', cCode));
      } else {
        ({ error } = await _supabase.from('mjmnpayroll_earn_adjustments').upsert({
          month: monthValue(), sheet: 'maint', section: section || '', worker_name: name, work_code: cCode,
          amount: cNext, reason: `Calibrated in the ${CLAIM_PILL_LABEL[o] || o} column`,
          adjusted_by: userEmail || null, adjusted_at: new Date().toISOString()
        }, { onConflict: 'month,sheet,section,worker_name,work_code' }));
      }
      if (error) throw error;
    } catch (e) {
      alert('That calibration did not save, so it has been put back.\n\n' + (e.message || e));
      await loadEarnAdj();
      redrawClaim('maint');
    }
  }, 500);
}

/* What this worker's cents come to on this sheet: everything paid, less
   everything the sheet worked out. */
function calibrationOf(sheet, section, name, codes, workedOf) {
  return _round2(codes.reduce((s, c) => {
    const a = adjOf(sheet, section, name, c);
    return s + (a ? Number(a.amount || 0) - Number(workedOf(c) || 0) : 0);
  }, 0));
}

/* …and that figure as the line under the worker's name, which is where
   somebody checking a payslip looks for "why is this not what I worked out".
   Nothing where nothing has been changed: a column of "calibrate RM0.00" is
   a column of noise. */
function calibrationLine(d, kind) {
  if (!d) return '';
  const colour = d > 0 ? '#0d7a47' : 'var(--danger,#c0392b)';
  const sign = d > 0 ? '' : '-';
  const txt = kind === 'cap' ? sign + Math.abs(d).toFixed(2)
                             : sign + 'RM' + moneyFig(Math.abs(d));
  const tip = kind === 'cap'
    ? "The hundredths added to or taken off this worker's capacity on this sheet"
    : "The cents added to or taken off this worker's jobs on this sheet";
  return `<div class="cal-line" style="color:${colour};" title="${esc(tip)}"
            >calibrate ${txt}</div>`;
}
/* A value going into a JS string inside an HTML attribute crosses TWO
   quotings, and needs both. The four transplanting jobs are literally named
   `15" X 18"` — one round of escaping puts a bare double quote inside
   onclick="…", which ends the attribute and hands the rest of the call to the
   HTML parser. Backslash-escape for the string, then HTML-escape for the
   attribute; the browser undoes them in that same order. */
const _esc1 = v => esc(String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/'/g, "\\'"));

/* What a worker earned on one sheet, after any adjustment — the figure the
   monthly claim has to use, or the claim would pay the sheet's arithmetic
   and the office would pay something else. */
function earnedAfterAdj(sheet, section, name, codes, workedOf) {
  return codes.reduce((s, c) => {
    const a = adjOf(sheet, section, name, c);
    return s + (a ? Number(a.amount || 0) : workedOf(c));
  }, 0);
}

let _adj = null;     // the cell the modal is open on
function openAdjust(sheet, page, section, name, code, jobLabel, worked) {
  /* The same question the cell asked before it drew itself, asked again at
     the click — the two must not be able to disagree. */
  if (!mayAdjust(page)) {
    alert('You do not have permission to change what a job earned.\n\n'
        + 'Ask an admin to grant Adjust Pay in Module Assess Control.');
    return;
  }
  /* An adjustment is money on a sheet, so a closed month refuses it the same
     way it refuses a keyed entry. */
  if (!lockAllowsAt(page, section)) return;
  const a = adjOf(sheet, section, name, code);
  _adj = { sheet, page, section, name, code, worked: Number(worked || 0) };
  $('adj-title').textContent  = a ? 'Change this adjustment' : 'Adjust Earned';
  $('adj-who').value    = name;
  $('adj-job').value    = jobLabel;
  $('adj-was').value    = money(worked);
  $('adj-amount').value = a ? a.amount : '';
  $('adj-reason').value = a ? (a.reason || '') : '';
  $('adj-meta').textContent = a && a.adjusted_by
    ? `Last changed by ${a.adjusted_by}${a.adjusted_at ? ' on ' + String(a.adjusted_at).slice(0, 10) : ''}`
    : '';
  $('adj-clear').style.display = a ? '' : 'none';
  $('adjust-modal').classList.add('open');
}

async function saveAdjust() {
  if (!_adj) return;
  // Again at the save: a month can close while the form is open.
  if (!lockAllowsAt(_adj.page, _adj.section)) return;
  const amt = parseFloat($('adj-amount').value);
  if (!isFinite(amt) || amt < 0) { alert('Enter what this job should pay, in RM.'); return; }
  const reason = $('adj-reason').value.trim();
  // Required, not merely asked for: an adjustment nobody explained is one
  // nobody can defend three months later.
  if (!reason) { alert('Say why. The reason is kept with the figure.'); return; }
  $('adj-save').disabled = true;
  try {
    const { error } = await _supabase.from('mjmnpayroll_earn_adjustments').upsert({
      month: monthValue(), sheet: _adj.sheet, section: _adj.section || '',
      worker_name: _adj.name, work_code: _adj.code,
      amount: Math.round(amt * 100) / 100, reason,
      adjusted_by: userEmail || null, adjusted_at: new Date().toISOString()
    }, { onConflict: 'month,sheet,section,worker_name,work_code' });
    if (error) throw error;
    closeModal('adjust-modal');
    await loadEarnAdj();
    refreshPayrollTab();
  } catch (e) {
    alert('Could not save the adjustment.\n\n' + (e.message || e));
  } finally { $('adj-save').disabled = false; }
}

async function clearAdjust() {
  if (!_adj) return;
  if (!lockAllowsAt(_adj.page, _adj.section)) return;
  if (!confirm('Put this back to what the sheet worked out?')) return;
  const { error } = await _supabase.from('mjmnpayroll_earn_adjustments')
    .delete()
    .eq('month', monthValue()).eq('sheet', _adj.sheet).eq('section', _adj.section || '')
    .eq('worker_name', _adj.name).eq('work_code', _adj.code);
  if (error) { alert('Could not put it back: ' + error.message); return; }
  closeModal('adjust-modal');
  await loadEarnAdj();
  refreshPayrollTab();
}

/* Capacity, to two places where it has them.
   A plot's quantity divided among the people who worked it rarely comes out
   whole — 2,200 across three is 733.33 — and rounding each share to a whole
   number made three of them add up to 2,199 against a plot of 2,200.
   `cap2` is what is BOTH shown and priced, so the row on screen multiplies
   out to the money beside it and this page agrees with the Work Maintenance
   Worker Record it reads. Same rule in
   nursery_ops/plot_maintenance_script.js — change one, change the other. */
const cap2   = v => Math.round(Number(v || 0) * 100) / 100;
const capFmt = v => {
  const n = cap2(v);
  if (!n) return '—';
  /* The locale is NAMED, the way moneyFig above names it. A bare
     toLocaleString reads the DEVICE's, and a claim opened on a phone set
     to a comma-decimal language printed a capacity nobody could reconcile
     against the sheet it came off. */
  return Number.isInteger(n)
    ? n.toLocaleString('en-MY')
    : n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

/* ════════════ TRANSPLANTING, AS THE FIELD RECORDED IT ════════════
   The FC Portal's Transplanting Job button writes one row per plot per job
   per month — who did the blanket spray, the lining, the polybag filling and
   the transplanting itself — with the quantity taken from the Transplanting
   Report rather than typed. Those rows are priced here, so the office does
   not key a second time what the field has already said.

   They are shown READ-ONLY beside the keyed entries and counted in the same
   total. Editing one would mean the payroll and the field record disagreeing
   about the same morning with nothing on either screen to say which is
   right; the fix for a wrong record is to correct it in the FC Portal, where
   it was made. Anything the field cannot express is still keyed with + Add
   Entry, exactly as before.

   The four jobs, and the office's own wording for each. Mirrors
   TRANSPLANT_JOBS in FC-Portal/src/modules/maintenance/transplantData.js —
   change one, change the other. `jenis` is what a Piece Rate row is matched
   on, which is why it is stored on the record rather than derived here. */
/* `mark` is the WORD that tells this job apart from the other three, in both
   languages, and it is how a Piece Rate is found when its description is not
   one of the spellings above.

   Exact wording has now drifted three times. The office types the job into
   Piece Rate in its own words — "Blanket Spraying", "Lining and Arranging
   Polybag" — and every one of those is one letter or one "and" away from a
   name listed here, so an exact match found nothing and four columns of real
   work priced at zero with the capacity sitting right there beside them.

   The marks are chosen so that no rate for one job can contain another's:
   "polybag" appears in three of these four descriptions and is not a mark;
   "lining", "filling", "blanket" and "transplant" appear in exactly one each.
   A mark that ever matches two rate rows prices NEITHER — see transplantRate. */
const TRANSPLANT_JOBS = [
  { key:'blanket_spray', jenis:'Menyembur rumput secara rata',
    label:'Blanket Spray',                        aka:['Blanket Spray'],
    mark:['blanket', 'menyembur'] },
  { key:'lining',        jenis:'Menyusun dan mengatur polibeg 15" X 18"',
    label:'Lining & Arranging Polybag 15" x 18"', aka:['Menyusun polibeg'],
    mark:['lining', 'arranging', 'menyusun', 'mengatur'] },
  { key:'polybag_fill',  jenis:'Mengisi polibeg 15" X 18"', split:true,
    label:'Polybag Filling 15" x 18"',            aka:['Mengisi polibeg'],
    mark:['filling', 'mengisi'] },
  { key:'transplanting', jenis:'Memindah anak sawit ke polibeg besar',
    label:'Transplanting (Hy Plug to big polybag)', aka:['Menanam anak benih'],
    mark:['transplant', 'hyplug', 'memindah', 'menanam'] }
];
const TRANSPLANT_JOB = Object.fromEntries(TRANSPLANT_JOBS.map(j => [j.key, j]));

let transplantRowsAll = [];    // every row of the month, as the database holds them
let transplantField = [];      // the rows the OFFICE HAS AGREED, which is what is paid
let transplantHeld  = [];      // recorded, not agreed yet, so on no claim and said out loud
let transplantNotDone = [];    // answered "nobody did this job", so on no claim ever
let transplantGateOff = false; // this database has not got the Checked columns

const TP_FIELD_COLS = 'work_date, nursery_name, plot_name, batch_name, work_type, '
  + 'jenis, schedule_month, source_qty, workers, total_qty';

/* A JOB THAT WAS NOT DONE IS A RECORD, AND IT IS NOT HELD WORK.
   A blanket spray is not always needed, so a conductor can answer the job
   with "nobody did this" -- an ordinary row of the table with an EMPTY crew
   and not_done set. See shared/RUN_ME_transplant_not_done.sql for why that
   is a column and not a word in the remark.

   It is kept out of BOTH lists rather than counted as held: held means the
   office has still to agree a figure, and there is no figure here to agree.
   Left in `transplantHeld` the claim would read "RM 0.00 is NOT on this
   claim, 1 row has not been Checked" and send somebody to tick a row that
   can never pay anybody. It is surfaced on the by-plot table instead, which
   is where the work is listed rather than the money.

   A database without the column answers undefined for every row, so nothing
   is not-done and every reader behaves exactly as it did before. */
const _tpNotDone = (rec) => !!(rec && rec.not_done);

/* ONLY A CHECKED ROW REACHES THE CLAIM — the same rule, and the same words,
   as maintTotals further down this file.

   It used to be paid straight off the conductor's record, on the argument
   that keying it IS the signature and there is no second person to wait for.
   What that left out is that the OFFICE has to agree a figure before it
   prices it: a quantity the report is still moving, a crew somebody is about
   to correct, a plot keyed against the wrong month. There was no way to hold
   one, so the first anybody saw of a figure was the money. The office now
   reads these rows on Worker Record -> Transplanting and ticks Checked, and
   that tick is the one thing that sends a row here.

   Held work is COUNTED AND NAMED, never silently missing — a claim short of
   work reads exactly like a quiet month, which is the thing this file is most
   careful about.

   IT FAILS OPEN. A database that has not had RUN_ME_transplant_checked.sql
   run refuses the whole select over a column it has not got, which would
   empty the sheet; so the read falls back to the columns that have always
   been there, every row is paid the way it was before this tick existed, and
   the claim says so in red. A gate that cannot be read must not take a
   month's work off a claim — same reason access fails open. */
async function loadTransplantField() {
  transplantField = []; transplantHeld = []; transplantNotDone = [];
  transplantGateOff = false;
  const got = await fetchTransplantRows(monthValue());
  transplantGateOff = got.gateOff;
  transplantRowsAll = got.rows;
  transplantLoadedFor = monthValue();
  splitTransplantField();
  try { await loadCustomJobRowsForPayroll(); } catch (e) { console.warn('[payroll] added jobs:', e); }
}
/* The read, for any month, touching no global — loadTransplantField is the
   open month's, monthTotals() the dashboard trend's. */
async function fetchTransplantRows(ym) {
  let gateOff = false;
  const ask = (cols) => _supabase.from('nops_transplant_field_records')
    .select(cols)
    .eq('schedule_month', monthLabel(ym))
    .then(r => r, (e) => ({ error: e || { message: 'unreachable' } }));

  /* TWO OPTIONAL COLUMNS, AND POSTGREST NAMES ONLY THE FIRST ONE IT CANNOT
     FIND -- so this is a ladder and not two ifs. Each refusal that names a
     column drops that column and asks again; anything else is a real error
     and is handed back. A column list is explicit here (it always has been,
     to keep the read small), which is what makes the fallback necessary:
     select('*') would answer whatever the database has. */
  let want = { nd: true, chk: true };
  const build = () => TP_FIELD_COLS
    + (want.nd ? ', not_done' : '')
    + (want.chk ? ', checked_at, checked_by' : '');
  let res = await ask(build());
  for (let i = 0; i < 2 && res && res.error; i++) {
    const msg = String(res.error.message || '');
    if (want.nd && /not_done/i.test(msg)) { want.nd = false; }
    else if (want.chk && /checked_at|checked_by/i.test(msg)) {
      want.chk = false; gateOff = true;
    } else break;
    res = await ask(build());
  }
  // A database without the table is not an error here: the office ran the
  // payroll module before this button existed and must go on running it.
  return { gateOff, rows: (res && !res.error && res.data) ? res.data : [] };
}

/* A MONTH THE OFFICE HAS VERIFIED HAS BEEN AGREED, and more strongly than a
   tick: verifying a sheet is the office signing the whole of it, and it locks
   the claim. Without this, deploying the gate would take every settled month
   to NOUGHT -- the Transplanting sheet keeps no snapshot the way Work
   Maintenance does, so it is always read live -- and the office could not
   even fix it, because ticking a row in a locked month is not a thing this
   system lets anybody do. A claim that was signed and paid reading empty is
   the worst version of the fault this whole rule is careful about.

   Asked of the row's own section, which is what a verification is filed
   under. Best effort: no lock module, or one that has not loaded, is not a
   verification and the tick decides on its own. */
function _tpVerifiedMonth(sec) {
  if (typeof _tpAssume !== 'undefined' && _tpAssume && (!_tpAssume.scope || inSection(_tpAssume.scope, sec))) return true;
  try {
    return !!(typeof MJMPayrollLock !== 'undefined' && MJMPayrollLock.ready()
      && MJMPayrollLock.verificationOf(monthValue(), 'transpl', sec));
  } catch (_) { return false; }
}
const _tpAgreed = (rec) => !!rec.checked_at || _tpVerifiedMonth(_tpSection(rec.nursery_name));

/* RE-SPLIT RATHER THAN SPLIT ONCE. The lock module loads in parallel with
   this read, so a month that IS verified can look unverified at the moment
   the rows land. Every reader goes through here first, so the answer is
   whatever is true when the question is asked. */
function splitTransplantField() {
  /* A job nobody did is taken out FIRST, before the tick is asked about: it
     is on no claim whether or not anybody agreed it, so it belongs in
     neither of the two lists the claim is built from. */
  transplantNotDone = transplantRowsAll.filter(_tpNotDone);
  const payable = transplantRowsAll.filter(r => !_tpNotDone(r));
  if (transplantGateOff) {
    transplantField = payable.slice();
    transplantHeld  = [];
    return;
  }
  transplantField = payable.filter(_tpAgreed);
  transplantHeld  = payable.filter(r => !_tpAgreed(r));
}

/* "UNN 1" and "UNN1" are one nursery. shared_plots spells it with a space,
   the payroll sections without one. Same question shared_access.js's
   nurseryKey asks — kept local because this file imports nothing from it. */
const _tpKey = v => String(v == null ? '' : v).replace(/[^a-z0-9]/gi, '').toUpperCase();

/* A Piece Rate for one of the four jobs, within the transplanting category
   (or a rate nobody has filed under a sheet yet).

   EVERY name the job has ever gone by is tried, not just the record's own:
   the wording on a record is whatever the FC Portal used the day it was
   saved, and the wording on a Piece Rate is whatever the office typed. Those
   two dates are not the same. Matching on one string would mean that
   renaming a job — which the office did, to the nursery's real Malay names —
   silently stopped last month's work pricing, with the sheet showing "no
   rate" and nobody able to say why.

   Returns null when nothing matches. The row is then shown with no rate
   rather than priced at zero, because a zero that looks like a price is
   worse than a blank that asks a question. */
/* Jobs whose mark matched more than one Piece Rate, so nothing was priced.
   Filled by transplantRate, read by the claim's notes — guessing between two
   rates is how somebody gets paid the wrong one and nobody ever finds out. */
let transplantRateClash = {};

function transplantRate(rec) {
  const job = TRANSPLANT_JOB[rec.work_type];
  const pool = rates.filter(r => r.active !== false
    && (!r.category || r.category === 'transplanting'));

  // The spellings we know, first. An exact match is never ambiguous.
  const want = [rec.jenis, job && job.jenis, job && job.label]
    .concat((job && job.aka) || [])
    .filter(Boolean).map(_tpNorm);
  const exact = pool.find(r => want.includes(_tpNorm(r.job_desc)));
  if (exact) return exact;

  // Then the job's own word, wherever the office put it in the description.
  const marks = (job && job.mark) || [];
  if (!marks.length) return null;
  const hits = pool.filter(r => {
    const d = _tpNorm(r.job_desc);
    return marks.some(m => d.includes(m));
  });
  if (hits.length === 1) return hits[0];
  if (hits.length > 1 && job) {
    transplantRateClash[job.key] = hits.map(r => r.job_desc);
  }
  return null;
}
const _tpNorm = v => String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * The field's rows, as payroll lines — one per worker per record.
 *
 * THE SHARE. Polybag filling carries its own split: the conductor keyed how
 * many bags each person filled and the total was made to agree with the
 * report before it would save, so those numbers are used as they stand.
 *
 * The other three carry names and no numbers, and are divided EQUALLY among
 * the workers credited. That is not a choice made here — it is the rule the
 * maintenance module already pays by ("every ticked row hands its plot
 * capacity out equally among the workers ticked on it", payrollTotalsFor in
 * plot_maintenance_script.js). Two sheets on one claim must not divide the
 * same kind of work two different ways.
 */
function transplantFieldLines(src) {
  const out = [];
  // Which rows are agreed is asked now, not when they were read — see
  // splitTransplantField.
  if (!src) splitTransplantField();
  /* A HELD ROW RAISES NO RATE CLASH NOTE. transplantRate records a clash as
     it finds one, so asking it about rows that are not being priced would put
     "it prices at nothing" on the screen about work that is not on the claim
     in the first place. The map is put back exactly as it was. */
  const keepClash = src ? transplantRateClash : null;
  transplantRateClash = {};
  (src || transplantField).forEach(rec => {
    const job = TRANSPLANT_JOB[rec.work_type];
    /* NOT DONE PAYS NOBODY, said here as well as in the split above. The
       crew on such a row is empty, so the next line already stops it -- but
       a row hand-edited in the Supabase dashboard could carry both, and the
       flag is the answer that decides, not the names left on it. */
    if (_tpNotDone(rec)) return;
    const crew = Array.isArray(rec.workers) ? rec.workers.filter(w => w && w.name) : [];
    if (!crew.length) return;
    /* A verified month's record carries the rate it was signed at. */
    const rate = rec._rate !== undefined ? rec._rate : transplantRate(rec);
    const cap  = Number(rec.source_qty || 0);
    crew.forEach(w => {
      const qty = job && job.split
        ? Number(w.qty || 0)
        : (crew.length ? cap / crew.length : 0);
      /* A name the register row USED to carry (Fauzan, now Muhamad Fauzan)
         is the same person, paid under the name the register has now. The
         same reading as _tpRegName on the Worker Record sheet. */
      const _k = (x) => String(x == null ? '' : x).replace(/[^a-z0-9]/gi, '').toUpperCase();
      const known = workerByName(w.name)
        || workers.find(x => Array.isArray(x.previous_names)
                          && x.previous_names.some(p => _k(p) === _k(w.name)));
      out.push({
        fc: true,
        // Which of the four jobs, so the claim can put the figure in the
        // right column without matching on a label somebody may translate.
        key: rec.work_type,
        work_date: rec.work_date,
        worker_name: known ? known.full_name : w.name,
        known,
        // The worker's own section where the register knows them; the plot's
        // nursery otherwise, so an unmatched name still lands in the right
        // block rather than in none.
        section: (known && known.section) || _tpSection(rec.nursery_name),
        /* Where the WORK was, as against where the worker is registered.
           Kept beside it because the two differ often enough to be the
           reason a nursery's sheet looks empty, and a sheet that cannot say
           "they are filed under UNN 1" can only say "nothing happened". */
        plotSection: _tpSection(rec.nursery_name),
        nursery: rec.nursery_name || '',
        /* Who agreed this row, carried on the LINE rather than looked up
           again off the records — the claim form names the checkers of what
           it actually printed, and the lines are what it prints. A second
           walk of `transplantField` scoped its own way is how a signature
           comes to name somebody whose work is not on the page. */
        checked_by: rec.checked_by || '',
        checked_at: rec.checked_at || '',
        job_desc: (job && job.label) || rec.jenis || rec.work_type,
        plot: rec.plot_name,
        qty,
        unit: rate ? rate.unit : '',
        rate: rate ? Number(rate.rate || 0) : null,
        amount: rate ? qty * Number(rate.rate || 0) : 0
      });
    });
  });
  if (keepClash) transplantRateClash = keepClash;
  return out.sort((a, b) => String(a.work_date || '').localeCompare(String(b.work_date || ''))
                         || String(a.worker_name).localeCompare(String(b.worker_name)));
}

/* The same lines for the rows the office has NOT agreed, so the claim can say
   what it is holding back in money as well as in rows. */
function transplantHeldLines() { return transplantFieldLines(transplantHeld); }

/* WHAT THE FC SAVED, per job, for one nursery — the transplanting report's
   own totals rather than the per-worker shares this claim divides them into.

   The figure is the record's own: the workers' keyed quantities where the job
   splits (polybag filling, where the app makes them agree with the report
   before it will save) and the source figure otherwise. Not the sum of the
   claim's lines, which is a different number in two cases that matter — a
   record whose crew was left empty produces no lines at all, and a name the
   register does not know produces a line that cannot be paid. Both are work
   that was done and reported, and this row is where they show.

   Keyed on the PLOT's nursery, which is what the transplanting report is
   organised by. A claim line is keyed on the worker's own section where the
   register knows them, so the two can differ — somebody registered in UNN 1
   credited on a BNN plot. That difference is real, and showing it as a gap
   is better than asking the same question two different ways to hide it. */
function transplantWorkdone(sec) {
  const out = {};
  TRANSPLANT_JOBS.forEach(j => { out[j.key] = 0; });
  transplantField.forEach(rec => {
    const job = TRANSPLANT_JOB[rec.work_type];
    if (!job) return;
    // Nothing was done, so there is no capacity to add to the job's total.
    if (_tpNotDone(rec)) return;
    if (sec && !inSection(sec, _tpSection(rec.nursery_name))) return;
    out[job.key] += (job.split && rec.total_qty != null)
      ? (Number(rec.total_qty) || 0)
      : (Number(rec.source_qty) || 0);
  });
  return out;
}

/* The plot's nursery as a payroll section code, where one matches. */
function _tpSection(nursery) {
  const k = _tpKey(nursery);
  const hit = SECTIONS.find(s => _tpKey(s.code) === k);
  return hit ? hit.code : '';
}

/* ══════════════════════════════════════════════════════════════
   WHY A NURSERY'S TRANSPLANTING SHEET IS EMPTY

   "No transplanting recorded in the FC Portal" is one answer out of five,
   and it was being printed for all five. A conductor who has spent the
   month keying records reads it as the office losing his work, and there
   was nothing on the screen to tell him which of these it was:

     · nothing was recorded anywhere this month
     · records were recorded, but on another nursery's plots
     · records are on this nursery's plots and NOBODY IS NAMED on them —
       a crew of nobody divides into no lines, so the whole record is
       silent even though the work and its quantity are in the database
     · the plot's nursery name matches no payroll section at all, so the
       work is filed under "No section"
     · the lines exist but are filed under the section the REGISTER puts
       those workers in, which is deliberate and documented on
       transplantWorkdone — but invisible from the circle they are missing
       from

   So the empty cell says which. Nothing here changes what is paid; it
   changes what the screen admits to knowing.
   ══════════════════════════════════════════════════════════════ */
const _tpCrew = (rec) => (Array.isArray(rec.workers) ? rec.workers.filter(w => w && w.name) : []);
const _plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + 's')}`;

/* This section's records that name nobody, and the lines whose work was here
   but whose money is filed elsewhere. Both are faults the claim should say
   out loud whether or not it has rows to show. */
function transplantSectionNotes(secFilter) {
  const notes = [];
  const secName = s => s === NO_SECTION ? 'No section' : (SECTION_NAME[s] || s);
  // Same guard the claim's own line filter uses: with no section picked the
  // sheet is every section at once, so nothing is filtered out.
  const here = (v) => !secFilter || inSection(secFilter, v);

  /* THE GATE ITSELF IS MISSING. Said before anything else, because every
     sentence below it is about a gate that is not there — and a claim paying
     work nobody has agreed, while the office believes it is gated, is worse
     than one that is short. */
  if (transplantGateOff) {
    notes.push('The Checked columns are not on this database, so EVERY recorded row '
      + 'is on this claim whether the office has agreed it or not. Run '
      + 'shared/RUN_ME_transplant_checked.sql in the Supabase SQL Editor.');
  }

  /* WORK THAT IS RECORDED AND NOT AGREED. It is on no claim, and it is said
     in money as well as in rows: a sheet that is short by RM 380 and does not
     say so reads as a quiet month. */
  const heldMine = transplantHeld.filter(r => here(_tpSection(r.nursery_name)));
  if (heldMine.length) {
    const rm = transplantHeldLines()
      .filter(l => here(l.plotSection))
      .reduce((sum, l) => sum + Number(l.amount || 0), 0);
    const where = [...new Set(heldMine.map(r => r.plot_name).filter(Boolean))];
    notes.push(`${money(rm)} is NOT on this claim — ${_plural(heldMine.length, 'row')} `
      + `on ${esc(secName(secFilter))}’s plots `
      + `${heldMine.length === 1 ? 'has' : 'have'} not been Checked`
      + `${where.length ? ' — ' + where.map(esc).join(', ') : ''}. `
      + 'Open Nursery Operation &rarr; Work Maintenance &rarr; Worker Record &rarr; '
      + 'Transplanting and tick Checked on each row you have agreed.');
  }

  const mine = transplantField.filter(r => inSection(secFilter, _tpSection(r.nursery_name)));
  const noCrew = mine.filter(r => !_tpCrew(r).length);
  if (noCrew.length) {
    const where = [...new Set(noCrew.map(r => r.plot_name).filter(Boolean))];
    notes.push(`${_plural(noCrew.length, 'record')} on ${esc(secName(secFilter))}’s plots `
      + `name nobody${where.length ? ' — ' + where.map(esc).join(', ') : ''}. `
      + `A record with no crew cannot be paid to anyone, so it produces no line here at all. `
      + `Open it in the FC Portal under Maintenance → Transplanting Job and add who did the work.`);
  }

  /* JOBS NOBODY DID. On no claim line and never going to be, which is the
     answer rather than a fault -- but a claim that simply does not mention
     them reads as work the office has not been shown. Named with the plot
     and the job, because "a job was not done" is not something anybody can
     check without both. */
  const skipped = transplantNotDone.filter(r => here(_tpSection(r.nursery_name)));
  if (skipped.length) {
    const what = [...new Set(skipped.map(r => {
      const job = TRANSPLANT_JOB[r.work_type];
      return `${r.plot_name || '(no plot)'} — ${(job && job.label) || r.work_type}`;
    }))];
    notes.push(`${_plural(skipped.length, 'job')} on ${esc(secName(secFilter))}’s plots `
      + `${skipped.length === 1 ? 'is' : 'are'} recorded as NOT DONE, so nothing is claimed `
      + `for ${skipped.length === 1 ? 'it' : 'them'} — ${what.map(esc).join('; ')}. `
      + `That is the Field Conductor’s answer and not a missing crew. If the work was done `
      + `after all, he reopens the job in the FC Portal and ticks who did it.`);
  }

  /* Work done on this nursery's plots whose lines went to another circle,
     because the register has those workers there. Named rather than left as
     a gap: the gap is the thing that reads as lost work. */
  const away = {};
  transplantFieldLines().forEach(l => {
    if (!inSection(secFilter, l.plotSection)) return;
    if (l.section === secFilter) return;
    const k = l.section || NO_SECTION;
    (away[k] || (away[k] = new Set())).add(l.worker_name);
  });
  Object.keys(away).forEach(k => {
    const who = [...away[k]].sort();
    notes.push(`Work on ${esc(secName(secFilter))}’s plots by ${who.map(esc).join(', ')} `
      + `is filed under ${esc(secName(k))}, because that is where the worker register has `
      + `${who.length === 1 ? 'them' : 'them'}. The money is on that circle, not this one.`);
  });
  return notes;
}

/* The lead sentence of an empty sheet — what the office actually knows. */
function transplantEmptyLead(secFilter) {
  const month = esc(monthLabelFull(monthValue()));
  const secName = s => s === NO_SECTION ? 'No section' : (SECTION_NAME[s] || s);
  const here = esc(secName(secFilter));

  /* EVERYTHING HELD IS NOT NOTHING RECORDED. The lead is the first sentence
     somebody reads, and "nothing was recorded" over a month the conductor
     spent keying is the office telling him his work never arrived — which is
     the whole reason this function exists. */
  if (!transplantField.length && transplantHeld.length) {
    const mineHeld = transplantHeld.filter(r => !secFilter
      || inSection(secFilter, _tpSection(r.nursery_name)));
    const n = mineHeld.length || transplantHeld.length;
    return `${_plural(n, 'transplanting record')} reached the office for ${month}`
         + `${mineHeld.length ? ` on ${here}’s plots` : ''}, and `
         + `${n === 1 ? 'it has' : 'none of them has'} been Checked yet — so nothing is `
         + `on this claim. Tick Checked on Worker Record &rarr; Transplanting and the `
         + `rows arrive here as they are ticked.`;
  }
  /* A MONTH WHOSE RECORDS ALL SAY "NOBODY DID IT" IS NOT AN EMPTY MONTH
     either. The conductor answered every question put to him; the answer
     was that the work was not needed. Telling him nothing was recorded is
     the same wrong sentence as telling him his work never arrived. */
  if (!transplantField.length && !transplantHeld.length && transplantNotDone.length) {
    const mine = transplantNotDone.filter(r => !secFilter
      || inSection(secFilter, _tpSection(r.nursery_name)));
    const n = mine.length || transplantNotDone.length;
    return `${_plural(n, 'transplanting job')} reached the office for ${month}`
         + `${mine.length ? ` on ${here}’s plots` : ''}, and every one of them is recorded `
         + `as NOT DONE — so there is nothing to claim. That is the conductor’s answer, `
         + `not a missing crew.`;
  }
  if (!transplantField.length) {
    return `No transplanting was recorded in the FC Portal for ${month} — in any nursery. `
         + `A conductor records it under Maintenance &rarr; Transplanting Job.`;
  }
  const mine = transplantField.filter(r => inSection(secFilter, _tpSection(r.nursery_name)));
  if (!mine.length) {
    /* Where they ARE. A nursery name the payroll sections do not know is
       shown as itself, because that is the thing somebody has to go and fix
       in Facility Management rather than a code they can look up. */
    const where = [...new Set(transplantField.map(r =>
      _tpSection(r.nursery_name) ? secName(_tpSection(r.nursery_name))
                                 : `“${r.nursery_name || '(no nursery)'}”, which matches no payroll section`))];
    return `${_plural(transplantField.length, 'transplanting record')} reached the office for `
         + `${month}, but none on ${here}’s plots — they are on ${where.map(esc).join('; ')}.`;
  }
  return `${_plural(mine.length, 'transplanting record')} on ${here}’s plots for ${month}, `
       + `but ${mine.length === 1 ? 'it produces' : 'none of them produces'} a line on this claim.`;
}

/* ══════════════════════════════════════════════════════════════
   THE DRONE MAP OF EACH PLOT

   Every transplanting row in the ledger carries the map that was flown for
   it, as `MapUrl:` on its remark — written by the Seedling Stock batch
   report when the plot was filled, and the only evidence of what actually
   went in. The claim beside it is paying for that work, so the map belongs
   where the work is being signed off, not two systems away.

   READ ON ITS OWN, not off PlotMovement: that module keeps the ledger's
   arithmetic — plot, batch, quantity, date — and drops the remark, which is
   where the map is. One narrow read of the transplanting rows is cheaper
   than widening what every page holds.
   ══════════════════════════════════════════════════════════════ */
let transplantMaps = {};     // plotKey → [{ url, batch, date }], newest first

async function loadTransplantMaps() {
  try {
    const res = await PlotMovement.fetchAll(() => _supabase.from('shared_inventory_logs')
      .select('plot_name, batch_name, remark, transaction_type, transaction_date, created_at')
      /* `Transplant_Card` too, because that is where the map is NOW. The batch
         report moved the drone map off the tray rows and onto a card, one per
         plot per day (_t3WriteCard in operation_batch_detail.html) — so a map
         uploaded since then was on no row this read asked for, and the table
         drew an empty frame over a plot somebody had flown. A tray row that
         still carries its own `MapUrl:` is read as it always was. A card is
         quantity_change nought and is never counted as a transplant: only
         `Transplanted` feeds the culling incentive below. */
      .in('transaction_type',
          ['Transplanted', 'Transplanted_Premium', 'Transplanted_DoubleTone', 'Transplant_Card'])
      .order('id', { ascending: true }));
    if (res.error) throw res.error;
    const by = {};
    /* The same read answers the culling incentive's first question — which
       plots were transplanted in a month — so it is indexed here rather than
       read twice. Plain `Transplanted` only: the other two go into the
       Premium Care and Double Tone TRAYS, and a tray has no Saringan to
       Transplanting run to time. */
    const tp = {};
    (res.data || []).forEach(l => {
      if (l.transaction_type === 'Transplanted') {
        const pk = _tpKey(l.plot_name), d = window.MJMCullIncentive ? MJMCullIncentive.logDate(l) : '';
        if (pk && d) (tp[pk] || (tp[pk] = { plot: String(l.plot_name).trim(), dates: [] })).dates.push(d);
      }
      const m = String(l.remark || '').match(/MapUrl:(\S+)/i);
      if (!m) return;
      const k = _tpKey(l.plot_name);
      if (!k) return;
      (by[k] || (by[k] = [])).push({
        url: m[1],
        batch: (l.batch_name || '').trim(),
        date: String(l.transaction_date || l.created_at || '').slice(0, 10)
      });
    });
    // Newest first, and one line per map however many rows name it.
    Object.keys(by).forEach(k => {
      const seen = new Set();
      by[k] = by[k].sort((a, b) => String(b.date).localeCompare(String(a.date)))
                   .filter(x => (seen.has(x.url) ? false : (seen.add(x.url), true)));
    });
    transplantMaps = by;
    cullTransplanted = tp;
    cullLedgerRead = true;
  } catch (e) {
    /* No maps is not no work. The table draws without the column rather than
       not at all, and says nothing it cannot answer. */
    console.warn('[payroll] drone maps could not be read:', (e && e.message) || e);
    transplantMaps = {};
  }
}

/* The maps for one plot — this month's batches where they match, and the
   plot's own newest otherwise. A plot is re-used across batches over the
   years, so the batch is what tells one flight from another. */
function mapsForPlot(plot, batches) {
  const all = transplantMaps[_tpKey(plot)] || [];
  if (!all.length) return [];
  const want = (batches || []).map(b => String(b).trim()).filter(Boolean);
  if (!want.length) return all.slice(0, 1);
  const hit = all.filter(m => want.some(b => _tpKey(b) === _tpKey(m.batch)));
  return hit.length ? hit : all.slice(0, 1);
}

const _isPdfUrl = (u) => /\.pdf(\?|$)/i.test(String(u || ''));

/* ONE BATCH, ONE MAP. A plot filled from two batches was flown twice and has
   two maps, and which is which is the batch — so the row carries one
   thumbnail per batch, each labelled with it.

   A batch with no map keeps its place, greyed, saying so. The gap is the
   useful part: it names the batch whose flight is missing, which an absent
   thumbnail cannot. */
function mapsByBatch(plot, batches) {
  const all = transplantMaps[_tpKey(plot)] || [];
  const want = (batches || []).map(b => String(b).trim()).filter(Boolean);
  const out = [];
  if (want.length) {
    want.forEach(b => {
      const m = all.find(x => _tpKey(x.batch) === _tpKey(b));
      out.push({ batch: b, url: m ? m.url : '', date: m ? m.date : '' });
    });
    /* One per batch the record names, and NOTHING ELSE. A plot is re-used
       over the years and carries every map ever flown over it; the ones
       belonging to other batches are other months' work, and putting them
       here is the table answering a question nobody asked of it. */
    return out;
  }
  // No batch on the record: whatever the plot has, newest first.
  return all.slice();
}

/* THE MAP POPS OUT OVER THE TABLE. It used to open as a whole page of its
   own, and the office asked for the lighter thing: *"我按的时候pop out就好
   不用整页"*. Looking at a map is a glance — which plot is this, does it
   match what the record says — and a page of its own turns a glance into
   somewhere to leave and come back from.

   WHAT THE NEW TAB WAS REALLY FOR MUST SURVIVE IT, and it is the easy half
   to lose: the tab is where the browser PRINTS, and the reason to want a
   drone map is to stand in the plot holding it. So the pop-out carries Open
   in a new tab, and the thumbnail is still a real `<a href>` — a ctrl-click
   or a middle-click opens the file as it always did, and so does the press
   itself on a page where this script never ran.

   A PDF MAP IS NOT POPPED OUT. The browser has a reader for one, with its
   own print and page controls, and a PDF handed to an `<img>` shows nothing
   at all. It keeps the tab and wears the document glyph it always wore, so
   the two do not look alike while behaving differently. */
function openMapBox(ev, url, plot, batch, when) {
  /* A modified click is somebody asking for a tab on purpose. */
  if (ev && (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button === 1)) return true;
  const box = $('map-modal'), img = $('map-modal-img'), go = $('map-modal-open');
  /* No pop-out on this page: the link stands, which is where it started. */
  if (!box || !img || !go) return true;
  if (ev) ev.preventDefault();
  img.src = url;
  img.alt = ['Drone map', plot, batch ? 'batch ' + batch : ''].filter(Boolean).join(' · ');
  $('map-modal-title').textContent = 'Drone Map · ' + plot;
  $('map-modal-sub').textContent = [batch ? 'Batch ' + batch : '', when].filter(Boolean).join(' · ');
  go.href = url;
  box.classList.add('open');
  return false;
}

function mapCellHtml(plot, batches) {
  const maps = mapsByBatch(plot, batches);
  if (!maps.length) return '<span style="color:var(--text-faint);">—</span>';
  return `<span class="tp-maps">` + maps.map(m => {
    const label = m.batch ? esc(m.batch) : '—';
    if (!m.url) {
      return `<span class="tp-map-w"><span class="tp-map is-none"
        title="No drone map on this batch\u2019s transplanting record">\u2014</span>
        <span class="tp-map-b">${label}</span></span>`;
    }
    const pdf = _isPdfUrl(m.url);
    const tip = ['Drone map', plot, m.batch ? 'batch ' + m.batch : '', m.date]
      .filter(Boolean).join(' \u00b7 ');
    /* Quoted into an attribute, so the apostrophe closing the handler and
       the angle bracket closing the tag both have to be seen off. */
    const arg = (s) => esc(String(s == null ? '' : s)).replace(/'/g, '&#39;');
    const pop = pdf ? '' : ` onclick="return openMapBox(event,'${arg(m.url)}',`
      + `'${arg(plot)}','${arg(m.batch)}','${arg(m.date)}')"`;
    return `<span class="tp-map-w"><a class="tp-map${pdf ? ' is-pdf' : ''}"${pop} href="${esc(m.url)}"
      target="_blank" rel="noopener" title="${esc(tip)} — ${pdf
        ? 'opens in a new tab, where it prints'
        : 'opens over the table; the pop-out has the tab it prints from'}"
      ${pdf ? '' : `style="background-image:url('${esc(m.url)}')"`}>${pdf ? '\u{1F4C4}' : ''}</a>
      <span class="tp-map-b">${label}</span></span>`;
  }).join('') + `</span>`;
}

/* ── THE MAPS, ON THE CLAIM FORM ────────────────────────────────────────
   One button and one file. The maps used to open in a print window of their
   own beside the claim's download, which is two things to press and two
   things to file for one month's work — so they go on the end of the claim
   form, where the form itself says what they are evidence of.

   ONE CARD PER BATCH, not per plot. The map is flown for a batch: the office
   puts the same picture on every plot row that batch filled, so a batch
   across six plots used to be six identical sheets of paper. One card, with
   every plot it covers named on it.

   THIS NURSERY'S MAPS AND NO OTHER. The claim form is one nursery's — the
   circle on the bar decides it — so the evidence stapled to it is that
   nursery's too. It carried all three for a while, which made BNN's claim a
   folder with UNN 1's and UNN 2's plots in the back of it.

   TWO TO A PAGE, NEVER MORE, and the office asked for it as a standing rule
   rather than as a fix to one month: "太小了 地图一页只可以有两张 请永远记得".
   Half an A4 is the smallest a drone map is worth printing at, because the
   reason to print one is to stand in the plot and compare it with what is
   there — a thumbnail answers nothing about the ground.

   IT WAS WRITTEN HERE AND THEN UNDONE BY A LATER PASS, which is why it is
   now held by a check that drives the real builder rather than by this
   paragraph. Two-to-a-page shipped first; then the pages were made ONE PER
   NURSERY, on the argument that five maps over three pages split a nursery
   in the middle of nowhere in particular — and that put UNN 1's seven maps
   on a single sheet at a seventh of the room each. This comment went on
   claiming two to a page the whole time. The two asks are not in conflict
   either: the nursery is still one RUN of pages, it is simply more than one
   page long, and every page carries the heading so neither half is lost. */

/* The cards for one nursery: one per batch that was flown, naming the plots
   that batch filled. */
function mapCardsFor(code) {
  const byBatch = new Map();
  transplantPlotRows(code).forEach((r) => {
    mapsByBatch(r.plot, r.batches).forEach((m) => {
      if (!m.url) return;                       // a batch nobody flew
      /* Keyed on the PICTURE. A batch normally has one, and then this is one
         card per batch — which is the point. Where a batch somehow carries
         two different maps they stay two cards, because folding them would
         throw one away; and where two plots or two batches share a picture
         they fold into one, which is the repeat being deleted. */
      let c = byBatch.get(m.url);
      if (!c) { c = { batch: m.batch, url: m.url, plots: [], batches: [], dates: [] };
                byBatch.set(m.url, c); }
      if (!c.plots.includes(r.plot)) c.plots.push(r.plot);
      if (m.batch && !c.batches.includes(m.batch)) c.batches.push(m.batch);
      if (m.date && !c.dates.includes(m.date)) c.dates.push(m.date);
    });
  });
  return [...byBatch.values()];
}

/* A map, fetched so it can be drawn into the PDF.

   crossOrigin, because a canvas that has been given an image without it is
   tainted and the whole file fails at the last step. Storage answers with
   the header; anything that does not simply comes back null and is listed on
   the page as missing, which is better than a download that produces
   nothing. */
function loadMapImage(url) {
  return new Promise((done) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    const t = setTimeout(() => { im.onload = im.onerror = null; done(null); }, 15000);
    im.onload  = () => { clearTimeout(t); done(im.naturalWidth ? im : null); };
    im.onerror = () => { clearTimeout(t); done(null); };
    im.src = url;
  });
}

const _pdfImgFormat = (u) => (/\.png(\?|$)/i.test(String(u)) ? 'PNG' : 'JPEG');

/* Draws every nursery's maps onto the end of the claim form. Returns what it
   could not draw, so the caller can say so rather than leaving a gap. */
async function drawDroneMaps(doc, monthTxt, sec) {
  const secName = (c) => (NURSERY_FULL[c] ? `${c} — ${NURSERY_FULL[c]}` : c);
  const missed = [];

  for (const code of (sec ? [sec] : CLAIM_NURSERIES)) {
    const cards = mapCardsFor(code);
    if (!cards.length) continue;

    /* THE GEOMETRY IS WORKED OUT, NOT GUESSED. The first pass fixed two
       cards at 117mm each under a title that leaves 59mm gone, which came to
       305 on a page 297 tall — the second map ran off the bottom. So the
       room is MEASURED: the title says where the first card starts, the foot
       of the paper says where the last one ends, and two cards divide what
       is between them.
       THESE PAGES ARE PORTRAIT, and the claim they travel with is landscape.
       A drone map is a picture of a plot and is read standing in it, so the
       tall page is the one that gives a map its height; the claim is a wide
       table and keeps the wide page. doc.addPage() with no format of its own
       inherits the document's, which is how these came out landscape in the
       first place — so the size and the orientation are both named here, and
       X/W/BOTTOM are portrait's.
       THE MARGINS ARE 15mm, NOT 25. The width is the other half of "too
       small": at 160mm a 16:9 map is held by its WIDTH and leaves 10mm of
       white above and below it, so widening the card widens the picture and
       nothing else. */
    const PER_PAGE = 2;                       // the office's rule, and the whole of it
    const X = 15, W = 180;                    // portrait content width
    const BOTTOM = 297 - 12;                  // the foot of a portrait page
    const GAP = 6, CAP = 9;                   // between the cards, and the name strip

    /* THE HEADING IS ON EVERY PAGE, the rule the Seed Planting claim already
       follows: a second sheet of pictures under no heading is a sheet nobody
       can place, and these are evidence. It is drawn by the one function, so
       what it leaves is MEASURED off it rather than written down here — a
       card laid out against a guessed number is how the first pass came to
       run off the foot of the paper. */
    const titlePage = () => {
      doc.addPage('a4', 'portrait');
      return pdfTitle(doc, ['DRONE MAPS — TRANSPLANTING', secName(code),
                            `Month ${monthTxt}`],
                      { centerX: 105, lineLeft: 15, lineRight: 195 });
    };

    /* EVERY CARD IS THE SAME SIZE, which is why this is worked out off
       PER_PAGE and never off how many are on THIS page. A last page holding
       one card could have it at full height, and that is the wrong answer:
       these pictures are read against each other and against the ground, so
       one map printed at twice the scale of the one before it is a
       comparison nobody can make. A lone last card sits at the top of its
       page and leaves the rest blank, which is honest. */
    let TOP = 0, CARD = 0, BOX = 0;

    const N = cards.length;
    for (let j = 0; j < N; j++) {
      const c = cards[j];
      const slot = j % PER_PAGE;
      if (slot === 0) {
        TOP = titlePage();
        CARD = (BOTTOM - TOP - GAP * (PER_PAGE - 1)) / PER_PAGE;
        BOX = CARD - CAP;
      }
      let y = TOP + slot * (CARD + GAP);

      pdfCell(doc, X, y, W, CAP, '', { fill: [232, 236, 252] });
      doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(0, 0, 0);
      doc.text(c.plots.join('  ·  '), X + 3, y + CAP - 2.8, { maxWidth: W * 0.55 });
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(70, 70, 70);
      doc.text([c.batches.length ? 'Batch ' + c.batches.join(', ') : '',
                c.dates.slice().sort().map(fmtDay).join(', ')]
                 .filter(Boolean).join('   ·   '),
               X + W - 3, y + CAP - 2.8, { align: 'right', maxWidth: W * 0.42 });
      doc.setTextColor(0, 0, 0);
      y += CAP;

      doc.setDrawColor(80, 80, 80); doc.setLineWidth(0.2);
      doc.rect(X, y, W, BOX);

      const im = _isPdfUrl(c.url) ? null : await loadMapImage(c.url);
      if (im) {
        /* Fitted INSIDE the box, whole, whatever shape it was flown in —
           the smaller of the two scales, so neither edge can pass the
           frame however wide or tall the picture is. */
        const k = Math.min((W - 4) / im.naturalWidth, (BOX - 4) / im.naturalHeight);
        const w = im.naturalWidth * k, h = im.naturalHeight * k;
        doc.addImage(im, _pdfImgFormat(c.url), X + (W - w) / 2, y + (BOX - h) / 2, w, h);
      } else {
        missed.push(c.plots.join(', ')
          + (c.batches.length ? ' (batch ' + c.batches.join(', ') + ')' : ''));
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(150, 30, 30);
        doc.text(_isPdfUrl(c.url)
          ? 'This map is a PDF and cannot be printed with the others.'
          : 'This map could not be read. Open it from the Transplanting sheet.',
          X + W / 2, y + BOX / 2, { align: 'center', maxWidth: W - 10 });
        doc.setFontSize(7); doc.setTextColor(90, 90, 90);
        doc.text(String(c.url), X + W / 2, y + BOX / 2 + 6,
                 { align: 'center', maxWidth: W - 10 });
        doc.setTextColor(0, 0, 0);
      }
    }
  }
  return missed;
}

/* ══════════════════════════════════════════════════════════════
   WHAT WAS TRANSPLANTED, PLOT BY PLOT

   The claim says what each worker is owed. This says what the work was: one
   line per plot, and the nursery's total for the month at the foot.

   COUNTED ONCE PER PLOT, and that is the whole care of it. A plot carries
   four jobs — blanket spray, lining, polybag filling, transplanting — and
   every one of them records the SAME figure, the number the operation report
   says went into that plot. Adding the four, or adding the claim's lines,
   reports the nursery at four times its size. So the plot's own figure is
   taken once, from its newest record, which is the rule summarise() in
   shared_maint_field.js already pays by for the same reason.

   Where the four disagree — the report moved between one job being keyed and
   the next — the newest wins and the disagreement is said out loud, because
   the records that are left are paying on the old number.

   A plot with no crew on it still appears here. It produces no claim line at
   all, so this is the only place the work shows.
   ══════════════════════════════════════════════════════════════ */
function transplantPlotRows(secFilter) {
  const by = new Map();
  transplantField.forEach(rec => {
    if (secFilter && !inSection(secFilter, _tpSection(rec.nursery_name))) return;
    const key = _tpKey(rec.plot_name);
    if (!by.has(key)) {
      by.set(key, { plot: rec.plot_name || '—', batches: new Set(), dates: [],
                    jobs: new Set(), seen: new Set(), newest: null, crew: 0 });
    }
    const p = by.get(key);
    String(rec.batch_name || '').split(',').map(s => s.trim()).filter(Boolean)
      .forEach(b => p.batches.add(b));
    if (rec.work_date) p.dates.push(String(rec.work_date).slice(0, 10));
    if (rec.work_type) p.jobs.add(rec.work_type);
    if (rec.source_qty != null && rec.source_qty !== '') p.seen.add(Number(rec.source_qty));
    p.crew += (Array.isArray(rec.workers) ? rec.workers.filter(w => w && w.name).length : 0);
    // The newest record decides the figure: same record, same rule, as the
    // group quantity everywhere else in this system.
    const a = String(rec.work_date || '');
    const b = String((p.newest || {}).work_date || '');
    if (!p.newest || a > b) p.newest = rec;
  });

  return [...by.values()].map(p => ({
    plot:    p.plot,
    batches: [...p.batches],
    from:    p.dates.length ? p.dates.slice().sort()[0] : '',
    jobs:    p.jobs.size,
    crew:    p.crew,
    qty:     p.newest && p.newest.source_qty != null && p.newest.source_qty !== ''
               ? Number(p.newest.source_qty) : null,
    // More than one figure across this plot's four jobs.
    disagrees: p.seen.size > 1 ? [...p.seen].sort((x, y) => x - y) : null
  })).sort((a, b) => String(a.plot).localeCompare(String(b.plot),
                       undefined, { numeric: true, sensitivity: 'base' }));
}

function renderTransplantByPlot(secFilter) {
  const table = $('transpl-plots-table');
  if (!table) return;
  const secName = s => s === NO_SECTION ? 'No section' : (SECTION_NAME[s] || s);
  const rows = transplantPlotRows(secFilter);
  /* THE HEADING IS THE NAME, AND THE MARKUP SAYS IT. It read "Transplanting
     by plot — BNN — Batu Niah · December 2026" and the office took the
     nursery and the month off -- the sheet's own bar (`transpl-sub`) says
     them already, so this and the two headings under it were one line said
     four times. Nothing writes the heading now; a write put back here is a
     second copy of words the markup carries. The TOTAL row below DOES still
     name them, which is deliberate: it is a figure's label, and with the
     heading silent it is the only thing in the section that says which
     nursery and which month once the table is printed on its own. */

  if (!rows.length) {
    /* A MONTH ENTIRELY HELD IS NOT AN EMPTY MONTH. Same reason as the claim's
       own empty lead: "nothing transplanted" over a month the conductor spent
       keying is the office telling him his work never arrived. */
    const held = transplantHeld.filter(r => !secFilter
      || inSection(secFilter, _tpSection(r.nursery_name)));
    /* AND A MONTH WHOSE JOBS WERE ALL ANSWERED "NOT DONE" is a third thing
       again. Same care as the two sentences below it: say what is actually
       known. "No transplanting job has been recorded" over a conductor who
       answered every one of them is the office telling him his work never
       arrived. */
    const skipped = transplantNotDone.filter(r => !secFilter
      || inSection(secFilter, _tpSection(r.nursery_name)));
    table.innerHTML = `<tbody><tr><td class="empty" colspan="4">
      ${held.length
        ? (() => {
            const pl = [...new Set(held.map(r => r.plot_name).filter(Boolean))].length;
            return `${_plural(pl, 'plot')} transplanted in ${esc(secName(secFilter))} for `
                 + `${esc(monthLabelFull(monthValue()))} ${pl === 1 ? 'is' : 'are'} waiting to be `
                 + `Checked, so nothing is counted here yet.`;
          })()
        /* "NOTHING TRANSPLANTED" IS A CLAIM ABOUT THE GROUND, AND THIS
           PAGE CANNOT SEE THE GROUND. It reads
           nops_transplant_field_records and nothing else, so an empty
           month here means nobody has RECORDED any, which is a different
           fact -- BNN took 3,448 seedlings in October 2026 and read
           "Nothing transplanted in BNN" on this very line, which is what
           sent the office looking for a fault in the claim rather than at
           the four jobs nobody had keyed.
           Same care as the held sentence above it: say what is actually
           known, and say where the answer is given. */
        : skipped.length
          ? (() => {
              /* NAMED, like the held sentence above it. "1 job is recorded
                 as not done" without the plot is a fact nobody can check:
                 the plot is what somebody walks to and the job is what they
                 would be looking for. */
              const where = [...new Set(skipped.map(r => r.plot_name).filter(Boolean))];
              return `${_plural(skipped.length, 'job')} on ${esc(secName(secFilter))}’s plots for `
                + `${esc(monthLabelFull(monthValue()))} ${skipped.length === 1 ? 'is' : 'are'} `
                + `recorded as NOT DONE${where.length ? ' — ' + where.map(esc).join(', ') : ''}, `
                + `and there is nothing else. Nothing is counted here because no work was `
                + `carried out — that is the conductor’s answer, not a gap.`;
            })()
        : `No transplanting job has been recorded for ${esc(secName(secFilter))} in `
          + `${esc(monthLabelFull(monthValue()))}. A plot that took seedlings is raised on `
          + `the FC Portal, under Pending Verification, until its four jobs are keyed.`}
    </td></tr></tbody>`;
    $('transpl-plots-note').textContent = '';
    return;
  }

  const total = rows.reduce((s, r) => s + (r.qty || 0), 0);
  /* TWO ANSWERS PER LINE: which plot, and how many went into it. The batch,
     the day it was first worked and how many of its four jobs are recorded
     were all on this table and all came off again — they are on the FC
     Portal's own screen, and what this one is read for is the column on the
     right and the total under it. */
  const body = rows.map((r, i) => `
    <tr>
      <td style="color:var(--text-faint);width:44px;">${i + 1}</td>
      <td class="l" style="font-weight:800;color:var(--text-head);">${esc(r.plot)}</td>
      <td style="white-space:nowrap;">${mapCellHtml(r.plot, r.batches)}</td>
      <td style="font-weight:800;${r.qty == null ? 'color:var(--text-faint);' : ''}">${
        r.qty == null ? '—' : num(r.qty)}${
        r.disagrees ? ' <span title="This plot’s jobs were keyed against different figures"'
                    + ' style="color:#c0392b;">&#9888;</span>' : ''}</td>
    </tr>`).join('');

  table.innerHTML = `
    <thead><tr>
      <th style="width:44px;">No.</th>
      <th class="l">Plot</th>
      <!-- What was flown over the plot when it was filled, one picture per
           batch with the batch written under it. No Batch column of its own:
           the label under each thumbnail already says which batch that map
           is, and a column repeating it is the same answer twice. -->
      <th style="width:170px;">Drone Map</th>
      <th style="width:180px;">Transplanted</th>
    </tr></thead>
    <tbody>${body}</tbody>
    <tfoot><tr>
      <td class="l" colspan="3">TOTAL — ${esc(secName(secFilter))} · ${esc(monthLabelFull(monthValue()))}</td>
      <td>${num(total)}</td>
    </tr></tfoot>`;

  /* Anything that makes the total wrong, or looks wrong and is not. */
  const notes = [];
  /* PLOTS THAT ARE OFF THIS TABLE BECAUSE THEY ARE HELD. The table counts
     what the claim pays, so it agrees with the cards above it — which means a
     plot waiting to be Checked is missing from a table headed "by plot", and
     a missing plot reads as a plot nothing happened in. */
  const heldPlots = [...new Set(transplantHeld
    .filter(r => !secFilter || inSection(secFilter, _tpSection(r.nursery_name)))
    .map(r => r.plot_name).filter(Boolean))]
    .filter(pl => !rows.some(r => _tpKey(r.plot) === _tpKey(pl)));
  if (heldPlots.length) {
    notes.push(`${heldPlots.map(esc).join(', ')} ${heldPlots.length === 1 ? 'is' : 'are'} `
      + `not on this table and not in the total — ${heldPlots.length === 1 ? 'its' : 'their'} `
      + `rows have not been Checked on Worker Record &rarr; Transplanting yet.`);
  }
  /* PLOTS WHOSE ONLY RECORD IS "NOT DONE". They are off the table for the
     same reason the held ones are -- it counts what the claim pays -- and a
     missing plot reads as a plot nothing happened in, which here would be
     exactly the wrong conclusion: something happened, and it was somebody
     answering the question. A plot with other jobs recorded is already on
     the table and needs no line of its own. */
  const skippedPlots = [...new Set(transplantNotDone
    .filter(r => !secFilter || inSection(secFilter, _tpSection(r.nursery_name)))
    .map(r => r.plot_name).filter(Boolean))]
    .filter(pl => !rows.some(r => _tpKey(r.plot) === _tpKey(pl)));
  if (skippedPlots.length) {
    notes.push(`${skippedPlots.map(esc).join(', ')} ${skippedPlots.length === 1 ? 'is' : 'are'} `
      + `not on this table: every job recorded on ${skippedPlots.length === 1 ? 'it' : 'them'} `
      + `is marked NOT DONE, so no work was carried out and there is nothing to pay.`);
  }
  const moved = rows.filter(r => r.disagrees);
  if (moved.length) {
    notes.push(`${moved.map(r => `${esc(r.plot)} (${r.disagrees.map(n => num(n)).join(' and ')})`).join(', ')
      } ${moved.length === 1 ? 'was' : 'were'} keyed against more than one figure — the report `
      + `moved between one job being recorded and the next. The newest is counted here; `
      + `the jobs keyed on the old one are still paying it.`);
  }
  const noQty = rows.filter(r => r.qty == null);
  if (noQty.length) {
    notes.push(`${noQty.map(r => esc(r.plot)).join(', ')} ${noQty.length === 1 ? 'has' : 'have'} `
      + `no quantity on the record, so ${noQty.length === 1 ? 'it adds' : 'they add'} nothing to the total.`);
  }
  const noCrew = rows.filter(r => !r.crew);
  if (noCrew.length) {
    notes.push(`${noCrew.map(r => esc(r.plot)).join(', ')} ${noCrew.length === 1 ? 'names' : 'name'} `
      + `nobody, so ${noCrew.length === 1 ? 'it is' : 'they are'} on this table but on no claim line.`);
  }
  $('transpl-plots-note').innerHTML = notes.map(t =>
    `<div style="color:var(--danger,#c0392b);font-weight:600;margin-bottom:.25rem;">${t}</div>`).join('');
}

/* ════════════ CULLING MONITORING ════════════
   A plot that went from Saringan Anak Bibit to the end of Transplanting in
   15 days or fewer earns an incentive: RM 20 a plot to Rousell Wayne and to
   Florence, whatever the nursery, and RM 50 a plot to that nursery's own
   Field Conductor. The rule — which plots, how they are timed, who earns —
   is shared/shared_cull_incentive.js, and this file does not keep a copy.

   THE PLOTS ARE GONE THROUGH ON WORK MAINTENANCE, AND ONLY PAID HERE. The
   office moved it: *"把culling incentive全部搬到这里 under worker activity
   ... payroll那边要link这里 然后在payroll才会有钱"*. So Worker Activity →
   Culling Monitoring shows the plot, the days, the dates and who earns it,
   carries Add / Remove by hand, and carries the CHECK — and this sheet pays
   the Checked plots and nothing else, at the dates and days they were
   checked at.

   A plot that qualifies and has not been Checked is NAMED under the table,
   with the way to Worker Activity. Capacity held back is never silently
   missing — a claim short of a plot reads exactly like a quiet month — and
   the transplanting sheet above says the same of its own unchecked rows.

   The people are matched to the worker register by name — every word of
   the name here has to be in exactly one register name. A name that finds
   nobody, or two people, is said under the table and is on no claim. */
const CULL_INCENTIVE = window.MJMCullIncentive ? MJMCullIncentive.RULE : { everyPlot: [], ownNursery: [] };
const CULL_PAGE = '../nursery_ops/nursery_ops_maintenance.html?view=cull_incentive';

let cullTransplanted = {};    // plotKey → { plot, dates[] }, every month, from loadTransplantMaps
let cullLedgerRead = false;
let cullPalmsLogs = null;     // MJMPalms logs by unit; null = could not be read
let cullOverrides = [];       // this month's by-hand records (written on Work Maintenance)
let cullChecks = [];          // this month's Checks (written on Work Maintenance)
let cullChecksReady = true;   // false = the Checked table is not there yet

async function loadCullChecks() {
  if (!window.MJMCullIncentive) { cullChecksReady = false; return; }
  /* THE RULE COMES IN WITH THE CHECKS, and it has to: who is paid and how
     much is the office's now, keyed on Settings, and pricing a claim off
     the built-in list while they believe they set the rates is the fault
     this module already has a heading about. It fails open — a database
     without the tables keeps paying exactly what it paid before — so the
     SCREEN is what has to say which rule it is on. */
  const [ov, ck] = await Promise.all([MJMCullIncentive.loadOverrides(_supabase, monthValue()),
                                      MJMCullIncentive.loadChecks(_supabase, monthValue()),
                                      MJMCullIncentive.loadRule(_supabase, monthValue()),
                                      MJMCullIncentive.loadFlowRule && MJMCullIncentive.loadFlowRule(_supabase)]);
  cullOverrides = ov.rows;
  cullChecks = ck.rows;
  cullChecksReady = ck.ready;
  if (!ck.ready) console.warn('[payroll] culling incentive checks not read:', ck.error && (ck.error.message || ck.error));
}

async function loadCullPalms() {
  if (!window.MJMPalms) { cullPalmsLogs = null; return; }
  try {
    await MJMPalms.loadStages(_supabase);     // the office's stage names, best effort
    cullPalmsLogs = await MJMPalms.loadLogs(_supabase);
  } catch (e) {
    console.warn('[payroll] PALMS could not be read for the culling incentive:', (e && e.message) || e);
    cullPalmsLogs = null;
  }
}

/* Every plot of the month, as Work Maintenance sees it, in the nursery picked. */
function _cullAll(secFilter) {
  if (!window.MJMCullIncentive) return [];
  return MJMCullIncentive.plots({ transplanted: cullTransplanted, palms: cullPalmsLogs,
      overrides: cullOverrides, checks: cullChecks, ym: monthValue() })
    .filter(r => !secFilter || inSection(secFilter, r.section));
}

/* What is PAID: counted and Checked. Everything below reads this. */
function cullIncentivePlots(secFilter) { return _cullAll(secFilter).filter(r => r.paid); }

/* What would be paid once somebody Checks it on Work Maintenance. */
function cullIncentiveHeld(secFilter) { return _cullAll(secFilter).filter(r => r.counts && !r.check); }

/* One configured name to one register row — or to nobody, and why. */
function cullWorker(name, person) {
  /* THE RULE LIVES IN shared_cull_incentive.js AND THIS IS NOT A SECOND
     COPY OF IT. The dropdown on Settings offers whatever this resolves to,
     so a name the office picked and a name the claim cannot find would be
     two answers to one question. */
  const m = MJMCullIncentive.resolvePerson
    ? MJMCullIncentive.resolvePerson(Object.assign({ name }, person || {}), workers)
    : MJMCullIncentive.resolveName(name, workers);
  return { w: m.row, clash: m.clash };
}

/* Who is paid what, off a list of PAID plots. With a nursery picked, only
   that nursery's Field Conductor is on it — the other two have nothing here. */
function cullIncentivePay(rows, secFilter) {
  const ok = rows.filter(r => r.paid);
  const out = [];
  CULL_INCENTIVE.everyPlot.forEach(p => out.push({ ...p, rule: 'every', plots: ok }));
  CULL_INCENTIVE.ownNursery
    .filter(p => !secFilter || p.nursery === secFilter)
    .forEach(p => out.push({ ...p, rule: 'own', plots: ok.filter(r => r.section === p.nursery) }));
  return out.map(p => {
    const m = cullWorker(p.name, p);
    return { ...p, known: m.w, clash: m.clash || [], amount: p.plots.length * p.rm,
             // The register's section where it knows them; the FC's own
             // nursery otherwise, so the Monthly Payroll files them somewhere.
             section: (m.w && m.w.section) || p.nursery || '' };
  });
}

/* ONE TABLE, THE PLOT MERGED DOWN ITS OWN PEOPLE. It was two stacked cards —
   the plots with their dates, and under it who they paid — and the office
   read them and said *"这里合起来 不需要分两个 plot, started date, ended
   date, days, person, RM"*.

   They are the same six columns the claim form now carries, for the same
   reason: the incentive is earned ONE PLOT AT A TIME, so the plot is the
   row and the people are lines under it. On this screen the plot's four
   facts — its two days, its duration — ride in the merged cell with it,
   which is what the second table could never show beside a name.

   What came OFF, and where it went rather than being lost:

   - **Rule** (*"Every nursery · RM 20.00 / plot"*). The figure on the line
     IS that rate, one plot at a time, so the column was the same answer
     in words.
   - **Checked plots** — that is the merged Plot cell now.
   - **Checked** (who agreed it, when). The claim form settled this one
     already: the dates, the days and the checker are how the office
     DECIDED, and Worker Activity → Culling Monitoring carries all of them,
     one button away at the top of this very section.
   - **Nursery.** The heading names it whenever a nursery is picked, and a
     column repeating the heading on every row is the same answer twice. It
     comes back as a line under the plot for **All Sections** ONLY, which
     is the one case the heading cannot answer.
   - **No.** The office listed six columns and this was not one of them.

   **EVERY COLUMN IS GIVEN ITS SHARE, which is why the widths are per cent
   where every other table on this page uses pixels.** Unpinned, the slack
   all went to the two DATES — their headings are the longest words on the
   row and auto layout hands the most room to the widest content — so a
   90px date sat in 400px beside a plot squeezed into 131, and the office
   said *"alignment 不对 有些太大有些太小"*. Pinning only the dates MOVES
   the fault rather than fixing it: the surplus then lands on Person, 548px
   for a name, which is the same picture the other way round. Six short
   values cannot fill a table told to be 100% wide, so the surplus has to
   go somewhere; per cent is what spreads it over all six instead of piling
   it on one. Measured at 1,450px and again at 1,100 — the shape holds at
   both, which neither pixel plan did.

   **Auto layout, never table-layout:fixed.** The headings are nowrap, so a
   fixed column narrower than its own heading would have the words run out
   of the cell on a laptop; auto simply grows and .tbl-wrap scrolls.

   And a design note NEVER goes inside the template literal: a comment
   there is shipped markup, and one backtick in it ends the literal. That
   is what happened writing this one, and the page died with
   renderCullIncentive never defined. */
function renderCullIncentive(secFilter) {
  const table = $('cull-inc-plots');
  if (!table) return;
  const secName = s => s === NO_SECTION ? 'No section' : (SECTION_NAME[s] || s);
  const monthTxt = monthLabelFull(monthValue());
  /* THE HEADING IS THE NAME OF THE JOB AND NOTHING ELSE, and the markup is
     where it is written. It went in two steps and the office asked for
     both: "— Checked plots —" came off because every row under this heading
     is Checked by construction (cullIncentivePlots filters on `paid`), so
     the word named a state with no opposite here; then the nursery and the
     month came off because the sheet's own bar says them at the top of the
     page. Nothing writes this heading now. The two empty-state sentences
     below still name the nursery and the month, which is right: those are
     sentences saying what could NOT be found, not a heading. Who checked
     each plot is on Worker Activity, one button away beside this heading,
     and the claim form on paper still signs with the checker. */
  const pd = d => (d && window.MJMPalms) ? MJMPalms.prettyD(d) : (d || '—');

  const rows = cullIncentivePlots(secFilter);
  const pay = cullIncentivePay(rows, secFilter);
  const grand = pay.filter(p => p.known).reduce((s, p) => s + p.amount, 0);

  /* Who each plot paid, and what it paid them — off the same `pay` the claim
     form and the Monthly Payroll read, so a plot cannot pay one figure here
     and another there. A plot that paid NOBODY still keeps its row: it is
     Checked and on no claim line, which is the thing to see. */
  const earners = (plot) => pay.filter(p => p.plots.some(q => q.plot === plot));
  const personCell = (p) => p
    ? `<td class="l" style="font-weight:700;color:var(--text-head);">${esc(p.known ? p.known.full_name : p.name)}${
        p.known ? '' : '<span title="Not found on the worker register — this is not on the salary claim"'
                     + ' style="color:var(--danger,#c0392b);"> &#9888;</span>'}</td>
       <td class="money">${money(p.rm)}</td>`
    : `<td class="l" style="color:var(--text-faint);">Nobody — on no claim line</td>
       <td class="money" style="color:var(--text-faint);">${money(0)}</td>`;

  table.innerHTML = rows.length ? `
    <thead><tr>
      <th class="l" style="width:15%;">Plot</th>
      <th style="width:15%;">Saringan started</th>
      <th style="width:16%;">Transplanting ended</th><th style="width:8%;">Days</th>
      <th class="l" style="width:28%;">Person</th><th style="width:18%;">Incentive (RM)</th>
    </tr></thead>
    <tbody>${rows.map((r) => {
      const who = earners(r.plot);
      const span = Math.max(1, who.length);
      /* The four plot cells are written ONCE, on the first line, and span
         the rest — so the person column reads as a list under the plot
         rather than the plot being repeated beside every name. */
      /* NO "Added by hand" LINE UNDER THE PLOT, and no remark with it. The
         office asked for it off here the same way they asked for it off
         the Work Maintenance tab — *"不用show added by hand,包括 culling
         incentive那里的remark"*, and then again of this sheet. It is the
         same judgement both times: **this table is what is being PAID**,
         and how a plot came to be on it is the deciding, which happens on
         Worker Activity → Culling Monitoring and is still all there — the
         record, its remark, who made it and the button that undoes it.
         A plot added by hand is paid exactly like every other plot, so a
         tag on it is a difference that makes none to the figure beside it.

         The SECTION line stays: that is which nursery the money is coming
         out of, which is a question about the claim and not about how the
         row was decided. */
      const plotCells = `
        <td class="l" rowspan="${span}" style="font-weight:800;color:var(--text-head);vertical-align:middle;">${esc(r.plot)}${
          secFilter ? '' : `<div style="font-size:11px;color:var(--text-muted);font-weight:700;">${esc(r.section || '—')}</div>`}</td>
        <td rowspan="${span}" style="vertical-align:middle;">${pd(r.start)}</td>
        <td rowspan="${span}" style="vertical-align:middle;">${pd(r.end)}</td>
        <td rowspan="${span}" style="font-weight:800;vertical-align:middle;">${r.days == null ? '—' : r.days}</td>`;
      return (who.length ? who : [null]).map((p, k) =>
        `<tr>${k === 0 ? plotCells : ''}${personCell(p)}</tr>`).join('');
    }).join('')}</tbody>
    <tfoot><tr><td class="l" colspan="5">TOTAL INCENTIVE — on the salary claim</td><td>${money(grand)}</td></tr></tfoot>`
    /* NOT CHECKED AND NOT QUALIFIED ARE TWO ANSWERS. A month where no plot
       made the target read as plots waiting for a tick, and the office went
       looking for a Check nobody owed. */
    : (_cullAll(secFilter).some(r => r.counts)
      ? `<tbody><tr><td class="empty">No plot in ${esc(secFilter ? secName(secFilter) : 'any nursery')} has been Checked for ${
        esc(monthTxt)} yet, so nobody is paid this incentive. Plots are gone through on
        <a href="${CULL_PAGE}">Work Maintenance &rarr; Worker Activity &rarr; Culling Monitoring</a>.</td></tr></tbody>`
      : `<tbody><tr><td class="empty">No plot in ${esc(secFilter ? secName(secFilter) : 'any nursery')} qualifies for Culling Monitoring in ${
        esc(monthTxt)}, so nobody is paid this incentive.</td></tr></tbody>`);

  const notes = [];
  if (!window.MJMCullIncentive) notes.push('The Culling Monitoring rule did not load. Reload the page.');
  if (!cullChecksReady) notes.push('The Checked table is not on this database yet, so nothing is paid. '
             + 'Run shared/RUN_ME_cull_incentive_checked.sql once in Supabase.');
  const held = cullIncentiveHeld(secFilter);
  if (held.length) notes.push(`${held.map(r => esc(r.plot)).join(', ')} ${held.length === 1 ? 'qualifies' : 'qualify'} and `
             + `${held.length === 1 ? 'has' : 'have'} not been Checked yet, so ${held.length === 1 ? 'it is' : 'they are'} not paid. `
             + `<a href="${CULL_PAGE}">Check on Work Maintenance &rarr; Worker Activity &rarr; Culling Monitoring</a>.`);
  else if (cullPalmsLogs === null && !rows.length) notes.push('PALMS could not be read, so this sheet cannot say whether any plot is waiting to be Checked.');
  pay.filter(p => !p.known).forEach(p => notes.push(p.clash.length
    ? `${esc(p.name)} matches more than one worker on the register (${p.clash.map(esc).join(', ')}), so ${money(p.amount)} is NOT on the salary claim.`
    : `${esc(p.name)} is not on the worker register, so ${money(p.amount)} is NOT on the salary claim. Add them in Worker System.`));
  $('cull-inc-note').innerHTML = notes.map(t =>
    `<div style="color:var(--danger,#c0392b);font-weight:600;margin-bottom:.25rem;">${t}</div>`).join('');
}

/* ════════════ TRANSPLANTING / SEEDLINGS ════════════ */
const SHEET = {
  transplanting: { table:'transpl-table',  section:'transpl-section',  title:'Transplanting' },
  seedlings:     { table:'seedling-table', section:'seedling-section', title:'Seedlings Collection' },
};

/**
 * The Transplanting claim: workers down the left, the four jobs across the
 * top, capacity and money under each, total earned on the right.
 *
 * The same shape as Work Maintenance's claim (renderMaint) on purpose — one
 * office reads both, and a sheet that answers the same question in a
 * different layout is a sheet somebody has to learn twice.
 *
 * Every figure is the FC Portal's, priced here. What each worker did is
 * theirs; what it comes to is this page's.
 */
/* Transplanting's own ribbon — same shape as Work Maintenance's
   renderMaintGlance(), reading transplantWorkdone() instead of
   maint.why[code].capAll: that function already works out each of the four
   jobs' whole capacity (ticked or not) for whichever section is picked,
   which is the same figure workdoneCell used to price in the column header
   before that header went compact. */
function renderTransplGlance(secFilter) {
  const box = document.getElementById('transpl-glance');
  if (!box) return;
  const workdone = transplantWorkdone(secFilter);
  const rateOf = key => {
    const l = transplantFieldLines().find(x => x.key === key && x.rate != null);
    if (l) return l.rate;
    const r = transplantRate({ work_type: key, jenis: (TRANSPLANT_JOB[key] || {}).jenis });
    return r ? Number(r.rate || 0) : null;
  };
  box.innerHTML = TRANSPLANT_JOBS.map((j, ji) => {
    const cap = workdone[j.key] || 0;
    const rate = rateOf(j.key);
    const wd = rate == null ? null
      : Math.round(cap2(cap) * Math.round(rate * 100000) / 1000) / 100;
    return `<div class="pt-card cat-card cat-${(ji % 4) + 1}">
        <div class="pt-label">${esc(j.label)}</div>
        <div class="pt-val">${capFmt(cap)}</div>
        <div class="pt-wd">Total Workdone (RM) : ${wd == null ? '&mdash;' : money(wd)}</div>
      </div>`;
  }).join('');
}

function renderTransplantClaim() { return withFrozenTranspl(_renderTransplantClaim); }
function _renderTransplantClaim() {
  const secFilter = $('transpl-section').value || '';
  // Before the cards, which read transplantField directly.
  splitTransplantField();
  renderTransplGlance(secFilter);

  /* What was transplanted, plot by plot — drawn from here so it is drawn
     whatever the claim does, including the early return below. A month whose
     records name nobody has no claim lines at all, and that is precisely the
     month somebody needs to see the plots. */
  try { renderTransplantByPlot(secFilter); }
  catch (e) { console.warn('[payroll] the by-plot table could not be drawn:', e); }
  try { renderCullIncentive(secFilter); }
  catch (e) { console.warn('[payroll] the culling incentive could not be drawn:', e); }
  /* The NURSERY THE ROW IS FOR, never the worker's register section: Wisnu
     is filed elsewhere and a Seedling incentive row he was ticked on in
     UNN1 read as nothing Checked under UNN1. Same test the Work
     Maintenance and Loading sheets put to an added job. */
  try { renderCustomJobClaims('transpl', l => !secFilter || inSection(secFilter, _tpSection(l.row.nursery) || l.section),
      secFilter ? (secFilter === NO_SECTION ? 'No section' : (SECTION_NAME[secFilter] || secFilter)) : 'All Sections'); }
  catch (e) { console.warn('[payroll] added jobs could not be drawn:', e); }

  const lines = transplantFieldLines()
    .filter(l => !secFilter || inSection(secFilter, l.section));

  const secName = s => s === NO_SECTION ? 'No section' : (SECTION_NAME[s] || s);
  const sub = $('transpl-sub');
  // Same "Nursery \u00b7 Month" shape Work Maintenance's own sub-line reads \u2014
  // "All Sections" fills the nursery's place when the picker is left on
  // every section at once, since there is then no one nursery to name.
  if (sub) sub.textContent = `${secFilter ? secName(secFilter) : 'All Sections'} \u00b7 ${monthLabelFull(monthValue())}`;

  if (!lines.length) {
    /* Which of the five reasons it is — see transplantEmptyLead. An empty
       sheet that asserts nothing was recorded, when the records are sitting
       in the database with no crew on them, is the office telling a
       conductor his month's work never arrived. */
    const why = transplantSectionNotes(secFilter);
    $('transpl-table').innerHTML = `<tbody><tr><td class="empty">
      ${transplantEmptyLead(secFilter)}
      ${why.map(n => `<div style="color:var(--danger,#c0392b);font-weight:600;
        margin-top:.6rem;text-align:left;">${n}</div>`).join('')}
    </td></tr></tbody>`;
    $('transpl-note').textContent = '';
    return;
  }

  /* One row per person credited, not the whole register. Work Maintenance
     lists everybody because it has a tick sheet to fill in; this sheet has
     nothing to key, so a worker with no transplanting this month is a row of
     dashes nobody needs. */
  const names = [...new Set(lines.map(l => l.worker_name))]
    .sort((a, b) => a.localeCompare(b));
  const knownOf = n => (lines.find(l => l.worker_name === n) || {}).known;
  /* A rate the lines cannot supply is still looked up directly: a nursery can
     have records the claim shows no line for — nobody was credited on them —
     and the Total Workdone row still has to price that work. */
  const rateRowOf = key => {
    const l = lines.find(x => x.key === key && x.rate != null);
    if (l) return { rate: l.rate, unit: l.unit || '' };
    const r = transplantRate({ work_type: key, jenis: (TRANSPLANT_JOB[key] || {}).jenis });
    return r ? { rate: Number(r.rate || 0), unit: r.unit || '' } : null;
  };
  const rateOf = key => { const r = rateRowOf(key); return r ? r.rate : null; };
  /* "RM 0.38 / Bag" — the unit is the Piece Rate screen's own, carried down
     the line with the rate. A rate with no unit is half a rate: nobody can
     check RM 0.38 without knowing what it is 0.38 of. */
  const rateCell = key => {
    const r = rateRowOf(key);
    return r ? rateTxt(r.rate) + (r.unit ? ' / ' + r.unit : '') : '\u2014';
  };
  /* Capacity to two places first, then priced — the same order renderMaint
     uses, so the row on screen multiplies out to the money beside it. */
  /* The share the field divided out… */
  const capWorked = (n, key) => cap2(lines
    .filter(l => l.worker_name === n && l.key === key)
    .reduce((s, l) => s + Number(l.qty || 0), 0));
  /* …and the share being paid on, which is that one unless it has been
     calibrated. Everything downstream — the money, the column total, the
     grand total — is built from THIS, so the sheet goes on multiplying out. */
  const capOf = (n, key) => capPaid('transplanting', secOf(n), n, key, capWorked(n, key));
  const rmOf = (n, key) => {
    const r = rateOf(key);
    if (r == null) return 0;
    return Math.round(capOf(n, key) * Math.round(r * 100000) / 1000) / 100;
  };
  /* The worker's section, which is where an adjustment against them is filed
     — the same key the Monthly Payroll reads it back under. It is the
     register's section where the register knows them, so it does not move
     when somebody changes the section filter above. */
  const secOf  = n => (lines.find(l => l.worker_name === n) || {}).section || '';
  const payOf  = (n, key) => {
    const a = adjOf('transplanting', secOf(n), n, key);
    return a ? Number(a.amount || 0) : rmOf(n, key);
  };
  const earned = n => TRANSPLANT_JOBS.reduce((s, j) => s + payOf(n, j.key), 0);

  const capSum = key => names.reduce((s, n) => s + capOf(n, key), 0);
  const rmSum  = key => names.reduce((s, n) => s + payOf(n, key), 0);
  const grand  = names.reduce((s, n) => s + earned(n), 0);
  const workdone = transplantWorkdone(secFilter);

  // The office's claim form, same four rows as Work Maintenance: the job, the
  // rate it pays, what the whole of it comes to, then Capacity and Total.
  const head = `
    <thead>
      <tr>
        <th rowspan="4" style="width:44px;">No.</th>
        <th rowspan="4" class="l" style="width:165px;">Worker</th>
        ${TRANSPLANT_JOBS.map(j => `<th colspan="2">${esc(j.label)}</th>`).join('')}
        <th rowspan="4" style="width:120px;">Subtotal (RM)</th>
      </tr>
      <tr>${TRANSPLANT_JOBS.map(j =>
        `<th colspan="2" style="font-weight:600;font-size:12px;">${esc(rateCell(j.key))}</th>`).join('')}</tr>
      <tr>${TRANSPLANT_JOBS.map(j =>
        workdoneCell(workdone[j.key] || 0, rateOf(j.key), rmSum(j.key), { compact: true })).join('')}</tr>
      <!-- Worker is bounded (above) so the job columns sit beside it instead
           of at the far end of whatever space Worker didn't use, and each
           group's Capacity column beyond the first is a bit wider than it
           needs — centred text-align spends that extra width as space on
           both sides, which is what reads as a gap before the NEXT group
           starts. Same fix, same reasoning, as Work Maintenance's own
           table. -->
      <tr>${TRANSPLANT_JOBS.map((j, i) =>
        `<th style="width:${i ? 112 : 90}px;">Capacity</th><th style="width:110px;">Total (RM)</th>`).join('')}</tr>
    </thead>`;

  const body = names.map((n, i) => `
    <tr>
      <td style="color:var(--text-faint);">${i + 1}</td>
      <td class="l" style="font-weight:700;color:var(--text-head);">${esc(n)}${
        knownOf(n) ? '' : '<span title="Not on the worker register — add them in Worker System, or the claim cannot pay this" style="color:var(--danger,#c0392b);"> &#9888;</span>'}${
        calibrationLine(capCalibrationOf('transplanting', secOf(n), n,
                                         TRANSPLANT_JOBS.map(j => j.key), (k) => capWorked(n, k)), 'cap')}${
        calibrationLine(calibrationOf('transplanting', secOf(n), n,
                                      TRANSPLANT_JOBS.map(j => j.key), (k) => rmOf(n, k)))}</td>
      ${TRANSPLANT_JOBS.map(j => {
        const c = capOf(n, j.key);
        return capCell('transplanting', 'transpl', secOf(n), n, j.key, capWorked(n, j.key))
             + earnedCell('transplanting', 'transpl', secOf(n), n, j.key,
                          j.label, c ? rmOf(n, j.key) : 0);
      }).join('')}
      <td class="money">${money(earned(n))}</td>
    </tr>`).join('');

  const foot = `
    <tfoot><tr>
      <td colspan="2">Grand Total</td>
      ${TRANSPLANT_JOBS.map(j =>
        `<td>${capFmt(capSum(j.key))}</td><td>${money(rmSum(j.key))}</td>`).join('')}
      <td>${money(grand)}</td>
    </tr></tfoot>`;

  $('transpl-table').innerHTML = head + `<tbody>${body}</tbody>` + foot;
  try { decorateJobTable($('transpl-table'), TRANSPLANT_JOBS.map(j => j.key), TRANSPLANT_JOBS.map((_, i) => (i % 4) + 1)); } catch (_) {}

  /* Anything that would make the claim short is said FIRST, because a claim
     missing work looks exactly like a quiet month. */
  const notes = [];
  /* A record with nobody on it, and work whose money is filed under another
     circle. Both make THIS sheet short, and both are just as true when there
     are rows as when there are none — see transplantSectionNotes. */
  transplantSectionNotes(secFilter).forEach(n => notes.push(n));
  const unknown = names.filter(n => !knownOf(n));
  if (unknown.length) {
    const held = unknown.reduce((s, n) => s + earned(n), 0);
    notes.push(`${money(held)} of this is NOT in the salary claim — ${unknown.map(esc).join(', ')} `
             + `${unknown.length === 1 ? 'is' : 'are'} not on the worker register. `
             + 'Add them in Worker System, or correct the spelling there.');
  }
  /* Two rates the job's word cannot choose between. Named, because the
     alternative is paying one of them and never knowing which. */
  Object.entries(transplantRateClash).forEach(([key, descs]) => {
    const j = TRANSPLANT_JOBS.find(x => x.key === key);
    if (!j || !capSum(key)) return;
    notes.push(`${esc(j.label)} matches more than one piece rate — ${descs.map(esc).join(' and ')} `
             + '— so it prices at nothing. Retire the one you do not use, or rename it.');
  });
  const clashed = new Set(Object.keys(transplantRateClash));
  const unpriced = TRANSPLANT_JOBS.filter(j =>
    capSum(j.key) > 0 && rateOf(j.key) == null && !clashed.has(j.key));
  if (unpriced.length) {
    notes.push(`No piece rate set for ${joinAnd(unpriced.map(j => esc(j.label)))} — add it under `
             + 'Piece Rate, used for Transplanting. Until then that work prices at nothing.');
  }
  /* Every note left here is a fault, so every one is red. The last used to be
     a paragraph explaining the arithmetic, and it was the one printed plain —
     which meant the styling said "this last one is just for information" about
     whatever note happened to end up last once that paragraph went. */
  $('transpl-note').innerHTML = notes.map(t =>
    `<div style="color:var(--danger,#c0392b);font-weight:600;margin-bottom:.25rem;">${t}</div>`
  ).join('');
}

function renderEntries(category) {
  const cfg = SHEET[category];
  const sheet = { transplanting: 'transpl', seedlings: 'seedling', other: 'other' }[category];
  // The section picker changes which scope is being asked about, and this is
  // where a change to it lands.
  try { renderVerifyBar(sheet); } catch (_) {}
  const locked = sheetLocked(sheet);
  /* By its own mark, not by being the first primary button on the bar:
     Transplanting now has the claim-form download beside Add Entry, and the
     first-primary rule would have greyed the download in a closed month and
     left Add Entry live. */
  const addBtn = document.querySelector(`#sub-${sheet} .bar-actions [data-add]`);
  if (addBtn) { addBtn.disabled = locked; addBtn.title = locked ? 'This month is closed.' : ''; }
  const secFilter = $(cfg.section).value || '';
  /* "Nursery · Month", the same shape every sheet's sub-line reads now —
     Transplanting sets its own (renderTransplantClaim, called below for
     that category), so only Seedlings Collection and Others need it here. */
  if (sheet !== 'transpl') {
    const subEl = $(sheet + '-sub');
    if (subEl) {
      const secName = s => s === NO_SECTION ? 'No section' : (SECTION_NAME[s] || s);
      subEl.textContent = `${secFilter ? secName(secFilter) : 'All Sections'} · ${monthLabelFull(monthValue())}`;
    }
  }
  const list = entries
    .filter(e => e.category === category)
    .filter(e => !secFilter || inSection(secFilter, e.section))
    .sort((a, b) => String(a.work_date || '').localeCompare(String(b.work_date || '')) || a.id - b.id);

  /* Transplanting's own claim is the matrix above; this table is only what
     somebody keyed by hand, and it stays out of the way when there is none. */
  if (category === 'transplanting') {
    renderTransplantClaim();
    const wrap = $('transpl-keyed-wrap');
    if (wrap) wrap.classList.toggle('hidden', !list.length);
    if (!list.length) { $('transpl-keyed-table').innerHTML = ''; return; }
  }
  /* Loading Seedlings' own claim is renderLoading(), reading the DO records
     above — this table is the OLDER manual Seedlings Collection sheet, kept
     for whatever was keyed under it before the automatic one existed. Same
     "stays out of the way when there is none" rule as Transplanting's. */
  if (category === 'seedlings') {
    const wrap = $('seedling-keyed-wrap');
    if (wrap) wrap.classList.toggle('hidden', !list.length);
    if (!list.length) { $('seedling-table').innerHTML = ''; return; }
  }

  const tableId = category === 'transplanting' ? 'transpl-keyed-table' : cfg.table;
  const wName = id => (workers.find(w => w.id === id) || {}).full_name || '—';
  const rows = list.length ? list.map((e, i) => `
    <tr>
      <td style="color:var(--text-faint);width:44px;">${i + 1}</td>
      <td>${e.work_date ? fmtDay(e.work_date) : '—'}</td>
      <td class="l" style="font-weight:700;color:var(--text-head);">${esc(wName(e.worker_id))}</td>
      <td>${esc(e.section || '—')}</td>
      <td class="l">${esc(e.job_desc || '—')}</td>
      <td>${num(e.qty)}${e.unit ? ' ' + esc(e.unit) : ''}</td>
      <td>${rateTxt(e.rate)}</td>
      <td class="money">${money(e.amount)}</td>
      <td class="r" style="white-space:nowrap;">
        ${locked ? '<span style="color:var(--text-faint);font-size:11px;font-weight:800;">🔒 Closed</span>' : `
        <button class="btn btn-sm" onclick="openEntry('${category}',${e.id})">Edit</button>
        <button class="btn btn-sm btn-danger" onclick="removeEntry(${e.id})">Del</button>`}
      </td>
    </tr>`).join('')
    : `<tr><td colspan="9" class="empty">Nothing keyed for ${monthLabelFull(monthValue())} yet.</td></tr>`;

  const total = list.reduce((s, e) => s + Number(e.amount || 0), 0);
  $(tableId).innerHTML = `
    <thead><tr>
      <th style="width:44px;">No.</th><th style="width:110px;">Date</th><th class="l">Worker</th>
      <th style="width:90px;">Section</th><th class="l">Job</th><th style="width:130px;">Quantity</th>
      <th style="width:110px;">Rate</th><th style="width:120px;">Amount</th><th style="width:140px;"></th>
    </tr></thead>
    <tbody>${rows}</tbody>
    ${list.length ? `<tfoot><tr><td class="l" colspan="7">TOTAL — ${esc(monthLabelFull(monthValue()))}</td>
       <td>${money(total)}</td><td></td></tr></tfoot>` : ''}`;
}

const fmtDay = d => {
  const t = String(d || '');
  const m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]} ${MONTHS_SHORT[+m[2]-1]}` : t;
};

let editEntryId = null, entryCategory = null;
function openEntry(category, id) {
  /* Which Module Assess Control page decides whether this may be keyed. One per sheet;
     a sheet answering to another sheet's tick would grant access nobody
     granted. */
  const page = { transplanting: 'transpl', seedlings: 'seedling', other: 'other' }[category]
            || 'seedling';
  if (!mayDo(page, 'manage',
      'You do not have permission to key in this work. Ask an admin to grant it in Module Assess Control.')) return;
  /* A closed month refuses here as well as hiding its buttons: the buttons are
     what somebody sees, this is what actually stops the write. */
  if (!lockAllows(page)) return;
  if (!_tablesOk) { alert('Set the database up first — see the notice at the top.'); return; }
  const e = id ? entries.find(x => x.id === id) : null;
  editEntryId = e ? e.id : null;
  entryCategory = category;
  $('entry-modal-title').textContent = (e ? 'Edit ' : 'Add ') + SHEET[category].title + ' Entry';

  fillSectionSelect($('ef-section'), false, e?.section || $(SHEET[category].section).value || 'BNN');
  $('ef-section').onchange = fillEntryWorkers;
  fillEntryWorkers(e?.worker_id);

  // Jobs for this sheet: its own category plus any left unassigned.
  const pool = rates.filter(r => r.active !== false && (!r.category || r.category === category));
  $('ef-rate').innerHTML = pool.length
    ? pool.map(r => `<option value="${r.id}">${esc(r.job_desc)}${r.unit ? ' (' + esc(r.unit) + ')' : ''} — ${rateTxt(r.rate)}</option>`).join('')
    : '<option value="">— no job set up under Piece Rate —</option>';
  if (e && e.rate_id) $('ef-rate').value = e.rate_id;

  $('ef-date').value   = e?.work_date || new Date().toISOString().slice(0, 10);
  $('ef-qty').value    = (e && e.qty != null) ? e.qty : '';
  $('ef-remark').value = e?.remark || '';
  onEntryQtyChange();
  $('entry-modal').classList.add('open');
}

function fillEntryWorkers(selectedId) {
  const sec = $('ef-section').value;
  const pool = workers.filter(w => w.active !== false && (w.section || '') === sec);
  $('ef-worker').innerHTML = pool.length
    ? pool.map(w => `<option value="${w.id}">${esc(w.full_name)}${w.role ? ' — ' + esc(w.role) : ''}</option>`).join('')
    : '<option value="">— no active worker in this section —</option>';
  if (selectedId) $('ef-worker').value = selectedId;
}

function currentEntryRate() { return rates.find(r => String(r.id) === String($('ef-rate').value)) || null; }
function onEntryJobChange() { onEntryQtyChange(); }
function onEntryQtyChange() {
  const r = currentEntryRate();
  const qty = parseFloat($('ef-qty').value) || 0;
  $('ef-amount').value = r ? (qty * Number(r.rate || 0)).toFixed(2) : '0.00';
}

async function saveEntry() {
  /* Asked again at the save, not only when the form opened: a month can close
     while somebody has the form up, and the last word has to be here. */
  const page = { transplanting: 'transpl', seedlings: 'seedling', other: 'other' }[entryCategory]
            || 'seedling';
  if (!lockAllows(page)) return;
  const workerId = $('ef-worker').value;
  const r = currentEntryRate();
  if (!workerId) { alert('Pick a worker. Add one under Worker System if the section is empty.'); return; }
  if (!r) { alert('Pick a job. Add one under Piece Rate first.'); return; }
  const qtyRaw = ($('ef-qty').value ?? '').trim();
  if (qtyRaw === '') { alert('Enter the quantity.'); return; }
  const qty = Math.max(0, parseFloat(qtyRaw) || 0);

  const row = {
    month:     monthValue(),
    category:  entryCategory,
    section:   $('ef-section').value,
    worker_id: Number(workerId),
    rate_id:   r.id,
    job_desc:  r.job_desc,          // snapshot — the job may be renamed later
    unit:      r.unit || null,
    work_date: $('ef-date').value || null,
    qty,
    rate:      Number(r.rate || 0), // snapshot — the rate may change later
    amount:    Math.round(qty * Number(r.rate || 0) * 100) / 100,
    remark:    $('ef-remark').value.trim() || null
  };
  $('ef-save').disabled = true;
  try {
    let error;
    if (editEntryId) ({ error } = await _supabase.from('mjmnpayroll_work_entries').update(row).eq('id', editEntryId));
    else { row.created_by = userEmail || null; ({ error } = await _supabase.from('mjmnpayroll_work_entries').insert(row)); }
    if (error) throw error;
    closeModal('entry-modal');
    await loadEntries();
    refreshPayrollTab();
  } catch (e) {
    alert('Could not save the entry.\n\n' + (e.message || e));
  } finally { $('ef-save').disabled = false; }
}

async function removeEntry(id) {
  const e = entries.find(x => x.id === id);
  const page = { transplanting: 'transpl', seedlings: 'seedling', other: 'other' }[e && e.category]
            || 'seedling';
  if (!lockAllows(page)) return;
  if (!confirm('Delete this entry?')) return;
  const { error } = await _supabase.from('mjmnpayroll_work_entries').delete().eq('id', id);
  if (error) { alert('Could not delete: ' + error.message); return; }
  await loadEntries();
  refreshPayrollTab();
}

/* ════════════ WORK MAINTENANCE (mirrored from Nursery Operation) ════════════
   The maintenance module divides a plot's quantity among the workers ticked
   on that row, then pays it at that work type's piece rate. Repeat that here
   so the two always show the same figures. */
/* `unit` is what the rate is PER, printed under the work's name on the claim
   form — "RM 0.01 / Bag". The maintenance module's rate table is
   (nursery, work_type, rate) and carries no unit, and all four of these are
   paid per polybag, so it is named here rather than invented at the point of
   printing. A work paid by something else gets its own word here.

   `mark` is for matching a Piece Rate row filed under "Work Maintenance" —
   see maintRateCode() below — to one of these four. Chosen so no one job's
   text can match another's, the same rule TRANSPLANT_JOBS' own marks
   follow. */
const MAINT_TYPES = [
  { code:'pd',       label:'P & D Spraying', unit:'Bag', jenis:'Penyemburan racun kulat dan serangga',
    mark:['p&d', 'serangga'] },
  { code:'manuring', label:'Manuring',       unit:'Bag', jenis:'Membaja',
    mark:['manuring', 'membaja'] },
  { code:'weeding',  label:'Weeding',        unit:'Bag', jenis:'Merumput',
    mark:['weeding', 'merumput'] },
  { code:'interrow', label:'Interrow Spray', unit:'Bag', jenis:'Meracun rumput secara selingan',
    mark:['interrow', 'selingan'] },
  /* jenis: null on purpose. This job is not sourced from
     nops_maint_field_records at all — no record ever carries
     jenis === null, so maintTotals' own MAINT_TYPES.forEach loop safely
     no-ops for this code, and the capacity it actually prices is added
     separately, straight after that loop, from shared_do_records — see
     the comment there for why. mark/label/unit still work exactly as the
     other four's do, for the Piece Rate screen and every claim/PDF/ribbon
     line that iterates MAINT_TYPES generically. */
  { code:'loading_seedlings', label:'Loading Seedlings', unit:'Bag', jenis:null,
    mark:['loading seedling', 'pemunggahan', 'muat anak benih', 'memunggah anak benih'] }
];

/* The one MAINT_TYPES job this module also gives its own tab — see
   renderLoading() below. It is still read out of the SAME maintTotals()
   pass as the other four; this is a second screen onto it, not a second
   source for it. */
function loadingJob() { return MAINT_TYPES.find(t => t.code === 'loading_seedlings'); }

/* The jobs the Work Maintenance SHEET draws — its glance cards, its table,
   its notes and its PDF. Loading Seedlings came off that screen at the
   office's own ask ("Remove the loading seedlings column in work
   maintenance but make it to the tab named Loading Seedlings") and shows on
   its own tab alone — renderLoading() / downloadLoadingPDF(), which were
   already a complete second screen onto the same sheet. NOTHING ABOUT THE
   MONEY MOVED: maintTotals() still prices loading_seedlings, the Monthly
   Payroll still pays it inside its Maintenance figure (its earnedAfterAdj
   deliberately iterates MAINT_TYPES), and buildMaintSnapshot() still
   freezes all five under the ONE 'maint' verification — verifying Work
   Maintenance closes Loading Seedlings with it, exactly as before. This
   list is about what the Work Maintenance screen SHOWS, never about what
   the sheet pays, so its Subtotal column adds up the four columns beside
   it rather than quoting a five-job figure its own rows cannot explain. */
const MAINT_SHEET_TYPES = MAINT_TYPES.filter(t => t.code !== 'loading_seedlings');

/* ── A Work Maintenance row on the Piece Rate screen, actually linked ──────
   mjmnpayroll_piece_rates (this screen) carries no field naming which of
   the four jobs a row prices, unlike MAINT_TYPES' own jenis — job_desc is
   free text an office types ("P&D Spraying", "P & D Spraying", …), so it is
   matched the same way transplantRate() matches a Transplanting row: by
   mark, and nothing guessed between two candidates.

   The nursery side is the Pre Nursery / Main Nursery split
   shared_worker_locations.js already draws for every other nursery-shaped
   grouping on this page (it is loaded here already) — RATE_GROUPS' own
   PN/MN codes line up with it exactly, so a row filed under "PN — Pre
   Nursery" reaches Pre Nursery's claim and one filed under "MN — Main
   Nursery" reaches Batu Niah/Ulu Niah 1/Ulu Niah 2's. Machinery and an
   ungrouped row reach no Work Maintenance nursery and are left alone. */
function _maintMarkNorm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
function maintRateCode(jobDesc) {
  const d = _maintMarkNorm(jobDesc);
  const hits = MAINT_TYPES.filter(t => (t.mark || []).some(m => d.includes(_maintMarkNorm(m))));
  return hits.length === 1 ? hits[0].code : null;
}
function maintRateGroupOf(groupCode) {
  return (groupCode === 'PN' || groupCode === 'MN') ? groupCode : null;
}
function maintRateNurseryGroup(nursery) {
  const loc = (typeof MJMWorkerLocations !== 'undefined') ? MJMWorkerLocations.locationOf(nursery) : null;
  return (loc && loc.key === 'pre') ? 'PN' : 'MN';
}
/* Whether THIS row is the one unambiguous rate for its job and nursery
   group — read both to price the claim (maintRateFromSettings) and to say,
   on the Piece Rate screen itself, whether a row filed under Work
   Maintenance does anything (renderRates()). */
function maintRateIsLinked(r) {
  if (r.category !== 'maintenance' || r.active === false) return false;
  const code = maintRateCode(r.job_desc), group = maintRateGroupOf(r.group_code);
  if (!code || !group) return false;
  const rivals = rates.filter(x => x.id !== r.id && x.active !== false && x.category === 'maintenance'
    && maintRateCode(x.job_desc) === code && maintRateGroupOf(x.group_code) === group);
  return rivals.length === 0;
}
/* The rate this screen gives one of the four jobs for one nursery, or null
   when nothing here unambiguously prices it. */
function maintRateFromSettings(nursery, code) {
  const wantGroup = maintRateNurseryGroup(nursery);
  const hits = rates.filter(r => maintRateIsLinked(r) && maintRateCode(r.job_desc) === code
    && maintRateGroupOf(r.group_code) === wantGroup);
  return hits.length === 1 ? Number(hits[0].rate || 0) : null;
}
/* The rate a Work Maintenance claim actually prices a job at: this screen's
   Piece Rate when it unambiguously names one, else nops_maint_piece_rates
   (Nursery Operation → Work Maintenance → Setting → Piece Rate) — so a
   nursery or job not yet filed here keeps pricing exactly as it always
   has. The one function both call sites (maintLiveView, Monthly Payroll's
   own Work Maintenance total) read, so the two cannot price the same job
   differently. */
function maintRateOf(nursery, code) {
  const fromSettings = maintRateFromSettings(nursery, code);
  return fromSettings != null ? fromSettings : (maint.rates[nursery] || {})[code];
}

/* The rate as the claim form writes it: "RM 0.01 / Bag", or a dash where no
   rate has been set. */
function maintRateTxt(t, rate) {
  if (rate == null) return '\u2014';
  return rateTxt(rate) + (t.unit ? ' / ' + t.unit : '');
}

/* WHY A COLUMN IS EMPTY.

   A column of dashes on this claim looks exactly like a month nobody worked,
   and it is reached five different ways — the work records for that job not
   arriving, their plots not resolving to this nursery, the Worker Record's
   ticks not being there, the ticks naming somebody the claim has no row for,
   or the batch-report ledger not having loaded so every row with no keyed
   quantity reads nought. Four of those are faults and one is a quiet month,
   and until this they all printed the same dash.

   So every column is counted as it is built, and renderMaint() says which of
   the five it is. This runs inside maintTotals rather than beside it because
   a second pass over the same records is a second chance to disagree with the
   figure it is explaining. */
/* A MONTH KEEPS ITS OWN WORK RECORDS, AND THIS CLAIM IS A READER OF THAT LIST.

   nops_maint_records is ONE list for the whole system and every row carries
   _month. The Work Maintenance page asks for it in all three of its readers
   -- renderRecords, payrollRowsFor and applyFieldRecords -- through
   _recInMonth, which is EXACT.

   This claim is the fourth reader and it never asked. So it summed every
   month at once: UNN 1 weeding read 191,515 against the 183,996 on its own
   Worker Record, the difference being one U18 row stamped Aug 2026 that
   September has no business counting. It was invisible while no other month
   held a CHECKED row, and the moment one did it walked onto the claim.

   SHARED RULE with _recInMonth in nursery_ops/plot_maintenance_script.js.
   EXACT on purpose: a row with no month answers NO month rather than every
   month, because the alternative was tried and put every old row into every
   month at once. Rows it turns away are counted and said below, never
   dropped in silence. */
function _maintInMonth(r, m) { return !!r && r._month === m; }

function maintTotals(nursery, month, ym) {
  const wkYm = ym || monthValue();
  const wk = maintClaimNames(nursery, wkYm);
  const per = {};                       // worker → { code: capacity }
  wk.forEach(w => { per[w] = {}; MAINT_TYPES.forEach(t => per[w][t.code] = 0); });
  const why = {};
  maint.why = why;
  /* The field's own answer, paired here. Used where the Worker Record has
     saved no tick for a row — a tick made or corrected in the office ALWAYS
     wins, the same order of precedence the office itself applies, so a
     conductor's correction is never undone by the record it corrected. */
  const fld = maintFieldCredits(nursery, month, wk);
  maint.fieldUnmatched = fld.unmatched;
  let fromField = 0;

  MAINT_TYPES.forEach(t => {
    /* This job's own columns. A tick under a name the job's list does not
       hold is not paid here, exactly as it has no column on the sheet. */
    const wk = maintJobNames(nursery, wkYm, t.code);
    const store = maint.ticks[`${nursery}_${month}_${t.code}`] || {};
    const d = why[t.code] = {
      label: t.label,
      rows: 0,          // work records for this job in this nursery
      ticked: 0,        // of those, rows with a tick this claim can use
      paid: 0,          // of those, rows that carried a capacity
      /* Every record's capacity, ticked or not — the whole of the work done
         on this job in this nursery, which is what "Total Workdone" prices.
         Deliberately NOT the sum of the workers' columns: those are shares
         of the rows somebody was ticked on, and a row with nobody ticked
         still happened. The gap between the two is work nobody is being
         paid for, and the claim says so under the total. */
      capAll: 0,
      noCap: 0,         // ticked, but the quantity came to nothing
      unchecked: 0,     // rows the office has not settled, so held back
      uncheckedCap: 0,  // and what they come to, so the holding is visible
      otherMonth: 0,    // rows of this nursery and job that belong to another month
      noMonth: 0,       // rows carrying no month at all, so they answer to none
      stray: new Set(), // tick names with no row on this claim
      orphanTicks: 0,   // ticks against a record id this month's list has not got
      fromField: 0,     // rows priced from the field because nothing was saved
      noTaker: new Set(),// the field answered, and nobody it named has a row here
      tickRows: Object.keys(store).length
    };
    const seen = new Set();
    /* ONLY A CHECKED ROW REACHES THE CLAIM.
       Checked is the office saying it has been through the row and agreed it,
       and that is now the one thing that sends it here. A row still being
       worked on — a quantity the ledger is still moving, a date somebody is
       about to correct — stays in the Work Maintenance record where it can be
       changed, and arrives the moment it is ticked.

       It replaces the other way round, where the PAYROLL's lock reached back
       and froze the maintenance record. That put the decision at the wrong
       end: the office had to settle a whole month's claim to settle one row,
       and until they did, every row was already being priced. */
    maint.records
      .filter(r => r.jenis === t.jenis && (r.__nursery === nursery))
      .forEach(r => {
        /* THIS MONTH ONLY. Counted first, so a row turned away here is
           reported rather than quietly missing -- the same reason an
           unchecked row is counted below. */
        if (!_maintInMonth(r, month)) {
          if (!r._month) d.noMonth++; else d.otherMonth++;
          return;
        }
        if (!r.checked) {
          /* Counted and said, never silently dropped. Capacity that leaves a
             claim without a word is the thing this file is most careful
             about — it reads exactly like a quiet month. */
          d.unchecked++;
          d.uncheckedCap += PlotMovement.recQty(r).value || 0;
          return;
        }
        d.rows++;
        const cells = store[r.id] || {};
        seen.add(String(r.id));
        let ticked = wk.filter(w => cells[w]);
        /* Nothing saved against this row — fall back to what the field said.
           Only when the office has said NOTHING: an empty cell is a question
           nobody has answered, while a cell with anything in it has been
           answered and stands. */
        if (!ticked.length && !Object.keys(cells).length && (fld.credits[r.id] || []).length) {
          ticked = fld.credits[r.id].filter(w => wk.includes(w));
          if (ticked.length) { d.fromField++; fromField++; }
        }
        (fld.noTaker[r.id] || []).forEach(nm => d.noTaker.add(nm));
        // Somebody ticked on the Worker Record who has no row here — their
        // share of the plot goes missing, quietly, unless it is said.
        Object.keys(cells).forEach(name => {
          if (cells[name] && !wk.includes(name)) d.stray.add(name);
        });
        /* Same quantity the Work Maintenance record list shows: whatever was
           keyed on the row, and when nothing was keyed, the batch report's
           closing balance for that plot, batch and work date. Reading r.qty
           alone left every FC-saved record at nought, so a plot with four
           workers ticked still paid RM 0.00.

           Read BEFORE the tick test, because Total Workdone counts the work,
           and whether anybody was ticked on it is a separate question. */
        const cap = PlotMovement.recQty(r).value || 0;
        d.capAll += cap;
        if (!ticked.length) return;
        d.ticked++;
        if (!cap) { d.noCap++; return; }
        d.paid++;
        const share = cap / ticked.length;
        ticked.forEach(w => { per[w][t.code] += share; });
      });
    // Ticks filed against a record this month's list does not hold — the
    // Worker Record shows them, and nothing here can price them.
    Object.keys(store).forEach(id => {
      if (!seen.has(String(id)) && Object.values(store[id] || {}).some(Boolean)) d.orphanTicks++;
    });
  });
  maint.fromField = fromField;

  // Loading Seedlings — see MAINT_TYPES' entry for why this is a separate
  // pass rather than another case inside the loop above: the source is
  // shared_do_records, not nops_maint_field_records, so there is no jenis
  // to filter on and no Checked freeze to wait for (a DO's total_qty is a
  // measured fact already). worked_by_by_nursery is the single source of
  // truth for the tick too — written here and nowhere else, same column
  // both nursery_ops' own Loading Seedlings tab and the DO Signing phone
  // app (Mobile repo) read and write, so the three cannot disagree about
  // who was ticked the way a second, separate tick table could.
  {
    const code = 'loading_seedlings';
    const d = why[code] = {
      label: 'Loading Seedlings',
      rows: 0, ticked: 0, paid: 0, capAll: 0, noCap: 0,
      unchecked: 0, uncheckedCap: 0, otherMonth: 0, noMonth: 0,
      stray: new Set(), orphanTicks: 0, fromField: 0, noTaker: new Set(), tickRows: 0
    };
    const wantYm = ym || monthValue();
    const wkLoad = maintJobNames(nursery, wantYm, code);
    (maint.doRecords || []).forEach(do_ => {
      if (!_doIsLoadingWork(do_)) return; // a CAL- correction or a cancelled DO loaded no lorry
      if (String(do_.delivery_date || '').slice(0, 7) !== wantYm) {
        if (!do_.delivery_date) d.noMonth++; else d.otherMonth++;
        return;
      }
      // Paid to the gang that carried it (MJMMaintPlots.doLoaderQty), which
      // is the plot nursery gang unless it is unticked and another is.
      const qty = MJMMaintPlots.doLoaderQty(do_, nursery, maintDoLines(do_));
      if (!qty) return; // this DO was not this nursery gang's
      d.rows++;
      d.tickRows++;
      d.capAll += qty;
      const cells = (do_.worked_by_by_nursery || {})[nursery] || [];
      const ticked = wkLoad.filter(w => cells.includes(w));
      cells.forEach(name => { if (!wkLoad.includes(name)) d.stray.add(name); });
      if (!ticked.length) return;
      d.ticked++;
      d.paid++;
      const share = qty / ticked.length;
      ticked.forEach(w => { per[w][code] += share; });
    });
  }

  return per;
}

/* A DO counts as loading work only when it is a real customer collection.
   A CAL- DO is a stock correction — no lorry was loaded — and a DO
   cancelled through its remark ([CANCELLED]) is as cancelled as one whose
   status says so. Without this, August 2026's 125,110 CAL- seedlings sat
   on this claim as loadable capacity while the Sales Listing read none.

   SHARED RULE — the Sales Listing (runSalesListing in
   operation/operation_reports.html) and the Worker Activity sheet's own
   copy (_doIsLoadingWork in nursery_ops/plot_maintenance_script.js) apply
   the same line rule. Change one, change the others. */
function _doIsLoadingWork(d) {
  if (!d) return false;
  if (d.status === 'Cancelled' || (d.remark && d.remark.includes('[CANCELLED]'))) return false;
  if (/^CAL-/i.test(d.do_number || '')) return false;
  return true;
}

/* The qty one DO contributed to ONE nursery — a DO's five item rows can
   span more than one (see DoSigning.jsx's own nurseriesOfDO in the Mobile
   repo, same reasoning). Resolved through MJMMaintPlots the same way every
   other plot on this claim already is, rather than a second plot list.
   A single-line DO whose per-line qty was never keyed reads the DO's own
   total instead — the Sales Listing's fallback, so the same DO is the same
   quantity on both screens. */
/* The same lines as maintDoQtyForNursery, each with the nursery its plot is
   in -- what doLoaderQty divides between the gangs. */
function maintDoLines(do_) {
  let filled = 0;
  for (let i = 1; i <= 5; i++) if (String(do_[`plot_${i}`] || '').trim()) filled++;
  const out = [];
  for (let i = 1; i <= 5; i++) {
    const plot = do_[`plot_${i}`];
    if (!plot) continue;
    let q = Number(do_[`qty_${i}`]) || 0;
    if (!q && filled === 1) q = Number(do_.total_qty) || 0;
    out.push({ nursery: MJMMaintPlots.nurseryOfPlot(plot, maint.plotIndex), qty: q });
  }
  return out;
}

function maintDoQtyForNursery(do_, nursery) {
  let filled = 0;
  for (let i = 1; i <= 5; i++) if (String(do_[`plot_${i}`] || '').trim()) filled++;
  let qty = 0;
  for (let i = 1; i <= 5; i++) {
    const plot = do_[`plot_${i}`];
    if (!plot) continue;
    if (MJMMaintPlots.nurseryOfPlot(plot, maint.plotIndex) === nursery) {
      let q = Number(do_[`qty_${i}`]) || 0;
      if (!q && filled === 1) q = Number(do_.total_qty) || 0;
      qty += q;
    }
  }
  return qty;
}

/* The five, in the order they break the chain: no records, no ticks, ticks on
   records this list has not got, ticks on names this claim has no row for, and
   a quantity that came to nothing. Said per work type, and only about the ones
   that actually came to nought — a column that paid needs no explanation. */
/* "a, b and c" — a list read out loud, not a machine's comma run. */
function joinAnd(list) {
  if (list.length <= 1) return list[0] || '';
  return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
}

/* Returns WHY, without naming the work — renderMaint puts the names on,
   because four columns empty for the same reason is one sentence, not four
   that differ only in the word at the front. */
function maintWhyEmpty(code) {
  const d = (maint.why || {})[code];
  if (!d) return '';
  if (d.paid) return '';
  if (!d.rows) {
    /* Rows exist, none of them Checked: a different thing entirely from no
       work at all, and the one the office can fix in a press. */
    if (d.unchecked) {
      return `${d.unchecked} work record${d.unchecked === 1 ? '' : 's'}, none ticked Checked — `
           + `tick them in Work Maintenance and ${d.unchecked === 1 ? 'it prices' : 'they price'} here.`;
    }
    return `no work record for this job in this nursery this month.`;
  }
  if (!d.ticked && d.noTaker.size) {
    return `recorded in the field, but credited only to ${[...d.noTaker].join(', ')}, `
         + `who ${d.noTaker.size === 1 ? 'has' : 'have'} no row on this claim — so there is nobody `
         + 'to pay it to.';
  }
  if (!d.ticked && !d.tickRows) {
    return `${d.rows} work record${d.rows === 1 ? '' : 's'}, nobody ticked on the Worker `
         + 'Record and nothing recorded in the field against them — tick who did the work in Work '
         + 'Maintenance and it prices here.';
  }
  if (!d.ticked && d.orphanTicks) {
    return `${d.orphanTicks} tick${d.orphanTicks === 1 ? ' sits' : 's sit'} on the Worker `
         + 'Record against work records this month no longer has — open Work Maintenance\u2019s Worker '
         + 'Record for this month and tick them again.';
  }
  if (!d.ticked && d.stray.size) {
    return `the only names ticked are ${[...d.stray].join(', ')}, who have no row on this `
         + 'claim — file them under this nursery in Worker System, or correct the spelling.';
  }
  if (!d.ticked) {
    return `${d.rows} work record${d.rows === 1 ? '' : 's'}, none of them ticked for `
         + 'anybody on this claim.';
  }
  // Ticked, but every one came to no quantity.
  return `${d.ticked} row${d.ticked === 1 ? '' : 's'} ticked, but none of them has a `
       + 'quantity — nothing keyed on the work record, and the batch report shows nothing standing on '
       + 'that plot and batch at the work date'
       + (PlotMovement.ready() ? '.' : ', and the batch report has not loaded (reload the page).');
}

/* All four jobs' whole-of-job capacity, and what that capacity prices out
   to, together — for this nursery and month. Reads whichever view
   renderMaint() is showing (live or frozen — see maintLiveView /
   maintViewFromSnapshot) rather than maint.why directly, so a verified
   claim's ribbon freezes with everything else on it instead of going on
   reading Worker Record on its own. */
function renderMaintGlance(view) {
  const box = document.getElementById('maint-glance');
  if (!box) return;
  box.innerHTML = MAINT_SHEET_TYPES.map(t => {
    const capAll = view.capAll(t.code);
    const rate = view.rateOf(t.code);
    const wd = rate == null ? null
      : Math.round(cap2(capAll) * Math.round(rate * 100000) / 1000) / 100;
    return `<div class="pt-card job-card job-${t.code}">
        <div class="pt-label">${esc(t.label)}</div>
        <div class="pt-val">${capFmt(capAll)}</div>
        <div class="pt-wd">Total Workdone (RM) : ${wd == null ? '&mdash;' : money(wd)}</div>
      </div>`;
  }).join('');
}

/* ════════════ A VERIFIED CLAIM STOPS READING WORKER RECORD ════════════

   Everything below answers one question: once somebody has verified Work
   Maintenance for a nursery and month, does ticking a different worker on
   Worker Record afterward change what the claim shows? It used to — the
   "lock" only ever stopped edits made ON the payroll screen itself
   (calibration, Sync); the figures were always read live off Worker
   Record's own records and ticks, with no check against the lock at all.
   A claim marked "✔ Verified" could still move under the signature.

   maintLiveView() and maintViewFromSnapshot() return the same shape — wk,
   rateOf, capWorked, capOf, rmOf, payOf, earned, capSum, rmSum, grand,
   capAll — so renderMaint(), renderMaintGlance() and downloadMaintPDF() do
   not need to know or care which one they were handed; only the three
   functions here know that one reads live and the other reads a frozen
   snapshot. buildMaintSnapshot() is what "Verify & lock" calls, once, on
   the live view, to make that snapshot in the first place. Worker Record
   stays exactly as editable as it always was — this is the claim choosing
   to stop listening to it, not Worker Record being shut. */

function maintSnapshotFor(n, ym) {
  if (typeof MJMPayrollLock === 'undefined' || !MJMPayrollLock.ready()) return null;
  const v = MJMPayrollLock.verificationOf(ym, 'maint', n);
  return (v && v.snapshot) ? v.snapshot : null;
}

function maintViewFromSnapshot(s) {
  return {
    wk: s.workers || [],
    rateOf:    c => (s.rate   || {})[c],
    /* EVERY FIELD IS GUARDED, not just the ones added last.
       A snapshot is whatever shape the version that verified it wrote, and a
       claim verified before a field existed comes back without it. Reading
       `s.cap[w]` on one of those throws, and the throw takes the whole form
       down -- the screen and the download both -- over a month that was
       signed off months ago and is never going to be re-verified. */
    capWorked: (w, c) => (((s.cap || {})[w] || {})[c]) || 0,
    capOf:     (w, c) => (((s.cap || {})[w] || {})[c]) || 0,
    rmOf:      (w, c) => (((s.rm  || {})[w] || {})[c]) || 0,
    payOf:     (w, c) => (((s.rm  || {})[w] || {})[c]) || 0,
    earned:    w => (s.earned || {})[w] || 0,
    capSum:    c => (s.capSum || {})[c] || 0,
    rmSum:     c => (s.rmSum  || {})[c] || 0,
    grand:     s.grand || 0,
    capAll:    c => (s.capAll || {})[c] || 0
  };
}

function maintLiveView(n, ym, monthTxt) {
  const wk = maintClaimNames(n, ym);
  const rateOf = c => maintRateOf(n, c);
  const per = maintTotals(n, monthTxt, ym);
  // Money from the capacity AS SHOWN, so the printed row multiplies out.
  const capWorked = (w, c) => cap2(per[w] ? per[w][c] : 0);
  const capOf = (w, c) => capPaid('maint', n, w, c, capWorked(w, c));
  const rmOf  = (w, c) => {
    const r = rateOf(c);
    if (r == null) return 0;
    return Math.round(capOf(w, c) * Math.round(r * 100000) / 1000) / 100;
  };
  /* What the cell PAYS — the worked-out figure, or the one somebody typed
     over it. Every total on this sheet is built from payOf rather than rmOf,
     so an adjusted cell carries through to the row, the column and the grand
     total. A sheet whose parts were adjusted and whose total was not is the
     one thing worse than no adjustment at all. The adjustment is filed under
     the NURSERY, which is what this sheet is scoped by and what the Monthly
     Payroll re-reads it under. */
  const payOf  = (w, c) => { const a = adjOf('maint', n, w, c); return a ? Number(a.amount || 0) : rmOf(w, c); };
  const earned = w => MAINT_TYPES.reduce((s, t) => s + payOf(w, t.code), 0);
  const capSum = c => wk.reduce((s, w) => s + capOf(w, c), 0);
  const rmSum  = c => wk.reduce((s, w) => s + payOf(w, c), 0);
  const grand  = wk.reduce((s, w) => s + earned(w), 0);
  /* The whole job's capacity off the Worker Record — every work record for
     this job in this nursery, ticked or not. maintTotals counts it while it
     is already walking those records. */
  const capAll = c => ((maint.why || {})[c] || {}).capAll || 0;
  return { wk, rateOf, capWorked, capOf, rmOf, payOf, earned, capSum, rmSum, grand, capAll };
}

/* Read off the live view at the moment "Verify & lock" is pressed — every
   figure the claim needs to redraw itself without touching Worker Record
   again, in the exact shape maintViewFromSnapshot() hands back out. */
function buildMaintSnapshot(view) {
  const cap = {}, rm = {}, earned = {};
  view.wk.forEach(w => {
    cap[w] = {}; rm[w] = {};
    MAINT_TYPES.forEach(t => { cap[w][t.code] = view.capOf(w, t.code); rm[w][t.code] = view.payOf(w, t.code); });
    earned[w] = view.earned(w);
  });
  const capAll = {}, rate = {}, capSum = {}, rmSum = {};
  MAINT_TYPES.forEach(t => {
    capAll[t.code] = view.capAll(t.code);
    rate[t.code]   = view.rateOf(t.code);
    capSum[t.code] = view.capSum(t.code);
    rmSum[t.code]  = view.rmSum(t.code);
  });
  return { workers: view.wk.slice(), cap, rm, earned, capAll, rate, capSum, rmSum, grand: view.grand };
}

/* ── A SIGNED CLAIM DOES NOT MOVE, AND IT SAYS WHEN OPERATION HAS ──────────

   The office: *"如果我已经Verify meaning locked了 ... 如果Operation这里有任何改动，
   那边应该要Show一个notification就是有改变，然后需要我重新verify ... 不应该直接
   更改我已经lock的Data"*.

   The PAY was already frozen at Verify (buildMaintSnapshot). Two things were
   not: the Loading Seedlings claim still split each worker's capacity across
   the nursery columns, and worked out its cards and Not claimed, off the LIVE
   DOs (loadingCapSplit) -- so a gang ticked on a DO after the sign-off moved a
   signed sheet. And nothing said Operation had changed at all, so a locked
   claim and a corrected one could only be told apart by opening both.

   maintSnapshotOf() is what Verify now stores: the same snapshot plus the
   loading split as it stood (loadSplit), so the whole signed sheet reads off
   the verification. maintDrift() asks the live data the same questions and
   lists every figure that differs -- shown on the claim, never written into
   it. Only Unlock + Verify (or Re-verify, which is the two in one press) takes
   the new figures. A snapshot from before loadSplit existed still freezes the
   pay and keeps the split live, exactly as before.

   It waits for the batch ledger: the maintenance capacities are linked off it,
   and a live view drawn before it lands reads every job at nought, which would
   report the whole sheet as changed. */
function maintSnapshotOf(g, ym) {
  const keepWhy = maint.why, keepField = maint.fromField;
  try {
    const s = buildMaintSnapshot(maintLiveView(g, ym, maintMonthLabel(ym)));
    const sp = loadingCapSplit(g, ym);
    s.loadSplit = { workers: JSON.parse(JSON.stringify(sp)), unc: Object.assign({}, sp.__unc || {}) };
    return s;
  } finally { maint.why = keepWhy; maint.fromField = keepField; }
}
/* The frozen split, in the shape loadingCapSplit hands back. */
function frozenLoadSplit(ls) {
  const out = JSON.parse(JSON.stringify((ls && ls.workers) || {}));
  Object.defineProperty(out, '__unc', { value: Object.assign({}, (ls && ls.unc) || {}), enumerable: false });
  return out;
}
function maintDrift(g, ym) {
  const frozen = maintSnapshotFor(g, ym);
  if (!frozen) return [];
  if (typeof PlotMovement === 'undefined' || !PlotMovement.ready()) return [];
  const live = maintSnapshotOf(g, ym);
  const out = [];
  const near = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.005;
  const f2 = v => (Number(v) || 0).toLocaleString('en-MY', { maximumFractionDigits: 2 });
  const names = [...new Set([...(frozen.workers || []), ...(live.workers || [])])];
  const capMoved = new Set(); // a worker whose loading total moved is named once, not again per column
  MAINT_TYPES.forEach(t => {
    names.forEach(w => {
      const c0 = ((frozen.cap || {})[w] || {})[t.code], c1 = ((live.cap || {})[w] || {})[t.code];
      const r0 = ((frozen.rm || {})[w] || {})[t.code], r1 = ((live.rm || {})[w] || {})[t.code];
      if (!near(c0, c1)) { out.push(`${w} · ${t.label}: capacity ${f2(c0)} → ${f2(c1)}`); if (t.code === 'loading_seedlings') capMoved.add(w); }
      else if (!near(r0, r1)) out.push(`${w} · ${t.label}: RM ${f2(r0)} → RM ${f2(r1)}`);
    });
  });
  if (frozen.loadSplit) {
    const a = frozen.loadSplit.workers || {}, b = live.loadSplit.workers || {};
    [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(w => !capMoved.has(w)).forEach(w => {
      CLAIM_NURSERIES.forEach(o => {
        const x = (a[w] || {})[o], y = (b[w] || {})[o];
        if (!near(x, y)) out.push(`${w} · Loading Seedlings under ${CLAIM_PILL_LABEL[o] || o}: ${f2(x)} → ${f2(y)}`);
      });
    });
    CLAIM_NURSERIES.forEach(o => {
      const x = (frozen.loadSplit.unc || {})[o], y = (live.loadSplit.unc || {})[o];
      if (!near(x, y)) out.push(`Loading Seedlings loaded with nobody ticked, ${CLAIM_PILL_LABEL[o] || o}: ${f2(x)} → ${f2(y)}`);
    });
  }
  return [...new Set(out)];
}
/* The notice under a verify strip: drawn into a sibling of the strip, so the
   strip itself keeps its one line. Empty when there is nothing to say. */
function renderDriftNotice(bar, groups, reverifyCall, page) {
  if (!bar) return;
  const id = bar.id + '-drift';
  let box = document.getElementById(id);
  const lines = groups.filter(x => x.lines.length);
  if (!lines.length) { if (box) box.remove(); return; }
  if (!box) {
    box = document.createElement('div');
    box.id = id; box.className = 'drift-notice';
    bar.insertAdjacentElement('afterend', box);
  }
  const pg = page || 'maint';
  const canRe = reverifyCall && may(pg, 'verify') && may(pg, 'unverify');
  const items = lines.flatMap(x => x.lines.map(l => (lines.length > 1 ? `${CLAIM_PILL_LABEL[x.g] || x.g} — ` : '') + l));
  /* One line and a button (the office: make it simple, just make people
     aware). The figures that moved are on the hover, never a list. */
  const n = items.length;
  box.title = items.join('\n');
  box.innerHTML = `<span class="drift-head">⚠ Operation has changed since this was verified</span>`
    + `<span class="drift-sub"> · ${n} figure${n === 1 ? '' : 's'} moved. This claim still shows the verified figures.</span>`
    + (canRe ? ` <button class="btn btn-primary btn-sm" onclick="${reverifyCall}">↻ Re-verify</button>`
             : `<span class="drift-sub"> Unlock and Verify again to update.</span>`);
}
/* Unlock and Verify in one press, for the nurseries named. A verification
   filed with no scope covers every nursery, so it is re-done per nursery. */
async function reverifyMaint(gs) {
  if (!mayDo('maint', 'unverify', 'You do not have permission to unlock this sheet.')) return;
  if (!mayDo('maint', 'verify', 'You do not have permission to verify this sheet.')) return;
  const ym = monthValue();
  gs = (gs || []).filter(g => maintSnapshotFor(g, ym));
  if (!gs.length) { refreshPayrollTab(); return; }
  const names = gs.map(g => CLAIM_PILL_LABEL[g] || g).join(', ');
  if (!confirm(`Re-verify Work Maintenance (Loading Seedlings included) for ${names}, ${monthLabel(ym)}?\n\n`
             + 'The verified figures are replaced by the figures Operation has now, and it is signed again under your name.')) return;
  const scopes = new Set();
  gs.forEach(g => { const v = MJMPayrollLock.verificationOf(ym, 'maint', g); if (v) scopes.add(String(v.scope || '')); });
  for (const sc of scopes) {
    const e = await MJMPayrollLock.unverify(_supabase, ym, 'maint', sc);
    if (e) { alert('Could not unlock: ' + e.message); refreshPayrollTab(); return; }
  }
  const redo = scopes.has('') ? CLAIM_NURSERIES : gs;
  for (const g of redo) {
    const e = await MJMPayrollLock.verify(_supabase, ym, 'maint', g, userEmail || null, maintSnapshotOf(g, ym));
    if (e) { alert(`Could not verify ${CLAIM_PILL_LABEL[g] || g}: ` + e.message); break; }
  }
  refreshPayrollTab();
  if (typeof renderLockCalendar === 'function' && $('tab-locks')) renderLockCalendar();
}

/* ── EVERY OTHER VERIFIED SHEET HOLDS ITS FIGURES TOO ─────────────────────
   The office, after Work Maintenance and Loading Seedlings learned it:
   *"Nursery Reporting System 里面都需要有这个 … 全部的payroll Record"*. So a
   verified Seed Planting, Transplanting and Monthly Payroll shows what was
   signed, the Loading Seedlings Incentive (already frozen) says when the
   figures under it moved, and every one offers Re-verify.

   WHAT IS FROZEN IS THE INPUT, never a second drawing. Seed Planting keeps
   its records and its rates and is priced by the same preNurseryClaim;
   Transplanting keeps its records with each row's rate stamped on it and is
   drawn by the same renderTransplantClaim; the Monthly Payroll keeps its own
   rows. A frozen screen built by a second renderer would be one more place
   for the signed claim and the sheet to disagree.

   `pay` beside it is who is paid what, which is all the drift compares: a
   row edited in a way that pays nobody differently is not a change to a
   claim. A verification from before this existed carries neither, so it
   reads live and raises nothing, exactly as it did. */
let _tpAssume = null;            // { scope } while a snapshot is worked out as if verified
let transplantLoadedFor = '';    // the month whose transplanting records are in
const _sen = v => Math.round((Number(v) || 0) * 100) / 100;
function _verOf(sheet, scope, ym) {
  try {
    return (typeof MJMPayrollLock !== 'undefined' && MJMPayrollLock.ready())
      ? MJMPayrollLock.verificationOf(ym, sheet, scope) : null;
  } catch (_) { return null; }
}
function _payMap(list) {
  const out = {};
  list.forEach(([k, v]) => { if (k) out[k] = _sen((out[k] || 0) + (Number(v) || 0)); });
  return out;
}
/* Who the sheet pays what, live. */
function sheetPay(sheet, scope, ym, ctx) {
  if (sheet === 'seedplant')
    return _payMap(preNurseryClaim((ctx && ctx.rows) || _seedPlant.rows || [], ctx && ctx.rateOf)
      .people.map(p => [p.name, p.amount]));
  if (sheet === 'transpl')
    return _payMap(transplantFieldLines().filter(l => !scope || inSection(scope, l.section))
      .map(l => [l.worker_name, l.amount]));
  if (sheet === 'loadinc')
    return _payMap(liClaim(ym).people.map(p => [p.name, p.amount]));
  return {};
}
/* The live figures can only be compared once they are in. */
function sheetLiveReady(sheet, ym) {
  if (sheet === 'seedplant') return _seedPlant.month === maintMonthLabel(ym) && Array.isArray(_seedPlant.rows) && !_seedPlant.err;
  if (sheet === 'transpl') return transplantLoadedFor === ym;
  if (sheet === 'loadinc') return !!li.loaded;
  return false;
}
/* What a verification of this sheet stores. Worked out AS IF already
   verified, because verifying is itself what agrees a held transplanting
   row -- a snapshot taken a moment before would be short of exactly those. */
function sheetSnapshotOf(sheet, scope, ym) {
  if (sheet === 'seedplant') {
    const rates = {};
    PN_JOBS.forEach(j => { rates[j.job] = Number(pnJobRate(j.job).rate) || 0; });
    const rows = JSON.parse(JSON.stringify(_seedPlant.rows || []));
    return { v: 1, rows, rates, pay: sheetPay('seedplant', '', ym, { rows, rateOf: j => rates[j] }) };
  }
  if (sheet === 'transpl') {
    _tpAssume = { scope };
    try {
      const rows = transplantRowsAll.map(r => {
        const x = transplantRate(r);
        return Object.assign({}, r, { _rate: x ? { rate: Number(x.rate || 0), unit: x.unit || '', job_desc: x.job_desc || '' } : null });
      });
      return { v: 1, rows, gateOff: !!transplantGateOff, pay: sheetPay('transpl', scope, ym) };
    } finally { _tpAssume = null; splitTransplantField(); }
  }
  if (sheet === 'loadinc') {
    const s = liSnapshotOf(liClaim(ym));
    s.pay = _payMap(s.people.map(p => [p.name, p.amount]));
    return s;
  }
  return null;
}
/* "Name: RM a → RM b" for every person the two disagree about. */
function payDrift(was, now) {
  const fmt = v => (v == null ? '—' : money(v));
  return [...new Set([...Object.keys(was || {}), ...Object.keys(now || {})])]
    .sort((a, b) => a.localeCompare(b))
    .filter(k => Math.abs((was[k] || 0) - (now[k] || 0)) >= 0.005)
    .map(k => `${k}: ${fmt(was[k])} → ${fmt(now[k])}`);
}
function sheetDrift(sheet, scope, ym) {
  const v = _verOf(sheet, scope, ym);
  const s = v && v.snapshot;
  if (!s || !sheetLiveReady(sheet, ym)) return [];
  let was = s.pay;
  /* A Loading Incentive signed before `pay` was stored still carries its
     people, which is the same answer. */
  if (!was && sheet === 'loadinc' && Array.isArray(s.people)) was = _payMap(s.people.map(p => [p.name, p.amount]));
  if (!was) return [];
  return payDrift(was, sheetPay(sheet, scope, ym));
}
/* Seed Planting as signed, or live. */
function seedPlantView(ym) {
  const v = _verOf('seedplant', '', ym || monthValue());
  const s = v && v.snapshot;
  if (s && Array.isArray(s.rows))
    return Object.assign(preNurseryClaim(s.rows, j => (s.rates || {})[j] != null ? s.rates[j] : pnJobRate(j).rate), { frozen: true });
  return Object.assign(preNurseryClaim(_seedPlant.rows || []), { frozen: false });
}
/* The Monthly Payroll as signed, or live. */
function monthlyView(sec) {
  const secFilter = sec !== undefined ? sec : ($('monthly-section').value || '');
  /* THE PAYROLL SUMMARY IS NEVER VERIFIED (the office: it is linked to the
     Payroll Records above, so it needs no Verify of its own). It is always
     live, and each figure is frozen where its own record is signed. */
  return monthlyRows(secFilter, { summary: true });
}
/* Transplanting as signed: the records of the verification on screen stand
   in for the live ones while `fn` runs, then the live ones come back. Only
   the synchronous part of `fn` sees them -- nothing awaits in between. */
function withFrozenTranspl(fn) {
  const v = _verOf('transpl', lockScope('transpl'), monthValue());
  const s = v && v.snapshot;
  if (!s || !Array.isArray(s.rows)) return fn();
  const keep = { rows: transplantRowsAll, gate: transplantGateOff };
  transplantRowsAll = s.rows; transplantGateOff = !!s.gateOff;
  try { splitTransplantField(); return fn(); }
  finally { transplantRowsAll = keep.rows; transplantGateOff = keep.gate; splitTransplantField(); }
}
/* Unlock and Verify in one press, for one sheet. */
async function reverifySheet(sheet) {
  const pg = lockPage(sheet);
  if (!mayDo(pg, 'unverify', 'You do not have permission to unlock this sheet.')) return;
  if (!mayDo(pg, 'verify', 'You do not have permission to verify this sheet.')) return;
  const ym = monthValue(), scope = lockScope(sheet);
  const v = _verOf(sheet, scope, ym);
  if (!v) { refreshPayrollTab(); return; }
  if (!confirm(`Re-verify ${LOCK_SHEETS[sheet].label} for ${scopeLabel(sheet, scope)}, ${monthLabel(ym)}?\n\n`
             + 'The verified figures are replaced by the figures the system has now, and it is signed again under your name.')) return;
  const e1 = await MJMPayrollLock.unverify(_supabase, ym, sheet, v.scope || '');
  if (e1) { alert('Could not unlock: ' + e1.message); refreshPayrollTab(); return; }
  const sc = v.scope || '';
  const e2 = await MJMPayrollLock.verify(_supabase, ym, sheet, sc, userEmail || null, sheetSnapshotOf(sheet, sc, ym));
  if (e2) alert('Could not verify: ' + e2.message);
  refreshPayrollTab();
  if (typeof renderLockCalendar === 'function' && $('tab-locks')) renderLockCalendar();
}

/* ── TOTAL WORKDONE ────────────────────────────────────────────────────────

   The whole of a job's capacity for this nursery and month, priced at its
   rate. It sits in the header, under the rate, exactly where the office's own
   claim form has it.

   It is NOT the Grand Total below. That adds up the workers' columns, which
   are shares of the rows somebody was ticked on. This adds up the WORK — a
   plot nobody was ticked on, a record whose crew was left empty, a name the
   register does not know — and prices all of it. The two agreeing means
   every hour of work found a worker to pay. The two differing is the thing
   worth seeing: the difference is work being done and nobody being paid for
   it, which otherwise only shows up as a line of red text under the table
   that is easy to read past.

   Shown to the cent both ways, so the gap can be read off rather than
   worked out. */
/* opts.compact drops the Total Capacity / Total Workdone lines, leaving only
   the shortfall ("not claimed"/"over") line when there is one — for Work
   Maintenance, where those two now sit in the glance ribbon above the table
   instead (renderMaintGlance) and repeating them here would just be the same
   two figures twice. Transplanting/Seedlings still call this plain, with no
   ribbon of their own, so they keep the full header unchanged. */
function workdoneCell(cap, rate, claimed, opts) {
  const compact = !!(opts && opts.compact);
  const span = 'colspan="2" style="font-weight:700;font-size:11px;"';
  /* The capacity itself, printed rather than left in the title tooltip —
     it used to only be readable by hovering, which on a form meant for
     printing (and for a worker checking a figure, not a mouse) was nowhere
     at all. Same cap2()/capFmt() the hover text and the per-worker columns
     already use, so it can't disagree with either. */
  const capLine = compact ? '' : `<div style="font-weight:600;color:var(--text-muted);">`
    + `Total Capacity : ${esc(capFmt(cap2(cap)))}</div>`;
  if (rate == null) {
    return `<th ${span} title="No piece rate for this job, so its work cannot be priced."
             >${capLine}${compact ? '' : '<div>Total Workdone (RM) : &mdash;</div>'}</th>`;
  }
  const total = Math.round(cap2(cap) * Math.round(rate * 100000) / 1000) / 100;
  const short = Math.round((total - (claimed || 0)) * 100) / 100;
  /* A claim that pays MORE than the work is an adjustment somebody typed in
     on purpose, so it is not called a shortfall — but it is still a
     difference, and a difference between two totals on one form has to be
     accounted for or somebody will spend the afternoon on it. */
  /* On its own line UNDER the total, not trailing after it. The two are
     different figures — what the work came to, and what is missing from the
     claim for it — and on one line the second reads as part of the first. */
  const gap = Math.abs(short) < 0.005 ? '' :
    `<div class="wd-gap" style="color:var(--danger,#c0392b);font-weight:800;margin-top:2px;">${
      short > 0 ? money(short) + ' not claimed' : money(-short) + ' over'}</div>`;
  const wdLine = compact ? '' : `<div>Total Workdone (RM) : ${money(total)}</div>`;
  return `<th ${span} title="${esc(capFmt(cap2(cap)))} at ${esc(rateTxt(rate))}"
           >${capLine}${wdLine}${gap}</th>`;
}

/* ═══ ONE LOOK FOR EVERY TABLE IN THIS MODULE ═══════════════════════════════
   The office asked for every tab to read the same way: figures right-aligned
   on tabular digits, no "RM" repeated down a column, a faint dash where there
   is nothing, one forest-green Grand Total. Every table here is drawn by
   innerHTML in some render function, so rather than teach thirty of them the
   rule, tidyTable() is run over a table each time its contents are replaced
   (the observer at the foot of this block). It changes no FIGURE: it only
   adds classes, takes a leading "RM " off a cell, and adds "(RM)" to the one
   heading over a column it took the RM off -- the unit is said once, where
   it belongs, instead of on every line.

   decorateJobTable() is the second layer, for the three claim forms that are
   a group of columns per JOB (Work Maintenance, Transplanting, Loading
   Seedlings): each job is a colour block, cat-1 to cat-4, the same four
   colours whichever sheet it is, and No., Worker and Subtotal are pinned. */

/* ── THE STANDARD TABLE ─────────────────────────────────────────────────
   Every table in this module goes through tidyTable(), which a
   MutationObserver runs the moment a table's contents are replaced, so a
   table added next month obeys it without anybody remembering to. It
   decides each column's TYPE off what the column holds and its heading,
   and the type decides the alignment:

     serial   No. / #                               centre, narrow
     status   a heading naming a status             centre
     action   a blank heading over nothing but buttons  centre, narrow
     media    nothing but a picture or a map thumb  centre
     number   figures, money, a figure and its unit right, tabular
     text     everything else                        left

   It also takes the RM off a cell that is only an amount (the heading
   says it once), marks a dash faint, and centres a heading that spans
   several columns over exactly those columns.

   A table whose headings sit INSIDE its body -- the Pre Nursery claim has
   one band per job, each with its own heading row -- is tidied BAND BY
   BAND: column three of one job is not column three of the next, and
   asking the whole body at once read the headings as text and left every
   figure on that sheet aligned to the left. */
const _NUM_RX = /^-?[\d,]+(\.\d+)?%?$/;
const _MONTH_RX = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;
/* A figure with its unit after it -- "3,000 Bag" -- is a quantity and reads
   right like any other figure. A day ("03 Nov") is not, so a unit that is a
   month is not a unit. */
function _isFigure(v) {
  if (_NUM_RX.test(v)) return true;
  const m = /^-?[\d,]+(\.\d+)?\s+([A-Za-z]{1,10})$/.exec(v);
  return !!(m && !_MONTH_RX.test(m[2]));
}

/* The text of a cell that is ITS value -- not a stepper button, not the
   calibrate line under a name, not a pill in a heading, not the pencil
   that says the cell can be adjusted. */
function _cellValueText(td) {
  let s = '';
  const walk = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (n.parentNode.closest('button, .cal-line, .wd-gap, .calstep, .pen, .sp-sub')) continue;
    s += n.nodeValue;
  }
  return s.replace(/✎/g, '').trim();
}

/* A section of a table as a grid: grid[r][c] is the cell covering that
   slot, rowspans and colspans expanded. */
function _tableGrid(rows) {
  const grid = [];
  Array.from(rows).forEach((tr, r) => {
    grid[r] = grid[r] || [];
    let c = 0;
    Array.from(tr.cells).forEach(cell => {
      while (grid[r][c]) c++;
      const rs = cell.rowSpan || 1, cs = cell.colSpan || 1;
      for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) {
        grid[r + i] = grid[r + i] || [];
        grid[r + i][c + j] = cell;
      }
      c += cs;
    });
  });
  return grid;
}

const _isHeadRow = tr => tr.cells.length > 0 && Array.from(tr.cells).every(c => c.tagName === 'TH');

function tidyTable(tbl) {
  if (!tbl || !tbl.tBodies) return;
  const bodyRows = [];
  Array.from(tbl.tBodies).forEach(b => bodyRows.push(...b.rows));
  const footRows = tbl.tFoot ? Array.from(tbl.tFoot.rows) : [];

  // 1. Strip a leading "RM " off each data cell, and mark the empty ones.
  //    Only where the cell IS an amount: "RM 5 bonus agreed" is a sentence.
  bodyRows.concat(footRows).forEach(tr => {
    if (_isHeadRow(tr)) return;
    Array.from(tr.cells).forEach(td => {
      if (/^RM\s?-?[\d,]+(\.\d+)?$/.test(_cellValueText(td))) {
        const walk = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          if (n.parentNode.closest('button, .cal-line, .wd-gap, .calstep, .pen')) continue;
          if (/^\s*RM\s?[-\d]/.test(n.nodeValue)) {
            n.nodeValue = n.nodeValue.replace(/^(\s*)RM\s?/, '$1');
            td.dataset.rm = '1';
            break;
          }
        }
      }
      const v = _cellValueText(td);
      if (v === '—' || v === '-') td.classList.add('nil');
    });
  });

  // 2. The bands: the thead and the body under it, or -- where the body
  //    carries its own heading rows -- one band per heading row.
  const bands = [];
  if (bodyRows.some(_isHeadRow)) {
    let cur = null;
    bodyRows.forEach(tr => {
      if (_isHeadRow(tr)) { cur = { heads: [tr], rows: [] }; bands.push(cur); }
      else if (cur) cur.rows.push(tr);
    });
    // The foot is laid out on the widest band.
    if (footRows.length && bands.length) {
      const widest = bands.reduce((a, b) => (_tableGrid(b.heads)[0] || []).length >= (_tableGrid(a.heads)[0] || []).length ? b : a);
      bands.push({ heads: widest.heads, rows: footRows, footOnly: true });
    }
  } else {
    bands.push({ heads: tbl.tHead ? Array.from(tbl.tHead.rows) : [], rows: bodyRows.concat(footRows) });
  }
  let widest = [];
  bands.forEach(b => {
    const ty = _tidyBand(b.heads, b.rows, !!b.footOnly) || [];
    if (!b.footOnly && ty.length > widest.length) widest = ty;
  });

  // 3. A heading that spans several columns is centred over them.
  tbl.querySelectorAll('th').forEach(th => { if ((th.colSpan || 1) > 1) th.classList.add('grp'); });

  // 4. Every column a width of its own, by its type. See sizeColumns.
  try { sizeColumns(tbl, widest); } catch (_) { /* a width is a nicety, never a reason to lose a table */ }
}

/* ── THE COLUMN WIDTHS ──────────────────────────────────────────────────
   The office, over Loading Seedlings: one job, so four columns stretched
   over a whole desk screen -- a Worker column half the table wide, No.
   floating in the middle of a wide cell, Capacity and Total adrift on the
   right. "Set fixed or proportionally consistent column widths instead of
   allowing columns to resize based on content", across the system.

   The rule, one for every table in the module:
     1. Each column has a FLOOR by its type, raised to its own heading and
        figures where those are wider (a heading cut off is worse than a
        table that scrolls):
           serial 56   number 104   status 110   media 100
           text   140 to 240        action  as wide as its buttons
           date   as wide as the date (a date is one length, so it never grows)
     2. What the screen has left over is shared EQUALLY among the text,
        number, status and media columns. Serial and action never grow.
     3. table-layout:fixed on exactly those widths, so nothing moves with
        the content -- and the same proportions at every screen size.
        Narrower than the floors together, the table keeps the floors and
        .tbl-wrap scrolls, so a phone sees the same table, not a squeezed
        one.
   Equal shares are what make a short table symmetrical: Loading Seedlings
   reads No. | Worker | Capacity | Total with the three content columns
   close to equal, where it was Worker at half the width.

   It is measured, so a table drawn while its tab is hidden is measured
   again when it is shown (the ResizeObserver on its wrapper). A table
   whose author wrote its own <colgroup> is left alone. */
const COL_FLOOR = { serial: 56, number: 104, status: 110, media: 100, text: 140, date: 96, action: 0 };
const COL_TEXT_CAP = 240;
const COL_GROWS = { text: 1, number: 1, status: 1, media: 1 };

function _naturalWidths(tbl, n) {
  // Measured without the last column's inset, which is decided after.
  tbl.classList.remove('inset-last');
  const prev = { layout: tbl.style.tableLayout, width: tbl.style.width, minWidth: tbl.style.minWidth };
  tbl.style.tableLayout = 'auto'; tbl.style.width = 'max-content'; tbl.style.minWidth = '0';
  // The widths already set are taken off for the measurement, never the
  // colgroup itself: a colgroup removed and put back is two mutations, and
  // the observer that tidies a table on every mutation would go round for ever.
  const own = tbl.querySelector(':scope > colgroup[data-sized]');
  const was = own ? Array.from(own.children).map(c => c.style.width) : [];
  if (own) Array.from(own.children).forEach(c => { c.style.width = ''; });
  const nat = new Array(n).fill(0), head = new Array(n).fill(0);
  if (tbl.tHead) _tableGrid(Array.from(tbl.tHead.rows)).forEach(row => (row || []).forEach((cell, c) => {
    if (!cell || (cell.colSpan || 1) > 1 || c >= n) return;
    // The heading's OWN width, never the cell's: in a max-content table the
    // cell is as wide as the widest figure under it, which made every text
    // column look as if its heading needed all of it, and nothing could give.
    const r = document.createRange(); r.selectNodeContents(cell);
    const cs = getComputedStyle(cell);
    const w = r.getBoundingClientRect().width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)
            + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
    head[c] = Math.max(head[c], w);
  }));
  const rows = [];
  if (tbl.tHead) rows.push(...tbl.tHead.rows);
  Array.from(tbl.tBodies).forEach(b => rows.push(...b.rows));
  if (tbl.tFoot) rows.push(...tbl.tFoot.rows);
  _tableGrid(rows).forEach(row => (row || []).forEach((cell, c) => {
    if (!cell || (cell.colSpan || 1) > 1 || c >= n) return;
    const w = cell.getBoundingClientRect().width;
    if (w > nat[c]) nat[c] = w;
  }));
  if (own) Array.from(own.children).forEach((c, i) => { c.style.width = was[i] || ''; });
  tbl.style.tableLayout = prev.layout; tbl.style.width = prev.width; tbl.style.minWidth = prev.minWidth;
  nat.head = head;
  return nat;
}

function _applyColumnWidths(tbl) {
  const types = tbl._colTypes;
  let mins = (tbl._colMins || []).slice();
  if (!mins.length || !types) return;
  const wrap = tbl.parentElement;
  const avail = wrap ? wrap.clientWidth : 0;
  if (!avail) { tbl._colNeedsMeasure = true; return; }
  if (tbl._colRaw && mins.reduce((a, b) => a + b, 0) > avail) mins = tbl._colRaw.slice();
  // Short of room, a wide text column gives back what it took over its
  // floor first, so a table a few pixels too wide fits rather than scrolls.
  let floor = mins.reduce((a, b) => a + b, 0);
  const hard = tbl._colHard || [];
  const give = (m, i) => (types[i] === 'text' ? Math.max(0, m - (hard[i] || COL_FLOOR.text)) : 0);
  const slack = mins.reduce((a, m, i) => a + give(m, i), 0);
  // Only where giving it back makes the table FIT: on a phone it scrolls
  // anyway, and squeezing the text there only cuts a heading in half.
  if (floor > avail && floor - avail <= slack) {
    let deficit = floor - avail;
    mins.forEach((m, i) => {
      if (deficit <= 0 || types[i] !== 'text') return;
      const g = Math.min(deficit, give(m, i));
      mins[i] = m - g; deficit -= g;
    });
    floor = mins.reduce((a, b) => a + b, 0);
  }
  const W = Math.max(avail, floor);
  const growers = types.map((t, i) => (COL_GROWS[t] ? i : -1)).filter(i => i >= 0);
  const extra = W - floor;
  // The last column sits in from the card edge only where there is room for
  // it: the inset is 20px over the ordinary padding, so a table with less
  // than that to spare keeps the ordinary padding rather than overflowing.
  tbl.classList.toggle('inset-last', extra >= 20);
  const each = growers.length ? extra / growers.length : 0;
  const widths = mins.map((m, i) => m + (COL_GROWS[types[i]] ? each : 0));
  // The pixels rounding leaves over go one each to the growers in turn, so
  // the columns add up to W and no column is more than a pixel off another.
  const px = widths.map(Math.floor);
  let left = W - px.reduce((a, b) => a + b, 0);
  for (let k = 0; left > 0 && growers.length; k = (k + 1) % growers.length, left--) px[growers[k]] += 1;
  let cg = tbl.querySelector(':scope > colgroup[data-sized]');
  if (!cg) {
    cg = document.createElement('colgroup');
    cg.setAttribute('data-sized', '');
    tbl.insertBefore(cg, tbl.firstChild);
  }
  while (cg.children.length > px.length) cg.lastChild.remove();
  while (cg.children.length < px.length) cg.appendChild(document.createElement('col'));
  px.forEach((w, i) => {
    const col = cg.children[i];
    col.style.width = w + 'px';
    col.className = 'col-type-' + types[i];
  });
  tbl.style.tableLayout = 'fixed';
  tbl.style.width = W + 'px';
  tbl.style.minWidth = W + 'px';
}

function sizeColumns(tbl, types) {
  if (!tbl || !types || !types.length || tbl.classList.contains('bd')) return;
  if (tbl.querySelector(':scope > colgroup:not([data-sized])')) return;
  const wrap = tbl.parentElement;
  if (!wrap || !wrap.clientWidth) {
    // Hidden: measured when it is shown.
    tbl._colTypes = types; tbl._colMins = null; tbl._colNeedsMeasure = true;
    _watchColumnWrap(tbl);
    return;
  }
  const nat = _naturalWidths(tbl, types.length);
  tbl._colTypes = types.slice();
  // The narrowest a text column may be squeezed to: its own heading.
  tbl._colHard = types.map((t, i) => Math.max(COL_FLOOR.text, Math.ceil((nat.head && nat.head[i]) || 0)));
  tbl._colMins = types.map((t, i) => {
    const n = Math.ceil(nat[i] || 0);
    if (t === 'text') return Math.max(COL_FLOOR.text, Math.min(n, COL_TEXT_CAP));
    if (t === 'action') return Math.max(64, n);
    return Math.max(COL_FLOOR[t] || COL_FLOOR.number, n);
  });
  // One width for every figure column of a table, and one for every status
  // column: Capacity and Total side by side are the same width, so a pair
  // reads as a pair and a row of them is symmetrical.
  // Kept unequal where equal would not fit the screen (_colRaw): Work
  // Maintenance's nine figure columns at the widest of them is wider than a
  // laptop, and a table that scrolls is worse than a Subtotal a few pixels wider.
  tbl._colRaw = tbl._colMins.slice();
  ['number', 'status'].forEach(k => {
    const top = Math.max(0, ...tbl._colMins.filter((_, i) => types[i] === k));
    tbl._colMins = tbl._colMins.map((m, i) => (types[i] === k ? top : m));
  });
  tbl._colNeedsMeasure = false;
  _applyColumnWidths(tbl);
  _watchColumnWrap(tbl);
}

// A web font that arrives after a table was measured makes every figure
// wider than the column it was given (the Interrow Total under the pinned
// Subtotal). So every sized table is measured again once the fonts are in.
const _sizedTables = new Set();
if (typeof document !== 'undefined' && document.fonts) {
  const again = () => _sizedTables.forEach(t => {
    if (!t.isConnected) { _sizedTables.delete(t); return; }
    if (t._colTypes) sizeColumns(t, t._colTypes);
  });
  try { document.fonts.addEventListener('loadingdone', again); } catch (e) {}
  try { document.fonts.ready.then(again); } catch (e) {}
}

function _watchColumnWrap(tbl) {
  _sizedTables.add(tbl);
  if (tbl._colObserved || typeof ResizeObserver === 'undefined' || !tbl.parentElement) return;
  tbl._colObserved = true;
  let last = -1;
  new ResizeObserver(() => {
    const w = tbl.parentElement ? tbl.parentElement.clientWidth : 0;
    if (w === last) return;
    last = w;
    if (tbl._colNeedsMeasure && w) { sizeColumns(tbl, tbl._colTypes); return; }
    _applyColumnWidths(tbl);
  }).observe(tbl.parentElement);
}

function _tidyBand(headRows, rows, footOnly) {
  const grid = _tableGrid(rows);
  const hg = _tableGrid(headRows);
  const width = Math.max(hg.reduce((m, r) => Math.max(m, r ? r.length : 0), 0),
                         grid.reduce((m, r) => Math.max(m, r ? r.length : 0), 0));
  const cellsOf = c => {
    const out = [], seen = new Set();
    grid.forEach(row => {
      const td = row && row[c];
      if (!td || seen.has(td) || (td.colSpan || 1) > 1) return;
      seen.add(td); out.push(td);
    });
    return out;
  };
  const leaf = c => {
    for (let r = hg.length - 1; r >= 0; r--) {
      const cell = hg[r] && hg[r][c];
      if (cell && (cell.colSpan || 1) === 1) return cell;
    }
    return null;
  };
  const set = (c, cls, th) => {
    cellsOf(c).forEach(td => { td.classList.remove('num', 'r', 'c'); cls.forEach(k => td.classList.add(k)); });
    if (th && !footOnly) { th.classList.remove('num', 'r', 'c'); cls.forEach(k => th.classList.add(k)); }
  };
  const types = [];
  for (let c = 0; c < width; c++) {
    const th = leaf(c);
    const head = th ? th.textContent.trim() : '';
    let figs = 0, other = 0, rm = 0, btns = 0, media = 0, dates = 0;
    cellsOf(c).forEach(td => {
      // A picture with a caption under it is still a picture.
      if (td.querySelector('img, .tp-maps')) { media++; return; }
      const v = _cellValueText(td);
      if (td.dataset.rm) rm++;
      if (!v) {
        if (td.querySelector('button, a.btn, input[type=checkbox]')) btns++;
        return;
      }
      if (_isFigure(v)) figs++;
      else if (/^\d{1,2}[ /-](\d{1,2}|[A-Za-z]{3,9})([ /-]\d{2,4})?$|^\d{4}-\d{2}-\d{2}$/.test(v)) dates++;
      else if (v !== '—' && v !== '-') other++;
    });
    let type;
    if (/^(no\.?|#)$/i.test(head))              type = 'serial';
    else if (/\bstatus\b/i.test(head))           type = 'status';
    else if (!head && btns && !figs && !other)   type = 'action';
    else if (media && !figs && !other)           type = 'media';
    else if (figs && !other && !dates)           type = 'number';
    else if (dates && !figs && !other)           type = 'date';
    // Nothing but dashes: figures not keyed yet (Loading Seedlings in a quiet
    // month), unless the heading says it is words.
    //
    // A HEADING CARRYING A NUMBER OF ITS OWN IS ABOUT ONE THING, never a
    // column OF that thing, so the word list does not apply to it. "Batch"
    // is a column of batch names and is words; "Batch 278 · 05 Oct" is one
    // batch's own figures, and on the Pre Nursery sheet the job that has
    // nothing on that batch draws a column of dashes under it. Left out, the
    // same batch read right-aligned in the upper band and left-aligned in
    // the lower one — which is the one thing the shared columns are for.
    else if (!figs && !other && !btns && head
             && (/\d/.test(head)
                 || !/remark|note|name|worker|plot|batch|date|day|by|who|section|nursery|job/i.test(head))) type = 'number';
    else                                         type = 'text';
    if (type === 'serial') set(c, ['c', 'col-ser'], th);
    else if (type === 'status') set(c, ['c', 'col-st'], th);
    else if (type === 'media') set(c, ['c'], th);
    else if (type === 'action') set(c, ['c', 'col-act'], th);
    else if (type === 'number') set(c, ['num'], th);
    else if (th && !footOnly && !th.classList.contains('l')) th.classList.remove('num', 'r', 'c');
    if (type === 'number' && rm && th && !footOnly && !/RM/.test(th.textContent) && head) {
      th.appendChild(document.createTextNode(' (RM)'));
    }
    types[c] = type;
  }
  return types;
}

/* The claim forms laid out as a group of columns per job. `cats` is the
   colour slot (1 to 4) of each job in order, and `codes` the job's own key,
   which rides along as job-<code> so a rule or a test can name the job. */
function decorateJobTable(tbl, codes, cats) {
  if (!tbl || !tbl.tHead) return;
  const n = codes.length;
  const tag = (el, i, extra) => {
    if (!el || i == null) return;
    el.classList.add('cat-' + cats[i], 'job-' + codes[i]);
    (extra || []).forEach(x => el.classList.add(x));
  };
  tbl.classList.add('job-table');
  const hr = tbl.tHead.rows;
  if (hr[0]) {
    const c = Array.from(hr[0].cells);
    if (c[0]) c[0].classList.add('stk-no');
    if (c[1]) c[1].classList.add('l', 'stk-w');
    for (let i = 0; i < n; i++) tag(c[2 + i], i, ['job-title', 'jg-start']);
    if (c[2 + n]) c[2 + n].classList.add('stk-sub');
  }
  if (hr[1]) Array.from(hr[1].cells).forEach((th, i) => tag(th, i, ['job-rate', 'jg-start']));
  if (hr[2]) Array.from(hr[2].cells).forEach((th, i) => tag(th, i, ['job-wd', 'jg-start']));
  if (hr[3]) Array.from(hr[3].cells).forEach((th, k) => tag(th, Math.floor(k / 2), ['sub-h', k % 2 ? 'jg-tot' : 'jg-start']));
  Array.from(tbl.tBodies[0] ? tbl.tBodies[0].rows : []).forEach(tr => {
    const c = tr.cells;
    if (c.length < 2 + 2 * n) return;
    c[0].classList.add('stk-no');
    c[1].classList.add('stk-w');
    for (let i = 0; i < n; i++) { tag(c[2 + 2 * i], i, ['jg-start']); tag(c[3 + 2 * i], i, ['jg-tot']); }
    if (c[2 + 2 * n]) c[2 + 2 * n].classList.add('stk-sub');
  });
  if (tbl.tFoot && tbl.tFoot.rows[0]) {
    const c = tbl.tFoot.rows[0].cells;
    if (c[0]) c[0].classList.add('stk-foot');
    for (let i = 0; i < n; i++) { tag(c[1 + 2 * i], i, ['jg-start']); tag(c[2 + 2 * i], i, ['jg-tot']); }
    if (c[1 + 2 * n]) c[1 + 2 * n].classList.add('stk-sub');
  }
  tidyTable(tbl);
  const no = tbl.querySelector('thead th.stk-no');
  const w = no ? no.getBoundingClientRect().width : 0;
  if (w) tbl.querySelectorAll('.stk-w').forEach(el => { el.style.left = w + 'px'; });
}

/* The Loading Seedlings claim in the job-table look: No / Location / Worker,
   then ONE job (the Loading colour, cat-4) of a capacity per nursery and one
   Total (RM). decorateJobTable assumes a capacity/total PAIR per job, which
   this sheet is not, so it has its own few lines. */
function decorateLoadingTable(tbl, code, nCap) {
  if (!tbl || !tbl.tHead) return;
  const tag = (el, extra) => { if (el) el.classList.add('cat-4', 'job-' + code, ...(extra || [])); };
  tbl.classList.add('job-table');
  const hr = tbl.tHead.rows;
  if (hr[0]) {
    const c = hr[0].cells;
    if (c[0]) c[0].classList.add('stk-no');
    tag(c[3], ['job-title', 'jg-start']);
  }
  if (hr[1]) tag(hr[1].cells[0], ['job-rate', 'jg-start']);
  /* Every nursery column and the Total open with a line (the office: *"create a
     line to differentiate them, refer work maintenance table"*). */
  const grp = (k) => (k === nCap ? ['jg-start', 'jg-tot'] : ['jg-start']);
  if (hr[2]) Array.from(hr[2].cells).forEach((th, k) => tag(th, ['sub-h', ...grp(k)]));
  Array.from(tbl.tBodies[0] ? tbl.tBodies[0].rows : []).forEach(tr => {
    const c = tr.cells;
    if (tr.classList.contains('ls-sub')) {
      if (c[0]) c[0].classList.add('stk-foot');
      for (let k = 0; k <= nCap; k++) tag(c[1 + k], grp(k));
      return;
    }
    if (c.length < 4 + nCap) return;
    c[0].classList.add('stk-no');
    for (let k = 0; k <= nCap; k++) tag(c[3 + k], grp(k));
  });
  Array.from(tbl.tFoot ? tbl.tFoot.rows : []).forEach(tr => {
    const c = tr.cells;
    if (c[0]) c[0].classList.add('stk-foot');
    for (let k = 0; k <= nCap; k++) tag(c[1 + k], grp(k));
  });
  tidyTable(tbl);
}

/* Work Maintenance's four jobs take the four colours in their own order. */
function decorateMaintTable(tbl) {
  const codes = MAINT_SHEET_TYPES.map(t => t.code);
  decorateJobTable(tbl, codes, codes.map((_, i) => (i % 4) + 1));
}

/* Every table, every time its contents are replaced. A mutation observer
   rather than thirty calls, so a table added next month is tidied without
   anybody remembering to. tidyTable writes only text and classes, never a
   new row, so it cannot set itself off again. */
(function watchTables() {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
  const pending = new Set();
  let queued = false;
  const flush = () => {
    queued = false;
    pending.forEach(t => { try { if (!t.classList.contains('job-table')) tidyTable(t); } catch (_) {} });
    pending.clear();
  };
  const start = () => {
    const root = document.getElementById('main') || document.body;
    if (!root) return;
    new MutationObserver(muts => {
      muts.forEach(m => {
        // The widths tidyTable writes (a <colgroup> and its <col>s) are not
        // new contents, and answering them would go round for ever.
        const only = (list) => Array.from(list).every(nd => nd.nodeType === 1 && (nd.tagName === 'COLGROUP' || nd.tagName === 'COL'));
        if ((m.addedNodes.length || m.removedNodes.length) && only(m.addedNodes) && only(m.removedNodes)) return;
        const t = m.target.closest ? m.target.closest('table') : null;
        if (t) pending.add(t);
        m.addedNodes.forEach(nd => {
          if (nd.nodeType !== 1) return;
          if (nd.tagName === 'TABLE') pending.add(nd);
          nd.querySelectorAll && nd.querySelectorAll('table').forEach(x => pending.add(x));
        });
      });
      if (pending.size && !queued) { queued = true; Promise.resolve().then(flush); }
    }).observe(root, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

function renderMaint() {
  const n = $('maint-nursery').value;
  const ym = monthValue();
  const monthTxt = maintMonthLabel(ym);               // "Apr 2026"

  /* A claim verified for this nursery and month reads its own frozen
     snapshot instead of Worker Record from here on — see the block above
     renderMaintGlance. Live and frozen hand back the same shape, so nothing
     past this line needs to ask which one it got. */
  const frozen = maintSnapshotFor(n, ym);
  const view = frozen ? maintViewFromSnapshot(frozen) : maintLiveView(n, ym, monthTxt);
  renderMaintGlance(view);
  try { renderCustomJobClaims('maint', l => !n || l.row.nursery === n, n || 'All Sections'); } catch (e) { console.warn('[payroll] added jobs:', e); }
  const { wk, rateOf, capWorked, capOf, rmOf, payOf, earned, capSum, rmSum, grand, capAll } = view;

  // The two things a claim form has to say about itself, and no preamble.
  // monthTxt stays short-form — it is also the key maintLiveView() matches
  // schedule rows by, not just display text; monthLabelFull() is display
  // only, so the full name shows here without touching what the data is
  // matched against.
  $('maint-sub').textContent = `${NURSERY_FULL[n] || n} · ${monthLabelFull(ym)}`;
  // The nursery picker changes which claim is being asked about.
  try { renderVerifyBar('maint'); } catch (_) {}

  if (!wk.length) {
    $('maint-table').innerHTML = `<tbody><tr><td class="empty">
      No general worker for ${esc(NURSERY_FULL[n] || n)} on the Worker System register.
      Add them under Worker System and they appear on the Work Maintenance sheet too.
    </td></tr></tbody>`;
    $('maint-note').textContent = '';
    return;
  }

  /* The office's own claim form, four header rows: the work, the rate it
     pays, what the whole of it comes to, then Capacity and Total under it.
     The rate sits INSIDE the work's column group rather than on a row of its
     own across the sheet, which is what makes it read as "P & D Spraying, at
     RM 0.01 a bag" instead of as a fourth kind of row. */
  const head = `
    <thead>
      <tr>
        <th rowspan="4" class="stk-no" style="width:44px;">No.</th>
        <th rowspan="4" class="l stk-w" style="width:165px;">Worker</th>
        ${MAINT_SHEET_TYPES.map(t => `<th colspan="2" class="job-title job-${t.code} jg-start">${esc(t.label)}</th>`).join('')}
        <th rowspan="4" class="stk-sub" style="width:120px;">Subtotal (RM)</th>
      </tr>
      <tr>${MAINT_SHEET_TYPES.map(t =>
        `<th colspan="2" class="job-rate job-${t.code} jg-start">${maintRateTxt(t, rateOf(t.code))}</th>`).join('')}</tr>
      <tr>${MAINT_SHEET_TYPES.map(t =>
        workdoneCell(capAll(t.code), rateOf(t.code), rmSum(t.code), { compact: true })).join('')}</tr>
      <!-- Worker is now bounded (above) so the job columns sit beside it
           instead of at the far end of whatever space Worker didn't use, and
           each group's Capacity column is a bit wider than it needs for its
           own number — centred text-align spends that extra width as space
           on both sides, which is what reads as a gap before the NEXT group
           starts. The first group needs none: there is nothing to its left
           but Worker, already bounded. -->
      <tr>${MAINT_SHEET_TYPES.map((t, i) =>
        `<th class="sub-h job-${t.code} jg-start" style="width:${i ? 112 : 90}px;">Capacity</th>`
        + `<th class="sub-h job-${t.code} jg-tot" style="width:110px;">Total (RM)</th>`).join('')}</tr>
    </thead>`;

  /* The row's Subtotal is the sum of the four columns BESIDE it, not the
     view's own earned(), which still carries Loading Seedlings — a subtotal
     the row's own cells cannot add up to reads as a mistake, and the
     loading money has its own Grand Total on its own tab. Computed from
     payOf so it works identically off a live view and a frozen snapshot
     (an old snapshot's earned is the five-job figure and is left alone). */
  const subOf = w => MAINT_SHEET_TYPES.reduce((s, t) => s + payOf(w, t.code), 0);
  const sheetGrand = wk.reduce((s, w) => s + subOf(w), 0);

  const body = wk.map((w, i) => `
    <tr>
      <td class="stk-no">${i + 1}</td>
      <td class="l stk-w">${esc(w)}${
        calibrationLine(capCalibrationOf('maint', n, w, MAINT_SHEET_TYPES.map(t => t.code),
                                         (c) => capWorked(w, c)), 'cap')}${
        calibrationLine(calibrationOf('maint', n, w, MAINT_SHEET_TYPES.map(t => t.code),
                                      (c) => rmOf(w, c)))}</td>
      ${MAINT_SHEET_TYPES.map(t => {
        const c = capOf(w, t.code);
        return capCell('maint', 'maint', n, w, t.code, capWorked(w, t.code))
             + earnedCell('maint', 'maint', n, w, t.code, t.label,
                          c ? rmOf(w, t.code) : 0);
      }).join('')}
      <td class="money stk-sub">${money(subOf(w))}</td>
    </tr>`).join('');

  const foot = `
    <tfoot><tr>
      <td colspan="2" class="stk-foot">Grand Total</td>
      ${MAINT_SHEET_TYPES.map(t =>
        `<td class="job-${t.code} jg-start">${capFmt(capSum(t.code))}</td>`
        + `<td class="job-${t.code} jg-tot">${money(rmSum(t.code))}</td>`).join('')}
      <td class="stk-sub">${money(sheetGrand)}</td>
    </tr></tfoot>`;

  $('maint-table').innerHTML = head + `<tbody>${body}</tbody>` + foot;
  try { decorateMaintTable($('maint-table')); } catch (_) {}

  /* A frozen claim's notes would be about whatever Worker Record looks like
     NOW — missing rates, stray names, a batch report still loading — none
     of which this screen is reading any more. renderVerifyBar already says
     who verified it and when; repeating live diagnostics under a claim that
     has stopped listening to them would just be confusing. */
  if (frozen) { $('maint-note').textContent = ''; return; }

  /* ONLY WHAT IS WRONG.
     This used to carry a paragraph explaining where the names and the capacity
     are read from. True, and nobody holding a claim form needs it — it is the
     module's own workings, and printing it under every sheet buried the notes
     that matter in the middle of an essay. What is left is the short list of
     things that would make this claim SHORT, because a claim missing work
     looks exactly like a quiet month. Nothing wrong, nothing printed. */
  const notes = [];
  /* Why any column came to nothing, first — it is the question somebody is
     holding the sheet to ask. */
  /* Grouped by reason. A month where nobody has opened the Worker Record yet
     has the same thing wrong with all four columns, and saying it four times
     over reads as four separate problems. */
  const whyGroups = new Map();
  MAINT_SHEET_TYPES.forEach(t => {
    const w = maintWhyEmpty(t.code);
    if (!w) return;
    if (!whyGroups.has(w)) whyGroups.set(w, []);
    whyGroups.get(w).push(t.label);
  });
  whyGroups.forEach((labels, why) => notes.push(joinAnd(labels) + ': ' + why));
  /* HELD BACK, AND SAID SO. A row the office has not ticked Checked is not on
     this claim, and that is deliberate — but capacity that leaves a claim
     without a word reads exactly like a quiet month, which is the mistake
     this file exists to avoid. Named per job with what it comes to, so the
     office can see how much is waiting on a tick rather than discovering it
     at the end of the month. */
  const held = MAINT_SHEET_TYPES
    .map(t => ({ t, d: (maint.why || {})[t.code] || {} }))
    .filter(x => x.d.unchecked);
  if (held.length) {
    const rows = held.reduce((a, x) => a + x.d.unchecked, 0);
    const cap  = held.reduce((a, x) => a + (x.d.uncheckedCap || 0), 0);
    notes.push(`${rows} work record${rows === 1 ? '' : 's'} not on this claim because `
      + `${rows === 1 ? 'it has' : 'they have'} not been ticked Checked — `
      + held.map(x => `${esc(x.t.label)} ${capFmt(x.d.uncheckedCap)}`).join(', ')
      + `, ${capFmt(cap)} in all. Tick them in Work Maintenance and they price here.`);
  }
  /* A ROW WITH NO MONTH ANSWERS TO NONE OF THEM, so it is on no claim at all.
     Said here because that is a row somebody worked and nobody is paying for,
     and the cure is to open Work Maintenance for its nursery -- stampRecordMonths
     runs before the first draw and gives it a month. Rows of ANOTHER month are
     not mentioned: they are on their own claim and nothing is wrong with them. */
  const unstamped = MAINT_SHEET_TYPES
    .map(t => ({ t, d: (maint.why || {})[t.code] || {} }))
    .filter(x => x.d.noMonth);
  if (unstamped.length) {
    const n = unstamped.reduce((a, x) => a + x.d.noMonth, 0);
    notes.push(`${n} work record${n === 1 ? '' : 's'} carr${n === 1 ? 'ies' : 'y'} no month, `
      + `so ${n === 1 ? 'it is' : 'they are'} on no claim at all — `
      + unstamped.map(x => `${esc(x.t.label)} ${x.d.noMonth}`).join(', ')
      + '. Open Work Maintenance for this nursery once and they are stamped.');
  }
  /* Work priced straight from the field. Said out loud because it is the one
     figure on this sheet that nobody has been asked to confirm: the office's
     Worker Record has no tick saved against those rows, and what is being paid
     is the worker's own record of their morning, verified in the field. */
  if (maint.fromField) {
    notes.push(`${maint.fromField} row${maint.fromField === 1 ? '' : 's'} priced from the field’s own `
             + 'record, with no tick against them on the Worker Record.');
  }
  /* A name ticked on the Worker Record with no row here loses that worker's
     share of the plot, and the row still looks complete on both screens. */
  const stray = [...new Set(
    MAINT_SHEET_TYPES.flatMap(t => [...(((maint.why || {})[t.code] || {}).stray || [])])
      .concat(maint.fieldUnmatched || []))];
  if (stray.length) {
    notes.push(`Credited for work but with no row here, so their share is not priced: `
             + `${stray.join(', ')}. File them under this nursery in Worker System as a general worker.`);
  }
  if (!PlotMovement.ready()) {
    notes.push('The batch report has not loaded, so any work record with no quantity keyed on it '
             + 'reads as nothing. Reload the page.');
  }
  const missing = MAINT_SHEET_TYPES.filter(t => rateOf(t.code) == null).map(t => t.label);
  if (missing.length) {
    notes.push(`No piece rate set for ${missing.join(', ')} — set it under `
             + 'Nursery Operation → Work Maintenance → Setting → Piece Rate.');
  }
  if (!maint.linked[n]) {
    notes.push(`No general worker is filed under ${NURSERY_FULL[n] || n} in Worker System, so this is `
             + 'Work Maintenance\u2019s own older list.');
  }
  if ((maint.orphanPlots || []).length) {
    notes.push(`${maint.orphanPlots.length} plot${maint.orphanPlots.length === 1 ? '' : 's'} `
             + `on the work records belong to no nursery and are not priced anywhere: `
             + `${maint.orphanPlots.slice(0, 8).join(', ')}`
             + `${maint.orphanPlots.length > 8 ? ', …' : ''}. `
             + 'Add the row to its schedule in Work Maintenance.');
  }
  const gone = (maint.rows[n] || []).filter(w => w.active !== false ? false
    : (w.last_day && String(w.last_day).slice(0, 10) >= `${ym}-01`));
  if (gone.length) {
    notes.push(`On this month because they were still here: `
             + gone.map(w => `${w.full_name} (last day ${String(w.last_day).slice(0, 10)})`).join(', ') + '.');
  }
  $('maint-note').textContent = notes.join(' ');
}

/* ════════════ LOADING SEEDLINGS — its own screen on ONE of Work
   Maintenance's five jobs ════════════

   loading_seedlings has been priced inside maintTotals() since the DO
   Signing flow was built — see MAINT_TYPES' own entry for it — and it has
   always locked and calibrated together with the other four jobs under
   the 'maint' sheet, because it IS one of the five. What it never had was
   a screen of its own: the only place it showed was the fifth column of
   the Work Maintenance table, which is not where the office went looking
   for it — this tab used to be a different, older sheet (manual
   Seedlings Collection entries, kept below now as "Keyed by hand") wearing
   a confusingly similar name.

   So this reads the exact same maintLiveView()/maintSnapshotFor() pipeline
   renderMaint() does, filtered to loading_seedlings alone, and its nursery
   picker is the SAME select as Work Maintenance's own — see
   renderClaimPickers()/onMaintNurseryPicked() — because there is ONE
   verify/lock scope for this sheet, not two: verifying Work Maintenance for
   a nursery already closes Loading Seedlings for it, same as it closes the
   other four. Editing a cell here edits the identical adjustment row
   editing the Work Maintenance tab's own Loading Seedlings column would
   (sheet:'maint', page:'maint'), so the two screens cannot disagree about
   what a worker is being paid. */
/* ONE SHEET FOR THE THREE NURSERIES (the office: *"不要分Nursery，No 后就有一个
   Location，区分那个工人是哪里的工人。过后就3个nursery的title，所以一个工人如果
   在BNN和UNN1都有做工，他就在UNN1和BNN有Capacity data 然后一个Total的价钱"*).

   A row is a worker, and LOCATION is the nursery whose claim pays them --
   their gang, the scope the Work Maintenance verification and every pencil
   is filed under, so nothing about who is paid or how much moved. What is
   new is the split: the capacity is shown under the nursery the DO's PLOT is
   in, so a UNN 1 worker who loaded off a BNN plot reads under BNN. The split
   is the same arithmetic maintTotals pays by (doLoaderQty, line by line,
   divided among the gang's ticked names), and a capacity calibration --
   which has no plot -- sits in the worker's own nursery column, so the
   columns always add up to what the row is paid on. */
function loadingCapSplit(g, ym) {
  const code = 'loading_seedlings';
  const wkLoad = maintJobNames(g, ym, code);
  const out = {};
  /* What this gang loaded and NOBODY on its list is ticked for, under the
     nursery of the plot: it is in the capacity loaded and on no worker's
     line, which is the whole difference between the cards and the Grand
     Total. Kept apart from the workers under a key no name can be. */
  const unc = {};
  Object.defineProperty(out, '__unc', { value: unc, enumerable: false });
  (maint.doRecords || []).forEach(do_ => {
    if (!_doIsLoadingWork(do_)) return;
    if (String(do_.delivery_date || '').slice(0, 7) !== ym) return;
    const cells = (do_.worked_by_by_nursery || {})[g] || [];
    const ticked = wkLoad.filter(w => cells.includes(w));
    maintDoLines(do_).forEach(line => {
      const q = MJMMaintPlots.doLoaderQty(do_, g, [line]);
      if (!q) return;
      const at = CLAIM_NURSERIES.includes(line.nursery) ? line.nursery : g;
      if (!ticked.length) { unc[at] = (unc[at] || 0) + q; return; }
      ticked.forEach(w => {
        const r = out[w] || (out[w] = {});
        r[at] = (r[at] || 0) + q / ticked.length;
      });
    });
  });
  return out;
}

/* The upper cards: one per nursery and a Total (the office: *"show the BNN,
   UNN1 and UNN2 and also Total"*). A nursery card is what that nursery's
   gang loaded -- the same figure the Work Maintenance sheet of that nursery
   carries -- so the three add up to the Total. */
function renderLoadingGlance(D) {
  const box = document.getElementById('loading-glance');
  if (!box) return;
  const card = (label, cap, wd, cls) => `<div class="pt-card cat-card ${cls}">
      <div class="pt-label">${esc(label)}</div>
      <div class="pt-val">${capFmt(cap)}</div>
      <div class="pt-wd">Total Workdone (RM) : ${wd == null ? '&mdash;' : money(wd)}</div>
    </div>`;
  const wdAll = D.NS.some(g => D.collectWd[g] == null) ? null
    : Math.round(D.NS.reduce((x, g) => x + D.collectWd[g], 0) * 100) / 100;
  box.innerHTML = D.NS.map(g => card(CLAIM_PILL_LABEL[g] || g, D.collect[g] || 0, D.collectWd[g], 'cat-4')).join('')
    + card('Total', D.capAllSum, wdAll, 'cat-4 pt-total');
}

/* ONE Verify & lock and ONE Unlock for the whole sheet (the office: *"the
   button should only 1 will do"*). Loading Seedlings is one of the Work
   Maintenance jobs, so it is verified under each nursery's 'maint' scope;
   the one button verifies every nursery still open, and Unlock takes back
   every one that is verified. The confirm says it closes Work Maintenance
   for those nurseries too, because it does. */
function loadingVerifyState(ym) {
  const NS = CLAIM_NURSERIES;
  const vs = NS.map(g => ({ g, why: MJMPayrollLock.lockReason(ym, 'maint', g) }));
  return { vs, open: vs.filter(v => !v.why), done: vs.filter(v => v.why && v.why.kind !== 'month'),
           month: vs.some(v => v.why && v.why.kind === 'month') };
}
function renderLoadingVerifyLine(ym) {
  const el = $('vb-loading');
  if (!el) return;
  _renderLoadingVerifyLine(el, ym);
  /* Operation changed under a verified nursery: say so under the strip. */
  try {
    const st = (typeof MJMPayrollLock !== 'undefined' && MJMPayrollLock.ready() && !loadingVerifyState(ym).month)
      ? loadingVerifyState(ym) : { done: [] };
    const gs = st.done.map(v => v.g);
    renderDriftNotice(el, gs.map(g => ({ g, lines: maintDrift(g, ym) })),
      `reverifyMaint([${gs.map(g => `'${g}'`).join(',')}])`);
  } catch (e) { console.warn('[payroll] drift:', e); }
}
function _renderLoadingVerifyLine(el, ym) {
  if (typeof MJMPayrollLock === 'undefined' || !MJMPayrollLock.ready()) { el.className = 'verify-bar'; el.innerHTML = ''; return; }
  const st = loadingVerifyState(ym);
  const what = `Loading Seedlings · all nurseries · ${monthLabel(ym)}`;
  if (st.month) {
    el.className = 'verify-bar verify-locked';
    el.innerHTML = `<span>🔒 ${esc(monthLabel(ym))} is locked — every payroll sheet for this month is closed.</span>`
                 + `<span class="vb-spacer"></span><span>Re-open it under System Setting.</span>`;
    return;
  }
  if (!st.open.length) {
    const last = st.done.map(v => v.why).sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))[0] || {};
    el.className = 'verify-bar verify-done';
    el.innerHTML = `<span>✔ Verified — ${esc(what)}</span><span class="vb-spacer"></span>`
                 + `<span class="vb-who">${esc(whoName(last.by))}</span><span>${esc(fmtStamp(last.at))}</span>`
                 + (may('maint', 'unverify')
                     ? `<button class="btn btn-sm" style="margin-left:10px;" onclick="unverifyLoadingAll()">\u21ba Unlock</button>` : '');
    return;
  }
  const part = st.done.length
    ? ` · verified: ${st.done.map(v => esc(CLAIM_PILL_LABEL[v.g] || v.g)).join(', ')}` : '';
  el.className = 'verify-bar verify-open';
  el.innerHTML = `<span>Open — ${esc(what)}${part}</span><span class="vb-spacer"></span>`
               + (may('maint', 'verify')
                   ? `<button class="btn btn-primary btn-sm" onclick="verifyLoadingAll()">✔ Verify &amp; lock</button>`
                   : `<span>Verifying needs the Verify tick on this sheet in Module Assess Control.</span>`);
}
async function verifyLoadingAll() {
  if (!mayDo('maint', 'verify',
      'You do not have permission to verify this sheet. Ask an admin to grant it in Module Assess Control.')) return;
  if (!MJMPayrollLock.ready()) { alert('Lock Controls are not set up yet — run shared/RUN_ME_npayroll_locks.sql first.'); return; }
  const ym = monthValue();
  const open = loadingVerifyState(ym).open.map(v => v.g);
  if (!open.length) { refreshPayrollTab(); return; }
  const names = open.map(g => CLAIM_PILL_LABEL[g] || g).join(', ');
  if (!confirm(`Verify Loading Seedlings for ${names}, ${monthLabel(ym)}?\n\n`
             + 'Loading Seedlings is one of the Work Maintenance jobs, so this verifies Work Maintenance '
             + `for ${names} as well. It locks straight away; somebody with the Unlock tick can take it back.`)) return;
  for (const g of open) {
    const snapshot = maintSnapshotOf(g, ym);
    const error = await MJMPayrollLock.verify(_supabase, ym, 'maint', g, userEmail || null, snapshot);
    if (error) { alert(`Could not verify ${CLAIM_PILL_LABEL[g] || g}: ` + error.message); break; }
  }
  refreshPayrollTab();
  if (typeof renderLockCalendar === 'function' && $('tab-locks')) renderLockCalendar();
}
async function unverifyLoadingAll() {
  if (!mayDo('maint', 'unverify',
      'You do not have permission to unlock this sheet. Ask an admin to grant it in Module Assess Control.')) return;
  if (typeof MJMPayrollLock === 'undefined' || !MJMPayrollLock.ready()) { alert('Lock Controls are not set up yet — run shared/RUN_ME_npayroll_locks.sql first.'); return; }
  const ym = monthValue();
  const seen = new Set(), vs = [];
  CLAIM_NURSERIES.forEach(g => {
    const v = MJMPayrollLock.verificationOf(ym, 'maint', g);
    const k = v ? String(v.scope || '') : null;
    if (v && !seen.has(k)) { seen.add(k); vs.push(v); }
  });
  if (!vs.length) { refreshPayrollTab(); return; }
  if (!confirm(`Unlock Loading Seedlings for every nursery, ${monthLabel(ym)}?\n\n`
             + 'This also re-opens Work Maintenance for those nurseries, and they will have to be verified again.')) return;
  for (const v of vs) {
    const error = await MJMPayrollLock.unverify(_supabase, ym, 'maint', v.scope || '');
    if (error) { alert('Could not unlock: ' + error.message); break; }
  }
  refreshPayrollTab();
  if (typeof renderLockCalendar === 'function' && $('tab-locks')) renderLockCalendar();
}

/* Everything the claim shows, worked out once for the screen AND the
   paper -- two copies would be a form disagreeing with the screen. */
function loadingClaimData(ym) {
  const monthTxt = maintMonthLabel(ym);
  // maintLiveView writes maint.why / maint.fromField for the nursery it is
  // asked about, and Work Maintenance reads them lazily: put them back after.
  const keepWhy = maint.why, keepField = maint.fromField;
  try { return _loadingClaimData(ym, monthTxt); }
  finally { maint.why = keepWhy; maint.fromField = keepField; }
}
function _loadingClaimData(ym, monthTxt) {
  const t = loadingJob();
  const code = t.code;
  const NS = CLAIM_NURSERIES;
  const rows = [], notes = [], rates = {};
  let capAllSum = 0, wdSum = 0, wdKnown = true, rmTotal = 0, noMonth = 0;
  const capTot = {}; NS.forEach(g => { capTot[g] = 0; });
  const unc = {}; NS.forEach(g => { unc[g] = 0; });
  const capBy = {}, wdBy = {};
  /* WHAT EACH GANG REALLY LOADED (the office: *"BNN的Collection是2K多 … Ribbon
     放BNN真正的Collection"*): every row of that Location added across the
     three columns, plus what that gang loaded with nobody on its list ticked.
     BNN's workers load off UNN plots too, so this is not the BNN column. */
  const gangUnc = {}, sub = {}, collect = {}, collectWd = {};
  NS.forEach(g => { gangUnc[g] = 0; sub[g] = { caps: {}, cap: 0, rm: 0, n: 0 }; NS.forEach(o => { sub[g].caps[o] = 0; }); });
  NS.forEach(g => {
    const frozen = maintSnapshotFor(g, ym);
    const view = frozen ? maintViewFromSnapshot(frozen) : maintLiveView(g, ym, monthTxt);
    const why = (!frozen && (maint.why || {})[code]) || {};
    const split = (frozen && frozen.loadSplit) ? frozenLoadSplit(frozen.loadSplit) : loadingCapSplit(g, ym);
    Object.keys(split.__unc || {}).forEach(o => {
      unc[o] = (unc[o] || 0) + split.__unc[o];
      gangUnc[g] += split.__unc[o];
    });
    const rate = view.rateOf(code);
    rates[g] = rate;

    /* THE NAMES ARE THE LOADING SEEDLINGS SHEET'S (the office: *"工人名字要从
       Operation那边的Loading Seedlings那边得来 … 不要show Inactive的worker"*):
       that nursery's loading crew as Worker Activity lists it, an inactive
       worker left out unless they have loading this month -- the same
       dropEmptyLeavers rule the sheet draws its columns by, so a leaver with
       work is still paid and one with none is not a line. */
    const crew = maintJobNames(g, ym, code);
    const gone = new Set((workers || []).filter(x => x.active === false).map(x => String(x.full_name).trim()));
    view.wk.filter(w => {
      if (view.capOf(w, code) || adjOf('maint', g, w, code)) return true;
      // A crew list that could not be read (no register) narrows nothing.
      return (!crew.length || crew.includes(w)) && !gone.has(String(w).trim());
    }).forEach(w => {
      const paidCap = view.capOf(w, code);
      const sp = split[w] || {};
      const caps = {};
      // A hundredth stepped on a nursery column lands in THAT column
      // (capColDelta), never in the worker own one by default.
      NS.forEach(o => { caps[o] = cap2((sp[o] || 0) + capColDelta(g, w, code, o)); });
      // A calibration, or a verified figure the live DOs no longer give,
      // has no plot: it sits under the worker's own nursery.
      const diff = cap2(paidCap - NS.reduce((x, o) => x + caps[o], 0));
      if (Math.abs(diff) >= 0.005) caps[g] = cap2(caps[g] + diff);
      const worked = paidCap ? view.rmOf(w, code) : 0;
      const adj = adjOf('maint', g, w, code);
      const pay = adj ? Number(adj.amount || 0) : worked;
      NS.forEach(o => { capTot[o] += caps[o]; sub[g].caps[o] += caps[o]; });
      const capRow = cap2(NS.reduce((x, o) => x + caps[o], 0));
      sub[g].cap += capRow; sub[g].rm += pay; sub[g].n++;
      rmTotal += pay;
      const capCal = capCalibrationOf('maint', g, w, [code], (c) => view.capWorked(w, c));
      const rmCal = calibrationOf('maint', g, w, [code], (c) => view.rmOf(w, c));
      rows.push({ g, w, caps, cap: capRow, capWorked: view.capWorked(w, code), worked, pay, paid: !!(paidCap || adj), capCal, rmCal });
    });
    if (!frozen) {
      if (why.stray && why.stray.size) {
        notes.push(`${CLAIM_PILL_LABEL[g] || g}: credited for work but with no row here, so their share is not priced: `
          + `${[...why.stray].join(', ')}. File them under this nursery in Worker System as a general worker.`);
      }
      if (why.noMonth) noMonth = why.noMonth;
    }
    if (rate == null) notes.push(`No piece rate set for ${t.label} at ${CLAIM_PILL_LABEL[g] || g} — set it under `
      + 'Nursery Operation → Work Maintenance → Setting → Piece Rate.');
  });
  if (noMonth) notes.unshift(`${noMonth} delivery order${noMonth === 1 ? '' : 's'} carr${noMonth === 1 ? 'ies' : 'y'} `
    + `no delivery date, so the loading on ${noMonth === 1 ? 'it' : 'them'} is on no claim at all. `
    + 'Key the date on the DO and it prices here.');
  rows.sort((x, y) => NS.indexOf(x.g) - NS.indexOf(y.g) || String(x.w).localeCompare(String(y.w)));
  const rateVals = [...new Set(NS.map(g => rates[g] == null ? 'x' : String(rates[g])))];
  const rateText = rateVals.length === 1
    ? maintRateTxt(t, rates[NS[0]])
    : NS.map(g => `${CLAIM_PILL_LABEL[g] || g} ${maintRateTxt(t, rates[g])}`).join(' · ');
  /* THE CARDS ARE THE COLUMNS (the office: *"grand total和上面的total是不一样
     的，怎样能够有一个row / column能够看到其实会是一样的"*). A nursery card is
     everything loaded off that nursery's plots: the column's Grand Total
     plus what nobody on a list was ticked for. So the foot reads Grand Total
     + Not claimed = Total loaded, and Total loaded is the cards, figure for
     figure. */
  NS.forEach(o => {
    unc[o] = cap2(unc[o] || 0);
    capBy[o] = cap2(capTot[o] + unc[o]);
    capAllSum += capBy[o];
    const r = rates[o];
    // A nursery with nothing loaded needs no rate to be worth RM 0.
    wdBy[o] = !capBy[o] ? 0 : (r == null ? null : Math.round(capBy[o] * Math.round(r * 100000) / 1000) / 100);
    if (wdBy[o] == null) wdKnown = false; else wdSum += wdBy[o];
  });
  const gap = wdKnown ? Math.round((wdSum - rmTotal) * 100) / 100 : 0;
  NS.forEach(g => {
    NS.forEach(o => { sub[g].caps[o] = cap2(sub[g].caps[o]); });
    sub[g].cap = cap2(sub[g].cap); sub[g].rm = Math.round(sub[g].rm * 100) / 100;
    gangUnc[g] = cap2(gangUnc[g]);
    collect[g] = cap2(sub[g].cap + gangUnc[g]);
    const r = rates[g];
    const uncRm = !gangUnc[g] ? 0 : (r == null ? null : Math.round(gangUnc[g] * Math.round(r * 100000) / 1000) / 100);
    collectWd[g] = uncRm == null ? null : Math.round((sub[g].rm + uncRm) * 100) / 100;
  });
  const capGrand = cap2(NS.reduce((x, o) => x + capTot[o], 0));
  const anyUnc = NS.some(o => unc[o]);
  return { t, code, NS, rows, notes, capTot, capGrand, unc, anyUnc, capBy, wdBy, rmTotal, capAllSum,
           wd: wdKnown ? wdSum : null, gap, rateText, sub, gangUnc, collect, collectWd };
}

function renderLoading() {
  const primary = document.getElementById('loading-primary');
  /* Fails open with everything else on this page — an unconfigured login
     answers yes — but a login explicitly refused Work Maintenance must not
     see its money again just because it reached a different tab. */
  if (!may('maint')) { if (primary) primary.classList.add('hidden'); return; }
  if (primary) primary.classList.remove('hidden');
  try { renderCustomJobClaims('seedling', () => true, 'All Sections'); } catch (e) { console.warn('[payroll] added jobs:', e); }
  const pills = $('loading-nursery-pills'); if (pills) pills.innerHTML = '';

  const ym = monthValue();
  $('loading-sub').textContent = `All nurseries · ${monthLabelFull(ym)}`;
  try { renderLoadingVerifyLine(ym); } catch (_) {}

  const D = loadingClaimData(ym);
  const { t, code, NS, rows } = D;
  renderLoadingGlance(D);
  try { renderLoadingIncentivePay(); } catch (e) { console.warn('[payroll] loading incentive:', e); }

  if (!rows.length) {
    $('loading-table').innerHTML = `<tbody><tr><td class="empty">
      No general worker on the Worker System register for BNN, UNN 1 or UNN 2.
    </td></tr></tbody>`;
    $('loading-note').textContent = D.notes.join(' ');
    return;
  }
  const gapTxt = Math.abs(D.gap) < 0.005 ? '' :
    `<div class="wd-gap" style="color:var(--danger,#c0392b);font-weight:800;margin-top:2px;">${
      D.gap > 0 ? money(D.gap) + ' not claimed' : money(-D.gap) + ' over'}</div>`;

  const head = `
    <thead>
      <tr>
        <th rowspan="3" style="width:44px;">No.</th>
        <th rowspan="3" class="l" style="width:90px;">Location</th>
        <th rowspan="3" class="l" style="width:220px;">Worker</th>
        <th colspan="${NS.length + 2}">${esc(t.label)}</th>
      </tr>
      <tr><th colspan="${NS.length + 2}">${esc(D.rateText)}${gapTxt}</th></tr>
      <tr>${NS.map(g => `<th>Capacity<br>(${esc(CLAIM_PILL_LABEL[g] || g)})</th>`).join('')}
          <th>Total<br>Capacity</th><th>Total<br>(RM)</th></tr>
    </thead>`;

  const cf = (v) => (v ? capFmt(v) : '—');
  /* GROUPED BY LOCATION, each ending in its Sub Total (the office: *"我要一个
     Sub Total就是By nursery的"*). The Sub Total's Total Capacity is what that
     gang loaded, off whichever plots -- the same figure as its card. */
  let n = 0;
  const body = NS.map(g => {
    const mine = rows.filter(r => r.g === g);
    if (!mine.length) return '';
    const S = D.sub[g];
    return mine.map(r => withMaintScope(r.g, () => `
    <tr>
      <td style="color:var(--text-faint);">${++n}</td>
      <td class="l">${esc(CLAIM_PILL_LABEL[r.g] || r.g)}</td>
      <td class="l" style="font-weight:700;color:var(--text-head);">${esc(r.w)}${
        calibrationLine(r.capCal, 'cap')}${calibrationLine(r.rmCal)}</td>
      ${NS.map(o => loadColCapCell(r, code, o)).join('')}
      <td>${cf(r.cap)}</td>
      ${earnedCell('maint', 'maint', r.g, r.w, code, t.label, r.worked)}
    </tr>`)).join('') + `
    <tr class="ls-sub" data-gang="${esc(g)}">
      <td colspan="3">Sub Total (${esc(CLAIM_PILL_LABEL[g] || g)})</td>
      ${NS.map(o => `<td>${cf(S.caps[o])}</td>`).join('')}
      <td>${cf(S.cap)}</td>
      <td>${money(S.rm)}</td>
    </tr>`;
  }).join('');

  /* Not claimed only where something WAS loaded with nobody ticked; a month
     where every DO names its gang needs no line saying nought. */
  const uncTot = cap2(NS.reduce((x, o) => x + (D.unc[o] || 0), 0));
  const foot = `
    <tfoot><tr>
      <td colspan="3">Grand Total</td>
      ${NS.map(o => `<td>${cf(D.capTot[o])}</td>`).join('')}
      <td>${cf(D.capGrand)}</td>
      <td>${money(D.rmTotal)}</td>
    </tr>${D.anyUnc ? `
    <tr class="ls-recon">
      <td colspan="3">+ Not claimed (no worker ticked)</td>
      ${NS.map(o => `<td>${cf(D.unc[o])}</td>`).join('')}
      <td>${cf(uncTot)}</td>
      <td>${D.wd == null ? '—' : money(D.gap)}</td>
    </tr>
    <tr class="ls-recon ls-recon-total">
      <td colspan="3">= Total loaded</td>
      ${NS.map(o => `<td>${cf(D.capBy[o])}</td>`).join('')}
      <td>${cf(D.capAllSum)}</td>
      <td>${D.wd == null ? '—' : money(D.wd)}</td>
    </tr>` : ''}</tfoot>`;

  $('loading-table').innerHTML = head + `<tbody>${body}</tbody>` + foot;
  try { decorateLoadingTable($('loading-table'), code, NS.length + 1); } catch (_) {}
  $('loading-note').textContent = D.notes.join(' ');
}

/* ════════════ WHEN A PAYROLL MONTH STOPS BEING EDITABLE ════════════

   Two ways, and they answer different questions.

   VERIFICATION is per sheet. Somebody with the Verify tick on that sheet says
   "this one is checked and right", and it locks the moment they do, with
   their name and the time against it. It is the normal way a month closes:
   sheet by sheet, by the person who checked it.

   THE MONTH LOCK is the whole module at once, on the calendar under System
   Setting. It auto-locks on the Nth of the following month and can be forced
   either way by somebody with Lock Controls — the backstop, and the only
   thing that can re-open a month whose sheets have been verified.

   The rules themselves are in shared/shared_npayroll_lock.js. What is here is
   what the screens do with them: which sheet a tab is, whose permission is
   asked, and how a shut sheet says so.
   ════════════════════════════════════════════════════════════════════════ */

/* A payroll sub-tab, and the thing it is showing. Work Maintenance is
   verified one NURSERY at a time — a claim checked for BNN says nothing about
   UNN 1 — and the three keyed sheets one SECTION at a time, which is the
   picker each of them already carries. Monthly Payroll has a section picker
   too, but it is a roll-up of the other sheets rather than a sheet of its
   own, so it is verified whole. */
let _maintScopeAt = null;
/* The lock asked of ONE section's cell (see LOCK_SHEETS.maint). */
function lockAllowsAt(sheet, section) {
  if (sheet !== 'maint' || !section) return lockAllows(sheet);
  const was = _maintScopeAt; _maintScopeAt = section;
  try { return lockAllows(sheet); } finally { _maintScopeAt = was; }
}
function withMaintScope(section, fn) {
  const was = _maintScopeAt; _maintScopeAt = section;
  try { return fn(); } finally { _maintScopeAt = was; }
}
const LOCK_SHEETS = {
  /* _maintScopeAt, where set, is the nursery a cell belongs to: the Loading
     Seedlings claim shows all three nurseries on one sheet, so a pencil on a
     UNN 1 row has to ask UNN 1's lock, whatever the picker says. */
  maint:    { label: 'Work Maintenance',     scope: () => (_maintScopeAt != null ? _maintScopeAt : ($('maint-nursery').value || '')) },
  /* SEED PLANTING HAS NO SCOPE, and that is the truth about it rather than a
     gap: it is only ever done in the Pre Nursery, so the tab has no section
     picker to read and the sheet is one thing a month. An empty scope is
     already what a saved row means by "the whole sheet" — Monthly Payroll
     has always been stored that way.

     WHAT VERIFYING HERE DOES, said plainly because this page WRITES NOTHING:
     it is the office's signature on the claim, and it closes nothing on this
     screen because there is nothing on this screen to close. The figures are
     keyed and Checked on Work Maintenance, which this lock does not reach —
     so a batch unchecked there after this is signed still moves the claim.
     Freezing it would mean a snapshot, the way `maint` does, and that is a
     bigger change than the office asked for; the day a signed claim is found
     to have moved is the day to do it. `shared/CHECK_...` is not owed
     either — `mjmnpayroll_verifications.sheet` is plain TEXT with no CHECK
     constraint on it, so a new sheet name needs nothing run. */
  seedplant: { label: 'Seed Planting',       scope: () => '' },
  transpl:  { label: 'Transplanting',        scope: () => $('transpl-section').value || '' },
  seedling: { label: 'Seedlings Collection', scope: () => ($('seedling-section') || {}).value || '' },
    /* LOADING SEEDLINGS INCENTIVE HAS A LOCK OF ITS OWN, apart from the
     Loading Seedlings Salary Claim (which is signed on each nursery's Work
     Maintenance). One sheet for BNN, UNN 1 and UNN 2 together, so no scope.
     Its permission is the Work Maintenance page's ticks (`page`), the same
     page the incentive is drawn on. Verifying FREEZES it: the DO values and
     the people are written into the verification as a snapshot, so a later
     AL price, a later % or a moved DO does not move a signed incentive. */
  loadinc:  { label: 'Loading Seedlings — Incentive', page: 'maint', scope: () => '' }
};
/* The Module Assess Control page a sheet's Verify / Unlock ticks live on. */
const lockPage = (sheet) => (LOCK_SHEETS[sheet] && LOCK_SHEETS[sheet].page) || sheet;
const lockScope = (sheet) => (LOCK_SHEETS[sheet] ? LOCK_SHEETS[sheet].scope() : '');
/* What the picker is currently showing, in words. Left on "All sections" it
   is every section of that sheet — which is what verifying then closes, so
   the strip has to say so rather than name nothing. */
function scopeLabel(sheet, scope) {
  /* NO_SECTION is a circle, not a nursery, so it has no register name to
     fall back on — without this the strip reads "__none". */
  if (scope === NO_SECTION) return 'work with no section';
  if (scope) return NURSERY_FULL[scope] || scope;
  if (sheet === 'maint')   return 'every nursery';
  /* Seed planting is only ever done in the Pre Nursery, so its empty scope
     is not "all sections" — a strip reading that over a sheet with one
     place on it invites the question of which others there are. */
  if (sheet === 'seedplant') return 'the Pre Nursery';
  if (sheet === 'loadinc')   return 'BNN, UNN 1 and UNN 2';
  return 'all sections';
}

/* Is the sheet on screen shut, and why. Everything that writes asks this. */
function sheetLocked(sheet) {
  if (typeof MJMPayrollLock === 'undefined') return false;
  return MJMPayrollLock.isSheetLocked(monthValue(), sheet, lockScope(sheet));
}
function sheetLockReason(sheet) {
  if (typeof MJMPayrollLock === 'undefined') return null;
  return MJMPayrollLock.lockReason(monthValue(), sheet, lockScope(sheet));
}

/* Refuse a write, saying which of the two is holding it — a message that only
   says "locked" leaves somebody hunting for a switch that may not be the one
   in their way. */
function lockAllows(sheet) {
  const why = sheetLockReason(sheet);
  if (!why) return true;
  const m = monthLabel(monthValue());
  alert(why.kind === 'month'
    ? `${m} is locked, so nothing on any payroll sheet for that month can be changed.\n\n`
      + 'Somebody with Lock Controls can re-open it under System Setting.'
    : `${LOCK_SHEETS[sheet].label} for ${scopeLabel(sheet, lockScope(sheet))} was verified by `
      + `${whoName(why.by)} on ${fmtStamp(why.at)}, so it is closed.\n\n`
      + 'Unlock it on the strip above the sheet, or re-open the whole month under '
      + 'System Setting.');
  return false;
}

/* Who, as a name. MJMPeople is loaded at boot; if it is not there — an old
   cached copy of the page — the email still shows, which is the thing it was
   before and not a failure. */
function whoName(v) {
  if (!v) return 'somebody';
  try { return (typeof MJMPeople !== 'undefined' ? MJMPeople.name(v) : v) || v; }
  catch (_) { return v; }
}

function fmtStamp(t) {
  if (!t) return '—';
  const d = new Date(t);
  if (isNaN(d)) return String(t).slice(0, 10);
  return d.toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: 'numeric' })
       + ', ' + d.toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' });
}

/* ── The strip above each sheet ──────────────────────────────────────────
   Drawn on every render, because the month picker and the nursery/section
   picker both change what it is answering about. */
/* `targetId` lets a second screen of the same sheet carry its own copy of
   the bar — Loading Seedlings' #vb-loading reads the 'maint' sheet (see
   loadingJob()) into its own element rather than #vb-maint, which belongs
   to the Work Maintenance tab. Every onclick inside still names the real
   sheet, so pressing Verify from either copy does the one true thing. */
function renderVerifyBar(sheet, targetId) {
  const el = $(targetId || ('vb-' + sheet));
  if (!el) return;
  _renderVerifyBar(sheet, el);
  if (sheet !== 'maint') {
    if (!['seedplant', 'transpl', 'loadinc'].includes(sheet)) return;
    try {
      const why = (typeof MJMPayrollLock !== 'undefined' && MJMPayrollLock.ready()) ? sheetLockReason(sheet) : null;
      renderDriftNotice(el, (why && why.kind !== 'month') ? [{ g: '', lines: sheetDrift(sheet, lockScope(sheet), monthValue()) }] : [],
        `reverifySheet('${sheet}')`, lockPage(sheet));
    } catch (e) { console.warn('[payroll] drift:', e); }
    return;
  }
  /* Operation changed under this verified nursery: say so under the strip. */
  try {
    const why = (typeof MJMPayrollLock !== 'undefined' && MJMPayrollLock.ready()) ? sheetLockReason('maint') : null;
    const g = lockScope('maint');
    renderDriftNotice(el, (why && why.kind !== 'month' && g) ? [{ g, lines: maintDrift(g, monthValue()) }] : [],
      `reverifyMaint(['${g}'])`);
  } catch (e) { console.warn('[payroll] drift:', e); }
}
function _renderVerifyBar(sheet, el) {
  if (typeof MJMPayrollLock === 'undefined' || !MJMPayrollLock.ready()) { el.className = 'verify-bar'; el.innerHTML = ''; return; }
  const ym    = monthValue();
  const scope = lockScope(sheet);
  const why   = sheetLockReason(sheet);
  const mayVerify = may(lockPage(sheet), 'verify');
  const what  = `${LOCK_SHEETS[sheet].label} · ${scopeLabel(sheet, scope)} · ${monthLabel(ym)}`;

  if (why && why.kind === 'month') {
    el.className = 'verify-bar verify-locked';
    el.innerHTML = `<span>🔒 ${esc(monthLabel(ym))} is locked — every payroll sheet for this month is closed.</span>`
                 + `<span class="vb-spacer"></span>`
                 + `<span>Re-open it under System Setting.</span>`;
    return;
  }
  if (why) {
    el.className = 'verify-bar verify-done';
    el.innerHTML = `<span>✔ Verified — ${esc(what)}</span>`
                 + `<span class="vb-spacer"></span>`
                 + `<span class="vb-who">${esc(whoName(why.by))}</span>`
                 + `<span>${esc(fmtStamp(why.at))}</span>`
                 /* ── 2. Taking it back ──
                    A sheet verified by mistake used to need somebody with
                    Lock Controls to re-open the WHOLE month — every other
                    sheet of it with it — which is a sledgehammer for one
                    wrong press. This undoes the one sheet and nothing else.
                    Its own permission, because it is not the same question
                    as being allowed to verify: the person who signs a sheet
                    is not automatically the person who may unsign it. */
                 + (may(lockPage(sheet), 'unverify')
                     ? `<button class="btn btn-sm" style="margin-left:10px;"
                          onclick="unverifySheet('${sheet}')">\u21ba Unlock</button>`
                     : '');
    return;
  }
  el.className = 'verify-bar verify-open';
  el.innerHTML = `<span>Open — ${esc(what)}</span>`
               + `<span class="vb-spacer"></span>`
               + (mayVerify
                   ? `<button class="btn btn-primary btn-sm" onclick="verifySheet('${sheet}')">✔ Verify &amp; lock</button>`
                   : `<span>Verifying needs the Verify tick on this sheet in Module Assess Control.</span>`);
}

/* Verifying is the act that closes a sheet, so it asks plainly first: it
   cannot be taken back from this screen, only by re-opening the month. */
async function verifySheet(sheet) {
  if (!mayDo(lockPage(sheet), 'verify',
      'You do not have permission to verify this sheet. Ask an admin to grant it in Module Assess Control.')) return;
  if (!MJMPayrollLock.ready()) {
    alert('Lock Controls are not set up yet — run shared/RUN_ME_npayroll_locks.sql first.');
    return;
  }
  const ym = monthValue(), scope = lockScope(sheet);
  if (!confirm(`Verify ${LOCK_SHEETS[sheet].label} for ${scopeLabel(sheet, scope)}, ${monthLabel(ym)}?\n\n`
             + 'It locks straight away and nothing on it can be changed after that. Somebody with '
             + 'the Unlock tick can take it back; otherwise it needs Lock Controls and the whole '
             + 'month.')) return;
  /* Work Maintenance is priced off Worker Record, a screen this lock does
     not reach — so verifying it also freezes what the claim shows (see the
     block above renderMaintGlance), not only what can be edited here.
     Worker Record stays exactly as live and editable as always; this is the
     claim choosing to stop reading it. */
  if (sheet === 'loadinc' && !li.loaded) await loadLoadingIncentive();
  if (sheet === 'seedplant' && !sheetLiveReady('seedplant', ym)) await loadSeedPlanting(maintMonthLabel(ym));
  if (['seedplant', 'transpl'].includes(sheet) && !sheetLiveReady(sheet, ym)) {
    alert('The figures for this sheet are still loading. Try again in a moment.'); return;
  }
  const snapshot = sheet === 'maint' ? maintSnapshotOf(scope, ym) : sheetSnapshotOf(sheet, scope, ym);
  const error = await MJMPayrollLock.verify(_supabase, ym, sheet, scope, userEmail || null, snapshot);
  if (error) { alert('Could not verify: ' + error.message); return; }
  refreshPayrollTab();
  if (typeof renderLockCalendar === 'function' && $('tab-locks')) renderLockCalendar();
}

/* Taking one sheet's verification back, and nothing else with it.

   Separate from Lock Controls on purpose. That re-opens the whole MONTH —
   every sheet of it, every nursery — which is the right tool for a month
   that has to be re-run and much too big for one sheet signed in error.

   Its own permission for the same reason verifying has one: being trusted
   to say a sheet is right is not the same as being trusted to unsay it. */
async function unverifySheet(sheet) {
  if (!mayDo(lockPage(sheet), 'unverify',
      'You do not have permission to unlock this sheet. Ask an admin to grant it in Module Assess Control.')) return;
  if (typeof MJMPayrollLock === 'undefined' || !MJMPayrollLock.ready()) {
    alert('Lock Controls are not set up yet — run shared/RUN_ME_npayroll_locks.sql first.');
    return;
  }
  const ym = monthValue(), scope = lockScope(sheet);
  const v  = MJMPayrollLock.verificationOf(ym, sheet, scope);
  if (!v) { refreshPayrollTab(); return; }
  /* The verification that closes this sheet may have been filed with NO
     scope — somebody verifying with the picker on "All sections" closes
     every section at once. Taking it off re-opens all of them, so say so
     rather than letting one nursery's unlock quietly open three. */
  const wide = !String(v.scope || '').trim();
  if (!confirm(`Unlock ${LOCK_SHEETS[sheet].label} for ${scopeLabel(sheet, scope)}, ${monthLabel(ym)}?\n\n`
             + `It was verified by ${whoName(v.verified_by)} on ${fmtStamp(v.verified_at)}.`
             + (wide ? '\n\nThat verification covers EVERY section of this sheet, so this re-opens '
                     + 'all of them, not only the one on screen.' : '')
             + '\n\nThe sheet becomes editable again and will have to be verified a second time.')) return;
  const error = await MJMPayrollLock.unverify(_supabase, ym, sheet, v.scope || '');
  if (error) { alert('Could not unlock: ' + error.message); return; }
  refreshPayrollTab();
  if (typeof renderLockCalendar === 'function' && $('tab-locks')) renderLockCalendar();
}

/* ── Lock Controls ──────────────────────────────────────────────────── */

const LOCK_MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
let _lockYear = new Date().getFullYear();

function initLockControls() {
  const y = $('lk-year');
  if (!y) return;
  const now = new Date().getFullYear();
  const years = [];
  for (let i = now - 5; i <= now + 1; i++) years.push(i);
  y.innerHTML = years.map(v => `<option value="${v}">${v}</option>`).join('');
  y.value = String(_lockYear);
  const setup = $('lock-setup');
  if (setup) setup.classList.toggle('hidden', MJMPayrollLock.ready());
  $('lk-day').value = MJMPayrollLock.currentLockDay();
  renderLockCalendar();
}

function renderLockCalendar() {
  const box = $('lk-months');
  if (!box) return;
  _lockYear = Number($('lk-year').value) || _lockYear;
  const mayLock = may('locks', 'manage');
  const ready = MJMPayrollLock.ready();

  box.innerHTML = LOCK_MONTHS.map((name, i) => {
    const month  = i + 1;
    const locked = ready && MJMPayrollLock.isMonthLocked(_lockYear, month);
    const row    = MJMPayrollLock.lockRow(_lockYear, month);
    const manual = !!(row && row.manual_override !== null && row.manual_override !== undefined);
    const when   = MJMPayrollLock.autoLockDateFor(_lockYear, month);
    const ym     = `${_lockYear}-${String(month).padStart(2, '0')}`;
    const nVer   = MJMPayrollLock.verificationsFor(ym).length;
    return `<button type="button" class="lock-month ${locked ? 'lock-shut' : 'lock-open'}"
              ${mayLock && ready ? '' : 'disabled'}
              onclick="toggleLockMonth(${month})"
              title="${locked ? 'Locked' : 'Open'}${manual ? ' by hand' : ' by the calendar'}${
                nVer ? ` · ${nVer} sheet${nVer === 1 ? '' : 's'} verified` : ''}">
              <span class="lm-icon">${locked ? '🔒' : '🔓'}</span>
              <span class="lm-name">${name}</span>
              <span class="lm-how">${manual ? 'By hand' : 'Auto'}</span>
              <span class="lm-date">${when.toISOString().slice(0, 10)}</span>
              ${nVer ? `<span class="lm-date">${nVer} verified</span>` : ''}
            </button>`;
  }).join('');

  const allOpen = LOCK_MONTHS.every((_, i) => !MJMPayrollLock.isMonthLocked(_lockYear, i + 1));
  const t = $('lk-toggle-all');
  t.textContent = allOpen ? `🔒 Lock all ${_lockYear}` : `🔓 Unlock all ${_lockYear}`;
  t.disabled = !mayLock || !ready;
  $('lk-day').disabled = !mayLock || !ready;
  $('lk-day-save').disabled = !mayLock || !ready;

  $('lk-note').textContent = !ready
    ? 'Lock Controls are not set up yet — nothing locks and nothing can be verified.'
    : mayLock
      ? 'Re-opening a month keeps every verification on it: a verified sheet stays closed until '
      + 'somebody presses Unlock on that sheet itself.'
      : 'You can see this calendar, but changing it needs Lock Controls in Module Assess Control.';
}

/* Forcing one month either way. Re-opening the MONTH leaves every sheet
   verification in place: the office asked for exactly that -- a sheet they
   verified stays verified and closed, and is taken back one sheet at a time
   with the Unlock on its own strip. isSheetLocked asks the month OR the
   verification, so a verified sheet in an open month stays shut. */
async function toggleLockMonth(month) {
  if (!mayDo('locks', 'manage',
      'You do not have permission to change the lock calendar. Ask an admin to grant it in Module Assess Control.')) return;
  const locked = MJMPayrollLock.isMonthLocked(_lockYear, month);
  const ym = `${_lockYear}-${String(month).padStart(2, '0')}`;
  const vers = MJMPayrollLock.verificationsFor(ym);
  if (locked) {
    if (!confirm(`Re-open ${LOCK_MONTHS[month - 1]} ${_lockYear} for editing?`
      + (vers.length
          ? `\n\n${vers.length} sheet${vers.length === 1 ? ' is' : 's are'} verified on that month and `
            + `${vers.length === 1 ? 'stays' : 'stay'} verified and closed. Unlock a sheet on its own strip to change it.`
          : ''))) return;
  } else if (!confirm(`Lock ${LOCK_MONTHS[month - 1]} ${_lockYear}?\n\n`
                    + 'Every payroll sheet for that month stops being editable.')) return;

  const error = await MJMPayrollLock.setManualOverride(_supabase, _lockYear, month, !locked, userEmail || null);
  if (error) { alert('Could not change the lock: ' + error.message); return; }
  renderLockCalendar();
  refreshPayrollTab();
}

/* "Lock all" does NOT force twelve months shut — that would freeze months
   whose own auto-lock date has not arrived. It clears the overrides back to
   the computed default, which already means "locked if its date has passed".
   Same reasoning as the Delivery Order calendar's own button. */
async function toggleLockYear() {
  if (!mayDo('locks', 'manage',
      'You do not have permission to change the lock calendar. Ask an admin to grant it in Module Assess Control.')) return;
  const allOpen = LOCK_MONTHS.every((_, i) => !MJMPayrollLock.isMonthLocked(_lockYear, i + 1));
  if (!confirm(allOpen
      ? `Lock ${_lockYear} back to the calendar?\n\nEvery month whose lock day has passed closes; the rest stay open.`
      : `Unlock every month of ${_lockYear}?\n\nVerifications are kept — a verified sheet stays closed until its own month is re-opened.`)) return;
  const error = allOpen
    ? await MJMPayrollLock.clearManualOverrideForYear(_supabase, _lockYear, userEmail || null)
    : await MJMPayrollLock.setManualOverrideForYear(_supabase, _lockYear, false, userEmail || null);
  if (error) { alert('Could not change the year: ' + error.message); return; }
  renderLockCalendar();
  refreshPayrollTab();
}

async function saveLockDay() {
  if (!mayDo('locks', 'manage',
      'You do not have permission to change the lock day. Ask an admin to grant it in Module Assess Control.')) return;
  const day = parseInt($('lk-day').value, 10);
  if (!(day >= 1 && day <= 28)) { alert('Pick a day between 1 and 28.'); return; }
  const error = await MJMPayrollLock.setLockDay(_supabase, day, userEmail || null);
  if (error) { alert('Could not save the lock day: ' + error.message); return; }
  renderLockCalendar();
}

/* ════════════ MONTHLY PAYROLL ════════════ */
/* ── OPERATION PAYROLL SUMMARY ───────────────────────────────────────────
   It was the Monthly Payroll, three columns. The office: *"Monthly Payroll
   改成 Operation Payroll Summary。然后里面就是全部Active Worker的Record, 用
   Nursery区分，然后list出他们整个月做了有多少钱，比如如果Payroll Record有什么
   就要出什么"*. So it is every active worker, under their nursery, with a
   column for every Payroll Record: Work Maintenance, Seed Planting, Soil
   Filling to Hyplug, Transplanting, Culling Monitoring, Loading Seedlings,
   Loading Seedlings Incentive, and every job the office added (one column
   each, by its own name).

   EVERY FIGURE IS THE SHEET'S OWN: the same pricing and the same
   adjustments as the sheet it comes from, so the summary cannot disagree
   with a sheet. The KEY did not move (`monthly`): verifications, ticks and
   links keep it.

   `maint` / `transpl` / `seedling` stay on every row with their old meaning,
   because the Dashboard and its trend read them for months that are not
   open; Seed Planting, Hyplug and the Loading Incentive are read only for
   the open month, so they are in `cols` (opts.summary) and not in those. */
const SUMMARY_COLS = [
  { k: 'wm',          label: 'Work Maintenance' },
  { k: 'seed',        label: 'Seed Planting' },
  { k: 'hyplug_soil', label: 'Soil Filling to Hyplug' },
  { k: 'tp',          label: 'Transplanting' },
  { k: 'cull',        label: 'Culling Monitoring' },
  { k: 'loading',     label: 'Loading Seedlings' },
  { k: 'loadinc',     label: 'Loading Seedlings Incentive' }
];
const SUMMARY_SECTION_ORDER = ['PN', 'BNN', 'UNN1', 'UNN2'];
function monthlyRows(sec, opts) {
  const secFilter = sec !== undefined ? sec : ($('monthly-section').value || '');
  const summary = !!(opts && opts.summary);
  const month = monthValue();
  const monthTxt = maintMonthLabel(month);
  const extra = {};             // added-job and keyed columns that turned up: key -> label

  // Start from the payroll's own worker list.
  const rows = new Map();
  const keyFor = (name, section) => `${section}${name.toLowerCase()}`;
  const touch = (name, section) => {
    const k = keyFor(name, section);
    if (!rows.has(k)) rows.set(k, { name, section, maint: 0, transpl: 0, seedling: 0, other: 0, cols: {} });
    return rows.get(k);
  };
  const add = (row, col, amt) => { if (amt) row.cols[col] = (row.cols[col] || 0) + amt; };

  workers.filter(w => w.active !== false && (!secFilter || (w.section || '') === secFilter))
         .forEach(w => touch(w.full_name, w.section || ''));

  // Work Maintenance — matched by name against the maintenance module's list.
  // Resolved to the Worker System, the register of record, and filed under
  // ITS section, so one person is not two rows. Loading Seedlings is one of
  // its jobs and is split out into a column of its own.
  const byName = new Map();
  /* Two register rows can share a name (a duplicate signup the office
     rejected beside the real row, Muhamad Azhar): the ACTIVE row wins, or
     the name is filed under the rejected row's empty section. */
  const liveRank = w => (w.active !== false ? 2 : 0) + (w.section ? 1 : 0);
  workers.forEach(w => {
    if (!w.full_name) return;
    const k = w.full_name.trim().toLowerCase(), had = byName.get(k);
    if (!had || liveRank(w) > liveRank(had)) byName.set(k, w);
  });

  ['PN','BNN','UNN1','UNN2'].forEach(n => {
    const wk = maintClaimNames(n, month);
    if (!wk.length) return;
    const per = maintTotals(n, monthTxt, month);
    const rateOf = c => maintRateOf(n, c);
    const worked = w => code => {
      const r = rateOf(code);
      if (r == null) return 0;
      const cap = cap2(per[w] ? per[w][code] : 0);
      return Math.round(cap * Math.round(r * 100000) / 1000) / 100;
    };
    const wmCodes = MAINT_TYPES.map(t => t.code).filter(c => c !== 'loading_seedlings');
    const ldCodes = MAINT_TYPES.some(t => t.code === 'loading_seedlings') ? ['loading_seedlings'] : [];
    wk.forEach(w => {
      const known = byName.get(String(w).trim().toLowerCase());
      const section = known ? (known.section || '') : n;
      if (secFilter && section !== secFilter) return;
      /* Adjusted where somebody adjusted it — the claim pays what the Work
         Maintenance sheet shows. Filed under the nursery, which is how that
         sheet is scoped. */
      const wm = earnedAfterAdj('maint', n, w, wmCodes, worked(w));
      const ld = ldCodes.length ? earnedAfterAdj('maint', n, w, ldCodes, worked(w)) : 0;
      if (!wm && !ld) return;
      const row = touch(known ? known.full_name : w, section);
      row.maint += wm + ld;
      add(row, 'wm', wm); add(row, 'loading', ld);
    });
  });

  /* The FC Portal's transplanting, priced the way the sheet prices it:
     capacity per worker per job first, THEN the rate. */
  {
    const tl = transplantFieldLines().filter(l => l.known);
    const rateOfKey = key => {
      const hit = tl.find(x => x.key === key && x.rate != null);
      return hit ? hit.rate : null;
    };
    const who = new Map();
    tl.forEach(l => {
      const name = l.known.full_name;
      if (!who.has(name)) who.set(name, { section: l.known.section || '', caps: {} });
      const e = who.get(name);
      e.caps[l.key] = (e.caps[l.key] || 0) + Number(l.qty || 0);
    });
    who.forEach((e, name) => {
      if (secFilter && e.section !== secFilter) return;
      const amt = earnedAfterAdj('transplanting', e.section, name,
        Object.keys(e.caps), key => {
          const r = rateOfKey(key);
          if (r == null) return 0;
          return Math.round(cap2(e.caps[key]) * Math.round(r * 100000) / 1000) / 100;
        });
      if (amt) { const row = touch(name, e.section); row.transpl += amt; add(row, 'tp', amt); }
    });
  }

  /* Culling Monitoring, worked out over every nursery and filed under the
     person's own section. It is the Transplanting sheet's, so `transpl`. */
  try {
    cullIncentivePay(cullIncentivePlots(''), '').forEach(p => {
      if (!p.known || !p.amount) return;
      if (secFilter && (p.section || '') !== secFilter) return;
      const row = touch(p.known.full_name, p.section || '');
      row.transpl += p.amount; add(row, 'cull', p.amount);
    });
  } catch (e) { console.warn('[payroll] culling incentive left off the summary:', e); }

  /* Jobs the office added, CHECKED rows only: a column each, by name. */
  try {
    customJobLines().forEach(l => {
      if (!l.known || !l.amount) return;
      if (secFilter && (l.section || '') !== secFilter) return;
      const row = touch(l.known.full_name, l.known.section || '');
      const sh = customJobSheet(l.job);
      if (sh === 'maint') row.maint += l.amount;
      else if (sh === 'seedling') row.seedling += l.amount;
      else row.transpl += l.amount;
      const ck = 'cj:' + l.job.key;
      extra[ck] = l.job.label || l.job.key;
      add(row, ck, l.amount);
    });
  } catch (e) { console.warn('[payroll] added jobs left off the summary:', e); }

  // Keyed sheets.
  entries.filter(e => e.month === month).forEach(e => {
    const w = workers.find(x => x.id === e.worker_id);
    if (!w) return;
    if (secFilter && (w.section || '') !== secFilter) return;
    const row = touch(w.full_name, w.section || '');
    if (e.category === 'transplanting') { row.transpl += Number(e.amount || 0); add(row, 'tp', Number(e.amount || 0)); }
    if (e.category === 'seedlings') {
      row.seedling += Number(e.amount || 0);
      extra.keyed = 'Seedlings Collection (keyed)';
      add(row, 'keyed', Number(e.amount || 0));
    }
  });

  if (summary) {
    /* Seed Planting and Soil Filling to Hyplug: the Pre Nursery claim as the
       sheet shows it (signed figures where it is verified). Names are
       picked by hand there, so one the register cannot place is still a
       row, under the Pre Nursery, rather than money on no line. */
    if (_seedPlant.month === monthTxt && Array.isArray(_seedPlant.rows)) {
      try {
        seedPlantView(month).jobs.forEach(j => j.claim.people.forEach(p => {
          const known = byName.get(String(p.name).trim().toLowerCase());
          const section = known ? (known.section || '') : 'PN';
          if (secFilter && section !== secFilter) return;
          add(touch(known ? known.full_name : p.name, section), j.job, p.amount);
        }));
      } catch (e) { console.warn('[payroll] Pre Nursery left off the summary:', e); }
    }
    /* Loading Seedlings Incentive, as the sheet shows it. */
    if (li.loaded) {
      try {
        liView(month).people.forEach(p => {
          if (!p.amount) return;
          const known = byName.get(String(p.name).trim().toLowerCase());
          const section = known ? (known.section || '') : (p.section || '');
          if (secFilter && section !== secFilter) return;
          add(touch(known ? known.full_name : p.name, section), 'loadinc', p.amount);
        });
      } catch (e) { console.warn('[payroll] loading incentive left off the summary:', e); }
    }
  }

  const list = [...rows.values()].map(r => {
    Object.keys(r.cols).forEach(k => { r.cols[k] = Math.round(r.cols[k] * 100) / 100; });
    const all = Object.values(r.cols).reduce((a, v) => a + v, 0);
    return { ...r, total: r.maint + r.transpl + r.seedling, all: Math.round(all * 100) / 100 };
  })
    .filter(r => (summary ? r.all : r.total) > 0 || !secFilter)
    .sort((a, b) => summarySectionRank(a.section) - summarySectionRank(b.section)
      || (a.section || '').localeCompare(b.section || '') || a.name.localeCompare(b.name));
  Object.defineProperty(list, 'extra', { value: extra, enumerable: false });
  return list;
}
/* THE SECTIONS FOLLOW THE WORKER SYSTEM: Pre Nursery, Main Nursery (BNN,
   UNN1, UNN2), Estate, Others, in that order, out of the same
   shared_worker_locations.js the Team Board draws its columns from. A
   section no location recognises comes after them; no section at all last. */
function summaryLocationOf(s) {
  const L = window.MJMWorkerLocations;
  if (!s || s === NO_SECTION || !L || typeof L.locationOf !== 'function') return null;
  return L.locationOf(String(s).replace(/\s+/g, '').toUpperCase());
}
function summarySectionRank(s) {
  if (!s || s === NO_SECTION) return 9999;
  const L = window.MJMWorkerLocations;
  const locs = (L && L.LOCATIONS) || [];
  const loc = summaryLocationOf(s);
  const li = loc ? locs.indexOf(loc) : -1;
  const within = SUMMARY_SECTION_ORDER.indexOf(s);
  return (li < 0 ? locs.length : li) * 100 + (within < 0 ? 50 : within);
}
/* The register row a name means. Two rows can share a name (a duplicate
   signup the office rejected beside the real row, Muhamad Azhar), so the
   ACTIVE row with a section wins over an inactive or unfiled one. */
function workerByName(name) {
  const k = String(name == null ? '' : name).trim().toLowerCase();
  const rank = w => (w.active !== false ? 2 : 0) + (w.section ? 1 : 0);
  let best = null;
  (workers || []).forEach(w => {
    if ((w.full_name || '').trim().toLowerCase() === k && (!best || rank(w) > rank(best))) best = w;
  });
  return best;
}
/* An added job is keyed cj_xxxx; the heading is the NAME the office gave it
   on Work Maintenance, never the key. */
function summaryJobLabel(k) {
  const key = String(k || '').replace(/^cj:/, '');
  const j = (typeof maintCustomJobs !== 'undefined' ? maintCustomJobs : []).find(x => x && x.key === key);
  return j && String(j.label || '').trim() ? String(j.label).trim() : 'Added job';
}
/* The columns a summary list shows: every Payroll Record, plus an added job
   or keyed sheet only where it carries money this month. */
function summaryColumns(list) {
  const extra = Object.assign({}, (list && list.extra) || {});
  (list || []).forEach(r => Object.keys(r.cols || {}).forEach(k => {
    if (!SUMMARY_COLS.some(c => c.k === k) && !extra[k])
      extra[k] = k === 'keyed' ? 'Seedlings Collection (keyed)' : summaryJobLabel(k);
  }));
  return SUMMARY_COLS.concat(Object.keys(extra).map(k => ({ k, label: extra[k] })));
}
/* Rows signed before the summary existed carry three figures and no cols. */
function summaryRowOf(r) {
  if (r.cols) return r;
  const cols = {};
  if (r.maint) cols.wm = r.maint;
  if (r.transpl) cols.tp = r.transpl;
  if (r.seedling) cols.keyed = r.seedling;
  return Object.assign({}, r, { cols, all: Number(r.total) || 0 });
}
function summaryGroups(list) {
  const out = [];
  list.forEach(r => {
    const g = r.section || '';
    let grp = out[out.length - 1];
    if (!grp || grp.section !== g) { grp = { section: g, rows: [] }; out.push(grp); }
    grp.rows.push(r);
  });
  return out;
}
/* Named the way the Worker System heads it: the location, then the section. */
const summarySectionName = s => {
  if (!s || s === NO_SECTION) return 'No section';
  const loc = summaryLocationOf(s);
  if (!loc) return SECTION_NAME[s] || s;
  return loc.name.toUpperCase() === String(s).toUpperCase() ? loc.name : `${loc.name} — ${s}`;
};
/* A heading on two lines: an added job is its name over its description;
   any other is split at the space nearest its middle. */
/* The lines of a heading, for the screen and the PDF alike: { lines, desc }. */
function summaryHeadLines(c) {
  const j = String(c.k || '').indexOf('cj:') === 0
    ? (typeof maintCustomJobs !== 'undefined' ? maintCustomJobs : []).find(x => x && 'cj:' + x.key === c.k) : null;
  const desc = j && String(j.desc || '').trim();
  if (desc) return { lines: [String(c.label), desc], desc: true };
  const w = String(c.label || '').split(' ');
  if (w.length < 2) return { lines: [String(c.label || '')], desc: false };
  let best = 1, diff = Infinity;
  for (let i = 1; i < w.length; i++) {
    const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length);
    if (d < diff) { diff = d; best = i; }
  }
  return { lines: [w.slice(0, best).join(' '), w.slice(best).join(' ')], desc: false };
}
function summaryHeadHtml(c) {
  const h = summaryHeadLines(c);
  if (h.desc) return `${esc(h.lines[0])}<br><span class="sum-desc">${esc(h.lines[1])}</span>`;
  return h.lines.map(esc).join('<br>');
}
/* Each part of the summary opens and closes on its heading. Kept per page
   load only. */
const _sumShut = new Set();
function toggleSummarySec(key) {
  if (_sumShut.has(key)) _sumShut.delete(key); else _sumShut.add(key);
  renderMonthly();
}
function summarySecHtml(key, title, meta, body) {
  const shut = _sumShut.has(key);
  return `<div class="sum-sec${shut ? ' shut' : ''}" data-key="${esc(key)}">
    <button type="button" class="sum-head" aria-expanded="${shut ? 'false' : 'true'}"
      onclick="toggleSummarySec('${esc(key).replace(/'/g, '&#39;')}')">
      <svg class="sum-caret" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
      <span class="sum-title">${esc(title)}</span>
      <span class="sum-meta">${esc(meta)}</span>
    </button>
    <div class="card sum-card"${shut ? ' hidden' : ''}>${body}</div>
  </div>`;
}

function renderMonthly() {
  const ym = monthValue();
  const secFilter = $('monthly-section').value || '';
  const subEl = $('monthly-sub');
  if (subEl) {
    const secName = s => s === NO_SECTION ? 'No section' : (SECTION_NAME[s] || s);
    subEl.textContent = `${secFilter ? secName(secFilter) : 'All Sections'} · ${monthLabelFull(ym)}`;
  }
  /* The Pre Nursery and the Loading Incentive are read when their own sheet
     opens; the summary needs them too, so it asks and draws again. */
  const monthTxt = maintMonthLabel(ym);
  if ((_seedPlant.month !== monthTxt || _seedPlant.rows === null) && !_seedPlant.loading)
    loadSeedPlanting(monthTxt).then(() => { if (activeSub() === 'monthly') renderMonthly(); });
  if (!li.loaded && !li.loading)
    loadLoadingIncentive().then(() => { if (activeSub() === 'monthly') renderMonthly(); });

  /* HOW IT IS SEPARATED. Not everybody has every kind of pay -- a gang
     worker has no incentive, a Field Conductor no Work Maintenance -- so one
     wide table of every column is mostly dashes. The office asked what reads
     clearest: ONE TABLE PER NURSERY, each carrying only the columns that
     nursery has money in, so an Incentive column is there only where
     somebody earns one. The overview on top is the nurseries against every
     column, with the grand total. Every active worker is still listed. */
  const list = monthlyView().map(summaryRowOf);
  const all = summaryColumns(list);
  const fig = v => v ? money(v) : '—';
  const sumOf = (rs, k) => rs.reduce((s, r) => s + ((r.cols || {})[k] || 0), 0);
  const groups = summaryGroups(list);
  const used = all.filter(c => sumOf(list, c.k));
  const grand = list.reduce((s, r) => s + r.all, 0);

  const overview = list.length ? `
    <thead><tr>
      <th class="l">Section</th><th style="width:80px;">Workers</th>
      ${used.map(c => `<th>${summaryHeadHtml(c)}</th>`).join('')}
      <th style="width:120px;">Total</th>
    </tr></thead>
    <tbody>${groups.map(g => `<tr>
      <td class="l" style="font-weight:700;color:var(--text-head);">${esc(summarySectionName(g.section))}</td>
      <td>${g.rows.length}</td>
      ${used.map(c => `<td>${fig(sumOf(g.rows, c.k))}</td>`).join('')}
      <td class="money">${money(g.rows.reduce((s, r) => s + r.all, 0))}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td class="l" colspan="2">GRAND TOTAL — ${esc(monthLabelFull(ym))}</td>
      ${used.map(c => `<td>${money(sumOf(list, c.k))}</td>`).join('')}
      <td>${money(grand)}</td></tr></tfoot>`
    : `<tbody><tr><td class="empty">Nothing earned in ${esc(monthLabel(ym))} yet.</td></tr></tbody>`;
  const ov = $('monthly-overview');
  if (ov) ov.innerHTML = summarySecHtml('__overview', 'MJM Nursery',
    `${list.length} worker${list.length === 1 ? '' : 's'} · ${money(grand)}`,
    `<div class="tbl-wrap"><table id="monthly-table">${overview}</table></div>`);

  const box = $('monthly-groups');
  if (box) box.innerHTML = groups.map(g => {
    const cols = all.filter(c => sumOf(g.rows, c.k));
    const sub = g.rows.reduce((s, r) => s + r.all, 0);
    return summarySecHtml(g.section || '__none', summarySectionName(g.section),
      `${g.rows.length} worker${g.rows.length === 1 ? '' : 's'} · ${money(sub)}`,
      `<div class="tbl-wrap"><table class="sum-table" data-section="${esc(g.section)}">
      <thead><tr><th style="width:44px;">No.</th><th class="l">Worker</th>
        ${cols.map(c => `<th>${summaryHeadHtml(c)}</th>`).join('')}<th style="width:120px;">Total</th></tr></thead>
      <tbody>${g.rows.map((r, i) => `<tr>
        <td style="color:var(--text-faint);">${i + 1}</td>
        <td class="l" style="font-weight:700;color:var(--text-head);">${esc(r.name)}</td>
        ${cols.map(c => `<td>${fig((r.cols || {})[c.k])}</td>`).join('')}
        <td class="money">${money(r.all)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td class="l" colspan="2">Subtotal — ${esc(summarySectionName(g.section))}</td>
        ${cols.map(c => `<td>${money(sumOf(g.rows, c.k))}</td>`).join('')}
        <td>${money(sub)}</td></tr></tfoot></table></div>`);
  }).join('');

  $('monthly-note').textContent =
    'Every active worker, under their section, with what each Payroll Record pays them this month. Each figure is read from that Payroll Record, so this summary is not verified on its own.';
}

/* ════════════ DASHBOARD · APPROVAL · REPORT ════════════
   Three pages of the side bar that read what the sheets already worked out
   and add nothing of their own: the Dashboard is the Monthly Payroll's own
   figures (monthlyRows, all sections), Approval is the verifications every
   strip already reads, and Report hands each form to the same builder the
   sheet's own download button used to call. A second copy of any of those
   would be a page that disagrees with the sheet it points at. */

/* The options a sheet's own picker offers, as {v, t}. The pickers are the
   answer to "which nurseries does this sheet have", and the circles are
   drawn off them, so reading them here keeps Approval and Report on the
   same list without a third copy of it. */
function _pickerOptions(id, keepAll) {
  const el = $(id);
  if (!el) return [];
  return [...el.options].map(o => ({ v: o.value, t: o.textContent }))
                        .filter(o => keepAll || o.v);
}

/* Every sheet and nursery of the month, and whether it is signed. Loading
   Seedlings is one of Work Maintenance's jobs and is verified with it (the
   'maint' sheet), so it is one row per nursery, not two. */
function approvalRows() {
  const ym = monthValue();
  const ready = typeof MJMPayrollLock !== 'undefined' && MJMPayrollLock.ready();
  const monthLocked = ready && MJMPayrollLock.isMonthLockedStr(ym);
  const plan = [];
  if (may('maint') || may('seedling'))
    _pickerOptions('maint-nursery').forEach(o => plan.push({ sheet: 'maint', sub: 'maint',
      sel: 'maint-nursery', scope: o.v, what: 'Work Maintenance & Loading Seedlings', where: o.t }));
  if (may('maint') || may('seedling'))
    plan.push({ sheet: 'loadinc', sub: 'seedling', scope: '', what: 'Loading Seedlings — Incentive', where: 'BNN, UNN 1 and UNN 2' });
  if (may('seedplant'))
    plan.push({ sheet: 'seedplant', sub: 'seedplant', scope: '', what: 'Seed Planting', where: 'Pre Nursery' });
  if (may('transpl'))
    _pickerOptions('transpl-section').forEach(o => plan.push({ sheet: 'transpl', sub: 'transpl',
      sel: 'transpl-section', scope: o.v, what: 'Transplanting', where: o.t }));
  plan.forEach(p => {
    p.v = ready ? MJMPayrollLock.verificationOf(ym, p.sheet, p.scope) : null;
    p.state = p.v ? 'verified' : (monthLocked ? 'locked' : 'open');
  });
  return plan;
}

/* Open a sheet on the nursery a row is about. */
function openSheetAt(sub, sel, scope) {
  if (sel && $(sel)) $(sel).value = scope;
  switchSub(sub);
}

function renderApproval() {
  const tbl = $('approval-table');
  if (!tbl) return;
  const ym = monthValue();
  const ready = typeof MJMPayrollLock !== 'undefined' && MJMPayrollLock.ready();
  const rows = approvalRows();
  const signed = rows.filter(r => r.state === 'verified').length;
  const monthLocked = ready && MJMPayrollLock.isMonthLockedStr(ym);
  const sub = $('approval-sub');
  if (sub) sub.textContent = `${monthLabelFull(ym)} · ${signed} of ${rows.length} verified`
    + (monthLocked ? ' · the month is locked' : '');
  if (!ready) {
    tbl.innerHTML = `<tbody><tr><td class="empty">Lock Controls are not set up yet — run shared/RUN_ME_npayroll_locks.sql first.</td></tr></tbody>`;
    return;
  }
  const status = r => r.state === 'verified'
    ? `<span class="ap-done">✔ Verified</span>`
    : r.state === 'locked' ? `<span class="ap-lock">🔒 Month locked</span>`
    : `<span class="ap-open">Open</span>`;
  tbl.innerHTML = `
    <thead><tr>
      <th class="l">Sheet</th><th class="l">Nursery / section</th><th>Status</th>
      <th class="l">Verified by</th><th>When</th><th style="width:90px;"></th>
    </tr></thead>
    <tbody>${rows.length ? rows.map(r => `
      <tr class="ap-row" data-sheet="${esc(r.sheet)}" data-scope="${esc(r.scope)}" data-state="${r.state}">
        <td class="l" style="font-weight:700;color:var(--text-head);">${esc(r.what)}</td>
        <td class="l">${esc(r.where)}</td>
        <td>${status(r)}</td>
        <td class="l">${r.v ? esc(whoName(r.v.verified_by)) : '—'}</td>
        <td>${r.v ? esc(fmtStamp(r.v.verified_at)) : '—'}</td>
        <td><button type="button" class="btn btn-sm"
              onclick="openSheetAt('${r.sub}', '${r.sel || ''}', '${esc(r.scope)}')">Open</button></td>
      </tr>`).join('')
      : `<tr><td colspan="6" class="empty">No sheet is open to this login.</td></tr>`}</tbody>`;
}

/* ════════════ DASHBOARD ════════════
   KPI cards, then two charts, then the by-section table. Every figure is the
   Monthly Payroll's own monthlyRows(), so the dashboard cannot disagree with
   the sheet it summarises.

   The trend needs months that are not open. monthTotals(ym) fetches that
   month's four per-month reads WITHOUT touching a global, then in ONE
   synchronous pass swaps them in, prices the month with monthlyRows(), and
   puts the open month back — nothing awaits while another month is in the
   globals, so no render can read it. The culling incentive is priced on the
   rule already loaded (it is dated and rarely moves); everything else is
   that month's own. Hours are not recorded anywhere in this module, so the
   trend offers payroll and workers paid and nothing invented. */
const DASH_CATS = [
  { k: 'maint',    label: 'Work Maintenance',     color: '#2f9e5f' },
  { k: 'transpl',  label: 'Transplanting',        color: '#d97706' },
  { k: 'seedling', label: 'Seedlings Collection', color: '#0891b2' }
];
const DASH_TOTAL_COLOR = '#1b4332';
const _trendCache = new Map();          // ym -> Promise of totals
let _dashTrend = { mode: 'month', metric: 'pay' };

function _summarise(rows) {
  const out = { total: 0, maint: 0, transpl: 0, seedling: 0, names: new Set(), bySec: {} };
  rows.filter(r => r.total > 0).forEach(r => {
    DASH_CATS.forEach(c => { out[c.k] += r[c.k]; });
    out.total += r.total;
    out.names.add(String(r.name).toLowerCase());
    const sec = r.section || '';
    const b = out.bySec[sec] || (out.bySec[sec] = { maint: 0, transpl: 0, seedling: 0, total: 0, n: 0 });
    DASH_CATS.forEach(c => { b[c.k] += r[c.k]; });
    b.total += r.total; b.n += 1;
  });
  out.workers = out.names.size;
  return out;
}

async function monthTotals(ym) {
  const [ent, adj, tp, cull] = await Promise.all([
    fetchEntries(ym).then(r => (r && !r.error && r.data) || []),
    fetchEarnAdj(ym),
    fetchTransplantRows(ym),
    window.MJMCullIncentive
      ? Promise.all([MJMCullIncentive.loadOverrides(_supabase, ym), MJMCullIncentive.loadChecks(_supabase, ym)])
          .then(([ov, ck]) => ({ ov: ov.rows, ck: ck.rows, ready: ck.ready }), () => null)
      : Promise.resolve(null)
  ]);
  const keep = { entries, earnAdj, transplantRowsAll, transplantField, transplantHeld,
                 transplantNotDone, transplantGateOff, cullOverrides, cullChecks, cullChecksReady };
  let rows = [];
  try {
    _monthOverride = ym;
    entries = ent; earnAdj = adj;
    transplantRowsAll = tp.rows; transplantGateOff = tp.gateOff;
    splitTransplantField();
    if (cull) { cullOverrides = cull.ov || []; cullChecks = cull.ck || []; cullChecksReady = cull.ready; }
    rows = monthlyRows('');
  } finally {
    _monthOverride = null;
    ({ entries, earnAdj, transplantRowsAll, transplantField, transplantHeld,
       transplantNotDone, transplantGateOff, cullOverrides, cullChecks, cullChecksReady } = keep);
  }
  return _summarise(rows);
}
function _monthTotalsCached(ym) {
  if (ym === monthValue()) {           // the open month is always live
    try { return Promise.resolve(_summarise(monthlyRows(''))); } catch (_) { return Promise.resolve(_summarise([])); }
  }
  if (!_trendCache.has(ym)) {
    _trendCache.set(ym, monthTotals(ym).catch(e => {
      console.warn('[payroll] trend month not read:', ym, e);
      _trendCache.delete(ym);
      return null;
    }));
  }
  return _trendCache.get(ym);
}
function _ymAdd(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
function _trendMonths(mode, ym) {
  if (mode === 'year') {
    const y = +ym.slice(0, 4), out = [];
    for (let m = 1; m <= 12; m++) out.push(`${y - 1}-${String(m).padStart(2, '0')}`);
    for (let m = 1; m <= +ym.slice(5, 7); m++) out.push(`${y}-${String(m).padStart(2, '0')}`);
    return out;
  }
  const out = [];
  for (let i = 11; i >= 0; i--) out.push(_ymAdd(ym, -i));
  return out;
}
/* Three at a time: a year of months is ~50 reads, and a nursery signal does
   not thank anybody for firing them all at once. */
async function _gather(months) {
  const res = new Array(months.length);
  let i = 0;
  const worker = async () => { while (i < months.length) { const k = i++; res[k] = await _monthTotalsCached(months[k]); } };
  await Promise.all([worker(), worker(), worker()]);
  return res;
}

const _compactRM = v => {
  const a = Math.abs(v);
  /* An AXIS label, not an amount: money() is what an amount goes through,
     and this only shortens a gridline figure to a few characters. */
  const short = (n, d) => Number(n).toLocaleString('en-MY', { maximumFractionDigits: d });
  if (a >= 1e6) return `RM ${short(v / 1e6, a >= 1e7 ? 0 : 1)}m`;
  if (a >= 1e3) return `RM ${short(v / 1e3, a >= 1e4 ? 0 : 1)}k`;
  return `RM ${short(v, 0)}`;
};
function _niceMax(v) {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

/* One tooltip for the whole dashboard, placed off the pointer. */
function _dashTip(e, html) {
  let t = $('dash-tip');
  if (!t) { t = document.createElement('div'); t.id = 'dash-tip'; t.className = 'dash-tip'; document.body.appendChild(t); }
  if (!html) { t.style.display = 'none'; return; }
  t.innerHTML = html; t.style.display = 'block';
  const w = t.offsetWidth, h = t.offsetHeight;
  let x = e.clientX + 14, y = e.clientY - h - 12;
  if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
  if (y < 8) y = e.clientY + 16;
  t.style.left = x + 'px'; t.style.top = y + 'px';
}
function _tipRows(title, items) {
  return `<div class="dt-h">${esc(title)}</div>` + items.map(i =>
    `<div class="dt-r"><span class="dt-sw" style="background:${i.color}"></span><span>${esc(i.label)}</span><b>${esc(i.val)}</b></div>`).join('');
}
const _legend = items => `<div class="dash-legend">${items.map(i =>
  `<span><i style="background:${i.color}"></i>${esc(i.label)}</span>`).join('')}</div>`;

/* Grouped bars: one group per nursery, one bar per kind of work. */
function _drawNurseryChart(sum) {
  const box = $('dash-nursery-chart');
  if (!box) return;
  const order = SECTIONS.map(s => s.code);
  const secs = Object.keys(sum.bySec).filter(k => sum.bySec[k].total > 0)
    .sort((a, b) => ((order.indexOf(a) + 1) || 99) - ((order.indexOf(b) + 1) || 99) || a.localeCompare(b));
  if (!secs.length) { box.innerHTML = `<div class="dash-empty">Nothing earned in ${esc(monthLabel(monthValue()))} yet.</div>`; return; }
  const W = 640, H = 260, L = 58, R = 10, T = 14, B = 34;
  const max = _niceMax(Math.max(...secs.flatMap(s => DASH_CATS.map(c => sum.bySec[s][c.k]))));
  const gw = (W - L - R) / secs.length, bw = Math.min(26, (gw - 22) / DASH_CATS.length - 2);
  const y = v => T + (H - T - B) * (1 - v / max);
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = max * i / 4, yy = y(v);
    g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" class="dg-grid"/>`
       + `<text x="${L - 8}" y="${yy + 4}" class="dg-ax" text-anchor="end">${esc(_compactRM(v))}</text>`;
  }
  const secLabel = s => !s ? 'No section' : s;
  secs.forEach((s, gi) => {
    const b = sum.bySec[s];
    const x0 = L + gi * gw + (gw - (bw + 2) * DASH_CATS.length) / 2;
    DASH_CATS.forEach((c, ci) => {
      const v = b[c.k], x = x0 + ci * (bw + 2), top = y(v), h = Math.max(0, y(0) - top);
      const tip = encodeURIComponent(_tipRows(SECTION_NAME[s] || secLabel(s),
        DASH_CATS.map(cc => ({ color: cc.color, label: cc.label, val: money(b[cc.k]) }))
          .concat([{ color: DASH_TOTAL_COLOR, label: 'Total', val: money(b.total) }])));
      const r = Math.min(4, bw / 2, h);
      g += `<path class="dg-bar" data-sec="${esc(s)}" data-cat="${c.k}" fill="${c.color}" d="M${x},${y(0)}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${y(0)}Z"/>`
         + `<rect class="dg-hit" x="${x - 1}" y="${T}" width="${bw + 2}" height="${H - T - B}" fill="transparent" data-tip="${tip}"/>`;
    });
    g += `<text x="${L + gi * gw + gw / 2}" y="${H - 12}" class="dg-xl" text-anchor="middle">${esc(secLabel(s))}</text>`;
  });
  g += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" class="dg-base"/>`;
  box.innerHTML = _legend(DASH_CATS) + `<svg viewBox="0 0 ${W} ${H}" class="dash-svg" role="img"
    aria-label="Payroll by nursery and kind of work">${g}</svg>`;
  _wireTips(box);
}
function _wireTips(box) {
  box.querySelectorAll('[data-tip]').forEach(el => {
    el.addEventListener('mousemove', e => _dashTip(e, decodeURIComponent(el.dataset.tip)));
    el.addEventListener('mouseleave', e => _dashTip(e, ''));
  });
}

function setDashTrend(k, v) { _dashTrend[k] = v; _drawTrend(); }

async function _drawTrend() {
  const box = $('dash-trend-chart');
  if (!box) return;
  const ym = monthValue(), mode = _dashTrend.mode, metric = _dashTrend.metric;
  document.querySelectorAll('.dash-seg [data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  document.querySelectorAll('.dash-seg [data-metric]').forEach(b => b.classList.toggle('on', b.dataset.metric === metric));
  const months = _trendMonths(mode, ym);
  const ticket = (box._ticket = (box._ticket || 0) + 1);
  if (!box.querySelector('svg')) box.innerHTML = `<div class="dash-empty">Reading ${months.length} months…</div>`;
  const got = await _gather(months);
  if (box._ticket !== ticket || !document.body.contains(box)) return;

  let pts;                                   // [{ label, total, maint, transpl, seedling, workers }]
  if (mode === 'year') {
    const byY = new Map();
    months.forEach((m, i) => {
      const y = m.slice(0, 4), t = got[i];
      if (!byY.has(y)) byY.set(y, { label: y, total: 0, maint: 0, transpl: 0, seedling: 0, names: new Set(), n: 0 });
      const e = byY.get(y);
      e.n += 1;
      if (!t) return;
      ['total', 'maint', 'transpl', 'seedling'].forEach(k => { e[k] += t[k]; });
      t.names.forEach(nm => e.names.add(nm));
    });
    pts = [...byY.values()].map(e => ({ ...e, workers: e.names.size,
      label: e.n < 12 ? `${e.label} (to ${MONTHS_SHORT[e.n - 1]})` : e.label }));
  } else {
    pts = months.map((m, i) => ({ label: monthLabel(m), ...(got[i] || { total: 0, maint: 0, transpl: 0, seedling: 0, workers: 0 }) }));
  }
  const series = metric === 'workers'
    ? [{ k: 'workers', label: 'Workers paid', color: DASH_TOTAL_COLOR }]
    : [{ k: 'total', label: 'Total payroll', color: DASH_TOTAL_COLOR }].concat(DASH_CATS);
  const fmtV = v => metric === 'workers' ? String(v) : money(v);
  const fmtA = v => metric === 'workers' ? String(Math.round(v)) : _compactRM(v);

  const W = 640, H = 260, L = 58, R = 26, T = 14, B = 34;
  const peak = Math.max(0, ...pts.flatMap(p => series.map(s => p[s.k] || 0)));
  if (!(peak > 0)) {
    box.innerHTML = `<div class="dash-empty">Nothing paid in ${esc(pts[0].label)} – ${esc(pts[pts.length - 1].label)}.</div>`;
    return;
  }
  const max = _niceMax(peak);
  const n = pts.length;
  const x = i => n === 1 ? (L + W - R) / 2 : L + (W - L - R) * i / (n - 1);
  const y = v => T + (H - T - B) * (1 - v / max);
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = max * i / 4, yy = y(v);
    g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" class="dg-grid"/>`
       + `<text x="${L - 8}" y="${yy + 4}" class="dg-ax" text-anchor="end">${esc(fmtA(v))}</text>`;
  }
  const every = n > 8 ? 2 : 1;
  pts.forEach((p, i) => {
    if ((n - 1 - i) % every) return;          // counted back from the open month, so the last two never collide
    g += `<text x="${x(i)}" y="${H - 12}" class="dg-xl" text-anchor="${i === n - 1 && n > 1 ? 'end' : i === 0 && n > 1 ? 'start' : 'middle'}">${esc(mode === 'year' ? p.label : p.label.replace(/ (\d\d)(\d\d)$/, ' $2'))}</text>`;
  });
  g += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" class="dg-base"/>`;
  g += `<line class="dg-cross" id="dg-cross" x1="0" x2="0" y1="${T}" y2="${y(0)}" style="display:none"/>`;
  series.slice().reverse().forEach(s => {
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[s.k] || 0).toFixed(1)}`).join('');
    g += `<path class="dg-line" data-series="${s.k}" d="${d}" stroke="${s.color}" stroke-width="${s.k === 'total' || s.k === 'workers' ? 2.5 : 2}" fill="none"/>`;
    pts.forEach((p, i) => { g += `<circle cx="${x(i)}" cy="${y(p[s.k] || 0)}" r="3.5" fill="${s.color}" stroke="#fff" stroke-width="2"/>`; });
  });
  pts.forEach((p, i) => {
    const half = n === 1 ? (W - L - R) / 2 : (W - L - R) / (n - 1) / 2;
    const tip = encodeURIComponent(_tipRows(p.label, series.map(s => ({ color: s.color, label: s.label, val: fmtV(p[s.k] || 0) }))));
    g += `<rect class="dg-hit" data-i="${i}" data-x="${x(i)}" x="${x(i) - half}" y="${T}" width="${half * 2}" height="${H - T - B}" fill="transparent" data-tip="${tip}"/>`;
  });
  box.innerHTML = (series.length > 1 ? _legend(series) : '') + `<svg viewBox="0 0 ${W} ${H}" class="dash-svg" role="img"
    aria-label="Payroll trend">${g}</svg>`;
  box.querySelectorAll('.dg-hit').forEach(el => {
    el.addEventListener('mousemove', e => {
      const c = box.querySelector('#dg-cross');
      if (c) { c.setAttribute('x1', el.dataset.x); c.setAttribute('x2', el.dataset.x); c.style.display = ''; }
      _dashTip(e, decodeURIComponent(el.dataset.tip));
    });
    el.addEventListener('mouseleave', e => {
      const c = box.querySelector('#dg-cross'); if (c) c.style.display = 'none';
      _dashTip(e, '');
    });
  });
}

function renderDashboard() {
  const box = $('dash-body');
  if (!box) return;
  const ym = monthValue();
  const sub = $('dash-sub');
  if (sub) sub.textContent = monthLabelFull(ym);
  let list = [];
  try { list = monthlyRows('').filter(r => r.total > 0); } catch (_) {}
  const sum = (rows, k) => rows.reduce((s, r) => s + r[k], 0);
  const ready = typeof MJMPayrollLock !== 'undefined' && MJMPayrollLock.ready();
  const monthLocked = ready && MJMPayrollLock.isMonthLockedStr(ym);
  const ap = approvalRows();
  const signed = ap.filter(r => r.state === 'verified').length;
  const card = (label, val, note, go, extra) => `
    <button type="button" class="dash-card${extra ? ' ' + extra : ''}" onclick="${go}">
      <div class="dc-label">${esc(label)}</div>
      <div class="dc-val">${val}</div>
      <div class="dc-sub">${esc(note)}</div>
    </button>`;
  const cards = [];
  cards.push(card('This month', monthLocked ? '🔒 Locked' : 'Open',
    monthLocked ? 'Every sheet is closed' : 'Sheets can still be changed',
    may('locks') ? "switchTab('locks')" : "switchTab('approval')", 'dc-status'));
  if (ap.length) {
    const pct = Math.round(signed * 100 / ap.length);
    cards.push(card('Approval', `${signed} / ${ap.length}`,
      signed === ap.length ? 'Every sheet verified' : `${ap.length - signed} still open`, "switchTab('approval')", 'dc-approval')
      .replace('</button>', `<div class="dc-meter"><i style="width:${pct}%"></i></div></button>`));
  }
  if (may('monthly')) cards.push(card('Total payroll', money(sum(list, 'total')),
    `${list.length} ${list.length === 1 ? 'worker' : 'workers'} paid`, "switchSub('monthly')", 'dc-total'));
  if (may('maint')) cards.push(card('Work Maintenance', money(sum(list, 'maint')),
    'Including Loading Seedlings', "switchSub('maint')", 'dc-cat-1'));
  if (may('transpl')) cards.push(card('Transplanting', money(sum(list, 'transpl')),
    'Including Culling Monitoring', "switchSub('transpl')", 'dc-cat-2'));

  /* By section, the Monthly Payroll's own rows added up. */
  const bySec = new Map();
  list.forEach(r => {
    const k = r.section || '';
    if (!bySec.has(k)) bySec.set(k, []);
    bySec.get(k).push(r);
  });
  const secName = s => !s ? 'No section' : (s === NO_SECTION ? 'No section' : (SECTION_NAME[s] || s));
  const secRows = [...bySec.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const charts = may('monthly') ? `
    <div class="dash-charts">
      <div class="card dash-chart">
        <div class="dash-chart-head"><div>
          <div class="dch-title">MJM Nursery</div>
          <div class="dch-sub">${esc(monthLabelFull(ym))} · what each kind of work pays</div></div></div>
        <div id="dash-nursery-chart"></div>
      </div>
      <div class="card dash-chart">
        <div class="dash-chart-head"><div>
          <div class="dch-title">Trend</div>
          <div class="dch-sub">Payroll over time, priced the way the Monthly Payroll prices it</div></div>
          <div class="dash-segs">
            <div class="dash-seg"><button type="button" data-mode="month" onclick="setDashTrend('mode','month')">Monthly</button><button type="button" data-mode="year" onclick="setDashTrend('mode','year')">Yearly</button></div>
            <div class="dash-seg"><button type="button" data-metric="pay" onclick="setDashTrend('metric','pay')">Payroll</button><button type="button" data-metric="workers" onclick="setDashTrend('metric','workers')">Workers</button></div>
          </div></div>
        <div id="dash-trend-chart"></div>
      </div>
    </div>` : '';
  const table = may('monthly') ? `
    <div class="card"><div class="tbl-wrap"><table id="dash-table">
      <thead><tr><th class="l">Section</th><th>Workers paid</th><th>Work Maintenance</th>
        <th>Transplanting</th><th>Seedlings Collection</th><th>Total</th></tr></thead>
      <tbody>${secRows.length ? secRows.map(([s, rs]) => `
        <tr><td class="l" style="font-weight:700;color:var(--text-head);">${esc(secName(s))}</td>
          <td>${rs.length}</td><td>${money(sum(rs, 'maint'))}</td><td>${money(sum(rs, 'transpl'))}</td>
          <td>${money(sum(rs, 'seedling'))}</td><td class="money">${money(sum(rs, 'total'))}</td></tr>`).join('')
        : `<tr><td colspan="6" class="empty">Nothing earned in ${esc(monthLabel(ym))} yet.</td></tr>`}</tbody>
      ${secRows.length ? `<tfoot><tr><td class="l">TOTAL</td><td>${list.length}</td>
        <td>${money(sum(list, 'maint'))}</td><td>${money(sum(list, 'transpl'))}</td>
        <td>${money(sum(list, 'seedling'))}</td><td>${money(sum(list, 'total'))}</td></tr></tfoot>` : ''}
    </table></div></div>` : '';
  box.innerHTML = `<div class="dash-cards">${cards.join('')}</div>${charts}${table}`;
  if (may('monthly')) {
    try { _drawNurseryChart(_summarise(list)); } catch (e) { console.warn('[payroll] nursery chart:', e); }
    _drawTrend().catch(e => console.warn('[payroll] trend:', e));
  }
}

/* Every form this module prints. `page` is the permission the builder
   itself asks (mayDo(page, 'export')), so the Report offers exactly the
   forms the builder would produce. `select` is the sheet's own picker the
   builder reads; the Report sets it for the one press and puts it back. */
async function _ensureSeedPlanting() {
  const m = maintMonthLabel(monthValue());
  if (_seedPlant.month !== m || _seedPlant.rows === null) await loadSeedPlanting(m);
}
const REPORTS = [
  { key: 'maint',     page: 'maint',     label: 'Work Maintenance — Salary Claim Form', select: 'maint-nursery',
    run: () => downloadMaintPDF() },
  { key: 'loading',   page: 'maint',     label: 'Loading Seedlings — Salary Claim Form', where: 'All nurseries',
    run: () => downloadLoadingPDF() },
  /* THE INCENTIVE IS ITS OWN PAPER (the office: *"Print button must separate
     the Salary Claim and Incentive"*): a row of its own, so the claim and the
     incentive are printed, viewed and saved apart. */
  { key: 'loadinc',   page: 'maint',     label: 'Loading Seedlings — Incentive', where: 'BNN, UNN 1 and UNN 2',
    before: async () => { if (!li.loaded) await loadLoadingIncentive(); },
    run: () => downloadLoadingIncentivePDF() },
  { key: 'seedplant', page: 'seedplant', label: 'Seed Planting — Salary Claim Form', where: 'Pre Nursery',
    before: _ensureSeedPlanting,
    run: () => pdfGuard('Seed Planting salary claim form', () => _seedPlantingPDF(_pdfHow)) },
  { key: 'transpl',   page: 'transpl',   label: 'Transplanting — Salary Claim Form', select: 'transpl-section',
    run: () => downloadTransplantPDF() },
  { key: 'monthly',   page: 'monthly',   label: 'Payroll Summary', select: 'monthly-section', keepAll: true, linked: true,
    run: () => downloadMonthlyPDF() }
];
/* Which verification a report's chosen scope answers to: Loading Seedlings
   is signed on the Work Maintenance sheet. */
const _reportSheet = r => (r.key === 'loading' ? 'maint' : r.key);

function _reportStatus(r, scope) {
  if (typeof MJMPayrollLock === 'undefined' || !MJMPayrollLock.ready()) return '';
  const ym = monthValue();
  // Loading Seedlings is one claim over the three nurseries, each verified
  // with its own Work Maintenance.
  if (r.key === 'loading') {
    const done = CLAIM_NURSERIES.filter(g => MJMPayrollLock.verificationOf(ym, 'maint', g));
    if (done.length === CLAIM_NURSERIES.length) return `<span class="ap-done">✔ Verified (all nurseries)</span>`;
    if (MJMPayrollLock.isMonthLockedStr(ym)) return `<span class="ap-lock">🔒 Month locked</span>`;
    return `<span class="ap-open">${done.length ? 'Verified: ' + esc(done.map(g => CLAIM_PILL_LABEL[g] || g).join(', ')) : 'Not verified yet'}</span>`;
  }
  /* The Payroll Summary signs nothing: it reads the Payroll Records above. */
  if (r.linked) return `<span class="ap-open">Linked to Payroll Record</span>`;
  const v = MJMPayrollLock.verificationOf(ym, _reportSheet(r), scope || '');
  if (v) return `<span class="ap-done">✔ Verified by ${esc(whoName(v.verified_by))}</span>`;
  if (MJMPayrollLock.isMonthLockedStr(ym)) return `<span class="ap-lock">🔒 Month locked</span>`;
  return `<span class="ap-open">Not verified yet</span>`;
}
function renderReportStatus(key) {
  const r = REPORTS.find(x => x.key === key);
  const cell = $('rep-status-' + key), pick = $('rep-scope-' + key);
  if (r && cell) cell.innerHTML = _reportStatus(r, pick ? pick.value : '');
}

/* VIEW, PRINT AND DOWNLOAD ARE ICONS (the office: *"Nursery Report, 用 Icon
   做view / print / download"*). Each carries its word as a tooltip, an
   aria-label and hidden text, so a screen reader or a test still reads it.
   View opens the form in a new tab to look at; Print prints it; Download
   saves it. All three are the same builder (runReport), so they cannot
   disagree. */
const REP_ICONS = {
  view:  { label: 'View',     svg: '<path d="M1.5 12s3.8-7 10.5-7 10.5 7 10.5 7-3.8 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/>' },
  print: { label: 'Print',    svg: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>' },
  save:  { label: 'Download', svg: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 20h16"/>' }
};
function REP_ICON_BTN(how, key) {
  const i = REP_ICONS[how];
  return `<button type="button" class="btn rep-ic${how === 'save' ? ' rep-ic-dl' : ''}" data-how="${how}"
    title="${i.label}" aria-label="${i.label}" onclick="${how === 'save' ? `openReportDownload('${key}')` : `runReport('${key}', '${how}')`}"><svg viewBox="0 0 24 24"
    width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
    stroke-linejoin="round" aria-hidden="true">${i.svg}</svg><span class="sr-only">${i.label}</span></button>`;
}

function renderReport() {
  const tbl = $('report-table');
  if (!tbl) return;
  const sub = $('report-sub');
  if (sub) sub.textContent = `${monthLabelFull(monthValue())} · pick the month in the bar above`;
  const list = REPORTS.filter(r => may(r.page, 'export'));
  tbl.innerHTML = `
    <thead><tr><th class="l">Report</th><th class="l">Nursery / section</th>
      <th class="l">Status</th><th style="width:150px;"></th></tr></thead>
    <tbody>${list.length ? list.map(r => {
      const opts = r.select ? _pickerOptions(r.select, r.keepAll) : [];
      const cur = r.select && $(r.select) ? $(r.select).value : '';
      const scope = r.select
        ? `<select id="rep-scope-${r.key}" class="sel cf-skip" onchange="renderReportStatus('${r.key}')">${
            opts.map(o => `<option value="${esc(o.v)}"${o.v === cur ? ' selected' : ''}>${esc(o.t)}</option>`).join('')}</select>`
        : esc(r.where || '—');
      return `<tr class="rep-row" data-report="${r.key}">
        <td class="l" style="font-weight:700;color:var(--text-head);">${esc(r.label)}</td>
        <td class="l">${scope}</td>
        <td class="l" id="rep-status-${r.key}">${_reportStatus(r, r.select ? (opts.some(o => o.v === cur) ? cur : (opts[0] || {}).v) : '')}</td>
        <td><div class="rep-actions">
          ${REP_ICON_BTN('view', r.key)}${REP_ICON_BTN('print', r.key)}${REP_ICON_BTN('save', r.key)}
        </div></td>
      </tr>`; }).join('')
      : `<tr><td colspan="4" class="empty">No report is open to this login.</td></tr>`}</tbody>`;
}

/* DOWNLOAD ASKS WHICH NURSERIES (the office: *"Download button click, able to
   select different nursery and download selected"*). A row with a picker
   opens a window of ticks, the row's own choice ticked; Download saves one
   file per tick through runReport, the same builder as the single press, so
   a nursery downloaded here is the file it would be on its own. A row with
   no picker (Loading Seedlings: one form for all three; Seed Planting: the
   Pre Nursery) downloads straight away, there being nothing to choose. */
function openReportDownload(key) {
  const r = REPORTS.find(x => x.key === key);
  if (!r) return;
  if (!r.select) return runReport(key, 'save');
  const opts = _pickerOptions(r.select, r.keepAll);
  if (opts.length < 2) return runReport(key, 'save');
  const pick = $('rep-scope-' + key), cur = pick ? pick.value : (opts[0] || {}).v;
  let bg = $('rep-dl-modal');
  if (!bg) {
    bg = document.createElement('div');
    bg.className = 'modal-bg'; bg.id = 'rep-dl-modal';
    bg.addEventListener('click', e => { if (e.target === bg) closeModal('rep-dl-modal'); });
    document.body.appendChild(bg);
  }
  bg.dataset.report = key;
  bg.innerHTML = `<div class="modal" style="max-width:420px;">
    <div class="modal-top"><div class="modal-title">Download — ${esc(r.label)}</div>
      <button class="modal-x" onclick="closeModal('rep-dl-modal')">&times;</button></div>
    <div class="modal-body">
      <div class="rep-dl-tools"><button type="button" class="btn" onclick="repDlAll(true)">Tick all</button>
        <button type="button" class="btn" onclick="repDlAll(false)">Clear</button></div>
      <div class="rep-dl-list">${opts.map(o => `<label class="rep-dl-opt"><input type="checkbox"
        class="rep-dl-tick" value="${esc(o.v)}" onchange="repDlCount()"${o.v === cur ? ' checked' : ''}>
        <span>${esc(o.t)}</span></label>`).join('')}</div>
    </div>
    <div class="modal-foot">
      <button class="btn" onclick="closeModal('rep-dl-modal')">Cancel</button>
      <button class="btn btn-primary" id="rep-dl-go" onclick="repDlGo()">Download</button>
    </div></div>`;
  bg.classList.add('open');
  repDlCount();
}
function repDlAll(on) {
  document.querySelectorAll('#rep-dl-modal .rep-dl-tick').forEach(c => { c.checked = on; });
  repDlCount();
}
function repDlCount() {
  const n = document.querySelectorAll('#rep-dl-modal .rep-dl-tick:checked').length, go = $('rep-dl-go');
  if (!go) return;
  go.disabled = !n;
  go.textContent = n > 1 ? `Download ${n} files` : 'Download';
}
async function repDlGo() {
  const bg = $('rep-dl-modal'), key = bg && bg.dataset.report;
  const r = REPORTS.find(x => x.key === key);
  if (!r) return;
  const picked = [...bg.querySelectorAll('.rep-dl-tick:checked')].map(c => c.value);
  if (!picked.length) return;
  closeModal('rep-dl-modal');
  const pick = $('rep-scope-' + key), was = pick ? pick.value : null;
  try {
    for (const v of picked) {
      if (pick) pick.value = v;
      await runReport(key, 'save');
    }
  } finally {
    if (pick && was !== null) { pick.value = was; renderReportStatus(key); }
  }
}

/* One press: set the sheet's own picker to what the Report row says, hand
   the builder the button that was pressed, and put both back — whatever
   the builder does, the sheet somebody goes back to is the one they left. */
async function runReport(key, how) {
  const r = REPORTS.find(x => x.key === key);
  if (!r) return;
  const pick = $('rep-scope-' + key);
  const sel = r.select ? $(r.select) : null;
  const was = sel ? sel.value : null;
  if (sel && pick) sel.value = pick.value;
  /* View opens its tab NOW, inside the click and before any await, or a
     popup blocker eats it; pdfOut then points it at the form. */
  _pdfViewWin = how === 'view' ? window.open('', '_blank') : null;
  _pdfHow = how === 'print' ? 'print' : (how === 'view' ? 'view' : 'save');
  try {
    if (r.before) await r.before();
    await r.run();
  } catch (e) {
    pdfFailed(r.label, e);
  } finally {
    _pdfHow = 'save';
    // A form that was never produced (nothing that month) leaves no blank tab.
    if (_pdfViewWin && !_pdfViewUsed) { try { _pdfViewWin.close(); } catch (_) {} }
    _pdfViewWin = null; _pdfViewUsed = false;
    if (sel && was !== null) sel.value = was;
  }
}

/* ════════════ PDF ════════════ */

/* A DOWNLOAD THAT FAILS HAS TO SAY SO.

   Every one of these builders is an onclick, so anything it throws goes to
   the console and the button simply does nothing. "I cannot download the
   Work Maintenance one" is then the whole of what the office can report, and
   from here that is indistinguishable from a permission, an empty month, a
   blocked CDN and a fault in the form itself.

   So each is wrapped: the console still gets the stack, and the person gets
   the message, which is the thing they can read down the phone. */
function pdfFailed(what, e) {
  console.error('[payroll] ' + what + ' could not be produced:', e);
  alert('The ' + what + ' could not be produced.\n\n'
      + ((e && e.message) || e) + '\n\n'
      + 'Tell the office exactly what this says — it names the fault.');
}
function pdfGuard(what, fn) {
  try {
    const r = fn();
    return (r && typeof r.then === 'function') ? r.catch(e => pdfFailed(what, e)) : r;
  } catch (e) { pdfFailed(what, e); }
}

/* EVERY FORM LEAVES THROUGH HERE. Download saves the file; Print is the
   Seed Audit sheet's way: autoPrint, then the blob into a hidden iframe,
   because a new tab is what a popup blocker eats. `how` defaults to what
   the Report page asked for (_pdfHow), so a builder never has to know
   which of the two buttons was pressed. */
let _pdfHow = 'save', _pdfViewWin = null, _pdfViewUsed = false;
function pdfOut(doc, file, how) {
  const h = how || _pdfHow;
  if (h === 'view') {
    const url = doc.output('bloburl');
    if (_pdfViewWin && !_pdfViewWin.closed) { _pdfViewWin.location.href = url; _pdfViewUsed = true; return; }
    if (window.open(url, '_blank')) return;
    doc.save(file); return;      // the tab was blocked: a download beats nothing
  }
  if (h !== 'print') { doc.save(file); return; }
  doc.autoPrint();
  const url = doc.output('bloburl');
  const old = document.getElementById('payroll-print-frame');
  if (old) old.remove();
  const f = document.createElement('iframe');
  f.id = 'payroll-print-frame';
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  f.src = url;
  document.body.appendChild(f);
}

function pdfDoc(orientation, format) {
  /* jsPDF comes off a CDN. On a nursery office connection that request is
     the one thing on the page that can quietly fail, and without this the
     next line is "cannot destructure property jsPDF of undefined" — which
     reads like a fault in the form rather than a file that did not arrive. */
  if (!window.jspdf || !window.jspdf.jsPDF) {
    throw new Error('The PDF library did not load. Check the connection and '
                  + 'reload the page (Ctrl or Cmd + Shift + R).');
  }
  const { jsPDF } = window.jspdf;
  /* `format` is additive and defaults to A4, so every caller that names only
     an orientation gets exactly the page it always got. Seed Planting is the
     one sheet whose width is decided by how many people worked that month —
     a column per planter — so it is the one that may ask for a wider sheet
     rather than shrink the names to nothing. */
  return new jsPDF({ orientation: orientation || 'portrait', unit: 'mm',
                     format: format || 'a4' });
}
/* Shared cell drawer — centred both ways, shrunk to fit, never wrapping a number. */
function pdfCell(doc, x, y, w, h, text, o) {
  o = Object.assign({ bold: false, size: 9, fill: null, nowrap: false }, o || {});
  if (o.fill) { doc.setFillColor(o.fill[0], o.fill[1], o.fill[2]); doc.rect(x, y, w, h, 'F'); }
  doc.setDrawColor(80, 80, 80); doc.setLineWidth(0.2); doc.rect(x, y, w, h);
  /* An array is the lines as given: the screen's two-line heading. With
     o.sub the lines after the first are the description, smaller and plain. */
  if (Array.isArray(text)) {
    const ls = text.map(t => String(t ?? '')).filter(Boolean); if (!ls.length) return;
    let size = o.size;
    const sub = k => (o.sub && k > 0 ? 0.85 : 1);
    for (;;) {
      const fits = ls.every((l, k) => { doc.setFont('helvetica', o.bold && !(o.sub && k) ? 'bold' : 'normal');
        doc.setFontSize(size * sub(k)); return doc.getTextWidth(l) <= w - 1.6; });
      const hh = ls.reduce((a, l, k) => a + size * sub(k) * 0.3528 * 1.15, 0);
      if ((fits && hh <= h - 1.2) || size <= 4) break;
      size -= 0.25;
    }
    doc.setTextColor(0, 0, 0);
    const lhs = ls.map((l, k) => size * sub(k) * 0.3528 * 1.15);
    let ty = y + (h - lhs.reduce((a, b) => a + b, 0)) / 2;
    ls.forEach((l, k) => {
      doc.setFont('helvetica', o.bold && !(o.sub && k) ? 'bold' : 'normal'); doc.setFontSize(size * sub(k));
      doc.text(l, x + w / 2, ty + lhs[k] * 0.78, { align: 'center' }); ty += lhs[k];
    });
    return;
  }
  const str = String(text ?? ''); if (!str) return;
  doc.setFont('helvetica', o.bold ? 'bold' : 'normal'); doc.setTextColor(0, 0, 0);
  let size = o.size, lines;
  if (o.nowrap) {
    for (;;) { doc.setFontSize(size); if (doc.getTextWidth(str) <= w - 1.6 || size <= 4) break; size -= 0.25; }
    lines = [str];
  } else {
    for (;;) {
      doc.setFontSize(size); lines = doc.splitTextToSize(str, w - 3);
      if (lines.length * size * 0.3528 * 1.15 <= h - 1.5 || size <= 5) break;
      size -= 0.4;
    }
  }
  doc.setFontSize(size);
  const lh = size * 0.3528 * 1.15;
  let ty = y + (h - lines.length * lh) / 2 + lh * 0.78;
  lines.forEach(l => { doc.text(l, x + w / 2, ty, { align: 'center' }); ty += lh; });
}
/* opts lets a landscape page keep the title centred on ITS page and the
   rule under it spanning ITS content width — portrait's 105/25/185 stay the
   default so every other caller (Transplanting, Monthly Payroll, the drone
   map pages) is unaffected. */
function pdfTitle(doc, lines, opts) {
  const o = Object.assign({ centerX: 105, lineLeft: 25, lineRight: 185 }, opts || {});
  let y = 25;
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  doc.text('MEGA JUTAMAS SDN BHD', o.centerX, y + 5, { align: 'center' });
  doc.setFontSize(12); doc.text(lines[0], o.centerX, y + 12, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
  doc.text(lines[1], o.centerX, y + 19, { align: 'center' });
  doc.text(lines[2], o.centerX, y + 25.5, { align: 'center' });
  doc.setDrawColor(79, 70, 229); doc.setLineWidth(0.6);
  doc.line(o.lineLeft, y + 29, o.lineRight, y + 29); doc.setLineWidth(0.2);
  return y + 34;
}
/* A worker's cell on a claim form, with what their cents came to under the
   name.

   ON THE PAPER AND NOT ON THE SCREEN, which is deliberate. The screen is
   where the cents are being pressed, and a red line under every one of eight
   names while somebody is still pressing is eight lines of working out. The
   PAPER is what gets signed and filed: whoever reads it is not adjusting
   anything and does need to know that RM 6.96 is not RM 6.97 by arithmetic.

   One box, not two stacked: the name is placed in the upper part of the cell
   and the line in a band at its foot, so the row keeps the single rule round
   it that every other cell has. */
function pdfWorkerCell(doc, x, y, w, h, name, cal, o) {
  const opts = Object.assign({ size: 8.5, bold: false, fill: null }, o || {});
  if (!cal) { pdfCell(doc, x, y, w, h, name, opts); return; }
  pdfCell(doc, x, y, w, h, '', opts);          // the box and its fill, nothing in it
  const BAND = 2.9;
  doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
  doc.setTextColor(0, 0, 0);
  let size = opts.size, lines;
  for (;;) {
    doc.setFontSize(size);
    lines = doc.splitTextToSize(String(name == null ? '' : name), w - 3);
    if (lines.length * size * 0.3528 * 1.15 <= h - BAND - 1 || size <= 5) break;
    size -= 0.4;
  }
  doc.setFontSize(size);
  const lh = size * 0.3528 * 1.15;
  let ty = y + (h - BAND - lines.length * lh) / 2 + lh * 0.78;
  lines.forEach(l => { doc.text(l, x + w / 2, ty, { align: 'center' }); ty += lh; });
  doc.setFont('helvetica', 'bold'); doc.setFontSize(5.8);
  doc.setTextColor(150, 30, 30);
  doc.text(cal, x + w / 2, y + h - 1.1, { align: 'center' });
  doc.setTextColor(0, 0, 0);
}

/* What a worker was calibrated by, for the band under their name on the
   printed form: the hundredths on their capacity, and the cents the
   adjustment form put on their money. Usually one or neither; on one line
   because the band is one line deep. */
function calibrationText(capD, rmD) {
  const sign = (d) => (d > 0 ? '' : '-');
  return [
    capD ? `calibrate ${sign(capD)}${Math.abs(capD).toFixed(2)}` : '',
    rmD  ? `calibrate ${sign(rmD)}RM${moneyFig(Math.abs(rmD))}` : ''
  ].filter(Boolean).join('  \u00b7  ');
}

/* Who signed this sheet off, printed under the total.

   The form is what goes for payment, so the signature belongs ON it rather
   than only on the screen it was produced from. A sheet not yet verified
   says so plainly — a printed claim with no line here would look the same
   as one where the line simply did not fit. */
/* BOTH FOOTER LINES SIT ON THE RIGHT EDGE OF THE TABLE, not of the page.

   rightX is the table's own right edge -- MARGIN + the column widths, which
   every one of these builders already works out as CONTENT_R. Taking it
   rather than hard-coding a figure means a column widened later moves the
   signature with it, instead of leaving it adrift of a table it is supposed
   to belong to.

   A caller that passes nothing keeps the old placement, so a new sheet is
   never silently laid out to a right edge it did not ask for. */
/* WHO CHECKED IT, drawn immediately above who VERIFIED it — *"所以每次print
   出来 就可以显示check by谁 verify by 谁"*.

   They are two different signatures and the form has only ever carried one.
   CHECKED is somebody going through a row and agreeing the figure, which is
   what puts it on the claim at all; VERIFIED is the office signing the whole
   sheet afterwards. A printed claim that named only the second left the
   person who actually went through the rows nowhere on the paper they are
   being asked to trust.

   IT IS A LINE AND NOT A COLUMN, which the office has already settled once:
   *"我只要看到 CULLING INCENTIVE 其他废话都不用. 表格里面我只要看到人名 plot
   和价钱"*. A checker column against every row is the dates-and-days table
   they took off this form; the line says the same thing in the place a
   signature belongs.

   Three things in it:

   - **It takes the records, never a second read.** The rows it is told about
     are the rows the table above it was drawn from, so the line cannot name
     a checker for work the form did not print.
   - **A SHEET CHECKED BY SEVERAL PEOPLE NAMES THEM ALL**, and then the stamp
     is said as the LAST one rather than being pinned to a name it does not
     belong to. One checker keeps the plain "on <when>".
   - **Nothing checked draws nothing** and the y is handed back untouched, so
     a form with no Checked gate on it is exactly the form it always was. */
function pdfCheckedNote(doc, y, recs, rightX) {
  const list = (recs || []).filter(r => r && (r.at || r.checked_at));
  if (!list.length) return y;
  const names = [];
  let last = '';
  list.forEach(r => {
    const raw = r.by || r.checked_by || '';
    const who = raw ? whoName(raw) : '';
    if (who && names.indexOf(who) < 0) names.push(who);
    const at = String(r.at || r.checked_at || '');
    if (at > last) last = at;
  });
  let line;
  if (!names.length) line = 'Checked — the checker is not recorded.';
  else if (names.length === 1) line = `Checked by ${names[0]} on ${fmtStamp(last)}`;
  else line = `Checked by ${names.join(', ')} — last on ${fmtStamp(last)}`;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(60, 60, 60);
  if (rightX) doc.text(line, rightX, y + 6, { align: 'right' });
  else        doc.text(line, 25, y + 6);
  return y + 6;
}

function pdfVerifiedNote(doc, y, sheet, scope, rightX) {
  let line = 'Not yet verified.';
  try {
    if (typeof MJMPayrollLock !== 'undefined' && MJMPayrollLock.ready()) {
      const v = MJMPayrollLock.verificationOf(monthValue(), sheet, scope);
      if (v) line = `Verified by ${whoName(v.verified_by)} on ${fmtStamp(v.verified_at)}`;
    }
  } catch (_) {}
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(60, 60, 60);
  if (rightX) doc.text(line, rightX, y + 6, { align: 'right' });
  else        doc.text(line, 25, y + 6);
  return y + 6;
}

/* gap is the drop from y to this line, and it is NOT one number for every
   sheet. On a claim it follows the signature, so it is the space between two
   sentences and wants to be small. On the Monthly Payroll nothing is above it
   but the table, and the same small gap would crowd the grid. 12 stays the
   default so a caller that says nothing gets what it always got. */
function pdfFooterNote(doc, y, centerX, rightX, gap) {
  const TXT = 'This salary claim form is automatically generated by the MJM Nursery AI system.';
  const dy = gap == null ? 12 : gap;
  /* Smaller than the signature above it on purpose: this line is the system
     saying who produced the form, not part of the claim, and at the old 8.5
     it carried the same weight as the name of the person who signed it. */
  doc.setFont('helvetica', 'italic'); doc.setFontSize(7.5); doc.setTextColor(110, 110, 110);
  if (rightX) doc.text(TXT, rightX, y + dy, { align: 'right' });
  else        doc.text(TXT, centerX || 105, y + dy, { align: 'center' });
}

/* ── THE SEED PLANTING CLAIM, ON PAPER ───────────────────────────────────
   The paper is the screen's own table: a PLANTER a row, a BATCH a column,
   that planter's seeds, the rate and what they are owed — with the foot row
   carrying each batch's total and the money the claim is signed for.

   IT WAS DRAWN THE OTHER WAY UP FOR A DAY, a batch a row and a planter a
   column, and the office asked for it back: *"算了做回之前的 batch和人名交
   换"*. The one thing kept from the turn is the planted day under each
   batch HEADING — the columns are in date order and the day is what says
   why.

   ONE BUILDER, TWO BUTTONS. Download saves it and Print loads it into a
   hidden iframe and calls the browser's own dialog — the Seed Audit sheet's
   rule, and the reason is the same: two drawings of one report drift, and a
   printed sheet that disagrees with the file beside it is a difference
   nobody can explain afterwards. A popup blocker eating a print is a button
   that does nothing, which is why it is an iframe and not a new tab.

   THE SHEET GROWS DOWN, so the head is REPEATED. Fifteen planters is
   fifteen rows and a crew can be bigger; a second page of figures under no
   column headings is a page of numbers nobody can place. `drawHead()` is
   called on every page, the same rule the Work Maintenance and Transplanting
   claims already follow.

   AND IT GROWS SIDEWAYS ONLY IF IT HAS TO. A month is three or four
   batches, which portrait A4 holds easily; a month with a dozen would
   squeeze each column under the width of a figure, which `pdfCell` answers
   by shrinking the type until nobody can read it. So a batch column has a
   FLOOR and the paper widens to meet it, which a printer scales down once
   instead of the form being illegible by construction. */
function downloadSeedPlantingPDF() {
  return pdfGuard('Seed Planting salary claim form', () => _seedPlantingPDF('save'));
}
function printSeedPlantingPDF() {
  return pdfGuard('Seed Planting salary claim form', () => _seedPlantingPDF('print'));
}
function _seedPlantingPDF(how) {
  if (!mayDo('seedplant', 'export',
      'You do not have permission to download the salary claim form.')) return;
  if (_seedPlant.rows === null) { alert('The Pre Nursery records are still loading.'); return; }
  if (_seedPlant.err) { alert('The Pre Nursery records could not be read:\n\n' + _seedPlant.err); return; }
  const c = seedPlantView();
  const paid = c.jobs.filter(j => j.claim.people.length);
  if (!paid.length) {
    alert(c.held.length
      ? 'Nothing has been Checked on Work Maintenance for this month, so there is nothing to claim yet.'
      : 'No Pre Nursery work was keyed for this month.');
    return;
  }

  /* The fixed columns first, then what is left divided between the
     batches — the same "count the columns off the list, never type them
     out" rule the other two claim forms follow, for the reason this file
     has a heading about.

     THE FIXED COLUMNS ARE THE SAME FOR BOTH JOBS, so Worker, Qty, Rate and
     Amount line up straight down the page however many batches each job
     has. Somebody adding up the Amount column reads ONE column, which is
     the whole reason the office asked for one claim rather than two. */
  const MARGIN = 20, W_NAME = 46, W_SEEDS = 26, W_RATE = 18, W_AMT = 26;
  const FIXED = W_NAME + W_SEEDS + W_RATE + W_AMT;
  const MIN_W = 20;                       // a batch column narrower than this cannot hold its heading
  const A4P_W = 210;
  /* EVERY BAND DRAWS THE SAME BATCH COLUMNS, the screen's rule and for the
     screen's reason -- see `cols` in renderSeedPlanting. So the paper is
     sized off the union rather than off the widest job, and the grand total
     can carry a figure per batch under the two band feet that make it. */
  const cols = c.byBatch || [];
  const needed = MARGIN * 2 + FIXED + Math.max(1, cols.length) * MIN_W;
  const PAGE_W = Math.max(A4P_W, Math.ceil(needed));
  const PAGE_H = 297;
  const doc = pdfDoc('portrait', PAGE_W === A4P_W ? 'a4' : [PAGE_W, PAGE_H]);
  const INNER = PAGE_W - MARGIN * 2;               // everything between the margins
  const CONTENT_R = MARGIN + INNER, CENTER_X = PAGE_W / 2;
  const HF = [232, 236, 252], TF = [222, 228, 250], JF = [240, 243, 254];

  const HEAD_H = 16, FOOT_H = 10, BAND_H = 9;
  /* The row height. It starts at 9 and is worked out below, once the ribbon
     above is drawn and the number of workers is known, so the whole claim
     fits ONE page. The office asked for one page: the Grand Total was being
     pushed onto a second sheet by itself. */
  let ROW_H = 9;
  /* The floor every page stops at, so no row is drawn under the signature
     and the footer note — the rule the Seed Audit sheet had to learn when
     the office found a row eaten off the foot of page one. */
  const FLOOR = PAGE_H - 34;
  const monthTxt = monthLabelFull(monthValue());
  const dayTxt = (d) => {
    if (!d) return '';
    const t = new Date(d);
    return isNaN(t) ? String(d) : t.toLocaleDateString('en-MY', { day: '2-digit', month: 'short' });
  };
  const fig = v => v ? Number(v).toLocaleString('en-MY') : '—';

  let y = pdfTitle(doc, ['SALARY CLAIM FORM — SEED PLANTING', 'Pre Nursery',
                         `Month ${monthTxt}`],
                   { centerX: CENTER_X, lineLeft: MARGIN, lineRight: CONTENT_R });

  /* THE SUMMARY RIBBON, ON THE PAPER TOO.

     A figure on the screen belongs on the paper — the rule this module
     already learned the hard way, when the four cards the Transplanting
     sheet opens with were nowhere on its form. So the cards the office
     asked for go on this one, the same drawing as `drawCapRibbon` there,
     off the same `c.cards` the screen reads.

     IT WRAPS, which is the one thing Transplanting's does not have to do.
     That sheet has exactly four cards; this one has a card per JOB, which
     is two today and is however many `PN_JOBS` grows to. `CARD_MIN` is
     what decides how many fit, so the row count follows the paper rather
     than a number typed here.

     ONE HEIGHT, OFF THE FULLEST CARD, and the total block sits at the FOOT
     of it rather than under the last batch -- which is the screen's
     `margin-top:auto` written in millimetres. A job with one batch beside
     a job with four would otherwise put its money a third of the way up
     the row, and a ribbon whose totals do not line up is the one thing a
     reader running across it cannot do at a glance.

     SAID ONCE, on page one, exactly as Transplanting says it: these are the
     month's totals and not this page of them, so repeating them overleaf
     states the same figures twice and invites somebody to add the two pages
     together. The column HEADS do repeat, because those label the rows
     under them. */
  const fitLine = (str, maxW, size, minSize) => {
    for (;;) { doc.setFontSize(size); if (doc.getTextWidth(str) <= maxW || size <= minSize) break; size -= 0.25; }
    return size;
  };
  const drawBatchRibbon = (top) => {
    const cards = c.cards || [];
    if (!cards.length) return top;
    const GAP = 3, CARD_MIN = 38;
    const perRow = Math.max(1, Math.min(cards.length,
      Math.floor((INNER + GAP) / (CARD_MIN + GAP))));
    const cardW = (INNER - GAP * (perRow - 1)) / perRow, padX = 3;
    const maxW = cardW - padX * 2;
    /* ONE HEIGHT for every card, off the one carrying the most batches, and
       MEASURED FROM THE FOOT UP when it is drawn: the money sits `PAD_B`
       off the bottom edge, the TOTAL row `WD_DY` above it, the rule
       `RULE_UP` above that. `GAP_RULE` is the only distance taken from the
       top, being the room between the last batch line and the rule. */
    const HEAD_Y = 4.6, ROW_Y0 = 9.6, ROW_H = 4.6, GAP_RULE = 6.2,
          RULE_UP = 5.6, WD_DY = 4.4, PAD_B = 1.8;
    const maxRows = cards.reduce((a, b) => Math.max(a, (b.batches || []).length), 1);
    const rowsH = (maxRows - 1) * ROW_H;
    const cardH = ROW_Y0 + rowsH + GAP_RULE + RULE_UP + WD_DY + PAD_B;
    /* `fig` reads a nought as a dash, which is right in a table cell and
       wrong on a card the screen prints as 0 -- the two have to agree. */
    const num = v => Number(v || 0).toLocaleString('en-MY');
    /* A LINE IS THE LABEL LEFT AND THE FIGURE HARD RIGHT, so the figure is
       fitted FIRST and the label gets whatever room is left: squeezed the
       other way round, a long batch line would push the number off the
       card's own edge. */
    const pair = (lx, rx, by, left, right, lSize, rSize, lMin, rMin) => {
      doc.setFontSize(rSize); const rw = Math.max(doc.getTextWidth(right), 0);
      fitLine(left, Math.max(6, rx - lx - rw - 3), lSize, lMin);
      doc.text(left, lx, by);
      fitLine(right, maxW, rSize, rMin);
      doc.text(right, rx, by, { align: 'right' });
    };
    let yy = top;
    cards.forEach((b, i) => {
      const col = i % perRow;
      if (col === 0 && i) yy += cardH + GAP;
      if (col === 0 && yy + cardH > FLOOR) { doc.addPage(); yy = 25; }
      const x = MARGIN + col * (cardW + GAP), rx = x + cardW - padX;
      doc.setDrawColor(190, 195, 230); doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255); doc.rect(x, yy, cardW, cardH, 'FD');
      /* THE JOB, said once at the top of its own card. */
      doc.setFont('helvetica', 'bold'); doc.setTextColor(67, 56, 202);
      const jobTxt = String(b.label || '').toUpperCase();
      fitLine(jobTxt, maxW, 7, 4.5);
      doc.text(jobTxt, x + padX, yy + HEAD_Y);
      /* A LINE PER BATCH: the number and its planted day, then its figure.
         No word `Batch` -- the card is a list of them, so it would be on
         every line. */
      (b.batches || []).forEach((r, n) => {
        const by = yy + ROW_Y0 + n * ROW_H;
        doc.setFont('helvetica', 'normal'); doc.setTextColor(110, 110, 130);
        const d = dayTxt(r.date);
        const lbl = (String(r.batch) + (d ? '  ·  ' + d : '')).toUpperCase();
        doc.setFont('helvetica', 'bold'); doc.setTextColor(30, 30, 60);
        pair(x + padX, rx, by, lbl, num(r.qty), 6, 8, 4, 6);
        if (n) { doc.setDrawColor(226, 232, 240); doc.setLineWidth(0.15);
                 doc.line(x + padX, by - ROW_H + 1.3, rx, by - ROW_H + 1.3); }
      });
      /* THE TOTAL BLOCK, at the foot: the job's own quantity added across
         its batches -- a real sum, unlike the one across the two jobs --
         and under it the money. Both are the label left and the figure HARD
         RIGHT, in the same column the batch lines above them are read down.
         It is not a `pair()` because the two halves differ in colour as well
         as in size, so the figure is fitted and drawn first and the label is
         then given whatever room is left -- which is `pair()`'s own order,
         for its own reason: squeezed the other way a long label pushes the
         number off the card's edge. */
      const wdY = yy + cardH - PAD_B, totY = wdY - WD_DY, ruleY = totY - RULE_UP;
      doc.setDrawColor(150, 155, 190); doc.setLineWidth(0.3);
      doc.line(x + padX, ruleY, rx, ruleY);
      doc.setFont('helvetica', 'bold'); doc.setTextColor(30, 30, 60);
      const totTxt = num(b.qty);
      fitLine(totTxt, maxW, 9.5, 7);
      const totW = doc.getTextWidth(totTxt);
      doc.text(totTxt, rx, totY, { align: 'right' });
      doc.setTextColor(110, 110, 130);
      fitLine('TOTAL', Math.max(6, rx - (x + padX) - totW - 3), 6.5, 4.5);
      doc.text('TOTAL', x + padX, totY);
      doc.setFont('helvetica', 'normal'); doc.setTextColor(49, 46, 129);
      pair(x + padX, rx, wdY, 'Total Workdone (RM)', money(b.amount), 6.5, 6.5, 4, 5);
    });
    return yy + cardH + 2;
  };
  y = drawBatchRibbon(y);

  /* FIT ON ONE PAGE. Everything below the ribbon is a fixed overhead per job
     (band, head, subtotal, a gap) plus one row per worker, the grand total and
     the held notes. Whatever height is left is shared over the worker rows,
     never below 5 mm so the figures stay readable. */
  {
    const workerRows = paid.reduce((n, j) => n + j.claim.people.length, 0);
    const heldLines = c.jobs.filter(j => j.claim.held.length).length;
    const overhead = paid.length * (BAND_H + HEAD_H + FOOT_H + 3) + FOOT_H + heldLines * 6 + 8;
    const room = FLOOR - y - overhead;
    if (workerRows) ROW_H = Math.max(5, Math.min(9, room / workerRows));
  }

  /* ONE JOB, DRAWN. Its own batch columns inside the shared width, its own
     rate, its own subtotal. Walked rather than written out twice, so a third
     Pre Nursery job is a row in PN_JOBS and nothing here. */
  const W_B = cols.length ? (INNER - FIXED) / cols.length : 0;
  const COL = [W_NAME].concat(cols.map(() => W_B)).concat([W_SEEDS, W_RATE, W_AMT]);
  const X = []; COL.reduce((x, w, i) => { X[i] = x; return x + w; }, MARGIN);
  const I_Q = 1 + cols.length, I_R = I_Q + 1, I_A = I_Q + 2;

  function drawJob(j) {
    const mine = {}; j.claim.rows.forEach(r => { mine[r.batch] = r; });
    const qtyHead = j.job === 'hyplug' ? 'Biji filled' : 'Seeds planted';

    const band = (top) => {
      pdfCell(doc, MARGIN, top, INNER, BAND_H,
              j.label + '  ·  ' + rateTxt(j.rate) + ' a ' + j.unit,
              { bold: true, size: 9, fill: JF, align: 'left' });
      return top + BAND_H;
    };
    const head = (top) => {
      pdfCell(doc, X[0], top, COL[0], HEAD_H, 'Worker', { bold: true, size: 8.5, fill: HF });
      cols.forEach((b, i) => {
        const d = dayTxt(b.date);
        pdfCell(doc, X[1 + i], top, COL[1 + i], HEAD_H,
                'Batch ' + b.batch + (d ? '\n' + d : ''), { bold: true, size: 8, fill: HF });
      });
      pdfCell(doc, X[I_Q], top, COL[I_Q], HEAD_H, qtyHead, { bold: true, size: 8, fill: HF });
      pdfCell(doc, X[I_R], top, COL[I_R], HEAD_H, 'Rate', { bold: true, size: 8, fill: HF });
      pdfCell(doc, X[I_A], top, COL[I_A], HEAD_H, 'Amount (RM)', { bold: true, size: 8, fill: HF });
      return top + HEAD_H;
    };

    /* THE BAND GOES WITH ITS HEAD AND ITS FIRST ROW, never alone at the
       foot of a page — a job name with nothing under it reads as a section
       somebody forgot to fill in. Same rule as the Seed Audit sheet's
       damage heading and the Worker Record's plot. */
    if (y + BAND_H + HEAD_H + ROW_H > FLOOR) { doc.addPage(); y = 25; }
    y = band(y);
    y = head(y);
    j.claim.people.forEach(p => {
      if (y + ROW_H > FLOOR) { doc.addPage(); y = head(band(25)); }
      pdfCell(doc, X[0], y, COL[0], ROW_H, p.name, { bold: true, size: 8 });
      cols.forEach((b, i) => pdfCell(doc, X[1 + i], y, COL[1 + i], ROW_H,
                                     fig(p.byBatch[b.batch]), { size: 8, nowrap: true }));
      pdfCell(doc, X[I_Q], y, COL[I_Q], ROW_H, fig(p.qty), { bold: true, size: 8, nowrap: true });
      pdfCell(doc, X[I_R], y, COL[I_R], ROW_H, rateTxt(j.rate), { size: 8, nowrap: true });
      pdfCell(doc, X[I_A], y, COL[I_A], ROW_H, money(p.amount), { bold: true, size: 8, nowrap: true });
      y += ROW_H;
    });
    if (y + FOOT_H > FLOOR) { doc.addPage(); y = head(band(25)); }
    pdfCell(doc, X[0], y, COL[0], FOOT_H, 'Subtotal', { bold: true, size: 8.5, fill: TF });
    cols.forEach((b, i) => pdfCell(doc, X[1 + i], y, COL[1 + i], FOOT_H,
                                   fig(mine[b.batch] ? mine[b.batch].qty : 0),
                                   { bold: true, size: 8, nowrap: true, fill: TF }));
    pdfCell(doc, X[I_Q], y, COL[I_Q], FOOT_H, fig(j.claim.qty), { bold: true, size: 8.5, nowrap: true, fill: TF });
    pdfCell(doc, X[I_R], y, COL[I_R], FOOT_H, '', { fill: TF });
    pdfCell(doc, X[I_A], y, COL[I_A], FOOT_H, money(j.claim.amount), { bold: true, size: 8.5, nowrap: true, fill: TF });
    y += FOOT_H + 3;
  }

  paid.forEach(drawJob);

  /* THE GRAND TOTAL IS WHAT THE MONTH PAYS, and it is the figure the person
     signing is agreeing to. Drawn even where one job carried the lot, since
     a claim whose foot repeats the section above it still has to say that
     is the whole of it.

     AND IT CARRIES EACH BATCH, the office's own ask on the screen, on the
     paper for the reason this module already has a heading about: a figure
     on the screen belongs on the paper. The batch cells were one blank
     lead cell spanning the lot. */
  if (y + FOOT_H > FLOOR) { doc.addPage(); y = 25; }
  pdfCell(doc, X[0], y, COL[0], FOOT_H, 'GRAND TOTAL', { bold: true, size: 9, fill: TF, align: 'left' });
  cols.forEach((b, i) => pdfCell(doc, X[1 + i], y, COL[1 + i], FOOT_H, fig(b.qty),
                                 { bold: true, size: 8.5, nowrap: true, fill: TF }));
  pdfCell(doc, X[I_Q], y, COL[I_Q], FOOT_H, fig(c.qty), { bold: true, size: 9, nowrap: true, fill: TF });
  pdfCell(doc, X[I_R], y, COL[I_R], FOOT_H, '', { fill: TF });
  pdfCell(doc, X[I_A], y, COL[I_A], FOOT_H, money(c.amount), { bold: true, size: 9, nowrap: true, fill: TF });
  y += FOOT_H;

  /* A batch keyed and NOT Checked is named on the paper as well as on the
     screen. A claim short of work reads exactly like a quiet month, and the
     sheet that gets filed is the one somebody reads months later. NAMED BY
     JOB, because the two are checked on two different sheets and "go and
     tick it" is no use without saying which one. */
  c.jobs.forEach(j => {
    if (!j.claim.held.length) return;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(180, 83, 9);
    doc.text('Not on this claim: ' + j.label + ' batch ' + j.claim.held.map(x => x.batch_name).join(', ')
           + (j.claim.held.length === 1 ? ' is' : ' are') + ' keyed and not yet Checked on Work Maintenance.',
             MARGIN, y + 6);
    y += 6;
  });
  /* Both jobs' rows, so a checker who agreed one of them is named. */
  y = drawCustomJobClaims(doc, y, 'seedplant', null, 'Pre Nursery', MARGIN, CONTENT_R);
  y = pdfCheckedNote(doc, y, paid.reduce((a, j) => a.concat(j.claim.rows), []), CONTENT_R);
  y = pdfVerifiedNote(doc, y, 'seedplant', '', CONTENT_R);
  pdfFooterNote(doc, y, CENTER_X, CONTENT_R, 4);

  const file = `Salary_Claim_Seed_Planting_${monthTxt.replace(/\s+/g, '_')}.pdf`;
  pdfOut(doc, file, how);
}
function downloadMaintPDF() {
  return pdfGuard('Work Maintenance salary claim form', _downloadMaintPDF);
}
function _downloadMaintPDF() {
  if (!mayDo('maint', 'export',
      'You do not have permission to download the salary claim form.')) return;
  const n = $('maint-nursery').value, month = monthValue(), monthTxt = maintMonthLabel(month);
  /* The printed claim is what gets signed and paid, so it reads whichever
     view the screen is showing — live, or a verified claim's frozen
     snapshot (see the block above renderMaintGlance) — rather than
     recomputing its own, slightly different, copy of the same question. A
     PDF that disagreed with the screen would be found out at the counter,
     and a verified claim's PDF drifting from what was actually signed would
     be worse. */
  const view = maintSnapshotFor(n, month)
    ? maintViewFromSnapshot(maintSnapshotFor(n, month))
    : maintLiveView(n, month, monthTxt);
  const { wk, rateOf, capWorked, capOf, rmOf, payOf, earned, capSum, rmSum, grand, capAll } = view;
  if (!wk.length) { alert('No worker on the Work Maintenance list for this nursery.'); return; }

  /* Landscape, and the same 25mm margin on both sides as the portrait forms
     used — A4 landscape is 297mm wide, so that leaves 247mm of content
     instead of 160mm, and every column below is the old one scaled up by
     247/160 (rounded, the one millimetre that rounding lost put back onto
     Worker) rather than redrawn from nothing, so the sheet is wider, not a
     different shape. */
  const doc = pdfDoc('landscape');
  const PAGE_W = 297, PAGE_H = 210, MARGIN = 25;
  /* THE COLUMNS ARE COUNTED OFF THE JOB LIST, NEVER TYPED OUT.

     They used to be eleven numbers in a row -- No, Worker, four pairs of
     Capacity and Total, Subtotal -- which was right for exactly as long as
     there were four jobs. Loading Seedlings made five, and the fifth pair
     asked for COL[11] on a list with eleven entries: X[11] came back
     undefined and jsPDF answered "Invalid arguments passed to jsPDF.rect",
     which the office saw as a download button that did nothing at all. The
     claim form had been unprintable since the day that job was added.

     So the fixed columns keep their widths and the jobs divide what is
     left, in the 17:23 the pair has always been drawn in -- which gives the
     old eleven numbers back exactly when there are four of them.

     MAINT_SHEET_TYPES, not MAINT_TYPES: this form prints what the Work
     Maintenance sheet shows, and Loading Seedlings left that sheet for its
     own tab (see MAINT_SHEET_TYPES). Its claim prints from its own form,
     downloadLoadingPDF, below. */
  const W_NO = 11, W_WORKER = 47, W_SUB = 29;
  const PAIR_W = (PAGE_W - MARGIN * 2 - W_NO - W_WORKER - W_SUB) / MAINT_SHEET_TYPES.length;
  const W_CAP = PAIR_W * 0.425, W_TOT = PAIR_W - W_CAP;
  const COL = [W_NO, W_WORKER].concat(
    ...MAINT_SHEET_TYPES.map(() => [W_CAP, W_TOT])).concat([W_SUB]);
  const X = []; COL.reduce((x, w, i) => { X[i] = x; return x + w; }, MARGIN);
  const PAIR = i => 2 + i * 2, I_TOTAL = COL.length - 1;
  const HF = [232, 236, 252], TF = [222, 228, 250];
  const CONTENT_R = MARGIN + COL.reduce((s, w) => s + w, 0), CENTER_X = PAGE_W / 2;

  /* The printed form, laid out like the screen: the work, the rate it pays,
     then Capacity under it. The rate is INSIDE the work's column group, not
     on a band of its own across the sheet — the same two rows the office's
     own claim form has.

     Total Capacity and Total Workdone (RM) — the whole job's capacity off
     the Worker Record, priced, same as the screen's ribbon puts under it —
     used to be a line stamped inside each column's own header instead,
     which repeated on paper the same clutter the screen was carrying before
     renderMaintGlance() moved it up into its own band. drawCapRibbon() is
     that band's paper equivalent: four cards, same figures, same formula
     (cap2/rate rounding), drawn once under the title rather than once per
     column. */
  /* Shrinks to fit inside maxW, the same rule pdfCell's own nowrap branch
     uses — a label or figure too wide for its card is a card with its own
     numbers spilling past its border, which is worse than one a little
     smaller but still inside it. */
  const fitLine = (str, maxW, size, minSize) => {
    for (;;) { doc.setFontSize(size); if (doc.getTextWidth(str) <= maxW || size <= minSize) break; size -= 0.25; }
    return size;
  };
  const drawCapRibbon = (y) => {
    const W = COL.reduce((s, w) => s + w, 0), GAP = 3;
    const N = MAINT_SHEET_TYPES.length;
    const cardW = (W - GAP * (N - 1)) / N, cardH = 18, padX = 3, maxW = cardW - padX * 2;
    MAINT_SHEET_TYPES.forEach((t, i) => {
      const x = X[0] + i * (cardW + GAP);
      doc.setDrawColor(190, 195, 230); doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255); doc.rect(x, y, cardW, cardH, 'FD');
      const cap = capAll(t.code);
      const r = rateOf(t.code);
      const wd = r == null ? null : Math.round(cap2(cap) * Math.round(r * 100000) / 1000) / 100;
      doc.setFont('helvetica', 'bold'); doc.setTextColor(110, 110, 130);
      fitLine(t.label.toUpperCase(), maxW, 6.5, 4.5);
      doc.text(t.label.toUpperCase(), x + padX, y + 5);
      doc.setTextColor(67, 56, 202);
      fitLine(capFmt(cap), maxW, 10.5, 7);
      doc.text(capFmt(cap), x + padX, y + 11.5);
      doc.setFont('helvetica', 'normal'); doc.setTextColor(49, 46, 129);
      const wdTxt = `Total Workdone (RM) : ${wd == null ? '—' : money(wd)}`;
      fitLine(wdTxt, maxW, 6.5, 4);
      doc.text(wdTxt, x + padX, y + 15.5);
    });
    return y + cardH + 3;
  };

  /* Landscape has a fifth of the height portrait did to spare, so the head
     (ribbon + the job/rate/column-label rows) and each worker's row are a
     little tighter than the portrait form ever needed to be — see the sizes
     below. A nursery's whole claim is meant to read as one page, the same
     promise downloadTransplantPDF's drone maps now keep one map-page per
     nursery; this is that same promise for the claim table itself. */
  const H1 = 7, H2 = 6, H3 = 6, HEAD_HT = H1 + H2 + H3;
  /* THIS FORM KEEPS ITS BAND ON EVERY PAGE, and that is the office's answer
     rather than an oversight. The Transplanting form below says it once —
     see the note there — and the two sheets are otherwise deliberately the
     same shape, so this is the one place they differ on purpose. Do not
     "tidy" it into line with the other one; it was asked for this way. */
  const drawHead = () => {
    let y = pdfTitle(doc, ['SALARY CLAIM FORM — WORK MAINTENANCE', `${NURSERY_FULL[n] || n} (${n})`,
                            `Month ${monthLabelFull(month)}`],
                      { centerX: CENTER_X, lineLeft: MARGIN, lineRight: CONTENT_R });
    y = drawCapRibbon(y);
    pdfCell(doc, X[0], y, COL[0], HEAD_HT, 'No.', { bold: true, size: 8, nowrap: true, fill: HF });
    pdfCell(doc, X[1], y, COL[1], HEAD_HT, 'Worker', { bold: true, size: 8.5, fill: HF });
    MAINT_SHEET_TYPES.forEach((t, i) => {
      const c = PAIR(i);
      pdfCell(doc, X[c], y, COL[c] + COL[c+1], H1, t.label, { bold: true, size: 7, fill: HF });
      pdfCell(doc, X[c], y + H1, COL[c] + COL[c+1], H2, maintRateTxt(t, rateOf(t.code)),
              { size: 6.5, nowrap: true, fill: HF });
      pdfCell(doc, X[c],   y + H1 + H2, COL[c],   H3, 'Capacity',  { bold: true, size: 6, nowrap: true, fill: HF });
      pdfCell(doc, X[c+1], y + H1 + H2, COL[c+1], H3, 'Total (RM)', { bold: true, size: 6, nowrap: true, fill: HF });
    });
    pdfCell(doc, X[I_TOTAL], y, COL[I_TOTAL], HEAD_HT, 'Subtotal (RM)', { bold: true, size: 7.5, fill: HF });
    return y + HEAD_HT;
  };

  let y = drawHead();
  const CODES = MAINT_SHEET_TYPES.map(t => t.code);
  /* Same rule and same reason as the screen's subOf — the printed Subtotal
     has to be what the printed row adds up to, and the loading money has
     its own form with its own Grand Total. */
  const subOf = w => MAINT_SHEET_TYPES.reduce((s, t) => s + payOf(w, t.code), 0);
  const sheetGrand = wk.reduce((s, w) => s + subOf(w), 0);
  const calTxtOf = (w) => calibrationText(
    capCalibrationOf('maint', n, w, CODES, (c) => capWorked(w, c)),
    calibrationOf('maint', n, w, CODES, (c) => rmOf(w, c)));
  /* Each row is as tall as IT needs — a little taller only where there is a
     calibration band to fit under the name — rather than every row paying
     for the tallest one, which is most of why eight rows used to spill onto
     a second page for the sake of one calibrated cent. */
  const ROW_H = 8, ROW_H_CAL = 9.5;
  const FOOT_H = ROW_H + 1;             // Grand Total's own row
  /* What has to fit under the last row before the page runs out: Grand
     Total, the verified line, and the footer note (drawn 12mm below where
     it's given, so that much has to still be on the page after it). */
  const FOOT_RESERVE = FOOT_H + 2 * ROW_H + 6 + 12 + 3;
  wk.forEach((w, i) => {
    const rh = calTxtOf(w) ? ROW_H_CAL : ROW_H;
    if (y + rh > PAGE_H - FOOT_RESERVE) { doc.addPage(); y = drawHead(); }
    const z = i % 2 ? [250, 250, 253] : null;
    pdfCell(doc, X[0], y, COL[0], rh, String(i + 1), { size: 8, nowrap: true, fill: z });
    pdfWorkerCell(doc, X[1], y, COL[1], rh, w, calTxtOf(w), { size: 8, fill: z });
    MAINT_SHEET_TYPES.forEach((t, k) => {
      const c = PAIR(k), cap = capOf(w, t.code);
      pdfCell(doc, X[c],   y, COL[c],   rh, capFmt(cap), { size: 7.5, nowrap: true, fill: z });
      pdfCell(doc, X[c+1], y, COL[c+1], rh, (cap || adjOf('maint', n, w, t.code))
              ? money(payOf(w, t.code)) : '—', { size: 7, nowrap: true, fill: z });
    });
    pdfCell(doc, X[I_TOTAL], y, COL[I_TOTAL], rh, money(subOf(w)), { bold: true, size: 8, nowrap: true, fill: z });
    y += rh;
  });

  pdfCell(doc, X[0], y, COL[0] + COL[1], FOOT_H, 'Grand Total', { bold: true, size: 8.5, fill: TF });
  MAINT_SHEET_TYPES.forEach((t, k) => {
    const c = PAIR(k);
    pdfCell(doc, X[c],   y, COL[c],   FOOT_H, capFmt(capSum(t.code)), { bold: true, size: 8, nowrap: true, fill: TF });
    pdfCell(doc, X[c+1], y, COL[c+1], FOOT_H, money(rmSum(t.code)), { bold: true, size: 7.5, nowrap: true, fill: TF });
  });
  pdfCell(doc, X[I_TOTAL], y, COL[I_TOTAL], FOOT_H, money(sheetGrand),
          { bold: true, size: 9, nowrap: true, fill: TF });
  y += FOOT_H;
  y = drawCustomJobClaims(doc, y, 'maint', l => !n || l.row.nursery === n, n || 'All Sections', MARGIN, CONTENT_R);
  y = pdfVerifiedNote(doc, y, 'maint', n, CONTENT_R);
  pdfFooterNote(doc, y, CENTER_X, CONTENT_R, 4);
  pdfOut(doc, `Salary_Claim_Work_Maintenance_${n}_${monthTxt.replace(/\s+/g, '_')}.pdf`);
}

/* Loading Seedlings' own claim form — the same landscape form as the
   Work Maintenance sheet above. It reads the SAME
   view (live or a verified snapshot) and writes the SAME 'maint' sheet
   into pdfVerifiedNote, because printing this is printing one column of
   that sheet, not a different claim. */
function downloadLoadingPDF() {
  return pdfGuard('Loading Seedlings salary claim form', _downloadLoadingPDF);
}
function _downloadLoadingPDF() {
  if (!mayDo('maint', 'export',
      'You do not have permission to download the salary claim form.')) return;
  const month = monthValue(), monthTxt = maintMonthLabel(month);
  /* The SAME sheet as the screen, in the SAME FORM as the Work Maintenance
     claim (the office: *"refer the maintenance one, make it similar"*):
     landscape, 25mm margins, a band of cards under the title, the job and its
     rate over the capacity columns, a Subtotal (RM) column on the right and
     money printed with its RM. Rows are grouped by Location, each nursery
     ending in its Sub Total, as on screen. */
  const D = loadingClaimData(month);
  const { t, NS, rows } = D;
  if (!rows.length) { alert('No worker on the Loading Seedlings list this month.'); return; }

  const doc = pdfDoc('landscape');
  const PAGE_W = 297, PAGE_H = 210, MARGIN = 25;
  const W_NO = 11, W_LOC = 18, W_WORKER = 56, W_SUB = 29;
  const W_CAP = (PAGE_W - MARGIN * 2 - W_NO - W_LOC - W_WORKER - W_SUB) / (NS.length + 1);
  const COL = [W_NO, W_LOC, W_WORKER, ...NS.map(() => W_CAP), W_CAP, W_SUB];
  const X = []; COL.reduce((x, w, i) => { X[i] = x; return x + w; }, MARGIN);
  const iCap = COL.length - 2, iTot = COL.length - 1;
  const CONTENT_R = MARGIN + COL.reduce((a, w) => a + w, 0), CENTER_X = PAGE_W / 2;
  const HF = [232, 236, 252], TF = [222, 228, 250], SF = [237, 240, 251];
  /* EVERY TITLE ROW ONE HEIGHT AND EVERY TITLE ONE SIZE (the office:
     *"Title Row size 要一样。Title的Font size也要一样"*). The three rows were
     7, 6 and 6 tall with six different sizes in them (9 down to 6, some
     shrinking to fit), so the head read as three forms stacked. HS is the
     one size; a label still shrinks only if it cannot fit its cell. */
  const H1 = 7, H2 = 7, H3 = 7, HEAD_HT = H1 + H2 + H3, HS = 7.5;
  const capTxt = (v) => (v ? capFmt(v) : '—');

  const fitLine = (str, maxW, size, minSize) => {
    for (;;) { doc.setFontSize(size); if (doc.getTextWidth(str) <= maxW || size <= minSize) break; size -= 0.25; }
    return size;
  };
  // The cards the screen opens with: what each gang loaded, and the Total.
  const wdAll = NS.some(g => D.collectWd[g] == null) ? null
    : Math.round(NS.reduce((x, g) => x + D.collectWd[g], 0) * 100) / 100;
  const cards = NS.map(g => [CLAIM_PILL_LABEL[g] || g, D.collect[g] || 0, D.collectWd[g]])
    .concat([['Total', D.capAllSum, wdAll]]);
  const drawCapRibbon = (y) => {
    const W = CONTENT_R - MARGIN, GAP = 3, N = cards.length;
    const cardW = (W - GAP * (N - 1)) / N, cardH = 18, padX = 3, maxW = cardW - padX * 2;
    cards.forEach(([label, cap, wd], i) => {
      const x = MARGIN + i * (cardW + GAP);
      doc.setDrawColor(190, 195, 230); doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255); doc.rect(x, y, cardW, cardH, 'FD');
      doc.setFont('helvetica', 'bold'); doc.setTextColor(110, 110, 130);
      fitLine(String(label).toUpperCase(), maxW, 6.5, 4.5);
      doc.text(String(label).toUpperCase(), x + padX, y + 5);
      doc.setTextColor(67, 56, 202);
      fitLine(capFmt(cap), maxW, 10.5, 7);
      doc.text(capFmt(cap), x + padX, y + 11.5);
      doc.setFont('helvetica', 'normal'); doc.setTextColor(49, 46, 129);
      const wdTxt = `Total Workdone (RM) : ${wd == null ? '—' : money(wd)}`;
      fitLine(wdTxt, maxW, 6.5, 4);
      doc.text(wdTxt, x + padX, y + 15.5);
    });
    return y + cardH + 3;
  };
  const drawHead = () => {
    let y = pdfTitle(doc, ['SALARY CLAIM FORM — LOADING SEEDLINGS', 'All nurseries (BNN, UNN 1, UNN 2)',
                            `Month ${monthLabelFull(month)}`],
                      { centerX: CENTER_X, lineLeft: MARGIN, lineRight: CONTENT_R });
    y = drawCapRibbon(y);
    pdfCell(doc, X[0], y, COL[0], HEAD_HT, 'No.', { bold: true, size: HS, nowrap: true, fill: HF });
    pdfCell(doc, X[1], y, COL[1], HEAD_HT, 'Location', { bold: true, size: HS, nowrap: true, fill: HF });
    pdfCell(doc, X[2], y, COL[2], HEAD_HT, 'Worker', { bold: true, size: HS, fill: HF });
    const capW = W_CAP * (NS.length + 1);
    pdfCell(doc, X[3], y, capW, H1, t.label, { bold: true, size: HS, fill: HF });
    pdfCell(doc, X[3], y + H1, capW, H2, D.rateText, { bold: true, size: HS, nowrap: true, fill: HF });
    NS.forEach((g, i) => pdfCell(doc, X[3 + i], y + H1 + H2, COL[3 + i], H3,
      `Capacity (${CLAIM_PILL_LABEL[g] || g})`, { bold: true, size: HS, nowrap: true, fill: HF }));
    pdfCell(doc, X[iCap], y + H1 + H2, COL[iCap], H3, 'Total Capacity', { bold: true, size: HS, nowrap: true, fill: HF });
    pdfCell(doc, X[iTot], y, COL[iTot], HEAD_HT, 'Subtotal (RM)', { bold: true, size: HS, nowrap: true, fill: HF });
    return y + HEAD_HT;
  };

  let y = drawHead();
  const ROW_H = 8, ROW_H_CAL = 9.5, FOOT_H = ROW_H + 1;
  const FOOT_RESERVE = FOOT_H + (D.anyUnc ? 2 * ROW_H : 0) + 6 + 12 + 3;
  /* ONE NURSERY, ONE PAGE (the office: *"一个nursery show 一页，到Sub total
     for that nursery"*). Each nursery after the first starts a page of its
     own, with the title and the cards again, and ends at its Sub Total; the
     Grand Total and the verified line go on the LAST nursery's page (*"结尾
     的verify Details，就和UNN2的一起"*), never on a page by themselves. */
  const list = [];
  NS.forEach(g => {
    const mine = rows.filter(r => r.g === g);
    if (!mine.length) return;
    if (list.length) list.push({ pageBreak: true });
    mine.forEach(r => list.push(r));
    list.push({ subOf: g });
  });
  const lineRow = (lab, caps, all, rm, fill, h) => {
    pdfCell(doc, X[0], y, COL[0] + COL[1] + COL[2], h, lab, { bold: true, size: 8.5, fill });
    NS.forEach((o, k) => pdfCell(doc, X[3 + k], y, COL[3 + k], h, capTxt(caps[o]), { bold: true, size: 8, nowrap: true, fill }));
    pdfCell(doc, X[iCap], y, COL[iCap], h, capTxt(all), { bold: true, size: 8, nowrap: true, fill });
    pdfCell(doc, X[iTot], y, COL[iTot], h, rm == null ? '—' : money(rm), { bold: true, size: 8.5, nowrap: true, fill });
    y += h;
  };
  /* WHAT THE FOOT OF A PAGE KEEPS, PER NURSERY (the office: *"为什么BNN的
     Subtotal在第二页，放在同一页"*). Every page used to keep room for the
     Grand Total, the Not claimed lines and the verified line, which only
     the LAST nursery's page carries -- so BNN's Sub Total was pushed onto a
     page of its own by room kept for something that is not on BNN's page.
     A nursery that is not the last keeps a bottom margin only. And a
     nursery whose rows still do not fit is drawn a little SHORTER (down to
     SQUEEZE_MIN of a row) so it ends at its own Sub Total on its own page;
     only past that does it break at the page edge with the head again. */
  const PAGE_FLOOR = 12, SQUEEZE_MIN = 0.68;
  const lastG = list.filter(r => r.subOf).map(r => r.subOf).pop();
  let floor = PAGE_H - FOOT_RESERVE, k = 1;
  const startGroup = (g) => {
    floor = PAGE_H - (g === lastG ? FOOT_RESERVE : PAGE_FLOOR);
    const need = rows.filter(r => r.g === g)
      .reduce((s, r) => s + (calibrationText(r.capCal, r.rmCal) ? ROW_H_CAL : ROW_H), 0) + ROW_H;
    k = need > floor - y ? Math.max(SQUEEZE_MIN, (floor - y) / need) : 1;
  };
  let i = -1, gOn = null;
  list.forEach((r) => {
    if (r.pageBreak) { doc.addPage(); y = drawHead(); return; }
    const g = r.subOf || r.g;
    if (g !== gOn) { gOn = g; startGroup(g); }
    if (r.subOf) {
      const h = ROW_H * k;
      if (y + h > floor + 0.01) { doc.addPage(); y = drawHead(); }
      const S = D.sub[r.subOf];
      lineRow(`Sub Total (${CLAIM_PILL_LABEL[r.subOf] || r.subOf})`, S.caps, S.cap, S.rm, SF, h);
      return;
    }
    i++;
    const cal = calibrationText(r.capCal, r.rmCal);
    const rh = (cal ? ROW_H_CAL : ROW_H) * k;
    if (y + rh > floor + 0.01) { doc.addPage(); y = drawHead(); }
    const z = i % 2 ? [250, 250, 253] : null;
    pdfCell(doc, X[0], y, COL[0], rh, String(i + 1), { size: 8, nowrap: true, fill: z });
    pdfCell(doc, X[1], y, COL[1], rh, CLAIM_PILL_LABEL[r.g] || r.g, { size: 8, nowrap: true, fill: z });
    pdfWorkerCell(doc, X[2], y, COL[2], rh, r.w, cal, { size: 8, fill: z });
    NS.forEach((o, k2) => pdfCell(doc, X[3 + k2], y, COL[3 + k2], rh, capFmt(r.caps[o] || 0), { size: 7.5, nowrap: true, fill: z }));
    pdfCell(doc, X[iCap], y, COL[iCap], rh, capFmt(r.cap || 0), { size: 7.5, nowrap: true, fill: z });
    pdfCell(doc, X[iTot], y, COL[iTot], rh, money(r.paid ? r.pay : 0), { bold: true, size: 8, nowrap: true, fill: z });
    y += rh;
  });

  lineRow('Grand Total', D.capTot, D.capGrand, D.rmTotal, TF, FOOT_H);
  // Only where something was loaded with nobody ticked, as on screen.
  if (D.anyUnc) {
    const uncTot = cap2(NS.reduce((x, o) => x + (D.unc[o] || 0), 0));
    lineRow('+ Not claimed (no worker ticked)', D.unc, uncTot, D.wd == null ? null : D.gap, HF, ROW_H);
    lineRow('= Total loaded', D.capBy, D.capAllSum, D.wd, HF, ROW_H);
  }
  y = drawCustomJobClaims(doc, y, 'seedling', () => true, 'All Sections', MARGIN, CONTENT_R);
  /* VERIFIED IS ONE LINE, the Work Maintenance claim's own wording (the
     office: *"just use verified by Joyce Yii on ... will do"*). One Verify &
     lock signs the three nurseries together, so the newest signature is the
     line; a nursery still open is named only where some are and some are not. */
  const sigs = [], open = [];
  NS.forEach(g => {
    let v = null;
    try { v = MJMPayrollLock.ready() && MJMPayrollLock.verificationOf(month, 'maint', g); } catch (_) {}
    if (v) sigs.push(v); else open.push(CLAIM_PILL_LABEL[g] || g);
  });
  sigs.sort((p, q) => String(q.verified_at || '').localeCompare(String(p.verified_at || '')));
  let verTxt = 'Not yet verified.';
  if (sigs.length) {
    verTxt = `Verified by ${whoName(sigs[0].verified_by)} on ${fmtStamp(sigs[0].verified_at)}`;
    verTxt += open.length ? ` (${open.join(', ')} not yet verified).` : '';
  }
  doc.setFont('helvetica', 'bold'); doc.setTextColor(60, 60, 60);
  fitLine(verTxt, CONTENT_R - MARGIN, 9, 6);
  doc.text(verTxt, CONTENT_R, y + 6, { align: 'right' });
  y += 6;
  pdfFooterNote(doc, y, CENTER_X, CONTENT_R, 4);
  pdfOut(doc, `Salary_Claim_Loading_Seedlings_All_Nurseries_${monthTxt.replace(/\s+/g, '_')}.pdf`);
}

/* The Transplanting claim, on paper.

   Deliberately the same form as Work Maintenance's above — same title block,
   same three header rows (the job, the rate it pays, then Capacity and Total
   under it), same Grand Total, same footer. One office signs both, and a
   second layout for the same question is a form somebody has to learn twice.

   It prints what the SCREEN shows, adjustments included, for the reason
   downloadMaintPDF gives: a PDF that disagreed with the screen would be
   found out at the counter.

   Only workers the register knows are printed. A name the FC typed that
   matches nobody cannot be paid — the screen says so in red above the
   table — and a claim form that carried it would be a claim form for a
   person the payroll has no row for. */
function downloadTransplantPDF() {
  return pdfGuard('Transplanting salary claim form', () => withFrozenTranspl(_downloadTransplantPDF));
}
async function _downloadTransplantPDF() {
  if (!mayDo('transpl', 'export',
      'You do not have permission to download the salary claim form.')) return;
  const sec = $('transpl-section').value || '';
  /* Written out in full — "September 2026", not "Sep 2026". This is the
     month on a form somebody signs, and the short form is for a column
     heading with no room, which this is not. monthLabel() stays what it is:
     the maintenance module STORES its month in that shape, so a display
     change there would be a change of key. */
  const monthTxt = monthLabelFull(monthValue());
  const secTxt = sec === NO_SECTION ? 'No section'
               : (NURSERY_FULL[sec] ? `${NURSERY_FULL[sec]} (${sec})` : (SECTION_NAME[sec] || sec));

  const lines = transplantFieldLines().filter(l => !sec || inSection(sec, l.section));
  const names = [...new Set(lines.filter(l => l.known).map(l => l.worker_name))]
    .sort((a, b) => a.localeCompare(b));
  /* The same table the screen opens with: what was transplanted, plot by
     plot, and the nursery's total. It travels with the claim because the
     claim cannot answer it — a plot carries the same figure on all four of
     its jobs, so adding the claim's lines reports the nursery at four times
     its size. */
  const plotRows = transplantPlotRows(sec);
  /* Nothing to claim AND nothing recorded is nothing to print. Records with
     nobody credited still print: the plot summary is the only page they ever
     appear on, and it is exactly the month somebody is looking for them. */
  const cullRows = cullIncentivePlots(sec);
  if (!names.length && !plotRows.length && !cullRows.length) {
    alert('Nothing recorded for this nursery this month.'); return;
  }

  /* Same fallback the screen uses: a nursery can have records this form shows
     no line for, and Total Workdone still has to price them. */
  const rateRowOf = key => {
    const l = lines.find(x => x.key === key && x.rate != null);
    if (l) return { rate: l.rate, unit: l.unit || '' };
    const r = transplantRate({ work_type: key, jenis: (TRANSPLANT_JOB[key] || {}).jenis });
    return r ? { rate: Number(r.rate || 0), unit: r.unit || '' } : null;
  };
  const rateOf = key => { const r = rateRowOf(key); return r ? r.rate : null; };
  const rateTxtOf = key => {
    const r = rateRowOf(key);
    return r ? rateTxt(r.rate) + (r.unit ? ' / ' + r.unit : '') : '—';
  };
  /* The share the field divided out… */
  const capWorked = (n, key) => cap2(lines
    .filter(l => l.worker_name === n && l.key === key)
    .reduce((s, l) => s + Number(l.qty || 0), 0));
  /* …and the share being paid on, which is that one unless it has been
     calibrated. Everything downstream — the money, the column total, the
     grand total — is built from THIS, so the sheet goes on multiplying out. */
  const capOf = (n, key) => capPaid('transplanting', secOf(n), n, key, capWorked(n, key));
  const rmOf = (n, key) => {
    const r = rateOf(key);
    return r == null ? 0 : Math.round(capOf(n, key) * Math.round(r * 100000) / 1000) / 100;
  };
  const secOf = n => (lines.find(l => l.worker_name === n) || {}).section || '';
  const payOf = (n, key) => {
    const a = adjOf('transplanting', secOf(n), n, key);
    return a ? Number(a.amount || 0) : rmOf(n, key);
  };
  const earned = n => TRANSPLANT_JOBS.reduce((s, j) => s + payOf(n, j.key), 0);

  /* Landscape, same shape as Work Maintenance's own claim form — same
     25mm margin both sides, same columns scaled up by 247/160. See
     downloadMaintPDF for the reasoning; this is deliberately the same
     geometry, not a second one to keep in step with it by hand. */
  const doc = pdfDoc('landscape');
  const PAGE_W = 297, PAGE_H = 210, MARGIN = 25;
  /* THE COLUMNS ARE COUNTED OFF THE JOB LIST, NEVER TYPED OUT.

     They used to be eleven numbers in a row -- No, Worker, four pairs of
     Capacity and Total, Subtotal -- which was right for exactly as long as
     there were four jobs. Loading Seedlings made five, and the fifth pair
     asked for COL[11] on a list with eleven entries: X[11] came back
     undefined and jsPDF answered "Invalid arguments passed to jsPDF.rect",
     which the office saw as a download button that did nothing at all. The
     claim form had been unprintable since the day that job was added.

     So the fixed columns keep their widths and the jobs divide what is
     left, in the 17:23 the pair has always been drawn in -- which gives the
     old eleven numbers back exactly when there are four of them. */
  const W_NO = 11, W_WORKER = 47, W_SUB = 29;
  const PAIR_W = (PAGE_W - MARGIN * 2 - W_NO - W_WORKER - W_SUB) / TRANSPLANT_JOBS.length;
  const W_CAP = PAIR_W * 0.425, W_TOT = PAIR_W - W_CAP;
  const COL = [W_NO, W_WORKER].concat(
    ...TRANSPLANT_JOBS.map(() => [W_CAP, W_TOT])).concat([W_SUB]);
  const X = []; COL.reduce((x, w, i) => { X[i] = x; return x + w; }, MARGIN);
  const PAIR = i => 2 + i * 2, I_TOTAL = COL.length - 1;
  const HF = [232, 236, 252], TF = [222, 228, 250];
  const CONTENT_R = MARGIN + COL.reduce((s, w) => s + w, 0), CENTER_X = PAGE_W / 2;

  /* The FC's own totals for this nursery, priced — the same figure the screen
     puts under the rate. */
  const workdone = transplantWorkdone(sec);
  const workdoneTxt = key => {
    const r = rateOf(key);
    if (r == null) return 'Total Workdone (RM) : —';
    return 'Total Workdone (RM) : '
         + money(Math.round(cap2(workdone[key] || 0) * Math.round(r * 100000) / 1000) / 100);
  };

  /* THE FOUR CARDS THE SCREEN OPENS WITH, ON THE PAPER.

     The whole job's capacity and what it prices at, one card per job — the
     same band Work Maintenance's form already carries (drawCapRibbon), same
     figures as the screen's own glance, same rounding. It used to be a line
     stamped inside each column's header instead, which put the nursery total
     in among the column labels and cost a row of header height on every
     page; the band says it once, under the title, where somebody looking for
     the month's total looks. */
  const fitLine = (str, maxW, size, minSize) => {
    for (;;) { doc.setFontSize(size); if (doc.getTextWidth(str) <= maxW || size <= minSize) break; size -= 0.25; }
    return size;
  };
  const drawCapRibbon = (y) => {
    const W = COL.reduce((s, w) => s + w, 0), GAP = 3;
    const N = TRANSPLANT_JOBS.length;
    const cardW = (W - GAP * (N - 1)) / N, cardH = 14, padX = 3, maxW = cardW - padX * 2;
    TRANSPLANT_JOBS.forEach((j, i) => {
      const x = X[0] + i * (cardW + GAP);
      doc.setDrawColor(190, 195, 230); doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255); doc.rect(x, y, cardW, cardH, 'FD');
      const cap = workdone[j.key] || 0;
      doc.setFont('helvetica', 'bold'); doc.setTextColor(110, 110, 130);
      fitLine(j.label.toUpperCase(), maxW, 6.5, 4.5);
      doc.text(j.label.toUpperCase(), x + padX, y + 5);
      doc.setTextColor(67, 56, 202);
      fitLine(capFmt(cap), maxW, 9.5, 7);
      doc.text(capFmt(cap), x + padX, y + 10.2);
      doc.setFont('helvetica', 'normal'); doc.setTextColor(49, 46, 129);
      const wdTxt = workdoneTxt(j.key);
      fitLine(wdTxt, maxW, 6.5, 4);
      doc.text(wdTxt, x + padX, y + 13);
    });
    return y + cardH + 2;
  };

  /* THE BAND IS A HEADING, AND A HEADING IS SAID ONCE.

     It carries the month total for the whole nursery, not this page of it,
     so repeating it on page two states the same four figures a second time
     and invites somebody to add the two pages together. The column heads
     DO repeat, because those label the rows under them and a table with no
     heads on its second page cannot be read at all.

     It also pays for itself twice over: a sheet that spills gets the band
     height back on every page after the first, which is often the whole of
     what it was short by.

     WORK MAINTENANCE KEEPS ITS BAND ON EVERY PAGE. The two sheets are
     otherwise deliberately the same, and this is the one place the office
     asked them to differ. */
  const drawHead = (withRibbon) => {
    let y = pdfTitle(doc, ['SALARY CLAIM FORM — TRANSPLANTING', secTxt, `Month ${monthTxt}`],
                      { centerX: CENTER_X, lineLeft: MARGIN, lineRight: CONTENT_R });
    if (withRibbon) y = drawCapRibbon(y);
    const H1 = 8, H2 = 6, H3 = 6, HT = H1 + H2 + H3;
    pdfCell(doc, X[0], y, COL[0], HT, 'No.', { bold: true, size: 8, nowrap: true, fill: HF });
    pdfCell(doc, X[1], y, COL[1], HT, 'Worker', { bold: true, size: 8.5, fill: HF });
    TRANSPLANT_JOBS.forEach((j, i) => {
      const c = PAIR(i);
      pdfCell(doc, X[c], y, COL[c] + COL[c+1], H1, j.label, { bold: true, size: 7, fill: HF });
      pdfCell(doc, X[c], y + H1, COL[c] + COL[c+1], H2, rateTxtOf(j.key), { size: 6.5, nowrap: true, fill: HF });
      pdfCell(doc, X[c],   y + H1 + H2, COL[c],   H3, 'Capacity',   { bold: true, size: 6, nowrap: true, fill: HF });
      pdfCell(doc, X[c+1], y + H1 + H2, COL[c+1], H3, 'Total (RM)', { bold: true, size: 6, nowrap: true, fill: HF });
    });
    pdfCell(doc, X[I_TOTAL], y, COL[I_TOTAL], HT, 'Subtotal (RM)', { bold: true, size: 7.5, fill: HF });
    return y + HT;
  };

  let y = drawHead(true);
  const KEYS = TRANSPLANT_JOBS.map(j => j.key);
  const calTxtOf = (n) => calibrationText(
    capCalibrationOf('transplanting', secOf(n), n, KEYS, (k) => capWorked(n, k)),
    calibrationOf('transplanting', secOf(n), n, KEYS, (k) => rmOf(n, k)));
  const RH = names.some(n => calTxtOf(n)) ? 11 : 9;
  /* WHAT ACTUALLY HAS TO FIT UNDER THE LAST ROW, worked out rather than
     guessed at: the Grand Total row, the verified line, and the footer note
     (drawn 4mm below where it is given). The old reserve was a flat 40mm on
     a page 210 tall, so eight workers broke onto a second page with a third
     of the first one left blank under them — and the plot summary then went
     to a third. Same arithmetic as downloadMaintPDF's FOOT_RESERVE, for the
     same reason. */
  const FOOT_RESERVE = (RH + 1) + 6 + 4 + 3;
  names.forEach((n, i) => {
    if (y + RH > PAGE_H - FOOT_RESERVE) { doc.addPage(); y = drawHead(false); }
    const z = i % 2 ? [250, 250, 253] : null;
    pdfCell(doc, X[0], y, COL[0], RH, String(i + 1), { size: 8, nowrap: true, fill: z });
    pdfWorkerCell(doc, X[1], y, COL[1], RH, n, calTxtOf(n), { size: 8.5, fill: z });
    TRANSPLANT_JOBS.forEach((j, k) => {
      const c = PAIR(k), cap = capOf(n, j.key);
      pdfCell(doc, X[c],   y, COL[c],   RH, capFmt(cap), { size: 8, nowrap: true, fill: z });
      pdfCell(doc, X[c+1], y, COL[c+1], RH, (cap || adjOf('transplanting', secOf(n), n, j.key))
              ? money(payOf(n, j.key)) : '—', { size: 7.5, nowrap: true, fill: z });
    });
    pdfCell(doc, X[I_TOTAL], y, COL[I_TOTAL], RH, money(earned(n)),
            { bold: true, size: 8.5, nowrap: true, fill: z });
    y += RH;
  });

  pdfCell(doc, X[0], y, COL[0] + COL[1], RH + 1, 'Grand Total', { bold: true, size: 8.5, fill: TF });
  TRANSPLANT_JOBS.forEach((j, k) => {
    const c = PAIR(k);
    const cs = names.reduce((s, n) => s + capOf(n, j.key), 0);
    const rs = names.reduce((s, n) => s + payOf(n, j.key), 0);
    pdfCell(doc, X[c],   y, COL[c],   RH + 1, capFmt(cs), { bold: true, size: 8, nowrap: true, fill: TF });
    pdfCell(doc, X[c+1], y, COL[c+1], RH + 1, money(rs), { bold: true, size: 7.5, nowrap: true, fill: TF });
  });
  pdfCell(doc, X[I_TOTAL], y, COL[I_TOTAL], RH + 1,
          money(names.reduce((s, n) => s + earned(n), 0)),
          { bold: true, size: 9, nowrap: true, fill: TF });
  y += RH + 1;

  /* Anybody the field credited who is not on the register is named UNDER the
     total rather than left off it in silence — the form is what goes for
     payment, and "this much is missing, and why" has to travel with it. */
  const lost = [...new Set(lines.filter(l => !l.known).map(l => l.worker_name))].sort();
  if (lost.length) {
    const held = lost.reduce((s, n) => {
      const cap = k => cap2(lines.filter(l => l.worker_name === n && l.key === k)
                                 .reduce((a, l) => a + Number(l.qty || 0), 0));
      return s + TRANSPLANT_JOBS.reduce((a, j) => {
        const r = rateOf(j.key);
        return a + (r == null ? 0 : Math.round(cap(j.key) * Math.round(r * 100000) / 1000) / 100);
      }, 0);
    }, 0);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(150, 30, 30);
    doc.text(`NOT CLAIMED — not on the worker register: ${lost.join(', ')} (${money(held)})`,
             MARGIN, y + 6, { maxWidth: CONTENT_R - MARGIN });
    y += 8;
  }
  /* A claim with no names on it is not a quiet month — it is work recorded
     with nobody credited, and the form has to say which it is or it reads as
     a nursery that did nothing. */
  if (!names.length) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(150, 30, 30);
    doc.text('NOTHING TO CLAIM — the records for this nursery name nobody. '
           + 'The work is on the plot summary overleaf; add who did it in the FC Portal.',
             MARGIN, y + 6, { maxWidth: CONTENT_R - MARGIN });
    y += 10;
  }

  y = drawTransplantPlots(doc, y, plotRows, secTxt, monthTxt);
  y = drawCullIncentive(doc, y, cullRows, cullIncentivePay(cullRows, sec));
  y = drawCustomJobClaims(doc, y, 'transpl', l => !sec || inSection(sec, _tpSection(l.row.nursery) || l.section),
                          secTxt, MARGIN, CONTENT_R);

  /* The checkers of BOTH halves of this form. The transplanting rows and the
     Culling Monitoring plots are checked on two different screens and may be
     checked by two different people, so they are one list and the line names
     whoever is on it. Only what this form PRINTED is counted — the rows that
     reached the claim — so the signature cannot name somebody whose work is
     still being held back. */
  y = pdfCheckedNote(doc, y,
        lines.concat(cullRows.map(r => r.check || null)),
        CONTENT_R);
  y = pdfVerifiedNote(doc, y, 'transpl', sec, CONTENT_R);
  pdfFooterNote(doc, y, CENTER_X, CONTENT_R, 4);

  /* …and every nursery's drone maps on the end of it. Fetching them takes a
     moment — the button says so rather than appearing to have ignored the
     press, and is shut while it does so two presses cannot make two files. */
  const btn = document.querySelector('#sub-transpl .bar-actions .btn-primary');
  const was = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = 'Fetching the drone maps…'; }
  let missed = [];
  try {
    missed = await drawDroneMaps(doc, monthTxt, sec);
  } catch (e) {
    console.warn('[payroll] the drone maps could not be drawn:', e);
    missed = ['every map — ' + ((e && e.message) || e)];
  }
  if (btn) { btn.disabled = false; btn.innerHTML = was; }
  /* Said out loud: a claim form that quietly came out short of the evidence
     it was supposed to carry is worse than one that says which is missing. */
  if (missed.length) {
    alert(`The claim form is ready, but ${missed.length} drone map${
      missed.length === 1 ? '' : 's'} could not be put on it:\n\n  `
      + missed.join('\n  ')
      + '\n\nThey are still on the Transplanting sheet — open them from the '
      + 'Drone Map column and print them from there.');
  }

  pdfOut(doc, `Salary_Claim_Transplanting_${sec === NO_SECTION ? 'No_Section' : (sec || 'All')}_${monthTxt.replace(/\s+/g, '_')}.pdf`);
}

/* THE PLOT SUMMARY, ON THE CLAIM FORM.

   One line per plot and the nursery's total, printed under the claim — or on
   a page of its own where the claim has filled this one. Same figures and
   same rule as the table on screen: each plot counted ONCE, from its newest
   record, because its four jobs all carry the one figure.

   Returns the y it finished at, so the footer note goes under it. */
function drawTransplantPlots(doc, y, rows, secTxt, monthTxt) {
  if (!rows || !rows.length) return y;

  // No. · Plot · Transplanted — 247mm across, the same landscape width as
  // the claim above it (see downloadTransplantPDF). The same three columns
  // the screen shows, the old 14/106/40 scaled up the same way.
  const COL = [22, 163, 62];
  const X = []; COL.reduce((x, w, i) => { X[i] = x; return x + w; }, 25);
  const HF = [232, 236, 252], TF = [222, 228, 250];
  const RH = 8;
  /* What still has to fit under the last plot: the TOTAL row, the verified
     line and the footer note. The old floor was a flat 25mm margin plus
     30mm on top of it, which stopped this table 55mm above the foot of the
     page and sent it to a page of its own that it then used a third of. */
  const BOTTOM = 210 - ((RH + 1) + 6 + 4 + 3);

  const heading = () => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(0, 0, 0);
    doc.text(`TRANSPLANTING BY PLOT — ${secTxt} · ${monthTxt}`, 25, y + 6);
    y += 9;
    const H = 9;
    ['No.', 'Plot', 'Transplanted'].forEach((t, i) => {
      pdfCell(doc, X[i], y, COL[i], H, t, { bold: true, size: 7.5, nowrap: true, fill: HF });
    });
    y += H;
  };

  /* Started on this page where the heading, the column row and at least two
     plots fit under what is already there; on the next where they do not.
     Two, because a heading with one line under it and the rest overleaf is a
     table broken for the sake of nothing. */
  if (y + 9 + 9 + RH * 2 > BOTTOM) { doc.addPage(); y = 25; }
  else y += 4;
  heading();

  rows.forEach((r, i) => {
    if (y + RH > BOTTOM) { doc.addPage(); y = 25; heading(); }
    const z = i % 2 ? [250, 250, 253] : null;
    const cells = [
      String(i + 1),
      r.plot,
      (r.qty == null ? '—' : num(r.qty)) + (r.disagrees ? ' *' : '')
    ];
    cells.forEach((t, c) => pdfCell(doc, X[c], y, COL[c], RH, t,
      { size: 8.5, nowrap: true, bold: c > 0, fill: z }));
    y += RH;
  });

  const total = rows.reduce((s, r) => s + (r.qty || 0), 0);
  pdfCell(doc, X[0], y, COL[0] + COL[1], RH + 1,
          `TOTAL — ${secTxt} · ${monthTxt}`, { bold: true, size: 8.5, fill: TF });
  pdfCell(doc, X[2], y, COL[2], RH + 1, num(total), { bold: true, size: 9, nowrap: true, fill: TF });
  y += RH + 1;

  /* The same three things the screen says, printed — the form is what goes
     for payment, and a figure somebody has to trust must carry what is
     doubtful about it. */
  const say = (txt) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(150, 30, 30);
    doc.text(txt, 25, y + 5, { maxWidth: 247 });
    y += 4 + Math.ceil(doc.getTextWidth(txt) / 247) * 4;
  };
  const moved = rows.filter(r => r.disagrees);
  if (moved.length) {
    say('* ' + moved.map(r => `${r.plot} (${r.disagrees.map(n => num(n)).join(' and ')})`).join(', ')
      + ' — keyed against more than one figure. The newest is counted here; '
      + 'the jobs keyed on the old one are still paying it.');
  }
  const noQty = rows.filter(r => r.qty == null);
  if (noQty.length) {
    say(noQty.map(r => r.plot).join(', ') + ' — no quantity on the record, so '
      + 'nothing is added to the total.');
  }
  const noCrew = rows.filter(r => !r.crew);
  if (noCrew.length) {
    say(noCrew.map(r => r.plot).join(', ') + ' — names nobody, so on this summary '
      + 'but on no claim line above.');
  }
  doc.setTextColor(0, 0, 0);
  return y;
}

/* CULLING MONITORING, ON THE CLAIM FORM — ONE TABLE: the plot, who it
   paid, how much. Same figures, same rule (cullIncentivePlots /
   cullIncentivePay). Returns the y it finished at.

   IT USED TO BE TWO TABLES AND A SENTENCE OF A HEADING. The first listed
   every plot with its Saringan, its Transplanting, the days and who
   checked it; the second paid them, under "CULLING INCENTIVE — WHO IT
   PAYS", with a No. and a Rule column. The office read the printout and
   said what a claim form is for: *"我只要看到 CULLING INCENTIVE 其他废话都
   不用. 表格里面我只要看到人名 plot 和价钱"*.

   They are right, and it is the same argument the Worker Record's by-plot
   table already settled: a claim form is read by somebody adding up money
   and signing it. The dates, the days and the checker are how the office
   DECIDED, and that belongs on the screen where the deciding happens —
   Worker Activity → Culling Monitoring, which shows every one of them.

   THEN THEY ASKED FOR IT THE OTHER WAY ROUND — *"我要plot 在前面 merge起来
   中间人名 后面价钱"* — and that is not a reordering, it is the right
   KEY. The incentive is earned ONE PLOT AT A TIME: a plot that came in
   under the target pays RM 20 to each of the two, and RM 50 to that
   nursery's own Field Conductor. So the plot is the thing, the people are
   lines under it, and the plot is MERGED over its own lines rather than
   spelt once per person.

   Two things fall out of that, and both are improvements rather than
   costs:

   - **The money column now ADDS UP to the total.** Each figure is what
     that plot paid that person, so somebody running down it reaches the
     TOTAL INCENTIVE — where a column of per-person sums over a list of
     plots did not say what any one plot was worth.
   - **A person with no plot is not a row.** The table is a list of plots,
     and a Field Conductor whose nursery had nothing Checked has no line
     to be on. It read "none · RM 0.00" before, which is a row of nothing
     on a form about money. Their nought is still in the total, where it
     changes nothing.

   A name the register cannot place keeps its mark on every line it is
   on — that is money this claim does NOT pay, and dropping it would hide
   the one fault the table can carry. */
function drawCullIncentive(doc, y, rows, pay) {
  if (!rows || !rows.length) return y;
  const L = 25, RH = 8, H = 9, HF = [232, 236, 252], TF = [222, 228, 250];
  /* THE FLOOR RESERVES WHAT GOES UNDER THE TABLE, and it is a sum rather
     than a round number: the TOTAL row (RH + 1), the CHECKED line, the
     VERIFIED line, the footer note, and 3 of slack. There were TWO lines
     under it from the day the form learned to say who checked it as well as
     who verified it — a reserve left at one would put the footer at 213 on a
     page 210 tall, which the printer simply trims. */
  const BOTTOM = 210 - ((RH + 1) + 6 + 6 + 4 + 3);
  const COL = [50, 147, 50];
  const X = []; COL.reduce((x, w, i) => { X[i] = x; return x + w; }, L);

  const heading = () => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(0, 0, 0);
    doc.text('CULLING MONITORING', L, y + 6);
    y += 9;
    ['Plot', 'Person', 'Incentive (RM)'].forEach((t, i) => pdfCell(doc, X[i], y, COL[i], H, t,
      { bold: true, size: 7.5, nowrap: true, fill: HF }));
    y += H;
  };

  /* Who a plot paid, and what it paid them. Read off the same `pay` the
     screen and the Monthly Payroll read, so a plot cannot pay one figure
     here and another there. */
  const runs = rows.map((r) => ({
    plot: r.plot,
    who: pay.filter((p) => p.plots.some((q) => q.plot === r.plot))
      .map((p) => ({ name: p.known ? p.known.full_name : p.name + ' (NOT ON REGISTER)',
                     rm: p.rm })),
  })).filter((g) => g.who.length);
  if (!runs.length) return y;

  if (y + 9 + H + RH > BOTTOM) { doc.addPage(); y = 25; } else y += 4;
  heading();
  runs.forEach((g, i) => {
    /* THE BREAK GOES BEFORE A RUN, never inside one — the rule the Worker
       Record already follows for a plot, and here a break inside a run
       would cut the merged cell in half. A run too tall for any page
       splits at the page edge and NAMES THE PLOT AGAIN, which is the only
       honest place for it; three people to a plot, it never comes up. */
    let rest = g.who, whole = true;
    while (rest.length) {
      let room = Math.floor((BOTTOM - y) / RH);
      if (room < rest.length && whole) { doc.addPage(); y = 25; heading(); room = Math.floor((BOTTOM - y) / RH); }
      if (room < 1) { doc.addPage(); y = 25; heading(); room = Math.floor((BOTTOM - y) / RH); }
      const take = rest.slice(0, Math.min(room, rest.length));
      /* Striped by PLOT and not by row, because that is what the merged
         cell is saying: one block is one plot. */
      const z = i % 2 ? [250, 250, 253] : null;
      pdfCell(doc, X[0], y, COL[0], RH * take.length, g.plot,
              { bold: true, size: 8.5, nowrap: true, fill: z });
      take.forEach((w, k) => {
        pdfCell(doc, X[1], y + RH * k, COL[1], RH, w.name, { size: 8.5, nowrap: true, fill: z });
        pdfCell(doc, X[2], y + RH * k, COL[2], RH, money(w.rm), { size: 8.5, nowrap: true, fill: z });
      });
      y += RH * take.length;
      rest = rest.slice(take.length);
      whole = false;
    }
  });

  const grand = pay.filter(p => p.known).reduce((s, p) => s + p.amount, 0);
  pdfCell(doc, X[0], y, COL[0] + COL[1], RH + 1, 'TOTAL INCENTIVE',
          { bold: true, size: 8.5, fill: TF });
  pdfCell(doc, X[2], y, COL[2], RH + 1, money(grand), { bold: true, size: 9, nowrap: true, fill: TF });
  y += RH + 1;
  doc.setTextColor(0, 0, 0);
  return y;
}

function downloadMonthlyPDF() {
  return pdfGuard('Payroll Summary', _downloadMonthlyPDF);
}
/* The summary on paper, the screen's own shape: the nurseries against every
   column, then one table per nursery with only the columns it has money in.
   Landscape, because a month can carry eight columns of pay. */
function _downloadMonthlyPDF() {
  if (!mayDo('monthly', 'export',
      'You do not have permission to download the payroll summary.')) return;
  const list = monthlyView().map(summaryRowOf);
  if (!list.some(r => r.all > 0)) { alert('Nothing earned this month yet.'); return; }
  const sec = $('monthly-section').value;
  const doc = pdfDoc('landscape');
  const W = 297, H = 210, L = 15, R = W - 15, FLOOR = H - 18;
  const HF = [232, 236, 252], TF = [222, 228, 250], GF = [240, 244, 252];
  const all = summaryColumns(list);
  const sumOf = (rs, k) => rs.reduce((s, r) => s + ((r.cols || {})[k] || 0), 0);
  const groups = summaryGroups(list);
  const title = () => pdfTitle(doc, ['PAYROLL SUMMARY', sec ? summarySectionName(sec) : 'All Sections',
    `Month ${monthLabelFull(monthValue())}`], { centerX: W / 2, lineLeft: L, lineRight: R });
  let y = title();
  const RH = 7.5, HH = 12;
  /* A table: first columns fixed, the money columns share what is left. */
  const table = (heads, fixedW, rows, foot, label) => {
    const n = heads.length - fixedW.length;
    const mw = (R - L - fixedW.reduce((a, b) => a + b, 0)) / Math.max(1, n);
    const C = fixedW.concat(Array(n).fill(mw));
    const X = []; C.reduce((x, w, k) => { X[k] = x; return x + w; }, L);
    /* The title sits OUTSIDE the table, as on the screen: the section
       name, with its workers and money to the right. */
    const head = () => {
      if (label) {
        doc.setTextColor(0, 0, 0); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
        doc.text(label[0], L, y + 4.5);
        if (label[1]) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90, 90, 90);
          doc.text(label[1], R, y + 4.5, { align: 'right' }); doc.setTextColor(0, 0, 0); }
        y += 7.5;
      }
      heads.forEach((t, k) => { const h = Array.isArray(t) ? t : null;
        pdfCell(doc, X[k], y, C[k], HH, h ? h : t, { bold: true, size: 7.5, fill: HF, sub: !!(h && h.desc) }); });
      y += HH;
    };
    if (y + (label ? 7.5 : 0) + HH + RH * 2 > FLOOR) { doc.addPage(); y = 20; }
    head();
    rows.forEach((cells, r) => {
      if (y + RH > FLOOR) { doc.addPage(); y = 20; head(); }
      cells.forEach((t, k) => pdfCell(doc, X[k], y, C[k], RH, t,
        { size: 7.5, nowrap: k !== 1, bold: k === cells.length - 1, fill: r % 2 ? [250, 250, 253] : null }));
      y += RH;
    });
    if (y + RH + 1 > FLOOR) { doc.addPage(); y = 20; head(); }
    foot.forEach((t, k) => pdfCell(doc, X[k], y, C[k], RH + 1, t, { bold: true, size: 7.5, nowrap: k !== 1, fill: TF }));
    y += RH + 1 + 6;
  };
  const fig = v => v ? money(v) : '—';
  const hd = c => { const h = summaryHeadLines(c); const a = h.lines.slice(); a.desc = h.desc; return a; };
  const meta = rs => `${rs.length} worker${rs.length === 1 ? '' : 's'} · ${money(rs.reduce((s, r) => s + r.all, 0))}`;
  const used = all.filter(c => sumOf(list, c.k));
  table(['Section', 'Workers'].concat(used.map(hd), [['Total', '(RM)']]), [48, 18],
    groups.map(g => [summarySectionName(g.section), String(g.rows.length)]
      .concat(used.map(c => fig(sumOf(g.rows, c.k))), [money(g.rows.reduce((s, r) => s + r.all, 0))])),
    [`GRAND TOTAL — ${monthLabelFull(monthValue())}`, ''].concat(used.map(c => money(sumOf(list, c.k))), [money(list.reduce((s, r) => s + r.all, 0))]),
    ['MJM Nursery', meta(list)]);
  groups.forEach(g => {
    const cols = all.filter(c => sumOf(g.rows, c.k));
    table(['No.', 'Worker'].concat(cols.map(hd), [['Total', '(RM)']]), [10, 56],
      g.rows.map((r, i) => [String(i + 1), r.name].concat(cols.map(c => fig((r.cols || {})[c.k])), [money(r.all)])),
      ['', `Subtotal — ${summarySectionName(g.section)}`].concat(cols.map(c => money(sumOf(g.rows, c.k))), [money(g.rows.reduce((s, r) => s + r.all, 0))]),
      [summarySectionName(g.section), meta(g.rows)]);
  });
  pdfFooterNote(doc, y, null, R);
  pdfOut(doc, `Payroll_Summary_${sec || 'All'}_${monthLabel(monthValue()).replace(/\s+/g, '_')}.pdf`);
}

/* ════════════ LOAD ════════════ */
let _maintGeneralCol = true;
let _pinCol = true;
async function loadWorkers() {
  const { data, error } = await _supabase.from('mjmnpayroll_workers').select('*').order('full_name');
  if (error) { flagSetup(error.message); return; }
  workers = data || [];
  // On an empty table there is no row to read the column names off, so ask.
  const probe = await _supabase.from('mjmnpayroll_workers').select('maint_general').limit(1);
  _maintGeneralCol = !probe.error;
  const w = $('worker-setup');
  if (w) w.classList.toggle('hidden', _maintGeneralCol);
  // Same question for the PIN column, added later again.
  const pinProbe = await _supabase.from('mjmnpayroll_workers').select('pin').limit(1);
  _pinCol = !pinProbe.error;
  const pw = $('pin-setup');
  if (pw) pw.classList.toggle('hidden', _pinCol);
}
async function loadRates() {
  const { data, error } = await _supabase.from('mjmnpayroll_piece_rates')
    .select('*').order('sort_order').order('job_desc');
  if (error) { flagSetup(error.message); return; }
  rates = data || [];
  await loadMaintCustomJobs();
  /* The Culling Monitoring rate is read here too, so the Piece Rate list can
     show it beside the other jobs. A failed read leaves the block saying so. */
  if (window.MJMCullIncentive) await MJMCullIncentive.loadRule(_supabase, monthValue()).catch(() => {});

  /* MN / PN / Machinery live in group_code, added after the module shipped.
     Ask the database rather than guessing: on an empty table there is no row
     to read the column names off, and a save that names a column the table
     does not have fails outright. */
  const probe = await _supabase.from('mjmnpayroll_piece_rates').select('group_code').limit(1);
  _rateGroupCol = !probe.error;
  $('rate-setup').classList.toggle('hidden', _rateGroupCol);
}
function fetchEntries(ym) {
  return _supabase.from('mjmnpayroll_work_entries')
    .select('*').eq('month', ym).order('work_date')
    .then(r => r, e => ({ error: e || { message: 'unreachable' } }));
}
async function loadEntries() {
  const { data, error } = await fetchEntries(monthValue());
  if (error) { flagSetup(error.message); return; }
  entries = data || [];
}
function flagSetup(msg) {
  _tablesOk = false;
  $('setup').classList.remove('hidden');
  $('setup-err').textContent = msg || '';
}

/* Work Maintenance lives in the Nursery Operation module; read it as-is. */
async function loadMaint() {
  const [recRes, tickRes, rateRes, wkRes, doRes, fieldRes, crewRes] = await Promise.all([
    _supabase.from('nops_maint_records').select('records').eq('id', 1).maybeSingle().then(r => r, () => ({ data: null })),
    _supabase.from('nops_maint_payroll').select('nursery, month, work_type, data').then(r => r, () => ({ data: [] })),
    _supabase.from('nops_maint_piece_rates').select('nursery, work_type, rate').then(r => r, () => ({ data: [] })),
    _supabase.from('nops_maint_workers').select('nursery, name').then(r => r, () => ({ data: [] })),
    /* Loading Seedlings' own source — see MAINT_TYPES' loading_seedlings
       entry and maintTotals below. Cancelled DOs never counted as a
       delivery anywhere else in the system and do not start here. Paged
       through fetchAll: Supabase caps one request at 1000 rows and the DO
       table has grown past half of that — an unpaged read would one day
       quietly drop whole months off this claim. */
    PlotMovement.fetchAll(() => _supabase.from('shared_do_records')
      .select('id, do_number, delivery_date, total_qty, remark, status, plot_1, plot_2, plot_3, plot_4, plot_5, qty_1, qty_2, qty_3, qty_4, qty_5, worked_by_by_nursery, al_number')
      .not('status', 'in', '("Cancelled")')
      .order('id', { ascending: true })).then(r => r, () => ({ data: [] })),
    /* What the field actually recorded. Verified only — a record nobody has
       checked is not payable — and read here so the claim can pair the work
       to a schedule row ITSELF. It used to price only the ticks the Work
       Maintenance Worker Record had saved, which meant field work paid
       nothing until somebody opened that screen for the month, and nothing at
       all when the saving failed. Soft: a database without the table leaves
       the saved ticks as the only source, exactly as before. */
    PlotMovement.fetchAll(() => _supabase.from('nops_maint_field_records')
      .select('id, work_date, plot_name, work_type, jenis, chemical, qty, batch_name, week_no, schedule_month, worked_by, reported_by')
      .not('verified_at', 'is', null)
      .order('id', { ascending: true })).then(r => r, () => ({ data: [] })),
    /* Each job's worker list (Settings → Worker List for Each Job). Soft:
       a database that cannot answer leaves every job on its old list. */
    _supabase.from('nops_maint_config').select('key, txt_value').like('key', 'job_crew:%')
      .then(r => r, () => ({ data: [] }))
  ]);
  try { maint.crews = window.MJMJobCrew ? MJMJobCrew.readConfig((crewRes && !crewRes.error && crewRes.data) || []) : {}; }
  catch (e) { maint.crews = {}; }

  // The maintenance module's own old list — only the fallback now.
  maint.localWorkers = {};
  ((wkRes && wkRes.data) || []).forEach(r => {
    (maint.localWorkers[r.nursery] ||= []).push(r.name);
  });
  maint.rates = {};
  ((rateRes && rateRes.data) || []).forEach(r => {
    const targets = r.nursery ? [r.nursery] : ['PN','BNN','UNN1','UNN2'];
    targets.forEach(n => { (maint.rates[n] ||= {})[r.work_type] = r.rate; });
  });
  // Loading Seedlings' own rows, kept as-is here — split by nursery and
  // matched to the open month inside maintTotals, same as every other
  // nursery/month question on this claim is answered there rather than
  // ahead of time.
  maint.doRecords = (doRes && doRes.data) || [];
  /* THE TICKS ARE KEYED BY NAME, AND A NAME ON THE REGISTER CAN BE CORRECTED.

     The register ROW is the person: editing it keeps its id whatever is done
     to the name or the PIN. So a tick saved under an older spelling has to
     resolve to whoever that row is today, or the claim stops paying work that
     was done -- "Fauzan" became "Muhamad Fauzan" and every month before the
     correction read as a worker who does not exist.

     SHARED RULE. The Work Maintenance Worker Record resolves the same ticks
     through the same file, because the two of them disagreeing is one plot
     divided among different numbers of people on the sheet and on the claim.
     See shared/shared_maint_workers.js. */
  maint.ticks = {};
  ((tickRes && tickRes.data) || []).forEach(r => {
    maint.ticks[`${r.nursery}_${r.month}_${r.work_type}`] = r.data || {};
  });
  /* The names are resolved in resolveMaintWorkers, NOT here: loadWorkers and
     loadMaint are in one Promise.all, so the register is very likely still
     empty at this point and an index built now would resolve nothing. */

  /* A record names its plot and nothing else, so the plot is what puts it
     back under a nursery. The list comes from shared/shared_maint_plots.js —
     the same one the Work Maintenance schedule draws its rows from — plus
     whatever has been added by hand with "Add Row" on a schedule.

     This page used to keep its own copy of that list, and it had drifted: it
     had UNN 2 as V1-V40 where the schedule has always drawn N1-N20, so every
     UNN 2 work record matched no nursery, its capacity was dropped, and the
     claim showed a page of dashes indistinguishable from a quiet month. Hand-
     added plots were unknown to it entirely, so work on one paid nothing. */
  /* loadAll, not loadCustom: a transfer plot ("-R") is in no hardcoded list
     and nobody adds it by hand -- it is made by a 3rd-culling transfer and
     Seedling Stock is where it says which nursery it is in. Without it every
     maintenance record on one resolved to no nursery and paid nobody. */
  const extraPlots = await MJMMaintPlots.loadAll(_supabase);
  maint.plotIndex = MJMMaintPlots.index(extraPlots);

  const recs = (recRes && recRes.data && Array.isArray(recRes.data.records)) ? recRes.data.records : [];
  maint.records = recs.map(r => ({ ...r, __nursery: MJMMaintPlots.nurseryOfPlot(r.plot, maint.plotIndex) }));
  /* Records whose plot is on no schedule. Counted rather than dropped in
     silence: this is the shape the UNN 2 bug came in, and a claim that is
     short should say so on the sheet instead of looking like a quiet month. */
  maint.orphanPlots = [...new Set(recs.filter(r => !MJMMaintPlots.nurseryOfPlot(r.plot, maint.plotIndex))
                                      .map(r => String(r.plot || '').trim())
                                      .filter(Boolean))].sort();
  maint.field = ((fieldRes && fieldRes.data) || []);
}

/* WHO THE FIELD CREDITED, record by record, worked out here rather than read
   off the Worker Record's saved ticks.

   The pairing is shared/shared_maint_field.js's — the same one the Worker
   Record uses, so the two screens cannot land a morning's work on different
   rows. A name is resolved against the workers this claim holds by letters and
   digits, the way names are compared everywhere else here, and anything that
   resolves to nobody is collected so the sheet can say whose share went
   missing rather than quietly paying less. */
function maintFieldCredits(nursery, monthLbl, wk) {
  // Every shape this can return has all three keys — a caller reading
  // noTaker on the empty one took the whole claim down.
  const out = { credits: {}, unmatched: [], noTaker: {} };
  if (!maint.field || !maint.field.length || !window.MJMMaintField) return out;
  const idx  = MJMMaintField.index(maint.field, monthLbl);
  const mine = maint.records.filter(r => r.__nursery === nursery);
  /* A name the register row USED to have (previous_names) resolves to the
     row's name now, the same way the Worker Record matches it. */
  const direct = MJMMaintField.nameResolver(wk);
  let reg = null;
  try { if (window.MJMMaintWorkers && workers && workers.length) reg = MJMMaintWorkers.index(workers); } catch (_) {}
  const resolve = (n) => direct(n) || (reg ? direct(MJMMaintWorkers.canonical(reg, n)) : null);
  /* A keyer who is not a worker (a Field Conductor) is not credited for a
     record that names no crew -- the Work Maintenance page asks the same. */
  const key = (x) => String(x == null ? '' : x).replace(/[^a-z0-9]/gi, '').toUpperCase();
  const notAWorker = (n) => {
    /* Same rule as _notAWorker in plot_maintenance_script.js: a keyer on no
       register row (under any former name either) is a staff login, and an
       unread register answers no. */
    const rows = workers || [];
    if (!rows.length) return false;
    const hit = rows.find(w => key(w.full_name || w.name) === key(n)
      || (Array.isArray(w.previous_names) && w.previous_names.some(p => key(p) === key(n))));
    if (!hit) return true;
    try { return !isGeneralWorker(Object.assign({}, hit, { active: true }), false); } catch (_) { return false; }
  };
  return MJMMaintField.creditsByRecord(mine, idx, resolve, monthLbl, notAWorker);
}

/* ════════════ BOOT ════════════ */
$('global-month').addEventListener('change', async () => {
  try { localStorage.setItem('npayroll_month', monthValue()); } catch (_) {}
  await Promise.all([loadEntries(), loadTransplantField(), loadEarnAdj(), loadCullChecks()]);
  refreshPayrollTab();
  if ($('tab-locks')) { try { renderLockCalendar(); } catch (_) {} }
});

/* Click the backdrop to close. Guarded rather than assumed: worker-modal used
   to be on this list and left with the Worker System, and a missing element
   here would have thrown before the page finished setting itself up — taking
   the whole payroll screen down over a dialog nobody had opened. */
['rate-modal','entry-modal','adjust-modal','cull-add-modal','map-modal'].forEach(id => {
  const el = $(id);
  if (el) el.addEventListener('click', e => { if (e.target === e.currentTarget) closeModal(id); });
});

/* Esc closes the MAP and nothing else. It is the one dialog here that holds
   no keying: shutting it costs a press to reopen, where Esc over a half
   filled form would be the work gone — which is why the other four are not
   on this listener and must not be added to it without a guard of their
   own. */
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const box = $('map-modal');
  if (box && box.classList.contains('open')) closeModal('map-modal');
});

(async () => {
  try {
    await MJMAccess.load(_supabase);
    if (!MJMAccess.user()) { window.location.href = '../index.html'; return; }
    if (!MJMAccess.canAccess('npayroll')) {
      alert('You do not have access to Nursery Payroll.');
      window.location.href = '../index.html';
      return;
    }
    const u = MJMAccess.user();
    userEmail = u.email || '';
    isAdmin   = MJMAccess.isAdminOf('npayroll');
    // Module Assess Control moved out from under this topbar's own icons
    // the day Nursery Payroll became a module inside Nursery
    // Reporting System -- it is reached from that system's own landing
    // page now (reporting/reporting_admin.html), not from a door here.

    let savedMonth = null;
    try { savedMonth = localStorage.getItem('npayroll_month'); } catch (_) {}
    $('global-month').value = savedMonth || todayMonth();

    /* transpl-section is NOT filled here — renderClaimPills owns it, and the
       circles offer nurseries rather than every section this module files
       under. */
    fillSectionSelect($('seedling-section'), true, '');
    fillSectionSelect($('monthly-section'),  true, '');

    /* The register first: the dropdown, the headings and which sheets exist
       all read it, so everything after this should see the real list. */
    await loadNurseryRegister();
    await Promise.all([loadWorkers(), loadRates(), loadEntries(), loadMaint(),
                       loadTransplantField(), loadEarnAdj(), loadTransplantMaps(),
                       loadCullPalms(), loadCullChecks()]);
    resolveMaintWorkers();

    /* The batch-report ledger is a much larger read than anything above, and
       only the maintenance capacity needs it — so let the page open first and
       repaint once it lands. */
    PlotMovement.load(_supabase).then(() => {
      if (!PlotMovement.ready()) return;
      _trendCache.clear();   // months priced before the ledger had no capacity
      try { refreshPayrollTab(); } catch (_) {}
    });

    /* Whether a month is closed has to be known before the first paint —
       a sheet that draws as open and then turns out to be shut has already
       invited somebody to start keying. */
    await MJMPayrollLock.load(_supabase);
    initLockControls();
    /* Names for every "verified by" on the page. Not awaited: a sheet that
       has to wait on a lookup table before it will draw is a sheet that does
       not draw when the table is missing. The strips repaint when it lands. */
    try {
      if (typeof MJMPeople !== 'undefined') {
        MJMPeople.load(_supabase).then(() => {
          try { refreshPayrollTab(); } catch (_) {}
          try { const a = $('side-account'); if (a && userEmail) a.textContent = whoName(userEmail); } catch (_) {}
        });
      }
    } catch (_) {}

    applyPageAccess();

    let tab = 'dash', sub = 'maint';
    try { tab = localStorage.getItem('npayroll_tab') || tab; sub = localStorage.getItem('npayroll_sub') || sub; } catch (_) {}
    // A remembered 'rates' tab is from before Piece Rate moved into
    // Settings (see switchTab) — same remap, so the open-check below asks
    // about the tab that now actually exists.
    if (tab === 'rates') tab = 'locks';
    // A remembered tab this user may no longer open would leave them on a
    // blank screen, so fall back to the first one they can.
    if (!may(sub)) sub = firstOpen(PAYROLL_SUBS) || sub;
    const anySheet = !!firstOpen(PAYROLL_SUBS);
    const tabOpen = { dash: anySheet, payroll: anySheet, approval: anySheet,
                      report: REPORTS.some(r => may(r.page, 'export')),
                      workers: may('workers'), locks: may('rates') || may('locks') };
    if (!tabOpen[tab]) tab = ['dash','payroll','report','locks'].find(t => tabOpen[t]) || tab;
    if ($('sub-' + sub)) switchSub(sub);
    if ($('tab-' + tab)) switchTab(tab);

    renderRates();
    $('loading').classList.add('hidden');
    $('main').classList.remove('hidden');
  } catch (e) {
    if (e && e.message === 'NO_OPS_ACCESS') return;
    console.warn(e);
    window.location.href = '../index.html';
  }
})();

/* ════════════ JOBS THE OFFICE ADDED, ON THE CLAIM ════════════
   A job added on Work Maintenance → Settings → Where Each Job Is Done is
   recorded on Worker Activity (nops_custom_job_rows) and reaches the claim
   once a row is CHECKED there — "就等于我check了进payroll". It is priced off
   the Piece Rate row whose Used For is the job; with none yet it is still
   listed, its money left blank and the line saying the price is waiting on
   Settings → Piece Rate, where the job sits under Pending
   ("payroll没有他的piece rate 后面setting detect到").

   Which sheet it lands on follows where it was put: under a Work
   Maintenance job → Work Maintenance; under Seed Planting → Seed Planting;
   under Loading Seedlings → Loading Seedlings; under Transplanting, under
   Culling Monitoring, or a side bar entry of its own → Transplanting. The
   Monthly Payroll files its money in that sheet's column. */
let customJobRows = [];
let customJobRowsErr = '';
const CJ_MAINT_HOSTS = ['pd', 'manuring', 'weeding', 'interrow'];
function customJobSheet(job) {
  const h = job && job.sidebar === false ? job.under : null;
  if (CJ_MAINT_HOSTS.includes(h)) return 'maint';
  if (h === 'seed_planting') return 'seedplant';
  if (h === 'loading_seedlings') return 'seedling';
  return 'transpl';
}
async function loadCustomJobRowsForPayroll() {
  customJobRows = []; customJobRowsErr = '';
  if (!_supabase) return;
  const { data, error } = await _supabase.from('nops_custom_job_rows').select('*')
    .eq('month', maintMonthLabel(monthValue())).then(r => r, e => ({ error: e }));
  if (error) {
    customJobRowsErr = /does not exist|schema cache|relation/i.test(error.message || '') ? '' : (error.message || '');
    return;
  }
  customJobRows = data || [];
}
function customJobRate(job) {
  const r = rates.find(x => x.category === job.key && x.active !== false);
  return r ? { rate: Number(r.rate) || 0, unit: r.unit || '' } : null;
}
/* Every worker line of every CHECKED row, priced where a rate exists. */
function customJobLines(sheet) {
  const out = [];
  (maintCustomJobs || []).forEach(job => {
    if (sheet && customJobSheet(job) !== sheet) return;
    const rate = customJobRate(job);
    customJobRows.filter(r => r.job_key === job.key && r.checked_at).forEach(r => {
      const cells = r.workers || {};
      const names = Object.keys(cells).filter(w => cells[w]);
      const qty = Number(r.qty) || 0;
      names.forEach(w => {
        const share = job.split === 'each' ? Number(cells[w]) || 0 : (names.length ? qty / names.length : 0);
        const known = workerByName(w);
        const amount = rate ? Math.round(cap2(share) * Math.round(rate.rate * 100000) / 1000) / 100 : null;
        out.push({ job, row: r, worker: w, known, share, amount, rate,
                   section: (known && known.section) || r.nursery || '' });
      });
    });
  });
  return out;
}
/* One worker a line, added up over the checked rows: the screen table and
   the claim form both read this, so the paper cannot disagree with it. */
function customJobTotals(ls) {
  const per = new Map();
  ls.forEach(l => {
    const k = l.known ? l.known.full_name : l.worker;
    const e = per.get(k) || { name: k, known: !!l.known, section: l.section, qty: 0, amount: 0 };
    e.qty += l.share; e.amount += l.amount || 0;
    per.set(k, e);
  });
  const rows = [...per.values()].sort((a, b) => a.name.localeCompare(b.name));
  return { rows, totQ: rows.reduce((a, r) => a + r.qty, 0), totA: rows.reduce((a, r) => a + r.amount, 0) };
}
/* THE SAME TABLES ON THE CLAIM FORM. They were drawn on the screen only, so
   a Seedling incentive Checked and paid on the screen was missing from the
   paper that gets signed. Only a job with a Checked row is printed: a blank
   table on a signed form is a page of nothing. */
function drawCustomJobClaims(doc, y, sheet, keep, scopeTxt, L, R) {
  const lines = customJobLines(sheet).filter(l => !keep || keep(l));
  const jobs = (maintCustomJobs || []).filter(j => customJobSheet(j) === sheet);
  if (!jobs.length || !lines.length) return y;
  const PH = doc.internal.pageSize.getHeight();
  const RH = 8, H = 9, HF = [232, 236, 252], TF = [222, 228, 250];
  const BOTTOM = PH - ((RH + 1) + 6 + 6 + 4 + 3);
  const Wt = R - L, COL = [14, Wt - 14 - 36 - 26 - 36, 36, 26, 36];
  const X = []; COL.reduce((x, w, i) => { X[i] = x; return x + w; }, L);
  const monthTxt = monthLabelFull(monthValue());
  jobs.forEach(job => {
    const ls = lines.filter(l => l.job.key === job.key);
    if (!ls.length) return;
    const rate = customJobRate(job);
    const { rows, totQ, totA } = customJobTotals(ls);
    const title = `${String(job.label || '').toUpperCase()} — ${scopeTxt || 'All Sections'} · ${monthTxt}`;
    const heading = () => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(0, 0, 0);
      doc.text(title, L, y + 6);
      y += 9;
      ['No.', 'Worker', 'Qty', 'Rate (RM)', 'Amount (RM)'].forEach((t, i) => pdfCell(doc, X[i], y, COL[i], H, t,
        { bold: true, size: 7.5, nowrap: true, fill: HF }));
      y += H;
    };
    if (y + 4 + 9 + H + RH * Math.min(rows.length, 3) > BOTTOM) { doc.addPage(); y = 25; } else y += 4;
    heading();
    rows.forEach((r, i) => {
      if (y + RH > BOTTOM) { doc.addPage(); y = 25; heading(); }
      const z = i % 2 ? [250, 250, 253] : null;
      pdfCell(doc, X[0], y, COL[0], RH, String(i + 1), { size: 8.5, nowrap: true, fill: z });
      pdfCell(doc, X[1], y, COL[1], RH, r.known ? r.name : r.name + ' (NOT ON REGISTER)', { size: 8.5, nowrap: true, fill: z });
      pdfCell(doc, X[2], y, COL[2], RH, capFmt(r.qty), { size: 8.5, nowrap: true, fill: z });
      pdfCell(doc, X[3], y, COL[3], RH, rate ? String(rate.rate) : '—', { size: 8.5, nowrap: true, fill: z });
      pdfCell(doc, X[4], y, COL[4], RH, rate ? money(r.amount) : '—', { size: 8.5, nowrap: true, fill: z });
      y += RH;
    });
    if (y + RH + 1 > BOTTOM) { doc.addPage(); y = 25; heading(); }
    pdfCell(doc, X[0], y, COL[0] + COL[1], RH + 1, 'TOTAL', { bold: true, size: 8.5, fill: TF });
    pdfCell(doc, X[2], y, COL[2], RH + 1, capFmt(totQ), { bold: true, size: 8.5, nowrap: true, fill: TF });
    pdfCell(doc, X[3], y, COL[3], RH + 1, '', { fill: TF });
    pdfCell(doc, X[4], y, COL[4], RH + 1, rate ? money(totA) : '—', { bold: true, size: 9, nowrap: true, fill: TF });
    y += RH + 1;
    if (!rate) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(180, 83, 9);
      doc.text(`No piece rate yet for ${job.label}: listed and not paid.`, L, y + 5);
      y += 6;
    }
    doc.setTextColor(0, 0, 0);
  });
  return y;
}
/* The section under a sheet: one table per job with a checked row. */
function renderCustomJobClaims(sheet, keep, scopeTxt) {
  const pane = document.getElementById('sub-' + sheet);
  if (!pane) return;
  let box = pane.querySelector('.cj-claims');
  if (!box) {
    box = document.createElement('div'); box.className = 'cj-claims';
    /* On Transplanting it is a section of its own UNDER Culling Monitoring,
       which is where the office asked for it. Elsewhere it closes the sheet. */
    const after = sheet === 'transpl' ? document.getElementById('cull-inc-wrap') : null;
    if (after && after.parentNode) after.parentNode.insertBefore(box, after.nextSibling);
    else pane.appendChild(box);
  }
  const lines = customJobLines(sheet).filter(l => !keep || keep(l));
  /* Every job filed under this sheet draws its section, Checked rows or not:
     a section that only appears once something is paid reads as a job that
     never reached the payroll. */
  const jobs = (maintCustomJobs || []).filter(j => customJobSheet(j) === sheet);
  const monthTxt = monthLabelFull(monthValue());
  box.innerHTML = (customJobRowsErr ? `<p class="foot-note">Jobs added on Work Maintenance could not be read: ${esc(customJobRowsErr)}</p>` : '')
    + jobs.map(job => {
      const ls = lines.filter(l => l.job.key === job.key);
      const rate = customJobRate(job);
      const { rows, totQ, totA } = customJobTotals(ls);
      const view = job.sidebar === false ? job.under : job.key;
      /* THE NAME OF THE JOB AND NOTHING ELSE, worded exactly as the Culling
         Monitoring heading above it -- one office reads both, and the same
         sentence spelled two ways is two sentences. "— Checked —" went
         because `customJobLines` keeps only a row carrying `checked_at`, so
         the word said what the table already is; the nursery and the month
         went because the sheet's own bar says them at the top of the page.
         The empty card below KEEPS both: there are no rows to read it off
         there, so the month is the answer rather than a repetition.
         `scopeTxt` is unused here now and stays in the signature so this
         and its PDF twin `drawCustomJobClaims`, which still needs it for the
         paper title, go on taking the same arguments. */
      const head = `<div class="cj-claim-bar">
          <div class="sec-label cj-claim-head">${esc(job.label)}</div>
          <a class="btn btn-sm" href="../nursery_ops/nursery_ops_maintenance.html?view=${encodeURIComponent(view || '')}">Check on Worker Activity &rarr;</a>
        </div>`;
      const table = rows.length ? `<div class="card"><div class="tbl-wrap"><table>
        <thead><tr><th>No.</th><th>Worker</th><th>Qty</th><th>Rate (RM)</th><th>Amount (RM)</th></tr></thead>
        <tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}${r.known ? '' : ' <span class="cj-unknown">(not on register)</span>'}</td>
          <td>${capFmt(r.qty)}</td><td>${rate ? esc(String(rate.rate)) : '—'}</td><td>${rate ? moneyFig(r.amount) : '—'}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="2">TOTAL</td><td>${capFmt(totQ)}</td><td></td><td>${rate ? moneyFig(totA) : '—'}</td></tr></tfoot>
      </table></div></div>`
        : `<div class="card cj-claim-empty">Nothing of ${esc(job.label)} has been Checked for ${esc(monthTxt)} yet.</div>`;
      return `<div class="cj-claim" data-cj="${esc(job.key)}">${head}${table}${rate ? '' : `<p class="foot-note cj-norate">No piece rate yet for ${esc(job.label)} — set it on Settings → Piece Rate, where it is waiting under Pending. Until then this work is listed and not paid.</p>`}</div>`;
    }).join('');
}

/* ════════════ LOADING SEEDLINGS — INCENTIVE ════════════
   The office: "make another part below for Loading Seedlings - Incentive,
   pull the data of DO number and include the unit price per seedling", and
   the pay is a PERCENTAGE: "based on percentage, I need to key in their
   percentage in Settings, every person different. Based on tenure (years):
   0-2 FC 0.15% Assistant FC 0.08%; 3-5 FC 0.25%, Assistant FC 0.13%;
   >5 FC 0.35%, Assistant FC 0.18%".

   So: every DO of the month the three main nurseries loaded, its quantity
   (doLoaderQty, the figure the claim above pays), the AL's own price per
   seedling, and the value. Each person in charge is the Team Board groups
   dragged onto Loading Seedlings Incentive (Work Maintenance, Settings,
   Worker List for Each Job) and is paid the month's value times their own
   percentage. The percentage is keyed per person on Settings, Rates,
   Incentive; where none is keyed it is the tenure table's, off the years
   keyed beside the name and the role. DATED: a save is filed from the month
   on screen, so a month already paid keeps the rule it had.

   It is shown here and is NOT added to the Grand Total above or to the
   Monthly Payroll. Nothing to run in the database: one nops_maint_config
   row, loading_incentive_rule. */
const LI_RULE_KEY = 'loading_incentive_rule';
const LI_NURS = ['BNN', 'UNN1', 'UNN2'];
const LI_TIERS = [ { k: 't02', label: '0 – 2 years', lo: 0, hi: 2 },
                   { k: 't35', label: '3 – 5 years', lo: 3, hi: 5 },
                   { k: 't5',  label: 'More than 5 years', lo: 5.0001, hi: Infinity } ];
const LI_TIER_DEFAULT = { t02: { fc: 0.15, afc: 0.08 }, t35: { fc: 0.25, afc: 0.13 }, t5: { fc: 0.35, afc: 0.18 } };
let li = { groups: [], versions: [], prices: {}, customers: {}, loaded: false, error: '' };
let liDraft = null;

async function loadLoadingIncentive() {
  li.loading = true;
  try { await _loadLoadingIncentive(); } finally { li.loading = false; }
}
async function _loadLoadingIncentive() {
  try {
    const cfg = await _supabase.from('nops_maint_config').select('key, txt_value')
      .in('key', ['loading_incentive_groups', LI_RULE_KEY]);
    if (cfg.error) throw cfg.error;
    const rows = cfg.data || [];
    const g = rows.find(r => r.key === 'loading_incentive_groups');
    li.groups = g && g.txt_value ? String(g.txt_value).split(',').map(x => x.trim()).filter(Boolean) : [];
    const rr = rows.find(r => r.key === LI_RULE_KEY);
    let parsed = {};
    try { parsed = JSON.parse(String((rr && rr.txt_value) || '{}')); } catch (_) { parsed = {}; }
    li.versions = Array.isArray(parsed.versions) ? parsed.versions : [];
    const al = await PlotMovement.fetchAll(() => _supabase.from('shared_al_orders')
      .select('al_number, price_per_unit, customer_name').order('id', { ascending: true }));
    li.prices = {}; li.customers = {};
    ((al && al.data) || []).forEach(a => {
      const k = String(a.al_number || '').trim().toUpperCase();
      if (!k) return;
      li.prices[k] = a.price_per_unit == null ? null : Number(a.price_per_unit);
      li.customers[k] = a.customer_name || '';
    });
    li.loaded = true; li.error = '';
  } catch (e) {
    li.loaded = true; li.error = (e && e.message) || String(e);
  }
}

/* The rule in force for a month: the newest version filed on or before it. */
function liRuleOn(ym) {
  const v = (li.versions || []).filter(x => x && x.from && x.from <= ym)
    .sort((a, b) => String(b.from).localeCompare(String(a.from)))[0];
  return { tiers: Object.assign({}, LI_TIER_DEFAULT, (v && v.tiers) || {}), people: (v && v.people) || {}, from: v ? v.from : null };
}
function liRoleKind(role) {
  const r = String(role || '').toLowerCase();
  if (/assistant/.test(r)) return 'afc';
  if (/field\s*conductor|^fc$/.test(r)) return 'fc';
  return '';
}
function liTierOf(years) {
  const y = Number(years);
  if (!(y >= 0) || String(years).trim() === '') return null;
  return LI_TIERS.find(t => y >= t.lo && y <= t.hi) || LI_TIERS[LI_TIERS.length - 1];
}
/* A person's percentage: keyed, else the tenure table's, else none. */
function liPctOf(name, role, rule) {
  const p = rule.people[name] || {};
  if (p.pct != null && String(p.pct).trim() !== '' && Number(p.pct) >= 0) return { pct: Number(p.pct), from: 'keyed' };
  const t = liTierOf(p.years), kind = liRoleKind(role);
  if (t && kind && rule.tiers[t.k] && rule.tiers[t.k][kind] != null) return { pct: Number(rule.tiers[t.k][kind]), from: t.label };
  return { pct: null, from: '' };
}
/* The people in charge: the dragged groups, off the register, today. */
function liPeople() {
  if (!window.MJMJobCrew || !workers || !workers.length) return [];
  return MJMJobCrew.crewRows(workers, li.groups, { isGeneral: (w, named) => isGeneralWorker(w, named),
    sectionKey: registerNurseryKey });
}
/* Pure-ish: the month's DOs, their value, and each person's incentive. */
function liClaim(ym) {
  const rule = liRuleOn(ym);
  const dos = [];
  (maint.doRecords || []).forEach(d => {
    if (!_doIsLoadingWork(d)) return;
    if (String(d.delivery_date || '').slice(0, 7) !== ym) return;
    const lines = maintDoLines(d);
    const qty = LI_NURS.reduce((s, g) => s + (Number(MJMMaintPlots.doLoaderQty(d, g, lines)) || 0), 0);
    if (!qty) return;
    const al = String(d.al_number || '').trim().toUpperCase();
    /* The unit price is the AL's own price_per_unit, read straight off the
       order -- never worked back out of a value. Value = qty x that price. */
    const price = Object.prototype.hasOwnProperty.call(li.prices, al) ? li.prices[al] : null;
    /* Location: the nurseries the DO's plots are in, in the claim's order. */
    const nurs = [...new Set(lines.filter(l => l.qty > 0 && l.nursery).map(l => l.nursery))];
    const location = ['PN', ...LI_NURS].filter(n => nurs.includes(n)).concat(nurs.filter(n => !['PN', ...LI_NURS].includes(n)))
      .map(n => String(n).replace(/^UNN(\d)$/, 'UNN $1')).join(', ');
    dos.push({ date: d.delivery_date, do: d.do_number || '', customer: li.customers[al] || d.remark || '',
               al: d.al_number || '', location, qty, price, value: price == null ? null : qty * price });
  });
  dos.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.do).localeCompare(String(b.do)));
  const qty = dos.reduce((s, x) => s + x.qty, 0);
  const value = dos.reduce((s, x) => s + (x.value || 0), 0);
  const noPrice = dos.filter(x => x.price == null).length;
  const people = liPeople().map(w => {
    const p = liPctOf(w.full_name, w.role, rule);
    return { name: w.full_name, role: w.role || '', section: w.section || '', years: (rule.people[w.full_name] || {}).years,
             pct: p.pct, pctFrom: p.from, amount: p.pct == null ? null : value * p.pct / 100 };
  });
  return { ym, rule, dos, qty, value, noPrice, people, total: people.reduce((s, p) => s + (p.amount || 0), 0) };
}
/* WHAT A VERIFIED MONTH SHOWS: the figures as they were signed. The
   snapshot is written by verifySheet('loadinc') and read here; an
   unverified month is worked out live. Only the figures are kept, never the
   rule, so a snapshot from any version reads. */
function liSnapshotOf(C) {
  return { v: 1, qty: C.qty, value: C.value, noPrice: C.noPrice, total: C.total,
    dos: C.dos.map(x => ({ date: x.date, do: x.do, customer: x.customer, location: x.location,
                           qty: x.qty, price: x.price, value: x.value })),
    people: C.people.map(p => ({ name: p.name, role: p.role, section: p.section, years: p.years,
                                 pct: p.pct, amount: p.amount })) };
}
function liView(ym) {
  let v = null;
  try { if (typeof MJMPayrollLock !== 'undefined' && MJMPayrollLock.ready()) v = MJMPayrollLock.verificationOf(ym, 'loadinc', ''); } catch (_) {}
  const s = v && v.snapshot;
  if (s && Array.isArray(s.dos) && Array.isArray(s.people)) {
    return { ym, frozen: true, dos: s.dos, people: s.people, qty: Number(s.qty) || 0, value: Number(s.value) || 0,
             noPrice: Number(s.noPrice) || 0, total: Number(s.total) || 0 };
  }
  return Object.assign(liClaim(ym), { frozen: false });
}

/* The incentive on paper, in the screen's order: the Summary Claim (who is
   paid what) on page one, signed underneath with who verified it and when,
   the line every claim form carries. The DOs behind the value follow from
   page two, 35 TO A PAGE (the office), the heading repeated on each. The
   title and the summary leave no room for 35 more on page one, so the DO
   list starts on a page of its own rather than running 29 there. */
const LI_PDF_ROWS = 35;
function downloadLoadingIncentivePDF() {
  return pdfGuard('Loading Seedlings incentive form', _downloadLoadingIncentivePDF);
}
function _downloadLoadingIncentivePDF() {
  if (!mayDo('maint', 'export',
      'You do not have permission to download the incentive form.')) return;
  const ym = monthValue(), C = liView(ym);
  const doc = pdfDoc('portrait');
  const fig = v => Number(v || 0).toLocaleString('en-MY');
  const L = 15, R = 195, FLOOR = 282, H = 6;
  const HF = [237, 244, 240], TF = [220, 232, 225];
  let y = pdfTitle(doc, ['LOADING SEEDLINGS — INCENTIVE', monthLabelFull(ym), 'BNN, UNN 1 and UNN 2'],
    { centerX: 105, lineLeft: L, lineRight: R });
  let onPage = 0;
  const newPage = () => { doc.addPage('a4', 'portrait'); y = 20; onPage = 0; };
  const label = (t) => {
    if (y + 6 + H + 1 + H > FLOOR || onPage >= LI_PDF_ROWS) newPage();
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(27, 67, 50);
    doc.text(t, L, y + 4); doc.setTextColor(0, 0, 0); y += 6;
  };
  const table = (heads, widths, rows, foot) => {
    const xs = []; let x = L; widths.forEach(w => { xs.push(x); x += w; });
    const head = () => { heads.forEach((t, i) => pdfCell(doc, xs[i], y, widths[i], H + 1, t, { bold: true, size: 7.5, fill: HF })); y += H + 1; };
    head();
    rows.forEach(r => {
      if (onPage >= LI_PDF_ROWS || y + H > FLOOR) { newPage(); head(); }
      r.forEach((t, i) => pdfCell(doc, xs[i], y, widths[i], H, t, { size: 8 }));
      y += H; onPage++;
    });
    if (foot) {
      if (y + H > FLOOR) { newPage(); head(); }
      foot.forEach((t, i) => pdfCell(doc, xs[i], y, widths[i], H, t, { bold: true, size: 8, fill: TF }));
      y += H;
    }
  };
  label('Loading Seedlings Incentive — Summary Claim');
  table(['No.', 'Person in Charge', 'Role', 'Location', 'Tenure (Years)', 'Incentive (%)', 'Incentive (RM)'],
    [10, 46, 34, 22, 22, 22, 24],
    C.people.length ? C.people.map((p, i) => [i + 1, p.name, p.role, p.section,
      p.years == null || p.years === '' ? '—' : String(p.years), _liPct(p.pct),
      p.amount == null ? '—' : moneyFig(p.amount)])
      : [['', 'No person in charge.', '', '', '', '', '']],
    ['', 'Total Incentive', '', '', '', '', moneyFig(C.total)]);
  if (y + 10 > FLOOR) newPage();
  y = pdfVerifiedNote(doc, y + 2, 'loadinc', '', R);
  newPage();
  label('Loading Seedlings Value');
  table(['No.', 'Date', 'DO Number', 'Customer', 'Location', 'Qty (Palms)', 'Unit Price (RM)', 'Value (RM)'],
    [10, 20, 26, 44, 22, 20, 20, 18],
    C.dos.length ? C.dos.map((x, i) => [i + 1, fmtDay(x.date), x.do, x.customer, x.location || '—', fig(x.qty),
      x.price == null ? '—' : moneyFig(x.price), x.value == null ? '—' : moneyFig(x.value)])
      : [['', '', '', 'No DO loaded by BNN, UNN 1 or UNN 2 this month.', '', '', '', '']],
    ['', '', '', 'Total', '', fig(C.qty), '', moneyFig(C.value)]);
  pdfOut(doc, 'Loading_Seedlings_Incentive_' + ym + '.pdf');
}
function _liPct(v) { return v == null ? '—' : (Number(v).toLocaleString('en-MY', { maximumFractionDigits: 3 }) + '%'); }

/* THE SCREEN, in the office's order: the title, its own lock, the Summary
   Claim (who is paid what), and then the DO value table FOLDED -- one line
   saying how many DOs and what they come to, opened with a click. The fold
   is remembered while the page is open, so a redraw does not shut it. */
let _liDosOpen = false;
async function renderLoadingIncentivePay() {
  const box = $('loading-incentive');
  if (!box) return;
  if (!li.loaded) { box.innerHTML = `<div class="card"><div class="empty">Loading the incentive…</div></div>`; await loadLoadingIncentive(); }
  const ym = monthValue();
  const C = liView(ym);
  const fig = v => Number(v || 0).toLocaleString('en-MY');
  const doRows = C.dos.length ? C.dos.map((x, i) => `<tr>
      <td>${i + 1}</td><td>${esc(fmtDay(x.date))}</td><td>${esc(x.do)}</td>
      <td class="l">${esc(x.customer)}</td><td>${esc(x.location || '—')}</td><td class="num">${fig(x.qty)}</td>
      <td class="num" ${x.price == null ? 'title="No price on this AL"' : ''}>${x.price == null ? '—' : moneyFig(x.price)}</td>
      <td class="num">${x.value == null ? '—' : moneyFig(x.value)}</td></tr>`).join('')
    : `<tr><td colspan="8" class="empty">No DO loaded by BNN, UNN 1 or UNN 2 this month.</td></tr>`;
  const pRows = C.people.length ? C.people.map((p, i) => `<tr>
      <td>${i + 1}</td><td class="l">${esc(p.name)}</td><td>${esc(p.role)}</td><td>${esc(p.section)}</td>
      <td class="num">${p.years == null || p.years === '' ? '—' : esc(String(p.years))}</td>
      <td class="num">${_liPct(p.pct)}</td>
      <td class="num">${p.amount == null ? '<span style="color:var(--danger,#c0392b)">set % in Settings</span>' : moneyFig(p.amount)}</td></tr>`).join('')
    : `<tr><td colspan="7" class="empty">No person in charge. Drag a group onto Loading Seedlings Incentive on Work Maintenance, Settings, Worker List for Each Job.</td></tr>`;
  box.innerHTML = `
    <div class="bar" id="li-bar" style="margin-top:28px;">
      <div>
        <div class="bar-title">Loading Seedlings — Incentive</div>
        <div class="bar-sub">BNN, UNN 1 and UNN 2 · ${esc(monthLabelFull(ym))}</div>
      </div>
    </div>
    <div class="verify-bar" id="vb-loadinc"></div>
    ${li.error && !C.frozen ? `<div class="warn">The incentive could not be read: ${esc(li.error)}</div>` : ''}
    ${C.noPrice ? `<div class="warn">${C.noPrice} DO${C.noPrice === 1 ? ' has' : 's have'} no price on its AL, so ${C.noPrice === 1 ? 'it is' : 'they are'} not in the value.</div>` : ''}
    <div class="sec-label" id="li-summary-label">Loading Seedlings Incentive — Summary Claim</div>
    <div class="card"><div class="tbl-wrap"><table id="li-pay-table">
      <thead><tr><th>No.</th><th class="l">Person in Charge</th><th>Role</th><th>Location</th>
        <th>Tenure (Years)</th><th>Incentive (%)</th><th>Incentive (RM)</th></tr></thead>
      <tbody>${pRows}</tbody>
      <tfoot><tr><td colspan="6">Total Incentive</td><td class="num">${moneyFig(C.total)}</td></tr></tfoot>
    </table></div></div>
    <style>#li-do-details[open] .li-dos-hint{display:none}</style>
    <details class="card li-dos" id="li-do-details" style="margin-top:12px;"${_liDosOpen ? ' open' : ''}
             ontoggle="_liDosOpen = this.open">
      <summary class="li-dos-sum" style="cursor:pointer;padding:12px 16px;font-weight:600;">
        Loading Seedlings Value — ${C.dos.length} DO${C.dos.length === 1 ? '' : 's'} ·
        ${fig(C.qty)} palms · RM ${moneyFig(C.value)}
        <span class="li-dos-hint" style="font-weight:400;color:var(--muted,#6b7280);">(click to show)</span>
      </summary>
      <div class="tbl-wrap"><table id="li-do-table">
        <thead><tr><th>No.</th><th>Date</th><th>DO Number</th><th class="l">Customer</th><th>Location</th><th>Qty (Palms)</th>
          <th>Unit Price (RM)</th><th>Value (RM)</th></tr></thead>
        <tbody>${doRows}</tbody>
        <tfoot><tr><td colspan="5">Total</td><td class="num">${fig(C.qty)}</td><td></td><td class="num">${moneyFig(C.value)}</td></tr></tfoot>
      </table></div>
    </details>
    <p class="foot-note">Incentive = the month's DO value × the person's %. Shown here only: it is not in the
      Grand Total above or in the Monthly Payroll. The % is set on Settings, Rates, Incentive.${C.frozen ? ' Verified: these are the figures as they were signed.' : ''}</p>`;
  try { renderVerifyBar('loadinc'); } catch (_) {}
}

/* ── Settings, Rates, Incentive ── */
function renderIncentiveRates() {
  const box = $('rate-incentive');
  if (!box) return;
  if (!li.loaded) { box.innerHTML = `<div class="empty">Loading…</div>`; loadLoadingIncentive().then(renderIncentiveRates); return; }
  const ym = monthValue();
  const rule = liDraft || liRuleOn(ym);
  const editing = !!liDraft;
  const can = may('rates', 'manage');
  const people = liPeople();
  const inp = (val, attr) => `<input type="number" min="0" step="0.001" value="${val == null ? '' : esc(String(val))}" style="width:90px;text-align:right;" ${attr}>`;
  const tierRows = LI_TIERS.map(t => `<tr><td class="l">${esc(t.label)}</td>
      <td class="num">${editing ? inp(rule.tiers[t.k].fc, `oninput="liTier('${t.k}','fc',this.value)"`) : _liPct(rule.tiers[t.k].fc)}</td>
      <td class="num">${editing ? inp(rule.tiers[t.k].afc, `oninput="liTier('${t.k}','afc',this.value)"`) : _liPct(rule.tiers[t.k].afc)}</td></tr>`).join('');
  const pRows = people.length ? people.map((w, i) => {
    const p = rule.people[w.full_name] || {};
    const eff = liPctOf(w.full_name, w.role, rule);
    const nm = esc(JSON.stringify(w.full_name)).replace(/"/g, '&quot;');
    return `<tr><td>${i + 1}</td><td class="l">${esc(w.full_name)}</td><td>${esc(w.role || '')}</td><td>${esc(w.section || '')}</td>
      <td class="num">${editing ? inp(p.years, `step="1" oninput='liPerson(${nm},"years",this.value)'`) : (p.years == null || p.years === '' ? '—' : esc(String(p.years)))}</td>
      <td class="num">${editing ? inp(p.pct, `placeholder="${eff.from && eff.from !== 'keyed' ? esc(String(eff.pct)) : ''}" oninput='liPerson(${nm},"pct",this.value)'`) : _liPct(eff.pct)}</td>
      <td>${esc(eff.from === 'keyed' ? 'Keyed' : (eff.from ? 'Tenure ' + eff.from : 'Not set'))}</td></tr>`;
  }).join('') : `<tr><td colspan="7" class="empty">No person in charge yet. Drag a group onto Loading Seedlings Incentive on Work Maintenance, Settings, Worker List for Each Job.</td></tr>`;
  box.innerHTML = `
    <div class="wsec"><div class="wsec-head"><span class="wsec-name">Culling Monitoring</span></div>
      <div class="wsec-body"><div class="tbl-wrap"><table>
        <thead><tr><th style="width:44px;">No.</th><th class="l">Job Description</th><th style="width:110px;">Unit</th>
          <th style="width:130px;">Rate (RM)</th><th style="width:170px;">Used For</th><th style="width:100px;">Status</th><th style="width:150px;"></th></tr></thead>
        <tbody>${_cullRateRows(0)}</tbody></table></div></div></div>
    <div class="wsec"><div class="wsec-head"><span class="wsec-name">Loading Seedlings Incentive</span>
      <span class="wsec-count">% of the DO value · from ${esc(rule.from || ym)}</span>
      ${can ? (editing
        ? `<button class="btn btn-sm" onclick="liCancel()">Cancel</button> <button class="btn btn-sm btn-primary" onclick="liSave()">Save</button>`
        : `<button class="btn btn-sm wsec-add" onclick="liEdit()">Edit</button>`) : ''}</div>
      <div class="wsec-body">
        <div class="tbl-wrap"><table id="li-tier-table">
          <thead><tr><th class="l">Tenure</th><th>Field Conductor (%)</th><th>Assistant FC (%)</th></tr></thead>
          <tbody>${tierRows}</tbody></table></div>
        <div class="tbl-wrap" style="margin-top:12px;"><table id="li-people-table">
          <thead><tr><th style="width:44px;">No.</th><th class="l">Person in Charge</th><th>Role</th><th>Location</th>
            <th>Tenure (Years)</th><th>Incentive (%)</th><th>From</th></tr></thead>
          <tbody>${pRows}</tbody></table></div>
        <p class="foot-note">A % keyed against a person wins; with none keyed it is the tenure table's, off the years and the role.
          Saved from ${esc(ym)}: months before keep the rule they had.</p>
      </div></div>`;
}
function liEdit() {
  if (!mayDo('rates', 'manage', 'You do not have permission to set rates.')) return;
  const r = liRuleOn(monthValue());
  liDraft = { tiers: JSON.parse(JSON.stringify(r.tiers)), people: JSON.parse(JSON.stringify(r.people)), from: monthValue() };
  renderIncentiveRates();
}
function liCancel() { liDraft = null; renderIncentiveRates(); }
function liTier(k, kind, v) { if (liDraft) liDraft.tiers[k][kind] = v === '' ? null : Number(v); }
function liPerson(name, field, v) {
  if (!liDraft) return;
  const p = liDraft.people[name] = liDraft.people[name] || {};
  if (v === '') delete p[field]; else p[field] = Number(v);
}
async function liSave() {
  if (!liDraft) return;
  if (!mayDo('rates', 'manage', 'You do not have permission to set rates.')) return;
  const ym = monthValue();
  const versions = (li.versions || []).filter(v => v && v.from !== ym);
  versions.push({ from: ym, tiers: liDraft.tiers, people: liDraft.people });
  const row = { key: LI_RULE_KEY, txt_value: JSON.stringify({ versions }),
    note: 'Loading Seedlings Incentive: tenure % table and per-person %, dated by month (Nursery Payroll, Settings, Rates, Incentive).',
    updated_by: (typeof userEmail !== 'undefined' && userEmail) || null, updated_at: new Date().toISOString() };
  const r = await _supabase.from('nops_maint_config').upsert(row, { onConflict: 'key' }).then(x => x, e => ({ error: e }));
  if (r.error) { alert('The incentive was NOT saved.\n\n' + ((r.error && r.error.message) || r.error)); return; }
  li.versions = versions;
  liDraft = null;
  renderIncentiveRates();
}
