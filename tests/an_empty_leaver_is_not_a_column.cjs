/* A LEAVER IS A COLUMN ONLY WHERE THERE IS WORK IN IT.
 *
 * The office, over four worker columns of which three were empty from top
 * to bottom: *"为什么murtini revi revii还在？？"* All three are UNN 1 General
 * Workers switched off on the Worker Namelist, and all three have never
 * been credited with anything on any sheet in any month -- signups that
 * came to nothing. Read off the real register before any of this was
 * written: Murtini switched off 3 Dec, revi and revii 25 Nov, 0 transplant
 * records, 0 maintenance records, 0 ticks, 0 added-job rows between them.
 *
 * WHAT KEPT THEM IS A RULE THAT IS RIGHT FOR SOMEBODY ELSE. workersForMonth
 * keeps an inactive worker in every month up to the day they left, because
 * Asriawan was made Inactive on 3 December and his September work must not
 * vanish with him. That rule asks WHEN somebody left; a column asks whether
 * there is anything in it.
 *
 * So the rules are LIFTED OUT OF THE SHIPPED FILE and driven over the
 * office's own four names. Nothing here restates them.
 *
 * AND THE MONEY MUST NOT MOVE, which is section 6: only a TICKED name
 * divides a plot, so a column dropped for having nothing cannot change
 * anybody's share. That is driven through the shipped payrollTotalsFor
 * with the leavers in the register and then out of it.
 *
 * Run: node tests/an_empty_leaver_is_not_a_column.cjs
 * No build and no server needed.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let failed = 0;
const fail = (m) => { console.log('FAIL  ' + m); failed++; };
const ok = (m) => console.log('ok    ' + m);
const is = (got, want, m) => (JSON.stringify(got) === JSON.stringify(want)
  ? ok(m)
  : fail(m + '  — got ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want)));
const yes = (c, m) => (c ? ok(m) : fail(m));
/* Every call to a lifted rule goes through this: on a build where the rule
   does not exist the check fails by NAME instead of taking the file down. */
const T = (r) => (r && typeof r === 'object' ? r : { capTotal: 'no totals', perWorker: {} });
const W = (r, k) => (r && typeof r === 'object' ? r[k] : r);
const S = (f, ...a) => { try { return f(...a); } catch (e) { return 'threw: ' + e.message; } };

const SRC = R('nursery_ops/plot_maintenance_script.js');

/* A body opens after the PARAMETER LIST, not at the first "{" on the line:
   a default such as (d, plotMap = {}) matches first and hands back half a
   signature. The house harness learned that once; this one is written with
   it already known. */
/* A MISSING RULE IS ONE NAMED FAILURE, never the harness dying: against the
   previous build four of these do not exist, and a file that throws on the
   first of them leaves every check underneath unasked. So an absent function
   is installed as a stub that says so, and every call below goes through
   S(), which turns a throw into a value the check can fail on. */
function lift(header) {
  const at = SRC.indexOf(header);
  if (at < 0) {
    fail('not in the shipped file: ' + header);
    const name = header.slice('function '.length, -1);
    return `function ${name}(){ throw new Error('${name} is not in the shipped file'); }`;
  }
  const open = SRC.indexOf(')', at);
  let depth = 0;
  for (let j = SRC.indexOf('{', open); j < SRC.length; j++) {
    if (SRC[j] === '{') depth++;
    else if (SRC[j] === '}' && --depth === 0) return SRC.slice(at, j + 1);
  }
  fail('unbalanced braces after ' + header);
  return 'function __bad(){}';
}

/* ── the fixture: the office's own four, plus the two that must not move ──
 *
 *   Repi      active            works            -> column
 *   Murtini   LEFT 3 Dec        nothing, ever    -> gone
 *   revi      LEFT 25 Nov       nothing, ever    -> gone
 *   revii     LEFT 25 Nov       nothing, ever    -> gone
 *   Asriawan  LEFT 3 Dec        September work   -> column, on the months
 *                                                   he is on a record
 *   Wina      active            nothing          -> column (she may still
 *                                                   be ticked)                */
const REGISTER = [
  { full_name: 'Repi',     active: true,  section: 'UNN1', role: 'General Worker' },
  { full_name: 'Murtini',  active: false, section: 'UNN1', role: 'General Worker', updated_at: '2026-12-03' },
  { full_name: 'revi',     active: false, section: 'UNN1', role: 'General Worker', updated_at: '2026-11-25' },
  { full_name: 'revii',    active: false, section: 'UNN1', role: 'General Worker', updated_at: '2026-11-25' },
  { full_name: 'Asriawan', active: false, section: 'UNN1', role: 'General Worker', updated_at: '2026-12-03' },
  { full_name: 'Wina',     active: true,  section: 'UNN1', role: 'General Worker' }
];
/* What workersForMonth hands back for November, which is the list the
   office was looking at: every one of them. */
const CREW = ['Repi', 'Murtini', 'revi', 'revii', 'Asriawan', 'Wina'];

const ctx = {
  Object, Array, Number, String, Math, JSON, Set, Boolean, console,
  _registerRows: REGISTER,
  _linkErr: null,
  jobWorkers: () => CREW.slice(),
  _tpRegName: (x) => x,
  payrollData: {},
  payrollKey: (n, m, type) => `${n}_${m}_${type}`,
  loadingSeedlingsRows: () => [],
  _spKey: (batch, job) => String(batch) + '|' + (job || 'seed'),
  _spHyCrew: () => CREW.slice(),
  getNursery: () => 'UNN1',
  getMonth: () => 'Nov 2026',
  resolveWorkers: () => {},
  payrollRowsFor: () => [],
  recQty: () => ({ value: 0 })
};
vm.createContext(ctx);
[
  'function _wkKey(',
  'function dropEmptyLeavers(',
  'function maintSheetWorkers(',
  'function loadingSheetWorkers(',
  'function customJobSheetWorkers(',
  'function tpWorkerColumns(',
  'function _spHyNames(',
  'function payrollTotalsFor('
].forEach(h => vm.runInContext(lift(h), ctx));

/* ── 1 the rule itself ───────────────────────────────────────────────── */
console.log('\n-- 1  the rule');
const keep = () => true, none = () => false;

is(S(ctx.dropEmptyLeavers, CREW, none), ['Repi', 'Wina'],
  'a leaver with nothing is not a column; an ACTIVE worker with nothing still is');
is(S(ctx.dropEmptyLeavers, CREW, keep), CREW,
  'a leaver with work keeps the column');
is(S(ctx.dropEmptyLeavers, CREW, (w) => w === 'Asriawan'), ['Repi', 'Asriawan', 'Wina'],
  'Asriawan is on a record, so September is untouched');

ctx._linkErr = 'could not read the register';
is(S(ctx.dropEmptyLeavers, CREW, none), CREW,
  'IT FAILS OPEN: a register that could not be read changes no column');
ctx._linkErr = null;
ctx._registerRows = [];
is(S(ctx.dropEmptyLeavers, CREW, none), CREW, '…and an empty register changes none either');
ctx._registerRows = REGISTER;

is(S(ctx.dropEmptyLeavers, ['R E P I', 'MURTINI'], none), ['R E P I'],
  'matched on letters and digits, so a spelling cannot smuggle a leaver back in');

/* ── 2 the office's own screen: Transplanting ────────────────────────── */
console.log('\n-- 2  the Transplanting sheet, which is the screen they sent');
const tpRow = (names) => ({ workers: names.map(n => ({ name: n, qty: 1 })) });

is(W(S(ctx.tpWorkerColumns, 'UNN1', [tpRow(['Repi'])]), 'wk'), ['Repi', 'Wina'],
  'the office own four read as one: Murtini, revi and revii are gone');
yes(!W(S(ctx.tpWorkerColumns, 'UNN1', [tpRow(['Repi'])]), 'wk').includes('Murtini'),
  '…Murtini by name');
is(W(S(ctx.tpWorkerColumns, 'UNN1', [tpRow(['Repi', 'Asriawan'])]), 'wk'),
  ['Repi', 'Asriawan', 'Wina'],
  'a leaver ON a record keeps his column');
is(W(S(ctx.tpWorkerColumns, 'UNN1', [tpRow(['Repi', 'Muhamad Azhar'])]), 'extra'), ['Muhamad Azhar'],
  'a name the register cannot place is still an extra');

/* ── 3 the four maintenance tick sheets ──────────────────────────────── */
console.log('\n-- 3  the maintenance tick sheets');
ctx.payrollData = {
  'UNN1_Nov 2026_pd': { 11: { Repi: 1, Asriawan: 1 }, 12: { Repi: 1 } },
  'UNN1_Oct 2026_pd': { 21: { revi: 1 } }
};
is(S(ctx.maintSheetWorkers, 'UNN1', 'Nov 2026', 'pd'), ['Repi', 'Asriawan', 'Wina'],
  'a leaver ticked this month keeps the column');
is(S(ctx.maintSheetWorkers, 'UNN1', 'Dec 2026', 'pd'), ['Repi', 'Wina'],
  'a month with no tick of theirs draws neither');
is(S(ctx.maintSheetWorkers, 'UNN1', 'Oct 2026', 'pd'), ['Repi', 'revi', 'Wina'],
  'and October, where revi IS ticked, keeps revi — the tick is per month');
ctx.payrollData['UNN1_Nov 2026_pd'][13] = { revii: 0 };
is(S(ctx.maintSheetWorkers, 'UNN1', 'Nov 2026', 'pd'), ['Repi', 'Asriawan', 'Wina'],
  'a cell that is present and FALSE is not a tick');

/* ── 4 loading seedlings, and a job the office added ─────────────────── */
console.log('\n-- 4  loading seedlings and an added job');
ctx.loadingSeedlingsRows = () => [{ d: { worked_by_by_nursery: { UNN1: ['Repi', 'revi'] } }, qty: 100 }];
is((S(ctx.loadingSheetWorkers, 'UNN1', 'Nov 2026') || []).map(c => (c && c.w) || c), ['Repi', 'revi', 'Wina'],
  'a leaver named on a DO gang keeps the column');
ctx.loadingSeedlingsRows = () => [{ d: { worked_by_by_nursery: { UNN2: ['revi'] } }, qty: 100 }];
is((S(ctx.loadingSheetWorkers, 'UNN1', 'Nov 2026') || []).map(c => (c && c.w) || c), ['Repi', 'Wina'],
  '…and a gang of ANOTHER nursery is not this sheet');
ctx.loadingSeedlingsRows = () => [];

const job = { key: 'cj_x' };
is(S(ctx.customJobSheetWorkers, 'UNN1', job, { rows: { cj_x: { r1: { workers: { Murtini: 5 } } } } }),
  ['Repi', 'Murtini', 'Wina'], 'an added job keeps a leaver carrying a figure');
is(S(ctx.customJobSheetWorkers, 'UNN1', job, { rows: { cj_x: {} } }), ['Repi', 'Wina'],
  '…and drops one with none');
is(S(ctx.customJobSheetWorkers, 'UNN1', job, null), ['Repi', 'Wina'],
  '…and copes with the month not being loaded yet');

/* ── 5 the Pre Nursery: a hand-picked name is somebody's answer ───────── */
console.log('\n-- 5  the Pre Nursery, where the names are keyed by hand');
is(S(ctx._spHyNames, { hyNames: ['Murtini', 'Repi'], rows: [], saved: {} }), ['Murtini', 'Repi'],
  'A NAME SOMEBODY PICKED IS NOT NARROWED — it is the office own answer');
is(S(ctx._spHyNames, { hyNames: [], rows: [{ key: '282' }], saved: {} }), ['Repi', 'Wina'],
  'the CREW fallback is, because it is a standing list of who could be keyed');
is(S(ctx._spHyNames, { hyNames: [], rows: [{ key: '282' }],
  saved: { '282|hyplug': { workers: { revii: 40 } } } }), ['Repi', 'revii', 'Wina'],
  '…and a leaver already carrying a figure stays');

/* ── 6 NO FIGURE MOVES, which is the half that is about money ─────────── */
console.log('\n-- 6  the money');
const RECS = [{ id: 11 }, { id: 12 }];
ctx.payrollRowsFor = () => RECS;
ctx.recQty = () => ({ value: 900 });
ctx.payrollData = { 'UNN1_Nov 2026_pd': { 11: { Repi: 1, Wina: 1 }, 12: { Repi: 1 } } };
ctx.getNursery = () => 'UNN1'; ctx.getMonth = () => 'Nov 2026';

const withLeavers = T(S(ctx.payrollTotalsFor, 'pd'));
ctx._registerRows = REGISTER.filter(r => r.active !== false);
ctx.jobWorkers = () => ['Repi', 'Wina'];
const without = T(S(ctx.payrollTotalsFor, 'pd'));
ctx._registerRows = REGISTER;
ctx.jobWorkers = () => CREW.slice();

is(withLeavers.capTotal, without.capTotal, 'the capacity total does not move');
is(withLeavers.perWorker.Repi, without.perWorker.Repi, "Repi's share does not move");
is(withLeavers.perWorker.Wina, without.perWorker.Wina, "Wina's share does not move");
yes(!Object.prototype.hasOwnProperty.call(withLeavers.perWorker, 'Murtini'),
  'and Murtini is not even a key on the totals');

/* ── 7 the sweep: no sheet draws its columns straight off jobWorkers ──── */
console.log('\n-- 7  the sweep, which is what stops this coming back');
/* The three that are DELIBERATELY the whole list. A picker has to go on
   offering a leaver, or a correction could never put one back on a record
   — which is the whole reason narrowing the columns is safe. */
const PICKERS = ['function jobWorkers(', 'nurseryCrewUnion', '_matchWorkerName', '_spHyCrew'];
const noComments = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
const lines = noComments.split('\n');
const stray = [];
lines.forEach((ln, i) => {
  if (!/\bjobWorkers\s*\(/.test(ln)) return;
  const near = lines.slice(Math.max(0, i - 14), i + 1).join('\n');
  if (PICKERS.some(p => near.includes(p))) return;
  if (/dropEmptyLeavers\s*\(\s*jobWorkers/.test(ln)) return;
  stray.push((i + 1) + ': ' + ln.trim());
});
is(stray, [], 'every column site goes through a narrowing function');

console.log('\n' + (failed ? failed + ' FAILED' : 'all good'));
process.exit(failed ? 1 : 0);
