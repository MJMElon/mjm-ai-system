/* ONE PERSON MAY HANDLE CASES IN MORE THAN ONE SYSTEM.

   The office: "Case Handler can select multiple." A person was one row of
   nelos_handlers, one system and one seat, so picking Ruth into Seedling
   Stock took her OUT of the Admin Portal, and Seedling Stock's PIC list
   said "Nobody tagged" because nobody could sit there without leaving
   somewhere else.

   Her home stays on nelos_handlers. Every other seat is a row of
   nelos_handler_seats (shared/RUN_ME_nelos_handler_many_systems.sql), read
   back from nelos_people() as extra_seats. This drives the REAL Case
   Handlers tab and Case Routing PIC list, and the real scope rule in
   shared_nelos.js.

   Run: node tests/a_handler_sits_in_many_systems.cjs
   with `python3 -m http.server 8779` serving the repository root.        */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name + '  → ' + JSON.stringify(got)); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) +
                             '\n         want ' + JSON.stringify(want)); }
}

const PEOPLE = [
  { id: 'u1', full_name: 'Ruth Wong', email: 'ruth@x.com', nelos_level: 'admin',
    primary_module: 'mobile', seat_no: 1, access_modules: ['operation'], extra_seats: [] },
  { id: 'u2', full_name: 'Esther', email: 'e@x.com', nelos_level: 'normal',
    primary_module: 'mobile', seat_no: 2, access_modules: [], extra_seats: [] },
];
const CATEGORIES = [
  { id: 1, module_key: 'operation', name: 'Order Issue', sort_order: 10, active: true,
    raise_modules: ['*'], pic_seat_no: null },
];

function mock(page) {
  return page.addInitScript(([people, cats]) => {
    window.__writes = [];
    window.confirm = () => true; window.alert = () => {};
    const MODULES = [
      { key: 'mobile', label: 'Admin Portal', active: true, sort_order: 10 },
      { key: 'operation', label: 'Seedling Stock System', active: true, sort_order: 20 },
    ];
    /* The table applies what is written, so the reload after a pick reads
       back what the page wrote, the way the database would. */
    function apply(w) {
      if (w.table === 'nelos_handler_seats' && w.op === 'insert') {
        w.rows.forEach(r => {
          const p = people.find(x => x.id === r.user_id);
          p.extra_seats = (p.extra_seats || []).concat([{ module: r.module_key, seat: r.seat_no }]);
        });
      }
      if (w.table === 'nelos_handler_seats' && w.op === 'delete') {
        const p = people.find(x => x.id === w.where.user_id);
        p.extra_seats = (p.extra_seats || []).filter(e => e.module !== w.where.module_key);
      }
      if (w.table === 'nelos_handler_seats' && w.op === 'update') {
        const p = people.find(x => x.id === w.where.user_id);
        (p.extra_seats || []).forEach(e => { if (e.module === w.where.module_key) e.seat = w.patch.seat_no; });
      }
      if (w.table === 'nelos_handlers' && w.op === 'upsert') {
        w.rows.forEach(r => {
          const p = people.find(x => x.id === r.user_id);
          p.primary_module = r.primary_module; p.seat_no = r.seat_no;
        });
      }
    }
    function table(name) {
      const self = {
        _eq: {},
        select() { return self; }, order() { return self; }, limit() { return self; },
        not() { return self; }, ilike() { return self; }, single() { return self; },
        eq(k, v) { self._eq[k] = v; return self; },
        insert(rows) { self._w = { table: name, op: 'insert', rows }; return self; },
        upsert(rows) { self._w = { table: name, op: 'upsert', rows }; return self; },
        update(patch) { self._w = { table: name, op: 'update', patch }; return self; },
        delete() { self._w = { table: name, op: 'delete' }; return self; },
        then(a, b) {
          if (self._w) { self._w.where = self._eq; window.__writes.push(self._w); apply(self._w);
                         return Promise.resolve({ data: null, error: null }).then(a, b); }
          let data = [];
          if (name === 'nelos_modules') data = MODULES;
          if (name === 'nelos_categories') data = cats;
          return Promise.resolve({ data, error: null }).then(a, b);
        },
      };
      return self;
    }
    window.supabase = { createClient: () => ({
      from: table,
      rpc: (fn) => Promise.resolve({ data: fn === 'nelos_people'
        ? JSON.parse(JSON.stringify(people)) : [], error: null }),
      auth: { getSession: async () => ({ data: { session: null } }),
              onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      storage: { from: () => ({}) },
    }) };
  }, [JSON.parse(JSON.stringify(PEOPLE)), CATEGORIES]);
}

async function open(browser) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1400 } });
  page.on('pageerror', (e) => console.log('  [page error] ' + e.message));
  await mock(page);
  const js = (body) => (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body });
  await page.route('**/cdn.tailwindcss.com/**', (r) => r.fulfill({ status: 200, body: '' }));
  await page.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, body: '' }));
  await page.route('**/@supabase/supabase-js**', js(''));
  await page.route('**/shared/shared_access.js', js(`
    window.MJMAccess = { load: async () => ({}), user: () => ({ id: 'u1', full_name: 'Ruth Wong' }),
      isAdminOf: () => true, canManageUsers: () => true, permissions: () => ({}) };`));
  await page.route('**/shared/shared_nelos.js*', js(`
    window.MJMNelos = { init: () => ({}), mountTodo: () => {}, countPending: async () => 0,
      esc: (v) => String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;')
                   .replace(/>/g,'&gt;').replace(/"/g,'&quot;') };`));
  await page.goto('http://localhost:8779/nelos/nelos_user_setting.html', { waitUntil: 'load' }).catch(() => {});
  await page.waitForTimeout(900);
  return page;
}

/* shared_cf_select.js hides the native select, so Playwright cannot act on
   it: set the value and send change the way the skin button does. */
const pick = (page, mod, seat, v) => page.evaluate(([m, n, val]) => {
  const s = document.querySelector(`.slot-pick[data-mod="${m}"][data-seat="${n}"]`);
  if (!s) return false;
  s.value = val; s.dispatchEvent(new Event('change', { bubbles: true })); return true;
}, [mod, seat, v]);
/* A card left in edit mode after a pick (it stays open on purpose) shows
   its names as the selected option of each picker. */
const slotNames = (page, mod) => page.evaluate((m) => {
  const read = [...document.querySelectorAll(`.slot[data-mod="${m}"] .slot-name`)].map(e => e.textContent.trim());
  if (read.length) return read;
  return [...document.querySelectorAll(`.slot-pick[data-mod="${m}"]`)]
    .map(s => s.value ? s.selectedOptions[0].textContent.split(' — ')[0].trim() : '— empty —');
}, mod);

(async () => {
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

console.log('\n── 1. Picking somebody whose home is elsewhere ADDS a seat ──');
const page = await open(browser);
await page.click('[data-edit="operation"]').catch(() => {});
await page.waitForTimeout(200);
const label = await page.evaluate(() => {
  const s = document.querySelector('.slot-pick[data-mod="operation"][data-seat="1"]');
  const o = s && [...s.options].find(x => x.value === 'u1');
  return o ? o.textContent : 'no option';
});
check('the option says she is ALSO somewhere, not that she will move', /also/.test(label), true);
await pick(page, 'operation', 1, 'u1');
await page.waitForTimeout(600);
const w1 = await page.evaluate(() => window.__writes);
check('it wrote a row of nelos_handler_seats',
      w1.map(w => w.table + ':' + w.op), ['nelos_handler_seats:insert']);
check('and did not touch her home row', w1.some(w => w.table === 'nelos_handlers'), false);
check('Seedling Stock now shows her as #1', (await slotNames(page, 'operation'))[0], 'Ruth Wong');
check('and the Admin Portal still shows her as #1', (await slotNames(page, 'mobile'))[0], 'Ruth Wong');

console.log('\n── 2. Seedling Stock PIC is no longer "Nobody tagged" ──');
await page.click('.tab[data-tab="routing"]').catch(() => {});
await page.waitForTimeout(200);
await page.click('[data-open="manual|operation"]').catch(() => {});
await page.waitForTimeout(250);
const pic = await page.evaluate(() => {
  const sels = [...document.querySelectorAll('#routing select')]
    .filter(s => [...s.options].some(o => /Ruth/.test(o.textContent)));
  return sels.length ? { disabled: sels[0].disabled, n: sels[0].options.length } : null;
});
/* No PIC any more (the office, Dec 2026): Case Routing has no select
   naming a person at all. */
check('Case Routing has no PIC select to offer her in', pic, null);

console.log('\n── 3. Emptying the extra seat takes only that seat ──');
await page.click('.tab[data-tab="people"]').catch(() => {});
if (!(await page.$('.slot-pick[data-mod="operation"]'))) await page.click('[data-edit="operation"]').catch(() => {});
await page.waitForTimeout(200);
await page.evaluate(() => { window.__writes = []; });
await pick(page, 'operation', 1, '');
await page.waitForTimeout(600);
const w3 = await page.evaluate(() => window.__writes);
check('one delete, on the extra-seat table', w3.map(w => w.table + ':' + w.op), ['nelos_handler_seats:delete']);
check('Admin Portal still has her', (await slotNames(page, 'mobile'))[0], 'Ruth Wong');

console.log('\n── 4. A case routed to her extra seat is in her scope ──');
{
  const src = fs.readFileSync(path.join(__dirname, '../shared/shared_nelos.js'), 'utf8');
  const i = src.indexOf('function inScope(');
  const body = src.slice(i, src.indexOf('\n  }\n', i) + 4);
  const QUEUE_OF = (c) => c.assigned_module || c.source_module;
  const isPic = () => false;
  const inScope = new Function('QUEUE_OF', 'isPic', body + '\nreturn inScope;')(QUEUE_OF, isPic);
  const sc = { unrestricted: false, home: 'mobile', seatNo: 1, extra: { operation: 2 }, cats: null, userId: 'u1' };
  check('a case in her extra system on her seat', inScope({ assigned_module: 'operation', assigned_seat_no: 2 }, sc), true);
  check('the whole queue of her extra system', inScope({ assigned_module: 'operation' }, sc), true);
  check('not somebody else’s seat there', inScope({ assigned_module: 'operation', assigned_seat_no: 1 }, sc), false);
  check('her home still works', inScope({ assigned_module: 'mobile', assigned_seat_no: 1 }, sc), true);
  check('a system she has no seat in', inScope({ assigned_module: 'scan' }, sc), false);
}

console.log('\n── 5. The SQL obeys the paste rules ──');
{
  const sql = fs.readFileSync(path.join(__dirname, '../shared/RUN_ME_nelos_handler_many_systems.sql'), 'utf8');
  const comments = sql.split('\n').filter(l => l.trim().startsWith('--'));
  check('no apostrophe in a comment', comments.filter(l => l.includes("'")).length, 0);
  check('no semicolon in a comment', comments.filter(l => l.includes(';')).length, 0);
  check('no backslash', sql.includes('\\'), false);
  check('ends at its last semicolon', sql.trim().endsWith(';'), true);
}

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
})();
