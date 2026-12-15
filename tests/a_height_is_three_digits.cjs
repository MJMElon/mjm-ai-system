/* A Seedling Height sample is keyed as at most three digits.

   Lifts the shipped capHeight out of audit/audit_height_script.js and
   puts it on a real <input type="number"> in a real browser, then TYPES
   into it key by key the way an auditor does. Also asserts each of the
   three input handlers (one plot, a plot of several batches, the single
   record form) calls it before it reads the value. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  ({ chromium } = require('/opt/node22/lib/node_modules/playwright'));
}

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ok  ', name); }
  else { fail++; console.log('  FAIL', name, extra !== undefined ? '-> ' + JSON.stringify(extra) : ''); }
}

const src = fs.readFileSync(path.join(ROOT, 'audit/audit_height_script.js'), 'utf8');

function lift(name) {
  const at = src.indexOf('function ' + name + '(');
  if (at < 0) return null;
  let i = src.indexOf('{', src.indexOf(')', at)), depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}' && --depth === 0) return src.slice(at, j + 1);
  }
  return null;
}

(async () => {
  console.log('1. every input handler asks first');
  for (const h of ['onPlotHeightInput', 'onMultiHeightInput', 'onHeightInput']) {
    const body = lift(h) || '';
    const first = body.split('\n')[1] || '';
    ok(h + ' caps the box before reading it', /capHeight\(el\)/.test(first), first.trim());
  }
  const html = fs.readFileSync(path.join(ROOT, 'audit/audit_height_index.html'), 'utf8');
  const boxes = (html.match(/class="height-input"[^>]*oninput="on\w*HeightInput/g) || []).length;
  ok('the six sample boxes on the page go through those handlers', boxes === 6, boxes);

  const cap = lift('capHeight');
  const maxDigits = (src.match(/const HEIGHT_MAX_DIGITS\s*=\s*(\d+)/) || [])[1];
  ok('capHeight is in the shipped file', !!cap);
  ok('the limit is three digits', maxDigits === '3', maxDigits);
  if (!cap) { console.log(`\n${pass} passed, ${fail} failed`); process.exit(1); }

  console.log('2. typed into a real box');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(`<input id="h" type="number" inputmode="decimal" min="0" step="0.1"
    oninput="capHeight(this)"><script>const HEIGHT_MAX_DIGITS = ${maxDigits};${cap}</script>`);

  async function typed(keys) {
    await page.fill('#h', '');
    await page.type('#h', keys);
    return page.$eval('#h', (el) => el.value);
  }

  ok('141.7 goes in whole', (await typed('141.7')) === '141.7');
  ok('120 goes in whole', (await typed('120')) === '120');
  ok('48.9 goes in whole', (await typed('48.9')) === '48.9');
  const four = await typed('1417');
  ok('a fourth digit is not let in (1417 reads 141)', four === '141', four);
  const many = await typed('99999');
  ok('99999 reads 999', many === '999', many);
  const dec2 = await typed('141.75');
  ok('a second decimal is not let in (141.75 reads 141.7)', dec2 === '141.7', dec2);
  const pasted = await page.evaluate(() => {
    const el = document.getElementById('h');
    el.value = '12345.678';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return el.value;
  });
  ok('a pasted 12345.678 reads 123.6', pasted === '123.6', pasted);

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
