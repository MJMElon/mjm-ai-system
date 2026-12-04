/* ════════════════════════════════════════════════════════════════════════
   A NAME WITH NO COLUMN IS TOLD WHY, AND THE JOBS TICK IS ONE OF THE WHYS

   The office sent back a Worker Record banner reading

     "The field credited work to these names and they have no column here,
      so their share of the plot is not counted and the Nursery Payroll will
      not pay it: Martini"

   Martini IS on the register, active, filed under UNN 1, role General
   Worker. What has no column is her, because `maint_general` is false —
   Jobs → Work Maintenance unticked on her own Worker Namelist record, which
   is RULE 1 of isGeneralWorker and beats everything under it.

   `_whyNoColumn` had five answers and that was not among them, so it gave
   whichever of the others it reached first, and BOTH of those are wrong in
   the two ways this codebase is most careful about:

     with a crew keyed  "not in the worker list for this job — Settings,
                         Worker List for Each Job", over a card where
                         UNN 1 · Workers was already dragged onto P & D: a
                         sentence sending somebody to a setting that cannot
                         move it, because a group resolves its people
                         through isGeneralWorker as well.

     with none keyed    "is a General Worker on the register, so has no
                         column on these sheets" — the screen contradicting
                         itself.

   This drives the SHIPPED `_whyNoColumn` beside the SHIPPED
   `isGeneralWorker` and the SHIPPED dictionaries, because the whole
   argument is that the tick is rule 1 of that function: a restated copy of
   either would prove nothing about the ordering.

   Run: node tests/the_banner_names_the_jobs_tick.cjs
   ════════════════════════════════════════════════════════════════════════ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const PAGE = fs.readFileSync(path.join(ROOT, 'nursery_ops', 'plot_maintenance_script.js'), 'utf8');

let pass = 0, fail = 0;
const ok = (name, cond, got) => {
  if (cond) { pass++; console.log('pass  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (got === undefined ? '' : '  -> got ' + JSON.stringify(got))); }
};
const eq = (name, got, want) =>
  ok(name, got === want, JSON.stringify(got) + ' , wanted ' + JSON.stringify(want));

/* Lifted rather than imported: the page is one script with a thousand
   globals in it, and what is under test is three functions and two
   dictionaries. A boundary that cannot be found is ONE named failure, so
   the checks underneath are still asked rather than the harness dying. */
const slice = (a, b) => {
  const i = PAGE.indexOf(a);
  if (i < 0) return null;
  const j = PAGE.indexOf(b, i);
  return j < 0 ? null : PAGE.slice(i, j);
};

const ROLE_BLOCK = slice('/* The role list the payroll module offers;',
                         '/* Turn the whole register into nursery');
const WHY = slice('function _whyNoColumn(', '/* "Name — why"');
const NAME_WITH = slice('function _nameWithReason(', '/* Re-run whenever the month');
const I18N_BLOCK = slice('const I18N = {', 'let currentLang');
const T_FN = slice('function t(key, vars){', '/* Canonical BM jenis value');

ok('the role rules lift out of the shipped file', !!ROLE_BLOCK);
ok('_whyNoColumn lifts out of the shipped file', !!WHY);
ok('_nameWithReason lifts out of the shipped file', !!NAME_WITH);
ok('both dictionaries lift out of the shipped file', !!I18N_BLOCK);

/* ── 0. THE SENTENCE EXISTS, IN BOTH LANGUAGES ──────────────────────────── */
/* A reason key present in one language and not the other is a banner that
   goes blank — t() falls back to English, so the real risk is the OTHER
   way: a key nobody added at all, which prints the key itself. */
console.log('\n0. The sentence');
const langs = ['en', 'bm'];
langs.forEach((lg) => {
  const dict = I18N_BLOCK ? (new RegExp('\\n  ' + lg + ': \\{([\\s\\S]*?)\\n  \\},?\\n')).exec(I18N_BLOCK) : null;
  const body = dict ? dict[1] : '';
  ok(lg + ' carries pay.whyJobOff', /'pay\.whyJobOff'\s*:/.test(body),
     body ? 'dictionary read' : 'no ' + lg + ' dictionary');
});
ok('…and it names the Worker Namelist and the Jobs tick',
   /'pay\.whyJobOff':'[^']*Worker Namelist[^']*Jobs[^']*'/.test(I18N_BLOCK || ''), true);

if (!WHY || !ROLE_BLOCK || !I18N_BLOCK || !T_FN || !NAME_WITH) {
  console.log('\n(the rest is not asked: the rule could not be lifted)');
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}

/* ── The world it runs in ───────────────────────────────────────────────── */
function why(rows, { nursery = 'UNN1', name = 'Martini', crew = false, view = 'pd' } = {}) {
  const ctx = {
    console,
    localStorage: { getItem: () => 'en', setItem: () => {} },
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(`
    const NURSERY_NAMES = { PN:'Pre Nursery', BNN:'Batu Niah Nursery',
                            UNN1:'Ulu Niah Nursery 1', UNN2:'Ulu Niah Nursery 2' };
    ${I18N_BLOCK}
    let currentLang = 'en';
    ${T_FN}
    ${ROLE_BLOCK}
    const _registerRows = ${JSON.stringify(rows)};
    const _registerNurseryKey = (r) =>
      String(r.section || r.nursery || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
    const jobCrewKeyed = () => ${crew ? 'true' : 'false'};
    const _payrollView = ${JSON.stringify(view)};
    ${WHY}
    ${NAME_WITH}
    globalThis.out = { why: _whyNoColumn(${JSON.stringify(nursery)}, ${JSON.stringify(name)}),
                       line: _nameWithReason(${JSON.stringify(nursery)}, ${JSON.stringify(name)}),
                       t: (k) => t(k) };
  `, ctx);
  return ctx.out;
}

const MARTINI   = { id: 86, full_name: 'Martini', role: 'General Worker', section: 'UNN1',
                    active: true, maint_general: false, previous_names: [] };
const WINA      = { id: 70, full_name: 'Wina', role: 'General Worker', section: 'UNN1',
                    active: true, maint_general: true, previous_names: [] };
const HANDAN    = { id: 10, full_name: 'Handan', role: 'Field Conductor', section: 'UNN1',
                    active: true, previous_names: [] };
const LEFT      = { id: 91, full_name: 'Siti', role: 'General Worker', section: 'UNN1',
                    active: false, maint_general: false, last_day: '2026-10-31',
                    previous_names: [] };
const AWAY      = { id: 50, full_name: 'Budi', role: 'General Worker', section: 'BNN',
                    active: true, maint_general: false, previous_names: [] };

const REG = [MARTINI, WINA, HANDAN, LEFT, AWAY];
const TICK_OFF = why([MARTINI]).t('pay.whyJobOff');
const IN_CREW  = why([MARTINI]).t('pay.whyNotInCrew');

/* ── 1. THE OFFICE'S OWN ROW ────────────────────────────────────────────── */
console.log('\n1. Martini, the office own row');
/* THE HEADLINE, and it is the state the office is actually in: UNN1 P & D
   has `UNN1|General Worker` keyed on it, so the previous code reached the
   crew answer and sent them to a card that was already right. */
eq('with a crew keyed, the tick is named and not the crew',
   why(REG, { crew: true }).why, TICK_OFF);
/* AND WITH NONE KEYED, where the previous code contradicted itself. */
eq('with no crew keyed, the tick is named and not her role',
   why(REG, { crew: false }).why, TICK_OFF);
const line = why(REG, { crew: true }).line;
ok('the banner line is her name and the reason',
   /^Martini — /.test(line) && /Worker Namelist/.test(line), line);

/* ── 2. NOTHING ELSE MOVED ──────────────────────────────────────────────── */
/* Five answers were right before this and have to stay right: the tick is a
   SIXTH, not a replacement. */
console.log('\n2. The five answers that were already right');
eq('a name the register does not carry still reads as that',
   why(REG, { name: 'Marteeni' }).why, why([MARTINI]).t('pay.whyNotOnRegister'));
eq('a Field Conductor still reads as his role, not as a tick',
   why(REG, { name: 'Handan', crew: false }).why,
   why([MARTINI]).t('pay.whyRole').replace('{role}', 'Field Conductor'));
/* THE TICK MUST NOT TAKE THE INACTIVE ANSWER AWAY. Siti has left AND her
   tick is off; "she has left, last day 31 Oct" is the useful half, and
   ticking a box would not bring her back. */
eq('somebody who has left still reads as having left',
   why(REG, { name: 'Siti', crew: false }).why,
   why([MARTINI]).t('pay.whyLeftOn').replace('{date}', '2026-10-31'));
/* A row of ANOTHER nursery is not asked about the tick: `here` is the row of
   THIS nursery, and there is none. Unchanged either way. */
eq('a worker filed under another nursery reads as that',
   why(REG, { name: 'Budi', crew: false }).why,
   why([MARTINI]).t('pay.whyOtherNursery').replace('{nursery}', 'Batu Niah Nursery'));
eq('…and with a crew keyed, the crew answer is still reached',
   why(REG, { name: 'Budi', crew: true }).why, IN_CREW);
/* A TICK THAT IS ON IS NOT A REASON. Wina has a column; if she ever lands
   in this banner the answer is the honest one and not an invented cause. */
eq('a worker whose tick is ON is never told the tick is off',
   why(REG, { name: 'Wina', crew: false }).why, why([MARTINI]).t('pay.whyUnknown'));
/* A ROLE THE TICK OVERRULES. maint_general true on a Field Conductor makes
   him a general worker by rule 1, so the role answer must not be given
   either — which is the same rule read the other way round. */
eq('a tick switched ON overrules the role, so the role is not named',
   why([Object.assign({}, HANDAN, { maint_general: true })],
       { name: 'Handan', crew: false }).why, why([MARTINI]).t('pay.whyUnknown'));

/* ── 3. THE ORDER IS THE POINT ──────────────────────────────────────────── */
/* Asserted on the SOURCE as well as on the answers, because the ordering is
   the whole of the fix and a later hand moving the crew test back above it
   would put the office exactly where they were. */
console.log('\n3. The order');
const noComments = WHY.replace(/\/\*[\s\S]*?\*\//g, '');
const iTick = noComments.indexOf('pay.whyJobOff');
const iCrew = noComments.indexOf('pay.whyNotInCrew');
const iRole = noComments.indexOf('pay.whyRole');
ok('the tick is asked before the crew', iTick > 0 && iCrew > iTick, [iTick, iCrew]);
ok('…and before the role', iTick > 0 && iRole > iTick, [iTick, iRole]);
ok('the tick is read off the row of THIS nursery, not any row of that name',
   /here && here\.active !== false && here\.maint_general === false/.test(noComments), true);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
