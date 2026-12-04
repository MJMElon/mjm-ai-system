/* THE PLANTED DATE COLUMN IS THE DATE SOMEBODY KEYED ON TAB 2.

   The office, with a crop of this column beside batch 282's own Planting
   Date & Damage Count box: *"应该要link这里"*. The column was headed Planted
   Date and showed the day the SEEDS CAME IN (Tab 1) — 282 reads 30 Nov 2026
   there against an 01 Dec 2026 keyed on Tab 2, which is exactly the pair of
   screens they put side by side.

   IT MOVES 45 OF THE 59 BATCHES, read off the real ledger before anything
   was changed: 14 sown the day the seeds arrived, 43 sown 1 to 7 days later,
   and two far out — 265 at 46 days and 229 at 562.

   AND THE AGE COLUMN BESIDE IT DOES NOT MOVE, which is the half worth
   testing hardest. Age is how old the SEEDLINGS are and is asked from the
   DELIVERY in three other places pinned to it (processBatchLogic's own
   maturing progress, the Monthly Maturity Allocation row, the 10-month
   available-stock rule). 229's shape is what that costs if it ever moves:
   its planting date is keyed 562 days after its seeds came in, so it would
   read four months old instead of twenty-three.

   Driven through the page's own loader with a stubbed Supabase.

   Run: NODE_PATH=/opt/node22/lib/node_modules node tests/the_planted_date_is_the_one_keyed.cjs
*/
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.NODE_PATH + '/playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

const UID = '00000000-0000-0000-0000-000000000001';
const FAKE_SUPABASE = fs.readFileSync(path.join(__dirname, 'tocheck_list.cjs'), 'utf8')
  .split('const FAKE_SUPABASE = `')[1].split('`;')[0];

const rec = (batch, seedDay) => ({
  batch_name: batch, transaction_type: 'Seeds_Received', breed_name: 'UPB PREMIER HYBRID',
  quantity_change: 15728, transaction_date: seedDay,
  created_at: seedDay + 'T00:00:00Z', plot_name: null, remark: ''
});
const planted = (batch, day, tray, qty) => ({
  batch_name: batch, transaction_type: 'Planted', plot_name: tray || 'P1',
  quantity_change: qty || 2000, transaction_date: day, created_at: '2026-12-03T00:00:00Z', remark: ''
});
const damaged = (batch, day, qty) => ({
  batch_name: batch, transaction_type: 'Damaged_Seeds', plot_name: null,
  quantity_change: qty || 10, transaction_date: day, created_at: '2026-12-03T00:00:00Z', remark: ''
});

/* SIX BATCHES, EACH A SHAPE THE REAL LEDGER HAS:

   282  seeds in 30 Nov 2026, sown 01 Dec   the office's own pair
   280  seeds in and sown the SAME day      the 14 that do not move at all
   229  seeds in Jan 2025, sown Jul 2026    the 562-day one: the AGE check
   270  sown over two saves, two days       the earliest is the answer
   268  damage keyed, no Planted row        Tab 2's other kind of record
   266  nothing keyed on Tab 2 at all       a dash, never the seeds-in day   */
const ROWS = {
  shared_inventory_logs: [
    rec('282', '2026-11-30'), planted('282', '2026-12-01', 'P1'), damaged('282', '2026-12-01'),
    rec('280', '2026-10-05'), planted('280', '2026-10-05', 'P2'),
    rec('229', '2025-01-13'), planted('229', '2026-07-29', 'P3'),
    rec('270', '2026-09-01'), planted('270', '2026-09-04', 'P4'), planted('270', '2026-09-02', 'P5'),
    rec('268', '2026-08-10'), damaged('268', '2026-08-14'),
    rec('266', '2026-07-01')
  ],
  operation_batch_verifications: [],
  shared_do_records: [],
  operation_trays: [],
  shared_profiles: []
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));

  await page.route('**supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**cdn.tailwindcss.com/**', (r) => r.fulfill({
    status: 200, contentType: 'text/javascript',
    body: 'document.addEventListener("DOMContentLoaded", function () {' +
          '  document.head.insertAdjacentHTML("beforeend", ' +
          JSON.stringify('<style>.hidden{display:none}</style>') + '); });' }));
  await page.route('**cdn.jsdelivr.net/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_SUPABASE }));
  await page.route('**cdnjs.cloudflare.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await page.route('**fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));

  await page.addInitScript(({ uid, rows }) => {
    const user = { id: uid, email: 'esther@mjmnursery.com', user_metadata: { full_name: 'Esther Wong' } };
    window.__FAKE_SESSION = { access_token: 'x', user };
    window.__FAKE_PROFILE = { id: uid, email: user.email, full_name: 'Esther Wong', user_type: 'staff',
      permissions: { modules: { operation: 'admin' }, manage_users: true } };
    window.__ROWS = rows;
    try { sessionStorage.clear(); localStorage.clear(); } catch (e) {}
  }, { uid: UID, rows: ROWS });

  await page.goto(`http://localhost:${port}/operation/operation_batch_record.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);

  /* The heading row says which column is which, so the cells are read by
     HEADING and never by position: a column added to this table later must
     not quietly move every check onto its neighbour. */
  const seen = await page.evaluate(() => {
    const head = [...document.querySelectorAll('table thead th')]
      .map(h => (h.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase());
    const iBatch = head.findIndex(h => h === 'batch' || h === 'batch id');
    const iAge = head.indexOf('age');
    const iPlanted = head.indexOf('planted date');
    const out = { head, iAge, iPlanted, rows: {} };
    [...document.querySelectorAll('#ledger-body tr')].forEach(tr => {
      const c = [...tr.children].map(x => (x.textContent || '').replace(/\s+/g, ' ').trim());
      const name = c[iBatch >= 0 ? iBatch : 0];
      if (!name) return;
      out.rows[name] = { planted: iPlanted >= 0 ? c[iPlanted] : null, age: iAge >= 0 ? c[iAge] : null };
    });
    return out;
  });

  const got = (b, f) => (seen.rows[b] || {})[f];
  /* Whole months between two days, counted the way the page counts them, so
     the age checks do not have to be re-keyed every month this test is run. */
  const months = (from) => {
    const a = new Date(from + 'T00:00:00'), n = new Date();
    let m = (n.getFullYear() - a.getFullYear()) * 12 + (n.getMonth() - a.getMonth());
    if (n.getDate() < a.getDate()) m--;
    if (m < 0) m = 0;
    return m + (m === 1 ? ' month' : ' months');
  };

  console.log('headings     :', JSON.stringify(seen.head));
  console.log('rows         :', JSON.stringify(seen.rows));
  console.log('page errors  :', errs.length ? errs.join(' | ') : 'none');

  const checks = [
    ['the table still has a Planted Date column', seen.iPlanted >= 0],
    ['…and an Age column beside it', seen.iAge >= 0],

    // 1 the office's own pair
    ['282 reads the date keyed on Tab 2, not the day the seeds came in',
      got('282', 'planted') === '01 Dec 2026'],
    ['…and it is NOT the 30 Nov the column used to show',
      got('282', 'planted') !== '30 Nov 2026'],

    // 2 the batches that do not move
    ['a batch sown the day its seeds arrived reads the same either way',
      got('280', 'planted') === '05 Oct 2026'],

    // 3 THE AGE DOES NOT MOVE WITH IT
    ['229 shows the day it was SOWN', got('229', 'planted') === '29 Jul 2026'],
    ['…and is still counted old from the day its SEEDS CAME IN',
      got('229', 'age') === months('2025-01-13')],
    ['…which is not what the sowing date would have said',
      got('229', 'age') !== months('2026-07-29')],
    ['282 is aged from its delivery too', got('282', 'age') === months('2026-11-30')],

    /* 4 two saves, two dates. The month is spelled the browser's way —
       en-MY abbreviates September as "Sept" — so the check asks for the DAY
       and the YEAR and lets the page spell the month as it always has. */
    ['a batch sown over two days reads the EARLIEST, so a reload cannot change it',
      /^02 Sep\w* 2026$/.test(got('270', 'planted') || '')],
    ['…and not the later of the two', !/^04 /.test(got('270', 'planted') || '')],

    // 5 Tab 2's other kind of record
    ['damage keyed with no planting rows still carries its date',
      got('268', 'planted') === '14 Aug 2026'],

    // 6 nothing keyed
    ['a batch with no planting report reads a dash', got('266', 'planted') === '—'],
    ['…never the day its seeds arrived', got('266', 'planted') !== '01 Jul 2026'],
    ['…and its Age is still there', got('266', 'age') === months('2026-07-01')],

    ['no page errors', errs.length === 0]
  ];

  let bad = 0;
  checks.forEach(([label, pass]) => { if (!pass) bad++; console.log((pass ? 'ok   ' : 'FAIL ') + label); });
  console.log(`\n${checks.length - bad} passed, ${bad} failed`);

  await browser.close();
  server.close();
  process.exit(bad ? 1 : 0);
})();
