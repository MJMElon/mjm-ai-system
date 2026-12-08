/* ═══════════════════════════════════════════════════
   MJM NURSERY AI — MAINTENANCE SYSTEM  v2.1
   script.js  ·  MJM Nursery Sdn Bhd (663951-U)
═══════════════════════════════════════════════════ */

/* ════════════════════════════
   CONSTANTS
════════════════════════════ */
/* The plots each nursery is drawn with. The list itself lives in
   shared/shared_maint_plots.js, because the salary claim in the payroll
   module has to put a work record back under the nursery it came from and
   was keeping its own copy — which had drifted, with UNN 2 as V1-V40 against
   this page's N1-N20, so every UNN 2 record matched no nursery and its
   capacity was dropped on the floor. One list, read by both.

   A COPY, not the shared arrays: _mergeCustomPlots() below pushes hand-added
   plots onto these, and mutating the shared ones would reach into the other
   page's list. */
const NURSERY_PLOTS = MJMMaintPlots.base();
const NURSERY_LABELS = {
  PN:   'PN — Pre Nursery',
  BNN:  'BNN — Batu Niah Nursery',
  UNN1: 'UNN 1 — Ulu Niah Nursery 1',
  UNN2: 'UNN 2 — Ulu Niah Nursery 2'
};
/* The code as it is WRITTEN, for the places that show it on its own — the
   nursery circles across the top and the pill beside them. NURSERY_LABELS
   already spells "UNN 1"; those spots were printing the stored code, so one
   screen said UNN 1 and the next said UNN1 for the same nursery.

   Display only. UNN1 without the space is what the column holds and what
   every record, plot map and report is keyed by — nothing here changes
   that, and nothing here may. */
const NURSERY_SHORT = {
  PN: 'PN', BNN: 'BNN', UNN1: 'UNN 1', UNN2: 'UNN 2'
};
const nurseryShort = n => NURSERY_SHORT[n] || n;

/* Plain nursery name (no code prefix) for the big page header:
   "Batu Niah Nursery — Apr 2026". */
const NURSERY_NAMES = {
  PN: 'Pre Nursery', BNN: 'Batu Niah Nursery',
  UNN1: 'Ulu Niah Nursery 1', UNN2: 'Ulu Niah Nursery 2'
};

/* Default seedling quantity per plot — used for max chemical usage calculation.
   User-edited values override these defaults (held in memory this session). */
const DEFAULT_PLOT_QTY = {
  PN: {},
  BNN: { B1:2352, B2:3152, B3:5655, B4:2933, B5:6924, B6:7408, B7:3018,
         B8:5302, B9:2716, B10:7146, B11:12121, B12:2398, B13:3662, B14:3536 },
  UNN1: { U1:4647, U2:5088, U3:6429, U4:4374, U5:3378, U6:8062, U7:6984,
          U8:6689, U9:3970, U10:3808, U11:6159, U12:7503, U13:5931, U14:5857,
          U15:5601, U16:2902, U17:6885, U18:7794 },
  UNN2: { N1:5844, N2:5634, N3:6492, N4:6066, N5:4764, N6:4876, N7:7518,
          N8:7409, N9:5692, N10:5324, N11:4940, N12:3855, N13:1680, N14:5271,
          N15:3860, N16:5767, N17:4834, N18:2897, N19:6590, N20:2491 }
};
/* Plot-qty overrides — in-memory only (localStorage removed; Supabase pending).
   Shape: { nursery: { plot: qty } }. See PERSISTENCE LAYER below. */
let plotQtyOverrides = {};
function getPlotQtyOverrides(){ return plotQtyOverrides; }
/* A nursery matched on its letters and digits alone, so "UNN 1" and UNN1 are
   one nursery. The same rule the payroll register, the worker locations and
   the Location card all use — see registerNurseryKey in npayroll_script.js.
   Change one, change the other. */
const qtyNurseryKey = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/* The entry for one nursery out of a map keyed by nursery name, under
   whatever spelling that map happens to use. */
function aliasBucket(map, n) {
  if (map && map[n] !== undefined && map[n] !== null) return map[n];
  const want = qtyNurseryKey(n);
  const k = Object.keys(map || {}).find(x => qtyNurseryKey(x) === want);
  return k ? map[k] : null;
}

/* What one plot holds.
   The capacity is keyed the way STOCK MANAGEMENT spells the nursery — "UNN 1"
   with the space — because that is where the Setting page's list comes from
   and migration_nops_capacity_to_stock.sql moved the rows onto those keys.
   The schedule asks by its own key, "UNN1". Those are not the same string,
   so every lookup for UNN 1 and UNN 2 missed and fell through to the
   hardcoded table below: a capacity typed on the Setting page, saved, shown
   as saved, and never used by the thing it governs.
   (BNN was spelt the same both ways and worked, which is how it went unseen.) */
/* What the SETTING PAGE calls this nursery — the row the office actually
   types into. migration_nops_capacity_to_stock.sql deletes nothing, so a
   database can hold two buckets for one nursery: the migrated "UNN 1" and
   a leftover "UNN1". Matching on letters and digits alone would then pick
   whichever came first, and picking the leftover means the schedule reads a
   capacity that is not the one on screen. The one the office can see and
   edit wins. */
function qtyStockName(n){
  try { const k = schedKey(n); return (k && stockLabel(k)) || n; }
  catch (_) { return n; }
}

function getPlotQty(n, p){
  const ov = plotQtyOverrides;
  const stock = qtyStockName(n);
  for (const key of [stock, n]) {
    if (key && ov[key] && ov[key][p] !== undefined && ov[key][p] !== null) return +ov[key][p] || 0;
  }
  const b = aliasBucket(ov, n);
  if (b && b[p] !== undefined && b[p] !== null) return +b[p] || 0;
  const def = aliasBucket(DEFAULT_PLOT_QTY, n);
  return (def && +def[p]) || 0;
}
/* What is ON RECORD for this plot, and nothing else — null when nobody has
   ever keyed it. getPlotQty above answers with the hardcoded default in that
   case, which is right for a dosage and wrong for deciding what to SAVE:
   writing the default back makes a figure nobody chose look like a figure
   somebody chose. See saveCapEdit. */
function savedPlotQty(n, p){
  const ov = plotQtyOverrides;
  const stock = qtyStockName(n);
  for (const key of [stock, n]) {
    if (key && ov[key] && ov[key][p] !== undefined && ov[key][p] !== null) return +ov[key][p] || 0;
  }
  const b = aliasBucket(ov, n);
  return (b && b[p] !== undefined && b[p] !== null) ? +b[p] || 0 : null;
}
function savedPlotTrays(n, p){
  const stock = qtyStockName(n);
  for (const key of [stock, n]) {
    if (key && plotTrays[key] && plotTrays[key][p] != null) return +plotTrays[key][p] || 0;
  }
  const b = aliasBucket(plotTrays, n);
  return (b && b[p] != null) ? +b[p] || 0 : null;
}
function setPlotQty(n, p, v){
  if (!plotQtyOverrides[n]) plotQtyOverrides[n] = {};
  plotQtyOverrides[n][p] = Math.max(0, +v || 0);
  // A capacity keyed against a plot the schedules never knew makes it a
  // plot of that nursery right away, not after the next reload — see
  // _mergeCapacityPlots().
  try { _mergeCapacityPlots(); } catch (_) {}
  if (_supabase) {
    _supabase.from('nops_maint_plot_qty')
      .upsert({ nursery: n, plot: p, qty: plotQtyOverrides[n][p], updated_at: new Date().toISOString() }, { onConflict: 'nursery,plot' })
      .then(({ error }) => { if (error) console.warn('[maint] plot-qty save failed:', error.message); });
  }
}
function resetPlotQty(n){
  delete plotQtyOverrides[n];
  if (_supabase) {
    _supabase.from('nops_maint_plot_qty').delete().eq('nursery', n)
      .then(({ error }) => { if (error) console.warn('[maint] plot-qty reset failed:', error.message); });
  }
}
/* The fallback until nops_maint_config is read, and the number the whole
   system has always sprayed to. The live figure is `pumpCoverage`, preset on
   the Setting page; a chemical with a coverage of its own overrides both. */
const COVERAGE_PER_PUMP = 800;

/* ── Always UP, never to the nearest ───────────────────────────────────
   These figures are what somebody signs out of the store before walking
   into the field, and the column they sit under says MAXIMUM. Rounding to
   the nearest tenth sent a tank out short about half the time — 1.6165 L
   shown as 1.6 — and being 16mL short in a plot is a second trip.

   Rounding up can only ever leave a little in the drum, which is where it
   was anyway.

   The `1e9` is not decoration. Ceiling a float that is already exact is how
   0.1 × 3 becomes 0.4: it is held as 0.30000000000000004, and the ceiling
   of 3.0000000000000004 is 4. The dust is rounded off first, then the real
   figure is taken up. */
function ceilTo(value, decimals){
  const factor = Math.pow(10, decimals);
  return Math.ceil(Math.round(value * factor * 1e9) / 1e9) / factor;
}

/* ── The step a single plot is measured out in ─────────────────────────
   Nobody mixes 58.8 mL. A sprayman fills the tank to a mark, and the mark
   is every 50 — so one plot's spray is rounded UP to the next 50 of
   whatever it is measured in, and the week's figure is those per-plot
   amounts ADDED, not the week's seedlings run through the sum once.

   The difference is real money: thirteen plots each rounded up to the next
   50 mL comes to more than one round-up at the end, and it is the first
   figure that matches what actually leaves the store.

   Fertiliser is weighed rather than poured, and goes out in 100 gm steps. */
const CHEM_STEP = 50;    // mL or gm, per plot, per spray
const FERT_STEP = 100;   // gm, per plot

/* Up to the next whole step. The 1e9 clears the float dust first, the same
   reason ceilTo has it: 3 × 0.1 is held as 0.30000000000000004. */
function ceilStep(value, step){
  if (!(value > 0)) return 0;
  return Math.ceil(Math.round((value / step) * 1e9) / 1e9) * step;
}

/* What each ticked plot holds, one entry per plot. The per-plot figures ARE
   the calculation now, so they are carried about rather than added up on the
   way in. A plot with no capacity on record contributes nothing — the same
   rule as everywhere else: an unknown is not a zero. */
function plotCaps(nursery, plots, ticked){
  return (plots || []).filter(p => ticked(p))
    .map(p => capacityOf(nursery, p))
    .filter(q => q > 0);
}

/* The total is a whole number of steps, so it is shown exactly rather than
   rounded again — 1950 mL is 1.95 L, and calling that 2 L would add half a
   litre the rule did not ask for. Two decimals is enough for any multiple
   of 50 mL; trailing zeros go, so 2000 mL reads "2 L" and not "2.00 L". */
/* THE LOCALE IS PINNED, and it is the point of this function rather than a
   detail of it. A bare toLocaleString reads the DEVICE's, which on a phone
   is whatever the person set their handset to: this office screen read
   4.4 kg and the Field Conductor's phone read 4,4 kg on the same dose, in
   the same week. Two figures for one amount, and nothing on either screen
   saying which is the real one.

   'en-MY' is the spelling moneyFig on the salary claim already uses — the
   one figure in this system that was always written deliberately — and the
   phone pins the same name in src/lib/numberText.js. Change one, change the
   other. */
const USAGE_LOCALE = 'en-MY';

/* A plain seedling count on the same pin. The owed sweep of this page's bare
   toLocaleString calls is still owed; this is the one the linked-quantity box
   uses, and a plot of 6,515 printing as 6.515 on a handset is the same fault
   as the dose above, reading as six and a half. */
function numMY(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v.toLocaleString(USAGE_LOCALE) : '';
}

function fmtUsage(totalAmount, unit){
  const big = totalAmount / 1000;
  const shown = Math.round(big * 100) / 100;
  return shown.toLocaleString(USAGE_LOCALE, { maximumFractionDigits: 2 })
       + (unit === 'gm' ? ' kg' : ' L');
}
/* Unit per chemical — used to auto-set mL/gm when one is selected. Reads
   the list; a fertiliser answers too, since the manuring sheet asks the same
   question of a fertiliser name. */
function getUnitForChem(name){
  const c = chemByName(name) || fertByName(name);
  return (c && c.unit) || 'gm';
}

/* The dose the Setting page holds for a chemical, or null when it has none.
   A chemical's dose is a property OF the chemical — it is what the Setting
   page exists to hold — so choosing a different one brings its own dose with
   it, the way its unit already did. Leaving the old number behind is how a
   week came to read "Destroy 20mL" when Destroy is 30. */
function getDoseForChem(name){
  const c = chemByName(name) || fertByName(name);
  if (!c) return null;
  const d = c.dose != null ? c.dose : (c.dose_monthly != null ? c.dose_monthly : null);
  return d == null || d === '' ? null : +d;
}

/* PLOT BY PLOT, then added.
     per plot:  ceil50( (that plot's capacity / coverage) × dose )
     the week:  those amounts added up

   `caps` is the list of ticked plots' capacities — see plotCaps. It used to
   be one number, the week's seedlings already added together, and the round
   to a tankful happened once at the end. That answered a different question:
   nobody mixes one tank for thirteen plots, they mix thirteen, each filled
   to the next 50 mark, and what leaves the store is the sum of those. */
function calcMaxChem(caps, chemName, dose, unit){
  // A dose that is not a number cannot make an amount — see calcFertUsage.
  dose = Number(dose);
  const list = Array.isArray(caps) ? caps : (caps > 0 ? [caps] : []);
  if(!list.length || !chemName || chemName === '—' ||
     !Number.isFinite(dose) || dose <= 0) return '—';
  const coverage = coverageFor(chemName);
  const total = list.reduce((sum, cap) =>
    sum + ceilStep((cap / coverage) * dose, CHEM_STEP), 0);
  return total > 0 ? fmtUsage(total, unit) : '—';
}
/* capacityOf, not getPlotQty: a Pre Nursery plot is counted in TRAYS, and
   asking it for a polybag figure answered zero for every plot it has. Every
   PN schedule read "Total Seedlings —" and no chemical usage at all, which
   is the one nursery where the arithmetic is least obvious by eye. */
function sumSeedlings(nursery, plots, ticked){
  return plots.filter(p => ticked(p)).reduce((s,p) => s + capacityOf(nursery, p), 0);
}
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

/* Chemical option lists — only chemicals MJM Nursery uses. Names only; dose set separately. */

/* Loaded from nops_maint_chemicals / nops_maint_fertilisers / nops_maint_config
   by loadSettingLists(). Declared here rather than beside the Setting tab at
   the foot of the file because the calculators and the schedules read them,
   and a `let` further down would leave those in the temporal dead zone. */
let chemicals   = [];
let fertilisers = [];
let pumpCoverage = 800;   // COVERAGE_PER_PUMP; the preset overrides it

/* Stock Management's own nursery and plot list, filled by loadSharedPlots().
   Up here for the same reason and a sharper one: applyLang() calls renderAll()
   while this file is still being evaluated, and the Monthly Scheduled Work
   summary reads these — a `let` beside the Setting tab put them in the
   temporal dead zone, which took the rest of the file down with it.
   `typeof x !== 'undefined'` does NOT guard against that; it throws too. */
let stockNurseries = [];   // names, in Stock Management's own order
let stockPlots     = {};   // { nursery name: [plot, ...] }

/* The Monthly Scheduled Work summary's own state, up here for the same
   reason. WORKS and the two open-popup handles are read by renderSchedSummary,
   which renderAll calls. */
const WORKS = [
  { key:'pd',       label:'P & D Spray'    },
  { key:'manuring', label:'Manuring'       },
  { key:'weeding',  label:'Weeding'        },
  { key:'interrow', label:'Interrow Spray' }
];
/* Up here with WORKS and _expanded, and for the same reason they are:
   renderAll() reaches the summary while this script is still evaluating, so
   a `const` declared beside the week code halfway down is still in the
   temporal dead zone when the first render asks for it — "Cannot access
   WEEK_BLOCKS before initialization", and a blank page. */
const WEEK_BLOCKS = 4;                                   // weeks in a month
const WORK_KEYS = ['pd', 'manuring', 'weeding', 'interrow'];
let _expanded = {};      // { "nursery|kind": true } — which summary rows are open
let _we       = null;    // the work editor: { n, kind, week, round }
let _weekPick = null;    // the week-dates popover: { n, k }
/* &#9998; renders as a paperclip in some system fonts — it did in the Nelos
   dock, on the same button. An inline path cannot be substituted. */
const PENCIL_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" ' +
  'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
  'aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';

/* The office's own "select all" mark — a stack of boxes behind the one
   that is ticked — in place of the round "all" pill every column header
   used to carry. The button stays icon-only (its title says what it
   does); a caption under it would not fit a 132px column repeated twice a
   week. */
const WE_ALL_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" ' +
  'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
  'aria-hidden="true"><rect x="3" y="3" width="13" height="13" rx="2" opacity=".4"/>' +
  '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M11 14.5l2 2 4-4"/></svg>';

/* Every one of these lists is typed in by a person, and every one of them is
   printed straight back into innerHTML. A plot called B<img onerror=…> is
   unlikely; a fertiliser name with an ampersand in it is not. Defined up
   here because the schedule dropdowns below use it. */
const esc = v => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/* ── A PERSON'S NAME, NOT THEIR EMAIL ADDRESS ──────────────────────────
   Every "by <person>" in this system is STORED as an email, because that
   is what identifies an account — `toggleCullChecked` writes
   `window.currentUserEmail` and so does every other tick on this page. It
   must not be DISPLAYED as one: a Checked badge reading
   "esther.wong@mjmnursery.com" is harder to read than one reading "Esther
   Wong", and it puts a working address on a screen the office shares.

   `shared/shared_people.js` is the one resolver and it is what the payroll
   module already reads through `whoName()`. It FAILS OPEN, which is the
   whole reason it can be leaned on here: a profile table that cannot be
   read hands back what it was given, so the badge says the email rather
   than saying nothing. The STORED ROW NEVER CHANGES — only the display. */
function _maintWho(v) {
  if (!v) return '';
  try { return (typeof MJMPeople !== 'undefined' ? MJMPeople.name(v) : v) || v; }
  catch (_) { return v; }
}
/* The day a tick was made. Written out rather than left as the stored
   ISO string: 2026-10-28 is a key and "28 Oct 2026" is a date, and this
   cell is read by somebody looking at a month. */
function _maintWhen(t) {
  if (!t) return '';
  const d = new Date(t);
  if (isNaN(d)) return String(t).slice(0, 10);
  return d.toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: 'numeric' });
}

/* ── One source for the chemicals and the fertilisers ──────────────────
   These were two hardcoded catalogues — CHEMICAL_CATEGORIES and
   FERTILIZER_INFO — which the Setting page could not edit and the
   calculators read straight from. Both are gone. Everything now reads
   `chemicals` and `fertilisers`, loaded from nops_maint_chemicals and
   nops_maint_fertilisers, so a dose corrected on the Setting page is the
   dose the calculator and the schedules use.

   Every lookup below has to survive the arrays being empty. They are, until
   the first read lands, and a page that throws before its data arrives is
   worse than one that shows a blank dropdown for a moment. */
const fertByName = n => fertilisers.find(f => f.name === n) || null;
/* What one pump of this chemical covers: its own figure when it has one,
   the preset when it does not. Same rule the Setting page shows, and the
   only place the arithmetic lives now. */
function coverageFor(name) {
  const c = chemByName(name);
  const own = c && c.coverage != null && c.coverage !== '' ? +c.coverage : 0;
  return Math.max(1, own || +pumpCoverage || COVERAGE_PER_PUMP);
}
const chemByName = n => chemicals.find(c => c.name === n) || null;

/* Names for a dropdown. The trailing '—' is how every one of these lists has
   always offered "none"; it stays. */
const chemNames = kind => chemicals.filter(c => c.kind === kind).map(c => c.name).concat('—');
const taggedNames = tag => chemicals.filter(c => c.tag === tag).map(c => c.name).concat('—');
/* Which activator an interrow column mixes. Every round used to say the word
   "Activator" because there was nowhere to choose one — the dose was keyed
   but the name was a constant in six places. Rounds saved before the picker
   existed have no `activator` at all, and they still mean what they printed,
   so the missing answer reads as the old constant rather than as none. */
const interrowAct = c => (c && c.activator) || 'Activator';
/* With no usage, every fertiliser — which is what the calculator wants,
   since it is asked about both kinds of work. With one, only the fertilisers
   ticked for it: the Manuring sheet is monthly manuring, and offering a
   transplanting-only fertiliser there is offering a rate that does not
   exist. That is what the ticks are for. */
const fertNames = usage => fertilisers
  .filter(f => !usage || (usage === 'transplant' ? f.dose_transplant : f.dose_monthly) != null)
  .map(f => f.name).concat('—');

/* A fertiliser's dose for the work being done. Transplanting when that is
   what is being planned, monthly otherwise, and whichever one is set when
   only one is. */
function fertDoseFor(name, usage) {
  const f = fertByName(name);
  if (!f) return 0;
  const first = usage === 'transplant' ? f.dose_transplant : f.dose_monthly;
  const other = usage === 'transplant' ? f.dose_monthly : f.dose_transplant;
  return +(first != null ? first : other != null ? other : 0) || 0;
}

function calcFertUsage(caps, fertName, doseGm, decimals = 2){
  /* A dose that is not a number is not a dose. The old guard let anything
     truthy through, so a dose keyed with a comma or a unit in it — "1,000",
     "20g" — multiplied out to NaN and the schedule read "NaN kg · NaN bags",
     which is worse than saying nothing: it looks like an amount. A figure
     that cannot be worked out reads as not asked, like every other one on
     this screen. */
  const dose = Number(doseGm);
  const list = Array.isArray(caps) ? caps : (caps > 0 ? [caps] : []);
  if (!list.length || !fertName || fertName === '—' ||
      !Number.isFinite(dose) || dose <= 0) return { kg:'—', bags:'—', totalGm:0 };
  const f = fertByName(fertName);
  const info = f && f.bag_size_gm ? { bagSizeGm: +f.bag_size_gm, bagLabel: f.bag_label || '' } : null;
  /* Plot by plot, each weighed out to the next 100 gm, then added — the same
     rule as a spray (see calcMaxChem), in the step a scale is read in.
     Fertiliser has no pump in it: it is dose per seedling. */
  const totalGm = list.reduce((sum, cap) => sum + ceilStep(cap * dose, FERT_STEP), 0);
  if (!totalGm) return { kg:'—', bags:'—', totalGm:0 };
  // A whole number of 100 gm steps, so shown exactly rather than rounded on.
  const kgStr = (Math.round((totalGm / 1000) * 100) / 100)
    .toLocaleString(USAGE_LOCALE, { maximumFractionDigits: 2 }) + ' kg';
  // Bags are not a step of anything, so this one still rounds UP: a bag
  // count rounded down is a lorry going back for one more bag.
  const bagsStr = info ? ceilTo(totalGm / info.bagSizeGm, decimals) + ' ' + t('unit.bags') + ' (' + info.bagLabel + ' ' + t('unit.each') + ')' : '—';
  return { kg: kgStr, bags: bagsStr, totalGm };
}

/* ════════════════════════════
   DEFAULT CONFIGS
════════════════════════════ */
function defaultPDConfig() {
  const stickerOn  = { sticker:'Bond', sticker_dose:15, sticker_unit:'mL' };
  const stickerOff = { sticker:'—',    sticker_dose:0,  sticker_unit:'mL' };
  const mk = (P, D) => ({
    P:P.name, P_dose:P.dose, P_unit:P.unit,
    P_sticker: (P.sticker||stickerOff).sticker,
    P_sticker_dose: (P.sticker||stickerOff).sticker_dose,
    P_sticker_unit: (P.sticker||stickerOff).sticker_unit,
    D:D.name, D_dose:D.dose, D_unit:D.unit,
    D_sticker: (D.sticker||stickerOff).sticker,
    D_sticker_dose: (D.sticker||stickerOff).sticker_dose,
    D_sticker_unit: (D.sticker||stickerOff).sticker_unit,
  });
  return {
    W1: mk({name:'Asir',dose:5,unit:'gm',sticker:stickerOff}, {name:'Antracol',dose:30,unit:'gm',sticker:stickerOn}),
    W2: mk({name:'—',   dose:0,unit:'mL',sticker:stickerOff}, {name:'Thiram',  dose:30,unit:'gm',sticker:stickerOn}),
    W3: mk({name:'—',   dose:0,unit:'mL',sticker:stickerOff}, {name:'Manzate', dose:30,unit:'gm',sticker:stickerOn}),
    W4: mk({name:'—',   dose:0,unit:'mL',sticker:stickerOff}, {name:'Daconil', dose:30,unit:'gm',sticker:stickerOn}),
  };
}
/* One fertiliser to start with, and + in the week's header adds another.
   The default is one because most weeks are one feed and a column nobody
   needs is a column somebody has to read past — not because a week cannot
   be two. An array of rounds each holding an array of columns, which is
   also how the ticks are stored. */
function defaultManuringConfig() {
  return [ [ { name:'Yaramila', dose:20, unit:'gm' } ] ];
}

/* There WAS a migration here that collapsed every manuring round back to one
   fertiliser, dropping the ticks on any second or third. It ran on every
   load, so a week fed two things was quietly reduced to one — which is the
   right behaviour for exactly as long as "a week is one feed" is true, and
   the nursery says it is not: Yaramila on some plots and organic matter on
   others inside the same seven days is an ordinary week.

   It is gone rather than switched off, because a migration nobody wants that
   runs on every load is one edit away from eating the schedule again. The
   payload has always been [round][column] and every reader — the work
   records, the PDF, the summary counts, both phone apps — already walks the
   columns. Nothing had to change but this. */

/* Migrate old flat manuringConfig (and manuring ticks) to the new nested rounds shape */
function migrateManuringShape(s, plots) {
  if (!s || !s.manuringConfig || s.manuringConfig.length === 0) return;
  if (!Array.isArray(s.manuringConfig[0])) {
    s.manuringConfig = [s.manuringConfig];
    plots.forEach(p => {
      const v = s.manuring?.[p];
      if (Array.isArray(v) && (v.length === 0 || typeof v[0] === 'boolean')) {
        s.manuring[p] = [v];
      }
    });
  }

  /* ── Repair a dose the editor stored as the word "dose" ──
     weCols called updateManuringDose with a field name it does not take, so
     the number went into a fourth argument that is nowhere and the string
     'dose' was saved instead. Every manuring dose keyed in the editor before
     that was fixed is a literal "dose" in a saved month, and it prints as
     "Yaramila dosegm" on the work record and as a dash in the totals.

     A dose is a number or it is nothing, so anything that is not one falls
     back to the fertiliser's own figure from the Setting page — which is
     what choosing that fertiliser would have put there anyway. */
  s.manuringConfig.forEach(round => {
    if (!Array.isArray(round)) return;
    round.forEach(c => {
      if (!c || c.dose === undefined || c.dose === null || c.dose === '') return;
      if (Number.isFinite(Number(c.dose))) return;
      const own = getDoseForChem(c.name);
      c.dose = own == null ? '' : own;
    });
  });
}
function defaultInterrowConfig() {
  // Nested: array of rounds → each round is an array of chemical columns
  return [
    [{ chem:'Monex', chem_dose:200, chem_unit:'mL', activator:'Activator', activator_dose:15, activator_unit:'mL' }],
    [{ chem:'Basta', chem_dose:200, chem_unit:'mL', activator:'Activator', activator_dose:15, activator_unit:'mL' }],
  ];
}
/* Migrate old { R1:{...}, R2:{...} } interrowConfig (and interrow ticks) to nested rounds shape */
function migrateInterrowShape(s, plots) {
  if (!s || !s.interrowConfig || Array.isArray(s.interrowConfig)) return;
  const keys = Object.keys(s.interrowConfig).sort();
  s.interrowConfig = keys.map(k => [s.interrowConfig[k]]);
  plots.forEach(p => {
    const v = s.interrow?.[p];
    if (v && !Array.isArray(v)) s.interrow[p] = keys.map(k => [!!v[k]]);
  });
}

/* ── A round's POSITION and the WEEK its dates name ─────────────────────
   These are two different things and old payloads have them apart.

   The full-width sheets' "Add Round" pushed onto the end of the array, so
   round 2 sat at index 1 whatever its dates said. The editor since files a
   round under the BLOCK its from-date falls in — round 2 dated the 15th is
   index 2 — and everything that READS a schedule now goes by the block:
   plotsAtSlot here, weekTasks on both phones.

   So a month built the old way draws its week columns from the dates (1 and
   3) and finds its ticks by the block (1 and 2). The office showed one thing
   and the field was sent another, with both sides certain they were right.

   This puts the data where the dates say, once, as a month is read. Only
   where the evidence is unambiguous: the round is at its position, the block
   it belongs to is empty, and the two differ. A month already filed by block
   is left exactly as it is.                                              */
function alignRoundsToWeeks(s, plots) {
  if (!s) return;
  const filled = (x) => (Array.isArray(x) ? x.length > 0 : !!x);
  const slotOf = (from) =>
    Math.min(WEEK_BLOCKS, Math.max(1, Math.ceil((+from || 1) / 7))) - 1;
  const weeksFor = (kind) => {
    const own = s.weeksByWork && Array.isArray(s.weeksByWork[kind])
      ? s.weeksByWork[kind] : null;
    return (own || (Array.isArray(s.weeks) ? s.weeks : []))
      .slice().sort((a, b) => (+a.from || 0) - (+b.from || 0));
  };
  const setOf = (xs) => new Set(xs);
  const same = (a, b) => a.size === b.size && [...a].every(x => b.has(x));

  /* Is this work filed by POSITION or by BLOCK? Asked once, of the whole
     work, rather than round by round — a per-round guess moves data that
     was already in the right place.

     Positional means: every block holding data is one of the POSITIONS
     0..n-1, and that is not the same set as the blocks the dates name. If
     the data already sits on the dates' blocks, or on anything else, it is
     left alone. Nothing is moved on a maybe. */
  const movesFor = (weeks, hasData) => {
    if (!weeks.length) return [];
    const slots = weeks.map(w => slotOf(w.from));
    const positions = weeks.map((_, i) => i);
    if (same(setOf(slots), setOf(positions))) return [];
    const data = setOf([...Array(WEEK_BLOCKS).keys()].filter(hasData));
    if (!data.size || !same(data, setOf(positions))) return [];
    return weeks.map((w, pos) => [pos, slotOf(w.from)]).filter(([p, q]) => p !== q);
  };

  [['manuring', 'manuringConfig'], ['interrow', 'interrowConfig']].forEach(([kind, key]) => {
    const cfg = s[key];
    if (!Array.isArray(cfg)) return;
    const moves = movesFor(weeksFor(kind), b => filled(cfg[b]));
    if (!moves.length) return;
    const isDest = (i) => moves.some(([, to]) => to === i);
    const shift = (arr) => {
      const next = arr.slice();
      moves.forEach(([from, to]) => { next[to] = arr[from]; });
      moves.forEach(([from]) => { if (!isDest(from)) next[from] = []; });
      for (let b = 0; b < WEEK_BLOCKS; b++) if (!Array.isArray(next[b])) next[b] = [];
      return next;
    };
    s[key] = shift(cfg);
    (plots || []).forEach(p => {
      if (Array.isArray(s[kind] && s[kind][p])) s[kind][p] = shift(s[kind][p]);
    });
  });

  // Weeding keeps a key per block — R1 to R4 — rather than an array.
  const wKey = (b) => 'R' + (b + 1);
  const wMoves = movesFor(weeksFor('weeding'),
    b => (plots || []).some(p => (s.weeding || {})[p] && s.weeding[p][wKey(b)]));
  if (wMoves.length) {
    const isDest = (i) => wMoves.some(([, to]) => to === i);
    (plots || []).forEach(p => {
      const row = (s.weeding || {})[p];
      if (!row) return;
      const next = { ...row };
      wMoves.forEach(([from, to]) => { next[wKey(to)] = row[wKey(from)]; });
      wMoves.forEach(([from]) => { if (!isDest(from)) next[wKey(from)] = false; });
      s.weeding[p] = next;
    });
  }
}

/* ════════════════════════════
   STATE
════════════════════════════ */
let appState       = {};

/* ── Supabase (shared MJM AI database; tables prefixed nops_maint_) ──
   Loaded via ../shared/shared_supabase.js in nursery_ops_maintenance.html. */
const _supabase = (typeof supabase !== 'undefined' && typeof SHARED_SUPA_URL !== 'undefined')
  ? supabase.createClient(SHARED_SUPA_URL, SHARED_SUPA_KEY)
  : null;
let dbStateCache = {};   // `${nursery}_${month}` → saved schedule payload
/* Admin of the "Nursery Operation Manage" module in Module Assess Control.
   Only admins may edit a record once it has been marked Checked. */
let isNopsAdmin = false;

/* ── MAY THIS PERSON OPEN SETTING ──────────────────────────────────────
   The Setting tab was the module LEVEL and nothing else, so the tick the
   office sets on Module Assess Control — "Open Setting (piece rates, plots,
   workers)" — was written, shown as set on the screen, and read by
   nothing. Somebody granted it saw no change at all, which is the fault
   this codebase has a heading about: a permission saved and not obeyed
   looks configured, and nobody finds out until somebody trusts it.

   IT CONCLUDES EXACTLY WHAT THE SCREEN DRAWS, which is
   effectiveActions() in shared/shared_module_access.js:

     a saved row for this page is AUTHORITATIVE — the page must be open
     and the function ticked, and that holds for an admin too, because an
     admin the office has deliberately unticked is a decision and not an
     oversight;

     NO saved row is nobody having been asked, so the module level decides
     — which is what governed this before the tick existed. `adminOnly` on
     the action in nursery_ops_user_access.html is the other half of that
     sentence, and the two are held together by a test rather than by
     being written out twice.

   Unreadable permissions fall back to `isNopsAdmin`, which is false when
   the access load failed — the same safe default the tab has always had.
   Failing OPEN here would hand the piece rates to everybody. */
function maySetting() { return mayDo('setting'); }
/* Plots added by the user via a schedule's "Add Row" (or Setting).
   Persisted in nops_maint_custom_plots and merged into NURSERY_PLOTS on load,
   so every existing renderer picks them up with no other changes. */
let customPlots = { PN: [], BNN: [], UNN1: [], UNN2: [] };

function _mergeCustomPlots() {
  Object.keys(customPlots).forEach(n => {
    if (!NURSERY_PLOTS[n]) return;
    customPlots[n].forEach(p => { if (!NURSERY_PLOTS[n].includes(p)) NURSERY_PLOTS[n].push(p); });
  });
  _sortNurseryPlots();
}

/* A plot that joins a nursery's list is APPENDED to it — a custom plot, a
   transfer plot that earned its place by its capacity or by having rows. So
   B3-R landed after B14, and every screen built from this list drew it there:
   the four schedule editors, the Worker Record, the PDF, the work list.

   Put it where its name says it goes instead. plotOrder is the rule Seedling
   Stock's own lists use — letters, then the number AS A NUMBER, then whatever
   follows it — so B3-R sits behind B3, and B10 behind B9 rather than behind
   B1. The built-in lists are already in that order, so this moves nothing
   that was already right. */
function _sortNurseryPlots() {
  Object.keys(NURSERY_PLOTS).forEach(n => {
    if (Array.isArray(NURSERY_PLOTS[n])) NURSERY_PLOTS[n].sort(plotOrder);
  });
}

/* Any plot with a capacity on record joins its nursery's list, exactly the
   way a custom plot does. The Setting grid lists Seedling Stock's plots —
   a larger list than the built-in one here — so a capacity keyed against a
   plot this page never knew (B3-R, say) otherwise bought a row nowhere:
   the capacity showed on Setting, and the weekly editors never offered the
   plot. capacityOf() is the judge, so a Pre-Nursery plot counted in trays
   qualifies the same way. Matching is on letters-and-digits, upper-cased —
   the same rule every other crossing of this boundary uses. */
/* ── A PLOT THE OFFICE DELETED LEAVES THE SCHEDULE ────────────────────
   The office: *"i deleted a plot, make it remove from all modules too. i
   added a plot, make it add for all modules too."*

   The adding half has always worked, because the built-in list was the FLOOR
   and shared_plots was merged on top — and that floor is exactly what stopped
   a deletion biting. `loadSharedPlots` said so in its own words: *"MERGED
   into NURSERY_PLOTS rather than replacing it … dropping it would take those
   rows off the screen."*

   SO IT NARROWS TO SEEDLING STOCK, and the sentence that comment was
   protecting is kept as its own rule rather than as a side effect of never
   narrowing at all:

   1. ONLY WHERE THE READ ANSWERED WITH ROWS (`_sharedPlotsLoaded`). A failed
      or empty read leaves every list exactly as it was — a schedule with no
      plots on it is a page nobody can key.
   2. ASKED PER NURSERY. A nursery Seedling Stock holds no plot for keeps its
      built-in list: an absent answer is nobody having been asked. The Pre
      Nursery is counted in trays and may have no row at all.
   3. A PLOT CARRYING SAVED ROWS IS PUT BACK. That is the rule
      `_mergePlotsWithRows` argues at length — *"a row that is saved must
      never be a row that cannot be seen"* — and it is STRONGER than the
      deletion: a month of keyed figures must not vanish because somebody
      tidied the plot list afterwards.
   4. A HAND-ADDED plot comes back too, through _mergeCustomPlots below.

   It runs at the TOP of _mergeCapacityPlots so the order is always
   narrow-then-add, whichever of the three call sites fired.

   THE SPELLING COMES OFF THE RANGES, not off the list as it stands, and
   that is what makes rule 3 hold however the page loaded. This function
   runs at all THREE call sites, and after the first one the list no longer
   holds the deleted plot — so a spelling map built from the list would stop
   being able to place B14 the moment it had narrowed it away once, and a
   month of records arriving on the second pass would never bring it back.
   The ranges say B14 is BNN's whether or not anything else does. The list
   as it stands is unioned in on top of them, which is what catches a
   transfer plot an earlier pass had already placed.

   WHAT IT COSTS, said plainly: a "-R" plot DELETED from Seedling Stock while
   it still carries keyed rows loses them off the screen. Nothing left in the
   system says whose plot it is — it is in no range, and Seedling Stock is
   the only thing that ever claimed it (`_mergePlotsWithRows` reads exactly
   that list, and refuses to guess a nursery from the plot letter, which is
   right). NOTHING IS DELETED: the records are untouched in
   `nops_maint_records`, and putting the plot back on the settings page is one
   press and brings every row back with it. */
function _narrowToStock(norm) {
  if (!_sharedPlotsLoaded) return new Set();
  const keyedRows = new Set();
  try {
    (records || []).forEach(r => { const k = norm(r && r.plot); if (k) keyedRows.add(k); });
  } catch (_) { /* `let records` may still be below this */ }

  const byKey = {};
  Object.keys(stockPlots || {}).forEach(stockName => {
    const n = schedKey(stockName);
    if (!n) return;
    (byKey[n] || (byKey[n] = [])).push(...(stockPlots[stockName] || []));
  });

  /* The ranges, which are what makes the put-back below survive the second
     and third call — see the comment above. */
  const ranges = MJMMaintPlots.base();

  const narrowed = new Set();
  Object.keys(NURSERY_PLOTS).forEach(n => {
    const keyed = byKey[n];
    if (!Array.isArray(keyed) || !keyed.length) return;   // nobody has been asked
    const spelt = new Map();
    [ranges[n] || [], NURSERY_PLOTS[n] || []].forEach(src =>
      src.forEach(p => { const k = norm(p); if (k && !spelt.has(k)) spelt.set(k, p); }));

    const have = new Set();
    const next = [];
    keyed.forEach(p => {
      const k = norm(p);
      if (!k || have.has(k)) return;
      have.add(k); next.push(p);
    });
    /* Put back only what a saved row names — never the rest of the range. */
    keyedRows.forEach(k => {
      if (have.has(k) || !spelt.has(k)) return;
      have.add(k); next.push(spelt.get(k));
    });
    NURSERY_PLOTS[n] = next;
    narrowed.add(n);
  });
  _sortNurseryPlots();
  return narrowed;
}

function _mergeCapacityPlots() {
  const norm = p => String(p || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  const narrowed = _narrowToStock(norm);
  Object.keys(NURSERY_PLOTS).forEach(n => {
    /* A NURSERY SEEDLING STOCK HAS ANSWERED FOR IS ALREADY ITS WHOLE LIST,
       so nothing is added back to it here. Left in, a capacity row left
       behind by a plot the office DELETED would put that plot straight back
       on the schedule — leftover data undoing a decision somebody made,
       which is the one thing narrowing must not allow. The plots this loop
       exists for (a transfer plot outside every range) are in the office's
       list by construction now. */
    if (narrowed.has(n)) return;
    const have = new Set(NURSERY_PLOTS[n].map(norm));
    const candidates = new Set();
    const stock = qtyStockName(n);
    [plotQtyOverrides[stock], plotQtyOverrides[n], aliasBucket(plotQtyOverrides, n),
     plotTrays[stock], plotTrays[n], aliasBucket(plotTrays, n)].forEach(b => {
      if (b) Object.keys(b).forEach(p => candidates.add(p));
    });
    /* The capacity is the LIVE figure now, so a Seedling Stock plot with
       seedlings standing in it qualifies whether or not anybody keyed it. */
    [stock, n].forEach(k => (stockPlots[k] || []).forEach(p => candidates.add(p)));
    candidates.forEach(p => {
      const k = norm(p);
      if (!k || have.has(k)) return;
      if (capacityOf(n, p) > 0) { NURSERY_PLOTS[n].push(p); have.add(k); }
    });
  });
  _mergePlotsWithRows(norm);
  _sortNurseryPlots();
}

/* A plot the SAVED LIST already has rows for joins its nursery's list too,
   whatever its capacity.

   A capacity greater than nought is the right test for the SCHEDULES — a
   dosage cannot be worked out without a quantity — and it is the wrong test
   for Work Record. B4-R had two rows keyed, saved, and invisible: the row was
   in the data the whole time, and the only thing standing between it and the
   screen was that nobody had typed B4-R's capacity. A row that is saved must
   never be a row that cannot be seen; the office has no way of guessing that
   a capacity is what is being asked for.

   Seedling Stock says whose plot it is, so there is no guessing here either —
   only plots shared_plots assigns to this nursery are taken, and the plot is
   added under the spelling the ROW uses, because that is the string the list
   matches on. */
function _mergePlotsWithRows(norm) {
  let rows;
  try { rows = records; } catch (_) { return; }   // `let records` is below this
  if (!Array.isArray(rows) || !rows.length) return;

  const spelt = new Map();
  rows.forEach(r => {
    const k = norm(r && r.plot);
    if (k && !spelt.has(k)) spelt.set(k, r.plot);
  });
  if (!spelt.size) return;

  Object.keys(stockPlots || {}).forEach(stockName => {
    const n = schedKey(stockName);
    if (!n || !NURSERY_PLOTS[n]) return;
    const have = new Set(NURSERY_PLOTS[n].map(norm));
    (stockPlots[stockName] || []).forEach(p => {
      const k = norm(p);
      if (!k || have.has(k) || !spelt.has(k)) return;
      NURSERY_PLOTS[n].push(spelt.get(k));
      have.add(k);
    });
  });
}

/* Blank inline row: the user keys the plot name themselves. */
function openAddPlotRow() {
  const n = getNursery();
  const name = (prompt(`Add a row to ${NURSERY_NAMES[n]} — key in the plot name:`, '') || '').trim().toUpperCase();
  if (!name) return;
  addCustomPlot(n, name);
}

function addCustomPlot(n, name) {
  if (!name) return;
  if (NURSERY_PLOTS[n] && NURSERY_PLOTS[n].includes(name)) { alert(`Plot "${name}" already exists in this nursery.`); return; }
  if (!customPlots[n]) customPlots[n] = [];
  customPlots[n].push(name);
  if (NURSERY_PLOTS[n]) { NURSERY_PLOTS[n].push(name); _sortNurseryPlots(); }
  persistCustomPlot(n, name, false);
  renderAll(); autoSyncRecords();
}

function removeCustomPlot(n, name) {
  if (!confirm(`Remove plot "${name}" from ${NURSERY_NAMES[n]}?\n\nIts row disappears from all four schedules. Saved work records for it are kept.`)) return;
  customPlots[n] = (customPlots[n] || []).filter(p => p !== name);
  if (NURSERY_PLOTS[n]) {
    const i = NURSERY_PLOTS[n].indexOf(name);
    if (i >= 0) NURSERY_PLOTS[n].splice(i, 1);
  }
  persistCustomPlot(n, name, true);
  renderAll(); autoSyncRecords();
}

function persistCustomPlot(n, name, remove) {
  if (!_supabase) return;
  const q = remove
    ? _supabase.from('nops_maint_custom_plots').delete().eq('nursery', n).eq('plot', name)
    : _supabase.from('nops_maint_custom_plots').upsert({ nursery: n, plot: name }, { onConflict: 'nursery,plot' });
  q.then(({ error }) => { if (error) console.warn('[maint] custom plot save failed:', error.message); });
}


/* ════════════════════════════
   MONTHLY PAYROLL — Borang Tuntutan Gaji
   One sub-tab per work type. Rows come from the work records for the
   current nursery+month; worker columns come from Setting → Workers and
   the rate from Setting → Piece Rate. Cell values are the capacity each
   worker covered, stored per (nursery, month, work type).
════════════════════════════ */
const PAYROLL_TYPES = {
  pd:       { jenis: 'Penyemburan racun kulat dan serangga', label: 'jenis.pd',       unit: 'Beg' },
  manuring: { jenis: 'Membaja',                              label: 'jenis.manuring', unit: 'Beg' },
  weeding:  { jenis: 'Merumput',                             label: 'jenis.weeding',  unit: 'Beg' },
  interrow: { jenis: 'Meracun rumput secara selingan',       label: 'jenis.interrow', unit: 'Beg' }
};
let _payrollView = 'pd';
let payrollData  = {};   // `${nursery}_${month}_${type}` → { recId: { worker: qty } }
/* ONE TIMER PER SHEET, not one for the page.
   A single timer meant every call to persistPayroll cancelled the one before
   it, and applyFieldRecords ends by saving every sheet the field touched:
       touched.forEach(type => persistPayroll(nursery, month, type));
   Four calls in a row, three of them cancelled, so only the LAST work type
   the sync happened to touch was ever written. The other three were ticked on
   this screen, re-ticked from the field records on every load — so this page
   always looked right — and never reached the database, which is where the
   salary claim reads them from. That is why P & D and Weeding priced at
   RM 0.00 in the payroll module while Manuring and Interrow paid. */
let _payrollSaveTimers = {};   // `${nursery}_${month}_${type}` → timer
/* `${nursery}_${month}` → names the field credited that matched no column on
   that sheet. Filled by applyFieldRecords, shown by renderPayroll. Not saved:
   it is a fact about the last sync, not about the month. */
let _fieldUnmatched = {};
/* Same shape, the other failure: verified field records that paired with no
   office row at all, so nothing of theirs reached the sheet. */
let _fieldUnpaired = {};

function payrollKey(n, m, type) { return `${n}_${m}_${type}`; }

/* Worker Activity's six job sheets — chosen two ways now, same as Work
   Record's list/chart: the panel's own sub-tab bar, and the side bar's
   expandable entry. _syncSubNav (declared beside switchRecordView) is the
   one place that keeps the two in step, by the type key alone. */
const PAYROLL_VIEW_KEYS = ['pd', 'manuring', 'weeding', 'interrow', 'loading_seedlings', 'transplanting', 'cull_incentive', 'seed_planting'];
function switchPayrollView(type) {
  _payrollView = type;
  _syncSubNav('subtab-', payrollViewKeys(), type);
  _syncSubNav('pn-subtab-', payrollViewKeys(), type);
  /* The circles follow the side tab — 上面nursery的圈圈就会跟着side tab
     show. Before the render, or the sheet draws against a nursery that is
     about to be taken off the row above it. */
  syncJobNurseries();
  renderPayroll();
}

/* ══ WHERE EACH JOB IS DONE ═══════════════════════════════════════════════
   The office asked for a setting splitting the jobs between the PRE NURSERY
   and the MAIN NURSERY, dragged between rows the way the Team Board moves a
   worker, with the side bar and the nursery circles following it:

     "P&D drag to main nursery only, so when click P&D, will only show BNN,
      UNN1, UNN2, 不会有PN"

   TWO ROWS WERE ASKED FOR AND THERE ARE THREE, because the office's own
   next sentence describes a state two rows cannot hold: 如果两边都有 ——
   if both sides have it, the circles show all four. A chip that lives in
   exactly one cell is right for a WORKER (a person works at one nursery)
   and wrong for a JOB, since one job really is done in both places. So
   BOTH is a row of its own, which keeps the gesture the office named — one
   drag, nothing else — and makes every state reachable. The row stands
   empty rather than hiding, for the same reason the Team Board keeps a
   company section's column standing empty: it is where something IS
   dragged.

   THE SCOPE IS STORED, NEVER THE NURSERY LIST. `main` means whatever the
   main nursery is, so a fifth nursery added next year is picked up by every
   job scoped to it without anybody re-keying eight rows.

   AN ABSENT ANSWER IS NOBODY HAVING BEEN ASKED, so the default is exactly
   what the page did before this existed: Seed Planting & Hyplug in the Pre
   Nursery, the other seven in the Main Nursery. A database that cannot be
   read, or one nobody has keyed, behaves identically. */
const JOB_SCOPE_ROWS = ['pre', 'main', 'both'];
/* Seed Planting is the only Pre Nursery job there has ever been; everything
   else falls through to the main nursery, which is where it was. */
const JOB_SCOPE_WAS = { seed_planting: 'pre' };
let jobScopes = {};          // job key → 'pre' | 'main' | 'both', only what is KEYED
const JOB_SCOPE_PREFIX = 'job_scope:';

/* ── JOBS THE OFFICE ADDS ──────────────────────────────────────────────
   "这边要可以add job", then what a job carries when it is added: its
   name, where it is done (Pre / Main / Both), whether it has a side bar
   entry of its own or sits under an existing job's sheet the way Mengisi
   Tanah ke Hyplug sits under Seed Planting, and where its quantity comes
   from. Its PRICE is set on Nursery Payroll → Settings → Piece Rate, which
   lists the job as Pending until it has one. And "添加后这里同步增加": the job is a row on
   Worker List for Each Job as soon as it is saved.

   ONE nops_maint_config row, `custom_jobs`, a JSON list. The key is made
   once (`cj_` + a time stamp) and never changes, so a renamed job keeps
   its scope and its crew rows. Nothing to run in the database. */
const CUSTOM_JOBS_KEY = 'custom_jobs';
let customJobs = [];          // [{ key, label, desc, sidebar, under, attach, rows, cols, split }]
let jobCustomDraft = null;    // the list while Where Each Job Is Done is being edited
function _cjParse(v) {
  try {
    const a = JSON.parse(String(v || '[]'));
    return Array.isArray(a) ? a.filter(j => j && /^cj_[a-z0-9]+$/.test(String(j.key || '')) && String(j.label || '').trim()) : [];
  } catch (_) { return []; }
}
function customJob(key, list) { return (list || customJobs).find(j => j.key === key) || null; }
function allJobKeys(list) { return PAYROLL_VIEW_KEYS.concat((list || customJobs).map(j => j.key)); }
/* MJMJobCrew.JOBS is read by every reader of the crew rows, so an added
   job is put into it IN PLACE, the way applyCustomRoles feeds ROLES. */
function _cjFeedCrew(list) {
  const J = window.MJMJobCrew && MJMJobCrew.JOBS;
  if (!J) return;
  (list || customJobs).forEach(j => { if (!J.includes(j.key)) J.push(j.key); });
}

function jobScopeOf(key) {
  const keyed = jobScopes[key];
  return JOB_SCOPE_ROWS.includes(keyed) ? keyed : (JOB_SCOPE_WAS[key] || 'main');
}
/* ONE list of nurseries, derived, so there is no second copy of which of
   them is the pre nursery. MAINT_NURSERIES decides the ORDER, which is the
   order the circles are drawn in. */
function scopeNurseries(scope) {
  if (scope === 'both') return MAINT_NURSERIES.slice();
  if (scope === 'pre')  return MAINT_NURSERIES.filter(n => n === 'PN');
  return MAINT_NURSERIES.filter(n => n !== 'PN');
}
function jobNurseries(key) { return scopeNurseries(jobScopeOf(key)); }

/* A JOB'S NAME COMES OFF THE SIDE BAR'S OWN BUTTON, never a second list
   here — the same rule the section head follows, so one wording and one
   language toggle. */
function jobLabel(key) {
  const cj = customJob(key, jobCustomDraft || customJobs) || customJob(key);
  if (cj) return cj.label;
  /* The two Pre Nursery jobs each have their own worker list now, so each
     names itself and not the side bar entry that holds both. */
  if (key === 'seed_planting') return t('pay.jobSeed');
  if (key === 'hyplug_soil')   return t('pay.jobHyplug');
  const btn = document.getElementById('pn-subtab-' + key);
  const span = btn && btn.querySelector('[data-i18n]');
  if (span) return t(span.getAttribute('data-i18n'));
  return btn ? btn.textContent.trim() : key;
}

/* ── THE SIDE BAR IS ONE ALPHABETICAL LIST ────────────────────────────────
   It was two groups under a Main Nursery and a Pre Nursery heading. The
   office took both headings off in one line — main page 不会跟着pre 和 main
   分了 — because the split is now said by the CIRCLES, which is the place
   it can be said about the job somebody actually has open, and a heading
   saying it again above a list is the same answer twice.

   ORDERED AT RUN TIME AND NOT IN THE MARKUP, because the labels are
   translated: P & D sorts before Transplanting in English and Pemindahan
   before Racun in Malay. So applyLang re-orders it. */
function orderJobSubnav() {
  /* THE BOX IS FOUND THROUGH A JOB BUTTON, never by `.pn-sub`. There are
     TWO of those bars — Work Record's list/chart is the other — and
     `querySelector` answers with the first, which is not this one: the
     reorder then found none of its own buttons in it and silently did
     nothing. Same trap `_syncSubNav` names in its own comment, which is
     why it takes the exact set of ids it owns. */
  const first = document.getElementById('pn-subtab-' + PAYROLL_VIEW_KEYS[0]);
  const box = first && first.parentNode;
  if (!box) return;
  const btns = payrollViewKeys()
    .map(k => document.getElementById('pn-subtab-' + k))
    .filter(el => el && el.parentNode === box);
  if (btns.length < 2) return;
  btns
    .slice()
    .sort((a, b) => a.textContent.trim()
      .localeCompare(b.textContent.trim(), currentLang === 'bm' ? 'ms' : 'en'))
    .forEach(el => box.appendChild(el));
}

/* ── THE CIRCLES FOLLOW THE SIDE TAB ──────────────────────────────────────
   "例如我按pnd，而后面的setting pnd是drag去main nursery，上面的圈圈只会show
   BNN UNN1 UNN2".

   A NURSERY SOMEBODY CHOSE IS NOT FORGOTTEN by a job that does not have it.
   Without that, opening Seed Planting from UNN 1 forces PN, and going back
   to P & D would land on BNN rather than the UNN 1 they were working in —
   so the two jobs would walk the picked nursery away from them.

   It sets the hidden select rather than calling pickNursery, because that
   one re-renders and this is called from the renderers' own callers. */
let _nurseryChosen = '';
function syncJobNurseries() {
  const box = document.getElementById('nursery-circles');
  if (!box) return;
  const onPayroll = !!document.querySelector('#tab-payroll.tab-panel.active');
  const allowed = onPayroll ? jobNurseries(_payrollView) : MAINT_NURSERIES.slice();
  box.querySelectorAll('.nursery-circle').forEach(b => {
    b.style.display = allowed.includes(b.dataset.n) ? '' : 'none';
  });
  if (allowed.length && !allowed.includes(getNursery())) {
    const want = allowed.includes(_nurseryChosen) ? _nurseryChosen : allowed[0];
    const sel = document.getElementById('global-nursery');
    if (sel) sel.value = want;
  }
  syncNurseryCircles();
}

function payrollRowsFor(type, nursery) {
  const n = nursery || getNursery();
  const plots = NURSERY_PLOTS[n] || [];
  const jenis = PAYROLL_TYPES[type].jenis;
  /* Plot, then the day the work was done.

     It used to sort on the plot ALONE, and a sort with nothing to say about
     two rows of the same plot leaves them in the order they happen to be in
     — which here is the order the schedule generated them, every P & D round
     before every manuring round and anything added later on the end. So one
     plot's dates came out shuffled, on the screen and on the printed sheet
     alike: both are this one function.

     A sheet is one work type, so the work type cannot separate two rows here
     and only the day can. Same rule as the Work Record's — see
     _recDayOrder. */
  const m = getMonth();
  return records
    .filter(r => r.jenis === jenis && plots.includes(r.plot) && _recInMonth(r, m))
    .sort((a, b) => {
      const pa = plots.indexOf(a.plot), pb = plots.indexOf(b.plot);
      if (pa !== pb) return pa - pb;
      return _recDayOrder(a, b);
    });
}
function payrollRows() { return payrollRowsFor(_payrollView); }

/* A PLOT IS NOT BROKEN ACROSS TWO PAGES.

   Rows come out of payrollRowsFor sorted by plot and then by the day, so a
   plot is a RUN of consecutive rows. Breaking in the middle of one puts half
   of N15 at the foot of a page and the rest overleaf, and whoever is checking
   that plot has to carry a running total across the turn -- which is exactly
   the adding up a printed sheet exists to save.

   So the break is taken BEFORE a run, never inside it, and the whole plot
   goes over together. A run too tall for a page of its own still has to split
   somewhere, and the page edge is the only honest place; that is the second
   test here, and it is also what keeps a long run from looping for ever
   looking for a page it would fit on.

   Pure on purpose: rows in, the page number each one lands on out, so the
   rule can be driven without a PDF. tests/payroll_pdf_layout.cjs does. */
function payrollPlotPages(rows, o) {
  const rowH = o.rowH, floor = o.floor, freshY = o.freshY;
  const runLen = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    runLen[i] = (i + 1 < rows.length && rows[i + 1].plot === rows[i].plot)
      ? runLen[i + 1] + 1 : 1;
  }
  const page = [];
  let p = 0, y = o.firstY;
  rows.forEach((r, i) => {
    const startsRun = i === 0 || rows[i - 1].plot !== r.plot;
    const runH = runLen[i] * rowH;
    // The first row never forces a break: there is no page before it to break
    // from, and a run too tall for any page would otherwise start on a blank.
    if (i > 0 && ((startsRun && runLen[i] > 1 && y + runH > floor && freshY + runH <= floor)
                  || y + rowH > floor)) {
      p++; y = freshY;
    }
    page[i] = p;
    y += rowH;
  });
  return page;
}

/* PLOTS SHARED OUT OVER AS FEW PAGES AS THEY NEED, as evenly as they go:
   the fewest pages a plot-at-a-time fill takes, then the split of the runs
   over that many pages whose fullest page is the least full. A plot is
   never split, so a run longer than a page answers null and the caller
   falls back to payrollPlotPages. Pure: rows in, page per row out. */
function tpBalancedPages(rows, cap) {
  if (!(cap >= 1) || !rows.length) return null;
  const runs = [];
  rows.forEach((r, i) => {
    if (i && rows[i - 1].plot === r.plot) runs[runs.length - 1]++;
    else runs.push(1);
  });
  if (runs.some(n => n > cap)) return null;
  let k = 1, used = 0;
  runs.forEach(n => { if (used + n > cap) { k++; used = 0; } used += n; });
  // best[i][j]: least possible fullest page for the first i runs on j pages.
  const R = runs.length, pre = [0];
  runs.forEach(n => pre.push(pre[pre.length - 1] + n));
  const INF = 1e9, best = [], cut = [];
  for (let i = 0; i <= R; i++) { best.push(new Array(k + 1).fill(INF)); cut.push(new Array(k + 1).fill(0)); }
  best[0][0] = 0;
  for (let j = 1; j <= k; j++) {
    for (let i = 1; i <= R; i++) {
      for (let h = j - 1; h < i; h++) {
        const load = pre[i] - pre[h];
        if (load > cap || best[h][j - 1] >= INF) continue;
        const v = Math.max(best[h][j - 1], load);
        if (v < best[i][j]) { best[i][j] = v; cut[i][j] = h; }
      }
    }
  }
  if (best[R][k] >= INF) return null;
  const runPage = new Array(R);
  for (let j = k, i = R; j >= 1; j--) {
    const h = cut[i][j];
    for (let x = h; x < i; x++) runPage[x] = j - 1;
    i = h;
  }
  const page = []; let ri = -1;
  rows.forEach((r, i) => { if (!i || rows[i - 1].plot !== r.plot) ri++; page[i] = runPage[ri]; });
  return page;
}

/* Capacity, as a figure somebody can check.
   A plot's quantity divided among the people who worked it rarely comes out
   whole — 2,200 across three is 733.33 — and rounding it to 733 on screen
   made three workers' shares add up to 2,199 against a plot of 2,200. The
   missing one had nowhere to be and nothing to blame it on.
   Whole numbers still print whole; only a share that HAS a fraction shows
   it, to two places. Same rule in npayroll_script.js, which prices this —
   change one, change the other. */
function capFmt(v) {
  const n = Number(v || 0);
  if (!n) return '—';
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r)
    ? r.toLocaleString(USAGE_LOCALE)
    : r.toLocaleString(USAGE_LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/* Capacity each worker earned on one work type: every ticked row hands its
   plot capacity out equally among the workers ticked on it. Same arithmetic
   the on-screen table uses, pulled out so the PDF can run it for all four
   work types at once. */
function payrollTotalsFor(type) {
  const n = getNursery(), m = getMonth();
  resolveWorkers();                      // the month decides who has a column
  const wk = maintSheetWorkers(n, m, type);
  const store = payrollData[payrollKey(n, m, type)] || {};
  const perWorker = {}; wk.forEach(w => perWorker[w] = 0);
  let capTotal = 0;
  payrollRowsFor(type).forEach(r => {
    const cells = store[r.id] || {};
    const cap = recQty(r).value || 0;
    capTotal += cap;
    const ticked = wk.filter(w => cells[w]);
    if (!ticked.length) return;
    const share = cap / ticked.length;
    ticked.forEach(w => { perWorker[w] += share; });
  });
  return { perWorker, capTotal };
}

/* The sheet, then the sections of the jobs the office added under it. */
function renderPayroll() {
  _renderPayrollBody();
  try { renderCustomSections(); } catch (e) { console.warn('[maint] added-job sections:', e); }
  try { renderLoadingIncentive(); } catch (e) { console.warn('[maint] loading incentive:', e); }
}
function _renderPayrollBody() {
  const tbl = document.getElementById('payroll-table');
  if (!tbl) return;
  { const w = tbl.closest('.tbl-wrap'); if (w) w.classList.remove('ls-freeze'); }
  /* A MAIN NURSERY JOB NEVER DRAWS UNDER THE PRE NURSERY. The circles already
     follow the side bar when a job is picked, but a sheet drawn while the
     nursery on the row is still Pre Nursery read "Pre Nursery — Nov 2026"
     over Weeding, Manuring and the rest. Asked again here, on every draw, so
     no path into the sheet can skip it. */
  syncJobNurseries();
  _syncMaintPrintBtn();
  /* The Hyplug table is only drawn by the Pre Nursery sheet; any other sheet
     must not carry it. */
  const hyWrap = document.getElementById('sp-hy-wrap');
  if (hyWrap) hyWrap.remove();
  /* Culling Monitoring's own buttons below the table; every other view
     leaves it empty. */
  const extra = document.getElementById('payroll-extra');
  if (extra) extra.innerHTML = '';
  /* Seed Planting's names bar above the table; every other view leaves it
     empty. */
  const namesBar = document.getElementById('payroll-names');
  if (namesBar) namesBar.innerHTML = '';
  /* The strip and the paint, BEFORE the four early returns below — every one
     of the eight sheets carries them, and a strip on one sheet is a strip
     that lies about the other seven.

     THE PAINT IS NOT THE GATE. `.wr-shut` greys what can no longer be
     pressed and takes the pointer off it; `wrAllows()` inside each handler
     is what actually refuses, because a class cannot stop the keyboard and
     cannot stop a call — which this codebase has a heading about. */
  /* Mata Malam: who guarded, when and where. No verify strip, no ticks, no
     download: nothing on it is paid or locked here. */
  if (_payrollView === 'mata_malam') {
    const vb = document.getElementById('vb-workrec');
    if (vb) { vb.className = 'verify-bar'; vb.innerHTML = ''; }
    tbl.classList.remove('wr-shut');
    const line = document.getElementById('payroll-form-line');
    if (line) line.textContent = `${t('tab.nightWatch')} (${NURSERY_NAMES[getNursery()] || getNursery()}) — ${t('pay.month')} ${getMonth()}`;
    const hint = document.getElementById('payroll-hint');
    if (hint) { hint.textContent = ''; hint.classList.remove('pay-hint-warn'); }
    const off = document.getElementById('payroll-offreg');
    if (off) off.style.display = 'none';
    if (typeof renderWatchmanActivity === 'function') renderWatchmanActivity();
    return;
  }
  try {
    renderWorkRecVerify();
    const shut = workRecLocked(_payrollView);
    [tbl, extra, namesBar].forEach(el => { if (el) el.classList.toggle('wr-shut', shut); });
  } catch (e) { console.warn('[maint] worker record verify strip:', e); }
  if (_payrollView === 'loading_seedlings') { renderLoadingSeedlingsPayroll(); return; }
  if (_payrollView === 'transplanting')     { renderTransplantingPayroll(); return; }
  if (_payrollView === 'cull_incentive')    { renderCullIncentivePayroll(); return; }
  if (SP_VIEWS[_payrollView])               { renderSeedPlantingPayroll(); return; }
  { const cj = customJob(_payrollView); if (cj) { renderCustomJobPage(cj); return; } }
  resolveWorkers();                      // the month decides who has a column
  const n = getNursery(), m = getMonth();
  const cfg = PAYROLL_TYPES[_payrollView];
  const line = document.getElementById('payroll-form-line');
  if (line) line.textContent = `${t('pay.form')} (${NURSERY_NAMES[n]}) — ${t('pay.month')} ${m}`;
  /* Where these names came from, said out loud either way.
     Linked, it names the Worker System so an amendment is made in the right
     place. NOT linked, it says so — and that is the half that was missing.
     A nursery whose register read failed, or whose workers are filed under a
     section this page does not recognise, or none of whom count as general
     workers, falls back to this module's own old list. The sheet then looks
     completely normal while showing names the Worker System has never heard
     of, and every explanation for it is invisible. */
  const hint = document.getElementById('payroll-hint');
  if (hint) {
    hint.textContent = t('pay.tickHint') + ' '
      + (isLinked(n) ? t('pay.linkedNote')
                     : t('pay.notLinkedNote', { nursery: NURSERY_NAMES[n] })
                       + (_linkErr ? ' ' + t('pay.notLinkedWhy', { why: _linkErr }) : ''));
    hint.classList.toggle('pay-hint-warn', !isLinked(n));
  }

  const wk = maintSheetWorkers(n, m, _payrollView);
  const rows = payrollRows();
  const store = payrollData[payrollKey(n, m, _payrollView)] || {};

  /* Somebody ticked this month who is no longer a general worker of this
     nursery — renamed, moved or deactivated on the register. Their ticks are
     still in the database but no longer have a column, so their capacity has
     dropped out of the totals. Say so rather than let a figure change
     silently. */
  const off = document.getElementById('payroll-offreg');
  if (off) {
    const known = new Set(wk);
    const gone = [...new Set(Object.values(store).flatMap(c =>
      Object.keys(c || {}).filter(name => c[name] && !known.has(name))))].sort();
    /* And the other direction: a name the FIELD credited that never found a
       column, so there was no tick to lose in the first place. See
       applyFieldRecords — it is a worker's share of a plot going missing, and
       it belongs on the sheet the share was supposed to land on. */
    const nofit = (_fieldUnmatched[`${n}_${m}`] || []).filter((x) => !known.has(x));
    const lines = [];
    const unpaired = _fieldUnpaired[`${n}_${m}`] || [];
    if (gone.length)  lines.push(`${t('pay.offRegister')} ${gone.map(x => _nameWithReason(n, x)).join('; ')}`);
    if (nofit.length) lines.push(`${t('pay.fieldNoColumn')} ${nofit.map(x => _nameWithReason(n, x)).join('; ')}`);
    if (unpaired.length) lines.push(`${t('pay.unpaired')} ${unpaired.join(', ')}`);
    const saveErr = _payrollSaveErr[payrollKey(n, m, _payrollView)];
    if (saveErr) lines.push(`${t('pay.saveFailed')} ${saveErr}`);
    off.style.display = lines.length ? 'block' : 'none';
    off.textContent = lines.join('\n');
    off.style.whiteSpace = 'pre-line';
  }

  if (!wk.length) {
    tbl.innerHTML = `<tbody><tr><td style="padding:2rem;text-align:center;color:var(--text-faint);font-size:13px;">${t('pay.noWorkers')}</td></tr></tbody>`;
    return;
  }

  // Column headers are capped at their own width so a long label (a worker's
  // full name, "Capacity per worker") wraps onto a second line instead of
  // stretching the column — the table is width:max-content, so without the
  // cap the widest header decides the column width.
  const payTh = (txt, w, cls) =>
    `<th class="${cls || ''}" style="min-width:${w}px;"><div class="th-wrap" style="max-width:${w}px;">${txt}</div></th>`;
  let h = `<thead>
    <tr><th class="wk-th" colspan="${3 + wk.length + 1}">${t(cfg.label)}</th></tr>
    <tr>
      ${payTh(t('pay.date'), 92)}
      ${payTh(t('pay.plot'), 64)}
      ${payTh(t('pay.plotCap'), 108)}
      ${wk.map(w => payTh(w, 108)).join('')}
      ${payTh(t('pay.perWorker'), 112)}
    </tr></thead><tbody>`;

  const totals = {}; wk.forEach(w => totals[w] = 0);   // capacity earned per worker
  let capTotal = 0;

  if (!rows.length) {
    h += `<tr><td colspan="${3 + wk.length + 1}" style="padding:1.6rem;text-align:center;color:var(--text-faint);">${t('pay.noRows')}</td></tr>`;
  } else {
    rows.forEach(r => {
      const cells = store[r.id] || {};
      /* NO DATE, NO CAPACITY, NO TICK. A record with no work date has not
         happened yet, so its capacity is nought and nobody can be ticked
         for it. The office asked for it on this sheet. */
      const undated = !r.tarikh || r.tarikh === '-';
      // Date and plot capacity come straight from the work record.
      // Plot capacity follows the record's Quantity, linked or keyed.
      const cap    = undated ? 0 : (recQty(r).value || 0);
      const ticked = wk.filter(w => cells[w]);
      const share  = ticked.length ? cap / ticked.length : 0;   // capacity / ticks
      ticked.forEach(w => { totals[w] += share; });
      capTotal += cap;
      /* CHECKED LOCKS THE CAPACITY AND NOT THE CREW. A checked row's figure
         is frozen -- that is what Checked is for -- and WHO DID THE WORK goes
         on being keyable, because that is a fact about the day somebody may
         have got wrong and this sheet is the only place it is recorded.
         The office asked for it in one line: "这边lock的只有capacity 但是是
         哪一个工人做的 还是可以改". So no lock class and no refusal here. */
      h += `<tr>
        <td style="font-weight:600;white-space:nowrap;">${_tarikhDisplay(r.tarikh)}</td>
        <td class="plot-td">${r.plot}</td>
        <td>${cap ? cap.toLocaleString() : '—'}</td>
        ${wk.map(w => undated
          ? `<td class="check-td no-date" title="No work date yet — key the date before ticking" style="cursor:default;opacity:.4;"></td>`
          : `<td class="check-td${cells[w] ? ' ticked' : ''}" onclick="togglePayrollTick(${r.id},'${String(w).replace(/'/g, "\\'")}')" title="${w}"></td>`).join('')}
        <td style="font-weight:700;">${capFmt(share)}</td>
      </tr>`;
    });
  }

  // Total capacity = the sum of every worker's earned capacity.
  const grand = wk.reduce((sum, w) => sum + totals[w], 0);
  // Capacity only. Money lives in the Nursery Payroll, which reads
  // this record and prices it — keeping one sheet for what was done and
  // another for what it pays.
  h += `</tbody><tfoot>
    <tr class="jumlah-tr">
      <td class="th-left">${t('pay.totalCap')}</td><td></td>
      <td>${capTotal ? capTotal.toLocaleString() : '—'}</td>
      ${wk.map(w => `<td>${capFmt(totals[w])}</td>`).join('')}
      <td>${capFmt(grand)}</td></tr>
  </tfoot>`;
  tbl.innerHTML = h;
}

/* A CHECKED ROW IS STILL TICKABLE, and that is the office's decision.

   It was not for a month. The reasoning was that a row's capacity is split
   among the workers ticked on it, so moving a tick moves what the others are
   paid while the row's own figure does not budge -- freeze one and leave the
   other open and you have settled half of it. True as far as it goes, and it
   was never asked for: the Checked lock the office DID ask for is on the
   capacity. They said so when they met the refusal: "这边lock的只有capacity
   但是是哪一个工人做的 还是可以改".

   And they are right about what the two things ARE. The quantity is a figure
   the ledger goes on moving, which is the whole reason Checked writes it down
   (qtyFrozen). WHO DID THE WORK is a fact about a morning, recorded nowhere
   else in this system -- so a wrong name has one place to be put right, and
   making that place refuse means unticking a settled row to correct a
   spelling. The office reads the claim and signs it; they are the ones who
   find the wrong name, and they must be able to fix it where they find it.

   WHAT THE FIELD SYNC DOES IS A DIFFERENT QUESTION and is unchanged -- see
   syncTicks. A person pressing a cell is the thing that was asked for; a page
   load quietly re-writing an agreed row is not a person. */

/* ══ VERIFY & LOCK, ON THE WORKER RECORD ITSELF ═══════════════════════════
   The office asked for it in four words — 加一个verified and lock 按钮 —
   standing on the P & D sheet for UNN 2.

   WHAT IT SIGNS IS THE RECORD, WHICH IS NOT WHAT THE CLAIM SIGNS. The
   payroll module has had a verify strip for months and it closes the CLAIM:
   `maint` in its LOCK_SHEETS freezes what the claim shows (buildMaintSnapshot)
   and says so in its own words — *"Worker Record stays exactly as editable as
   it always was; this is the claim choosing to stop listening to it."* So the
   money was protected and the record underneath it was not: anybody could go
   on moving ticks on a month somebody had signed, and nothing on this screen
   said a word.

   SO IT IS ITS OWN SIGNATURE, under its own key, and the two stay apart on
   purpose. They are two acts, usually in this order: the nursery agrees who
   did the work, then the office agrees the money. A button here that wrote
   the payroll's own `maint` row would write a THINNER one — that row carries
   a snapshot this page has no rates or adjustments to build — and two buttons
   writing one row with different consequences is the fault this codebase has
   a heading about.

   sheet = `workrec:<job>`, scope = the NURSERY. Both columns used for what
   they mean, and the key is PER JOB rather than per nursery because the
   office signs the sheet in front of them: a press on P & D that also shut
   Transplanting would shut work they have not finished keying. One press per
   sheet, and the strip names the sheet it is about.

   IT IS ONLY EVER ITS OWN VERIFICATION — `verificationOf`, never
   `isSheetLocked`. The payroll MONTH lock auto-shuts on the 2nd of the
   following month, so reading that here would have turned every Worker
   Record sheet for October read-only the morning this shipped, which is a
   change nobody asked for. The month lock is about the money being settled;
   correcting who did the work is a thing the office goes on doing, and the
   Checked rule one block up is the whole argument for that.

   NOTHING TO RUN IN THE DATABASE. `mjmnpayroll_verifications.sheet` is plain
   TEXT with no CHECK constraint (RUN_ME_npayroll_locks.sql), so a new sheet
   name needs nothing — the same thing that was true when `seedplant` was
   added. Re-opening the month on Lock Controls still takes these rows with
   it, because that screen deletes every verification of the month. */
const WORKREC_PREFIX = 'workrec:';
const workRecSheet = (job) => WORKREC_PREFIX + (job || _payrollView);
/* The nursery the sheet is about. After the job-scope setting it is always
   one the circles are offering, so there is no second rule here. */
const workRecScope = () => getNursery();
/* A MONTH IS A LABEL ON ONE SCREEN AND A KEY ON THE NEXT, and this is the
   seam. Everything on this page works in the LABEL — `getMonth()` answers
   "Nov 2026", which is what `nops_maint_payroll.month` is keyed on — and
   the payroll lock works in "YYYY-MM" throughout, which is what
   `mjmnpayroll_verifications.month` holds and what the payroll's own strip
   writes. Handing the label to the lock stores a row the payroll module can
   never find, which is exactly what the first version of this did: it
   verified, said nothing, and the sheet stayed open. The hidden
   `#global-month` input IS the key, and `_cullYm()` has read it that way
   since Culling Monitoring was written. */
const workRecYm = () => {
  const el = document.getElementById('global-month');
  return (el && el.value) || '';
};

function workRecLockRow(job) {
  if (typeof MJMPayrollLock === 'undefined' || !MJMPayrollLock.ready()) return null;
  const ym = workRecYm();
  if (!ym) return null;
  return MJMPayrollLock.verificationOf(ym, workRecSheet(job), workRecScope());
}
function workRecLocked(job) { return !!workRecLockRow(job); }

/* WHOEVER IS SIGNING, and it is the page's OWN answer. The first version
   read a global `userEmail`, which THIS PAGE HAS NEVER HAD — it is only
   ever read defensively here, so every signature went in as NULL and the
   strip could not name anybody. `_signingAs()` is the house rule a few
   hundred lines down and `window.currentUserEmail` is what the Checked
   ticks prefer, so this asks the two in that order and nothing else.
   Nothing resolving stores NOTHING, never a word standing in for a person:
   see _wrSignedBy. */
function _wrSigner() {
  return (typeof window !== 'undefined' && window.currentUserEmail)
      || (typeof _signingAs === 'function' && _signingAs())
      || null;
}

/* WHO AND WHEN, AND NO STAND-IN FOR EITHER. Three sentences said "verified
   by somebody" where the name would not resolve, and the office took it off
   in two words: 不要放somebody. They are right — the NAME is the one thing
   a signature carries that nothing else on the strip does, and a word
   standing where it belongs reads as a person whose name nobody wrote down.
   A row verified before the signer above was fixed carries no name at all
   and never will, so what is honest is to say what IS known and stop.

   ONE helper, because the sentence is said in three places — the refusal,
   the strip and the Unlock confirm — and three wordings for one fact is how
   they drift. */
function _wrSignedBy(v) {
  const who  = (v && _maintWho(v.verified_by)) || '';
  const when = (v && _maintWhen(v.verified_at)) || '';
  if (who && when) return `verified by ${who} on ${when}`;
  if (who)  return `verified by ${who}`;
  if (when) return `verified on ${when}`;
  return 'verified';
}

/* Refuse a write and SAY WHAT SHUT IT. A message that only says "locked"
   leaves somebody hunting for a switch; the Unlock button is on the strip
   right above the table they are looking at. */
function wrAllows(job) {
  const v = workRecLockRow(job);
  if (!v) return true;
  alert(`${jobLabel(job || _payrollView)} for ${NURSERY_NAMES[workRecScope()] || workRecScope()}, `
      + `${getMonth()} was ${_wrSignedBy(v)}, so this sheet is closed.\n\n`
      + 'Press Unlock on the strip above the table to open it again.');
  return false;
}

/* The two ticks this asks for, read the way the Module Assess Control screen writes
   them — `effectiveActions` in shared_module_access.js, which is what
   maySetting() above already obeys and says at length why.

   `fallbackTo` is the half that matters on the day this ships: a row the
   office saved before these keys existed carries neither, and reading an
   absent key as OFF would take the button away from everybody who has one.
   What they ANSWERED is the Worker Record tick — until now, whoever could
   tick the sheet could change anything on it — so that is what is read
   until somebody saves the row again. It is declared on the action in
   nursery_ops_user_access.html as well, and the test holds the two
   together. */
/* ── WHO MAY DO WHAT on this page ─────────────────────────────────────────
   The Module Assess Control screen (nursery_ops_user_access.html) lays the
   page out in FOUR SECTIONS, each with an Open tick, then its EDIT ticks,
   then its APPROVE ticks. This table is that list, read the same way the
   screen reads it (effectiveActions in shared_module_access.js), and
   tests/maintenance_access_has_four_sections.cjs holds the two together.

   - `fb`  the tick read while a saved row has no answer for this one: the
           tick that governed the button before it was split out. FOLLOWED,
           so a fallback that is itself split out still reaches an answer.
   - `admin` with no saved row at all, only a module admin has it (the
           Setting ticks), which is `adminOnly` on the screen.
   - `sec` the section's own Open tick. A closed section closes every tick
           in it, which the screen draws by greying them.

   No saved row at all is nobody having been asked, so the module level
   decides, exactly as before any of these ticks existed. */
const MAINT_ACT_RULE = {
  open_record:      { fb: 'view' },
  add_record:       { sec: 'open_record' },
  edit_submission:  { sec: 'open_record',   fb: 'add_record' },
  merge_record:     { sec: 'open_record',   fb: 'approve' },
  check_record:     { sec: 'open_record',   fb: 'view' },
  approve:          { sec: 'open_record',   fb: 'view' },
  open_schedule:    { fb: 'view' },
  tick_schedule:    { sec: 'open_schedule' },
  publish_schedule: { sec: 'open_schedule', fb: 'tick_schedule' },
  open_activity:    { fb: 'view' },
  worker_record:    { sec: 'open_activity' },
  tp_crew:          { sec: 'open_activity', fb: 'worker_record' },
  seed_planting:    { sec: 'open_activity', fb: 'worker_record' },
  cull_edit:        { sec: 'open_activity', fb: 'worker_record' },
  custom_rows:      { sec: 'open_activity', fb: 'worker_record' },
  check_activity:   { sec: 'open_activity', fb: 'view' },
  verify:           { sec: 'open_activity', fb: 'worker_record' },
  unverify:         { sec: 'open_activity', fb: 'worker_record' },
  setting:          { admin: true },
  set_plots:        { sec: 'setting', admin: true, fb: 'setting' },
  set_chemicals:    { sec: 'setting', admin: true, fb: 'setting' },
  set_job_scope:    { sec: 'setting', admin: true, fb: 'setting' },
  set_add_job:      { sec: 'setting', admin: true, fb: 'setting' },
  set_tp_date:      { sec: 'setting', admin: true, fb: 'setting' },
  set_crew:         { sec: 'setting', admin: true, fb: 'setting' },
  set_cull_rule:    { sec: 'setting', admin: true, fb: 'setting' }
};
/* What a refusal names, so it points at the tick to ask for. */
const MAINT_ACT_LABEL = {
  open_record: 'Open Work Record', add_record: 'Add, edit & delete work records',
  edit_submission: 'Edit & delete sent-back submissions', merge_record: 'Drag & merge a record onto its round',
  check_record: 'Check & uncheck a record', approve: 'Approve a sent-back submission',
  open_schedule: 'Open Work Schedule', tick_schedule: 'Tick & save the schedule (draft)',
  publish_schedule: 'Publish the schedule', open_activity: 'Open Worker Activity',
  worker_record: 'Tick workers on a sheet', tp_crew: 'Edit a transplanting crew',
  seed_planting: 'Seed Planting & Hyplug', cull_edit: 'Culling Monitoring: add & remove plots',
  custom_rows: 'Rows of an added job', check_activity: 'Check & uncheck a row',
  verify: 'Verify & lock a sheet', unverify: 'Unlock a verified sheet',
  setting: 'Open Setting', set_plots: 'Plot capacity', set_chemicals: 'Chemical & fertiliser lists',
  set_job_scope: 'Where each job is done', set_add_job: 'Add & remove a job',
  set_tp_date: 'Transplanting date', set_crew: 'Worker list for each job',
  set_cull_rule: 'Culling Monitoring rule'
};
function _maintActs() {
  try {
    const p = (typeof MJMAccess !== 'undefined' && MJMAccess.permissions
               && MJMAccess.permissions()) || null;
    const acts = p && p.nursery_ops_actions && p.nursery_ops_actions.maintenance;
    return (acts && typeof acts === 'object' && !Array.isArray(acts)) ? acts : null;
  } catch (_) { return null; }
}
function mayDo(key) {
  const rule = MAINT_ACT_RULE[key];
  if (!rule) return false;
  const acts = _maintActs();
  if (acts) {
    if (!acts.view) return false;
    if (rule.sec && !mayDo(rule.sec)) return false;
    let k = key, n = 0;
    while (!(k in acts) && MAINT_ACT_RULE[k] && MAINT_ACT_RULE[k].fb && n++ < 8) k = MAINT_ACT_RULE[k].fb;
    return k === 'view' ? true : !!acts[k];
  }
  return rule.admin ? isNopsAdmin : (isNopsAdmin || _nopsLevel() !== 'none');
}
/* The gate. Asked at the WRITE, because a button drawn before somebody's
   access changed is still sitting on the screen and a hidden button is a
   paint, not a gate. It says which tick would open it. */
function needDo(key) {
  if (mayDo(key)) return true;
  alert(`This is not open to you.\n\nAsk an admin to tick "${MAINT_ACT_LABEL[key] || key}" `
      + 'for you on Module Assess Control.');
  return false;
}
/* Kept for the callers that already ask it; the rule table carries the
   fallbacks they used to pass. */
function mayMaintAct(key) { return mayDo(key); }
function _nopsLevel() {
  try {
    const p = (typeof MJMAccess !== 'undefined' && MJMAccess.permissions
               && MJMAccess.permissions()) || null;
    return (p && p.modules && p.modules.nursery_ops) || 'none';
  } catch (_) { return 'none'; }
}

/* ── The strip above the sheet ────────────────────────────────────────────
   Drawn on every render of Worker Activity, because the job, the nursery
   and the month all change what it is answering about. Three states, and
   the shape is the payroll's own `renderVerifyBar` so one office reading
   both screens does not have to learn it twice. */
function renderWorkRecVerify() {
  const el = document.getElementById('vb-workrec');
  if (!el) return;
  if (typeof MJMPayrollLock === 'undefined' || !MJMPayrollLock.ready()) {
    /* Not set up, or a read that failed. Nothing is drawn and nothing is
       locked — the same fail-open the lock module promises in its header,
       and the reason a load error cannot shut a nursery out of its own
       record. */
    el.className = 'verify-bar'; el.innerHTML = ''; return;
  }
  const job = _payrollView;
  const v   = workRecLockRow(job);
  const what = `${esc(jobLabel(job))} · ${esc(NURSERY_NAMES[workRecScope()] || workRecScope())}`
             + ` · ${esc(getMonth())}`;
  if (v) {
    el.className = 'verify-bar verify-done';
    /* A cell is DROPPED where there is nothing in it, rather than filled
       with a word or a dash. The strip has already said what is verified;
       an empty slot says nobody wrote the name down, which is the truth,
       and "somebody" said it was a person this screen could name.

       THE NAME CARRIES ITS OWN "by", because a name on its own is not a
       sentence — the office read the bare one and said what it should say:
       *by Esther*. The two sit in ONE span, or the strip's 10px gap opens
       between the word and the person it belongs to, and only the NAME is
       set heavy: that is what somebody is reading the cell for. */
    const who = _maintWho(v.verified_by), when = _maintWhen(v.verified_at);
    el.innerHTML = `<span>✔ Verified — ${what}</span>`
      + `<span class="vb-spacer"></span>`
      + (who  ? `<span>by <span class="vb-who">${esc(who)}</span></span>` : '')
      + (when ? `<span>${esc(when)}</span>` : '')
      + (mayMaintAct('unverify', 'worker_record')
          ? `<button class="btn btn-sm" style="margin-left:10px;"
               onclick="unverifyWorkRec()">↺ Unlock</button>` : '');
    return;
  }
  el.className = 'verify-bar verify-open';
  el.innerHTML = `<span class="vb-spacer"></span>`
    + (mayMaintAct('verify', 'worker_record')
        ? `<button class="btn btn-primary btn-sm" onclick="verifyWorkRec()">✔ Verify &amp; lock</button>`
        : `<span>Verifying needs the Verify tick on Nursery Maintenance in Module Assess Control.</span>`);
}

/* The permission is asked AGAIN here: a button drawn before somebody's
   access changed is still sitting on the screen. */
async function verifyWorkRec() {
  const job = _payrollView;
  if (!mayMaintAct('verify', 'worker_record')) {
    alert('You do not have permission to verify this sheet.\n\n'
        + 'Ask an admin to tick Verify on Nursery Maintenance in Module Assess Control.');
    return;
  }
  if (typeof MJMPayrollLock === 'undefined' || !MJMPayrollLock.ready()) {
    alert('The payroll lock tables could not be read, so nothing can be verified.\n\n'
        + 'Run shared/RUN_ME_npayroll_locks.sql in the Supabase SQL Editor if this is new.');
    return;
  }
  const n = workRecScope();
  if (!confirm(`Verify ${jobLabel(job)} for ${NURSERY_NAMES[n] || n}, ${getMonth()}?\n\n`
             + 'It locks straight away: the ticks and the figures on this sheet cannot be '
             + 'changed after that. Press Unlock on the strip to take it back.\n\n'
             + 'This signs the RECORD. The salary claim is signed separately, on the payroll.')) return;
  const error = await MJMPayrollLock.verify(_supabase, workRecYm(), workRecSheet(job), n,
                                            _wrSigner(), null);
  if (error) { alert('Could not verify — ' + (error.message || 'try again')); return; }
  renderPayroll();
}

/* Taking one sheet's signature back. Its own tick, for the reason the
   payroll's own Unlock has one: being trusted to say a sheet is right is
   not the same as being trusted to unsay it. */
async function unverifyWorkRec() {
  const job = _payrollView;
  if (!mayMaintAct('unverify', 'worker_record')) {
    alert('You do not have permission to unlock this sheet.\n\n'
        + 'Ask an admin to tick Unlock on Nursery Maintenance in Module Assess Control.');
    return;
  }
  const v = workRecLockRow(job);
  if (!v) { renderPayroll(); return; }
  const n = workRecScope();
  if (!confirm(`Unlock ${jobLabel(job)} for ${NURSERY_NAMES[n] || n}, ${getMonth()}?\n\n`
             + `It was ${_wrSignedBy(v)}.\n\n`
             + 'The sheet becomes editable again and will have to be verified a second time.')) return;
  const error = await MJMPayrollLock.unverify(_supabase, workRecYm(), workRecSheet(job), v.scope || '');
  if (error) { alert('Could not unlock — ' + (error.message || 'try again')); return; }
  renderPayroll();
}

/* Tick / untick a worker on a payroll row. */
function togglePayrollTick(recId, worker) {
  if (!wrAllows(_payrollView)) return;
  /* No work date, no tick — the same rule the sheet draws. */
  const rr = (records || []).find(x => x.id === recId);
  if (rr && (!rr.tarikh || rr.tarikh === '-')) return;
  const n = getNursery(), m = getMonth();
  const k = payrollKey(n, m, _payrollView);
  if (!payrollData[k]) payrollData[k] = {};
  if (!payrollData[k][recId]) payrollData[k][recId] = {};
  if (payrollData[k][recId][worker]) delete payrollData[k][recId][worker];
  else payrollData[k][recId][worker] = 1;
  renderPayroll();
  persistPayroll(n, m, _payrollView);
}

function persistPayroll(n, m, type) {
  if (!_supabase || !_dbReady) return;
  const k = payrollKey(n, m, type);
  clearTimeout(_payrollSaveTimers[k]);
  _payrollSaveTimers[k] = setTimeout(() => {
    delete _payrollSaveTimers[k];
    _supabase.from('nops_maint_payroll')
      .upsert({ nursery: n, month: m, work_type: type,
                data: payrollData[k] || {},
                updated_at: new Date().toISOString() }, { onConflict: 'nursery,month,work_type' })
      .then(({ error }) => {
        if (!error) { delete _payrollSaveErr[k]; return; }
        /* A tick that did not save is a worker who does not get paid, and a
           console warning is not where anybody would look for that. */
        console.warn('[maint] payroll save failed:', error.message);
        _payrollSaveErr[k] = error.message;
        try { renderPayroll(); } catch (_) {}
      });
  }, 400);
}
/* Sheets whose last save was refused, so the screen can say so. */
let _payrollSaveErr = {};

/* ── LOADING SEEDLINGS — a 5th Worker Record sheet, sourced from DOs ──

   The other four sheets are built from nops_maint_field_records, one row
   per scheduled round, and payroll ticks live in nops_maint_payroll
   because the record's own figure (Checked) is a separate freeze from
   who-was-ticked. A Delivery Order has no round, no schedule and no
   Checked figure to freeze a SEPARATE tick table against — total_qty IS
   the measured fact, not a live-ledger formula — so the single source of
   truth for the tick is the DO row itself
   (shared_do_records.worked_by_by_nursery),
   written directly by both this screen and the DO Signing phone app.
   Reusing payrollRowsFor/renderPayroll's `records`-shaped rows here would
   mean inventing fake plot/jenis/checked fields for something that is
   not one — this sheet is deliberately a parallel, independent path
   rather than bent to fit the other four's shape. */

const DO_NOT_CANCELLED = '("Cancelled")';
let _doRecordsCache = {};   // `${nursery}_${month}` -> shared_do_records rows
let _doRecordsLoading = {}; // `${nursery}_${month}` -> bool
let _doRecordsErr = {};     // `${nursery}_${month}` -> message

function _doPayrollKey(n, m) { return `${n}_${m}`; }

// shared_do_records has no worker-tick save debounce of its own yet —
// one timer per DO row, same reasoning payrollKey's own comment gives for
// one timer per sheet: a shared timer would cancel an in-flight save for
// a different DO the moment a second row is ticked.
let _doSaveTimers = {};

async function loadDoRecordsForPayroll(n, m) {
  if (!_supabase) return;
  const key = _doPayrollKey(n, m);
  const input = monthLabelToInput(m); // "Sep 2026" -> "2026-09"
  if (!input) return;
  const [y, mo] = input.split('-').map(Number);
  const start = `${input}-01`;
  const endDate = new Date(y, mo, 0); // day 0 of next month = last day of this one
  const end = `${input}-${String(endDate.getDate()).padStart(2, '0')}`;

  _doRecordsLoading[key] = true;
  _doRecordsErr[key] = '';
  renderPayroll();

  // Once per page: the Seedling Stock plot index the DO lines resolve
  // through (see _doQtyForNursery). Soft — loadAll hands back what it
  // could read, and with nothing at all the base index still covers every
  // ordinary plot while NURSERY_PLOTS stays the fallback.
  if (!_doPlotIndex) {
    const extra = await MJMMaintPlots.loadAll(_supabase).then(r => r, () => ({}));
    _doPlotIndex = MJMMaintPlots.index(extra);
  }

  const { data, error } = await _supabase
    .from('shared_do_records')
    .select('id, do_number, al_number, delivery_date, total_qty, remark, status, plot_1, plot_2, plot_3, plot_4, plot_5, qty_1, qty_2, qty_3, qty_4, qty_5, worked_by_by_nursery')
    .gte('delivery_date', start)
    .lte('delivery_date', end)
    .not('status', 'in', DO_NOT_CANCELLED)
    .order('delivery_date', { ascending: true });

  _doRecordsLoading[key] = false;
  if (error) {
    _doRecordsErr[key] = error.message;
    renderPayroll();
    return;
  }
  _doRecordsCache[key] = data || [];
  renderPayroll();
}

/* A DO counts as loading work only when it is a real customer collection.
   A CAL- DO is a stock correction — no lorry was loaded — and a DO
   cancelled through its remark ([CANCELLED]) is as cancelled as one whose
   status says so. August 2026 carried 110 CAL- lines (125,110 seedlings)
   that this sheet counted and the Nursery Report's Sales Listing rightly
   did not, so the two totals could never tally.

   SHARED RULE — the Sales Listing (runSalesListing in
   operation/operation_reports.html) and the payroll claim's own copy
   (_doIsLoadingWork in npayroll/npayroll_script.js) apply the same line
   rule. Change one, change the others. */
function _doIsLoadingWork(d) {
  if (!d) return false;
  if (d.status === 'Cancelled' || (d.remark && d.remark.includes('[CANCELLED]'))) return false;
  if (/^CAL-/i.test(d.do_number || '')) return false;
  return true;
}

/* The qty a DO contributed to ONE nursery — a DO's five item rows can span
   more than one, same reasoning DoSigning.jsx's own nurseriesOfDO carries
   (see Mobile repo).

   THE PLOT RESOLVES THROUGH SEEDLING STOCK, not through this page's own
   schedule list. NURSERY_PLOTS is the schedule's rows — base plus custom
   plus whatever earned a capacity — and a DO regularly collects off a
   plot the schedule never drew: a "-R" transfer plot is made by a
   3rd-culling transfer and joins no schedule until somebody keys a
   capacity for it. Matched against NURSERY_PLOTS alone, those DO lines
   read as no nursery's and the sheet ran short of the Nursery Report's
   Sales Listing by exactly the -R collections (Oct 2026: 85 + 418 + 557
   seedlings across the three nurseries). shared_plots is where the
   office says whose plot it is — the same table the Sales Listing maps
   its lines with and the same index the payroll claim already resolves
   through (maintDoQtyForNursery in npayroll_script.js, via
   MJMMaintPlots.loadAll) — so all three screens give one total. The
   page's own list stays as the fallback for a plot Seedling Stock does
   not know.

   A single-line DO whose per-line qty was never keyed reads the DO's own
   total instead — the same fallback the Sales Listing and the batch
   report's Sales figure use, so a DO keyed that way is the same loading
   work on every screen. */
let _doPlotIndex = null; // plotKey -> nursery code, set by loadDoRecordsForPayroll
function _doQtyForNursery(d, n) {
  const plots = new Set(NURSERY_PLOTS[n] || []);
  let filled = 0;
  for (let i = 1; i <= 5; i++) if (String(d[`plot_${i}`] || '').trim()) filled++;
  let qty = 0;
  for (let i = 1; i <= 5; i++) {
    const plot = d[`plot_${i}`];
    if (!plot) continue;
    const owner = _doPlotIndex ? MJMMaintPlots.nurseryOfPlot(plot, _doPlotIndex) : null;
    if (owner ? owner !== n : !plots.has(plot)) continue;
    let q = Number(d[`qty_${i}`]) || 0;
    if (!q && filled === 1) q = Number(d.total_qty) || 0;
    qty += q;
  }
  return qty;
}

/* Each item line with the nursery its plot is in, by the same resolution
   _doQtyForNursery uses -- what MJMMaintPlots.doLoaderQty divides between
   the gangs ticked on the DO. */
function _doLines(d) {
  let filled = 0;
  for (let i = 1; i <= 5; i++) if (String(d[`plot_${i}`] || '').trim()) filled++;
  const out = [];
  for (let i = 1; i <= 5; i++) {
    const plot = d[`plot_${i}`];
    if (!plot) continue;
    let owner = _doPlotIndex ? MJMMaintPlots.nurseryOfPlot(plot, _doPlotIndex) : null;
    if (!owner) owner = Object.keys(NURSERY_PLOTS).find(k => (NURSERY_PLOTS[k] || []).includes(plot)) || null;
    let q = Number(d[`qty_${i}`]) || 0;
    if (!q && filled === 1) q = Number(d.total_qty) || 0;
    out.push({ nursery: owner, qty: q });
  }
  return out;
}

/* WHICH NURSERY THE SEEDLINGS CAME OUT OF, read off the DO own plots --
   the office asked for it beside the DO number on Loading Seedlings. The
   sheet itself is the GANG that loaded (see below), so a UNN 2 DO carried
   by the UNN 1 gang sits on the UNN 1 sheet; this column is what says the
   plot was UNN 2. A DO drawn from two nurseries names both, in the order
   the nurseries are listed; a plot nothing can place reads a dash. */
function _doPlotNurseries(d) {
  const seen = new Set(_doLines(d).map(l => l.nursery).filter(Boolean));
  const order = Object.keys(NURSERY_PLOTS);
  return order.filter(k => seen.has(k)).concat([...seen].filter(k => !order.includes(k)));
}

/* A sheet row is a DO whose PLOTS are in this nursery -- the office: *"BNN =
   BNN DO only"*. It used to be the DO the nursery GANG carried, so a UNN 2 DO
   the BNN gang loaded sat on the BNN tab. Now it sits on the UNN 2 tab, and
   the gang that loaded it comes with it: `gangs` is what each ticked gang
   loaded of THIS nursery's lines, by MJMMaintPlots.doLoaderQty, which is the
   claim's own rule, so nobody's pay moves. A DO drawn from two nurseries is a
   row on each tab, each carrying only its own lines. A line whose plot no
   nursery owns still follows the old gang rule, or it would be on no tab. */
function loadingSeedlingsRows(n, m) {
  const rows = _doRecordsCache[_doPayrollKey(n, m)] || [];
  return rows
    .filter(_doIsLoadingWork)
    .map(d => {
      const lines = _doLines(d);
      const mine = lines.filter(l => l.nursery === n);
      const loose = lines.filter(l => !l.nursery);
      const by = d.worked_by_by_nursery || {};
      const gangs = {};
      let qty = mine.reduce((s, l) => s + (Number(l.qty) || 0), 0);
      Object.keys(by).filter(g => Array.isArray(by[g]) && by[g].length).forEach(g => {
        const q = MJMMaintPlots.doLoaderQty(d, g, mine) + (g === n ? MJMMaintPlots.doLoaderQty(d, n, loose) : 0);
        if (q > 0) gangs[g] = q;
      });
      const looseHere = MJMMaintPlots.doLoaderQty(d, n, loose);
      qty += looseHere;
      if (!Object.keys(gangs).length && qty > 0 && (by[n] || []).length) gangs[n] = qty;
      return { d, qty, gangs };
    })
    .filter(x => x.qty > 0)
    .sort(_loadingRowOrder);
}

/* One worker on one row: what their gang loaded of this row, divided among
   that gang's people ticked on it. `cols` are the sheet's columns, so the
   tab's own gang is divided among the names that have a column, as before. */
function _loadingShare(row, col, cols) {
  const gq = (row.gangs || {})[col.g] || 0;
  if (!gq) return 0;
  const ticked = ((row.d.worked_by_by_nursery || {})[col.g] || []);
  if (!ticked.includes(col.w)) return 0;
  const n = cols.filter(c => c.g === col.g && ticked.includes(c.w)).length;
  return n ? gq / n : 0;
}

/* ARRANGED BY NURSERY, then by day (the office: *"change the arrange DO by
   nursery"*). The nursery is the DO own column, the nursery its plots are in
   (_doPlotNurseries), in the order the nurseries are listed; a DO drawn from
   two sorts under the first, and one nothing can place goes last. The sheet,
   its PDF and every total read this one list, so they move together. */
function _loadingRowOrder(a, b) {
  const order = Object.keys(NURSERY_PLOTS);
  const rank = x => {
    const ns = _doPlotNurseries(x.d);
    if (!ns.length) return [order.length + 1, ''];
    const i = order.indexOf(ns[0]);
    return [i < 0 ? order.length : i, ns.join('/')];
  };
  const [ra, na] = rank(a), [rb, nb] = rank(b);
  return (ra - rb) || na.localeCompare(nb)
    || String(a.d.delivery_date || '').localeCompare(String(b.d.delivery_date || ''))
    || String(a.d.do_number || '').localeCompare(String(b.d.do_number || ''));
}

/* NO LOCK PER DO. There was a 🔒 per DO that froze its gang; the office
   took it off: *"不必一条一条lock. 反正DO是link的，其他tick untick可以改，
   unless我verify & lock掉"*. The only thing that shuts a tick here is the
   sheet's own Verify & lock (wrAllows). A worked_by_locked_at already
   stored on a DO is left in the database and read by nothing. */

function toggleDoWorkerTick(doId, nKey, worker) {
  if (!wrAllows('loading_seedlings')) return;
  const n = getNursery(), m = getMonth();
  const key = _doPayrollKey(n, m);
  const rows = _doRecordsCache[key] || [];
  const d = rows.find(x => x.id === doId);
  if (!d) return;
  const by = { ...(d.worked_by_by_nursery || {}) };
  const cur = by[nKey] || [];
  by[nKey] = cur.includes(worker) ? cur.filter(x => x !== worker) : [...cur, worker];
  d.worked_by_by_nursery = by;
  renderPayroll();
  persistDoWorkerTick(d);
}

function persistDoWorkerTick(d) {
  if (!_supabase || !_dbReady) return;
  clearTimeout(_doSaveTimers[d.id]);
  _doSaveTimers[d.id] = setTimeout(() => {
    delete _doSaveTimers[d.id];
    _supabase.from('shared_do_records')
      .update({ worked_by_by_nursery: d.worked_by_by_nursery || {} })
      .eq('id', d.id)
      .then(({ error }) => {
        if (error) console.warn('[maint] DO worker tick save failed:', error.message);
      });
  }, 400);
}

/* ══ TRANSPLANTING — the FC Portal's own record, shown in the office ══
   The four jobs a plot needs when seedlings go INTO it. The conductor keys
   them on his own portal (TransplantSheet) and they land in
   nops_transplant_field_records; this tab is the office reading them.

   THE OFFICE WRITES TWO THINGS ON IT. The crew can be CORRECTED here, on an
   unchecked row, through Edit -- see the section beside _tpWorkerCell for
   the rules that keep a second writer safe. And the office writes
   CHECKED: it has been through the row and agreed it, and that is the one
   thing that sends it to the salary claim.

   Until this existed the claim was paid straight off the conductor's own
   record, so the office had no way to hold a row it was still asking about
   -- the first anybody saw of a figure was the money. It is the same tick
   the other four tabs have carried for months, asked of this one.

   A CORRECTION TAKES THE TICK WITH IT, and the DATABASE does that, not this
   screen -- `shared/RUN_ME_transplant_checked.sql`. Three things write this
   table (the FC Portal sheet, this page, and somebody in the Supabase
   dashboard), and a rule living in one screen is a rule the other two do not
   obey. Same reasoning as previous_names on the worker register.

   THIRD COPY of the job list. FC-Portal/src/modules/maintenance/
   transplantData.js has TRANSPLANT_JOBS and npayroll_script.js has its own;
   change one, change all three. Only the key and the label are needed here
   -- the matching and the rates stay where they are. */
const TP_JOBS = [
  { key:'blanket_spray', label:'Blanket Spray' },
  { key:'lining',        label:'Lining & Arranging Polybag 15" x 18"' },
  { key:'polybag_fill',  label:'Polybag Filling 15" x 18"', split:true },
  { key:'transplanting', label:'Transplanting (Hy Plug to big polybag)' },
];
const TP_JOB = Object.fromEntries(TP_JOBS.map(j => [j.key, j]));

/* Answered "nobody did this job". A database without the column answers
   undefined for every row, so nothing is not-done and this tab reads
   exactly as it did before -- which is the right way round: a record of
   this kind cannot exist until the column does. */
const tpNotDone = (rec) => !!(rec && rec.not_done);

/* WHAT ONE WORKER DID ON ONE RECORD.

   SAME RULE as transplantFieldLines() in npayroll/npayroll_script.js, which
   is what PRICES these rows on the salary claim. Change one, change the
   other -- `tests/the_worker_record_shares_like_the_claim.cjs` drives both
   copies and fails if they ever answer differently. A sheet that divides a
   plot one way and a claim that divides it another is one worker paid for
   work the sheet says somebody else did.

   The split job (polybag filling) carries a quantity against each name,
   keyed by the conductor and made to agree with the report before the app
   will save it. The other three do not, so the plot's own figure is divided
   equally among the crew. */
function tpShare(rec, w) {
  const job  = TP_JOB[rec.work_type];
  /* A JOB NOBODY DID PAYS NOBODY. The conductor can answer a job with "not
     done" -- a blanket spray on a plot where the grass never came -- and
     that is an ordinary row of this table with an empty crew and `not_done`
     set. See shared/RUN_ME_transplant_not_done.sql. The empty crew already
     makes this nought; the flag is said as well because it is the answer
     that decides, not the names left on the row, and a row hand-edited in
     the Supabase dashboard could carry both. SAME GUARD as
     transplantFieldLines in npayroll_script.js. */
  if (tpNotDone(rec)) return 0;
  const crew = Array.isArray(rec.workers) ? rec.workers.filter(x => x && x.name) : [];
  if (!crew.length) return 0;
  return job && job.split
    ? Number(w.qty || 0)
    : Number(rec.source_qty || 0) / crew.length;
}

let _tpRecordsCache = {}, _tpRecordsLoading = {}, _tpRecordsErr = {};
/* Nurseries whose read came back without the Checked columns, so the gate is
   not installed on this database yet. */
let _tpNoGate = {};
function _tpPayrollKey(n, m) { return `${n}_${m}`; }

const TP_PAY_COLS = 'id, work_date, nursery_name, plot_name, batch_name, work_type, '
  + 'jenis, schedule_month, source_qty, workers, total_qty, remark, reported_by';

/* Asked by MONTH, the same key the claim asks on
   (`.eq('schedule_month', ...)`) -- the record's schedule_month is what
   decides which month it is paid in, and a second rule here would put a row
   on this sheet that the claim does not pay. */
async function loadTransplantRecordsForPayroll(n, m) {
  if (!_supabase) return;
  const key = _tpPayrollKey(n, m);
  _tpRecordsLoading[key] = true;
  _tpRecordsErr[key] = '';
  renderPayroll();

  const ask = (cols) => _supabase
    .from('nops_transplant_field_records')
    .select(cols)
    .eq('schedule_month', m)
    .order('work_date', { ascending: true });

  /* ASKED FOR THE TICK, AND ABLE TO DO WITHOUT IT.
     A database that has not had RUN_ME_transplant_checked.sql run refuses the
     whole select over the two columns it has not got -- and the error it
     sends back ("could not find the column") is matched by the quiet branch
     below, so the tab would read EMPTY over a month of work. So the read
     falls back to the columns that have always been there and the tab says,
     in orange, that the gate is not installed. Showing the work is the safe
     direction; showing nothing is the one fault this tab cannot have. */
  /* TWO OPTIONAL COLUMNS, AND POSTGREST NAMES ONLY THE FIRST ONE IT CANNOT
     FIND -- so this is a ladder and not two ifs. `not_done` is the newer of
     the two (RUN_ME_transplant_not_done.sql) and its absence needs no
     warning: a not-done record cannot exist on a database without the
     column, so every row reads as an ordinary one, which is the truth.
     SAME LADDER as loadTransplantField in npayroll_script.js. */
  let want = { nd: true, chk: true };
  const build = () => TP_PAY_COLS
    + (want.nd ? ', not_done' : '')
    + (want.chk ? ', checked_at, checked_by' : '');
  let { data, error } = await ask(build());
  for (let i = 0; i < 2 && error; i++) {
    const msg = String(error.message || '');
    if (want.nd && /not_done/i.test(msg)) { want.nd = false; }
    else if (want.chk && /checked_at|checked_by/i.test(msg)) {
      want.chk = false; _tpNoGate[key] = true;
    } else break;
    ({ data, error } = await ask(build()));
  }
  if (!error && want.chk) _tpNoGate[key] = false;

  _tpRecordsLoading[key] = false;
  if (error) {
    /* A database without the table is not a fault to shout about: the office
       ran this module before the FC Portal had the sheet. Same choice
       loadTransplantField makes. */
    _tpRecordsErr[key] = /relation|does not exist|schema cache/i.test(error.message || '')
      ? '' : error.message;
    _tpRecordsCache[key] = [];
    renderPayroll();
    return;
  }
  _tpRecordsCache[key] = data || [];
  renderPayroll();
  /* The batch report dates come after the rows, so a slow ledger read never
     holds the sheet back -- it redraws once they are in. */
  try {
    const ledger = await _tpLoadLedgerDates();
    if (ledger) { (data || []).forEach(r => { r._batchDate = tpBatchDate(ledger, r); }); renderPayroll(); }
  } catch (e) { console.warn('[maint] transplant dates not read from the ledger:', (e && e.message) || e); }
}

/* THE DATE IS THE BATCH REPORT DATE. The Field Conductor keys the four jobs
   whenever he gets to the sheet -- often days after the seedlings went in --
   so work_date is the day it was KEYED, and a whole plot of jobs reading
   28/10 says nothing about the plot. The office asked for the date the
   batch report gives: the transaction_date of the plot Transplanted row
   (Tab 3), read the same way the Transplanting Report reads it.

   Matched on the PLOT and on the record own batches, compared as sets on
   letters and digits, because a second delivery into the same plot is its
   own record (B11: 269 in September, 271 on 24 Oct) and must show its own
   day. Where the record names several batches the LATEST of their days is
   shown -- the day the plot was finished. A record no ledger row matches
   keeps its keyed date, so nothing is ever blank.

   DISPLAY ONLY. schedule_month, which decides which claim pays the row, is
   untouched: moving money between months is not what was asked. */
let _tpLedgerPromise = null;
function _tpLoadLedgerDates() {
  if (!_supabase) return Promise.resolve(null);
  if (_tpLedgerPromise) return _tpLedgerPromise;
  _tpLedgerPromise = (async () => {
    const all = [];
    for (let from = 0; ; from += 1000) {
      const res = await _supabase.from('shared_inventory_logs')
        .select('plot_name, batch_name, remark, transaction_type, transaction_date, created_at')
        .eq('transaction_type', 'Transplanted')
        .order('id', { ascending: true }).range(from, from + 999);
      if (res.error) throw res.error;
      all.push(...(res.data || []));
      if (!res.data || res.data.length < 1000) break;
    }
    return tpIndexLedgerDates(all);
  })().catch(e => { _tpLedgerPromise = null; throw e; });
  return _tpLedgerPromise;
}
const _tpKey = s => String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
function _tpLogDate(l) {
  if (window.MJMCullIncentive) return MJMCullIncentive.logDate(l);
  return l && l.transaction_date ? String(l.transaction_date).slice(0, 10) : '';
}
/* { PLOTKEY: [{ batch: BATCHKEY, date: 'YYYY-MM-DD' }] } */
function tpIndexLedgerDates(rows) {
  const ix = {};
  (rows || []).forEach(l => {
    if (l.transaction_type !== 'Transplanted') return;
    const pk = _tpKey(l.plot_name), d = _tpLogDate(l);
    if (!pk || !d) return;
    (ix[pk] || (ix[pk] = [])).push({ batch: _tpKey(l.batch_name), date: d });
  });
  return ix;
}
function tpBatchDate(ix, r) {
  const list = (ix && ix[_tpKey(r && r.plot_name)]) || [];
  if (!list.length) return null;
  const want = new Set(String((r && r.batch_name) || '').split(',').map(_tpKey).filter(Boolean));
  const hits = want.size ? list.filter(x => want.has(x.batch)) : list;
  if (!hits.length) return null;
  return hits.map(x => x.date).sort().pop();
}
/* What the Date column shows: the batch report day, else the keyed one. */
function tpShownDate(r) { return (r && (r._batchDate || r.work_date)) || ''; }
function tpDateText(r) {
  const d = tpShownDate(r);
  return d ? new Date(String(d).slice(0, 10)).toLocaleDateString('en-MY') : '—';
}

/* THE PLOT DECIDES which nursery a record is in -- the house rule, and the
   reason is that the record's own nursery_name is whatever the FC Portal
   had on screen, while the plot is the thing that is somewhere. */
function transplantingRows(n, m) {
  const rows = _tpRecordsCache[_tpPayrollKey(n, m)] || [];
  const plots = NURSERY_PLOTS[n] || [];
  return rows
    .filter(r => plots.includes(r.plot_name))
    .sort((a, b) => {
      const pa = plots.indexOf(a.plot_name), pb = plots.indexOf(b.plot_name);
      if (pa !== pb) return pa - pb;
      return String(tpShownDate(a)).localeCompare(String(tpShownDate(b)))
          || String(a.work_type || '').localeCompare(String(b.work_type || ''));
    });
}

/* THE THREE ANSWERS the Transplanting sheet and its PDF both need, written
   once so the paper cannot say something the screen does not.

   Columns: the register's names FIRST, in their own order, then any name the
   records carry that the register does not know -- see the note inside
   renderTransplantingPayroll for why such a name still gets a column. */
/* True only when the payroll register holds no row of this name, under its
   own name or any it has had. An unread register answers false, so nothing
   is shouted about over a failed read. */
function _tpOffRegister(name) {
  const key = (x) => String(x == null ? '' : x).replace(/[^a-z0-9]/gi, '').toUpperCase();
  const rows = _registerRows || [];
  if (!rows.length) return false;
  const k = key(name);
  return !rows.some(r => key(r.full_name) === k
    || (Array.isArray(r.previous_names) && r.previous_names.some(p => key(p) === k)));
}

/* A name on a transplanting record, spelled the way the register spells the
   person now: "Fauzan" is the old name of "Muhamad Fauzan", so his figures
   go in HIS column rather than a second one. A name the register cannot
   place comes back as it was. */
function _tpRegName(name) {
  const key = (x) => String(x == null ? '' : x).replace(/[^a-z0-9]/gi, '').toUpperCase();
  const k = key(name);
  const rows = _registerRows || [];
  const hit = rows.find(r => key(r.full_name) === k)
    || rows.find(r => Array.isArray(r.previous_names) && r.previous_names.some(p => key(p) === k));
  return hit ? String(hit.full_name) : String(name);
}

function tpWorkerColumns(n, rows) {
  const onRecords = [...new Set(rows.flatMap(r =>
    (Array.isArray(r.workers) ? r.workers : []).filter(w => w && w.name).map(w => _tpRegName(w.name))))];
  /* A LEAVER IS A COLUMN ONLY WHERE THERE IS WORK IN IT — the records are
     what say so here, and they are the same list `extra` is drawn from, so a
     leaver this drops can never be one the sheet has anything for. */
  const on = new Set(onRecords.map(_wkKey));
  const reg = dropEmptyLeavers(jobWorkers(n, 'transplanting'), w => on.has(_wkKey(w)));
  const extra = onRecords.filter(name => !reg.includes(name)).sort();
  return { wk: reg.concat(extra), extra };
}
/* The PAPER's columns: the sheet's own, less anybody with no share on any
   row of the month. */
function tpPdfColumns(n, rows) {
  const worked = new Set(rows.flatMap(r =>
    (Array.isArray(r.workers) ? r.workers : []).filter(w => w && w.name).map(w => _tpRegName(w.name))));
  return tpWorkerColumns(n, rows).wk.filter(w => worked.has(w));
}
/* The record's own figure, which is what the claim quotes: the keyed
   quantities where the job splits, the plot's source figure otherwise. */
function tpRowCap(r) {
  const job  = TP_JOB[r.work_type];
  /* A JOB NOBODY DID HAS NO CAPACITY. The plot's own quantity is still on
     the row -- that is what the job WOULD have been -- and quoting it
     anywhere reads as capacity somebody worked. Tested HERE rather than in
     each caller, so the screen, the PDF of the same sheet and anything
     added later get it without knowing this rule exists. */
  if (tpNotDone(r)) return 0;
  const crew = Array.isArray(r.workers) ? r.workers.filter(w => w && w.name) : [];
  return job && job.split
    ? crew.reduce((sum, w) => sum + (Number(w.qty) || 0), 0)
    : Number(r.source_qty || 0);
}
/* WHERE THE GATE IS NOT INSTALLED, EVERY ROW IS AGREED -- because every row
   is being paid. Reading the absent column as "not checked" would draw the
   whole sheet held, under an orange line saying the opposite. */
function tpAgreed(key, r) { return !!_tpNoGate[key] || !!r.checked_at; }

function renderTransplantingPayroll() {
  const tbl = document.getElementById('payroll-table');
  if (!tbl) return;
  resolveWorkers();
  const n = getNursery(), m = getMonth();
  const key = _tpPayrollKey(n, m);
  const line = document.getElementById('payroll-form-line');
  if (line) line.textContent = `${t('pay.form')} (${NURSERY_NAMES[n]}) — ${t('pay.month')} ${m}`;
  const hint = document.getElementById('payroll-hint');
  if (hint) {
    /* A GATE THAT IS NOT INSTALLED HAS TO SAY SO. Without the two columns
       every row reaches the claim, which is exactly what this change was
       asked to stop -- and the Check buttons below would refuse one by one
       with nothing saying why. */
    const noGate = !!_tpNoGate[key];
    hint.textContent = noGate ? t('pay.tpNoGate') : '';
    hint.classList.toggle('pay-hint-warn', noGate);
  }
  const off = document.getElementById('payroll-offreg');
  if (off) { off.style.display = 'none'; }

  if (_tpRecordsCache[key] === undefined && !_tpRecordsLoading[key]) {
    loadTransplantRecordsForPayroll(n, m);
  }
  if (_tpRecordsLoading[key]) {
    tbl.innerHTML = `<tbody><tr><td style="padding:2rem;text-align:center;color:var(--text-faint);font-size:13px;">${t('pay.loading')}</td></tr></tbody>`;
    return;
  }
  if (_tpRecordsErr[key]) {
    tbl.innerHTML = `<tbody><tr><td style="padding:2rem;text-align:center;color:var(--danger,#c0392b);font-size:13px;">${esc(_tpRecordsErr[key])}</td></tr></tbody>`;
    return;
  }

  const rows = transplantingRows(n, m);
  /* A row opened for correcting on another nursery or month is let go. */
  if (_tpEdit && !rows.some(r => r.id === _tpEdit.id)) _tpEdit = null;
  /* THE NAMES ON THE RECORDS, not the register's general-worker list.

     Every other tab here is a tick sheet: the office decides who did the
     work, so the columns are whoever may be ticked. This one is a record of
     a decision already made in the field, and a name the FC credited that
     the register cannot place would simply have no column -- their share
     would vanish off the sheet with nothing saying so, which is the fault
     `pay.fieldNoColumn` exists to shout about on the other tabs. So the
     columns are the register's names FIRST, in their own order, and then
     any name the records carry that the register does not know. */
  const { wk, extra } = tpWorkerColumns(n, rows);
  /* ONLY A NAME THE REGISTER CANNOT PLACE IS A FAULT HERE. The record is
     the work done that month, so a register name off today's job list is an
     ordinary column: Asriawan made Inactive in December still did
     September, and Fauzan renamed Muhamad Fauzan is read under his new name. A name off the
     job list who IS on the register (Martini, Work Maintenance unticked on
     her own record) still has her column on this sheet and the claim pays
     her transplanting by name, so warning that she "has no column and will
     not be paid" was false on both counts. The Jobs tick is about the Work
     Maintenance sheets, not this one. */
  const unplaced = extra.filter(name => _tpOffRegister(name));

  const payTh = (txt, w, cls) =>
    `<th class="${cls || ''}" style="min-width:${w}px;"><div class="th-wrap" style="max-width:${w}px;">${txt}</div></th>`;
  const span = 4 + wk.length + 2;
  let h = `<thead>
    <tr><th class="wk-th" colspan="${span}">${t('tab.transplanting')}</th></tr>
    <tr>
      ${payTh(t('pay.date'), 92)}
      ${payTh(t('pay.plot'), 84)}
      ${payTh(t('pay.work'), 190)}
      ${payTh(t('pay.qtyTransplant'), 104)}
      ${wk.map(w => payTh(esc(w) + (unplaced.includes(w) ? ' ⚠' : ''), 108)).join('')}
      ${payTh(t('pay.perWorker'), 112)}
      ${payTh(t('pay.checked'), 132)}
    </tr></thead><tbody>`;

  const totals = {}; wk.forEach(w => totals[w] = 0);
  let capTotal = 0, heldCap = 0, heldRows = 0, skipRows = 0;
  const agreed = (r) => tpAgreed(key, r);

  if (!rows.length) {
    h += `<tr><td colspan="${span}" style="padding:1.6rem;text-align:center;color:var(--text-faint);">${t('pay.noTransplant')}</td></tr>`;
  } else {
    rows.forEach(r => {
      const job  = TP_JOB[r.work_type];
      const crew = Array.isArray(r.workers) ? r.workers.filter(w => w && w.name) : [];
      const byName = {}; crew.forEach(w => { byName[_tpRegName(w.name)] = w; });
      /* NOT DONE IS A THIRD STATE, not a held row and not an agreed one.
         Held means the office has still to agree a figure; here there is no
         figure to agree, so it is in NEITHER total -- adding it to the held
         line would send somebody to tick a row that can never pay anybody.
         SAME SPLIT as splitTransplantField in npayroll_script.js, which
         keeps these rows out of both of the claim's lists. The CAPACITY is
         nought from tpRowCap itself, so the PDF of this sheet gets that half
         without knowing this rule exists. */
      const skipped = tpNotDone(r);
      /* THE ROW BEING CORRECTED is drawn off the draft, so its ticks, its
         figures and the total beside them move as the office ticks. */
      const editing = !!(_tpEdit && _tpEdit.id === r.id);
      const rowCap = editing ? tpRowCap(_tpDraftRecord(r)) : tpRowCap(r);
      /* THE TOTAL IS WHAT THE CLAIM PAYS. A row nobody has agreed is not on
         the claim, so counting it in the foot here would hand the office a
         figure the claim does not quote and no way to see which. Held rows
         are added up on their own and said under it. */
      if (skipped) skipRows++;
      else if (agreed(r)) capTotal += rowCap; else { heldCap += rowCap; heldRows++; }
      h += `<tr${skipped ? ' class="tp-row-skipped" style="opacity:.72;"'
                        : (agreed(r) ? '' : ' class="tp-row-held"')}>
        <td style="font-weight:600;white-space:nowrap;"${r._batchDate && r.work_date && String(r._batchDate) !== String(r.work_date).slice(0, 10) ? ` title="${esc(t('pay.tpKeyedOn', { d: new Date(String(r.work_date).slice(0, 10)).toLocaleDateString('en-MY') }))}"` : ''}>${tpDateText(r)}</td>
        <td class="plot-td">${esc(r.plot_name || '—')}</td>
        <td style="text-align:left;">${esc((job && job.label) || r.jenis || r.work_type || '—')}${
          skipped ? ` <span style="display:inline-block;margin-left:.3rem;padding:.05rem .35rem;`
                  + `border:1px solid #cbd5e1;border-radius:.5rem;background:#f1f5f9;color:#475569;`
                  + `font-size:10px;font-weight:800;letter-spacing:.04em;" title="${esc(t('pay.tpNotDoneWhy'))}">`
                  + `${esc(t('pay.tpNotDoneTag'))}</span>` : ''}</td>
        <td${skipped ? ' style="color:var(--text-faint);font-weight:600;"' : ''}>${
          skipped ? esc(t('pay.tpNotDoneCell'))
                  : (rowCap ? rowCap.toLocaleString() : '—')}</td>
        ${wk.map((w, wi) => editing
          ? _tpEditWorkerCell(r, w, wi, agreed(r), (share) => { totals[w] += share; })
          : _tpWorkerCell(r, w, byName[w], agreed(r), skipped, (share) => { totals[w] += share; })
        ).join('')}
        <td class="tp-per" style="font-weight:700;${agreed(r) ? '' : 'opacity:.5;'}">${(() => {
          /* CAPACITY PER WORKER: the row divided by the crew on an equal job;
             a split job has a figure in each cell instead, so a dash. */
          const d = editing ? _tpDraftRecord(r) : r;
          const n = (Array.isArray(d.workers) ? d.workers.filter(x => x && x.name) : []).length;
          return skipped || tpIsSplit(r) || !n ? '—' : capFmt(rowCap / n);
        })()}</td>
        <td style="white-space:nowrap;">${editing ? _tpEditButtons() : _tpCheckCell(r, key) + _tpEditCell(r, key)}</td>
      </tr>`;
    });
  }

  const grand = wk.reduce((sum, w) => sum + totals[w], 0);
  h += `</tbody><tfoot>
    <tr class="jumlah-tr">
      <td class="th-left" colspan="3">${t('pay.totalCap')}</td>
      <td>${capTotal ? capTotal.toLocaleString() : '—'}</td>
      ${wk.map(w => `<td>${capFmt(totals[w])}</td>`).join('')}
      <td>${capFmt(grand)}</td>
      <td></td></tr>`;
  /* CAPACITY HELD BACK IS NAMED, never silently missing. A claim short of
     work reads exactly like a quiet month -- the fault the payroll file is
     most careful about -- and the same sentence is printed on the claim
     itself. THE SENTENCE BESIDE IT CAME OFF at the office own request
     (不要这些字): the label and the figure say it, on screen and on paper. */
  if (heldRows) {
    h += `<tr class="jumlah-tr" style="background:#fffbeb;">
      <td class="th-left" colspan="3" style="color:#92400e;">${t('pay.tpHeldLabel')}</td>
      <td style="color:#92400e;">${heldCap ? heldCap.toLocaleString() : '—'}</td>
      <td colspan="${wk.length + 2}"></td></tr>`;
  }
  /* AND A JOB NOBODY DID IS SAID TOO, in slate rather than amber: held work
     is a question waiting for the office, and this is an answer that is
     already given. A row in no total with nothing under the sheet saying so
     is the one shape of short figure this file is most careful about. */
  if (skipRows) {
    h += `<tr class="jumlah-tr" style="background:#f8fafc;">
      <td class="th-left" colspan="3" style="color:#475569;">${t('pay.tpNotDoneLabel')}</td>
      <td style="color:#475569;">—</td>
      <td colspan="${wk.length + 2}" style="text-align:left;color:#475569;font-weight:600;">
        ${t('pay.tpNotDoneFoot').replace('{n}', skipRows)}</td></tr>`;
  }
  h += `</tfoot>`;
  tbl.innerHTML = h;

  /* A name the FC credited that the register cannot place still gets a
     column -- see above -- but it has to SAY so, or the sheet quietly shows
     somebody the payroll has never heard of. */
  if (off && unplaced.length) {
    off.style.display = '';
    off.textContent = t('pay.tpNotOnRegister') + ' ' + unplaced.join('; ');
  }
}

/* THE TICK CELL. Both ways offered to whoever can press either, which is the
   choice `toggleChecked` made on the maintenance record and said why: a row
   anybody can tick and only an admin can untick is not a lock, it is a trap.
   Unticking takes nothing away -- it puts the row back where it was. */
function _tpCheckCell(r, key) {
  /* NOTHING TO AGREE ON A JOB NOBODY DID. A Check button here would offer
     the office a tick that moves no money, and a ticked row that pays
     nobody is the kind of thing somebody later reads as a fault. */
  if (tpNotDone(r)) {
    return `<span style="color:#475569;font-size:11px;font-weight:700;"
      title="${esc(t('pay.tpNotDoneWhy'))}">${esc(t('pay.tpNotDoneLabel'))}</span>`;
  }
  if (_tpNoGate[key]) {
    return `<span style="color:var(--text-faint);font-size:11px;"
      title="The Checked columns are not on this database yet — run shared/RUN_ME_transplant_checked.sql">—</span>`;
  }
  if (r.checked_at) {
    /* The shared chip — see `_checkedChipHtml`. */
    return _checkedChipHtml(r.checked_by, r.checked_at, `toggleTransplantChecked(${r.id})`);
  }
  return `<button class="btn btn-sm btn-check" onclick="toggleTransplantChecked(${r.id})"
      title="Mark as checked — ONLY a checked row reaches the salary claim">✓ Check</button>`;
}

/* ══ A WORKER IS A TICK, AND THE FIGURE SITS UNDER IT ══
   The office, over this sheet: *"每一个员工是用打勾的形式 打勾的下面才是数量
   所以如果FC tick错人/填错号码 我们都可以改 所以后面的check还要加一个edit
   选项"*.

   So every worker cell is a tick box with that worker's share under it, and
   EDIT beside Check opens ONE row: tick or untick a name, and on the split
   job (polybag filling) key the figure under it. The other three jobs divide
   the plot's own figure equally among the crew, so their figure under the
   tick moves by itself as the crew changes -- tpShare, the claim's own rule,
   on the draft.

   THIS MAKES THE OFFICE A SECOND WRITER OF THE CREW, and the rules that keep
   that safe are all ones this file already has:

   - A CHECKED ROW IS NOT EDITED. Edit is offered only on a row nobody has
     agreed; changing what was agreed starts with Uncheck, the same order
     Culling Monitoring follows. The trigger would take the tick off anyway
     (nops_transplant_clear_check clears it when the crew or a figure moves),
     but a tick vanishing under somebody is worse than a button they cannot
     press yet.
   - A JOB NOBODY DID is not edited here: that answer is the conductor's, and
     turning it into a crew is a different decision from correcting one.
   - A VERIFIED SHEET refuses, in JavaScript (wrAllows), at the start AND at
     the save -- a class cannot stop a call.
   - ONE WRITE, ONLY THE CREW: workers, and total_qty where the job splits,
     the same two the phone writes. Nothing else on the row moves.
   - A crew of nobody is refused. An empty crew pays nobody and reads on
     every screen as a crew somebody forgot. */
let _tpEdit = null;   // { id, crew: { name: qty } } -- null = not editing

function _tpTickBox(on, enabled, w) {
  return `<input type="checkbox" class="tp-tick" ${on ? 'checked' : ''} ${enabled ? '' : 'disabled'}`
    + ` style="width:16px;height:16px;cursor:${enabled ? 'pointer' : 'default'};accent-color:#1b4332;"`
    + (enabled ? ` onchange="tpEditTick(${JSON.stringify(w).replace(/"/g, '&quot;')}, this.checked)"` : '')
    + ` aria-label="${esc(w)}">`;
}
/* View mode: ticked or not, the figure under the tick. */
function tpIsSplit(r) { const j = TP_JOB[r.work_type]; return !!(j && j.split); }
function _tpWorkerCell(r, w, on, isAgreed, skipped, addTotal) {
  /* NO TICK IN VIEW MODE (有号码就不需要tick): a figure IS the tick, and a
     blank cell is somebody not on the crew. The boxes come back on Edit. */
  if (!on) return `<td class="tp-wcell" style="text-align:center;"></td>`;
  const share = tpShare(r, on);
  /* Shown either way -- who did the work is what the sheet is for -- and
     totalled only where the office has agreed the row, so the foot of this
     sheet is the claim and not a wish. */
  if (isAgreed) addTotal(share);
  return `<td class="tp-wcell ${isAgreed ? 'ticked' : ''}" style="text-align:center;font-weight:700;${
    isAgreed ? '' : 'opacity:.5;'}" title="${esc(w)}${
    isAgreed ? '' : ' — not Checked, so not on the claim'}">${
    /* 平除的部分用tick 没有的就用号码: a job divided equally shows the tick
       (the share is in Capacity per Worker), the split job its own figure. */
    tpIsSplit(r) ? `<div class="tp-share">${capFmt(share)}</div>` : _tpTickBox(true, false, w)}</td>`;
}
/* The record as the draft would leave it -- what tpShare and tpRowCap are
   asked of while a row is open, so the figures move with the ticks. */
function _tpDraftRecord(r) {
  if (!_tpEdit || _tpEdit.id !== r.id) return r;
  const old = {};
  (Array.isArray(r.workers) ? r.workers : []).forEach(w => { if (w && w.name) old[_tpRegName(w.name)] = w; });
  const workers = Object.keys(_tpEdit.crew).map(name =>
    Object.assign({}, old[name] || {}, { name, qty: _tpEdit.crew[name] }));
  return Object.assign({}, r, { workers });
}
function _tpEditWorkerCell(r, w, wi, isAgreed, addTotal) {
  const job = TP_JOB[r.work_type];
  const on = Object.prototype.hasOwnProperty.call(_tpEdit.crew, w);
  let under = '';
  if (on) {
    const d = _tpDraftRecord(r);
    const share = tpShare(d, d.workers.find(x => x.name === w));
    if (isAgreed) addTotal(share);
    under = job && job.split
      ? `<input type="number" min="0" step="1" class="tp-qty" id="tp-qty-${wi}"
           value="${_tpEdit.crew[w] == null ? '' : esc(_tpEdit.crew[w])}"
           onchange="tpEditQty(${JSON.stringify(w).replace(/"/g, '&quot;')}, this.value)"
           style="width:76px;margin-top:3px;padding:2px 4px;text-align:right;border:1px solid #cbd5e1;border-radius:6px;">`
      : `<div class="tp-share">${capFmt(share)}</div>`;
  }
  return `<td class="tp-wcell tp-editing" style="text-align:center;background:#f0fdf4;">${_tpTickBox(on, true, w)}${under}</td>`;
}
/* EDIT beside Check: only on a row that can be corrected. */
function _tpEditCell(r, key) {
  if (tpNotDone(r) || r.checked_at || _tpEdit) return '';
  return ` <button class="btn btn-sm tp-edit-btn" onclick="tpEditStart(${r.id})"
      title="Correct who did this job, and the figure each of them did">✎ Edit</button>`;
}
function _tpEditButtons() {
  return `<button class="btn btn-sm btn-check tp-save-btn" onclick="tpEditSave()">Save</button>`
    + ` <button class="btn btn-sm tp-cancel-btn" onclick="tpEditCancel()">Cancel</button>`;
}
function _tpRecordOf(id) {
  const key = _tpPayrollKey(getNursery(), getMonth());
  return (_tpRecordsCache[key] || []).find(x => x.id === id) || null;
}
function tpEditStart(id) {
  if (!wrAllows('transplanting')) return;
  const r = _tpRecordOf(id);
  if (!r) return;
  if (r.checked_at) { alert('This row is Checked. Uncheck it first, then correct it.'); return; }
  if (tpNotDone(r)) return;
  const crew = {};
  (Array.isArray(r.workers) ? r.workers : []).forEach(w => {
    if (w && w.name) crew[_tpRegName(w.name)] = w.qty == null ? null : Number(w.qty);
  });
  _tpEdit = { id, crew };
  renderPayroll();
}
function tpEditTick(name, on) {
  if (!_tpEdit) return;
  if (on) { if (!(name in _tpEdit.crew)) _tpEdit.crew[name] = null; }
  else delete _tpEdit.crew[name];
  renderPayroll();
}
function tpEditQty(name, v) {
  if (!_tpEdit || !(name in _tpEdit.crew)) return;
  _tpEdit.crew[name] = v === '' || v == null ? null : Number(v);
  renderPayroll();
}
function tpEditCancel() { _tpEdit = null; renderPayroll(); }
async function tpEditSave() {
  if (!_tpEdit || !_supabase) return;
  if (!wrAllows('transplanting')) return;
  const r = _tpRecordOf(_tpEdit.id);
  if (!r) { _tpEdit = null; renderPayroll(); return; }
  if (r.checked_at) { alert('This row was Checked meanwhile. Uncheck it first, then correct it.'); return; }
  const job = TP_JOB[r.work_type];
  /* The register order, so the crew reads the way the sheet's columns do. */
  const { wk } = tpWorkerColumns(getNursery(), transplantingRows(getNursery(), getMonth()));
  const names = Object.keys(_tpEdit.crew).sort((a, b) => wk.indexOf(a) - wk.indexOf(b));
  if (!names.length) { alert('Tick at least one worker. A crew of nobody pays nobody.'); return; }
  if (job && job.split) {
    const bad = names.filter(n => { const q = _tpEdit.crew[n]; return q == null || !isFinite(q) || q < 0; });
    if (bad.length) { alert('Key the quantity under each ticked name: ' + bad.join(', ')); return; }
  }
  const workers = _tpDraftRecord(r).workers
    .sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name))
    .map(w => ({ name: w.name, qty: w.qty == null || w.qty === '' ? null : Number(w.qty) }));
  const patch = { workers };
  if (job && job.split) patch.total_qty = workers.reduce((n, w) => n + (Number(w.qty) || 0), 0);
  const { error } = await _supabase.from('nops_transplant_field_records')
    .update(patch).eq('id', r.id);
  if (error) { alert('That did not save, so nothing has changed:\n\n' + error.message); return; }
  Object.assign(r, patch);
  _tpEdit = null;
  renderPayroll();
}

/* ONE WRITE, ONE COLUMN PAIR. It sends `checked_at` and `checked_by` and
   nothing else, so a conductor keying the same record at the same moment
   cannot have his crew overwritten by whatever this page last read.

   Optimistic with a rollback: the tick
   appears at once because that is what somebody pressing it expects, and a
   refused write puts it back and says so rather than leaving a tick on
   screen that is not in the database. */
async function toggleTransplantChecked(id) {
  if (!wrAllows('transplanting')) return;
  const n = getNursery(), m = getMonth(), key = _tpPayrollKey(n, m);
  const r = (_tpRecordsCache[key] || []).find(x => x.id === id);
  if (!r || !_supabase) return;
  if (_tpNoGate[key]) {
    alert('This database has not got the Checked columns yet.\n\n'
      + 'Run shared/RUN_ME_transplant_checked.sql in the Supabase SQL Editor. '
      + 'Until then every recorded row reaches the salary claim, which is how '
      + 'it worked before this tick existed.');
    return;
  }
  if (r.checked_at && !confirm('Put this row back to unchecked?\n\n'
      + 'It comes OFF the transplanting salary claim until somebody checks it '
      + 'again. What the conductor recorded is not touched.')) return;

  const was = { at: r.checked_at || null, by: r.checked_by || null };
  const at  = r.checked_at ? null : new Date().toISOString();
  const by  = at ? (window.currentUserEmail || _signingAs() || 'office') : null;
  r.checked_at = at; r.checked_by = by;
  renderPayroll();

  const { error } = await _supabase.from('nops_transplant_field_records')
    .update({ checked_at: at, checked_by: by })
    .eq('id', id);
  if (error) {
    r.checked_at = was.at; r.checked_by = was.by;
    renderPayroll();
    alert('That did not save, so nothing has changed:\n\n' + error.message);
  }
}

/* ══ CULLING MONITORING — gone through here, paid on the payroll ══
   The office asked for it to live beside the other piece work: *"把culling
   incentive全部搬到这里 under worker activity，这里只会显示plot，duration，
   日期，谁拿到 after check，然后payroll那边要link这里 然后在payroll才会有钱"*.

   So this tab answers four things and no more — the plot, how long it took,
   the two dates, and who earns it — and it carries the CHECK. There is no RM
   on it on purpose: the money is the payroll's, and the payroll pays ONLY
   the plots Checked here (npayroll_script.js, renderCullIncentive). Two
   screens quoting the money is two places to keep in step.

   The rule — which plots, how they are timed, who earns — is
   shared/shared_cull_incentive.js, read by both pages. Do not re-implement
   it here.

   Three things in the shape:

   - A plot that does NOT qualify is shown, under the ones that do, saying
     why. A plot silently missing from an incentive list is the one nobody
     asks about.
   - CHECKED WRITES DOWN WHAT THE ROW READ. The dates and the days go into
     nops_cull_incentive_checks with the tick, so a PALMS correction after
     the office signed does not move money already agreed. Uncheck clears
     the tick and the live answer comes back.
   - A Checked plot cannot be added or removed by hand until it is
     unchecked. Changing what was agreed starts with taking the agreement
     back, or a payroll already priced moves under the person who priced it. */
let _cullCache = {};          // ym → { transplanted, palms, overrides, checks, ... }
let _cullLoading = {};

function _cullYm() { return document.getElementById('global-month').value; }
const _cullPd = d => (d && window.MJMPalms) ? MJMPalms.prettyD(d) : (d || '—');

/* WHY A PLOT IS NOT EARNING IT — the sentence in the NOT-earning list. At
   file scope rather than inside the renderer so anything else that has to
   name the reason says it in the same words: the Remove dialog did, until
   the office asked for Remove to be one press with nothing to read. */
function _cullWhy(r) {
  const T = window.MJMCullIncentive ? MJMCullIncentive.TARGET_DAYS : 15;
  if (r.override && r.override.action === 'remove') return 'Taken out by hand';
  if (r.state === 'slow') return `Over ${T} days`;
  if (r.state === 'open') return 'Transplanting not closed in PALMS';
  if (r.state === 'unread') return 'PALMS not read';
  return 'No Saringan in PALMS';
}

async function loadCullIncentiveForPayroll(ym) {
  if (!_supabase || !window.MJMCullIncentive) return;
  _cullLoading[ym] = true;
  renderPayroll();
  const CI = MJMCullIncentive;
  const st = { transplanted: {}, ledgerRead: false, palms: null,
               overrides: [], overridesReady: true, checks: [], checksReady: true };
  const ledger = (async () => {
    try {
      const all = [];
      for (let from = 0; ; from += 1000) {
        const res = await _supabase.from('shared_inventory_logs')
          .select('plot_name, remark, transaction_type, transaction_date, created_at')
          .eq('transaction_type', 'Transplanted')
          .order('id', { ascending: true }).range(from, from + 999);
        if (res.error) throw res.error;
        all.push(...(res.data || []));
        if (!res.data || res.data.length < 1000) break;
      }
      st.transplanted = CI.indexTransplanted(all);
      st.ledgerRead = true;
    } catch (e) { console.warn('[maint] the transplanting ledger was not read:', (e && e.message) || e); }
  })();
  const palms = (async () => {
    if (!window.MJMPalms) return;
    try {
      await MJMPalms.loadStages(_supabase);
      st.palms = await MJMPalms.loadLogs(_supabase);
    } catch (e) { console.warn('[maint] PALMS was not read:', (e && e.message) || e); st.palms = null; }
  })();
  const ov = CI.loadOverrides(_supabase, ym).then(r => { st.overrides = r.rows; st.overridesReady = r.ready; });
  const ck = CI.loadChecks(_supabase, ym).then(r => { st.checks = r.rows; st.checksReady = r.ready; });
  /* Who is paid and how much is keyed on Settings now. Awaited with the
     rest, because the tab names who earns each plot and a draw that landed
     before the rule did would name the built-in list. */
  const rl = CI.loadRule(_supabase, ym).then(r => { st.ruleReady = !!(r && r.ready); },
                                        () => { st.ruleReady = false; });
  const fl = CI.loadFlowRule ? CI.loadFlowRule(_supabase) : null;
  await Promise.all([ledger, palms, ov, ck, rl, fl]);
  _cullCache[ym] = st;
  _cullLoading[ym] = false;
  renderPayroll();
}

function cullIncentiveRows(n, ym) {
  const st = _cullCache[ym];
  if (!st) return [];
  return MJMCullIncentive.plots({ transplanted: st.transplanted, palms: st.palms,
    overrides: st.overrides, checks: st.checks, ym, section: n });
}

/* Add and Remove change who is paid, so they carry the tick that changes
   pay: an admin of this module, or Adjust Pay on the payroll Transplanting
   sheet (where they lived until this moved). Asked again at the write. */
function _cullMayHand() { return mayDo('cull_edit'); }

function renderCullIncentivePayroll() {
  const tbl = document.getElementById('payroll-table');
  if (!tbl) return;
  const n = getNursery(), m = getMonth(), ym = _cullYm();
  const line = document.getElementById('payroll-form-line');
  if (line) line.textContent = `${t('tab.cullIncentive')} (${NURSERY_NAMES[n]}) — ${t('pay.month')} ${m}`;
  const hint = document.getElementById('payroll-hint');
  const off = document.getElementById('payroll-offreg');
  if (off) off.style.display = 'none';
  /* NO STANDING SENTENCE. It explained the rule and the Check in three
     lines over a table that says both — the plots are listed BECAUSE they
     made the target, the Check button is on every row and says so in its
     title, and the Settings card carries the rule itself. The office read
     it and said 删掉.

     IT IS CLEARED AND NOT LEFT ALONE. `#payroll-hint` is shared with the
     four other sheets on this tab, and every one of them writes a sentence
     into it — so a tab switch that only stopped writing would leave the
     Transplanting or the Work Maintenance hint sitting over these plots,
     which is worse than the sentence that went. */
  if (hint) { hint.classList.remove('pay-hint-warn'); hint.textContent = ''; }
  const msg = (txt, colour) => {
    tbl.innerHTML = `<tbody><tr><td style="padding:2rem;text-align:center;color:${colour || 'var(--text-faint)'};font-size:13px;">${txt}</td></tr></tbody>`;
  };
  if (!window.MJMCullIncentive) { msg('The Culling Monitoring rule could not be loaded. Reload the page.', 'var(--danger,#c0392b)'); return; }
  if (!MJMCullIncentive.NURSERIES.includes(n)) {
    msg('Culling Monitoring is paid on BNN, UNN 1 and UNN 2 plots. Pick one of those nurseries.');
    return;
  }
  if (_cullCache[ym] === undefined && !_cullLoading[ym]) loadCullIncentiveForPayroll(ym);
  if (_cullLoading[ym] || !_cullCache[ym]) { msg(t('pay.loading')); return; }

  const st = _cullCache[ym];
  const rows = cullIncentiveRows(n, ym);
  const mayHand = _cullMayHand() && st.overridesReady;
  /* A PLOT TAKEN OUT BY HAND IS OFF BOTH LISTS. The office asked for it in
     the plainest words there are: *"我一按remove 就remove了 不要存在"*. It
     was drawn in the NOT-earning list reading "Taken out by hand", which is
     a row they had just said they did not want to see. The RECORD is still
     written — that is what a Put back is made of — and the one line under
     the table says how many went and offers it. */
  const taken = rows.filter(r => r.override && r.override.action === 'remove');
  const qualify = rows.filter(r => r.counts);
  const other = rows.filter(r => !r.counts && !(r.override && r.override.action === 'remove'));
  const who = MJMCullIncentive.whoEarns(n);
  const T = MJMCullIncentive.TARGET_DAYS;
  const q = s => esc(s).replace(/'/g, '&#39;');

  /* NO "Added by hand" LINE UNDER THE PLOT. The office asked for it off,
     with its remark: *"不用show added by hand,包括 culling incentive那里的
     remark"*. The record is still there, and its Delete button is what
     tells a hand-added row apart. */
  const why = _cullWhy;
  const handBtn = r => {
    if (!mayHand || r.check) return '';
    if (r.override) {
      const label = r.manual ? 'Delete' : (r.override.action === 'remove' ? 'Put back' : 'Undo');
      return `<button class="btn btn-sm" onclick="cullDeleteOverride(${Number(r.override.id)})"
        title="Delete the by-hand record — the plot goes back to what PALMS says">${label}</button>`;
    }
    /* REMOVE IS ON EVERY ROW, earning it or not, and it is ONE PRESS: no
       dialog, no reason. The office: *"我一按remove 就remove了 不要存在 也不
       用写remark"*. It was a dialog demanding a sentence, which is a form to
       fill in for a row they simply did not want on the screen.

       WHAT MAKES ONE PRESS SAFE is the Checked rule beside it: nothing is
       paid until a plot is Checked, and a Checked plot REFUSES Remove until
       somebody unchecks it. So no press here can move money — the worst it
       can do is take a row off a list, and the line under the table puts it
       back.

       There is still NO button that PAYS a plot PALMS says is slow — the
       office asked for that off ("count it 不用") and it stays off. Supplying
       a run PALMS has not got is Add record, which times it like any
       other. */
    return `<button class="btn btn-sm" onclick="cullRemovePlot('${q(r.plot)}')"
      title="Take this plot off the list for this month — Put back is under the table">Remove</button>`;
  };
  const checkCell = r => {
    if (!st.checksReady) return `<span style="color:var(--text-faint);font-size:11px;"
      title="The Checked table is not on this database yet — run shared/RUN_ME_cull_incentive_checked.sql">—</span>`;
    if (r.check) {
      /* The shared chip — see `_checkedChipHtml`, which is also where the
         history of this cell carrying the NAME for a month lives. */
      return _checkedChipHtml(r.check.checked_by, r.check.checked_at, `toggleCullChecked('${q(r.plot)}')`);
    }
    return `<button class="btn btn-sm btn-check" onclick="toggleCullChecked('${q(r.plot)}')"
      title="Mark as checked — ONLY a checked plot is paid on the payroll">✓ Check</button>`;
  };
  const payTh = (txt, w) => `<th style="min-width:${w}px;"><div class="th-wrap" style="max-width:${w}px;">${txt}</div></th>`;
  const head = `${payTh('No.', 40)}${payTh(t('pay.plot'), 84)}${payTh('Saringan started', 110)}
    ${payTh('Transplanting ended', 110)}${payTh(`Duration (days)`, 90)}${who.map(nm => payTh(esc(nm), 120)).join('')}`;
  /* One column per person who earns it, the name over the column and a tick
     under it on every plot that pays them. */
  const span = 5 + who.length + 2;

  let h = `<thead>
    <tr><th class="wk-th" colspan="${span}">${t('tab.cullIncentive')} — Saringan to Transplanting within ${T} days</th></tr>
    <tr>${head}${payTh('', 90)}${payTh(t('pay.checked'), 132)}</tr></thead><tbody>`;
  if (!qualify.length) {
    h += `<tr><td colspan="${span}" style="padding:1.4rem;text-align:center;color:var(--text-faint);">
      No plot in ${esc(NURSERY_NAMES[n])} qualifies for ${esc(m)}${rows.length ? ' — see the plots below' : ''}.</td></tr>`;
  }
  qualify.forEach((r, i) => {
    h += `<tr${r.check ? '' : ' class="tp-row-held"'}>
      <td style="color:var(--text-faint);">${i + 1}</td>
      <td class="plot-td">${esc(r.plot)}</td>
      <td>${_cullPd(r.start)}</td>
      <td>${_cullPd(r.end)}</td>
      <td style="font-weight:800;">${r.days == null ? '—' : r.days}</td>
      ${who.map(() => `<td class="cull-tick" style="color:#15803d;font-weight:800;">✓</td>`).join('')}
      <td style="white-space:nowrap;">${handBtn(r)}</td>
      <td style="white-space:nowrap;">${checkCell(r)}</td>
    </tr>`;
  });
  const held = qualify.filter(r => !r.check).length;
  h += `</tbody><tfoot><tr class="jumlah-tr">
      <td class="th-left" colspan="5">${qualify.length - held} of ${qualify.length} plot${qualify.length === 1 ? '' : 's'} checked — sent to the payroll</td>
      <td colspan="${who.length + 2}" style="text-align:left;">${held ? `<span style="color:#92400e;font-weight:600;">${held} not checked yet — not paid</span>` : ''}</td>
    </tr></tfoot>`;
  if (other.length) {
    h += `<tbody><tr><th class="wk-th" colspan="${span}" style="background:#f3f4f6;color:#6b7280;">Transplanted this month and NOT earning it</th></tr>`;
    /* A row somebody has taken out by hand SINKS to the foot of this list.
       It is still on the screen — nothing here vanishes with nothing saying
       where it went — but the plots still to be looked at are the ones at
       the top, which is what the list is read for. */
    other.sort((a, b) => (a.override ? 1 : 0) - (b.override ? 1 : 0));
    other.forEach(r => {
      h += `<tr style="opacity:.75;">
        <td></td>
        <td class="plot-td">${esc(r.plot)}</td>
        <td>${_cullPd(r.start)}</td>
        <td>${_cullPd(r.end)}</td>
        <td style="font-weight:800;">${r.days == null ? '—' : r.days}</td>
        <td colspan="${Math.max(1, who.length)}" style="text-align:left;color:#b45309;font-weight:700;">${esc(why(r))}</td>
        <td style="white-space:nowrap;">${handBtn(r)}</td>
        <td></td>
      </tr>`;
    });
    h += `</tbody>`;
  }
  tbl.innerHTML = h;

  /* The one button that is not on a row. It sits UNDER the table because
     what it adds is a row at the top of it, and because a plot the ledger
     never mentioned is the rarer of the two things done on this screen —
     the common one is working down the list that is already there. */
  const extra = document.getElementById('payroll-extra');
  if (extra) {
    /* THE ONE LINE THAT SAYS WHERE A REMOVED PLOT WENT. The rows are off
       both lists, which is what the office asked for; this is not a row and
       not a list, it is the way back from a mis-press — without it the only
       undo would be the Supabase dashboard. */
    const back = taken.length && mayHand
      ? `<div style="margin-top:8px;font-size:11px;color:var(--text-faint);">
           ${taken.length} taken off this month: ${taken.map(r =>
             `<button class="btn btn-sm" onclick="cullDeleteOverride(${Number(r.override.id)})"
                title="Put ${esc(r.plot)} back on the list">${esc(r.plot)} · Put back</button>`).join(' ')}
         </div>`
      : '';
    extra.innerHTML = (mayHand
      ? `<button class="btn btn-sm" id="cull-add-btn" onclick="openCullAdd()" style="margin-top:8px;"
           title="Add a plot PALMS has no run for — you key the two days, and the ${T}-day rule still decides">+ Add record</button>`
      : '') + back;
  }

  /* What makes the list wrong, or look wrong and is not. */
  const notes = [];
  if (st.palms === null) notes.push('PALMS could not be read, so no plot can be timed. Reload the page; if it stays, tell the office.');
  else if (rows.length && !Object.keys(st.palms).length) notes.push('PALMS answered with no plot log at all — this login is probably not allowed to read it.');
  if (!st.ledgerRead) notes.push('The transplanting ledger could not be read, so this month has no plots to time.');
  if (!st.checksReady) notes.push('Checking a plot needs shared/RUN_ME_cull_incentive_checked.sql run once in Supabase. Until then nothing is paid.');
  if (!st.overridesReady) notes.push('Adding or removing a plot by hand needs shared/RUN_ME_cull_incentive_checked.sql run once.');
  if (off && notes.length) { off.style.display = ''; off.innerHTML = notes.map(esc).join('<br>'); }


}

/* The two writes are ONE plot-month record each, and the Check carries what
   the row read. Optimistic with a rollback, the same shape
   toggleTransplantChecked uses. */
async function toggleCullChecked(plot) {
  if (!wrAllows('cull_incentive')) return;
  const n = getNursery(), ym = _cullYm(), st = _cullCache[ym];
  if (!st || !_supabase) return;
  if (!st.checksReady) {
    alert('This database has not got the Checked table yet.\n\nRun shared/RUN_ME_cull_incentive_checked.sql in the Supabase SQL Editor, then reload.');
    return;
  }
  const r = cullIncentiveRows(n, ym).find(x => MJMCullIncentive.key(x.plot) === MJMCullIncentive.key(plot));
  if (!r) return;
  if (r.check && !confirm(`Put ${r.plot} back to unchecked?\n\nIt comes OFF Culling Monitoring on the payroll until somebody checks it again.`)) return;
  const was = st.checks.slice();
  const at = r.check ? null : new Date().toISOString();
  const by = at ? (window.currentUserEmail || _signingAs() || 'office') : null;
  const row = { month: ym, plot: r.plot, section: r.section || n,
    saringan_date: at ? (r.start || null) : null, transplant_date: at ? (r.end || null) : null,
    days: at && r.days != null ? r.days : null, checked_at: at, checked_by: by };
  st.checks = st.checks.filter(c => MJMCullIncentive.key(c.plot) !== MJMCullIncentive.key(r.plot)).concat(at ? [row] : []);
  renderPayroll();
  const { error } = await _supabase.from('nops_cull_incentive_checks').upsert(row, { onConflict: 'month,plot' });
  if (error) {
    st.checks = was;
    renderPayroll();
    alert('That did not save, so nothing has changed:\n\n' + error.message);
  }
}

/* REMOVE IS ONE PRESS. No dialog and no reason: the office asked for that
   in the plainest words there are — *"我一按remove 就remove了 不要存在 也不
   用写remark"* — and they are right that a form to fill in is the wrong
   shape for taking a row off a list.

   IT IS SAFE TO BE ONE PRESS because of the rule beside it: a plot is paid
   only once it is CHECKED, and a Checked plot refuses Remove until somebody
   unchecks it. So no press here can move anybody's money. What it can do is
   take a row off a list, and the line under the table puts it back.

   It is still a RECORD and never a deletion — one `remove` row per plot per
   month, carrying who and when. That record IS the Put back. */
async function cullRemovePlot(plot) {
  if (!wrAllows('cull_incentive')) return;
  if (!_cullMayHand()) { alert('Removing a plot needs Adjust Pay on Transplanting, or admin of this module. Ask an admin in Module Assess Control.'); return; }
  const n = getNursery(), ym = _cullYm(), st = _cullCache[ym], CI = MJMCullIncentive;
  if (!st || !st.overridesReady) {
    alert('This database has not got the by-hand table yet.\n\nRun shared/RUN_ME_cull_incentive_checked.sql in the Supabase SQL Editor, then reload.');
    return;
  }
  const name = String(plot || '').trim().toUpperCase();
  if (!name) return;
  const row = cullIncentiveRows(n, ym).find(r => CI.key(r.plot) === CI.key(name));
  /* The one refusal. Taking back an agreement starts with taking it back. */
  if (row && row.check) { alert(name + ' is Checked. Uncheck it first, then remove it.'); return; }
  const { error } = await _supabase.from('mjmnpayroll_cull_incentive_overrides').upsert({
    month: ym, plot: name, action: 'remove',
    section: CI.sectionOfPlot(name) || n,
    saringan_date: null, transplant_date: null, remark: null,
    created_by: window.currentUserEmail || _signingAs() || null,
    created_at: new Date().toISOString()
  }, { onConflict: 'month,plot' });
  if (error) { alert('That did not save, so nothing has changed:\n\n' + error.message); return; }
  await _cullReload(ym);
}

/* ════════════ ADD A PLOT BY HAND ════════════
   The office asked for it back in one line: *"我要可以manual add record"*.

   IT SUPPLIES THE RUN, IT DOES NOT WAIVE THE RULE. That is the whole of the
   design, and it is what keeps it from being the "Count it" button the
   office took off a day earlier ("count it 不用"). PALMS is where a run is
   timed, and a plot can be missing one for reasons that have nothing to do
   with the ground: the Saringan was never opened, the Transplanting was
   never closed, a phone pushed an entry back. The office knows the two days
   and keys them here — and the 15-day test then decides, exactly as it does
   for every other plot. A run of 25 days keyed by hand is refused in the
   dialog, naming the figure.

   So there is still no button anywhere that pays a plot PALMS says is slow.

   The row it makes is an ordinary one: it goes in the qualifying list
   marked Added by hand, and it is NOT paid until somebody Checks it, like
   every other plot. */
let _cullAddEl = null;
function openCullAdd() {
  if (!wrAllows('cull_incentive')) return;
  if (!_cullMayHand()) { alert('Adding a plot needs Adjust Pay on Transplanting, or admin of this module. Ask an admin in Module Assess Control.'); return; }
  const ym = _cullYm(), st = _cullCache[ym];
  if (!st || !st.overridesReady) {
    alert('This database has not got the by-hand table yet.\n\nRun shared/RUN_ME_cull_incentive_checked.sql in the Supabase SQL Editor, then reload.');
    return;
  }
  if (!_cullAddEl) {
    const el = document.createElement('div');
    el.id = 'cull-add';
    el.style.cssText = 'position:fixed;inset:0;background:rgba(15,12,8,.5);z-index:9998;display:none;align-items:center;justify-content:center;padding:20px;';
    const lab = 'display:block;font-size:11px;font-weight:700;color:var(--text-muted,#6b7280);margin:10px 0 4px;';
    const inp = 'width:100%;padding:9px 10px;border:1.5px solid var(--border,#d1d5db);border-radius:8px;font-size:13px;';
    el.innerHTML = `<div style="background:#fff;border-radius:14px;padding:20px;max-width:460px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.25)">
      <div style="font-size:14px;font-weight:800;">Add a plot to Culling Monitoring</div>
      <label style="${lab}">Plot</label><input id="ca-plot" style="${inp}" placeholder="B4">
      <!-- THE TWO LINES THAT FILL THEMSELVES KEEP THEIR ROOM WHETHER THEY
           SAY ANYTHING OR NOT. Both appear while somebody is reaching for
           the next box — one on blur of the plot, one on a date change — so
           a panel that grows around them moves the button out from under
           the pointer, and the press lands on nothing. Reserving the line
           is what stops that happening at all; the backdrop guard below is
           the seatbelt. -->
      <div id="ca-from" style="font-size:11px;color:var(--text-faint);margin-top:4px;min-height:15px;"></div>
      <label style="${lab}">Nursery</label><select id="ca-sec" style="${inp}"></select>
      <div style="display:flex;gap:10px;">
        <div style="flex:1;"><label style="${lab}">Saringan started</label><input id="ca-start" type="date" style="${inp}"></div>
        <div style="flex:1;"><label style="${lab}">Transplanting ended</label><input id="ca-end" type="date" style="${inp}"></div>
      </div>
      <div id="ca-days" style="font-size:12px;font-weight:700;margin-top:8px;min-height:16px;"></div>
      <label style="${lab}">Why (optional)</label><input id="ca-remark" style="${inp}" placeholder="PALMS was never closed for this plot">
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
        <button class="btn" id="ca-cancel">Cancel</button><button class="btn btn-primary" id="ca-save">Add</button></div></div>`;
    document.body.appendChild(el);
    const close = () => { el.style.display = 'none'; };
    /* THE BACKDROP CLOSES ON A CLICK THAT BEGAN ON THE BACKDROP, and that
       `down` is not fussiness — it is a bug this dialog really had. Naming
       the plot fills the two days in and writes a line under the box, so
       the panel GROWS on blur; blur fires on mousedown, so the button
       somebody was aiming at moves out from under the pointer and the
       mouseup lands on the backdrop. The dialog shut on the press that was
       meant to open the date picker, and everything keyed was gone.
       Asking where the press STARTED fixes that, and the drag-out-of-a-
       text-selection case with it. */
    let down = false;
    el.addEventListener('mousedown', e => { down = (e.target === el); });
    el.addEventListener('click', e => { if (e.target === el && down) close(); });
    el.querySelector('#ca-cancel').addEventListener('click', close);
    el.querySelector('#ca-save').addEventListener('click', saveCullAdd);
    /* The duration as it is keyed, so the refusal is never a surprise at
       the end. It is MJMPalms.diffDays and not a second day count: two
       pages timing one run two ways is how a plot is fast on one screen
       and slow on the next. */
    const show = () => {
      const d = _cullAddDays();
      const T = MJMCullIncentive.TARGET_DAYS;
      const box = el.querySelector('#ca-days');
      if (d == null) { box.textContent = ''; return; }
      box.textContent = d <= T ? `${d} days — it qualifies` : `${d} days — over ${T}, it goes under NOT earning it`;
      box.style.color = d <= T ? '#15803d' : '#c0392b';
    };
    const sI = el.querySelector('#ca-start'), eI = el.querySelector('#ca-end');
    [sI, eI].forEach(i => {
      i.addEventListener('change', show);
      /* A day somebody KEYS stops being this dialog's to replace. Only a
         programmatic set leaves the mark on, and that never fires input. */
      i.addEventListener('input', () => { i.dataset.auto = ''; });
    });
    /* THE TWO DAYS ARE USUALLY IN PALMS ALREADY, and keying a date into a
       dd/mm/yyyy box is the one thing on this screen somebody can fight for
       a minute — the office did. So naming the plot FILLS them: the same
       `runOf` the list itself is timed with, asked of one plot, so what is
       keyed here is what the row would have read. Where PALMS has the
       Saringan and no closed Transplanting — which is most of why a plot
       needs this dialog at all — only the second day is left to key, and
       the line says so.
       It never writes over what somebody has TYPED: a day keyed by hand is
       their answer, and the office correcting PALMS is half the point.

       BUT A DAY THIS DIALOG FILLED IN BELONGS TO THE PLOT IT WAS FILLED
       FOR. Keying one plot and then changing your mind left the first
       plot's two days sitting under the second one's name — a record that
       reads perfectly and is about the wrong ground. So the dialog
       remembers which days are its own and drops them the moment the plot
       changes. */
    const fill = () => {
      const plot = String(el.querySelector('#ca-plot').value || '').trim().toUpperCase();
      const note = el.querySelector('#ca-from');
      if (el.dataset.forPlot === plot) return;      // nothing new to look up
      el.dataset.forPlot = plot;
      [sI, eI].forEach(i => { if (i.dataset.auto === '1') { i.value = ''; i.dataset.auto = ''; } });
      note.textContent = '';
      show();
      if (!plot || !window.MJMCullIncentive) return;
      const CI = MJMCullIncentive;
      const sec = CI.sectionOfPlot(plot);
      if (sec) el.querySelector('#ca-sec').value = sec;
      const st = _cullCache[_cullYm()];
      const run = st ? CI.runOf(st.palms, plot, _cullYm() + '-31') : null;
      if (!run || run.state === 'unread') return;
      if (run.start && !sI.value) { sI.value = run.start; sI.dataset.auto = '1'; }
      if (run.end && !eI.value) { eI.value = run.end; eI.dataset.auto = '1'; }
      note.textContent = !run.start
        ? `PALMS has no Saringan for ${plot} — key both days off the paper`
        : run.end ? `From PALMS: ${plot} ${run.start} to ${run.end}`
                  : `From PALMS: ${plot} started ${run.start} — Transplanting is not closed, so key the day it ended`;
      show();
    };
    el.querySelector('#ca-plot').addEventListener('change', fill);
    el.querySelector('#ca-plot').addEventListener('blur', fill);
    _cullAddEl = el;
  }
  const el = _cullAddEl;
  const n = getNursery();
  /* No explaining line under the title — the office: "删掉 没必要". */
  el.querySelector('#ca-sec').innerHTML = MJMCullIncentive.NURSERIES
    .map(s => `<option value="${esc(s)}"${s === n ? ' selected' : ''}>${esc(NURSERY_NAMES[s] || s)}</option>`).join('');
  el.querySelector('#ca-plot').value = '';
  el.querySelector('#ca-start').value = '';
  el.querySelector('#ca-end').value = '';
  el.querySelector('#ca-start').dataset.auto = '';
  el.querySelector('#ca-end').dataset.auto = '';
  el.dataset.forPlot = '';
  el.querySelector('#ca-days').textContent = '';
  el.querySelector('#ca-from').textContent = '';
  el.querySelector('#ca-remark').value = '';
  el.style.display = 'flex';
  setTimeout(() => el.querySelector('#ca-plot').focus(), 30);
}

/* The run as the dialog has it, or null where it cannot be timed. */
function _cullAddDays() {
  const el = _cullAddEl;
  if (!el || !window.MJMPalms) return null;
  const a = el.querySelector('#ca-start').value, b = el.querySelector('#ca-end').value;
  if (!a || !b) return null;
  const d = MJMPalms.diffDays(a, b);
  return Number.isFinite(d) ? d : null;
}

async function saveCullAdd() {
  if (!_cullMayHand()) return;
  const el = _cullAddEl, ym = _cullYm(), CI = MJMCullIncentive;
  const plot = String(el.querySelector('#ca-plot').value || '').trim().toUpperCase();
  const section = String(el.querySelector('#ca-sec').value || '').trim();
  const start = el.querySelector('#ca-start').value || '';
  const end = el.querySelector('#ca-end').value || '';
  const remark = String(el.querySelector('#ca-remark').value || '').trim();
  if (!plot) { alert('Which plot?'); return; }
  /* A -R plot is on no PALMS screen and on no incentive, by hand or not. */
  if (CI.isReplant(plot)) { alert(plot + ' is a replant plot. Culling Monitoring is not paid on one.'); return; }
  if (!start || !end) { alert('Key both days — the Saringan it started on and the day Transplanting ended.\n\nThat is the run, and it is what the rule is about.'); return; }
  if (end < start) { alert('Transplanting ended before the Saringan started. Check the two days.'); return; }
  const days = _cullAddDays();
  if (days == null) { alert('PALMS could not be read, so the run cannot be timed. Reload the page and try again.'); return; }
  /* Over the target is ADDED all the same, and lands under NOT earning it
     (the office: "也要可以add 但是会在底下not eligible部分"). The rule is
     not waived: the plot is on the list and pays nothing. */
  /* The reason is OPTIONAL, like the Remove beside it — the office does not
     want a form to fill in. The box stays because an added plot is the one
     somebody asks about in three months, and the two days on the record
     already say most of it. */
  const already = cullIncentiveRows('', ym).find(r => CI.key(r.plot) === CI.key(plot) && r.override);
  if (already && !confirm(`${plot} already carries a by-hand record this month.\n\nAdding replaces it.`)) return;
  const btn = el.querySelector('#ca-save'); btn.disabled = true;
  try {
    const { error } = await _supabase.from('mjmnpayroll_cull_incentive_overrides').upsert({
      month: ym, plot, action: 'add',
      section: CI.sectionOf(section) || CI.sectionOfPlot(plot),
      saringan_date: start, transplant_date: end, remark: remark || null,
      created_by: window.currentUserEmail || _signingAs() || null,
      created_at: new Date().toISOString()
    }, { onConflict: 'month,plot' });
    if (error) { alert('Could not save: ' + error.message); return; }
    el.style.display = 'none';
    await _cullReload(ym);
  } finally { btn.disabled = false; }
}

async function cullDeleteOverride(id) {
  if (!wrAllows('cull_incentive')) return;
  if (!_cullMayHand()) return;
  const ym = _cullYm(), st = _cullCache[ym];
  const o = st && st.overrides.find(x => Number(x.id) === Number(id));
  if (!o) return;
  if (!confirm(`Delete the by-hand record for ${o.plot}?\n\nIt goes back to what PALMS says.`)) return;
  const { error } = await _supabase.from('mjmnpayroll_cull_incentive_overrides').delete().eq('id', id);
  if (error) { alert('Could not delete: ' + error.message); return; }
  await _cullReload(ym);
}

/* Re-read the two small tables and redraw. The ledger and PALMS are kept —
   neither is changed by anything on this tab. */
async function _cullReload(ym) {
  const st = _cullCache[ym];
  if (!st) { loadCullIncentiveForPayroll(ym); return; }
  const [ov, ck] = await Promise.all([MJMCullIncentive.loadOverrides(_supabase, ym),
                                      MJMCullIncentive.loadChecks(_supabase, ym)]);
  st.overrides = ov.rows; st.overridesReady = ov.ready;
  st.checks = ck.rows; st.checksReady = ck.ready;
  renderPayroll();
}

function renderLoadingSeedlingsPayroll() {
  const tbl = document.getElementById('payroll-table');
  if (!tbl) return;
  resolveWorkers();
  const n = getNursery(), m = getMonth();
  const key = _doPayrollKey(n, m);
  const line = document.getElementById('payroll-form-line');
  if (line) line.textContent = `${t('pay.form')} (${NURSERY_NAMES[n]}) — ${t('pay.month')} ${m}`;
  const hint = document.getElementById('payroll-hint');
  if (hint) { hint.textContent = t('pay.loadingHint'); hint.classList.remove('pay-hint-warn'); }
  const off = document.getElementById('payroll-offreg');
  if (off) { off.style.display = 'none'; }

  if (_doRecordsCache[key] === undefined && !_doRecordsLoading[key]) {
    loadDoRecordsForPayroll(n, m);
  }

  const wk = loadingSheetWorkers(n, m);
  if (_doRecordsLoading[key]) {
    tbl.innerHTML = `<tbody><tr><td style="padding:2rem;text-align:center;color:var(--text-faint);font-size:13px;">${t('pay.loading')}</td></tr></tbody>`;
    return;
  }
  if (_doRecordsErr[key]) {
    tbl.innerHTML = `<tbody><tr><td style="padding:2rem;text-align:center;color:var(--danger,#c0392b);font-size:13px;">${esc(_doRecordsErr[key])}</td></tr></tbody>`;
    return;
  }
  if (!wk.length) {
    tbl.innerHTML = `<tbody><tr><td style="padding:2rem;text-align:center;color:var(--text-faint);font-size:13px;">${t('pay.noWorkers')}</td></tr></tbody>`;
    return;
  }

  const rows = loadingSeedlingsRows(n, m);
  const payTh = (txt, w, cls) =>
    `<th class="${cls || ''}" style="min-width:${w}px;"><div class="th-wrap" style="max-width:${w}px;">${txt}</div></th>`;
  /* ONE SECTION PER NURSERY (the office: *"Label BNN / UNN1 / UNN2 before the
     worker name … make it 1 section 1 section"*): the columns are grouped by
     the gang a tick is stored under, this nursery first, under a heading
     that folds the section away. A folded section is one narrow column that
     counts its ticks on each row; nothing it holds stops counting -- the
     shares are worked out over every worker whatever is on screen. */
  const groups = _loadingGroups(wk, n);
  const span = groups.reduce((a, gr) => a + (gr.open ? gr.cols.length : 1), 0);
  let h = `<thead>
    <tr><th class="wk-th" colspan="${5 + span + 1}"><span class="ls-title">${t('tab.loadingSeedlings')}</span></th></tr>
    <tr>
      ${[[t('pay.date'), 92], [t('pay.customer'), 140], [t('pay.doNumber'), 96], [t('pay.doNursery'), 80], [t('pay.qtyLoaded'), 108]]
        .map(([x, w]) => payTh(x, w).replace('<th ', '<th rowspan="2" ')).join('')}
      ${groups.map(gr => `<th class="ls-grp${gr.open ? '' : ' ls-grp-shut'}" colspan="${gr.open ? gr.cols.length : 1}">
          <button type="button" class="ls-grp-btn" onclick="toggleLoadingGang('${gr.g}')" aria-expanded="${gr.open}"
            title="${gr.open ? 'Collapse' : 'Expand'} ${esc(gr.g)}">${gr.open ? '&#9662;' : '&#9656;'} ${esc(gr.g)}
            <span class="ls-grp-n">${gr.cols.length}</span></button></th>`).join('')}
      ${payTh(t('pay.perWorker'), 112).replace('<th ', '<th rowspan="2" ')}
    </tr>
    <tr>
      ${groups.map(gr => gr.open
        ? gr.cols.map(c => payTh(_loadingColHtml(c, n), 108).replace('max-width:108px', 'max-width:none').replace('class="', 'class="ls-g-' + gr.g + (c === gr.cols[0] ? ' ls-first' : '') + ' ')).join('')
        : `<th class="ls-shut-h" style="min-width:56px;">&mdash;</th>`).join('')}
    </tr></thead><tbody>`;

  const totals = wk.map(() => 0);
  let capTotal = 0;

  if (!rows.length) {
    h += `<tr><td colspan="${5 + span + 1}" style="padding:1.6rem;text-align:center;color:var(--text-faint);">${t('pay.noDOs')}</td></tr>`;
  } else {
    rows.forEach(row => {
      const { d, qty } = row;
      const by = d.worked_by_by_nursery || {};
      const shares = wk.map(c => _loadingShare(row, c, wk));
      shares.forEach((v, i) => { totals[i] += v; });
      const shareTxt = _loadingShareText(shares);
      capTotal += qty;
      const cell = (c, i) => `<td class="check-td${i === 0 ? ' ls-first' : ''}${(by[c.g] || []).includes(c.w) ? ' ticked' : ''}" onclick="toggleDoWorkerTick(${d.id},'${c.g}','${String(c.w).replace(/'/g, "\\'")}')" title="${esc(_loadingColHead(c, n))}"></td>`;
      h += `<tr>
        <td style="font-weight:600;white-space:nowrap;">${d.delivery_date ? new Date(d.delivery_date).toLocaleDateString('en-MY') : '—'}</td>
        <td class="plot-td">${esc(d.remark || '—')}</td>
        <td>${esc(d.do_number || '—')}</td>
        <td class="do-nursery" style="white-space:nowrap;">${esc(_doPlotNurseries(d).join(' / ') || '—')}</td>
        <td>${qty.toLocaleString()}</td>
        ${groups.map(gr => {
          if (gr.open) return gr.cols.map(cell).join('');
          const on = gr.cols.filter(c => (by[c.g] || []).includes(c.w)).length;
          return `<td class="ls-shut" title="${esc(gr.g)}: ${on} ticked">${on || ''}</td>`;
        }).join('')}
        <td style="font-weight:700;">${shareTxt}</td>
      </tr>`;
    });
  }

  const grand = totals.reduce((sum, v) => sum + v, 0);
  h += `</tbody><tfoot>
    <tr class="jumlah-tr">
      <td class="th-left" colspan="4">${t('pay.totalCap')}</td>
      <td>${capTotal ? capTotal.toLocaleString() : '—'}</td>
      ${groups.map(gr => gr.open
        ? gr.cols.map((c, i) => `<td${i === 0 ? ' class="ls-first"' : ''}>${capFmt(totals[wk.indexOf(c)])}</td>`).join('')
        : `<td class="ls-first">${capFmt(gr.cols.reduce((a, c) => a + totals[wk.indexOf(c)], 0))}</td>`).join('')}
      <td>${capFmt(grand)}</td></tr>
  </tfoot>`;
  tbl.innerHTML = h;
  _freezeLoadingHead(tbl);
}

/* THE HEADING STAYS PUT (the office: *"Freeze this title"*). The wrapper
   already scrolls sideways, which makes it the scroll box for sticky too, so
   it also scrolls DOWN, capped at the window, and every heading cell is
   pinned at the height of the rows above it -- measured, because the name
   row is as tall as the longest name. Only this sheet: the class comes off
   on every other one (_renderPayrollBody). */
function _freezeLoadingHead(tbl) {
  const wrap = tbl && tbl.closest('.tbl-wrap');
  if (!wrap || !tbl.tHead) return;
  wrap.classList.add('ls-freeze');
  /* AND THE LEFT COLUMNS STAY TOO (the office: *"When I scroll I cant see the
     left"*): Date, Customer and DO Number on a desk, the Date alone on a
     phone, where three columns would be most of the screen. The box is as
     tall as the window under the page header, and the total row is pinned
     to its foot, so the sideways scrollbar and the total are always on
     screen once the table is. */
  const pin = () => {
    let top = 0;
    const hr = Array.from(tbl.tHead.rows);
    hr.forEach(tr => {
      Array.from(tr.cells).forEach(th => { th.style.top = top + 'px'; });
      top += tr.getBoundingClientRect().height;
    });
    _lsSizeBox(wrap);
    tbl.querySelectorAll('.ls-fz').forEach(c => { c.classList.remove('ls-fz', 'ls-fz-last'); c.style.left = ''; });
    const n = window.innerWidth < 700 ? 1 : 3;
    const row2 = hr[1] ? Array.from(hr[1].cells).slice(0, n) : [];
    const lefts = []; let x = 0;
    row2.forEach(th => { lefts.push(x); x += th.getBoundingClientRect().width; });
    const fz = (c, i) => { c.classList.add('ls-fz'); c.style.left = lefts[i] + 'px'; if (i === lefts.length - 1) c.classList.add('ls-fz-last'); };
    row2.forEach(fz);
    tbl.style.setProperty('--ls-fzw', x + 'px');
    tbl.style.setProperty('--ls-visw', Math.max(120, wrap.clientWidth) + 'px');
    Array.from(tbl.tBodies[0] ? tbl.tBodies[0].rows : []).forEach(tr => {
      if (tr.cells.length < lefts.length + 2) return;           // the "no DOs" line
      Array.from(tr.cells).slice(0, lefts.length).forEach(fz);
    });
    const f = tbl.tFoot && tbl.tFoot.rows[0];
    if (f && f.cells[0]) { f.cells[0].classList.add('ls-fz', 'ls-fz-last'); f.cells[0].style.left = '0px'; }
  };
  if (!_freezeLoadingHead._resize) {
    _freezeLoadingHead._resize = true;
    window.addEventListener('resize', () => {
      const t = document.getElementById('payroll-table');
      const w = t && t.closest('.tbl-wrap.ls-freeze');
      if (w) _freezeLoadingHead(t);
    });
    /* The box follows the page: as the page scrolls, it grows or shrinks so
       its foot -- the total row and the sideways scrollbar -- stays at the
       bottom of the window. */
    let raf = 0;
    window.addEventListener('scroll', () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const w = document.querySelector('#tab-payroll .tbl-wrap.ls-freeze');
        if (w) _lsSizeBox(w);
      });
    }, { passive: true });
  }
  _lsPageFirst(wrap);
  pin();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(pin).catch(() => {});
}

/* HOW TALL THE LOADING BOX IS (the office: *"keep the horizontal scrollbar
   fixed at the bottom of the screen"*). From wherever its top is on screen
   now -- or from under the page ribbon once it has scrolled up to it -- to
   the bottom of the window, so the headings, the total row and the
   sideways scrollbar are all on screen together and nothing overlaps
   anything. It was the window less the ribbon, wherever the box started,
   which put its foot (and its scrollbar) below the window with the page
   at the top. Never under 300px: a box that short is a box nobody can read
   rows in, and the page then scrolls to give it room. */
function _lsRibbonFoot() {
  const r = document.getElementById('mjm-ribbon') || document.querySelector('.mjm-ribbon');
  const b = r ? r.getBoundingClientRect().bottom : 0;
  return Math.max(0, Math.round(b)) + 8;
}
function _lsSizeBox(wrap) {
  if (!wrap || !wrap.offsetParent) return;
  const top = wrap.getBoundingClientRect().top;
  const h = window.innerHeight - Math.max(_lsRibbonFoot(), top) - 12;
  wrap.style.maxHeight = Math.max(300, Math.floor(h)) + 'px';
}

/* THE PAGE MOVES FIRST, then the table. A scroll down over the table
   carries the page up until the table reaches the ribbon (where it is as
   tall as the window allows), and only then scrolls the rows -- otherwise
   the wheel scrolls the rows inside a box whose foot is off the window and
   the page never moves to bring it into view. Wheel and touch alike;
   scrolling back up is left to the browser, which already chains to the
   page once the rows are at the top. Wired once per box. */
function _lsPageFirst(wrap) {
  if (!wrap || wrap._lsPageFirst) return;
  wrap._lsPageFirst = true;
  const roomAbove = () => {
    if (!wrap.classList.contains('ls-freeze')) return 0;
    const gap = wrap.getBoundingClientRect().top - _lsRibbonFoot();
    const left = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
    return Math.max(0, Math.min(gap, left));
  };
  wrap.addEventListener('wheel', (e) => {
    if (e.deltaY <= 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.ctrlKey) return;
    const room = roomAbove();
    if (room < 1) return;
    e.preventDefault();
    window.scrollBy(0, Math.min(room, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY));
  }, { passive: false });
  let ty = null, tx = null;
  wrap.addEventListener('touchstart', (e) => {
    const t = e.touches.length === 1 ? e.touches[0] : null;
    ty = t ? t.clientY : null; tx = t ? t.clientX : null;
  }, { passive: true });
  wrap.addEventListener('touchmove', (e) => {
    if (ty == null || e.touches.length !== 1) return;
    const x = e.touches[0].clientX, y = e.touches[0].clientY, dy = ty - y;
    if (Math.abs(x - tx) > Math.abs(dy)) { ty = y; tx = x; return; }   // a sideways swipe is the table's
    tx = x;
    if (dy <= 0) { ty = y; return; }
    const room = roomAbove();
    if (room < 1) { ty = y; return; }
    e.preventDefault();
    window.scrollBy(0, Math.min(room, dy));
    ty = y;
  }, { passive: false });
}

/* The sections of the Loading Seedlings sheet: this nursery first, then the
   others in the fixed order, each {g, cols, open}. Folding is kept per
   machine, because it is how somebody likes to read the sheet. */
const LS_GANG_ORDER = ['PN', 'BNN', 'UNN1', 'UNN2'];
const LS_SHUT_KEY = 'mjm_loading_sections_shut';
function _loadingShut() {
  try { return new Set(JSON.parse(localStorage.getItem(LS_SHUT_KEY) || '[]')); } catch (_) { return new Set(); }
}
function _loadingGroups(wk, n) {
  const shut = _loadingShut();
  const order = [n].concat(LS_GANG_ORDER.filter(g => g !== n));
  const by = {};
  wk.forEach(c => { (by[c.g] || (by[c.g] = [])).push(c); });
  const gs = order.filter(g => by[g]).concat(Object.keys(by).filter(g => !order.includes(g)));
  return gs.map(g => ({ g, cols: by[g], open: !shut.has(g) }));
}
function toggleLoadingGang(g) {
  const shut = _loadingShut();
  if (shut.has(g)) shut.delete(g); else shut.add(g);
  try { localStorage.setItem(LS_SHUT_KEY, JSON.stringify([...shut])); } catch (_) {}
  renderLoadingSeedlingsPayroll();
}

/* ── Seed Planting (Pre Nursery) ─────────────────────────────────────────
   The batch report's Seed Planting tab writes one `Planted` row per tray,
   dated with the day keyed on that tab (`transaction_date`). Every one of
   those dated inside the month on screen is counted here -- ONE ROW PER
   BATCH, its whole planted quantity -- and each worker keys how many THEY
   planted.

   THE NAMES ARE KEYED BY HAND, A LIST PER MONTH. The office asked for it
   ("这个月的工人名字需要manual key") -- the Pre Nursery crew is not on the
   worker register as a section of its own, so the register cannot supply
   them. nops_seed_planting_names holds one list per month, and a month with
   none offers last month's to start from.

   The ledger is READ and never written. What the office keys goes into
   nops_seed_planting_batch_workers, one record per batch, with the figure
   the ledger read when it was keyed (`qty_planted`) beside it.

   It always reads the PRE NURSERY, whatever nursery is picked at the top:
   seed planting is only ever done there.

   NOT ON ANY CLAIM YET. The office asked for the record first -- nothing in
   npayroll reads this table. */
const SP_NURSERY = 'PN';

/* ── TWO JOBS, ONE SHEET EACH ─────────────────────────────────────────────
   The Pre Nursery had one job on it, tanam biji benih, and the office added
   a second: *"这个工作是tanam biji benih 现在我要加多一个工作是Mengisi tanah
   ke hyplug RM0.027 per biji"* -- filling the hyplug trays with soil, which
   happens BEFORE the seeds go in and is paid by the same unit, a biji.

   THEY ARE ONE SHEET, ONE JOB UNDER THE OTHER. They were two entries in
   the side bar for a day and the office asked for them together -- *"不要分
   开 放一起 分上下两部分就好 flow进去payroll system的时候也是一样"* -- which
   is how the claim they flow into is laid out, so the screen and the paper
   read the same way round.

   The worker COLUMNS are asked of both jobs and shared, because stacked
   sections whose columns do not line up are two tables sharing a scrollbar.

   WHAT THE TWO SHARE IS EVERYTHING EXCEPT THE FIGURES: the same batch rows
   off the ledger, the same month moves, and the SAME NAME LIST -- the crew
   that fills the trays is the crew that sows them, and a second list would
   be the same names keyed twice and drifting. What differs is the figures,
   the Check and the rate.

   THE JOB IS A COLUMN ON THE RECORD (`job`), not a table of its own. A
   second table of the same shape is the thinner-copy fault this codebase is
   full of: one reader, one writer, one trigger, one set of policies. The key
   is (batch_name, job).

   A row's figures are looked up by `_spKey(batch, job)`, so the two halves
   cannot see each other's. THE VIEW KEY DID NOT MOVE: `seed_planting` is
   what the side bar still addresses, so a link carrying it opens this. */
const SP_VIEWS = { seed_planting: 'seed' };
/* The JOB names, which are not the side bar's label: that one entry opens
   a sheet carrying both, so it says so, while each band inside names the
   one job it heads. */
const SP_JOBS = [
  { job: 'seed',   label: 'pay.jobSeed' },
  { job: 'hyplug', label: 'pay.jobHyplug', removable: true },
];

/* A MONTH WITH NO SOIL FILLING TAKES THE BAND OFF. The office:
   *"这个mengisi tanah某些月份是没有的 所以要有一个按钮是可以删掉这部分的"*.
   It is a MARK on the month and never a deletion -- one nops_maint_config
   row, `sp_job_off:<month>`, naming the jobs taken off -- so the band comes
   back with one press of Add back, and no figure is touched. It is refused
   while any figure is keyed against that job this month: a band taken off
   over figures would hide work the claim still pays. An unreadable mark
   reads as nothing taken off, so the band shows -- the fail-open every
   other gate here follows. */
const SP_OFF_PREFIX = 'sp_job_off:';
function _spJobOff(st, job) { return !!(st && st.off && st.off.includes(job)); }
function _spJobHasFigures(st, job) {
  return !!st && st.rows.some(r => _spKeyed(st.saved[_spKey(r.key, job)]) > 0);
}
async function setSeedPlantingJobOff(job, on) {
  if (!wrAllows('seed_planting')) return;
  const m = getMonth();
  const st = _spCache[m];
  const j = SP_JOBS.find(x => x.job === job);
  if (!st || !j || !j.removable) return;
  if (on && _spJobHasFigures(st, job)) {
    alert(t('pay.spOffHasFigures', { j: t(j.label) }));
    return;
  }
  const next = (st.off || []).filter(x => x !== job);
  if (on) next.push(job);
  const { error } = await _supabase.from('nops_maint_config').upsert({
    key: SP_OFF_PREFIX + m,
    txt_value: next.join(','),
    note: 'Pre Nursery jobs not done this month (their band is taken off the '
        + 'Seed Planting & Hyplug sheet). Work Maintenance, Worker Activity.',
    updated_by: (typeof userEmail !== 'undefined' && userEmail) || window.currentUserEmail || null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'key' }).then(r => r, e => ({ error: e }));
  if (error) {
    alert('Could not save — ' + (error.message || 'try again')
      + (/txt_value/i.test(error.message || '')
        ? '\n\nRun shared/RUN_ME_nops_maint_config.sql in the Supabase SQL Editor once, then try again.' : ''));
    return;
  }
  st.off = next;
  renderPayroll();
}
function _spKey(batch, job) { return String(batch) + '|' + (job || 'seed'); }

/* THE JOB IS SENT ONLY BY A DATABASE THAT HAS THE COLUMN. Naming a column a
   table has not got is not an empty cell, it is the whole row refused -- so
   a database still waiting on the SQL writes exactly the row it always
   wrote, on the one job it has ever had, and the Hyplug sheet is the one
   that says to run the file. Same rule, and the same reason, as the
   not-done flag on the FC Portal's transplanting record. */
function _spRow(row, job, st) {
  if (st && st.noJob) return row;
  return Object.assign({}, row, { job: job || 'seed' });
}
function _spConflict(st) { return (st && st.noJob) ? 'batch_name' : 'batch_name,job'; }
const _spCache = {};      // month -> { rows, saved, names, prevNames, noTable }
const _spLoading = {};
const _spErr = {};
const _spSaveTimers = {};
const _spSaveErr = {};

/* The date rule of the batch report and the Transplanting Report: the keyed
   transaction_date, else a Date: in the remark, else the day it went in. */
function _spLogDate(l) {
  if (l.transaction_date) return String(l.transaction_date).slice(0, 10);
  const r = String(l.remark || '');
  const at = r.indexOf('Date:');
  if (at >= 0) {
    const d = r.slice(at + 5).trim().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  }
  return l.created_at ? String(l.created_at).slice(0, 10) : null;
}

/* "Oct 2026" -> "2026-10", the shape a ledger date starts with. */
function _spMonthPrefix(m) {
  const v = monthLabelToInput(m);
  return v || null;
}

/* Pure: the ledger's Planted rows in, one row per tray per day out, for the
   month asked. Exposed so the test drives the real rule. */
/* "2026-09-28" -> "Sep 2026", the month a date falls in. */
function _spMonthOfDate(d) {
  const y = String(d || '').slice(0, 4), mo = parseInt(String(d || '').slice(5, 7), 10);
  return (y.length === 4 && mo >= 1 && mo <= 12) ? `${MONTH_ABBR[mo - 1]} ${y}` : null;
}

/* A BATCH CAN BE MOVED TO A LATER MONTH BY HAND. Seedlings sown at the very
   end of a month -- 277 on 28 Sep -- come too late for that month to pay,
   so the office puts the batch into the next one ("有时候太迟种的苗在当月
   来不及进当月payroll"). `moved` is { batch: month }. A tray-day goes to the
   month one of its batches was moved to, else to the month of its date, so
   it is on ONE sheet and never two. */
function seedPlantingMonthOf(row, moved) {
  const mv = moved || {};
  for (const b of row.batches) if (mv[b]) return mv[b];
  return _spMonthOfDate(row.date);
}

/* ONE ROW PER BATCH. The trays are the batch report's business and none of
   this sheet's -- "tray完全不用管 跟着batch 就可以了 直接show total planted
   qty". The figure is the batch's whole planted quantity, every tray of it,
   and the date is its planted date (the earliest, should its trays carry
   more than one). */
function seedPlantingRows(logs, m, moved) {
  const by = {};
  (logs || []).forEach(l => {
    if (l.transaction_type && l.transaction_type !== 'Planted') return;
    const d = _spLogDate(l);
    const b = String(l.batch_name || '').trim();
    if (!d || !b) return;
    const row = by[b] || (by[b] = { key: b, batch: b, date: d, qty: 0, batches: [b] });
    if (d < row.date) row.date = d;
    row.qty += Number(l.quantity_change) || 0;
  });
  return Object.values(by).filter(r => seedPlantingMonthOf(r, moved) === m).sort((a, b) =>
    a.date !== b.date ? (a.date < b.date ? -1 : 1)
      : a.batch.localeCompare(b.batch, undefined, { numeric: true }));
}

async function loadSeedPlantingForPayroll(m) {
  if (!_supabase) return;
  _spLoading[m] = true; _spErr[m] = '';
  renderPayroll();
  try {
    /* Every Planted row, paged: a request is capped at 1,000 rows, and the
       date is filtered here because a row with no transaction_date still
       has a day by the rule above. */
    const logs = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await _supabase.from('shared_inventory_logs')
        .select('id, transaction_type, batch_name, plot_name, quantity_change, transaction_date, created_at, remark')
        .eq('transaction_type', 'Planted')
        .order('id', { ascending: true })
        .range(from, from + 999);
      if (error) throw error;
      logs.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    /* Batches moved to a month by hand. Read on its own: a database without
       the table still shows every sheet by its dates. */
    const moved = {};
    let noMoveTable = false;
    const { data: mv, error: me } = await _supabase.from('nops_seed_planting_batch_month')
      .select('batch_name, month, created_by, created_at');
    if (me) { noMoveTable = true; console.warn('[maint] seed planting batches read:', me.message); }
    else (mv || []).forEach(r => { if (r.batch_name && r.month) moved[String(r.batch_name).trim()] = r.month; });
    const rows = seedPlantingRows(logs, m, moved);
    /* The jobs taken off this month. Unreadable reads as none. */
    let off = [];
    const { data: oc, error: oe } = await _supabase.from('nops_maint_config')
      .select('key, txt_value').eq('key', SP_OFF_PREFIX + m)
      .then(r => r, e => ({ error: e }));
    if (oe) console.warn('[maint] seed planting jobs off read:', oe.message);
    else (oc || []).forEach(r => { off = String(r.txt_value || '').split(',').map(x => x.trim()).filter(Boolean); });

    /* Asked by the BATCHES on this sheet, not by the month written on the
       record: a batch keyed under September and then moved into October
       keeps its figures. */
    const saved = {};
    let noTable = false;
    const bs = rows.map(r => r.batch);
    const { data: sv, error: se } = bs.length
      ? await _supabase.from('nops_seed_planting_batch_workers')
          .select('*')
          .in('batch_name', bs)
      : await _supabase.from('nops_seed_planting_batch_workers').select('batch_name').limit(1);
    if (se) {
      /* A database that has not had the SQL run: the rows still show, the
         boxes do not take anything, and the sheet says which file to run. */
      noTable = true;
      console.warn('[maint] seed planting read:', se.message);
    } else {
      const want = new Set(bs);
      /* ONE READ SERVES BOTH SHEETS. The rows come back for every job and
         are filed under (batch, job), so switching between Seed Planting
         and Mengisi Tanah ke Hyplug asks the database nothing.

         A row written before the `job` column existed has none, and reads
         as `seed` -- which is what it is, since that was the only job there
         was. That is why a database still without the column goes on
         showing the Seed Planting sheet exactly as it did. */
      (sv || []).forEach(r => {
        const k = String(r.batch_name || '').trim();
        if (want.has(k)) saved[_spKey(k, String(r.job || 'seed'))] = r;
      });
    }
    /* AND WHETHER THE COLUMN IS THERE AT ALL, asked on its own. A read
       cannot find out -- `select('*')` is happy on a table without it --
       but a SAVE carrying `job` is refused by the whole row. So the Hyplug
       sheet would take figures all morning and store none of them, which is
       the one shape this must not have. Asked once per month read. */
    let noJob = false;
    if (!noTable) {
      const { error: je } = await _supabase.from('nops_seed_planting_batch_workers')
        .select('batch_name, job').limit(1);
      if (je) { noJob = true; console.warn('[maint] seed planting job column:', je.message); }
    }
    /* The month's names, and last month's to offer when this one has none. */
    let names = [], prevNames = [], hyNames = [], hyPrevNames = [];
    let noNameJob = false;
    if (!noTable) {
      const prev = _spPrevMonth(m);
      const months = prev ? [m, prev] : [m];
      let { data: nm, error: ne } = await _supabase.from('nops_seed_planting_names')
        .select('month, job, names').in('month', months);
      /* Before RUN_ME_seed_planting_hyplug_names.sql there is no job column.
         The one list a month has is then the Seed Planting list, and the
         hyplug list waits behind the same notice as its batch column. */
      if (ne) {
        const legacy = await _supabase.from('nops_seed_planting_names')
          .select('month, names').in('month', months);
        if (legacy.error) {
          noTable = true;
          console.warn('[maint] seed planting names read:', legacy.error.message);
        } else {
          noNameJob = true;
          nm = (legacy.data || []).map(r => ({ month: r.month, job: 'seed', names: r.names }));
        }
      }
      if (!noTable) {
        (nm || []).forEach(r => {
          const list = Array.isArray(r.names) ? r.names.map(x => String(x || '').trim()).filter(Boolean) : [];
          const hy = r.job === 'hyplug';
          if (hy) { if (r.month === m) hyNames = list; else hyPrevNames = list; }
          else if (r.month === m) names = list; else prevNames = list;
        });
      }
    }
    /* Batches by the month their own dates put them in, so the box can say
       where a batch is coming FROM, and the month a batch left can say
       where it went. */
    const home = {}, homeQty = {};
    logs.forEach(l => {
      const b = String(l.batch_name || '').trim(), d = _spLogDate(l);
      if (b && d && (!home[b] || d < home[b])) home[b] = d;
      if (b && d) homeQty[b] = (homeQty[b] || 0) + (Number(l.quantity_change) || 0);
    });
    _spCache[m] = { rows, saved, names, prevNames, hyNames, hyPrevNames, noNameJob, noTable, noJob, moved, noMoveTable, home, homeQty, off };
  } catch (e) {
    _spErr[m] = 'Could not read the Seed Planting records: ' + (e && e.message || e);
  } finally {
    _spLoading[m] = false;
    renderPayroll();
  }
}

/* "Oct 2026" -> "Sep 2026". */
function _spPrevMonth(m) {
  const v = monthLabelToInput(m);
  if (!v) return null;
  let y = parseInt(v.slice(0, 4), 10), mo = parseInt(v.slice(5, 7), 10) - 1;
  if (mo < 1) { mo = 12; y--; }
  return `${MONTH_ABBR[mo - 1]} ${y}`;
}

/* The month's names as keyed, then any name a row still carries a figure
   for that is no longer on the list -- that figure would otherwise leave
   the sheet with nothing saying so. */
/* ONE COLUMN SET FOR THE WHOLE SHEET, asked of BOTH jobs. The office wanted
   the two stacked rather than split (*"不要分开 放一起 分上下两部分就好"*),
   and stacked sections whose columns do not line up are two tables sharing
   a scrollbar. The name list is shared anyway, so the only thing that could
   differ is a name carrying figures while off the list, and that belongs in
   both halves or neither. */
/* THE COLUMNS OF THE ONE TABLE are the two lists side by side: the Seed
   Planting names, then any hyplug name not already among them. Each band
   draws only its own job's columns (spOwnColumns) and leaves the others
   empty, so the two jobs stay apart while the table keeps one set of
   columns. A name keyed under neither list is an extra, marked. */
function spWorkerColumns(rows, saved, names, hyNames) {
  const wk = [];
  (names || []).forEach(w => { if (!wk.includes(w)) wk.push(w); });
  (hyNames || []).forEach(w => { if (!wk.includes(w)) wk.push(w); });
  const extra = [];
  rows.forEach(r => SP_JOBS.forEach(j => {
    const s = saved[_spKey(r.key, j.job)];
    Object.keys((s && s.workers) || {}).forEach(w => {
      if (!wk.includes(w) && !extra.includes(w)) extra.push(w);
    });
  }));
  return { wk: wk.concat(extra), extra };
}

/* One job's own names: its list, then anybody keyed against that job the
   list does not hold. The job is 'seed' or 'hyplug'. */
/* The soil filling's people, like Seed Planting's, come from the month's own
   picks (st.hyNames). Until anybody has picked for the month they fall back to
   its crew in Setting, read live, so a month nobody has touched still reads
   the crew it always did. */
function _spHyCrew() { return jobWorkers(SP_NURSERY, 'hyplug_soil') || []; }
function _spHyNames(st) {
  const picked = (st && st.hyNames) || [];
  /* A NAME SOMEBODY PICKED IS THE OFFICE'S OWN ANSWER for that month and is
     never narrowed. The CREW is the other thing — a standing list of who
     COULD be keyed — so a leaver on it is an empty column for ever. See
     dropEmptyLeavers; a name already carrying a figure stays. */
  if (picked.length) return picked;
  const on = new Set();
  ((st && st.rows) || []).forEach(r => {
    const s = ((st && st.saved) || {})[_spKey(r.key, 'hyplug')];
    Object.keys((s && s.workers) || {}).forEach(w => { if (s.workers[w]) on.add(_wkKey(w)); });
  });
  return dropEmptyLeavers(_spHyCrew(), w => on.has(_wkKey(w)));
}
/* Each job has its own picker, so each band has its own names row: the soil
   filling does not hide its picker behind the size of its crew. */
function _spShowNames(job) {
  return job === 'seed' || job === 'hyplug';
}
function _spNamesOf(st, job) {
  return job === 'hyplug' ? _spHyNames(st) : (st.names || []);
}
function spOwnColumns(st, job) {
  const own = _spNamesOf(st, job).slice();
  (st.rows || []).forEach(r => {
    const s = st.saved[_spKey(r.key, job)];
    Object.keys((s && s.workers) || {}).forEach(w => { if (!own.includes(w)) own.push(w); });
  });
  return own;
}

function _spDay(d) { return String(d || "").split("-").reverse().join("/"); }

function _spKeyed(s) {
  return Object.values((s && s.workers) || {}).reduce((a, v) => a + (Number(v) || 0), 0);
}

function renderSeedPlantingPayroll() {
  const tbl = document.getElementById('payroll-table');
  if (!tbl) return;
  const m = getMonth();
  const line = document.getElementById('payroll-form-line');
  /* THE LINE NAMES WHAT THE CIRCLES NAME. The sheet's rows are keyed on
     the batch and the job and on no nursery at all, so it reads the same
     whichever circle is on — which is honest while the Pre Nursery is the
     only circle, and a lie the moment somebody drags this job onto a row
     that offers three more. So where the scope is wider than the pre
     nursery the line names the nursery that is actually picked. What the
     nursery will then DECIDE is the name list, which is PART 2. */
  const spN = getNursery();
  if (line) line.textContent = (spN === SP_NURSERY
    ? `${t('tab.preNursery')} (${NURSERY_NAMES[SP_NURSERY]})`
    : (NURSERY_NAMES[spN] || spN)) + ` — ${t('pay.month')} ${m}`;
  const off = document.getElementById('payroll-offreg');
  if (off) { off.style.display = 'none'; }

  if (_spCache[m] === undefined && !_spLoading[m] && !_spErr[m]) loadSeedPlantingForPayroll(m);
  const st = _spCache[m];
  const hint = document.getElementById('payroll-hint');
  if (hint) {
    const noTable = !!(st && st.noTable);
    /* The job column is missing: the soil filling half cannot be stored, so
       say so and name the file rather than letting figures be keyed into
       boxes whose save the database will refuse. Seed Planting is
       unaffected -- those rows save as they always have. */
    const noJob = !!(st && !st.noTable && st.noJob);
    hint.textContent = noTable ? t('pay.spNoTable') : noJob ? t('pay.spNoJobCol') : '';
    hint.classList.toggle('pay-hint-warn', noTable || noJob);
  }
  if (_spLoading[m] || !st) {
    tbl.innerHTML = _spErr[m]
      ? `<tbody><tr><td style="padding:2rem;text-align:center;color:var(--danger,#c0392b);font-size:13px;">${esc(_spErr[m])}</td></tr></tbody>`
      : `<tbody><tr><td style="padding:2rem;text-align:center;color:var(--text-faint);font-size:13px;">${t('pay.loading')}</td></tr></tbody>`;
    return;
  }

  const { rows, saved } = st;
  const { wk, extra } = spWorkerColumns(rows, saved, st.names, _spHyNames(st));
  _spDrawNames(m, st);
  const payTh = (txt, w) =>
    `<th style="min-width:${w}px;"><div class="th-wrap" style="max-width:${w}px;">${txt}</div></th>`;
  const span = 3 + wk.length + 2;
  const fig = v => v ? v.toLocaleString(USAGE_LOCALE) : '—';

  /* ONE SHEET, THE TWO JOBS ONE UNDER THE OTHER. They were two sub-tabs for
     a day and the office asked for them together -- *"不要分开 放一起 分上
     下两部分就好"* -- which is also how the claim they flow into is laid
     out, so the screen and the paper read the same way round. */
  const section = (j) => {
    if (_spJobOff(st, j.job)) {
      return `<thead><tr><th class="wk-th sp-title sp-title-${j.job}" colspan="${span}"><span class="sp-job-name">${esc(t(j.label))}</span>
        <span class="sp-off-note">${esc(t('pay.spOffNote', { m }))}</span>
        <button type="button" class="btn btn-sm sp-job-btn" data-sp-add="${j.job}"
          onclick="setSeedPlantingJobOff('${j.job}', false)">${esc(t('pay.spOffAdd'))}</button></th></tr></thead><tbody></tbody>`;
    }
    /* The soil filling half cannot be stored without the column; the seed
       half always can, because that is the row the table has always had. */
    const shut = st.noTable || (st.noJob && j.job !== 'seed');
    /* This band's own columns. The rest of the shared columns stay empty
       here and take no input: those names belong to the other job. */
    const ownCols = spOwnColumns(st, j.job);
    const own = new Set(ownCols);
    /* This section's own width. Each job is drawn with only its own worker
       columns, so the two sections can differ in width. */
    const bspan = 3 + ownCols.length + 2;
    /* Each band fills the full width of the sheet: the cells past its own columns
       are an empty filler, so the Seed and the Hyplug bands are the same width. */
    const fill = span > bspan ? `<td class="sp-fill" colspan="${span - bspan}"></td>` : '';
    const totals = {}; ownCols.forEach(w => totals[w] = 0);
    let qtyTotal = 0;
    let body = '';
    if (!rows.length) {
      body = `<tr><td colspan="${span}" style="padding:1.6rem;text-align:center;color:var(--text-faint);">${t('pay.spNone', { m })}</td></tr>`;
    } else {
      rows.forEach((r, ri) => {
        const s = saved[_spKey(r.key, j.job)];
        const cells = (s && s.workers) || {};
        /* Checked shuts the row; the sheet being VERIFIED shuts every row
           on it. The paint and the gate have to agree — wrAllows() is
           what actually refuses, and a box left live over it would be the
           lock-in-the-stylesheet fault pointing the other way. */
        const locked = !!(s && s.checked_at) || workRecLocked('seed_planting');
        qtyTotal += r.qty;
        const keyed = _spKeyed(s);
        ownCols.forEach(w => { totals[w] += Number(cells[w]) || 0; });
        const diff = keyed - r.qty;
        const state = !keyed ? '<span style="color:var(--text-faint);">—</span>'
          : diff === 0 ? `<span style="color:#15803d;font-weight:700;">✓ ${keyed.toLocaleString(USAGE_LOCALE)}</span>`
          : `<span style="color:#b45309;font-weight:700;">${keyed.toLocaleString(USAGE_LOCALE)} · ${diff < 0 ? t('pay.spShort', { n: (-diff).toLocaleString(USAGE_LOCALE) }) : t('pay.spOver', { n: diff.toLocaleString(USAGE_LOCALE) })}</span>`;
        body += `<tr>
          <td style="font-weight:600;white-space:nowrap;">${esc(_spDay(r.date))}</td>
          <td class="sp-batch">${esc(r.batch)}</td>
          <td>${r.qty.toLocaleString(USAGE_LOCALE)}</td>
          ${ownCols.map((w, wi) => {
            const v = cells[w];
            /* A SHUT ROW READS LIKE TRANSPLANTING (太丑了 我要向transplanting
               的format): the figure, bold and centred, and a blank where
               nothing is keyed. A greyed input box is only for a row that
               can still be keyed. */
            if (locked && !shut) {
              const n = Number(v);
              return `<td class="sp-cell sp-cell-ro" id="sp-${j.job}-${ri}-${wi}" style="text-align:center;font-weight:700;">${
                v != null && v !== '' && isFinite(n) ? n.toLocaleString(USAGE_LOCALE) : ''}</td>`;
            }
            return `<td class="sp-cell"><input type="number" min="0" step="1" inputmode="numeric" class="sp-in"
              id="sp-${j.job}-${ri}-${wi}" value="${v != null && v !== '' ? esc(String(v)) : ''}"${shut || locked ? ' disabled' : ''}
              onchange="setSeedPlantingQty('${j.job}', ${ri}, ${wi}, this.value)" aria-label="${esc(w)}"></td>`;
          }).join('')}
          <td style="white-space:nowrap;">${state}</td>
          <td style="white-space:nowrap;">${_spCheckCell(j.job, ri, s, keyed, shut)}</td>${fill}
        </tr>`;
      });
    }
    const grand = ownCols.reduce((a, w) => a + totals[w], 0);
    /* The band names the job and nothing else. Its own total sits under its
       own rows: one figure under both would be two jobs added together, and
       they are not the same thing even where the unit is. */
    const rm = j.removable && !st.noTable
      ? `<button type="button" class="btn btn-sm sp-job-btn" data-sp-remove="${j.job}"
          title="${esc(t('pay.spOffTip'))}" onclick="setSeedPlantingJobOff('${j.job}', true)">✕ ${esc(t('pay.spOffRemove'))}</button>`
      : '';
    /* The workers are hidden until Edit is pressed; then the chips show with a
       cross each, and the picker adds people. */
    const editing = !!_spNamesOpen[j.job];
    const edit = _spShowNames(j.job) && !st.noTable
      ? `<button type="button" class="btn btn-sm sp-job-btn" data-sp-edit="${j.job}" onclick="toggleSeedPlantingNames('${j.job}')">${esc(t(editing ? 'pay.spEditDone' : 'pay.spEdit'))}</button>`
      : '';
    /* THE TRANSPLANTING LAYOUT (the office: *我要向transplanting的format*): the
       job is a title row in the head, its column headings under it, the rows
       in the body and its own total in the foot. One table per job. */
    return `<thead>
      <tr><th class="wk-th sp-title sp-title-${j.job}" colspan="${span}"><div class="sp-title-bar"><span class="sp-job-name">${esc(t(j.label))}</span><span class="sp-title-acts">${rm}${edit}</span></div></th></tr>
      <tr class="sp-head">
        ${payTh(t('pay.spPlantedDate'), 100)}
        ${payTh(t('pay.batch'), 96)}
        ${payTh(t(j.job === 'hyplug' ? 'pay.qtyHoles' : 'pay.qtyPlanted'), 100)}
        ${ownCols.map(w => payTh(esc(w) + (extra.includes(w) ? ' ⚠' : ''), 96)).join('')}
        ${payTh(t('pay.spKeyed'), 120)}
        ${payTh(t('pay.checked'), 132)}${fill}
      </tr></thead><tbody>
      ${editing && _spShowNames(j.job) ? `<tr class="sp-names-row"><td colspan="${span}">${_spNamesBox(m, st, j.job)}</td></tr>` : ''}
      ${body}</tbody>
      <tfoot><tr class="jumlah-tr">
        <td class="th-left" colspan="2">${esc(t(j.label))} — ${t('pay.totalCap')}</td>
        <td>${fig(qtyTotal)}</td>
        ${ownCols.map(w => `<td>${fig(totals[w])}</td>`).join('')}
        <td>${fig(grand)}</td><td></td>${fill}</tr></tfoot>`;
  };

  /* The Seed Planting band is the sheet table, with the Pre Nursery bar and its
     own scroll. The Hyplug band is short, so it is its own table below with no
     scroll of its own: the scrollbar belongs to the band that needs it. */
  const parts = SP_JOBS.map(section);
  tbl.innerHTML = parts[0] || '';
  const hy = parts.slice(1).join('');
  if (hy) {
    /* Its own card, under the Seed Planting card: the two jobs read as two
       separate blocks, not one sheet. The card and the table keep the same
       look as the sheet's own. */
    const seedCard = tbl.parentElement.parentElement;
    const wrap = document.createElement('div');
    wrap.id = 'sp-hy-wrap';
    wrap.className = 'card';
    wrap.innerHTML = `<div class="tbl-wrap"><table class="sched-table" id="sp-hy-table">${hy}</table></div>`;
    seedCard.insertAdjacentElement('afterend', wrap);
  }
}

/* CHECKED IS WHAT SENDS A ROW TO THE PAYROLL. The figures here are
   quantities only; the Seed Planting tab on the Nursery Payroll prices the
   CHECKED rows and nothing else, the same gate the Transplanting claim has.
   A checked row is shut: its boxes are disabled, and the save refuses too,
   because a box drawn before the tick is still on the screen. Uncheck to
   correct it. */
function _spCheckCell(job, ri, s, keyed, noTable) {
  if (noTable) return '<span style="color:var(--text-faint);">—</span>';
  if (s && s.checked_at) {
    /* THE SHARED CHIP, like every other Checked cell, AND IT SAYS EXACTLY
       WHAT THE OTHERS SAY. It carried a third line of its own — what
       Checked means on this sheet and that pressing it undoes — and the
       office put the two hovers side by side and answered in one line:
       *"图一是我要的，图二是什么废话"*. They are right. The hover is there to
       name the PERSON and the DAY, which is the one thing the chip cannot
       show; a sentence explaining what the green chip everybody presses
       does is the screen talking to itself, in the one place somebody has
       to hover to read it. */
    return _checkedChipHtml(s.checked_by, s.checked_at,
      `toggleSeedPlantingCheck('${job}', ${ri})`);
  }
  if (!keyed) return '<span style="color:var(--text-faint);">—</span>';
  return `<button type="button" class="btn btn-sm btn-primary" onclick="toggleSeedPlantingCheck('${job}', ${ri})">${esc(t('pay.spCheck'))}</button>`;
}

async function toggleSeedPlantingCheck(job, ri) {
  if (!wrAllows('seed_planting')) return;
  const m = getMonth(), st = _spCache[m];
  if (!st || st.noTable || (st.noJob && job !== 'seed') || !_supabase) return;
  const r = st.rows[ri];
  const s = r && st.saved[_spKey(r.key, job)];
  if (!r || !s) return;
  const keyed = _spKeyed(s);
  if (!s.checked_at) {
    if (!keyed) return;
    if (keyed !== r.qty && !confirm(t('pay.spCheckOff', { b: r.batch, k: keyed.toLocaleString(USAGE_LOCALE), q: r.qty.toLocaleString(USAGE_LOCALE) }))) return;
  } else if (!confirm(t('pay.spUncheckQ', { b: r.batch }))) return;
  /* Any figure still waiting in the debounce goes with the tick, so the
     record that is agreed is the one on the screen. */
  const tk = m + '|' + _spKey(r.key, job);
  if (_spSaveTimers[tk]) { clearTimeout(_spSaveTimers[tk]); delete _spSaveTimers[tk]; }
  const was = { at: s.checked_at || null, by: s.checked_by || null };
  const at = s.checked_at ? null : new Date().toISOString();
  const by = at ? (window.currentUserEmail || _signingAs() || 'office') : null;
  s.checked_at = at; s.checked_by = by;
  renderPayroll();
  const { error } = await _supabase.from('nops_seed_planting_batch_workers')
    .upsert(_spRow({ batch_name: r.batch, month: m, planted_date: r.date, qty_planted: r.qty,
              workers: s.workers || {}, checked_at: at, checked_by: by,
              updated_by: window.currentUserEmail || _signingAs() || 'office',
              updated_at: new Date().toISOString() }, job, st),
            { onConflict: _spConflict(st) });
  if (error) {
    s.checked_at = was.at; s.checked_by = was.by;
    renderPayroll();
    alert('That did not save, so nothing has changed:\n\n' + error.message);
  }
}

/* The month's names, above the table: a chip per name with a cross, a box
   and Add, and -- on a month with none -- last month's list in one press. */
/* EACH JOB'S WORKERS SIT ABOVE ITS OWN SECTION: its chips, its picker and
   its Add. The batch bar stays above the table. */
/* Which job's workers are open for editing. Closed by default. */
const _spNamesOpen = { seed: false, hyplug: false };
function toggleSeedPlantingNames(job) {
  _spNamesOpen[job] = !_spNamesOpen[job];
  renderPayroll();
}
function _spNamesBox(m, st, job) {
  if (st.noTable || !_spShowNames(job)) return '';
  const chips = _spNamesOf(st, job).map((w, i) =>
    `<span class="sp-chip">${esc(w)}<button type="button" class="sp-chip-x" title="${esc(t('pay.spRemove'))}"
      onclick="removeSeedPlantingWorker(${i}, '${job}')" aria-label="${esc(t('pay.spRemove'))} ${esc(w)}">×</button></span>`).join('');
  const p = _spPk(job);
  return `<div class="sp-names">
    <span class="sp-names-lbl">${esc(t('pay.spWorkers', { m }))}</span>
    ${chips}
    <span class="sp-names-add">
      ${_spWorkerSelect(st, job)}
      <input type="text" id="sp-new-name-other-${job}" maxlength="60" placeholder="${esc(t('pay.spNamePh'))}" style="display:none;"
        onkeydown="if(event.key==='Enter'){event.preventDefault();addSeedPlantingWorker('${job}');}">
      <button type="button" id="sp-name-confirm-${job}" class="btn btn-sm btn-primary" onclick="addSeedPlantingWorker('${job}')"${p.open.length ? '' : ' style="display:none;"'}>${esc(t('pay.spConfirm'))}</button>
    </span></div>`;
}
function _spDrawNames(m, st) {
  const box = document.getElementById('payroll-names');
  if (!box) return;
  if (st.noTable) { box.innerHTML = ''; return; }
  box.innerHTML = _spBatchBar(m, st);
}

/* Batches added to this month by hand, and the ones taken out of it. */
function _spBatchBar(m, st) {
  if (st.noMoveTable) return `<div class="sp-names sp-names-warn">${esc(t('pay.spNoMoveTable'))}</div>`;
  const ins = Object.keys(st.moved).filter(b => st.moved[b] === m).sort();
  const chips = ins.map(b =>
    `<span class="sp-chip">${esc(b)}<span class="sp-chip-sub">${esc(t('pay.spPlantedOn', { d: _spDay(st.home[b] || '') }))}</span><button type="button" class="sp-chip-x" title="${esc(t('pay.spRemove'))}"
      onclick="removeSeedPlantingBatch('${esc(b).replace(/'/g, "\\'")}')" aria-label="${esc(t('pay.spRemove'))} ${esc(b)}">×</button></span>`).join('');
  return `<div class="sp-names">
    <span class="sp-names-lbl">${esc(t('pay.spBatches'))}</span>
    ${chips}
    <span class="sp-names-add">
      ${_spBatchSelect(m, st)}
      <button type="button" id="sp-batch-confirm" class="btn btn-sm btn-primary" onclick="addSeedPlantingBatch()" style="display:none;">${esc(t('pay.spConfirm'))}</button>
    </span></div>`;
}

/* ADD WORKER IS A DROPDOWN (*"add worker & add batch 用drop down的方式"*).
   Everybody active on the payroll register, by section, since the Pre
   Nursery crew is filed under whichever nursery they belong to; then last
   month's names the register cannot place; and an Other that opens a box
   for a name on neither. Names already on this month's list are left out. */
/* ── AND THE DRAG IS WHAT NARROWS IT ─────────────────────────────────────
   Settings → Worker List for Each Job carries Seed Planting & Hyplug now,
   and dropping a Team Board group on it says that position MAY be picked.
   The office asked for the two halves in one sentence —

     *"drag了后 当admin要选这个月轮到谁做的时候 可以在seed planting那边
       drag down这个月是谁做"*

   — so the drag narrows THIS dropdown and nothing else. The month list the
   office picks here is still what the sheet's columns are, which is what
   they keyed by hand before and asked for in the first place; the groups
   only decide who is on offer. On a month where other positions take turns
   that is the difference between eight columns and forty.

   Three things in it:

     · **THE OPTGROUP IS THE GROUP** — *"admin drag down 可以看到这三个
       职位"*. Narrowed, the list is grouped as the office dragged it (BNN ·
       Workers), not by the raw register section, so what they see here is
       what they put there. Unnarrowed it is the section, exactly as before.
     · **A PERSON IN TWO GROUPS IS OFFERED ONCE**, under the first that
       holds them, the rule `crewRows` already follows for a column.
     · **`onReg` IS THE WHOLE REGISTER EITHER WAY.** It is what keeps a name
       out of the *Last month* list, so narrowing it would hand back under
       that heading exactly the people the office has just excluded. */
/* The crew key each job's list is read from. Seed Planting is
   seed_planting; the soil filling is hyplug_soil. */
function _spCrewJob(job) { return job === 'hyplug' ? 'hyplug_soil' : 'seed_planting'; }

function _spWorkerSelect(st, job) {
  const have = new Set(_spNamesOf(st, job).map(w => w.toLowerCase()));
  const offer = (r) => {
    const name = String((r && r.full_name) || '').trim();
    return name && r.active !== false && !r.rejected_at && !have.has(name.toLowerCase())
      ? name : '';
  };
  /* Every name the register carries, narrowed or not — see above. */
  const onReg = new Set();
  (_registerRows || []).forEach(r => {
    const n = String((r && r.full_name) || '').trim();
    if (n && r.active !== false && !r.rejected_at) onReg.add(n.toLowerCase());
  });

  /* FAILS OPEN: no keyed groups is nobody having been asked, and an
     unreadable register has no groups to resolve — both offer everybody,
     which is what this dropdown did before the drag existed. */
  const keyed = window.MJMJobCrew ? jobCrewKeyed(SP_NURSERY, _spCrewJob(job)) : null;
  const narrow = keyed && !_linkErr && (_registerRows || []).length;

  const bands = [];
  if (narrow) {
    const seen = new Set();
    keyed.forEach(g => {
      const names = MJMJobCrew.rowsOf(_registerRows, g, CREW_OPTS).map(offer)
        .filter(n => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
      if (names.length) bands.push({ label: _jcGroupLabel(g), names: names.sort((a, b) => a.localeCompare(b)) });
    });
  } else {
    const bySec = {};
    (_registerRows || []).forEach(r => {
      const name = offer(r);
      if (!name) return;
      const sec = String(r.section || r.nursery || '').trim() || '—';
      (bySec[sec] = bySec[sec] || new Set()).add(name);
    });
    Object.keys(bySec).sort().forEach(sec =>
      bands.push({ label: sec, names: [...bySec[sec]].sort((a, b) => a.localeCompare(b)) }));
  }

  const prev = (job === 'hyplug' ? st.hyPrevNames : st.prevNames)
    .filter(w => !have.has(w.toLowerCase()) && !onReg.has(w.toLowerCase()));
  if (prev.length) bands.push({ label: t('pay.spLastMonth'), names: prev });
  /* THE DROPDOWN IS THE POSITIONS, AND THE PEOPLE ARE A TICK LIST UNDER IT.
     *"我在setting里面放了BNN UNN1 UNN2 worker 所以这里的选项也只有三个"*,
     then *"选了后 就出现namelist去tick它"*. The first version put every
     person in one long dropdown under optgroup headings -- and the skinned
     select draws no optgroup, so the office saw a flat wall of names and
     none of the three positions they had dragged. So the dropdown offers
     the GROUPS, and picking one draws that group own people as ticks; Add
     takes every name ticked. `_spBands` is what was drawn, so the list a
     tick reads is the list the office was shown. */
  _spBandsOf[job] = bands;
  /* FLEXI: a group picked is OPENED and stays open, and the dropdown goes
     back to its prompt so the next group can be picked as well --
     *"我现在选了BNN worker然后就不能选UNN1 worker了 我要flexi的"*. Ticks
     ride across every open group and across redraws, keyed by name, so a
     morning can be put together from BNN and UNN 1 in one Add. A group
     already open is not offered again. A new month starts with nothing
     open and nothing ticked. */
  const p = _spPk(job);
  const labels = new Set(bands.map(b => b.label));
  p.open = p.open.filter(l => labels.has(l));
  const offered = new Set(bands.flatMap(b => b.names.map(n => n.toLowerCase())));
  [...p.ticked].forEach(n => { if (!offered.has(n.toLowerCase())) p.ticked.delete(n); });
  const openSet = new Set(p.open);
  const lists = p.open.map(l => {
    const bd = bands.find(x => x.label === l);
    const ticks = bd.names.map(n => `<label class="sp-pick-item"><input type="checkbox" class="sp-pick-tick" value="${esc(n)}"${
      p.ticked.has(n) ? ' checked' : ''} onchange="_spTick(this.value, this.checked, '${job}')"> ${esc(n)}</label>`).join('');
    return `<span class="sp-pick-group"><span class="sp-pick-head">${esc(l)}
      <button type="button" class="sp-chip-x" onclick="_spCloseGroup(${JSON.stringify(l).replace(/"/g, '&quot;')}, '${job}')"
        title="${esc(t('pay.spRemove'))}" aria-label="${esc(t('pay.spRemove'))} ${esc(l)}">×</button></span>${ticks}</span>`;
  }).join('');
  return `<select id="sp-new-name-${job}" class="sp-pick" onchange="_spPickWorker(this.value, '${job}')">
    <option value="">${esc(t('pay.spPickGroup'))}</option>
    ${bands.map((b, i) => openSet.has(b.label) ? ''
      : `<option value="g${i}">${esc(b.label)} (${b.names.length})</option>`).join('')}
    <option value="__other">${esc(t('pay.spOtherName'))}</option>
  </select><span id="sp-pick-list-${job}" class="sp-pick-list"${lists ? '' : ' style="display:none;"'}>${lists}</span>`;
}
/* THE PICKER IS ONE PER JOB. Each job's open groups and ticks are its own,
   so opening a group under Seed Planting does not touch the soil filling. */
const _spPicks = { seed: null, hyplug: null };
const _spBandsOf = { seed: [], hyplug: [] };
function _spPk(job) {
  const m = getMonth();
  let p = _spPicks[job];
  if (!p || p.month !== m) p = _spPicks[job] = { month: m, open: [], ticked: new Set() };
  return p;
}
function _spRedrawNames() { renderPayroll(); }
function _spPickWorker(v, job) {
  const box = document.getElementById('sp-new-name-other-' + job);
  if (box) {
    box.style.display = v === '__other' ? '' : 'none';
    if (v === '__other') box.focus();
  }
  /* Confirm shows only once there is something to confirm: a group open,
     or Other picked. No standing Add button (*"不用 直到选的时候 按confirm"*). */
  const p = _spPk(job);
  const ok = document.getElementById('sp-name-confirm-' + job);
  if (ok) ok.style.display = (v === '__other' || p.open.length) ? '' : 'none';
  const b = /^g\d+$/.test(v || '') ? _spBandsOf[job][+v.slice(1)] : null;
  if (!b) return;
  if (!p.open.includes(b.label)) p.open.push(b.label);
  _spRedrawNames();
}
function _spTick(name, on, job) {
  const p = _spPk(job);
  if (on) p.ticked.add(name); else p.ticked.delete(name);
}
function _spCloseGroup(label, job) {
  const p = _spPk(job);
  p.open = p.open.filter(l => l !== label);
  const bd = _spBandsOf[job].find(x => x.label === label);
  if (bd) bd.names.forEach(n => p.ticked.delete(n));
  _spRedrawNames();
}

/* ADD BATCH IS A DROPDOWN of the batches planted in the two months before
   this one -- the only ones a late planting can come from -- newest first,
   with the day and the total, and where one already sits if it was moved. */
function _spBatchSelect(m, st) {
  const v = monthLabelToInput(m);
  let opts = '';
  if (v) {
    const y = +v.slice(0, 4), mo = +v.slice(5, 7);
    const from = new Date(y, mo - 3, 1), start = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-01`;
    const end = `${v}-01`;
    opts = Object.keys(st.home)
      .filter(b => st.home[b] >= start && st.home[b] < end && st.moved[b] !== m)
      .sort((a, b) => st.home[b] < st.home[a] ? -1 : st.home[b] > st.home[a] ? 1 : a.localeCompare(b, undefined, { numeric: true }))
      .map(b => `<option value="${esc(b)}">${esc(b)} · ${esc(_spDay(st.home[b]))} · ${(st.homeQty[b] || 0).toLocaleString(USAGE_LOCALE)}${st.moved[b] ? ' (' + esc(st.moved[b]) + ')' : ''}</option>`)
      .join('');
  }
  /* NO STANDING ADD BUTTON -- *"add worker add batch 不用 直到选的时候 按
     confirm就直接下去"*. Confirm appears once something is picked. */
  return `<select id="sp-new-batch" class="sp-pick" onchange="(function(v){var c=document.getElementById('sp-batch-confirm');if(c)c.style.display=v?'':'none';})(this.value)">
    <option value="">${esc(t(opts ? 'pay.spPickBatch' : 'pay.spNoLateBatch'))}</option>${opts}
  </select>`;
}

/* Moving a batch changes two sheets, so every month read is thrown away
   and this one read again. */
function _spReloadAll(m) {
  Object.keys(_spCache).forEach(k => { delete _spCache[k]; });
  loadSeedPlantingForPayroll(m);
}

async function addSeedPlantingBatch() {
  if (!wrAllows('seed_planting')) return;
  const m = getMonth(), st = _spCache[m];
  const el = document.getElementById('sp-new-batch');
  if (!st || st.noMoveTable || !el || !_supabase) return;
  const b = el.value.trim();
  if (!b) { el.focus(); return; }
  if (!st.home[b]) { alert(t('pay.spNoSuchBatch', { b })); el.focus(); return; }
  if (st.moved[b] === m) { alert(t('pay.spBatchHere', { b, m })); el.focus(); return; }
  const from = st.moved[b] || _spMonthOfDate(st.home[b]);
  if (from === m) { alert(t('pay.spBatchHere', { b, m })); el.focus(); return; }
  if (!confirm(t('pay.spMoveQ', { b, from, m }))) return;
  const { error } = await _supabase.from('nops_seed_planting_batch_month')
    .upsert({ batch_name: b, month: m,
              created_by: window.currentUserEmail || _signingAs() || 'office',
              created_at: new Date().toISOString() }, { onConflict: 'batch_name' });
  if (error) { alert('That did not save, so nothing has changed:\n\n' + error.message); return; }
  _spReloadAll(m);
}

async function removeSeedPlantingBatch(b) {
  if (!wrAllows('seed_planting')) return;
  const m = getMonth(), st = _spCache[m];
  if (!st || st.noMoveTable || !_supabase) return;
  const back = _spMonthOfDate(st.home[b]);
  if (!confirm(t('pay.spUnmoveQ', { b, m, back }))) return;
  const { error } = await _supabase.from('nops_seed_planting_batch_month').delete().eq('batch_name', b);
  if (error) { alert('That did not save, so nothing has changed:\n\n' + error.message); return; }
  _spReloadAll(m);
}

function _spSaveNames(m, job) {
  const st = _spCache[m];
  if (!_supabase || !st) return;
  const j = job === 'hyplug' ? 'hyplug' : 'seed';
  const who = window.currentUserEmail || _signingAs() || 'office';
  const when = new Date().toISOString();
  /* Before RUN_ME_seed_planting_hyplug_names.sql there is no job column,
     so the one list is the Seed Planting list and the hyplug list has
     nowhere to go. The seed list is written the way it always was. */
  if (st.noNameJob) {
    if (j === 'hyplug') { alert(t('pay.spNoNameJob')); return; }
    _supabase.from('nops_seed_planting_names')
      .upsert({ month: m, names: _spNamesOf(st, 'seed'), updated_by: who, updated_at: when },
              { onConflict: 'month' })
      .then(({ error }) => { if (error) alert('The names did not save:\n\n' + error.message); });
    return;
  }
  _supabase.from('nops_seed_planting_names')
    .upsert({ month: m, job: j, names: _spNamesOf(st, j), updated_by: who, updated_at: when },
            { onConflict: 'month,job' })
    .then(({ error }) => {
      if (!error) return;
      console.warn('[maint] seed planting names save failed:', error.message);
      alert('The names did not save:\n\n' + error.message);
    });
}

function addSeedPlantingWorker(job) {
  if (!wrAllows('seed_planting')) return;
  const m = getMonth(), st = _spCache[m];
  const el = document.getElementById('sp-new-name-' + job);
  if (!st || st.noTable || !el) return;
  const list = _spNamesOf(st, job);
  const p = _spPk(job);
  const other = document.getElementById('sp-new-name-other-' + job);
  /* EVERY NAME TICKED, in every open group, goes on in one save. Other
     with a name typed goes on beside them. */
  const ticked = [...p.ticked]
    .map(x => String(x || '').replace(/\s+/g, ' ').trim())
    .filter(n => n && !list.some(w => w.toLowerCase() === n.toLowerCase()));
  if (el.value !== '__other') {
    if (!ticked.length) { alert(t('pay.spTickSome')); return; }
    list.push(...ticked);
    _spPicks[job] = null;
    _spSaveNames(m, job);
    renderPayroll();
    return;
  }
  const raw = other ? other.value : '';
  const name = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!name) { (other || el).focus(); return; }
  if (list.some(w => w.toLowerCase() === name.toLowerCase())) {
    alert(t('pay.spDup', { w: name })); return;
  }
  list.push(...ticked.filter(n => n.toLowerCase() !== name.toLowerCase()), name);
  _spPicks[job] = null;
  _spSaveNames(m, job);
  renderPayroll();
}

/* A name with figures against it is not taken off: its column would only
   come back as a name off the list, and the figures with it. Clearing the
   figures first is the decision, made where it can be seen.

   ASKED OF BOTH JOBS, because the list is shared. A name with no seed
   planting against it and a morning of hyplug filling would otherwise come
   off this list from the Seed Planting sheet, and its figures would reappear
   on the other one as a column marked unknown. */
function removeSeedPlantingWorker(i, job) {
  if (!wrAllows('seed_planting')) return;
  const m = getMonth(), st = _spCache[m];
  if (!st || st.noTable) return;
  /* The list on the box, which is one job's own. A name is only in use on
     that job's figures: the other job keeps its own list and its own
     figures, so it does not stop this name coming off. */
  const list = _spNamesOf(st, job);
  const w = list[i];
  if (w == null) return;
  const used = st.rows.filter(r => {
    const s = st.saved[_spKey(r.key, job)];
    return s && s.workers && Number(s.workers[w]) > 0;
  }).length;
  if (used) { alert(t('pay.spInUse', { w, n: used })); return; }
  if (!confirm(t('pay.spRemoveQ', { w, m }))) return;
  list.splice(i, 1);
  _spSaveNames(m, job);
  renderPayroll();
}

/* "Use last month names" came off -- *删掉*. Last month people are still
   offered as their own group in the Add dropdown, ticked like any other. */

/* A figure keyed against one worker on one tray-day. Kept on the page at
   once, written a moment later, and the sheet redrawn with the cursor put
   back where it went -- a redraw inside `change` would otherwise throw away
   the box the Tab key was moving to. */
function setSeedPlantingQty(job, ri, wi, raw) {
  if (!wrAllows('seed_planting')) return;
  const m = getMonth();
  const st = _spCache[m];
  if (!st || st.noTable || (st.noJob && job !== 'seed')) return;
  const r = st.rows[ri];
  /* The column is the job's own list at this index: each section numbers
     its own columns, so the union list is no longer the thing to index. */
  const w = spOwnColumns(st, job)[wi];
  if (!r || !w) return;
  const k = _spKey(r.key, job);
  if (st.saved[k] && st.saved[k].checked_at) {
    alert(t('pay.spLocked', { b: r.batch }));
    renderPayroll();
    return;
  }
  const s = st.saved[k] || (st.saved[k] = { batch_name: r.batch, month: m, job, workers: {} });
  s.planted_date = r.date;
  const n = String(raw).trim() === '' ? null : Math.max(0, Math.round(Number(raw)));
  s.workers = Object.assign({}, s.workers || {});
  if (n == null || !isFinite(n) || n === 0) delete s.workers[w]; else s.workers[w] = n;
  s.qty_planted = r.qty;
  persistSeedPlanting(m, k, job);
  setTimeout(() => {
    const focusId = document.activeElement && document.activeElement.id;
    renderPayroll();
    const el = focusId && document.getElementById(focusId);
    if (el) { try { el.focus(); } catch (_) {} }
  }, 0);
}

function persistSeedPlanting(m, key, job) {
  if (!_supabase) return;
  const tk = m + '|' + key;
  clearTimeout(_spSaveTimers[tk]);
  _spSaveTimers[tk] = setTimeout(() => {
    delete _spSaveTimers[tk];
    const st = _spCache[m];
    const s = (st && st.saved[key]) || null;
    if (!s) return;
    _supabase.from('nops_seed_planting_batch_workers')
      .upsert(_spRow({ batch_name: s.batch_name, month: m, planted_date: s.planted_date,
                qty_planted: s.qty_planted, workers: s.workers || {},
                updated_by: window.currentUserEmail || _signingAs() || 'office',
                updated_at: new Date().toISOString() }, job || s.job, st),
              { onConflict: _spConflict(st) })
      .then(({ error }) => {
        if (!error) { delete _spSaveErr[tk]; return; }
        _spSaveErr[tk] = error.message;
        console.warn('[maint] seed planting save failed:', error.message);
        alert('That figure did not save:\n\n' + error.message);
      });
  }, 600);
}

/* Print a piece rate at its real precision. Forcing 2 decimals showed a rate
   of 0.015 as "0.01" while the money column was still worked out from 0.015,
   so the form appeared not to add up. */
function _fmtRate(r) {
  const n = Number(r);
  for (let d = 2; d <= 4; d++) {
    if (Math.abs(n - Number(n.toFixed(d))) < 1e-9) return n.toFixed(d);
  }
  return n.toFixed(4);
}

/* ── Worker Record ────────────────────────────────────────────────────────
   The four sheets exactly as they appear on screen — P & D Spraying,
   Manuring, Weeding and Interrow Spraying — one table per work type, each
   starting on its own page.

   Portrait A4 with 25 mm margins on all four sides. That leaves 160 mm for a
   tick grid of three fixed columns plus one per worker, so a worker column
   lands around 9 mm — wide enough for a tick, far too narrow for a name
   across it. The worker names are therefore set vertically in the header,
   which is how a piece-rate tick sheet is normally printed and keeps every
   name legible at full size. Past ten workers the sheet splits across further
   pages with the Date / Plot / Capacity columns repeated, rather than
   squeezing the columns until they are useless.

   Capacity only — no money. Pay is worked out in the Nursery Payroll,
   which reads this same record. */
/* The Print beside the page heading came OFF (the office: *删掉旁边的print
   button*); Worker Activity's download icon is the one way to the paper. */
function _syncMaintPrintBtn() {
  const dl = document.getElementById('wr-dl-btn');
  if (dl) dl.style.display = _payrollView === 'mata_malam' ? 'none' : '';
}
function downloadPayrollPDF(opts) {
  /* ONE JOB, ONE OR MORE NURSERIES, ONE FILE. The office asked for a
     download on every job of Worker Activity -- *"全部应该要有一个Download
     button for 不同的工作 ... 我要一次可以download 1个/2个/3个 nursery"* -- so
     the file is the job on screen and nothing else (it used to print all
     four maintenance sheets whichever was open), each nursery starting on
     a page of its own. Called with no argument it prints the job and the
     nursery on screen, which is what every older caller meant.

     PORTRAIT OR LANDSCAPE IS DECIDED PER NURSERY, by whether its worker
     columns fit across the tall page without splitting (`orientFor`). A
     crew of six is a portrait sheet; a crew of fourteen is a landscape one.
     jsPDF lets every page carry its own shape, so a file holding a small
     crew and a big one has both. */
  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert('The PDF library has not loaded — usually the internet connection.\n\nReload the page and try again.');
    return;
  }
  const { jsPDF } = window.jspdf;
  opts = opts || {};
  /* opts.jobs: several maintenance jobs in one file, each a section of its
     own, (no screen asks for it any more; kept for a caller that does). */
  /* opts.pairs: [job, nursery] pairs, from the By Work / By Nursery window;
     only the pairs ticked are drawn. */
  const PAIRS = Array.isArray(opts.pairs) && opts.pairs.length
    ? new Set(opts.pairs.map(p => p[0] + '|' + p[1])) : null;
  if (PAIRS) {
    opts.jobs = WR_DL_MAINT.filter(j => opts.pairs.some(p => p[0] === j));
    opts.nurseries = ['BNN', 'UNN1', 'UNN2'].filter(k => opts.pairs.some(p => p[1] === k));
  }
  const MAINT_JOBS = Array.isArray(opts.jobs) ? opts.jobs.filter(j => PAYROLL_TYPES[j]) : null;
  const JOB = (MAINT_JOBS && MAINT_JOBS[0]) || opts.job || _payrollView;
  const m = getMonth();
  const spView = !!SP_VIEWS[JOB];
  const tpView = JOB === 'transplanting';
  const lsView = JOB === 'loading_seedlings';
  const ciView = JOB === 'cull_incentive';
  const MAINT_TYPE = PAYROLL_TYPES[JOB] ? JOB : null;
  const NURS = spView ? [SP_NURSERY]
    : ((opts.nurseries && opts.nurseries.length) ? opts.nurseries.slice() : [getNursery()]);
  let JOB_TITLE = spView ? t('tab.seedPlanting') : (MAINT_TYPE ? t(PAYROLL_TYPES[JOB].label) : jobLabel(JOB));

  let doc = null, ORIENT = 'portrait';
  let PW = 210, PH = 297;
  const MARGIN = 25;
  let CONTENT_W = PW - MARGIN * 2;
  let MID = PW / 2;
  function setGeom(o) {
    ORIENT = o;
    PW = o === 'landscape' ? 297 : 210; PH = o === 'landscape' ? 210 : 297;
    CONTENT_W = PW - MARGIN * 2; MID = PW / 2;
  }
  /* Every page after the first goes through here, so it keeps the shape the
     section chose -- a bare addPage() would fall back to the first page's. */
  function newPage() { doc.addPage('a4', ORIENT); }
  function startSection(o) {
    setGeom(o);
    if (!doc) doc = new jsPDF({ orientation: o, unit: 'mm', format: 'a4' });
    else newPage();
  }
  let n = NURS[0];

  /* What fits across the TALL page: the job's fixed columns, then the
     narrowest a worker column may be. More workers than that is landscape. */
  const FIX_OF = { tick: 77, loading: 116, transplanting: 131, seed: 96, cull: 0 };
  const MINW_OF = { tick: 8, loading: 8, transplanting: 11, seed: 12, cull: 1 };
  function orientFor(kind, cols) {
    if (kind === 'cull') return 'portrait';
    const fit = Math.floor((210 - MARGIN * 2 - FIX_OF[kind]) / MINW_OF[kind]);
    return cols <= fit ? 'portrait' : 'landscape';
  }

  const HEAD_FILL = [232, 240, 235], TOTAL_FILL = [219, 236, 226], ZEBRA = [250, 252, 251];

  /* One bordered cell, centred both ways, shrunk to fit.
     nowrap keeps a number on one line — "1,200" broken as "1,20" / "0" reads
     as a different figure. */
  function cell(x, y, w, h, text, opt) {
    const o = Object.assign({ bold: false, size: 9, fill: null, nowrap: false, wordSafe: false, align: 'center' }, opt || {});
    if (o.fill) { doc.setFillColor(o.fill[0], o.fill[1], o.fill[2]); doc.rect(x, y, w, h, 'F'); }
    doc.setDrawColor(90, 90, 90); doc.setLineWidth(0.2);
    doc.rect(x, y, w, h);
    const str = String(text ?? '');
    if (!str) return;
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal');
    doc.setTextColor(0, 0, 0);
    let size = o.size, lines;
    if (o.nowrap) {
      for (;;) { doc.setFontSize(size); if (doc.getTextWidth(str) <= w - 1.8 || size <= 4) break; size -= 0.25; }
      lines = [str];
    } else {
      // Shrink first so no single word is wider than the cell — otherwise a
      // name like "Muhammad" gets split as "Muhamma" / "d", which reads as a
      // different name. Only then wrap at spaces and fit the height.
      if (o.wordSafe) {
        const words = str.split(/\s+/).filter(Boolean);
        for (;;) {
          doc.setFontSize(size);
          const widest = words.reduce((mx, wd) => Math.max(mx, doc.getTextWidth(wd)), 0);
          if (widest <= w - 2.6 || size <= 4) break;
          size -= 0.25;
        }
      }
      for (;;) {
        doc.setFontSize(size);
        lines = doc.splitTextToSize(str, w - 2.6);
        if (lines.length * size * 0.3528 * 1.15 <= h - 1.4 || size <= 4.5) break;
        size -= 0.3;
      }
    }
    doc.setFontSize(size);
    const lh = size * 0.3528 * 1.15;
    let ty = y + (h - lines.length * lh) / 2 + lh * 0.78;
    lines.forEach(ln => {
      const tx = o.align === 'left' ? x + 2 : x + w / 2;
      doc.text(ln, tx, ty, { align: o.align === 'left' ? 'left' : 'center' });
      ty += lh;
    });
  }

  /* A tick, drawn rather than typed so it renders in every viewer -- a
     FILLED check shape (vector art), thick at the elbow and pointed at both
     ends, rather than two thin strokes. It is the outline below, in a unit
     box, scaled into the cell and filled green. */
  const TICK_SHAPE = [[0, 0.56], [0.14, 0.42], [0.38, 0.64], [0.86, 0.12], [1, 0.26], [0.38, 0.9]];
  function drawTick(x, y, w, h) {
    const s = Math.min(w, h) * 0.62, ox = x + (w - s) / 2, oy = y + (h - s) / 2;
    const pts = TICK_SHAPE.map(([a, b]) => [ox + a * s, oy + b * s]);
    if (typeof doc.lines === 'function') {
      const rel = pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]);
      doc.setFillColor(13, 122, 71); doc.setDrawColor(13, 122, 71); doc.setLineWidth(0.1);
      doc.lines(rel, pts[0][0], pts[0][1], [1, 1], 'FD', true);
      doc.setDrawColor(90, 90, 90); doc.setLineWidth(0.2);
      return;
    }
    doc.setDrawColor(13, 122, 71); doc.setLineWidth(0.7);
    doc.line(pts[0][0], pts[0][1], pts[5][0], pts[5][1]);
    doc.line(pts[5][0], pts[5][1], pts[4][0], pts[4][1]);
    doc.setLineWidth(0.2);
  }

  /* A worker-name header, set vertically. A 9 mm column cannot carry a name
     across it, so the text runs bottom-to-top and stays full size. */
  function vHeaderCell(x, y, w, h, text, sub, fixed, fill) {
    const F = fill || HEAD_FILL;
    doc.setFillColor(F[0], F[1], F[2]);
    doc.rect(x, y, w, h, 'F');
    doc.setDrawColor(90, 90, 90); doc.setLineWidth(0.2);
    doc.rect(x, y, w, h);
    const str = String(text ?? ''); if (!str) return;
    doc.setFont('helvetica', 'bold'); doc.setTextColor(0, 0, 0);
    let size = fixed || 8.5;
    if (!fixed) {
      for (;;) { doc.setFontSize(size); if (doc.getTextWidth(str) <= h - 4 || size <= 5) break; size -= 0.25; }
      if (sub && size > w / 0.3528 / 2.6) size = Math.max(4, w / 0.3528 / 2.6);
    }
    doc.setFontSize(size);
    const tw = doc.getTextWidth(str);
    // angle 90 runs the baseline upward from the anchor, so start low and
    // centre the run along the cell height.
    if (!sub) {
      doc.text(str, x + w / 2 + size * 0.3528 * 0.35, y + (h + tw) / 2, { angle: 90 });
      return;
    }
    /* A second, smaller line beside the name -- read rotated, the line
       UNDER it: the gang a visiting worker belongs to (BNN / UNN1 / UNN2). */
    const ss = Math.max(4, size * 0.75);
    const lh = size * 0.3528, sh = ss * 0.3528;
    const pair = lh + sh * 1.15;
    const x0 = x + (w - pair) / 2;
    doc.text(str, x0 + lh * 0.85, y + (h + tw) / 2, { angle: 90 });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(ss); doc.setTextColor(90, 90, 90);
    const sw = doc.getTextWidth(String(sub));
    doc.text(String(sub), x0 + lh + sh * 1.05, y + (h + sw) / 2, { angle: 90 });
    doc.setTextColor(0, 0, 0);
  }

  /* The tallest name in a chunk decides the header height. */
  function headerHeightFor(chunk) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
    const longest = chunk.reduce((mx, w) => Math.max(mx, doc.getTextWidth(String(w))), 0);
    return Math.max(20, Math.min(46, longest + 6));
  }

  /* Title block at the top of a page. Returns the y to carry on from. */
  function titleBlock(typeLabel, part, top, left, width) {
    const LM = left == null ? MARGIN : left, CW = width == null ? CONTENT_W : width;
    let y = top == null ? MARGIN : top;
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
    doc.text('MEGA JUTAMAS SDN BHD', MID, y + 5, { align: 'center' });
    doc.setFontSize(12);
    /* THE JOB IS IN THE TITLE, so a sheet in a pile says what it is --
       *"记得要有title 这样我才知道这是Loading Seedlings的"*. */
    doc.text((t('pay.form') + ' — ' + JOB_TITLE).toUpperCase(), MID, y + 12, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
    doc.text(`${NURSERY_NAMES[n] || n} (${nurseryShort(n)})  ·  ${t('pay.month')} ${m}`, MID, y + 19, { align: 'center' });
    doc.setDrawColor(13, 122, 71); doc.setLineWidth(0.6);
    doc.line(LM, y + 23, LM + CW, y + 23);
    doc.setLineWidth(0.2);
    y += 27;

    // Work-type banner across the full table width.
    doc.setFillColor(8, 92, 51);
    doc.rect(LM, y, CW, 9, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(255, 255, 255);
    doc.text(typeLabel + (part ? `  (${part})` : ''), MID, y + 6, { align: 'center' });
    doc.setTextColor(0, 0, 0);
    return y + 9;
  }

  /* THE TRANSPLANTING SHEET, as the tab draws it: Date, Plot, Work, Qty, a
     column per worker carrying THEIR SHARE (not a tick -- the FC Portal
     recorded who, and tpShare is how much), the row's capacity and whether
     the office has Checked it. The totals are the CLAIM's -- agreed rows only
     -- and what is held back is said under them, exactly as on screen. */
  function drawTransplantingSheet() {
    const key = _tpPayrollKey(n, m);
    const rows = transplantingRows(n, m);
    /* ON PAPER ONLY THE PEOPLE WHO WORKED: a column with nobody's share in
       it this month is white space (*"空白太大了"*). The screen keeps the
       job list; the paper is the month. */
    const cols = tpPdfColumns(n, rows);
    const agreed = (r) => tpAgreed(key, r);
    /* A landscape sheet starts nearer the top, so a nursery's month fits on
       as few pages as it can. */
    const TOP = ORIENT === 'landscape' ? 12 : MARGIN;
    const noGate = !!_tpNoGate[key];
    const label = t('tab.transplanting');

    /* EVERY WORKER ON ONE TABLE, fitted to the width -- the office: "fit to
       宽度 不要分开". It was cut into chunks of 11 mm columns, so an eleventh
       worker went onto a page of their own with the plots written again.
       The worker columns now share whatever the fixed ones leave; with a big
       crew the Work column gives some of its width back first (down to
       30 mm), and the figures shrink to fit their cell (nowrap). */
    const W_DATE = 20, W_PLOT = 13, W_QTY = 18, W_PER = 20, W_CHK = 16;
    const W_WORK = Math.max(30, Math.min(44, CONTENT_W - (W_DATE + W_PLOT + W_QTY + W_PER + W_CHK) - cols.length * 9));
    const FIX = W_DATE + W_PLOT + W_WORK + W_QTY + W_PER + W_CHK;
    const per = Math.max(1, cols.length);
    const tchunks = [cols.slice()];

    tchunks.forEach((chunk, ci) => {
      if (ci) newPage();
      const part = tchunks.length > 1
        ? `${t('pay.workersRange')} ${ci * per + 1}–${ci * per + chunk.length} ${t('pay.ofTotal')} ${cols.length}`
        : '';
      let y = titleBlock(label, part, TOP);
      const wkW = chunk.length ? (CONTENT_W - FIX) / chunk.length : 0;
      // A sheet with no names on it gives the room to Work rather than to nothing.
      const workW = chunk.length ? W_WORK : W_WORK + (CONTENT_W - FIX);
      const widths = [W_DATE, W_PLOT, workW, W_QTY, ...chunk.map(() => wkW), W_PER, W_CHK];
      const xs = []; let x = MARGIN;
      widths.forEach(w => { xs.push(x); x += w; });
      const iPer = widths.length - 2, iChk = widths.length - 1;
      const HEAD_H = headerHeightFor(chunk.length ? chunk : ['']);
      const drawHead = () => {
        cell(xs[0], y, widths[0], HEAD_H, t('pay.date'), { bold: true, size: 8.5, fill: HEAD_FILL });
        cell(xs[1], y, widths[1], HEAD_H, t('pay.plot'), { bold: true, size: 8.5, fill: HEAD_FILL });
        cell(xs[2], y, widths[2], HEAD_H, t('pay.work'), { bold: true, size: 8.5, fill: HEAD_FILL });
        cell(xs[3], y, widths[3], HEAD_H, t('pay.qtyTransplant'), { bold: true, size: 7.5, fill: HEAD_FILL });
        chunk.forEach((w, i) => vHeaderCell(xs[4 + i], y, widths[4 + i], HEAD_H, w));
        cell(xs[iPer], y, widths[iPer], HEAD_H, t('pay.perWorker'), { bold: true, size: 7, fill: HEAD_FILL });
        cell(xs[iChk], y, widths[iChk], HEAD_H, t('pay.checked'), { bold: true, size: 7.5, fill: HEAD_FILL });
        y += HEAD_H;
      };
      drawHead();

      const totals = {}; chunk.forEach(w => totals[w] = 0);
      let capTotal = 0, heldCap = 0, heldRows = 0, skipRows = 0;
      if (!rows.length) {
        cell(MARGIN, y, CONTENT_W, 14, t('pay.noTransplant'), { size: 9 });
        y += 14;
      } else {
        // Room under the last row for the total, the held-back line and the note.
        const heldN = rows.filter(r => !tpNotDone(r) && !agreed(r)).length;
        const skipN = rows.filter(r => tpNotDone(r)).length;
        const BOTTOM = ORIENT === 'landscape' ? 12 : MARGIN;
        const floor = PH - BOTTOM - (ROW_H + 1) - (heldN ? ROW_H + 4 : 0) - (skipN ? ROW_H + 4 : 0) - 4;
        const freshY = TOP + 27 + 9 + HEAD_H;
        const plotRows = rows.map(r => ({ plot: r.plot_name }));
        /* PAGES ARE BALANCED, never filled one after another: as few pages
           as the month needs, a plot never split, and the plots shared out
           so no page is left nearly empty (U6 + U17, then U19 + U21). */
        const pageOf = tpBalancedPages(plotRows, Math.floor((floor - freshY) / ROW_H))
          || payrollPlotPages(plotRows, { rowH: ROW_H, floor, firstY: y, freshY });
        rows.forEach((r, ri) => {
          if (ri > 0 && pageOf[ri] !== pageOf[ri - 1]) {
            newPage();
            y = titleBlock(label, part, TOP);
            drawHead();
          }
          const job = TP_JOB[r.work_type];
          const crew = Array.isArray(r.workers) ? r.workers.filter(w => w && w.name) : [];
          const byName = {}; crew.forEach(w => { byName[_tpRegName(w.name)] = w; });
          const rowCap = tpRowCap(r);
          /* A JOB NOBODY DID IS IN NEITHER TOTAL, the same third state the
             screen draws. Its capacity is already nought, so without this
             it would still add a ROW to the held count and the paper would
             say "1 row is not Checked" about work nobody is ever going to
             tick. */
          const skipped = tpNotDone(r);
          const ok = agreed(r);
          if (skipped) skipRows++;
          else if (ok) capTotal += rowCap; else { heldCap += rowCap; heldRows++; }
          const z = ri % 2 ? ZEBRA : null;
          cell(xs[0], y, widths[0], ROW_H, tpDateText(r),
               { size: 8, nowrap: true, fill: z });
          cell(xs[1], y, widths[1], ROW_H, r.plot_name || '—', { size: 8.5, bold: true, nowrap: true, fill: z });
          cell(xs[2], y, widths[2], ROW_H, ((job && job.label) || r.jenis || r.work_type || '—')
               + (skipped ? ` (${t('pay.tpNotDoneTag')})` : ''),
               { size: 7.5, fill: z, align: 'left' });
          cell(xs[3], y, widths[3], ROW_H,
               skipped ? t('pay.tpNotDoneCell')
                       : (rowCap ? rowCap.toLocaleString('en-MY') : '—'),
               { size: skipped ? 6.5 : 8.5, nowrap: true, fill: z });
          chunk.forEach((w, i) => {
            const on = byName[w];
            const share = on ? tpShare(r, on) : 0;
            if (on && ok) totals[w] += share;
            cell(xs[4 + i], y, widths[4 + i], ROW_H, on ? capFmt(share) : '', { size: 7.5, nowrap: true, fill: z });
          });
          cell(xs[iPer], y, widths[iPer], ROW_H, capFmt(rowCap), { size: 8.5, bold: true, nowrap: true, fill: z });
          /* NOTHING TO AGREE ON A JOB NOBODY DID, so the Checked column says
             what it is rather than a tick or "Not checked" -- the same
             choice _tpCheckCell makes on screen. */
          if (skipped) cell(xs[iChk], y, widths[iChk], ROW_H, t('pay.tpNotDoneLabel'), { size: 6.5, nowrap: true, fill: z });
          else if (noGate) cell(xs[iChk], y, widths[iChk], ROW_H, '—', { size: 8, fill: z });
          else if (ok) { cell(xs[iChk], y, widths[iChk], ROW_H, '', { fill: z }); drawTick(xs[iChk], y, widths[iChk], ROW_H); }
          else cell(xs[iChk], y, widths[iChk], ROW_H, 'Not checked', { size: 6.5, nowrap: true, fill: z });
          y += ROW_H;
        });
      }

      const grand = chunk.reduce((sm, w) => sm + totals[w], 0);
      cell(xs[0], y, widths[0] + widths[1] + widths[2], ROW_H + 1, t('pay.totalCap'), { bold: true, size: 8.5, fill: TOTAL_FILL });
      cell(xs[3], y, widths[3], ROW_H + 1, capTotal ? capTotal.toLocaleString('en-MY') : '—',
           { bold: true, size: 8.5, nowrap: true, fill: TOTAL_FILL });
      chunk.forEach((w, i) => cell(xs[4 + i], y, widths[4 + i], ROW_H + 1, capFmt(totals[w]),
           { bold: true, size: 7.5, nowrap: true, fill: TOTAL_FILL }));
      cell(xs[iPer], y, widths[iPer], ROW_H + 1, capFmt(grand), { bold: true, size: 8.5, nowrap: true, fill: TOTAL_FILL });
      cell(xs[iChk], y, widths[iChk], ROW_H + 1, '', { fill: TOTAL_FILL });
      y += ROW_H + 1;
      /* Held back is NAMED on the paper as on the screen: a claim short of
         work reads exactly like a quiet month. THE SENTENCE BESIDE IT CAME
         OFF at the office's own request (不要这些字), screen and paper
         together — the LABEL and the FIGURE are what say it, and
         `pay.tpHeld` is now read by nothing. The empty cell is what carries
         the amber fill to the right edge of the row; the figure is the one
         thing that says the band is about the rows nobody has Checked, so
         `worker_record_pdf_follows_the_tab.cjs` holds that figure and the
         absence of the words together. */
      if (heldRows) {
        const HELD = [255, 251, 235];
        cell(xs[0], y, widths[0] + widths[1] + widths[2], ROW_H + 4, t('pay.tpHeldLabel'), { bold: true, size: 8.5, fill: HELD });
        cell(xs[3], y, widths[3], ROW_H + 4, heldCap ? heldCap.toLocaleString('en-MY') : '—', { bold: true, size: 8.5, nowrap: true, fill: HELD });
        cell(xs[4], y, CONTENT_W - (xs[4] - MARGIN), ROW_H + 4,
             '', { size: 6.5, fill: HELD, align: 'left' });
        y += ROW_H + 4;
      }
      /* And a job nobody did, in grey rather than amber: held work is a
         question waiting for the office, and this is an answer already
         given. On the paper for the same reason as on the screen -- a row
         in no total with nothing saying so is a figure that reads short. */
      if (skipRows) {
        const SKIP = [248, 250, 252];
        cell(xs[0], y, widths[0] + widths[1] + widths[2], ROW_H + 4, t('pay.tpNotDoneLabel'), { bold: true, size: 8.5, fill: SKIP });
        cell(xs[3], y, widths[3], ROW_H + 4, '—', { bold: true, size: 8.5, nowrap: true, fill: SKIP });
        cell(xs[4], y, CONTENT_W - (xs[4] - MARGIN), ROW_H + 4,
             t('pay.tpNotDoneFoot').replace('{n}', skipRows), { size: 6.5, fill: SKIP, align: 'left' });
        y += ROW_H + 4;
      }

      doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(110, 110, 110);
      doc.text(t('pay.autoNote'), MID, PH - (ORIENT === 'landscape' ? 12 : MARGIN) + 6, { align: 'center' });
      doc.setTextColor(0, 0, 0);
    });

  }

  /* THE PRE NURSERY SHEET: the batch report's rows, and what each worker
     keyed against each of the TWO jobs -- the sheet on screen, on paper,
     one job under the other in the same order.

     EACH JOB STARTS ITS OWN PAGE. On screen they are two bands a scroll
     apart; on paper a job beginning halfway down a sheet, under the other
     one's total row, is two tables somebody has to tell apart by reading.
     The workers already split across pages when too many for a line, so
     this is the rule that was there, asked once more. */
  function drawSeedPlantingSheet() {
    const st = _spCache[m];
    const rows = st.rows, saved = st.saved;
    const fig = v => v ? Number(v).toLocaleString('en-MY') : '';

    const W_DATE = 24, W_BATCH = 24, W_QTY = 24, W_SUM = 26;
    const FIX = W_DATE + W_BATCH + W_QTY + W_SUM;

    let started = false;
    SP_JOBS.filter(j => !_spJobOff(st, j.job)).forEach((j) => {
      const job = j.job, label = t(j.label);
      /* EACH JOB'S OWN WORKERS, and no others. The screen draws each band with
         spOwnColumns (the soil filling's crew is not the sowing's), and the
         paper must do the same -- the union of both lists here put the
         sowing's names over the soil filling and the other way round. */
      const cols = spOwnColumns(st, job);
      const per = Math.max(1, Math.floor((CONTENT_W - FIX) / 12));
      const chunks = [];
      for (let i = 0; i < cols.length; i += per) chunks.push(cols.slice(i, i + per));
      chunks.forEach((chunk, ci) => {
        if (started) newPage();
        started = true;
        const part = chunks.length > 1
          ? `${t('pay.workersRange')} ${ci * per + 1}–${ci * per + chunk.length} ${t('pay.ofTotal')} ${cols.length}`
          : '';
        let y = titleBlock(label, part);
        const wkW = (CONTENT_W - FIX) / chunk.length;
        const widths = [W_DATE, W_BATCH, W_QTY, ...chunk.map(() => wkW), W_SUM];
        const xs = []; let x = MARGIN;
        widths.forEach(w => { xs.push(x); x += w; });
        const iSum = widths.length - 1;
        const HEAD_H = headerHeightFor(chunk);
        const drawHead = () => {
          cell(xs[0], y, widths[0], HEAD_H, t('pay.spPlantedDate'), { bold: true, size: 7.5, fill: HEAD_FILL });
          cell(xs[1], y, widths[1], HEAD_H, t('pay.batch'), { bold: true, size: 8.5, fill: HEAD_FILL });
          cell(xs[2], y, widths[2], HEAD_H, t(job === 'hyplug' ? 'pay.qtyHoles' : 'pay.qtyPlanted'),
               { bold: true, size: 7.5, fill: HEAD_FILL });
          chunk.forEach((w, i) => vHeaderCell(xs[3 + i], y, widths[3 + i], HEAD_H, w));
          cell(xs[iSum], y, widths[iSum], HEAD_H, t('pay.spKeyed'), { bold: true, size: 7.5, fill: HEAD_FILL });
          y += HEAD_H;
        };
        drawHead();

        const totals = {}; chunk.forEach(w => totals[w] = 0);
        let qtyTotal = 0, keyedTotal = 0;
        if (!rows.length) {
          cell(MARGIN, y, CONTENT_W, 14, t('pay.spNone', { m }), { size: 9 });
          y += 14;
        } else {
          const floor = PH - MARGIN - 20;
          rows.forEach((r, ri) => {
            if (y + ROW_H > floor) { newPage(); y = titleBlock(label, part); drawHead(); }
            const sv = saved[_spKey(r.key, job)];
            const cells = (sv && sv.workers) || {};
            const keyed = _spKeyed(sv);
            qtyTotal += r.qty; keyedTotal += keyed;
            const z = ri % 2 ? ZEBRA : null;
            cell(xs[0], y, widths[0], ROW_H, _spDay(r.date), { size: 8, nowrap: true, fill: z });
            cell(xs[1], y, widths[1], ROW_H, r.batch, { size: 8.5, bold: true, nowrap: true, fill: z });
            cell(xs[2], y, widths[2], ROW_H, fig(r.qty) || '—', { size: 8.5, nowrap: true, fill: z });
            chunk.forEach((w, i) => {
              const v = Number(cells[w]) || 0;
              totals[w] += v;
              cell(xs[3 + i], y, widths[3 + i], ROW_H, fig(v), { size: 7.5, nowrap: true, fill: z });
            });
            cell(xs[iSum], y, widths[iSum], ROW_H, fig(keyed) || '—', { size: 8.5, bold: true, nowrap: true, fill: z });
            y += ROW_H;
          });
        }
        /* The total names its own job. Two total rows a page apart reading
           the same word is how somebody writes the wrong one down. */
        cell(xs[0], y, widths[0] + widths[1], ROW_H + 1, label + ' — ' + t('pay.totalCap'),
             { bold: true, size: 8, fill: TOTAL_FILL });
        cell(xs[2], y, widths[2], ROW_H + 1, fig(qtyTotal) || '—', { bold: true, size: 8.5, nowrap: true, fill: TOTAL_FILL });
        chunk.forEach((w, i) => cell(xs[3 + i], y, widths[3 + i], ROW_H + 1, fig(totals[w]) || '—',
             { bold: true, size: 7.5, nowrap: true, fill: TOTAL_FILL }));
        cell(xs[iSum], y, widths[iSum], ROW_H + 1, fig(keyedTotal) || '—', { bold: true, size: 8.5, nowrap: true, fill: TOTAL_FILL });

        doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(110, 110, 110);
        doc.text(t('pay.autoNote'), MID, PH - MARGIN + 6, { align: 'center' });
        doc.setTextColor(0, 0, 0);
      });
    });
  }

  const ROW_H = 8;

  /* ONE MAINTENANCE SHEET -- P & D, Manuring, Weeding or Interrow -- for the
     nursery `n`. Column widths for one chunk of workers: the three fixed
     columns and the per-worker total keep their size; the workers share
     what is left, split onto further pages only when they will not fit. */
  function drawMaintSheet(type) {
    const W_DATE = 22, W_PLOT = 13, W_CAP = 21, W_PER = 21;
    const FIXED = W_DATE + W_PLOT + W_CAP + W_PER;   // 77 mm
    const MIN_WK = 8;
    const maxPerPage = Math.max(1, Math.floor((CONTENT_W - FIXED) / MIN_WK));
    const cfg = PAYROLL_TYPES[type];
    const rows = payrollRowsFor(type, n);
    const store = payrollData[payrollKey(n, m, type)] || {};
    const wk = maintSheetWorkers(n, m, type);
    let chunks = [];
    for (let i = 0; i < wk.length; i += maxPerPage) chunks.push(wk.slice(i, i + maxPerPage));
    if (!chunks.length) chunks = [[]];

    chunks.forEach((chunk, ci) => {
      if (ci) newPage();

      const part = chunks.length > 1
        ? `${t('pay.workersRange')} ${ci * maxPerPage + 1}–${ci * maxPerPage + chunk.length} ${t('pay.ofTotal')} ${wk.length}`
        : '';
      let y = titleBlock(t(cfg.label), part);

      const wkW  = chunk.length ? (CONTENT_W - FIXED) / chunk.length : 0;
      const xs = [];
      let x = MARGIN;
      [W_DATE, W_PLOT, W_CAP, ...chunk.map(() => wkW), W_PER].forEach(w => { xs.push(x); x += w; });
      const widths = [W_DATE, W_PLOT, W_CAP, ...chunk.map(() => wkW), W_PER];
      const iPer = widths.length - 1;

      const HEAD_H = headerHeightFor(chunk);
      const drawHead = () => {
        cell(xs[0], y, widths[0], HEAD_H, t('pay.date'),    { bold: true, size: 8.5, fill: HEAD_FILL });
        cell(xs[1], y, widths[1], HEAD_H, t('pay.plot'),    { bold: true, size: 8.5, fill: HEAD_FILL });
        cell(xs[2], y, widths[2], HEAD_H, t('pay.plotCap'), { bold: true, size: 7.5, fill: HEAD_FILL });
        chunk.forEach((w, i) => vHeaderCell(xs[3 + i], y, widths[3 + i], HEAD_H, w));
        cell(xs[iPer], y, widths[iPer], HEAD_H, t('pay.perWorker'), { bold: true, size: 7.5, fill: HEAD_FILL });
        y += HEAD_H;
      };
      drawHead();

      const totals = {}; chunk.forEach(w => totals[w] = 0);
      let capTotal = 0;

      if (!rows.length) {
        cell(MARGIN, y, CONTENT_W, 14, t('pay.noRows'), { size: 9 });
        y += 14;
      } else {
        /* Where the page breaks fall, worked out before a single row is
           drawn — see payrollPlotPages. FLOOR leaves room for the total row
           and the footer note; FRESH_Y is where a new page starts its first
           row, the title block and the column heads being redrawn on it. */
        const pageOf = payrollPlotPages(rows, {
          rowH:   ROW_H,
          floor:  PH - MARGIN - 26,
          firstY: y,
          freshY: MARGIN + 27 + 9 + HEAD_H
        });
        rows.forEach((r, ri) => {
          if (ri > 0 && pageOf[ri] !== pageOf[ri - 1]) {
            newPage();
            y = titleBlock(t(cfg.label), part);
            drawHead();
          }
          const cells  = store[r.id] || {};
          const cap    = recQty(r).value || 0;
          // The share is divided among EVERY ticked worker, not just those on
          // this page — splitting the sheet must not change the arithmetic.
          const ticked = wk.filter(w => cells[w]);
          const share  = ticked.length ? cap / ticked.length : 0;
          chunk.forEach(w => { if (cells[w]) totals[w] += share; });
          capTotal += cap;

          const z = ri % 2 ? ZEBRA : null;
          cell(xs[0], y, widths[0], ROW_H, _tarikhDisplay(r.tarikh), { size: 8, nowrap: true, fill: z });
          cell(xs[1], y, widths[1], ROW_H, r.plot,                   { size: 8.5, bold: true, nowrap: true, fill: z });
          cell(xs[2], y, widths[2], ROW_H, cap ? cap.toLocaleString() : '—', { size: 8.5, nowrap: true, fill: z });
          chunk.forEach((w, i) => {
            cell(xs[3 + i], y, widths[3 + i], ROW_H, '', { fill: z });
            if (cells[w]) drawTick(xs[3 + i], y, widths[3 + i], ROW_H);
          });
          cell(xs[iPer], y, widths[iPer], ROW_H, capFmt(share),
               { size: 8.5, bold: true, nowrap: true, fill: z });
          y += ROW_H;
        });
      }

      // Total (Capacity) — capacity only, as on screen.
      const grand = chunk.reduce((s, w) => s + totals[w], 0);
      cell(xs[0], y, widths[0] + widths[1], ROW_H + 1, t('pay.totalCap'), { bold: true, size: 8.5, fill: TOTAL_FILL });
      cell(xs[2], y, widths[2], ROW_H + 1, capTotal ? capTotal.toLocaleString() : '—', { bold: true, size: 8.5, nowrap: true, fill: TOTAL_FILL });
      chunk.forEach((w, i) => cell(xs[3 + i], y, widths[3 + i], ROW_H + 1,
        capFmt(totals[w]), { bold: true, size: 8, nowrap: true, fill: TOTAL_FILL }));
      cell(xs[iPer], y, widths[iPer], ROW_H + 1, capFmt(grand),
           { bold: true, size: 8.5, nowrap: true, fill: TOTAL_FILL });
      y += ROW_H + 1;

      doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(110, 110, 110);
      doc.text(t('pay.autoNote'), MID, PH - MARGIN + 6, { align: 'center' });
      doc.setTextColor(0, 0, 0);
    });
  }

  /* LOADING SEEDLINGS, as the tab draws it: Date, Customer, DO Number, the
     plot's Nursery, the quantity, a tick per worker and each one's share.
     Every figure is loadingSeedlingsRows' own, so the paper cannot disagree
     with the screen.

     ONE NURSERY, ONE A4 PAGE, FITTED TO ITS WIDTH AND HEIGHT -- the office:
     *"A4 Fit to width & Height. Make 1 nursery per page"*. Every worker is a
     column of the one table and every DO a row of it: the rows share the
     height the page has left (never taller than ROW_H) and the type shrinks
     with them, so a busy month is small print rather than a second page.
     The orientation is the one that fits it at the larger size
     (loadingOrient). */
  function drawLoadingSheet() {
    const L = loadingLayout(n, ORIENT);
    const label = t('tab.loadingSeedlings');
    const rows = L.rows, wk = L.wk, S = L.size;
    const widths = L.widths;
    const xs = []; let x = L.left;
    widths.forEach(w => { xs.push(x); x += w; });
    const iPer = widths.length - 1;
    const HEAD_H = L.headH, RH = L.rowH;
    // ONE size for every heading, figure and name in the table -- the
    // columns are measured for it, so nothing has to shrink to fit.
    const heads = loadingHeads();
    let y;
    const pageHead = (first) => {
      if (!first) newPage();
      y = titleBlock(label, '', L.top, L.left, L.width);
      const GH = L.grpH;
      [0, 1, 2, 3, 4].forEach(i => loadingHeadCell(xs[i], y, widths[i], GH + HEAD_H, heads[i], S));
      // A band per nursery section, the names under it (no code under a name).
      /* EACH NURSERY ITS OWN COLOUR (the office: *"separate the title colour
         of BNN / UNN1 / UNN2 … easy to view which section (worker) belong to
         that nursery"*): the band a stronger tint, the names under it a
         lighter one of the same hue, so a column reads as its nursery's
         without looking up at the band. */
      let gi = 0;
      const toneOf = {};
      L.groups.forEach((gr, n) => {
        const gx = xs[5 + gi], gw = gr.cols.reduce((a, c, j) => a + widths[5 + gi + j], 0);
        toneOf[gr.g] = n % 2 ? LS_PDF_LIGHT : HEAD_FILL;
        cell(gx, y, gw, GH, gr.g, { bold: true, size: S, nowrap: true, fill: toneOf[gr.g] });
        gi += gr.cols.length;
      });
      wk.forEach((c, i) => vHeaderCell(xs[5 + i], y + GH, widths[5 + i], HEAD_H, c.w, '', S, toneOf[c.g]));
      loadingHeadCell(xs[iPer], y, widths[iPer], GH + HEAD_H, heads[5], S);
      y += GH + HEAD_H;
      doc.setFont('helvetica', 'italic'); doc.setFontSize(7.5); doc.setTextColor(110, 110, 110);
      doc.text(t('pay.autoNote'), MID, PH - 5, { align: 'center' });
      doc.setTextColor(0, 0, 0);
    };
    pageHead(true);
    const totals = wk.map(() => 0);
    let capTotal = 0;
    const o = (z, extra) => Object.assign({ size: S, nowrap: true, fill: z }, extra || {});
    if (!rows.length) {
      cell(L.left, y, L.width, 14, t('pay.noDOs'), { size: S });
      y += 14;
    } else {
      rows.forEach((row, ri) => {
        // At most LOADING_PER_PAGE rows a page; the rest go overleaf
        // under the same title and headings.
        if (ri && ri % LOADING_PER_PAGE === 0) pageHead(false);
        const { d, qty } = row;
        const by = d.worked_by_by_nursery || {};
        const shares = wk.map(c => _loadingShare(row, c, wk));
        shares.forEach((v, i) => { totals[i] += v; });
        capTotal += qty;
        const z = ri % 2 ? ZEBRA : null;
        const txt = loadingRowText(row, shares);
        cell(xs[0], y, widths[0], RH, txt[0], o(z));
        cell(xs[1], y, widths[1], RH, txt[1], o(z, { align: 'left' }));
        cell(xs[2], y, widths[2], RH, txt[2], o(z, { align: 'left' }));
        cell(xs[3], y, widths[3], RH, txt[3], o(z));
        cell(xs[4], y, widths[4], RH, txt[4], o(z));
        wk.forEach((c, i) => {
          cell(xs[5 + i], y, widths[5 + i], RH, '', { fill: z });
          if ((by[c.g] || []).includes(c.w)) drawTick(xs[5 + i], y, widths[5 + i], RH);
        });
        cell(xs[iPer], y, widths[iPer], RH, txt[5], o(z, { bold: true }));
        y += RH;
      });
    }
    const grand = totals.reduce((sm, v) => sm + v, 0);
    const TH = L.totH;
    const tot = { bold: true, size: S, nowrap: true, fill: TOTAL_FILL };
    cell(xs[0], y, widths[0] + widths[1] + widths[2] + widths[3], TH, t('pay.totalCap'), tot);
    cell(xs[4], y, widths[4], TH, capTotal ? capTotal.toLocaleString('en-MY') : '—', tot);
    wk.forEach((c, i) => cell(xs[5 + i], y, widths[5 + i], TH, capFmt(totals[i]), tot));
    cell(xs[iPer], y, widths[iPer], TH, capFmt(grand), tot);
  }

  const LOADING_PER_PAGE = 50, LOADING_ROW_MAX = 9;
  /* The sheet's own green, and a lighter green, taking turns section by
     section (the office took the blue / amber / green back off: *"back to
     that green … next section light green … next again that green"*). */
  const LS_PDF_LIGHT = [247, 251, 248];

  /* The headings of the printed loading sheet, the office's own words:
     Date / Customer Name / DO Number / Location / Qty (Palms) / Capacity per
     worker (Palms). Whatever is in brackets goes on the SECOND line. */
  function loadingHeads() {
    return [
      { main: t('ls.pdf.date') }, { main: t('ls.pdf.customer') }, { main: t('ls.pdf.do') },
      { main: t('ls.pdf.location') }, { main: t('ls.pdf.qty'), sub: t('ls.pdf.palms') },
      { main: t('ls.pdf.perWorker'), sub: t('ls.pdf.palms') }
    ];
  }
  /* The text of one row, column by column (worker ticks aside) -- read by
     the drawing AND by the layout, so a column is measured for exactly what
     goes into it. */
  function loadingRowText(row, shares) {
    const d = row.d;
    const tx = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();  // a keyed leading space must not push a cell out of line
    return [
      d.delivery_date ? _tarikhDisplay(String(d.delivery_date).slice(0, 10)) : '—',
      tx(d.remark) || '—',
      tx(d.do_number) || '—',
      _doPlotNurseries(d).join(' / ') || '—',
      Number(row.qty || 0).toLocaleString('en-MY'),
      _loadingShareText(shares)
    ];
  }
  /* A heading's lines at a width: the words wrapped, the bracket last. */
  function loadingHeadLines(h, w, meas) {
    const out = [];
    let cur = '';
    String(h.main || '').split(/\s+/).filter(Boolean).forEach(wd => {
      const tryS = cur ? cur + ' ' + wd : wd;
      if (cur && meas(tryS) > w) { out.push(cur); cur = wd; } else cur = tryS;
    });
    if (cur) out.push(cur);
    if (h.sub) out.push(h.sub);
    return out;  // (main is measured whole in loadingLayout, so it stays one line)
  }
  function loadingHeadCell(x, y, w, h, head, S) {
    doc.setFillColor(HEAD_FILL[0], HEAD_FILL[1], HEAD_FILL[2]);
    doc.rect(x, y, w, h, 'F');
    doc.setDrawColor(90, 90, 90); doc.setLineWidth(0.2);
    doc.rect(x, y, w, h);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(S); doc.setTextColor(0, 0, 0);
    const lines = loadingHeadLines(head, w - 1.8, (str) => doc.getTextWidth(str));
    const lh = S * 0.3528 * 1.15;
    let ty = y + (h - lines.length * lh) / 2 + lh * 0.78;
    lines.forEach(ln => { doc.text(ln, x + w / 2, ty, { align: 'center' }); ty += lh; });
  }

  /* The loading sheet's geometry on one A4 page of the given shape: a 10 mm
     margin, the title block, the table filling what is left.

     ONE FONT SIZE for the whole table (`size`): every column is measured
     for the widest thing that goes in it at that size -- the customer on one
     line, every figure inside its cell, the totals included -- and the size
     is the largest (8 pt at most) at which the table fits the page across
     AND down. Width left over goes to the text columns, never to Capacity
     per worker, which the office asked to keep small. Pure arithmetic, so
     loadingOrient can ask it of both shapes; before the first page there is
     no doc to measure on, so a Helvetica estimate stands in. */
  function loadingLayout(nn, orient) {
    const pw = orient === 'landscape' ? 297 : 210, ph = orient === 'landscape' ? 210 : 297;
    const M = 10, width = pw - 2 * M;
    const rows = loadingSeedlingsRows(nn, m) || [];
    // ON PAPER ONLY THE WORKERS SOMEBODY TICKED this month (the office:
    // *"如果没有Tick的工人不必show"*). The screen keeps every column, since
    // that is where a tick is made. Shares do not move: a worker with no
    // tick is in nobody's division.
    const ticked = loadingSheetWorkers(nn, m).filter(c =>
      rows.some(r => ((r.d.worked_by_by_nursery || {})[c.g] || []).includes(c.w)));
    // ONE SECTION PER NURSERY, as on the screen (the office: *"PDF 也要分
    // nursery section"*): the columns grouped this nursery first, every
    // section printed whatever is folded on screen, under a band naming it.
    const groups = _loadingGroups(ticked, nn).map(gr => ({ g: gr.g, cols: gr.cols }));
    const wk = [].concat(...groups.map(gr => gr.cols));
    const PT = 0.3528, PAD = 3.6;   // 1.8 mm either side of the widest entry
    // Width of a string at 1 pt, so a column at size S is S * unit + PAD.
    const unit = (str, bold) => {
      str = String(str ?? '');
      if (doc) { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(10); return doc.getTextWidth(str) / 10; }
      return str.length * PT * (bold ? 0.58 : 0.54);
    };
    const heads = loadingHeads();
    const u = heads.map(h => {
      // The heading is ONE line and its bracket the next -- never wrapped
      // word by word (Capacity / per / worker read as four lines).
      let mx = unit(h.main, true);
      if (h.sub) mx = Math.max(mx, unit(h.sub, true));
      return mx;
    });
    const totals = wk.map(() => 0);
    let capTotal = 0;
    rows.forEach(row => {
      const shares = wk.map(c => _loadingShare(row, c, wk));
      shares.forEach((v, i) => { totals[i] += v; });
      capTotal += row.qty || 0;
      const txt = loadingRowText(row, shares);
      [0, 1, 2, 3, 4].forEach(i => { u[i] = Math.max(u[i], unit(txt[i], false)); });
      u[5] = Math.max(u[5], unit(txt[5], true));
    });
    u[4] = Math.max(u[4], unit(capTotal ? capTotal.toLocaleString('en-MY') : '—', true));
    u[5] = Math.max(u[5], unit(capFmt(totals.reduce((a, v) => a + v, 0)), true));
    // Location is as wide as Qty, so the two read as a pair.
    u[3] = u[4] = Math.max(u[3], u[4]);
    // A worker column: the name written up it (two lines for a visitor),
    // and its total written across it.
    const wu = wk.map((c, i) => Math.max(unit(capFmt(totals[i]), true), PT * 1.4));
    // Every worker column is ONE width -- the widest of them -- so the
    // ticks stand in an even row; wide enough, too, that every section's
    // name fits across the columns it spans.
    let wMax = wu.reduce((mx, v) => Math.max(mx, v), 0);
    groups.forEach(gr => { wMax = Math.max(wMax, (unit(gr.g, true) + PAD / 8) / gr.cols.length); });
    wu.forEach((v, i) => { wu[i] = wMax; });
    const totalLabel = unit(t('pay.totalCap'), true);
    const sumU = u.reduce((a, v) => a + v, 0) + wu.reduce((a, v) => a + v, 0);
    const nCols = u.length + wk.length;
    const sW = (width - nCols * PAD) / Math.max(sumU, 0.001);
    const longest = wk.reduce((mx, c) => Math.max(mx, unit(c.w, true)), 0);
    // The footer note sits at PH - 5, so the table may run to PH - 8: no
    // more strip of blank paper under the last row than that.
    const top = M, TITLE = 36, FOOT = 8;
    const avail = ph - top - TITLE - FOOT;
    // A page carries at most LOADING_PER_PAGE rows (the office: 50), so the
    // size is worked out for the fullest page, not for the whole month.
    const nRows = Math.max(1, Math.min(LOADING_PER_PAGE, rows.length));
    let S = Math.min(8, sW);
    let widths, headH, rowH, grpH = 0;
    for (;;) {
      const lh = S * PT * 1.15;
      const cols = u.map(v => S * v + PAD);
      const wcols = wu.map(v => S * v + PAD);
      const used = cols.reduce((a, v) => a + v, 0) + wcols.reduce((a, v) => a + v, 0);
      const spare = Math.max(0, width - used);
      const grow = [0, 1, 2, 3, 4];
      const base = grow.reduce((a, i) => a + cols[i], 0);
      grow.forEach(i => { cols[i] += spare * cols[i] / base; });
      // The "Total Capacity" label spans the first four columns.
      const span = cols[0] + cols[1] + cols[2] + cols[3];
      if (span < S * totalLabel + PAD) cols[1] += S * totalLabel + PAD - span;
      widths = [cols[0], cols[1], cols[2], cols[3], cols[4], ...wcols, cols[5]];
      const meas = (str) => S * unit(str, true);
      const hLines = heads.map((h, i) => loadingHeadLines(h, (i === 5 ? cols[5] : cols[i]) - 1.8, meas).length);
      headH = Math.max(Math.max(...hLines) * lh + 2, wk.length ? S * longest + 4 : 0);
      // The band naming each nursery section sits above the names.
      grpH = wk.length ? lh + 2 : 0;
      // The rows SHARE the height left, so a full page of 50 fills the page
      // (never taller than LOADING_ROW_MAX), and a second page keeps the
      // first page's spacing because it is drawn with this same rowH.
      rowH = Math.min(LOADING_ROW_MAX, (avail - headH - grpH) / (nRows + 1));
      if (lh + 0.8 <= rowH || S <= 2.5) break;
      S = Math.max(2.5, S - 0.1);
    }
    return { rows, wk, groups, widths, left: M, width, top, headH, grpH, rowH, totH: rowH, size: S, k: S / 8 };
  }
  function loadingOrient(nn) {
    const P = loadingLayout(nn, 'portrait'), Lx = loadingLayout(nn, 'landscape');
    return Lx.k > P.k + 0.001 ? 'landscape' : 'portrait';
  }

  /* CULLING MONITORING: the plots that earn it, their two days, the
     duration and who it pays -- then the plots transplanted this month that
     do not, with the reason. No worker columns, so always the tall page. */
  function drawCullSheet() {
    const ym = monthLabelToInput(m);
    const rows = cullIncentiveRows(n, ym);
    const qualify = rows.filter(r => r.counts);
    const other = rows.filter(r => !r.counts && !(r.override && r.override.action === 'remove'));
    const who = MJMCullIncentive.whoEarns(n).join(', ');
    const label = t('tab.cullIncentive') + ' — Saringan to Transplanting within ' + MJMCullIncentive.TARGET_DAYS + ' days';
    const W = [10, 16, 28, 28, 18, 0, 22];
    W[5] = CONTENT_W - W.reduce((a, b) => a + b, 0);
    const xs = []; let x = MARGIN; W.forEach(w => { xs.push(x); x += w; });
    let y = titleBlock(label, '');
    const HEAD_H = 10;
    const floor = PH - MARGIN - 20;
    const head = (cols) => {
      cols.forEach((c, i) => cell(xs[i], y, W[i], HEAD_H, c, { bold: true, size: 7.5, fill: HEAD_FILL }));
      y += HEAD_H;
    };
    const page = (hd) => { if (y + ROW_H > floor) { newPage(); y = titleBlock(label, ''); head(hd); } };
    const H1 = ['No.', t('pay.plot'), 'Saringan started', 'Transplanting ended', 'Days', 'Who gets it', t('pay.checked')];
    head(H1);
    if (!qualify.length) { cell(MARGIN, y, CONTENT_W, 12, 'No plot qualifies this month.', { size: 9 }); y += 12; }
    qualify.forEach((r, i) => {
      page(H1);
      const z = i % 2 ? ZEBRA : null;
      cell(xs[0], y, W[0], ROW_H, String(i + 1), { size: 8, fill: z });
      cell(xs[1], y, W[1], ROW_H, r.plot, { size: 8.5, bold: true, nowrap: true, fill: z });
      cell(xs[2], y, W[2], ROW_H, _cullPd(r.start), { size: 8, nowrap: true, fill: z });
      cell(xs[3], y, W[3], ROW_H, _cullPd(r.end), { size: 8, nowrap: true, fill: z });
      cell(xs[4], y, W[4], ROW_H, r.days == null ? '—' : String(r.days), { size: 8.5, bold: true, fill: z });
      cell(xs[5], y, W[5], ROW_H, who || '—', { size: 7, fill: z, align: 'left' });
      if (r.check) { cell(xs[6], y, W[6], ROW_H, '', { fill: z }); drawTick(xs[6], y, W[6], ROW_H); }
      else cell(xs[6], y, W[6], ROW_H, 'Not checked', { size: 6.5, nowrap: true, fill: z });
      y += ROW_H;
    });
    const held = qualify.filter(r => !r.check).length;
    cell(MARGIN, y, CONTENT_W, ROW_H + 1,
         `${qualify.length - held} of ${qualify.length} plot(s) checked — sent to the payroll` + (held ? ` · ${held} not checked yet — not paid` : ''),
         { bold: true, size: 8, fill: TOTAL_FILL });
    y += ROW_H + 1;
    if (other.length) {
      y += 6;
      const H2 = ['No.', t('pay.plot'), 'Saringan started', 'Transplanting ended', 'Days', 'Why not', ''];
      if (y + HEAD_H + ROW_H > floor) { newPage(); y = titleBlock(label, ''); }
      cell(MARGIN, y, CONTENT_W, 8, 'Transplanted this month and NOT earning it', { bold: true, size: 8.5, fill: [243, 244, 246] });
      y += 8;
      head(H2);
      other.forEach((r, i) => {
        page(H2);
        const z = i % 2 ? ZEBRA : null;
        cell(xs[0], y, W[0], ROW_H, String(i + 1), { size: 8, fill: z });
        cell(xs[1], y, W[1], ROW_H, r.plot, { size: 8.5, bold: true, nowrap: true, fill: z });
        cell(xs[2], y, W[2], ROW_H, _cullPd(r.start), { size: 8, nowrap: true, fill: z });
        cell(xs[3], y, W[3], ROW_H, _cullPd(r.end), { size: 8, nowrap: true, fill: z });
        cell(xs[4], y, W[4], ROW_H, r.days == null ? '—' : String(r.days), { size: 8.5, fill: z });
        cell(xs[5], y, W[5] + W[6], ROW_H, _cullWhy(r), { size: 7.5, fill: z, align: 'left' });
        y += ROW_H;
      });
    }
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(110, 110, 110);
    doc.text(t('pay.autoNote'), MID, PH - MARGIN + 6, { align: 'center' });
    doc.setTextColor(0, 0, 0);
  }

  /* Is everything this file needs actually in memory? Asked BEFORE a page
     is drawn, so a nursery still loading costs one sentence and not a file
     with a hole in it. wrDownloadGo loads all of it first. */
  for (const nn of NURS) {
    if (tpView) {
      const k = _tpPayrollKey(nn, m);
      if (_tpRecordsCache[k] === undefined || _tpRecordsLoading[k]) { alert(t('pay.loading')); return; }
      if (_tpRecordsErr[k]) { alert(_tpRecordsErr[k]); return; }
    } else if (lsView) {
      const k = _doPayrollKey(nn, m);
      if (_doRecordsCache[k] === undefined || _doRecordsLoading[k]) { alert(t('pay.loading')); return; }
      if (_doRecordsErr[k]) { alert(_doRecordsErr[k]); return; }
    } else if (ciView) {
      const ym = monthLabelToInput(m);
      if (!window.MJMCullIncentive || !_cullCache[ym] || _cullLoading[ym]) { alert(t('pay.loading')); return; }
    } else if (spView) {
      const st = _spCache[m];
      if (!st || _spLoading[m]) { alert(_spErr[m] || t('pay.loading')); return; }
      if (!spWorkerColumns(st.rows, st.saved, st.names, _spHyNames(st)).wk.length) { alert(t('pay.spNoNames')); return; }
    }
  }
  if (MAINT_JOBS) {
    /* Every job that has a crew, in the order given; a job with no worker
       column draws no empty sheet. */
    NURS.forEach(nn => {
      n = nn;
      MAINT_JOBS.forEach(job => {
        if (PAIRS && !PAIRS.has(job + '|' + n)) return;
        const cols = maintSheetWorkers(n, m, job).length;
        if (!cols) return;
        JOB_TITLE = t(PAYROLL_TYPES[job].label);
        startSection(orientFor('tick', cols));
        drawMaintSheet(job);
      });
    });
    if (!doc) { alert(t('pay.noWorkers')); return; }
    const fname = `Worker_Record_Maintenance_${NURS.join('_')}_${m.replace(/\s+/g, '_')}.pdf`;
    _pdfPrintOrSave(doc, fname, opts.print);
    return;
  }
  if (MAINT_TYPE && !NURS.some(nn => maintSheetWorkers(nn, m, MAINT_TYPE).length)) {
    alert(t('pay.noWorkers'));
    return;
  }

  NURS.forEach(nn => {
    n = nn;
    if (MAINT_TYPE) {
      startSection(orientFor('tick', maintSheetWorkers(n, m, MAINT_TYPE).length));
      drawMaintSheet(MAINT_TYPE);
    } else if (lsView) {
      startSection(loadingOrient(n));
      drawLoadingSheet();
    } else if (tpView) {
      /* The office: "永远都是横的". A nursery with no transplanting that month
         has no worker column and fit portrait, which read as a fault. */
      startSection('landscape');
      drawTransplantingSheet();
    } else if (spView) {
      const st = _spCache[m];
      startSection(orientFor('seed', spWorkerColumns(st.rows, st.saved, st.names, _spHyNames(st)).wk.length));
      drawSeedPlantingSheet();
    } else if (ciView) {
      startSection('portrait');
      drawCullSheet();
    }
  });
  if (!doc) return;
  /* The file names the job and every nursery in it. */
  const jobPart = spView ? 'Pre_Nursery'
    : String(JOB_TITLE).replace(/&/g, 'and').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const nurPart = spView ? '' : NURS.join('_') + '_';
  _pdfPrintOrSave(doc, `Worker_Record_${jobPart}_${nurPart}${m.replace(/\s+/g, '_')}.pdf`, opts.print);
}

/* THE PRINTER WINDOW, where the office picks Save as PDF or a printer. autoPrint
   plus a hidden iframe (the Seed Audit sheet route): a popup blocker eating a
   print is a button that does nothing. Falls back to a saved file. */
function _pdfPrintOrSave(doc, fname, print) {
  if (print) {
    try {
      doc.autoPrint();
      const url = URL.createObjectURL(doc.output('blob'));
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
      f.title = fname;
      document.body.appendChild(f);
      f.onload = () => { setTimeout(() => { f.remove(); URL.revokeObjectURL(url); }, 120000); };
      f.src = url;
      return;
    } catch (e) { console.warn('[maint] print failed, saving instead:', e); }
  }
  doc.save(fname);
}

/* ── THE DOWNLOAD WINDOW ────────────────────────────────────────────────
   The icon on Worker Activity opens this. It names the job on screen and
   the month, offers a tick per nursery that job is done in, and builds ONE
   file. The data a nursery not on screen needs is read first, so ticking
   UNN 2 from the BNN screen is not a file with an empty UNN 2 in it. */
function wrDownloadNurseries(job) {
  if (SP_VIEWS[job]) return [SP_NURSERY];
  if (job === 'cull_incentive')
    return (window.MJMCullIncentive && MJMCullIncentive.NURSERIES) || ['BNN', 'UNN1', 'UNN2'];
  return jobNurseries(job);
}
function wrDownloadTitle(job) {
  if (SP_VIEWS[job]) return t('tab.seedPlanting');
  if (PAYROLL_TYPES[job]) return t(PAYROLL_TYPES[job].label);
  return jobLabel(job);
}
/* THE FOUR MAINTENANCE JOBS DOWNLOAD TOGETHER, by work and by nursery
   (the office: *"print button全权用右边的"*). Two lists, and ticking a row
   opens its other half beside it, all ticked and each one untickable --
   *"tick PxD, 旁边要出现选项 BNN UNN1 UNN2; tick BNN, 旁边要出现4个工作"*.
   What is drawn is every (job, nursery) pair ticked in EITHER list, one file,
   a section per nursery per job. Nothing starts ticked. */
const WR_DL_MAINT = ['pd', 'weeding', 'manuring', 'interrow'];
const WR_DL_NURS = ['BNN', 'UNN1', 'UNN2'];
function wrDownloadIsMaint(job) { return WR_DL_MAINT.includes(job); }
function _wrDlRow(kind, val, label, subs) {
  return `<div class="wr-dl-row" data-kind="${kind}">
    <label class="chk-label wr-dl-par"><input type="checkbox" class="wr-dl-p" value="${esc(val)}"
      onchange="wrDlParent(this)"><span>${esc(label)}</span></label>
    <span class="wr-dl-subs" hidden>${subs.map(([v, l]) => `<label class="wr-dl-sub"><input type="checkbox"
      class="wr-dl-s" value="${esc(v)}" checked onchange="wrDownloadSync()"><span>${esc(l)}</span></label>`).join('')}</span>
  </div>`;
}
function wrDlParent(box) {
  const subs = box.closest('.wr-dl-row').querySelector('.wr-dl-subs');
  subs.hidden = !box.checked;
  if (box.checked) subs.querySelectorAll('.wr-dl-s').forEach(i => { i.checked = true; });
  wrDownloadSync();
}
/* Every [job, nursery] ticked, from both lists, once each. */
function wrDownloadPairs() {
  const out = [], seen = new Set();
  document.querySelectorAll('#wr-dl-modal .wr-dl-row').forEach(row => {
    const p = row.querySelector('.wr-dl-p'); if (!p.checked) return;
    row.querySelectorAll('.wr-dl-s').forEach(s => {
      if (!s.checked) return;
      const pair = row.dataset.kind === 'job' ? [p.value, s.value] : [s.value, p.value];
      const k = pair.join('|'); if (!seen.has(k)) { seen.add(k); out.push(pair); }
    });
  });
  return out;
}
function openWrDownload() {
  const job = _payrollView, maint = wrDownloadIsMaint(job);
  const list = maint ? [] : wrDownloadNurseries(job);
  const cur = list.includes(getNursery()) ? getNursery() : list[0];
  document.getElementById('wr-dl-title').textContent = 'Download — ' + (maint ? 'Work Maintenance' : wrDownloadTitle(job));
  document.getElementById('wr-dl-sub').textContent = t('pay.month') + ' ' + getMonth() +
    (maint ? ' · tick a work or a nursery' : (list.length > 1 ? ' · tick one or more nurseries' : ''));
  document.getElementById('wr-dl-jobs-wrap').style.display = maint ? '' : 'none';
  document.getElementById('wr-dl-nur-head').style.display = maint ? '' : 'none';
  document.getElementById('wr-dl-nurs').style.display = maint ? 'flex' : 'none';
  document.getElementById('wr-dl-list').style.display = maint ? 'none' : 'flex';
  const nurLabel = k => nurseryShort(k);
  const jobLbl = j => t(PAYROLL_TYPES[j].label);
  document.getElementById('wr-dl-jobs').innerHTML = maint
    ? WR_DL_MAINT.map(j => _wrDlRow('job', j, jobLbl(j), WR_DL_NURS.map(k => [k, nurLabel(k)]))).join('') : '';
  document.getElementById('wr-dl-nurs').innerHTML = maint
    ? WR_DL_NURS.map(k => _wrDlRow('nur', k, nurLabel(k), WR_DL_MAINT.map(j => [j, jobLbl(j)]))).join('') : '';
  document.getElementById('wr-dl-list').innerHTML = list.map(k => `
    <label class="chk-label"><input type="checkbox" class="wr-dl-n" value="${esc(k)}"
      ${(k === cur || list.length === 1) ? 'checked' : ''} onchange="wrDownloadSync()">
      <span>${esc(NURSERY_NAMES[k] || k)} (${esc(nurseryShort(k))})</span></label>`).join('');
  wrDownloadSync();
  document.getElementById('wr-dl-modal').classList.add('open');
}
function closeWrDownload() { document.getElementById('wr-dl-modal').classList.remove('open'); }
function wrDownloadPicked() {
  return [...document.querySelectorAll('#wr-dl-list .wr-dl-n')].filter(i => i.checked).map(i => i.value);
}
function wrDownloadSync() {
  const go = document.getElementById('wr-dl-go');
  if (go) go.disabled = wrDownloadIsMaint(_payrollView) ? !wrDownloadPairs().length : !wrDownloadPicked().length;
}
async function wrDownloadGo() {
  const job = _payrollView, maint = wrDownloadIsMaint(job);
  const picked = maint ? [] : wrDownloadPicked(), pairs = maint ? wrDownloadPairs() : [];
  if (maint ? !pairs.length : !picked.length) return;
  const go = document.getElementById('wr-dl-go');
  const was = go.textContent;
  go.disabled = true; go.textContent = 'Preparing…';
  try {
    const m = getMonth();
    if (job === 'transplanting') {
      for (const nn of picked) {
        const k = _tpPayrollKey(nn, m);
        if (_tpRecordsCache[k] === undefined && !_tpRecordsLoading[k]) await loadTransplantRecordsForPayroll(nn, m);
      }
    } else if (job === 'loading_seedlings') {
      for (const nn of picked) {
        const k = _doPayrollKey(nn, m);
        if (_doRecordsCache[k] === undefined && !_doRecordsLoading[k]) await loadDoRecordsForPayroll(nn, m);
      }
    } else if (job === 'cull_incentive') {
      const ym = monthLabelToInput(m);
      if (_cullCache[ym] === undefined && !_cullLoading[ym]) await loadCullIncentiveForPayroll(ym);
    }
    closeWrDownload();
    if (maint) downloadPayrollPDF({ pairs });
    else downloadPayrollPDF({ job, nurseries: picked });
  } catch (e) {
    console.error('[maint] download:', e);
    alert('The PDF could not be made:\n\n' + ((e && e.message) || e));
  } finally {
    go.textContent = was; wrDownloadSync();
  }
}

/* ── Piece rates (one rate card for all nurseries) ── */
const PIECE_RATE_TYPES = [
  { code: 'pd',       key: 'jenis.pd'       },
  { code: 'manuring', key: 'jenis.manuring' },
  { code: 'weeding',  key: 'jenis.weeding'  },
  { code: 'interrow', key: 'jenis.interrow' }
];
/* Piece rates are per nursery — BNN's rates are BNN's alone. There is no month
   dimension, so whatever is set carries forward to every future month until it
   is edited again. */
let pieceRates = { PN: {}, BNN: {}, UNN1: {}, UNN2: {} };

/* Rate card for a nursery, created on first use so a fresh nursery starts blank
   rather than inheriting another nursery's numbers. */
function nurseryRates(n) {
  if (!pieceRates[n]) pieceRates[n] = {};
  return pieceRates[n];
}

/* Rates are locked per nursery once agreed, so a stray keystroke can't quietly
   change what workers get paid. Kept in nops_maint_rate_lock. */
let rateLocks = { PN: false, BNN: false, UNN1: false, UNN2: false };
const rateLocked = n => !!rateLocks[n];
/* Set when the piece-rate table could not be read — almost always because
   migration section 8 (the per-nursery `nursery` column) has not been run.
   Without this the load returned nothing and a missing migration was
   indistinguishable from "no rates saved yet". */
let _rateLoadErr = null;

/* Typing edits a draft, not the live rates — nothing reaches the database or
   the payroll until Save & Lock is pressed. */
/* The boxes that edited these left the Setting tab when piece rates moved
   to their own module. What is below stays because Worker Record still
   computes payroll from `rates`; the draft/save half of it is unreachable
   until the new module wires its own screen to it. */
let _rateDraft = null;   // { nursery, values:{code:number|null} }

/* Re-seed the draft from the saved rates unless the user has actually typed
   into it for this nursery.

   This has to be keyed on "has been touched", not just "same nursery". The
   page renders once at boot (applyLang → renderAll) BEFORE the Supabase load
   returns, so the draft used to be seeded from empty rates and then never
   refreshed when the real ones arrived — the boxes stayed blank however many
   times they had been saved, and pressing Save & Lock wrote those blanks back
   over the real rates. */
function _seedRateDraft(n, force) {
  if (force || !_rateDraft || _rateDraft.nursery !== n || !_rateDraft.touched) {
    const rates = nurseryRates(n);
    _rateDraft = { nursery: n, touched: false, values: {} };
    PIECE_RATE_TYPES.forEach(rt => { _rateDraft.values[rt.code] = rates[rt.code] ?? null; });
  }
  return _rateDraft;
}

function _rateDirty(n) {
  const rates = nurseryRates(n), d = _seedRateDraft(n);
  return PIECE_RATE_TYPES.some(rt => (d.values[rt.code] ?? null) !== (rates[rt.code] ?? null));
}

/* Save / lock bar under the rate cards. */
function renderRateActions() {
  const bar = document.getElementById('setting-rate-actions');
  if (!bar) return;
  const n = getNursery();
  if (_rateLoadErr) {
    bar.innerHTML = `<span style="font-size:11.5px;font-weight:600;color:#a83020;line-height:1.5;">
      ⚠️ Saved piece rates could not be read, so these boxes may be blank even though rates were saved.
      Saving now would overwrite them.<br>
      <span style="font-weight:500;color:var(--text-muted);">${_rateLoadErr}</span><br>
      Run section 8 of <code>shared/migration_nops_maintenance.sql</code> in Supabase, then reload.
    </span>`;
    return;
  }
  if (rateLocked(n)) {
    bar.innerHTML = `
      <span style="font-size:12px;font-weight:700;color:var(--green-text);">🔒 ${t('rate.lockedMsg')}</span>
      <button class="btn" style="font-size:12px;" onclick="unlockPieceRates()">🔓 ${t('rate.unlock')}</button>`;
    return;
  }
  const dirty = _rateDirty(n);
  bar.innerHTML = `
    <button class="btn btn-primary" style="font-size:12px;" onclick="savePieceRates()">💾 ${t('rate.saveLock')}</button>
    <span style="font-size:11px;font-weight:600;color:${dirty ? '#a16207' : 'var(--text-muted)'};">
      ${dirty ? t('rate.unsaved') : t('rate.openMsg')}
    </span>`;
}

function onRateInput(code, val) {
  const n = getNursery();
  if (rateLocked(n)) return;
  const d = _seedRateDraft(n);
  const raw = String(val ?? '').trim();
  d.values[code] = raw === '' ? null : Math.max(0, parseFloat(raw) || 0);
  d.touched = true;             // from here the draft outranks a re-render
  renderRateActions();          // only the bar — retyping must not lose focus
}

/* Write all four rates for this nursery, then lock. */
async function savePieceRates() {
  const n = getNursery();
  if (!maySetting()) { alert('You are not allowed to change piece rates.\n\nAsk an admin to tick "Open Setting" on Module Assess Control.'); return; }
  if (rateLocked(n)) return;
  // Never write before the saved rates have arrived — otherwise a save made
  // during startup would push empty boxes over real values.
  if (_supabase && !_dbReady) { alert('Still loading the saved rates — try again in a moment.'); return; }
  if (_rateLoadErr) {
    alert('The saved piece rates could not be read, so saving now would overwrite them with blanks.\n\n' +
          _rateLoadErr + '\n\nRun section 8 of shared/migration_nops_maintenance.sql in Supabase, then reload.');
    return;
  }
  const d = _seedRateDraft(n);
  const rates = nurseryRates(n);
  PIECE_RATE_TYPES.forEach(rt => { rates[rt.code] = d.values[rt.code] ?? null; });

  if (_supabase) {
    const rows = [], gone = [];
    PIECE_RATE_TYPES.forEach(rt => {
      if (rates[rt.code] === null) gone.push(rt.code);
      else rows.push({ nursery: n, work_type: rt.code, rate: rates[rt.code] });
    });
    try {
      if (rows.length) {
        const { error } = await _supabase.from('nops_maint_piece_rates')
          .upsert(rows, { onConflict: 'nursery,work_type' });
        if (error) throw error;
      }
      if (gone.length) {
        await _supabase.from('nops_maint_piece_rates').delete().eq('nursery', n).in('work_type', gone);
      }
      const { error: lockErr } = await _supabase.from('nops_maint_rate_lock')
        .upsert({ nursery: n, locked: true, locked_by: (window.currentUserEmail || null) },
                { onConflict: 'nursery' });
      // A missing lock table must not lose the rates that just saved.
      if (lockErr) console.warn('[maint] rate lock save failed:', lockErr.message);
    } catch (e) {
      const msg = e.message || String(e);
      // 42P10 / "no unique or exclusion constraint" and "column ... does not
      // exist" both mean the same thing: migration section 8 has not been run.
      const needsMigration = /nursery/i.test(msg) && /(column|constraint|conflict)/i.test(msg);
      alert('Could not save the piece rates.\n\n' + msg +
            (needsMigration
              ? '\n\nThis nursery column is added by section 8 of shared/migration_nops_maintenance.sql. Run that in the Supabase SQL editor, then save again.'
              : '\n\nNothing was locked — try again.'));
      return;
    }
  }
  rateLocks[n] = true;
  _seedRateDraft(n, true);      // draft now matches what is stored
  renderPayroll();
  alert(`Piece rates saved and locked for ${NURSERY_NAMES[n]}.`);
}

async function unlockPieceRates() {
  const n = getNursery();
  if (!maySetting()) { alert('You are not allowed to unlock piece rates.\n\nAsk an admin to tick "Open Setting" on Module Assess Control.'); return; }
  if (!confirm(`Unlock the piece rates for ${NURSERY_NAMES[n]} so they can be edited?`)) return;
  if (_supabase) {
    const { error } = await _supabase.from('nops_maint_rate_lock')
      .upsert({ nursery: n, locked: false, locked_by: (window.currentUserEmail || null) },
              { onConflict: 'nursery' });
    if (error) { alert('Could not unlock: ' + error.message); return; }
  }
  rateLocks[n] = false;
  _seedRateDraft(n, true);      // start again from what is actually saved
}

/* ── Workers (per nursery) ────────────────────────────────────────────────
   Names come from the Worker System on the 555 Worker Portal's Manage page, so one
   register covers both modules: add, rename or deactivate somebody there and
   the tick sheets here follow, this month included. Only the general workers
   of that nursery are taken — a nursery's own section, minus the roles that
   are plainly not doing spraying or weeding.

   The `workers` map is what the rest of this file reads; it is rebuilt from
   the register, falling back per nursery to the module's own old list so a
   nursery not yet on the register still has its sheet. */
const MAINT_NURSERIES = ['PN', 'BNN', 'UNN1', 'UNN2'];
let workers        = { PN: [], BNN: [], UNN1: [], UNN2: [] };  // resolved, what the page uses
let _linkedRows    = {};                                       // register rows from mjmnpayroll_workers
/* The whole register as read, so a name with no column here can be looked up
   and the REASON given. Saying "check the spelling, or that they are a general
   worker" makes somebody go and check both; the register already knows which
   it is. */
let _registerRows  = [];
let _localWorkers  = { PN: [], BNN: [], UNN1: [], UNN2: [] };  // from nops_maint_workers
let _linkErr       = null;
let _linkAt        = 0;

/* Who counts as a general worker. Three rules, in order:

   1. The worker's own switch. "General worker (Work Maintenance)" on the
      worker's record in the payroll module settles it outright. This is the
      only rule that cannot be wrong, so anything ticked or unticked there
      wins over everything below.

   2. Whether the nursery names the role at all. If ANY worker in that nursery
      carries a role saying general worker, then that nursery labels its
      general workers and only those count — a Field Conductor filed in UNN1
      is not one of them.

   3. Otherwise, everyone except the roles that plainly are not general work.
      For a nursery that leaves the role blank, listing everybody is far
      better than listing nobody.

   Rule 3 alone is guesswork against a list of roles nobody can finish
   enumerating, which is why rule 1 exists. */
/* The role list the payroll module offers; kept in step with ROLES there. */
const ROLES = ['Field Conductor', 'Assistant Field Conductor', 'Water Pump Operator',
               'General Worker', 'Driver', 'Gardener'];
const MAINT_ROLE       = /^general\s*worker$|pekerja am|buruh am/i;
const NON_GENERAL_ROLE = /driver|pemandu|conductor|kondektor|konduktor|supervisor|penyelia|mandor|mandur|kepala|kerani|clerk|admin|manager|pengurus|executive|eksekutif|mekanik|mechanic|technician|juruteknik|security|pengawal|jaga|foreman|operator|storekeeper|storeman/i;
const roleOf = r => String(r.role || r.job_title || '').trim();
const isKnownRole = r => ROLES.some(x => x.toLowerCase() === String(r).trim().toLowerCase());

function isGeneralWorker(r, nurseryNamesTheRole) {
  if (r.active === false) return false;
  if (r.maint_general === true)  return true;
  if (r.maint_general === false) return false;
  const role = roleOf(r);
  if (MAINT_ROLE.test(role)) return true;    // General Worker
  if (isKnownRole(role))     return false;   // another role off the list
  if (nurseryNamesTheRole)   return false;   // labelled nursery, unlabelled worker
  return !NON_GENERAL_ROLE.test(role);
}

/* Turn the whole register into nursery → [name], applying the rules above per
   nursery. Shared by the boot load and the live refresh so the two can never
   drift apart. */
/* Which sheet a register row belongs to.
 
   The two sides spell a nursery differently and always have: this page keys
   on UNN1, the Payroll register is filled in by hand and says "UNN 1". An
   exact match therefore linked BNN and PN — which have no space in them — and
   silently found nobody for UNN 1 or UNN 2, so those two sheets fell back to
   the old local list and looked like nurseries with no workers.
 
   Compare on letters and digits alone, the same rule every other crossing of
   this boundary uses. And read `nursery` when `section` has not been filled
   in: the register copies one into the other, but a row added since is only
   guaranteed to have the one the person keying it happened to use.

   SHARED RULE. registerNurseryKey in npayroll/npayroll_script.js is the same
   comparison, resolving the same list so the salary claim prices the workers
   this sheet actually shows. Change one, change the other. */
function _registerNurseryKey(r) {
  const key = (x) => String(x == null ? '' : x).replace(/[^a-z0-9]/gi, '').toUpperCase();
  return key(r && r.section) || key(r && r.nursery);
}

/* Register ROWS per nursery, not names — whether somebody belongs on the
   sheet for the month being looked at depends on when they left, and only the
   row knows that. See workersForMonth() below. */
function generalWorkersByNursery(rows) {
  const by = {};
  MAINT_NURSERIES.forEach(n => {
    const mine = (rows || []).filter(r => _registerNurseryKey(r) === n);
    const named = mine.some(r => r.active !== false && MAINT_ROLE.test(roleOf(r)));
    /* Asked as if they were still here. isGeneralWorker() says no to anybody
       Inactive, which is the right answer to "is this person on the sheets
       today" and the wrong one to "were they on them in September". */
    const seen = new Set();
    const mineRows = mine.filter(r => {
      const name = String(r.full_name || '').trim();
      if (!name || !isGeneralWorker({ ...r, active: true }, named)) return false;
      const k = name.toLowerCase();
      if (seen.has(k)) return false;          // the same person keyed twice
      seen.add(k); return true;
    }).sort((a, b) => String(a.full_name).localeCompare(String(b.full_name)));
    if (mineRows.length) by[n] = mineRows;
  });
  return by;
}

/* WHO WAS ON THE SHEET IN A GIVEN MONTH.

   A worker who left on the 18th of September worked in September, and
   September's Worker Record has to keep their column so the work they were
   ticked for is still divided among the right number of people — and so the
   salary claim pays them.

     still active          every month
     left, last day known  every month up to and including the one they left
                           in, and none after
     left, no last day     none — "inactive" is all the register says

   The registered date is deliberately not used to take anybody off an earlier
   month: it was backfilled from when the row was written, which for a worker
   typed up from an older paper list is years after they started.

   SHARED RULE. maintWorkerNames() in npayroll/npayroll_script.js is the same
   rule, deciding the same thing for the salary claim that prices this sheet.
   Change one, change the other — two rules here is the Worker Record and the
   claim dividing one plot's quantity among different numbers of people. */
function workersForMonth(rows, ymLabel) {
  const ym = monthLabelToInput(ymLabel) || '';
  const monthStart = ym ? `${ym}-01` : '';
  return (rows || []).filter(r => {
    if (r.active !== false) return true;
    const last = /* Inactive with no last day keyed: the day the row was last saved is
       when it was made inactive, so the months before it still carry them
       (Asriawan, set inactive 3 Dec, still worked September). */
    (r.last_day || r.updated_at) ? String(r.last_day || r.updated_at).slice(0, 10) : '';
    return !!last && (!monthStart || last >= monthStart);
  }).map(r => String(r.full_name).trim());
}

async function loadLinkedWorkers() {
  if (!_supabase) return;
  _linkAt = Date.now();
  // select('*') rather than named columns: the register gains columns over
  // time (maint_general), and naming one the table does not have yet would
  // fail the whole read.
  const res = await _supabase.from('mjmnpayroll_workers').select('*')
    .then(r => r, e => ({ error: e }));
  if (res.error) {
    // The payroll module may simply not be set up yet — keep the old list.
    _linkErr = res.error.message || String(res.error);
    _linkedRows = {};
    resolveWorkers();
    return;
  }
  _linkErr = null;
  // UNE and Driver are their own sections in the register and belong to no
  // nursery sheet, so matching the nursery keeps them out on its own.
  _registerRows = res.data || [];
  _linkedRows = generalWorkersByNursery(_registerRows);
  // A name corrected since this page opened: re-resolve the ticks too, or the
  // sheet would go on showing the old spelling with no column.
  try { _canonicalisePayrollNames(); } catch (e) { console.warn('[maint] worker names:', e); }
  resolveWorkers();
  // The Settings card's groups are the register's, so it is drawn again
  // once the register is in.
  try { renderJobCrewSetting(); } catch (_) {}
}

/* EVERY TICK EVER MADE UNDER A NAME THE REGISTER HAS SINCE CHANGED.

   The ticks are keyed by NAME, because a column header is a name. Correct a
   name on the register and every earlier tick is orphaned: no column, the
   capacity out of the totals, the claim no longer paying it, and not a word
   on screen. "Fauzan" became "Muhamad Fauzan" and his earlier months read as
   a worker who does not exist.

   The register ROW is the person -- an edit keeps its id whatever is done to
   the name or the PIN -- so the row remembers what it has been called and any
   of those names resolves to it. See shared/shared_maint_workers.js for why a
   name claimed by two different rows resolves to neither.

   Done in memory on every load rather than written back, so nothing is
   rewritten on the strength of a register that failed to read. It is saved
   the ordinary way the next time somebody ticks that sheet. */
function _canonicalisePayrollNames() {
  if (!window.MJMMaintWorkers || !_registerRows || !_registerRows.length) return 0;
  const idx = MJMMaintWorkers.index(_registerRows);
  let moved = 0;
  Object.keys(payrollData).forEach((k) => {
    const res = MJMMaintWorkers.canonicalStore(idx, payrollData[k]);
    if (res.moved) { payrollData[k] = res.store; moved += res.moved; }
  });
  if (moved) console.info(`[maint] ${moved} tick row(s) read under a name the register has since changed`);
  return moved;
}

/* WHY THIS NAME HAS NO COLUMN. One of six answers, off the register itself:

     not on it at all         — a spelling the register does not carry
     the JOBS TICK IS OFF     — Work Maintenance unticked on their own record
     filed under another      — the work was done here, the worker is filed there
     marked Inactive          — with their last day, if one was keyed
     another role             — a Field Conductor is not general nursery work
     no longer on this month  — they left before the month being looked at

   Compared on letters and digits, the same as everywhere else this boundary
   is crossed, so "Lalu Aenal mashuri" finds "Lalu Aenal Mashuri" and the
   answer is about the role rather than about the typing. */
function _whyNoColumn(nursery, name) {
  const key = (x) => String(x == null ? '' : x).replace(/[^a-z0-9]/gi, '').toUpperCase();
  const want = key(name);
  const hit = _registerRows.filter(r => key(r.full_name) === want);
  if (!hit.length) return t('pay.whyNotOnRegister');
  const here = hit.find(r => _registerNurseryKey(r) === nursery);
  /* THE JOBS TICK IS ASKED BEFORE THE CREW AND BEFORE THE ROLE, because it
     beats both. `maint_general: false` is rule 1 of isGeneralWorker, and a
     Team Board group dragged onto a job resolves its people through that
     same rule — so "UNN 1 · Workers" does not carry somebody whose tick is
     off, however correctly the group was dragged.

     Both of the answers below it are WRONG for this case, in the two ways
     this file is most careful about. Martini read "not in the worker list
     for this job — Settings, Worker List for Each Job" over a card where
     UNN 1 · Workers was already on P & D: a sentence sending somebody to a
     setting that cannot move it. With the role test reached instead, a
     General Worker reads "is a General Worker on the register, so has no
     column on these sheets", which is the screen contradicting itself. */
  if (here && here.active !== false && here.maint_general === false)
    return t('pay.whyJobOff');
  /* A job with a worker list of its own: somebody on the register and not
     in one of the groups dragged onto this job has no column for THAT
     reason, and the setting is where it is put right. */
  if (jobCrewKeyed(nursery, _payrollView)) return t('pay.whyNotInCrew');
  if (!here) {
    const where = _registerNurseryKey(hit[0]) || '—';
    return t('pay.whyOtherNursery', { nursery: NURSERY_NAMES[where] || where });
  }
  if (here.active === false) {
    const last = here.last_day ? String(here.last_day).slice(0, 10) : '';
    return last ? t('pay.whyLeftOn', { date: last }) : t('pay.whyInactive');
  }
  const named = (_registerRows.filter(r => _registerNurseryKey(r) === nursery)
    .some(r => r.active !== false && MAINT_ROLE.test(roleOf(r))));
  if (!isGeneralWorker({ ...here, active: true }, named)) {
    const role = roleOf(here);
    return role ? t('pay.whyRole', { role }) : t('pay.whyNotGeneral');
  }
  // On the register, of this nursery, a general worker, still here — and yet
  // no column. Nothing left to name, so say that rather than invent a cause.
  return t('pay.whyUnknown');
}

/* "Name — why", with the register's own spelling where it has one, so a
   spelling that differs only by punctuation is visible as the same person
   rather than read as a second worker. */
/* Somebody on the register whose role is not general nursery work: a Field
   Conductor, an Admin. Read for the keyer of a record that names no crew
   (see syncTicks). A name the register cannot place is NOT this, so a worker
   recording his own morning is still credited or still warned about. */
/* A KEYER IS A WORKER ONLY IF THE REGISTER SAYS SO. A worker phone signs
   its record with the worker own register name, so a keyer the register
   cannot place under ANY name it has had (previous_names included) is a
   staff login keying for the office (Amri on the FC Portal), and its
   record that names no crew credits nobody and warns about nobody. An
   unread register answers no, so nothing is dropped over a failed read.
   The same rule is notAWorker in npayroll_script.js: change one, change
   the other. */
function _notAWorker(name) {
  const key = (x) => String(x == null ? '' : x).replace(/[^a-z0-9]/gi, '').toUpperCase();
  const rows = _registerRows || [];
  if (!rows.length) return false;
  const k = key(name);
  const hit = rows.find(r => key(r.full_name) === k
    || (Array.isArray(r.previous_names) && r.previous_names.some(p => key(p) === k)));
  if (!hit) return true;
  try { return !isGeneralWorker(Object.assign({}, hit, { active: true }), false); } catch (_) { return false; }
}

function _nameWithReason(nursery, name) {
  const key = (x) => String(x == null ? '' : x).replace(/[^a-z0-9]/gi, '').toUpperCase();
  const hit = _registerRows.find(r => key(r.full_name) === key(name));
  const shown = (hit && String(hit.full_name).trim() !== String(name).trim())
    ? `${name} (register: ${hit.full_name})` : name;
  return `${shown} — ${_whyNoColumn(nursery, name)}`;
}

/* Re-run whenever the month may have moved, not only when the register is
   re-read: which names belong on the sheet is a question about the month
   being looked at. Cheap — a filter over one nursery's worth of rows. */
function resolveWorkers() {
  const m = (typeof getMonth === 'function' && document.getElementById('global-month'))
    ? getMonth() : '';
  MAINT_NURSERIES.forEach(n => {
    const rows = _linkedRows[n] || [];
    const linked = workersForMonth(rows, m);
    workers[n] = rows.length ? linked : (_localWorkers[n] || []).slice();
  });
}
function isLinked(n) { return (_linkedRows[n] || []).length > 0; }

/* ── WHO IS ON EACH JOB ───────────────────────────────────────────────────
   Settings → Worker List for Each Job. A (nursery, job) the office has
   keyed reads its columns off the Team Board groups dragged onto it; one
   nobody has keyed reads `workers[n]`, which is exactly what every sheet
   read before the setting existed. shared/shared_job_crew.js is the rule
   and the salary claim reads the same file. */
let jobCrews = {};                  // 'BNN:pd' → ['BNN|General Worker', …], ONLY what is keyed
const CREW_OPTS = { isGeneral: (r, named) => isGeneralWorker(r, named),
                    sectionKey: (r) => _registerNurseryKey(r) };
function jobCrewKeyed(n, job) {
  const k = `${n}:${job}`;
  return Object.prototype.hasOwnProperty.call(jobCrews, k) ? jobCrews[k] : null;
}
function jobWorkers(n, job) {
  const groups = window.MJMJobCrew ? jobCrewKeyed(n, job) : null;
  /* Fails OPEN to the old list: a register that could not be read has no
     groups to resolve, and an empty sheet over a read error reads as a
     nursery with nobody in it. */
  if (!groups || _linkErr || !(_registerRows || []).length) return (workers[n] || []).slice();
  const m = (typeof getMonth === 'function' && document.getElementById('global-month')) ? getMonth() : '';
  return workersForMonth(MJMJobCrew.crewRows(_registerRows, groups, CREW_OPTS), m);
}
/* A LEAVER IS A COLUMN ONLY WHERE THERE IS WORK IN IT.

   The office, over four worker columns of which three were empty from top to
   bottom: *"为什么murtini revi revii还在？？"* All three are UNN 1 General
   Workers switched off on the Worker Namelist, and all three have NEVER been
   credited with anything — no transplant record, no maintenance record, no
   tick, no added-job row, in any month on any sheet. Signups that came to
   nothing.

   WHAT KEPT THEM IS A RULE THAT IS RIGHT FOR SOMEBODY ELSE. workersForMonth
   above keeps an inactive worker in every month up to the day they left,
   because Asriawan was made Inactive on 3 December and his September work
   must not vanish with him. That rule asks WHEN somebody left. A column asks
   whether there is anything in it — and for somebody who has left those are
   different questions, because nobody is going to tick a leaver, so an empty
   column is the only thing it can ever be.

   So a leaver keeps a column only where that sheet, that month, has work for
   them. Asriawan's September is untouched (he is on those records) and the
   three empty columns go.

   THREE THINGS IN IT, and the first is what makes it safe:

   - THE PICKERS ARE NOT NARROWED. nurseryCrewUnion, _matchWorkerName and the
     correction dialogs still offer the whole month's list, so a leaver can be
     added to a record or a row by hand — and the moment they are they have
     work and the column is back. What narrows is only what is DRAWN.
   - A NAME SOMEBODY PICKED BY HAND IS NOT TOUCHED. The Pre Nursery sheet's
     names are keyed per month (nops_seed_planting_names) and are the office's
     own answer for that month, not a standing crew list, so they stay. It is
     the CREW — who COULD be ticked — that a leaver has no business being on.
   - IT FAILS OPEN. A register that could not be read has no leavers to find,
     so every column is drawn exactly as it was.

   AND A COLUMN DROPPED WITH A TICK IN IT IS ALREADY LOUD: the payroll-offreg
   banner names anybody ticked this month with no column, so this cannot take
   a worker's capacity out of the totals silently. */
function _wkKey(x) { return String(x == null ? '' : x).replace(/[^a-z0-9]/gi, '').toUpperCase(); }
function dropEmptyLeavers(list, has) {
  const rows = _registerRows || [];
  if (_linkErr || !rows.length) return list;
  const gone = new Set(rows.filter(r => r.active === false && r.full_name)
    .map(r => _wkKey(r.full_name)));
  if (!gone.size) return list;
  return list.filter(w => !gone.has(_wkKey(w)) || has(w));
}

/* THE FOUR MAINTENANCE TICK SHEETS. Work is a tick in this month's own
   store, which is what the sheet, its totals and its PDF all read. */
function maintSheetWorkers(n, m, type) {
  const store = payrollData[payrollKey(n, m, type)] || {};
  const on = new Set();
  Object.keys(store).forEach(id => {
    const cells = store[id] || {};
    Object.keys(cells).forEach(w => { if (cells[w]) on.add(_wkKey(w)); });
  });
  return dropEmptyLeavers(jobWorkers(n, type), w => on.has(_wkKey(w)));
}

/* LOADING SEEDLINGS. Work is being named on a DO's gang for this nursery. */
/* The columns: this nursery's own loading crew, then every worker of ANOTHER
   gang ticked on a DO of this tab (they loaded this nursery's seedlings, so
   their tick and their share are here). Each is {g, w}: the gang key the tick
   is stored under, and the name. */
/* EVERY NURSERY'S CREW, not only the visitors somebody ticked (the office:
   *"要Show out全部的Worker，然后printed的就是只有show tick的而已"*): any gang
   may load off this nursery's plots, so each of BNN / UNN1 / UNN2 offers its
   whole loading list here to be ticked. The PDF still prints only the
   workers ticked this month (loadingLayout). */
const LS_LOADING_GANGS = ['BNN', 'UNN1', 'UNN2'];
function loadingSheetWorkers(n, m) {
  const rows = loadingSeedlingsRows(n, m) || [];
  const cols = [];
  [n].concat(LS_LOADING_GANGS.filter(g => g !== n)).forEach(g => {
    const on = new Set();
    rows.forEach(({ d }) => {
      (((d || {}).worked_by_by_nursery || {})[g] || []).forEach(w => on.add(_wkKey(w)));
    });
    let list = [];
    try { list = jobWorkers(g, 'loading_seedlings') || []; } catch (_) {}
    dropEmptyLeavers(list, w => on.has(_wkKey(w))).forEach(w => cols.push({ g, w }));
  });
  const seen = new Set(cols.map(c => c.g + '|' + c.w));
  rows.forEach(({ d, gangs }) => {
    Object.keys(gangs || {}).forEach(g => {
      if (g === n) return;
      (((d || {}).worked_by_by_nursery || {})[g] || []).forEach(w => {
        const k = g + '|' + w;
        if (!seen.has(k)) { seen.add(k); cols.push({ g, w }); }
      });
    });
  });
  return cols;
}
/* The per-worker cell of a row: one figure, or each gang's own where two
   gangs shared the row and their shares differ. */
function _loadingShareText(shares) {
  const vals = [...new Set(shares.filter(v => v > 0).map(v => capFmt(v)))];
  return vals.length ? vals.join(' / ') : capFmt(0);
}
/* A worker of ANOTHER gang carries the gang's short code (BNN / UNN1 /
   UNN2) -- *"short form remark, smaller text"*. _loadingColHead is the plain
   text (hover, tests); _loadingColHtml draws the code small under the name. */
function _loadingColHead(c, n) {
  return c.g === n ? c.w : `${c.w} (${c.g})`;
}
function _loadingColHtml(c, n) {
  /* The nursery is the SECTION heading above the name now (the office: *"名字
     下面有nursery的全部remove，换成上面的那样"*), so the cell is the name alone. */
  return `<span class="ls-name" style="white-space:nowrap;">${esc(c.w)}</span>`;
}

/* A JOB THE OFFICE ADDED. Work is a figure or a tick on one of its rows. */
function customJobSheetWorkers(n, job, st) {
  const saved = (st && st.rows && st.rows[job.key]) || {};
  const on = new Set();
  Object.keys(saved).forEach(k => {
    const w = (saved[k] && saved[k].workers) || {};
    Object.keys(w).forEach(name => { if (w[name]) on.add(_wkKey(name)); });
  });
  return dropEmptyLeavers(jobWorkers(n, job.key), x => on.has(_wkKey(x)));
}

/* Everybody any job in this nursery could be ticked under — the list a
   correction made from outside one sheet chooses from. It is the WHOLE
   month's list and is deliberately not narrowed: see dropEmptyLeavers. */
function nurseryCrewUnion(n) {
  const out = (workers[n] || []).slice();
  ((window.MJMJobCrew && MJMJobCrew.JOBS) || []).forEach(j => {
    jobWorkers(n, j).forEach(w => { if (!out.includes(w)) out.push(w); });
  });
  return out;
}

/* Pick up an amendment made in the payroll module while this page is open.
   Throttled — opening the Worker Record tab twice in a row should not fire
   two reads. */
function refreshLinkedWorkers(force) {
  if (!_supabase || !_dbReady) return;
  if (!force && Date.now() - _linkAt < 15000) return;
  loadLinkedWorkers().then(() => { renderPayroll(); });
}

function removeWorker(name) {
  const n = getNursery();
  if (isLinked(n)) {
    alert(`${NURSERY_NAMES[n]} takes its workers from the Worker System on the 555 Worker Portal's Manage page.\n\n` +
          `Remove or deactivate the worker there instead.`);
    return;
  }
  if (!confirm(`Remove worker "${name}" from ${NURSERY_NAMES[n]}?`)) return;
  _localWorkers[n] = (_localWorkers[n] || []).filter(w => w !== name);
  resolveWorkers();
  persistWorker(n, name, true);
  renderPayroll();
}

function persistWorker(n, name, remove) {
  if (!_supabase) return;
  const q = remove
    ? _supabase.from('nops_maint_workers').delete().eq('nursery', n).eq('name', name)
    : _supabase.from('nops_maint_workers').upsert({ nursery: n, name }, { onConflict: 'nursery,name' });
  q.then(({ error }) => { if (error) console.warn('[maint] worker save failed:', error.message); });
}

/* Setting tab — list of user-added plots for the current nursery. */
let _dbReady     = false; // guards writes until the initial DB load lands

/* ════════════════════════════
   PERSISTENCE LAYER
   localStorage removed 2026-07-21 — data now lives in memory for the session
   only; Supabase wiring is pending. Each function below is the seam where a
   DB call will drop in (marked TODO(supabase)). The editable state already
   lives in `appState`, so nothing is lost within a session.
════════════════════════════ */
function stateKey(n, m) { return `${n}_${m}`; }

/* Tell the user when the schedule on screen was carried forward from an
   earlier month and has not been saved for this one yet — otherwise the
   weeks and chemicals look like they were already set up for this month.
   The ticks are NOT part of what carried (see clearTicks) — every plot
   opens unticked, so the notice says plan, never schedule. */
function updateCarryNotice() {
  const box = document.getElementById('carry-notice');
  if (!box) return;
  const n = getNursery(), m = getMonth();
  const from = appState[n]?.[m]?._carriedFrom;
  if (!from) { box.style.display = 'none'; box.textContent = ''; return; }
  box.style.display = '';
  box.innerHTML = `↩️ Weeks and chemicals carried forward from <b>${from}</b> — nothing is ticked yet. ` +
                  `Change anything and it saves as <b>${m}</b>'s own.`;
}   // future DB row id (nursery+month)

/* Persist the editable state for one nursery+month.
   TODO(supabase): upsert row (nursery, month) with the fields below. */
function persistState(n, m) {
  const s = appState[n]?.[m];
  if (!s) return;
  const _payload = {   // shape kept ready for the DB upsert
    pdConfig:       s.pdConfig,
    manuringConfig: s.manuringConfig,
    interrowConfig: s.interrowConfig,
    pd:             s.pd,
    manuring:       s.manuring,
    weeding:        s.weeding,
    interrow:       s.interrow,
    periods:        s.periods,
    /* `weeks` is the OLD shared list, still written so an office running a
       half-deployed build reads a month it can understand rather than an
       empty one. `weeksByWork` is what this page reads now — each work's own
       rounds. Dropping it here was the whole change not surviving a save. */
    weeks:          s.weeks,
    weeksByWork:    s.weeksByWork,
    _savedPd:       s._savedPd,
    /* Which -R plots have already been given their parent's rounds this
       month — see seedReplantRounds. Saved so a tick the office takes OFF a
       -R plot is not put back on the next load. */
    replantSeeded:  s.replantSeeded,
  };
  dbStateCache[stateKey(n, m)] = JSON.parse(JSON.stringify(_payload));
  delete s._carriedFrom;          // it is this month's own schedule now
  s._touched = true;              // survives the post-load reset below
  updateCarryNotice();
  if (_supabase) {
    _supabase.from('nops_maint_state')
      .upsert({ nursery: n, month: m, payload: _payload, updated_at: new Date().toISOString() }, { onConflict: 'nursery,month' })
      .then(({ error }) => { if (error) console.warn('[maint] schedule save failed:', error.message); });
  }
  // Returned so saveSchedule() can copy the exact same payload into
  // nops_maint_published — see publishSchedule()'s own comment.
  return _payload;
}

/* Ticks used to live only in this browser's memory until someone pressed
   "Save Schedule". A tick looks like it did something — the box turns green —
   so it was routinely lost on closing the tab, and nobody else ever saw it.
   Every change to the schedule now writes itself, debounced so a run of ticks
   is one request. "Save Schedule" still publishes the flat task list for the
   worker app and takes the snapshot the "modified" highlight compares against. */
/* Per nursery and month, for the same reason persistPayroll keeps one timer
   per sheet: a single timer means saving one month cancels the save of
   another that was still pending, and switching nursery or month straight
   after an edit is exactly when that happens. */
let _stateSaveTimers = {};
function persistStateSoon(n, m) {
  const k = stateKey(n, m);
  clearTimeout(_stateSaveTimers[k]);
  _stateSaveTimers[k] = setTimeout(() => {
    delete _stateSaveTimers[k];
    persistState(n, m);
  }, 700);
}

/* Sortable key for a "Aug 2026" month label — 202608. */
function monthOrder(label) {
  const m = String(label || '').trim().match(/^([A-Za-z]{3})\s+(\d{4})$/);
  if (!m) return null;
  const i = MONTHS_SHORT.indexOf(m[1].slice(0, 1).toUpperCase() + m[1].slice(1, 3).toLowerCase());
  return i < 0 ? null : Number(m[2]) * 100 + (i + 1);
}

/* The most recent month BEFORE this one that has a saved schedule.
   A new month starts from the last one that was set rather than blank: tick
   July and save it, and August opens showing July's schedule. Change August
   and save, and September then starts from August, not July. Going back to an
   earlier month never inherits from a later one. */
function carryForwardFrom(n, month) {
  const want = monthOrder(month);
  if (want == null) return null;
  let best = null, bestOrd = -1;
  Object.keys(dbStateCache).forEach(k => {
    if (!k.startsWith(n + '_')) return;
    const lbl = k.slice(n.length + 1);
    const ord = monthOrder(lbl);
    if (ord == null || ord >= want) return;      // strictly earlier only
    if (ord > bestOrd) { bestOrd = ord; best = lbl; }
  });
  return best;
}

/* Load a saved state for a nursery+month.
   Returns null → getState() falls back to defaults/seed.
   TODO(supabase): fetch row by (nursery, month); return its JSON or null.
   (migrateManuringShape / migrateInterrowShape still run on whatever the DB returns.) */
function loadPersistedState(n, m) {
  const cached = dbStateCache[stateKey(n, m)];
  return cached ? JSON.parse(JSON.stringify(cached)) : null;
}
let currentNursery = 'BNN';
let canEditSchedule = true;   // no login — every session has full edit access
let editRecId      = null;
let barInst        = null;
let jenisInst      = null;

/* ════════════════════════════
   I18N — English / Bahasa Melayu
   currentLang persisted in localStorage. t(key) resolves the active
   language, falling back to English then to the raw key.
════════════════════════════ */
const I18N = {
  en: {
    'top.month':'Month', 'top.nursery':'Nursery',
    'btn.pdf':'⬇ Download Schedule PDF', 'btn.save':'💾 Save Schedule',
    'btn.addRecord':'+ Add Record', 'btn.sync':'↺ Sync from Schedule',
    'btn.reset':'↺ Reset to Defaults', 'btn.clearAll':'Clear All', 'btn.selectAll':'Select All',
    'sched.ticked':'ticked', 'sched.none':'not set yet',
    'tab.pd':'P & D — Spraying', 'tab.manuring':'Manuring', 'tab.weeding':'Weeding',
    'tab.interrow':'Interrow Spray', 'tab.loadingSeedlings':'Loading Seedlings', 'tab.transplanting':'Transplanting', 'tab.cullIncentive':'Culling Monitoring', 'tab.seedPlanting':'Seed Planting & Hyplug', 'tab.hyplugSoil':'Soil Filling to Hyplug', 'tab.mainNursery':'Main Nursery', 'tab.preNursery':'Pre Nursery', 'tab.record':'Work Records', 'tab.maintList':'Monthly Maintenance Record', 'tab.chart':'Monthly Maintenance Performance', 'tab.watchman':'Monthly Night Watchman Record', 'tab.nightWatch':'Night Watchman', 'tab.watering':'Monthly Watering Record', 'rec.notSetUp':'This record is not set up yet. Nothing is recorded here.', 'tab.schedule':'Work Schedule', 'tab.payroll':'Worker Activity', 'tab.setting':'Settings',
    'pay.form':'Worker Record', 'pay.month':'Month', 'pay.date':'Date', 'pay.plot':'Plot',
    'pay.plotCap':'Plot Capacity (seedlings)', 'pay.perWorker':'Capacity per Worker (seedlings)',
    'pay.totalCap':'Total (Capacity)', 'pay.rate':'Piece Rate (RM)', 'pay.totalRM':'Total (RM)',
    'ls.pdf.date':'Date', 'ls.pdf.customer':'Customer Name', 'ls.pdf.do':'DO Number', 'ls.pdf.location':'Location',
    'ls.pdf.qty':'Qty', 'ls.pdf.perWorker':'Capacity per worker', 'ls.pdf.palms':'(Palms)',
    'pay.customer':'Customer', 'pay.doNumber':'DO Number', 'pay.doNursery':'Nursery', 'pay.qtyLoaded':'Qty Loaded (seedlings)',
    'pay.work':'Work', 'pay.qtyTransplant':'Qty (seedlings)',
    'pay.batch':'Batch', 'pay.spPlantedDate':'Planted date', 'pay.qtyPlanted':'Qty planted', 'pay.spKeyed':'Keyed by workers',
    'pay.spShort':'short by {n}', 'pay.spOver':'over by {n}',
    'pay.spNone':'No seed planting in {m}.',
    'pay.spNoTable':'Seed Planting cannot save yet: run shared/RUN_ME_seed_planting_workers.sql in Supabase. The rows below are read from the batch report as normal.',
    'pay.spNoNameJob':'The Soil Filling to Hyplug names cannot be saved yet: run shared/RUN_ME_seed_planting_hyplug_names.sql in Supabase. Seed Planting names are unaffected.',
    'pay.spNoJobCol':'Soil Filling to Hyplug cannot save yet: run shared/RUN_ME_hyplug_soil.sql in Supabase. The rows below are read from the batch report as normal, and Seed Planting is unaffected.',
    'pay.qtyHoles':'Qty to fill',
    'pay.jobSeed':'Seed Planting', 'pay.jobHyplug':'Soil Filling to Hyplug',
    'pay.spOffRemove':'Remove for this month', 'pay.spOffTip':'This job was not done this month: take its section off. Add it back any time.',
    'pay.spOffAdd':'+ Add back', 'pay.spOffNote':'not done in {m}',
    'pay.spOffHasFigures':'{j} still has figures keyed this month. Clear them first, then remove the section.',
    'pay.spWorkers':'Workers for {m}:', 'pay.spNoNames':'No names keyed for this month yet.',
    'pay.spNamePh':'Worker name', 'pay.spConfirm':'Confirm', 'pay.spRemove':'Remove',
    'pay.spPickWorker':'Pick a worker…', 'pay.spEdit':'Edit workers', 'pay.spEditDone':'Done', 'pay.spPickGroup':'Pick a position…', 'pay.spTickSome':'Tick at least one name, then press Confirm.', 'pay.spLastMonth':'Last month', 'pay.spOtherName':'Other — type a name…',
    'pay.spPickBatch':'Pick a batch…', 'pay.spNoLateBatch':'No batch from the last two months',
    'pay.spCheck':'Check',
    'pay.spCheckOff':'Batch {b}: the workers add up to {k}, but {q} were planted.\n\nCheck it anyway? It goes to the payroll as keyed.',
    'pay.spUncheckQ':'Uncheck batch {b}?\n\nIt comes off the Seed Planting payroll until somebody checks it again.',
    'pay.spLocked':'Batch {b} is Checked, so it is on the payroll as it stands. Uncheck it first to change a figure.', 'pay.spDup':'{w} is already on this month\u2019s list.',
    'pay.spInUse':'{w} has figures on {n} row(s). Clear those figures first, then remove the name.',
    'pay.spRemoveQ':'Remove {w} from the {m} list?',
    'pay.spBatches':'Batches added by hand:',
    'pay.spBatchPh':'Batch no.', 'pay.spPlantedOn':'planted {d}',
    'pay.spNoSuchBatch':'Batch {b} has no Seed Planting on any batch report.',
    'pay.spBatchHere':'Batch {b} is already on the {m} sheet.',
    'pay.spMoveQ':'Move batch {b} from {from} to {m}?\n\nIt leaves the {from} sheet and is counted here instead. Figures already keyed go with it.',
    'pay.spUnmoveQ':'Take batch {b} off {m}?\n\nIt goes back to {back}, the month it was planted in. Figures already keyed go with it.',
    'pay.spNoMoveTable':'Batches cannot be added by hand yet: run shared/RUN_ME_seed_planting_workers.sql in Supabase.',
    'pay.noTransplant':'No transplanting job has been recorded for this nursery this month yet.',
    'pay.checked':'Checked',
    'pay.tpHeldLabel':'Held back',
    'pay.tpHeld':'{n} row(s) are not Checked yet, so this capacity is NOT being sent to the transplanting salary claim. Press ✓ Check on a row once you have agreed it. (A month already verified on the claim goes on being paid as it was.)',
    'pay.tpNoGate':'⚠ The Checked columns are not on this database yet, so every recorded row still reaches the salary claim. Run shared/RUN_ME_transplant_checked.sql in the Supabase SQL Editor.',
    'pay.tpNotDoneTag':'NOT DONE',
    'pay.tpKeyedOn':'Batch report date. Keyed on {d}.',
    'pay.tpNotDoneCell':'Nobody did it',
    'pay.tpNotDoneWhy':'The Field Conductor recorded this job as not done — nobody carried it out, so there is nothing to check and nothing to pay. If it was done after all, he reopens the job on the FC Portal and ticks the crew.',
    'pay.tpNotDoneLabel':'Not done',
    'pay.tpNotDoneFoot':'{n} job(s) are recorded as NOT DONE — a blanket spray is not always needed, so a plot can genuinely never have one. They are in no total here and on no salary claim. That is the conductor’s answer, not a missing crew.',
    'pay.noDOs':'No Delivery Order has been issued for this nursery this month yet.',
    'pay.loadingHint':'Ticks come from the driver’s phone when the DO is signed, or from here if nobody has ticked it yet. Once saved, a row locks — only an admin can change it after that.',
    'pay.loading':'Loading…',
    'pay.noWorkers':'No general worker is on the Worker System register for this nursery yet. Add them on the 555 Worker Portal\u2019s Manage page and they will appear here.',
    'pay.linkedNote':'Worker names come from the Worker System on the 555 Worker Portal\u2019s Manage page and follow any change made there.',
    /* The other half of the same sentence. A sheet on the module's own old
       list looks exactly like a linked one, so it has to say which it is. */
    'pay.notLinkedNote':'These names are this module\u2019s own old list \u2014 {nursery} is NOT taking them from the Worker System. Check that its workers are filed under that nursery and counted as general workers on the 555 Worker Portal\u2019s Manage page.',
    'pay.notLinkedWhy':'The register could not be read: {why}',
    'pay.offRegister':'⚠ Ticked this month but has no column here now, so their capacity is not counted:',
    'pay.tpNotOnRegister':'⚠ These names are on a transplanting record but not on the payroll register, so the claim cannot file them under a worker. Add them on the Worker Namelist, or correct the name on the record:',
    'pay.fieldNoColumn':'⚠ The field credited work to these names and they have no column here, so their share of the plot is not counted and the Nursery Payroll will not pay it:',
    /* The six answers _whyNoColumn() can give. Said INSTEAD of "check the
       spelling, or that they are a general worker" — that sentence sent
       somebody off to check two things the register already knows the answer
       to, and the commonest answer is neither: a Field Conductor doing a
       morning's spraying is not a general worker and never gets a column,
       which is a decision, not a mistake to go and find. */
    'pay.whyNotOnRegister':'no worker of this name on the register, so check the spelling there',
    'pay.whyJobOff':'Work Maintenance is switched OFF for them on the Worker Namelist — open their record, Jobs, tick Work Maintenance',
    'pay.whyOtherNursery':'filed under {nursery} on the register, not this nursery',
    'pay.whyInactive':'marked Inactive on the register',
    'pay.whyLeftOn':'marked Inactive on the register, last day {date}',
    'pay.whyRole':'is a {role} on the register, so has no column on these sheets',
    'pay.whyNotGeneral':'not counted as a general worker of this nursery on the register',
    'pay.whyUnknown':'on the register as a general worker of this nursery — reload the page',
    'pay.whyNotInCrew':'not in the worker list for this job — Settings, Worker List for Each Job',
    'pay.saveFailed':'⚠ These ticks did not save, so the Nursery Payroll cannot see them and will not pay them. Try ticking again:',
    /* The other half of the same warning: work that never reached the sheet
       at all, as against work that reached it with a name nobody could
       place. */
    'pay.unpaired':'⚠ Verified in the field but matched no row on this month\u2019s schedule, so it was not ticked and is not paid. Add the row to the schedule for this month, then Sync from Schedule:',
    'pay.roundN':'Round {n}',
    'pay.noRows':'No records for this nursery and month yet — tick the schedule, then Sync from Schedule.',
    'pay.tickHint':'Tick each worker who did the job. Capacity per worker = plot capacity ÷ number of ticks on that row. Pay is worked out from this record in the Nursery Payroll.',
    /* Salary claim form (PDF) */
    'pay.no':'No.', 'pay.worker':'Worker Name', 'pay.workersRange':'Workers', 'pay.ofTotal':'of',
    'pay.capBy':'CAPACITY COMPLETED (SEEDLINGS)', 'pay.totalEarn':'Total Earned (RM)',
    'pay.capShort':'Capacity', 'pay.rmShort':'Earned', 'pay.totalCapCol':'Total Capacity',
    'pay.grandTotal':'GRAND TOTAL',
    'pay.autoNote':'This worker record is automatically generated by the MJM Nursery AI system.',
    'btn.claimPdf':'⬇ Worker Record (PDF)',
    
    'badge.pd':'PEST & DISEASE SPRAYING SCHEDULE', 'badge.manuring':'MANURING SCHEDULE',
    'badge.weeding':'WEEDING SCHEDULE', 'badge.interrow':'INTERROW SPRAYING SCHEDULE',
    'badge.calc':'💊 DOSAGE CALCULATOR',
    'period.head':'When does this round run?', 'period.from':'First day', 'period.to':'Last day',
    'period.apply':'Set dates', 'period.reset':'Use the default week', 'period.tip':'Click to set this round\u2019s dates',
    'col.plot':'PLOT', 'hdr.week':'WEEK', 'hdr.round':'Round',
    'hdr.pSerangga':'P — PEST', 'hdr.dKulat':'D — DISEASE',
    'hdr.manuringRounds':'MANURING ROUNDS', 'hdr.interrowRounds':'INTERROW SPRAY ROUNDS',
    'hdr.weeding':'WEEDING', 'hdr.activator':'ACTIVATOR',
    'act.selectAll':'Select All →', 'act.addRound':'+ Round', 'act.removeRound':'− Round',
    'act.addCol':'+ Col', 'act.removeCol':'− Col',
    'sum.jumlahPlot':'Total Plots', 'sum.jumlahBibit':'Total Seedlings',
    'sum.maxRacun':'Max Chemical Used', 'sum.maxBaja':'Max Fertilizer Used',
    'sum.maxBond':'Max Bond Used', 'sum.maxActivator':'Max Activator Used',
    'sum.bags':'Bags Needed',
    'unit.bags':'bags', 'unit.each':'each',
    'pdf.title':'Download Schedule PDF', 'pdf.short.pd':'P&D SPRAYING', 'pdf.short.manuring':'MANURING',
    'pdf.short.weeding':'WEEDING', 'pdf.short.interrow':'INTERROW SPRAY', 'pdf.merumput':'Weeding in polybag',
    'pdf.include':'Include schedules', 'btn.cancel':'Cancel', 'btn.downloadPdf':'⬇ Download PDF',
    'rec.tarikh':'Date', 'rec.jenis':'Work Type', 'rec.racun':'Chemical',
    'rec.plot':'Plot', 'rec.batch':'Batch', 'rec.qty':'Quantity', 'rec.gaia':'Gaia', 'rec.remark':'Remark',
    'rec.audit':'Audit', 'rec.auditOk':'Satisfied', 'rec.auditBad':'Unsatisfied',
    'rec.auditOkTip':'The auditor checked this job and passed it',
    'rec.auditBadTip':'The auditor checked this job and did not pass it',
    'rec.allJenis':'All Work Types', 'rec.allPlot':'All Plots', 'rec.filterDate':'Filter by date…',
    'rec.actions':'Actions',
    'rec.uncheck':'Uncheck', 'rec.edit':'Edit', 'rec.del':'Del', 'rec.checkedChip':'Checked',
    'rec.track':'Track Record', 'rec.trackView':'View track', 'rec.trackNone':'No walk was recorded for this job.',
    'rec.nelos':'Nelos Case', 'rec.repaired':'Done Repair',
    'rec.nelosNa':'A case is raised on Nelos when the auditor marks a job Unsatisfied. This one has not been.',
    'rec.repairedNa':'Closed by the Field Conductor once the repair is done — after a case has been opened.',
    'rec.donePct':'Done %', 'rec.none':'No records found.',
    /* The two parts of the list — approved work, and what was sent back. */
    'rec.partApproved':'Approved',
    'rec.partApprovedSub':'The month’s scheduled jobs, with the submissions a Field Conductor has signed off filled in',
    'rec.partPending':'Pending', 'rec.partAll':'All',
    'rec.partPendingSub':'Every ticked schedule row that nobody has approved yet, and the work a worker recorded that is still waiting for a Field Conductor',
    'rec.waiting':'Waiting for approval',
    'rec.waitingN':'{n} records',
    'rec.waitingTip':'A worker recorded this job and no Field Conductor has approved it yet, so nothing of it has reached the row — no date, no batch, no quantity. Approve it in the Verify Hub and it moves to Approved.',
    /* `looseHead` is GONE with the block it was a heading for. The sentence
       is said on the row itself now — `looseTag` in the cell, `looseSub` on
       its hover — so the fact travels with the work instead of sitting above
       the plots. `looseOnly` is the group sub-line of a plot the schedule
       has nothing for this month. */
    /* THE OFFICE'S OWN WORDS — *"后面小remark not on schedule"*. It read
       "No scheduled round", which says the same thing in words nobody
       used; a tag one word off the one somebody asked for is a tag they
       have to ask about. */
    'rec.looseTag':'Not on schedule',
    'rec.looseOnly':'Nothing on the schedule this month',
    'rec.looseSub':'Work that reached the office and matched no round this month — add the round on the schedule, or approve it and check where it lands',
    'rec.nonePending':'Nothing is waiting — every row here has been approved',
    'rec.noneApproved':'Nothing approved yet — it is all still in Pending',
    'rec.noneChecked':'No checked row matches','rec.noneUnchecked':'No unchecked row matches',
    'rec.prfPhoto':'Photo provided','rec.prfNone':'No photo','rec.prfRemoved':'Photo removed','rec.chkAll':'All','rec.chkChecked':'Checked','rec.chkUnchecked':'Unchecked',
    'rec.partRejected':'Rejected',
    'rec.partRejectedSub':'Records a Field Conductor refused — approve one and it flows back into the approved section',
    'rej.workedBy':'Worked By', 'rej.reportedBy':'Reported By',
    'rej.reason':'Reason Sent Back', 'rej.by':'Sent Back By',
    'rej.whoNote':'The phone, the payroll and the list above all credit the work to Worked By where there is one, and to Reported By where there is not. Correcting a name here corrects it everywhere.',
    'rej.count':'{n} sent back', 'rej.noReason':'No reason was given',
    'rej.none':'Nothing has been sent back for this nursery.',
    'rej.approve':'Approve', 'rej.approveTip':'Accept this record — it moves up into the approved list',
    'rej.editTitle':'Edit Sent-Back Record', 'rej.saveOnly':'Save (still sent back)',
    'rej.editTitleWaiting':'Edit Submitted Record',
    'rej.waitingNote':'Nobody has sent this record back — it is still waiting to be approved. Saving a correction here does NOT approve it.',
    'rej.delTip':'Delete this record from the database, and the scheduled row it is paired to',
    'rej.pickTip':'Tick this record to delete it with the others',
    'rej.nSelected':'{n} selected', 'rej.delSelected':'Delete {n} selected',
    'rej.clearSel':'Clear selection',
    'rej.dateNote':'Changing the date moves which week and month this record is paired against — the schedule row it lands on follows the date.',
    'jenis.pd':'P & D Spraying', 'jenis.interrow':'Interrow Spraying',
    'jenis.weeding':'Weeding', 'jenis.manuring':'Manuring',
    /* Add / Edit Record modal */
    'mod.addRec':'Add Work Record', 'mod.editRec':'Edit Record',
    'mod.tarikh':'Date', 'mod.jenis':'Work Type', 'mod.racun':'Chemical',
    'mod.plot':'Plot', 'mod.batch':'Batch No.', 'mod.qty':'Quantity',
    'mod.gaia':'Gaia Workdone', 'mod.remark':'Remark',
    'mod.ph.racun':'e.g. R1: Daconil 50gm + Bond 15mL',
    'mod.ph.plot':'e.g. B1',
    'mod.ph.batch':'Blank = all batches in the plot', 'mod.noBatchStanding':'No batch standing in this plot',
    'mod.ph.qty':'Leave blank to link from the batch report',
    'mod.ph.remark':'Optional remarks…',
    'mod.gaiaPending':'— Pending', 'mod.gaiaDone':'Done',
    'btn.saveRec':'Save Record',
    /* Quantity linked to the movement report */
    'link.loading':'Linking to the batch report…',
    'link.unreachable':'Could not reach the batch report — key the quantity manually.',
    'link.none':'No batch movement found for plot {x} — key the quantity manually.',
    'link.allBatches':'all batches ({x})', 'link.someBatches':'batch {x}', 'link.noBatch':'no batch left on the plot',
    'link.asAt':'as at {x}', 'link.today':'standing today — no date picked yet',
    'link.willUse':'{x} will be used',
    'link.overridden':'Linked value is {x} — your {y} overrides it',
    /* `link.fieldQtyWho` and `link.fieldQty` WERE HERE, and both are gone
       with the thing they explained. They worded a figure a PHONE had put
       in the cell -- two turns of wording it, each correct and each one
       turn further from the answer, which the office gave in one line:
       *"link的capacity完全不要管手机送进来的"*. No figure arrives that way
       any more, so there is nothing left to word. */
    'link.savedQty':'Linked value is {x} — the saved {y} is being used',
    'link.useLink':'Use the linked amount',
    'link.basis':'Summary Report closing balance',
    'link.negative':'Batch report nets to {x} here — check that plot\'s records.',
    'link.interrow':'Interrow keeps the 2nd culling in — {x} culled seedlings counted, because their rows are still sprayed.',
    /* The other half of the sentence above, which was never said. A figure
       with the culling deducted and a figure with no culling to deduct read
       the same on screen, so the office could not tell a working rule from a
       broken one and said so. */
    'link.cull2Off':'2nd culling taken off: {x} seedlings.',
    /* And the case where it is NOT taken off and the figure is still right:
       a 3rd culling already contains the 2nd culling that happened on the
       way to it, which is the Summary Report's own condition. Said because
       a figure that has had one loss taken off twice looks exactly like one
       that has not, which is how it went unnoticed. */
    'link.cull2Inside':'2nd culling of {x} is inside the 3rd culling of {y}, so it is not taken off again — same as the Summary Report.',
    'bal.q':'Moved out to the -R plot: batch {b}. {x} seedlings are left behind — is that balance capacity for this work?',
    'bal.include':'Include balance',
    'bal.exclude':'Exclude balance (culled balance)',
    'bal.off':'Culled balance left out: {x} seedlings.',
    'replant.joined':'{r} appeared on day {d} of this month and has been given {p}’s rounds from then on (same work, same chemicals). Untick anything it did not do.',
    'replant.save':'Press Save Schedule to send it to the phones.',
    'link.cull2Later':'A 2nd culling of {x} is dated {d}, after this work, so it is NOT in the figure above. Check its Cull Date on the batch report if that looks wrong.',
    /* Piece rate save / lock */
    'rate.saveLock':'Save & Lock', 'rate.unlock':'Unlock to edit',
    'rate.lockedMsg':'Locked — these rates are in use by Monthly Payroll.',
    'rate.openMsg':'Open for editing. Save & Lock when the rates are agreed.',
    'rate.unsaved':'Unsaved changes — press Save & Lock to apply them.',
  },
  bm: {
    'top.month':'Bulan', 'top.nursery':'Tapak Semaian',
    'btn.pdf':'⬇ Muat Turun Jadual PDF', 'btn.save':'💾 Simpan Jadual',
    'btn.addRecord':'+ Tambah Rekod', 'btn.sync':'↺ Segerak dari Jadual',
    'btn.reset':'↺ Set Semula', 'btn.clearAll':'Kosongkan', 'btn.selectAll':'Pilih Semua',
    'sched.ticked':'ditanda', 'sched.none':'belum ditetapkan',
    'tab.pd':'P & D — Racun', 'tab.manuring':'Membaja', 'tab.weeding':'Merumput',
    'tab.interrow':'Racun Selingan', 'tab.loadingSeedlings':'Pemunggahan Anak Benih', 'tab.transplanting':'Pemindahan Bibit', 'tab.cullIncentive':'Pemantauan Culling', 'tab.seedPlanting':'Tanam Benih & Hyplug', 'tab.hyplugSoil':'Mengisi Tanah ke Hyplug', 'tab.mainNursery':'Main Nursery', 'tab.preNursery':'Pre Nursery', 'tab.record':'Rekod Kerja', 'tab.maintList':'Rekod Penyelenggaraan Bulanan', 'tab.chart':'Prestasi Penyelenggaraan Bulanan', 'tab.watchman':'Rekod Jaga Malam Bulanan', 'tab.nightWatch':'Jaga Malam', 'tab.watering':'Rekod Penyiraman Bulanan', 'rec.notSetUp':'Rekod ini belum disediakan. Tiada apa-apa direkodkan di sini.', 'tab.schedule':'Jadual Kerja', 'tab.payroll':'Aktiviti Pekerja', 'tab.setting':'Tetapan',
    'pay.form':'Rekod Pekerja', 'pay.month':'Bulan', 'pay.date':'Tarikh', 'pay.plot':'Plot',
    'pay.plotCap':'Kapasiti plot (bibit)', 'pay.perWorker':'Kapasiti Kerja Setiap Orang (bibit)',
    'pay.totalCap':'Jumlah (Kapasiti)', 'pay.rate':'Kadar Sekeping (RM)', 'pay.totalRM':'Jumlah (RM)',
    'ls.pdf.date':'Tarikh', 'ls.pdf.customer':'Nama Pelanggan', 'ls.pdf.do':'Nombor DO', 'ls.pdf.location':'Lokasi',
    'ls.pdf.qty':'Kuantiti', 'ls.pdf.perWorker':'Kapasiti setiap pekerja', 'ls.pdf.palms':'(Pokok)',
    'pay.customer':'Pelanggan', 'pay.doNumber':'Nombor DO', 'pay.doNursery':'Tapak Semaian', 'pay.qtyLoaded':'Kuantiti Dimuat (bibit)',
    'pay.work':'Kerja', 'pay.qtyTransplant':'Kuantiti (bibit)',
    'pay.batch':'Batch', 'pay.spPlantedDate':'Tarikh tanam', 'pay.qtyPlanted':'Kuantiti ditanam', 'pay.spKeyed':'Diisi pekerja',
    'pay.spShort':'kurang {n}', 'pay.spOver':'lebih {n}',
    'pay.spNone':'Tiada penanaman benih pada {m}.',
    'pay.spNoTable':'Seed Planting belum boleh disimpan: jalankan shared/RUN_ME_seed_planting_workers.sql di Supabase. Baris di bawah dibaca dari laporan batch seperti biasa.',
    'pay.spNoNameJob':'Nama untuk Mengisi Tanah ke Hyplug belum boleh disimpan: jalankan shared/RUN_ME_seed_planting_hyplug_names.sql di Supabase. Nama Penanaman Benih tidak terjejas.',
    'pay.spNoJobCol':'Mengisi Tanah ke Hyplug belum boleh disimpan: jalankan shared/RUN_ME_hyplug_soil.sql di Supabase. Baris di bawah dibaca dari laporan batch seperti biasa, dan Penanaman Benih tidak terjejas.',
    'pay.qtyHoles':'Kuantiti diisi',
    'pay.jobSeed':'Penanaman Benih', 'pay.jobHyplug':'Mengisi Tanah ke Hyplug',
    'pay.spOffRemove':'Buang untuk bulan ini', 'pay.spOffTip':'Kerja ini tidak dibuat bulan ini: buang bahagiannya. Boleh tambah semula bila-bila masa.',
    'pay.spOffAdd':'+ Tambah semula', 'pay.spOffNote':'tidak dibuat pada {m}',
    'pay.spOffHasFigures':'{j} masih ada angka bulan ini. Kosongkan dahulu, kemudian buang bahagian ini.',
    'pay.spWorkers':'Pekerja untuk {m}:', 'pay.spNoNames':'Belum ada nama untuk bulan ini.',
    'pay.spNamePh':'Nama pekerja', 'pay.spConfirm':'Sahkan', 'pay.spRemove':'Buang',
    'pay.spPickWorker':'Pilih pekerja…', 'pay.spEdit':'Edit pekerja', 'pay.spEditDone':'Selesai', 'pay.spPickGroup':'Pilih jawatan…', 'pay.spTickSome':'Tanda sekurang-kurangnya satu nama, kemudian tekan Sahkan.', 'pay.spLastMonth':'Bulan lepas', 'pay.spOtherName':'Lain — taip nama…',
    'pay.spPickBatch':'Pilih batch…', 'pay.spNoLateBatch':'Tiada batch dari dua bulan lepas',
    'pay.spCheck':'Semak',
    'pay.spCheckOff':'Batch {b}: jumlah pekerja {k}, tetapi {q} ditanam.\n\nSemak juga? Ia masuk gaji seperti diisi.',
    'pay.spUncheckQ':'Nyahsemak batch {b}?\n\nIa keluar dari gaji Seed Planting sehingga disemak semula.',
    'pay.spLocked':'Batch {b} sudah disemak, jadi ia dalam gaji seperti sekarang. Nyahsemak dahulu untuk menukar angka.', 'pay.spDup':'{w} sudah ada dalam senarai bulan ini.',
    'pay.spInUse':'{w} ada angka pada {n} baris. Kosongkan angka itu dahulu, kemudian buang nama.',
    'pay.spRemoveQ':'Buang {w} daripada senarai {m}?',
    'pay.spBatches':'Batch ditambah sendiri:',
    'pay.spBatchPh':'No. batch', 'pay.spPlantedOn':'ditanam {d}',
    'pay.spNoSuchBatch':'Batch {b} tiada Seed Planting dalam mana-mana laporan batch.',
    'pay.spBatchHere':'Batch {b} sudah ada dalam {m}.',
    'pay.spMoveQ':'Pindah batch {b} dari {from} ke {m}?\n\nIa keluar dari {from} dan dikira di sini. Angka yang sudah diisi ikut sekali.',
    'pay.spUnmoveQ':'Keluarkan batch {b} dari {m}?\n\nIa kembali ke {back}, bulan ia ditanam. Angka yang sudah diisi ikut sekali.',
    'pay.spNoMoveTable':'Batch belum boleh ditambah sendiri: jalankan shared/RUN_ME_seed_planting_workers.sql di Supabase.',
    'pay.noTransplant':'Tiada kerja pemindahan direkodkan untuk nurseri ini bulan ini.',
    'pay.checked':'Disemak',
    'pay.tpHeldLabel':'Ditahan',
    'pay.tpHeld':'{n} baris belum Disemak, jadi kapasiti ini TIDAK dihantar ke tuntutan gaji pemindahan bibit. Tekan ✓ Check pada baris itu selepas anda setuju. (Bulan yang sudah disahkan pada tuntutan tetap dibayar seperti sebelumnya.)',
    'pay.tpNoGate':'⚠ Lajur Disemak belum ada pada pangkalan data ini, jadi semua baris yang direkod masih masuk ke tuntutan gaji. Jalankan shared/RUN_ME_transplant_checked.sql di Supabase SQL Editor.',
    'pay.tpNotDoneTag':'TIDAK DIBUAT',
    'pay.tpKeyedOn':'Tarikh batch report. Diisi pada {d}.',
    'pay.tpNotDoneCell':'Tiada sesiapa buat',
    'pay.tpNotDoneWhy':'Field Conductor merekodkan kerja ini sebagai tidak dibuat — tiada sesiapa melakukannya, jadi tiada apa untuk disemak dan tiada apa untuk dibayar. Jika ia ada dibuat, beliau membuka kerja itu semula di FC Portal dan menanda pekerjanya.',
    'pay.tpNotDoneLabel':'Tidak dibuat',
    'pay.tpNotDoneFoot':'{n} kerja direkod sebagai TIDAK DIBUAT — semburan rata tidak selalu diperlukan, jadi ada plot yang memang tidak pernah perlu. Ia tiada dalam mana-mana jumlah di sini dan tiada dalam tuntutan gaji. Itu jawapan conductor, bukan pekerja yang tertinggal.',
    'pay.noDOs':'Belum ada Delivery Order dikeluarkan untuk nurseri ini bulan ini.',
    'pay.loadingHint':'Tanda datang daripada telefon pemandu semasa DO ditandatangan, atau dari sini jika belum ditanda lagi. Setelah disimpan, baris dikunci — hanya admin boleh menukarnya selepas itu.',
    'pay.loading':'Memuatkan…',
    'pay.noWorkers':'Belum ada pekerja am untuk nurseri ini dalam daftar Worker System. Tambah di halaman Manage Portal 555 FC dan nama akan muncul di sini.',
    'pay.linkedNote':'Nama pekerja diambil daripada Worker System di halaman Manage Portal 555 FC dan mengikut sebarang pindaan di sana.',
    'pay.notLinkedNote':'Nama ini adalah senarai lama modul ini \u2014 {nursery} TIDAK mengambil daripada Worker System. Pastikan pekerjanya difailkan di bawah nurseri itu dan dikira sebagai pekerja am di halaman Manage Portal 555 FC.',
    'pay.notLinkedWhy':'Daftar tidak dapat dibaca: {why}',
    'pay.offRegister':'⚠ Ditanda bulan ini tetapi tiada lajur di sini sekarang, jadi kapasiti mereka tidak dikira:',
    'pay.tpNotOnRegister':'⚠ Nama ini ada pada rekod transplanting tetapi tiada dalam daftar payroll, jadi tuntutan tidak dapat memfailkannya di bawah pekerja. Tambah di Worker Namelist, atau betulkan nama pada rekod:',
    'pay.fieldNoColumn':'⚠ Lapangan mengkreditkan kerja kepada nama ini tetapi tiada lajur di sini, jadi bahagian mereka tidak dikira dan Sistem Payroll Nurseri tidak akan membayarnya:',
    'pay.whyNotOnRegister':'tiada pekerja dengan nama ini dalam daftar \u2014 semak ejaan di sana',
    'pay.whyJobOff':'Work Maintenance DIMATIKAN untuk mereka pada Worker Namelist \u2014 buka rekod mereka, Jobs, tandakan Work Maintenance',
    'pay.whyOtherNursery':'difailkan di bawah {nursery} dalam daftar, bukan nurseri ini',
    'pay.whyInactive':'ditanda Tidak Aktif dalam daftar',
    'pay.whyLeftOn':'ditanda Tidak Aktif dalam daftar, hari terakhir {date}',
    'pay.whyRole':'ialah {role} dalam daftar, jadi tiada lajur pada helaian ini',
    'pay.whyNotGeneral':'tidak dikira sebagai pekerja am nurseri ini dalam daftar',
    'pay.whyUnknown':'ada dalam daftar sebagai pekerja am nurseri ini \u2014 muat semula halaman',
    'pay.whyNotInCrew':'tiada dalam senarai pekerja kerja ini \u2014 Tetapan, Senarai Pekerja Setiap Kerja',
    'pay.saveFailed':'⚠ Tanda ini tidak disimpan, jadi Sistem Payroll Nurseri tidak dapat melihatnya dan tidak akan membayarnya. Cuba tanda semula:',
    'pay.unpaired':'⚠ Disahkan di ladang tetapi tiada baris sepadan pada jadual bulan ini, jadi ia tidak ditanda dan tidak dibayar. Tambah baris itu pada jadual bulan ini, kemudian Sync dari Jadual:',
    'pay.roundN':'Pusingan {n}',
    /* Borang tuntutan gaji (PDF) */
    'pay.no':'Bil.', 'pay.worker':'Nama Pekerja', 'pay.workersRange':'Pekerja', 'pay.ofTotal':'daripada',
    'pay.capBy':'KAPASITI KERJA DISIAPKAN (BIBIT)', 'pay.totalEarn':'Jumlah Pendapatan (RM)',
    'pay.capShort':'Kapasiti', 'pay.rmShort':'Diperoleh', 'pay.totalCapCol':'Jumlah Kapasiti',
    'pay.grandTotal':'JUMLAH BESAR',
    'pay.autoNote':'Rekod pekerja ini dijana secara automatik oleh sistem MJM Nursery AI.',
    'btn.claimPdf':'⬇ Rekod Pekerja (PDF)',
    'pay.noRows':'Tiada rekod untuk nurseri dan bulan ini — tandakan jadual, kemudian Sync from Schedule.',
    'pay.tickHint':'Tandakan setiap pekerja yang membuat kerja. Kapasiti setiap pekerja = kapasiti plot ÷ bilangan tanda pada baris itu. Gaji dikira daripada rekod ini di Sistem Penggajian Nurseri.',
    
    'badge.pd':'JADUAL PENYEMBURAN RACUN KULAT DAN SERANGGA', 'badge.manuring':'JADUAL MEMBAJA',
    'badge.weeding':'JADUAL MERUMPUT', 'badge.interrow':'JADUAL MERACUN RUMPUT SECARA SELINGAN',
    'badge.calc':'💊 KALKULATOR DOS',
    'period.head':'Bila pusingan ini berjalan?', 'period.from':'Hari pertama', 'period.to':'Hari terakhir',
    'period.apply':'Tetapkan tarikh', 'period.reset':'Guna minggu asal', 'period.tip':'Klik untuk tetapkan tarikh pusingan ini',
    'col.plot':'PLOT', 'hdr.week':'MINGGU', 'hdr.round':'Pusingan',
    'hdr.pSerangga':'P — SERANGGA', 'hdr.dKulat':'D — KULAT',
    'hdr.manuringRounds':'PUSINGAN MEMBAJA', 'hdr.interrowRounds':'PUSINGAN RACUN SELINGAN',
    'hdr.weeding':'MERUMPUT', 'hdr.activator':'ACTIVATOR',
    'act.selectAll':'Pilih Semua →', 'act.addRound':'+ Pusingan', 'act.removeRound':'− Pusingan',
    'act.addCol':'+ Lajur', 'act.removeCol':'− Lajur',
    'sum.jumlahPlot':'Jumlah Plot', 'sum.jumlahBibit':'Jumlah Bibit',
    'sum.maxRacun':'Maksimal Racun Guna', 'sum.maxBaja':'Maksimal Baja Guna',
    'sum.maxBond':'Maksimal Bond Guna', 'sum.maxActivator':'Maksimal Activator Guna',
    'sum.bags':'Bag Diperlukan',
    'unit.bags':'beg', 'unit.each':'setiap',
    'pdf.title':'Muat Turun Jadual PDF', 'pdf.short.pd':'RACUN P&D', 'pdf.short.manuring':'MEMBAJA',
    'pdf.short.weeding':'MERUMPUT', 'pdf.short.interrow':'RACUN SELINGAN', 'pdf.merumput':'Merumput dalam polibeg',
    'pdf.include':'Sertakan jadual', 'btn.cancel':'Batal', 'btn.downloadPdf':'⬇ Muat Turun PDF',
    'rec.tarikh':'Tarikh', 'rec.jenis':'Jenis Kerja', 'rec.racun':'Racun / Bahan',
    'rec.plot':'Plot', 'rec.batch':'Batch', 'rec.qty':'Kuantiti', 'rec.gaia':'Gaia', 'rec.remark':'Catatan',
    'rec.audit':'Audit', 'rec.auditOk':'Memuaskan', 'rec.auditBad':'Tidak Memuaskan',
    'rec.auditOkTip':'Juruaudit telah memeriksa kerja ini dan meluluskannya',
    'rec.auditBadTip':'Juruaudit telah memeriksa kerja ini dan tidak meluluskannya',
    'rec.allJenis':'Semua Jenis Kerja', 'rec.allPlot':'Semua Plot', 'rec.filterDate':'Tapis ikut tarikh…',
    'rec.actions':'Tindakan',
    'rec.uncheck':'Uncheck', 'rec.edit':'Edit', 'rec.del':'Del', 'rec.checkedChip':'Checked',
    'rec.track':'Rekod Laluan', 'rec.trackView':'Lihat laluan', 'rec.trackNone':'Tiada laluan direkodkan untuk kerja ini.',
    'rec.nelos':'Kes Nelos', 'rec.repaired':'Pembaikan Selesai',
    'rec.nelosNa':'Kes dibuka di Nelos apabila juruaudit menanda kerja Tidak Memuaskan. Kerja ini belum ditanda.',
    'rec.repairedNa':'Ditutup oleh Field Conductor selepas pembaikan siap \u2014 selepas kes dibuka.',
    'rec.donePct':'% Selesai', 'rec.none':'Tiada rekod dijumpai.',
    /* Dua bahagian senarai — kerja yang diluluskan, dan yang dihantar balik. */
    'rec.partApproved':'Diluluskan',
    'rec.partApprovedSub':'Kerja berjadual bulan ini, bersama rekod yang telah disahkan oleh Field Conductor',
    'rec.partPending':'Belum Lulus', 'rec.partAll':'Semua',
    'rec.partPendingSub':'Semua baris jadual yang ditanda dan belum diluluskan, serta kerja yang direkod pekerja yang masih menunggu Field Conductor',
    'rec.waiting':'Menunggu kelulusan',
    'rec.waitingN':'{n} rekod',
    'rec.waitingTip':'Seorang pekerja merekod kerja ini dan belum ada Field Conductor meluluskannya, jadi tiada apa-apa sampai ke baris ini — tiada tarikh, batch atau kuantiti. Luluskan di Verify Hub dan ia berpindah ke Diluluskan.',
    'rec.looseTag':'Tiada dalam jadual',
    'rec.looseOnly':'Tiada dalam jadual bulan ini',
    'rec.looseSub':'Kerja yang sampai ke pejabat tetapi tidak sepadan dengan mana-mana pusingan bulan ini',
    'rec.nonePending':'Tiada yang menunggu — semua baris di sini sudah diluluskan',
    'rec.noneApproved':'Belum ada yang diluluskan — semuanya masih di Belum Lulus',
    'rec.noneChecked':'Tiada baris disemak','rec.noneUnchecked':'Tiada baris belum disemak',
    'rec.prfPhoto':'Ada gambar','rec.prfNone':'Tiada gambar','rec.prfRemoved':'Gambar dibuang','rec.chkAll':'Semua','rec.chkChecked':'Disemak','rec.chkUnchecked':'Belum disemak',
    'rec.partRejected':'Ditolak',
    'rec.partRejectedSub':'Rekod yang ditolak Field Conductor — luluskan dan ia kembali ke bahagian diluluskan',
    'rej.workedBy':'Dibuat Oleh', 'rej.reportedBy':'Dilapor Oleh',
    'rej.reason':'Sebab Dihantar Balik', 'rej.by':'Dihantar Balik Oleh',
    'rej.whoNote':'Telefon, payroll dan senarai di atas mengkredit kerja kepada Dibuat Oleh jika ada, dan kepada Dilapor Oleh jika tiada. Membetulkan nama di sini membetulkannya di semua tempat.',
    'rej.count':'{n} dihantar balik', 'rej.noReason':'Tiada sebab diberi',
    'rej.none':'Tiada rekod dihantar balik untuk nurseri ini.',
    'rej.approve':'Luluskan', 'rej.approveTip':'Terima rekod ini — ia naik ke senarai yang diluluskan',
    'rej.editTitle':'Sunting Rekod Dihantar Balik', 'rej.saveOnly':'Simpan (masih dihantar balik)',
    'rej.editTitleWaiting':'Sunting Rekod Yang Dihantar',
    'rej.waitingNote':'Tiada sesiapa menghantar balik rekod ini — ia masih menunggu kelulusan. Menyimpan pembetulan di sini TIDAK meluluskannya.',
    'rej.delTip':'Hapus rekod ini dari pangkalan data, berserta baris jadual yang dipadankan dengannya',
    'rej.pickTip':'Tandakan rekod ini untuk dihapus bersama yang lain',
    'rej.nSelected':'{n} dipilih', 'rej.delSelected':'Hapus {n} yang dipilih',
    'rej.clearSel':'Kosongkan pilihan',
    'rej.dateNote':'Menukar tarikh menukar minggu dan bulan rekod ini dipadankan — baris jadual yang dipadankan mengikut tarikh.',
    'jenis.pd':'Penyemburan racun kulat dan serangga', 'jenis.interrow':'Meracun rumput secara selingan',
    'jenis.weeding':'Merumput', 'jenis.manuring':'Membaja',
    /* Borang Tambah / Sunting Rekod */
    'mod.addRec':'Tambah Rekod Kerja', 'mod.editRec':'Sunting Rekod',
    'mod.tarikh':'Tarikh', 'mod.jenis':'Jenis Kerja', 'mod.racun':'Racun / Bahan Kimia',
    'mod.plot':'Plot', 'mod.batch':'No. Batch', 'mod.qty':'Kuantiti',
    'mod.gaia':'Kerja Siap Gaia', 'mod.remark':'Catatan',
    'mod.ph.racun':'cth. R1: Daconil 50gm + Bond 15mL',
    'mod.ph.plot':'cth. B1',
    'mod.ph.batch':'Kosong = semua batch dalam plot', 'mod.noBatchStanding':'Tiada batch dalam plot ini',
    'mod.ph.qty':'Biar kosong untuk ambil dari laporan batch',
    'mod.ph.remark':'Catatan tambahan…',
    'mod.gaiaPending':'— Belum Siap', 'mod.gaiaDone':'Siap',
    'btn.saveRec':'Simpan Rekod',
    /* Kuantiti diambil dari laporan pergerakan */
    'link.loading':'Menyambung ke laporan batch…',
    'link.unreachable':'Laporan batch tidak dapat dicapai — sila isi kuantiti sendiri.',
    'link.none':'Tiada pergerakan batch dijumpai untuk plot {x} — sila isi kuantiti sendiri.',
    'link.allBatches':'semua batch ({x})', 'link.someBatches':'batch {x}', 'link.noBatch':'tiada batch tinggal di plot',
    'link.asAt':'pada {x}', 'link.today':'baki semasa — tarikh belum dipilih',
    'link.willUse':'{x} akan digunakan',
    'link.overridden':'Nilai dari laporan ialah {x} — {y} yang anda isi mengatasinya',
    'link.savedQty':'Nilai dari laporan ialah {x} — {y} yang tersimpan digunakan',
    'link.useLink':'Guna nilai pautan',
    'link.basis':'baki akhir Summary Report',
    'link.negative':'Laporan batch menunjukkan {x} di sini — sila semak rekod plot itu.',
    'link.interrow':'Selingan mengekalkan pembuangan ke-2 — {x} anak benih dikira, kerana barisnya masih disembur.',
    'link.cull2Off':'Pembuangan ke-2 ditolak: {x} anak benih.',
    'link.cull2Inside':'Pembuangan ke-2 sebanyak {x} sudah termasuk dalam pembuangan ke-3 sebanyak {y}, jadi ia tidak ditolak dua kali — sama seperti Summary Report.',
    'bal.q':'Dipindah ke plot -R: batch {b}. Baki {x} anak benih tertinggal — adakah baki itu kapasiti untuk kerja ini?',
    'bal.include':'Masukkan baki',
    'bal.exclude':'Kecualikan baki (baki culling)',
    'bal.off':'Baki culling dikecualikan: {x} anak benih.',
    'replant.joined':'{r} muncul pada hari {d} bulan ini dan diberi pusingan {p} mulai hari itu (kerja dan racun yang sama). Buang tanda pada kerja yang tidak dibuat.',
    'replant.save':'Tekan Save Schedule untuk menghantarnya ke telefon.',
    'link.cull2Later':'Pembuangan ke-2 sebanyak {x} bertarikh {d}, selepas kerja ini, jadi ia TIDAK termasuk dalam angka di atas. Semak Cull Date pada laporan batch jika itu nampak salah.',
    /* Simpan / kunci kadar upah */
    'rate.saveLock':'Simpan & Kunci', 'rate.unlock':'Buka untuk sunting',
    'rate.lockedMsg':'Terkunci — kadar ini sedang digunakan oleh Gaji Bulanan.',
    'rate.openMsg':'Boleh disunting. Tekan Simpan & Kunci apabila kadar dipersetujui.',
    'rate.unsaved':'Perubahan belum disimpan — tekan Simpan & Kunci.',
  },
};
let currentLang = localStorage.getItem('mjm_lang') || 'en';
/* `vars` fills {name} placeholders, so a sentence with a number in it stays
   ONE string per language and keeps its word order. Building it by
   concatenation instead puts the English order into the Malay — and the two
   do not agree about where a count goes. Optional: every existing caller
   passes nothing and gets exactly what it always did. */
function t(key, vars){
  const s = (I18N[currentLang] && I18N[currentLang][key]) || I18N.en[key] || key;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] == null ? m : String(vars[k])));
}
/* Canonical BM jenis value → its translation key (for display only; stored value stays BM) */
function jenisKey(j){
  const s=(j||'').toLowerCase();
  if(s.includes('penyemburan'))   return 'jenis.pd';
  if(s.includes('rumput secara')) return 'jenis.interrow';
  if(s.includes('merumput'))      return 'jenis.weeding';
  if(s.includes('membaja'))       return 'jenis.manuring';
  return null;
}
function jenisLabel(j){ const k=jenisKey(j); return k ? t(k) : j; }
function setLang(l){
  currentLang = (l==='bm') ? 'bm' : 'en';
  localStorage.setItem('mjm_lang', currentLang);
  applyLang();
}
function toggleLang(){ setLang(currentLang==='en' ? 'bm' : 'en'); }
/* Update all static [data-i18n] text, the lang toggle state, then re-render dynamic views */
function applyLang(){
  document.documentElement.lang = currentLang;
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => {
    el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph')));
  });
  document.querySelectorAll('.lang-seg').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-l')===currentLang);
  });
  // The record modal's title is set in code, so it needs re-titling too when
  // the language changes while it is open.
  const recTitle = document.getElementById('rec-modal-title');
  if (recTitle) recTitle.textContent = t(editRecId ? 'mod.editRec' : 'mod.addRec');
  /* The side bar's job list is alphabetical by LABEL, so the language
     toggle changes the order: P & D sorts before Transplanting in English
     and Pemindahan before Racun in Malay. */
  try { orderJobSubnav(); } catch (_) {}
  // Dynamic tables/records carry their own strings through t()
  if (typeof renderAll === 'function') renderAll();
}

/* Flips every tick in a carried-forward state to false, without touching
   the SHAPE those ticks sit in — how many weeks, how many rounds, how many
   columns a round has, all of which come from the config (pdConfig,
   manuringConfig, interrowConfig) and must stay exactly as carried, or a
   tick typed against round 3 of a 3-round week has nowhere to land. Only
   the leaves move; the plot keys, the week keys, the round arrays are
   left as they were. */
function clearTicks(s) {
  if (s.pd) {
    Object.values(s.pd).forEach(week => {
      Object.keys(week || {}).forEach(p => { week[p] = { P: false, D: false }; });
    });
  }
  if (s.manuring) {
    Object.keys(s.manuring).forEach(p => {
      s.manuring[p] = (s.manuring[p] || []).map(round => (round || []).map(() => false));
    });
  }
  if (s.weeding) {
    Object.keys(s.weeding).forEach(p => {
      const rounds = s.weeding[p] || {};
      const blank = {};
      Object.keys(rounds).forEach(r => { blank[r] = false; });
      s.weeding[p] = blank;
    });
  }
  if (s.interrow) {
    Object.keys(s.interrow).forEach(p => {
      s.interrow[p] = (s.interrow[p] || []).map(round => (round || []).map(() => false));
    });
  }
}

function getState(nursery, month) {
  if (!appState[nursery]) appState[nursery] = {};
  if (!appState[nursery][month]) {
    // Hydrate from the persistence layer if a saved state exists (Supabase seam;
    // returns null for now → falls through to defaults/seed below)
    const persisted = loadPersistedState(nursery, month);
    if (persisted) {
      migrateManuringShape(persisted, NURSERY_PLOTS[nursery]);
      migrateInterrowShape(persisted, NURSERY_PLOTS[nursery]);
      alignRoundsToWeeks(persisted, NURSERY_PLOTS[nursery]);
      appState[nursery][month] = persisted;
      return appState[nursery][month];
    }
    // Nothing saved for this month — start from the last month that was set,
    // so a new month opens with its weeks already dated and its chemicals
    // already chosen rather than empty. It stays a copy: nothing is written
    // until someone ticks or saves, and the month it came from is untouched.
    //
    // The TICKS do not come with it. A new month carrying last month's plan
    // is a head start; a new month carrying last month's TICKS is a lie —
    // every plot would open already marked done for work nobody has been
    // near yet, which is what "This Month at a Glance" was showing for a
    // month that had just been opened for the first time. clearTicks()
    // resets every tick to false while leaving the shape (how many weeks,
    // how many rounds, how many columns) exactly as the config dictates, so
    // nothing downstream has to know this happened.
    const from = carryForwardFrom(nursery, month);
    if (from) {
      const inherited = loadPersistedState(nursery, from);   // already a deep copy
      if (inherited) {
        migrateManuringShape(inherited, NURSERY_PLOTS[nursery]);
        migrateInterrowShape(inherited, NURSERY_PLOTS[nursery]);
        alignRoundsToWeeks(inherited, NURSERY_PLOTS[nursery]);
        clearTicks(inherited);
        // Snapshot what was carried in, so nothing shows as "modified" until
        // this month is actually changed. Taken AFTER clearing, so it is a
        // snapshot of the blank ticks this month actually opens on.
        inherited._savedPd = JSON.parse(JSON.stringify(inherited.pd || {}));
        inherited._carriedFrom = from;
        appState[nursery][month] = inherited;
        return appState[nursery][month];
      }
    }
    const plots = NURSERY_PLOTS[nursery];
    const s = {
      pdConfig:       defaultPDConfig(),
      manuringConfig: defaultManuringConfig(),
      interrowConfig: defaultInterrowConfig(),
      pd:             {},
      manuring:       {},
      weeding:        {},   // weeding[plot] = { R1: bool, R2: bool }
      interrow:       {},   // interrow[plot] = [round1: [col1, ...], round2: [...]]
    };
    // init empty grids
    ['W1','W2','W3','W4'].forEach(w => {
      s.pd[w] = {};
      plots.forEach(p => { s.pd[w][p] = { P:false, D:false }; });
    });
    plots.forEach(p => {
      s.manuring[p]  = [[false, false, false]]; // [round1: [col1, col2, col3]]
      s.weeding[p]   = { R1:false, R2:false };
      s.interrow[p]  = [[false], [false]];  // [round1: [col1], round2: [col1]]
    });
    // Seed BNN Apr 2026
    if (nursery === 'BNN' && month === 'Apr 2026') {
      const pdSeed = {
        W1:{ P:['B2','B6','B7','B9'],    D:['B1','B3','B4','B8','B11','B12','B13','B14'] },
        W2:{ P:[],                        D:['B11','B13','B14'] },
        W3:{ P:[],                        D:['B1','B3','B4','B8','B11','B13','B14'] },
        W4:{ P:[],                        D:['B11','B13','B14'] }
      };
      Object.entries(pdSeed).forEach(([w,v]) => {
        plots.forEach(p => { s.pd[w][p] = { P:v.P.includes(p), D:v.D.includes(p) }; });
      });
      const mSeed = { 0:['B11','B13','B14'], 1:['B1','B3','B6','B11'], 2:['B2','B4','B7','B8','B9'] };
      plots.forEach(p => { s.manuring[p] = [[mSeed[0].includes(p), mSeed[1].includes(p), mSeed[2].includes(p)]]; });
    }
    appState[nursery][month] = s;
  }
  return appState[nursery][month];
}

/* ════════════════════════════
   WORK RECORDS
════════════════════════════ */
let records = [
  { id:1,  tarikh:'09-03-2026', jenis:'Penyemburan racun kulat dan serangga', racun:'R1: Daconil 50gm + Bond 15mL',     plot:'B1', batch:'234,237,241', carlos:1, gaia:0, remark:'' },
  { id:2,  tarikh:'-',          jenis:'Penyemburan racun kulat dan serangga', racun:'R1: Destroy 30mL + Bond 15mL',     plot:'B1', batch:'234,237,241', carlos:0, gaia:0, remark:'' },
  { id:3,  tarikh:'-',          jenis:'Penyemburan racun kulat dan serangga', racun:'R2: Antracol 50gm + Bond 15mL',    plot:'B1', batch:'234,237,241', carlos:0, gaia:0, remark:'' },
  { id:4,  tarikh:'-',          jenis:'Penyemburan racun kulat dan serangga', racun:'R2: Cyper 60mL + Bond 15mL',       plot:'B1', batch:'234,237,241', carlos:0, gaia:0, remark:'' },
  { id:5,  tarikh:'29-03-2026', jenis:'Meracun rumput secara selingan',       racun:'R1: Monex 200mL + Activator 15mL', plot:'B1', batch:'234,237,241', carlos:1, gaia:0, remark:'' },
  { id:6,  tarikh:'-',          jenis:'Meracun rumput secara selingan',       racun:'R2: Basta 200mL + Activator 15mL', plot:'B1', batch:'234,237,241', carlos:0, gaia:0, remark:'' },
  { id:7,  tarikh:'13-03-2026', jenis:'Merumput',                             racun:'R1: Merumput dalam polibeg',        plot:'B1', batch:'234,237,241', carlos:1, gaia:0, remark:'' },
  { id:8,  tarikh:'-',          jenis:'Merumput',                             racun:'R2: Merumput dalam polibeg',        plot:'B1', batch:'234,237,241', carlos:0, gaia:0, remark:'' },
  { id:9,  tarikh:'07-03-2026', jenis:'Membaja',                              racun:'Organic Matter 180gm',              plot:'B1', batch:'234,237,241', carlos:1, gaia:0, remark:'' },
  { id:10, tarikh:'-',          jenis:'Membaja',                              racun:'Compound 55 — 20gm',                plot:'B1', batch:'234,237,241', carlos:0, gaia:0, remark:'' },
];

/* ════════════════════════════
   NAVIGATION
════════════════════════════ */
/* The topbar now uses a native month+year picker (value "2026-04").
   All internal keys/labels keep the original "Apr 2026" format. */
const MONTH_ABBR = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function monthInputToLabel(v) {
  const m = /^(\d{4})-(\d{2})$/.exec(v || '');
  return m ? `${MONTH_ABBR[parseInt(m[2], 10) - 1]} ${m[1]}` : (v || '');
}
function monthLabelToInput(lbl) {
  const m = /^([A-Za-z]{3})\s+(\d{4})$/.exec((lbl || '').trim());
  if (!m) return '';
  const idx = MONTH_ABBR.findIndex(x => x.toLowerCase() === m[1].toLowerCase());
  return idx >= 0 ? `${m[2]}-${String(idx + 1).padStart(2, '0')}` : '';
}
const getMonth   = () => monthInputToLabel(document.getElementById('global-month').value);

/* ── COLUMN HEADERS AS DATES ──
   The month is worked in blocks of seven days, and the field reads them as
   dates rather than as an ordinal they have to count back from: 1st - 7th,
   8th - 14th, 15th - 21st, 22nd - 28th. A block added by hand beyond the
   fourth runs to the end of the month, so February never reads "29th - 35th".
   Takes the month label ("Apr 2026") the table is being drawn for; the PDF
   draws a different month from the screen, so it passes its own. */
function daysInMonthLabel(lbl) {
  const m = /^([A-Za-z]{3})\s+(\d{4})$/.exec((lbl || '').trim());
  if (!m) return 31;                       // unknown month — assume the longest
  const idx = MONTH_ABBR.findIndex(x => x.toLowerCase() === m[1].toLowerCase());
  if (idx < 0) return 31;
  return new Date(parseInt(m[2], 10), idx + 1, 0).getDate();  // day 0 of next
}
/* "Aug 2026" as the header says it: "Aug 26". Anything that is not the
   two-part label is handed back untouched rather than sliced blindly. */
function shortMonth(m) {
  const parts = String(m || '').trim().split(/\s+/);
  return (parts.length === 2 && /^\d{4}$/.test(parts[1]))
    ? parts[0] + ' ' + parts[1].slice(2) : String(m || '');
}

function ordinalDay(d) {
  const v = d % 100, sfx = ['th', 'st', 'nd', 'rd'];
  return d + (sfx[(v - 20) % 10] || sfx[v] || sfx[0]);
}
function periodLabel(n, monthLabel) {
  const lbl = monthLabel !== undefined
    ? monthLabel
    : (document.getElementById('global-month') ? getMonth() : '');
  const days = daysInMonthLabel(lbl);
  const from = (n - 1) * 7 + 1;
  // A block with no days left in the month — a 5th round in a 28-day
  // February. There is no date to name, so it keeps its number rather than
  // inventing a 29th of February.
  if (from > days) return `${t('hdr.round')} ${n}`;
  const to = Math.min(from + 6, days);
  return from === to ? ordinalDay(from) : `${ordinalDay(from)} - ${ordinalDay(to)}`;
}

/* ══════════════════════════════════════════════════════════════
   WHEN A ROUND ACTUALLY RUNS

   A column used to be named by where it sat: the first was the 1st–7th,
   the second the 8th–14th, and so on, seven days each whatever the work
   really was. That is a sensible default and a poor rule — a manuring
   round is not a calendar week, and the second round of the month is not
   always the second week of it.

   So a round may be given its own dates, and the header says them. What
   is stored is the two DAY NUMBERS, not two full dates: the month is
   already chosen in the top bar, and a range that carried its own month
   would fight the picker and break carry-forward into the next month.

   Sparse on purpose — s.periods holds only the rounds somebody has
   actually dated. A round with nothing stored falls back to the seven-day
   block exactly as before, so every month saved before this reads the
   same as it always did.
══════════════════════════════════════════════════════════════ */
const PERIOD_KINDS = ['pd', 'manuring', 'weeding', 'interrow'];

function periodsOf(s, kind) {
  if (!s.periods) s.periods = {};
  if (!s.periods[kind]) s.periods[kind] = {};
  return s.periods[kind];
}

/* i is 0-based. Returns null when the default block falls off the end of
   the month, which is what makes a 5th round in February keep its number. */
function periodRange(kind, i, n, m) {
  const days = daysInMonthLabel(m);
  const r = (appState[n]?.[m]?.periods?.[kind] || {})[i];
  if (r && +r.from >= 1 && +r.to >= +r.from && +r.from <= days) {
    return { from: +r.from, to: Math.min(+r.to, days), custom: true };
  }
  const from = i * 7 + 1;
  if (from > days) return null;
  return { from, to: Math.min(from + 6, days), custom: false };
}

function periodText(kind, i, n, m) {
  const r = periodRange(kind, i, n, m);
  if (!r) return `${t('hdr.round')} ${i + 1}`;
  return r.from === r.to ? ordinalDay(r.from) : `${ordinalDay(r.from)} - ${ordinalDay(r.to)}`;
}

/* The header as a button. A dated round is marked, so it is obvious at a
   glance which columns were set by hand and which are still the default. */
function periodBtn(kind, i, n, m) {
  const r = periodRange(kind, i, n, m);
  return `<button type="button" class="period-btn${r && r.custom ? ' period-set' : ''}" ` +
    `onclick="openPeriodPicker('${kind}',${i},event)" ` +
    `title="${esc(t('period.tip'))}">${periodText(kind, i, n, m)}</button>`;
}

/* ── Picking the dates ──────────────────────────────────────────────
   Two date boxes, limited to the month on screen, over the header that
   opened them. Real date inputs rather than two "day number" boxes: the
   question is "which days", and a calendar is how that question is
   normally answered. Only the day numbers are kept. */
let _periodPick = null;   // { kind, i }

function monthISO(m) {
  const mm = /^([A-Za-z]{3})\s+(\d{4})$/.exec((m || '').trim());
  if (!mm) return null;
  const idx = MONTH_ABBR.findIndex(x => x.toLowerCase() === mm[1].toLowerCase());
  if (idx < 0) return null;
  return `${mm[2]}-${String(idx + 1).padStart(2, '0')}`;
}

function openPeriodPicker(kind, i, ev) {
  if (ev) ev.stopPropagation();
  if (!canEditSchedule) return;
  closePeriodPicker();
  const n = getNursery(), m = getMonth();
  const iso = monthISO(m);
  if (!iso) return;                       // no month to hang dates off
  const days = daysInMonthLabel(m);
  const r = periodRange(kind, i, n, m) || { from: 1, to: Math.min(7, days) };
  _periodPick = { kind, i };

  const box = document.createElement('div');
  box.className = 'period-pop';
  box.id = 'period-pop';
  box.innerHTML =
    `<div class="period-pop-h">${esc(t('period.head'))}</div>` +
    `<label>${esc(t('period.from'))}<input type="date" id="period-from" ` +
      `min="${iso}-01" max="${iso}-${String(days).padStart(2,'0')}" ` +
      `value="${iso}-${String(r.from).padStart(2,'0')}"></label>` +
    `<label>${esc(t('period.to'))}<input type="date" id="period-to" ` +
      `min="${iso}-01" max="${iso}-${String(days).padStart(2,'0')}" ` +
      `value="${iso}-${String(r.to).padStart(2,'0')}"></label>` +
    `<div class="period-pop-f">` +
      `<button type="button" class="btn" onclick="clearPeriod()">${esc(t('period.reset'))}</button>` +
      `<button type="button" class="btn" onclick="closePeriodPicker()">${esc(t('btn.cancel'))}</button>` +
      `<button type="button" class="btn btn-primary" onclick="applyPeriod()">${esc(t('period.apply'))}</button>` +
    `</div>`;
  document.body.appendChild(box);

  // Over the button that opened it, nudged back inside the window.
  const btn = ev && ev.currentTarget && ev.currentTarget.getBoundingClientRect();
  const w = box.offsetWidth || 250;
  const left = btn ? Math.min(Math.max(8, btn.left), window.innerWidth - w - 8)
                   : (window.innerWidth - w) / 2;
  box.style.left = left + 'px';
  box.style.top  = ((btn ? btn.bottom : 120) + window.scrollY + 6) + 'px';

  setTimeout(() => document.addEventListener('mousedown', _periodOutside), 0);
  document.addEventListener('keydown', _periodEsc);
}

function _periodOutside(e) {
  const box = document.getElementById('period-pop');
  if (box && !box.contains(e.target)) closePeriodPicker();
}
function _periodEsc(e) { if (e.key === 'Escape') closePeriodPicker(); }

function closePeriodPicker() {
  const box = document.getElementById('period-pop');
  if (box) box.remove();
  document.removeEventListener('mousedown', _periodOutside);
  document.removeEventListener('keydown', _periodEsc);
  _periodPick = null;
}

const _dayOf = (v) => { const d = /-(\d{2})$/.exec(v || ''); return d ? +d[1] : 0; };

function applyPeriod() {
  if (!_periodPick) return;
  const from = _dayOf(document.getElementById('period-from')?.value);
  const to   = _dayOf(document.getElementById('period-to')?.value);
  if (!from || !to) return;
  if (to < from) { alert('The last day cannot come before the first.'); return; }
  const { kind, i } = _periodPick;
  const n = getNursery(), m = getMonth();
  periodsOf(getState(n, m), kind)[i] = { from, to };
  closePeriodPicker();
  persistStateSoon(n, m);
  renderPeriodOwner(kind);
}

/* Back to the seven-day block. Removing the entry rather than writing the
   default back means a round is either dated or it is not — there is no
   third state that looks dated but is not. */
function clearPeriod() {
  if (!_periodPick) return;
  const { kind, i } = _periodPick;
  const n = getNursery(), m = getMonth();
  delete periodsOf(getState(n, m), kind)[i];
  closePeriodPicker();
  persistStateSoon(n, m);
  renderPeriodOwner(kind);
}

/* Opens the date picker over a round that has just been added. Deferred a
   frame, because the header it points at does not exist until the table
   that was just asked for has painted. */
function askNewRoundDates(kind, i) {
  setTimeout(() => {
    const want = "'" + kind + "'," + i + ",";
    const btn = [...document.querySelectorAll('.period-btn')]
      .find(b => (b.getAttribute('onclick') || '').includes(want));
    if (btn) btn.click();
  }, 60);
}

function renderPeriodOwner(kind) {
  if (kind === 'pd')            renderPD();
  else if (kind === 'manuring') renderManuring();
  else if (kind === 'weeding')  renderWeeding();
  else if (kind === 'interrow') renderInterrow();
}


const getNursery = () => document.getElementById('global-nursery').value;

/* ── Which nursery is being EDITED ─────────────────────────────────────
   Not the same question as getNursery(), and the difference cost a day.

   getNursery() reads the toolbar. On the Schedule tab the toolbar's nursery
   control is HIDDEN — the summary shows every nursery at once, so there is
   nothing for it to pick — and it holds whatever was last selected on some
   other tab. The work editor, though, is opened per nursery from the
   pencil on a summary row.

   So every chemical chosen in that editor was written into the TOOLBAR's
   nursery, and the redraw, which reads the editor's nursery, showed the old
   chemical still sitting there. Choose Destroy, get Becker — and meanwhile
   a nursery nobody had opened quietly had its schedule changed.

   The editor's nursery wins whenever the editor is open. The old
   full-width sheets, which do follow the toolbar, still get it. */
const editNursery = () => (typeof _we !== 'undefined' && _we) ? _we.n : getNursery();

/* ── MONTH/YEAR WHEEL PICKER (Android-style spinner) ──
   Two independently spinnable columns (month + year) with a Cancel/OK
   footer. Writes "YYYY-MM" into the hidden #global-month / #pdf-month
   inputs — everything downstream keeps the existing formats. */
const WHEEL_ITEM_H = 40, WHEEL_YEAR_MIN = 2020, WHEEL_YEAR_MAX = 2050;
let _wheelTarget = null, _wheelSnapTimers = {};
function _ensureWheel() {
  if (document.getElementById('wheel-overlay')) return;
  const ov = document.createElement('div');
  ov.id = 'wheel-overlay'; ov.className = 'wheel-overlay';
  ov.innerHTML = `
    <div class="wheel-panel">
      <div class="wheel-cols">
        <div class="wheel-col" id="wheel-months"></div>
        <div class="wheel-col" id="wheel-years"></div>
        <div class="wheel-band"></div>
      </div>
      <div class="wheel-actions">
        <button type="button" onclick="closeMonthWheel()">Cancel</button>
        <button type="button" onclick="okMonthWheel()">OK</button>
      </div>
    </div>`;
  ov.addEventListener('click', e => { if (e.target === ov) closeMonthWheel(); });
  document.body.appendChild(ov);
  const mCol = ov.querySelector('#wheel-months');
  MONTH_ABBR.forEach((m, i) => {
    const d = document.createElement('div');
    d.className = 'wheel-item'; d.textContent = m;
    d.onclick = () => _wheelScrollTo(mCol, i);
    mCol.appendChild(d);
  });
  const yCol = ov.querySelector('#wheel-years');
  for (let y = WHEEL_YEAR_MIN; y <= WHEEL_YEAR_MAX; y++) {
    const d = document.createElement('div');
    d.className = 'wheel-item'; d.textContent = y;
    d.onclick = () => _wheelScrollTo(yCol, y - WHEEL_YEAR_MIN);
    yCol.appendChild(d);
  }
  [mCol, yCol].forEach(col => col.addEventListener('scroll', () => _wheelOnScroll(col)));
}
function _wheelScrollTo(col, idx, instant) {
  col.scrollTo({ top: idx * WHEEL_ITEM_H, behavior: instant ? 'auto' : 'smooth' });
}
function _wheelIdx(col) {
  return Math.max(0, Math.min(col.children.length - 1, Math.round(col.scrollTop / WHEEL_ITEM_H)));
}
function _wheelOnScroll(col) {
  _wheelHighlight(col);
  clearTimeout(_wheelSnapTimers[col.id]);
  _wheelSnapTimers[col.id] = setTimeout(() => {   // snap to nearest row when spinning stops
    const idx = _wheelIdx(col);
    if (Math.abs(col.scrollTop - idx * WHEEL_ITEM_H) > 1) _wheelScrollTo(col, idx);
    _wheelHighlight(col, idx);
  }, 90);
}
function _wheelHighlight(col, idx) {
  if (idx === undefined) idx = _wheelIdx(col);
  Array.from(col.children).forEach((el, i) => el.classList.toggle('sel', i === idx));
}
function openMonthWheel(target) {
  _ensureWheel();
  _wheelTarget = target;
  const cur = document.getElementById(target === 'pdf' ? 'pdf-month' : 'global-month').value;
  const m = /^(\d{4})-(\d{2})$/.exec(cur || '');
  const now = new Date();
  const yr = m ? parseInt(m[1], 10) : now.getFullYear();
  const mo = m ? parseInt(m[2], 10) - 1 : now.getMonth();
  document.getElementById('wheel-overlay').classList.add('open');
  const mCol = document.getElementById('wheel-months');
  const yCol = document.getElementById('wheel-years');
  requestAnimationFrame(() => {
    _wheelScrollTo(mCol, mo, true);
    _wheelScrollTo(yCol, Math.max(0, Math.min(WHEEL_YEAR_MAX - WHEEL_YEAR_MIN, yr - WHEEL_YEAR_MIN)), true);
    _wheelHighlight(mCol, mo);
    _wheelHighlight(yCol, yr - WHEEL_YEAR_MIN);
  });
}
function closeMonthWheel() { document.getElementById('wheel-overlay').classList.remove('open'); }
function okMonthWheel() {
  const mi = _wheelIdx(document.getElementById('wheel-months'));
  const yi = _wheelIdx(document.getElementById('wheel-years'));
  const val = `${WHEEL_YEAR_MIN + yi}-${String(mi + 1).padStart(2, '0')}`;
  document.getElementById(_wheelTarget === 'pdf' ? 'pdf-month' : 'global-month').value = val;
  _syncMonthButtons();
  closeMonthWheel();
  if (_wheelTarget !== 'pdf') { renderAll(); autoSyncRecords(); }
}
/* ‹ › on the Schedule tab. It drives the same hidden #global-month the wheel
   writes, so everything downstream — getState, persistState, the PDF — keys
   off the month it lands on with no idea it was reached a different way.

   Which is the whole answer to "does next month get stored separately":
   nops_maint_state is keyed (nursery, month), so it always was. Stepping
   forward to a month with nothing saved shows the last month that HAS a
   schedule, copied — carryForwardFrom() — and nothing is written until you
   tick something, so looking at next month does not create next month. */
function stepSchedMonth(d) {
  const el = document.getElementById('global-month');
  if (!el) return;
  const mm = /^(\d{4})-(\d{2})$/.exec(el.value || '');
  if (!mm) return;
  let y = +mm[1], i = +mm[2] - 1 + d;
  y += Math.floor(i / 12);
  i = ((i % 12) + 12) % 12;
  if (y < WHEEL_YEAR_MIN || y > WHEEL_YEAR_MAX) return;
  el.value = `${y}-${String(i + 1).padStart(2, '0')}`;
  _syncMonthButtons();
  try { localStorage.setItem('mjm_maint_month', getMonth()); } catch (_) {}
  renderAll();
  autoSyncRecords();
}

function _syncMonthButtons() {
  const g = document.getElementById('global-month'), gb = document.getElementById('global-month-btn');
  if (g && gb) gb.textContent = (monthInputToLabel(g.value) || 'Select month') + ' \u25BE';
  const p = document.getElementById('pdf-month'), pb = document.getElementById('pdf-month-btn');
  if (p && pb) pb.textContent = (monthInputToLabel(p.value) || 'Select month') + ' \u25BE';
}

function onNurseryChange() {
  syncNurseryCircles();
  renderAll();
  autoSyncRecords();
}
/* ── Ticking a box must not move the page ──────────────────────────────
   Every tick re-renders its whole panel — deliberately, because a tick can
   change another cell's "modified" mark and a surgical update would have to
   know which. The cost is that the reader loses their place: in the work
   editor, which is one long block per week, somebody ticking plots in week
   4 was thrown back to week 1 after every single tick.

   TWO KINDS OF BOX, and the second is the one that matters here.

   A box that SURVIVES the render — only its contents replaced — can be put
   back through the element itself. But renderWorkEditor() replaces
   #we-body's innerHTML, which destroys the scrolling div inside it and
   builds a new one; the old reference is detached and setting scrollTop on
   it does nothing at all. So the offsets are also remembered against a
   SELECTOR, and re-applied to whatever took the old element's place. That
   is the whole reason the first attempt at this looked right and did
   nothing.

   Put back twice: the synchronous call covers the ordinary case, and the
   rAF covers the one where the new markup is briefly shorter than the old —
   the browser clamps the offset to the shorter content, and only once
   layout has settled is the original reachable again. */
const SCROLL_BOXES = ['.we-scroll', '.tbl-wrap', '.ss-wrap', '#we-modal .modal-body'];

function keepingScroll(fn) {
  const x = window.scrollX, y = window.scrollY;

  // Boxes that will still be here afterwards, held by reference.
  const live = [];
  document.querySelectorAll('*').forEach(el => {
    if (el.scrollTop || el.scrollLeft) live.push([el, el.scrollLeft, el.scrollTop]);
  });
  // And the same offsets held by selector, for the ones about to be rebuilt.
  const bySel = [];
  SCROLL_BOXES.forEach(sel => {
    const el = document.querySelector(sel);
    if (el && (el.scrollTop || el.scrollLeft)) bySel.push([sel, el.scrollLeft, el.scrollTop]);
  });

  fn();

  const put = () => {
    window.scrollTo(x, y);
    live.forEach(([el, l, t]) => {
      if (!el.isConnected) return;
      el.scrollLeft = l; el.scrollTop = t;
    });
    bySel.forEach(([sel, l, t]) => {
      const el = document.querySelector(sel);
      if (!el) return;
      el.scrollLeft = l; el.scrollTop = t;
    });
  };
  put();
  requestAnimationFrame(put);
}

function renderAll() {
  const m=getMonth(), n=getNursery(), lbl=NURSERY_LABELS[n];
  syncNurseryCircles();
  // Big single-line header: "Batu Niah Nursery — Apr 2026"
  const bigHdr = `${NURSERY_NAMES[n] || lbl} — ${m}`;
  ['record','payroll'].forEach(k => {
    const el = document.getElementById(`${k}-nursery-line`);
    if (el) el.textContent = bigHdr;
  });
  // Setting has neither a month nor the top bar's nursery — it shows every
  // nursery on its own tabs — so its header is just the word.
  // Remember the last-viewed month & nursery (restored on next visit).
  try { localStorage.setItem('mjm_maint_month', m); localStorage.setItem('mjm_maint_nursery', n); } catch (_) {}
  /* The Schedule tab shows every nursery at once, so its header names the
     month instead: "Monthly Work Schedule : Aug 26". */
  // The month lives in the section head now, beside the ‹ › that step it,
  // and every panel reads the same one.
  _syncMonthButtons();
  renderPD(); renderManuring(); renderWeeding(); renderInterrow(); renderRecords();
  renderSchedCounts();
  renderSchedSummary();
  updateCarryNotice();
  try { updateReplantNotice(); } catch (_) {}
  // Re-render analytics when its sub-view inside Work Record is showing
  const chartView = document.getElementById('recview-chart');
  if (chartView && chartView.classList.contains('active')) renderPerformance();
  // The night watchman record follows the nursery and the month picked at the top
  if (typeof renderWatchman === 'function') renderWatchman();
  const payTab = document.getElementById('tab-payroll');
  if (payTab && payTab.classList.contains('active')) renderPayroll();
}

/* ══════════════════════════════════════════════════════════════
   WHAT THE FIELD RECORDED — ONCE SOMEBODY HAS VERIFIED IT
   The FC Scan Portal's Maintenance module saves one row per job done into
   nops_maint_field_records — the date the work actually happened and the
   batches that were standing in the plot. Those are the two columns this
   page otherwise chases by phone, so they are read back here and written
   onto the matching work-record row.

   VERIFIED ONES ONLY. Saving is a worker saying what they did; it is not
   the nursery agreeing it happened. Until a Field Conductor presses Verify
   on that record, it does not reach this list, does not fill in a date, does
   not tick anybody on the Worker Record, and does not count towards the
   month. Verifying is what links it — and unverifying unlinks it again,
   through the same "the field record has gone" path that already handles a
   deleted one.

   A field record finds its row by job + plot + the round the schedule asked
   for it in ("Round 2: ..." in the racun column is the second seven-day
   block of the month, which is the week the field recorded against).

   Nothing keyed in by hand is ever overwritten: a cell is filled only while
   it is still blank, or while it holds a value this sync put there itself.
   A row an admin has Checked is left alone entirely.
══════════════════════════════════════════════════════════════ */
let fieldRecords = [];

/* The pairing rule itself lives in shared/shared_maint_field.js now — the
   payroll module's salary claim has to reach the same answer, and a second
   copy of "which office row does this morning's work belong to" is two
   screens that pay different people. What stays here is what this page does
   with the answer: ticking, dates, batches, provenance and saving. */
const _FIELD_JENIS = MJMMaintField.JENIS;

/* Every read here carries the same filter, in every fallback: a record that
   nobody has verified is not this page's business. Putting it on the query
   rather than filtering after means an unverified row never arrives, so no
   later change to this file can forget it. */
const _verifiedOnly = (q) => q.not('verified_at', 'is', null);

async function loadFieldRecords() {
  if (!_supabase) return;
  try {
    // Paged: the field writes roughly one row per plot per job per week, so
    // this table passes Supabase's 1000-row cap within a couple of months —
    // and a short read does not fail, it just quietly loses the newest work.
    /* The GPS SUMMARY — how far, how many fixes, where it started — and never
       gps_track itself. This reads a whole month of records, and a walk is a
       thousand points; the line is fetched one record at a time when somebody
       asks to see it (_openTrack). The summary is stored beside the track for
       exactly this reason. */
    let res = await _mvFetchAll(() => _verifiedOnly(_supabase.from('nops_maint_field_records')
      .select('id, work_date, plot_name, work_type, jenis, chemical, batch_name, week_no, schedule_month, qty, worked_by, reported_by, verified_at, gps_lat, gps_lng, gps_points, gps_distance_m'))
      .order('id', { ascending: true }));
    // batch_name / week_no / schedule_month come from
    // shared/add_maint_field_batch.sql. Until that has been run the field is
    // still recording the work itself, so fall back to reading what is there.
    if (res.error) {
      res = await _mvFetchAll(() => _verifiedOnly(_supabase.from('nops_maint_field_records')
        .select('id, work_date, plot_name, work_type, jenis, batch_name, week_no, schedule_month, qty, worked_by, reported_by, verified_at'))
        .order('id', { ascending: true }));
      // Still no? Then this database predates the batch columns too.
      if (res.error && /column .* does not exist|schema cache/i.test(String(res.error.message || ''))) {
        res = await _mvFetchAll(() => _verifiedOnly(_supabase.from('nops_maint_field_records')
          .select('id, work_date, plot_name, work_type, jenis, worked_by, reported_by, verified_at'))
          .order('id', { ascending: true }));
      }
    }
    if (res.error) {
      /* If verified_at is what is missing, this database predates
         shared/add_maint_field_verify.sql and nothing here can tell a
         verified record from an unverified one. Link NOTHING and say so —
         linking everything would be this page quietly deciding that unchecked
         work counts, which is the one thing the change was made to stop. */
      if (/verified_at/i.test(String(res.error.message || ''))) {
        console.warn('[maint] this database has no verified_at column on '
          + 'nops_maint_field_records, so verified work cannot be told from '
          + 'unverified. Nothing is linked. Run shared/add_maint_field_verify.sql.');
        fieldRecords = [];
        return;
      }
      console.warn('[maint] field records unavailable:', res.error.message);
      return;
    }
    fieldRecords = res.data || [];
  } catch (e) { console.warn('[maint] field records unavailable:', e); }
}

/* ══════════════════════════════════════════════════════════════
   THE OTHER ANSWER — RECORDS A CONDUCTOR SENT BACK

   loadFieldRecords above reads verified work and nothing else, on purpose:
   an unverified record is not evidence and must not fill in a schedule row.
   But a record that was REFUSED is not the same as one nobody has looked at,
   and it had nowhere to appear on this page at all — the conductor's refusal
   was invisible to the office, and undoing one meant finding the record
   again on a phone.

   So they are read separately into their own list and shown in their own
   part of the Work Maintenance List. They are deliberately NOT merged into
   fieldRecords: everything downstream of that array — the dates, the
   batches, the quantities, the payroll ticks — treats a member as work that
   happened, and a sent-back record is exactly the one thing that has not
   been agreed yet.
   ══════════════════════════════════════════════════════════════ */
let rejectedFieldRecords = [];
const _rejectedOnly = (q) => q.not('rejected_at', 'is', null);

async function loadRejectedFieldRecords() {
  if (!_supabase) return;
  const cols = 'id, work_date, plot_name, work_type, jenis, chemical, batch_name, '
             + 'week_no, schedule_month, qty, remark, worked_by, reported_by, '
             + 'nursery_name, rejected_at, rejected_by, reject_reason';
  try {
    let res = await _mvFetchAll(() => _rejectedOnly(
      _supabase.from('nops_maint_field_records').select(cols)).order('id', { ascending: true }));
    // The batch columns arrive with shared/add_maint_field_batch.sql; without
    // them the select 400s, so fall back to what every copy of the table has.
    if (res.error && /column .* does not exist|schema cache/i.test(String(res.error.message || ''))) {
      res = await _mvFetchAll(() => _rejectedOnly(
        _supabase.from('nops_maint_field_records')
          .select('id, work_date, plot_name, work_type, jenis, chemical, qty, remark, '
                + 'worked_by, reported_by, nursery_name, rejected_at, rejected_by, reject_reason'))
        .order('id', { ascending: true }));
    }
    if (res.error) {
      /* No rejected_at means this database predates
         shared/add_maint_field_reject.sql — nothing has been sent back
         because nothing CAN be, so an empty list is the true answer and the
         section says so rather than reporting a failure. */
      if (/rejected_at|reject_reason/i.test(String(res.error.message || ''))) {
        console.warn('[maint] this database has no rejected_at column on '
          + 'nops_maint_field_records, so nothing can have been sent back. '
          + 'Run shared/add_maint_field_reject.sql.');
        rejectedFieldRecords = [];
        return;
      }
      console.warn('[maint] sent-back records unavailable:', res.error.message);
      return;
    }
    rejectedFieldRecords = res.data || [];
  } catch (e) { console.warn('[maint] sent-back records unavailable:', e); }
}

/* ══════════════════════════════════════════════════════════════
   WORK THE FIELD HAS DONE AND NOBODY HAS APPROVED YET

   The office asked the Records list to read as three parts: *"rejected保留,
   approved 分成 pending & approved, tick了的schedule全部会在这里出现+worker
   做了的工 但是还没被approved也会在这里出现, approved的就是FC approved了
   的"*.

   The first half of Pending needed no read -- a ticked schedule row with
   nothing agreed against it is already in `records`, and `_recApproved` is
   what tells the two tabs apart. THE SECOND HALF HAD NO READER AT ALL.
   `loadFieldRecords` is `_verifiedOnly` by design, so a job a worker saved
   and a conductor has not signed reaches no row, no cell and no list: on
   this page it was indistinguishable from work nobody had done.

   So it is read, on the same shape as the sent-back list beside it and for
   the same reason -- these are the two states a submission can be in that
   are NOT the one `fieldRecords` carries.

   IT IS KEPT OUT OF `fieldRecords`, which is the whole point. Everything
   downstream of that array treats a member as work that HAPPENED: the
   dates, the batches, the payroll ticks. An unapproved record has not been
   agreed, and counting it would be this page deciding that unchecked work
   counts -- the one thing the verified-only read exists to stop.
   ══════════════════════════════════════════════════════════════ */
let pendingFieldRecords = [];
/* Neither signed nor sent back. Both halves are needed: without the second
   every refusal would also read as waiting, and the same record would stand
   in two of the three tabs at once. */
const _pendingOnly = (q) => q.is('verified_at', null).is('rejected_at', null);

async function loadPendingFieldRecords() {
  if (!_supabase) return;
  const cols = 'id, work_date, plot_name, work_type, jenis, chemical, batch_name, '
             + 'week_no, schedule_month, qty, remark, worked_by, reported_by, '
             + 'nursery_name, verified_at, rejected_at';
  try {
    let res = await _mvFetchAll(() => _pendingOnly(
      _supabase.from('nops_maint_field_records').select(cols)).order('id', { ascending: true }));
    // The batch columns arrive with shared/add_maint_field_batch.sql; without
    // them the select 400s, so fall back to what every copy of the table has.
    if (res.error && /column .* does not exist|schema cache/i.test(String(res.error.message || ''))) {
      res = await _mvFetchAll(() => _pendingOnly(
        _supabase.from('nops_maint_field_records')
          .select('id, work_date, plot_name, work_type, jenis, chemical, qty, remark, '
                + 'worked_by, reported_by, nursery_name, verified_at, rejected_at'))
        .order('id', { ascending: true }));
    }
    if (res.error) {
      /* A database with no rejected_at predates
         shared/add_maint_field_reject.sql. Nothing can have been sent back
         there, so "neither signed nor sent back" is just "not signed" and
         the narrower read is the right answer rather than no answer. */
      if (/rejected_at/i.test(String(res.error.message || ''))) {
        res = await _mvFetchAll(() => _supabase.from('nops_maint_field_records')
          .select('id, work_date, plot_name, work_type, jenis, chemical, qty, remark, '
                + 'worked_by, reported_by, nursery_name, verified_at')
          .is('verified_at', null).order('id', { ascending: true }));
      }
    }
    if (res.error) {
      /* No verified_at at all and nothing here can tell work waiting for a
         signature from work that has one. An EMPTY list, never the whole
         table: a page that showed every record as waiting would send the
         office to approve rows that were approved months ago. */
      if (/verified_at/i.test(String(res.error.message || ''))) {
        console.warn('[maint] this database has no verified_at column on '
          + 'nops_maint_field_records, so work waiting for a signature cannot '
          + 'be told from work that has one. Nothing is listed as waiting. '
          + 'Run shared/add_maint_field_verify.sql.');
        pendingFieldRecords = [];
        return;
      }
      console.warn('[maint] records waiting for approval unavailable:', res.error.message);
      return;
    }
    pendingFieldRecords = res.data || [];
  } catch (e) { console.warn('[maint] records waiting for approval unavailable:', e); }
}

/* ══════════════════════════════════════════════════════════════
   WHAT THE AUDITOR SAID
   The Auditor Portal's Maintenance module files one verdict per job into
   audit_maintenance_audits — Satisfied or Unsatisfied, with the photo and
   the remark that go with it. Only the verdict is read here: this list is
   showing whether the work passed, not conducting the audit.

   task_id is a STRING of whichever id the auditor's card was built from —
   the field record's for a job the portal submitted, this page's own record
   id for one keyed here. Both are looked up, in that order, because a job
   can exist as both and the field record is the one the auditor sees.

   A missing verdict is not a failure. Most rows have not been audited, and
   the ones that never will be still render an em dash rather than a gap.
══════════════════════════════════════════════════════════════ */
let maintAudits = {};             // task_id (string) → 'Satisfactory' | 'Unsatisfactory' | …

async function loadMaintAudits() {
  if (!_supabase) return;
  try {
    const res = await _mvFetchAll(() => _supabase
      .from('audit_maintenance_audits')
      .select('id, task_id, result, date')
      .order('id', { ascending: true }));
    if (res.error) {
      /* Almost always RLS: the audit tables are readable by staff only once
         shared/migration_audit_rls_align.sql has been run, and before that
         only by audit-module users. Say which, because a silently empty
         column looks exactly like "nothing has been audited yet". */
      console.warn('[maint] audit verdicts unavailable, so the Audit column '
        + 'will stay empty:', res.error.message);
      return;
    }
    const by = {};
    (res.data || []).forEach((a) => {
      const k = String(a.task_id == null ? '' : a.task_id);
      if (!k) return;
      /* Re-audited: the later verdict is the answer. Ordered by id above, so
         this is simply the last one seen. */
      by[k] = a.result || '';
    });
    maintAudits = by;
  } catch (e) { console.warn('[maint] audit verdicts unavailable:', e); }
  await _loadMaintCases();
}

let maintCaseByTask = {};         // task_id (string) → nelos_cases.id the audit raised
let nelosCaseStatus = {};         // String(nelos_cases.id) → { no, status }

/* The Nelos case an Unsatisfactory audit raised. audit_raise_nelos() writes
   nelos_case_id back onto the audit row, and the page reads the id here and
   the status off the case. Read apart from the verdicts above, so a database
   that has not run RUN_ME_audit_raises_nelos.sql keeps the Audit column. */
async function _loadMaintCases() {
  maintCaseByTask = {};
  nelosCaseStatus = {};
  if (!_supabase) return;
  try {
    const res = await _mvFetchAll(() => _supabase
      .from('audit_maintenance_audits')
      .select('task_id, nelos_case_id')
      .not('nelos_case_id', 'is', null)
      .order('id', { ascending: true }));
    if (res.error) {
      console.warn('[maint] Nelos case links unavailable:', res.error.message);
      return;
    }
    const ids = [];
    (res.data || []).forEach((a) => {
      const k = String(a.task_id == null ? '' : a.task_id);
      if (!k || a.nelos_case_id == null) return;
      maintCaseByTask[k] = a.nelos_case_id;
      ids.push(a.nelos_case_id);
    });
    if (!ids.length) return;
    const cs = await _supabase.from('nelos_cases')
      .select('id, case_no, status')
      .in('id', [...new Set(ids)]);
    if (cs.error) {
      console.warn('[maint] Nelos case status unavailable:', cs.error.message);
      return;
    }
    (cs.data || []).forEach((c) => {
      nelosCaseStatus[String(c.id)] = { no: c.case_no, status: c.status };
    });
  } catch (e) { console.warn('[maint] Nelos case links unavailable:', e); }
}

/* The case id this work record's audit raised, or null. Asked the same way
   _auditFailed asks for the verdict: by the record's own ids first. */
function _nelosCaseOf(r) {
  const ids = Array.isArray(r._fieldIds) && r._fieldIds.length ? r._fieldIds : [];
  for (const i of ids) {
    if (maintCaseByTask[String(i)]) return maintCaseByTask[String(i)];
  }
  return maintCaseByTask[String(r.id)] || null;
}

/* The case number, linked to the case. Green once the FC has solved it
   (resolved or closed), red while it is still open. No case is a dash. */
function _nelosCell(r) {
  const caseId = _nelosCaseOf(r);
  if (!caseId) {
    return `<span class="chk-btn chk-na" title="${esc(t('rec.nelosNa'))}">·</span>`;
  }
  const c = nelosCaseStatus[String(caseId)] || {};
  const solved = c.status === 'resolved' || c.status === 'closed';
  const colour = solved ? '#15803d' : '#b91c1c';
  const why = solved ? 'Solved by the FC (' + c.status + ')' : 'Open on Nelos, not yet solved';
  return `<a href="../nelos/nelos_case.html?id=${encodeURIComponent(caseId)}" target="_blank" rel="noopener" title="${esc(why)}"`
       + ` style="color:${colour};font-weight:700;text-decoration:underline">${esc(c.no || ('#' + caseId))}</a>`;
}

/* Satisfied / Unsatisfied and nothing else. The auditor's table can also
   hold 'Not Done' and a row can be half-filled offline; neither is a verdict
   on the work, so neither is shown as one. */
function _auditCell(r) {
  /* One row can be several field records — three workers on one job — and
     the auditor files against each one. So every verdict on the group is
     collected, and an Unsatisfied among them wins: a job somebody failed is
     a failed job, and averaging it away is how a failure stops being seen. */
  const ids = Array.isArray(r._fieldIds) && r._fieldIds.length ? r._fieldIds : [];
  let found = ids.map((i) => maintAudits[String(i)]).filter(Boolean);
  if (!found.length) found = [maintAudits[String(r.id)]].filter(Boolean);

  const many = ids.length > 1
    ? ` (${found.length} of ${ids.length} records audited)` : '';

  if (found.includes('Unsatisfactory')) {
    return `<span class="audit-pill audit-bad" title="${t('rec.auditBadTip')}${many}">${t('rec.auditBad')}</span>`;
  }
  if (found.includes('Satisfactory')) {
    return `<span class="audit-pill audit-ok" title="${t('rec.auditOkTip')}${many}">${t('rec.auditOk')}</span>`;
  }
  return '<span style="color:var(--text-faint);">—</span>';
}

/* ══════════════════════════════════════════════════════════════
   OPENING ONE WALK

   Leaflet is a third of a megabyte and most people reading a month of records
   never press this, so it arrives on the first press and not with the page.
   Pinned and with the same integrity hashes operation_settings.html uses —
   one version of Leaflet in this office, verified the same way.

   The LINE is fetched here too, for the one record asked for. The month's
   read deliberately carries only the summary; see loadFieldRecords.
══════════════════════════════════════════════════════════════ */
const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_JS  = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const LEAFLET_CSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
const LEAFLET_JS_SRI  = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';

let _leafletReady = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (_leafletReady) return _leafletReady;
  _leafletReady = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = LEAFLET_CSS;
    css.integrity = LEAFLET_CSS_SRI; css.crossOrigin = '';
    document.head.appendChild(css);
    const js = document.createElement('script');
    js.src = LEAFLET_JS; js.integrity = LEAFLET_JS_SRI; js.crossOrigin = '';
    js.onload = () => resolve(window.L);
    js.onerror = () => reject(new Error('Leaflet could not be loaded'));
    document.head.appendChild(js);
  });
  return _leafletReady;
}

let _trkMap = null;

/* "8m 40s" as the phone shows it. Seconds in, text out; the same shape the
   FC Portal's formatDuration gives, so the two screens say the same thing. */
function trackDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  return m ? m + 'm ' + (s % 60) + 's' : s + 's';
}
function closeTrack() {
  const box = document.getElementById('trk-modal');
  if (box) box.classList.remove('open');
  /* Destroyed, not hidden. Leaflet keeps listeners on a container it still
     owns, and re-opening onto a live map draws the second track over the
     first. */
  if (_trkMap) { try { _trkMap.remove(); } catch (_) {} _trkMap = null; }
}

async function openTrack(id) {
  const box = document.getElementById('trk-modal');
  const body = document.getElementById('trk-body');
  const note = document.getElementById('trk-note');
  if (!box || !body) return;
  closeTrack();
  box.classList.add('open');
  body.innerHTML = '';
  if (note) note.textContent = t('common.loading') === 'common.loading' ? 'Loading…' : t('common.loading');

  let row = null;
  try {
    // gps_active_s is the time walked, paused minutes left out. A database that
    // has not had RUN_ME_gps_active_time.sql run refuses the select over the
    // column, so that one case is asked again without it.
    let res = await _supabase.from('nops_maint_field_records')
      .select('gps_track, gps_distance_m, gps_points, gps_started_at, gps_ended_at, gps_active_s, gps_active_estimated')
      .eq('id', id).single();
    if (res.error && /gps_active/.test(res.error.message || '')) {
      res = await _supabase.from('nops_maint_field_records')
        .select('gps_track, gps_distance_m, gps_points, gps_started_at, gps_ended_at')
        .eq('id', id).single();
    }
    if (res.error) throw res.error;
    row = res.data;
  } catch (e) {
    if (note) note.textContent = 'Could not read the track — ' + (e.message || e);
    return;
  }

  const pts = Array.isArray(row && row.gps_track) ? row.gps_track : [];
  if (!pts.length) { if (note) note.textContent = t('rec.trackNone'); return; }

  let L;
  try { L = await loadLeaflet(); } catch (e) {
    if (note) note.textContent = 'The map could not be loaded. ' + (e.message || '');
    return;
  }

  const far = row.gps_distance_m != null
    ? (row.gps_distance_m >= 1000 ? (row.gps_distance_m / 1000).toFixed(2) + ' km'
                                  : Math.round(row.gps_distance_m) + ' m')
    : '';
  /* The time walked. Saved by the phone when the walk stopped, with paused
     minutes left out. A walk with no figure shows Start to the last fix, which
     INCLUDES any pause, and says so. */
  let when = '';
  if (row.gps_active_s != null) {
    when = trackDur(row.gps_active_s) + ' walked';
  } else if (row.gps_started_at && row.gps_ended_at) {
    const span = (Date.parse(row.gps_ended_at) - Date.parse(row.gps_started_at)) / 1000;
    if (span > 0) when = trackDur(span) + ' from start to last fix (includes pauses)';
  }
  if (note) note.textContent = [far, when, row.gps_points ? row.gps_points + ' fixes' : '']
    .filter(Boolean).join(' · ');

  /* Stored as [lng, lat] — the order the phone writes and every other reader
     of this column expects. Leaflet wants them the other way round. */
  const latlngs = pts.map((p) => [p[1], p[0]]);
  const map = L.map(body, { attributionControl: false });
  _trkMap = map;
  L.tileLayer('https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    { maxZoom: 19, maxNativeZoom: 19 }).addTo(map);
  const line = L.polyline(latlngs, { color: '#f43f5e', weight: 5, opacity: .95 }).addTo(map);
  /* On the track, not on the country. Capped at the imagery's own limit
     because a walk round one plot is small, and a track of a single fix has
     no extent at all — without the cap fitBounds answers that with the
     tightest zoom there is. Same rule as the phone's viewer. */
  map.fitBounds(line.getBounds(), { padding: [28, 28], maxZoom: 19 });
  setTimeout(() => map.invalidateSize(), 60);
}

/* Did the auditor fail this job? The one question three other things depend
   on — the repair count on the summary, and both ticks at the end of the row.
   Kept beside _auditCell so the two cannot come to different conclusions. */
function _auditFailed(r) {
  const ids = Array.isArray(r._fieldIds) && r._fieldIds.length ? r._fieldIds : [];
  let found = ids.map((i) => maintAudits[String(i)]).filter(Boolean);
  if (!found.length) found = [maintAudits[String(r.id)]].filter(Boolean);
  return found.includes('Unsatisfactory');
}

/* ══════════════════════════════════════════════════════════════
   THE WALK, ON THE RECORDS THE CONDUCTOR HAS SIGNED

   loadFieldRecords reads verified records only, so a track reaching this
   column has already been through both hands the request names: the worker
   who walked it and the Field Conductor who checked the work. An unverified
   record is not evidence of anything and never gets here.

   The cell offers a walk per record, because one job can be three workers
   with three tracks and choosing one of them to show would be this page
   deciding which man's morning counts.
══════════════════════════════════════════════════════════════ */
/* ══════════════════════════════════════════════════════════════
   PHOTO PROOF IN THE REMARK, an experiment on U3 first

   The office: a row with NO Gaia track at all (no walk, or every walk
   0 m -- a row where some workers walked and some did not still has a
   track) is answered by the photos the worker took on the phone. The
   remark cell says "Photo provided" and opens them, or "No photo".
   It is DRAWN, never written into the record's remark.
   ══════════════════════════════════════════════════════════════ */
const PHOTO_PROOF_NURSERIES = ['BNN', 'UNN1', 'UNN2'];   // every plot of these, -R plots included
const _proofPhotos = new Map();     // field record id -> [urls]
const _proofAsked = new Set();
function _proofOn(r) {
  if (!r) return false;
  const pk = MJMMaintField.plotKey(r.plot);
  const on = PHOTO_PROOF_NURSERIES.some((n) =>
    (NURSERY_PLOTS[n] || []).some((p) => MJMMaintField.plotKey(p) === pk));
  if (!on) return false;
  const tr = Array.isArray(r._fieldTracks) ? r._fieldTracks : [];
  if (tr.some((x) => Math.round(Number(x.m) || 0) > 0)) return false;
  return !!(_tarikhToISO(r.tarikh) || (r._fieldIds && r._fieldIds.length));
}
function _proofRecordIds(r) {
  /* The records the row is linked to AND every verified record of the same
     plot, day and job: a row can be linked to a teammate record with no
     photos while the one carrying them sits beside it (U2, 07 Nov). On
     P & D two chemicals share a morning, so the hits are narrowed to the
     same chemical, matched loosely on its first three letters because the
     phone spelling wanders (Anteracol for Antracol). */
  const out = new Set((r._fieldIds || []).map(String));
  const day = _tarikhToISO(r.tarikh);
  if (day) {
    const pk = MJMMaintField.plotKey;
    let hit = (fieldRecords || []).filter((f) =>
      String(f.work_date || '').slice(0, 10) === day &&
      pk(f.plot_name) === pk(r.plot) && _rejJenis(f) === r.jenis);
    const c3 = (x) => MJMMaintField.chemKey(x).slice(0, 3);
    if (hit.length > 1 && c3(r.racun)) {
      const same = hit.filter((f) => c3(f.chemical) === c3(r.racun));
      if (same.length) hit = same;
    }
    hit.forEach((f) => out.add(String(f.id)));
  }
  return [...out];
}
/* What the remark cell answers, for the Remark filter: 'photo' (Photo
   provided), 'nophoto' (No photo), 'removed' (Photo removed by the office), 'none' (no photo check on this row, the
   cell shows the remark or a dash) or 'loading' (photos still being read,
   which asks for them so the row is placed once they arrive). */
function _proofState(r) {
  if (!_proofOn(r)) return 'none';
  if (r.proofOff) return 'removed';
  const ids = _proofRecordIds(r);
  const want = ids.filter((id) => !_proofPhotos.has(id));
  if (want.length) { _proofFetch(want); return 'loading'; }
  const n = ids.reduce((s, id) => s + (_proofPhotos.get(id) || []).length, 0);
  return n ? 'photo' : 'nophoto';
}
function _proofCell(r) {
  const own = r.remark ? `<div>${r.remark}</div>` : '';
  if (!_proofOn(r)) return r.remark || '—';
  const ids = _proofRecordIds(r);
  /* PHOTOS THE OFFICE REMOVED: the titles matched but the pictures were
     not this work. The row then reads Photo removed, says who removed them,
     and offers them back. The phone records are untouched. */
  if (r.proofOff) {
    const who = r.proofOff.by ? _maintWho(r.proofOff.by) : '';
    const tip = 'Photos removed' + (who ? ' by ' + who : '') + (r.proofOff.at ? ' on ' + String(r.proofOff.at).slice(0, 10) : '');
    const typedAns = /^(photoprovided|nophoto)$/.test(String(r.remark || '').toLowerCase().replace(/[^a-z]/g, ''));
    /* "不要写 No photo, 写 Photo removed, 旁边加上一个undo的icon". */
    const undo = `<button type="button" class="proof-btn" onclick="restoreProofPhotos(${r.id})" title="Undo: put the photos back" aria-label="Undo" style="background:none;border:0;padding:0 0 0 4px;font:inherit;color:var(--green-text);cursor:pointer;vertical-align:middle;line-height:1;"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M9 14 4 9l5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
    return (typedAns ? '' : own) + `<div title="${esc(tip)}" style="white-space:nowrap;"><span style="font:inherit;color:#b42318;font-weight:700;">Photo removed</span>${undo}</div>`
      + (r.proofOff.note ? `<div style="font-size:12px;">${esc(r.proofOff.note)}</div>` : '');
  }
  const want = ids.filter((id) => !_proofPhotos.has(id));
  if (want.length) { _proofFetch(want); return own + '<span style="color:var(--text-faint);">…</span>'; }
  const n = ids.reduce((s, id) => s + (_proofPhotos.get(id) || []).length, 0);
  /* A remark the office already TYPED as "Photo provided" or "No photo":
     the same answer is replaced by this one; a different answer is shown in
     red with what the phone records say, so it can be put right. */
  const typed = String(r.remark || '').toLowerCase().replace(/[^a-z]/g, '');
  if (typed === 'photoprovided' || typed === 'nophoto') {
    const found = n ? 'photoprovided' : 'nophoto';
    if (typed !== found) {
      const tip = ids.length ? 'Phone records checked: ' + ids.map((id) => { const f = (fieldRecords || []).find((x) => String(x.id) === id); return '#' + id + (f ? ' ' + (f.work_date || '') + ' ' + (f.chemical || '') : ''); }).join(', ') : 'No phone record found for this plot, day and job';
      return `<div style="color:#b42318;font-weight:700;" title="${esc(tip)}">${esc(r.remark)}</div>`
        + `<div style="color:#b42318;font-size:11px;">Not the same: the phone records have ${n ? n + ' photo' + (n > 1 ? 's' : '') : 'no photo'}</div>`
        + (n ? `<button type="button" class="proof-btn" onclick="openProofPhotos(${r.id})" style="background:none;border:0;padding:0;color:#b42318;font-size:11px;text-decoration:underline;cursor:pointer;">See the photos</button>` : '');
    }
    return n
      ? _proofThumbHtml(r, _proofUrlsOf(r))
      : '<span style="font:inherit;color:#b42318;font-weight:700;">No photo</span>';
  }
  return own + (n
    ? _proofThumbHtml(r, _proofUrlsOf(r))
    : '<span style="font:inherit;color:#b42318;font-weight:700;">No photo</span>');
}
/* The photos of a row, once, in the order they were read. */
function _proofUrlsOf(r) {
  const urls = [];
  _proofRecordIds(r).forEach((fid) => (_proofPhotos.get(fid) || []).forEach((u) => { if (!urls.includes(u)) urls.push(u); }));
  return urls;
}
/* The cell shows the picture only: the first of them, with the arrows when
   there are more. The index each row is on is kept so the arrows step it and
   the enlarged view opens on the same picture. Clicking the picture enlarges. */
const _proofThumbIdx = new Map();
function _proofThumbHtml(r, urls) {
  const k = _proofThumbIdx.get(r.id) || 0;
  const i = k < urls.length ? k : 0;
  /* The arrows sit OUTSIDE the picture, on either side of it, so they never
     cover the photo. */
  const arrow = 'width:16px;height:24px;border:0;background:none;color:#9ca3af;font-size:18px;line-height:1;font-weight:700;cursor:pointer;padding:0;flex:0 0 auto;';
  return `<span class="proof-thumb" style="display:inline-flex;align-items:center;gap:1px;vertical-align:middle;">`
    + (urls.length > 1 ? `<button type="button" onclick="proofThumbStep(${r.id},-1,event)" aria-label="Previous photo" style="${arrow}">‹</button>` : '')
    + `<img src="${esc(urls[i])}" alt="" loading="lazy" onclick="openProofPhotos(${r.id})" title="Enlarge" style="width:64px;height:44px;border-radius:6px;object-fit:cover;display:block;cursor:zoom-in;">`
    + (urls.length > 1 ? `<button type="button" onclick="proofThumbStep(${r.id},1,event)" aria-label="Next photo" style="${arrow}">›</button>` : '')
    + `</span>`;
}
function proofThumbStep(id, d, ev) {
  if (ev) { ev.stopPropagation(); ev.preventDefault(); }
  const r = (records || []).find((x) => x.id === id);
  if (!r) return;
  const urls = _proofUrlsOf(r);
  if (urls.length < 2) return;
  const k = ((_proofThumbIdx.get(id) || 0) + d + urls.length) % urls.length;
  _proofThumbIdx.set(id, k);
  const span = ev && ev.currentTarget ? ev.currentTarget.closest('.proof-thumb') : null;
  const img = span && span.querySelector('img');
  if (img) img.src = urls[k];
}
async function _proofFetch(ids) {
  const fresh = ids.filter((id) => !_proofAsked.has(id));
  if (!fresh.length || !_supabase) return;
  fresh.forEach((id) => _proofAsked.add(id));
  try {
    const { data, error } = await _supabase.from('nops_maint_field_records')
      .select('id, photo_urls').in('id', fresh);
    if (error) throw error;
    fresh.forEach((id) => _proofPhotos.set(id, []));
    (data || []).forEach((f) => _proofPhotos.set(String(f.id),
      String(f.photo_urls || '').split(',').map((u) => u.trim()).filter(Boolean)));
  } catch (e) {
    console.warn('[maint] photos for the remark could not be read:', e);
    fresh.forEach((id) => { _proofAsked.delete(id); });
    return;
  }
  try { renderRecords(); } catch (_) {}
}
function openProofPhotos(id) {
  const r = (records || []).find((x) => x.id === id);
  if (!r) return;
  const urls = [];
  _proofRecordIds(r).forEach((fid) => (_proofPhotos.get(fid) || []).forEach((u) => { if (!urls.includes(u)) urls.push(u); }));
  if (!urls.length) return;
  let i = Math.min(_proofThumbIdx.get(id) || 0, urls.length - 1);
  const box = document.createElement('div');
  box.id = 'proof-viewer';
  box.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.85);display:flex;align-items:center;justify-content:center;';
  const btn = 'position:absolute;top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;border:0;background:rgba(255,255,255,.92);font-size:26px;font-weight:900;cursor:pointer;';
  box.innerHTML = `<img style="max-width:92vw;max-height:84vh;object-fit:contain;border-radius:10px;">`
    + (urls.length > 1 ? `<button data-d="-1" style="${btn}left:14px;">‹</button><button data-d="1" style="${btn}right:14px;">›</button>` : '')
    + `<button data-x="1" style="position:absolute;top:14px;right:14px;width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.92);font-size:22px;cursor:pointer;">×</button>`
    + `<span style="position:absolute;bottom:18px;left:50%;transform:translateX(-50%);color:#fff;font-weight:700;"></span>`
    + `<button data-rm="1" title="The pictures are not this work: the row reads No photo" style="position:absolute;top:14px;left:14px;height:40px;padding:0 16px;border-radius:20px;border:0;background:#b42318;color:#fff;font:inherit;font-weight:700;cursor:pointer;">Remove photos</button>`;
  const img = box.querySelector('img'), cnt = box.querySelector('span');
  const show = () => { img.src = urls[i]; cnt.textContent = urls.length > 1 ? `${i + 1} / ${urls.length}` : ''; };
  const close = () => { box.remove(); document.removeEventListener('keydown', key, true); };
  const go = (d) => { i = (i + d + urls.length) % urls.length; show(); };
  const key = (e) => {
    if (!box.isConnected) { document.removeEventListener('keydown', key, true); return; }
    if (document.getElementById('proof-rm-box')) { if (e.key === 'Escape') { e.stopPropagation(); document.getElementById('proof-rm-box').remove(); } return; }
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1);
  };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && b.dataset.d) return go(Number(b.dataset.d));
    if (b && b.dataset.rm) { if (removeProofPhotos(id)) close(); return; }
    if ((b && b.dataset.x) || e.target === box) close();
  });
  document.addEventListener('keydown', key, true);
  show();
  document.body.appendChild(box);
}
/* "remove photo provided": the titles matched, the pictures did not. The
   row keeps the decision (proofOff) and reads No photo; the photos stay on
   the phone records, and Undo puts them back. */
function removeProofPhotos(id) {
  /* The office: "removed了要写remark". A small window asks why, and the
     reason is required: a row that reads No photo over photos a worker
     did take has to say what was wrong with them. */
  const r = (records || []).find((x) => x.id === id);
  if (!r) return false;
  const box = document.createElement('div');
  box.id = 'proof-rm-box';
  box.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;';
  box.innerHTML = `<div style="background:#fff;border-radius:12px;padding:18px;width:min(420px,92vw);font:inherit;">
      <div style="font-weight:800;margin-bottom:6px;">Remove photos: ${esc(r.plot)} · ${esc(_tarikhDisplay(r.tarikh))}</div>
      <div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">The row will read No photo. The phone records are not changed, and Undo brings the photos back.</div>
      <textarea id="proof-rm-note" rows="3" placeholder="Remark: why these photos are not this work" style="width:100%;box-sizing:border-box;font:inherit;padding:8px;border:1px solid #cbd5e1;border-radius:8px;"></textarea>
      <div id="proof-rm-err" style="color:#b42318;font-size:12px;min-height:16px;margin-top:4px;"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px;">
        <button type="button" data-c="1" style="font:inherit;padding:7px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer;">Cancel</button>
        <button type="button" data-ok="1" style="font:inherit;font-weight:700;padding:7px 14px;border-radius:8px;border:0;background:#b42318;color:#fff;cursor:pointer;">Remove photos</button>
      </div></div>`;
  const close = () => box.remove();
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (e.target === box || (b && b.dataset.c)) return close();
    if (b && b.dataset.ok) {
      const note = box.querySelector('#proof-rm-note').value.trim();
      if (!note) { box.querySelector('#proof-rm-err').textContent = 'Write a remark first.'; return; }
      r.proofOff = { by: _wrSigner(), at: new Date().toISOString(), note };
      close();
      const viewer = document.getElementById('proof-viewer'); if (viewer) viewer.remove();
      renderRecords(); persistRecords();
    }
  });
  document.body.appendChild(box);
  box.querySelector('#proof-rm-note').focus();
  return false;
}
function restoreProofPhotos(id) {
  const r = (records || []).find((x) => x.id === id);
  if (!r || !r.proofOff) return;
  delete r.proofOff;
  renderRecords(); persistRecords();
}

function _trackCell(r) {
  const tr = Array.isArray(r._fieldTracks) ? r._fieldTracks : [];
  if (!tr.length) return '<span style="color:var(--text-faint);">—</span>';
  return tr.map((x) => {
    const far = x.m != null ? (x.m >= 1000 ? (x.m / 1000).toFixed(2) + ' km'
                                           : Math.round(x.m) + ' m') : '';
    const tip = [x.who, far, x.n ? x.n + ' fixes' : ''].filter(Boolean).join(' · ');
    /* The thumbnail is empty markup here and is filled in when the row comes
       into view — see _trackMinis. The line itself is not in this table's
       read (a month of walks is a million points), so it is fetched for the
       rows somebody actually looks at and no others. */
    return `<button type="button" class="trk-btn" onclick="openTrack(${x.id})"
             title="${esc(tip || t('rec.trackView'))}">
              <svg class="trk-mini is-empty" data-trk="${x.id}" viewBox="0 0 92 52"
                   aria-hidden="true"></svg>
              <span class="trk-far">${esc(far || t('rec.trackView'))}</span>
            </button>`;
  }).join('');
}

/* ══════════════════════════════════════════════════════════════
   THE WALK, DRAWN IN THE ROW

   A thumbnail of the route's own shape, so the list says at a glance whether
   the plot was covered or the phone sat in a pocket, instead of only how far
   it was. Clicking it opens the real map, as before.

   THE LINE IS NOT IN THE LIST'S READ, deliberately — loadFieldRecords takes
   the GPS summary and never gps_track, because this page reads a whole month
   and a walk is a thousand points. So the thumbnails are filled in lazily:
   a row that scrolls into view queues its id, the queue is fetched in ONE
   request a moment later, and what comes back is cached. A row nobody looks
   at costs nothing.

   No tiles. One Leaflet map per row would be a hundred tile requests on a
   table of fifty, which is slower than the thing it is trying to illustrate.
   ══════════════════════════════════════════════════════════════ */
const _trkCache = new Map();     // id → [[lng,lat], …] (simplified) or null
let _trkQueue = new Set();
let _trkTimer = null;
let _trkSeen = null;

/* Thin a walk down to the shape of it. A thumbnail 62 pixels wide cannot
   show a thousand fixes and does not need to; evenly spaced keeps the shape
   and the ends, which is what the eye reads. */
function _trkThin(pts, max) {
  if (!Array.isArray(pts) || pts.length <= max) return pts || [];
  const out = [], step = (pts.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(pts[Math.round(i * step)]);
  return out;
}

/* ── THE THUMBNAIL, ON THE SATELLITE ───────────────────────────────────────
   The same picture the expanded map gives — Google's imagery with the walk
   in red over it — but as ONE tile image rather than a Leaflet map. A map
   per row is a tile grid per row plus a library per row; a single <image>
   is one request the browser then caches, and plots repeat down the list so
   most rows after the first few cost nothing at all.

   WEB MERCATOR, because that is what the tile is. The earlier version
   stretched longitude and latitude straight onto the box, which is fine for
   a bare shape and wrong the moment there is a photograph behind it — the
   line would sit beside the rows it was walked down rather than on them.

   The zoom is the closest one where the whole walk still falls inside a
   single tile, so the imagery is as sharp as it can be without a second
   request. A walk that straddles a tile edge drops a zoom until it does not.
   The viewBox then crops that tile to the walk, which is why the thumbnail
   can be a wide rectangle while the tile is square. */
/* The floor is low on purpose. A record can cover several plots in one walk,
   and a wide track that straddles a tile edge has to keep backing off until
   it does not — stopping early would mean no picture at all for exactly the
   walks that most want looking at. */
const TRK_TILE = 256, TRK_ZMAX = 19, TRK_ZMIN = 4;
const TRK_W = 92, TRK_H = 52;
const _trkTileUrl = (x, y, z) => `https://mt1.google.com/vt/lyrs=s&x=${x}&y=${y}&z=${z}`;

function _trkWorld(lng, lat, z) {
  const n = TRK_TILE * Math.pow(2, z);
  const s = Math.max(-0.9999, Math.min(0.9999, Math.sin(lat * Math.PI / 180)));
  return [ (lng + 180) / 360 * n,
           (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n ];
}

/* The closest zoom at which every point of the walk is inside one tile. */
function _trkFit(pts) {
  for (let z = TRK_ZMAX; z >= TRK_ZMIN; z--) {
    const w = pts.map(p => _trkWorld(Number(p[0]), Number(p[1]), z));
    const xs = w.map(p => p[0]), ys = w.map(p => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const tx = Math.floor(((minX + maxX) / 2) / TRK_TILE);
    const ty = Math.floor(((minY + maxY) / 2) / TRK_TILE);
    const ox = tx * TRK_TILE, oy = ty * TRK_TILE;
    if (minX >= ox && maxX <= ox + TRK_TILE && minY >= oy && maxY <= oy + TRK_TILE) {
      return { z, tx, ty, pts: w.map(p => [p[0] - ox, p[1] - oy]),
               box: [minX - ox, minY - oy, maxX - ox, maxY - oy] };
    }
  }
  return null;
}

/* The walk with no imagery behind it: normalised to the box, one scale for
   both axes. The fallback for a track no single tile can hold. */
function _trkDrawBare(el, pts) {
  const W = TRK_W, H = TRK_H, PAD = 4;
  const xs = pts.map(p => Number(p[0])), ys = pts.map(p => Number(p[1]));
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = maxX - minX, spanY = maxY - minY;
  const span = Math.max(spanX, spanY);
  const k = span > 0 ? (Math.min(W, H) - PAD * 2) / span : 0;
  const ox = (W - spanX * k) / 2, oy = (H - spanY * k) / 2;
  const sx = (x) => ox + (x - minX) * k;
  const sy = (y) => H - (oy + (y - minY) * k);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + sx(Number(p[0])).toFixed(1)
                                        + ' ' + sy(Number(p[1])).toFixed(1)).join(' ');
  el.classList.remove('is-empty');
  el.setAttribute('viewBox', `0 0 ${W} ${H}`);
  el.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  el.innerHTML = `<path d="${d}" stroke="#f43f5e" stroke-width="1.6"></path>`;
}

const TRK_ASPECT = TRK_W / TRK_H;
/* A window centred on the walk. It is NOT pushed back inside the one tile:
   the picture is built from the neighbouring tiles as well (_trkLayers), so a
   walk near a tile edge keeps the same margin on every side. Pushing it back
   is what put the walks near the top or bottom of their thumbnails off-centre. */
function _trkCentred(fit, vw, vh) {
  const [bx0, by0, bx1, by1] = fit.box;
  return { vx: (bx0 + bx1) / 2 - vw / 2, vy: (by0 + by1) / 2 - vh / 2, vw, vh };
}
/* The picture behind the window: every tile it touches, each at its place on
   the map. The window is under 512 px, so two rings round the walk's own tile
   cover it. */
function _trkLayers(fit, win) {
  let out = '';
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const x0 = dx * TRK_TILE, y0 = dy * TRK_TILE;
    if (x0 + TRK_TILE < win.vx || x0 > win.vx + win.vw) continue;
    if (y0 + TRK_TILE < win.vy || y0 > win.vy + win.vh) continue;
    out += `<image href="${_trkTileUrl(fit.tx + dx, fit.ty + dy, fit.z)}" x="${x0}" y="${y0}" `
         + `width="${TRK_TILE}" height="${TRK_TILE}" preserveAspectRatio="none"></image>`;
  }
  return out;
}
function _trkPaintWin(el, fit, win) {
  const wk = Math.max(1, win.vw / 40);
  const d = fit.pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const a = fit.pts[0], b = fit.pts[fit.pts.length - 1];
  el.classList.remove('is-empty');
  el.setAttribute('viewBox', `${win.vx.toFixed(2)} ${win.vy.toFixed(2)} ${win.vw.toFixed(2)} ${win.vh.toFixed(2)}`);
  el.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  el.innerHTML = _trkLayers(fit, win)
    + `<path d="${d}" stroke="#ffffff" stroke-opacity=".75" stroke-width="${(wk * 2.1).toFixed(2)}"></path>`
    + `<path d="${d}" stroke="#f43f5e" stroke-width="${wk.toFixed(2)}"></path>`
    + `<circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="${(wk * 1.1).toFixed(2)}" fill="#ffffff"></circle>`
    + `<circle cx="${b[0].toFixed(1)}" cy="${b[1].toFixed(1)}" r="${(wk * 1.1).toFixed(2)}" fill="#f43f5e"></circle>`;
}

function _trkDraw(el, pts) {
  if (!el) return;
  const clean = (Array.isArray(pts) ? pts : []).filter(p =>
    Array.isArray(p) && isFinite(Number(p[0])) && isFinite(Number(p[1])));
  if (clean.length < 2) { el.classList.add('is-empty'); el.innerHTML = ''; return; }

  /* Every walk is fitted to the thumbnail, so each one looks the same size
     to the eye. No zoom holds it — a walk spanning the country, which is a GPS fault
     rather than a morning's work. The shape still draws, on the pale
     background, because "this track is wrong" is worth seeing and a blank
     cell says nothing at all. */
  const fit = _trkFit(clean);
  if (!fit) { _trkDrawBare(el, clean); return; }
  const [bx0, by0, bx1, by1] = fit.box;
  const PAD = 6;
  let vw = Math.max(bx1 - bx0, 1) + PAD * 2;
  let vh = Math.max(by1 - by0, 1) + PAD * 2;
  if (vw / vh < TRK_ASPECT) vw = vh * TRK_ASPECT; else vh = vw / TRK_ASPECT;
  _trkPaintWin(el, fit, _trkCentred(fit, vw, vh));
}

async function _trkFlush() {
  _trkTimer = null;
  const ids = [..._trkQueue].filter(id => !_trkCache.has(id));
  _trkQueue = new Set();
  if (!ids.length || !_supabase) { _trkPaint(); return; }
  try {
    const res = await _supabase.from('nops_maint_field_records')
      .select('id, gps_track').in('id', ids);
    if (res.error) throw res.error;
    (res.data || []).forEach(row => {
      _trkCache.set(row.id, _trkThin(Array.isArray(row.gps_track) ? row.gps_track : [], 48));
    });
  } catch (e) {
    // A read that failed leaves the hatched placeholder, which is honest:
    // nothing is drawn because nothing was read. Marked so it is not asked
    // for again on every scroll.
    console.warn('[track] preview read failed:', e.message || e);
    ids.forEach(id => { if (!_trkCache.has(id)) _trkCache.set(id, null); });
  }
  _trkPaint();
}

function _trkPaint() {
  document.querySelectorAll('.trk-mini[data-trk]').forEach(el => {
    const id = Number(el.dataset.trk);
    if (!_trkCache.has(id)) return;
    if (el.dataset.drawn === String(id)) return;
    el.dataset.drawn = String(id);
    _trkDraw(el, _trkCache.get(id));
  });
}

/* Called after every render of the record list. */
function _trackMinis() {
  if (typeof IntersectionObserver === 'undefined') {
    // No observer: draw whatever is already cached and leave the rest.
    _trkPaint();
    return;
  }
  if (!_trkSeen) {
    _trkSeen = new IntersectionObserver((entries) => {
      let queued = false;
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        _trkSeen.unobserve(en.target);
        const id = Number(en.target.dataset.trk);
        if (!id || _trkCache.has(id)) return;
        _trkQueue.add(id); queued = true;
      });
      if (queued && !_trkTimer) _trkTimer = setTimeout(_trkFlush, 120);
      _trkPaint();
    }, { rootMargin: '200px' });
  }
  document.querySelectorAll('.trk-mini[data-trk]').forEach(el => {
    if (_trkCache.has(Number(el.dataset.trk))) { _trkPaint(); return; }
    _trkSeen.observe(el);
  });
}

/* ══════════════════════════════════════════════════════════════
   AFTER AN UNSATISFIED VERDICT

   Two ticks, in the order the work actually happens: the auditor opens a case
   on Nelos, then the Field Conductor repairs the job and closes it.

   They are kept HERE, on the maintenance row, and not read back from Nelos.
   A Nelos case knows its plot and its subject; it does not know which of a
   month's four rounds of spraying on that plot it was opened against, and
   guessing would put a closed case against the wrong week's work. The tick is
   the link, made by the person who made the case.

   Neither is offered where it would mean nothing. Nelos Case only opens on a
   job the auditor failed — there is no case to raise on work that passed —
   and Done Repair only once a case exists, because closing a case nobody
   opened is not a state this system should be able to record. Both say why
   they are shut rather than being greyed out in silence.
══════════════════════════════════════════════════════════════ */
function _flagCell(r, field, on, why) {
  if (!on) {
    return `<span class="chk-btn chk-na" title="${esc(why)}">·</span>`;
  }
  const locked = _recLocked(r);
  return `<span class="chk-btn ${r[field] ? 'chk-on' : 'chk-off'}${locked ? ' chk-locked' : ''}"
           ${locked ? 'title="Checked — only an admin can change this"'
                    : `onclick="togRec(${r.id},'${field}')"`}>${r[field] ? '☑' : '☐'}</span>`;
}

/* "Round 2: Daconil 50gm" → 2 */
/* Which of the four Worker Record sheets a job belongs on. PAYROLL_TYPES
   already says it the other way round; this is that map inverted, built once
   rather than scanned on every row. */
const _PAYROLL_TYPE_BY_JENIS = Object.keys(PAYROLL_TYPES).reduce((acc, k) => {
  acc[PAYROLL_TYPES[k].jenis] = k;
  return acc;
}, {});

/* The field ticks names from the Payroll register (mjmnpayroll_workers); this
   page counts against its own maintenance worker list (nops_maint_workers).
   They are the same people and usually the same strings, but "Ali B. Hassan"
   and "Ali b Hassan" are one worker to everybody except a string comparison —
   and a tick that lands on a name with no column here drops that worker's
   capacity out of the totals silently. So match on letters and digits, and
   return the column's own spelling so what gets written is what this page
   counts. */
function _matchWorkerName(nursery, name, type) {
  const key = (x) => String(x == null ? '' : x).replace(/[^a-z0-9]/gi, '').toUpperCase();
  const want = key(name);
  if (!want) return null;
  /* The job's OWN list where the job is known: a name with no column on
     that sheet is not a tick that sheet can carry. */
  const list = type ? jobWorkers(nursery, type) : (workers[nursery] || []);
  const hit = list.find((w) => key(w) === want);
  if (hit) return hit;
  /* A NAME THE ROW USED TO HAVE. A phone record keeps the name of the day
     it was saved, so a worker renamed on the register since (Fauzan, now
     Muhamad Fauzan) is still that row: previous_names says so, and
     MJMMaintWorkers is the one resolver that reads it. */
  try {
    if (window.MJMMaintWorkers && Array.isArray(_registerRows) && _registerRows.length) {
      const now = MJMMaintWorkers.canonical(MJMMaintWorkers.index(_registerRows), name);
      const k2 = key(now);
      if (k2 && k2 !== want) return list.find((w) => key(w) === k2) || null;
    }
  } catch (_) {}
  return null;
}

/* All of these are shared/shared_maint_field.js's, named locally so the rest
   of this file reads as it did. The office's plot key and the shared one are
   the same comparison — letters and digits, upper case — so the two sides
   build the same keys. */
const _recRound      = MJMMaintField.recRound;
const _weekOfDate    = MJMMaintField.weekOfDate;
const _isoMonthLabel = MJMMaintField.isoMonthLabel;
const _fieldKey      = MJMMaintField.fieldKey;
const _chemKey       = MJMMaintField.chemKey;
const _fieldChemKey  = MJMMaintField.fieldChemKey;
const _fieldCredits  = MJMMaintField.credits;

/* Every field record for one (job, plot, round), summarised.

   This used to keep ONE record per job and treat any second as a correction
   of the first. That is wrong about how the work actually happens: three
   workers on B1 Round 1 Manuring each save their own record, and they are
   not corrections of one another, they are the same job. Two of them may
   even be on different days — the crew ran out of light and finished it the
   next morning — and both days are true.

   So the group is kept whole and asked three questions:

     dates    the distinct days it was worked, earliest first. One job done
              by three people on 1 Jul is "01 Jul 2026". The same job spread
              over the 1st and the 2nd is "01 & 02 Jul 2026", because the
              schedule asked for one job and it took two mornings.
     batches  every batch anybody ticked, each named once
     workers  everybody credited, each counted once, however many records
              their name appears on — three workers, three records, three
              ticks on the Worker Record, not nine

   qty stays latest-wins rather than becoming a sum. Three workers on one
   job each report the batches THEY ticked, and on a job they did together
   that is the same batch three times: adding them would treble the plot.
   Which of "they split it" and "they shared it" is true is not something
   this table can tell from the outside, and quantities here are piece-rate
   money, so it keeps the answer it has always given. */
/* The shared summary, plus the one thing only this page wants: the GPS walks.

   One job can be three workers and three tracks, and the Track Record cell
   offers each of them rather than picking one and calling it the answer. The
   LINE is not here: only the summary is read for the whole month, and the
   thousand points of a walk are fetched for the one record somebody opens.
   See _openTrack. */
function _fieldTracks(list) {
  return {
    tracks: list.filter((f) => f.gps_points > 0 || f.gps_distance_m != null)
                .sort((a, b) => (b.id || 0) - (a.id || 0))
                .map((f) => ({ id: f.id, m: f.gps_distance_m, n: f.gps_points,
                               who: (_fieldCredits(f) || [])[0] || '' }))
  };
}
function _summariseFieldGroup(list) {
  const g = MJMMaintField.summarise(list);
  return Object.assign(g, _fieldTracks(list));
}

/* The field's answer for each (job, plot, round) of one month, and beside it
   the same records filed by (job, plot, CHEMICAL). Why two indexes, and why
   the chemical is the better fact, is written out in shared_maint_field.js —
   the payroll module's salary claim builds the very same index from the very
   same records, which is what lets it price field work whether or not anybody
   has opened this screen for that month. */
function fieldRecordIndex(monthLbl) {
  return MJMMaintField.index(fieldRecords, monthLbl, _fieldTracks);
}

/* WHICH OF A ROUND GROUP'S RECORDS REALLY BELONG TO **THIS** ROW.

   The round key is (job, plot, ROUND) and says nothing about the chemical,
   which is fine while a round is one row — and the office's own U1 is not:
   `Round 1: Antracol 50gm + Bond 15mL` and `Round 1: Cyper 60mL + Bond 15mL`
   are TWO P & D rows of the same plot in the same week, so one field group
   answers for both of them. The office put their finger on it in a question
   — *"同一个工种 同一种药水 对吗"* — and the answer was no, the chemical was
   not being asked at all.

   On an UNCHECKED row that is what it has always done and is left alone:
   both rows are open, the office is still working the month, and a tick on
   the wrong one of two rows they are looking at is theirs to move. On a
   CHECKED row it is not — nobody is looking at it, and a worker walking in
   off the other round's record moves a settled piece-rate split.

   SO THE CHECKED ROW ASKS, AND IT IS STRICTLY A NARROWING: a record with no
   chemical on it has nothing to be matched on and keeps the round as its
   only route (the rule `index` already follows), and a row with no chemical
   asks nothing. Where both carry one they must agree, on `chemKey` — the
   round label off the front, then letters and digits — so `Round 1: Antracol
   50gm` and `Antracol 50gm` are one answer.

   ── AND IT IS ASKED ONLY WHERE THE ROUND CANNOT ANSWER ───────────────────

   The office settled the other half of it in two sentences. First that the
   name is not evidence: *"后面的药水名字不用一致 因为可能会被改"* — they
   edit it, so a row renamed after a record was made would stop matching and
   that worker would be credited by nothing. Then the exception: *"PxD要看
   药水"*.

   Both are true, and `ambiguous` is the one line that holds them together:
   it is the office's own rows that say which case this is. A round carrying
   ONE row is answered by the round, so the chemical is not asked and a
   rename cannot break it — which is every Manuring, Weeding and Interrow
   round. A round carrying TWO is P & D, where the chemical is the only
   thing that tells the insecticide row from the fungicide one, so it is
   asked and a rename there DOES break the link. That is the cost, it falls
   on P & D alone, and it is the office's own rule rather than a guess.

   DERIVED, never a test for the P & D job by name: the question is whether
   the round identifies the row, and a job that grows a second row per round
   next year is covered without anybody remembering this. */
function _chemMatched(row, list, ambiguous) {
  if (!ambiguous) return (list || []).slice();
  const want = _chemKey(row && row.racun);
  if (!want) return (list || []).slice();
  return (list || []).filter((f) => {
    const got = _chemKey(f.chemical);
    return !got || got === want;
  });
}

function applyFieldRecords(nursery, monthLbl) {
  const idx = fieldRecordIndex(monthLbl);
  const plots = NURSERY_PLOTS[nursery] || [];
  /* Which Worker Record sheets this pass touched, so only those are saved. */
  const touched = new Set();
  /* Names the field credited that have no column on this page — reported
     once at the end rather than dropped without a word. */
  const unmatched = new Set();

  /* A VERIFIED RECORD THAT FITS NO ROW GETS A ROW OF ITS OWN, even where the
     schedule carries the same Round. It used to be refused one there (one job
     on two rows), which left the work on no row at all -- the warning
     "verified in the field but matched no row", which the office does not
     want to see on any job in any nursery. Such a row is drawn RED on Work
     Records (`_recBesideRound`), and the office Checks, Edits or Deletes it. */

  /* Tick the workers the field said did the job.
   
     Provenance matters more than it looks. A tick put here is marked 'field',
     and only an empty cell or another 'field' tick is ever overwritten — so a
     conductor who corrects the sheet by hand keeps his correction, and a
     field record that is later deleted takes its own ticks with it and
     nobody else's. Ticks made on this page are 1, and stay 1. */
  const syncTicks = (rec, group) => {
    const type = _PAYROLL_TYPE_BY_JENIS[rec.jenis];
    if (!type) return;
    /* A CHECKED ROW TAKES A NAME IN AND NEVER LETS ONE GO — *"如果我check了
       还有工人的工作没被approved FC approved了 所有资料一模一样 除了地图 和
       员工 就给他进来就对了"*.

       It used to refuse outright, on the reasoning that a PAGE LOAD moving
       the piece-rate split under a row the office has agreed, with nobody
       acting and nothing saying so, is the same fault as the field writing
       over a full cell. THAT IS STILL TRUE OF A REMOVAL, and it is the half
       that is kept below.

       It was wrong about the ADDITION, and the office found the case: the
       conductor presses Verify on a second worker's record AFTER the row is
       checked, and everything on it is the same morning bar the walk and the
       person. Refused, that worker is credited by NOTHING — his record is
       verified, it reaches no tick, and his share of the plot is simply
       gone, with the row still looking complete. Letting him in is what
       would have happened had the conductor pressed Verify an hour earlier.

       WHAT IT COSTS, and the office has it in front of them: the plot is
       divided among the people ticked, so a fourth name takes the other
       three down a share. That is the RIGHT figure — it was overstated while
       he was missing — but it does move a row the office had settled.

       A row somebody corrected BY HAND is still left alone, checked or not:
       that is their answer and this is a page load. */
    const lockedRow = _recLocked(rec);
    const k = payrollKey(nursery, monthLbl, type);
    const store = payrollData[k] || (payrollData[k] = {});
    const cells = store[rec.id] || {};
    const byHand = Object.keys(cells).some((w) => cells[w] !== 'field');
    if (byHand) return;                       // somebody has answered already

    /* Everybody the whole group credits, not one record's worth. Three
       workers who each saved their own record for the same job are three
       ticks on one row, and a name on two of those records is still one
       tick — _summariseFieldGroup has already made the list distinct. */
    /* A RECORD THAT NAMES NO CREW CREDITS NOBODY WHEN ITS KEYER IS NOT A
       WORKER. With worked_by empty the name falls back to reported_by, which
       is right for a worker who records his own morning and wrong for a
       Field Conductor keying a job for the office: Lalu Aenal was credited
       on seven records over three months and the sheet warned about him
       each time. Asked of the register for EVERY keyer, not one name. */
    const keyers = new Set((group && group.keyers) || []);
    const names = ((group && group.workers) || []).filter((n) => !(keyers.has(n)
      && typeof _notAWorker === 'function' && _notAWorker(n)));

    const next = {};
    names.forEach((n) => {
      const col = _matchWorkerName(nursery, n, type);
      if (col) next[col] = 'field';
      else unmatched.add(n);
    });

    if (lockedRow) {
      /* ADD ONLY, and that asymmetry is the whole of what is left of the old
         refusal. A name the group no longer carries STAYS ticked: a settled
         row must not lose a worker to a record being deleted, unverified
         again or paired elsewhere — nobody acted, and the office agreed that
         row with him on it. */
      const merged = Object.assign({}, cells);
      let added = 0;
      Object.keys(next).forEach((col) => {
        if (!merged[col]) { merged[col] = 'field'; added++; }
      });
      if (!added) return;
      store[rec.id] = merged;
      touched.add(type);
      return;
    }
    // Nothing to say and nothing was said before: leave the row alone.
    if (!Object.keys(next).length && !Object.keys(cells).length) return;
    if (Object.keys(next).length) store[rec.id] = next;
    else delete store[rec.id];
    touched.add(type);
  };

  /* Which of the field's groups actually found a row here. Whatever is left
     over at the end is verified work that reached the office and attached to
     nothing — no date, no batch, no tick — and used to do so in silence. */
  const usedKeys = new Set();

  /* How many office rows on this sheet carry each chemical, per job and plot.
     The chemical fallback below is used ONLY where this says one: two rows
     with the same chemical on the same plot cannot tell which of them a
     record belongs to, and guessing would put a worker's capacity on the
     wrong round. Ambiguous stays unpaired, and unpaired is reported. */
  const chemRows = {};
  records.forEach(r => {
    if (!plots.includes(r.plot)) return;
    const c = _fieldChemKey(r.jenis, r.plot, r.racun);
    chemRows[c] = (chemRows[c] || 0) + 1;
  });

  /* HOW MANY ROWS SHARE ONE ROUND, which is what decides whether the round
     identifies a row at all. One is Manuring, Weeding and Interrow, where
     the chemical is a label the office may rename freely. Two is P & D.
     `_chemMatched` reads this and nothing else — see the note on it. */
  const roundRows = {};
  records.forEach(r => {
    if (!plots.includes(r.plot)) return;
    const w = MJMMaintField.rowWeek(r);
    if (!w) return;
    const k = _fieldKey(r.jenis, r.plot, w);
    roundRows[k] = (roundRows[k] || 0) + 1;
  });

  records.forEach(r => {
    if (!plots.includes(r.plot)) return;
    // A month's field records fill that month's rows and no other.
    if (!_recInMonth(r, monthLbl)) return;
    // The slot's week, not the label — see MJMMaintField.srcWeek.
    const week = MJMMaintField.rowWeek(r);
    let key = week ? _fieldKey(r.jenis, r.plot, week) : null;

    /* A CHECKED ROW IS SETTLED, AND EXACTLY TWO THINGS STILL REACH IT: the
       worker and his walk — *"除了地图 和 员工 就给他进来就对了"*. The
       office's own sentence and what the addition costs are in syncTicks.

       THREE THINGS DO NOT reach it, and each is a way a settled row would
       otherwise move under somebody:

         · THE ROUND ROUTE ONLY, never the chemical fallback. That one is
           guarded by usedKeys and is first come, so a checked row joining
           the queue would take a group an unchecked row has been taking
           since the day it was written. A ROUND key cannot steal from
           anybody — idx[key] is a plain lookup, guarded by nothing — so
           adding it to usedKeys only stops the group being reported as
           unpaired, which is now the truth about it.
         · NO DATE AND NO BATCH. A checked row has both, and the field only
           ever fills an EMPTY cell, so refusing them changes nothing today.
           It is written out rather than left to that guard because the
           office asked for the worker and the map and named nothing else.
         · NOTHING IS TAKEN AWAY. No group found is not a reason to strip a
           settled row of its links, its ticks or its track: those belong to
           the records it was agreed with. */
    if (r.checked) {
      const gc = key ? idx[key] : null;
      if (!gc) return;
      /* …and where the round does NOT identify the row — two rows share it,
         which is P & D — the chemical has to agree as well. Where one row
         has the round to itself the chemical is not asked, so the office
         renaming it cannot cost a worker his tick. See _chemMatched. */
      const mine = _chemMatched(r, gc.list, (roundRows[key] || 0) > 1);
      if (!mine.length) return;
      const g2 = mine.length === (gc.list || []).length ? gc : _summariseFieldGroup(mine);
      usedKeys.add(key);
      r._fieldIds = g2.ids.slice();
      r._fieldTracks = (g2.tracks || []).slice();
      syncTicks(r, g2);
      return;
    }

    let g = key ? idx[key] : null;
    /* The round did not find it. Try the chemical — the office scheduled
       this exact spray on this exact plot, and the only thing the two sides
       disagree about is what to call the round. */
    if (!g) {
      const ck = _fieldChemKey(r.jenis, r.plot, r.racun);
      if (_chemKey(r.racun) && chemRows[ck] === 1) {
        const byChem = idx.__byChem || {};
        if (byChem[ck] && !usedKeys.has(ck)) { g = byChem[ck]; key = ck; }
      }
    }
    if (g) usedKeys.add(key);
    if (!g) {
      /* The LINKS go, because they point at field records that are no longer
         there — deleted, unverified again, or a month the screen has moved
         past — and a verdict pointing at nothing is worse than none.

         THE VALUES STAY. A date, a batch or a quantity that is in the cell is
         an answer somebody is reading, and this page does not take an answer
         back. Blanking them is how a date the office had corrected went empty
         and then filled itself in again with the field's. */
      delete r._fromFieldDate;
      delete r._fromFieldBatch;
      delete r._fromFieldQty;
      delete r._fieldDates;
      delete r._fieldIds;
      delete r._fieldTracks;
      syncTicks(r, null);
      return;
    }
    /* Which field records this row is showing, so the Audit column can find
       their verdicts — the auditor files against a field record's id, not
       this page's, and one job can be several records. Cleared above when the
       link goes, so an unverified or deleted record cannot leave a verdict
       pointing at nothing. */
    r._fieldIds = g.ids.slice();
    // The walks on those records, for the Track Record column.
    r._fieldTracks = (g.tracks || []).slice();
    /* THE FIELD FILLS AN EMPTY CELL. IT NEVER WRITES OVER A FULL ONE.

       It used to keep ownership of a cell it had filled — _fromFieldDate on
       the row meant "mine, I may write it again" — so a date the office
       corrected was put back to the field's on the very next sync, every time
       the page loaded, with nothing said. The office typed 27, the worker's
       record said 19, and 19 won for ever.

       A worker's date is a first answer, not the last word. Once it is on the
       screen anybody may correct it, and the correction is the answer. If the
       worker's own record is later fixed, the office can take the new date by
       clearing the cell — an empty cell is still a question, and the field
       still answers it — unless the office cleared it ON PURPOSE, which
       _tarikhByHand records, because an empty cell somebody emptied is their
       answer too. */
    if (!r._tarikhByHand && (!r.tarikh || r.tarikh === '-')) {
      /* tarikh stays ONE date — the earliest. Everything downstream reads it
         as a date and would choke on a list: the month timeline, the Worker
         Record, the filter box, the Auditor Portal's own copy of this row.
         The days beyond the first ride alongside in _fieldDates, which only
         the cell below looks at. */
      r.tarikh = g.dates[0] || '-';
      r._fieldDates = g.dates.slice();
      r._fromFieldDate = 1;
    } else {
      // Somebody keyed this date by hand. Their answer stands alone; showing
      // the field's other days beside it would be this page arguing with them.
      delete r._fieldDates;
    }
    if (g.batches.length && !r._batchByHand && !String(r.batch || '').trim()) {
      r.batch = g.batches.join(', ');
      r._fromFieldBatch = 1;
    }
    /* THE QUANTITY IS NOT TAKEN FROM THE PHONE, and it used to be.

       The field record carries one — the phone has no quantity box, and it
       sends a figure all the same: what the conductor ticks is WHICH
       BATCHES are standing, and the read-only number beside them is
       `shared_plot_batch_balance`, the Movement Report balance of exactly
       those batches as at the day the record was SAVED. That filled an
       empty cell here, and the office asked for it out in one line:
       *"link的capacity完全不要管手机送进来的，我要link这个summary report"*.

       THREE REASONS IT WAS THE WRONG FIGURE, and the first is the one that
       cost money:

         · the phone's view counts NEITHER CULLING — `plotBatches.js` says
           so in its own words — so a plot 2nd culled read high by exactly
           the culling, against the report the office reconciles with;
         · it is as at the day the record was SAVED, not as at the WORK
           DATE, so a sale or a 3rd culling in between left the cell
           holding a figure no report on any screen agrees with;
         · nobody keyed it, and for a month this page called it the
           office's own answer.

       The DATE and the BATCHES above are still taken, because those are
       what a conductor standing in the plot actually observed, and the
       batch cell is what this page then asks the report about. The figure
       is the report's answer and nothing else's. `dropPhoneQty()` takes
       the ones already written back off. */
    syncTicks(r, g);
  });

  /* A RECORD WHOSE WEEK FOUND NO ROW GOES ON THE ROW LABELLED WITH ITS ROUND.
     The office: N12 P & D on 10 Nov is week 2, and the schedule has its
     "Round 2: Antracol" row slotted in another week, so the week found
     nothing and the verified work was on no row at all — not on Approved,
     so nobody could Check it. It goes on that row: one row of this month,
     plot and job with that Round (and the same chemical where two rows
     share the round). MJMMaintField.labelPairs is the rule, and the salary
     claim asks the same one. A checked row takes the worker in and nothing
     else, exactly as on the week route. */
  {
    const taken = new Set();
    records.forEach(r => { if (_recInMonth(r, monthLbl)) (r._fieldIds || []).forEach(id => taken.add(String(id))); });
    const cand = records.filter(r => plots.includes(r.plot) && _recInMonth(r, monthLbl));
    MJMMaintField.labelPairs(cand, idx, usedKeys, monthLbl, taken).forEach(({ row: r, list }) => {
      const have = new Set((r._fieldIds || []).map(String));
      const prior = (fieldRecords || []).filter(f => have.has(String(f.id)));
      const g = _summariseFieldGroup(prior.concat(list));
      r._fieldIds = g.ids.slice();
      r._fieldTracks = (g.tracks || []).slice();
      if (!r.checked) {
        if (!r._tarikhByHand && (!r.tarikh || r.tarikh === '-')) {
          r.tarikh = g.dates[0] || '-';
          r._fieldDates = g.dates.slice();
          r._fromFieldDate = 1;
        }
        if (g.batches.length && !r._batchByHand && !String(r.batch || '').trim()) {
          r.batch = g.batches.join(', ');
          r._fromFieldBatch = 1;
        }
      }
      syncTicks(r, g);
    });
  }

  /* Save only the sheets that changed, and only if something did — this runs
     on every schedule sync and an unconditional write would be four upserts a
     minute for nothing. */
  touched.forEach((type) => persistPayroll(nursery, monthLbl, type));
  if (touched.size) renderPayroll();

  /* Somebody the field credited who has no column on this sheet.

     This used to be a console warning and nothing else, which was tolerable
     while the field only ever credited names a conductor had typed. It is not
     any more: a worker recording their own morning IS the credit now, so a
     name that does not match a column is that worker's share of the plot
     going missing — quietly, from a piece-rate sheet, with the row still
     looking complete. It gets said on the screen where the consequence is.

     Usually a spelling that differs by more than punctuation, or somebody
     whose register row is not a general worker of this nursery. */
  /* VERIFIED WORK THAT PAIRED WITH NOTHING.
     Three things do this, and every one of them was silent:

       · the round disagrees — the office has the job on "Round 2:" and the
         phone recorded it while its week board showed another week
       · the office row's chemical carries no "Round N:" at all, so there is
         nothing to pair with
       · the office has no row for that job on that plot this month

     A fourth is deliberate and not reported: a row somebody has CHECKED is
     skipped by the loop above, because Checked means the office has settled
     it and a later sync must not move it.

     Worth saying out loud, because the symptom is a row that looks exactly
     like work nobody has done — while a worker has done it, a conductor has
     signed it off, and neither of them can tell. */
  const unpaired = [];
  let addedRows = 0;
  const coveredKeys = _checkedRoundKeys(monthLbl);
  Object.keys(idx).forEach((k) => {
    if (k === '__byChem' || usedKeys.has(k)) return;
    /* A round already checked has its work on record: the same morning sent
       again is not a second unpaired job. See _checkedRoundKeys. */
    if (coveredKeys.has(k)) return;
    const g = idx[k];
    /* Consumed through the chemical rather than the round: the record DID
       reach a row, just not by the key it is filed under here. Reporting it
       as lost would be this page complaining about work it has in hand. */
    const f0 = (g.list || [])[0];
    if (f0 && usedKeys.has(_fieldChemKey(f0.jenis || _FIELD_JENIS[f0.work_type],
                                         f0.plot_name, f0.chemical))) return;
    const f = (g.list || [])[0];
    if (!f || !plots.includes(String(f.plot_name || '').trim().toUpperCase())) return;
    /* VERIFIED IS APPROVED, SO IT GETS A ROW OF ITS OWN. The office: "我
       checked了代表我approve了 就是要给钱". Making them tick the round on the
       schedule and sync again was a second approval of work already
       approved. So the record becomes a row of this month, the same shape a
       row keyed by hand is (no _src, so no schedule sync ever takes it
       away), carrying the round in its chemical so it pairs with this
       record on every later sync, and its workers ticked by syncTicks. It
       then waits on Checked like every other row, and Checked pays it. */
    const fj = f.jenis || _FIELD_JENIS[f.work_type];
    const wk = String(k).split('||')[2] || (f.week_no || _weekOfDate(f.work_date));
    const plotName = plots.find(p => MJMMaintField.plotKey(p) === MJMMaintField.plotKey(f.plot_name));
    if (fj && plotName && /^[0-9]+$/.test(String(wk))) {
      const chem = String(f.chemical || '').trim();
      const row = {
        id: Date.now() + Math.floor(Math.random() * 1000) + records.length,
        _month: monthLbl, _fromFieldRow: 1,
        tarikh: (g.dates && g.dates[0]) || '-',
        jenis: fj,
        racun: `Round ${wk}: ` + (chem || jenisLabel(fj)),
        plot: plotName,
        batch: (g.batches || []).join(', '),
        qty: null, carlos: 0, gaia: 0, remark: ''
      };
      if (g.dates && g.dates.length > 1) row._fieldDates = g.dates.slice();
      row._fromFieldDate = 1;
      if (row.batch) row._fromFieldBatch = 1;
      row._fieldIds = (g.ids || []).slice();
      row._fieldTracks = (g.tracks || []).slice();
      records.push(row);
      usedKeys.add(k);
      syncTicks(row, g);
      addedRows++;
      return;
    }
    unpaired.push(`${f.plot_name} ${jenisLabel(f.jenis)} `
      + `(${t('pay.roundN', { n: f.week_no || _weekOfDate(f.work_date) })})`);
  });
  if (addedRows) {
    touched.forEach((type) => persistPayroll(nursery, monthLbl, type));
    try { persistRecords(); } catch (_) {}
  }
  _fieldUnpaired[`${nursery}_${monthLbl}`] = [...new Set(unpaired)].sort();

  _fieldUnmatched[`${nursery}_${monthLbl}`] = [...unmatched].sort();
  if (unmatched.size) {
    console.warn('[maint] the field credited work to names with no column on '
      + 'this nursery\'s Worker Record, so their capacity is not counted:',
      [...unmatched].join(', '));
    try { renderPayroll(); } catch (_) {}
  }
}

/* ── WHICH ROUND THIS IS ─────────────────────────────────────────────────
   The number is the position among the weeks the schedule ACTUALLY uses, not
   the week it lands in. Weeks 1 and 3 ticked is Round 1 and Round 2; weeks 2
   and 3 is also Round 1 and Round 2; weeks 1, 2 and 4 is three rounds. A
   nursery that sprays twice a month has a first round and a second one, and
   calling the second "Round 3" because of where it falls in the calendar is
   a number nobody in the field uses.

   THE WEEK HAS NOT GONE ANYWHERE. It is in the slot on every generated row —
   pd|W3|P|B1, ir|2|0|B1 — which nothing on this screen can edit, and that is
   what the payroll pairs a field record against, through
   MJMMaintField.srcWeek(). The label and the week used to be one number and
   are now two questions; anything wanting the week asks the slot.

   A week counts as used when ANY plot of the nursery has something ticked in
   it. A column the schedule draws but nobody filled is not a round. */
function roundMaps(n, m, s) {
  const plots = NURSERY_PLOTS[n] || [];
  const num = (k) => parseInt(String(k).replace(/[^0-9]/g, ''), 10) || 0;
  /* PER PLOT, not per nursery. A round belongs to the plot it is walked on:
     B1 ticked in weeks 1 and 3 has two rounds whatever its neighbours do,
     and numbering it off the nursery would hand B1 a "Round 3" again the
     moment some other plot was ticked in week 2. */
  const blank = () => plots.reduce((o, p) => { o[p] = []; return o; }, {});
  const pd = blank(), mn = blank(), wd = blank(), ir = blank();

  weekKeys(n, m, 'W').forEach(w => {
    const c = (s.pdConfig || {})[w] || {};
    plots.forEach(p => {
      if ((s.pd?.[w]?.[p]?.P && c.P !== '\u2014') || (s.pd?.[w]?.[p]?.D && c.D !== '\u2014')) pd[p].push(num(w));
    });
  });
  (s.manuringConfig || []).forEach((round, ri) => {
    plots.forEach(p => { if (round.some((c, ci) => s.manuring?.[p]?.[ri]?.[ci])) mn[p].push(ri + 1); });
  });
  weekKeys(n, m, 'R').forEach(r => {
    plots.forEach(p => { if (s.weeding?.[p]?.[r]) wd[p].push(num(r)); });
  });
  (s.interrowConfig || []).forEach((round, ri) => {
    plots.forEach(p => { if (round.some((c, ci) => s.interrow?.[p]?.[ri]?.[ci])) ir[p].push(ri + 1); });
  });

  /* Each plot's used weeks, in order, numbered from one. A plot with nothing
     ticked keeps the week as its number, so a schedule being filled in for
     the first time still labels its rows while it is half done. */
  const rank = (byPlot) => {
    const out = {};
    plots.forEach(p => {
      const used = [...new Set(byPlot[p])].filter(Boolean).sort((a, b) => a - b);
      const map = {};
      if (used.length) used.forEach((w, i) => { map[w] = i + 1; });
      else [1, 2, 3, 4].forEach(w => { map[w] = w; });
      out[p] = map;
    });
    /* A -R plot given its parent's rounds (seedReplantRounds) is doing the
       PARENT's round, so it carries the parent's number: U6-R joining in
       week 4 is doing U6's Round 4, not its own Round 1. Only for a week the
       parent has; a round ticked on the -R plot alone keeps its own count. */
    plots.forEach(p => {
      if (!(s.replantSeeded || {})[p]) return;
      const parent = String(p).replace(/-R\d*$/i, '');
      const pm = out[parent];
      if (!pm || parent === p) return;
      [...new Set(byPlot[p])].forEach(w => { if (pm[w]) out[p][w] = pm[w]; });
    });
    return { get: (plot, week) => ((out[plot] || {})[week]) || week };
  };
  return { pd: rank(pd), mn: rank(mn), wd: rank(wd), ir: rank(ir), num };
}

/* THE ROUND ON A RECORD SOMEBODY ADDS BY HAND.

   An extra pass is the next round after the ones already there: a plot with
   two scheduled interrow rounds gets Round 3, and a second extra gets Round
   4. Counted off the rows this plot and job already hold, scheduled and
   hand-added alike, because that is the list the person is looking at when
   they call it another round.

   Only when they have not said which themselves — "Round 5: ..." typed out
   in full is somebody telling the system, and it stands. */
function nextRoundFor(jenis, plot) {
  const key = (v) => String(v == null ? '' : v).trim().toUpperCase();
  let top = 0;
  (records || []).forEach(r => {
    if (r.jenis !== jenis || key(r.plot) !== key(plot)) return;
    const n = MJMMaintField.recRound(r.racun);
    if (n > top) top = n;
  });
  return top + 1;
}

/* ── A -R PLOT THAT APPEARS MID-MONTH TAKES ITS PARENT'S ROUNDS FROM THAT DAY ──
   A 3rd-culling transfer makes a -R plot halfway through a month, and the
   month's schedule was drawn before it existed — so the workers who sprayed
   it had no row to be recorded against. The office set the rule in one
   example: *"plot U6 要用antracol做round 4 的pnd，u6-R在round 4 和round 3
   之间出现，那u6-R就默认要做round 4 pnd using antracol，其他工作也一样"*.

   So for every -R plot standing in this nursery this month, every round of
   every job whose week STARTS on or after the day the plot appeared (its
   first Cull3_Transfer in) is ticked exactly as its parent plot is ticked —
   same chemical, because the chemical belongs to the round. A -R plot that
   was already there when the month began takes the whole month.

   THE DEFAULT, NEVER A RULE OVER SOMEBODY. It runs once per -R plot per
   month (`replantSeeded`, saved with the schedule), so a tick the office
   takes off stays off. A -R plot somebody has already ticked by hand is left
   alone and marked. A parent with nothing ticked yet seeds nothing and is
   asked again next time, rather than marking the plot done over an empty
   schedule.

   It writes the SCHEDULE DRAFT, the same as ticking a box does, and does NOT
   publish: what the phones see changes when somebody presses Save Schedule,
   and the notice above the schedule says which plots are waiting for it. */
let _replantJoined = {};   // 'n|m' -> [{ plot, parent, day }]
/* Seeded in THIS page load and not yet published. The page syncs more than
   once per load, and the second run finds the plot already seeded (done) -
   which hid the notice before anybody had pressed Save Schedule. */
let _replantUnsent = new Set();   // 'n|m|plot'
/* NOVEMBER 2026 ON, AND NOT A MONTH BEFORE. October was Checked row by row
   before either rule existed, and the office asked for it to stay exactly as
   it was signed - so neither the -R seeding nor the Include / Exclude balance
   choice reaches a month before this one. */
const REPLANT_RULE_FROM = 2026 * 12 + 10;   // Nov 2026
function _replantRuleOn(m) {
  const mm = /^([A-Za-z]{3})\s+(\d{4})$/.exec(String(m || '').trim());
  if (!mm) return false;
  const mi = MONTH_ABBR.findIndex(x => x.toLowerCase() === mm[1].toLowerCase());
  return mi >= 0 && (+mm[2]) * 12 + mi >= REPLANT_RULE_FROM;
}
function _replantParent(plot) {
  return String(plot || '').split('#')[0].trim().replace(/-R\d*$/i, '');
}
function _isReplantPlot(p) { return /-R\d*$/i.test(String(p || '').split('#')[0].trim()); }

/* The first and last day of a schedule month, as the rest of this file
   reads them. One copy, because seedReplantRounds and the record sync both
   ask and a month that starts on two different days is two schedules. */
function _monthBounds(m) {
  const mm = /^([A-Za-z]{3})\s+(\d{4})$/.exec(String(m || '').trim());
  if (!mm) return null;
  const mi = MONTH_ABBR.findIndex(x => x.toLowerCase() === mm[1].toLowerCase());
  if (mi < 0) return null;
  const y = +mm[2];
  return { y, mi, start: Date.UTC(y, mi, 1), end: Date.UTC(y, mi + 1, 0) };
}

/* ── A -R PLOT WITH NOTHING IN IT IS NOT ON THE SCHEDULE ─────────────────

   The office, over PLOT N3-R drawn with ten tasks, batch 241 linked against
   it and every quantity reading 0: *"没有东西的R plot不要出现"*.

   They are right, and the ten rows were this page's own doing. A -R plot
   joins the schedule on ONE test — it has had a Cull3_Transfer in by the
   end of the month (see seedReplantRounds) — and that test answers yes for
   ever afterwards, whatever became of the seedlings. A plot that took a
   transfer and has since been emptied therefore went on being given its
   parent's rounds every month, and the ten rows it drew are ten jobs
   nobody is going to do on ground with nothing standing on it.

   So the test is what the plot HOLDS, not what once arrived: the Summary
   Report's own closing balance for that plot as at the end of the month,
   which is the figure the rows would have been worked at anyway.

   IT FAILS OPEN. With the ledger not loaded this answers null and nothing
   is dropped — a plot missing because a read was slow is far worse than a
   plot too many, and the sync runs again the moment the figures land.

   NOTHING IS DELETED and nothing is un-ticked. The schedule keeps whatever
   it holds, so a -R plot that takes a second transfer next month draws its
   rows again by itself; what stops is the GENERATING of rows against it,
   and a row somebody keyed BY HAND on such a plot is never the schedule's
   to take away (it carries no `_src`, so `kept` keeps it). */
function _replantEmpty(plot, m) {
  if (!_isReplantPlot(plot)) return false;
  if (!window.PlotMovement || !PlotMovement.ready()) return false;
  const b = _monthBounds(m);
  if (!b) return false;
  const endISO = new Date(b.end).toISOString().slice(0, 10);
  let link = null;
  try { link = PlotMovement.linkedQty(plot, '', endISO, {}); } catch (_) { return false; }
  // No movement at all on it, or everything that arrived has gone again.
  return !link || Number(link.qty || 0) <= 0;
}

function seedReplantRounds(n, m) {
  if (!window.PlotMovement || !PlotMovement.ready() || !NURSERY_PLOTS[n]) return false;
  if (!_replantRuleOn(m)) return false;
  const isR = _isReplantPlot;
  const b = _monthBounds(m);
  if (!b) return false;
  const monthStart = b.start, monthEnd = b.end;

  // When each -R plot first received seedlings.
  const firstIn = {};
  (PlotMovement.events() || []).forEach(ev => {
    if (ev.type !== 'Cull3_Transfer_In') return;
    if (firstIn[ev.plotKey] == null || ev.ms < firstIn[ev.plotKey]) firstIn[ev.plotKey] = ev.ms;
  });
  const pk = PlotMovement.plotKey;

  /* A -R plot Seedling Stock files under this nursery, and that has had a
     transfer in by the end of the month, belongs on the schedule even before
     anybody has keyed its capacity — otherwise there is nowhere to seed. */
  const have = new Set(NURSERY_PLOTS[n].map(pk));
  Object.keys(stockPlots || {}).forEach(stockName => {
    if (schedKey(stockName) !== n) return;
    (stockPlots[stockName] || []).forEach(p => {
      const k = pk(p);
      if (!isR(p) || have.has(k) || firstIn[k] == null || firstIn[k] > monthEnd) return;
      // Something arrived once; this asks whether any of it is still there.
      if (_replantEmpty(p, m)) return;
      NURSERY_PLOTS[n].push(p); have.add(k);
    });
  });
  try { _sortNurseryPlots(); } catch (_) {}

  const s = getState(n, m);
  if (!s) return false;
  s.replantSeeded = s.replantSeeded || {};
  const joined = [];
  let changed = false;
  const anyTick = (plot) =>
    Object.values(s.pd || {}).some(w => w && w[plot] && (w[plot].P || w[plot].D))
    || ((s.manuring || {})[plot] || []).some(r => (r || []).some(Boolean))
    || Object.values((s.weeding || {})[plot] || {}).some(Boolean)
    || ((s.interrow || {})[plot] || []).some(r => (r || []).some(Boolean));

  NURSERY_PLOTS[n].forEach(rp => {
    if (!isR(rp)) return;
    const at = firstIn[pk(rp)];
    if (at == null || at > monthEnd) return;
    if (_replantEmpty(rp, m)) return;   // nothing standing — no rounds to give it
    const parent = NURSERY_PLOTS[n].find(p => pk(p) === pk(_replantParent(rp)));
    if (!parent) return;
    const day = at < monthStart ? 1 : new Date(at).getUTCDate();
    if (s.replantSeeded[rp]) { joined.push({ plot: rp, parent, day, done: true }); return; }
    if (anyTick(rp)) { s.replantSeeded[rp] = 1; changed = true; return; }   // ticked by hand
    if (!anyTick(parent)) return;                                         // nothing to copy yet
    const from = (kind) => weeksOf(n, m, kind).filter(w => w.from >= day).map(w => w.slot);
    from('pd').forEach(slot => {
      const w = 'W' + (slot + 1);
      const src = s.pd && s.pd[w] && s.pd[w][parent];
      if (src && (src.P || src.D)) { s.pd[w][rp] = { P: !!src.P, D: !!src.D }; }
    });
    ['manuring', 'interrow'].forEach(kind => {
      const rows = (s[kind] || {})[parent];
      if (!Array.isArray(rows)) return;
      const mine = Array.isArray(s[kind][rp]) ? s[kind][rp] : rows.map(r => (r || []).map(() => false));
      from(kind).forEach(slot => { if (Array.isArray(rows[slot])) mine[slot] = rows[slot].slice(); });
      s[kind][rp] = mine;
    });
    from('weeding').forEach(slot => {
      const r = 'R' + (slot + 1);
      if (s.weeding && s.weeding[parent] && s.weeding[parent][r]) {
        (s.weeding[rp] = s.weeding[rp] || {})[r] = true;
      }
    });
    s.replantSeeded[rp] = 1;
    changed = true;
    _replantUnsent.add(`${n}|${m}|${rp}`);
    joined.push({ plot: rp, parent, day, done: false });
  });
  _replantJoined[`${n}|${m}`] = joined;
  if (changed) persistState(n, m);
  return changed;
}

/* Says which -R plots took their parent's rounds this month, and that the
   phones see them once the schedule is saved. Drawn beside the carry
   notice, for the nursery and month on screen. */
function updateReplantNotice() {
  const box = document.getElementById('replant-notice');
  if (!box) return;
  const nm = `${getNursery()}|${getMonth()}`;
  const list = (_replantJoined[nm] || []).filter(j => !j.done || _replantUnsent.has(`${nm}|${j.plot}`));
  if (!list.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
  box.style.display = '';
  box.innerHTML = '➕ ' + list.map(j => t('replant.joined')
      .replace('{r}', `<b>${esc(j.plot)}</b>`).replace('{p}', `<b>${esc(j.parent)}</b>`)
      .replace('{d}', j.day)).join('<br>➕ ')
    + `<br><span style="font-weight:600;">${t('replant.save')}</span>`;
}

/* Auto-sync: silently regenerate records from current schedule (no confirm, no alert) */
function autoSyncRecords() {
  /* A -R plot that appeared this month is given its parent's remaining rounds
     first, so the rows built below include it — see seedReplantRounds. */
  let seeded = false;
  try {
    Object.keys(NURSERY_PLOTS).forEach(k => { if (seedReplantRounds(k, getMonth())) seeded = true; });
  } catch (e) { console.warn('[maint] -R plots were not given their rounds:', e); }
  if (seeded) { try { renderAll(); } catch (_) {} }
  try { updateReplantNotice(); } catch (_) {}
  const n=getNursery(), m=getMonth(), s=getState(n,m), cfg=s.pdConfig;
  /* A -R PLOT WITH NOTHING STANDING GENERATES NOTHING — see _replantEmpty.
     Filtered HERE and not out of NURSERY_PLOTS, because that list is what
     the capacity grid, the Setting page and `ours` below are all built
     from: narrowing it would take the plot off screens nobody asked about
     and would orphan rows somebody keyed by hand. Left out of this one
     loop, the rows it used to draw are simply not rebuilt — and `kept`
     drops them, because a generated row that has lost its tick goes while
     a hand-keyed one (no `_src`) never does. */
  const plots=NURSERY_PLOTS[n].filter(p => !_replantEmpty(p, m));
  const R=roundMaps(n,m,s);
  const newRecs=[]; let id=Date.now();

  weekKeys(n, m, 'W').forEach(w=>{
    const c=cfg[w];
    plots.forEach(plot=>{
      if (s.pd[w]?.[plot]?.P && c.P!=='—') {
        const pStick = c.P_sticker && c.P_sticker !== '—' ? ` + ${c.P_sticker} ${c.P_sticker_dose}${c.P_sticker_unit}` : '';
        newRecs.push({id:id++, _month:m, tarikh:'-', jenis:'Penyemburan racun kulat dan serangga',
          racun:`Round ${R.pd.get(plot, R.num(w))}: ${c.P} ${c.P_dose}${c.P_unit}${pStick}`,
          _src:`pd|${w}|P|${plot}`,
          plot, batch:'', qty:null, carlos:0, gaia:0, remark:''});
      }
      if (s.pd[w]?.[plot]?.D && c.D!=='—') {
        const dStick = c.D_sticker && c.D_sticker !== '—' ? ` + ${c.D_sticker} ${c.D_sticker_dose}${c.D_sticker_unit}` : '';
        newRecs.push({id:id++, _month:m, tarikh:'-', jenis:'Penyemburan racun kulat dan serangga',
          racun:`Round ${R.pd.get(plot, R.num(w))}: ${c.D} ${c.D_dose}${c.D_unit}${dStick}`,
          _src:`pd|${w}|D|${plot}`,
          plot, batch:'', qty:null, carlos:0, gaia:0, remark:''});
      }
    });
  });
  s.manuringConfig.forEach((round, ri) => {
    round.forEach((c, ci) => {
      plots.filter(p=>s.manuring[p]?.[ri]?.[ci]).forEach(plot => {
        newRecs.push({id:id++, _month:m, tarikh:'-', jenis:'Membaja',
          racun:`Round ${R.mn.get(plot, ri+1)}: ${c.name} ${c.dose}${c.unit}`,
          _src:`mn|${ri}|${ci}|${plot}`,
          plot, batch:'', qty:null, carlos:0, gaia:0, remark:''});
      });
    });
  });
  weekKeys(n, m, 'R').forEach(r=>{
    plots.filter(p=>s.weeding[p]?.[r]).forEach(plot=>{
      newRecs.push({id:id++, _month:m, tarikh:'-', jenis:'Merumput',
        racun:`Round ${R.wd.get(plot, R.num(r))}: Merumput dalam polibeg`,
        _src:`wd|${r}|${plot}`,
        plot, batch:'', qty:null, carlos:0, gaia:0, remark:''});
    });
  });
  s.interrowConfig.forEach((round, ri) => {
    round.forEach((c, ci) => {
      plots.filter(p=>s.interrow[p]?.[ri]?.[ci]).forEach(plot=>{
        newRecs.push({id:id++, _month:m, tarikh:'-', jenis:'Meracun rumput secara selingan',
          racun:`Round ${R.ir.get(plot, ri+1)}: ${c.chem} ${c.chem_dose}${c.chem_unit} + ${interrowAct(c)} ${c.activator_dose}${c.activator_unit}`,
          _src:`ir|${ri}|${ci}|${plot}`,
          plot, batch:'', qty:null, carlos:0, gaia:0, remark:''});
      });
    });
  });

  /* ── MERGING THE SCHEDULE INTO THE LIST ────────────────────────────────
     This used to be `records = the schedule's rows`, which destroyed two
     things every time it ran:

       · a row somebody ADDED by hand was not among the schedule's rows, so
         it was thrown away — B3-R and B4-R vanished between one page load
         and the next, with nothing said
       · a row somebody EDITED no longer matched by chemical, so the edit was
         thrown away and the schedule's original put back beside it

     Both because the only thing tying a row to the schedule was the CHEMICAL
     TEXT, which is the one part of it a person changes. So a generated row
     now carries the SLOT it came from — the program, the round, the plot —
     which nothing on this screen can edit. Then:

       · a row holding a slot the schedule still ticks is kept, with
         everything in it, and only its chemical brought up to date
       · a row holding a slot the schedule no longer ticks goes, which is
         what unticking it (or Del) means
       · a row holding NO slot is somebody's own and is never touched

     Rows saved before slots existed are adopted on the first pass by the old
     chemical match, so nothing is duplicated the once. */
  const existingKey = r => `${r.jenis}||${r.racun}||${r.plot}`;
  const ours  = records.filter(r => NURSERY_PLOTS[n].includes(r.plot));
  const other = records.filter(r => !NURSERY_PLOTS[n].includes(r.plot));
  /* ONLY THIS MONTH'S ROWS ARE REBUILT. Another month of this same nursery is
     left exactly as it is -- it is not the schedule on screen, and a figure
     the office keyed into September is September's answer for ever. */
  const mine     = ours.filter(r => _recInMonth(r, m));
  const otherMth = ours.filter(r => !_recInMonth(r, m));

  const bySrc = new Map(), byKey = new Map();
  mine.forEach(r => {
    if (r._src) { if (!bySrc.has(r._src)) bySrc.set(r._src, r); }
    else if (!byKey.has(existingKey(r))) byKey.set(existingKey(r), r);
  });

  const claimed = new Set();
  const merged = newRecs.map(fresh => {
    let row = bySrc.get(fresh._src);
    if (!row) {
      // Saved before slots existed: adopt it rather than duplicating it.
      row = byKey.get(existingKey(fresh));
      if (row && row._src) row = null;
    }
    if (!row) return fresh;
    claimed.add(row);
    row._src = fresh._src;
    row.jenis = fresh.jenis;
    /* The schedule owns the chemical of a job it plans — a round renamed
       there renames the row rather than leaving the old one and adding the
       new one beside it. UNLESS somebody typed over it here, in which case
       their answer is the later one and it stands. */
    if (!row._racunByHand) row.racun = fresh.racun;
    return row;
  });

  /* Everything of this nursery the schedule did not claim. A row with a slot
     has lost its tick and goes; a row without one was never the schedule's
     to take away. */
  const kept = mine.filter(r => !claimed.has(r) && !r._src);
  // Every row this pass owns is stamped with the month it was built for.
  merged.forEach(r => { r._month = m; });
  kept.forEach(r => { r._month = m; });
  records = [...other, ...otherMth, ...merged, ...kept];
  // Fill the date and batch of anything the field has already reported.
  try { applyFieldRecords(n, m); } catch (e) { console.warn('[maint] field sync failed:', e); }
  renderRecords();
  persistRecords();
}
/* Show or hide the Setting side of the page. Called once MJMAccess has
   answered — until then the Setting tab stays hidden, which is the safe
   default if the access check is slow or fails outright.

   WHO MAY is maySetting(), not the module level: the office can tick
   "Open Setting" for somebody who is not an admin of this module, and
   that tick was being written and read by nothing. */
/* Which tick opens which tab. The Setting tab has always had a button of its
   own id; the other three are found by the panel they open. */
const TAB_NEED = { record: 'open_record', schedule: 'open_schedule', payroll: 'open_activity', setting: 'setting' };
function applyNopsAdminUI() {
  canEditSchedule = mayDo('tick_schedule');
  /* Every rule as a class on BODY, so a button carrying data-need="key"
     is hidden in CSS alone wherever it is drawn. That is the paint; the
     gate is needDo() at the write. */
  Object.keys(MAINT_ACT_RULE).forEach(k => document.body.classList.toggle('cant-' + k, !mayDo(k)));
  /* THE PAINT, off the same table as the gate. A control calling a function
     this login may not use is greyed where it is drawn, wherever that is and
     whenever it is drawn, by what it CALLS. It is greyed and not hidden,
     because several of these buttons are also where a row says it is
     checked or locked, and pressing one still answers with the tick to ask
     for rather than doing nothing. */
  let css = '';
  if (typeof FN_NEED !== 'undefined') {
    Object.keys(FN_NEED).forEach(fn => {
      if (_fnAllowed(fn)) return;
      css += `[onclick^="${fn}("],[onclick^="${fn} ("]{opacity:.45;cursor:not-allowed;filter:grayscale(1)}`
           + `[onchange^="${fn}("],[oninput^="${fn}("]{pointer-events:none;opacity:.6;background:#f8fafc}`;
    });
  }
  let st = document.getElementById('maint-access-paint');
  if (!st) { st = document.createElement('style'); st.id = 'maint-access-paint'; document.head.appendChild(st); }
  st.textContent = css;
  /* Save & Sync says what it will do: with no Publish tick it saves a draft. */
  document.querySelectorAll('[data-we-save-label]').forEach(el => {
    el.textContent = mayDo('publish_schedule') ? 'Save & Sync' : 'Save draft';
  });
  Object.keys(TAB_NEED).forEach(tab => {
    const btn = tab === 'setting' ? document.getElementById('tab-btn-setting') : navTabFor(tab);
    if (btn) btn.style.display = mayDo(TAB_NEED[tab]) ? '' : 'none';
  });
  /* Sitting on a tab that is no longer open (a restored tab, a cached
     page): move to the first one that is, rather than leaving the panel up. */
  const active = document.querySelector('.tab-panel.active');
  const on = active ? active.id.replace(/^tab-/, '') : null;
  if (on && TAB_NEED[on] && !mayDo(TAB_NEED[on])) {
    const land = Object.keys(TAB_NEED).find(t => mayDo(TAB_NEED[t]));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('#sm-nav .pn-tab').forEach(b => b.classList.remove('is-on'));
    if (land) switchTab(land, land === 'setting' ? document.getElementById('tab-btn-setting') : navTabFor(land));
  }
  try { renderSchedSummary(); } catch (_) {}
}

/* The side bar button that opens a panel. Named by the panel it opens, so
   nothing has to keep a parallel list of which button is which. */
function navTabFor(name) {
  return document.querySelector(`#sm-nav .pn-tab[onclick*="'${name}'"]`);
}

/* ── Pulling the side bar out of the way ──────────────────────────────
   The Work Record table is twelve columns wide, and two hundred pixels of
   navigation nobody is reading while going through a month of records is two
   hundred pixels the records could have had.

   Collapsed the bar keeps its place in the grid and only loses its width and
   its visibility — never display:none. switchTab and applyNopsAdminUI both
   reach for those buttons by id, and a bar that is not in the DOM is a page
   that throws the first time somebody hides it and then switches panel.

   Remembered per browser. Somebody who works with it closed opens it closed
   tomorrow, which is the whole point of a preference. */
const NAV_HIDDEN_KEY = 'mjm_maint_nav_hidden';

function applyNav() {
  const frame = document.querySelector('.sm-frame');
  const btn = document.getElementById('sm-nav-toggle');
  if (!frame) return;
  let hidden = false;
  try { hidden = localStorage.getItem(NAV_HIDDEN_KEY) === '1'; } catch (_) {}
  frame.classList.toggle('nav-hid', hidden);
  if (btn) {
    btn.setAttribute('aria-expanded', hidden ? 'false' : 'true');
    btn.title = hidden ? 'Show the menu' : 'Hide the menu';
    const ico = document.getElementById('sm-nav-toggle-ico');
    if (ico) ico.innerHTML = hidden ? '&#10095;' : '&#10094;';
  }
}

function toggleNav() {
  let hidden = false;
  try { hidden = localStorage.getItem(NAV_HIDDEN_KEY) === '1'; } catch (_) {}
  /* A browser with storage switched off still gets the toggle — it simply
     forgets between visits, which is better than a button that does nothing
     because it could not write down what it did. */
  try { localStorage.setItem(NAV_HIDDEN_KEY, hidden ? '0' : '1'); } catch (_) {}
  const frame = document.querySelector('.sm-frame');
  if (frame) frame.classList.toggle('nav-hid', !hidden);
  applyNav();
}

/* A table wide enough to need its worker columns — the payroll sheet grows
   one per crew member, eight, ten, more — used to just sit there wider than
   the content area, open the side bar and the only way to read the rest was
   to drag it sideways. Nothing here is ever dropped to make room: a column
   hidden to fit the screen is a figure hidden to fit the screen. So the
   whole table is shrunk toward the wrapper's own width instead, with a CSS
   transform rather than smaller type picked by hand, because the number of
   columns — and so how much shrinking is needed — is different on every
   nursery's sheet. Below TABLE_FIT_MIN_SCALE it stops shrinking and the
   wrapper's own overflow-x:auto (already on every .tbl-wrap) takes back
   over: type too small to read is worse than a scrollbar.

   And the other direction: collapsing the side bar hands the content area
   back a couple hundred pixels, and a table left at its natural size over
   that spare width reads as unfinished — the office asked for it to use
   the room rather than leave it blank. So a table NARROWER than its wrapper
   is scaled UP too, capped at TABLE_FIT_MAX_SCALE so a four-plot nursery on
   a wide monitor does not blow its type up past what is still a working
   sheet. */
const TABLE_FIT_MIN_SCALE = 0.62;
const TABLE_FIT_MAX_SCALE = 1.4;

function fitTableToWrap(wrap) {
  if (!wrap) return;
  const table = wrap.querySelector('table');
  if (!table) return;
  table.style.transform = '';
  wrap.style.height = '';
  wrap.style.overflowX = '';
  // offsetParent is null on a hidden tab (display:none up the tree) — nothing
  // to measure, and nothing left scaled from the last time it was open.
  if (wrap.offsetParent === null) return;
  /* Worker Activity is NOT scaled: the office asked for the type at its own
     size and a sideways scroll instead (transplanting字体放大 可以scroll去旁边).
     Shrunk, a sheet of twelve workers read at two thirds size, and the
     height set below left the wrapper's padding short, so a vertical
     scrollbar stood beside a table that needed none. Its own
     overflow-x:auto scrolls only when the table is wider than the room. */
  if (wrap.closest('#tab-payroll')) return;
  const availW = wrap.clientWidth;
  const naturalW = table.scrollWidth;
  if (!availW || !naturalW) return;
  let scale = availW / naturalW;
  if (scale === 1) return;
  // Too many columns to shrink to without losing legibility — the
  // wrapper's own overflow-x:auto takes back over instead of this.
  if (scale < TABLE_FIT_MIN_SCALE) return;
  if (scale > TABLE_FIT_MAX_SCALE) scale = TABLE_FIT_MAX_SCALE;
  const naturalH = table.scrollHeight;
  table.style.transformOrigin = 'top left';
  table.style.transform = `scale(${scale})`;
  // The transform resizes what is PAINTED, not the table's own layout box —
  // without these two the wrapper would still reserve the untransformed
  // width and height, which on the way down is the overflow this exists to
  // get rid of, and on the way up would leave the extra space clipped away
  // rather than filled with the table it was just given to.
  wrap.style.overflowX = 'hidden';
  wrap.style.height = `${Math.ceil(naturalH * scale)}px`;
}

function fitAllTables() {
  document.querySelectorAll('.tbl-wrap').forEach(fitTableToWrap);
}

/* Re-fit whenever a table's own content changes — a different nursery or
   month redraws #payroll-table with a different worker count entirely —
   and whenever the side bar's width does. The bar's width is CSS-animated
   (.2s), so the new space is not there to measure until the transition
   ends; fitting on the click itself would measure the space it is about to
   leave. Window resize is the same question asked of the browser rather
   than the menu. */
document.querySelectorAll('.tbl-wrap').forEach((wrap) => {
  try { new MutationObserver(() => fitTableToWrap(wrap)).observe(wrap, { childList: true, subtree: true }); }
  catch (_) {}
});
document.addEventListener('transitionend', (e) => {
  if (e.propertyName === 'padding-left') fitAllTables();
});
window.addEventListener('resize', fitAllTables);

function switchTab(name, btn) {
  // Setting holds piece rates and the worker list, so it is the module
  // admins and whoever the office has ticked "Open Setting" for. The tab
  // button is hidden for everyone else, but guard the switch too so a stale
  // button, a restored tab or a console call can't get in either.
  if (TAB_NEED[name] && !mayDo(TAB_NEED[name])) {
    alert('This part of the page is not open to you.\n\nAsk an admin to tick "'
          + MAINT_ACT_LABEL[TAB_NEED[name]] + '" for you on Module Assess Control.');
    return;
  }
  document.querySelectorAll('#sm-nav .pn-tab').forEach(b=>b.classList.remove('is-on'));
  if (btn) btn.classList.add('is-on');
  /* The section is titled with the side bar's own wording rather than a
     second list of names here — one source, and it follows the language
     toggle without being told. */
  const title = document.getElementById('sm-title');
  const src = btn || navTabFor(name);
  if (title && src) title.textContent = src.textContent.trim();
  document.querySelectorAll('.tab-panel').forEach(p=>p.classList.remove('active'));
  const panel = document.getElementById('tab-'+name);
  if (panel) panel.classList.add('active');
  if (name==='record') { renderRecords(); if (_recordView==='chart') renderPerformance(); }
  // Re-read the register on the way in, so an amendment made in the payroll
  // module a moment ago is already reflected without reloading the page.
  /* Setting has its own nursery tabs and no month, so the two pickers in the
     top bar would be choosing something it does not use. */
  const topCtrl = document.getElementById('top-nursery-ctrl');
  const noNursery = (name === 'setting' || name === 'schedule');
  if (topCtrl) topCtrl.style.display = noNursery ? 'none' : '';
  /* Asked on the way OUT as well as in: the scope hides circles on Worker
     Activity, and a panel that shows every nursery has to get them back. */
  try { syncJobNurseries(); } catch (_) {}
  // Setting is the one panel that is not about a month.
  const monthCtrl = document.getElementById('sm-month-ctrl');
  if (monthCtrl) monthCtrl.style.display = name === 'setting' ? 'none' : '';

  if (name==='schedule') renderSchedSummary();
  if (name==='setting') renderSetting();
  if (name==='payroll') { renderPayroll(); refreshLinkedWorkers(); }
  try { syncToTopBtn(); } catch (_) {}
  // A table that redraws while its tab is hidden never fires the content
  // MutationObserver into anything visible to measure — becoming the active
  // tab is itself the event that needs a fit here.
  try { fitAllTables(); } catch (_) {}
}

/* ── BACK TO THE TOP ───────────────────────────────────────────────────
   The record table runs to hundreds of rows, and everything used to steer it
   — the filters, the month, the sub-tabs — is at the top. Getting back there
   was a long scroll.

   Shown only on the Work Record panel, and only once there is something to go
   back up from: a button that is always there is one more thing in the corner
   on a screen that already has the Nelos dock in it. */
function scrollToTop() {
  try { window.scrollTo({ top: 0, behavior: 'smooth' }); }
  catch (_) { window.scrollTo(0, 0); }   // older WebView, no smooth
}

/* The panels long enough to need it: the maintenance records, and the worker
   register with a row per worker per job. Named rather than "every panel",
   because the schedule and Setting fit on a screen and a button offering to
   take you to the top of what you are already looking at is clutter. */
const TO_TOP_PANELS = ['tab-record', 'tab-payroll'];

function syncToTopBtn() {
  const btn = document.getElementById('rec-to-top');
  if (!btn) return;
  const onLong = TO_TOP_PANELS.some(id =>
    !!document.querySelector('#' + id + '.tab-panel.active'));
  const scrolled = (window.pageYOffset || document.documentElement.scrollTop || 0) > 400;
  btn.classList.toggle('is-on', onLong && scrolled);
}
window.addEventListener('scroll', syncToTopBtn, { passive: true });
window.addEventListener('resize', syncToTopBtn, { passive: true });

/* A sub-view is chosen two ways now — the sub-tab bar inside the panel, and
   the side bar's own expandable entry beside the group — so the function
   that changes it is the one place that decides, reached from both, and
   BOTH pairs of buttons are set from the key alone, never from a clicked
   button's own reference. `ids` is exactly the set this call owns: without
   that, clearing `.active` with a bare `#sm-nav .pn-subtab` selector would
   also blank out a DIFFERENT tab's sub-nav the moment two of them exist
   side by side in the same bar, which is what adding Worker Activity's
   sub-nav alongside Work Record's would have done to it. */
function _syncSubNav(prefix, ids, activeKey) {
  ids.forEach((k) => {
    const el = document.getElementById(prefix + k);
    if (el) el.classList.toggle('active', k === activeKey);
  });
}

/* Work Record sub-views: the maintenance list and the performance charts. */
let _recordView = 'list';
/* `watering` is an ENTRY ONLY for now: the office asked for it under Work
   Records and said what it holds comes later. `watchman` is the Mata Malam
   report, drawn by watchman_report.js. They are
   in this list so the side bar lights the right one and un-lights the rest
   -- _syncSubNav only touches the ids it is handed, so a view missing from
   here stays lit for ever once pressed. Neither draws or reads anything. */
const RECORD_VIEW_KEYS = ['list', 'chart', 'watchman', 'watering'];
function switchRecordView(view) {
  _recordView = view;
  _syncSubNav('subtab-', RECORD_VIEW_KEYS, view);
  _syncSubNav('pn-subtab-', RECORD_VIEW_KEYS, view);
  document.querySelectorAll('.recview').forEach(v => v.classList.remove('active'));
  const el = document.getElementById('recview-' + view);
  if (el) el.classList.add('active');
  if (view === 'chart') renderPerformance();
  else if (view === 'list') renderRecords();
  else if (view === 'watchman' && typeof renderWatchman === 'function') renderWatchman();
}

/* Inside the maintenance list: approved work, or what was sent back.

   Both are drawn on every renderRecords() whichever is open — they are two
   tables, not two queries, and keeping the hidden one current means the
   count on the tab is right without the section having been visited. */
/* PENDING IS WHERE THE PAGE OPENS. The office split one tab in three and
   the one that was active was Approved — but Pending is both the work to do
   and the bulk of what that tab already held, so landing on Approved would
   have read as a month of rows vanishing. */
let _recSection = 'pending';
function switchRecSection(section, btn) {
  /* LEAVING THE TAB DROPS THE SELECTION. Coming back to a list carrying
     ticks somebody made before they went somewhere else is a delete made
     against a screen nobody has read — the same reason the ticks are pruned
     to what is shown. Cleared whichever way the tab is left, including back
     onto itself. */
  if (typeof _rejPickedIds !== 'undefined' && _rejPickedIds.size) _rejPickedIds.clear();
  _recSection = section;
  const bar = btn ? btn.closest('.subtabs-bar') : null;
  if (bar) bar.querySelectorAll('.subtab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  document.querySelectorAll('#recview-list .recsec').forEach(p => p.classList.remove('active'));
  /* PENDING AND APPROVED SHARE ONE PANE, and that is the whole reason this
     is a filter rather than a second table. They are the same twelve
     columns over the same rows asked a different question, so a pane each
     would be two copies of a wide table, two tbody ids and two renderers —
     which is how the two come to disagree about a row. The tab is read by
     renderRecords; see `sectioned` there. */
  const el = document.getElementById(
    section === 'rejected' ? 'recsec-rejected' : 'recsec-approved');
  if (el) el.classList.add('active');
  /* Rejected redraws itself from renderRecords, so one call answers all
     three — and it has to be a call, because the rows on screen are not the
     rows this tab wants. */
  try { renderRecords(); } catch (e) { console.warn('[maint] records:', e); }
}

/* Schedule sub-tabs: P&D / Manuring / Weeding / Interrow. */
/* ══════════════════════════════════════════════════════════════
   THE SCHEDULE, ALL FOUR PROGRAMS ON ONE PAGE

   There used to be a sub-tab per program and, inside each one, its own
   ➕ Add Row and 💾 Save Schedule. Those Save buttons were four copies of
   one button: saveSchedule() has always written all four programs at once,
   whichever tab happened to be showing. The tabs were hiding three
   quarters of what you were about to save.

   So: one toolbar, one Save, and the four programs stacked in the order
   they are worked. Each is a slab you can fold shut, and each says how
   much of itself is set, so a folded one is still answering the question
   you came to the page with. Which ones you keep folded is remembered.
   Nothing about the grids themselves changed.
══════════════════════════════════════════════════════════════ */
const SCHED_BLOCKS = ['pd', 'manuring', 'weeding', 'interrow'];
const SCHED_FOLD_KEY = 'mjm_maint_sched_folded';

function getFoldedSched() {
  try {
    const raw = JSON.parse(localStorage.getItem(SCHED_FOLD_KEY));
    return Array.isArray(raw) ? raw.filter(k => SCHED_BLOCKS.includes(k)) : [];
  } catch (_) {
    return [];
  }
}
function setFoldedSched(list) {
  try { localStorage.setItem(SCHED_FOLD_KEY, JSON.stringify(list)); } catch (_) {}
}

function toggleSchedBlock(name) {
  const el = document.getElementById('sched-' + name);
  if (!el) return;
  const folded = el.classList.toggle('collapsed');
  const hdr = el.querySelector('.sched-block-hdr');
  if (hdr) hdr.setAttribute('aria-expanded', folded ? 'false' : 'true');
  const list = getFoldedSched().filter(k => k !== name);
  if (folded) list.push(name);
  setFoldedSched(list);
}

/* Applied on load, and never on a later render: re-folding a block somebody
   has just opened, because the month changed under them, would be the page
   arguing with them. */
function applySchedFolds() {
  const folded = getFoldedSched();
  SCHED_BLOCKS.forEach(name => {
    const el = document.getElementById('sched-' + name);
    if (!el) return;
    const off = folded.includes(name);
    el.classList.toggle('collapsed', off);
    const hdr = el.querySelector('.sched-block-hdr');
    if (hdr) hdr.setAttribute('aria-expanded', off ? 'false' : 'true');
  });
}

/* A jump chip on a folded block opens it first — otherwise it scrolls you to
   a closed door. */
function jumpToSched(name) {
  const el = document.getElementById('sched-' + name);
  if (!el) return;
  if (el.classList.contains('collapsed')) toggleSchedBlock(name);
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* How many plot-ticks each program is carrying this month. This is what
   makes a folded block still worth looking at, and it is counted from the
   same state saveSchedule() reads, so it cannot disagree with what gets
   published. */
function schedTickCount(name) {
  const n = getNursery(), m = getMonth(), s = getState(n, m), plots = NURSERY_PLOTS[n] || [];
  let count = 0;
  if (name === 'pd') {
    weekKeys(n, m, 'W').forEach(w => plots.forEach(p => {
      if (s.pd[w]?.[p]?.P) count++;
      if (s.pd[w]?.[p]?.D) count++;
    }));
  } else if (name === 'weeding') {
    weekKeys(n, m, 'R').forEach(r => plots.forEach(p => { if (s.weeding[p]?.[r]) count++; }));
  } else if (name === 'manuring') {
    s.manuringConfig.forEach((round, ri) => round.forEach((_, ci) =>
      plots.forEach(p => { if (s.manuring[p]?.[ri]?.[ci]) count++; })));
  } else if (name === 'interrow') {
    s.interrowConfig.forEach((round, ri) => round.forEach((_, ci) =>
      plots.forEach(p => { if (s.interrow[p]?.[ri]?.[ci]) count++; })));
  }
  return count;
}

function renderSchedCount(name) {
  const el = document.getElementById('sched-count-' + name);
  if (!el) return;
  const n = schedTickCount(name);
  el.textContent = n ? `${n} ${t('sched.ticked')}` : t('sched.none');
  el.classList.toggle('is-set', n > 0);
}
function renderSchedCounts() { SCHED_BLOCKS.forEach(renderSchedCount); }

/* Kept so a stale bookmark, a console call or anything else still holding the
   old name lands somewhere sensible rather than throwing. */
function switchSchedView(name) { jumpToSched(name); }

/* Nursery circle buttons drive the (hidden) select, so every existing
   getNursery() caller keeps working untouched. */
function pickNursery(n) {
  const sel = document.getElementById('global-nursery');
  if (sel) sel.value = n;
  /* A press is a CHOICE, which is what syncJobNurseries goes back to when a
     job that does not have it has moved the nursery on in between. A nursery
     the scope forced is not a choice and is deliberately not recorded. */
  _nurseryChosen = n;
  syncNurseryCircles();
  onNurseryChange();
}
function syncNurseryCircles() {
  const cur = getNursery();
  document.querySelectorAll('.nursery-circle').forEach(b =>
    b.classList.toggle('active', b.dataset.n === cur));
}

/* The Chemical Usage Calculator and the Fertilizer Calculator were here.

   Both were removed once every schedule sheet grew the same arithmetic:
   calcMaxChem() and calcFertUsage() are called from the P & D, Manuring and
   Interrow sheets and from the PDF, against the plots actually ticked for
   that week. A separate tab asking the same question about a hand-picked
   set of plots was a third place to get an answer that the sheet already
   gave, and the one place where the chemical and its dose could be chosen
   without the schedule ever hearing about it.

   The maths did NOT go with it — see calcMaxChem, calcFertUsage,
   sumSeedlings, fmtUsage and coverageFor near the top of this file. Rates
   come from the Setting tab (nops_maint_chemicals, nops_maint_fertilisers,
   nops_maint_config), capacities from nops_maint_plot_qty. */

/* ════════════════════════════
   SHARED TABLE HELPERS
════════════════════════════ */
function mkSel(opts, selected, onch, extraStyle='') {
  return `<select class="th-sel" style="${extraStyle}" onchange="${onch}">
    ${opts.map(o=>`<option${o===selected?' selected':''}>${o}</option>`).join('')}
  </select>`;
}
function mkDose(val, unit, onch) {
  return `<div class="th-dose">
    <input class="th-dose-inp" type="number" min="0" step="1" value="${val}" onchange="${onch}">
    <span class="th-dose-unit">${unit}</span>
  </div>`;
}

/* ════════════════════════════
   P&D TABLE
════════════════════════════ */
function updatePDChem(w,f,v){
  if(!canEditSchedule) return;
  const cfg = getState(editNursery(),getMonth()).pdConfig[w];
  cfg[f] = v;
  /* The chosen chemical's own unit AND its own dose. The unit always
     followed; the dose did not, so picking Destroy over Becker changed the
     name and left Becker's 20mL underneath it — the column still read as
     Becker, which is exactly what it was reported as.

     A dose the Setting page does not hold (an em dash, a chemical since
     removed) leaves the number alone rather than blanking a figure somebody
     keyed by hand. */
  const follow = (base) => {
    cfg[base + '_unit'] = getUnitForChem(v);
    const d = getDoseForChem(v);
    if (d != null) cfg[base + '_dose'] = d;
  };
  if (f === 'P')              follow('P');
  else if (f === 'D')         follow('D');
  else if (f === 'P_sticker') follow('P_sticker');
  else if (f === 'D_sticker') follow('D_sticker');
  renderPD();
  /* The summary table behind the modal is drawn from this same state and was
     never told. A chemical changed in the editor left the schedule still
     naming the old one until something else happened to repaint it. */
  try { renderSchedSummary(); } catch (_) {}
  persistStateSoon(editNursery(), getMonth());
}
function updatePDDose(w,f,v){ if(!canEditSchedule) return; getState(editNursery(),getMonth()).pdConfig[w][f]=v; renderPD(); persistStateSoon(editNursery(), getMonth()); }

function renderPD() {
  /* The four sheets were removed from the Schedule tab — the summary's
     editor holds every week of a work at once, which is what they were.
     These renderers stay because the PDF and the counts still call the
     arithmetic around them; with no table to write into they do nothing. */
  if (!document.getElementById('pd-table')) return;
  const n=getNursery(), m=getMonth(), s=getState(n,m), cfg=s.pdConfig, plots=NURSERY_PLOTS[n];
  const W=['W1','W2','W3','W4'];
  let h='<thead>';
  h+=`<tr><th rowspan="4" class="plot-col-hdr">${t('col.plot')}</th>`;
  W.forEach((w,wi)=>h+=`<th colspan="2" class="wk-th">${periodBtn('pd', wi, n, m)}</th>`);
  h+='</tr><tr>';
  W.forEach(()=>h+=`<th class="p-th">${t('hdr.pSerangga')}</th><th class="d-th">${t('hdr.dKulat')}</th>`);
  h+='</tr><tr>';
  W.forEach(w=>{
    const c=cfg[w];
    h+=`<th class="hdr-input-cell p-bg">${mkSel(chemNames('pest'),c.P,`updatePDChem('${w}','P',this.value)`)}${mkDose(c.P_dose,c.P_unit,`updatePDDose('${w}','P_dose',+this.value)`)}</th>`;
    h+=`<th class="hdr-input-cell d-bg">${mkSel(chemNames('disease'),c.D,`updatePDChem('${w}','D',this.value)`)}${mkDose(c.D_dose,c.D_unit,`updatePDDose('${w}','D_dose',+this.value)`)}</th>`;
  });
  h+='</tr><tr>';
  W.forEach(w=>{
    const c=cfg[w];
    h+=`<th class="hdr-input-cell sticker-bg">${mkSel(taggedNames('sticker'),c.P_sticker,`updatePDChem('${w}','P_sticker',this.value)`)}${mkDose(c.P_sticker_dose,c.P_sticker_unit,`updatePDDose('${w}','P_sticker_dose',+this.value)`)}</th>`;
    h+=`<th class="hdr-input-cell sticker-bg">${mkSel(taggedNames('sticker'),c.D_sticker,`updatePDChem('${w}','D_sticker',this.value)`)}${mkDose(c.D_sticker_dose,c.D_sticker_unit,`updatePDDose('${w}','D_sticker_dose',+this.value)`)}</th>`;
  });
  h+='</tr></thead><tbody>';

  // Select-all row (toggle every plot in that column at once)
  h+=`<tr class="select-all-tr"><td style="text-align:right;font-size:10px;color:#666;font-weight:600;padding-right:8px;letter-spacing:.3px">${t('act.selectAll')}</td>`;
  W.forEach(w=>{
    const allP = plots.every(p => s.pd[w]?.[p]?.P);
    const allD = plots.every(p => s.pd[w]?.[p]?.D);
    h+=`<td class="check-td${allP?' ticked':''}" style="background:#eef6ff" onclick="toggleAllPD('${w}','P')" title="Select all P for ${w}"></td>`;
    h+=`<td class="check-td${allD?' ticked':''}" style="background:#eef6ff" onclick="toggleAllPD('${w}','D')" title="Select all D for ${w}"></td>`;
  });
  h+='</tr>';

  const saved = getSavedPdSnapshot(s);
  plots.forEach(plot=>{
    h+=`<tr><td class="plot-td">${plot}</td>`;
    W.forEach(w=>{
      const pv=s.pd[w]?.[plot]?.P||false, dv=s.pd[w]?.[plot]?.D||false;
      const psv=saved[w]?.[plot]?.P||false, dsv=saved[w]?.[plot]?.D||false;
      const pMod = pv !== psv, dMod = dv !== dsv;
      h+=`<td class="check-td${pv?' ticked':''}${pMod?' modified':''}" onclick="togPD('${n}','${m}','${w}','${plot}','P',this)"></td>`;
      h+=`<td class="check-td${dv?' ticked':''}${dMod?' modified':''}" onclick="togPD('${n}','${m}','${w}','${plot}','D',this)"></td>`;
    });
    h+='</tr>';
  });
  h+=`<tr class="jumlah-tr"><td>${t('sum.jumlahPlot')}</td>`;
  W.forEach(w=>{
    h+=`<td>${plots.filter(p=>s.pd[w]?.[p]?.P).length}</td>`;
    h+=`<td>${plots.filter(p=>s.pd[w]?.[p]?.D).length}</td>`;
  });
  h+='</tr>';

  // Jumlah Bibit (total seedlings for ticked plots)
  h+=`<tr class="jumlah-tr"><td>${t('sum.jumlahBibit')}</td>`;
  W.forEach(w=>{
    const pSeed = sumSeedlings(n, plots, p => s.pd[w]?.[p]?.P);
    const dSeed = sumSeedlings(n, plots, p => s.pd[w]?.[p]?.D);
    h+=`<td>${pSeed ? pSeed.toLocaleString() : '—'}</td>`;
    h+=`<td>${dSeed ? dSeed.toLocaleString() : '—'}</td>`;
  });
  h+='</tr>';

  // Maksimal Racun Guna (max chemical usage) — 1 decimal
  h+=`<tr class="jumlah-tr"><td>${t('sum.maxRacun')}</td>`;
  W.forEach(w=>{
    const c = cfg[w];
    const pCaps = plotCaps(n, plots, p => s.pd[w]?.[p]?.P);
    const dCaps = plotCaps(n, plots, p => s.pd[w]?.[p]?.D);
    h+=`<td>${calcMaxChem(pCaps, c.P, c.P_dose, c.P_unit)}</td>`;
    h+=`<td>${calcMaxChem(dCaps, c.D, c.D_dose, c.D_unit)}</td>`;
  });
  h+='</tr>';

  // Maksimal Bond Guna (sticker — per column) — 1 decimal
  h+=`<tr class="jumlah-tr"><td>${t('sum.maxBond')}</td>`;
  W.forEach(w=>{
    const c = cfg[w];
    const pCaps = plotCaps(n, plots, p => s.pd[w]?.[p]?.P);
    const dCaps = plotCaps(n, plots, p => s.pd[w]?.[p]?.D);
    const pBond = (!pCaps.length || c.P === '—' || c.P_sticker === '—')
      ? '—' : calcMaxChem(pCaps, c.P_sticker, c.P_sticker_dose, c.P_sticker_unit);
    const dBond = (!dCaps.length || c.D === '—' || c.D_sticker === '—')
      ? '—' : calcMaxChem(dCaps, c.D_sticker, c.D_sticker_dose, c.D_sticker_unit);
    h+=`<td>${pBond}</td><td>${dBond}</td>`;
  });
  h+='</tr></tbody>';
  document.getElementById('pd-table').innerHTML=h;
  renderSchedCount('pd');
}
function togPD(n,m,w,plot,type,el){
  if(!canEditSchedule) return;
  const s=getState(n,m);
  if(!s.pd[w][plot]) s.pd[w][plot]={P:false,D:false};
  s.pd[w][plot][type]=!s.pd[w][plot][type];
  renderPD();          // full re-render so 'modified' class updates correctly
  autoSyncRecords();
  persistStateSoon(n, m);
}

function toggleAllPD(w, type){
  if(!canEditSchedule) return;
  const n=getNursery(), m=getMonth(), s=getState(n,m);
  const plots=NURSERY_PLOTS[n];
  const allTicked = plots.every(p => s.pd[w]?.[p]?.[type]);
  plots.forEach(p => {
    if (!s.pd[w][p]) s.pd[w][p] = {P:false, D:false};
    s.pd[w][p][type] = !allTicked;
  });
  renderPD();
  autoSyncRecords();
  persistStateSoon(n, m);
}

/* Saved-state snapshot for highlighting modifications after save */
function getSavedPdSnapshot(s){
  if (!s._savedPd) s._savedPd = JSON.parse(JSON.stringify(s.pd));
  return s._savedPd;
}
function snapshotPdSaved(s){
  s._savedPd = JSON.parse(JSON.stringify(s.pd));
}

/* ════════════════════════════
   MANURING TABLE
════════════════════════════ */
function updateManuringChem(ri, ci, v){
  if(!canEditSchedule) return;
  const cfg = getState(editNursery(),getMonth()).manuringConfig[ri][ci];
  cfg.name = v;
  cfg.unit = getUnitForChem(v);
  renderManuring();
  persistStateSoon(editNursery(), getMonth());
}
function updateManuringDose(ri, ci, v){
  if(!canEditSchedule) return;
  getState(editNursery(),getMonth()).manuringConfig[ri][ci].dose = v;
  renderManuring();
  persistStateSoon(editNursery(), getMonth());
}
function addManuringRound(){
  if(!canEditSchedule) return;
  const s = getState(getNursery(),getMonth());
  if (s.manuringConfig.length >= 6) return;
  s.manuringConfig.push([{name:'Yaramila', dose:20, unit:'gm'}]);
  NURSERY_PLOTS[getNursery()].forEach(p => {
    if (!s.manuring[p]) s.manuring[p] = [];
    s.manuring[p].push([false]);
  });
  renderManuring();
  // Asked for its dates straight away: adding a round is the moment somebody
  // knows when it runs, and a round left on the default week is a round
  // nobody meant to schedule for the default week.
  askNewRoundDates('manuring', s.manuringConfig.length - 1);
}
function removeManuringRound(){
  if(!canEditSchedule) return;
  const s = getState(getNursery(),getMonth());
  if (s.manuringConfig.length <= 1) return;
  // The dates go with it, or the next round added would inherit the dates
  // of the one that was removed.
  delete periodsOf(s, 'manuring')[s.manuringConfig.length - 1];
  s.manuringConfig.pop();
  NURSERY_PLOTS[getNursery()].forEach(p => {
    if (s.manuring[p]) s.manuring[p].pop();
  });
  renderManuring();
}
function addManuringCol(ri){
  if(!canEditSchedule) return;
  const s = getState(getNursery(),getMonth());
  if (!s.manuringConfig[ri] || s.manuringConfig[ri].length >= 6) return;
  s.manuringConfig[ri].push({name:'Yaramila', dose:20, unit:'gm'});
  NURSERY_PLOTS[getNursery()].forEach(p => {
    if (!s.manuring[p]) s.manuring[p] = [];
    if (!s.manuring[p][ri]) s.manuring[p][ri] = [];
    s.manuring[p][ri].push(false);
  });
  renderManuring();
}
function removeManuringCol(ri){
  if(!canEditSchedule) return;
  const s = getState(getNursery(),getMonth());
  if (!s.manuringConfig[ri] || s.manuringConfig[ri].length <= 1) return;
  s.manuringConfig[ri].pop();
  NURSERY_PLOTS[getNursery()].forEach(p => {
    if (s.manuring[p]?.[ri]) s.manuring[p][ri].pop();
  });
  renderManuring();
}

function renderManuring() {
  if (!document.getElementById('manuring-table')) return;
  const n=getNursery(), m=getMonth(), s=getState(n,m), cfg=s.manuringConfig, plots=NURSERY_PLOTS[n];
  const totalCols = cfg.reduce((sum, r) => sum + r.length, 0);
  let h='<thead>';

  // Row 1: PLOT (rowspan=5) + master header with + Round / − Round
  h+='<tr>';
  h+=`<th rowspan="5" class="plot-col-hdr">${t('col.plot')}</th>`;
  h+=`<th colspan="${totalCols}" class="wk-th">
    <div class="th-flex">
      <span class="th-title">${t('hdr.manuringRounds')}</span>
      <span class="th-actions">
        <button class="th-action-btn" onclick="addManuringRound()">${t('act.addRound')}</button>
        ${cfg.length>1?`<button class="th-action-btn th-action-danger" onclick="removeManuringRound()">${t('act.removeRound')}</button>`:''}
      </span>
    </div>
  </th>`;
  h+='</tr>';

  // Row 2: Per-round headers with + Col / − Col
  h+='<tr>';
  cfg.forEach((round, ri) => {
    h+=`<th colspan="${round.length}" class="wk-th" style="background:#0d7a47;">
      <div class="th-flex">
        <span class="th-title">${periodBtn('manuring', ri, n, m)}</span>
        <span class="th-actions">
          <button class="th-action-btn" onclick="addManuringCol(${ri})">${t('act.addCol')}</button>
          ${round.length>1?`<button class="th-action-btn th-action-danger" onclick="removeManuringCol(${ri})">${t('act.removeCol')}</button>`:''}
        </span>
      </div>
    </th>`;
  });
  h+='</tr>';

  // Row 3: Fertilizer name dropdowns
  h+='<tr>';
  cfg.forEach((round, ri) => {
    round.forEach((c, ci) => {
      h+=`<th class="hdr-input-cell f-bg">${mkSel(fertNames('monthly'),c.name,`updateManuringChem(${ri},${ci},this.value)`)}</th>`;
    });
  });
  h+='</tr>';

  // Row 4: Dose inputs
  h+='<tr>';
  cfg.forEach((round, ri) => {
    round.forEach((c, ci) => {
      h+=`<th class="hdr-input-cell f-bg-light">${mkDose(c.dose,c.unit,`updateManuringDose(${ri},${ci},+this.value)`)}</th>`;
    });
  });
  h+='</tr>';

  h+='</thead><tbody>';

  // Select-all row
  h+=`<tr class="select-all-tr"><td style="text-align:right;font-size:10px;color:#666;font-weight:600;padding-right:8px;letter-spacing:.3px">${t('act.selectAll')}</td>`;
  cfg.forEach((round, ri) => {
    round.forEach((_, ci) => {
      const all = plots.every(p => s.manuring[p]?.[ri]?.[ci]);
      h+=`<td class="check-td${all?' ticked':''}" style="background:#eef6ff" onclick="toggleAllManuring(${ri},${ci})" title="${t('act.selectAll')} ${periodText('manuring', ri, n, m)}"></td>`;
    });
  });
  h+='</tr>';

  // Plot rows
  plots.forEach(plot => {
    h+=`<tr><td class="plot-td">${plot}</td>`;
    cfg.forEach((round, ri) => {
      round.forEach((_, ci) => {
        const v = s.manuring[plot]?.[ri]?.[ci] || false;
        h+=`<td class="check-td${v?' ticked':''}" onclick="togManuring('${n}','${m}','${plot}',${ri},${ci},this)"></td>`;
      });
    });
    h+='</tr>';
  });

  // Jumlah Plot
  h+=`<tr class="jumlah-tr"><td>${t('sum.jumlahPlot')}</td>`;
  cfg.forEach((round, ri) => {
    round.forEach((_, ci) => {
      h+=`<td>${plots.filter(p=>s.manuring[p]?.[ri]?.[ci]).length}</td>`;
    });
  });
  h+='</tr>';

  // Jumlah Bibit
  h+=`<tr class="jumlah-tr"><td>${t('sum.jumlahBibit')}</td>`;
  cfg.forEach((round, ri) => {
    round.forEach((_, ci) => {
      const seed = sumSeedlings(n, plots, p => s.manuring[p]?.[ri]?.[ci]);
      h+=`<td>${seed ? seed.toLocaleString() : '—'}</td>`;
    });
  });
  h+='</tr>';

  // Maksimal Baja Guna — 1 decimal
  h+=`<tr class="jumlah-tr"><td>${t('sum.maxBaja')}</td>`;
  cfg.forEach((round, ri) => {
    round.forEach((c, ci) => {
      const caps = plotCaps(n, plots, p => s.manuring[p]?.[ri]?.[ci]);
      const usage = calcFertUsage(caps, c.name, c.dose, 1);
      h+=`<td>${usage.kg}</td>`;
    });
  });
  h+='</tr>';

  // Bags Needed — 1 decimal
  h+=`<tr class="jumlah-tr"><td>${t('sum.bags')}</td>`;
  cfg.forEach((round, ri) => {
    round.forEach((c, ci) => {
      const caps = plotCaps(n, plots, p => s.manuring[p]?.[ri]?.[ci]);
      const usage = calcFertUsage(caps, c.name, c.dose, 1);
      h+=`<td style="font-size:10px">${usage.bags}</td>`;
    });
  });
  h+='</tr></tbody>';
  document.getElementById('manuring-table').innerHTML=h;
  renderSchedCount('manuring');
}
function togManuring(n,m,plot,ri,ci,el){
  if(!canEditSchedule) return;
  const s=getState(n,m);
  if(!s.manuring[plot]) s.manuring[plot]=[];
  if(!s.manuring[plot][ri]) s.manuring[plot][ri]=[];
  s.manuring[plot][ri][ci] = !s.manuring[plot][ri][ci];
  renderManuring();
  autoSyncRecords();
  persistStateSoon(n, m);
}

function toggleAllManuring(ri, ci){
  if(!canEditSchedule) return;
  const n=getNursery(), m=getMonth(), s=getState(n,m);
  const plots=NURSERY_PLOTS[n];
  const allTicked = plots.every(p => s.manuring[p]?.[ri]?.[ci]);
  plots.forEach(p => {
    if (!s.manuring[p]) s.manuring[p] = [];
    if (!s.manuring[p][ri]) s.manuring[p][ri] = [];
    s.manuring[p][ri][ci] = !allTicked;
  });
  renderManuring();
  autoSyncRecords();
  persistStateSoon(getNursery(), getMonth());
}

/* ════════════════════════════
   WEEDING TABLE  (Round 1 & Round 2 only)
════════════════════════════ */
function renderWeeding() {
  if (!document.getElementById('weeding-table')) return;
  const n=getNursery(), m=getMonth(), s=getState(n,m), plots=NURSERY_PLOTS[n];
  const rounds=['R1','R2'];
  let h='<thead><tr>';
  h+=`<th rowspan="2" class="plot-col-hdr">${t('col.plot')}</th>`;
  h+=`<th colspan="2" class="wk-th">${t('hdr.weeding')}</th>`;
  h+='</tr><tr>';
  rounds.forEach((r,ri)=>h+=`<th class="p-th" style="min-width:130px;">${periodBtn('weeding', ri, n, m)}</th>`);
  h+='</tr></thead><tbody>';

  // Select-all row
  h+=`<tr class="select-all-tr"><td style="text-align:right;font-size:10px;color:#666;font-weight:600;padding-right:8px;letter-spacing:.3px">${t('act.selectAll')}</td>`;
  rounds.forEach(r=>{
    const all = plots.every(p => s.weeding[p]?.[r]);
    h+=`<td class="check-td${all?' ticked':''}" style="background:#eef6ff" onclick="toggleAllWeeding('${r}')"></td>`;
  });
  h+='</tr>';

  plots.forEach(plot=>{
    h+=`<tr><td class="plot-td">${plot}</td>`;
    rounds.forEach(r=>{
      const v=s.weeding[plot]?.[r]||false;
      h+=`<td class="check-td${v?' ticked':''}" onclick="togWeeding('${n}','${m}','${plot}','${r}',this)"></td>`;
    });
    h+='</tr>';
  });
  h+=`<tr class="jumlah-tr"><td>${t('sum.jumlahPlot')}</td>`;
  rounds.forEach(r=>h+=`<td>${plots.filter(p=>s.weeding[p]?.[r]).length}</td>`);
  h+='</tr></tbody>';
  document.getElementById('weeding-table').innerHTML=h;
  renderSchedCount('weeding');
}
function togWeeding(n,m,plot,r,el){
  if(!canEditSchedule) return;
  const s=getState(n,m);
  if(!s.weeding[plot]) s.weeding[plot]={R1:false,R2:false};
  s.weeding[plot][r]=!s.weeding[plot][r];
  el.textContent='';
  el.classList.toggle('ticked',s.weeding[plot][r]);
  renderWeeding();
  autoSyncRecords();
  persistStateSoon(n, m);
}
function toggleAllWeeding(r){
  if(!canEditSchedule) return;
  const n=getNursery(), m=getMonth(), s=getState(n,m);
  const plots=NURSERY_PLOTS[n];
  const all = plots.every(p => s.weeding[p]?.[r]);
  plots.forEach(p => {
    if (!s.weeding[p]) s.weeding[p] = {R1:false, R2:false};
    s.weeding[p][r] = !all;
  });
  renderWeeding();
  autoSyncRecords();
  persistStateSoon(getNursery(), getMonth());
}

/* ════════════════════════════
   INTERROW SPRAY TABLE
════════════════════════════ */
function updateInterrowChem(ri, ci, v){
  if(!canEditSchedule) return;
  const cfg = getState(editNursery(),getMonth()).interrowConfig[ri][ci];
  cfg.chem = v;
  cfg.chem_unit = getUnitForChem(v);
  /* Its own dose too, the same rule P&D follows: a dose belongs to the
     chemical, so leaving the previous one behind makes the column read as
     the chemical that is no longer in it. */
  const d = getDoseForChem(v);
  if (d != null) cfg.chem_dose = d;
  renderInterrow();
  try { renderSchedSummary(); } catch (_) {}
  persistStateSoon(editNursery(), getMonth());
}

/* Which activator goes in the tank with it. Until now there was a dose box
   and no name — every round printed the word "Activator" whatever was
   actually mixed. The list is the sticker-tagged chemicals, the same list
   P&D picks Bond from, because that is what the Setting page holds them as. */
function updateInterrowAct(ri, ci, v){
  if(!canEditSchedule) return;
  const cfg = getState(editNursery(),getMonth()).interrowConfig[ri][ci];
  cfg.activator = v;
  cfg.activator_unit = getUnitForChem(v);
  const d = getDoseForChem(v);
  if (d != null) cfg.activator_dose = d;
  renderInterrow();
  try { renderSchedSummary(); } catch (_) {}
  persistStateSoon(editNursery(), getMonth());
}
function updateInterrowDose(ri, ci, f, v){
  if(!canEditSchedule) return;
  getState(editNursery(),getMonth()).interrowConfig[ri][ci][f] = v;
  renderInterrow();
  persistStateSoon(editNursery(), getMonth());
}
function addInterrowRound(){
  if(!canEditSchedule) return;
  const s = getState(getNursery(),getMonth());
  if (s.interrowConfig.length >= 6) return;
  s.interrowConfig.push([{chem:'Basta', chem_dose:200, chem_unit:'mL', activator:'Activator', activator_dose:15, activator_unit:'mL'}]);
  NURSERY_PLOTS[getNursery()].forEach(p => {
    if (!s.interrow[p]) s.interrow[p] = [];
    s.interrow[p].push([false]);
  });
  renderInterrow();
  askNewRoundDates('interrow', s.interrowConfig.length - 1);
}
function removeInterrowRound(){
  if(!canEditSchedule) return;
  const s = getState(getNursery(),getMonth());
  if (s.interrowConfig.length <= 1) return;
  // The dates go with it, or the next round added would inherit the dates
  // of the one that was removed.
  delete periodsOf(s, 'interrow')[s.interrowConfig.length - 1];
  s.interrowConfig.pop();
  NURSERY_PLOTS[getNursery()].forEach(p => {
    if (s.interrow[p]) s.interrow[p].pop();
  });
  renderInterrow();
  autoSyncRecords();
  persistStateSoon(getNursery(), getMonth());
}
function addInterrowCol(ri){
  if(!canEditSchedule) return;
  const s = getState(getNursery(),getMonth());
  if (!s.interrowConfig[ri] || s.interrowConfig[ri].length >= 6) return;
  s.interrowConfig[ri].push({chem:'Basta', chem_dose:200, chem_unit:'mL', activator:'Activator', activator_dose:15, activator_unit:'mL'});
  NURSERY_PLOTS[getNursery()].forEach(p => {
    if (!s.interrow[p]) s.interrow[p] = [];
    if (!s.interrow[p][ri]) s.interrow[p][ri] = [];
    s.interrow[p][ri].push(false);
  });
  renderInterrow();
}
function removeInterrowCol(ri){
  if(!canEditSchedule) return;
  const s = getState(getNursery(),getMonth());
  if (!s.interrowConfig[ri] || s.interrowConfig[ri].length <= 1) return;
  s.interrowConfig[ri].pop();
  NURSERY_PLOTS[getNursery()].forEach(p => {
    if (s.interrow[p]?.[ri]) s.interrow[p][ri].pop();
  });
  renderInterrow();
  autoSyncRecords();
  persistStateSoon(getNursery(), getMonth());
}

function renderInterrow() {
  if (!document.getElementById('interrow-table')) return;
  const n=getNursery(), m=getMonth(), s=getState(n,m), plots=NURSERY_PLOTS[n];
  const cfg=s.interrowConfig;
  const totalCols = cfg.reduce((sum, r) => sum + r.length, 0);
  let h='<thead>';

  // Row 1: PLOT (rowspan=5) + master header with + Round / − Round
  h+='<tr>';
  h+=`<th rowspan="5" class="plot-col-hdr">${t('col.plot')}</th>`;
  h+=`<th colspan="${totalCols}" class="wk-th">
    <div class="th-flex">
      <span class="th-title">${t('hdr.interrowRounds')}</span>
      <span class="th-actions">
        <button class="th-action-btn" onclick="addInterrowRound()">${t('act.addRound')}</button>
        ${cfg.length>1?`<button class="th-action-btn th-action-danger" onclick="removeInterrowRound()">${t('act.removeRound')}</button>`:''}
      </span>
    </div>
  </th>`;
  h+='</tr>';

  // Row 2: Per-round headers with + Col / − Col
  h+='<tr>';
  cfg.forEach((round, ri) => {
    h+=`<th colspan="${round.length}" class="wk-th" style="background:#0d7a47;">
      <div class="th-flex">
        <span class="th-title">${periodBtn('interrow', ri, n, m)}</span>
        <span class="th-actions">
          <button class="th-action-btn" onclick="addInterrowCol(${ri})">${t('act.addCol')}</button>
          ${round.length>1?`<button class="th-action-btn th-action-danger" onclick="removeInterrowCol(${ri})">${t('act.removeCol')}</button>`:''}
        </span>
      </div>
    </th>`;
  });
  h+='</tr>';

  // Row 3: Chemical dropdown + dose
  h+='<tr>';
  cfg.forEach((round, ri) => {
    round.forEach((c, ci) => {
      h+=`<th class="hdr-input-cell" style="background:#f0f9ff !important;">
        ${mkSel(taggedNames('interrow'),c.chem,`updateInterrowChem(${ri},${ci},this.value)`)}
        ${mkDose(c.chem_dose,c.chem_unit,`updateInterrowDose(${ri},${ci},'chem_dose',+this.value)`)}
      </th>`;
    });
  });
  h+='</tr>';

  // Row 4: Activator dose
  h+='<tr>';
  cfg.forEach((round, ri) => {
    round.forEach((c, ci) => {
      h+=`<th class="hdr-input-cell sticker-bg">
        <div style="font-size:10px;font-weight:700;color:var(--text-muted);margin-bottom:4px;letter-spacing:0.5px;">${t('hdr.activator')}</div>
        ${mkSel(taggedNames('sticker'),interrowAct(c),`updateInterrowAct(${ri},${ci},this.value)`)}
        ${mkDose(c.activator_dose,c.activator_unit,`updateInterrowDose(${ri},${ci},'activator_dose',+this.value)`)}
      </th>`;
    });
  });
  h+='</tr></thead><tbody>';

  // Select-all row
  h+=`<tr class="select-all-tr"><td style="text-align:right;font-size:10px;color:#666;font-weight:600;padding-right:8px;letter-spacing:.3px">${t('act.selectAll')}</td>`;
  cfg.forEach((round, ri) => {
    round.forEach((_, ci) => {
      const all = plots.every(p => s.interrow[p]?.[ri]?.[ci]);
      h+=`<td class="check-td${all?' ticked':''}" style="background:#eef6ff" onclick="toggleAllInterrow(${ri},${ci})" title="${t('act.selectAll')} ${periodText('interrow', ri, n, m)}"></td>`;
    });
  });
  h+='</tr>';

  // Plot rows
  plots.forEach(plot=>{
    h+=`<tr><td class="plot-td">${plot}</td>`;
    cfg.forEach((round, ri) => {
      round.forEach((_, ci) => {
        const v=s.interrow[plot]?.[ri]?.[ci]||false;
        h+=`<td class="check-td${v?' ticked':''}" onclick="togInterrow('${n}','${m}','${plot}',${ri},${ci},this)"></td>`;
      });
    });
    h+='</tr>';
  });

  // Jumlah Plot
  h+=`<tr class="jumlah-tr"><td>${t('sum.jumlahPlot')}</td>`;
  cfg.forEach((round, ri) => {
    round.forEach((_, ci) => {
      h+=`<td>${plots.filter(p=>s.interrow[p]?.[ri]?.[ci]).length}</td>`;
    });
  });
  h+='</tr>';

  // Jumlah Bibit
  h+=`<tr class="jumlah-tr"><td>${t('sum.jumlahBibit')}</td>`;
  cfg.forEach((round, ri) => {
    round.forEach((_, ci) => {
      const seed = sumSeedlings(n, plots, p => s.interrow[p]?.[ri]?.[ci]);
      h+=`<td>${seed ? seed.toLocaleString() : '—'}</td>`;
    });
  });
  h+='</tr>';

  // Max Racun Guna — 1 decimal (same formula as P&D)
  h+=`<tr class="jumlah-tr"><td>${t('sum.maxRacun')}</td>`;
  cfg.forEach((round, ri) => {
    round.forEach((c, ci) => {
      const caps = plotCaps(n, plots, p => s.interrow[p]?.[ri]?.[ci]);
      h+=`<td>${calcMaxChem(caps, c.chem, c.chem_dose, c.chem_unit)}</td>`;
    });
  });
  h+='</tr>';

  // Max Activator Guna — 1 decimal
  h+=`<tr class="jumlah-tr"><td>${t('sum.maxActivator')}</td>`;
  cfg.forEach((round, ri) => {
    round.forEach((c, ci) => {
      const caps = plotCaps(n, plots, p => s.interrow[p]?.[ri]?.[ci]);
      const usage = (!caps.length || !c.activator_dose) ? '—' : calcMaxChem(caps, interrowAct(c), c.activator_dose, c.activator_unit);
      h+=`<td>${usage}</td>`;
    });
  });
  h+='</tr></tbody>';
  document.getElementById('interrow-table').innerHTML=h;
  renderSchedCount('interrow');
}
function togInterrow(n,m,plot,ri,ci,el){
  if(!canEditSchedule) return;
  const s=getState(n,m);
  if(!s.interrow[plot]) s.interrow[plot]=[];
  if(!s.interrow[plot][ri]) s.interrow[plot][ri]=[];
  s.interrow[plot][ri][ci] = !s.interrow[plot][ri][ci];
  renderInterrow();
  autoSyncRecords();
  persistStateSoon(n, m);
}
function toggleAllInterrow(ri, ci){
  if(!canEditSchedule) return;
  const n=getNursery(), m=getMonth(), s=getState(n,m);
  const plots=NURSERY_PLOTS[n];
  const allTicked = plots.every(p => s.interrow[p]?.[ri]?.[ci]);
  plots.forEach(p => {
    if (!s.interrow[p]) s.interrow[p] = [];
    if (!s.interrow[p][ri]) s.interrow[p][ri] = [];
    s.interrow[p][ri][ci] = !allTicked;
  });
  renderInterrow();
  autoSyncRecords();
  persistStateSoon(getNursery(), getMonth());
}

/* ════════════════════════════
   SAVE SCHEDULE — builds the flat task list and publishes it for the worker app.
   localStorage removed — publishSchedule() is the Supabase seam (TODO below).
════════════════════════════ */
/* Publishes BOTH the flat task list (tasks — kept for whatever still reads
   it) and a full copy of the editable payload (payload — the SAME shape
   nops_maint_state carries, built by persistState()). The worker app
   (Barcode_Counter's loadSchedules()) reads nops_maint_published.payload,
   not nops_maint_state, deliberately: a tick written to nops_maint_state
   the moment it is made used to reach the field before anyone had pressed
   Sync, which is the whole thing Sync was supposed to gate. Needs
   nops_maint_published.payload — see RUN_ME_maint_published_payload.sql. */
function publishSchedule(n, m, tasks, payload) {
  if (!_supabase) return;
  [..._replantUnsent].forEach(k => { if (k.startsWith(`${n}|${m}|`)) _replantUnsent.delete(k); });
  try { updateReplantNotice(); } catch (_) {}
  _supabase.from('nops_maint_published')
    .upsert({ nursery: n, month: m, tasks: tasks, payload: payload, updated_at: new Date().toISOString() }, { onConflict: 'nursery,month' })
    .then(({ error }) => { if (error) console.warn('[maint] publish failed:', error.message); });
}
/* The button the Schedule tab actually presses: every nursery on the summary,
   not whichever one the top bar happened to be on — there is no top bar on
   this tab any more, and "Save Schedule" that saved one of four silently was
   the kind of thing nobody finds out about until a nursery has no tasks. */
function saveAllSchedules() {
  const names = capNurseries().filter(n => capPlots(n).length);
  const keys = (names.length ? names.map(schedKey) : Object.keys(NURSERY_PLOTS))
    .filter(Boolean);
  if (!keys.length) { alert('No nurseries to save — they come from Seedling Stock.'); return; }
  keys.forEach(k => saveSchedule(k, true));
  alert(`Schedule published for ${keys.length} nurser${keys.length === 1 ? 'y' : 'ies'}: ` +
        keys.map(stockLabel).join(', '));
}

/* W1..Wn and R1..Rn for a month, from the weeks somebody actually made.
   These lists were hardcoded four and two, which was right while the month
   invented its own weeks and wrong the moment weeks became something you
   add — a fifth week's ticks would have saved and never published. */
function weekKeys(n, m, prefix) {
  /* The BLOCKS this work has rounds in — W3 for a round starting on the
     15th, whether or not there is a W2. These keys are what the phone
     reads, and it looks up W3 when it is in week 3, so a round published
     under the wrong key is a job the worker never sees. */
  const kind = prefix === 'R' ? 'weeding' : 'pd';
  return weeksOf(n, m, kind).map(w => prefix + (w.slot + 1));
}

function saveSchedule(nursery, quiet) {
  const n = nursery || getNursery(), m = getMonth(), s = getState(n, m);
  const plots = NURSERY_PLOTS[n];
  /* The same numbering the records get, so a task and the row it becomes
     call the round by one name. */
  const RM = roundMaps(n, m, s);
  const tasks = [];
  let id = 1;

  // Build flat task list from schedule state
  const cfg = s.pdConfig;
  weekKeys(n, m, 'W').forEach(w => {
    const c = cfg[w];
    /* A block with no chemicals behind it publishes nothing rather than
       throwing on c.P. ensureRounds() fills these in, but it runs when the
       editor opens and this can be reached without opening it. */
    if (!c) return;
    plots.forEach(plot => {
      if (s.pd[w]?.[plot]?.P && c.P !== '—') {
        const pStick = c.P_sticker && c.P_sticker !== '—' ? ` + ${c.P_sticker} ${c.P_sticker_dose}${c.P_sticker_unit}` : '';
        tasks.push({ id:id++, type:'pd', plot, round:w,
          jenis:'Penyemburan racun kulat dan serangga',
          chemical:`${c.P} ${c.P_dose}${c.P_unit}${pStick}`,
          detail:`P — Serangga, ${w}` });
      }
      if (s.pd[w]?.[plot]?.D && c.D !== '—') {
        const dStick = c.D_sticker && c.D_sticker !== '—' ? ` + ${c.D_sticker} ${c.D_sticker_dose}${c.D_sticker_unit}` : '';
        tasks.push({ id:id++, type:'pd', plot, round:w,
          jenis:'Penyemburan racun kulat dan serangga',
          chemical:`${c.D} ${c.D_dose}${c.D_unit}${dStick}`,
          detail:`D — Kulat, ${w}` });
      }
    });
  });
  s.manuringConfig.forEach((round, ri) => {
    round.forEach((c, ci) => {
      plots.filter(p => s.manuring[p]?.[ri]?.[ci]).forEach(plot => {
        tasks.push({ id:id++, type:'manuring', plot, round:`Round ${RM.mn.get(plot, ri+1)}`,
          jenis:'Membaja',
          chemical:`${c.name} ${c.dose}${c.unit}`,
          detail:`Manuring Round ${RM.mn.get(plot, ri+1)}` });
      });
    });
  });
  weekKeys(n, m, 'R').forEach(r => {
    plots.filter(p => s.weeding[p]?.[r]).forEach(plot => {
      tasks.push({ id:id++, type:'weeding', plot, round:`Round ${RM.wd.get(plot, RM.num(r))}`,
        jenis:'Merumput',
        chemical:'Merumput dalam polibeg',
        detail:`Weeding Round ${RM.wd.get(plot, RM.num(r))}` });
    });
  });
  s.interrowConfig.forEach((round, ri) => {
    round.forEach((c, ci) => {
      plots.filter(p => s.interrow[p]?.[ri]?.[ci]).forEach(plot => {
        tasks.push({ id:id++, type:'interrow', plot, round:`Round ${RM.ir.get(plot, ri+1)}`,
          jenis:'Meracun rumput secara selingan',
          chemical:`${c.chem} ${c.chem_dose}${c.chem_unit} + ${interrowAct(c)} ${c.activator_dose}${c.activator_unit}`,
          detail:`Interrow Spray Round ${RM.ir.get(plot, ri+1)}` });
      });
    });
  });

  // Persist the full editable state (Supabase seam) — captured here so the
  // SAME payload can be copied into nops_maint_published below, rather
  // than built twice and risking the two drifting apart.
  const payload = persistState(n, m);

  // Publish the flat task list AND the payload for the worker app
  // (Supabase seam) — see publishSchedule()'s own comment.
  publishSchedule(n, m, tasks, payload);

  // Snapshot pd state so post-save edits get the modified highlight
  snapshotPdSaved(s);

  if (!quiet) showSaveToast(tasks.length);
  autoSyncRecords();
  renderPD();
}

function showSaveToast(taskCount) {
  const existing = document.getElementById('save-toast');
  if (existing) existing.remove();
  const t = document.createElement('div');
  t.id = 'save-toast';
  t.style.cssText = `position:fixed;top:70px;left:50%;transform:translateX(-50%);
    background:#0a6038;color:#fff;padding:12px 24px;border-radius:12px;
    font-size:13px;font-weight:600;z-index:300;box-shadow:0 4px 16px rgba(0,40,20,0.25);
    text-align:center;line-height:1.6;`;
  t.innerHTML = `✓ Schedule saved<br>
    <span style="font-size:11px;opacity:0.85;">${taskCount} tasks · saved to database</span>`;
  document.body.appendChild(t);
  setTimeout(() => { t.style.opacity='0'; t.style.transition='opacity 0.4s'; setTimeout(()=>t.remove(),400); }, 3500);
}

/* ════════════════════════════
   AUTO-SYNC WORK RECORDS FROM SCHEDULE
════════════════════════════ */
function syncRecordsFromSchedule() {
  if (!confirm('Regenerate work records from current schedule? Existing entries will be preserved.')) return;
  autoSyncRecords();
  alert(`Work records synced for ${NURSERY_LABELS[getNursery()]}.`);
}

/* ════════════════════════════
   WORK RECORDS
════════════════════════════ */
function pillCls(jenis) {
  const j=jenis.toLowerCase();
  if(j.includes('penyemburan'))   return 'pill-red';
  if(j.includes('rumput secara')) return 'pill-blue';
  if(j.includes('merumput'))      return 'pill-green';
  if(j.includes('membaja'))       return 'pill-amber';
  return 'pill-green';
}

/* ════════════════════════════════════════════════════════════════
   PLOT QUANTITY — linked to the Nursery Movement Report
   ────────────────────────────────────────────────────────────────
   A work record's Quantity is the seedling count standing in its plot
   on the date the work was done:

     per (plot, batch)  →  closing balance as at the record's date

   That is the Closing column of the Nursery Movement Report for the
   same plot, batch and date, so the two can be checked against each
   other directly — B1 / 237 on 20 Apr 2026 reads 870 in both.

   Closing is already net of 2nd culling (and 1st, 3rd, damaged and
   sold) up to that date. Nothing is deducted on top: a culling dated
   after the work had not happened yet when the work was done, so those
   seedlings were still standing and still had to be sprayed.

   A blank Batch on the record means every batch standing in that plot,
   summed. Listing batches ("234, 237, 241") restricts it to those.
════════════════════════════════════════════════════════════════ */

/* The arithmetic behind all of this lives in shared/shared_plot_movement.js:
   the movement report, this page and the payroll salary claim all quote the
   same closing balance, and three copies of it is three chances to disagree.
   The local names stay as thin aliases so nothing else here has to change. */
const _mvLogDate   = PlotMovement.logDate;
const _mvParseDate = PlotMovement.parseDate;

const _MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
/* YYYY-MM-DD for the <input type="date">; '' when there is no date yet. */
function _tarikhToISO(s) {
  const ms = _mvParseDate(s);
  if (ms == null) return '';
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
/* "20 Apr 2026" for reading — one format everywhere regardless of how the
   record was originally keyed. */
function _tarikhDisplay(s) {
  const ms = _mvParseDate(s);
  if (ms == null) return '-';
  const d = new Date(ms);
  return `${String(d.getUTCDate()).padStart(2, '0')} ${_MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/* Several days for one job, written the way somebody would say them.

   A job the crew did not finish in one morning is not two jobs, and the
   schedule asked for it once — so it stays one row, carrying the days it
   actually took. Written long, "01 Jul 2026, 02 Jul 2026" says the month and
   the year twice for no reason and does not fit the column; the parts the
   dates share are said once instead:

     one day                01 Jul 2026
     two, same month        01 & 02 Jul 2026
     three, same month      01, 02 & 03 Jul 2026
     spanning a month       30 Jun & 01 Jul 2026
     spanning a year        31 Dec 2025 & 01 Jan 2026

   Four or more is not worth reading across a table: the first day and a
   count, with all of them on the hover. */
function _datesDisplay(list) {
  const ds = (list || []).map((s) => _mvParseDate(s)).filter((ms) => ms != null)
    .sort((a, b) => a - b).map((ms) => new Date(ms));
  if (!ds.length) return '-';
  if (ds.length === 1) return _tarikhDisplay(list[0]);

  const day   = (d) => String(d.getUTCDate()).padStart(2, '0');
  const mon   = (d) => _MONTHS_SHORT[d.getUTCMonth()];
  const year  = (d) => d.getUTCFullYear();
  const join  = (parts) => (parts.length === 2
    ? `${parts[0]} & ${parts[1]}`
    : `${parts.slice(0, -1).join(', ')} & ${parts[parts.length - 1]}`);

  if (ds.length > 3) {
    const first = `${day(ds[0])} ${mon(ds[0])} ${year(ds[0])}`;
    return `${first} +${ds.length - 1}`;
  }

  const sameYear  = ds.every((d) => year(d) === year(ds[0]));
  const sameMonth = sameYear && ds.every((d) => mon(d) === mon(ds[0]));

  if (sameMonth) return `${join(ds.map(day))} ${mon(ds[0])} ${year(ds[0])}`;
  if (sameYear)  return `${join(ds.map((d) => `${day(d)} ${mon(d)}`))} ${year(ds[0])}`;
  return join(ds.map((d) => `${day(d)} ${mon(d)} ${year(d)}`));
}

/* The date cell. One day reads exactly as it always has; more than one says
   so, and says which on hover. */
function _dateCell(r) {
  const ds = Array.isArray(r._fieldDates) ? r._fieldDates : null;
  if (!ds || ds.length < 2) return _tarikhDisplay(r.tarikh);
  const all = ds.map((d) => _tarikhDisplay(d)).join(', ');
  const tip = `Worked over ${ds.length} days: ${all}. The schedule asked for `
            + 'this job once, so it stays one row.';
  return `<span class="date-multi" title="${tip.replace(/"/g, '&quot;')}">`
       + `${_datesDisplay(ds)}</span>`;
}

/* THE DASH GOES WHERE THE CHIP SPEAKS — *"符号 - 就不用了"*, over a cell
   reading `-` above WAITING FOR APPROVAL and a day.

   The dash means the office has keyed no date, and on an ordinary row that
   is worth saying: an empty cell reads as a column that failed to draw.
   Under a chip it says nothing the chip does not already say, in a place
   where it reads as a CONTRADICTION — a dash over a date, with nothing
   between them to say the two are about different things.

   It is only ever the DASH that goes. A row carrying a day of its own keeps
   it whatever is underneath (the office's own N20-R: `10 Nov 2026` with a
   claim for the 21st under it), because those really are two facts and
   dropping either is the one thing this cell must not do. */
/* AND THE CHIP IS A PENDING THING ONLY — *"Approved tab 的橙色 完全不需要
   这个功能"*.

   It was drawn on both tabs, because a row the conductor signed off CAN
   still carry a second worker's record waiting on it, and the argument was
   that the Approved tab says the opposite of waiting so such a row has to
   say so. The office looked for one, could not find one, and then said what
   the orange had really been for: *"只是我看到我即将check的行有没有工人的
   记录还没进来"* — a warning, before pressing Check, that somebody's work
   was still outstanding on that row.

   THE WARNING IS GONE BECAUSE THE FAULT IT WARNED ABOUT IS. A record
   verified after the row was checked used to reach nothing at all; it is
   let in now, the worker and his walk, which is the change in
   applyFieldRecords and the office's own ruling on it. There is nothing
   left to be warned about before pressing Check, so the orange on that tab
   is a question sitting on the one list that holds answers.

   WHAT IT COSTS, named rather than buried: a record still waiting on an
   approved row is now on NO tab of this page. It is not lost and it is in
   no count here, so no number promises a row nobody can find — it is
   sitting in the Field Conductor's Verify Hub, which is where it is
   waiting, and the moment he presses Verify it lands on the row by itself.

   THE SENTENCE HAS ONE CASE LEFT and the office kept it: a PENDING row
   carrying a day of its own — their own N20-R, `10 Nov 2026` with a claim
   for the 21st under it. Two dates one above the other with nothing between
   them is a question, and the sentence is the one thing that answers it. A
   pending row whose own date is a dash is the day and nothing else, which
   is every row they were looking at; the hover carries the whole sentence
   and the worker names either way. */
function _dateWithChip(r, list) {
  const cell = _dateCell(r);
  if (_recSection !== 'pending' && _recSection !== 'all') return cell;
  /* ON ALL, AN APPROVED ROW IS ANSWERED THE WAY IT IS ON APPROVED: no chip.
     The office saw a checked row wearing WAITING FOR APPROVAL on another
     machine, which was this tab; on Approved it never shows. */
  if (_recSection === 'all' && _recApproved(r)) return cell;
  const bare = cell === '-';
  const chip = _waitingChip(list, { label: !bare });
  return (chip && bare) ? chip : cell + chip;
}

const _mvPlotKey    = PlotMovement.plotKey;
const _mvBatchKey   = PlotMovement.batchKey;
const _mvBatchList  = PlotMovement.batchList;
const _mvSigned     = PlotMovement.signed;
const _mvFetchAll   = PlotMovement.fetchAll;
const _liveCount    = PlotMovement.liveCount;
const linkedPlotQty = PlotMovement.linkedQty;
const recQty        = PlotMovement.recQty;
function loadMovementData() { return PlotMovement.load(_supabase); }

/* Quantity cell. A linked value is marked with 🔗 and explains itself on
   hover, so nobody mistakes a derived number for one somebody keyed. */
function _qtyCell(r) {
  const q = recQty(r);
  if (q.value === null) return '—';
  const txt = q.value.toLocaleString();
  /* Held, not live. A checked row's figure was written down when it was
     checked and no longer follows the batch report — said on the cell, or a
     number that has stopped moving looks like one that is still moving. */
  if (q.frozen) {
    const tip = `Held at ${txt} when this row was checked, so the batch report `
              + 'no longer moves it. Uncheck the row to put it back to live.';
    /* No padlock. The whole row is tinted and badged Checked, so the emoji
       was a third copy of the same fact sitting in front of the one column
       people read down for the number itself. */
    return `<span class="qty-frozen" title="${tip.replace(/"/g, '&quot;')}">${txt}</span>`;
  }
  /* KEYED BY HAND, and it wears NOTHING. A mark was put here for a few
     hours and the office took it off: on this screen the ABSENCE is the
     signal — *"如果图二我看到没虚线我还是要check"* — so a line on a figure
     that is somebody's own override says the opposite of what they read it
     as. The hover it carried is in the record dialog, which is where the
     comparison belongs. */
  if (!q.linked) return txt;
  const i = q.info;
  const scope = i.allBatches
    ? `all batches in plot ${r.plot}`
    : `batch ${i.batches.join(', ')}`;
  const when = i.asOf ? `as at ${i.asOf}` : 'standing today (no date keyed)';
  /* Interrow sprays the ground between the rows, which a 2nd culling does not
     shrink — so its figure keeps the culled seedlings in, and is higher than
     the P & D row beside it on the same plot. Said here, because a number
     that differs from the one above it with no explanation reads as a fault. */
  const plus = i.keptCull2
    ? ` Interrow spraying keeps the 2nd culling in — ${numMY(i.cull2)} culled seedlings are counted, because the rows they stood in are still sprayed.`
    : (i.cull2Inside
        ? ` A 2nd culling of ${numMY(i.cull2Inside)} is inside the 3rd culling of ${numMY(i.cull3)} and is not taken off again, same as the Summary Report.`
        : '');
  const off = i.exclBal
    ? ` The ${numMY(i.culledBal)} left behind a transfer to the -R plot is the culled balance and is NOT counted.`
    : '';
  /* A batch taken out by the 3rd-culling rule is SAID, not dropped in
     silence: a figure with a batch taken out of it and a figure that never
     had one read exactly alike, which is how the old one went unquestioned. */
  const gone = (i.goneBatches && i.goneBatches.length)
    ? ` Batch ${i.goneBatches.join(', ')} has been 3rd culled by this date and is off this plot, so the ${numMY(i.goneQty)} the ledger still shows for it is NOT counted.`
    : '';
  const tip = `Linked from the batch report — ${scope}, ${when}. This is the Summary Report's closing balance for the same plot, batch and date.${plus}${off}${gone} Key a number here to override.`;
  /* No underline: the office reads a dotted figure as one to check, and a linked figure is the one to leave alone. */
  return `<span title="${tip.replace(/"/g, '&quot;')}">🔗 ${txt}</span>`;
}

/* Batch cell. An empty batch cell means EVERY batch standing on that plot
   that day — that is what leaving it blank has always meant, and it is what
   the quantity beside it is already counting. It was drawn as a dash, which
   read as nobody knowing, while the answer sat in the batch report. So the
   names are filled in from there and marked 🔗 the same way the quantity is,
   with the keyed value still winning. */
function _batchCell(r) {
  const b = PlotMovement.recBatches(r);
  if (!b.value) {
    /* Nothing to name, and TWO different reasons for it. A plot whose
       batches have all been 3rd culled is empty on purpose and says so;
       a plot the ledger simply has no movement for is the old dash. */
    if (b.info && b.info.allGone) {
      const tip = `Every batch this plot held — ${b.info.goneBatches.join(', ')} — has been 3rd culled by this date, so nothing of them is standing here. After a 3rd culling a batch is off the main plot; at most it is on the -R plot.`;
      return `<span class="batch-gone" title="${tip.replace(/"/g, '&quot;')}">—</span>`;
    }
    /* THE OTHER WAY A PLOT EMPTIES, and it reads identically without this:
       every batch that was ever here has gone — sold, transplanted on,
       transferred — leaving the ledger with movement and nothing standing.
       A bare dash there says "no answer" about a plot the batch report has
       a perfectly good answer for. */
    if (b.info && b.info.allEmpty) {
      const tip = `Every batch this plot held — ${b.info.emptyBatches.join(', ')} — has nothing standing by this date, nought or below, so there is nothing here to name.`;
      return `<span class="batch-gone" title="${tip.replace(/"/g, '&quot;')}">—</span>`;
    }
    return '—';
  }
  /* THE MARKS ARE SWAPPED, on the office's instruction: a row whose batch
     the report has (linked, or a batch typed that agrees with it) is plain,
     and a batch typed by hand that the report does NOT have carries the
     dotted line — that one is the row to check. */
  if (b.frozen || b.linked) {
    const tip = b.agrees || b.frozen
      ? 'Batch matches the batch report.'
      : `No batch keyed, so this row covers every batch standing on plot ${r.plot}.`;
    return `<span title="${tip.replace(/"/g, '&quot;')}">${esc(b.value)}</span>`;
  }
  if (b.differs) {
    return `<span class="batch-differs" title="Keyed by hand, and it is not what the batch report has standing on plot ${esc(r.plot)} — check it.">${esc(b.value)}</span>`;
  }
  return esc(b.value);
}

/* P & D, Manuring, Weeding, Interrow — PAYROLL_TYPES' own order, which is the
   order every other list of the four on this page uses. Taken from there
   rather than written out again, so a work type added to that table does not
   quietly sort itself to the bottom here.
   A jenis none of them matches sorts after the four, by its own text, so a
   row is never dropped out of sight by not being recognised. */
let _jenisRankCache = null;
function _jenisRank(j) {
  if (!_jenisRankCache) {
    _jenisRankCache = {};
    Object.keys(PAYROLL_TYPES).forEach((k, i) => {
      const key = jenisKey(PAYROLL_TYPES[k].jenis);
      if (key && _jenisRankCache[key] === undefined) _jenisRankCache[key] = i;
    });
  }
  const r = _jenisRankCache[jenisKey(j)];
  return r === undefined ? 99 : r;
}

/* WHICH MONTH A ROW BELONGS TO.

   The schedule has always been stored per (nursery, month). The work RECORDS
   were not: one JSONB list for the whole system, and a generated row's slot
   -- pd|W1|P|N15 -- is the same string in every month. So stepping to October
   and syncing matched October's round 1 against SEPTEMBER's row and reused
   it. Nothing was deleted; September was RELABELLED as October, which is why
   a month that has gone by cannot be printed again.

   It was invisible while the field refilled the date and quantity every
   month. Once a full cell stopped being overwritten, September's hand-keyed
   figures rode into October, which is the opposite of what a new month is.

   Every row is stamped -- stampRecordMonths() does the ones that predate this
   on the first load -- so the test is exact. It used to answer YES for a row
   with no month, on the reasoning that nothing should vanish. That put every
   old row in EVERY month: open October and September is still sitting there.
   Worse, the sync would then have stamped them October and September would
   have been gone for good. */
function _recInMonth(r, m) { return !!r && r._month === m; }

/* WHICH MONTH A SAVED ROW REALLY BELONGS TO.

   Two jobs, one rule.

   The rows that predate months carry no stamp at all. And a worse case: the
   first version of this shipped the stamping INSIDE the sync, so opening
   October stamped every one of September rows "Oct 2026" -- the list then
   read October at the top and September down the page, which is what the
   office saw.

   A row knows its own month: the day the work was done. So a nursery whose
   rows are stamped one month while a CLEAR MAJORITY of its dated rows fall in
   another is stamped wrong, and the dates win. Undated rows -- planned, never
   done -- ride with their nursery, because they came out of that same
   schedule in the same pass.

   A clear majority, not any majority, so one job done late cannot drag a
   month with it: a September row worked on the 2nd of October stays in
   September, which is where its schedule asked for it.

   Self-correcting and then still: once the stamps agree with the dates,
   nothing moves on any later load. */
function stampRecordMonths() {
  const onScreen = (() => { try { return getMonth(); } catch (_) { return null; } })();
  const nurseryOf = (plot) => Object.keys(NURSERY_PLOTS)
    .find(n => (NURSERY_PLOTS[n] || []).includes(plot)) || '(none)';

  const byNursery = {};
  records.forEach(r => {
    if (!r) return;
    const n = nurseryOf(r.plot);
    (byNursery[n] || (byNursery[n] = [])).push(r);
  });

  let moved = 0;
  const said = {};
  Object.keys(byNursery).forEach(n => {
    const rows = byNursery[n];
    const tally = {};
    let dated = 0;
    rows.forEach(r => {
      const lbl = MJMMaintField.isoMonthLabel(_tarikhToISO(r.tarikh));
      if (!lbl) return;
      dated++;
      tally[lbl] = (tally[lbl] || 0) + 1;
    });
    const top = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0];
    const clear = !!top && tally[top] * 2 > dated;

    /* ONLY A NURSERY THAT IS NOT MONTH-AWARE YET IS REPAIRED.

       This is a repair for one fault and one only: rows that predate months,
       and rows the first version stamped all alike inside the sync. Both
       leave a nursery whose rows carry ONE stamp, or none, while the dates
       say something else.

       A nursery already carrying more than one month has been through a sync
       since and knows its own months. Touching it is how a September row
       WORKED ON THE 2nd OF OCTOBER gets dragged into October — and the row it
       leaves behind in September is then rebuilt blank by the next sync, so
       the month grows a duplicate with no date and a live quantity. A job
       done late belongs to the month whose schedule asked for it.

       I had this per-row for a while, which is precisely that mistake. */
    const stamps = new Set(rows.map(r => r && r._month).filter(Boolean));
    if (stamps.size > 1) return;

    rows.forEach(r => {
      const want = clear ? top : (r._month || top || onScreen || null);
      if (!want || r._month === want) return;
      r._month = want;
      moved++;
      said[n] = want;
    });
  });

  if (moved) console.info('[maint] ' + moved + ' rows put back under the month their '
                        + 'dates say they belong to:', said);
  return moved;
}

/* THE DAY IT WAS DONE, then the round, then something settled.

   A row with no date yet has not happened, so it sits at the end rather than
   the top — '-' would sort before every real date. Two rows on one day go in
   round order, which is the order they were planned in, and the last two
   tests only exist so the order cannot wobble between one render and the
   next.

   Pulled out on its own because the Work Record and the WORKER RECORD want
   the same answer under different headings: one groups by work type, the
   other is one sheet per work type and groups by plot. Both then want the
   days in the order they happened. */
function _recDayOrder(a, b) {
  const day = r => {
    const d = String(r.tarikh || '').trim();
    return (!d || d === '-') ? '9999-99-99' : d;
  };
  const da = day(a), db = day(b);
  const ra = _recRound(a.racun), rb = _recRound(b.racun);
  /* A row with no day yet has no date to sort by, so the round decides:
     Round 1 with no day comes before Round 2 on the 21st. */
  const undated = da === '9999-99-99' || db === '9999-99-99';
  if (undated && ra !== rb) return ra - rb;
  if (da !== db) return da < db ? -1 : 1;
  if (ra !== rb) return ra - rb;
  const ca = String(a.racun || ''), cb = String(b.racun || '');
  if (ca !== cb) return ca < cb ? -1 : 1;
  return (a.id || 0) - (b.id || 0);
}

/* Work type, then the day it was done. */
function _recRowOrder(a, b) {
  const ja = _jenisRank(a.jenis), jb = _jenisRank(b.jenis);
  if (ja !== jb) return ja - jb;
  if (ja === 99) {
    const na = String(a.jenis || ''), nb = String(b.jenis || '');
    if (na !== nb) return na < nb ? -1 : 1;
  }
  return _recDayOrder(a, b);
}

/* ── THE WORK RECORDS PAGE: SHARED PIECES ─────────────────────────────────
   One slim progress strip and one icon button, so the approved list and the
   sent-back list draw their actions the same way. An icon button carries its
   old WORD as hidden text: the tooltip, a screen reader and anything reading
   the button's text all still read "Edit" or "Del", and the handler it calls
   is exactly the one the word button called. */
const _REC_ICONS = {
  check: '<path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/>',
  undo:  '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 00-9-9 9 9 0 00-6 2.3L3 13"/>',
  edit:  '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/>'
};
function _recIconBtn(icon, cls, onclick, label, tip) {
  return `<button type="button" class="btn btn-sm btn-act ${cls}" onclick="${onclick}" `
    + `title="${esc(tip || label)}" aria-label="${esc(label)}">`
    + `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" `
    + `stroke-linejoin="round" aria-hidden="true">${_REC_ICONS[icon]}</svg>`
    + `<span class="sr-only">${esc(label)}</span></button>`;
}

/* ── APPROVED, AND IT IS ONE SENTENCE IN ONE PLACE ────────────────────────
   A row is approved when the field did it and the conductor signed it off.
   `_fieldIds` is only ever set from loadFieldRecords, which is
   `_verifiedOnly`, so a linked row is work that has been through both
   hands. The old Gaia tick still counts where somebody set it: it was the
   only way to say "done" before the portal existed.

   It was written out inline for the DONE count and nowhere else. It decides
   which of two TABS a row lands in now, so a second copy of it would be the
   strip at the top disagreeing with the table under it about the same row.

   ── AND A CHECKED ROW IS APPROVED, which the first version missed ────────

   The office found two of their own rows under Pending — U13, 07 Nov, both
   wearing ✓ CHECKED — and said where they belong: *"现在在pending 这两行是
   当初我在approved那边手动加的 要进去approved而不是pending"*.

   THEY WERE KEYED BY HAND, so there is no field record behind them and
   nobody ever set Gaia: on the two tests above they read as not approved.
   And **nothing anybody could do would ever move them off Pending** —
   there is no submission to approve — which is the one thing a to-do list
   must not hold: *a list of work nobody can do is a list nobody reads*.

   CHECKED IS A SIGNATURE, and the strongest one on this page. Only
   `toggleChecked` sets it, by a deliberate press; it writes `qtyFrozen` so
   the figure stops being a formula, `syncTicks` refuses to touch the row
   afterwards, and it is what puts the row on the payroll claim. A row the
   office has settled and is being PAID on cannot be waiting for a
   conductor.

   It also closes a way an approved row could fall BACK into Pending on its
   own: `applyFieldRecords` drops `_fieldIds` when a record stops pairing
   and leaves the values, so a row that really was verified would have
   reappeared under Pending with nothing saying why. Checked holds it.

   WHAT THIS DELIBERATELY DOES NOT DO: a hand-keyed row that is NOT checked
   stays in Pending. That is the office's own first sentence — *"tick了的
   schedule全部会在这里出现"* — a row they have keyed and not yet agreed is
   exactly what Pending is for, and reading every hand-keyed row as approved
   would leave Pending holding nothing but unmatched phone submissions.
   ─────────────────────────────────────────────────────────────────────── */
/* A row the OFFICE added by hand is approved too, checked or not: the
   office asked for an unchecked hand row to stay on Approved. Hand means
   no schedule slot and not drawn for a phone record, or marked _byHand
   (added by hand onto a scheduled slot). A date typed onto a scheduled
   row is not a row added by hand, so it does not count. */
const _recByHand = (r) => !!r._byHand
  || (!r._src && !r._fromFieldRow);
const _recApproved = (r) =>
  (Array.isArray(r._fieldIds) && r._fieldIds.length > 0) || !!r.gaia
  || !!r.checked || _recByHand(r);

/* The Checked filter on the Actions heading: a funnel icon and a small menu,
   "加这样的icon就可以了 不要drop down". The value lives in #rf-filter-check. */
function toggleRecChkMenu(ev) {
  if (ev) ev.stopPropagation();
  const m = document.getElementById('rec-chk-menu');
  if (!m) return;
  const v = document.getElementById('rf-filter-check').value;
  m.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === v));
  m.hidden = !m.hidden;
}
function setRecChk(v) {
  const inp = document.getElementById('rf-filter-check');
  inp.value = v;
  document.getElementById('rec-chk-menu').hidden = true;
  document.getElementById('rec-chk-btn').classList.toggle('on', !!v);
  renderRecords();
}
/* The Remark filter, the same funnel and menu as Actions:
   Photo provided / No photo / - (no photo check). Value in #rf-filter-proof. */
function toggleRecProofMenu(ev) {
  if (ev) ev.stopPropagation();
  const m = document.getElementById('rec-proof-menu');
  if (!m) return;
  const v = document.getElementById('rf-filter-proof').value;
  m.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === v));
  m.hidden = !m.hidden;
}
function setRecProof(v) {
  document.getElementById('rf-filter-proof').value = v;
  document.getElementById('rec-proof-menu').hidden = true;
  document.getElementById('rec-proof-btn').classList.toggle('on', !!v);
  renderRecords();
}
document.addEventListener('click', (e) => {
  const m = document.getElementById('rec-proof-menu');
  if (m && !m.hidden && !e.target.closest('#rec-proof-menu')) m.hidden = true;
});
document.addEventListener('click', (e) => {
  const m = document.getElementById('rec-chk-menu');
  if (m && !m.hidden && !e.target.closest('#rec-chk-menu')) m.hidden = true;
});

function renderRecords() {
  const jF   = document.getElementById('rf-filter-jenis').value;
  const pF   = document.getElementById('rf-filter-plot').value;
  const dF   = document.getElementById('rf-filter-date').value.trim().toLowerCase();
  const nF   = getNursery();   // always follows topbar nursery selector

  /* The second part of this list — the submissions that were sent back —
     answers the same question under the same filters, so it is redrawn from
     here rather than from its own set of callers. Before the early return
     below: a month with no scheduled rows can still have a record waiting to
     be approved, and that is exactly when somebody is looking for it. */
  try { renderRejectedSubmissions({ nursery: nF, jenis: jF, plot: pF, date: dF }); }
  catch (e) { console.warn('[maint] sent-back list could not be drawn:', e); }

  // Only show records whose plot belongs to the current nursery, and whose
  // MONTH is the one on the topbar — the list holds every month now, not just
  // the one last synced. See _recInMonth.
  const nurseryPlots = NURSERY_PLOTS[nF];
  const mF = getMonth();

  const filtered = records.filter(r => {
    if (!nurseryPlots.includes(r.plot)) return false;
    if (!_recInMonth(r, mF)) return false;
    if (jF && r.jenis !== jF) return false;
    if (pF && r.plot !== pF) return false;
    // Match either the stored value or the "20 Apr 2026" form on screen.
    /* Every day the row carries, not just the first: a job worked on the
       1st and the 2nd must be found by searching for either. */
    if (dF) {
      const days = Array.isArray(r._fieldDates) && r._fieldDates.length
        ? r._fieldDates : [r.tarikh];
      const hay = days.map((x) => `${x || ''} ${_tarikhDisplay(x)}`).join(' ').toLowerCase();
      if (!hay.includes(dF)) return false;
    }
    return true;
  });

  /* WHICH OF THE TWO TABS THIS ROW IS IN. The office split the list in
     three and said what each one holds: Pending is every ticked schedule
     row that is not agreed yet, Approved is *"FC approved了的"*. One table,
     one body and one renderer serve both -- see switchRecSection for why
     they share a pane -- so the tab is a FILTER here and nothing more.

     The filters above run first on purpose: the plot dropdown and the
     counts beside it answer for the whole month, whichever tab is open, or
     the same nursery would offer two different plot lists.

     Rejected keeps a pane of its own, so this table is HIDDEN while that
     tab is open and what it holds is not on screen; `filtered` is simply
     the least surprising thing to leave in it. */
  /* THE ACTIONS HEADING FILTERS ON CHECKED. "action要可以filter check /
     uncheck". Applied after the tab split and never to `filtered`, so the
     tab counts and the plot line still answer for the whole month. A loose
     submission is never checked, so Checked leaves them off as well. */
  const cSel = document.getElementById('rf-filter-check');
  const cF = cSel && _recSection === 'approved' ? cSel.value : '';
  /* The Remark filter, approved tab only too: the Remark column is not on Pending. */
  const rSel = document.getElementById('rf-filter-proof');
  const rF = rSel && _recSection === 'approved' ? rSel.value : '';   // "这个选项只需要在approved tab出现"
  /* ALL is Pending and Approved together, the same rows the two tabs split. */
  const sectioned = (_recSection === 'rejected' || _recSection === 'all') ? filtered
    : filtered.filter((r) => _recApproved(r) === (_recSection === 'approved'))
    .filter((r) => !cF || (cF === 'checked') === !!r.checked)
    .filter((r) => !rF || _proofState(r) === rF);

  /* THE PLOT LINE COUNTS THE MONTH, NEVER THE TAB.
     "Task : 2/3" is how far through a plot the work is, which is a fact
     about the PLOT and not about which tab is open. Asked of the tab's own
     slice it says nothing at all: every Pending group would read 0/N and
     every Approved one N/N, by construction, because that is what the two
     tabs ARE. Counted off `filtered` it reads the same on both and is the
     one thing on that row somebody can act on — B1 is 2 of 3 done whether
     you are looking at the two that are or the one that is not.
     It also asks `_recApproved` rather than restating it: this count and
     the tab underneath it must agree about a row. */
  const plotDone = {}, plotAll = {};
  filtered.forEach((r) => {
    plotAll[r.plot] = (plotAll[r.plot] || 0) + 1;
    if (_recApproved(r)) plotDone[r.plot] = (plotDone[r.plot] || 0) + 1;
  });

  // Metrics count only current nursery records
  const nurseryRecs = records.filter(r => nurseryPlots.includes(r.plot) && _recInMonth(r, mF));
  const total  = nurseryRecs.length;
  /* DONE means the field did it and the conductor signed it off.
     _fieldIds is only ever set from loadFieldRecords, which reads verified
     records and nothing else — so a linked row is work that has been through
     both hands. The old Gaia tick still counts where somebody set it: it was
     the only way to say "done" before the portal existed, and rows carrying
     one are rows somebody answered. Nothing is taken away by reading it. */
  const done   = nurseryRecs.filter(_recApproved).length;
  const pend   = total - done;
  const pct    = (n) => (total ? Math.round(n / total * 100) : 0);
  /* A REPAIR CASE is a job the auditor failed. That is the whole of it: the
     Nelos tick beside it records that somebody raised the case, and the
     repair tick that it was closed, but the CASE exists the moment the
     verdict does — counting the ticks instead would report a failure nobody
     had got round to filing yet as no failure at all. */
  const repair = nurseryRecs.filter(_auditFailed).length;
  const fixed  = nurseryRecs.filter((r) => _auditFailed(r) && r.repaired).length;

  /* THE OVERVIEW IS ONE SLIM STRIP, NOT THREE CARDS. The office asked for
     the dashboard to be minimal and the table to be the page: the same four
     counts as before (total, done, pending, repair cases and how many of
     those are repaired), worked out exactly as before, drawn as two lines of
     figures over two slim bars. Nothing here is counted differently. */

  // Repopulate plot filter — only plots from current nursery that have records
  const pSel = document.getElementById('rf-filter-plot');
  const curP = pSel.value;
  const plotPool = nurseryPlots.filter(p => records.some(r => r.plot === p && _recInMonth(r, mF)));
  pSel.innerHTML = `<option value="">${t('rec.allPlot')}</option>` +
    plotPool.map(p => `<option${p===curP?' selected':''}>${p}</option>`).join('');

  /* ── WORK WAITING FOR THE CONDUCTOR ────────────────────────────────────
     The second half of what the office asked Pending to hold: *"worker做了
     的工 但是还没被approved也会在这里出现"*.

     An unapproved submission is PAIRED TO ITS SCHEDULE ROW rather than
     listed beside it, because most of them have one — the worker ticked a
     task the office planned — and a list that showed both would draw the
     same morning twice. That is the "still looks duplicate" screenshot, and
     it would be deserved here.

     `_submissionScheduleRow` is the rule and is reused rather than
     restated: it refuses to answer where more than one row matches, which
     is right — a chip put on the wrong round is worse than one on no round.
     Whatever it cannot place is drawn at the foot under its own heading,
     because a record that reached the office and attached to nothing is the
     one thing this list must not swallow. The replant a worker ticks on the
     15th is exactly that until somebody presses Save Schedule. */
  const waitingOn = {};      // schedule row id → [submission, …]
  const waitingLoose = [];   // submissions no row claims
  /* WORKED OUT ON EVERY TAB, never only on Pending. The COUNT on the
     Pending tab is drawn whichever tab is open, and a tab whose number
     changes depending on where you are standing is worse than a tab with no
     number: the first version skipped this on Approved and Pending then
     read 2 over a list of 3. Only the DRAWING is per tab. */
  {
    const pk = MJMMaintField.plotKey;
    pendingFieldRecords.forEach((f) => {
      if (!nurseryPlots.some((p) => pk(p) === pk(f.plot_name))) return;
      /* The record's OWN month, read the way _submissionScheduleRow reads
         it — the month it was filed under, or the month its day falls in.
         A second rule here would pair a record this list had decided was
         another month's. */
      const fm = f.schedule_month || MJMMaintField.isoMonthLabel(f.work_date);
      if (fm !== mF) return;
      /* The three filters above the table apply to these rows too, or
         narrowing to one plot leaves another plot's work on screen. */
      if (jF && _rejJenis(f) !== jF) return;
      if (pF && pk(f.plot_name) !== pk(pF)) return;
      if (dF) {
        const d = f.work_date || '';
        if (!`${d} ${_tarikhDisplay(d)}`.toLowerCase().includes(dF)) return;
      }
      /* A CHECKED ROUND NO LONGER HIDES A SUBMISSION, and that is the whole
         of what the office found.

         It used to: a submission whose plot, job and round matched a CHECKED
         row was dropped here, on the reasoning that an approval already
         stood for it. THAT CONFLATED TWO SIGNATURES. Check is the OFFICE
         agreeing the capacity; verify is the CONDUCTOR agreeing the work was
         done. A round the office has settled has not been looked at by
         anybody in the field.

         The office walked straight into it: *"现在的意思是 在FC portal还没被
         approved的case居然出现在approved那边并且被checked了"*. Their own
         press is what hid the warning — before the Check the row sat on
         Pending wearing the amber chip that named the day and the worker;
         the moment they checked it, `_recApproved` moved the row to Approved
         and this line took the chip away with it. The one thing that would
         have stopped them disappeared because of the thing it should have
         stopped.

         AND IT IS A CREW'S PAY, not a cosmetic loss. Nothing unverified ever
         reaches `syncTicks`, so that worker has no tick on the row the
         office is being paid on — and no office screen mentions his record.

         What it shows instead: the submission pairs to its row as any other
         does, the row stays on Approved (the Check is real and the office
         agreed that figure), and the row carries the chip. The chip was
         never gated to Pending, deliberately, for exactly this.

         `_coveredByVerifiedMorning` STAYS. That one is the conductor's own
         signature on the same morning, which is a real answer — and the
         check the office ran says it is hiding nothing at all today:
         *22 waiting, 0 hidden by this rule*. */
      if (_coveredByVerifiedMorning(f, fieldRecords)) return;
      let row = null;
      try { row = _submissionScheduleRow(f); } catch (_) { row = null; }
      if (row) (waitingOn[row.id] = waitingOn[row.id] || []).push(f);
      else waitingLoose.push(f);
    });
  }

  const tbody = document.getElementById('rec-body');
  /* PENDING SHOWS NO TRACK, REMARK, AUDIT, NELOS OR REPAIR. The office:
     "pending部分 图二都不需要". Those five are about work that has been
     approved and audited, so on a row still waiting they are only dashes.
     The cells are drawn and hidden (.rc-ph), so the row stays one renderer;
     every colspan follows the count. */
  const _pend = _recSection === 'pending';
  tbody.closest('table').classList.toggle('rec-pending-view', _pend);
  const recCols = _pend ? 7 : 11;   // Done Repair came off both tabs: "done repair in approved也是removed"
  /* WHAT WILL ACTUALLY BE DRAWN, never what was collected. The loose rows
     are PENDING ONLY, so on Approved a month whose every row is unapproved
     answered this guard with waitingLoose.length and then drew a table with
     nothing in it and no sentence — an empty screen saying nothing, which
     is the one thing the three messages below exist to stop. */
  const drawLoose = (_recSection === 'pending' || _recSection === 'all') && waitingLoose.length > 0 && cF !== 'checked';
  if (!sectioned.length && !drawLoose) {
    /* WHICH tab is empty, because the three mean different things and the
       one sentence read as all of them. "Nothing matches" over Approved on
       a month of finished work is the office hunting for a fault; what it
       means is that everything is still waiting. */
    const why = cF ? (cF === 'checked' ? 'rec.noneChecked' : 'rec.noneUnchecked')
      : filtered.length
      ? (_recSection === 'approved' ? 'rec.noneApproved' : 'rec.nonePending')
      : 'rec.none';
    tbody.innerHTML = `<tr><td colspan="${recCols}" style="text-align:center;padding:2.5rem;color:var(--text-faint);">${esc(t(why))}</td></tr>`;
    _recTabCounts(filtered, waitingLoose);
    return;
  }

  /* Group by plot, in plot-name order — B3, B3-R, B4, B4-R, B5.

     This used to be NURSERY_PLOTS' own order, which is the order the four
     schedules were written in and then whatever was APPENDED to it: a
     transfer plot joins that list from its capacity row or from having rows
     of its own (_mergeCapacityPlots), so it went on the end, and B3-R drew
     after B14 instead of beside the plot it came off. plotOrder is the rule
     Seedling Stock's own lists use — letters, then the number as a number,
     then anything after it — so B3-R sits behind B3 here the same way it does
     there. */
  const plotGroups = {};
  sectioned.forEach(r => {
    if (!plotGroups[r.plot]) plotGroups[r.plot] = [];
    plotGroups[r.plot].push(r);
  });

  /* ── WHAT NO SCHEDULE ROW CLAIMS SITS UNDER ITS OWN PLOT ─────────────────
     It was a block of its own ABOVE the plots, on the argument that these
     are not rows the office planned and folding them in among the plots
     would read as planned work. The office looked at two U7 records sitting
     up there and overruled it: *"放下去楼下 就是U7 interrow 14.11就放去U7
     那边"*.

     THEY ARE RIGHT ABOUT HOW THE LIST IS READ. Somebody going through this
     month works down it PLOT BY PLOT, and a block at the top is a second
     place to look for U7 — so U7's own work was in two parts of one screen
     and the part up there was the part nobody was looking for.

     WHAT THE BLOCK WAS REALLY FOR IS KEPT, and it is the row that carries
     it now rather than a heading: the row is tinted, and it wears its own
     tag saying no scheduled round claims it, with the sentence that used to
     be the block's subtitle on the tag's hover. A record that reached the
     office and attached to nothing is still the one thing this list must
     not swallow; what changed is that it is said beside the work instead of
     above it.

     A PLOT THE SCHEDULE HAS NOTHING FOR THIS MONTH still gets its group,
     or the record would be on no screen at all — which is the whole fault
     the block was raised for. Its sub-line says so rather than reading
     "Task : 0/0", which is a count of nothing dressed as progress. */
  const looseByPlot = {};
  if (drawLoose) {
    waitingLoose.forEach((f) => {
      const p = f.plot_name || '—';
      (looseByPlot[p] = looseByPlot[p] || []).push(f);
    });
  }
  const sortedPlots = Object.keys(plotGroups)
    .concat(Object.keys(looseByPlot).filter((p) => !plotGroups[p]))
    .sort(plotOrder);

  /* ONE LOOSE RECORD, drawn where its plot is. PENDING ONLY — nobody has
     approved these, so on the Approved tab they would be the one thing that
     tab promises not to hold. (The WAITING CHIP on a planned row is
     deliberately NOT gated the same way: a row the conductor approved off
     one record can still have a second waiting on it, and a chip hidden
     there would be a submission invisible on both tabs.) */
  /* A LOOSE ROW IS DRAGGED ONTO THE ROUND IT BELONGS TO — the office's own
     gesture (*"我要可以drag … drag的话 代表它就是on schedule 是同一个工"*).
     It is made draggable only where there IS somewhere for it to go, so a
     drag that could never land is one the screen does not offer; where
     there is nowhere, the tag's own hover says that rather than leaving
     somebody tugging at a row. `recPinRefusal` is the rule in both
     directions. */
  /* AND THE SENTENCE IS GONE FROM THE LOOSE ROW TOO, which is the same rule
     the chip follows one column along: a loose row is drawn on the PENDING
     tab and nowhere else (see `drawLoose`), so the tab already says it is
     waiting. What the tab does NOT say is that the schedule has no round
     for this work, so the slate tag stays, and its hover carries the whole
     of it.

     THE NOTE IS HERE AND NOT IN THE MARKUP, because the markup below is a
     template literal and one backtick inside a comment there ENDS it — the
     page then dies with `Unexpected identifier` and nothing on screen says
     why. This file already has a heading about that, and it happened again
     writing this very note. */
  /* AND IT CARRIES THE SAME THREE BUTTONS AS THE ROWS ABOVE IT — *"也要和
     上面有一样的选项 edit approved delete"*. It had the tag and nothing to
     press, so the one row on the list that is a QUESTION was the one row
     nobody could answer: the office had to go and find the same record on
     the sent-back tab, which does not hold it, or leave it there.

     THEY ARE THE SUBMISSION HANDLERS, NOT THE ROW ONES, and that is the
     whole of why this is three lines rather than a new screen. A loose row
     IS a `nops_maint_field_records` row — the same thing the sent-back list
     edits — so Approve, Edit and Delete already exist, already ask the
     permission, already name what they are about to do, and already re-read
     afterwards. A second set written here would be the thinner copy this
     file is full of. The only change they needed is `_submissionById`
     looking in the pending pool as well. */
  const mayPin = mayMaintAct('approve', 'view');
  const looseRowHtml = (f) => {
    const jenis = _rejJenis(f);
    const targets = mayPin ? recPinTargets(f) : [];
    const drag = targets.length
      ? ` draggable="true" ondragstart="recDragStart(event,${f.id})" ondragend="recDragEnd(event)"`
      : '';
    const tagTip = targets.length
      ? t('rec.looseSub') + ' — drag this row onto the round it belongs to'
      : t('rec.looseSub');
    return `<tr class="rec-row-loose${targets.length ? ' rec-row-drag' : ''}"${drag}>
      <td class="rc-date">${esc(_tarikhDisplay(f.work_date))}</td>
      <td class="rc-jenis">${esc(jenisLabel(jenis) || '—')}</td>
      <td class="rc-chem"><span class="pill ${pillCls(jenis)}">${esc(f.chemical || '—')}</span></td>
      <td class="rc-plot">${esc(f.plot_name || '—')}</td>
      <td class="rc-batch">${esc(f.batch_name || '—')}</td>
      <td class="rc-qty">${f.qty == null || f.qty === '' ? '—' : numMY(Number(f.qty))}</td>
      <td class="rc-track rc-ph">—</td>
      <td class="rc-remark rc-ph">${esc(_rejWorkedBy(f) || '—')}</td>
      <td class="rc-act rc-act-loose" colspan="${_pend ? 1 : 3}">
        <span class="rec-loose-tag" title="${esc(tagTip)}">${esc(t('rec.looseTag'))}</span>
        ${/* 要有delete edit approve button: the same three the Sent back
             list carries, on the worker record itself. Approve verifies it,
             Edit corrects it, Delete removes it. */ ''}
        <span class="rec-loose-act">${
          _recIconBtn('check', 'btn-check', `approveSubmission(${f.id})`, '✓ ' + t('rej.approve'), t('rej.approveTip'))}${
          _recIconBtn('edit', 'btn-edit', `editSubmission(${f.id})`, t('rec.edit'), 'Edit')}${
          _recIconBtn('trash', 'btn-danger', `deleteSubmission(${f.id})`, t('rec.del'), t('rej.delTip'))}</span>
      </td>
    </tr>`;
  };

  let html = '';
  sortedPlots.forEach(plot => {
    /* Inside a plot: the four jobs in the order the rest of the page already
       puts them, and inside each job the days in the order they happened.
       The list is BUILT in the order the schedule generates it — every P & D
       round, then every manuring round, and so on — so it came out grouped by
       accident, and anything added afterwards (a row keyed by hand, a round
       ticked later) landed at the bottom and broke the grouping. Sorting it
       here rather than reordering `records` keeps the saved list alone: this
       is how the office reads a plot, not what the plot is. */
    /* SORTED TOGETHER, by the same rule, so a loose record lands on the day
       and the job it belongs to rather than at the end of the plot. It is
       given the four fields `_recRowOrder` reads and nothing else — a shim
       and not a record, because every cell of the row it draws comes off the
       submission itself. */
    const recs = (plotGroups[plot] || []).slice()
      .concat((looseByPlot[plot] || []).map((f) => ({
        _loose: f,
        jenis: _rejJenis(f),
        tarikh: f.work_date || '',
        racun: f.chemical || '',
        id: f.id || 0,
      })))
      .sort(_recRowOrder);
    /* A PLOT WITH NOTHING ON THE SCHEDULE SAYS SO, rather than "Task : 0/0".
       Nought of nought is not progress, and on a plot that is here only
       because a worker recorded something it reads as work that went
       missing. */
    const sub = plotAll[plot]
      ? `Task : ${plotDone[plot] || 0}/${plotAll[plot] || 0}`
      : t('rec.looseOnly');
    html += `<tr class="plot-group-row">
      <td colspan="${recCols}" class="rec-group-cell">
        <span class="rec-group-plot">Plot ${plot}</span>
        <span class="rec-group-sub">${esc(sub)}</span>
      </td>
    </tr>`;
    recs.forEach(r => {
      if (r._loose) { html += looseRowHtml(r._loose); return; }
      /* Settled rows carry a tint. The badge alone is at the far right of a
         wide table, so scanning down the middle of the sheet — the dates, the
         quantities — gave no clue which rows were agreed and which were still
         moving. The tint is very light on purpose: it marks the row without
         fighting the figures on it. */
      /* EVERY scheduled row is a drop target in the markup; which of them
         may actually take the record is decided at the drag, by the one
         rule, and only those light up. Written here rather than filtered
         here because the answer depends on which record is in the hand. */
      const _cls = [r.checked ? 'rec-row-checked' : '', _recBesideRound(r) ? 'rec-row-beside' : ''].filter(Boolean).join(' ');
      html += `<tr${_cls ? ` class="${_cls}"` : ''}${_recBesideRound(r) ? ' title="Added for a verified phone record that fits no row: the schedule already has this Round on another row. Check it, Edit it or Delete it."' : ''} data-rec-id="${r.id}"`
        + ` ondragover="recDragOver(event,${r.id})" ondragleave="recDragLeave(event)"`
        + ` ondrop="recDrop(event,${r.id})">
        <td class="rc-date">${_dateWithChip(r, waitingOn[r.id])}</td>
        <td class="rc-jenis">${jenisLabel(r.jenis)}</td>
        <td class="rc-chem"><span class="pill ${pillCls(r.jenis)}">${r.racun||'—'}</span></td>
        <td class="rc-plot">${r.plot}</td>
        <td class="rc-batch">${_batchCell(r)}</td>
        <td class="rc-qty">${_qtyCell(r)}</td>
        <td class="rc-track rc-ph">${_trackCell(r)}</td>
        <td class="rc-remark rc-ph">${_proofCell(r)}</td>
        <td class="rc-c rc-ph">${_auditCell(r)}</td>
        <td class="rc-c rc-ph">${_nelosCell(r)}</td>
        <td class="rc-act">
          ${r.checked
            /* UNCHECK IS OFFERED TO WHOEVER COULD CHECK. A one-way button is
               not a lock, it is a trap. The lock itself stays: a checked row
               offers Uncheck and nothing else -- see _recLocked. */
            /* THE CHIP IS THE SHARED ONE. This row restated it, and the
               other four sheets then drifted away from it — which is what
               the office was looking at. */
            ? _checkedChipHtml(r.checkedBy, r.checkedAt, `toggleChecked(${r.id})`)
            : _recIconBtn('check', 'btn-check', `toggleChecked(${r.id})`, '✓ Check', 'Check — locks the row for normal users')
              + _recIconBtn('edit', 'btn-edit', `editRec(${r.id})`, t('rec.edit'), 'Edit')
              + _recIconBtn('trash', 'btn-danger', `deleteRec(${r.id})`, t('rec.del'), 'Delete')}
        </td>
      </tr>`;
    });
  });
  tbody.innerHTML = html;
  _recTabCounts(filtered, waitingLoose);
  /* The route thumbnails, for the rows that end up on screen. */
  try { _trackMinis(); } catch (_) {}
}

/* The two counts on the tabs, off the SAME filtered list the table is drawn
   from — so a number on a tab and the rows behind it cannot disagree. The
   Rejected tab keeps its own badge, which counts the nursery rather than
   the filter and says so in renderRejectedSubmissions. */
function _recTabCounts(filtered, loose) {
  const set = (id, n) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = n ? String(n) : '';
    el.style.display = n ? '' : 'none';
  };
  const approved = filtered.filter(_recApproved).length;
  set('rec-count-approved', approved);
  set('rec-count-pending', filtered.length - approved + (loose || []).length);
  /* WHICH TAB IS LIT IS READ OFF `_recSection`, never written into the
     markup. It WAS in the markup, and the two drifted the day a fourth tab
     was added in front of them: the All button was inserted and the `active`
     class came off Pending without being given to anybody, so the page
     opened on four tabs with NONE of them lit, over a list that really was
     showing Pending. A tab bar where nothing is lit is worse than one lit
     wrongly — there is no answer at all to which list is on screen, and the
     person has to press a tab to find out where they already were.

     Done HERE because this function is already the paint read off the data
     (the two badges), it runs on every draw including the first, and a
     fifth tab added later picks this up by itself. */
  document.querySelectorAll('.rec-tabs .subtab-btn').forEach((b) => {
    b.classList.toggle('active', b.id === 'recsec-btn-' + _recSection);
  });
}

/* The amber mark on a Pending row that somebody has already done. Nothing
   on the row said so before: the field record is unverified, so
   applyFieldRecords has filled no date, no batch and no quantity, and a
   row waiting for the conductor was drawn exactly like one nobody has been
   to. It names WHO, because that is the thing the row cannot otherwise
   say, and the DAY they say they did it — not agreed yet, which is why it
   sits in a chip rather than in the date cell proper.

   THE CHIP SHOWS THE DAY AND THE SENTENCE IS THE TOOLTIP, and that is the
   table's shape deciding rather than taste: `.rec-table` is
   `table-layout:fixed`, so the date column is 103px whatever is put in it
   and a cell cannot grow to fit. The first version wrote the whole of it
   out — *Waiting for approval · 12 Nov 2026 · Siti* — which is 260px, so
   it ran 159px clear of its own cell and straight over the Work Type
   column of the row beneath. A chip that overlaps the column beside it is
   worse than no chip, because it makes the row underneath unreadable too.
   The DAY is what earns the space: a pending row has no date of its own —
   the office has keyed none and the field fills none until it is verified
   — so this cell is otherwise a dash, and the one thing it can usefully
   say is that a worker claims the 12th. Several waiting records read as
   the earliest and a +n, and every name is in the tooltip. */
function _waitingChip(list, opts) {
  if (!Array.isArray(list) || !list.length) return '';
  const who = [...new Set(list.map(_rejWorkedBy).filter(Boolean))];
  const day = list.map((f) => f.work_date).filter(Boolean).sort()[0];
  /* `label` defaults ON, because a caller that has not thought about it is
     better served by the sentence than by a bare amber date. `_dateWithChip`
     is the one place that decides to leave it off, and says why — and a
     record carrying NO work day overrules it, because the day is the whole
     of what is left and a chip with nothing in it is no chip at all. */
  const withLabel = !opts || opts.label !== false || !day;
  /* IT SAYS IT IN WORDS, and the hourglass that was here is the reason it
     has to. It was a pill reading `21 Nov 2...`, which trimmed away the one
     thing the cell was there to say; the pill came off and a `⏳` went in
     its place, on the argument that a row can carry a day of its own AND a
     submission claiming another, and that one glyph tells them apart in the
     width of a space. The office read `⏳ 25 Nov 2026 +1` on U12 and asked
     *"我不知道这是什么意思"*.

     THEY HAD BEEN TOLD, IN CHAT, AND THAT IS THE PART TO LEARN FROM: a
     glyph means nothing to somebody who has not been told, and a sentence
     said in a message is said once to one person on one day. This file
     already has the rule, two screens along — *a screen that can answer a
     question and instead prints an abstraction is the screen that made
     somebody ask it*. There were THREE abstractions in that cell: the
     hourglass, the `+1`, and a bare date standing under a dash with
     nothing saying whose day it was.

     So the sentence is IN the cell, on every chip, and the count is in
     words. It is the same sentence on twenty rows and that is the point —
     this is the Pending tab, where every chip means the same thing, and
     the office has now asked what it means twice. The hover keeps the
     worker names, which are the one thing there is no room for. */
  const full = [t('rec.waiting'), day ? _tarikhDisplay(day) : '', who.join(', ')]
    .filter(Boolean).join(' · ');
  /* THE WAY BACK OFF A ROUND, offered only on a record whose round is not
     the one its own work day falls in — which is every record the drag put
     here, and no record that matched by itself, since for those the two
     numbers are the same and the button would change nothing. A button that
     does nothing is how a screen teaches people its buttons do nothing.

     It is NOT offered only on what this page filed, because nothing records
     that: a phone sends the round the worker was ticking, which can
     legitimately differ from his walking day. So the confirm names BOTH
     numbers and lets the office judge rather than claiming to undo
     something it cannot know it did. */
  const off = list.filter(_recOffItsOwnWeek);
  const x = (mayMaintAct('approve', 'view') ? off : []).map((f) =>
    `<button type="button" class="rec-unpin" title="Take this record off this round"`
    + ` aria-label="Take this record off this round"`
    + ` onclick="recUnpinRecord(${f.id})">&times;</button>`).join('');
  /* ONE FACT TO A LINE, and the day is the one that must never break.
     The column is the narrowest on the row and the sentence is the
     longest thing on the page, so the two cannot share a line at any
     width this table can afford; stacked, each line is whole and the
     sentence wrapping over two reads perfectly well, where a date broken
     across two does not. */
  return ` <span class="rec-waiting" title="${esc(full + ' — ' + t('rec.waitingTip'))}">`
       + (withLabel ? `<span class="rw-lab">${esc(t('rec.waiting'))}</span>` : '')
       /* WITH NO LABEL THE DAY IS THE WHOLE CHIP, so it must still say it
          is a claim and not the row's own date. The amber is what says so,
          and on a row with a date of its own the label is drawn — which is
          exactly the case the colour alone could not carry. */
       + (day ? `<span class="rw-day">${esc(_tarikhDisplay(day))}</span>` : '')
       + (list.length > 1
           ? `<span class="rw-n">${esc(t('rec.waitingN', { n: list.length }))}</span>` : '')
       + `</span>${x}`;
}

/* The round on the record is not the week its own work date falls in. */
function _recOffItsOwnWeek(f) {
  if (!f || !f.week_no || !f.work_date || typeof MJMMaintField === 'undefined') return false;
  const own = MJMMaintField.weekOfDate(f.work_date);
  return !!own && Number(f.week_no) !== Number(own);
}

/* ══════════════════════════════════════════════════════════════
   THE SECOND PART OF THE LIST — WHAT WAS SENT BACK

   A Field Conductor going through the morning's submissions in the Verify
   Hub gives one of two answers. The approved ones flow into the table above:
   they fill in the date, the batches, the quantity and the walk on the
   scheduled row they belong to. The refused ones used to go nowhere — this
   page read verified records and nothing else — so the refusal was invisible
   to the office and the only way to undo one was to find the record again on
   a phone.

   Three buttons, and the difference from the table above matters:

     APPROVE  answers the WORKER's record. Check, up there, locks an OFFICE
              row — a different thing with a similar-looking button, which is
              why this one is not called Check.
     EDIT     fixes the one thing that was wrong, without approving it. A
              correction and a sign-off are two decisions.
     DEL      removes the record from the database, and the scheduled row it
              was paired to with it.

   Filtered by the same three filters as the table above and by the nursery
   on the topbar, so the two parts always answer the same question.
   ══════════════════════════════════════════════════════════════ */
const _rejJenis = (f) => f.jenis || MJMMaintField.JENIS[f.work_type] || '';
const _rejWorkedBy = (f) => (MJMMaintField.credits(f) || []).join(', ');

function _rejSentBackCell(f) {
  const who  = String(f.rejected_by || '').trim();
  const when = String(f.rejected_at || '').slice(0, 10);
  if (!who && !when) return '<span style="color:var(--text-faint);">—</span>';
  return `${esc(who || '—')}${when ? `<br><span style="color:var(--text-faint);font-size:10.5px;">${esc(_tarikhDisplay(when))}</span>` : ''}`;
}

/* ══════════════════════════════════════════════════════════════
   MANY AT ONCE — *"加一个select all button，可以一次过删掉"*

   Twelve records sent back for one reason ("pekerja salah tekan") are twelve
   confirms for one decision, and the decision was never per-record. So the
   list carries a tick per row and one Delete for all of them.

   WHAT IS TICKED IS WHAT IS ON SCREEN. The ids live in a Set and
   `renderRejectedSubmissions` PRUNES it to the rows it actually drew, so a
   filter narrowed, a nursery changed or a record approved underneath takes
   its tick with it. A tick standing for a row nobody can see is a row that
   goes in a delete nobody looked at.

   Leaving the tab clears it outright — coming back to a list carrying a
   selection somebody made before lunch is the same fault, one step further
   on.
   ══════════════════════════════════════════════════════════════ */
const _rejPickedIds = new Set();

function _rejSelCount() { return _rejPickedIds.size; }

/* Draw the bar, the count and the header box off the rows ON SCREEN. The
   header box is INDETERMINATE on a part selection rather than ticked or
   clear, because either of those is a claim about rows it is not making. */
function _rejPaintSelection(shownIds) {
  const n = _rejPickedIds.size;
  const bar = document.getElementById('rej-bulk');
  if (bar) bar.style.display = n ? '' : 'none';
  const lbl = document.getElementById('rej-bulk-n');
  if (lbl) lbl.textContent = t('rej.nSelected', { n });
  const del = document.getElementById('rej-bulk-del');
  if (del) del.textContent = t('rej.delSelected', { n });
  const clr = document.getElementById('rej-bulk-clear');
  if (clr) clr.textContent = t('rej.clearSel');
  const all = document.getElementById('rej-all');
  if (all) {
    const total = (shownIds || []).length;
    all.checked = total > 0 && n >= total;
    all.indeterminate = n > 0 && n < total;
    all.disabled = total === 0;
  }
}

/* One row's box. Gated on what is SHOWN, so a handler left on a cell drawn
   before the list moved cannot tick a row that is no longer in it. */
function toggleRejPick(id, on) {
  const key = String(id);
  if (on) _rejPickedIds.add(key); else _rejPickedIds.delete(key);
  renderRecords();
}

function toggleRejAll(on) {
  _rejPickedIds.clear();
  if (on) (_rejShownIds || []).forEach((x) => _rejPickedIds.add(String(x)));
  renderRecords();
}

function clearRejSelection() { _rejPickedIds.clear(); renderRecords(); }

/* The ids the last draw actually put on screen. Select all reads this and
   never `mine`, or a nursery's whole backlog would be ticked by a press made
   over a list of three. */
let _rejShownIds = [];

function renderRejectedSubmissions(f) {
  const body = document.getElementById('rej-body');
  if (!body) return;
  const pk    = MJMMaintField.plotKey;
  const plots = new Set((NURSERY_PLOTS[f.nursery] || []).map(pk));

  // This nursery's, whatever the three filters say — the badge counts what
  // was sent back, not what is currently being looked at.
  const mine = rejectedFieldRecords.filter((r) => plots.has(pk(r.plot_name)));

  /* The count rides on the TAB, so a refusal is visible from the approved
     section without going to look for it. Just the number — the tab beside
     it already says what they are. */
  const badge = document.getElementById('rej-count');
  if (badge) {
    badge.textContent = mine.length ? String(mine.length) : '';
    badge.style.display = mine.length ? '' : 'none';
  }
  const tab = document.getElementById('recsec-btn-rejected');
  if (tab) tab.title = mine.length ? t('rej.count', { n: mine.length }) : t('rej.none');

  const shown = mine.filter((r) => {
    if (f.jenis && _rejJenis(r) !== f.jenis) return false;
    if (f.plot  && pk(r.plot_name) !== pk(f.plot)) return false;
    if (f.date) {
      const d = r.work_date || '';
      if (!`${d} ${_tarikhDisplay(d)}`.toLowerCase().includes(f.date)) return false;
    }
    return true;
  }).sort((a, b) => String(b.work_date || '').localeCompare(String(a.work_date || ''))
                 || (b.id || 0) - (a.id || 0));

  /* PRUNE FIRST, DRAW SECOND. Everything about the selection is read off
     this list, so it has to be settled before the bar or the header box is
     painted — otherwise a count drawn from the Set disagrees with the ticks
     drawn from the rows, over a delete. */
  _rejShownIds = shown.map((r) => String(r.id));
  const onScreen = new Set(_rejShownIds);
  [..._rejPickedIds].forEach((id) => { if (!onScreen.has(id)) _rejPickedIds.delete(id); });

  if (!shown.length) {
    _rejPaintSelection(_rejShownIds);
    body.innerHTML = `<tr><td colspan="10" class="rej-none">${
      mine.length ? t('rec.none') : t('rej.none')}</td></tr>`;
    return;
  }
  _rejPaintSelection(_rejShownIds);

  body.innerHTML = shown.map((r) => {
    const jenis = _rejJenis(r);
    const worked = _rejWorkedBy(r);
    const on = _rejPickedIds.has(String(r.id));
    return `<tr${on ? ' class="rej-row-picked"' : ''}>
      <td class="rc-date"><input type="checkbox"
            class="rej-pick" ${on ? 'checked' : ''}
            onclick="toggleRejPick(${r.id}, this.checked)"
            title="${esc(t('rej.pickTip'))}">${esc(_tarikhDisplay(r.work_date))}</td>
      <td>${esc(jenisLabel(jenis) || '—')}</td>
      <td><span class="pill ${pillCls(jenis)}">${esc(r.chemical || '—')}</span></td>
      <td class="rc-plot">${esc(r.plot_name || '—')}</td>
      <td class="rc-batch">${esc(r.batch_name || '—')}</td>
      <td class="rc-qty">${
        r.qty == null || r.qty === '' ? '—' : Number(r.qty).toLocaleString('en-MY')}</td>
      <td class="rc-remark">${esc(worked || '—')}</td>
      <td class="rej-why">${esc(r.reject_reason || t('rej.noReason'))}</td>
      <td class="rc-c">${_rejSentBackCell(r)}</td>
      <td class="rc-act">
        ${_recIconBtn('check', 'btn-check', `approveSubmission(${r.id})`, '✓ ' + t('rej.approve'), t('rej.approveTip'))}${
          _recIconBtn('edit', 'btn-edit', `editSubmission(${r.id})`, t('rec.edit'), 'Edit')}${
          _recIconBtn('trash', 'btn-danger', `deleteSubmission(${r.id})`, t('rec.del'), t('rej.delTip'))}
      </td>
    </tr>`;
  }).join('');
}

/* WHICH SCHEDULED ROW THIS SUBMISSION BELONGS TO.

   There is no foreign key between a field record and an office row — the two
   sides identify the same job differently and the link is a RULE, which lives
   in shared/shared_maint_field.js so that the payroll module reaches the same
   answer. That rule is reused here rather than re-stated: the record is
   indexed on its own, paired against the office rows for its own plot, and
   the answer is accepted only when exactly ONE row comes back.

   Nothing, or more than one, returns null — and the caller says so rather
   than deleting on a guess. Deleting the wrong round's row is not something
   a confirm box can take back. */
function _submissionScheduleRow(f) {
  if (!f || typeof MJMMaintField === 'undefined') return null;
  const month = f.schedule_month || MJMMaintField.isoMonthLabel(f.work_date);
  if (!month) return null;
  const pk   = MJMMaintField.plotKey;
  /* THE RECORD'S OWN MONTH, AND THAT IS NOT A TIDY-UP — it is the whole of
     why a record the office could see was perfectly placeable read as off
     the schedule, and why dragging it did NOTHING.

     `fieldKey` is (job, plot, ROUND) and carries no month, and the schedule
     draws the same rounds every month — so N2 P & D Round 3 exists in
     November, in October and in September alike. Pairing one record
     against every month's rows therefore found THREE rows, and
     `ids.length !== 1` is read as *more than one row matches, refuse to
     answer*, which draws the record as NOT ON SCHEDULE.

     And then the drag could not fix it: the record is week 3, the row it
     is dropped on is Round 3, so the write set the round it already
     carried, the re-read found the same three rows, and the office pressed
     OK over a screen that did not move. */
  const pool = records.filter((r) => pk(r.plot) === pk(f.plot_name)
                                  && _recInMonth(r, month));
  if (!pool.length) return null;
  const idx  = MJMMaintField.index([f], month);
  // skipChecked:false on purpose — a CHECKED row is one the office has
  // settled, and this is the office asking which row it settled.
  const { pairs } = MJMMaintField.pair(pool, idx, { skipChecked: false });
  const ids = Object.keys(pairs);
  if (ids.length !== 1) return null;
  return pool.find((r) => String(r.id) === ids[0]) || null;
}

/* ── THE OFFICE SAYS WHICH ROUND A RECORD IS FOR ──────────────────────────
   *"在这里我要可以drag 例如我把这个21 Nov 2026 可以drag去他的下一个上面
   drag的话 代表它就是on schedule 是同一个工"*.

   A record comes to rest in its plot wearing NOT ON SCHEDULE because the
   pairing could not place it: the rule keys on (job, plot, ROUND), and the
   round a record carries is the week its day falls in. A worker who ticked
   round 2 and walked the plot on the 21st sends week 3, the office
   scheduled round 2, and the two never meet — the work is real, the row is
   real, and nothing joins them.

   SO THE DRAG WRITES THE ROUND, AND NOTHING ELSE. `week_no` is the one
   field that says which round, the phone only ever DERIVED it from the work
   date, and this page already corrects it on exactly that reasoning — the
   sent-back edit modal rewrites it whenever the office moves a date,
   because *"a record dated the 3rd of September cannot belong to the August
   sheet"*. What the worker actually reported — the day, the plot, the job,
   the batches, who did it — is untouched.

   ONE FACT IN ONE PLACE, which is why this is a write and not a mark on the
   office's own row. The pairing is read by this screen, by
   `applyFieldRecords` (which has its own copy of the loop) and by the
   salary claim in the other repository, all keyed on the week. A pin stored
   beside the schedule would have to be taught to all three, and a rule
   living in one of them is a rule the other two do not obey — which on this
   one would be a crew paid for a round nothing credits them with.

   IT IS REVERSIBLE BY THE SAME GESTURE. Dragging the row out again puts the
   week back to the day's own (`weekOfDate`), which is what the phone sends
   unless the worker ticked one round and walked in another — so the undo is
   honest about the ordinary case and says so in the confirm.

   REFUSED RATHER THAN GUESSED, and `recPinRefusal` is the one rule: the
   same plot and the same job (*"是同一个工"*), a row nobody has Checked, a
   row that carries a round at all, and a round no OTHER row of that plot
   and job shares — two rows on one round is the ambiguity the pairing
   already refuses to answer, and a drag that wrote it would leave the
   record looking filed and still loose. */
let _recDragId = null;

function _pendingById(id) {
  return (pendingFieldRecords || []).find((x) => String(x.id) === String(id)) || null;
}

/* WHY THIS RECORD CANNOT GO ON THIS ROW, in words, or '' if it can.
   ONE rule, asked three times: to decide which rows light up while the row
   is being dragged, at the drop, and again at the write — a row drawn
   before the month moved is still on the screen. */
function recPinRefusal(f, row) {
  if (!f || !row) return 'That row could not be read.';
  const pk = MJMMaintField.plotKey;
  if (pk(f.plot_name) !== pk(row.plot)) {
    return `This is ${f.plot_name} work and that row is Plot ${row.plot}.\n\n`
         + 'A record moved onto another plot is that plot\'s capacity paid for '
         + 'work nobody did there.';
  }
  if (_rejJenis(f) !== row.jenis) {
    return `This is ${jenisLabel(_rejJenis(f)) || _rejJenis(f)} and that row is `
         + `${jenisLabel(row.jenis) || row.jenis}.\n\n`
         + 'Only the same job on the same plot — the office asked for it in '
         + 'those words.';
  }
  if (row.checked) {
    return 'That row is Checked, so it is settled and the payroll claim is '
         + 'paying on it.\n\nPress Uncheck on it first if the round really is '
         + 'this work.';
  }
  const w = MJMMaintField.rowWeek(row);
  if (!w) return 'That row carries no round, so there is nothing to file this under.';
  const m = getMonth();
  const clash = (records || []).filter((r) => r.id !== row.id && _recInMonth(r, m)
    && pk(r.plot) === pk(row.plot) && r.jenis === row.jenis
    && MJMMaintField.rowWeek(r) === w);
  if (clash.length) {
    return `Plot ${row.plot} has more than one ${jenisLabel(row.jenis) || row.jenis} `
         + `row on round ${w} this month.\n\nThe pairing cannot tell which of them `
         + 'a record belongs to, so this would leave the record looking filed and '
         + 'still unmatched.';
  }
  return '';
}

/* The rows this record may be dropped on, right now. */
function recPinTargets(f) {
  if (!f || typeof MJMMaintField === 'undefined') return [];
  const m = getMonth();
  return (records || []).filter((r) => _recInMonth(r, m) && !recPinRefusal(f, r));
}

function recDragStart(ev, id) {
  _recDragId = String(id);
  const f = _pendingById(id);
  try { ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('text/plain', String(id)); } catch (_) {}
  const ok = new Set(recPinTargets(f).map((r) => String(r.id)));
  document.querySelectorAll('#rec-body tr[data-rec-id]').forEach((tr) => {
    if (ok.has(tr.getAttribute('data-rec-id'))) tr.classList.add('rec-drop-ok');
  });
}

function recDragEnd() {
  _recDragId = null;
  document.querySelectorAll('#rec-body tr.rec-drop-ok, #rec-body tr.rec-drop-over')
    .forEach((tr) => tr.classList.remove('rec-drop-ok', 'rec-drop-over'));
}

function recDragOver(ev, rowId) {
  if (!_recDragId) return;
  const tr = ev.currentTarget;
  if (!tr.classList.contains('rec-drop-ok')) return;
  ev.preventDefault();
  tr.classList.add('rec-drop-over');
}

function recDragLeave(ev) { ev.currentTarget.classList.remove('rec-drop-over'); }

async function recDrop(ev, rowId) {
  ev.preventDefault();
  const id = _recDragId || (ev.dataTransfer && ev.dataTransfer.getData('text/plain'));
  recDragEnd();
  if (!id) return;
  const f = _pendingById(id);
  const row = (records || []).find((r) => String(r.id) === String(rowId));
  await recPinRecord(f, row);
}

/* THE WRITE. The permission is asked here as well as at the drag, because a
   row drawn before somebody's access changed is still sitting on the
   screen. */
async function recPinRecord(f, row) {
  if (!f || !row) return;
  if (!mayMaintAct('approve', 'view')) {
    alert('You are not allowed to file a submitted record against a round.\n\n'
        + 'Ask an admin to tick "Approve a submitted work record" on Module Assess Control.');
    return;
  }
  const why = recPinRefusal(f, row);
  if (why) { alert('That record cannot go on that row.\n\n' + why); return; }
  if (!_supabase) { alert('Not connected to the database.'); return; }
  openRecMerge(f, row);
}

/* ── THE DROP IS A MERGE, AND A DISAGREEMENT IS ASKED ─────────────────────
   *"每一次merge 你要看有什么部分不一样 有的就跟着有的 例如下面的没有工人
   上的有工人那就跟着上的 上的有日期下的没有 就跟有日期的 但是chemical部分
   会不一样 如果不一样 你要让我选哪一个是对的 还是两个都不对 我可以manual
   改"*.

   THE TWO ROWS BECOME ONE, and the one that stays is the SCHEDULE ROW —
   that is the row the office checks, the row the claim pays, and the row
   that carries the round. The record becomes its waiting submission, which
   is what writing `week_no` does.

   THREE STATES PER FIELD, and the office named all three:

     ONE SIDE HAS IT      the other is empty, so there is nothing to decide
                          and nothing is asked. *有的就跟着有的.*
     THEY AGREE           nothing to decide either.
     THEY DIFFER          the dialog asks, and offers a third answer —
                          neither, key it — because *两个都不对* is a real
                          outcome and a dialog with two wrong options is a
                          dialog somebody has to cancel out of.

   TWO FIELDS ARE DELIBERATELY NOT MERGED, AND THE WORKER IS ONE OF THEM —
   which the dialog has to SAY, in a row of its own, because the worker is
   the office's own first example (*下面的没有工人 上的有工人*) and a dialog
   silent about the field somebody named reads as the dialog ignoring them:

     THE CREW. A tick is MONEY, and it is written when the Field Conductor
     APPROVES the record (`syncTicks`), not when the office files it
     against a round. Copying a name here would either credit somebody for
     work nobody has signed off, or — written as a remark — put a sentence
     on the row that LOOKS like a credit and pays nobody. So it is shown
     with the day it lands on the sheet, and it is not asked about.

     THE QUANTITY. The office settled this one themselves — *"link的
     capacity完全不要管手机送进来的，我要link这个summary report"* — and the
     reason stands: the phone sends the balance of the batches ticked, as
     at the day it was SAVED, counting neither culling, which is not the
     figure the claim is reconciled against. The row keeps the link.

   THE CHEMICAL IS COMPARED ON `chemKey`, which is what the pairing itself
   uses: the office writes *Round 3: Antracol 50gm + Bond 15mL* and the
   worker writes *Antracol 50gm + Bond 15mL*, and those are the same
   chemical under a round label. Asking about that would be a question with
   one answer, every time. Two genuinely different chemicals is a question,
   and it is asked.

   AND THE ROUND LABEL SURVIVES THE ANSWER. A row with no `_src` — one
   somebody keyed by hand — takes its WEEK off the "Round N:" on the front
   of its chemical (`rowWeek` falls back to `recRound`), so writing a bare
   chemical over it would silently move the row to another round. The
   prefix is put back. */
let _recMerge = null;

const REC_MERGE_FIELDS = [
  /* ISO, which is what `applyFieldRecords` writes into this cell, so a day
     taken off the record at the merge is stored exactly as the field sync
     would have stored it. */
  { key: 'tarikh', label: 'Date', kind: 'date',
    rec: (f) => String(f.work_date || '').slice(0, 10),
    row: (r) => (r.tarikh && r.tarikh !== '-') ? String(r.tarikh) : '',
    show: (v) => (v ? _tarikhDisplay(v) : ''),
    /* COMPARED AS DAYS. The office keys 21/11/2026 and the record carries
       2026-11-21; on a string compare those are a disagreement and the
       dialog would ask a question with one answer. */
    agree: (a, b) => {
      const x = _mvParseDate(a), y = _mvParseDate(b);
      return (x != null && y != null) ? x === y : a === b;
    } },
  { key: 'racun', label: 'Chemical', kind: 'text',
    rec: (f) => String(f.chemical || '').trim(),
    row: (r) => String(r.racun || '').trim(),
    agree: (a, b) => MJMMaintField.chemKey(a) === MJMMaintField.chemKey(b) },
  { key: 'batch', label: 'Batch', kind: 'text',
    rec: (f) => String(f.batch_name || '').trim(),
    row: (r) => String(r.batch || '').trim(),
    /* The set rule every batch comparison here uses, so "255, 271" and
       "271,255" are one answer and a stray space asks nothing. */
    agree: (a, b) => {
      const bl = (typeof PlotMovement !== 'undefined' && PlotMovement.batchList)
        ? PlotMovement.batchList : (v) => String(v || '').split(/[^0-9A-Za-z]+/).filter(Boolean);
      const k = (v) => [...new Set(bl(v))].sort().join('|');
      return k(a) === k(b);
    } },
  { key: 'remark', label: 'Remark', kind: 'text',
    rec: (f) => String(f.remark || '').trim(),
    row: (r) => String(r.remark || '').trim() },
  /* SHOWN AND NEVER MERGED — see the note above. It is last because it is
     the one row nobody has to do anything about. */
  { key: 'worker', label: 'Worker', kind: 'locked',
    rec: (f) => _rejWorkedBy(f),
    row: () => '',
    note: 'credited when the Field Conductor approves the record' },
];

/* WHAT THE MERGE WOULD DO, field by field. Pure, so the test drives the
   real rule rather than reading the dialog back. */
function recMergeRows(f, row) {
  return REC_MERGE_FIELDS.map((d) => {
    const a = d.rec(f) || '', b = d.row(row) || '';
    let state;
    if (d.kind === 'locked') state = a ? 'locked' : 'empty';
    else if (!a && !b) state = 'empty';
    else if (!b) state = 'rec';                       // only the record has it
    else if (!a) state = 'row';                       // only the row has it
    else if (d.agree ? d.agree(a, b) : a === b) state = 'same';
    else state = 'differ';
    return { key: d.key, label: d.label, kind: d.kind, rec: a, row: b, state,
             note: d.note || '', show: d.show || ((v) => v) };
  });
}

function openRecMerge(f, row) {
  const fields = recMergeRows(f, row);
  _recMerge = { f, row, fields, pick: {}, typed: {} };
  fields.forEach((x) => { if (x.state === 'differ') _recMerge.pick[x.key] = 'rec'; });
  const el = (id) => document.getElementById(id);
  el('rec-merge-title').textContent = 'Merge into ' + _scheduleRowLabel(row);
  el('rec-merge-sub').textContent =
    `${jenisLabel(_rejJenis(f)) || _rejJenis(f)} · Plot ${f.plot_name}`
    + `${f.work_date ? ' · ' + _tarikhDisplay(f.work_date) : ''}`
    + `${_rejWorkedBy(f) ? ' · ' + _rejWorkedBy(f) : ''}`;
  el('rec-merge-list').innerHTML = fields.map(_recMergeFieldHtml).join('');
  el('rec-merge-modal').classList.add('open');
}
function closeRecMerge() {
  _recMerge = null;
  document.getElementById('rec-merge-modal').classList.remove('open');
}

function _recMergeFieldHtml(x) {
  const v = (s) => esc(x.show(s)) || '<span class="rm-none">empty</span>';
  if (x.state === 'empty') return '';
  if (x.state === 'same') {
    return `<div class="rm-row rm-agree" data-f="${esc(x.key)}">
      <div class="rm-lab">${esc(x.label)}</div>
      <div class="rm-val">${v(x.row)}<span class="rm-tag">both agree</span></div></div>`;
  }
  if (x.state === 'locked') {
    return `<div class="rm-row rm-locked" data-f="${esc(x.key)}">
      <div class="rm-lab">${esc(x.label)}</div>
      <div class="rm-val">${v(x.rec)}<span class="rm-tag">${esc(x.note)}</span></div></div>`;
  }
  if (x.state === 'rec' || x.state === 'row') {
    const from = x.state === 'rec' ? 'from the record' : 'already on the row';
    return `<div class="rm-row rm-taken" data-f="${esc(x.key)}">
      <div class="rm-lab">${esc(x.label)}</div>
      <div class="rm-val">${v(x.state === 'rec' ? x.rec : x.row)}<span class="rm-tag">${from}</span></div></div>`;
  }
  const opt = (which, val, note) =>
    `<label class="rm-opt"><input type="radio" name="rm-${esc(x.key)}" value="${which}"
       ${which === 'rec' ? 'checked' : ''} onchange="recMergePick('${esc(x.key)}','${which}')">
     <span>${v(val)}<span class="rm-tag">${note}</span></span></label>`;
  return `<div class="rm-row rm-differ" data-f="${esc(x.key)}">
    <div class="rm-lab">${esc(x.label)}<span class="rm-q">which is right?</span></div>
    <div class="rm-opts">
      ${opt('rec', x.rec, 'the record')}
      ${opt('row', x.row, 'the row')}
      <label class="rm-opt"><input type="radio" name="rm-${esc(x.key)}" value="own"
         onchange="recMergePick('${esc(x.key)}','own')">
        <span>Neither — key it</span></label>
      <input class="rm-own" id="rm-own-${esc(x.key)}" type="${x.kind === 'date' ? 'date' : 'text'}"
        placeholder="${esc(x.label)}" disabled oninput="recMergeTyped('${esc(x.key)}',this.value)">
    </div></div>`;
}

function recMergePick(key, which) {
  if (!_recMerge) return;
  _recMerge.pick[key] = which;
  const box = document.getElementById('rm-own-' + key);
  if (box) { box.disabled = which !== 'own'; if (which === 'own') box.focus(); }
}
function recMergeTyped(key, v) { if (_recMerge) _recMerge.typed[key] = v; }

/* What each field ends up as, off the picks. A field nobody had to decide
   answers with whichever side has it — *有的就跟着有的* — and a field the
   office keyed answers with what they keyed. */
function recMergeResult() {
  const m = _recMerge;
  if (!m) return {};
  const out = {};
  m.fields.forEach((x) => {
    /* A LOCKED FIELD IS WRITTEN BY NOBODY HERE. Left to fall through it
       would land in the `differ` branch and be written as an ordinary
       value — the crew as a remark, which is the one shape this must not
       have. */
    if (x.state === 'empty' || x.state === 'locked') return;
    if (x.state === 'rec') out[x.key] = { value: x.rec, byHand: false };
    else if (x.state === 'row' || x.state === 'same') out[x.key] = { value: x.row, byHand: false };
    else {
      const p = m.pick[x.key] || 'rec';
      if (p === 'own') out[x.key] = { value: String(m.typed[x.key] || '').trim(), byHand: true };
      else out[x.key] = { value: p === 'rec' ? x.rec : x.row, byHand: false };
    }
  });
  return out;
}

async function recMergeApply() {
  const m = _recMerge;
  if (!m) return;
  const { f, row } = m;
  /* ASKED AGAIN, because the dialog has been on screen while somebody may
     have checked the row or changed what this login may do. */
  if (!mayMaintAct('approve', 'view')) { closeRecMerge(); return; }
  const why = recPinRefusal(f, row);
  if (why) { alert('That record cannot go on that row.\n\n' + why); closeRecMerge(); return; }
  if (!_supabase) { alert('Not connected to the database.'); return; }

  const res = recMergeResult();
  const blank = m.fields.filter((x) => x.state === 'differ'
    && (m.pick[x.key] === 'own') && !String(m.typed[x.key] || '').trim());
  if (blank.length) { alert('Key a value for: ' + blank.map((x) => x.label).join(', ')); return; }

  /* THE ROUND IS WHAT PAIRS THEM, and it goes to the database first: a
     merge that wrote the office row and then failed on the record would
     leave a row carrying a worker's day with nothing waiting on it. */
  const w = MJMMaintField.rowWeek(row);
  const { error } = await _supabase.from('nops_maint_field_records')
    .update({ week_no: w }).eq('id', f.id);
  if (error) {
    alert('Could not file it against that round: ' + (error.message || error));
    return;
  }

  const live = (records || []).find((r) => String(r.id) === String(row.id)) || row;
  Object.keys(res).forEach((k) => {
    let v = res[k].value;
    if (k === 'racun') v = _recKeepRound(live, v);
    if (String(live[k] || '') === String(v || '')) return;
    live[k] = v;
    /* A VALUE THE OFFICE KEYED IS THEIR ANSWER, and the field sync must not
       fill it in again later — the mark `_tarikhByHand` / `_batchByHand`
       has always meant exactly that. A value taken off the record is the
       field's own first answer and carries no mark. */
    if (res[k].byHand && k === 'tarikh') { live._tarikhByHand = 1; delete live._fromFieldDate; }
    if (res[k].byHand && k === 'batch')  { live._batchByHand  = 1; delete live._fromFieldBatch; }
  });
  persistRecords();
  closeRecMerge();
  await _reloadSubmissions();
}

/* THE ROUND LABEL IS PUT BACK. `rowWeek` reads the week off the slot where
   a row has one and off "Round N:" where it does not, so a bare chemical
   written over a hand-keyed row would move it to another round without a
   word. */
/* A row the page ADDED for a verified phone record while the schedule
   already carries a row of the same month, plot, job and Round. Drawn red:
   it may be the same work twice, and the office decides. */
function _recBesideRound(r) {
  if (!r || !r._fromFieldRow) return false;
  const n = MJMMaintField.recRound(r.racun);
  if (!n) return false;
  const pk = MJMMaintField.plotKey;
  /* P & D is two sprays that run together, a P and a D -- the office: "cyper,
     becker, destroy是p, antracol, dithane, thiram, daconil, manzate是d, 这两
     个药水可以同时进行". So a Cyper row beside an Antracol row of the same
     Round is not the same work twice and is not red. */
  const pd = r.jenis === 'Penyemburan racun kulat dan serangga';
  const kind = (c) => {
    const v = String(c || '').toLowerCase();
    if (/cyper|becker|destroy/.test(v)) return 'P';
    if (/antracol|dithane|thiram|daconil|manzate/.test(v)) return 'D';
    return '';
  };
  const sameSpray = (x) => {
    if (!pd) return true;
    const a = kind(r.racun), b = kind(x.racun);
    if (a && b) return a === b;
    return MJMMaintField.chemKey(r.racun) === MJMMaintField.chemKey(x.racun);
  };
  return (records || []).some((x) => x !== r && !x._fromFieldRow && x._month === r._month
    && pk(x.plot) === pk(r.plot) && x.jenis === r.jenis && MJMMaintField.recRound(x.racun) === n
    && sameSpray(x));
}

function _recKeepRound(row, chem) {
  const n = MJMMaintField.recRound(row && row.racun);
  if (!n) return chem;
  if (MJMMaintField.recRound(chem)) return chem;
  return `Round ${n}: ${chem}`;
}

/* OUT AGAIN, by the same gesture it went in with. The week goes back to the
   day's own, which is what the phone sends unless the worker ticked one
   round and walked the plot in another — so the confirm says that rather
   than promising to restore something nothing recorded. */
async function recUnpinRecord(id) {
  const f = _pendingById(id);
  if (!f) return;
  if (!mayMaintAct('approve', 'view')) return;
  if (!_supabase) { alert('Not connected to the database.'); return; }
  const w = MJMMaintField.weekOfDate(f.work_date) || null;
  if (!confirm(`Take this record off round ${f.week_no}?\n\n`
             + `Its own work date, ${_tarikhDisplay(f.work_date)}, falls in round ${w}, `
             + `and that is where it goes back to.\n\n`
             + 'It will most likely read as not on the schedule again, and can be '
             + 'dragged onto a round from there.')) return;
  const { error } = await _supabase.from('nops_maint_field_records')
    .update({ week_no: w }).eq('id', f.id);
  if (error) { alert('Could not take it off: ' + (error.message || error)); return; }
  await _reloadSubmissions();
}

/* WHICH ROUNDS THE OFFICE HAS CHECKED.

   ONE READER LEFT, and it is the VERIFIED side: `_fieldUnpaired`, which
   names work that reached the office and attached to no row. A round the
   office has settled is not a job anybody still owes, so a verified group
   left over on one of those keys is not reported as lost.

   IT NO LONGER HIDES A WAITING SUBMISSION. `_coveredByChecked` used to read
   this and drop one off Pending, and the office met the consequence: their
   own Check took away the chip that was telling them somebody was waiting.
   The note at that call site is the whole of why. Do not put it back. */
function _checkedRoundKeys(monthLbl) {
  const keys = new Set();
  records.forEach((r) => {
    if (!r.checked || !_recInMonth(r, monthLbl)) return;
    const w = MJMMaintField.rowWeek(r);
    if (w) keys.add(MJMMaintField.fieldKey(r.jenis, r.plot, w));
  });
  return keys;
}

/* THE SAME WORKER, THE SAME MORNING, ALREADY VERIFIED.

   A Field Conductor sometimes keys a crew's job for them, naming each worker
   in the worked_by list. The worker's own phone can then send the same
   morning again — often days later, once the phone has signal. That second
   record is the same work, so it is not waiting for anybody.

   Same work means all four of: same plot, same job, same day, and the same
   worker — either the worker who sent this record is the one who sent the
   verified record, or they are named in its crew. The verified record wins.
   Nothing is rejected, verified or written.

   The plot is part of the test on purpose. One worker weeding five plots on
   one day is five jobs, and a test without the plot merged them. */
function _coveredByVerifiedMorning(f, verified) {
  const j = _rejJenis(f);
  const pk = MJMMaintField.plotKey;
  const me = String(f.reported_by || '').trim().toLowerCase();
  if (!j || !f.work_date || !me || !verified || !verified.length) return false;
  return verified.some((v) => {
    if (String(v.id) === String(f.id)) return false;
    if (v.work_date !== f.work_date) return false;
    if (pk(v.plot_name) !== pk(f.plot_name)) return false;
    if ((v.jenis || MJMMaintField.JENIS[v.work_type] || '') !== j) return false;
    if (String(v.reported_by || '').trim().toLowerCase() === me) return true;
    return MJMMaintField.credits(v).some((n) => n.trim().toLowerCase() === me);
  });
}

/* How that row reads in a confirm box — enough to recognise it by. */
function _scheduleRowLabel(r) {
  return [r.jenis ? jenisLabel(r.jenis) : '', r.racun || '', `Plot ${r.plot}`,
          r.tarikh && r.tarikh !== '-' ? _tarikhDisplay(r.tarikh) : '']
         .filter(Boolean).join(' · ');
}

/* A SUBMISSION IS A PHONE RECORD, SENT BACK **OR** STILL WAITING.

   These three handlers were written for the sent-back list, so this only
   ever looked there. The LOOSE rows on the Records list are the same thing
   one state earlier — a phone record nobody has looked at yet — and the
   office asked for the same three buttons on them, so the id has to resolve
   out of either pool.

   SENT BACK IS ASKED FIRST, which is what makes the widening safe: an id in
   that list answers exactly as it always did, and nothing that worked before
   can change. What is new is only that a PENDING id stops answering null —
   and a null there made every one of these handlers return having silently
   done nothing, which is what a button on a loose row would have looked
   like. */
function _submissionById(id) {
  /* A sent-back record, or one still waiting (the "Not on schedule" rows on
     Pending carry the same Approve / Edit / Delete). */
  return rejectedFieldRecords.find((x) => String(x.id) === String(id))
      || (typeof pendingFieldRecords !== 'undefined'
          && (pendingFieldRecords || []).find((x) => String(x.id) === String(id)))
      || null;
}

/* Whoever is signing. full_name where the profile has one, the login
   otherwise — the same two in the same order as the Verify Hub's signature,
   so one record's history does not change name halfway through. */
function _signingAs() {
  try {
    const u = (typeof MJMAccess !== 'undefined' && MJMAccess.user && MJMAccess.user()) || null;
    return String((u && (u.full_name || u.email)) || '').trim();
  } catch (_) { return ''; }
}

/* Re-read both halves and redraw. Both, because every action here moves a
   record from one of them to the other or out of both, and a list rebuilt
   from a stale array shows the row still sitting where it was. */
async function _reloadSubmissions() {
  await Promise.all([loadFieldRecords(), loadRejectedFieldRecords(),
                     loadPendingFieldRecords()]);
  try { applyFieldRecords(getNursery(), getMonth()); }
  catch (e) { console.warn('[maint] field sync failed:', e); }
  renderRecords();
  persistRecords();
}

/* APPROVE — the conductor's answer, changed.

   Rejecting cleared verified_at/verified_by and verifying clears the reject
   trio, because a record is in exactly one of three states (waiting,
   verified, sent back) and two of them being true at once is a record no
   screen can read. See shared/add_maint_field_reject.sql. */
async function approveSubmission(id) {
  const f = _submissionById(id);
  if (!f) return;
  if (!mayMaintAct('approve', 'view')) {
    alert('You are not allowed to approve a submitted record.\n\n'
        + 'Ask an admin to tick "Approve a submitted work record" on Module Assess Control.');
    return;
  }
  if (!_supabase) { alert('Not connected to the database.'); return; }
  const where = `${jenisLabel(_rejJenis(f)) || _rejJenis(f)} · Plot ${f.plot_name} · ${_tarikhDisplay(f.work_date)}`;
  if (!confirm(`Approve this record?\n\n${where}\n\n`
             + `It moves up into the approved list and counts towards the week.`)) return;
  const { error } = await _supabase.from('nops_maint_field_records')
    .update({ verified_at: new Date().toISOString(), verified_by: _signingAs() || null,
              rejected_at: null, rejected_by: null, reject_reason: null })
    .eq('id', f.id);
  if (error) { alert('Could not approve it: ' + (error.message || error)); return; }
  await _reloadSubmissions();
}

/* DELETE — the record, and the scheduled row it was paired to.

   Both, because the office asked for both: a submission that was refused and
   then deleted is a job that is not happening, and leaving its scheduled row
   behind puts it back on next month's list as outstanding work. The pairing
   is a rule rather than a key, so the confirm NAMES the row that will go, and
   where the rule cannot pick out exactly one row it says so and deletes only
   the submission. */
async function deleteSubmission(id) {
  const f = _submissionById(id);
  if (!f) return;
  if (!_supabase) { alert('Not connected to the database.'); return; }
  const row  = _submissionScheduleRow(f);
  const what = `${jenisLabel(_rejJenis(f)) || _rejJenis(f)} · Plot ${f.plot_name} · ${_tarikhDisplay(f.work_date)}`;
  const tail = row
    ? `AND the scheduled row it is paired to:\n\n    ${_scheduleRowLabel(row)}\n\n`
      + `Both go. This cannot be undone.`
    : `The scheduled row it belongs to could NOT be identified — either this `
      + `plot has no matching row this month, or more than one row matches and `
      + `guessing would delete the wrong round. Only the worker's record will `
      + `be deleted; the schedule is left alone.`;
  if (!confirm(`Delete this record from the database?\n\n    ${what}\n\n${tail}`)) return;

  const { error } = await _supabase.from('nops_maint_field_records').delete().eq('id', f.id);
  if (error) { alert('Could not delete it: ' + (error.message || error)); return; }
  // The schedule lives in one JSONB row, so this is a local edit that
  // persistRecords writes back — done only after the record itself is gone,
  // so a failed delete does not take a scheduled row with it.
  if (row) records = records.filter((r) => r.id !== row.id);
  await _reloadSubmissions();
}

/* DELETE EVERY TICKED ROW, IN ONE WRITE.

   `.in('id', …)` and nothing else would be wrong in a way nobody would see:
   between the draw and the press somebody can APPROVE one of these, and an
   approved record is not a rejected one — deleting it would throw away a
   decision this screen never asked about. So the write carries
   `.not('rejected_at','is',null)`, the same shape as closing many Nelos
   cases on `.eq('status','resolved')`, and **the count is what came BACK**
   rather than what was sent. A row somebody else has moved is theirs.

   THE SCHEDULED ROWS GO TOO, exactly as a single Del takes one: a record
   deleted is a job that is not happening, and the paired office row left
   behind puts it on next month's list as outstanding work. The pairing is a
   RULE and not a key, so `_submissionScheduleRow` is asked per record and
   says nothing where it cannot pick out exactly one — the confirm counts
   those separately rather than guessing, because deleting the wrong round's
   row is not something a confirm box can take back.

   The pairs are worked out BEFORE the delete, off `records` as it stands.
   Afterwards the field record is gone and the rule has nothing left to pair
   against, so the schedule would survive every time. */
async function deleteSelectedSubmissions() {
  const ids = [..._rejPickedIds];
  if (!ids.length) return;
  if (!_supabase) { alert('Not connected to the database.'); return; }

  const picked = ids.map(_submissionById).filter(Boolean);
  if (!picked.length) { clearRejSelection(); return; }

  /* ASKED ONCE, per record, and kept. A second walk of the pairing rule
     after the delete would be a second answer to one question — and it
     would be asked of a `records` list this function is about to edit. */
  const pairOf = new Map();
  let unpaired = 0;
  picked.forEach((f) => {
    const row = _submissionScheduleRow(f);
    if (row) pairOf.set(String(f.id), row); else unpaired++;
  });
  const rows = [...new Set([...pairOf.values()].map((r) => r.id))];

  /* The confirm NAMES them rather than counting them, up to a point: a list
     somebody can read is what makes this a decision instead of a leap. Past
     ten it is a wall, and the count is the honest summary. */
  const names = picked.slice(0, 10).map((f) =>
    `    ${jenisLabel(_rejJenis(f)) || _rejJenis(f)} · Plot ${f.plot_name} · ${_tarikhDisplay(f.work_date)}`);
  if (picked.length > 10) names.push(`    …and ${picked.length - 10} more`);

  const tail = rows.length
    ? `\n${rows.length} scheduled row${rows.length === 1 ? '' : 's'} paired to them will go as well.`
    : '';
  const warn = unpaired
    ? `\n${unpaired} of them could not be paired to a scheduled row — guessing `
      + `would delete the wrong round, so only the worker's record goes for `
      + `those and the schedule is left alone.`
    : '';
  if (!confirm(`Delete ${picked.length} record${picked.length === 1 ? '' : 's'} `
    + `from the database?\n\n${names.join('\n')}\n${tail}${warn}\n\nThis cannot be undone.`)) return;

  const { data, error } = await _supabase.from('nops_maint_field_records')
    .delete().in('id', picked.map((f) => f.id))
    .not('rejected_at', 'is', null)
    .select('id');
  if (error) { alert('Could not delete them: ' + (error.message || error)); return; }

  /* ONLY THE SCHEDULE OF WHAT ACTUALLY WENT. A row whose record the database
     refused to delete still has its work outstanding. */
  const gone = new Set((data || []).map((d) => String(d.id)));
  const kill = new Set();
  gone.forEach((id) => { const row = pairOf.get(id); if (row) kill.add(row.id); });
  if (kill.size) records = records.filter((r) => !kill.has(r.id));

  _rejPickedIds.clear();
  if (gone.size < picked.length) {
    alert(`${gone.size} of ${picked.length} were deleted. The rest are no `
      + `longer sent back — somebody has approved or removed them since this `
      + `list was drawn, so they were left alone.`);
  }
  await _reloadSubmissions();
}

/* EDIT — fix the one thing that was wrong. Still sent back afterwards. */
let _rejEditId = null;
function editSubmission(id) {
  const f = _submissionById(id);
  if (!f) return;
  _rejEditId = f.id;
  /* A RECORD NOBODY SENT BACK HAS NO REASON, so it must not be shown one.
     This modal edits both states now, and "⛔ No reason was given" over a
     record that is merely WAITING reads as a refusal somebody forgot to
     explain — which would send the office looking for a conductor who never
     pressed anything. The title moves with it for the same reason. */
  const sentBack = !!f.rejected_at;
  const title = document.querySelector('#rej-modal .modal-title');
  if (title) title.textContent = t(sentBack ? 'rej.editTitle' : 'rej.editTitleWaiting');
  const why = document.getElementById('rej-modal-why');
  /* A record still waiting was never sent back, so the red ⛔ banner would be
     claiming a refusal nobody made. It says the other thing that has to be
     said instead, in slate: saving a correction here does NOT approve it. */
  if (why) {
    why.style.display = '';
    if (sentBack) {
      const who = String(f.rejected_by || '').trim();
      why.style.background = '#fdeaea';
      why.style.borderColor = '#f3c9c9';
      why.style.color = '#a83020';
      why.innerHTML = `⛔ ${esc(f.reject_reason || t('rej.noReason'))}`
        + (who ? `<br><span style="font-weight:600;">${esc(t('rej.by'))}: ${esc(who)}</span>` : '');
    } else {
      why.style.background = '#f1f5f9';
      why.style.borderColor = '#e2e8f0';
      why.style.color = '#475569';
      why.textContent = t('rej.waitingNote');
    }
  }
  const note = document.getElementById('rej-modal-note');
  if (note) note.textContent = t('rej.dateNote');
  const set = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v; };
  set('rj-date', String(f.work_date || '').slice(0, 10));
  set('rj-jenis', _rejJenis(f) || 'Penyemburan racun kulat dan serangga');
  set('rj-chemical', f.chemical || '');
  set('rj-plot', f.plot_name || '');
  set('rj-batch', f.batch_name || '');
  set('rj-qty', f.qty == null ? '' : f.qty);
  set('rj-worked', f.worked_by || '');
  set('rj-reported', f.reported_by || '');
  renderRejWorkers();
  const who = document.getElementById('rej-who-note');
  if (who) who.textContent = t('rej.whoNote');
  set('rj-remark', f.remark || '');
  document.getElementById('rej-modal').classList.add('open');
}
/* ── WHO DID IT, PICKED FROM THE NURSERY'S OWN LIST ─────────────────────
   Worked By was a comma-separated box. A name typed into one is a name the
   worker register does not hold, and the salary claim cannot pay a name it
   does not hold — so a record could be corrected and the money still go
   nowhere, with nothing on either screen saying so.

   The names offered are `workers[nursery]`, which is the nursery's general
   workers off the payroll register where it answers and this module's own
   list where it does not — the same list the Worker Record sheet ticks.

   WHICH NURSERY FOLLOWS THE PLOT, not the record's stored nursery_name: the
   plot is the thing being corrected on this form, and a record moved to
   another nursery's plot has to offer that nursery's people.

   THE PHONE DOES THE SAME, and did not always — see recordNurseryKey in
   Barcode_Counter's src/modules/maintenance/MaintenanceModule.jsx. It read
   the record's own nursery_name and compared it spelling for spelling, so a
   record with no nursery on it, or one spelt the office's way, was on this
   list and nowhere in the phone's History. Change one, change the other. */
function _rejNursery() {
  const pk = MJMMaintField.plotKey;
  const plot = pk((document.getElementById('rj-plot') || {}).value);
  if (plot) {
    const hit = Object.keys(NURSERY_PLOTS).find(n =>
      (NURSERY_PLOTS[n] || []).some(p => pk(p) === plot));
    if (hit) return hit;
  }
  // No plot keyed yet, or one no nursery claims: fall back to the record's own.
  const f = _submissionById(_rejEditId);
  const want = pk(f && f.nursery_name);
  return Object.keys(NURSERY_PLOTS).find(n => pk(n) === want) || '';
}

const _rejPicked = () => String((document.getElementById('rj-worked') || {}).value || '')
  .split(',').map(x => x.trim()).filter(Boolean);

function renderRejWorkers() {
  const host = document.getElementById('rj-worked-chips');
  if (!host) return;
  const n = _rejNursery();
  const roster = nurseryCrewUnion(n)
    .sort((a, b) => String(a).localeCompare(String(b)));
  const picked = _rejPicked();
  const key = MJMMaintField.nameKey;
  /* Anybody already credited whom this nursery's list does not hold. Kept,
     and marked: dropping the name silently is how a correction loses the one
     thing it was correcting. */
  const extra = picked.filter(p => !roster.some(r => key(r) === key(p)));

  if (!roster.length && !extra.length) {
    host.innerHTML = `<div class="rj-chips-none">${
      n ? `No workers are listed for ${esc(n)}. Add them on the payroll register, `
        + `or leave this empty and the work stays credited to whoever reported it.`
        : 'Key the plot above and this nursery\u2019s workers will be offered here.'}</div>`;
    return;
  }
  const chip = (name, off) => {
    const on = picked.some(p => key(p) === key(name));
    return `<button type="button" class="rj-chip${on ? ' on' : ''}${off ? ' off-reg' : ''}"
      ${off ? 'title="Not on this nursery\u2019s register — the salary claim cannot pay this name"' : ''}
      onclick="toggleRejWorker('${esc(String(name).replace(/\\/g, '\\\\').replace(/'/g, "\\'"))}')"
      >${esc(name)}</button>`;
  };
  host.innerHTML = roster.map(w => chip(w, false)).join('')
                 + extra.map(w => chip(w, true)).join('');
}

function toggleRejWorker(name) {
  const box = document.getElementById('rj-worked');
  if (!box) return;
  const key = MJMMaintField.nameKey;
  const picked = _rejPicked();
  const at = picked.findIndex(p => key(p) === key(name));
  if (at >= 0) picked.splice(at, 1); else picked.push(name);
  box.value = picked.join(', ');
  renderRejWorkers();
}

function closeRejModal() {
  _rejEditId = null;
  document.getElementById('rej-modal').classList.remove('open');
}

/* The office's wording back to the phone's key, so work_type and jenis do not
   end up disagreeing about the same job. */
const _WORK_TYPE_BY_JENIS = Object.keys(MJMMaintField.JENIS).reduce((acc, k) => {
  acc[MJMMaintField.JENIS[k]] = k;
  return acc;
}, {});

async function saveRejSubmission() {
  const f = _submissionById(_rejEditId);
  if (!f) { closeRejModal(); return; }
  if (!_supabase) { alert('Not connected to the database.'); return; }
  const val = (elId) => String((document.getElementById(elId) || {}).value || '').trim();
  const date  = val('rj-date');
  const plot  = val('rj-plot');
  const jenis = val('rj-jenis');
  if (!date) { alert('Please key the date the work was done.'); return; }
  if (!plot) { alert('Please key the plot.'); return; }
  const qtyRaw = val('rj-qty');

  const patch = {
    work_date: date,
    plot_name: plot,
    jenis,
    work_type: _WORK_TYPE_BY_JENIS[jenis] || f.work_type,
    chemical: val('rj-chemical') || null,
    qty: qtyRaw === '' ? null : Math.max(0, parseInt(qtyRaw, 10) || 0),
    remark: val('rj-remark') || null,
    worked_by: val('rj-worked') || null,
    /* The name the work is credited to when nobody is named in Worked By —
       which is most records, because a worker recording his own morning IS
       the credit. Without this the office could correct every field on a
       record except the one it was sent back for. */
    reported_by: val('rj-reported') || null
  };
  /* The week and the month FOLLOW THE DATE. The phone sends the week its
     board was showing, which is right when the phone is right — but a record
     dated the 3rd of September cannot belong to the August sheet, and leaving
     the old answer in place would pair the correction against the month it
     was being corrected out of. */
  const extra = {
    batch_name: val('rj-batch') || null,
    week_no: MJMMaintField.weekOfDate(date) || null,
    schedule_month: MJMMaintField.isoMonthLabel(date) || null
  };

  let res = await _supabase.from('nops_maint_field_records')
    .update(Object.assign({}, patch, extra)).eq('id', f.id);
  // Without shared/add_maint_field_batch.sql those three columns do not
  // exist. Save the rest rather than saving nothing, and say which part did
  // not go — silently dropping the batch number is how a corrected record
  // comes back still wrong.
  if (res.error && /column .* does not exist|schema cache|batch_name|week_no|schedule_month/i
        .test(String(res.error.message || ''))) {
    res = await _supabase.from('nops_maint_field_records').update(patch).eq('id', f.id);
    if (!res.error) {
      alert('Saved — except the batch number, which this database has no column '
          + 'for yet. Run shared/add_maint_field_batch.sql to keep it.');
    }
  }
  if (res.error) { alert('Could not save it: ' + (res.error.message || res.error)); return; }
  closeRejModal();
  await _reloadSubmissions();
}

let _recSaveTimer = null;
function _afterRecordChange() { try { renderPayroll(); } catch(_) {} }
function persistRecords() {
  _afterRecordChange();
  if (!_supabase || !_dbReady) return;
  clearTimeout(_recSaveTimer);
  _recSaveTimer = setTimeout(() => {
    _supabase.from('nops_maint_records')
      .upsert({ id: 1, records: records, updated_at: new Date().toISOString() })
      .then(({ error }) => { if (error) console.warn('[maint] records save failed:', error.message); });
  }, 400);
}
/* A CHECKED ROW IS LOCKED, AND THE ADMIN IS NOT AN EXCEPTION.

   It used to let a Nursery Operation admin edit straight through the tick.
   That made Checked mean two different things depending on who was looking:
   settled for the office, still editable for whoever had the module. And
   Checked is now what sends a row to the payroll claim — so editing through
   the tick changes what somebody is paid, with the row still showing as
   agreed.

   Uncheck first. It is one press, it is offered to whoever could check, and
   it says on screen what it undoes. */
function _recLocked(r){ return !!(r && r.checked); }
function _denyLocked(){ alert('This record is Checked, so it is locked.\n\n'
  + 'Press Uncheck first — that puts its quantity back to live and lets the row '
  + 'be edited again. A checked row is what the payroll claim pays on.'); }

/* WHO IS STILL WAITING ON THIS ROW.

   The same pairing the chip is drawn from — `_submissionScheduleRow` — so
   the warning below and the amber chip on Pending cannot come to disagree
   about which row a submission belongs to. */
function _waitingOnRow(r) {
  if (!r || typeof MJMMaintField === 'undefined') return [];
  return (pendingFieldRecords || []).filter((f) => {
    let row = null;
    try { row = _submissionScheduleRow(f); } catch (_) { row = null; }
    return row && String(row.id) === String(r.id);
  });
}

function toggleChecked(id){
  const r = records.find(x=>x.id===id);
  if (!r) return;

  /* ── SOMEBODY IS STILL WAITING ON THIS ROW ───────────────────────────────

     The office pressed Check on a row a worker had recorded and the
     conductor had not yet verified, and then found the card still sitting
     in the FC portal: *"在FC portal还没被approved的case居然出现在approved
     那边并且被checked了"*.

     THE PRESS ITSELF IS THE ONLY MOMENT THIS CAN BE SAID. Before it, the
     row is on Pending wearing the amber chip that names the day and the
     worker. After it, `_recApproved` moves the row to Approved, where the
     office took the chip off months ago — *"Approved tab 的橙色 完全不需要
     这个功能"* — so there is no screen left that mentions the submission.
     Asking here is what that removal cost, handed back in the one place it
     costs nothing: no orange on fifty rows, one sentence on the one press
     it is about.

     AND IT IS NOT A REFUSAL. Checking is the office agreeing the capacity,
     which they may perfectly well do before the conductor gets to the
     record — the record then joins the row when he verifies it, because a
     checked row takes a name in and never lets one go. What they must not
     do is press it without knowing. */
  if (!r.checked) {
    const w = _waitingOnRow(r);
    if (w.length) {
      const who = [...new Set(w.map((f) => _rejWorkedBy(f) || f.reported_by || '?'))];
      const when = [...new Set(w.map((f) => _tarikhDisplay(f.work_date) || f.work_date))];
      if (!confirm(w.length + (w.length > 1 ? ' records are' : ' record is')
          + ' still waiting for the Field Conductor on this row.\n\n'
          + who.join(', ') + ' — ' + when.join(', ') + '\n\n'
          + 'Checking agrees the quantity now. Their names reach this row '
          + 'only once the conductor verifies the record, and nothing on '
          + 'the Approved tab will mention it again.\n\nCheck it anyway?')) return;
    }
  }

  /* Both ways, for whoever can do either. It used to refuse the untick to
     anybody but an admin, which made Check a one-way button on a row anybody
     could press it on. Unticking takes nothing away and hides nothing — it
     puts the row back where it was and says so. */
  if (r.checked && !confirm('Put this row back to unchecked?\n\n'
      + 'Its quantity goes back to being read live from the batch report '
      + 'instead of the figure held when it was checked. The date and the '
      + 'batch stay as they are.')) return;
  if (r.checked) {
    /* Unchecking gives the row back to the ledger. */
    delete r.qtyFrozen;
    delete r.batchFrozen;
    r.checked = 0;
  } else {
    /* CHECKED STOPS THE FIGURE BEING A FORMULA.
       A linked quantity is a live sum of the batch ledger — a sale, a 3rd
       culling, an adjustment on that plot all move it, and they move it on
       rows settled months ago. Checked means the office has been through
       this row and agreed it, so what it was reading at that moment is
       written down. Unchecking throws it away again. */
    Object.assign(r, MJMMovementFreeze(r));
    r.checked = 1;
    /* WHO AND WHEN, kept on the row so the badge can say "Verified by X on
       <date and time>". Taken off again on untick. */
    r.checkedBy = _wrSigner() || null;
    r.checkedAt = new Date().toISOString();
  }
  if (!r.checked) { delete r.checkedBy; delete r.checkedAt; }
  renderRecords(); persistRecords();
}

/* ONE Checked chip for every page, and it is the WORD with the name in its
   hover — *"我要和work record一样"*, over a crop of exactly this chip, and
   *"我讲多少次了"*.

   IT CARRIED THE NAME FOR A MONTH AND THE OFFICE TOOK IT OFF. They asked
   for the name in the first place (*"在这里 checked改成check的人的名字"*),
   and the reason that stopped being right is a fact about who presses it:
   ONE person checks. Every row of Nov 2026, on both sheets, reads
   `checked_by = Esther Wong Sze Qi` — so a name repeated down a whole
   column answers nothing per row, while being the loudest thing on the
   sheet. The one question the column is read for is WHICH ROWS ARE
   CHECKED, and a green chip answers it.

   THE NAME IS NOT LOST, and that is what makes this safe: it is in the
   hover, and the claim form still SIGNS with it (`pdfCheckedNote`), which
   is where somebody adding up and signing needs it.

   Work Records had been drawing exactly this chip all along and the other
   four had drifted into three other looks — the name at 13px/900/uppercase
   on Transplanting and Culling Monitoring, and a button carrying the name
   AND the date on Seed Planting. All five go through here now, so there is
   nothing left to drift.

   AND THE HOVER SAYS THE SAME THING ON ALL FIVE. It took an `extra`
   sentence for a sheet whose Checked means something of its own, Seed
   Planting used it, and the office put that hover beside an ordinary one
   and answered *"图一是我要的，图二是什么废话"*. It is gone rather than left
   unused: a hook for a third line is a third line somebody adds back. */
function _checkedChipHtml(by, at, onclick) {
  const tip = _checkedTipText(by, at);
  return `<button type="button" class="rec-checked-badge rec-checked-btn" onclick="${onclick}" title="${esc(tip)}">✓ ${esc(t('rec.checkedChip'))}</button>`;
}

/* The Checked badge's hover: who verified the row and when, to the minute.
   A row checked before the signer was stored says what is known and stops. */
function _recDateTime(t) {
  const d = new Date(t);
  if (isNaN(d)) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
/* The hover text for every Checked chip. A row checked before the name and
   time were kept has neither, and the hover says so rather than saying
   nothing: those two facts were never recorded, so they cannot be shown. */
function _checkedTipText(by, at) {
  const who = by ? _maintWho(by) : '';
  const when = at ? _recDateTime(at) : '';
  if (!who && !when) return 'Checked\nBy and date not recorded (checked before they were kept)';
  return (who ? 'Checked by ' + who : 'Checked')
    + (when ? '\n' + when : '\nDate not recorded');
}

/* PlotMovement.freezeFor, through a name this file can stub in a test. */
function MJMMovementFreeze(r) {
  try { return PlotMovement.freezeFor(r) || {}; }
  catch (e) { console.warn('[maint] could not freeze the row:', e); return {}; }
}

/* ROWS CHECKED BEFORE THE FIGURE COULD BE FROZEN.
   Every one of them is still reading a live sum, which is the thing Checked
   is supposed to stop. They are frozen once, at what they read now — nothing
   recorded what they read on the day somebody checked them, and today's
   reading is at least the one the office last saw on the screen.
   Runs after the batch ledger lands, writes once if anything changed, and
   never touches a row that already carries a figure of its own. */
function freezeCheckedRows() {
  if (!PlotMovement.ready()) return 0;
  let n = 0;
  records.forEach(r => {
    if (!r || !r.checked) return;
    const f = MJMMovementFreeze(r);
    /* NEVER OVER A FIGURE ALREADY WRITTEN DOWN. The outer test used to be
       "either mark is set, leave the row alone", which is wrong in one case
       and it is the case dropPhoneQty creates: a checked row carrying a
       batchFrozen and no qtyFrozen was skipped, so after the phone figure
       came off it had neither a keyed figure nor a frozen one and a settled
       row went back to being a live formula. Asked per field it is right
       either way, and it is idempotent. */
    if (r.qtyFrozen   != null) delete f.qtyFrozen;
    if (r.batchFrozen != null) delete f.batchFrozen;
    if (!Object.keys(f).length) return;
    Object.assign(r, f);
    n++;
  });
  if (n) persistRecords();
  return n;
}

/* ── THE PHONE'S QUANTITY COMES BACK OFF THE ROWS IT ALREADY FILLED ──────

   applyFieldRecords no longer writes one (the comment there is the whole of
   why). This is the other half: every row it already wrote one into is
   still carrying it, and those are the rows the office is looking at — the
   N12 row that "automatically had 830" is one of them.

   IT IS A RECORD AND NEVER A DELETION, the same choice the admin-closed
   plot and the rejected signup made: the figure moves to `_phoneQty`, which
   nothing reads and nothing prices, so what the phone had put there is
   still on the row to be seen and `CHECK_rows_the_phone_filled.sql` can
   name every one of them with what the report says instead. A repair that
   quietly throws away a number somebody was reading is worse than the
   fault.

   A CHECKED ROW IS NOT LEFT AS A FORMULA. Taking the figure off a settled
   row would put it back on the live link, which is the one thing Checked
   exists to stop. freezeCheckedRows runs once the ledger lands and writes
   the report's figure into qtyFrozen, so the row is a number again — the
   report's number this time.

   WHAT IT COSTS, and it is worth saying plainly rather than discovering:
   a checked row's figure MOVES. It moves to the Summary Report's own
   answer, which is what the office asked for, and the row goes on wearing
   the signature that was given to the figure before it. The check names
   every one and by how much, so it can be looked at rather than taken on
   trust.

   A figure somebody KEYED is untouched — `_qtyByHand` or no mark at all is
   not this. Only a row the phone filled, which is exactly the rows carrying
   `_fromFieldQty`. Self-correcting and then still: once they are off,
   nothing writes one again and this finds nothing on every later load. */
function dropPhoneQty() {
  let n = 0;
  (records || []).forEach(r => {
    if (!r || !r._fromFieldQty) return;
    if (!(r.qty === 0 || r.qty)) { delete r._fromFieldQty; return; }
    r._phoneQty = Number(r.qty);
    delete r.qty;
    delete r._fromFieldQty;
    n++;
  });
  if (n) console.info('[maint] took the phone quantity off ' + n + ' row(s); they read the Summary Report now');
  return n;
}
/* A ROW ADDED BY HAND FOR WORK THE SCHEDULE ALREADY PLANNED IS THAT ROW.
   The office asked for it after U10 read twice: Round 1 Antracol and
   Round 1 Cyper keyed by hand on 07 Nov and Checked under Approved, with
   the schedule's own Round 1 Antracol and Round 1 Cyper still empty under
   Pending -- one morning's work on two rows. Adding never looked for the
   scheduled row; it always pushed a new one.

   The same work is the same month, plot, job and chemical (the Round label
   included, spaces and case aside). The scheduled row must still be EMPTY
   -- no date, no batch, no quantity, no remark, not Checked, no field
   record on it, no ticks -- or it says something of its own and is left.

   The HAND row is kept and takes the scheduled row's slot (`_src`), because
   its id is what the worker ticks and the Checked figure hang off; the
   empty scheduled row goes. Only where exactly one of each matches: two of
   either is a question this cannot answer. */
function _sameWorkKey(r) {
  return [r._month, String(r.plot || '').toUpperCase().replace(/\s+/g, ''), r.jenis,
          String(r.racun || '').toLowerCase().replace(/\s+/g, '')].join('||');
}
function _recHasTicks(id) {
  return Object.values(payrollData || {}).some(st => {
    const w = st && st[id];
    return !!w && Object.keys(w).length > 0;
  });
}
function _scheduledRowEmpty(r) {
  const d = String(r.tarikh == null ? '' : r.tarikh).trim();
  return !!r._src && (d === '' || d === '-') && !String(r.batch || '').trim()
    && !(r.qty === 0 || r.qty) && !String(r.remark || '').trim() && !r.checked
    && !(r._fieldIds && r._fieldIds.length) && !_recHasTicks(r.id);
}
function mergeHandRowsIntoSchedule() {
  const hand = new Map(), sched = new Map();
  (records || []).forEach(r => {
    if (!r || !r._month) return;
    const k = _sameWorkKey(r);
    const bag = r._src ? sched : hand;
    if (r._src && !_scheduledRowEmpty(r)) return;
    if (!bag.has(k)) bag.set(k, []);
    bag.get(k).push(r);
  });
  const drop = new Set();
  hand.forEach((hs, k) => {
    const ss = sched.get(k);
    if (hs.length !== 1 || !ss || ss.length !== 1) return;
    hs[0]._src = ss[0]._src;
    hs[0]._byHand = 1;
    drop.add(ss[0]);
  });
  if (drop.size) {
    records = records.filter(r => !drop.has(r));
    console.info('[maint] ' + drop.size + ' row(s) added by hand took the place of the same scheduled row');
  }
  return drop.size;
}
function togRec(id,f){ const r=records.find(x=>x.id===id); if(_recLocked(r)) return _denyLocked(); r[f]=r[f]?0:1; renderRecords(); persistRecords(); }
/* THE BATCH IS TICKED, NEVER TYPED. The batches standing in the plot are
   listed with a tick each. All ticked is the blank batch cell (every batch in
   the plot); unticking one leaves it out. Nothing is typed. The hidden
   #rf-batch keeps the value the save and the linked quantity already read. */
let _rfBatchPick = null;   // { plot, ticked: Set of batch keys }
function _rfPlotBatches(plot) {
  const pk = plot ? PlotMovement.plotKey(plot) : '';
  if (!pk || !PlotMovement.ready()) return [];
  const net = {}, label = {};
  (PlotMovement.events() || []).forEach((e) => {
    if (e.plotKey !== pk) return;
    label[e.batchKey] = label[e.batchKey] || e.batch || e.batchKey;
    net[e.batchKey] = (net[e.batchKey] || 0) + PlotMovement.signed(e.type, e.qty);
  });
  return Object.keys(net).filter((k) => net[k] > 0).sort()
    .map((k) => ({ key: k, label: label[k] }));
}
/* Draws the ticks for the plot in the box. A new plot, or a record being
   opened, starts from the record's own batch text: blank means all ticked. */
function _rfBatchSync(reset, savedText) {
  const box = document.getElementById('rf-batch-ticks');
  if (!box) return;
  const plot = (document.getElementById('rf-plot')?.value || '').trim();
  if (reset || !_rfBatchPick || _rfBatchPick.plot !== plot) {
    const names = _rfPlotBatches(plot);
    const saved = PlotMovement.batchList(savedText || '');
    _rfBatchPick = { plot, ticked: new Set(saved.length ? saved : names.map((n) => n.key)) };
  }
  const pick = _rfBatchPick;
  const names = _rfPlotBatches(plot);
  const keys = names.map((n) => n.key);
  /* A batch the record holds that the plot no longer lists stays ticked and
     visible, so an old record never silently loses one. */
  const extra = [...pick.ticked].filter((k) => !keys.includes(k))
    .map((k) => ({ key: k, label: k }));
  const all = names.concat(extra);
  box.innerHTML = all.length
    ? all.map((n) => `<label class="rf-batch-tick"><input type="checkbox" value="${esc(n.key)}"${pick.ticked.has(n.key) ? ' checked' : ''} onchange="_rfBatchToggle(this)"> ${esc(n.label)}</label>`).join('')
    : `<span class="rf-batch-none">${esc(t('mod.noBatchStanding'))}</span>`;
  _rfBatchWrite();
}
function _rfBatchToggle(el) {
  if (!_rfBatchPick) return;
  if (el.checked) _rfBatchPick.ticked.add(el.value); else _rfBatchPick.ticked.delete(el.value);
  _rfBatchWrite();
  refreshLinkedQty();
}
function _rfBatchWrite() {
  const hid = document.getElementById('rf-batch');
  const pick = _rfBatchPick;
  if (!hid || !pick) return;
  const names = _rfPlotBatches(pick.plot);
  const keys = names.map((n) => n.key);
  const extra = [...pick.ticked].filter((k) => !keys.includes(k));
  const everyListed = keys.every((k) => pick.ticked.has(k)) && extra.length === 0;
  if (everyListed) { hid.value = ''; return; }                 // blank = all batches
  if (!pick.ticked.size) { hid.value = 'none'; return; }       // nothing ticked: nothing counts
  hid.value = names.filter((n) => pick.ticked.has(n.key)).map((n) => n.label)
    .concat(extra).join(', ');
}

function openRecModal(pre) {
  editRecId=pre?pre.id:null;
  document.getElementById('rec-modal-title').textContent=t(editRecId?'mod.editRec':'mod.addRec');
  document.getElementById('rf-tarikh').value=_tarikhToISO(pre?.tarikh);
  document.getElementById('rf-jenis').value=pre?.jenis||'Penyemburan racun kulat dan serangga';
  document.getElementById('rf-racun').value=pre?.racun||'';
  document.getElementById('rf-plot').value=pre?.plot||'';
  _rfBatchSync(true, pre?.batch || '');
  document.getElementById('rf-qty').value=(pre && (pre.qty===0||pre.qty)) ? pre.qty : '';
  document.getElementById('rf-gaia').value=pre?.gaia||0;
  document.getElementById('rf-remark').value=pre?.remark||'';
  _rfExclBal = !!(pre && pre.exclBal);
  refreshLinkedQty();
  document.getElementById('rec-modal').classList.add('open');
}

/* `_fieldWho(row)` WAS HERE, and it is gone with the sentence that was its
   only reader — it named, off `_fieldIds`, whoever saved the phone records a
   row's quantity had been filled from. The quantity is not filled from them
   any more (see applyFieldRecords), so the function answered a question
   nothing asks. It is removed rather than left standing: a half-removal that
   keeps the function is the kind that comes back, and `git log` is where a
   reader of this file should go for it rather than reading a dead one.

   `_fieldIds` itself STAYS and is not dead — the Audit column finds a field
   record's verdict by it. */

/* INCLUDE OR EXCLUDE THE CULLED BALANCE — the record dialog's answer to
   *"如果有transfer去plot-R，在maintenance capacity那里加一个选项，include
   balance or exclude balance，如果我按exclude balance就代表那个balance是
   culled balance"*. The rule itself is PlotMovement's (`exclBal` in
   qtyOpts), so the Worker Record capacity and the salary claim read the
   same figure this dialog shows. Held here while the dialog is open and
   written onto the row by saveRec. */
let _rfExclBal = false;
function setRecExclBal(on) { _rfExclBal = !!on; refreshLinkedQty(); }

/* Draw the two choices, and only where there is a choice: a plot with no
   batch transferred out by the work date has no culled balance to leave
   out. Off by default, so every row reads exactly as it did before. */
function _drawExclBal(plot, batch, tarikh, jenis) {
  const box = document.getElementById('rf-bal');
  if (!box) return;
  /* TAKEN OFF at the office's request -- the choice is no longer offered.
     A row that already carries exclBal keeps it exactly as it was (saveRec
     writes back what the row had), so nothing existing moves. */
  box.style.display = 'none'; box.innerHTML = '';
  return;
  // eslint-disable-next-line no-unreachable
  const probe = plot && PlotMovement.ready() && _replantRuleOn(getMonth())
    ? linkedPlotQty(plot, batch, tarikh, PlotMovement.qtyOpts({ jenis })) : null;
  const bal = probe ? probe.culledBal || 0 : 0;
  if (!bal) {
    box.style.display = 'none'; box.innerHTML = '';
    return;
  }
  const which = esc((probe.culledBatches || []).join(', '));
  const opt = (on, label) => `<label style="display:inline-flex;align-items:center;gap:5px;margin-right:14px;cursor:pointer;font-size:12.5px;font-weight:600;text-transform:none;letter-spacing:0;">`
    + `<input type="radio" name="rf-bal" style="width:16px;height:16px;margin:0;padding:0;flex:0 0 auto;" ${(!!_rfExclBal) === on ? 'checked' : ''} onchange="setRecExclBal(${on})"> ${label}</label>`;
  box.style.display = '';
  box.innerHTML = `<div style="font-weight:700;margin-bottom:4px;">${t('bal.q')
      .replace('{x}', `<b>${numMY(bal)}</b>`).replace('{b}', which)}</div>`
    + opt(false, t('bal.include')) + opt(true, t('bal.exclude'));
}

/* Live preview of the linked quantity while the record is being keyed, so the
   number is visible before saving rather than only after. */
function refreshLinkedQty() {
  try { _rfBatchSync(false); } catch (e) { console.warn('[maint] batch ticks not drawn:', e); }
  try {
    _drawExclBal((document.getElementById('rf-plot')?.value || '').trim(),
      document.getElementById('rf-batch')?.value || '',
      document.getElementById('rf-tarikh')?.value || '',
      document.getElementById('rf-jenis')?.value);
  } catch (e) { console.warn('[maint] the culled-balance choice was not drawn:', e); }
  const box = document.getElementById('rf-qty-link');
  if (!box) return;
  const plot   = (document.getElementById('rf-plot').value || '').trim();
  const batch  = document.getElementById('rf-batch').value || '';
  const tarikh = document.getElementById('rf-tarikh').value || '';
  const typed  = (document.getElementById('rf-qty').value ?? '').trim();

  if (!plot) { box.innerHTML = ''; return; }
  if (!PlotMovement.ready()) {
    box.innerHTML = PlotMovement.error()
      ? `<span style="color:#a83020;">${t('link.unreachable')}</span>`
      : t('link.loading');
    return;
  }
  /* The job decides how the figure is counted — interrow keeps the 2nd
     culling in and covers the whole plot. The preview is live while the
     record is being keyed, so it asks the same question of the form that
     recQty asks of a saved row, through the same function. */
  const link = linkedPlotQty(plot, batch, tarikh, PlotMovement.qtyOpts({
    jenis: document.getElementById('rf-jenis').value, exclBal: _rfExclBal
  }));
  if (!link) {
    const where = `${plot}${batch ? ` / ${batch}` : ''}`;
    box.innerHTML = `<span style="color:#a16207;">${t('link.none').replace('{x}', where)}</span>`;
    return;
  }
  const list  = link.batches.join(', ');
  const scope = !list ? t('link.noBatch')
              : link.allBatches ? t('link.allBatches').replace('{x}', list)
                                : t('link.someBatches').replace('{x}', list);
  const when  = link.asOf ? t('link.asAt').replace('{x}', _tarikhDisplay(link.asOf)) : t('link.today');
  /* WHOSE FIGURE IS IN THE BOX. It used to say "your {y} overrides it" about
     every number sitting there, whoever put it there — and three different
     things could put one there:

       · somebody KEYED it, which really is theirs;
       · the FIELD reported it, and applyFieldRecords filled the empty cell
         from a worker's own verified record;
       · it was saved before either mark existed, so nothing knows.

     Calling the second one "yours" is the screen telling the office they
     typed a figure they never typed — which is exactly what it did: they
     read "your 2,353 overrides it" on an October row and asked whether it
     was September's. It was not (October's rows are built fresh, and
     `records_are_per_month.cjs` drives that), but nothing on the screen
     could say so.

     THE SECOND ONE NO LONGER EXISTS, and that is the answer the office
     chose in the end. Saying which of the three it was, and then saying
     what the phone's figure WAS, were two turns of explaining a number
     that had no business in the cell — *"link的capacity完全不要管手机送进
     来的"*. applyFieldRecords writes no quantity and `dropPhoneQty` took
     the written ones off, so a figure in this box is somebody's own or it
     is one saved before the marks existed. Two sentences, both true, and
     neither of them about a box that does not exist on the phone.

     The test for "being typed right now" is the SAME one `saveRec` uses to
     decide whether to mark the cell — the box against what is stored — so
     the sentence cannot say one thing while the save does another. */
  const was   = editRecId ? (records || []).find(r => r && r.id === editRecId) : null;
  const stored = was && (was.qty === 0 || was.qty) ? String(was.qty) : '';
  const mine   = !was || typed !== stored || was._qtyByHand;
  /* THE TWO TURNS THAT GOT HERE ARE WORTH KEEPING, because the answer was
     to take the figure away rather than to word it better, and the next
     person will be tempted to word it better again.

     First it read "the field reported it", and the office asked the only
     question that leaves — *"田间报上来的 — 这是谁 只有我可以填"*. So it
     named the person off `_fieldIds`. Then they asked what the figure even
     was — *"工人手机并没有capacity这个概念"* — and they were right: the
     phone has NO quantity box. What a conductor ticks is which BATCHES are
     standing, and the read-only number beside them is
     `shared_plot_batch_balance` as at the day the record was saved, which
     counts neither culling and is not cut off at the work date. So it said
     that as well.

     A SENTENCE EXPLAINING A FIGURE THAT SHOULD NOT BE THERE IS THE SCREEN
     ARGUING FOR IT. Three wordings, each correct, each one turn further
     from the thing to do — which the office then asked for in one line.
     The DATE and the BATCH are still taken from a phone record, because
     those are what somebody standing in the plot observed; the quantity is
     the Summary Report's and nobody else's.
     `shared/CHECK_rows_the_phone_filled.sql` names every row it had
     filled, what it had put there and what the report says instead. */
  const headKey = typed === '' ? 'link.willUse'
                : mine         ? 'link.overridden'
                : 'link.savedQty';
  const head  = typed === ''
    ? t('link.willUse').replace('{x}', `<b style="color:var(--green-text);">${numMY(link.qty)}</b>`)
    : t(headKey).replace('{x}', `<b>${numMY(link.qty)}</b>`)
                .replace('{y}', numMY(Number(typed)));
  /* THE REFRESH IS A PRESS, not a thing to work out. The office asked for a
     row to go back to the linked amount — *"每个月请直接刷新变成linked
     amount"* — and the only way to do it was to know that emptying the box
     puts the link back, which no screen says.

     Emptying it is still exactly what it does, so there is one rule and not
     two: the save then marks the cell as the office's own answer, which is
     what stops the next field sync quietly refilling it. */
  const undo = typed === '' ? ''
    : ` <button type="button" class="btn btn-sm lnk-use" onclick="useLinkedQty()">${t('link.useLink')}</button>`;
  const warn = link.raw < 0
    ? `<br><span style="color:#a83020;">${t('link.negative').replace('{x}', numMY(link.raw))}</span>` : '';
  /* WHAT THE 2ND CULLING DID TO THIS FIGURE, said out loud — *"2nd cull的记
     录没被consider"*. The figure took the culling off exactly as it always
     had, and the row could not say so: a quantity with the culling deducted
     and a quantity with no culling to deduct are the same number on screen,
     so there was no way to tell a working rule from a broken one.

     Three sentences, and the third is the one the office was asking for:

       · INTERROW keeps it standing, which it has always said;
       · every other job TOOK IT OFF, and now names how much;
       · a culling dated AFTER the work day is not in the figure at all, and
         that is correct — those seedlings were standing when somebody
         sprayed — but it is a fact somebody has to be told, not one to
         leave them to discover by comparing two screens.

     The third is amber because it is the one that may want looking at: a
     2nd culling saved with no CullDate falls back to the day it was KEYED,
     which can be weeks after the work. */
  /* And the fourth, which is the Summary Report's own condition: a 2nd
     culling on a batch that has since been 3rd culled is INSIDE that 3rd
     culling and is not taken off again. This page took it off twice until
     the office asked for the link to be the Summary Report, and nothing on
     screen could have said so — a figure short by one culling and a figure
     with no culling to take off are the same number. */
  const plus = link.keptCull2
    ? `<br><span style="color:var(--green-text);">${t('link.interrow').replace('{x}', numMY(link.cull2))}</span>`
    : (link.cull2Off
        ? `<br><span style="color:var(--text-muted);">${t('link.cull2Off').replace('{x}', numMY(link.cull2Off))}</span>` : '');
  const inside = (!link.keptCull2 && link.cull2Inside)
    ? `<br><span style="color:var(--text-muted);">${t('link.cull2Inside')
        .replace('{x}', numMY(link.cull2Inside))
        .replace('{y}', numMY(link.cull3))}</span>` : '';
  const later = link.cull2Later
    ? `<br><span style="color:#a16207;">${t('link.cull2Later')
        .replace('{x}', numMY(link.cull2Later))
        .replace('{d}', esc(_maintWhen(link.cull2LaterOn) || link.cull2LaterOn))}</span>` : '';
  const balOff = link.exclBal
    ? `<br><span style="color:var(--text-muted);">${t('bal.off').replace('{x}', numMY(link.culledBal))}</span>` : '';
  /* The office: *"太多废话"* -- the figure and each batch with its own
     figure, nothing else. The sentences above are still worked out and are
     simply not drawn. */
  void scope; void when; void plus; void inside; void balOff; void later; void warn;
  const lines = (link.perBatch || [])
    .map(b => `<br>batch ${esc(String(b.batch))} - ${numMY(b.qty)}`).join('');
  box.innerHTML = `🔗 ${head}${undo}${lines}`;
}

/* Put the row back on the live linked figure. The box is what decides, so
   emptying it IS the refresh — see the comment above. */
function useLinkedQty() {
  const el = document.getElementById('rf-qty');
  if (!el) return;
  el.value = '';
  refreshLinkedQty();
  el.focus();
}
function closeRecModal(){ document.getElementById('rec-modal').classList.remove('open'); }
function editRec(id){ const r=records.find(x=>x.id===id); if(_recLocked(r)) return _denyLocked(); openRecModal(r); }
/* ── DELETING A ROW THE SCHEDULE STILL ASKS FOR ──────────────────────────
   This list is not a list somebody keyed. It is REBUILT from the schedule —
   autoSyncRecords runs on every page load and on every ↺ Sync from Schedule,
   and replaces this nursery's rows with exactly the rows the schedule's ticks
   call for. So deleting a row the schedule still plans took it off the screen
   until the next rebuild, and then it came back, with nothing saying why.

   So Del now asks the schedule too. Where the row is one the schedule
   produces, the tick that produces it is cleared with it — which is the only
   way the row can stay deleted, and is what deleting a planned job means.
   The confirm says so, because the schedule is also what the Field
   Conductors' week board is built from: a job unticked here stops being asked
   of them.

   A row the schedule does NOT produce — keyed by hand with + Add Record, or
   left over from a chemical that has since been changed — is deleted and
   stays deleted, as it always did. */

/* Walk the same four programs autoSyncRecords generates from, and hand back
   the ticks that would produce this row. Generated rather than parsed: the
   racun string is built by that function, and a second place that takes it
   apart is a second place to get it wrong. */
function _scheduleTicksFor(rec, n, m) {
  const s = getState(n, m);
  const plots = NURSERY_PLOTS[n] || [];
  if (!plots.includes(rec.plot)) return [];
  const key = (jenis, racun) => `${jenis}||${racun}||${rec.plot}`;
  const want = key(rec.jenis, rec.racun);
  const hits = [];
  /* This rebuilds each slot's chemical text and compares it to the row's, so
     it has to number the rounds exactly as autoSyncRecords does. */
  const RM = roundMaps(n, m, s);

  const cfg = s.pdConfig;
  weekKeys(n, m, 'W').forEach(w => {
    const c = cfg[w];
    if (!c) return;
    if (s.pd[w]?.[rec.plot]?.P && c.P !== '—') {
      const st = c.P_sticker && c.P_sticker !== '—'
        ? ` + ${c.P_sticker} ${c.P_sticker_dose}${c.P_sticker_unit}` : '';
      if (key('Penyemburan racun kulat dan serangga',
              `Round ${RM.pd.get(rec.plot, RM.num(w))}: ${c.P} ${c.P_dose}${c.P_unit}${st}`) === want) {
        hits.push({ what: 'P & D spraying', clear: () => { s.pd[w][rec.plot].P = 0; } });
      }
    }
    if (s.pd[w]?.[rec.plot]?.D && c.D !== '—') {
      const st = c.D_sticker && c.D_sticker !== '—'
        ? ` + ${c.D_sticker} ${c.D_sticker_dose}${c.D_sticker_unit}` : '';
      if (key('Penyemburan racun kulat dan serangga',
              `Round ${RM.pd.get(rec.plot, RM.num(w))}: ${c.D} ${c.D_dose}${c.D_unit}${st}`) === want) {
        hits.push({ what: 'P & D spraying', clear: () => { s.pd[w][rec.plot].D = 0; } });
      }
    }
  });
  (s.manuringConfig || []).forEach((round, ri) => {
    round.forEach((c, ci) => {
      if (!s.manuring[rec.plot]?.[ri]?.[ci]) return;
      if (key('Membaja', `Round ${RM.mn.get(rec.plot, ri + 1)}: ${c.name} ${c.dose}${c.unit}`) === want) {
        hits.push({ what: 'manuring', clear: () => { s.manuring[rec.plot][ri][ci] = 0; } });
      }
    });
  });
  weekKeys(n, m, 'R').forEach(r => {
    if (!s.weeding[rec.plot]?.[r]) return;
    if (key('Merumput', `Round ${RM.wd.get(rec.plot, RM.num(r))}: Merumput dalam polibeg`) === want) {
      hits.push({ what: 'weeding', clear: () => { s.weeding[rec.plot][r] = 0; } });
    }
  });
  (s.interrowConfig || []).forEach((round, ri) => {
    round.forEach((c, ci) => {
      if (!s.interrow[rec.plot]?.[ri]?.[ci]) return;
      if (key('Meracun rumput secara selingan',
              `Round ${RM.ir.get(rec.plot, ri + 1)}: ${c.chem} ${c.chem_dose}${c.chem_unit} + ${
                interrowAct(c)} ${c.activator_dose}${c.activator_unit}`) === want) {
        hits.push({ what: 'interrow spraying', clear: () => { s.interrow[rec.plot][ri][ci] = 0; } });
      }
    });
  });
  return hits;
}

async function deleteRec(id){
  const r = records.find(x => x.id === id);
  if (!r) return;
  if (_recLocked(r)) return _denyLocked();

  /* DELETED IS DELETED, whatever kind of row it is. The office: "如果我删了就
     删了 不要再回来了", and then B9 came back anyway. A row carrying verified
     phone records (_fieldIds) comes straight back if only the row goes: the
     records are still verified, pair with nothing, and the next sync adds a
     row for them. That was handled for a row the page ADDED; a SCHEDULE row
     the records had landed on (by week or by its Round label) was missed,
     and B9 Round 2 returned as an added row. So deleting ANY row sends its
     records back -- the three columns a Field Conductor reject writes -- and
     they wait on the Rejected tab, where they can be deleted for good or
     approved again. A scheduled row also has its schedule tick cleared, or
     the schedule sync rebuilds it. */
  const fids = Array.isArray(r._fieldIds) ? r._fieldIds.slice() : [];
  const n = getNursery(), m = getMonth();
  let ticks = [];
  if (!r._fromFieldRow) {
    try { ticks = _scheduleTicksFor(r, n, m); }
    catch (e) { console.warn('[maint] the schedule could not be asked about this row:', e); }
  }
  const what = `${jenisLabel(r.jenis)} · ${r.racun || ''} · Plot ${r.plot}`;
  let msg = `Delete this row?\n\n    ${what}`;
  if (fids.length) {
    msg += `\n\nIt carries ${fids.length} verified phone record${fids.length === 1 ? '' : 's'}. `
      + `${fids.length === 1 ? 'That record goes' : 'Those records go'} to the Rejected tab as well, `
      + `so the row does not come back. From there ${fids.length === 1 ? 'it' : 'they'} can be `
      + `deleted or approved again.`;
  }
  if (ticks.length) {
    msg += `\n\nThis job is on ${m}'s schedule; its ${ticks[0].what} tick on plot ${r.plot} `
      + `is cleared as well, so the schedule does not rebuild it. That also takes the job off `
      + `the Field Conductors' week board.`;
  }
  if (!confirm(msg)) return;
  if (fids.length) {
    if (!_supabase) { alert('Not connected to the database.'); return; }
    const { error } = await _supabase.from('nops_maint_field_records')
      .update({ verified_at: null, verified_by: null, rejected_at: new Date().toISOString(),
                rejected_by: _signingAs() || null,
                reject_reason: 'Row deleted by the office on Work Records' })
      .in('id', fids);
    if (error) { alert('Nothing was deleted, the phone records could not be sent back:\n\n' + (error.message || error)); return; }
    const gone = new Set(fids.map(String));
    fieldRecords = (fieldRecords || []).filter(f => !gone.has(String(f.id)));
    const type = _PAYROLL_TYPE_BY_JENIS[r.jenis];
    const pk = type && payrollKey(n, m, type);
    if (pk && payrollData[pk] && payrollData[pk][id]) { delete payrollData[pk][id]; try { persistPayroll(n, m, type); } catch (_) {} }
  }
  if (ticks.length) {
    ticks.forEach(t => { try { t.clear(); } catch (_) {} });
    try { persistStateSoon(n, m); } catch (e) { console.warn('[maint] schedule not saved:', e); }
  }
  if (fids.length) {
    records = records.filter(x => x.id !== id);
    persistRecords();
    try { await _reloadSubmissions(); } catch (_) {}
    renderRecords();
    try { renderAll(); } catch (_) {}
    return;
  }

  records = records.filter(x => x.id !== id);
  renderRecords();
  persistRecords();
  // The schedule's own screens are showing a tick that has just gone.
  try { renderAll(); } catch (_) {}
}
function saveRec(){
  const obj={
    // The picker yields YYYY-MM-DD; blank means the work is not dated yet.
    tarikh:(document.getElementById('rf-tarikh').value||'').trim()||'-',
    jenis:document.getElementById('rf-jenis').value,
    racun:document.getElementById('rf-racun').value,
    plot:document.getElementById('rf-plot').value.trim(),
    batch:document.getElementById('rf-batch').value,
    qty:(document.getElementById('rf-qty').value ?? '').trim()==='' ? null : Math.max(0, parseInt(document.getElementById('rf-qty').value)||0),
    gaia:+document.getElementById('rf-gaia').value,
    remark:document.getElementById('rf-remark').value,
    // 1 or 0, never left out: a spread over the saved row must be able to
    // turn it OFF as well as on.
    exclBal: _rfExclBal ? 1 : 0,
  };
  // A month before the rule (October and earlier) gets no new field on its rows.
  /* The choice is no longer offered: only a row that already had it keeps it. */
  if (!_rfExclBal) delete obj.exclBal;
  if(!obj.plot){ alert('Please enter a plot number.'); return; }
  /* A new row nobody has numbered is the next round on this plot and job —
     an extra pass after the scheduled ones. Only on a NEW row, and only when
     no round was typed: editing must never renumber a row underneath
     somebody, and a round written out in full is their answer. */
  if (!editRecId && !/^\s*Round\s+\d+\s*:/i.test(obj.racun || '')) {
    const rn = nextRoundFor(obj.jenis, obj.plot);
    const rest = String(obj.racun || '').trim();
    obj.racun = rest ? `Round ${rn}: ${rest}` : `Round ${rn}`;
  }
  if(editRecId){
    const i=records.findIndex(r=>r.id===editRecId);
    if(_recLocked(records[i])) { closeRecModal(); return _denyLocked(); }
    /* Typing over the chemical of a scheduled row is the person disagreeing
       with the schedule about this one plot. Marked, so the next sync leaves
       it alone instead of putting the schedule's wording back. */
    const was = records[i];
    const byHand = was._racunByHand
      || (was._src && String(obj.racun || '') !== String(was.racun || ''));
    /* And the same for the cells the FIELD fills — the date and the batch.
       It filled the QUANTITY too until the office asked for that out (see
       applyFieldRecords); `_fromFieldQty` is still cleared here, because a
       row saved before `dropPhoneQty` ran can still be carrying the mark
       and a stale licence to refill is the one thing it must not keep.

       _fromFieldDate / _fromFieldBatch mark a cell this page filled from a
       verified field record. That mark is also the licence to fill it
       AGAIN, so typing over one and leaving it on had the next sync put the
       field's figure straight back: a quantity keyed as 4755 read
       something else by the time somebody looked, and read blank once the
       field record went (loadFieldRecords clears a marked cell whose record
       has gone). Nothing on either screen said why, and nobody had touched it.

       Same trap as the chemical, same answer: the mark comes off the cell that
       changed, and a mark of the person's own goes on — which is also what
       makes a cell they deliberately CLEARED stay clear, instead of reading as
       "empty, so ask the field". */
    const typed = (k) => String(obj[k] == null ? '' : obj[k])
                       !== String(was[k] == null ? '' : was[k]);
    const mineDate  = was._tarikhByHand || typed('tarikh');
    const mineBatch = was._batchByHand  || typed('batch');
    const mineQty   = was._qtyByHand    || typed('qty');
    records[i]={...was,...obj};
    const row = records[i];
    if (byHand) row._racunByHand = 1;
    if (mineDate)  { row._tarikhByHand = 1; delete row._fromFieldDate; }
    if (mineBatch) { row._batchByHand  = 1; delete row._fromFieldBatch; }
    if (mineQty)   { row._qtyByHand    = 1; delete row._fromFieldQty; }
  }
  else {
    /* The same work the schedule already planned fills THAT row rather than
       standing beside it -- see mergeHandRowsIntoSchedule. */
    const fresh = {id:Date.now(), _month:getMonth(), ...obj};
    const k = _sameWorkKey(fresh);
    const hits = records.filter(r => r._src && _sameWorkKey(r) === k && _scheduledRowEmpty(r));
    if (hits.length === 1) {
      const row = hits[0];
      Object.assign(row, obj);
      row._byHand = 1;
      if (obj.tarikh && obj.tarikh !== '-') row._tarikhByHand = 1;
      if (String(obj.batch || '').trim()) row._batchByHand = 1;
      if (obj.qty === 0 || obj.qty) row._qtyByHand = 1;
    } else records.push(Object.assign(fresh, { _byHand: 1 }));
  }
  closeRecModal(); renderRecords(); persistRecords();
}

/* ════════════════════════════
   PDF DOWNLOAD
════════════════════════════ */
/* The download was orphaned when the four full-width sheets came off the
   Schedule tab — the toolbar that opened it went with them, and nothing has
   called this since. The modal, the layout and the arithmetic were all still
   here; only the way in was missing. It is on the summary card now, and on
   every nursery's own header.

   The nursery list is filled from the register rather than being the four
   that were typed into the HTML, for the same reason every other list on
   this page now is: a nursery added on Facility Management is a nursery
   somebody will want a schedule for. */
function openPdfModal(preset){
  const sel = document.getElementById('pdf-nursery');
  if (sel) {
    const keys = capNurseries().map(schedKey).filter(Boolean);
    const list = keys.length ? keys : Object.keys(NURSERY_PLOTS);
    sel.innerHTML = list.map(k =>
      `<option value="${esc(k)}">${esc(NURSERY_LABELS[k] || stockLabel(k))}</option>`).join('');
    const want = preset && list.includes(preset) ? preset : getNursery();
    sel.value = list.includes(want) ? want : list[0];
  }
  document.getElementById('pdf-month').value=monthLabelToInput(getMonth()); _syncMonthButtons();
  document.getElementById('pdf-modal').classList.add('open');
}
function closePdfModal(){ document.getElementById('pdf-modal').classList.remove('open'); }

function downloadPDF() {
  /* jsPDF comes off a CDN. On a nursery office's connection that request is
     the one most likely to have failed, and destructuring a library that is
     not there threw into the console and left the button looking broken —
     pressed, nothing, no reason given. Say so instead. */
  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert('The PDF library has not loaded — usually the internet connection.\n\n' +
          'Reload the page and try again. The schedule itself is saved either way.');
    return;
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'a4' });
  const pN = document.getElementById('pdf-nursery').value;
  const pM = monthInputToLabel(document.getElementById('pdf-month').value) || getMonth();
  const s  = getState(pN, pM);
  const plots = NURSERY_PLOTS[pN];
  const label = NURSERY_LABELS[pN];
  const incPD       = document.getElementById('pdf-inc-pd').checked;
  const incManuring = document.getElementById('pdf-inc-manuring').checked;
  const incWeeding  = document.getElementById('pdf-inc-weeding').checked;
  const incInterrow = document.getElementById('pdf-inc-interrow').checked;

  const PW=210, PH=297;
  let firstPage=true;

  // Responsively size rows and columns so the whole table fits one page per section
  function computeFit(bodyColCount, headerRows, summaryRows, maxColW) {
    const titleEndY = 34;
    const bottomMargin = 10;
    const sideMargin = 8;
    const availableH = PH - titleEndY - bottomMargin;
    const availableW = PW - sideMargin * 2;
    const totalRows = headerRows + plots.length + summaryRows;
    let rowH = availableH / totalRows;
    rowH = Math.min(7.5, Math.max(3.4, rowH));
    const plotColW = Math.max(16, Math.min(24, availableW * 0.13));
    let colW = (availableW - plotColW) / bodyColCount;
    colW = Math.min(maxColW, colW);
    const tableW = plotColW + colW * bodyColCount;
    const startX = (PW - tableW) / 2;
    // Font scale based on row height
    const fontMul = rowH < 4 ? 0.7 : rowH < 5 ? 0.82 : 1;
    const fs = (size) => Math.max(5, size * fontMul);
    return { rowH, plotColW, colW, startX, fs };
  }

  function addPage(title, badge) {
    if(!firstPage) doc.addPage();
    firstPage=false;
    // Banner bar (taller, brand-green)
    doc.setFillColor(8,92,51); doc.rect(0,0,PW,20,'F');
    // Accent stripe
    doc.setFillColor(13,140,80); doc.rect(0,19.6,PW,0.5,'F');

    // Left side: brand
    doc.setTextColor(255,255,255);
    doc.setFontSize(14); doc.setFont('helvetica','bold');
    doc.text('MJM NURSERY', 14, 9);
    doc.setFontSize(8.5); doc.setFont('helvetica','normal');
    doc.setTextColor(180,220,198);
    doc.text(`${label}  ·  ${pM}`, 14, 14.5);

    // Right side: pill badge
    doc.setFontSize(9); doc.setFont('helvetica','bold');
    const badgeText = badge;
    const badgePad = 5;
    const badgeW = doc.getTextWidth(badgeText) + badgePad*2;
    const badgeH = 8;
    const badgeX = PW - 14 - badgeW;
    const badgeY = 6;
    doc.setFillColor(255,255,255);
    doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.8, 1.8, 'F');
    doc.setTextColor(8,92,51);
    doc.text(badgeText, badgeX + badgeW/2, badgeY + 5.5, {align:'center'});

    // Section title (centered below banner)
    doc.setTextColor(30,58,42);
    doc.setFontSize(12); doc.setFont('helvetica','bold');
    doc.text(title, PW/2, 28, {align:'center'});
    // Title underline accent
    const tw = doc.getTextWidth(title);
    doc.setDrawColor(13,140,80); doc.setLineWidth(0.6);
    doc.line(PW/2 - tw/2, 30, PW/2 + tw/2, 30);
    doc.setLineWidth(0.2);
  }

  // Section-level font scale (set by computeFit) — used by cell()
  let _fontMul = 1;
  // Shared cell drawer — wraps text, auto-shrinks to fit, and centres it
  // both horizontally and vertically so BM/EN labels never clip or overflow.
  const PT2MM = 0.35278;   // 1 pt in mm
  const LINE_H = 1.12;     // line-height factor
  function cell(x, y, w, h, text, opts) {
    const o = Object.assign({
      align:'center', fill:[255,255,255], stroke:[210,221,214],
      textColor:[30,58,42], font:'helvetica', style:'normal', size:7
    }, opts||{});
    doc.setFillColor(o.fill[0], o.fill[1], o.fill[2]);
    doc.setDrawColor(o.stroke[0], o.stroke[1], o.stroke[2]);
    doc.rect(x, y, w, h, 'FD');
    if (text == null || text === '') return;
    doc.setTextColor(o.textColor[0], o.textColor[1], o.textColor[2]);
    doc.setFont(o.font, o.style);

    const padX = 1.2, padY = 0.6;
    const maxW = Math.max(1, w - padX*2);
    const maxH = Math.max(1, h - padY*2);
    const str  = String(text);

    // Shrink the font until the wrapped lines fit the cell height (width
    // always fits because splitTextToSize wraps to maxW at each size).
    let size = Math.max(4, o.size * _fontMul);
    let lines, lineH;
    for (;;) {
      doc.setFontSize(size);
      lines = doc.splitTextToSize(str, maxW);
      lineH = size * PT2MM * LINE_H;
      if (lines.length * lineH <= maxH || size <= 4) break;
      size -= 0.3;
    }
    doc.setFontSize(size);

    // Vertically centre the block; first baseline sits ~0.75 of a line down.
    const blockH = lines.length * lineH;
    let ty = y + (h - blockH) / 2 + lineH * 0.75;
    const cx = x + w / 2;
    lines.forEach(ln => { doc.text(ln, cx, ty, { align:'center' }); ty += lineH; });
  }

  const PAGE_MARGIN = 8;
  function centeredX(tableW){ return (PW - tableW) / 2; }
  /* Each P&D column is one colour top to bottom, matching the on-screen
     schedule: PEST is green, DISEASE is amber. Header, chemical, bond and the
     four summary rows all use their own column's shade, so you can read a
     column straight down without losing track of which side you are on. */
  const PALETTE = {
    headerDark:  {fill:[8,92,51],   textColor:[255,255,255]},
    // PEST column — green
    headerP:     {fill:[187,235,204], textColor:[22,101,52]},
    chemP:       {fill:[220,252,231], textColor:[22,101,52]},
    bondP:       {fill:[238,251,242], textColor:[22,101,52]},
    summaryP:    {fill:[205,242,219], textColor:[22,101,52]},
    // DISEASE column — amber
    headerD:     {fill:[253,230,168], textColor:[146,64,14]},
    chemD:       {fill:[254,243,199], textColor:[146,64,14]},
    bondD:       {fill:[255,251,235], textColor:[146,64,14]},
    summaryD:    {fill:[253,236,185], textColor:[146,64,14]},
    fert:        {fill:[255,238,210], textColor:[140,90,18]},
    altRow:      {fill:[247,250,248]},
    plain:       {fill:[255,255,255]},
    summary:     {fill:[218,245,228], textColor:[8,92,51]},
    summaryDark: {fill:[13,122,71],   textColor:[255,255,255]},
  };

  // Draw a proper checkmark inside the cell — uses lines so it always renders
  function drawCheck(x, y, w, h) {
    const cx = x + w/2;
    const cy = y + h/2;
    const sz = Math.min(w, h) * 0.45;
    doc.setDrawColor(13, 122, 71);
    doc.setLineWidth(0.8);
    doc.line(cx - sz*0.55, cy + sz*0.05, cx - sz*0.1, cy + sz*0.4);
    doc.line(cx - sz*0.1, cy + sz*0.4, cx + sz*0.6, cy - sz*0.35);
    doc.setLineWidth(0.2); // reset
  }

  /* ─── P & D SECTION ─── */
  if(incPD) {
    addPage(t('badge.pd'),t('pdf.short.pd'));
    const cfg = s.pdConfig;
    const W = ['W1','W2','W3','W4'];
    // 4 header rows (MINGGU, P/D, chem, sticker), 4 summary rows
    const fit = computeFit(8, 4, 4, 22);
    const { rowH, plotColW, colW, startX } = fit;
    _fontMul = (rowH < 4 ? 0.7 : rowH < 5 ? 0.82 : 1);
    let y = 34;

    // Row 1: PLOT header spanning 4 sub-rows + MINGGU titles
    cell(startX, y, plotColW, rowH*4, t('col.plot'), {...PALETTE.headerDark, style:'bold', size:8});
    W.forEach((w, wi) => {
      const x = startX + plotColW + wi*colW*2;
      cell(x, y, colW*2, rowH, periodText('pd', wi, pN, pM), {...PALETTE.headerDark, style:'bold', size:8});
    });
    y += rowH;

    // Row 2: P / D headers
    W.forEach((w, wi) => {
      const x = startX + plotColW + wi*colW*2;
      cell(x, y, colW, rowH, t('hdr.pSerangga'), {...PALETTE.headerP, style:'bold', size:7});
      cell(x + colW, y, colW, rowH, t('hdr.dKulat'), {...PALETTE.headerD, style:'bold', size:7});
    });
    y += rowH;

    // Row 3: chemical + dose
    W.forEach((w, wi) => {
      const c = cfg[w];
      const x = startX + plotColW + wi*colW*2;
      const pText = c.P === '—' ? '—' : `${c.P} ${c.P_dose}${c.P_unit}`;
      const dText = c.D === '—' ? '—' : `${c.D} ${c.D_dose}${c.D_unit}`;
      cell(x, y, colW, rowH, pText, {...PALETTE.chemP, size:7});
      cell(x + colW, y, colW, rowH, dText, {...PALETTE.chemD, size:7});
    });
    y += rowH;

    // Row 4: sticker per column
    W.forEach((w, wi) => {
      const c = cfg[w];
      const x = startX + plotColW + wi*colW*2;
      const pStk = (c.P_sticker && c.P_sticker !== '—') ? `${c.P_sticker} ${c.P_sticker_dose}${c.P_sticker_unit}` : '—';
      const dStk = (c.D_sticker && c.D_sticker !== '—') ? `${c.D_sticker} ${c.D_sticker_dose}${c.D_sticker_unit}` : '—';
      cell(x, y, colW, rowH, pStk, {...PALETTE.bondP, size:6.5});
      cell(x + colW, y, colW, rowH, dStk, {...PALETTE.bondD, size:6.5});
    });
    y += rowH;

    // Plot rows — empty cell if not ticked
    plots.forEach((plot, ri) => {
      const bg = ri % 2 === 0 ? PALETTE.altRow : PALETTE.plain;
      cell(startX, y, plotColW, rowH, plot, {...bg, style:'bold', size:8});
      W.forEach((w, wi) => {
        const pv = s.pd[w]?.[plot]?.P || false;
        const dv = s.pd[w]?.[plot]?.D || false;
        const x = startX + plotColW + wi*colW*2;
        cell(x, y, colW, rowH, '', bg);
        if (pv) drawCheck(x, y, colW, rowH);
        cell(x + colW, y, colW, rowH, '', bg);
        if (dv) drawCheck(x + colW, y, colW, rowH);
      });
      y += rowH;
    });

    // Jumlah Plot
    cell(startX, y, plotColW, rowH, t('sum.jumlahPlot'), {...PALETTE.summaryDark, style:'bold', size:8});
    W.forEach((w, wi) => {
      const x = startX + plotColW + wi*colW*2;
      cell(x, y, colW, rowH, String(plots.filter(p=>s.pd[w]?.[p]?.P).length), {...PALETTE.summaryP, style:'bold', size:8});
      cell(x+colW, y, colW, rowH, String(plots.filter(p=>s.pd[w]?.[p]?.D).length), {...PALETTE.summaryD, style:'bold', size:8});
    });
    y += rowH;

    // Jumlah Bibit
    cell(startX, y, plotColW, rowH, t('sum.jumlahBibit'), {...PALETTE.summaryDark, style:'bold', size:8});
    W.forEach((w, wi) => {
      const x = startX + plotColW + wi*colW*2;
      const pSeed = sumSeedlings(pN, plots, p => s.pd[w]?.[p]?.P);
      const dSeed = sumSeedlings(pN, plots, p => s.pd[w]?.[p]?.D);
      cell(x, y, colW, rowH, pSeed ? pSeed.toLocaleString() : '—', {...PALETTE.summaryP, style:'bold', size:8});
      cell(x+colW, y, colW, rowH, dSeed ? dSeed.toLocaleString() : '—', {...PALETTE.summaryD, style:'bold', size:8});
    });
    y += rowH;

    // Maksimal Racun Guna — 1 decimal
    cell(startX, y, plotColW, rowH, t('sum.maxRacun'), {...PALETTE.summaryDark, style:'bold', size:7.5});
    W.forEach((w, wi) => {
      const c = cfg[w];
      const x = startX + plotColW + wi*colW*2;
      const pCaps = plotCaps(pN, plots, p => s.pd[w]?.[p]?.P);
      const dCaps = plotCaps(pN, plots, p => s.pd[w]?.[p]?.D);
      cell(x, y, colW, rowH, calcMaxChem(pCaps, c.P, c.P_dose, c.P_unit), {...PALETTE.summaryP, style:'bold', size:8});
      cell(x+colW, y, colW, rowH, calcMaxChem(dCaps, c.D, c.D_dose, c.D_unit), {...PALETTE.summaryD, style:'bold', size:8});
    });
    y += rowH;

    // Maksimal Bond Guna — 1 decimal
    cell(startX, y, plotColW, rowH, t('sum.maxBond'), {...PALETTE.summaryDark, style:'bold', size:7.5});
    W.forEach((w, wi) => {
      const c = cfg[w];
      const x = startX + plotColW + wi*colW*2;
      const pCaps = plotCaps(pN, plots, p => s.pd[w]?.[p]?.P);
      const dCaps = plotCaps(pN, plots, p => s.pd[w]?.[p]?.D);
      const pBond = (!pCaps.length || c.P === '—' || c.P_sticker === '—') ? '—' : calcMaxChem(pCaps, c.P_sticker, c.P_sticker_dose, c.P_sticker_unit);
      const dBond = (!dCaps.length || c.D === '—' || c.D_sticker === '—') ? '—' : calcMaxChem(dCaps, c.D_sticker, c.D_sticker_dose, c.D_sticker_unit);
      cell(x, y, colW, rowH, pBond, {...PALETTE.summaryP, style:'bold', size:8});
      cell(x+colW, y, colW, rowH, dBond, {...PALETTE.summaryD, style:'bold', size:8});
    });
  }

  /* ─── MANURING SECTION ─── */
  if(incManuring) {
    addPage(t('badge.manuring'),t('pdf.short.manuring'));
    const cfg = s.manuringConfig;
    const totalCols = cfg.reduce((sum, r) => sum + r.length, 0);
    // 3 header rows (Round, fert name, dose), 4 summary rows
    const fit = computeFit(totalCols, 3, 4, 50);
    const { rowH, plotColW, colW, startX } = fit;
    _fontMul = (rowH < 4 ? 0.7 : rowH < 5 ? 0.82 : 1);
    let y = 34;

    // Row 1: PLOT (rowspan=4) + Round headers
    cell(startX, y, plotColW, rowH*4, t('col.plot'), {...PALETTE.headerDark, style:'bold', size:8});
    let xCursor = startX + plotColW;
    cfg.forEach((round, ri) => {
      const w = colW * round.length;
      cell(xCursor, y, w, rowH, periodText('manuring', ri, pN, pM), {...PALETTE.headerDark, style:'bold', size:8});
      xCursor += w;
    });
    y += rowH;

    // Row 2: fertilizer name per column
    xCursor = startX + plotColW;
    cfg.forEach(round => {
      round.forEach(c => {
        cell(xCursor, y, colW, rowH, c.name, {...PALETTE.fert, style:'bold', size:7});
        xCursor += colW;
      });
    });
    y += rowH;

    // Row 3: dose per column
    xCursor = startX + plotColW;
    cfg.forEach(round => {
      round.forEach(c => {
        cell(xCursor, y, colW, rowH, `${c.dose}${c.unit}`, {...PALETTE.fert, size:7});
        xCursor += colW;
      });
    });
    y += rowH;

    // Plot rows
    plots.forEach((plot, ri_row) => {
      const bg = ri_row % 2 === 0 ? PALETTE.altRow : PALETTE.plain;
      cell(startX, y, plotColW, rowH, plot, {...bg, style:'bold', size:8});
      xCursor = startX + plotColW;
      cfg.forEach((round, ri) => {
        round.forEach((_, ci) => {
          const v = s.manuring[plot]?.[ri]?.[ci] || false;
          cell(xCursor, y, colW, rowH, '', bg);
          if (v) drawCheck(xCursor, y, colW, rowH);
          xCursor += colW;
        });
      });
      y += rowH;
    });

    // Summary rows
    cell(startX, y, plotColW, rowH, t('sum.jumlahPlot'), {...PALETTE.summaryDark, style:'bold', size:8});
    xCursor = startX + plotColW;
    cfg.forEach((round, ri) => {
      round.forEach((_, ci) => {
        cell(xCursor, y, colW, rowH, String(plots.filter(p=>s.manuring[p]?.[ri]?.[ci]).length), {...PALETTE.summary, style:'bold', size:8});
        xCursor += colW;
      });
    });
    y += rowH;

    cell(startX, y, plotColW, rowH, t('sum.jumlahBibit'), {...PALETTE.summaryDark, style:'bold', size:8});
    xCursor = startX + plotColW;
    cfg.forEach((round, ri) => {
      round.forEach((_, ci) => {
        const seed = sumSeedlings(pN, plots, p => s.manuring[p]?.[ri]?.[ci]);
        cell(xCursor, y, colW, rowH, seed ? seed.toLocaleString() : '—', {...PALETTE.summary, size:8});
        xCursor += colW;
      });
    });
    y += rowH;

    cell(startX, y, plotColW, rowH, t('sum.maxBaja'), {...PALETTE.summaryDark, style:'bold', size:7.5});
    xCursor = startX + plotColW;
    cfg.forEach((round, ri) => {
      round.forEach((c, ci) => {
        const caps = plotCaps(pN, plots, p => s.manuring[p]?.[ri]?.[ci]);
        const u = calcFertUsage(caps, c.name, c.dose, 1);
        cell(xCursor, y, colW, rowH, u.kg, {...PALETTE.summary, style:'bold', size:8});
        xCursor += colW;
      });
    });
    y += rowH;

    cell(startX, y, plotColW, rowH, t('sum.bags'), {...PALETTE.summaryDark, style:'bold', size:7.5});
    xCursor = startX + plotColW;
    cfg.forEach((round, ri) => {
      round.forEach((c, ci) => {
        const caps = plotCaps(pN, plots, p => s.manuring[p]?.[ri]?.[ci]);
        const u = calcFertUsage(caps, c.name, c.dose, 1);
        cell(xCursor, y, colW, rowH, u.bags, {...PALETTE.summary, size:7});
        xCursor += colW;
      });
    });
  }

  /* ─── WEEDING SECTION ─── */
  if(incWeeding) {
    addPage(t('badge.weeding'),t('pdf.short.weeding'));
    const rounds = ['R1','R2'];
    // 2 header rows (ROUND, label), 1 summary row
    const fit = computeFit(rounds.length, 2, 1, 80);
    const { rowH, plotColW, colW, startX } = fit;
    _fontMul = (rowH < 4 ? 0.7 : rowH < 5 ? 0.82 : 1);
    let y = 34;

    cell(startX, y, plotColW, rowH*2, t('col.plot'), {...PALETTE.headerDark, style:'bold', size:8});
    rounds.forEach((r, i) => {
      const x = startX + plotColW + i*colW;
      cell(x, y, colW, rowH, periodText('weeding', i, pN, pM), {...PALETTE.headerDark, style:'bold', size:8});
    });
    y += rowH;
    rounds.forEach((r, i) => {
      const x = startX + plotColW + i*colW;
      cell(x, y, colW, rowH, t('pdf.merumput'), {...PALETTE.chemP, style:'bold', size:7});
    });
    y += rowH;

    plots.forEach((plot, ri) => {
      const bg = ri % 2 === 0 ? PALETTE.altRow : PALETTE.plain;
      cell(startX, y, plotColW, rowH, plot, {...bg, style:'bold', size:8});
      rounds.forEach((r, i) => {
        const x = startX + plotColW + i*colW;
        const v = s.weeding[plot]?.[r] || false;
        cell(x, y, colW, rowH, '', bg);
        if (v) drawCheck(x, y, colW, rowH);
      });
      y += rowH;
    });

    cell(startX, y, plotColW, rowH, t('sum.jumlahPlot'), {...PALETTE.summaryDark, style:'bold', size:8});
    rounds.forEach((r, i) => {
      const x = startX + plotColW + i*colW;
      cell(x, y, colW, rowH, String(plots.filter(p=>s.weeding[p]?.[r]).length), {...PALETTE.summary, style:'bold', size:8});
    });
  }

  /* ─── INTERROW SECTION ─── */
  if(incInterrow) {
    addPage(t('badge.interrow'),t('pdf.short.interrow'));
    const icfg = s.interrowConfig;
    const totalCols = icfg.reduce((sum, r) => sum + r.length, 0);
    // 3 header rows (Round, chem+dose, activator), 4 summary rows
    const fit = computeFit(totalCols, 3, 4, 50);
    const { rowH, plotColW, colW, startX } = fit;
    _fontMul = (rowH < 4 ? 0.7 : rowH < 5 ? 0.82 : 1);
    let y = 34;

    // Row 1: PLOT (rowspan=3) + Round headers spanning their columns
    cell(startX, y, plotColW, rowH*3, t('col.plot'), {...PALETTE.headerDark, style:'bold', size:8});
    let xCursor = startX + plotColW;
    icfg.forEach((round, ri) => {
      const w = colW * round.length;
      cell(xCursor, y, w, rowH, periodText('interrow', ri, pN, pM), {...PALETTE.headerDark, style:'bold', size:8});
      xCursor += w;
    });
    y += rowH;

    // Row 2: chemical + dose per column
    xCursor = startX + plotColW;
    icfg.forEach(round => {
      round.forEach(c => {
        cell(xCursor, y, colW, rowH, `${c.chem} ${c.chem_dose}${c.chem_unit}`, {...PALETTE.chemP, style:'bold', size:7});
        xCursor += colW;
      });
    });
    y += rowH;

    // Row 3: activator per column
    xCursor = startX + plotColW;
    icfg.forEach(round => {
      round.forEach(c => {
        cell(xCursor, y, colW, rowH, `${interrowAct(c)} ${c.activator_dose}${c.activator_unit}`, {...PALETTE.bondP, style:'bold', size:7});
        xCursor += colW;
      });
    });
    y += rowH;

    // Plot rows
    plots.forEach((plot, ri_row) => {
      const bg = ri_row % 2 === 0 ? PALETTE.altRow : PALETTE.plain;
      cell(startX, y, plotColW, rowH, plot, {...bg, style:'bold', size:8});
      xCursor = startX + plotColW;
      icfg.forEach((round, ri) => {
        round.forEach((_, ci) => {
          const v = s.interrow[plot]?.[ri]?.[ci] || false;
          cell(xCursor, y, colW, rowH, '', bg);
          if (v) drawCheck(xCursor, y, colW, rowH);
          xCursor += colW;
        });
      });
      y += rowH;
    });

    // Summary rows
    cell(startX, y, plotColW, rowH, t('sum.jumlahPlot'), {...PALETTE.summaryDark, style:'bold', size:8});
    xCursor = startX + plotColW;
    icfg.forEach((round, ri) => {
      round.forEach((_, ci) => {
        cell(xCursor, y, colW, rowH, String(plots.filter(p=>s.interrow[p]?.[ri]?.[ci]).length), {...PALETTE.summary, style:'bold', size:8});
        xCursor += colW;
      });
    });
    y += rowH;

    cell(startX, y, plotColW, rowH, t('sum.jumlahBibit'), {...PALETTE.summaryDark, style:'bold', size:8});
    xCursor = startX + plotColW;
    icfg.forEach((round, ri) => {
      round.forEach((_, ci) => {
        const seed = sumSeedlings(pN, plots, p => s.interrow[p]?.[ri]?.[ci]);
        cell(xCursor, y, colW, rowH, seed ? seed.toLocaleString() : '—', {...PALETTE.summary, size:8});
        xCursor += colW;
      });
    });
    y += rowH;

    cell(startX, y, plotColW, rowH, t('sum.maxRacun'), {...PALETTE.summaryDark, style:'bold', size:7.5});
    xCursor = startX + plotColW;
    icfg.forEach((round, ri) => {
      round.forEach((c, ci) => {
        const caps = plotCaps(pN, plots, p => s.interrow[p]?.[ri]?.[ci]);
        cell(xCursor, y, colW, rowH, calcMaxChem(caps, c.chem, c.chem_dose, c.chem_unit), {...PALETTE.summary, style:'bold', size:8});
        xCursor += colW;
      });
    });
    y += rowH;

    cell(startX, y, plotColW, rowH, t('sum.maxActivator'), {...PALETTE.summaryDark, style:'bold', size:7.5});
    xCursor = startX + plotColW;
    icfg.forEach((round, ri) => {
      round.forEach((c, ci) => {
        const caps = plotCaps(pN, plots, p => s.interrow[p]?.[ri]?.[ci]);
        const usage = (!caps.length || !c.activator_dose) ? '—' : calcMaxChem(caps, interrowAct(c), c.activator_dose, c.activator_unit);
        cell(xCursor, y, colW, rowH, usage, {...PALETTE.summary, style:'bold', size:8});
        xCursor += colW;
      });
    });
  }

  doc.save(`MJM_Maintenance_${pN}_${pM.replace(' ','_')}.pdf`);
  closePdfModal();
}

/* ════════════════════════════
   ANALYTICS
════════════════════════════ */
let staffInst = null;
let plotInst  = null;

/* ════════════════════════════════════════════════════════════════════════
   MONTHLY PERFORMANCE — two selectable views, Table and Chart.

   The TABLE answers the office's question in their own words: "Link the
   data from work schedule and work record so that we can know B1 schedule
   how many round and the how many the capacity verses the actual round
   and capacity from work record. Come out with how many variance." So a
   row per plot, and under each of the four jobs:

   - PROGRAM is the WORK SCHEDULE's: the rows autoSyncRecords generated
     for this month carry the slot they came from (_src), so the rounds
     the schedule planned for a plot are exactly its _src rows, and the
     program quantity is the plot's capacity times those rounds.
   - CAPACITY comes STRAIGHT OFF SETTINGS (capacityOf — the Plot Capacity
     grid), the office's own figure, never the ledger: "Get the full
     capacity amount from settings and no need alive quantity as you will
     link the capacity directly." The Alive column went with that.
   - ACTUAL is the WORK RECORD's: a round counts when the row carries
     work of its own — a keyed quantity (nought included), a figure
     frozen by Checked, or the Checked tick — and the actual quantity is
     the sum of recQty over those rows, the same figure the Worker Record
     pays (keyed, else frozen, else the link). A generated row nobody
     filled is a program round and not an actual one. The gaia flag is
     NOT the test: October holds 539 records and no gaia tick at all.
   - VARIANCE is actual less program, red short and green over.
   - REMARKS is the office's own box, saved per plot per month per
     nursery in nops_maint_perf_remarks
     (shared/RUN_ME_monthly_performance_remarks.sql) — they asked to
     write their own, so the records' remarks stay on the records. Until
     the SQL is run the boxes are read-only and the hint names the file;
     a sheet that silently dropped what somebody typed would be worse
     than one that refuses to take it.

   The CHART view is the panel this always was, untouched behind the
   toggle. The choice is remembered per machine, and the printer icon
   prints the table through the same builder that draws it — one
   builder, two outputs, so the paper cannot drift from the screen. */
const PERF_JOBS = [
  { type: 'manuring', head: 'Manuring' },
  { type: 'pd',       head: 'Pest & Disease Spraying' },
  { type: 'weeding',  head: 'Weeding' },
  { type: 'interrow', head: 'Interrow Spraying' }
];
let _perfView = 'table';
try { const v = localStorage.getItem('mjm_maint_perfview'); if (v === 'chart' || v === 'table') _perfView = v; } catch (_) {}

function switchPerfView(view) {
  _perfView = view === 'chart' ? 'chart' : 'table';
  try { localStorage.setItem('mjm_maint_perfview', _perfView); } catch (_) {}
  renderPerformance();
}
window.switchPerfView = switchPerfView;

function renderPerformance() {
  const tBtn = document.getElementById('perf-view-table');
  const cBtn = document.getElementById('perf-view-chart');
  if (tBtn) tBtn.classList.toggle('active', _perfView === 'table');
  if (cBtn) cBtn.classList.toggle('active', _perfView === 'chart');
  const tw = document.getElementById('perf-table-wrap');
  const cw = document.getElementById('perf-charts');
  if (tw) tw.style.display = _perfView === 'table' ? '' : 'none';
  if (cw) cw.style.display = _perfView === 'chart' ? '' : 'none';
  if (_perfView === 'chart') renderCharts(); else renderPerfTable();
}

function _perfRowDone(r) {
  if (!r) return false;
  if (r.qty === 0 || (r.qty != null && r.qty !== '')) return true;
  if (r.qtyFrozen != null) return true;
  return !!r.checked;
}
const _perfEsc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* The office's own remarks, one per plot per month per nursery. Loaded
   once per (nursery, month); a failed read is asked again on the next
   draw, a MISSING TABLE is remembered and said, and a redraw never lands
   while somebody is typing into one of the boxes. */
const PERF_REMARKS_TABLE = 'nops_maint_perf_remarks';
let _perfRemarks = {};        // `${n}||${m}` -> { plot: remark }
let _perfRemarksState = {};   // key -> 'ok' | 'missing' | 'failed'
let _perfRemarksAsked = {};
let _perfRemarkTimers = {};

function _loadPerfRemarks(n, m) {
  const key = n + '||' + m;
  if (_perfRemarksAsked[key] || !_supabase) return;
  _perfRemarksAsked[key] = true;
  _supabase.from(PERF_REMARKS_TABLE).select('plot, remark').eq('nursery', n).eq('month', m)
    .then(({ data, error }) => {
      if (error) {
        const gone = /does not exist|could not find|schema cache/i.test(error.message || '');
        _perfRemarksState[key] = gone ? 'missing' : 'failed';
        if (!gone) _perfRemarksAsked[key] = false; // a flaky read is asked again, a missing table is not
      } else {
        _perfRemarksState[key] = 'ok';
        const map = {};
        (data || []).forEach(r => { if (r && r.plot) map[r.plot] = r.remark || ''; });
        _perfRemarks[key] = map;
      }
      const active = document.activeElement;
      if (active && active.classList && active.classList.contains('pf-remark-box')) return;
      const chartView = document.getElementById('recview-chart');
      if (chartView && chartView.classList.contains('active') && _perfView === 'table') renderPerfTable();
    }, () => { _perfRemarksAsked[key] = false; });
}

function perfRemarkInput(el) {
  const n = getNursery(), m = getMonth();
  const plot = el.dataset.plot || '';
  const key = n + '||' + m;
  (_perfRemarks[key] = _perfRemarks[key] || {})[plot] = el.value;
  const tKey = key + '||' + plot;
  clearTimeout(_perfRemarkTimers[tKey]);
  _perfRemarkTimers[tKey] = setTimeout(() => {
    if (!_supabase || _perfRemarksState[key] === 'missing') return;
    _supabase.from(PERF_REMARKS_TABLE)
      .upsert({
        nursery: n, month: m, plot, remark: el.value,
        updated_at: new Date().toISOString(),
        updated_by: ((typeof MJMAccess !== 'undefined' && MJMAccess.user && MJMAccess.user()) || {}).email || ''
      }, { onConflict: 'nursery,month,plot' })
      .then(({ error }) => { if (error) console.warn('[maint] performance remark save failed:', error.message); });
  }, 600);
}
window.perfRemarkInput = perfRemarkInput;

/* The figures, worked out once — the screen and the printed sheet both
   draw from this, so the paper cannot disagree with the page. */
function _perfData() {
  const n = getNursery(), m = getMonth();
  const monthRecs = records.filter(r => r && _recInMonth(r, m));
  const key = n + '||' + m;
  const remarks = _perfRemarks[key] || {};
  const monthFull = (() => {
    const v = monthLabelToInput(m);
    const d = v ? new Date(v + '-01T00:00:00') : null;
    return d && !isNaN(d) ? d.toLocaleString('en-MY', { month: 'long', year: 'numeric' }) : m;
  })();
  const tots = { cap: 0 };
  PERF_JOBS.forEach(j => { tots[j.type] = { progR: 0, progQ: 0, actR: 0, actQ: 0 }; });
  const rows = [];
  (NURSERY_PLOTS[n] || []).forEach(plot => {
    const cap = capacityOf(n, plot) || 0;
    const plotRecs = monthRecs.filter(r => r.plot === plot);
    // A plot with no capacity, no schedule, no record and no remark is a
    // row of noughts nobody asked about — the tidy the office asked for.
    if (!cap && !plotRecs.length && !(remarks[plot] || '').trim()) return;
    const jobs = PERF_JOBS.map(j => {
      const jenis = PAYROLL_TYPES[j.type].jenis;
      const jr = plotRecs.filter(r => r.jenis === jenis);
      const progR = jr.filter(r => r._src).length;      // the work schedule's rounds
      const progQ = cap * progR;
      const done  = jr.filter(_perfRowDone);            // the work record's rounds
      const actR  = done.length;
      const actQ  = done.reduce((s, r) => s + ((recQty(r) || {}).value || 0), 0);
      const t = tots[j.type];
      t.progR += progR; t.progQ += progQ; t.actR += actR; t.actQ += actQ;
      return { progR, progQ, actR, actQ, vari: actQ - progQ };
    });
    tots.cap += cap;
    rows.push({ plot, cap, jobs, remark: remarks[plot] || '' });
  });
  return { n, m, key, monthFull, rows, tots };
}

const _perfVarCell = (v) =>
  `<td class="num ${v < 0 ? 'pf-neg' : v > 0 ? 'pf-pos' : 'pf-zero'}">${numMY(v)}</td>`;

function _perfHeadHtml(d) {
  return `
    <div class="perf-head">
      <div class="ph-1">Summary of Work Done — ${_perfEsc(NURSERY_LABELS[d.n] || d.n)}</div>
      <div class="ph-2">Scheduled Maintenance Programme · ${_perfEsc(d.monthFull)}</div>
    </div>`;
}

function _perfTableHtml(d, forPrint) {
  const remarksOk = _perfRemarksState[d.key] === 'ok';
  const bodyRows = d.rows.map(r => {
    const cells = r.jobs.map(j =>
      `<td class="num">${numMY(j.progR)}</td><td class="num">${numMY(j.progQ)}</td>`
      + `<td class="num">${numMY(j.actR)}</td><td class="num pf-act">${numMY(j.actQ)}</td>`
      + _perfVarCell(j.vari)).join('');
    const remark = forPrint
      ? `<td class="pf-remark">${_perfEsc(r.remark)}</td>`
      : `<td class="pf-remark"><textarea class="pf-remark-box" data-plot="${_perfEsc(r.plot)}" rows="1"
           oninput="perfRemarkInput(this)" ${remarksOk ? '' : 'disabled'}
           placeholder="${remarksOk ? 'Write a remark…' : ''}">${_perfEsc(r.remark)}</textarea></td>`;
    return `<tr><td class="pf-plot">${_perfEsc(r.plot)}</td><td class="num">${numMY(r.cap)}</td>${cells}${remark}</tr>`;
  }).join('');
  const footCells = PERF_JOBS.map(j => {
    const t = d.tots[j.type];
    return `<td class="num">${numMY(t.progR)}</td><td class="num">${numMY(t.progQ)}</td>`
      + `<td class="num">${numMY(t.actR)}</td><td class="num pf-act">${numMY(t.actQ)}</td>`
      + _perfVarCell(t.actQ - t.progQ);
  }).join('');
  return `
    <table class="perf-table">
      <thead>
        <tr>
          <th rowspan="3" class="pf-left">Plot</th><th rowspan="3">Capacity</th>
          ${PERF_JOBS.map(j => `<th colspan="5" class="pf-job">${j.head}</th>`).join('')}
          <th rowspan="3" class="pf-left">Remarks</th>
        </tr>
        <tr>${PERF_JOBS.map(() =>
          '<th colspan="2" class="pf-grp">Program · Work Schedule</th>'
          + '<th colspan="2" class="pf-grp">Actual · Work Record</th>'
          + '<th rowspan="2" class="pf-sub">Variance</th>').join('')}</tr>
        <tr>${PERF_JOBS.map(() =>
          '<th class="pf-sub">Rounds</th><th class="pf-sub">Qty</th><th class="pf-sub">Rounds</th><th class="pf-sub">Qty</th>').join('')}</tr>
      </thead>
      <tbody>${bodyRows || '<tr><td colspan="23" class="pf-empty">Nothing scheduled or recorded for this month</td></tr>'}</tbody>
      <tfoot><tr><td class="pf-plot pf-left">Total</td><td class="num">${numMY(d.tots.cap)}</td>${footCells}<td></td></tr></tfoot>
    </table>`;
}

function renderPerfTable() {
  const box = document.getElementById('perf-table-wrap');
  if (!box) return;
  const d = _perfData();
  _loadPerfRemarks(d.n, d.m);
  const state = _perfRemarksState[d.key];
  const hint = state === 'missing'
    ? `<div class="perf-hint">Remarks are not saved yet — run shared/RUN_ME_monthly_performance_remarks.sql in the Supabase SQL Editor. Until then the boxes are read-only.</div>`
    : state === 'failed'
      ? `<div class="perf-hint">The saved remarks could not be read just now — what you type still saves, and they come back on the next load.</div>`
      : '';
  box.innerHTML = `${_perfHeadHtml(d)}${hint}<div class="perf-scroll">${_perfTableHtml(d, false)}</div>`;
}

/* The printer icon. Same data, same builder, a sheet of its own — the
   iframe route the other prints here use, because a popup blocker eating
   a print is a button that does nothing. Remarks print as text. */
function printPerfTable() {
  const d = _perfData();
  const css = `
    @page { size: A4 landscape; margin: 9mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #1a2e22; margin: 0; }
    .perf-head .ph-1 { font-size: 14px; font-weight: 800; }
    .perf-head .ph-2 { font-size: 12px; font-weight: 600; margin: 2px 0 8px; }
    table.perf-table { border-collapse: collapse; width: 100%; font-size: 9px; }
    .perf-table th, .perf-table td { border: 0.5pt solid #9aa89f; padding: 2.5px 4px; }
    .perf-table thead th { background: #eef3ef; font-weight: 700; text-align: center; }
    .perf-table td.num { text-align: right; white-space: nowrap; }
    .perf-table td.pf-plot { font-weight: 800; text-align: center; }
    .perf-table td.pf-neg { color: #b91c1c; font-weight: 700; }
    .perf-table td.pf-pos { color: #0d7a47; font-weight: 700; }
    .perf-table td.pf-zero { color: #8a978f; }
    .perf-table tfoot td { font-weight: 800; background: #eef3ef; }
    .perf-table td.pf-remark { min-width: 110px; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }`;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
    <title>Monthly Maintenance Performance — ${_perfEsc(d.n)} ${_perfEsc(d.monthFull)}</title>
    <style>${css}</style></head><body>${_perfHeadHtml(d)}${_perfTableHtml(d, true)}</body></html>`;
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(f);
  f.onload = () => {
    try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { console.warn('[maint] print failed:', e); }
    setTimeout(() => f.remove(), 60000);
  };
  f.srcdoc = html;
}
window.printPerfTable = printPerfTable;

function renderCharts() {
  const chartN = getNursery();
  const nurseryPlots = NURSERY_PLOTS[chartN];

  // Update label
  const lbl = document.getElementById('chart-nursery-label');
  if (lbl) lbl.textContent = NURSERY_LABELS[chartN];

  const recs = records.filter(r => nurseryPlots.includes(r.plot));

  const total    = recs.length;
  const gDone    = recs.filter(r => r.gaia).length;
  const gPend    = total - gDone;
  const bothDone = recs.filter(r => r.gaia).length; // same as gDone now
  const pct      = total ? Math.round(gDone/total*100) : 0;

  // ── Metric cards — single horizontal row ──
  const _chartMx = document.getElementById('chart-metrics');
  if (_chartMx) _chartMx.innerHTML = `
    <div class="metric-card mc-blue" ><div class="mc-label">Total Tasks</div><div class="mc-value b">${total}</div></div>
    <div class="metric-card mc-green"><div class="mc-label">Gaia Done</div><div class="mc-value g">${gDone}</div></div>
    <div class="metric-card mc-amber"><div class="mc-label">Gaia Pending</div><div class="mc-value a">${gPend}</div></div>
    <div class="metric-card mc-amber"><div class="mc-label">Done %</div><div class="mc-value a">${pct}%</div></div>
  `;

  // ── Chart 1: Monthly task completion ──
  const monthlyDone    = Array(12).fill(0);
  const monthlyPending = Array(12).fill(0);
  const curMi = MONTHS_SHORT.indexOf(getMonth().split(' ')[0]);
  recs.forEach(r => {
    // Split on '-' only ever worked for two of the three stored formats;
    // the shared parser handles every one of them.
    const ms = _mvParseDate(r.tarikh);
    if (ms != null) {
      const mi = new Date(ms).getUTCMonth();
      if (r.gaia) monthlyDone[mi]++;
      else monthlyPending[mi]++;
    } else {
      if (curMi >= 0) monthlyPending[curMi]++;
    }
  });

  if (barInst) barInst.destroy();
  barInst = new Chart(document.getElementById('mainChart'), {
    type: 'bar',
    data: { labels: MONTHS_SHORT, datasets: [
      { label:'Done',    data:monthlyDone,    backgroundColor:'rgba(13,122,71,0.82)', borderRadius:4, stack:'s' },
      { label:'Pending', data:monthlyPending, backgroundColor:'rgba(217,119,6,0.65)', borderRadius:4, stack:'s' },
    ]},
    options: { responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{ display:false } },
      scales:{
        x:{ stacked:true, ticks:{font:{size:13},color:'#4d7060'}, grid:{color:'rgba(0,80,40,0.06)'} },
        y:{ stacked:true, ticks:{font:{size:13},color:'#4d7060',stepSize:1}, grid:{color:'rgba(0,80,40,0.06)'} }
      }
    }
  });

  // ── Chart 2: By Jenis Kerja — horizontal bar, full names, value labels ──
  const jL = ['Penyemburan racun kulat dan serangga','Meracun rumput secara selingan','Merumput','Membaja'];
  const jFullNames = ['P&D Racun\n(Penyemburan)', 'Interrow Spray\n(Racun Rumput)', 'Weeding\n(Merumput)', 'Manuring\n(Membaja)'];
  const jCounts = jL.map(j => recs.filter(r => r.jenis===j).length);
  const jColors = ['rgba(192,57,43,0.85)','rgba(245,158,11,0.85)','rgba(13,122,71,0.85)','rgba(29,78,216,0.85)'];

  const valueLabelPlugin = {
    id: 'valueLabels',
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      ctx.save();
      chart.getDatasetMeta(0).data.forEach((bar, i) => {
        const val = jCounts[i];
        if (!val) return;
        ctx.fillStyle = '#1e3a2a';
        ctx.font = 'bold 15px Outfit, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(val, bar.x + 8, bar.y);
      });
      ctx.restore();
    }
  };

  if (jenisInst) jenisInst.destroy();
  jenisInst = new Chart(document.getElementById('jenisChart'), {
    type: 'bar',
    plugins: [valueLabelPlugin],
    data: {
      labels: ['P&D Racun', 'Interrow Spray', 'Weeding', 'Manuring'],
      datasets: [{
        label: 'Records',
        borderRadius: 6,
        data: jCounts,
        backgroundColor: jColors,
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          ticks: { font:{ size:13 }, color:'#4d7060' },
          grid: { color:'rgba(0,80,40,0.06)' },
          suggestedMax: Math.max(...jCounts, 1) * 1.25
        },
        y: {
          ticks: { font:{ size:14, weight:'600' }, color:'#1e3a2a', crossAlign:'far' },
          grid: { display: false }
        }
      },
      layout: { padding: { right: 40 } }
    }
  });

  // ── Chart 3: Gaia completion doughnut ──
  if (staffInst) staffInst.destroy();
  staffInst = new Chart(document.getElementById('staffChart'), {
    type:'doughnut',
    data:{ labels:['Gaia Done','Gaia Pending'],
      datasets:[{
        data:[gDone, gPend],
        backgroundColor:['rgba(13,122,71,0.85)','rgba(220,245,234,0.9)'],
        borderWidth:3, borderColor:'#fff',
      }]
    },
    options:{ responsive:true, maintainAspectRatio:false, cutout:'60%',
      plugins:{ legend:{ position:'bottom', labels:{font:{size:14},color:'#4d7060',boxWidth:14,padding:20} } }
    }
  });

  // ── Chart 4: Completion by Plot (Gaia only) ──
  const activePlots = nurseryPlots.filter(p => recs.some(r => r.plot===p));
  const plotGaia    = activePlots.map(p => recs.filter(r => r.plot===p && r.gaia).length);
  const plotPending = activePlots.map(p => recs.filter(r => r.plot===p && !r.gaia).length);

  if (plotInst) plotInst.destroy();
  plotInst = new Chart(document.getElementById('plotChart'), {
    type:'bar',
    data:{ labels:activePlots, datasets:[
      { label:'Gaia ✓',  data:plotGaia,    backgroundColor:'rgba(13,122,71,0.82)', borderRadius:3, stack:'s' },
      { label:'Pending', data:plotPending, backgroundColor:'rgba(229,231,235,0.9)', borderRadius:3, stack:'s' },
    ]},
    options:{ responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{ position:'top', labels:{font:{size:13},color:'#4d7060',boxWidth:14,padding:18} } },
      scales:{
        x:{ stacked:true, ticks:{font:{size:12},color:'#4d7060',maxRotation:0,minRotation:0}, grid:{display:false} },
        y:{ stacked:true, ticks:{font:{size:13},color:'#4d7060',stepSize:1}, grid:{color:'rgba(0,80,40,0.06)'} }
      }
    }
  });
}

/* ════════════════════════════
   INIT
════════════════════════════ */
document.getElementById('rec-modal').addEventListener('click', e=>{ if(e.target===e.currentTarget) closeRecModal(); });
document.getElementById('pdf-modal').addEventListener('click', e=>{ if(e.target===e.currentTarget) closePdfModal(); });

// Boot straight into the app (previously done on successful login)
// Restore the last-used month & nursery before the first render.
try {
  const savedMonth   = localStorage.getItem('mjm_maint_month');
  const savedNursery = localStorage.getItem('mjm_maint_nursery');
  const mSel = document.getElementById('global-month');
  const nSel = document.getElementById('global-nursery');
  const now = new Date();
  mSel.value = monthLabelToInput(savedMonth)
            || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (savedNursery && Array.from(nSel.options).some(o => o.value === savedNursery)) nSel.value = savedNursery;
} catch (_) {}
_syncMonthButtons();
syncNurseryCircles();
applyLang();        // applies saved language + renders all views
applySchedFolds();  // whichever schedule blocks this person keeps folded
autoSyncRecords();

/* ── Initial load from Supabase ─────────────────────────────────
   Pulls every saved schedule payload, the work-records list and the
   plot-qty overrides, then re-renders. Writes are held back until this
   completes (_dbReady) so the seed data can never clobber saved rows. */
async function initDb() {
  if (!_supabase) { _dbReady = true; return; }
  try {
    if (typeof MJMAccess !== 'undefined') {
      try {
        await MJMAccess.load(_supabase);
        isNopsAdmin = MJMAccess.isAdminOf('nursery_ops');
      } catch (e) { console.warn('[maint] access load failed:', e); }
      applyNopsAdminUI();
    }
    /* The profile names behind every stored "by <email>" on this page.
       NOT awaited: it is a display nicety and a screen must not wait on
       it, and every reader (`_maintWho`) falls back to what it was given
       until the answer lands. The ticks are redrawn on the next render
       either way. */
    if (typeof MJMPeople !== 'undefined') {
      MJMPeople.load(_supabase).then(() => { try { renderPayroll(); } catch (_) {} },
                                     () => {});
    }
    const [stRes, recRes, qtyRes, cpRes, prRes, wkRes, regRes, payRes, lockRes] = await Promise.all([
      _supabase.from('nops_maint_state').select('nursery, month, payload'),
      _supabase.from('nops_maint_records').select('records').eq('id', 1).maybeSingle(),
      // trays arrives with migration_nops_maint_settings.sql; without it the
      // select 400s, so ask for it and fall back to the columns that predate it.
      _supabase.from('nops_maint_plot_qty').select('nursery, plot, qty, trays')
        .then(r => r.error ? _supabase.from('nops_maint_plot_qty').select('nursery, plot, qty') : r,
              () => _supabase.from('nops_maint_plot_qty').select('nursery, plot, qty')),
      _supabase.from('nops_maint_custom_plots').select('nursery, plot').then(r => r, () => ({ data: [] })),
      _supabase.from('nops_maint_piece_rates').select('nursery, work_type, rate').then(r => r, () => ({ data: [] })),
      _supabase.from('nops_maint_workers').select('nursery, name').then(r => r, () => ({ data: [] })),
      // The register the worker names really come from — see loadLinkedWorkers.
      _supabase.from('mjmnpayroll_workers').select('*').then(r => r, e => ({ error: e })),
      _supabase.from('nops_maint_payroll').select('nursery, month, work_type, data').then(r => r, () => ({ data: [] })),
      _supabase.from('nops_maint_rate_lock').select('nursery, locked').then(r => r, () => ({ data: [] })),
      // What the Field Conductors have already recorded — read alongside the
      // rest so the first paint of Work Record already carries their dates.
      loadFieldRecords(),
      // And what they sent back, for the second part of that list — read
      // beside it rather than on demand, so the refusals are on screen the
      // first time the page paints instead of a beat later.
      loadRejectedFieldRecords(),
      loadPendingFieldRecords(),
      // And what the auditor made of them, for the Audit column.
      loadMaintAudits(),
      // The Setting tab's own four lists, and the plot names they hang off.
      loadSharedPlots(),
      loadSettingLists(),
      /* The Verify & lock strip on Worker Activity. Read in the boot's own
         wave so the first paint of a verified sheet already shows it shut —
         a sheet that draws open for a beat and then greys is a sheet
         somebody has already pressed. It FAILS OPEN by itself: the module
         swallows its own read errors and answers "nothing verified". */
      (typeof MJMPayrollLock !== 'undefined'
        ? MJMPayrollLock.load(_supabase) : Promise.resolve())
    ]);
    (stRes.data || []).forEach(r => {
      dbStateCache[`${r.nursery}_${r.month}`] = r.payload;
    });
    // The page renders once before this load returns, so the open month already
    // holds a blank state built when the cache was empty. Drop every month that
    // has not actually been edited yet, so each is rebuilt from what the
    // database now holds — its own saved schedule, or the one carried forward
    // from the last month that was set. Anything edited in the meantime stays.
    Object.keys(appState).forEach(n => {
      Object.keys(appState[n] || {}).forEach(m => {
        if (!appState[n][m] || !appState[n][m]._touched) delete appState[n][m];
      });
    });
    if (recRes.data && Array.isArray(recRes.data.records) && recRes.data.records.length) {
      records = recRes.data.records;
    }
    (qtyRes.data || []).forEach(r => {
      if (!plotQtyOverrides[r.nursery]) plotQtyOverrides[r.nursery] = {};
      plotQtyOverrides[r.nursery][r.plot] = r.qty;
    });
    ((cpRes && cpRes.data) || []).forEach(r => {
      if (!customPlots[r.nursery]) customPlots[r.nursery] = [];
      if (!customPlots[r.nursery].includes(r.plot)) customPlots[r.nursery].push(r.plot);
    });
    _mergeCustomPlots();
    // Rates saved before they were per-nursery have no nursery column — apply
    // those to every nursery so nothing already keyed in disappears.
    if (prRes && prRes.error) {
      _rateLoadErr = prRes.error.message || String(prRes.error);
      console.warn('[maint] piece rates could not be read:', _rateLoadErr);
    }
    ((prRes && prRes.data) || []).forEach(r => {
      const targets = r.nursery ? [r.nursery] : Object.keys(pieceRates);
      targets.forEach(n => { nurseryRates(n)[r.work_type] = r.rate; });
    });
    // This module's own old list — now only the fallback for a nursery that
    // is not on the payroll register yet.
    ((wkRes && wkRes.data) || []).forEach(r => {
      if (!_localWorkers[r.nursery]) _localWorkers[r.nursery] = [];
      if (!_localWorkers[r.nursery].includes(r.name)) _localWorkers[r.nursery].push(r.name);
    });
    _linkAt = Date.now();
    if (regRes && regRes.error) {
      _linkErr = regRes.error.message || String(regRes.error);
      console.warn('[maint] worker register could not be read:', _linkErr);
    } else {
      _linkErr = null;
      // The raw register too, so _whyNoColumn() can answer. The boot read is
      // a second door into the same state as loadLinkedWorkers(); leaving it
      // out here is why the explanation read "no worker of this name" for
      // everybody until the register happened to be re-read.
      _registerRows = (regRes && regRes.data) || [];
      _linkedRows = generalWorkersByNursery(_registerRows);
    }
    resolveWorkers();
    ((payRes && payRes.data) || []).forEach(r => {
      payrollData[payrollKey(r.nursery, r.month, r.work_type)] = r.data || {};
    });
    // Both halves are in now, so a tick saved under an older spelling finds
    // its column before anything is drawn or totalled.
    try { _canonicalisePayrollNames(); } catch (e) { console.warn('[maint] worker names:', e); }
    ((lockRes && lockRes.data) || []).forEach(r => { rateLocks[r.nursery] = !!r.locked; });
    ((qtyRes && qtyRes.data) || []).forEach(r => {
      if (r.trays == null) return;
      if (!plotTrays[r.nursery]) plotTrays[r.nursery] = {};
      plotTrays[r.nursery][r.plot] = +r.trays || 0;
    });
    // After BOTH capacity maps are filled — plots known only by their
    // capacity row (see _mergeCapacityPlots) join their nursery's list.
    _mergeCapacityPlots();
  } catch (e) { console.warn('[maint] initial DB load failed:', e); }
  _dbReady = true;
  /* The side bar's order and the circles both follow the keyed scopes,
     which only exist once loadSettingLists has answered. Before switchTab,
     so the landing panel already shows the right circles. */
  try { orderJobSubnav(); } catch (e) { console.warn('[maint] job order:', e); }
  /* Land on the tab the markup marks active, through switchTab, so the side
     effects of being on it happen — Schedule hides the top bar's nursery
     picker, which it shows every nursery of. */
  try {
    const landing = document.querySelector('.tab-panel.active');
    const key = landing && landing.id.replace(/^tab-/, '');
    if (key) switchTab(key, navTabFor(key));
  } catch (_) {}
  /* ?view=cull_incentive — the link the payroll Transplanting sheet carries,
     so "check plots" lands on the plots and not on Work Records. Any of the
     Worker Activity views can be named the same way. */
  try {
    const want = new URLSearchParams(location.search).get('view');
    if (want && PAYROLL_VIEW_KEYS.includes(want)) {
      switchTab('payroll', navTabFor('payroll'));
      switchPayrollView(want);
    }
  } catch (_) {}
  // Whichever way the bar was left last time.
  try { applyNav(); } catch (_) {}
  /* The schedules build their dropdowns from `chemicals` and `fertilisers`,
     neither of which existed at first paint. */
  /* Before anything draws or syncs: the rows that predate months get the one
     they belong to. The sync would otherwise stamp them all with the month on
     screen, and a September list opened in October would become October. */
  try { if (stampRecordMonths()) persistRecords(); }
  catch (e) { console.warn('[maint] could not stamp the months:', e); }
  /* And before the first sync as well, because applyFieldRecords drops the
     MARK off a row whose field record stopped pairing while leaving the
     VALUE — so a repair run after it would have nothing left to find the
     row by, and the phone figure would sit there for good. */
  try { if (mergeHandRowsIntoSchedule()) persistRecords(); }
  catch (e) { console.warn('[maint] could not merge hand rows into the schedule:', e); }
  try { if (dropPhoneQty()) persistRecords(); }
  catch (e) { console.warn('[maint] could not take the phone quantity off:', e); }
  renderAll();
  autoSyncRecords();

  // The batch-report ledger is a separate, larger read — don't hold the page
  // on it. Repaint the pieces that show a linked quantity once it lands.
  loadMovementData().then(() => {
    if (!PlotMovement.ready()) return;
    try { freezeCheckedRows(); } catch (e) { console.warn('[maint] freeze pass failed:', e); }
    /* The capacities follow the ledger now (currentCapacity), so the plot
       lists, the schedules and the Setting grid all draw again off it. */
    try { _mergeCapacityPlots(); } catch (_) {}
    /* The ledger is what says when a -R plot appeared, so the -R plots can
       only be given their parent's rounds now — see seedReplantRounds. */
    try { autoSyncRecords(); } catch (e) { console.warn('[maint] -R sync failed:', e); }
    try { renderAll(); } catch (_) {}
    try { renderCapacity(); } catch (_) {}
    try { renderRecords(); } catch (_) {}
    try { renderPayroll(); } catch (_) {}
    try { refreshLinkedQty(); } catch (_) {}
  });
}
initDb();
/* ═══════════════════════════════════════════════════════════════════════
   SETTING TAB
   Four lists the schedules and the calculator read from. What used to be
   here — piece rates, workers, a hand-keyed plot list — has gone to its own
   module, to the FC Portal, and to shared_plots respectively.
   See shared/migration_nops_maint_settings.sql for the tables.
═══════════════════════════════════════════════════════════════════════ */

let traySize   = {};    // { nursery: seedlings per tray }
let plotTrays  = {};    // { nursery: { plot: trays } }
/* Stock Management's own list, kept apart from NURSERY_PLOTS.

   NURSERY_PLOTS is the hardcoded list the four schedules and the payroll
   still run on. Merging stock's plots into it looked tidy and was not: the
   two spellings differ — "UNN1" here is "UNN 1" there — so the merge added
   nurseries rather than reconciling them, and the Setting page grew six
   tabs for four places. The Setting page reads THESE and nothing else. */
/* Declared at the top of the file, not here — renderAll() runs during script
   evaluation (applyLang calls it), and a `let` at this depth would still be in
   the temporal dead zone when the summary reads it. See the block by
   `chemicals`. */
let _sharedPlotsLoaded = false;

/* ── Where the plot names come from ────────────────────────────────────
   shared_plots, which Seedling Stock owns and every other module already
   reads. MERGED into NURSERY_PLOTS rather than replacing it: a plot that
   only the hardcoded list knows about is still carrying saved schedule
   rows, and dropping it would take those rows off the screen. So shared
   data adds what is missing and nothing is taken away. */
async function loadSharedPlots() {
  if (!_supabase) return;
  const [nRes, pRes] = await Promise.all([
    _supabase.from('operation_nurseries').select('name').order('name')
      .then(r => r, e => ({ error: e })),
    _supabase.from('shared_plots').select('nursery_name, plot_name')
      .then(r => r, e => ({ error: e }))
  ]);

  if (pRes && pRes.error) console.warn('[maint] shared_plots read failed:', pRes.error.message);
  const plots = (pRes && pRes.data) || [];
  stockPlots = {};
  plots.forEach(r => {
    const n = (r.nursery_name || '').trim();
    const p = (r.plot_name || '').trim();
    if (!n || !p) return;
    if (!stockPlots[n]) stockPlots[n] = [];
    if (stockPlots[n].indexOf(p) === -1) stockPlots[n].push(p);
  });
  Object.keys(stockPlots).forEach(n => stockPlots[n].sort(plotOrder));
  _sharedPlotsLoaded = plots.length > 0;

  /* Nurseries in Stock Management's own order, and only ones that have
     plots — a tab onto an empty list is a tab onto nothing. A nursery that
     only shared_plots knows about is added after, so no plot is unreachable. */
  if (nRes && nRes.error) console.warn('[maint] operation_nurseries read failed:', nRes.error.message);
  stockNurseries = (((nRes && nRes.data) || []).map(r => (r.name || '').trim()))
    .filter(n => n && (stockPlots[n] || []).length);
  Object.keys(stockPlots).forEach(n => {
    if (stockNurseries.indexOf(n) === -1) stockNurseries.push(n);
  });
}

/* B1, B2, B10 — not B1, B10, B2. A plot name is a letter run and a number,
   and the number is a number. Anything after it (B13-R) sorts beside the
   plot it belongs to rather than at the end of the alphabet. */
function plotOrder(a, b) {
  const m = v => (String(v).match(/^([^0-9]*)(\d*)(.*)$/) || []).slice(1);
  const [ap, an, at] = m(a), [bp, bn, bt] = m(b);
  if (ap !== bp) return ap.localeCompare(bp, 'en');
  if (an !== bn) return (+an || 0) - (+bn || 0);
  return at.localeCompare(bt, 'en');
}

async function loadSettingLists() {
  if (!_supabase) return;
  const [tsRes, chRes, feRes, cfgRes] = await Promise.all([
    _supabase.from('nops_maint_tray_size').select('nursery, per_tray').then(r => r, () => ({ data: [] })),
    _supabase.from('nops_maint_chemicals').select('*').order('sort_order').order('name')
      .then(r => r, () => ({ data: [] })),
    _supabase.from('nops_maint_fertilisers').select('*').order('sort_order').order('name')
      .then(r => r, () => ({ data: [] })),
    /* txt_value carries the job scopes, in the table that was made "in a
       shape that will hold the next such setting without another
       migration" — which this is, so there is nothing to run. A database
       old enough to lack the column refuses the whole select, which the
       fallback turns into no rows: every job then reads its default, which
       is exactly what the page did before. */
    _supabase.from('nops_maint_config').select('key, num_value, txt_value')
      .then(r => r.error
        ? _supabase.from('nops_maint_config').select('key, num_value')
        : r, () => ({ data: [] }))
  ]);
  ((tsRes && tsRes.data) || []).forEach(r => { traySize[r.nursery] = +r.per_tray || 0; });
  const cfg = ((cfgRes && cfgRes.data) || []).find(r => r.key === 'pump_coverage');
  if (cfg && +cfg.num_value > 0) pumpCoverage = +cfg.num_value;
  {
    const cr = ((cfgRes && cfgRes.data) || []).find(r => r && r.key === CUSTOM_JOBS_KEY);
    customJobs = cr ? _cjParse(cr.txt_value) : [];
    _cjFeedCrew();
    setTimeout(() => { try { syncCustomSubnav(); } catch (e) { console.warn('[maint] added-job side bar:', e); } }, 0);
  }
  try { jobCrews = window.MJMJobCrew ? MJMJobCrew.readConfig((cfgRes && cfgRes.data) || []) : {}; }
  catch (e) { jobCrews = {}; console.warn('[maint] job worker lists:', e); }
  {
    const cg = ((cfgRes && cfgRes.data) || []).find(r => r && r.key === CULL_GROUPS_KEY);
    cullGroups = cg && cg.txt_value ? String(cg.txt_value).split(',').map(x => x.trim()).filter(Boolean) : [];
    const lg = ((cfgRes && cfgRes.data) || []).find(r => r && r.key === LI_GROUPS_KEY);
    loadingIncGroups = lg && lg.txt_value ? String(lg.txt_value).split(',').map(x => x.trim()).filter(Boolean) : [];
  }
  {
    const tf = ((cfgRes && cfgRes.data) || []).find(r => r && r.key === TF_KEY);
    tfRule = tfParse(tf && tf.txt_value);
    if (window.MJMCullIncentive && MJMCullIncentive.setFlowRule) MJMCullIncentive.setFlowRule(tfRule);
  }
  jobScopes = {};
  ((cfgRes && cfgRes.data) || []).forEach(r => {
    if (!r || String(r.key || '').indexOf(JOB_SCOPE_PREFIX) !== 0) return;
    const key = String(r.key).slice(JOB_SCOPE_PREFIX.length);
    const v = String(r.txt_value || '').trim().toLowerCase();
    if (allJobKeys().includes(key) && JOB_SCOPE_ROWS.includes(v)) jobScopes[key] = v;
  });
  chemicals   = (chRes && chRes.data) || [];
  fertilisers = (feRes && feRes.data) || [];
}

/* ── Plot capacity ─────────────────────────────────────────────────────
   Every nursery at once, in the shape the Chemical List uses: headed
   columns of thin rows.

   It used to be one nursery at a time behind its own tab bar. Somebody
   setting capacities up is going through all four, not looking at one, so
   the tabs made one job into four screens — and made "Edit" and "Save"
   mean one nursery, which is not what anybody means by saving a capacity
   table. Now Edit opens all of them and Save writes all of them.

   A nursery with more plots than fit a readable column is split across
   several, each headed with the range it covers: Pre Nursery's 52 plots
   are four columns of fourteen rather than one column of fifty-two.

   A main nursery plot is counted in polybags; a pre nursery plot in trays,
   which come to seedlings once. Same row, different question — so the pre
   nursery columns carry a third figure and their own tray size.
────────────────────────────────────────────────────────────────────────── */
const isPreNursery = n => n === 'PN' || /^pre/i.test(n || '');

/* How many plots to a column. Fourteen keeps every column about the same
   height whatever the nursery, and happens to be exactly BNN. */
const CAP_CHUNK = 14;

let capEditing = false;
let capDraft   = null;   // { nursery: { plots:{plot:number}, perTray:number } }

function trayQty(n, p) {
  // Keyed however Stock Management spelt the nursery — see getPlotQty.
  const stock = qtyStockName(n);
  for (const key of [stock, n]) {
    if (key && plotTrays[key] && plotTrays[key][p] != null) return +plotTrays[key][p] || 0;
  }
  const b = aliasBucket(plotTrays, n);
  return (b && b[p] != null) ? +b[p] || 0 : 0;
}

function traySizeOf(n) {
  const stock = qtyStockName(n);
  for (const key of [stock, n]) if (key && traySize[key] != null) return +traySize[key] || 0;
  return +aliasBucket(traySize, n) || 0;
}

/* What the dosage is worked out from, whichever way the plot is counted. */
function capacityOf(n, p) {
  return isPreNursery(n) ? trayQty(n, p) * traySizeOf(n) : currentCapacity(n, p);
}

/* A MAIN NURSERY CAPACITY IS WHAT IS STANDING IN THE PLOT NOW.
   The office asked for the Setting grid to link the current figure rather
   than a number somebody keyed once and nobody kept up: it is the batch
   ledger through PlotMovement.linkedQty with no batch and no date -- every
   batch standing there, as at today -- read as the Movement Report balance
   (see below). One rule, not a second count.

   Three things in it:
   - A plot with nothing standing is NOUGHT, not the keyed figure. That is
     the point of the change: an emptied plot is an empty plot.
   - It is never below nought. The ledger can read negative, which is a
     figure to look into on the Movement Report, not a capacity to dose.
   - Until the ledger has been READ, the keyed figure stands in. The page
     paints before that larger read lands, and a schedule of noughts for the
     first second, or for good on a read that failed, would be a dosage of
     nothing. Everything redraws when it lands.
   PlotMovement is asked directly, never through linkedPlotQty: this runs at
   load from _mergeCapacityPlots, before that const further down the file
   exists. */
function currentCapacity(n, p) {
  const M = (typeof PlotMovement !== 'undefined') ? PlotMovement : null;
  if (!M || !M.ready()) return getPlotQty(n, p);
  /* IT IS THE MAIN NURSERY MOVEMENT REPORT BALANCE, read exactly the way
     that report reads it -- netOfRow('main2', ...) in operation_reports.html.
     Per plot and batch: transplanted + transferred in - sold - 3rd culled
     (MapQty only) - transferred out + approved adjustment, and the 2nd
     culling comes off ONLY while that batch has no 3rd culling on the plot,
     because a 3rd culling already includes what was 2nd culled. The plot
     figure is the sum of its batches, which is the Balance column.

     Twice wrong before this: less the 2nd culling always (N20 read 531),
     then never (the office: still not right, link THIS balance). The
     report decides per batch, so this does too. */
  const pk = M.plotKey(p);
  const per = {};
  (M.events() || []).forEach(ev => {
    if (ev.plotKey !== pk) return;
    const b = per[ev.batchKey] || (per[ev.batchKey] = { sum: 0, cull2: 0, cull3: 0 });
    if (ev.type === '2nd_Culling') { b.cull2 += Math.abs(Number(ev.qty || 0)); return; }
    // netOfRow asks cull3 > 0, the figure and not merely a row
    if (ev.type === '3rd_Culling') b.cull3 += Math.abs(Number(ev.qty || 0));
    b.sum += M.signed(ev.type, ev.qty);
  });
  const keys = Object.keys(per);
  if (!keys.length) return 0;
  const total = keys.reduce((t, k) => t + per[k].sum - (per[k].cull3 > 0 ? 0 : per[k].cull2), 0);
  return Math.max(0, Math.round(total));
}
function capacityIsLive() {
  return typeof PlotMovement !== 'undefined' && PlotMovement.ready();
}

/* The nurseries this block offers, and the plots under each. Both come from
   Seedling Stock. Falls back to the built-in list so the block is never
   empty on a database that cannot be read. */
function capNurseries() { return stockNurseries; }
function capPlots(n)     { return (stockPlots[n] || []).slice(); }

function renderSetting() {
  renderCapacity();
  renderChemBoth();
  renderFertilisers();
  /* Its own try: this card is REFERENCE, and the three blocks above it are
     what somebody opened Settings to key. A reference panel that throws must
     not take the capacities down with it — the same rule the batch page's
     bootstrap follows for its trailing steps. */
  try { renderCullMonitoringSetting(); }
  catch (e) { console.warn('[maint] Culling Monitoring settings card:', e); }
  /* Its own try for the same reason, and it matters more here: this card
     decides what the side bar shows, so a throw in it must not take the
     capacities down with it. */
  try { renderJobScopeSetting(); }
  catch (e) { console.warn('[maint] job scope settings card:', e); }
  try { renderJobCrewSetting(); }
  catch (e) { console.warn('[maint] job worker list settings card:', e); }
  try { renderTfSetting(); }
  catch (e) { console.warn('[maint] transplanting flow date card:', e); }
}

/* ══ TRANSPLANTING FLOWS TO THE FC PORTAL: ONE WINDOW A MONTH ═════════════
   The FC Portal raises a transplanted plot (and asks for its four jobs) only
   for a Transplanted row inside the CURRENT month window. It was one fixed
   date, then one date in Settings; the office: "不要这样的 每个月就每个月的
   不要一直用8月 里面写from last month xx to this month date xx", and asked,
   every month with nothing saved is from the 26th of last month to the 25th
   of this month, and the board shows THAT window only (nothing carried on).
   Every Save still asks: all months, or only the month on screen.

   ONE nops_maint_config row, `transplant_flow_from`, txt_value JSON:
     { "fromDay": 26, "toDay": 25,
       "months": { "2026-11": { "from": "2026-10-28", "to": "2026-11-25" } } }
   SHARED RULE: tfWindow in FC-Portal transplantData.js is the other copy;
   change one, change the other. A row that cannot be read, or the earlier
   one-date shape, is the 26th to the 25th. */
const TF_KEY = 'transplant_flow_from';
const TF_FROM_DAY = 26, TF_TO_DAY = 25;
let tfRule = { fromDay: TF_FROM_DAY, toDay: TF_TO_DAY, months: {} };
let tfEditing = false;
const _tfIso = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
const _tfDay = n => { n = Math.floor(Number(n)); return n >= 1 && n <= 31 ? n : null; };
function tfParse(txt) {
  let o = null;
  try { o = txt ? JSON.parse(txt) : null; } catch (_) { o = null; }
  const out = { fromDay: TF_FROM_DAY, toDay: TF_TO_DAY, months: {} };
  if (o && _tfDay(o.fromDay)) out.fromDay = _tfDay(o.fromDay);
  if (o && _tfDay(o.toDay)) out.toDay = _tfDay(o.toDay);
  if (o && o.months && typeof o.months === 'object') {
    Object.keys(o.months).forEach(m => {
      const w = o.months[m];
      if (/^\d{4}-\d{2}$/.test(m) && w && _tfIso(w.from) && _tfIso(w.to) && w.from <= w.to) out.months[m] = { from: w.from, to: w.to };
    });
  }
  return out;
}
/* The day `d` of month y-m, clamped to the month (31 in February is the 28th). */
function _tfOn(y, m, d) {
  const last = new Date(y, m, 0).getDate();
  return y + '-' + String(m).padStart(2, '0') + '-' + String(Math.min(d, last)).padStart(2, '0');
}
/* Month ym's window: its own, else from fromDay of the month before to toDay of ym. */
function tfWindow(rule, ym) {
  if (rule.months && rule.months[ym]) return rule.months[ym];
  const [y, m] = ym.split('-').map(Number);
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
  return { from: _tfOn(py, pm, rule.fromDay), to: _tfOn(y, m, rule.toDay) };
}
function _tfYm() { const v = (document.getElementById('global-month') || {}).value || ''; return /^\d{4}-\d{2}$/.test(v) ? v : ''; }
function _tfMonthName(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-MY', { month: 'long', year: 'numeric' });
}
const _tfPd = d => (window.MJMPalms ? MJMPalms.prettyD(d) : d);
const _tfOrd = n => n + ([, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');

/* The card is ONE line, the office's own drawing: "Transplanting Date —
   from [26] th to [25] th" ("我不要上面的 我要下面的版本"). The days are
   the ones the month on screen uses; a month with dates of its own says so
   in a small line under it, with a × to send it back to every month. */
function _tfDaysOf(ym) {
  const w = ym ? tfWindow(tfRule, ym) : null;
  return w ? { f: Number(w.from.slice(8)), t: Number(w.to.slice(8)) } : { f: tfRule.fromDay, t: tfRule.toDay };
}
function renderTfSetting() {
  const box = document.getElementById('tf-set-body');
  if (!box) return;
  const corner = document.getElementById('tf-set-corner');
  const ym = _tfYm();
  const d = _tfDaysOf(ym);
  const own = ym && tfRule.months[ym];
  const num = (id, v) => tfEditing
    ? `<input type="number" min="1" max="31" id="${id}" class="tf-day" value="${v}">`
    : `<b class="tf-day-v" id="${id}-v">${v}</b>`;
  box.innerHTML =
    `<div class="tf-line">from ${num('tf-from-day', d.f)} th <span class="tf-to">to</span> ${num('tf-to-day', d.t)} th</div>`
    + (own ? `<div class="tf-own">${esc(_tfMonthName(ym))} only: ${esc(_tfPd(own.from))} to ${esc(_tfPd(own.to))}${tfEditing || !mayDo('set_tp_date') ? ''
        : ` <button type="button" class="tf-x" title="${esc(_tfMonthName(ym))} goes back to every month" onclick="tfDropMonth('${esc(ym)}')">×</button>`}</div>` : '')
    + (tfEditing
      ? `<div class="lst-foot">
           <button class="btn" onclick="tfCancel()">Cancel</button>
           <button class="btn btn-primary" id="tf-save-btn" onclick="tfAsk()">Save</button>
         </div>`
      : '');
  if (corner) corner.innerHTML = tfEditing || !mayDo('set_tp_date') || !ym ? ''
    : `<button class="btn btn-sm cm-set-open" onclick="tfEdit()">&#9998; Edit</button>`;
}
function tfEdit() { if (!mayDo('set_tp_date')) return; tfEditing = true; renderTfSetting(); }
function tfCancel() { tfEditing = false; renderTfSetting(); }

/* EVERY SAVE ASKS: every month (the two days become the rule), or only the
   month on screen (the two days, made into that month dates). */
function tfAsk() {
  if (!maySetting()) return;
  const fd = _tfDay((document.getElementById('tf-from-day') || {}).value);
  const td = _tfDay((document.getElementById('tf-to-day') || {}).value);
  if (!fd || !td) { alert('Key both days, 1 to 31.'); return; }
  const ym = _tfYm();
  let el = document.getElementById('tf-ask');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tf-ask'; el.className = 'modal-overlay';
    document.body.appendChild(el);
  }
  el.innerHTML = `<div class="modal" style="max-width:460px;padding:20px;">
      <div class="set-h" style="margin-bottom:10px;">From the ${_tfOrd(fd)} to the ${_tfOrd(td)}</div>
      <div style="font-size:13px;color:#475569;margin-bottom:16px;">Every month, or only ${esc(_tfMonthName(ym))}?</div>
      <div class="lst-foot" style="flex-wrap:wrap;">
        <button class="btn" onclick="tfAskClose()">Cancel</button>
        <button class="btn" id="tf-only-month" onclick="tfSave(${fd},${td},'${esc(ym)}')">Only ${esc(_tfMonthName(ym))}</button>
        <button class="btn btn-primary" id="tf-all-months" onclick="tfSave(${fd},${td},'')">Every month</button>
      </div></div>`;
  el.classList.add('open');
}
function tfAskClose() { const el = document.getElementById('tf-ask'); if (el) el.classList.remove('open'); }

async function tfWrite(rule) {
  const { error } = await _supabase.from('nops_maint_config').upsert(
    { key: TF_KEY, txt_value: JSON.stringify(rule) }, { onConflict: 'key' });
  if (error) {
    alert('Could not save: ' + error.message
      + (/txt_value/.test(error.message || '') ? '\n\nRun shared/RUN_ME_nops_maint_config.sql in the Supabase SQL Editor once, then try again.' : ''));
    return false;
  }
  tfRule = rule;
  if (window.MJMCullIncentive && MJMCullIncentive.setFlowRule) MJMCullIncentive.setFlowRule(rule);
  return true;
}
/* Every month: the two DAYS become the rule, and a month that has its own
   dates keeps them (they were set on purpose). Only this month: that month. */
async function tfSave(fd, td, ym) {
  if (!maySetting()) return;
  const rule = { fromDay: tfRule.fromDay, toDay: tfRule.toDay, months: Object.assign({}, tfRule.months) };
  if (ym) rule.months[ym] = tfWindow({ fromDay: fd, toDay: td, months: {} }, ym);
  else { rule.fromDay = fd; rule.toDay = td; }
  if (await tfWrite(rule)) { tfAskClose(); tfEditing = false; renderTfSetting(); }
}
async function tfDropMonth(ym) {
  if (!maySetting()) return;
  if (!confirm(`${_tfMonthName(ym)} goes back to every month: from the ${_tfOrd(tfRule.fromDay)} of last month to the ${_tfOrd(tfRule.toDay)}.`)) return;
  const rule = { fromDay: tfRule.fromDay, toDay: tfRule.toDay, months: Object.assign({}, tfRule.months) };
  delete rule.months[ym];
  if (await tfWrite(rule)) renderTfSetting();
}

/* ══ THE CARD THE SCOPES ARE KEYED ON ════════════════════════════════════
   Three rows, a chip per job, dragged between them — "这些工作可以drag来
   drag去，像worker namelist 一样". The gesture is the Team Board's, copied
   rather than invented: `_jsDrag` is its `_dragId`, and the row wears
   `.jb-cell-over` while something is held over it.

   A DROP MOVES, which is what a board of rows means and what the office
   described ("drag to main nursery only"). Every state is reachable because
   BOTH is a row — see the note above `JOB_SCOPE_ROWS` for why two rows
   could not hold what the office asked for.

   IT IS A DRAFT AND ONE SAVE, the same shape as the three blocks above it:
   the eight jobs are one decision about what the side bar is, and saving
   half of it is not a thing anybody means to do. The draft is also what
   makes the drag free — eight round trips, one per chip somebody tried,
   is a board that fights back.

   SAVE WRITES ALL EIGHT, defaults included. That is not seeding a default
   into an unasked row: pressing Save IS being asked, and a board half
   keyed and half falling through to the code is two rules for one screen. */
let jobScopeDraft = null;        // null = not editing
let _jsDrag = null;              // the job key being dragged
let _jsSaving = false;

const JOB_ROW_NAME = { pre: 'Pre Nursery', main: 'Main Nursery', both: 'Both' };

function _jsScopes() {
  const out = {};
  allJobKeys().forEach(k => { out[k] = jobScopeOf(k); });
  return out;
}

function _jsRowHtml(scope, scopes, editing) {
  const list = editing ? jobCustomDraft : customJobs;
  const jobs = allJobKeys(list).filter(k => scopes[k] === scope);
  const circles = scopeNurseries(scope).map(nurseryShort).join(' · ');
  const chips = jobs.length
    ? jobs.map(k => {
        const cj = customJob(k, list);
        /* No "under …" on the chip: the office took it off (under transplanting字眼不需要). */
        const sub = '';
        const x = cj && editing ? `<button type="button" class="jb-x" data-cj-remove="${esc(k)}" title="Remove this job"
            onclick="jsRemoveJob('${esc(k)}')">×</button>` : '';
        return `<span class="jb-chip${cj ? ' jb-chip-cj' : ''}"${editing ? ' draggable="true"' : ''}
          ondragstart="jsDragStart(event,'${esc(k)}')" ondragend="jsDragEnd(event)"
        >${esc(jobLabel(k))}${sub}${x}</span>`;
      }).join('')
    /* An empty row STANDS, because it is where a job is dragged. The Team
       Board keeps a company section's column up for the same reason. */
    : `<span class="jb-none">${editing ? 'Drag a job here' : 'No job'}</span>`;
  return `<div class="jb-row">
      <div class="jb-lab"><b>${esc(JOB_ROW_NAME[scope])}</b><span>${esc(circles)}</span></div>
      <div class="jb-cell" ondragover="jsDragOver(event)" ondragleave="jsDragLeave(event)"
           ondrop="jsDrop(event,'${esc(scope)}')">${chips}</div>
    </div>`;
}

function renderJobScopeSetting() {
  const box = document.getElementById('js-set-body');
  if (!box) return;
  const corner = document.getElementById('js-set-corner');
  const editing = !!jobScopeDraft;
  const scopes = editing ? jobScopeDraft : _jsScopes();
  box.innerHTML = JOB_SCOPE_ROWS.map(s => _jsRowHtml(s, scopes, editing)).join('')
    + (editing
      ? `<div class="lst-foot">
           <button class="btn jb-add" id="js-add-job" onclick="jsOpenAddJob()">+ Add job</button>
           <button class="btn" onclick="jsCancel()">Cancel</button>
           <button class="btn btn-primary" id="js-save-btn" onclick="jsSave()">Save</button>
         </div>`
      : '');
  if (corner) {
    corner.innerHTML = editing || !(mayDo('set_job_scope') || mayDo('set_add_job')) ? ''
      : `<button class="btn btn-sm cm-set-open" onclick="jsEdit()">&#9998; Edit</button>`;
  }
}

function jsEdit() {
  if (!maySetting()) return;
  jobScopeDraft = _jsScopes();
  jobCustomDraft = customJobs.map(j => Object.assign({}, j));
  renderJobScopeSetting();
}
function jsCancel() { jobScopeDraft = null; jobCustomDraft = null; jsCloseAddJob(); renderJobScopeSetting(); }

/* The Add job dialog. Never prompt(): a job carries six answers. */
function jsOpenAddJob() {
  if (!jobScopeDraft || !maySetting()) return;
  jsCloseAddJob();
  const opts = PAYROLL_VIEW_KEYS.map(k => `<option value="${esc(k)}">${esc(jobLabel(k))}</option>`).join('');
  const radio = (name, v, label, on, extra) => `<label class="jb-r"><input type="radio" name="${name}" value="${v}"${on ? ' checked' : ''}${extra || ''} onchange="jsAddJobSide()"> ${label}</label>`;
  const d = document.createElement('div');
  d.id = 'jb-dlg';
  d.className = 'jb-dlg-back';
  d.innerHTML = `<div class="jb-dlg" role="dialog" aria-modal="true" aria-labelledby="jb-dlg-h">
      <div class="jb-dlg-h" id="jb-dlg-h">Add job</div>
      <label class="jb-f"><span>Job name</span><input type="text" id="jb-name" maxlength="60" placeholder="e.g. Seedlings Incentive"></label>
      <label class="jb-f"><span>Description</span><input type="text" id="jb-desc" maxlength="120" placeholder="e.g. Transfer seedling to big polybag"></label>
      <label class="jb-f"><span>Where it is done</span><select id="jb-scope">
        <option value="main">Main Nursery (BNN · UNN 1 · UNN 2)</option>
        <option value="pre">Pre Nursery (PN)</option>
        <option value="both">Both</option></select></label>
      <div class="jb-f"><span>Side bar</span>
        ${radio('jb-sb', 'own', 'Its own entry', true)}
        ${radio('jb-sb', 'under', 'Under an existing job', false)}
        <select id="jb-under" disabled>${opts}</select></div>
      <div class="jb-f"><span>Rows &amp; quantity from</span>
        ${radio('jb-rows', 'tp_nursery', 'Transplanting — one row per nursery (all plots added up)', true)}
        ${radio('jb-rows', 'tp_plot', 'Transplanting — one row per plot', false)}
        ${radio('jb-rows', 'manual', 'Rows added and keyed by hand', false)}</div>
      <div class="jb-f"><span>Columns</span>
        <div class="jb-ticks">${Object.keys(CJ_COLS).map(k => `<label class="jb-r"><input type="checkbox" id="jb-col-${k}"> ${CJ_COLS[k]}</label>`).join('')}
          <label class="jb-r"><input type="checkbox" checked disabled> Quantity</label></div></div>
      <div class="jb-f"><span>Quantity to the workers</span>
        ${radio('jb-split', 'equal', 'Shared equally among the workers ticked', true)}
        ${radio('jb-split', 'each', 'Each worker keys their own figure', false)}</div>
      <div class="jb-dlg-err" id="jb-err"></div>
      <div class="lst-foot">
        <button class="btn" onclick="jsCloseAddJob()">Cancel</button>
        <button class="btn btn-primary" id="jb-add-go" onclick="jsAddJob()">Add</button>
      </div></div>`;
  d.addEventListener('mousedown', e => { if (e.target === d) jsCloseAddJob(); });
  document.body.appendChild(d);
  jsAddJobSide();
  const n = document.getElementById('jb-name');
  if (n) n.focus();
}
/* What one answer makes of the others: the job list belongs to "under"
   (always a separate section under that sheet; "together in the same table"
   was offered as coming soon and the office took it off), and a nursery row
   has no date, plot or batch to show. */
function jsAddJobSide() {
  const pick = name => (document.querySelector(`input[name="${name}"]:checked`) || {}).value;
  const under = pick('jb-sb') === 'under';
  const u = document.getElementById('jb-under'); if (u) u.disabled = !under;
  const rows = pick('jb-rows');
  ['date', 'plot', 'batch'].forEach(k => {
    const c = document.getElementById('jb-col-' + k);
    if (!c) return;
    const off = rows === 'tp_nursery' || (k === 'plot' && rows === 'tp_plot');
    if (k === 'plot' && rows === 'tp_plot') c.checked = true;
    if (rows === 'tp_nursery') c.checked = false;
    c.disabled = off;
  });
}
function jsCloseAddJob() { const d = document.getElementById('jb-dlg'); if (d) d.remove(); }
function jsAddJob() {
  if (!jobScopeDraft || !jobCustomDraft || !maySetting()) return;
  const v = id => (document.getElementById(id) || {}).value || '';
  const pick = name => (document.querySelector(`input[name="${name}"]:checked`) || {}).value;
  const err = document.getElementById('jb-err');
  const say = m => { if (err) err.textContent = m; };
  const label = v('jb-name').trim().replace(/\s+/g, ' ');
  const kk = x => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!label) return say('Key the job name.');
  if (allJobKeys(jobCustomDraft).some(k => kk(jobLabel(k)) === kk(label))) return say(`${label} is already a job.`);
  const side = pick('jb-sb') || 'own';
  /* THE PRICE IS SET ON THE PAYROLL, not here: "价钱在这里订". Nursery
     Payroll → Settings → Piece Rate lists this job as Pending until it has
     one. */
  const scope = JOB_SCOPE_ROWS.includes(v('jb-scope')) ? v('jb-scope') : 'main';
  const rows = CJ_ROWS[pick('jb-rows')] ? pick('jb-rows') : 'manual';
  const cols = {};
  Object.keys(CJ_COLS).forEach(k => { const c = document.getElementById('jb-col-' + k); if (c && c.checked && !c.disabled) cols[k] = true; });
  if (rows === 'tp_plot') cols.plot = true;
  const job = {
    key: 'cj_' + Date.now().toString(36),
    label, desc: v('jb-desc').trim().replace(/\s+/g, ' '),
    sidebar: side !== 'under',
    under: side === 'under' && PAYROLL_VIEW_KEYS.includes(v('jb-under')) ? v('jb-under') : null,
    attach: 'separate',
    rows, cols,
    split: pick('jb-split') === 'each' ? 'each' : 'equal',
  };
  if (side === 'under' && !job.under) return say('Pick the job it goes under.');
  jobCustomDraft.push(job);
  jobScopeDraft[job.key] = scope;
  jsCloseAddJob();
  renderJobScopeSetting();
}
function jsRemoveJob(key) {
  if (!jobCustomDraft) return;
  jobCustomDraft = jobCustomDraft.filter(j => j.key !== key);
  delete jobScopeDraft[key];
  renderJobScopeSetting();
}

function jsDragStart(ev, key) {
  if (!jobScopeDraft) { ev.preventDefault(); return; }
  _jsDrag = key;
  ev.dataTransfer.effectAllowed = 'move';
  // Firefox will not start a drag at all unless something is carried.
  try { ev.dataTransfer.setData('text/plain', key); } catch (_) {}
  ev.currentTarget.classList.add('jb-chip-drag');
}
function jsDragEnd(ev) {
  if (ev && ev.currentTarget) ev.currentTarget.classList.remove('jb-chip-drag');
  _jsDrag = null;
  document.querySelectorAll('.jb-cell-over').forEach(el => el.classList.remove('jb-cell-over'));
}
function jsDragOver(ev) {
  if (!_jsDrag) return;                     // something dragged in from outside
  ev.preventDefault();
  ev.dataTransfer.dropEffect = 'move';
  ev.currentTarget.classList.add('jb-cell-over');
}
function jsDragLeave(ev) { ev.currentTarget.classList.remove('jb-cell-over'); }
function jsDrop(ev, scope) {
  ev.preventDefault();
  ev.currentTarget.classList.remove('jb-cell-over');
  const key = _jsDrag;
  _jsDrag = null;
  if (!key || !jobScopeDraft) return;
  if (!JOB_SCOPE_ROWS.includes(scope)) return;
  if (jobScopeDraft[key] === scope) return;        // nothing moved
  jobScopeDraft[key] = scope;
  renderJobScopeSetting();
}

/* ONE ROW PER JOB in nops_maint_config, which is the table that was made
   "in a shape that will hold the next such setting without another
   migration". So there is nothing to run in the database for this.

   The permission is asked AGAIN here: a button drawn before somebody's
   access changed is still sitting on the screen. */
async function jsSave() {
  if (!jobScopeDraft || _jsSaving) return;
  if (!maySetting()) { alert('Setting is not open to you.'); return; }
  if (!_supabase) { alert('Not signed in — nothing was saved.'); return; }
  const draft = jobScopeDraft;
  const cjDraft = jobCustomDraft || customJobs;
  const btn = document.getElementById('js-save-btn');
  _jsSaving = true;
  if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
  try {
    const now = new Date().toISOString();
    const by = (typeof userEmail !== 'undefined' && userEmail) || window.currentUserEmail || null;
    const { error } = await _supabase.from('nops_maint_config').upsert(
      allJobKeys(cjDraft).map(k => ({
        key: JOB_SCOPE_PREFIX + k,
        txt_value: draft[k],
        note: 'Which nurseries this job is done in: pre, main or both. Keyed on '
            + 'Work Maintenance, Settings, Where Each Job Is Done.',
        updated_by: by,
        updated_at: now,
      })).concat((cjDraft.length || customJobs.length) ? [{
        key: CUSTOM_JOBS_KEY,
        txt_value: JSON.stringify(cjDraft),
        note: 'Jobs the office added on Where Each Job Is Done: name, side bar or under which job, quantity source. Priced on Nursery Payroll, Piece Rate.',
        updated_by: by,
        updated_at: now,
      }] : []), { onConflict: 'key' }).then(r => r, e => ({ error: e }));
    if (error) {
      /* A database old enough to have no txt_value refuses the whole write.
         Dropping the column and writing anyway would store eight rows
         saying nothing, so it REFUSES and names the file. */
      alert('Could not save — ' + (error.message || 'try again')
        + (/txt_value/i.test(error.message || '')
          ? '\n\nThis database has no txt_value on nops_maint_config yet. '
            + 'Run shared/RUN_ME_nops_maint_config.sql in the Supabase SQL '
            + 'Editor once, then save again.' : ''));
      return;
    }
    jobScopes = Object.assign({}, draft);
    customJobs = cjDraft.map(j => Object.assign({}, j));
    _cjFeedCrew();
    try { syncCustomSubnav(); } catch (e) { console.warn('[maint] added-job side bar:', e); }
    jobScopeDraft = null;
    jobCustomDraft = null;
    renderJobScopeSetting();
    /* 添加后这里同步增加: the Worker List card gains or loses the row now. */
    try { if (typeof renderJobCrewSetting === 'function') renderJobCrewSetting(); } catch (e) { console.warn('[maint] job crew redraw:', e); }
    /* The side bar does not re-order — every job is in it whatever row it
       is in — but the circles over Worker Activity do move, so a sheet
       left open behind this card is put right before anybody goes back. */
    syncJobNurseries();
  } finally {
    _jsSaving = false;
    if (btn) { btn.disabled = false; btn.textContent = 'Save'; }
  }
}

/* ══ WORKER LIST FOR EACH JOB ═══════════════════════════════════════════
   The office: "I drag the BNN-Worker to PxD part. So the worker activity
   for pxd worker name list will show all BNN worker name."

   A table of the jobs down the side and the nurseries across, and above it
   the Team Board's groups — a section and a role, "BNN · Workers", with how
   many people stand in it today. Dragging a group onto a cell puts every
   one of those people on that job's sheet for that nursery; the × on a
   chip takes the group off. The group is what is stored, never the names,
   so somebody moved on the Team Board moves here with nothing re-keyed.

   A DROP ADDS, where the job board above it MOVES. A job is in one row; a
   group of people can do several jobs, so the same chip goes onto as many
   cells as it is dragged onto.

   A CELL NOBODY HAS KEYED SHOWS ITS OWN NURSERY'S WORKERS, marked as the
   default, because that is what the sheet reads for it — the general
   workers of that nursery, which is every sheet before this existed. Save
   writes a cell left as it stood as DEFAULT rather than as that group, so a
   nursery whose register is still empty keeps the old fallback list.

   IT IS A DRAFT AND ONE SAVE, the shape of the two boards above it. */
let jobCrewDraft = null;         // null = not editing; else { 'BNN:pd': [groups] | null }
let _jcDrag = null;              // the group being dragged
let _jcSaving = false;
/* The groups dragged onto Culling Monitoring on this card, and ONLY those --
   *"不要preset"*. Stored as one nops_maint_config row; the people they stand
   for live in the dated rule, shown by name on the Culling Monitoring card. */
let cullGroups = [];
let cullGroupsDraft = null;
const CULL_GROUPS_KEY = 'cull_monitoring_groups';

/* ── LOADING SEEDLINGS INCENTIVE ─────────────────────────────────────────
   The office: *"Add a Loading Seedlings Incentive below. Qty always link the
   sum of 3 nursery in that month ... it must show at the settings part so I
   able to drag the relevant person in charge"*.

   THE QTY IS NEVER KEYED. It is the month's Loading Seedlings sheet of BNN,
   UNN 1 and UNN 2 added together -- `loadingSeedlingsRows` for each, the
   very rows those three sheets draw, so the figure here cannot disagree with
   the three totals above it. A DO is filed on ONE gang's sheet
   (doLoaderQty), so adding the three counts no DO twice. The Pre Nursery
   loads nothing and is not in it.

   THE PEOPLE ARE GROUPS, LIVE. One nops_maint_config row holds the Team
   Board groups dragged onto it on Worker List for Each Job; who is in a
   group is read off the register on every draw, so somebody moved on the
   Team Board moves here too. Nothing is priced yet: it is the record, and
   whatever the incentive pays per seedling is a Piece Rate question for
   the office. */
const LI_GROUPS_KEY = 'loading_incentive_groups';
const LI_NURSERIES = ['BNN', 'UNN1', 'UNN2'];
let loadingIncGroups = [];
let loadingIncGroupsDraft = null;

function loadingIncentiveQty(m) {
  const per = {};
  let total = 0, waiting = false, err = '';
  LI_NURSERIES.forEach(n => {
    const key = _doPayrollKey(n, m);
    if (_doRecordsErr[key]) err = _doRecordsErr[key];
    if (_doRecordsCache[key] === undefined) { waiting = true; per[n] = null; return; }
    const q = loadingSeedlingsRows(n, m).reduce((s, x) => s + (+x.qty || 0), 0);
    per[n] = q; total += q;
  });
  return { per, total, waiting, err };
}
function loadingIncentivePeople() {
  const seen = new Set(), out = [];
  loadingIncGroups.forEach(g => _jcNames(g).forEach(nm => {
    const k = String(nm).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (seen.has(k)) return;
    seen.add(k); out.push({ name: nm, group: g });
  }));
  return out;
}
function renderLoadingIncentive() {
  const box = document.getElementById('li-section');
  if (!box) return;
  if (_payrollView !== 'loading_seedlings') { box.innerHTML = ''; return; }
  const m = getMonth();
  LI_NURSERIES.forEach(n => {
    const key = _doPayrollKey(n, m);
    if (_doRecordsCache[key] === undefined && !_doRecordsLoading[key]) loadDoRecordsForPayroll(n, m);
  });
  const q = loadingIncentiveQty(m);
  const people = loadingIncentivePeople();
  const fig = (v) => v == null ? '…' : (v ? v.toLocaleString(USAGE_LOCALE) : '—');
  const totalCell = q.waiting ? '…' : fig(q.total);
  const peopleHtml = people.length
    ? people.map(p => `<tr><td class="li-name">${esc(p.name)}</td>
        <td class="li-qty">${totalCell}</td></tr>`).join('')
    : `<tr><td colspan="2" class="li-none">${loadingIncGroups.length
        ? 'Nobody is in the groups dragged onto Loading Seedlings Incentive today.'
        : 'No person in charge yet. Drag a group onto Loading Seedlings Incentive in Settings, Worker List for Each Job.'}</td></tr>`;
  box.innerHTML = `<div class="li-block">
    ${q.err ? `<div class="pay-hint pay-hint-warn">${esc(q.err)}</div>` : ''}
    <div class="card"><div class="tbl-wrap"><table class="sched-table li-tbl">
      <thead>
        <tr><th class="wk-th" colspan="5">Loading Seedlings Incentive — ${esc(m)}</th></tr>
        <tr>${LI_NURSERIES.map(n => `<th>${esc(NURSERY_NAMES[n] || n)}</th>`).join('')}<th colspan="2">Total qty loaded</th></tr>
      </thead>
      <tbody><tr class="li-sum">${LI_NURSERIES.map(n => `<td>${fig(q.per[n])}</td>`).join('')}<td colspan="2"><b>${totalCell}</b></td></tr></tbody>
    </table></div></div>
    <div class="card li-people"><div class="tbl-wrap"><table class="sched-table li-ptbl">
      <thead><tr><th class="li-name">Person in charge</th><th class="li-qty">Qty</th></tr></thead>
      <tbody>${peopleHtml}</tbody>
      ${people.length ? `<tfoot><tr class="jumlah-tr"><td class="li-name">Total</td>
        <td class="li-qty">${q.waiting ? '…' : fig(q.total * people.length)}</td></tr></tfoot>` : ''}
    </table></div></div></div>`;
}

/* The row on Worker List for Each Job. It takes groups like the job rows
   above it and stores them in ONE config row, because the incentive is the
   whole month across three nurseries, not one sheet per nursery. */
function _jcLoadingIncRowHtml(editing) {
  const list = editing && loadingIncGroupsDraft ? loadingIncGroupsDraft : loadingIncGroups;
  const chips = list.length
    ? list.map(g => {
        const names = _jcNames(g);
        const x = editing ? `<button type="button" class="jc-x" title="Take this group off" aria-label="Remove ${esc(_jcGroupLabel(g))}"
           onclick="jcLiRemove('${esc(g)}')">&times;</button>` : '';
        return `<span class="jb-chip jc-chip" title="${esc(names.length ? names.join(', ') : 'Nobody in this group today')}">${esc(_jcGroupLabel(g))}${x}</span>`;
      }).join('')
    : (editing ? `<span class="jc-drop-here">Drag a group here</span>` : '');
  const drop = editing ? ` ondragover="jcDragOver(event)" ondragleave="jsDragLeave(event)" ondrop="jcLiDrop(event)"` : '';
  return `<tr class="jc-li"><th class="jc-job" scope="row">Loading Seedlings Incentive</th>`
    + `<td class="jc-cell" data-cell="loading_incentive"${drop}>${chips}</td></tr>`;
}
function jcLiDrop(ev) {
  ev.preventDefault();
  ev.currentTarget.classList.remove('jb-cell-over');
  const g = _jcDrag;
  _jcDrag = null;
  if (!g || !jobCrewDraft || !loadingIncGroupsDraft) return;
  if (!loadingIncGroupsDraft.includes(g)) loadingIncGroupsDraft.push(g);
  renderJobCrewSetting();
}
function jcLiRemove(g) {
  if (!loadingIncGroupsDraft) return;
  loadingIncGroupsDraft = loadingIncGroupsDraft.filter(x => x !== g);
  renderJobCrewSetting();
}
const JC_SECTION_ORDER = ['PN', 'BNN', 'UNN1', 'UNN2', 'UNE', 'OTHERS'];

/* hyplug_soil is not a side bar entry of its own, so it is named here
   beside the entry that holds it. It still gets its own row and drop. */
const JC_OWN_ROW_JOBS = ['hyplug_soil'];
function _jcJobs() {
  const own = ((window.MJMJobCrew && MJMJobCrew.JOBS) || [])
    .filter(j => PAYROLL_VIEW_KEYS.includes(j) || JC_OWN_ROW_JOBS.includes(j));
  return own.concat(customJobs.map(j => j.key));
}

/* ── THE TWO JOBS WHOSE CREW IS NOT A TEAM BOARD GROUP ───────────────────
   The office counted the sheets on Worker Activity against the rows on
   this card and found two short — *"这一部分少了culling和seed planting
   吧"*. They are right about the count, and the two are left off on
   purpose, which is the half the card never said. **A LIST THAT IS
   QUIETLY SHORT READS AS A LIST WITH A BUG IN IT**, which is the shape
   this file keeps finding, and the proof here is that somebody had to
   ask.

   NEITHER CREW IS A GROUP, and that is why dragging one onto this card
   would be wrong rather than merely unnecessary:

     · **Seed Planting & Hyplug names are KEYED BY HAND**, one list per
       month, on the sheet itself — the office asked for exactly that
       (*"这个月的工人名字需要manual key"*) because the Pre Nursery crew
       is not a section of its own on the register, so there is no group
       to drag. A second way to name them here is two writers and two
       answers, which is the fault this file has a heading about.
     · **Culling Monitoring pays NAMED PEOPLE AT THEIR OWN RATES** — RM 20
       to each of two on every nursery and RM 50 to that nursery's own
       Field Conductor. A group carries no price, so this card cannot
       hold the rule even if it held the names.

   IT IS DERIVED, never a second hand-written list: whatever Worker
   Activity has and `MJMJobCrew.JOBS` does not. A job added to one and
   not the other turns up here by itself rather than going quiet again. */
/* IT IS `payrollViewKeys()`, NEVER THE BARE CONST, and that is the whole of
   what makes this derived at all. Mata Malam was added to the side bar
   through `payrollViewKeys()` — the const is only the first eight — so the
   card went quiet about a sheet that is on Worker Activity, which is the
   silence this list exists to end and which cost somebody a question once
   already. A ninth sheet added the same way turns up here by itself. */
function _jcElsewhere() {
  const own = (window.MJMJobCrew && MJMJobCrew.JOBS) || [];
  return payrollViewKeys().filter(j => !own.includes(j));
}
/* Where a sheet's crew IS set, where it is not set here. Mata Malam's is
   nobody's to set: that sheet is a record of who checked in, read off the
   check-ins themselves, with no tick, no total and nothing paid on it. */
const JC_SET_ELSEWHERE = {
  mata_malam: 'Nobody is picked for this one. The names are whoever checked in, '
            + 'read off Mata Malam itself.'
};

/* ── CULLING MONITORING IS EDITED HERE TOO, through the SAME draft ───────
   The office, over that row: *"culling monitoring也要在这里改"*. A group
   still cannot go on it -- it pays NAMED people at their own rates, and a
   group carries no price -- so the row takes no drop. What it takes is the
   NAMES: the two paid on every nursery and each nursery's own Field
   Conductor, added, removed and swapped right here.

   ONE RULE, ONE WRITER. The row edits `cmDraft`, the draft the Culling
   Monitoring card above edits, and Save hands it to `cmSave` -- so a
   change made here is DATED exactly as one made there: it starts at this
   month, a removal is an end date, and September goes on paying who
   September paid. A second writer of that table would be a second answer
   to who is paid, which is the fault this file has a heading about.

   THE PRICES STAY ABOVE. This card is who does the work; what it pays is
   the card above, and two boxes for one price is two places to disagree.

   `viaJc` on the draft says which card is editing it, so the card above
   reads it as its saved self until Save -- never two Save buttons over
   one change. A draft already open above is left to that card. */
function _jcCullRowHtml() {
  /* GROUP CHIPS, EXACTLY THE ROWS ABOVE, and only what was DRAGGED here --
     *"不要自带名字"*, *"上面的culling monitoring setting那边才会需要show 名字"*,
     *"不要preset"*. The names are on the Culling Monitoring card above; a
     drop here adds a group's people to that card's list, and the cross takes
     them off it again, through the same dated save. */
  const editing = !!(jobCrewDraft && cmDraft && cmDraft.viaJc && cullGroupsDraft);
  const list = editing ? cullGroupsDraft : cullGroups;
  const html = list.map(g => {
    const x = editing ? `<button type="button" class="jc-x" title="Take this group off" aria-label="Remove ${esc(_jcGroupLabel(g))}"
         onclick="jcCullRemove('${esc(g)}')">&times;</button>` : '';
    return `<span class="jb-chip jc-chip" title="${esc(_jcNames(g).join(', ') || 'Nobody in this group today')}">${esc(_jcGroupLabel(g))}${x}</span>`;
  }).join('');
  if (html) return html;
  return editing ? '<span class="jc-drop-here">Drag a group here</span>' : '';
}
/* The Team Board group a name on the rule stands in, matched through the
   claim own resolver (the rule spells names short). Workers last, so an
   Admin or an FC reads as that rather than as general work. */
function _cmGroupOfName(name) {
  const CI = window.MJMCullIncentive;
  if (!window.MJMJobCrew || !name) return '';
  const groups = MJMJobCrew.groupsOnRegister(_registerRows, CREW_OPTS)
    .sort((a, b) => (a.role === 'General Worker') - (b.role === 'General Worker'));
  const k = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  for (const g of groups) {
    const names = MJMJobCrew.rowsOf(_registerRows, g.group, CREW_OPTS)
      .filter(r => r.active !== false).map(r => String(r.full_name).trim());
    if (names.some(n => k(n) === k(name)
        || (CI && CI.resolveName && CI.resolveName(name, [n], x => x).row === n))) return g.group;
  }
  return '';
}
/* The cross takes the group off this row AND its people off the rule
   (the card above), every person that group stands for. */
function jcCullRemove(g) {
  if (!jobCrewDraft || !cmDraft || !cmDraft.viaJc || !cullGroupsDraft) return;
  cullGroupsDraft = cullGroupsDraft.filter(x => x !== g);
  for (let i = cmDraft.people.length - 1; i >= 0; i--) {
    const r = cmDraft.people[i];
    if (r.active === false || _cmGroupOfName(r.name) !== g) continue;
    if (r.id == null) cmDraft.people.splice(i, 1);
    else r.active = false;
  }
  _cmRedraw();
}

/* ── THE DEFAULT IS NOT DRAWN, AND THAT CHANGED WHAT A DROP DOES ─────────
   The card opened with a dashed `BNN · Workers DEFAULT` chip in every cell
   nobody had keyed — what that cell answers today, said on the cell. The
   office looked at eighteen of them and took the lot off in one line:
   *"default的全部不要 我自己drag"*.

   THEY ARE RIGHT ABOUT THE SCREEN. The one question this table is read for
   is WHICH CELLS HAVE BEEN SET, and eighteen identical chips make a table
   nobody has ever touched look completely full — the cells that ARE set
   have to be picked out of a wall of cells that only look set. An empty
   cell answers it at a glance.

   WHAT MUST NOT CHANGE IS WHAT AN UNTOUCHED CELL DOES, and the two are not
   the same sentence. An absent answer is nobody having been asked:
   `jobWorkers` falls back to that nursery's own list for a cell with no
   row, exactly as every sheet did before this card existed. Reading the
   removal as *unkeyed means nobody* would empty six jobs in three
   nurseries, and the claim with them, between the deploy and the office
   finishing eighteen drags. So this is the PAINT and not the rule, and ONE
   LINE under the table says what an empty cell does — a cell that is
   silent about a rule deciding who is paid is the fault this file keeps
   finding.

   TWO THINGS DID MOVE, and both fall out of the chip being gone rather
   than being a second decision:

     · A DROP ONTO AN EMPTY CELL GIVES WHAT WAS DROPPED. It used to add to
       the default, which was honest while the default was a chip sitting
       in the cell and is a lie once the cell is blank. What you see is
       what you get — so dragging UNE onto BNN P & D now REPLACES BNN's own
       workers rather than standing beside them, and keeping both is two
       drags. That is also the office's own first sentence working as
       written: drag BNN Workers onto P & D and the sheet shows exactly
       BNN's workers.
     · A CELL DRAGGED TO EXACTLY ITS OWN NURSERY'S WORKERS IS STORED
       LITERALLY, where it used to serialise as DEFAULT. That was invisible
       while the default was drawn as a chip; with the chip gone it would
       read as the drag being thrown away on the next load.

   THREE EMPTY STATES, THREE APPEARANCES, because two of them are opposite
   answers and a blank cell cannot stand for both: nothing dragged (the
   sheet is unchanged), every chip taken off (nobody), and a job whose
   default is everybody (the sentence below). */

/* ── A JOB WHOSE DEFAULT IS NOT A GROUP ──────────────────────────────────
   Every other job falls back to its own nursery's General Workers, which
   is what its sheet drew before this card existed. SEED PLANTING CANNOT:
   the office said it plainly — *"pre nursery 是没有工人的"* — and the Team
   Board bears them out, PN carrying one Field Conductor and no Workers at
   all. A `PN · Workers` chip there would have been a default standing for
   nobody.

   What it falls back to is what its dropdown has always offered: EVERYBODY
   on the register. So an EMPTIED cell here saves as DEFAULT rather than as
   `''`, which is deliberately NOT the other six's answer: nobody on this
   job is a dropdown with nothing in it, which is a sheet that cannot be
   used, and the office drags to NARROW the list rather than to close it. */
const JC_ANY_DEFAULT = {
  seed_planting: 'Everybody on the register — drag a group to narrow it',
  hyplug_soil:   'Everybody on the register — drag a group to narrow it',
};
function _jcSectionName(s) { return MAINT_NURSERIES.includes(s) ? nurseryShort(s) : s; }
function _jcGroupLabel(g) {
  const p = MJMJobCrew.splitGroup(g);
  return p ? `${_jcSectionName(p.section)} · ${MJMJobCrew.roleLabel(p.role)}` : g;
}
/* The names a group stands for TODAY, for the hover. */
function _jcNames(g) {
  return MJMJobCrew.rowsOf(_registerRows, g, CREW_OPTS)
    .filter(r => r.active !== false).map(r => String(r.full_name).trim())
    .sort((a, b) => a.localeCompare(b));
}
function _jcState() {
  const out = {};
  MAINT_NURSERIES.forEach(n => _jcJobs().forEach(j => {
    const keyed = jobCrewKeyed(n, j);
    out[`${n}:${j}`] = keyed ? keyed.slice() : null;     // null = default
  }));
  return out;
}

/* ── THE TABLE HAS NO NURSERY COLUMNS, BECAUSE THE CHIP IS THE NURSERY ────
   It was a column per nursery and a cell per (nursery, job), and the office
   took the columns off in one line: *"我上面已经有PN BNN UNN1 UNN2的分类了
   底下不需要再分"*.

   **THEY ARE RIGHT, AND IT IS THE SAME ANSWER TWICE.** The palette above is
   already laid out section by section, and every chip is SPELLED with its
   section — `BNN · Workers`. So a BNN column holding a chip that says BNN
   says nothing a reader did not already have, and it cost thirty-two cells,
   nearly all of them empty, to say it.

   SO THE DROP WORKS THE NURSERY OUT OF THE GROUP. `BNN · Workers` dropped
   on P & D is keyed against BNN and nowhere else, which is exactly what
   dropping it in the BNN column did.

   A GROUP FROM A SECTION THAT IS NOT ONE OF THE JOB'S OWN NURSERIES — UNE
   or OTHERS, or any of them on a Pre Nursery job — has no sheet of its own
   to land on, so it goes on EVERY nursery that job is done in. That is the
   crew that comes over to help, and it is what already makes Seed Planting
   work: BNN, UNN 1 and UNN 2 Workers dropped on a PN-only job all land on
   PN. Dropping such a chip on NOTHING instead would be a chip sitting on
   the card doing nothing, which is the fault this file keeps finding.

   **WHAT IT COSTS, and it is named rather than buried:** the column used to
   let the office put UNE on BNN's P & D and on neither of the other two.
   One cell cannot say that, so UNE now goes on all three. An offered column
   nobody ticks is paid nothing — the ticks are what the claim reads — which
   is what makes the looser answer safe. The day they want it narrowed, the
   answer is a nursery on the CHIP and not a column back on the table.

   THE STORAGE DID NOT MOVE. It is still one `nops_maint_config` row per
   nursery per job, so `jobWorkers`, the claim and every saved answer are
   exactly as they were; only the card's drawing and its drag changed. */
function _jcTargets(job, g) {
  const on = jobNurseries(job);
  const p = MJMJobCrew.splitGroup(g);
  return on.includes(p ? p.section : '') ? [p.section] : on.slice();
}

/* What the ONE cell shows: every group keyed against any of the job's own
   nurseries, each named once. `keyed` is what tells an untouched row from
   one somebody emptied — the two are both an empty cell and only one of
   them pays nobody. */
function _jcRowGroups(state, job) {
  const seen = {}, list = [];
  let keyed = false;
  jobNurseries(job).forEach(n => {
    const k = state[`${n}:${job}`];
    if (!k) return;
    keyed = true;
    k.forEach(g => { if (!seen[g]) { seen[g] = 1; list.push(g); } });
  });
  return { list, keyed };
}

function _jcChipHtml(g, opts) {
  const names = _jcNames(g);
  const tip = names.length ? names.join(', ') : 'Nobody in this group today';
  const cls = 'jb-chip jc-chip';
  const drag = opts.palette && opts.editing
    ? ` draggable="true" ondragstart="jcDragStart(event,'${esc(g)}')" ondragend="jcDragEnd(event)"` : '';
  const x = opts.removable
    ? `<button type="button" class="jc-x" title="Take this group off" aria-label="Remove ${esc(_jcGroupLabel(g))}"
         onclick="jcRemove('${esc(opts.job)}','${esc(g)}')">&times;</button>` : '';
  /* NO COUNT AFTER THE NAME — the office took it off (*"名字后面的人数也不
     用"*). It said how many people a group stands for TODAY, which is a
     figure that moves with the register and is not what somebody dragging
     is choosing. The NAMES are still on the hover, which is where a
     question about who is in a group is actually answered. */
  return `<span class="${cls}" title="${esc(tip)}"${drag}>${esc(_jcGroupLabel(g))}${x}</span>`;
}

function renderJobCrewSetting() {
  const box = document.getElementById('jc-set-body');
  if (!box || !window.MJMJobCrew) return;
  const corner = document.getElementById('jc-set-corner');
  const editing = !!jobCrewDraft;
  const state = editing ? jobCrewDraft : _jcState();
  const jobs = _jcJobs();

  const groups = MJMJobCrew.groupsOnRegister(_registerRows, CREW_OPTS).sort((a, b) => {
    const ia = JC_SECTION_ORDER.indexOf(a.section), ib = JC_SECTION_ORDER.indexOf(b.section);
    return ((ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)) || a.section.localeCompare(b.section);
  });
  const bySec = {};
  groups.forEach(g => { (bySec[g.section] ||= []).push(g.group); });
  const palette = Object.keys(bySec).length
    ? Object.keys(bySec).map(s => `<div class="jc-pal-sec"><span class="jc-pal-h">${esc(_jcSectionName(s))}</span>
        ${bySec[s].map(g => _jcChipHtml(g, { palette: true, editing })).join('')}</div>`).join('')
    : `<span class="jb-none">${_linkErr ? 'The Team Board could not be read — every sheet keeps its own nursery workers.' : 'Nobody is on the Team Board yet.'}</span>`;

  const head = `<tr><th class="jc-job">Job</th><th>Who does it</th></tr>`;
  const body = jobs.map(j => {
    const row = _jcRowGroups(state, j);
    /* THREE EMPTY STATES AND THEY ARE NOT ONE. Nothing dragged leaves the
       sheets exactly as they were; every chip taken off is NOBODY; and a
       job whose default is everybody says so on the cell, being the only
       row in the table whose fallback is not the line underneath it. Drawn
       alike, the first two would be one blank cell standing for a sheet
       that works and a sheet that pays nobody. */
    let chips;
    if (row.list.length) chips = row.list.map(g => _jcChipHtml(g, { removable: editing, job: j })).join('');
    else if (JC_ANY_DEFAULT[j]) chips = `<span class="jb-none jc-any">${esc(JC_ANY_DEFAULT[j])}</span>`;
    else if (!row.keyed) chips = editing ? `<span class="jc-drop-here">Drag a group here</span>` : '';
    else chips = `<span class="jb-none">Nobody</span>`;
    const drop = editing
      ? ` ondragover="jcDragOver(event)" ondragleave="jsDragLeave(event)" ondrop="jcDrop(event,'${esc(j)}')"` : '';
    return `<tr><th class="jc-job" scope="row">${esc(jobLabel(j))}</th>`
      + `<td class="jc-cell" data-cell="${esc(j)}"${drop}>${chips}</td></tr>`;
  }).join('');

  /* A job whose crew is set somewhere else says so where the groups would
     be, and takes no drop — a row that merely LOOKS different while still
     taking a group would write a crew nothing reads. */
  const elsewhere = _jcElsewhere().map(j =>
    `<tr class="jc-elsewhere${j === 'cull_incentive' ? ' jc-cull' : ''}"><th class="jc-job" scope="row">${esc(jobLabel(j))}</th>`
    + `<td${j !== 'cull_incentive' ? ''
         : editing && cmDraft && cmDraft.viaJc
         ? ` class="jc-cell jc-cm-drop" ondragover="jcDragOver(event)" ondragleave="jsDragLeave(event)" ondrop="jcCullDrop(event)"`
         : ' class="jc-cell"'}>${j === 'cull_incentive' ? _jcCullRowHtml()
         : esc(JC_SET_ELSEWHERE[j] || 'The crew for this job is set outside this card.')}</td>`
    + `</tr>`).join('');

  box.innerHTML = `<div class="jc-pal${editing ? ' jc-pal-live' : ''}">${palette}</div>
    <div class="tbl-wrap jc-wrap"><table class="jc-tbl"><thead>${head}</thead>`
    + `<tbody>${body}${_jcLoadingIncRowHtml(editing)}${elsewhere}</tbody></table></div>`
    /* SAID ONCE, NOT EIGHTEEN TIMES. The default chips were this sentence
       written into every cell, which is what the office took off. It still
       has to be said somewhere: an empty cell and a cell reading Nobody
       look near enough alike, and one of them pays nobody. */
    + `<div class="jb-note jc-empty-note">A cell with nothing in it is <b>unchanged</b> —
         that job keeps the list its sheet has always used. A cell reading
         <b>Nobody</b> is an answer.</div>`
    + (editing
      ? `<div class="jb-note">Drag a group from the Team Board above onto a job. Its
           people become that job&rsquo;s columns on Worker Activity, and the salary
           claim pays the same list. <b>The group says which nursery</b> —
           ${esc(_jcSectionName('BNN'))}&nbsp;&middot;&nbsp;Workers goes on
           ${esc(_jcSectionName('BNN'))}&rsquo;s sheet. A group from anywhere else
           goes on every nursery that job is done in. A drop gives the cell exactly
           what was dropped, so to keep a nursery&rsquo;s own workers as well, drag
           those too.</div>
         <div class="lst-foot">
           <button class="btn" onclick="jcCancel()">Cancel</button>
           <button class="btn btn-primary" id="jc-save-btn" onclick="jcSave()">Save</button>
         </div>`
      : '');
  if (corner) {
    corner.innerHTML = editing || !mayDo('set_crew') ? ''
      : `<button class="btn btn-sm cm-set-open" onclick="jcEdit()">&#9998; Edit</button>`;
  }
  /* The rule, the register and the stored groups arrive in no fixed order,
     so the follow is asked again whenever this card draws; it does its work
     once, when all three are in hand. */
  _cullFollowGroups();
}

function jcEdit() {
  if (!maySetting()) return;
  jobCrewDraft = _jcState();
  cullGroupsDraft = cullGroups.slice();
  loadingIncGroupsDraft = loadingIncGroups.slice();
  /* Culling Monitoring's names open with the rest, unless the card above
     is already editing them. Only a keyed rule can be: the built-in list
     has no rows to date a change against. */
  _jcOpenCullDraft();
  renderJobCrewSetting();
  /* THE RULE MAY NOT HAVE BEEN READ YET. Edit pressed before the read
     lands found the built-in list and opened nothing, so the row stayed
     read-only for the whole edit. Ask, and open the names once it answers. */
  const CI = window.MJMCullIncentive;
  if (!cmDraft && CI && CI.loadRule && _supabase) {
    CI.loadRule(_supabase, cmMonth()).then(() => {
      if (jobCrewDraft && _jcOpenCullDraft()) renderJobCrewSetting();
    }, () => {});
  }
}
function _jcOpenCullDraft() {
  const CI = window.MJMCullIncentive;
  if (cmDraft || !CI || !CI.ruleSource || CI.ruleSource() !== 'office') return false;
  /* The names on that row ARE the culling rule, so Worker List for Each Job
     opens them only for somebody who may change the rule. */
  if (!mayDo('set_cull_rule')) return false;
  _cmOpenDraft(true);
  renderCullMonitoringSetting();
  return true;
}
function jcCancel() {
  jobCrewDraft = null;
  cullGroupsDraft = null;
  loadingIncGroupsDraft = null;
  if (cmDraft && cmDraft.viaJc) { cmDraft = null; renderCullMonitoringSetting(); }
  renderJobCrewSetting();
}

function jcDragStart(ev, g) {
  if (!jobCrewDraft) { ev.preventDefault(); return; }
  _jcDrag = g;
  ev.dataTransfer.effectAllowed = 'copy';
  try { ev.dataTransfer.setData('text/plain', g); } catch (_) {}
  ev.currentTarget.classList.add('jb-chip-drag');
}
function jcDragEnd(ev) {
  if (ev && ev.currentTarget) ev.currentTarget.classList.remove('jb-chip-drag');
  _jcDrag = null;
  document.querySelectorAll('.jb-cell-over').forEach(el => el.classList.remove('jb-cell-over'));
}
function jcDragOver(ev) {
  if (!_jcDrag) return;
  ev.preventDefault();
  ev.dataTransfer.dropEffect = 'copy';
  ev.currentTarget.classList.add('jb-cell-over');
}
function jcDrop(ev, job) {
  ev.preventDefault();
  ev.currentTarget.classList.remove('jb-cell-over');
  const g = _jcDrag;
  _jcDrag = null;
  if (!g || !jobCrewDraft) return;
  /* The group says which nursery, so one drop can key more than one cell —
     see _jcTargets. FROM NOTHING, never from the default: the default is
     not drawn any more, so adding to it would put a group on a sheet
     nobody dropped one on. */
  _jcTargets(job, g).forEach(n => {
    const cell = `${n}:${job}`;
    if (!(cell in jobCrewDraft)) return;
    const list = (jobCrewDraft[cell] || []).slice();
    if (list.includes(g)) return;               // already on it
    list.push(g);
    jobCrewDraft[cell] = list;
  });
  renderJobCrewSetting();
}
/* ── A GROUP DROPPED ON CULLING MONITORING IS ITS PEOPLE, BY NAME ───────
   *"我drag admin and FC过去culling monitoring 这里就会出现他们的名字"*. The
   rule pays NAMED people, so a drop does not store the group: it reads who
   is in it TODAY and adds each name to the draft, exactly as + Add would.
   An FC group goes on the Field Conductor list for ITS OWN nursery (the
   section the group says); any other group -- Admin -- goes on the list
   paid on every nursery. A name already on that list is not added twice,
   and nothing is written until Save, which is the dated `cmSave`. */
function jcCullDrop(ev) {
  ev.preventDefault();
  ev.currentTarget.classList.remove('jb-cell-over');
  const g = _jcDrag;
  _jcDrag = null;
  if (!g || !jobCrewDraft || !cmDraft || !cmDraft.viaJc || !cullGroupsDraft) return;
  const p = MJMJobCrew.splitGroup(g);
  if (!p) return;
  if (!cullGroupsDraft.includes(g)) cullGroupsDraft.push(g);
  _cullAddGroupPeople(g);
  _cmRedraw();
}
/* Put every person standing in group g today onto the draft, once. FC
   goes on the Field Conductor list for its own nursery; anything else on
   the every-nursery list. Answers how many it added. */
function _cullAddGroupPeople(g) {
  const p = MJMJobCrew.splitGroup(g);
  if (!p || !cmDraft) return 0;
  const CI = window.MJMCullIncentive;
  const kind = p.role === 'Field Conductor' ? 'fc' : 'admin';
  const nursery = kind === 'fc' ? ((CI.sectionOf && CI.sectionOf(p.section)) || p.section) : '';
  const k = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  /* Already on that list is asked through the CLAIM own resolver, because
     the rule spells a name short (Florence) where the register spells it
     out -- a plain compare would put her on twice. */
  const on = cmDraft.people
    .filter(r => r.kind === kind && r.active !== false && (kind !== 'fc' || k(r.nursery) === k(nursery)));
  const already = (nm) => on.some(r => k(r.name) === k(nm)
    || (CI.resolveName && CI.resolveName(r.name, [nm], x => x).row === nm));
  let added = 0;
  _jcNames(g).forEach(nm => {
    if (already(nm)) return;
    on.push({ name: nm });
    cmDraft.people.push({ id: null, kind, name: nm, workerId: _cmWorkerId(nm), nursery, active: true });
    added++;
  });
  return added;
}

/* ── THE GROUP IS FOLLOWED, NOT COPIED ONCE ──────────────────────────────
   The office moved Surnano into Admin on the Team Board and the Culling
   Monitoring card did not move: a drop copied the group's people onto the
   rule on the day it was made and never looked again. *"如果worker namelist
   那边drag了上面的部分也会改"* -- the group dragged here IS the answer, so
   somebody who joins it later joins the rule too.

   So once the rule, the register and the stored groups are all in hand,
   anybody now standing in a dragged group who is not on the rule is
   ADDED, through the same dated cmSave (from this month). It only ever
   ADDS: taking somebody off moves money, and that stays a press (the
   cross on the group here, or Remove on the card above). Once per page
   load, never under an open edit, and only for a login that may edit the
   setting. */
let _cullFollowed = false;
async function _cullFollowGroups() {
  const CI = window.MJMCullIncentive;
  if (_cullFollowed || cmDraft || jobCrewDraft || !cullGroups.length) return;
  if (!CI || !CI.ruleSource || CI.ruleSource() !== 'office' || !mayDo('set_cull_rule')) return;
  if (!Array.isArray(_registerRows) || !_registerRows.length || !window.MJMJobCrew) return;
  _cullFollowed = true;
  _cmOpenDraft(true);
  let added = 0;
  cullGroups.forEach(g => { added += _cullAddGroupPeople(g); });
  /* AND IT TAKES OFF, which it did not for a day -- *"我把surnano和amri拿掉
     了 为什么还在"*, *"这个东西是live的 但是不影响前面的月份"*. Somebody no
     longer standing in any dragged group of their kind leaves the rule, and
     the save ENDS them at this month, so every month before it goes on
     paying who it paid. Asked per KIND: the Field Conductor list is only
     followed once an FC group has been dragged, and the every-nursery list
     once any other group has, so a list nobody has dragged for is left as
     it stands rather than emptied. */
  const k = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const want = { admin: [], fc: [] };
  const kinds = new Set();
  cullGroups.forEach(g => {
    const p = MJMJobCrew.splitGroup(g);
    if (!p) return;
    const kind = p.role === 'Field Conductor' ? 'fc' : 'admin';
    const nursery = kind === 'fc' ? ((CI.sectionOf && CI.sectionOf(p.section)) || p.section) : '';
    kinds.add(kind);
    _jcNames(g).forEach(nm => want[kind].push({ name: nm, nursery }));
  });
  const stays = (r) => want[r.kind].some(w => (r.kind !== 'fc' || k(w.nursery) === k(r.nursery))
    && (k(w.name) === k(r.name) || (CI.resolveName && CI.resolveName(r.name, [w.name], x => x).row === w.name)));
  let removed = 0;
  for (let i = cmDraft.people.length - 1; i >= 0; i--) {
    const r = cmDraft.people[i];
    if (r.active === false || !kinds.has(r.kind) || stays(r)) continue;
    if (r.id == null) cmDraft.people.splice(i, 1); else r.active = false;
    removed++;
  }
  if (!added && !removed) { cmDraft = null; return; }
  await cmSave();
  if (cmDraft && cmDraft.viaJc) { cmDraft = null; _cmRedraw(); }
}

/* OFF EVERY NURSERY IT IS ON, never only the one the chip was drawn from:
   the row shows one chip per group however many cells hold it, so a × that
   cleared one of them would leave a chip on screen that looks removed and
   a sheet that still has those people. */
function jcRemove(job, g) {
  if (!jobCrewDraft) return;
  jobNurseries(job).forEach(n => {
    const cell = `${n}:${job}`;
    if (!jobCrewDraft[cell]) return;
    jobCrewDraft[cell] = jobCrewDraft[cell].filter(x => x !== g);
  });
  renderJobCrewSetting();
}

/* One nops_maint_config row per nursery per job. A cell NOBODY DRAGGED INTO
   is written as DEFAULT — the same answer as no row at all — so its sheet
   goes on taking that nursery's old fallback list, which is what makes
   pressing Save on a table full of empty cells change nothing.

   A cell dragged to exactly that nursery's own Workers is NOT folded back
   into DEFAULT. It used to be, which was invisible while the default was
   drawn as a chip and would now read as the drag being thrown away. The
   one emptied cell that still saves as DEFAULT is a job whose default is
   everybody, for the reason written above JC_ANY_DEFAULT.

   The permission is asked again at the write. */
async function jcSave() {
  if (!jobCrewDraft || _jcSaving) return;
  if (!maySetting()) { alert('Setting is not open to you.'); return; }
  if (!_supabase) { alert('Not signed in — nothing was saved.'); return; }
  const draft = jobCrewDraft;
  const btn = document.getElementById('jc-save-btn');
  _jcSaving = true;
  if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
  try {
    /* Culling Monitoring FIRST, through its own writer: a refusal there
       (nobody left on either list, a write the database would not take)
       keeps both drafts on screen, rather than saving half of one press. */
    if (cmDraft && cmDraft.viaJc && !(await cmSave())) return;
    const now = new Date().toISOString();
    const next = {};
    const rows = Object.keys(draft).map(cell => {
      const [n, j] = cell.split(':');
      const list = draft[cell];
      const isDef = !list || (!!JC_ANY_DEFAULT[j] && !list.length);
      if (!isDef) next[cell] = MJMJobCrew.parse(list.join(','));
      return {
        key: MJMJobCrew.configKey(n, j),
        txt_value: isDef ? MJMJobCrew.DEFAULT : MJMJobCrew.serialise(list),
        note: 'Who is on this job in this nursery: Team Board groups (section|role). '
            + 'Keyed on Work Maintenance, Settings, Worker List for Each Job.',
        updated_by: (typeof userEmail !== 'undefined' && userEmail) || null,
        updated_at: now,
      };
    });
    if (cullGroupsDraft) rows.push({ key: CULL_GROUPS_KEY, txt_value: cullGroupsDraft.join(','),
      note: 'Team Board groups dragged onto Culling Monitoring on Worker List for Each Job. '
          + 'The people are in the dated Culling Monitoring rule.',
      updated_by: (typeof userEmail !== 'undefined' && userEmail) || null, updated_at: now });
    if (loadingIncGroupsDraft) rows.push({ key: LI_GROUPS_KEY, txt_value: loadingIncGroupsDraft.join(','),
      note: 'Team Board groups dragged onto Loading Seedlings Incentive on Worker List for Each Job. '
          + 'Their people are the persons in charge listed under the Loading Seedlings sheet.',
      updated_by: (typeof userEmail !== 'undefined' && userEmail) || null, updated_at: now });
    const { error } = await _supabase.from('nops_maint_config')
      .upsert(rows, { onConflict: 'key' }).then(r => r, e => ({ error: e }));
    if (error) {
      alert('Could not save — ' + (error.message || 'try again')
        + (/txt_value/i.test(error.message || '')
          ? '\n\nThis database has no txt_value on nops_maint_config yet. '
            + 'Run shared/RUN_ME_nops_maint_config.sql in the Supabase SQL '
            + 'Editor once, then save again.' : ''));
      return;
    }
    jobCrews = next;
    if (cullGroupsDraft) cullGroups = cullGroupsDraft.slice();
    cullGroupsDraft = null;
    if (loadingIncGroupsDraft) loadingIncGroups = loadingIncGroupsDraft.slice();
    loadingIncGroupsDraft = null;
    try { renderLoadingIncentive(); } catch (_) {}
    jobCrewDraft = null;
    renderJobCrewSetting();
  } finally {
    _jcSaving = false;
    if (btn) { btn.disabled = false; btn.textContent = 'Save'; }
  }
}

/* ══ WHAT MOVES CULLING MONITORING ══════════════════════════════════════
   The office asked for the things that can affect it to be on Settings, and
   the reason is that NOT ONE of them was on a screen anywhere: the target
   of 15 days, the two names paid on every nursery, and the three Field
   Conductors paid on their own.

   THE LIVE RULE, NEVER A SECOND COPY. Every figure here is read off
   `MJMCullIncentive` — a card restating RM 20 and 15 days is a card that
   goes on saying so the day somebody changes them, which is the drift this
   codebase keeps finding.

   IT IS THE KEYING AND NOTHING ELSE. It carried a six-row reference table
   underneath — which plots are asked about, which nursery a plot is in, how
   PALMS times it, a -R plot, by hand, Checked — and the office read it and
   said in one line: 这里不用show. They are right about what a settings card
   is for: every one of those six is a rule in the code with a heading of its
   own in CLAUDE.md, not a lever anybody keys, and a table of six things
   nobody can change sitting under the two boxes they CAN is six rows that
   have to be read past every time. The explanation of them stays where an
   explanation belongs, which is here and in CLAUDE.md. */

/* THE CARD HAS TO READ THE RULE ITSELF, and not reading it was the whole
   of why the office could not key anything. `loadRule` was called in ONE
   place — `_loadCullIncentive`, which runs when the Culling Monitoring
   sub-tab of Worker Activity is opened — so a person who went straight to
   Settings had a card drawn over a rule nobody had fetched. `ruleSource()`
   答 'built-in', which is what that answer MEANS: nobody asked. The card
   then drew the list compiled into the file (short names: Florence, Akbar),
   put a red banner over it telling them to run a file they had already run,
   and offered NO EDIT BUTTON. 为什么改不到 — because the one screen the rule
   is keyed on was the one screen that never read it.

   SO THE READ BELONGS WITH THE DRAW. It draws at once off whatever is in
   hand, asks the database, and draws again. Two draws rather than an empty
   card while it waits: the figures are what somebody opened this for, and
   a blank where a rate belongs reads as a rate of nothing.

   `_cmRuleAsked` is per month and stops it asking on every tab switch; it
   is cleared on a save, which re-reads anyway. A FAILED read does not set
   it — a card that gave up for good over one refusal is a card that stays
   wrong until the page is reloaded. */
let _cmRuleAsked = '';
/* THE CORNER HOLDS EDIT, and it is drawn by the same call as the body.
   Two rules it has to keep, and both are why it is not simply written into
   the markup:

   IT IS OFFERED ONLY ONCE THE RULE HAS BEEN READ. A button in the page is
   on screen before the answer is in, over a list nothing can save — and
   `cmEdit` would refuse it with an alert, which is a button that looks
   live and is not.

   AND IT IS EMPTY WHILE EDITING. Cancel and Save are the pair at the foot;
   an Edit still sitting in the corner over an open form is a third button
   for a state that has no third thing to do. */
function _cmCornerHtml() {
  const CI = window.MJMCullIncentive;
  const src = CI && CI.ruleSource ? CI.ruleSource() : 'built-in';
  if (cmDraft || src !== 'office' || !mayDo('set_cull_rule')) return '';
  return `<button class="btn btn-sm cm-set-open" onclick="cmEdit()">&#9998; Edit</button>`;
}

function renderCullMonitoringSetting() {
  const box = document.getElementById('cm-set-body');
  if (!box) return;
  const corner = document.getElementById('cm-set-corner');
  /* A CARD THAT CANNOT READ THE RULE SAYS SO, and does not leave the last
     figures it managed to draw sitting there. Stale rates on a card whose
     whole claim is that it shows the live ones is the worst thing it could
     do — worse than being empty, because it looks answered. The corner is
     cleared on that route too: an Edit button over a card that could not
     say what it is set to is the worst button on the page. */
  try {
    box.innerHTML = _cmSettingHtml();
    if (corner) corner.innerHTML = _cmCornerHtml();
  }
  catch (e) {
    console.warn('[maint] Culling Monitoring settings card:', e);
    box.innerHTML = '<div class="set-empty">The Culling Monitoring rule could not be read, '
      + 'so this card cannot say what it is set to. Reload the page — and until it does, '
      + 'do not take the last figures you saw here as current.</div>';
    if (corner) corner.innerHTML = '';
  }
  const CI = window.MJMCullIncentive;
  const M = cmMonth();
  /* Never while EDITING: a read landing under a half-keyed draft would
     redraw the card and throw away what somebody had typed. */
  if (cmDraft || !CI || !CI.loadRule || !_supabase || _cmRuleAsked === M) return;
  _cmRuleAsked = M;
  CI.loadRule(_supabase, M).then(
    (r) => { if (!cmDraft) { renderCullMonitoringSetting(); renderJobCrewSetting(); _cullFollowGroups(); }
             if (!(r && r.ready)) _cmRuleAsked = ''; },
    (e) => { console.warn('[maint] Culling Monitoring rule not read:', e); _cmRuleAsked = ''; });
}

/* ══ EDITING THE RULE ═══════════════════════════════════════════════════
   The office asked for it keyed rather than fixed in the code: add and
   remove the admins, change either price, change a Field Conductor, and
   more than one Field Conductor where a nursery has more than one.

   ONE DRAFT, ONE SAVE, the same shape as the three blocks above it on this
   page. Both prices and both lists are one decision — saving half of a rule
   is not a thing anybody means to do.

   REMOVE IS A RECORD AND NEVER A DELETE. `active` goes false and the row
   stays, so there is a way back and a trail of what the rule has been. It
   matters more here than usual, because Checked does NOT freeze who is paid
   or the rate: a rule edited today re-prices a month already agreed. The
   card says that where it is edited. */
let cmDraft = null;        // null = not editing
const _cmRateLive = { admin: null, fc: null };

function _cmMoney(rm) {
  return 'RM ' + (Number(rm) || 0).toLocaleString('en-MY',
    { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
/* The rate the RULE is actually using, read off the people it loaded rather
   than kept a second time: one of them carries it, and a copy here is a
   figure that goes stale the moment somebody saves. */
function _cmRate(kind) {
  const CI = window.MJMCullIncentive;
  /* The target is PALMS's and is read live off it, not off a person. */
  if (kind === 'target') return CI ? CI.TARGET_DAYS : 15;
  const list = kind === 'admin' ? CI.RULE.everyPlot : CI.RULE.ownNursery;
  if (list && list.length) return Number(list[0].rm) || 0;
  return _cmRateLive[kind] != null ? _cmRateLive[kind] : (kind === 'admin' ? 20 : 50);
}

/* The register's own names, which is what the dropdown offers. A worker is
   the register ROW, so a name keyed by hand that the register cannot place
   is money leaving the claim with nothing saying it had gone. */
function cmRegisterRows() {
  /* `_registerRows` is the WHOLE register as read, which is what this needs:
     `workers` on this page is the resolved per-nursery tick lists, and a
     Field Conductor is not on anybody's tick list. */
  return (Array.isArray(_registerRows) ? _registerRows : [])
    .filter(w => w && w.full_name && w.active !== false);
}
function _cmWorkerId(name) {
  const ws = cmRegisterRows();
  const CI = window.MJMCullIncentive;
  /* The claim's own resolver, so the id stored is the row the claim pays.
     A name two rows both claim resolves to NEITHER -- picking one moves
     somebody money that is not theirs. */
  const m = CI && CI.resolveName ? CI.resolveName(name, ws) : { row: null };
  return m.row ? m.row.id : null;
}

function cmEdit() {
  const CI = window.MJMCullIncentive;
  if (!CI || (CI.ruleSource && CI.ruleSource() !== 'office')) {
    /* Names the DATED file, which is the one that is run now -- the earlier
       undated one was superseded and pointing at it is how somebody comes to
       run the wrong half. */
    alert('This is the list built into the system, so there is nothing keyed to change.\n\n'
        + 'Run shared/RUN_ME_cull_monitoring_rule_dated.sql once in Supabase and it becomes '
        + 'editable, seeded with exactly what is on screen.');
    return;
  }
  /* `was*` and `from` ride on the draft so the save can tell what actually
     MOVED, and whether the row it is moving was ever in force in an earlier
     month. A name swapped on a row that started in January is January's
     conductor being replaced, and January has to keep him. */
  _cmOpenDraft(false);
  renderCullMonitoringSetting();
  renderJobCrewSetting();
}
/* The draft, opened from either card. `viaJc` says which card edits it. */
function _cmOpenDraft(viaJc) {
  const CI = window.MJMCullIncentive;
  const take = (p, kind, nursery) => ({ id: p.id, kind, nursery,
    name: p.name, workerId: p.workerId, from: p.from || '', active: true,
    wasName: p.name, wasNursery: nursery });
  cmDraft = { viaJc: !!viaJc,
    rate: { admin: _cmRate('admin'), fc: _cmRate('fc'), target: _cmRate('target') },
    people: (CI.RULE.everyPlot || []).map(p => take(p, 'admin', ''))
      .concat((CI.RULE.ownNursery || []).map(p => take(p, 'fc', p.nursery)))
  };
}
function _cmRedraw() { renderCullMonitoringSetting(); renderJobCrewSetting(); }
function cmCancel() { cmDraft = null; _cmRedraw(); }
function cmSetRate(kind, v) { if (cmDraft) cmDraft.rate[kind] = v === '' ? '' : Number(v); }

/* THE MONTH AN EDIT STARTS FROM. Settings carries no month picker — it is
   the one panel that is not about a month — so an edit starts from the one
   it is being made in. */
function cmMonth() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
const _CM_MONTHS = ['January','February','March','April','May','June','July',
                    'August','September','October','November','December'];
function _cmMonthName(ym) {
  const [y, m] = String(ym || cmMonth()).split('-');
  return (_CM_MONTHS[Number(m) - 1] || m) + ' ' + y;
}

async function cmSave() {
  if (!cmDraft) return true;
  const d = cmDraft, M = cmMonth();
  /* A target of nought or less is every plot off the incentive at once, and
     it is not a number anybody means to key. */
  if (!(Number(d.rate.target) >= 1)) {
    alert('The target has to be at least 1 day.\n\n'
        + 'A target of nought would take every plot off Culling Monitoring.');
    return false;
  }
  /* A rule with nobody on it pays nobody, and it is the one save somebody
     makes by accident -- the last Remove on a block. Said, and refused. */
  const liveOf = (k) => d.people.filter(r => r.kind === k && r.active !== false);
  if (!liveOf('admin').length && !liveOf('fc').length) {
    alert('Nobody is on either list, so this would pay nobody at all.\n\n'
        + 'Add somebody, or press Cancel.');
    return false;
  }
  const btn = document.getElementById('cm-save');
  const was = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = 'Saving…'; }
  try {
    const who = (typeof userEmail !== 'undefined' && userEmail) || '';
    const CI = window.MJMCullIncentive;
    const T = { rate: 'nops_cull_monitoring_rate', people: 'nops_cull_monitoring_people' };
    const run = async (q) => { const r = await q; if (r.error) throw r.error; return r; };

    /* ── THE PRICE ────────────────────────────────────────────────────
       A price is not corrected, it is SUPERSEDED: a new row dated this
       month, so every month before it goes on reading the one before.
       Changing it twice in one month edits this month's row rather than
       stacking two, because the second is not a different decision — it is
       the same one, keyed again. */
    const rates = (CI.ruleRates && CI.ruleRates()) || [];
    for (const k of ['target']) {
      const now = Number(d.rate[k]);
      if (now === Number(_cmRate(k))) continue;                 // nothing changed
      const mine = rates.find(r => r.kind === k && String(r.from_month) === M);
      if (mine) await run(_supabase.from(T.rate)
        .update({ rm: now, updated_by: who, updated_at: new Date().toISOString() }).eq('id', mine.id));
      else await run(_supabase.from(T.rate)
        .insert({ kind: k, from_month: M, rm: now, updated_by: who }));
    }

    /* ── THE PEOPLE ──────────────────────────────────────────────────
       Every change is dated the same way. A row that STARTED this month was
       never in force anywhere earlier, so it is simply corrected or
       deleted; one that started before is ENDED at this month and a new row
       takes over — which is what keeps September naming September's
       conductor. */
    const startedThisMonth = (p) => String(p.from || '') === M;
    const end = (id) => run(_supabase.from(T.people).update({ until_month: M }).eq('id', id));
    const add = (p) => run(_supabase.from(T.people).insert({
      kind: p.kind, nursery: p.kind === 'fc' ? p.nursery : '',
      worker_id: p.workerId == null ? null : p.workerId,
      worker_name: p.name, from_month: M, created_by: who }));

    for (const p of d.people) {
      if (p.id == null) { if (p.active !== false) await add(p); continue; }
      if (p.active === false) {
        /* Removed. Added and removed in the same month is a mistake nobody
           was ever paid for, so there is nothing to keep. */
        if (startedThisMonth(p)) await run(_supabase.from(T.people).delete().eq('id', p.id));
        else await end(p.id);
        continue;
      }
      const moved = p.name !== p.wasName
                 || (p.kind === 'fc' && p.nursery !== p.wasNursery);
      if (!moved) continue;
      if (startedThisMonth(p)) {
        await run(_supabase.from(T.people).update({
          worker_name: p.name, worker_id: p.workerId == null ? null : p.workerId,
          nursery: p.kind === 'fc' ? p.nursery : '' }).eq('id', p.id));
      } else {
        await end(p.id);
        await add(p);
      }
    }

    /* Read it back rather than trusting the draft: what the rule is now is
       what the database has, and a card drawn off the draft would show a
       save that half-failed as a save that worked. */
    await CI.loadRule(_supabase, M);
    cmDraft = null;
    /* The money is priced off the rule, so every month on screen is now
       showing a figure worked out under the old one. */
    _cullCache = {};
    _cmRedraw();
    return true;
  } catch (e) {
    console.warn('[maint] Culling Monitoring rule not saved:', e);
    alert('The rule was NOT saved.\n\n' + ((e && e.message) || e)
        + '\n\nNothing on screen has been thrown away — press Save again, or Cancel.');
    return false;
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = was; }
  }
}

function _cmSettingHtml() {
  const CI = window.MJMCullIncentive;
  if (!CI) {
    return '<div class="set-empty">The Culling Monitoring rule did not load, '
      + 'so this page cannot say what it is set to. Reload the page.</div>';
  }
  /* A draft opened from Worker List for Each Job is edited THERE, so this
     card reads it as its saved self until that Save -- one set of controls
     for one draft, never two Save buttons for the same change. */
  const D = cmDraft && !cmDraft.viaJc ? cmDraft : null;   // non-null only while editing here
  const rate = (k) => D ? D.rate[k] : _cmRate(k);
  /* A draft edited on Worker List shows its NAMES here as they are dragged
     on -- *"drag了上面的部分也会改"* -- with no controls: those are below. */
  const live = (k) => cmDraft ? cmDraft.people.filter(r => r.kind === k && r.active !== false)
                        : (k === 'admin' ? CI.RULE.everyPlot : CI.RULE.ownNursery);

  /* WHICH RULE IS ON SCREEN, IN ONE LINE. It fails open, so a database that
     cannot answer goes on paying exactly what it paid before — and a card
     that did not say so would have the office believing they had keyed
     rates nothing reads.

     IT WAS FOUR LINES AND THE OFFICE HAD RUN THE FILE IT NAMED. It was on
     screen for one reason only: the card never read the rule (see
     `renderCullMonitoringSetting`), so it was telling them to run a file
     they had already run, over a list they had already replaced. 这种废话
     全部删掉 — and the honest half of it survives as ONE line, said only
     when it is true, which after the read is fixed is almost never.

     THE TWO CASES ARE NOT THE SAME and only one of them names a file. A
     read that FAILED is a database that could not answer; a read that came
     back EMPTY is a rule nobody has keyed. `ruleError()` is what tells them
     apart — `loadRule` leaves it set on the first and null on the second. */
  const src = CI.ruleSource ? CI.ruleSource() : 'built-in';
  const readErr = CI.ruleError ? CI.ruleError() : null;
  const banner = src === 'office' ? '' : (readErr
    ? `<div class="cm-set-warn">The keyed rule could not be read, so nothing here can be
        saved. This is what the system was paying before.</div>`
    : `<div class="cm-set-warn">No rule has been keyed yet, so this is what the system was
        paying before. Run <code>shared/RUN_ME_cull_monitoring_rule_dated.sql</code> once in
        Supabase.</div>`);

  /* THE DRIFT WARNING THAT USED TO BE HERE IS GONE, and that is the fix
     rather than a removal: this card used to print a red line when PALMS
     and Culling Monitoring disagreed about the target, because the rule
     took a COPY of it at load and the load order decided the answer. There
     is one number now — PALMS owns it, everything reads it live — so there
     is nothing left that could disagree. */

  /* THE NAME IS A DROPDOWN OFF THE REGISTER, never a typed box: a worker is
     the register ROW, and a name keyed by hand that the register cannot
     place is money leaving the claim with nothing saying it had gone. A
     name already on the rule that is NOT on the register keeps its place in
     its own list and says so — it is the row somebody has to settle. */
  const block = (kind, title, perLine) => {
    const rows = live(kind);
    const body = rows.map((r) => {
      const i = D ? D.people.indexOf(r) : -1;
      /* NO PICKERS HERE ANY MORE -- *"而且为什么可以drop down? 已经跟着底下的
         逻辑了"*. Who is paid follows the groups dragged onto Worker List for
         Each Job, so this card SHOWS the names and edits only the prices and
         the target. A dropdown here was a second way to change the list, and
         two writers of one answer is the fault this file keeps finding. */
      const who = `<span class="cm-set-k">${esc(r.name)}</span>`;
      const where = kind === 'fc'
        ? `<span class="cm-set-w">${esc(r.nursery)} only</span>`
        : `<span class="cm-set-w">Every nursery</span>`;
      const cut = '<span></span>';
      return `<div class="cm-pay-row">${who}${where}${cut}</div>`;
    }).join('') || `<div class="cm-pay-row cm-pay-none"><span>Nobody is on this list, so it
        pays nobody.</span><span></span><span></span></div>`;
    const add = D ? `<div class="cm-pay-row cm-pay-note"><span>Who is paid is set on Worker List for Each Job below.</span></div>` : '';
    return `
      <div class="cm-pay">
        <div class="cm-pay-top"><span class="cm-pay-t">${esc(title)}</span>
        </div>
        ${body}${add}
      </div>`;
  };

  /* SAID WHERE THE DECISION IS MADE, and nowhere else. This is what Save
     will actually DO — it starts the change at this month and leaves every
     month before it alone — so it belongs beside the Save button and not
     under a card somebody is only reading. The office took it off the view
     in the same line they took the reference table off (这里不用show), and a
     paragraph that is only true of an edit has no business on a screen with
     no edit on it. */
  const dated = D
    ? `<div class="cm-set-note"><b>Saving starts the change at ${esc(_cmMonthName())} and
         leaves every month before it alone.</b> A name swapped or taken off works the
         same way: the month somebody was taken off keeps naming them up to it. Prices
         are not changed here — they are set on Nursery Payroll, Piece Rate.</div>`
    : '';

  /* EDIT IS IN THE CORNER and Cancel/Save are at the FOOT, which is not an
     inconsistency: Edit is how you get INTO the form and sits with the
     heading, where every other card on this page puts its corner control;
     Cancel and Save are a pair that commits what was keyed, and they belong
     under the last thing keyed. The office asked for the move in one line
     (edit 移动到右上角) and the foot is empty in the view state because of
     it — there is nothing else down there. */
  const foot = D
    ? `<div class="lst-foot" style="display:flex;"><button class="btn" onclick="cmCancel()">Cancel</button>
         <button class="btn btn-primary" id="cm-save" onclick="cmSave()">Save</button></div>`
    : '';

  /* THE TARGET IS A BAR LIKE THE TWO PRICES, and that is what the office
     asking for the sentence to go actually settled. It lived inside a line
     of prose — "A plot that went from Saringan Anak Bibit to the end of
     Transplanting in [15] days or fewer earns this. Nothing is paid until
     the plot is Checked on Worker Activity." — which is two sentences of
     explanation wrapped round the one figure that is keyed. Deleting the
     sentence outright would take the box with it and the target would stop
     being keyable, so it moves into the shape the rest of the card already
     has: a heading on the left, the figure on the right, its unit beside
     it. Three bars, three things keyed, no prose.

     It keeps the Motion Study line in EDIT only: somebody about to change
     the target is the one person who has to know it is the same number. */
  const targetBar = `
      <div class="cm-pay cm-pay-solo">
        <div class="cm-pay-top"><span class="cm-pay-t">Target</span>
          <span class="cm-pay-rate">${D
            ? `<input class="cm-days" type="number" min="1" step="1" value="${esc(String(D.rate.target))}"
                 oninput="cmSetRate('target', this.value)">`
            : `<b>${esc(String(CI.TARGET_DAYS))}</b>`}
            <span>days or fewer, Saringan Anak Bibit to Transplanting</span></span>
        </div>
        ${D ? `<div class="cm-pay-row cm-pay-note"><span>The same target the
          <b>Motion Study</b> measures against — one number, so the two cannot
          disagree.</span><span></span><span></span></div>` : ''}
      </div>`;

  return `
    ${banner}
    ${targetBar}
    ${block('admin', 'Admin', 'a plot, every nursery')}
    ${block('fc', 'Field Conductor', 'a plot, own nursery only')}
    ${dated}
    ${foot}`;
}

function renderCapacity() {
  const wrap = document.getElementById('cap-cols');
  if (!wrap) return;

  /* Only the Pre Nursery trays are keyed now, so a page with no Pre Nursery
     has nothing for Edit to open. */
  const anyPre = capNurseries().some(n => isPreNursery(n) && capPlots(n).length);
  const editBtn = document.getElementById('cap-edit-btn');
  if (editBtn) editBtn.style.display = (capEditing || !anyPre) ? 'none' : '';
  const note = document.getElementById('cap-live-note');
  if (note) note.textContent = capacityIsLive()
    ? 'Main nursery: linked to the Movement Report balance, what is standing in each plot now.'
    : 'Main nursery: the batch report is still loading, so these are the keyed figures for now.';
  const acts = document.getElementById('cap-actions');
  if (acts) acts.style.display = capEditing ? 'flex' : 'none';

  const nurseries = capNurseries().filter(n => capPlots(n).length);
  const empty = document.getElementById('cap-empty');
  if (!nurseries.length) {
    wrap.innerHTML = '';
    if (empty) {
      empty.style.display = '';
      empty.innerHTML = 'No plots yet. They come from Seedling Stock — add them ' +
        'there and they appear here.';
    }
    return;
  }
  if (empty) empty.style.display = 'none';
  wrap.innerHTML = nurseries.map(capNurseryHtml).join('');
}

/* One nursery: its name and, if it counts in trays, its tray size — said
   once over however many columns its plots need. The columns wrap as a
   group, so a nursery is never split across two rows of the page. */
function capNurseryHtml(n) {
  const pre = isPreNursery(n), plots = capPlots(n);

  /* Divide evenly rather than filling columns to CAP_CHUNK and leaving the
     last one short: eighteen plots is two columns of nine, not fourteen and
     four. Ragged columns read as if the short one meant something. */
  const parts = Math.max(1, Math.ceil(plots.length / CAP_CHUNK));
  const size  = Math.ceil(plots.length / parts);

  let h = '<div class="cap-nursery' + (pre ? ' cap-nursery-tray' : '') + '" data-nursery="' + esc(n) + '">';
  h += '<div class="cap-nursery-h"><span class="cap-nursery-n">' + esc(n) + '</span>';
  if (pre) {
    h += '<span class="cap-tray"><span>Per tray</span>' +
         '<input type="number" min="0" step="1" data-tray="' + esc(n) + '" ' +
           'value="' + ((capEditing ? capDraft[n].perTray : traySize[n]) || '') + '" ' +
           (capEditing ? '' : 'disabled ') +
           'oninput="onDraftTraySize(\'' + esc(n) + '\', this.value)"></span>';
  }
  h += '</div><div class="cap-nursery-cols">';

  for (let i = 0; i < parts; i++) {
    h += '<div class="cap-col">';
    h += '<div class="cap-head"><span>Plot</span>' +
         (pre ? '<span>Trays</span><span>Seedlings</span>' : '<span>Capacity</span>') +
         '</div>';
    h += plots.slice(i * size, (i + 1) * size).map(p => capRowHtml(n, p, pre)).join('');
    h += '</div>';
  }
  return h + '</div></div>';
}

function capRowHtml(n, p, pre) {
  const shown = pre ? trayQty(n, p) : currentCapacity(n, p);
  const draft = capEditing ? (capDraft[n].plots[p] ?? '') : null;
  /* A main nursery figure is LINKED -- there is nothing to key, so it stays
     a figure while the Pre Nursery trays are being edited beside it. */
  const editable = capEditing && pre;
  return '<div class="cap-row" data-nursery="' + esc(n) + '" data-plot="' + esc(p) + '">' +
    '<span class="cap-row-n">' + esc(p) + '</span>' +
    (editable
      ? '<input type="number" min="0" step="1" value="' + draft + '" placeholder="0" ' +
          'oninput="onDraftInput(\'' + esc(n) + '\', \'' + esc(p) + '\', this.value)">'
      : '<span class="cap-row-v' + (shown ? '' : ' muted') + '">' +
          (shown ? shown.toLocaleString('en-MY') : '—') + '</span>') +
    (pre ? '<span class="cap-row-d" data-derived>' + derivedText(n, p) + '</span>' : '') +
    '</div>';
}

/* What a pre nursery plot's trays come to, from whichever numbers are live —
   the draft while editing, the saved ones otherwise. */
function derivedText(n, p) {
  const trays = capEditing ? (+capDraft[n].plots[p] || 0) : trayQty(n, p);
  const per   = capEditing ? (+capDraft[n].perTray || 0) : (traySize[n] || 0);
  if (!per || !trays) return '—';
  return (trays * per).toLocaleString('en-MY');
}

/* ── The edit cycle ────────────────────────────────────────────────────
   Nothing is written until Save. A capacity is read by every dosage on the
   page, so a half-typed number must not be one of them, and a mistake has
   to be undoable by walking away. Edit takes in every nursery at once,
   because that is the job. */
function startCapEdit() {
  /* Not before the capacities have been READ. The boxes are filled from
     getPlotQty, which answers with the hardcoded default for a plot it has
     nothing saved for — so opening the editor on a page whose read had not
     landed showed the defaults, and Save wrote them over everybody's real
     figures. That is the whole of "nobody touched the capacity and it changed
     by itself". */
  if (!_dbReady) {
    alert('The saved capacities have not been read yet — give it a moment and '
        + 'press Edit again.\n\nOpening the editor now would show the built-in '
        + 'figures instead of yours, and saving would write them over yours.');
    return;
  }
  capDraft = {};
  capNurseries().forEach(n => {
    const pre = isPreNursery(n);
    const d = { plots: {}, perTray: traySize[n] || '' };
    capPlots(n).forEach(p => {
      const v = pre ? trayQty(n, p) : getPlotQty(n, p);
      d.plots[p] = v || '';
    });
    capDraft[n] = d;
  });
  capEditing = true;
  renderCapacity();
}

function cancelCapEdit() {
  capEditing = false; capDraft = null;
  renderCapacity();
}

function onDraftInput(n, plot, val) {
  if (!capEditing || !capDraft[n]) return;
  capDraft[n].plots[plot] = val === '' ? '' : Math.max(0, +val || 0);
  refreshDerived(n, plot);
}

function onDraftTraySize(n, val) {
  if (!capEditing || !capDraft[n]) return;
  capDraft[n].perTray = val === '' ? '' : Math.max(0, +val || 0);
  // Every plot's seedling figure in that nursery just changed and none of the
  // boxes did, so the derived lines redraw and the inputs are left alone.
  capPlots(n).forEach(p => refreshDerived(n, p));
  // The nursery's other columns each carry the same box; keep them level
  // without repainting the one being typed in.
  document.querySelectorAll('[data-tray="' + CSS.escape(n) + '"]').forEach(el => {
    if (el !== document.activeElement) el.value = capDraft[n].perTray;
  });
}

/* Only the line beside the box being typed in — repainting the grid would
   take the focus out of it on every keystroke. */
function refreshDerived(n, plot) {
  if (!isPreNursery(n)) return;
  const row = document.querySelector(
    '.cap-row[data-nursery="' + CSS.escape(n) + '"][data-plot="' + CSS.escape(plot) + '"]');
  const el = row && row.querySelector('[data-derived]');
  if (el) el.textContent = derivedText(n, plot);
}

async function saveCapEdit() {
  if (!capEditing || !_supabase) { cancelCapEdit(); return; }
  const btns = document.getElementById('cap-actions');
  if (btns) btns.querySelectorAll('button').forEach(b => b.disabled = true);

  /* Every nursery, in one pass. One upsert per nursery rather than one for
     the lot, because the pre nursery's rows carry a column the others do
     not and the trays fallback below is per nursery. */
  const nurseries = capNurseries().filter(n => capDraft[n] && capPlots(n).length);
  const staged = [];
  let failure = null;

  for (const n of nurseries) {
    const pre = isPreNursery(n);
    // A main nursery capacity is linked, never keyed, so nothing of it is written.
    if (!pre) continue;
    const stamp = new Date().toISOString();
    /* ONLY the plots whose figure actually changed.
       This used to write every plot of every nursery on every Save. Two things
       came of that, both of them a number changing with nobody having changed
       it:
         · a plot nobody had keyed was saved with the HARDCODED DEFAULT, so a
           figure nobody chose became a figure on record — and the defaults are
           years old
         · and on a page whose read had not landed, that default went over the
           real one
       A box left alone is a question nobody answered. It stays unanswered. */
    const perTray = +capDraft[n].perTray || 0;
    /* A pre nursery's seedlings is trays × this, so changing it changes the
       seedling figure of every plot that has trays — those rows go too, or
       they keep yesterday's product. */
    const perTrayChanged = pre && perTray !== (+traySize[n] || 0);

    const rows = capPlots(n).map(p => {
      const v = capDraft[n].plots[p] === '' ? 0 : +capDraft[n].plots[p] || 0;
      const was = pre ? savedPlotTrays(n, p) : savedPlotQty(n, p);
      const changed = was !== v
        /* Nothing on record and the box still shows the built-in figure — the
           box was never touched, so there is nothing to save. */
        && !(was === null && v === (pre ? trayQty(n, p) : getPlotQty(n, p)));
      if (!changed && !(perTrayChanged && v)) return null;
      return pre
        ? { nursery: n, plot: p, trays: v, qty: v * perTray, updated_at: stamp }
        : { nursery: n, plot: p, qty: v, updated_at: stamp };
    }).filter(Boolean);

    let error = null;
    if (rows.length) {
      ({ error } = await _supabase.from('nops_maint_plot_qty')
        .upsert(rows, { onConflict: 'nursery,plot' }).then(r => r, e => ({ error: e })));

      /* No trays column → migration_nops_maint_settings.sql has not been run.
         The seedling figure is the one everything else reads, so it is saved
         without the trays rather than not at all. */
      if (error && pre && /trays/i.test(error.message || '')) {
        const flat = rows.map(r => ({ nursery: r.nursery, plot: r.plot, qty: r.qty, updated_at: r.updated_at }));
        ({ error } = await _supabase.from('nops_maint_plot_qty')
          .upsert(flat, { onConflict: 'nursery,plot' }).then(r => r, e => ({ error: e })));
      }
    }

    if (!error && pre) {
      await _supabase.from('nops_maint_tray_size')
        .upsert({ nursery: n, per_tray: +capDraft[n].perTray || 0, updated_at: stamp },
                { onConflict: 'nursery' })
        .then(r => r, () => ({}));
    }

    if (error) { failure = { n, error }; break; }
    staged.push({ n, pre, rows });
  }

  /* Whatever landed is made true on screen, even if a later nursery failed —
     re-rendering those back to their old figures would be telling somebody
     their saved numbers were not saved. */
  staged.forEach(({ n, pre, rows }) => {
    if (!plotQtyOverrides[n]) plotQtyOverrides[n] = {};
    if (!plotTrays[n]) plotTrays[n] = {};
    rows.forEach(r => {
      plotQtyOverrides[n][r.plot] = r.qty;
      if (pre) plotTrays[n][r.plot] = r.trays;
    });
    if (pre) traySize[n] = +capDraft[n].perTray || 0;
  });

  if (btns) btns.querySelectorAll('button').forEach(b => b.disabled = false);

  if (failure) {
    // Stay in edit mode: the nurseries that did not save still hold what was
    // typed, and walking away is the one thing that would lose it.
    renderCapacity();
    alert('Saved ' + staged.length + ' of ' + nurseries.length + ' nurseries.\n\n' +
          failure.n + ' could not be saved — ' + (failure.error.message || 'try again'));
    return;
  }

  capEditing = false; capDraft = null;
  renderCapacity();
}

/* ── Chemicals, pest and disease ───────────────────────────────────────
   One table, one `kind`, shown as two columns of one list, edited as one
   block: Edit unlocks both columns at once, Cancel throws the lot away and
   Save writes it. Nothing reaches the database until Save — a dose is what
   somebody mixes to, so a half-typed one must never be readable as a rate.

   The dosage is keyed the way it is written on the drum — so much per pump
   — and per seedling is worked out from it. `coverage` is how many
   seedlings one pump covers: 800 for a normal spray, and 1 for a chemical
   like Asir whose dose IS per seedling. That number used to be a hardcoded
   exception (CHEMICAL_COVERAGE) which this page did not know about, so it
   divided Asir by 800 as well and disagreed with the Dosage Calculator. It
   is a column now, and shown. */
const CHEM_LABEL = { pest: 'pest', disease: 'disease', other: 'other' };
const CHEM_KINDS = ['pest', 'disease', 'other'];

/* How many seedlings one pump covers, for every chemical that does not name
   its own figure. Preset in nops_maint_config so it can be changed without a
   deploy; COVERAGE_PER_PUMP is the fallback until that row is read, and
   stays the number the rest of this file has always used. */
let presetDraft = null;

let chemEditing = false;
let chemDraft   = null;    // [{ id?, kind, name, dose, unit, coverage, _new }]
let fertEditing = false;
let fertDraft   = null;

/* A chemical's own coverage when it has one, the preset when it does not.
   NULL is not 0 here: "follow the preset" and "one seedling to a pump" are
   different answers, and only one of them should move when the preset does. */
function livePreset() {
  return Math.max(1, +(presetDraft != null ? presetDraft : pumpCoverage) || COVERAGE_PER_PUMP);
}
function coverageOf(c) {
  return c.coverage == null || c.coverage === '' ? livePreset() : Math.max(1, +c.coverage || 1);
}

/* Enough decimal places to be worth printing. 30gm over 800 seedlings is
   0.0375 — rounded to two it reads 0.04 and the arithmetic stops adding up. */
function perSeedling(dose, coverage) {
  const v = (+dose || 0) / Math.max(1, +coverage || livePreset());
  if (!v) return null;
  return v < 0.01 ? v.toFixed(4) : v < 1 ? v.toFixed(3) : String(+v.toFixed(2));
}

function chemRows(kind) {
  return (chemEditing ? chemDraft : chemicals).filter(c => c.kind === kind);
}

function renderChemicals(kind) {
  const box = document.getElementById('chem-' + kind + '-list');
  if (!box) return;

  document.querySelectorAll('.chem-add').forEach(b => b.style.display = chemEditing ? '' : 'none');
  const eb = document.getElementById('chem-edit-btn');
  if (eb) eb.style.display = chemEditing ? 'none' : '';
  const ac = document.getElementById('chem-actions');
  if (ac) ac.style.display = chemEditing ? 'flex' : 'none';

  const rows = chemRows(kind);
  if (!rows.length) {
    box.innerHTML = '<div class="lst-empty">No ' + CHEM_LABEL[kind] +
      (chemEditing ? ' chemical yet — add one below.' : ' chemical listed.') + '</div>';
    return;
  }
  /* Only the Other list carries a tag. Pest and disease already have a
     dropdown each on the P & D sheet; the ones in Other only appear on a
     sheet if this says which. */
  const tagged = kind === 'other';
  const TAG_LABEL = { sticker: 'Sticker', interrow: 'Interrow' };

  box.innerHTML = rows.map((c, i) => {
    const per = perSeedling(c.dose, c.coverage);
    const val = per ? per + ' ' + esc(c.unit || 'gm') : '—';
    return '<div class="lst-row' + (tagged ? ' other-row' : '') + '">' + (chemEditing
      ? '<input type="text" value="' + esc(c.name) + '" placeholder="Chemical name" ' +
          'oninput="onChemDraft(\'' + kind + '\',' + i + ',\'name\', this.value)">' +
        // The unit rides with the number it belongs to. Without it a new
        // chemical could only ever be gm, and half of these are mL.
        '<span class="lst-dose">' +
          '<input type="number" min="0" step="0.01" value="' + (c.dose ?? '') + '" placeholder="0" ' +
            'oninput="onChemDraft(\'' + kind + '\',' + i + ',\'dose\', this.value)">' +
          '<select onchange="onChemDraft(\'' + kind + '\',' + i + ',\'unit\', this.value)">' +
            '<option value="gm"' + ((c.unit || 'gm') === 'gm' ? ' selected' : '') + '>gm</option>' +
            '<option value="mL"' + (c.unit === 'mL' ? ' selected' : '') + '>mL</option>' +
          '</select>' +
        '</span>' +
        '<input type="number" min="1" step="1" ' +
          'value="' + (c.coverage == null || c.coverage === '' ? '' : c.coverage) + '" ' +
          'placeholder="' + livePreset() + '" ' +
          'title="Leave blank to follow the preset. 1 if the dose is already per seedling." ' +
          'oninput="onChemDraft(\'' + kind + '\',' + i + ',\'coverage\', this.value)">' +
        '<span class="lst-calc' + (per ? '' : ' none') + '">' + val + '</span>' +
        (tagged
          ? '<select class="lst-tagsel" title="Which schedule dropdown may offer this" ' +
              'onchange="onChemDraft(\'' + kind + '\',' + i + ',\'tag\', this.value)">' +
              '<option value=""' + (!c.tag ? ' selected' : '') + '>—</option>' +
              '<option value="sticker"' + (c.tag === 'sticker' ? ' selected' : '') + '>Sticker</option>' +
              '<option value="interrow"' + (c.tag === 'interrow' ? ' selected' : '') + '>Interrow</option>' +
            '</select>'
          : '') +
        '<button type="button" class="lst-x" title="Remove" aria-label="Remove" ' +
          'onclick="dropChemRow(\'' + kind + '\',' + i + ')">&#10005;</button>'
      : '<span class="lst-txt">' + esc(c.name) + '</span>' +
        '<span class="lst-num">' + (+c.dose || 0) + ' ' + esc(c.unit || 'gm') + '</span>' +
        '<span class="lst-num' + (c.coverage == null || c.coverage === '' ? ' preset' : '') + '">' +
          coverageOf(c).toLocaleString() + '</span>' +
        '<span class="lst-calc' + (per ? '' : ' none') + '">' + val + '</span>' +
        (tagged ? '<span class="lst-num' + (c.tag ? '' : ' muted') + '">' +
                    (TAG_LABEL[c.tag] || '—') + '</span>' : '') +
        '<span></span>') +
    '</div>';
  }).join('');
}

function renderChemBoth() {
  const inp = document.getElementById('pump-coverage');
  if (inp) {
    inp.disabled = !chemEditing;
    if (document.activeElement !== inp) inp.value = livePreset();
  }
  CHEM_KINDS.forEach(renderChemicals);
}

function onPresetInput(val) {
  if (!chemEditing) return;
  presetDraft = Math.max(1, +val || 1);
  // Every chemical following the preset just changed, and none of the boxes
  // did — so the derived cells redraw and the inputs are left alone.
  CHEM_KINDS.forEach(k => {
    const box = document.getElementById('chem-' + k + '-list');
    if (!box) return;
    chemRows(k).forEach((c, i) => {
      if (c.coverage != null && c.coverage !== '') return;
      const cell = box.querySelectorAll('.lst-row')[i]?.querySelector('.lst-calc');
      if (!cell) return;
      const per = perSeedling(c.dose, null);
      cell.textContent = per ? per + ' ' + (c.unit || 'gm') : '—';
      cell.classList.toggle('none', !per);
    });
  });
}

function startChemEdit() {
  chemDraft = chemicals.map(c => ({ id: c.id, kind: c.kind, name: c.name, dose: c.dose,
                                    unit: c.unit || 'gm', coverage: c.coverage ?? null,
                                    tag: c.tag ?? null }));
  presetDraft = pumpCoverage;
  chemEditing = true;
  renderChemBoth();
}

function cancelChemEdit() {
  chemEditing = false; chemDraft = null; presetDraft = null;
  renderChemBoth();
}

/* The draft is filtered per column for display, so an index within a column
   has to be turned back into the row it names in the whole draft. */
function draftAt(draft, kind, i) {
  return draft.filter(c => c.kind === kind)[i];
}

function onChemDraft(kind, i, field, val) {
  const row = draftAt(chemDraft, kind, i);
  if (!row) return;
  if (field === 'name') { row.name = val; return; }           // repaint would lose the caret
  if (field === 'unit') row.unit = val === 'mL' ? 'mL' : 'gm';
  else if (field === 'tag') row.tag = val || null;
  // Blank is "follow the preset", which is why it is not coerced to a number.
  else if (field === 'coverage') row.coverage = val === '' ? null : Math.max(1, +val || 1);
  else row[field] = Math.max(0, +val || 0);
  // Only the derived cell beside the box being typed in.
  const box = document.getElementById('chem-' + kind + '-list');
  const cell = box && box.querySelectorAll('.lst-row')[i]?.querySelector('.lst-calc');
  if (cell) {
    const per = perSeedling(row.dose, row.coverage);
    cell.textContent = per ? per + ' ' + (row.unit || 'gm') : '—';
    cell.classList.toggle('none', !per);
  }
}

function addChemRow(kind) {
  if (!chemEditing) return;
  // No coverage of its own: a new chemical follows the preset until told
  // otherwise, which is true of nearly all of them.
  chemDraft.push({ kind: kind, name: '', dose: 0, unit: 'gm', coverage: null,
                   tag: null, _new: true });
  renderChemicals(kind);
  const box = document.getElementById('chem-' + kind + '-list');
  const last = box && box.querySelector('.lst-row:last-child input[type=text]');
  if (last) last.focus();
}

function dropChemRow(kind, i) {
  const row = draftAt(chemDraft, kind, i);
  if (!row) return;
  if (row.name && !confirm('Remove “' + row.name + '” from the ' + CHEM_LABEL[kind] + ' list?')) return;
  chemDraft.splice(chemDraft.indexOf(row), 1);
  renderChemicals(kind);
}

/* A database that has not run every migration refuses a write in one of
   two ways, and both take the WHOLE row down over one field:

   - "Could not find the 'tag' column … in the schema cache" — the column
     does not exist yet (migration_nops_chem_tag.sql unrun).
   - "null value in column \"coverage\" … violates not-null constraint" —
     the column exists but still demands a number, because the migration
     that taught it NULL-means-follow-the-preset is the unrun one
     (migration_nops_chem_other_preset.sql).

   Losing one field is a smaller failure than losing the save, so either
   way the field is dropped from the payload and the write tried again: an
   UPDATE then keeps the row's old value, an INSERT takes the table's own
   default. The caller's alert names shared/RUN_ME_maintenance_setting.sql,
   which ends the need for any of this. */
function columnFallback() {
  const dropped = new Set();
  const columnOf = e => {
    const msg = (e && e.message) || '';
    const m = /find the '([a-z_]+)' column/i.exec(msg) ||
              /null value in column "([a-z_]+)"/i.exec(msg);
    return m ? m[1] : null;
  };
  return {
    dropped,
    strip(o) { const out = { ...o }; dropped.forEach(k => delete out[k]); return out; },
    /* WHAT HAS BEEN TRIED IS KEPT PER CALL, not shared across them.
       It used to be the one `dropped` set: a column already in it meant "I
       stripped that and it still failed", so give up. That is right while
       the calls run one after another and wrong the moment two run at once —
       the second call to meet the same missing column would read the first
       one having learned it as its own failed retry and report an error over
       a database that is merely behind. The rows go up together now (see
       saveChemEdit), so the test has to be "have I tried this", not "has
       anybody". `dropped` stays, because the sentence at the end naming what
       the database would not take is about the save as a whole.
       `run()` re-strips on every retry, so a column learned by a call
       already in flight still reaches the ones behind it. */
    async attempt(run) {
      const mine = new Set();
      for (let go = 0; go < 4; go++) {
        const { error } = await run().then(r => r, e => ({ error: e }));
        if (!error) return null;
        const col = columnOf(error);
        if (!col || mine.has(col)) return error;
        mine.add(col); dropped.add(col);
      }
      return { message: 'this database refused too many columns' };
    }
  };
}

/* Holding the Save/Cancel pair while the write is in the air, and SAYING SO.
 *
 * These saves are one round trip per row — eight chemicals is eight, plus a
 * delete, plus an insert, plus the preset, plus the read-back. On an office
 * line that is seconds, and for all of them the screen used to look exactly
 * as it did before the press: the buttons were disabled, but nothing said
 * so, because there was no `.btn:disabled` rule in the stylesheet at all.
 * The office reported it as "the save button not functioning well, I need to
 * click many times only then it saved" — which is the honest reading of a
 * button that takes a press and does nothing visible with it.
 *
 * So the pair greys (the CSS rule is there now) and the primary one says
 * what it is doing. Returns the function that lets go, and that function is
 * safe to call twice — every path out of a save calls it, and the `finally`
 * calls it again. */
function holdSaveButtons(footId, busyLabel) {
  const box = document.getElementById(footId);
  if (!box) return () => {};
  const btns = [...box.querySelectorAll('button')];
  const prim = box.querySelector('.btn-primary');
  const wasLabel = prim ? prim.textContent : null;
  btns.forEach(b => { b.disabled = true; });
  if (prim) prim.textContent = busyLabel || 'Saving…';
  let released = false;
  return () => {
    if (released) return;
    released = true;
    btns.forEach(b => { b.disabled = false; });
    if (prim && wasLabel != null) prim.textContent = wasLabel;
  };
}

async function saveChemEdit() {
  const named = chemDraft.map(c => ({ ...c, name: (c.name || '').trim() })).filter(c => c.name);
  // Two of the same name in one column would break the table's own unique
  // index halfway through the save, leaving half of it written.
  for (const k of CHEM_KINDS) {
    const seen = new Set();
    for (const c of named.filter(x => x.kind === k)) {
      const key = c.name.toLowerCase();
      if (seen.has(key)) { alert('“' + c.name + '” is on the ' + CHEM_LABEL[k] + ' list twice.'); return; }
      seen.add(key);
    }
  }

  const done = holdSaveButtons('chem-actions');
  /* Every way out of here gives the buttons back, the ones that throw
     included. Without it a save that threw left Save AND Cancel disabled
     with nothing on screen to say why, and the only way out was a reload —
     which loses the edit. */
  try {
  if (_supabase) {
    const keep = new Set(named.filter(c => c.id).map(c => String(c.id)));
    const gone = chemicals.filter(c => !keep.has(String(c.id))).map(c => c.id);

    const fallback = columnFallback();
    const { strip, attempt } = fallback;

    let err = null;
    if (gone.length) {
      err = await attempt(() => _supabase.from('nops_maint_chemicals').delete().in('id', gone));
    }
    /* TOGETHER, NOT ONE AFTER ANOTHER. This was a `for` loop with an `await`
       in it, so a list of eight chemicals was eight round trips end to end
       before anything else in the save could start — which is most of the
       wait the office was pressing Save again through. They are independent
       rows keyed by id; there is no order between them. Errors are collected
       and the first one is reported, exactly as the loop reported the first
       one it met. A partial write on failure is what the loop did too (the
       rows before the failure were already in). */
    if (!err) {
      const errs = await Promise.all(named.filter(x => x.id).map(c =>
        attempt(() => _supabase.from('nops_maint_chemicals').update(strip({
          name: c.name, dose: +c.dose || 0, unit: c.unit || 'gm', coverage: c.coverage ?? null,
          tag: c.tag ?? null, updated_at: new Date().toISOString() })).eq('id', c.id))));
      err = errs.find(Boolean) || null;
    }
    if (!err && named.some(x => !x.id)) {
      err = await attempt(() => _supabase.from('nops_maint_chemicals').insert(
        named.filter(c => !c.id).map(c => strip({
          kind: c.kind, name: c.name, dose: +c.dose || 0, unit: c.unit || 'gm',
          coverage: c.coverage ?? null, tag: c.tag ?? null,
          updated_at: new Date().toISOString() }))));
    }
    if (!err && presetDraft != null && +presetDraft !== +pumpCoverage) {
      const { error } = await _supabase.from('nops_maint_config').upsert({
        key: 'pump_coverage', num_value: +presetDraft,
        updated_at: new Date().toISOString() }, { onConflict: 'key' })
        .then(r => r, e => ({ error: e }));
      if (!error) pumpCoverage = +presetDraft;
      else console.warn('[maint] pump coverage save failed:', error.message);
    }
    if (err) {
      done();
      alert('Could not save — ' + (err.message || 'try again') +
            (/kind/i.test(err.message || '')
              ? '\n\nThis database does not allow Other chemicals yet. ' +
                'Run shared/RUN_ME_maintenance_setting.sql in the Supabase SQL Editor.' : ''));
      return;
    }
    if (fallback.dropped.size) {
      alert('Saved — but this database could not take ' +
            [...fallback.dropped].join(', ') + ' the way the screen means ' +
            (fallback.dropped.size > 1 ? 'them' : 'it') +
            ', so existing rows kept their old value there.\n\n' +
            'Run shared/RUN_ME_maintenance_setting.sql in the Supabase SQL Editor ' +
            'once, then save again.');
    }
    // Read it back, so what is on screen is what is stored — and so the new
    // rows arrive with the ids the next edit needs.
    const { data } = await _supabase.from('nops_maint_chemicals').select('*')
      .order('sort_order').order('name').then(r => r, () => ({ data: null }));
    if (data) chemicals = data;
    else chemicals = named;
  } else {
    chemicals = named.map((c, i) => ({ ...c, id: c.id || 'local-' + i }));
  }

  done();
  if (presetDraft != null) pumpCoverage = livePreset();
  chemEditing = false; chemDraft = null; presetDraft = null;
  renderChemBoth();
  } finally { done(); }
}


/* ── Fertilisers ───────────────────────────────────────────────────────
   One dosage and two ticks. The table keeps a dose per usage, which is the
   shape to grow into if transplanting and monthly manuring ever want
   different rates; until then a tick writes this dose into that usage and
   clearing it writes NULL, so "not used for this work" stays distinct from
   "used at nothing per seedling". */
function fertDose(f) {
  return f.dose_transplant != null ? f.dose_transplant
       : f.dose_monthly    != null ? f.dose_monthly : '';
}

function renderFertilisers() {
  const box = document.getElementById('fert-list');
  if (!box) return;

  const add = document.getElementById('fert-add');
  if (add) add.style.display = fertEditing ? '' : 'none';
  const eb = document.getElementById('fert-edit-btn');
  if (eb) eb.style.display = fertEditing ? 'none' : '';
  const ac = document.getElementById('fert-actions');
  if (ac) ac.style.display = fertEditing ? 'flex' : 'none';

  const rows = fertEditing ? fertDraft : fertilisers;
  if (!rows.length) {
    box.innerHTML = '<div class="lst-empty">No fertiliser ' +
      (fertEditing ? 'yet — add one below.' : 'listed.') + '</div>';
    return;
  }
  const tick = on => '<span class="lst-tick-ro' + (on ? '' : ' off') + '">' +
                     (on ? '&#10003;' : '&#8211;') + '</span>';
  box.innerHTML = rows.map((f, i) => '<div class="lst-row fert-row">' + (fertEditing
    ? '<input type="text" value="' + esc(f.name) + '" placeholder="Fertiliser type" ' +
        'oninput="onFertDraft(' + i + ',\'name\', this.value)">' +
      '<span class="lst-dose">' +
        '<input type="number" min="0" step="0.0001" value="' + fertDose(f) + '" placeholder="0" ' +
          'oninput="onFertDraft(' + i + ',\'dose\', this.value)">' +
        '<select onchange="onFertDraft(' + i + ',\'unit\', this.value)">' +
          '<option value="gm"' + ((f.unit || 'gm') === 'gm' ? ' selected' : '') + '>gm</option>' +
          '<option value="mL"' + (f.unit === 'mL' ? ' selected' : '') + '>mL</option>' +
        '</select>' +
      '</span>' +
      '<span class="lst-tick"><input type="checkbox" ' + (f.dose_transplant != null ? 'checked ' : '') +
        'onchange="onFertUse(' + i + ',\'dose_transplant\', this.checked)"></span>' +
      '<span class="lst-tick"><input type="checkbox" ' + (f.dose_monthly != null ? 'checked ' : '') +
        'onchange="onFertUse(' + i + ',\'dose_monthly\', this.checked)"></span>' +
      '<button type="button" class="lst-x" title="Remove" aria-label="Remove" ' +
        'onclick="dropFertRow(' + i + ')">&#10005;</button>'
    : '<span class="lst-txt">' + esc(f.name) + '</span>' +
      '<span class="lst-num">' + (fertDose(f) === '' ? '—' : fertDose(f) + ' ' + esc(f.unit || 'gm')) + '</span>' +
      tick(f.dose_transplant != null) + tick(f.dose_monthly != null) +
      '<span></span>') +
  '</div>').join('');
}

function startFertEdit() {
  fertDraft = fertilisers.map(f => ({ ...f }));
  fertEditing = true;
  renderFertilisers();
}

function cancelFertEdit() { fertEditing = false; fertDraft = null; renderFertilisers(); }

function onFertDraft(i, field, val) {
  const f = fertDraft[i];
  if (!f) return;
  if (field === 'name') { f.name = val; return; }
  if (field === 'unit') { f.unit = val === 'mL' ? 'mL' : 'gm'; return; }
  // The dosage goes to whichever usages are ticked, and only those.
  const d = val === '' ? 0 : Math.max(0, +val || 0);
  if (f.dose_transplant != null) f.dose_transplant = d;
  if (f.dose_monthly    != null) f.dose_monthly    = d;
  if (f.dose_transplant == null && f.dose_monthly == null) f._pending = d;
}

function onFertUse(i, field, on) {
  const f = fertDraft[i];
  if (!f) return;
  const d = +fertDose(f) || +f._pending || 0;
  f[field] = on ? d : null;
  renderFertilisers();
}

function addFertRow() {
  if (!fertEditing) return;
  // Ticked for transplanting to start with: a fertiliser used for neither
  // would never appear anywhere, which is not a useful row to have made.
  fertDraft.push({ name: '', dose_transplant: 0, dose_monthly: null, unit: 'gm', _new: true });
  renderFertilisers();
  const box = document.getElementById('fert-list');
  const last = box && box.querySelector('.lst-row:last-child input[type=text]');
  if (last) last.focus();
}

function dropFertRow(i) {
  const f = fertDraft[i];
  if (!f) return;
  if (f.name && !confirm('Remove “' + f.name + '” from the fertiliser list?')) return;
  fertDraft.splice(i, 1);
  renderFertilisers();
}

async function saveFertEdit() {
  const named = fertDraft.map(f => ({ ...f, name: (f.name || '').trim() })).filter(f => f.name);
  const seen = new Set();
  for (const f of named) {
    const key = f.name.toLowerCase();
    if (seen.has(key)) { alert('“' + f.name + '” is on the list twice.'); return; }
    seen.add(key);
  }

  const done = holdSaveButtons('fert-actions');
  try {
  if (_supabase) {
    const keep = new Set(named.filter(f => f.id).map(f => String(f.id)));
    const gone = fertilisers.filter(f => !keep.has(String(f.id))).map(f => f.id);
    const cols = f => ({ name: f.name, dose_transplant: f.dose_transplant,
                         dose_monthly: f.dose_monthly, unit: f.unit || 'gm',
                         updated_at: new Date().toISOString() });

    const fallback = columnFallback();

    let err = null;
    if (gone.length) {
      err = await fallback.attempt(() =>
        _supabase.from('nops_maint_fertilisers').delete().in('id', gone));
    }
    // Together, not one after another — same reason as saveChemEdit.
    if (!err) {
      const errs = await Promise.all(named.filter(x => x.id).map(f =>
        fallback.attempt(() =>
          _supabase.from('nops_maint_fertilisers').update(fallback.strip(cols(f))).eq('id', f.id))));
      err = errs.find(Boolean) || null;
    }
    if (!err && named.some(f => !f.id)) {
      err = await fallback.attempt(() =>
        _supabase.from('nops_maint_fertilisers').insert(
          named.filter(f => !f.id).map(f => fallback.strip(cols(f)))));
    }
    if (err) { done(); alert('Could not save — ' + (err.message || 'try again')); return; }
    if (fallback.dropped.size) {
      alert('Saved — but this database could not take ' +
            [...fallback.dropped].join(', ') + '.\n\n' +
            'Run shared/RUN_ME_maintenance_setting.sql in the Supabase SQL Editor ' +
            'once, then save again.');
    }

    const { data } = await _supabase.from('nops_maint_fertilisers').select('*')
      .order('sort_order').order('name').then(r => r, () => ({ data: null }));
    fertilisers = data || named;
  } else {
    fertilisers = named.map((f, i) => ({ ...f, id: f.id || 'local-' + i }));
  }

  done();
  fertEditing = false; fertDraft = null;
  renderFertilisers();
  } finally { done(); }
}

/* ═══════════════════════════════════════════════════════════════════════
   MONTHLY SCHEDULED WORK — the summary above the four sheets

   One table per nursery. Columns are the weeks of the month, shared by all
   four works; rows are the four works; a tick says that work is set on at
   least one plot in that week.

   The weeks are shared and the rounds are not, which sounds like a problem
   and is not: periodRange() has always defaulted round i of EVERY work to
   the same seven-day block (i*7+1 .. i*7+7), so the four already line up
   unless somebody has dated a round by hand. A round that has been dated is
   placed in the week its start day falls in. Nothing is migrated and no
   saved schedule is touched — the summary reads what is there.

   A work with fewer rounds than there are weeks simply has fewer ticks.
   Weeding happens twice a month; two ticks across four weeks is the truth,
   not a gap.
═══════════════════════════════════════════════════════════════════════ */

/* WORKS, _expanded, _we and _weekPick are declared at the top of the file:
   renderAll() reaches this summary while the script is still evaluating, so a
   declaration here would still be in the temporal dead zone. */

/* ── A week is a DATE BLOCK, and each work keeps its own rounds ────────

   Two things were wrong here and they were the same thing twice.

   The week NUMBER was the column's position. Make weeks for the 1st–7th
   and the 15th–21st, or delete the middle one, and the second column
   called itself Week 2 — while the phone, which works the number out from
   the date (Math.ceil(day/7)), sent the worker out in week 2 for a job the
   office had planned for week 3. Two systems, two answers, one of them
   silently wrong in the field.

   And the weeks were SHARED by all four works: one s.weeks for the
   nursery. Removing manuring's second round removed P & D's, weeding's and
   inter-row's with it, because they were the same row of the same array.
   Weeding twice a month and spraying four times could not be expressed at
   all.

   So a month has FOUR fixed blocks — 1st–7th, 8th–14th, 15th–21st,
   22nd–end — and each work has its own rounds, each sitting in the block
   its start day falls in. The block IS the week number, which is what the
   phone has always thought, so the two now agree by construction rather
   than by luck.

   That is also where the ticks live. s.pd.W3 is the third BLOCK, not the
   third column somebody made; manuringConfig[2] likewise. For the ordinary
   month — four contiguous weeks in order — the slot and the position are
   the same number and nothing moves. Only the months that were already
   wrong change meaning, and they change to right.

   THE WEEK RULE IS SHARED WITH THE PHONE. weekOfDate() in Barcode_Counter
   src/modules/maintenance/schedule.js is the same arithmetic. Change one,
   change the other. */
function weekNoOfDay(day) {
  const d = +day || 1;
  return Math.min(WEEK_BLOCKS, Math.max(1, Math.ceil(d / 7)));
}

/** The dates of block b (1-based) in this month. */
function blockRange(b, m) {
  const days = daysInMonthLabel(m);
  const from = (b - 1) * 7 + 1;
  return { from, to: b === WEEK_BLOCKS ? days : Math.min(b * 7, days) };
}

/* A work's own week list, ready to be written to.
 *
 * Migration happens here and nowhere else, once, the first time anybody
 * changes anything: the old shared s.weeks is copied to all four works, so
 * a month somebody planned last week opens showing exactly what it showed
 * before. s.weeks is left where it is — an older build of this page reads
 * it, and a half-deployed office should not lose a month's planning. */
function workWeeks(n, m, kind) {
  /* A missing kind would file a round under weeksByWork[undefined] — saved,
     carried forward, and belonging to no work on any screen. Cheaper to
     refuse it here than to find it in a month nobody can explain. */
  if (!WORK_KEYS.includes(kind)) {
    console.warn('[maint] workWeeks needs a work key, got:', kind);
    return [];
  }
  const s = getState(n, m);
  if (!s.weeksByWork || typeof s.weeksByWork !== 'object') s.weeksByWork = {};
  if (!Array.isArray(s.weeksByWork[kind])) {
    const shared = Array.isArray(s.weeks) ? s.weeks : [];
    s.weeksByWork[kind] = shared.map(w => ({ from: +w.from, to: +w.to }));
  }
  return s.weeksByWork[kind];
}

/* What to SHOW for a work: its rounds, in date order, each carrying the
   block it belongs to.
 *
 * Clamped to the month on the way out, not on the way in — a schedule
 * carried forward from a 31-day August into a 30-day September would
 * otherwise head a column for days September has not got, and the saved
 * figure is still somebody's decision that a 31-day month gets back.
 *
 * Two rounds of the same work in one block cannot both be kept: they would
 * share a tick slot and the second would overwrite the first. The later one
 * is dropped from the view rather than silently eating the earlier one's
 * ticks; addWeek below refuses to make one in the first place. */
function weeksOf(n, m, kind) {
  /* getState, NOT appState directly. The boot deliberately empties appState
     once the database answers, so a nursery nobody has opened this session
     has no entry in it — and reading appState answered "no weeks" for a
     nursery whose schedule was sitting in dbStateCache the whole time.

     On the summary that showed as "0 WEEKS · No weeks set yet" beside a
     nursery that HAS a schedule, and hid a month carried forward from the
     last one that was set, which is the whole point of carrying it forward.
     getState hydrates from the cache and falls back to the carry, which is
     what every other reader on this page already goes through — the same
     mistake plotsAtSlot was making. */
  const s = getState(n, m);
  if (!s) return [];
  const days = daysInMonthLabel(m);
  let list;
  if (kind && s.weeksByWork && Array.isArray(s.weeksByWork[kind])) {
    list = s.weeksByWork[kind];
  } else {
    list = Array.isArray(s.weeks) ? s.weeks : [];
  }
  const seen = new Set();
  return list
    .filter(x => +x.from <= days)
    .map(x => ({ from: +x.from, to: Math.min(+x.to, days) }))
    .sort((p, q) => p.from - q.from)
    .map(x => ({ ...x, slot: weekNoOfDay(x.from) - 1 }))
    .filter(x => { if (seen.has(x.slot)) return false; seen.add(x.slot); return true; });
}

/* Every block any work has a round in — what the summary heads its columns
   with, so the four rows line up under one set of weeks even though each
   keeps its own. */
function blocksUsed(n, m) {
  const out = new Set();
  WORK_KEYS.forEach(k => weeksOf(n, m, k).forEach(w => out.add(w.slot)));
  return [...out].sort((a, b) => a - b);
}

/* Where a NEW round goes: the first block this work has not used yet. */
function nextWeekRange(n, m, kind) {
  const used = new Set(weeksOf(n, m, kind).map(w => w.slot));
  for (let b = 1; b <= WEEK_BLOCKS; b++) if (!used.has(b - 1)) return blockRange(b, m);
  return null;
}

/* Adding a round adds it to THIS work only. Four blocks is the ceiling —
   a fifth would have nowhere to put its ticks, because the phone counts
   four weeks in a month and always has. */
function addWeek(n, m, kind) {
  if (!canEditSchedule) return -1;
  if (!WORK_KEYS.includes(kind)) return -1;   // a round belongs to one work
  const r = nextWeekRange(n, m, kind);
  if (!r) {
    alert('All four weeks of the month already have a round of this work.\n\n' +
          'Change an existing week\'s dates instead, or remove one first.');
    return -1;
  }
  workWeeks(n, m, kind).push(r);
  ensureRounds(n, m);
  persistStateSoon(n, m);
  return weeksOf(n, m, kind).findIndex(w => w.from === r.from);
}

/* Removing a round removes it from THIS work — its dates, its chemicals and
   its ticks — and leaves the other three alone. It used to take all four
   with it, because they shared one list.
 *
 * Nothing is renumbered afterwards, and that is the point of slots: a round
 * sits in the block its dates put it in, so taking week 2 away leaves week
 * 3 in week 3 rather than sliding it up into week 2's ticks. */
function removeWeek(n, m, kind, k) {
  if (!canEditSchedule) return;
  const s = getState(n, m);
  const weeks = weeksOf(n, m, kind);
  const w = weeks[k];
  if (!w) return;
  const work = WORKS.find(x => x.key === kind);
  const plots = NURSERY_PLOTS[n] || [];
  if (!confirm(`Remove week ${w.slot + 1} of ${work ? work.label : kind} ` +
               `(${ordinalDay(w.from)}–${ordinalDay(w.to)})?\n\n` +
               'Everything ticked in it for this work goes with it. ' +
               'The other works are not touched.')) return;

  const list = workWeeks(n, m, kind);
  const at = list.findIndex(x => +x.from === w.from && +x.to >= w.to);
  if (at >= 0) list.splice(at, 1);
  clearSlot(n, m, kind, w.slot);

  persistState(n, m);
  autoSyncRecords();
}

/* Wipe one work's ticks and chemicals in one block. */
function clearSlot(n, m, kind, slot) {
  const s = getState(n, m);
  const plots = NURSERY_PLOTS[n] || [];
  if (kind === 'pd') {
    delete (s.pd || {})['W' + (slot + 1)];
    delete (s.pdConfig || {})['W' + (slot + 1)];
  } else if (kind === 'weeding') {
    plots.forEach(p => { if (s.weeding && s.weeding[p]) delete s.weeding[p]['R' + (slot + 1)]; });
  } else {
    const cfg = s[kind + 'Config'];
    /* An empty round, not a null. The config is an array of rounds and each
       round is an array of columns, so [] is a shape every reader already
       copes with — autoSyncRecords does round.forEach on it, and a null
       there takes the whole page down. */
    if (Array.isArray(cfg) && cfg[slot]) cfg[slot] = [];
    plots.forEach(p => { if (Array.isArray(s[kind]?.[p])) s[kind][p][slot] = []; });
  }
}

/* Carry one work's ticks and chemicals from one block to another, for when
   somebody edits a round's dates across a block boundary. Without this the
   ticks stay in the old block and the round appears empty in its new one —
   which is the same class of bug as the numbering, one level down. */
function moveSlot(n, m, kind, from, to) {
  if (from === to) return;
  const s = getState(n, m);
  const plots = NURSERY_PLOTS[n] || [];
  if (kind === 'pd') {
    const a = 'W' + (from + 1), b = 'W' + (to + 1);
    if (s.pd && s.pd[a] !== undefined) { s.pd[b] = s.pd[a]; delete s.pd[a]; }
    if (s.pdConfig && s.pdConfig[a] !== undefined) { s.pdConfig[b] = s.pdConfig[a]; delete s.pdConfig[a]; }
  } else if (kind === 'weeding') {
    const a = 'R' + (from + 1), b = 'R' + (to + 1);
    plots.forEach(p => {
      const row = s.weeding && s.weeding[p];
      if (!row) return;
      if (row[a] !== undefined) { row[b] = row[a]; delete row[a]; }
    });
  } else {
    const cfg = s[kind + 'Config'];
    if (Array.isArray(cfg)) {
      while (cfg.length <= Math.max(from, to)) cfg.push([]);
      cfg[to] = cfg[from]; cfg[from] = [];
    }
    plots.forEach(p => {
      const row = s[kind] && s[kind][p];
      if (!Array.isArray(row)) return;
      while (row.length <= Math.max(from, to)) row.push([]);
      row[to] = row[from]; row[from] = [];
    });
  }
}


/* The plots this work is set on in one week. Week k IS round k now, so
   there is no placing-by-date left to do — one list, whatever shape the
   work keeps its ticks in, which is still four different shapes. */
function plotsInWeek(kind, i, n, m) {
  /* `i` is a position in THIS work's list of rounds; the ticks are filed
     under the BLOCK that round falls in, and the two are only the same
     number in a month whose weeks run 1,2,3,4 in order. */
  const wk = weeksOf(n, m, kind)[i];
  return wk ? plotsAtSlot(kind, wk.slot, n, m) : [];
}

/* The plots this work is set on in one BLOCK of the month. What the summary
   asks, because its columns are the month's weeks rather than any one
   work's rounds. */
function plotsAtSlot(kind, i, n, m) {
  /* getState, NOT appState[n]?.[m].
 
     Reading the bare object meant a month that had not been hydrated yet
     answered "no plots" — and the initial load deliberately empties appState
     so every month is rebuilt from what the database holds. So a saved
     schedule drew its week columns (weeksOf goes through getState) and no
     ticks under them, until something else hydrated the month. That
     something was the Edit popup, which is why the ticks appeared only after
     opening it and never before.
 
     getState hydrates from the saved payload, is memoised per nursery and
     month, and is what every other reader on this page already uses. */
  const s = getState(n, m);
  if (!s) return [];
  const plots = NURSERY_PLOTS[n] || [];
  const out = [];
  plots.forEach(p => {
    let on = false;
    if (kind === 'pd') {
      /* A side ticked with NO chemical behind it is not work, and counting
         it here was the summary disagreeing with the rest of the system.
         autoSyncRecords already refuses to write a record for it (c.P!=='—'),
         and both portals already drop it — so the office promised four weeks
         of spraying and the field was shown one, with nothing on any screen
         saying why. The tick stays in the editor, where it can be seen and
         given a chemical; it simply is not counted as a job until it has
         one. Same rule in Barcode_Counter's weekTasks. */
      const w = 'W' + (i + 1);
      const cfg = (s.pdConfig || {})[w] || {};
      const named = (side) => !!cfg[side] && cfg[side] !== '—';
      const cell = (s.pd || {})[w];
      const v = cell && cell[p];
      on = !!(v && ((v.P && named('P')) || (v.D && named('D'))));
    } else if (kind === 'weeding') {
      on = !!((s.weeding || {})[p] || {})['R' + (i + 1)];
    } else {
      const rounds = (s[kind] || {})[p];
      const cols = rounds && rounds[i];
      on = Array.isArray(cols) ? cols.some(Boolean) : !!cols;
    }
    if (on) out.push(p);
  });
  return out;
}

/* ── The tables ────────────────────────────────────────────────────────
   One per nursery, from Stock Management's list — the same list the Setting
   tab uses, so a nursery added there appears here without a code change. */

/* Seedling Stock writes "UNN 1"; the schedules have always been keyed UNN1.
   The two are the same place and the strings are not, so the summary bridges
   them the way migration_nops_capacity_to_stock.sql does — upper case, letters
   and digits only. A nursery with no key on this side has no schedule on this
   page at all, and the table says so rather than showing four empty rows. */
function schedKey(name) {
  if (NURSERY_PLOTS[name]) return name;
  const k = String(name || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return NURSERY_PLOTS[k] ? k : null;
}

/* The other way round: the schedules' key back to the name Seedling Stock
   uses, so the popup and the summary name the same nursery the same way. */
function stockLabel(key) {
  return capNurseries().find(n => schedKey(n) === key) || key;
}

/* The nurseries this page knows, in the order the Work Schedule lists
   them — the same list the Setting tab shows, for the same reason: the
   nurseries this system has on record are the ones Seedling Stock has
   plots for. Read once, by the summary AND by the Edit popup's own Next
   button (see weNextTarget), so stepping through sections in the popup
   visits nurseries in the same order a scroll down this tab would —
   two readers of one list must not draw it in two different orders. */
function scheduleNurseryNames() {
  const names = capNurseries().filter(n => capPlots(n).length);
  return names.length ? names : Object.keys(NURSERY_PLOTS);
}

function renderSchedSummary() {
  const box = document.getElementById('sched-summary');
  if (!box) return;
  const m = getMonth();
  const list = scheduleNurseryNames().map(name => ({ label: name, key: schedKey(name) }));

  if (!list.length) {
    box.innerHTML = '<div class="set-empty">No nurseries yet — they come from Seedling Stock.</div>';
    return;
  }
  box.innerHTML = list.map(it => summaryTable(it, m)).join('');
}

function summaryTable(it, m) {
  const n = it.key, label = it.label;
  if (!n) {
    return `<div class="ss-wrap">
      <div class="ss-head"><div class="ss-name">${esc(label)}</div></div>
      <div class="set-empty" style="padding:16px;">This nursery is in Seedling Stock but not on
        the maintenance schedule yet, so there is nothing to summarise.</div></div>`;
  }
  /* The columns are the MONTH'S weeks now, not one work's rounds — because
     the four works no longer share a week list, and four rows each with its
     own columns is not a table. A work simply has no tick in a week it does
     not run in, which is the truth and reads as one. */
  const blocks = blocksUsed(n, m);
  /* A plain label, not a button. Dates are set inside the Edit popup, with
     the chemicals and the ticks they belong to — a header that opened its
     own little date box was a second place to do one thing. */
  const head = '<tr>' +
    '<th class="ss-work">Work</th>' +
    /* The week and its dates used to be here AND again on the plot rows
       below, misaligned against each other. They are stated once now, on the
       expanded rows, next to the ticks they describe. */
    blocks.map(() => '<th class="ss-wkcol"></th>').join('') +
    (blocks.length ? '' : '<th class="ss-none-th">No weeks set yet</th>') +
    '<th class="ss-act">Actions</th></tr>';

  const rows = WORKS.map(work => {
    const on = blocks.map(b => plotsAtSlot(work.key, b, n, m).length);
    const gap = blocks.length ? '' :
      '<td class="ss-cell ss-empty-cell">Open Edit to add one</td>';
    const open = _expanded[n + '|' + work.key];
    let r = `<tr class="ss-row${open ? ' is-open' : ''}">` +
      `<td class="ss-work">${esc(work.label)}</td>` +
      on.map((count, k) => `<td class="ss-cell${count ? ' on' : ''}">` +
        (count ? `<span class="ss-tick" title="${count} plot${count === 1 ? '' : 's'}">&#10003;</span>` : '&ndash;') +
        '</td>').join('') + gap +
      `<td class="ss-act">` +
        `<button type="button" class="ss-btn" title="${open ? 'Hide the plots' : 'Show the plots'}" ` +
          `onclick="toggleSummaryRow('${esc(n)}','${work.key}')">${open ? '&#9650;' : '&#9660;'}</button>` +
        `<button type="button" class="ss-btn ss-btn-edit" title="Edit this work" ` +
          `onclick="openWorkEditor('${esc(n)}','${work.key}')">${PENCIL_SVG}</button>` +
      `</td></tr>`;

    if (open) {
      r += expandedPlots(n, work.key, m, blocks);
    }
    return r;
  }).join('');

  /* An expanded nursery takes the whole row. Two cards abreast is right for
     reading four ticks across; it is not enough for a plot list with four
     weeks, a Set column and the buttons, which pushed Actions off the edge
     and made closing the panel a horizontal scroll. Opening one is the
     moment there is more to show, so that is the moment it gets the room. */
  const anyOpen = WORKS.some(w => _expanded[n + '|' + w.key]);

  return `<div class="ss-wrap${anyOpen ? ' is-wide' : ''}">
      <div class="ss-head">
        <div class="ss-name">${esc(label)}</div>
        <div class="ss-count">${blocks.length} week${blocks.length === 1 ? '' : 's'}</div>
        <button type="button" class="ss-dl" title="Download ${esc(label)}'s schedule"
          onclick="openPdfModal('${esc(n)}')">&#11015;</button>
      </div>
      <div class="tbl-wrap"><table class="ss-table">
        <thead>${head}</thead><tbody>${rows}</tbody></table></div>
    </div>`;
}

/* ── How much to draw from the store ───────────────────────────────────
   The tick grid says WHERE a work happens. This says what it costs: plots,
   seedlings, and the chemical and sticker to cover them.

   ONE WORK, not the nursery. The figures only mean anything under the
   chemical they were worked out from, and a work's chemical changes from
   week to week — so this is drawn inside that work's own expanded panel,
   under the plots it counted. It used to sit in a block at the foot of the
   card, four tables deep and away from the ticks each one was the sum of.

   Empty string when the work has no week in this month: a table of dashes
   is not information. */
function workTotalsTable(n, kind, m) {
  const work = WORKS.find(w => w.key === kind);
  const weeks = weeksOf(n, m, kind);
  if (!work || !weeks.length) return '';
  const cols = [];
  weeks.forEach(w => weCols(kind, w.slot, n, m)
    .forEach(c => cols.push({ slot: w.slot, c })));
  if (!cols.length) return '';

  const per = cols.map(x => weColTotals(kind, x.slot, x.c.ci, n, m));
  // Every column of one work asks the same questions, so row 0 names them.
  const labels = per[0].map(r => r.label);
  const head = '<tr><th class="st-lbl">' + esc(work.label) + '</th>' +
    cols.map(x => '<th><span class="st-wk">Week ' + (x.slot + 1) + '</span>' +
      '<span class="st-what">' + esc(x.c.val || x.c.label) + '</span></th>').join('') +
    '</tr>';
  const body = labels.map((lb, r) => '<tr><td class="st-lbl">' + esc(lb) + '</td>' +
    per.map(p => '<td>' + esc(String(p[r].value)) + '</td>').join('') + '</tr>').join('');
  return '<div class="tbl-wrap st-wrap"><table class="st-table">' +
    '<thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
}

/* ── What "expand" shows ───────────────────────────────────────────────
   Plots down, weeks across, one table — EVERY plot, not only the ticked
   ones. It listed just what was set, which made the panel a different shape
   every time and gave no way to see that a plot had been MISSED, which is
   the thing you open it to check. A plot with nothing set is still a row;
   its weeks are simply empty.

   One run rather than blocks of ten flowing right: the blocks repeated the
   week header beside itself, and two "PLOT 1 2 3 4 5" headers side by side
   read as ten weeks at a glance. One column of plots cannot be misread, and
   the panel is a table, which is what it always was pretending to be. */
function expandedPlots(n, kind, m, blocks) {
  const weeks = weeksOf(n, m, kind);
  const plots = NURSERY_PLOTS[n] || [];
  const span = blocks.length + 2;
  if (!plots.length) {
    return `<tr class="ss-detail"><td colspan="${span}" class="ss-none">` +
           'No plots in this nursery.</td></tr>';
  }

  /* One cell per COLUMN OF THE TABLE ABOVE, not per round of this work.
     These are rows of the summary table itself now — a nested table inside a
     colspan cell sets its own column widths, which is why the plot ticks
     never lined up under the week they belonged to however the padding was
     tuned. A work with no round in a block gets an empty cell there, which
     is also the honest thing to show. */
  const at = {};
  weeks.forEach((w, k) => { at[w.slot] = new Set(plotsInWeek(kind, k, n, m)); });

  const head = `<tr class="ss-detail xp-head"><td class="xp-plot">Plot</td>` +
    blocks.map(b => {
      if (!at[b]) return '<td class="xp-none"></td>';
      const r = blockRange(b + 1, m);
      /* The dates live here now, under the week they describe and beside
         the ticks they govern. */
      return `<td><div class="xp-wk">Wk ${b + 1}</div>` +
             `<div class="xp-wk-d">${ordinalDay(r.from)}\u2013${ordinalDay(r.to)}</div></td>`;
    }).join('') +
    '<td class="xp-tot">Set</td></tr>';

  const body = plots.map(pl => {
    const hits = blocks.map(b => (at[b] ? at[b].has(pl) : null));
    const nOn = hits.filter(Boolean).length;
    return `<tr class="ss-detail xp-row${nOn ? '' : ' xp-blank'}">` +
      `<td class="xp-plot">${esc(pl)}</td>` +
      hits.map(on => on === null ? '<td class="xp-none"></td>'
                   : on ? '<td class="xp-on">&#10003;</td>'
                        : '<td class="xp-off"></td>').join('') +
      `<td class="xp-tot">${nOn || ''}</td></tr>`;
  }).join('');

  /* And what those ticks come to. It sits at the foot of the plots it
     counted rather than at the foot of the card, so the answer is beside
     the question. A nested table in a colspan cell sets its own column
     widths — which is exactly what is wanted here, since the totals have
     one column per CHEMICAL and the grid above has one per week. */
  const tot = workTotalsTable(n, kind, m);
  const foot = tot
    ? `<tr class="ss-detail xp-sum"><td colspan="${span}">${tot}</td></tr>`
    : '';

  return head + body + foot;
}

function toggleSummaryRow(n, kind) {
  const k = n + '|' + kind;
  _expanded[k] = !_expanded[k];
  renderSchedSummary();
}

/* ── The editor: one work, one nursery, the WHOLE month ────────────────
   It used to open on a single week, which meant setting up a month of P & D
   was four trips through the same popup — and the summary row it was opened
   from is about the month, so a popup about one week answered a question
   nobody had asked.

   Now every week is in it at once: the plots down the side, the weeks across,
   and each week's own chemicals or fertilisers above the grid.

   ── Cancel actually cancels ──
   Ticks write through as they are made, the way they do everywhere else in
   this page — a tick that looks done and is not is how ticks get lost. That
   left Close as the only way out and no way back, so the state this work
   holds is COPIED when the popup opens and put back if you cancel. What is
   copied is the whole of that work: its ticks and its configuration, since
   changing a chemical mid-edit is exactly the thing somebody wants to undo. */
/* _we is declared at the top of the file with the summary's other state.
   { n, kind, before: {…} } — `before` is the copy Cancel puts back.

   The parts of the month's state one work owns. Cancel restores these and
   nothing else, so a tick made on ANOTHER work while this popup was open —
   impossible today, but the popup is modal by convention, not by lock — is
   not rolled back with it. */
/* Everything a week touches — which is everything. Adding or removing a
   week adds or removes a ROUND of all four works, so a Cancel that only put
   back the work whose popup was open would leave the other three carrying
   a round that no longer has a week. One snapshot of the month. */
const WORK_STATE_KEYS = ['weeks',
  'pd', 'pdConfig', 'weeding',
  'manuring', 'manuringConfig', 'interrow', 'interrowConfig'];

function openWorkEditor(n, kind) {
  const m = getMonth(), s = getState(n, m);
  const before = {};
  WORK_STATE_KEYS.forEach(k => {
    before[k] = JSON.parse(JSON.stringify(s[k] === undefined ? null : s[k]));
  });
  _we = { n, kind, before };
  document.getElementById('we-modal').classList.add('open');
  renderWorkEditor();
  syncWeNextButton();
}

function closeWorkEditor() {
  document.getElementById('we-modal').classList.remove('open');
  _we = null;
}

/* Save is just "stop editing": every tick is already written. It publishes
   what is held rather than gathering it, so there is nothing here that could
   disagree with what the popup was showing. */
/* Keeps the schedule and PUBLISHES it. The Schedule tab used to carry a
   "Save Schedule" button whose only job was publishing the flat task list
   the worker app reads (nops_maint_published); that button has gone, so
   this is where publishing happens — at the one moment somebody has said
   they are finished with a nursery's week. Without it the ticks would save
   and the field would never be told.

   Pulled out of saveWorkEditor so weNext() can do the same review-and-sync
   on its way to the next section, rather than leaving every section but
   the last one ticked but never published. */
function syncCurrentWork() {
  if (!_we) return;
  const n = _we.n, m = getMonth();
  persistState(n, m);
  /* PUBLISH IS ITS OWN TICK. Somebody who may tick the schedule and not
     publish it saves a DRAFT: nops_maint_state carries it, the phones go
     on reading nops_maint_published, and whoever holds Publish sends it. */
  if (mayDo('publish_schedule')) {
    try { saveSchedule(n, true); } catch (e) { console.warn('[maint] publish failed:', e); }
  }
  renderSchedSummary();
}

function saveWorkEditor() {
  syncCurrentWork();
  closeWorkEditor();
}

/* The nursery keys stepped through by Next — the same order the summary
   lists them in, filtered to the ones actually on the schedule (a nursery
   Seedling Stock knows and this page does not has nothing to open). */
function weNurseryKeys() {
  return scheduleNurseryNames().map(schedKey).filter(Boolean);
}

/* Where Next goes from here: the next work of this nursery, or — off the
   end of WORKS — the first work of the next nursery. null off the end of
   the whole list, which is what greys the button rather than wrapping
   back to the start: looping silently back to a nursery already finished
   reads as the list never ending. */
function weNextTarget() {
  if (!_we) return null;
  const wi = WORK_KEYS.indexOf(_we.kind);
  if (wi >= 0 && wi < WORK_KEYS.length - 1) return { n: _we.n, kind: WORK_KEYS[wi + 1] };
  const keys = weNurseryKeys();
  const ni = keys.indexOf(_we.n);
  if (ni >= 0 && ni < keys.length - 1) return { n: keys[ni + 1], kind: WORK_KEYS[0] };
  return null;
}

/* Says where Next is actually going, so the button reads "Next: Manuring"
   rather than a bare "Next" that gives no hint it is about to leave the
   nursery you are looking at. Greyed with a title saying why at the very
   end, the same choice every other stepper on this page makes for the
   same reason: a control that disappears is one people stop trusting to
   be where it was. */
function syncWeNextButton() {
  const btn = document.getElementById('we-next');
  const label = document.getElementById('we-next-label');
  if (!btn || !label) return;
  const target = weNextTarget();
  if (!target) {
    btn.disabled = true;
    btn.title = 'This is the last section on the schedule';
    label.textContent = 'Next';
    return;
  }
  btn.disabled = false;
  const work = WORKS.find(w => w.key === target.kind);
  label.textContent = target.n === _we.n
    ? `Next: ${work.label}`
    : `Next: ${stockLabel(target.n)} · ${work.label}`;
  btn.title = `Review and sync this section, then open ${label.textContent.replace(/^Next: /, '')}`;
}

/* Reviews and syncs the section on screen — same as Save & Sync — then
   opens the next one instead of closing, so a nursery's four jobs (and the
   next nursery's) can be worked straight through without a close-and-reopen
   between each. */
function weNext() {
  if (!_we) return;
  const target = weNextTarget();
  if (!target) return;
  syncCurrentWork();
  openWorkEditor(target.n, target.kind);
}

function cancelWorkEditor() {
  if (!_we) { closeWorkEditor(); return; }
  const { n, before } = _we;
  const m = getMonth(), s = getState(n, m);
  let changed = false;
  Object.keys(before).forEach(k => {
    if (JSON.stringify(s[k]) !== JSON.stringify(before[k])) changed = true;
  });
  if (changed && !confirm('Undo everything changed since this window opened?')) return;
  Object.keys(before).forEach(k => {
    s[k] = JSON.parse(JSON.stringify(before[k]));
  });
  if (changed) { persistState(n, m); autoSyncRecords(); }
  closeWorkEditor();
  renderSchedSummary();
  // Every work, not just this one: a cancelled week was all four's week.
  WORKS.forEach(w => redrawSheet(w.key));
}

/* The old sheets are gone from this tab but their renderers are still called
   from renderAll, and they no-op without a table. Kept in one place so a
   sheet brought back gets repainted from here without another edit. */
function redrawSheet(kind) {
  try { ({ pd: renderPD, manuring: renderManuring, weeding: renderWeeding,
            interrow: renderInterrow })[kind](); } catch (_) {}
}

/* The sub-columns one round has, whatever shape the work keeps them in. */
function roundColumns(kind, i, n, m) {
  const s = getState(n, m);
  if (kind === 'pd') return [{ label: 'Pest', ci: 0 }, { label: 'Disease', ci: 1 }];
  if (kind === 'weeding') return [{ label: 'Round ' + (i + 1), ci: 0 }];
  const cfg = (kind === 'manuring' ? s.manuringConfig : s.interrowConfig)[i] || [];
  return cfg.map((c, ci) => ({ label: c.name || c.chem || ('Column ' + (ci + 1)), ci }));
}

/* What one week's column asks for, and what its ticks mean.

   P & D asks twice — pest and disease can go on different plots in the
   same week — so it has two sub-columns. Manuring and Interrow have as
   many as their config holds, one per fertiliser or chemical. Weeding has
   one, and nothing to choose.

   Both sprays also carry an ACTIVATOR — the sticker that goes in the tank
   with the chemical. It used to be left off here, on the grounds that a
   sticker goes in every tank whatever else does. That was wrong twice
   over: the answer differs between pest and disease and between interrow
   rounds, and the sheets that used to hold the picker are no longer on
   the Schedule tab, so there was nowhere left to change it. */
/* Every week needs a round behind it, in all three configs. addWeek() makes
   one as it goes, but a month can reach the editor with more weeks than
   rounds — carried forward from a shorter month, or saved before addWeek
   existed. That left weCols() returning [], which became colspan="0"; a
   browser reads that as "to the end of the column group", which is why
   Manuring drew a white band where weeks 3 and 4 should have been. */
/* A round with no chemicals behind it is a column of ticks that says
   nothing about what is being sprayed or fed in it. Every block a work
   actually uses gets a config; the blocks it does not use are left alone,
   so an empty slot stays empty rather than being filled with a copy of
   somebody else's week. */
function ensureRounds(n, m) {
  const s = getState(n, m);
  if (!s.pdConfig) s.pdConfig = {};
  weeksOf(n, m, 'pd').forEach(wk => {
    const w = 'W' + (wk.slot + 1);
    if (!s.pdConfig[w]) {
      // The nearest earlier week is the best guess at what this one sprays.
      let prev = null;
      for (let b = wk.slot; b >= 1 && !prev; b--) prev = s.pdConfig['W' + b];
      s.pdConfig[w] = prev ? JSON.parse(JSON.stringify(prev)) : defaultPDConfig().W1;
    }
  });
  [['manuring', 'manuringConfig', defaultManuringConfig],
   ['interrow', 'interrowConfig', defaultInterrowConfig]]
    .forEach(([kind, key, mk]) => {
      if (!Array.isArray(s[key])) s[key] = mk();
      /* Blocks this work does not use still need to BE something: the array
         is read straight through by autoSyncRecords and the PDF. */
      for (let b = 0; b < WEEK_BLOCKS; b++) if (!Array.isArray(s[key][b])) s[key][b] = [];
      weeksOf(n, m, kind).forEach(wk => {
        while (s[key].length <= wk.slot) s[key].push([]);
        if (!s[key][wk.slot] || !s[key][wk.slot].length) {
          let prev = null;
          for (let b = wk.slot - 1; b >= 0 && !prev; b--) prev = s[key][b];
          s[key][wk.slot] = JSON.parse(JSON.stringify(prev || mk()[0]));
        }
      });
    });
}

function weCols(kind, i, n, m) {
  const s = getState(n, m);
  if (kind === 'pd') {
    const w = 'W' + (i + 1);
    if (!s.pdConfig[w]) s.pdConfig[w] = defaultPDConfig().W1;
    const c = s.pdConfig[w];
    return [
      { ci: 0, label: 'Pest', opts: chemNames('pest'), val: c.P,
        onSel: `updatePDChem('${w}','P',this.value);renderWorkEditor()`,
        dose: c.P_dose, unit: c.P_unit,
        onDose: `updatePDDose('${w}','P_dose',+this.value)`,
        label2: 'Activator', opts2: taggedNames('sticker'), val2: c.P_sticker,
        onSel2: `updatePDChem('${w}','P_sticker',this.value);renderWorkEditor()`,
        dose2: c.P_sticker_dose, unit2: c.P_sticker_unit,
        onDose2: `updatePDDose('${w}','P_sticker_dose',+this.value)` },
      { ci: 1, label: 'Disease', opts: chemNames('disease'), val: c.D,
        onSel: `updatePDChem('${w}','D',this.value);renderWorkEditor()`,
        dose: c.D_dose, unit: c.D_unit,
        onDose: `updatePDDose('${w}','D_dose',+this.value)`,
        label2: 'Activator', opts2: taggedNames('sticker'), val2: c.D_sticker,
        onSel2: `updatePDChem('${w}','D_sticker',this.value);renderWorkEditor()`,
        dose2: c.D_sticker_dose, unit2: c.D_sticker_unit,
        onDose2: `updatePDDose('${w}','D_sticker_dose',+this.value)` }
    ];
  }
  if (kind === 'weeding') return [{ ci: 0, label: 'Weeding' }];

  const many = kind === 'manuring';
  const cfg = (many ? s.manuringConfig : s.interrowConfig)[i] || [];
  const word = many ? 'Fertiliser' : 'Chemical';
  return cfg.map((c, ci) => ({
    ci,
    label: cfg.length > 1 ? `${word} ${ci + 1}` : word,
    opts: many ? fertNames('monthly') : taggedNames('interrow'),
    val: many ? c.name : c.chem,
    onSel: many
      ? `updateManuringChem(${i},${ci},this.value);renderWorkEditor()`
      : `updateInterrowChem(${i},${ci},this.value);renderWorkEditor()`,
    dose: many ? c.dose : c.chem_dose,
    unit: many ? (c.unit || 'gm') : (c.chem_unit || 'mL'),
    onDose: many
      /* THREE arguments. updateManuringDose(ri, ci, v) does not take a field
         name — Interrow's does, and this was written to match it. The dose
         then arrived as the fourth argument, which is nowhere, and the
         string 'dose' was stored as the dose. A number input cannot show
         "dose", so the box went blank at the next repaint: type 45, tick a
         plot, watch the 45 vanish. */
      ? `updateManuringDose(${i},${ci},+this.value)`
      : `updateInterrowDose(${i},${ci},'chem_dose',+this.value)`,
    /* Manuring is spread dry and mixes nothing with it, so it gets no
       second control — only the two sprays do. */
    ...(many ? {} : {
      label2: 'Activator', opts2: taggedNames('sticker'), val2: interrowAct(c),
      onSel2: `updateInterrowAct(${i},${ci},this.value);renderWorkEditor()`,
      dose2: c.activator_dose, unit2: c.activator_unit || 'mL',
      onDose2: `updateInterrowDose(${i},${ci},'activator_dose',+this.value)`
    })
  }));
}

/* ── The popup ─────────────────────────────────────────────────────────
   One block per week: the week's number, its dates, what is being sprayed
   or fed in it, and every plot with a tick. That is the whole of a week,
   and it is asked for in the order somebody fills it in — when, with what,
   where.

   Weeks are made here rather than on the summary. The summary is a reading
   surface; this is the writing one, and a week made anywhere else would be
   a week with no dates and no chemicals until somebody came here anyway. */

/* A <select> whose value is not among its options shows the FIRST option
   instead — silently, and looking exactly like a saved answer. On a screen
   that says what to spray, that is the wrong kind of wrong, so a saved name
   the list no longer offers is carried in and marked rather than dropped. */
function weSel(opts, val, onch) {
  const missing = val && val !== '\u2014' && !opts.includes(val);
  const o = (missing ? [{ v: val, t: val + ' \u2014 no longer in the list' }] : [])
    .concat(opts.map(x => ({ v: x, t: x })));
  return `<select class="we-sel" onchange="${onch}">` +
    o.map(x => `<option value="${esc(x.v)}"${x.v === val ? ' selected' : ''}>${esc(x.t)}</option>`).join('') +
    '</select>';
}

function weNum(val, onch) {
  return `<input class="we-num" type="number" min="0" step="0.01" value="${val ?? ''}" oninput="${onch}">`;
}

/* Is this plot ticked in this column? Asked of a state handed in, because
   the totals below are wanted for nurseries the editor does not have open. */
function weColTicked(kind, i, ci, plot, s) {
  if (kind === 'pd')      return !!(s.pd['W' + (i + 1)]?.[plot]?.[ci === 0 ? 'P' : 'D']);
  if (kind === 'weeding') return !!(s.weeding[plot]?.['R' + (i + 1)]);
  return !!((s[kind][plot] || [])[i] || [])[ci];
}

/* What this work mixes for one week — the chemical, and under it the
   activator that goes in the tank with it. See weCols() above. */
function weTicked(kind, i, ci, plot) {
  return weColTicked(kind, i, ci, plot, getState(_we.n, getMonth()));
}

/* ── The figures a schedule exists to produce ──────────────────────────
   How many plots, how many seedlings in them, and how much of each thing
   that goes in the tank it takes to cover them. Every one of the old
   full-width sheets ended in these four rows, and they are the reason the
   sheets were printed: a schedule that does not say how much to draw from
   the store is a schedule somebody does arithmetic on at six in the
   morning. When the sheets came off the Schedule tab the arithmetic went
   with them. This puts it back, in both the places it is now wanted —
   along the bottom of the editor, and under the summary table.

   ONE function for both, because two copies of a calculation are two
   answers waiting to disagree about how much Bond to sign out. */
function weColTotals(kind, i, ci, n, m) {
  const s = getState(n, m), plots = NURSERY_PLOTS[n] || [];
  const on = p => weColTicked(kind, i, ci, p, s);
  const nPlots = plots.filter(on).length;
  /* Both are wanted: the seedling count for its own row, and the per-plot
     list for the usage, which is a sum of per-plot amounts now. */
  const caps = plotCaps(n, plots, on);
  const seed = sumSeedlings(n, plots, on);
  const rows = [
    { label: t('sum.jumlahPlot'),  value: nPlots || '—' },
    { label: t('sum.jumlahBibit'), value: seed ? seed.toLocaleString() : '—' }
  ];
  // Weeding mixes nothing, so there is nothing to draw from the store.
  if (kind === 'weeding') return rows;

  if (kind === 'manuring') {
    const c = ((s.manuringConfig || [])[i] || [])[ci] || {};
    const u = calcFertUsage(caps, c.name, c.dose, 1);
    rows.push({ label: t('sum.maxBaja'), value: u.kg });
    rows.push({ label: t('sum.bags'),    value: u.bags });
    return rows;
  }

  if (kind === 'pd') {
    const c = (s.pdConfig || {})['W' + (i + 1)] || {};
    const f = ci === 0 ? 'P' : 'D';
    rows.push({ label: t('sum.maxRacun'),
                value: calcMaxChem(caps, c[f], c[f + '_dose'], c[f + '_unit']) });
    /* No chemical means no tank and no sticker means nothing in it. Either
       way the sticker figure is not zero — it is not asked. */
    rows.push({ label: t('sum.maxBond'),
                value: (!caps.length || c[f] === '—' || c[f + '_sticker'] === '—') ? '—'
                  : calcMaxChem(caps, c[f + '_sticker'], c[f + '_sticker_dose'],
                                c[f + '_sticker_unit']) });
    return rows;
  }

  const c = ((s.interrowConfig || [])[i] || [])[ci] || {};
  rows.push({ label: t('sum.maxRacun'),
              value: calcMaxChem(caps, c.chem, c.chem_dose, c.chem_unit) });
  rows.push({ label: t('sum.maxActivator'),
              value: (!caps.length || !c.activator_dose) ? '—'
                : calcMaxChem(caps, interrowAct(c), c.activator_dose, c.activator_unit) });
  return rows;
}

function weToggle(kind, i, ci, plot, skipRender) {
  if (!canEditSchedule || !_we) return;
  const n = _we.n, m = getMonth(), s = getState(n, m);
  if (kind === 'pd') {
    const w = 'W' + (i + 1);
    if (!s.pd[w]) s.pd[w] = {};
    if (!s.pd[w][plot]) s.pd[w][plot] = { P: false, D: false };
    const f = ci === 0 ? 'P' : 'D';
    s.pd[w][plot][f] = !s.pd[w][plot][f];
  } else if (kind === 'weeding') {
    if (!s.weeding[plot]) s.weeding[plot] = {};
    const r = 'R' + (i + 1);
    s.weeding[plot][r] = !s.weeding[plot][r];
  } else {
    if (!s[kind][plot]) s[kind][plot] = [];
    if (!s[kind][plot][i]) s[kind][plot][i] = [];
    s[kind][plot][i][ci] = !s[kind][plot][i][ci];
  }
  if (skipRender) return;
  persistStateSoon(n, m);
  autoSyncRecords();
  keepingScroll(renderWorkEditor);
  renderSchedSummary();
  redrawSheet(kind);
}

/* One repaint for the whole column, not one per plot — 52 plots through the
   single-tick path is 52 renders of a table nobody has seen yet. */
function weToggleAll(kind, i, ci) {
  if (!canEditSchedule || !_we) return;
  const n = _we.n, m = getMonth(), plots = NURSERY_PLOTS[n] || [];
  const all = plots.every(p => weTicked(kind, i, ci, p));
  plots.forEach(p => { if (weTicked(kind, i, ci, p) === all) weToggle(kind, i, ci, p, true); });
  persistStateSoon(n, m);
  autoSyncRecords();
  keepingScroll(renderWorkEditor);
  renderSchedSummary();
  redrawSheet(kind);
}

/* The week's dates. Written straight through like the ticks, because the
   popup's Cancel already puts the whole work back — and s.weeks is in that
   snapshot, so a date changed and cancelled goes back with everything else. */
/* Changing a round's dates can move it into another week of the month, and
   its ticks and chemicals have to go with it — they are filed under the
   block, not under the row. Without the move, dragging a round from the 8th
   to the 15th leaves everything ticked in week 2 and shows an empty week 3,
   which is the numbering bug again one level down.
 *
 * A move onto a block this work already uses is refused rather than allowed
 * to overwrite it: two rounds cannot share one set of ticks, and silently
 * eating the other one's plots is the worst of the three things that could
 * happen here. */
function weSetDate(i, which, value) {
  if (!canEditSchedule || !_we) return;
  const n = _we.n, m = getMonth(), kind = _we.kind;
  const day = +String(value || '').slice(-2);
  const days = daysInMonthLabel(m);
  if (!day || day < 1 || day > days) return;

  const shown = weeksOf(n, m, kind);
  const wk = shown.find(x => x.slot === i);   // `i` is the block, not the row
  if (!wk) return;
  const list = workWeeks(n, m, kind);
  const at = list.findIndex(x => +x.from === wk.from);
  const w = list[at];
  if (!w) return;

  const wasSlot = weekNoOfDay(w.from) - 1;
  const from = which === 'from' ? day : Math.min(+w.from, day);
  const nowSlot = weekNoOfDay(from) - 1;

  if (nowSlot !== wasSlot &&
      shown.some(x => x.slot === nowSlot && x.from !== wk.from)) {
    alert(`This work already has a round in week ${nowSlot + 1}.\n\n` +
          'Two rounds of the same work cannot share a week — move or remove ' +
          'the other one first.');
    renderWorkEditor();
    return;
  }

  if (which === 'from') { w.from = day; if (+w.to < day) w.to = day; }
  else                  { w.to = day;   if (+w.from > day) w.from = day; }
  if (nowSlot !== wasSlot) moveSlot(n, m, kind, wasSlot, nowSlot);

  persistStateSoon(n, m);
  renderWorkEditor();
  renderSchedSummary();
}

function weAddWeek() {
  if (!_we) return;
  const i = addWeek(_we.n, getMonth(), _we.kind);
  if (i < 0) return;
  renderWorkEditor();
  renderSchedSummary();
  /* The new column is off the right edge of a month with a few weeks in
     it, so the scroller is sent there rather than leaving somebody to
     wonder whether the button did anything. */
  const box = document.querySelector('#we-body .we-scroll');
  if (box) box.scrollTo({ left: box.scrollWidth, behavior: 'smooth' });
}

function weRemoveWeek(slot) {
  if (!_we) return;
  const at = weeksOf(_we.n, getMonth(), _we.kind).findIndex(w => w.slot === slot);
  if (at < 0) return;
  removeWeek(_we.n, getMonth(), _we.kind, at);
  renderWorkEditor();
  renderSchedSummary();
}

/* ── More than one thing in the same week ──────────────────────────────
   A week is one visit to a plot, but not necessarily one product. The
   nursery puts Yaramila on some plots and organic matter on others in the
   same seven days, and until now that meant either a second week with the
   wrong dates on it or a second nursery-month kept in somebody's head.

   The payload has always allowed it — manuringConfig and interrowConfig are
   [round][column], and autoSyncRecords, the PDF and the phone all read the
   columns rather than assuming one. Only the screen was missing the button.

   P & D has its two columns already, Pest and Disease, and they are what the
   work IS rather than a choice; weeding mixes nothing. So the control shows
   on the two works where a column means "and this product as well". */
const WE_MULTI_COL = { manuring: 'manuringConfig', interrow: 'interrowConfig' };

/** A blank column, in the shape the work keeps them in. */
function weBlankCol(kind) {
  return kind === 'manuring'
    ? { name: 'Yaramila', dose: 20, unit: 'gm' }
    : { chem: 'Basta', chem_dose: 200, chem_unit: 'mL',
        activator: 'Activator', activator_dose: 15, activator_unit: 'mL' };
}

function weAddCol(i) {
  if (!canEditSchedule || !_we) return;
  const kind = _we.kind, key = WE_MULTI_COL[kind];
  if (!key) return;
  const n = _we.n, m = getMonth(), s = getState(n, m);
  ensureRounds(n, m);
  const round = s[key][i];
  /* As many columns as there are products to put in them — see the cap in
     renderWorkEditor, which greys + at the same number. Six is the floor,
     not the rule: it is what this used to be fixed at, and the button must
     not become stricter than it was while the Setting list is loading. */
  const stock = (kind === 'manuring' ? fertNames('monthly') : taggedNames('interrow'))
    .filter(x => x !== '—').length;
  if (!round || round.length >= Math.max(6, stock)) return;
  /* The index the new column takes, fixed BEFORE the push. A plot's ticks
     are not guaranteed to be as long as the column list — see weRemoveCol —
     and pushing onto a short array puts the new column's tick under an
     earlier column's number. Write it at its own index instead. */
  const ci = round.length;
  round.push(weBlankCol(kind));
  (NURSERY_PLOTS[n] || []).forEach(pl => {
    if (!s[kind][pl]) s[kind][pl] = [];
    if (!Array.isArray(s[kind][pl][i])) s[kind][pl][i] = [];
    s[kind][pl][i][ci] = false;
  });
  persistStateSoon(n, m);
  autoSyncRecords();
  renderWorkEditor();
  renderSchedSummary();
  redrawSheet(kind);
}

function weRemoveCol(i) {
  if (!canEditSchedule || !_we) return;
  const kind = _we.kind, key = WE_MULTI_COL[kind];
  if (!key) return;
  const n = _we.n, m = getMonth(), s = getState(n, m);
  const round = s[key] && s[key][i];
  /* On the LAST column, − removes the week. A week with no column has no
     chemical and no ticks, so it is not a thing that can exist — which used
     to mean the button simply went dead at one column and gave no reason.
     Taking the last product out of a week IS taking the week out: that is
     what somebody pressing it there means, and removeWeek says exactly what
     will go before it goes. */
  if (!round || round.length <= 1) { weRemoveWeek(i); return; }
  const ci = round.length - 1;
  const plots = NURSERY_PLOTS[n] || [];
  /* The last column's ticks go with it. Said out loud when there are any,
     because a column removed by mistake takes a morning's planning with it
     and nothing on screen would show what had gone. */
  const ticked = plots.filter(pl => weTicked(kind, i, ci, pl)).length;
  if (ticked && !confirm(
      `Remove the last column of week ${i + 1}? ${ticked} plot${ticked === 1 ? '' : 's'} `
      + 'ticked in it will lose that tick.')) return;
  round.pop();
  /* Remove the tick belonging to the COLUMN that went, by its index — not
     whatever happens to be last in the array.

     A plot's tick list is not the same length as the column list. A month
     carried forward can arrive with one entry against three columns, and a
     seeded one with three against one. pop() on the short case took the
     entry at the END, which was the FIRST column's tick: add a fertiliser,
     drop it again, and the ticks you had made vanished with it. */
  plots.forEach(pl => {
    const arr = s[kind][pl] && s[kind][pl][i];
    if (Array.isArray(arr) && arr.length > ci) arr.splice(ci, 1);
  });
  persistStateSoon(n, m);
  autoSyncRecords();
  renderWorkEditor();
  renderSchedSummary();
  redrawSheet(kind);
}

/* ── One table, not a stack of them ────────────────────────────────────
   The weeks used to be blocks down the page, each with its own copy of the
   plot list — the same fourteen names printed once per week, so comparing
   week 1 with week 3 meant scrolling past everything between them.

   The plots are a column, once, and the weeks go across: a plot is a row
   whatever week you are reading, which is the question this screen is
   asked. Under each week's dates sit its own chemical choices, directly
   over the ticks they govern. Add Week adds a column to the right. */
function renderWorkEditor() {
  if (!_we) return;
  const { n, kind } = _we;
  const m = getMonth(), iso = monthISO(m), days = daysInMonthLabel(m);
  const work = WORKS.find(w => w.key === kind);
  const weeks = weeksOf(n, m, kind);
  ensureRounds(n, m);   // no week without a round behind it

  /* Only plots with a capacity on record get a row — a plot whose capacity
     reads "—" on Setting (the -R reserve plots, mostly) holds nothing to
     spray and only pads the list (asked off, Sep 2026). Its figures were
     already nothing: capacityOf() is what every total below reads. The one
     exception is a plot that already carries a tick in this month — that
     row stays visible whatever its capacity, so recorded work can never
     silently vanish from the editor. */
  const _s0 = getState(n, m);
  const _hasTick = (p) => weeks.some(w => {
    const cs = weCols(kind, w.slot, n, m) || [];
    // The same (slot, ci) addressing the tick cells themselves render with.
    return (cs.length ? cs : [{ ci: 0 }]).some(c => weColTicked(kind, w.slot, c.ci, p, _s0));
  });
  const plots = (NURSERY_PLOTS[n] || []).filter(p => capacityOf(n, p) > 0 || _hasTick(p));

  document.getElementById('we-title').textContent = `${stockLabel(n)} \u00b7 ${work.label}`;
  document.getElementById('we-sub').textContent = weeks.length
    ? `${weeks.length} week${weeks.length === 1 ? '' : 's'} in ${m}. Ticks save as you make them \u2014 Cancel puts them back.`
    : `No weeks in ${m} yet. Add Week starts one.`;

  const body = document.getElementById('we-body');
  if (!plots.length) { body.innerHTML = '<div class="set-empty">This nursery has no plots.</div>'; return; }
  if (!weeks.length) {
    body.innerHTML = '<div class="set-empty">No weeks yet. <b>Add Week</b> starts one, ' +
      'and every week you add becomes a column here.</div>';
    return;
  }

  /* Everything below addresses a week by its BLOCK (w.slot), not by its
     position in this list. The ticks, the chemicals and the configs are all
     filed under the block, and in a month whose rounds are not 1,2,3,4 in
     order the two numbers are different — passing the position is how a
     tick lands in the wrong week. */
  const cols = weeks.map((w) => {
    const c = weCols(kind, w.slot, n, m);
    /* colspan="0" means "to the end of the column group" to a browser, not
       "no columns" — the bug that put a white band where Manuring's later
       weeks should have been. ensureRounds() above should make this
       impossible; this makes it harmless if it ever is not. */
    return c.length ? c : [{ ci: 0, label: '\u2014' }];
  });
  const dayInput = (i, which, day) =>
    `<input class="we-date" type="date" value="${iso ? `${iso}-${String(day).padStart(2, '0')}` : ''}" ` +
    `min="${iso}-01" max="${iso}-${String(days).padStart(2, '0')}" ` +
    `onchange="weSetDate(${i},'${which}',this.value)">`;

  /* Three header rows: which week, when, and what goes in it. The dates
     get a row of their own because two date boxes are wider than the two
     tick columns underneath them, and squeezing them into the week band
     would set the column width from the widget rather than the data. */
  /* + and − sit on the LEFT of the week band and × on the right, because
     they are not the same size of act: one adds or drops a product inside
     the week, the other takes the week and every tick in it away. Side by
     side they would be three small buttons and one bad afternoon. */
  const colWord = kind === 'manuring' ? 'fertiliser' : 'chemical';
  /* How many columns a week may hold is not a number somebody chose — it is
     how many products there are to put in them. Six was an invented cap, and
     an invented cap on a screen whose whole point is "as many as you mix" is
     a screen that says no for no reason. The floor keeps it from being
     STRICTER than six while the Setting list is still loading. */
  const stock = (kind === 'manuring' ? fertNames('monthly') : taggedNames('interrow'))
    .filter(x => x !== '—').length;
  const cap = Math.max(6, stock);
  const colCtrl = (i, slot) => WE_MULTI_COL[kind]
    ? `<span class="we-col-n schedule-edit-ctrl">` +
        `<button type="button" title="Another ${colWord} in this week"` +
        ` aria-label="Add a column to week ${slot + 1}"` +
        ` onclick="weAddCol(${slot})"${cols[i].length >= cap ? ' disabled' : ''}>+</button>` +
        /* Never dead. On the last column it removes the WEEK, which is what
           taking the last product out of a week amounts to. */
        `<button type="button" title="${cols[i].length <= 1
          ? 'This is the only ' + colWord + ' — remove the whole week'
          : 'Drop the last ' + colWord + ' from this week'}"` +
        ` aria-label="${cols[i].length <= 1 ? 'Remove week ' + (slot + 1)
                                            : 'Remove a column from week ' + (slot + 1)}"` +
        ` onclick="weRemoveCol(${slot})">&minus;</button>` +
      `</span>`
    : '';

  const h1 = '<tr><th class="we-plot" rowspan="3">Plot</th>' +
    weeks.map((w, i) =>
      `<th colspan="${cols[i].length}" class="we-wk">` +
        colCtrl(i, w.slot) +
        `<span class="we-wk-n">Week ${w.slot + 1}</span>` +
        `<button type="button" class="we-week-x schedule-edit-ctrl" title="Remove this week"` +
        ` onclick="weRemoveWeek(${w.slot})">&times;</button></th>`).join('') + '</tr>';

  const h2 = '<tr>' + weeks.map((w, i) =>
    `<th colspan="${cols[i].length}" class="we-wk-d">` +
      dayInput(w.slot, 'from', w.from) + '<span class="we-to">to</span>' + dayInput(w.slot, 'to', w.to) +
    '</th>').join('') + '</tr>';

  /* The second control is the activator that goes in the tank with the
     first — Bond on a P&D week, the interrow activator on a spray round.
     It was left off on the grounds that a sticker goes in every tank
     whatever else does, so asking once a week was a question with one
     answer. It is not: the answer differs between the two sprays and
     between rounds, and with no picker here the only place to change it
     was a sheet the Schedule tab no longer shows. */
  /* The dose used to sit on a row of its own, under the chemical it
     belongs to — a line the office never asked for, and one more thing to
     scan down a column of twelve weeks to re-pair with its chemical. It is
     beside the chemical now, on the one row, in .we-col-row. */
  const h3 = '<tr>' + weeks.map((w, i) => cols[i].map((c, k) =>
    `<th class="we-col${k === 0 && i ? ' grp' : ''}">` +
      `<div class="we-col-l">${esc(c.label)}</div>` +
      (c.opts ? `<div class="we-col-row">${weSel(c.opts, c.val, c.onSel)}` +
                `<div class="we-col-d">${weNum(c.dose, c.onDose)}` +
                `<span class="we-cfg-u">${esc(c.unit || '')}</span></div></div>` : '') +
      (c.opts2 ? `<div class="we-col-l we-col-l2">${esc(c.label2)}</div>` +
                 `<div class="we-col-row">${weSel(c.opts2, c.val2, c.onSel2)}` +
                 `<div class="we-col-d">${weNum(c.dose2, c.onDose2)}` +
                 `<span class="we-cfg-u">${esc(c.unit2 || '')}</span></div></div>` : '') +
      `<button type="button" class="we-all" onclick="weToggleAll('${kind}',${w.slot},${c.ci})" ` +
      `title="Tick or clear every plot in this column" aria-label="Select all plots in this column">` +
      WE_ALL_ICON +
      `</button>` +
    '</th>').join('')).join('') + '</tr>';

  const rows = plots.map(pl => '<tr><td class="we-plot">' + esc(pl) + '</td>' +
    weeks.map((w, i) => cols[i].map((c, k) => {
      const on = weTicked(kind, w.slot, c.ci, pl);
      return `<td class="${k === 0 && i ? 'grp' : ''}"><button type="button" ` +
        `class="we-tick${on ? ' on' : ''}" ` +
        `onclick="weToggle('${kind}',${w.slot},${c.ci},'${esc(pl)}')" ` +
        `aria-pressed="${on}">${on ? '&#10003;' : ''}</button></td>`;
    }).join('')).join('') + '</tr>').join('');

  /* The totals, along the bottom, in the same columns as the ticks above
     them — a figure in its own column needs no legend to say which week and
     which chemical it belongs to. They sit in a <tfoot> pinned to the
     bottom of the scroll, because on a nursery with fifty-two plots the
     answer is otherwise fifty rows below the question. */
  const tot = weeks.map((w, i) => cols[i].map(c => weColTotals(kind, w.slot, c.ci, n, m)));
  const nTot = (tot[0] && tot[0][0]) ? tot[0][0].length : 0;
  const foot = nTot
    ? '<tfoot>' + Array.from({ length: nTot }, (_, r) =>
        '<tr class="we-tot"><td class="we-plot">' + esc(tot[0][0][r].label) + '</td>' +
        weeks.map((w, i) => cols[i].map((c, k) =>
          `<td class="${k === 0 && i ? 'grp' : ''}">${esc(String(tot[i][k][r].value))}</td>`
        ).join('')).join('') + '</tr>').join('') + '</tfoot>'
    : '';

  body.innerHTML = `<div class="tbl-wrap we-scroll"><table class="we-table">
      <thead>${h1}${h2}${h3}</thead><tbody>${rows}</tbody>${foot}</table></div>`;

  /* Every sticky row pinned to bottom:0 lands on the same line, and only
     the last one is visible — four rows of totals showing one. They have to
     be stacked, and only the browser knows how tall a row came out, so the
     offsets are measured rather than guessed at in the stylesheet. */
  const ft = body.querySelectorAll('tfoot tr');
  let off = 0;
  for (let r = ft.length - 1; r >= 0; r--) {
    const h = ft[r].getBoundingClientRect().height;
    ft[r].querySelectorAll('td').forEach(td => { td.style.bottom = off + 'px'; });
    off += h;
  }
}

/* ══ A JOB THE OFFICE ADDED, ON WORKER ACTIVITY ═══════════════════════════
   Everything about it is decided in the Add job window on Where Each Job Is
   Done ("全部东西要在pop out里面决定"): its name and description, where it is
   done, whether it is a side bar entry of its own or a SECTION of its own
   under an existing job's sheet ("我不要和transplanting贴在一起 要另外一个
   section but also under transplanting的side bar"), where its rows come
   from, which columns it shows and how a row's quantity is shared.

   ROWS:
     tp_plot     one row per plot on that month's Transplanting sheet, the
                 quantity being the plot's own Transplanting figure;
     tp_nursery  one row for the nursery, the quantity being every plot's
                 Transplanting figure added up ("全部transplanting号码加起来");
     manual      rows the office adds and keys.
   Transplanting rows are READ from the office's own Transplanting sheet --
   nothing goes to the FC Portal or a worker's phone, which see nothing of
   this ("新加的只有我们看得到").

   SPLIT: 'equal' divides a row among the workers ticked; 'each' takes the
   figure keyed under each name.

   ONE TABLE, nops_custom_job_rows, keyed (job_key, month, nursery, row_key):
   the ticks, the figures, Checked, and for a manual row its keyed cells. A
   linked quantity is written into `qty` only when the row is CHECKED, which
   is the rule Checked has everywhere on this page: it stops a figure being a
   formula. Until the SQL is run the section is drawn and every box is shut,
   with the file to run named. */
const CJ_TABLE = 'nops_custom_job_rows';
const CJ_ROWS = { tp_plot: 'Transplanting — one row per plot', tp_nursery: 'Transplanting — one row per nursery (all plots added up)', manual: 'Rows added and keyed by hand' };
const CJ_COLS = { date: 'Date', plot: 'Plot', batch: 'Batch', remark: 'Remark' };
const _cjCache = {};     // `${n}|${m}` -> { rows: {job: {rowKey: row}}, noTable, err }
const _cjLoading = {};

function cjOwnKeys() { return customJobs.filter(j => j.sidebar !== false).map(j => j.key); }
/* Mata Malam is an entry of the side bar and NOT a job: it has no scope row,
   no worker list and no pay, so it is kept out of PAYROLL_VIEW_KEYS, which
   every one of those reads. */
function payrollViewKeys() { return PAYROLL_VIEW_KEYS.concat(['mata_malam'], cjOwnKeys()); }
function cjUnder(host) { return customJobs.filter(j => j.sidebar === false && j.under === host); }

/* The side bar carries an entry for every job that asked for its own. */
function syncCustomSubnav() {
  const first = document.getElementById('pn-subtab-' + PAYROLL_VIEW_KEYS[0]);
  const box = first && first.parentNode;
  if (!box) return;
  const want = new Set(cjOwnKeys());
  box.querySelectorAll('.cj-subtab').forEach(b => { if (!want.has(b.dataset.cj)) b.remove(); });
  customJobs.filter(j => want.has(j.key)).forEach(j => {
    let b = document.getElementById('pn-subtab-' + j.key);
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'pn-subtab cj-subtab';
      b.id = 'pn-subtab-' + j.key;
      b.dataset.cj = j.key;
      b.addEventListener('click', () => switchPayrollView(j.key));
      box.appendChild(b);
    }
    b.textContent = j.label;
  });
  if (typeof orderJobSubnav === 'function') orderJobSubnav();
  _syncSubNav('pn-subtab-', payrollViewKeys(), _payrollView);
}

async function loadCustomJobRows(n, m) {
  const ck = n + '|' + m;
  if (!_supabase || _cjLoading[ck]) return;
  _cjLoading[ck] = true;
  try {
    const { data, error } = await _supabase.from(CJ_TABLE).select('*')
      .eq('month', m).eq('nursery', n).then(r => r, e => ({ error: e }));
    const out = { rows: {}, noTable: false, err: '' };
    if (error) {
      if (/does not exist|schema cache|relation/i.test(error.message || '')) out.noTable = true;
      else out.err = error.message || 'could not be read';
    } else {
      (data || []).forEach(r => { ((out.rows[r.job_key] ||= {}))[r.row_key] = r; });
    }
    _cjCache[ck] = out;
  } finally {
    _cjLoading[ck] = false;
    renderPayroll();
  }
}

/* The rows a job shows, before anything saved is laid over them. */
function cjBaseRows(job, n, m) {
  const st = _cjCache[n + '|' + m] || { rows: {} };
  const saved = st.rows[job.key] || {};
  if (job.rows === 'manual') {
    return Object.values(saved).sort((a, b) => String(a.created_at || a.row_key).localeCompare(String(b.created_at || b.row_key)))
      .map(s => ({ key: s.row_key, qty: Number(s.qty) || 0, date: s.date || '', plot: s.plot || '', batch: s.batch || '', manual: true }));
  }
  const tkey = _tpPayrollKey(n, m);
  if (_tpRecordsCache[tkey] === undefined) { if (!_tpRecordsLoading[tkey]) loadTransplantRecordsForPayroll(n, m); return null; }
  const byPlot = {};
  transplantingRows(n, m).forEach(r => {
    const p = r.plot_name; if (!p) return;
    const b = (byPlot[p] ||= { key: p, plot: p, qty: 0, date: '', batches: new Set() });
    b.qty = Math.max(b.qty, Number(r.source_qty) || 0);
    const d = String(tpShownDate(r) || '').slice(0, 10);
    if (d && (!b.date || d < b.date)) b.date = d;
    String(r.batch_name || '').split(/[,/]/).map(x => x.trim()).filter(Boolean).forEach(x => b.batches.add(x));
  });
  const plots = Object.values(byPlot).map(b => ({ key: b.key, plot: b.plot, qty: b.qty, date: b.date, batch: [...b.batches].join(', ') }));
  if (job.rows === 'tp_nursery') {
    return plots.length ? [{ key: 'nursery', nurseryRow: true, qty: plots.reduce((a, b) => a + b.qty, 0), plots: plots.length }] : [];
  }
  return plots;
}

function cjShare(job, row, s, w, crew) {
  const cells = (s && s.workers) || {};
  if (job.split === 'each') return Number(cells[w]) || 0;
  return cells[w] && crew ? row.qty / crew : 0;
}

/* One section: the table rows of a job, for the screen. */
/* The same heading cell the Transplanting sheet draws (payTh), so a custom
   section reads at the same size as the table above it. */
const cjTh = (txt, w) => `<th style="min-width:${w}px;"><div class="th-wrap" style="max-width:${w}px;">${txt}</div></th>`;

function cjSectionHtml(job, n, m) {
  const st = _cjCache[n + '|' + m];
  if (!st && !_cjLoading[n + '|' + m]) loadCustomJobRows(n, m);
  const base = st ? cjBaseRows(job, n, m) : null;
  const cols = job.cols || {};
  const showDate = !!cols.date && job.rows !== 'tp_nursery';
  const showPlot = job.rows === 'tp_plot' || (job.rows === 'manual' && !!cols.plot);
  const showBatch = !!cols.batch && job.rows !== 'tp_nursery';
  const showRemark = !!cols.remark;
  const wk = customJobSheetWorkers(n, job, st);
  const lead = (job.rows === 'tp_nursery' ? 1 : 0) + (showDate ? 1 : 0) + (showPlot ? 1 : 0) + (showBatch ? 1 : 0);
  /* 平除的话加这个: a job shared equally carries a Capacity per Worker column
     after the workers, the row divided by the crew ticked. */
  const perCol = job.split !== 'each';
  const span = lead + 1 + wk.length + (perCol ? 1 : 0) + (showRemark ? 1 : 0) + 1;
  const head = `<tr><th class="wk-th cj-th" colspan="${span}">${esc(job.label)}${job.desc ? `<div class="cj-desc">${esc(job.desc)}</div>` : ''}</th></tr>
    <tr>${job.rows === 'tp_nursery' ? cjTh('Nursery', 190) : ''}${showDate ? cjTh(t('pay.date'), 92) : ''}${showPlot ? cjTh(t('pay.plot'), 84) : ''}${showBatch ? cjTh('Batch', 104) : ''}
      ${cjTh(t('pay.qtyTransplant'), 104)}${wk.map(w => cjTh(esc(w), 108)).join('')}${perCol ? cjTh(t('pay.perWorker'), 112) : ''}${showRemark ? cjTh('Remark', 160) : ''}${cjTh(t('pay.checked'), 132)}</tr>`;
  if (!st || base === null) {
    return { head, body: `<tr><td colspan="${span}" class="cj-empty">${t('pay.loading')}</td></tr>`, foot: '', job, span };
  }
  const shut = !!st.noTable || workRecLocked(job.key);
  const saved = st.rows[job.key] || {};
  const totals = {}; wk.forEach(w => { totals[w] = 0; });
  let qtyTotal = 0;
  let body = '';
  if (!base.length) {
    body = `<tr><td colspan="${span}" class="cj-empty">${job.rows === 'manual' ? 'No row yet.' : `Nothing on the Transplanting sheet for ${esc(m)}.`}</td></tr>`;
  }
  base.forEach(r => {
    const s = saved[r.key];
    const checked = !!(s && s.checked_at);
    const qty = checked && s.qty != null ? Number(s.qty) : r.qty;
    const row = Object.assign({}, r, { qty });
    const crew = Object.keys((s && s.workers) || {}).filter(w => (s.workers[w])).length;
    const lock = shut || checked;
    const rk = esc(r.key).replace(/'/g, "\\'");
    const jk = esc(job.key);
    qtyTotal += qty;
    const inp = (field, val, type) => job.rows === 'manual'
      ? `<input class="cj-in" type="${type || 'text'}" value="${esc(val == null ? '' : String(val))}"${lock ? ' disabled' : ''}
           onchange="setCustomJobField('${jk}','${rk}','${field}',this.value)">`
      : esc(val || '—');
    body += `<tr data-cj-row="${esc(r.key)}"${checked ? ' class="cj-checked"' : ''}>
      ${job.rows === 'tp_nursery' ? `<td>${esc(NURSERY_NAMES[n] || n)}<div class="cj-sub">${r.plots} plot${r.plots === 1 ? '' : 's'}</div></td>` : ''}
      ${showDate ? `<td>${job.rows === 'manual' ? inp('date', s && s.date, 'date') : esc(r.date ? _spDay(r.date) : '—')}</td>` : ''}
      ${showPlot ? `<td class="plot-td">${job.rows === 'manual' ? inp('plot', s && s.plot) : esc(r.plot)}</td>` : ''}
      ${showBatch ? `<td>${job.rows === 'manual' ? inp('batch', s && s.batch) : esc(r.batch || '—')}</td>` : ''}
      <td>${job.rows === 'manual' ? inp('qty', s && s.qty, 'number') : (qty ? qty.toLocaleString(USAGE_LOCALE) : '—')}</td>
      ${wk.map(w => {
        const share = cjShare(job, row, s, w, crew);
        totals[w] += share;
        if (job.split === 'each') {
          const v = s && s.workers && s.workers[w];
          return `<td class="cj-cell"><input class="cj-in cj-num" type="number" min="0" step="1" value="${v ? esc(String(v)) : ''}"${lock ? ' disabled' : ''}
            onchange="setCustomJobWorker('${jk}','${rk}','${esc(w).replace(/'/g, "\\'")}',this.value)" aria-label="${esc(w)}"></td>`;
        }
        const on = !!(s && s.workers && s.workers[w]);
        return `<td class="cj-cell"><input type="checkbox"${on ? ' checked' : ''}${lock ? ' disabled' : ''}
            onchange="setCustomJobWorker('${jk}','${rk}','${esc(w).replace(/'/g, "\\'")}',this.checked?1:0)" aria-label="${esc(w)}"></td>`;
        /* SHARED EQUALLY IS THE TICK ALONE (平除的 不需要号码): the figure is the
           row divided by the crew, which says nothing a tick does not. The
           foot still totals each worker. */
      }).join('')}
      ${perCol ? `<td class="cj-per" style="font-weight:700;">${crew ? capFmt(qty / crew) : '—'}</td>` : ''}
      ${showRemark ? `<td><input class="cj-in" type="text" value="${esc((s && s.remark) || '')}"${lock ? ' disabled' : ''}
            onchange="setCustomJobField('${jk}','${rk}','remark',this.value)"></td>` : ''}
      <td style="white-space:nowrap;">${st.noTable ? '—' : checked
        ? _checkedChipHtml(s.checked_by, s.checked_at, `toggleCustomJobCheck('${jk}','${rk}')`)
        : `<button class="btn btn-sm btn-check" onclick="toggleCustomJobCheck('${jk}','${rk}')"${shut ? ' disabled' : ''}>✓ Check</button>
           ${job.rows === 'manual' ? `<button class="btn btn-sm" title="Remove this row" onclick="removeCustomJobRow('${jk}','${rk}')"${shut ? ' disabled' : ''}>✕</button>` : ''}`}</td>
    </tr>`;
  });
  const foot = `<tr class="jumlah-tr"><td class="th-left" colspan="${lead || 1}">${esc(job.label)} — ${t('pay.totalCap')}</td>
      ${lead ? `<td>${qtyTotal ? qtyTotal.toLocaleString(USAGE_LOCALE) : '—'}</td>` : ''}
      ${wk.map(w => `<td>${capFmt(totals[w])}</td>`).join('')}${perCol ? '<td></td>' : ''}${showRemark ? '<td></td>' : ''}<td></td></tr>`;
  return { head, body, foot, job, span, noTable: st.noTable, err: st.err };
}

function cjBlockHtml(job, n, m) {
  const s = cjSectionHtml(job, n, m);
  const add = job.rows === 'manual' && !s.noTable
    ? `<button class="btn btn-sm cj-add" onclick="addCustomJobRow('${esc(job.key)}')">+ Add row</button>` : '';
  const warn = s.noTable ? `<div class="pay-hint pay-hint-warn cj-warn">${esc(job.label)} cannot save yet: run shared/RUN_ME_custom_jobs.sql in Supabase.</div>`
    : s.err ? `<div class="pay-hint pay-hint-warn cj-warn">${esc(s.err)}</div>` : '';
  return `<div class="cj-block" data-cj="${esc(job.key)}">${warn}
    <div class="card"><div class="tbl-wrap"><table class="sched-table cj-tbl">
      <thead>${s.head}</thead><tbody>${s.body}</tbody>${s.foot ? `<tfoot>${s.foot}</tfoot>` : ''}
    </table></div></div>${add}</div>`;
}

/* The sections under the sheet on screen, one per job added under it. */
function renderCustomSections() {
  const box = document.getElementById('cj-sections');
  if (!box) return;
  const jobs = cjUnder(_payrollView);
  box.innerHTML = jobs.length ? jobs.map(j => cjBlockHtml(j, getNursery(), getMonth())).join('') : '';
}
/* A job with its own side bar entry is the whole page. */
function renderCustomJobPage(job) {
  const tbl = document.getElementById('payroll-table');
  if (!tbl) return;
  const n = getNursery(), m = getMonth();
  const line = document.getElementById('payroll-form-line');
  if (line) line.textContent = `${t('pay.form')} (${NURSERY_NAMES[n]}) — ${t('pay.month')} ${m}`;
  const hint = document.getElementById('payroll-hint');
  if (hint) { hint.textContent = ''; hint.classList.remove('pay-hint-warn'); }
  const off = document.getElementById('payroll-offreg');
  if (off) off.style.display = 'none';
  const s = cjSectionHtml(job, n, m);
  tbl.innerHTML = `<thead>${s.head}</thead><tbody>${s.body}</tbody>${s.foot ? `<tfoot>${s.foot}</tfoot>` : ''}`;
  const extra = document.getElementById('payroll-extra');
  if (extra) {
    extra.innerHTML = (s.noTable ? `<div class="pay-hint pay-hint-warn cj-warn">${esc(job.label)} cannot save yet: run shared/RUN_ME_custom_jobs.sql in Supabase.</div>` : '')
      + (job.rows === 'manual' && !s.noTable ? `<button class="btn btn-sm cj-add" onclick="addCustomJobRow('${esc(job.key)}')">+ Add row</button>` : '');
  }
}

function _cjState(jobKey) {
  const job = customJob(jobKey);
  const n = getNursery(), m = getMonth();
  const st = _cjCache[n + '|' + m];
  return { job, n, m, st };
}
function _cjRowOf(st, jobKey, rowKey, n, m) {
  const rows = (st.rows[jobKey] ||= {});
  return rows[rowKey] || (rows[rowKey] = { job_key: jobKey, month: m, nursery: n, row_key: rowKey, workers: {} });
}
async function _cjPersist(row) {
  const payload = {
    job_key: row.job_key, month: row.month, nursery: row.nursery, row_key: row.row_key,
    qty: row.qty == null || row.qty === '' ? null : Number(row.qty),
    date: row.date || null, plot: row.plot || null, batch: row.batch || null, remark: row.remark || null,
    workers: row.workers || {}, checked_at: row.checked_at || null, checked_by: row.checked_by || null,
    updated_by: window.currentUserEmail || _signingAs() || null, updated_at: new Date().toISOString(),
  };
  const { error } = await _supabase.from(CJ_TABLE).upsert(payload, { onConflict: 'job_key,month,nursery,row_key' })
    .then(r => r, e => ({ error: e }));
  if (error) alert('That did not save, so nothing has changed:\n\n' + (error.message || error));
  return !error;
}
function _cjAllowed(job, st, row) {
  if (!job || !st || st.noTable) return false;
  if (!wrAllows(job.key)) return false;
  if (row && row.checked_at) { alert(`${job.label}: this row is Checked. Uncheck it first to change it.`); renderPayroll(); return false; }
  return true;
}
async function setCustomJobWorker(jobKey, rowKey, name, val) {
  const { job, n, m, st } = _cjState(jobKey);
  const row = st && _cjRowOf(st, jobKey, rowKey, n, m);
  if (!_cjAllowed(job, st, row)) return;
  row.workers = Object.assign({}, row.workers || {});
  const v = job.split === 'each' ? Math.max(0, Math.round(Number(val) || 0)) : (Number(val) ? 1 : 0);
  if (v) row.workers[name] = v; else delete row.workers[name];
  renderPayroll();
  await _cjPersist(row);
}
async function setCustomJobField(jobKey, rowKey, field, val) {
  const { job, n, m, st } = _cjState(jobKey);
  const row = st && _cjRowOf(st, jobKey, rowKey, n, m);
  if (!_cjAllowed(job, st, row)) return;
  if (!['date', 'plot', 'batch', 'remark', 'qty'].includes(field)) return;
  if (field === 'qty') {
    if (job.rows !== 'manual') return;
    row.qty = String(val).trim() === '' ? null : Math.max(0, Number(val) || 0);
  } else row[field] = String(val || '').trim();
  renderPayroll();
  await _cjPersist(row);
}
async function addCustomJobRow(jobKey) {
  const { job, n, m, st } = _cjState(jobKey);
  if (!job || job.rows !== 'manual' || !_cjAllowed(job, st)) return;
  const row = _cjRowOf(st, jobKey, 'm' + Date.now().toString(36), n, m);
  row.created_at = new Date().toISOString();
  renderPayroll();
  await _cjPersist(row);
}
async function removeCustomJobRow(jobKey, rowKey) {
  const { job, st } = _cjState(jobKey);
  const row = st && (st.rows[jobKey] || {})[rowKey];
  if (!row || !_cjAllowed(job, st, row)) return;
  if (!confirm('Remove this row?')) return;
  const { error } = await _supabase.from(CJ_TABLE).delete().eq('job_key', jobKey).eq('month', row.month)
    .eq('nursery', row.nursery).eq('row_key', rowKey).then(r => r, e => ({ error: e }));
  if (error) { alert('That did not save, so nothing has changed:\n\n' + (error.message || error)); return; }
  delete st.rows[jobKey][rowKey];
  renderPayroll();
}
/* CHECKED WRITES DOWN WHAT THE ROW READ, so a linked quantity stops being a
   formula once somebody has agreed it; Uncheck lets it go again. */
async function toggleCustomJobCheck(jobKey, rowKey) {
  const { job, n, m, st } = _cjState(jobKey);
  if (!job || !st || st.noTable || !wrAllows(job.key)) return;
  const row = _cjRowOf(st, jobKey, rowKey, n, m);
  const base = (cjBaseRows(job, n, m) || []).find(r => r.key === rowKey);
  const was = { at: row.checked_at, by: row.checked_by, qty: row.qty };
  if (row.checked_at) {
    if (!confirm('Uncheck this row?')) return;
    row.checked_at = null; row.checked_by = null;
    if (job.rows !== 'manual') row.qty = null;
  } else {
    row.checked_at = new Date().toISOString();
    row.checked_by = window.currentUserEmail || _signingAs() || null;
    if (job.rows !== 'manual' && base) row.qty = base.qty;
  }
  renderPayroll();
  if (!(await _cjPersist(row))) { row.checked_at = was.at; row.checked_by = was.by; row.qty = was.qty; renderPayroll(); }
}


/* ════════════════════════════════════════════════════════════════════
   EVERY BUTTON ASKS ITS OWN TICK, AT THE WRITE.

   The function an onclick calls, and the tick (MAINT_ACT_RULE) it needs.
   ONE table for the gate and the paint: the gate below wraps each of
   these so a call from a stale button, a keyboard or a console is refused
   with the tick named, and _recIconBtn / data-need hide the buttons. A
   list of ticks means ANY of them opens it. Functions the schedule editor
   writes through are gated by canEditSchedule (tick_schedule) instead,
   and publishing by publish_schedule inside syncCurrentWork.

   QUIET ones are drag gestures: refusing those with an alert fires on
   the first pixel of a drag, so they simply do nothing. */
const FN_NEED = {
  openRecModal: 'add_record', editRec: 'add_record', saveRec: 'add_record', deleteRec: 'add_record',
  useLinkedQty: 'add_record', syncRecordsFromSchedule: 'add_record', togRec: 'add_record',
  editSubmission: 'edit_submission', saveRejSubmission: 'edit_submission',
  deleteSubmission: 'edit_submission', deleteSelectedSubmissions: 'edit_submission',
  recPinRecord: 'merge_record', recDrop: 'merge_record', openRecMerge: 'merge_record',
  recMergeApply: 'merge_record', recUnpinRecord: 'merge_record',
  toggleChecked: 'check_record', approveSubmission: 'approve',
  removeProofPhotos: 'check_record', restoreProofPhotos: 'check_record',
  saveAllSchedules: 'publish_schedule',
  togglePayrollTick: 'worker_record', toggleDoWorkerTick: 'worker_record',
  tpEditStart: 'tp_crew', tpEditSave: 'tp_crew',
  toggleTransplantChecked: 'check_activity', toggleSeedPlantingCheck: 'check_activity',
  toggleCullChecked: 'check_activity', toggleCustomJobCheck: 'check_activity',
  setSeedPlantingJobOff: 'seed_planting', setSeedPlantingQty: 'seed_planting',
  addSeedPlantingBatch: 'seed_planting', removeSeedPlantingBatch: 'seed_planting',
  addSeedPlantingWorker: 'seed_planting', removeSeedPlantingWorker: 'seed_planting',
  cullRemovePlot: 'cull_edit', openCullAdd: 'cull_edit', saveCullAdd: 'cull_edit', cullDeleteOverride: 'cull_edit',
  setCustomJobWorker: 'custom_rows', setCustomJobField: 'custom_rows',
  addCustomJobRow: 'custom_rows', removeCustomJobRow: 'custom_rows',
  verifyWorkRec: 'verify', unverifyWorkRec: 'unverify',
  startCapEdit: 'set_plots', saveCapEdit: 'set_plots',
  startChemEdit: 'set_chemicals', saveChemEdit: 'set_chemicals', addChemRow: 'set_chemicals',
  startFertEdit: 'set_chemicals', saveFertEdit: 'set_chemicals', addFertRow: 'set_chemicals',
  jsEdit: ['set_job_scope', 'set_add_job'], jsSave: ['set_job_scope', 'set_add_job'],
  jsDragStart: 'set_job_scope', jsDrop: 'set_job_scope',
  jsOpenAddJob: 'set_add_job', jsAddJob: 'set_add_job', jsRemoveJob: 'set_add_job',
  tfEdit: 'set_tp_date', tfAsk: 'set_tp_date', tfSave: 'set_tp_date', tfDropMonth: 'set_tp_date',
  jcEdit: 'set_crew', jcSave: 'set_crew', jcDrop: 'set_crew', jcRemove: 'set_crew',
  jcCullDrop: 'set_cull_rule', jcCullRemove: 'set_cull_rule', cmEdit: 'set_cull_rule', cmSave: 'set_cull_rule'
};
const FN_NEED_QUIET = new Set(['jsDragStart', 'jsDrop', 'jcDrop', 'jcCullDrop', 'recDrop']);
function _fnAllowed(name) {
  const need = FN_NEED[name];
  return need == null || [].concat(need).some(k => mayDo(k));
}
(function guardEveryWriter() {
  Object.keys(FN_NEED).forEach(name => {
    const fn = window[name];
    if (typeof fn !== 'function' || fn.__guarded) return;
    const g = function () {
      if (!_fnAllowed(name)) {
        if (!FN_NEED_QUIET.has(name)) needDo([].concat(FN_NEED[name])[0]);
        else if (arguments[0] && arguments[0].preventDefault) arguments[0].preventDefault();
        return;
      }
      return fn.apply(this, arguments);
    };
    g.__guarded = true;
    window[name] = g;
  });
})();

