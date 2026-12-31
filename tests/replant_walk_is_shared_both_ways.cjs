#!/usr/bin/env node
/* A WORKER'S WALK IS SHARED BETWEEN A REPLANT ROW AND ITS PARENT.

   The office, Dec 2026: where the -R plot and the main plot have the same job,
   the same round, the same day and the same chemical, a walk on EITHER side is
   shown on BOTH. Both directions; display only.

   This lifts the two shipped functions out of nursery_ops/plot_maintenance_script.js
   (so a copy cannot drift from the page) and runs them over hand-made rows.
   The only stub is _tarikhToISO, which the page resolves through its own date
   parser; the stub accepts ISO dates only.

   Run:  node tests/replant_walk_is_shared_both_ways.cjs */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const pageSrc = fs.readFileSync(path.join(root, 'nursery_ops', 'plot_maintenance_script.js'), 'utf8');
const fieldSrc = fs.readFileSync(path.join(root, 'shared', 'shared_maint_field.js'), 'utf8');

let pass = 0, fail = 0;
const ok = (name, cond, detail) => {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail ? '  -- ' + detail : '')); }
};

/* Pull a top-level function out of the page by brace matching. */
function lift(name) {
  const start = pageSrc.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('function not found in page: ' + name);
  const open = pageSrc.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < pageSrc.length; i++) {
    if (pageSrc[i] === '{') depth++;
    else if (pageSrc[i] === '}') { depth--; if (depth === 0) return pageSrc.slice(start, i + 1); }
  }
  throw new Error('unbalanced braces: ' + name);
}

/* The shared field helpers, loaded the way the browser loads them. */
const sandbox = { window: undefined, globalThis: undefined };
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fieldSrc, sandbox);
const MJMMaintField = sandbox.MJMMaintField;

/* Page-level helpers the lifted functions call. */
const ctx = {
  MJMMaintField,
  _chemKey: MJMMaintField.chemKey,
  _tarikhToISO: (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : ''),
  _recInMonth: (r, m) => !!r && r._month === m,
  records: [],
};
const code = [lift('_replantCounterpart'), lift('_shareReplantWalks')].join('\n');
vm.createContext(ctx);
vm.runInContext(code, ctx);
const shareReplantWalks = ctx._shareReplantWalks;
const replantCounterpart = ctx._replantCounterpart;

const MONTH = 'Dec 2026';
const WALK_P = [{ x: 1, m: 120 }];   // a walk, as _fieldTracks entries are shaped
const WALK_R = [{ x: 2, m: 340 }];

function row(id, plot, over) {
  return Object.assign({
    id, plot, _month: MONTH, jenis: 'pd', tarikh: '2026-12-10',
    racun: 'Round 2: Antracol 50gm + Bond 15mL', _fieldTracks: [],
  }, over || {});
}
function run(rows) {
  ctx.records = rows;
  shareReplantWalks(MONTH);
  return rows;
}
const by = (rows, id) => rows.find(r => r.id === id);

console.log('counterpart naming');
ok('main -> -R', replantCounterpart('N14') === 'N14-R');
ok('-R -> main', replantCounterpart('N14-R') === 'N14');
ok('lower-case suffix is a replant too', replantCounterpart('n14-r') === 'n14');

console.log('the -R row takes its parent\'s walk (the direction that existed before)');
{
  const rows = run([
    row(1, 'N14', { _fieldTracks: WALK_P }),
    row(2, 'N14-R', { _fieldTracks: [] }),
  ]);
  ok('-R row shows the parent walk', by(rows, 2)._fieldTracks.length === 1
    && by(rows, 2)._fieldTracks[0].x === 1);
  ok('-R row is flagged as shared', by(rows, 2)._sharedTrack === true);
  ok('parent keeps its own walk, unflagged', by(rows, 1)._fieldTracks[0].x === 1 && !by(rows, 1)._sharedTrack);
}

console.log('the parent row takes the -R walk (new: the other direction)');
{
  const rows = run([
    row(1, 'N14', { _fieldTracks: [] }),
    row(2, 'N14-R', { _fieldTracks: WALK_R }),
  ]);
  ok('parent row shows the -R walk', by(rows, 1)._fieldTracks.length === 1
    && by(rows, 1)._fieldTracks[0].x === 2);
  ok('parent row is flagged as shared', by(rows, 1)._sharedTrack === true);
  ok('-R keeps its own walk', by(rows, 2)._fieldTracks[0].x === 2 && !by(rows, 2)._sharedTrack);
}

console.log('both sides walked: each keeps its own');
{
  const rows = run([
    row(1, 'N14', { _fieldTracks: WALK_P }),
    row(2, 'N14-R', { _fieldTracks: WALK_R }),
  ]);
  ok('parent keeps its own', by(rows, 1)._fieldTracks[0].x === 1 && !by(rows, 1)._sharedTrack);
  ok('-R keeps its own', by(rows, 2)._fieldTracks[0].x === 2 && !by(rows, 2)._sharedTrack);
}

console.log('the match needs all four: job, round, day and chemical');
{
  const base = [row(1, 'N14', { _fieldTracks: WALK_P })];
  const cases = [
    ['different chemical', { racun: 'Round 2: Cyper 60mL + Bond 15mL' }],
    ['different round', { racun: 'Round 1: Antracol 50gm + Bond 15mL' }],
    ['different day', { tarikh: '2026-12-11' }],
    ['different job', { jenis: 'weeding' }],
  ];
  cases.forEach(([label, over]) => {
    const rows = run(base.concat([row(2, 'N14-R', Object.assign({ _fieldTracks: [] }, over))]));
    ok('no share when ' + label, !by(rows, 2)._fieldTracks.length && !by(rows, 2)._sharedTrack);
  });
}

console.log('chemical is compared the way the page compares it (round label and punctuation ignored)');
{
  const rows = run([
    row(1, 'N14', { _fieldTracks: WALK_P, racun: 'Round 2: Antracol 50gm + Bond 15mL' }),
    row(2, 'N14-R', { _fieldTracks: [], racun: 'Round 2: Antracol 50gm+Bond 15mL' }),
  ]);
  ok('same chemical, different spelling, still shares', by(rows, 2)._sharedTrack === true);
}

console.log('a row with no chemical or no round is never matched');
{
  const rows = run([
    row(1, 'N14', { _fieldTracks: WALK_P, racun: '' }),
    row(2, 'N14-R', { _fieldTracks: [], racun: '' }),
  ]);
  ok('no chemical, no share', !by(rows, 2)._sharedTrack);
  const rows2 = run([
    row(1, 'N14', { _fieldTracks: WALK_P, racun: 'Antracol 50gm + Bond 15mL' }),
    row(2, 'N14-R', { _fieldTracks: [], racun: 'Antracol 50gm + Bond 15mL' }),
  ]);
  ok('no round label, no share', !by(rows2, 2)._sharedTrack);
}

console.log('a shared walk is never used as a source (no chains)');
{
  const rows = run([
    row(1, 'N14', { _fieldTracks: WALK_P }),
    row(2, 'N14-R', { _fieldTracks: [] }),
    row(3, 'N14-R2', { _fieldTracks: [] }),
  ]);
  ok('a second -R with no walk and no own source stays empty',
    !by(rows, 3)._fieldTracks.length && !by(rows, 3)._sharedTrack);
}

console.log('other months are not touched');
{
  const other = row(2, 'N14-R', { _fieldTracks: [], _month: 'Nov 2026' });
  const rows = run([row(1, 'N14', { _fieldTracks: WALK_P }), other]);
  ok('a row in another month is not shared into', !other._sharedTrack);
}

console.log('the old one-way helper is gone, and the new pass is called from the page');
{
  ok('_replantParentTracks is removed', !/function _replantParentTracks\(/.test(pageSrc));
  ok('the old call is removed', !/_replantParentTracks\(r\)/.test(pageSrc));
  ok('the pass runs in applyFieldRecords', /\n\s*_shareReplantWalks\(monthLbl\);/.test(pageSrc));
  ok('stale shares are cleared at the start of each load',
    /r\._sharedTrack\) \{\s*delete r\._sharedTrack;\s*delete r\._fieldTracks;/.test(pageSrc));
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
