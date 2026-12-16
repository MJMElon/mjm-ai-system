/* THE SEAL SCAN RECORD: a PDF the customer is given, proof of which seals
   were scanned on their order. It is the download icon on Signed consent
   (Seal Manage), and it is built off sealScanMap -- the same match the Seal
   log on screen uses -- so paper and screen cannot disagree.

   The real functions are LIFTED out of the shipped page and run against the
   real jsPDF; the file it saves is read back with pdftotext.

   Run: JSPDF=/path/to/node_modules/jspdf node tests/the_seal_scan_record_downloads.cjs
   (npm i jspdf@2.5.1 anywhere; pdftotext optional) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'seal', 'seal_dashboard.html'), 'utf8');
let bad = 0;
const ok = (c, m, got) => { if (c) console.log('ok    ' + m); else { bad++; console.log('FAIL  ' + m + (got !== undefined ? '\n      got ' + JSON.stringify(got) : '')); } };

function lift(tok) {
  const i = SRC.indexOf(tok);
  if (i < 0) return '/* missing: ' + tok + ' */';
  if (tok.startsWith('const ')) return SRC.slice(i, SRC.indexOf('\n', i));
  let depth = 0, j = SRC.indexOf('{', SRC.indexOf(')', i));
  for (; j < SRC.length; j++) { if (SRC[j] === '{') depth++; else if (SRC[j] === '}' && --depth === 0) break; }
  return SRC.slice(i, j + 1);
}
const code = ['function sealNo(', 'function sealWidth(', 'const SEAL_MIN_WIDTH', 'function sealCode(', 'function normRanges(',
  'function issuedHas(', 'function sealScanMap(', 'function sealScanRecordData(', 'function loadJsPDF(', 'async function logoDataUrl(',
  'function imgSize(', 'async function downloadSealScanRecord('].map(lift).join('\n');

console.log('\n── 1. The icon is on Signed consent, with no wording ──');
ok(/class="ssr-dl" data-ssr=/.test(SRC), 'Signed consent draws the download icon');
ok(/class="ssr-dl"[^>]*aria-label="Download Seal Scan Record \(PDF\)"/.test(SRC), 'the icon says what it is to a screen reader and on hover');
ok(!/>⬇ Download Seal Scan Record/.test(SRC), 'and carries no visible words');

console.log('\n── 2. The figures are the seal log\'s ──');
let jsPDF = null;
try { jsPDF = require(process.env.JSPDF || 'jspdf').jsPDF; } catch (_) { /* below */ }
const saved = [];
const ctx = vm.createContext({
  fmt: (n) => Number(n || 0).toLocaleString('en-MY'),
  fmtDate: (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—',
  window: { jspdf: jsPDF ? { jsPDF: function (o) { const doc = new jsPDF(o); doc.save = (n) => saved.push({ name: n, buf: Buffer.from(doc.output('arraybuffer')) }); return doc; } } : null },
  fetch: () => Promise.reject(new Error('no logo in the test')),
  alert: (m) => { console.log('ALERT ' + m); },
  document: { head: { appendChild() {} }, createElement: () => ({}) },
  consentsOpen: [], scanCtx: {},
});
vm.runInContext(code + '\nglobalThis.__d = sealScanRecordData; globalThis.__dl = downloadSealScanRecord;', ctx);
const c = { id: 7, customer_name: 'LEE YOK JIN CONTRACTOR SDN BHD', al_number: 'BG8WA1', created_at: '2026-11-05T08:00:00Z', consent_qty: 30,
  seal_ranges: [{ start: '030101', end: '030120' }, { start: '030801', end: '030810' }] };
const scans = [];
for (let n = 30101; n <= 30115; n++) scans.push({ consent_id: 7, barcode: '0' + n, do_number: 'DO-BG8WA101', scanned_at: '2026-11-06T02:00:00Z' });
scans.push({ consent_id: 7, barcode: '030116', keyed_by_hand: true, do_number: 'DO-BG8WA101', scanned_at: '2026-11-06T02:05:00Z' });
for (let n = 30801; n <= 30805; n++) scans.push({ consent_id: 99, barcode: '0' + n, do_number: 'DO-BG8WA102', scanned_at: '2026-11-08T02:00:00Z' });
const d = ctx.__d(c, scans, []);
// On the PDF a keyed-by-hand seal counts as scanned (green); the screen still shows it apart.
ok(d.total === 30 && d.scanned === 21 && d.missing === 9 && d.typed === undefined, '30 given, 21 scanned (the keyed one included), 9 not scanned', [d.total, d.scanned, d.typed, d.missing]);
ok(d.groups.length === 2 && d.groups[0].do === 'DO-BG8WA101' && d.groups[0].qty === 16, 'grouped by DO, oldest first, the keyed seal counted on its DO', d.groups);
ok(d.groups[0].runs === '030101 – 030116' && d.groups[1].runs === '030801 – 030805', 'seal numbers as runs', d.groups.map((g) => g.runs));

console.log('\n── 3. It downloads a real PDF ──');
if (!jsPDF) { bad++; console.log('FAIL  jsPDF is not installed: npm i jspdf@2.5.1 and set JSPDF'); }
else {
  ctx.consentsOpen = [c]; ctx.scanCtx = { 7: { scans, siblings: [] } };
  vm.runInContext('consentsOpen = globalThis.consentsOpen; scanCtx = globalThis.scanCtx;', ctx);
  (async () => {
    await ctx.__dl('7', null);
    ok(saved.length === 1 && saved[0].name === 'Seal_Scan_Record_LEE_YOK_JIN_CONTRACTOR_SDN_BHD_030101-030120_030801-030810.pdf', 'one file, named Seal Scan Record, customer, seal numbers', saved.map((s) => s.name));
    ok(saved[0] && saved[0].buf.slice(0, 5).toString() === '%PDF-', 'and it is a PDF');
    let txt = '';
    try { const f = path.join(require('os').tmpdir(), 'ssr_test.pdf'); fs.writeFileSync(f, saved[0].buf); txt = execFileSync('pdftotext', ['-layout', f, '-']).toString(); } catch (_) { txt = null; }
    if (txt === null) console.log('skip  pdftotext not installed, contents not read');
    else {
      ok(/SEAL SCAN RECORD/.test(txt) && /BG8WA1/.test(txt) && /LEE YOK JIN/.test(txt), 'the title, the order and the customer are on it');
      ok(/DO-BG8WA101/.test(txt) && /DO-BG8WA102/.test(txt), 'every DO is on it');
      ok(/030120/.test(txt) && /030810/.test(txt), 'every seal given is on it');
      ok(/Scanned/.test(txt) && /Not scanned/.test(txt) && !/Keyed by hand/i.test(txt), 'the key is Scanned and Not scanned, no keyed by hand on the paper');
    }
    console.log(bad ? '\n' + bad + ' FAILED' : '\nall passed'); process.exit(bad ? 1 : 0);
  })().catch((e) => { console.log('FAIL  ' + e.message); process.exit(1); });
}
if (!jsPDF) { console.log('\n' + bad + ' FAILED'); process.exit(1); }
