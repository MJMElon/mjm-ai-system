/* An added job (Seedling incentive) Checked on Work Maintenance is on the
   printed claim form, not only on the screen. Lifts the shipped functions. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'npayroll', 'npayroll_script.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, got) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (got !== undefined ? ' -> got ' + JSON.stringify(got) : '')); } };
function lift(name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return '';
  let j = src.indexOf(')', i); j = src.indexOf('{', j); let d = 0;
  for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
  return '';
}
const names = ['workerByName', 'customJobSheet', 'customJobRate', 'customJobLines', 'customJobTotals', 'drawCustomJobClaims'];
const missing = names.filter(n => !lift(n));
ok(!missing.length, 'the claim-form drawer and its helpers exist', missing);
const texts = [];
const ctx = {
  maintCustomJobs: [{ key: 'seedling_incentive', label: 'Seedling incentive', sidebar: true, split: 'equal' }],
  customJobRows: [{ job_key: 'seedling_incentive', checked_at: '2026-12-01', qty: 19267, nursery: 'UNN2', workers: { Wisnu: 1 } },
                  { job_key: 'seedling_incentive', checked_at: null, qty: 500, nursery: 'UNN2', workers: { Wisnu: 1 } }],
  rates: [{ category: 'seedling_incentive', rate: 0.03, active: true }],
  workers: [{ full_name: 'Wisnu', section: 'UNN2' }],
  CJ_MAINT_HOSTS0: ['pd','manuring','weeding','interrow'],
  cap2: x => Math.round(x * 100) / 100,
  capFmt: x => Number(x).toLocaleString('en-MY'),
  money: x => 'RM ' + Number(x).toFixed(2),
  monthLabelFull: () => 'November 2026', monthValue: () => '2026-11',
  pdfCell: (doc, x, y, w, h, t) => texts.push(String(t ?? '')),
};
vm.createContext(ctx);
try { vm.runInContext("var CJ_MAINT_HOSTS = ['pd','manuring','weeding','interrow'];\n" + names.map(lift).join('\n') + '\nthis.drawCustomJobClaims = drawCustomJobClaims;', ctx); } catch (e) { ok(false, 'lifted code runs', e.message); }
const doc = { internal: { pageSize: { getHeight: () => 210 } }, setFont() {}, setFontSize() {}, setTextColor() {},
  text: t => texts.push(String(t)), addPage() {} };
let y = 0;
try { y = ctx.drawCustomJobClaims(doc, 50, 'transpl', null, 'UNN 2', 25, 272); } catch (e) { ok(false, 'drawer runs', e.message); }
ok(texts.some(t => /SEEDLING INCENTIVE/.test(t)), 'the job heading is printed', texts.slice(0, 3));
ok(texts.includes('Wisnu'), 'the worker is printed');
ok(texts.includes('19,267'), 'only the Checked qty is printed', texts);
ok(texts.includes('RM 578.01'), 'the amount is printed');
ok(y > 50, 'the page moves down');
for (const [fn, sheet] of [['_downloadTransplantPDF', 'transpl'], ['_seedPlantingPDF', 'seedplant'], ['_downloadMaintPDF', 'maint'], ['_downloadLoadingPDF', 'seedling']]) {
  const body = lift(fn);
  ok(body.includes(`drawCustomJobClaims(doc, y, '${sheet}'`), `${fn} prints the added jobs`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
