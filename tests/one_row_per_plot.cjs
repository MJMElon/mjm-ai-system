/* ONE ROW PER PLOT, AND A REFUSED PRESS SAYS SO IN WORDS.

   The office asked where the plot numbers are controlled, were told it is
   the + and the cross on Seedling Stock, System Settings, Manage Plots, and
   found the next thing: N5-R had TWO rows in UNN 2. `addPlot` does one
   INSERT and asks nothing, so a second press for a plot already on the list
   makes a second row, and every picker in the company then offers that plot
   twice under two identical options.

   shared_plots now carries a unique index on the plot name
   (RUN_ME_one_row_per_plot.sql), so the second press is refused by the
   DATABASE rather than by the form. That is the half this file is about: a
   raw 23505 on screen reads as a broken button rather than as a plot that is
   already on the list.

     1. the repair file: it deletes only a true copy, keeps the earliest,
        installs the index only once the table is clean, and never names a
        temp table
     2. the REAL settings page: a refused press says it in words, names the
        plot, and does not print the constraint
     3. an ordinary database error is still an ordinary database error
     4. a press that lands still clears the box and re-reads the list

   Run: node tests/one_row_per_plot.cjs
*/
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)); }
}

/* ── 1. The repair file ──────────────────────────────────────────────── */
console.log('\nshared/RUN_ME_one_row_per_plot.sql');
const SQLP = path.join(ROOT, 'shared', 'RUN_ME_one_row_per_plot.sql');
if (!fs.existsSync(SQLP)) {
  fail++; console.log('  FAIL shared/RUN_ME_one_row_per_plot.sql exists');
} else {
  const sql = fs.readFileSync(SQLP, 'utf8');
  /* The comments explain in prose what the file does NOT do, so an absence
     asked of the whole text reads the explanation as the thing itself. */
  const code = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n');
  check('two rows count as the same through to_jsonb, so a column added later is compared too',
        /to_jsonb\(p\)\s*-\s*'id'\s*-\s*'created_at'/.test(code), true);
  check('and only where every one of them is identical', /count\(DISTINCT/.test(code), true);
  check('the EARLIEST row is the one kept', /min\(p\.id\)\s+AS\s+keep_id/i.test(code), true);
  check('the index is unique on the plot name, case and stray spaces off',
        /CREATE UNIQUE INDEX[\s\S]{0,120}upper\(btrim\(plot_name\)\)/i.test(code), true);
  check('and it is installed only once the table really holds one row per plot',
        /IF v_left = 0 THEN[\s\S]{0,200}CREATE UNIQUE INDEX/.test(code), true);
  check('it creates no temp table', /CREATE\s+(GLOBAL\s+|LOCAL\s+)?TEMP/i.test(code), false);
  check('it carries no regular expression, which the SQL Editor has choked on',
        /\b(regexp_replace|regexp_match|~\*|\s~\s)/.test(code), false);
  check('ONE result set: a single final SELECT, UNION ALLed',
        (code.match(/^SELECT 1 AS ord/m) || []).length, 1);
}

/* ── The stubbed world ───────────────────────────────────────────────── */
const SUPA_STUB = `
(function(){
  window.__WRITES = [];
  function builder(table){
    var q = { table: table, op: 'select', payload: null, single: false };
    var b = {
      select: function(){ return b; }, eq: function(){ return b; }, neq: function(){ return b; },
      in: function(){ return b; }, not: function(){ return b; }, gte: function(){ return b; },
      lte: function(){ return b; }, lt: function(){ return b; }, gt: function(){ return b; },
      ilike: function(){ return b; }, like: function(){ return b; }, or: function(){ return b; },
      is: function(){ return b; }, order: function(){ return b; }, limit: function(){ return b; },
      range: function(){ return b; },
      maybeSingle: function(){ q.single = true; return b; }, single: function(){ q.single = true; return b; },
      upsert: function(p){ q.op = 'upsert'; q.payload = p; return b; },
      insert: function(p){ q.op = 'insert'; q.payload = p; return b; },
      update: function(p){ q.op = 'update'; q.payload = p; return b; },
      delete: function(){ q.op = 'delete'; return b; },
      then: function(res, rej){
        var F = window.__FIX || {};
        if (q.op !== 'select') {
          window.__WRITES.push({ table: q.table, op: q.op, payload: q.payload });
          if (q.op === 'insert' && q.table === 'shared_plots' && F.__refuse)
            return Promise.resolve({ data: null, error: F.__refuse }).then(res, rej);
          if (q.op === 'insert' && q.table === 'shared_plots')
            (F.shared_plots = F.shared_plots || []).push(
              Object.assign({ id: 900 + F.shared_plots.length }, [].concat(q.payload)[0]));
          return Promise.resolve({ data: q.single ? q.payload : [q.payload], error: null }).then(res, rej);
        }
        var rows = (F[q.table] || []).slice();
        return Promise.resolve({ data: q.single ? (rows[0] || null) : rows, error: null }).then(res, rej);
      }
    };
    return b;
  }
  var user = { id: 'u1', email: 'office@mjm.test' };
  var auth = {
    getUser: async function(){ return { data: { user: user } }; },
    getSession: async function(){ return { data: { session: { user: user } } }; },
    onAuthStateChange: function(cb){ try { cb('SIGNED_IN', { user: user }); } catch(e){}
      return { data: { subscription: { unsubscribe: function(){} } } }; }
  };
  var storage = { from: function(){ return { upload: async function(){ return {}; },
    getPublicUrl: function(){ return { data: { publicUrl: '' } }; } }; } };
  window.supabase = { createClient: function(){ return { from: builder, auth: auth, storage: storage,
    rpc: async function(){ return { data: null, error: null }; },
    channel: function(){ var c = { on: function(){ return c; }, subscribe: function(){ return c; } }; return c; },
    removeChannel: function(){} }; } };
})();`;
const ACCESS_STUB = `window.MJMAccess = { load: async function(){}, user: function(){ return { id: 'u1' }; },
  canOpenOperationPage: function(){ return true; }, requireOperationAction: function(){ return true; },
  canDo: function(){ return true; }, isAdminOf: function(){ return true; } };`;

function serve() {
  return new Promise(r => {
    const srv = http.createServer((req, res) => {
      const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
      const ext = path.extname(p);
      res.writeHead(200, { 'content-type': ext === '.html' ? 'text/html' : ext === '.js' ? 'text/javascript' : ext === '.css' ? 'text/css' : 'application/octet-stream' });
      fs.createReadStream(p).pipe(res);
    }).listen(0, () => r(srv));
  });
}

async function open(browser, base, fix) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.__dialogs = [];
  page.on('dialog', d => { page.__dialogs.push(d.message()); d.accept(); });
  page.on('pageerror', e => { page.__errors = (page.__errors || []).concat(String(e.message)); });
  await page.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith(base)) {
      if (/shared\/shared_access\.js/.test(u)) return r.fulfill({ contentType: 'text/javascript', body: ACCESS_STUB });
      if (/shared\/shared_staff_gate\.js|shared_nelos_dock\.js|shared_supabase\.js/.test(u))
        return r.fulfill({ contentType: 'text/javascript', body: 'window.SHARED_SUPA_URL="x";window.SHARED_SUPA_KEY="y";' });
      return r.continue();
    }
    if (/supabase-js/.test(u)) return r.fulfill({ contentType: 'text/javascript', body: SUPA_STUB });
    return r.fulfill({ contentType: 'text/javascript', body: '' });
  });
  await page.addInitScript(f => { window.__FIX = f; }, fix);
  await page.goto(base + 'operation/operation_settings.html');
  try { await page.waitForFunction(() => typeof addPlot === 'function', null, { timeout: 8000 }); } catch (e) {}
  return { page, ctx };
}

/* The press, driven through the page own handler so the gate, the button
   state and the alert are all the real ones. */
async function press(page, nursery, plot) {
  page.__dialogs.length = 0;
  await page.evaluate(([n, p]) => {
    const sel = document.getElementById('plot-nursery-select');
    if (sel && !Array.from(sel.options).some(o => o.value === n)) sel.add(new Option(n, n));
    if (sel) sel.value = n;
    document.getElementById('new-plot-name').value = p;
    return addPlot({ target: document.createElement('button') });
  }, [nursery, plot]);
  await page.waitForTimeout(120);
  return {
    said: page.__dialogs.join(' | '),
    box: await page.evaluate(() => (document.getElementById('new-plot-name') || {}).value),
    writes: await page.evaluate(() => (window.__WRITES || []).filter(w => w.table === 'shared_plots').length)
  };
}

const PLOTS = () => ({ shared_plots: [
  { id: 4, plot_name: 'B1', nursery_name: 'BNN' },
  { id: 63, plot_name: 'N5-R', nursery_name: 'UNN 2' }
] });

(async () => {
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch();
  try {
    /* ── 2. The refused press ─────────────────────────────────────────── */
    console.log('\nThe database refuses a second N5-R');
    {
      const fix = Object.assign(PLOTS(), { __refuse: {
        code: '23505',
        message: 'duplicate key value violates unique constraint "shared_plots_one_row_per_plot"'
      } });
      const { page, ctx } = await open(browser, base, fix);
      const r = await press(page, 'UNN 2', 'N5-R');
      check('it names the plot', /N5-R/.test(r.said), true);
      check('and says it is already on the list, in words', /already on the list/i.test(r.said), true);
      check('the constraint name is NOT on the screen', /shared_plots_one_row_per_plot/.test(r.said), false);
      check('nor the words duplicate key', /duplicate key/i.test(r.said), false);
      check('nor the words Database Error, which reads as a broken button', /Database Error/i.test(r.said), false);
      check('it says where to change the nursery instead', /pencil/i.test(r.said), true);
      check('no page errors', page.__errors || [], []);
      await ctx.close();
    }

    /* ── 3. An ordinary refusal is still an ordinary refusal ──────────── */
    console.log('\nAnything else is still a database error');
    {
      const fix = Object.assign(PLOTS(), { __refuse: {
        code: '42501', message: 'new row violates row-level security policy for table "shared_plots"'
      } });
      const { page, ctx } = await open(browser, base, fix);
      const r = await press(page, 'BNN', 'B99');
      check('it says Database Error', /Database Error/i.test(r.said), true);
      check('and hands the real message over', /row-level security/i.test(r.said), true);
      check('it does NOT claim the plot is already on the list', /already on the list/i.test(r.said), false);
      check('no page errors', page.__errors || [], []);
      await ctx.close();
    }

    /* ── 4. A press that lands ────────────────────────────────────────── */
    console.log('\nA press that lands is untouched');
    {
      const { page, ctx } = await open(browser, base, PLOTS());
      const r = await press(page, 'BNN', 'B99');
      check('nothing is said', r.said, '');
      check('the box is cleared', r.box, '');
      check('and the row went', r.writes >= 1, true);
      check('no page errors', page.__errors || [], []);
      await ctx.close();
    }
  } finally {
    await browser.close(); srv.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
