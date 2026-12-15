/* A SEEDLING HEIGHT SAMPLE CANNOT READ MORE THAN 250 cm.

   The office, over the Seedling Height Samples card: *"For 这个，最多只可以
   填到250cm"*. It is a TYPO CATCH — a seedling this module measures is read
   in tens of centimetres, so 1100 is 110 with a finger one key over — and it
   has to bite at the BOX, because by the time the figure reaches the batch
   report it is an average three readings deep and nobody can see which of
   them is wrong.

   THE `max` ON THE INPUT IS THE PAINT, NOT THE GATE. It stops the stepper
   and the number picker and does nothing whatever about typing or about a
   call, so section 3 drives the REAL saves with a figure over the ceiling
   and asserts nothing reaches the database. Section 5 is the other half and
   is asserted as hard: NOTHING IS CLAMPED. Rewriting 1100 to 250 would store
   a reading nobody took, dressed as one somebody did.

   Run: NODE_PATH=/opt/node-tools/node_modules node tests/a_height_cannot_be_more_than_250.cjs
   with a static server on 8777 serving the repository root.                */
const { chromium } = require('playwright');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 430, height: 950 } });
  page.on('pageerror', (e) => console.log('  [page error] ' + e.message));

  await page.addInitScript(() => {
    const user = { id: 'u1', email: 'e@x.com' };
    window.supabase = { createClient: () => ({
      from: () => { const q = new Proxy({}, { get(_, k) {
        if (k === 'then') return (a, b) => Promise.resolve({ data: [], error: null }).then(a, b);
        return () => q; } }); return q; },
      auth: { getUser: async () => ({ data: { user }, error: null }),
              getSession: async () => ({ data: { session: { user } }, error: null }),
              onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
              signOut: async () => ({ error: null }) },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }),
      removeChannel: () => {} }) };
  });
  await page.route('**/audit_login_guard.js*', (r) => r.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.MJMAuditLogin = { requireAdmin: () => true, user: () => ({ email: 'e@x.com' }) };` }));
  await page.route('**/shared_access.js*', (r) => r.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.MJMAccess = new Proxy({}, { get(t, k) {
      if (k === 'user') return () => ({ id: 'u1', email: 'e@x.com' });
      if (k === 'load') return async () => true;
      if (k === 'then') return undefined;
      return () => true; } });` }));
  for (const h of ['**/cdn.jsdelivr.net/**', '**/cdnjs.cloudflare.com/**',
                   '**/cdn.tailwindcss.com/**',
                   '**/fonts.googleapis.com/**', '**/fonts.gstatic.com/**']) {
    await page.route(h, (r) => r.fulfill({ status: 200, body: '' }));
  }
  await page.route('**://*.supabase.co/**', (r) => r.fulfill({ status: 200, body: '[]' }));

  await page.goto('http://localhost:8777/audit/audit_height_index.html?admin=1',
                  { waitUntil: 'load' });
  /* Named rather than waited on for ever: on a build without the rule the
     checks underneath must FAIL by name, not die on a timeout with every
     one of them unasked. */
  const booted = await page.waitForFunction(
    () => typeof window.saveRecord === 'function', { timeout: 20000 }
  ).then(() => true).catch(() => false);
  check('the page booted', booted, true);

  /* Every write in this module goes through smartSave. Recorded rather than
     stubbed away, because what this file is about is a save that must NOT
     happen. */
  await page.evaluate(() => {
    window.__saved = [];
    window.__realSmartSave = window.smartSave;
    window.smartSave = async (...a) => { window.__saved.push(a[0] + ':' + a[1]); return { ok: true }; };
    window.__toasts = [];
    const real = window.showToast;
    window.showToast = (m, ms) => { window.__toasts.push(String(m)); if (real) real(m, ms); };
  });

  console.log('\n1. The rule, one number and one test');
  const rule = await page.evaluate(() => ({
    max: typeof HEIGHT_MAX_CM !== 'undefined' ? HEIGHT_MAX_CM : null,
    at:    typeof heightsOver === 'function' ? heightsOver({ s1: '250' }) : null,
    just:  typeof heightsOver === 'function' ? heightsOver({ s1: '250.1' }) : null,
    plain: typeof heightsOver === 'function' ? heightsOver({ s1: '110', s2: '120', s3: '110' }) : null,
    blank: typeof heightsOver === 'function' ? heightsOver({ s1: '', s2: null, s3: undefined }) : null,
    two:   typeof heightsOver === 'function' ? heightsOver({ s1: '1100', s2: '120', s3: '300' }) : null
  }));
  check('the ceiling is 250', rule.max, 250);
  check('250 itself is allowed — at most 250, not under it', rule.at, []);
  check('250.1 is over', rule.just, [1]);
  check("the office's own 110 / 120 / 110 is nowhere near it", rule.plain, []);
  /* A blank box is not a height, so an unfinished card is refused for being
     unfinished and never for this. */
  check('a blank box is not over', rule.blank, []);
  check('it NAMES every sample that is over, in order', rule.two, [1, 3]);

  console.log('\n2. The paint: every box says so to the picker');
  const maxes = await page.evaluate(() => [...document.querySelectorAll('input.height-input')]
    .map((i) => i.id + '=' + i.getAttribute('max')));
  check('all six boxes of both forms carry max 250',
        maxes, ['mf-s1=250', 'mf-s2=250', 'mf-s3=250', 'f-s1=250', 'f-s2=250', 'f-s3=250']);

  console.log('\n3. The gate: the save refuses, and writes NOTHING');
  /* THE CONTROL COMES FIRST, and it is the whole reason these checks mean
     anything: a save that was refused for a missing plot or a missing photo
     also "writes nothing", so until a GOOD record is seen to go in, an empty
     write list proves nothing at all. The first run of this file passed its
     refusal checks over a form that was simply never fillable. */
  const single = await page.evaluate(async () => {
    const run = async (s2) => {
      window.openAddForm();
      const ps = document.getElementById('f-plot');
      if (ps && ps.options.length > 1) ps.selectedIndex = 1;
      formState.s1 = '110'; formState.s2 = s2; formState.s3 = '110';
      formState.p1 = 'a.jpg'; formState.p2 = 'b.jpg'; formState.p3 = 'c.jpg';
      window.__saved = []; window.__toasts = [];
      await window.saveRecord();
      return { saved: window.__saved.slice(), toasts: window.__toasts.slice() };
    };
    return { good: await run('120'), over: await run('1100') };
  });
  check('CONTROL — an ordinary 110 / 120 / 110 record IS written',
        single.good.saved.length, 1);
  check('a sample of 1100 writes nothing', single.over.saved, []);
  check('…and the message names the sample',
        single.over.toasts.some((m) => m.includes('250') && m.includes('2')), true);

  console.log('\n4. The per-plot form, the same way');
  const plotForm = await page.evaluate(async () => {
    const run = async (s1) => {
      window.openPlotForm('B01');
      plotFormState.declined = false;
      plotFormState.s1 = s1; plotFormState.s2 = '120'; plotFormState.s3 = '110';
      plotFormState.p1 = 'a.jpg'; plotFormState.p2 = 'b.jpg'; plotFormState.p3 = 'c.jpg';
      window.__saved = []; window.__toasts = [];
      await window.savePlotAudit();
      return { saved: window.__saved.slice(), toasts: window.__toasts.slice() };
    };
    return { good: await run('110'), over: await run('300') };
  });
  check('CONTROL — an ordinary record IS written', plotForm.good.saved.length, 1);
  check('a sample of 300 writes nothing', plotForm.over.saved, []);
  check('…and the message names the sample',
        plotForm.over.toasts.some((m) => m.includes('250') && m.includes('1')), true);

  console.log('\n5. The box says so as it is typed — and NOTHING is clamped');
  /* TWO RULES SIT ON THIS BOX, in this order, and they were asked for in two
     separate sentences:

       capHeight    a KEYBOARD guard — no fourth digit, one decimal. Shortens.
       heightsOver  the CEILING — 250 cm. Refuses, and never rewrites.

     So the over-value driven here is THREE DIGITS (300), which is the case
     this rule owns: a four-digit slip never reaches it, capHeight having
     shortened it first. The composition is asserted below rather than left
     to be discovered. */
  const typed = await page.evaluate(() => {
    const el = document.getElementById('f-s2');
    const put = (v) => { el.value = v; window.onHeightInput(2, el);
                         return { cls: el.classList.contains('over'), value: el.value,
                                  border: getComputedStyle(el).borderColor }; };
    return { over: put('300'), four: put('1100'), at: put('250'), cleared: put('') };
  });
  check('over the ceiling the box goes red', typed.over.cls, true);
  check('…really red, not a class with no rule behind it',
        typed.over.border, 'rgb(220, 38, 38)');
  /* THE WHOLE OF WHY THIS IS NOT A CLAMP. 300 rewritten to 250 is a reading
     nobody took, stored as one somebody did; the auditor has to see their own
     figure to correct it. */
  check('WHAT WAS TYPED IS STILL THERE — nothing was rewritten to 250',
        typed.over.value, '300');
  /* The two compose: the keyboard guard takes the fourth digit, and what is
     left is under the ceiling, so it is not also marked. */
  check('a FOUR-digit slip is shortened by the keyboard guard first',
        [typed.four.value, typed.four.cls], ['110', false]);
  check('250 is not red', typed.at.cls, false);
  check('clearing the box clears the mark', typed.cleared.cls, false);

  console.log('\n6. An old reading over the ceiling is red the moment it is opened');
  /* THE REAL FILL, not a hand-set class: populateForm is what an amend and
     a batch-queue step both go through, and a reading keyed before this
     ceiling existed has to be red the moment the form opens rather than
     only when Save is pressed. */
  const opened = await page.evaluate(() => {
    if (typeof populateForm !== 'function') return 'no populateForm';
    formState.s1 = '1100'; formState.s2 = '120'; formState.s3 = '110';
    populateForm();
    return [1, 2, 3].map((n) =>
      document.getElementById('f-s' + n).classList.contains('over'));
  });
  check('an amend opens showing the fault, on that sample only',
        opened, [true, false, false]);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
