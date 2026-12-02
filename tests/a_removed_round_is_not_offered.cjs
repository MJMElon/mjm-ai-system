/* AN AUDIT WITH NO ROUND IN A NURSERY IS NOT OFFERED THERE.

   The office: "why i remove round for papan tanda audit in PN, but the
   auditor still can view and do the audit?" System Setting saves an
   EMPTY round list, and audit_settings.js reads that as "not asked for
   here". The To Do board obeyed it; the three module pages did not --
   the Papan Tanda page did not even load the settings -- so PN could
   still be opened and recorded. Two more things made it come back:
   a settings read that FAILED wrote the built-in defaults (Papan PN
   1-31) over the copy last read on the phone.

   Run: node tests/a_removed_round_is_not_offered.cjs */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (x !== undefined ? '\n         ' + JSON.stringify(x) : '')); } };
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const code = (f) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function settingsWith(store, tabs, readFails, saved) {
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const doc = { querySelectorAll: () => tabs };
  const sb = { select: async () => { if (readFails) throw new Error('offline'); return [{ data: saved }]; } };
  const ctx = { window: {}, localStorage: ls, document: doc, sb, console: { warn() {}, log() {} } };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(read('audit/audit_settings.js'), ctx);
  return ctx.MJMAuditSettings;
}
const tab = (n) => ({ dataset: { n }, style: {}, classList: { remove() {} }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } });
const OFFICE = { schedule: { PN: { plot: [[20, 25]], height: [[20, 25]], papan: [] },
                             MN: { plot: [[10, 10]], height: [[1, 5]], papan: [[1, 31]] } } };

(async () => {
  console.log('\n1. The rule, off what the office saved');
  {
    const tabs = ['PN', 'BNN', 'UNN1', 'UNN2'].map(tab);
    const S = settingsWith({}, tabs, false, OFFICE);
    if (!S.asked) { ok('audit_settings.js answers asked()', false); }
    else {
      await S.load();
      ok('Papan Tanda is not asked for in PN', S.asked('PN', 'papan') === false);
      ok('…and still is in the main nursery', S.asked('BNN', 'papan') === true);
      ok('Plot Condition is still asked for in PN', S.asked('PN', 'plot') === true);
      const keep = S.hideUnaskedTabs('papan', '.x');
      ok('the PN tab is hidden on the Papan page', tabs[0].style.display === 'none' && keep.indexOf('PN') === -1, keep);
      ok('…and the three MN tabs are not', ['BNN', 'UNN1', 'UNN2'].every((n, i) => tabs[i + 1].style.display !== 'none'));
    }
  }

  console.log('\n2. A read that fails keeps the last good copy, never the defaults');
  {
    const store = {};
    const S1 = settingsWith(store, [], false, OFFICE);
    await S1.load();
    const S2 = settingsWith(store, [], true, OFFICE);
    await S2.load();
    ok('a failed read still says PN has no Papan Tanda round', S2.asked && S2.asked('PN', 'papan') === false, S2.windows('PN', 'papan'));
    ok('…and the copy on the phone was not overwritten with the defaults',
      JSON.parse(store.mjm_audit_settings).schedule.PN.papan.length === 0);
    const S3 = settingsWith({}, [], true, OFFICE);
    await S3.load();
    ok('a phone that never read anything still gets the defaults', S3.windows('PN', 'papan').length === 1);
  }

  console.log('\n3. Every module page obeys it');
  ok('the Papan Tanda page loads audit_settings.js before its script',
    /audit_settings\.js[^\n]*\n[^\n]*audit_papan_script\.js/.test(read('audit/audit_papan_index.html')));
  const papan = code('audit/audit_papan_script.js');
  ok('Papan hides the tab of a nursery with no round', /hideUnaskedTabs\('papan'/.test(papan));
  ok('Papan refuses to open a new audit there', /function openAuditForm[\s\S]{0,400}_papanAsked\(/.test(papan));
  ok('…and refuses to save one', /async function saveAudit[\s\S]{0,900}_papanAsked\(/.test(papan));
  for (const [f, mod] of [['audit/audit_script.js', 'plot'], ['audit/audit_height_script.js', 'height']]) {
    const s = code(f);
    ok(f + ' hides the tab of a nursery with no round', s.indexOf("hideUnaskedTabs('" + mod + "'") !== -1);
    ok(f + ' refuses to open a plot there', /function openPlotDetail\(plot\)\{\s*if \(_notAsked\(activeTab\)\)/.test(s));
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
