/* ════════════ CULLING MONITORING — ONE RULE, TWO PAGES ════════════
   A plot that went from Saringan Anak Bibit to the end of Transplanting in
   15 days or fewer earns an incentive, and the office set who gets it:

     - Rousell Wayne and Florence, RM 20 for EVERY such plot, whichever
       nursery it is in;
     - each nursery's Field Conductor, RM 50 for every such plot in THEIR
       OWN nursery — Lalu Aenal for BNN, Akbar for UNN 1, Azhar for UNN 2.

   WHERE IT LIVES. The office asked for it to be worked on Worker Activity →
   Culling Monitoring (nursery_ops_maintenance.html), the same place every
   other piece of field work is gone through and Checked — and for the money
   to be on the payroll and nowhere else:

     Worker Activity  which plots, how long, which days, who earns it, and
                      the Check that agrees it.
     Nursery Payroll  the RM, off the CHECKED plots only.

   So the timing is here, in one copy both pages read. The payroll's own copy
   of it was taken out the day this moved; two pages timing one run is how a
   plot is fast on one and slow on the other.

   Which plots are asked about is the LEDGER's answer: every plot with a
   `Transplanted` row dated in the month, the date read the way the
   Transplanting Report reads it. How long the plot took is PALMS's answer,
   and it is the Motion Study's own measure — the plot's cycle, from the
   first day of Saringan to the last day Transplanting was closed
   (MJMPalms.cyclesOf, diffDays, <= TARGET_DAYS).

   THE LATEST RUN. The run that counts is the newest one whose Saringan had
   started by the end of the month — so a month already paid does not change
   its answer when the plot starts its next intake. A split plot ("B2#A",
   "B2#B") is timed as one plot: its areas' latest runs, from the earliest
   Saringan to the last Transplanting.

   BY HAND. mjmnpayroll_cull_incentive_overrides, ONE record per plot per
   month: `add` counts the plot whatever PALMS says, `remove` leaves it out.

   CHECKED. nops_cull_incentive_checks, ONE record per plot per month, and it
   carries what the row READ when it was agreed — the dates and the days —
   so a PALMS correction made after the office signed does not move money it
   already agreed. Same rule as qtyFrozen on the maintenance rows: Checked
   stops a figure being a formula. Unchecking clears the tick and the plot
   goes back to the live answer.

   No -R plot, by PALMS's own MJMPalms.isReplantPlot. */
(function (global) {
  'use strict';

  const RULE = {
    everyPlot: [
      { name: 'Rousell Wayne', rm: 20 },
      { name: 'Florence',      rm: 20 }
    ],
    ownNursery: [
      { name: 'Lalu Aenal', nursery: 'BNN',  rm: 50 },
      { name: 'Akbar',      nursery: 'UNN1', rm: 50 },
      { name: 'Azhar',      nursery: 'UNN2', rm: 50 }
    ]
  };
  const NURSERIES = RULE.ownNursery.map(p => p.nursery);
  const P = () => global.MJMPalms || null;
  /* READ LIVE OFF PALMS, never captured. It used to be taken once at load
     — `(global.MJMPalms && …TARGET_DAYS) || 15` — which quietly made the
     load ORDER decide the answer: a page that read this file before PALMS
     timed every plot against a fallback 15 while the Motion Study beside it
     used whatever PALMS said. Now there is one number and no order to get
     wrong, and it follows the office changing it without being told. */
  const _target = () => {
    const t = global.MJMPalms && global.MJMPalms.TARGET_DAYS;
    return Number.isFinite(Number(t)) && Number(t) > 0 ? Number(t) : 15;
  };

  /* Letters and digits, uppercase — nurseryKey / plotKey, the house rule. */
  const key = s => String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, '');

  /* BNN / UNN1 / UNN2, or '' for a nursery this incentive does not pay. */
  function sectionOf(nursery) {
    const k = key(nursery);
    return NURSERIES.find(n => n === k) || '';
  }
  function sectionOfPlot(plot) {
    const p = P();
    return p && p.nurseryOfPlot ? sectionOf(p.nurseryOfPlot(plot)) : '';
  }

  /* WHEN a ledger row happened. SHARED RULE — _logDate() in
     operation/operation_reports.html and logDate() in the FC Portal
     transplantData.js. Change one, change the others. */
  function logDate(l) {
    if (l && l.transaction_date) return String(l.transaction_date).slice(0, 10);
    const m = l && l.remark ? String(l.remark).match(/(?:Cull)?Date:\s*(\d{4}-\d{2}-\d{2})/i) : null;
    if (m) return m[1];
    return l && l.created_at ? String(l.created_at).slice(0, 10) : '';
  }

  function isReplant(plot) {
    const p = P();
    if (p && p.isReplantPlot) return p.isReplantPlot(plot);
    return /-R\d*$/i.test(String(plot == null ? '' : plot).split('#')[0].trim());
  }

  /* Plain `Transplanted` only: the other two go into the Premium Care and
     Double Tone TRAYS, and a tray has no Saringan to Transplanting run. */
  function indexTransplanted(ledgerRows) {
    const tp = {};
    (ledgerRows || []).forEach(l => {
      if (l.transaction_type !== 'Transplanted') return;
      const pk = key(l.plot_name), d = logDate(l);
      if (pk && d) (tp[pk] || (tp[pk] = { plot: String(l.plot_name).trim(), dates: [] })).dates.push(d);
    });
    return tp;
  }

  /* A stage number, by NAME — the office keeps the stage list. */
  function actN(word, fallback) {
    const p = P();
    for (let n = 1; n <= 40; n++) {
      const a = p.actByN(n);
      if (a && key(a.name).indexOf(word) !== -1) return n;
    }
    return fallback;
  }

  /* The latest Saringan → Transplanting run of one plot, as at the month. */
  /* A RUN THAT ENDED LONG BEFORE THIS MONTH'S TRANSPLANT IS NOT ITS RUN.
     B6 was transplanted on 10 Dec 2026 and PALMS holds no Saringan for that
     round, so "the latest run whose Saringan began by the end of the month"
     reached back to August (06 Aug to 01 Sep) and timed December against
     it. The office: *"我叫你拿12月transplant的plot来做筛选 你怎么会筛选到
     transplanted end是9月"*. So a run whose Transplanting closed more than
     STALE_DAYS before the window opens belongs to an older transplant, and
     the plot reads 'stale' -- PALMS has no run for this one. */
  const STALE_DAYS = 30;
  function notBeforeOf(win) {
    const d = new Date(String(win.from) + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() - STALE_DAYS);
    return d.toISOString().slice(0, 10);
  }
  function runOf(palms, plot, monthEnd, notBefore) {
    const p = P();
    if (!palms || !p) return { state: 'unread' };
    const want = key(plot);
    const keys = Object.keys(palms).filter(k => key(p.plotOf(k)) === want);
    const lo = p.FIRST_ACT || 1, hi = actN('TRANSPLANT', 9);
    const runs = [];
    keys.forEach(k => {
      let latest = null;
      /* Rounds are cut in DATE order, never in the order the rows were
         keyed. cyclesOf orders by seq_no, so a Transplanting row keyed AFTER
         a Pengambilan had closed (added by hand on the plot panel, or synced
         late from a phone) fell into no round, and the plot read
         "Transplanting not closed in PALMS" with the close on screen (U6:
         Transplanting 12 to 13 Nov). Renumbered by date here; the log is
         not touched. */
      const byDate = (palms[k] || []).slice()
        .sort((a, b) => String(a.start).localeCompare(String(b.start)) || (a.no - b.no))
        .map((e, i) => Object.assign({}, e, { no: i }));
      p.cyclesOf(byDate).forEach(cy => {
        const starts = cy.entries.filter(e => e.actN === lo).map(e => e.start).sort();
        if (!starts.length || starts[0] > monthEnd) return;
        const ends = cy.entries.filter(e => e.actN === hi && e.end).map(e => e.end).sort();
        const run = { start: starts[0], end: ends.length ? ends[ends.length - 1] : null };
        if (!latest || run.start > latest.start) latest = run;
      });
      if (latest) runs.push(latest);
    });
    if (!runs.length) return { state: 'none' };
    const start = runs.map(r => r.start).sort()[0];
    if (runs.some(r => !r.end)) return { state: 'open', start };
    const end = runs.map(r => r.end).sort().pop();
    if (notBefore && end < notBefore) return { state: 'stale', lastStart: start, lastEnd: end };
    const days = p.diffDays(start, end);
    return { state: days <= _target() ? 'ok' : 'slow', start, end, days };
  }

  /* Every plot transplanted in the month, timed, with what was done to it by
     hand and whether it has been Checked.

       o.transplanted  indexTransplanted(...) — every month
       o.palms         MJMPalms logs by unit, or null when unread
       o.overrides     this month's by-hand records
       o.checks        this month's Checked records
       o.ym            'YYYY-MM'
       o.section       '' for every nursery, or BNN / UNN1 / UNN2

     Each row: plot, section, dates (ledger, this month), state, start, end,
     days, override, counts (it qualifies or was counted by hand), check (the
     record, when it carries a tick), and `paid` — counted AND checked. A
     checked row reads the dates and days it was agreed on. */
  /* WHICH DAYS ARE "THIS MONTH". The office: Culling Monitoring follows the
     same transplanted plots as the Transplanting sheet, so it asks the same
     window -- from the 26th of the month before to the 25th of this one,
     or whatever Work Maintenance -> Settings -> Transplanting Date says
     (nops_maint_config transplant_flow_from). SHARED RULE: tfParse and
     tfWindow in nursery_ops/plot_maintenance_script.js and in FC-Portal
     transplantData.js are the other copies; change one, change the others. */
  const FLOW_KEY = 'transplant_flow_from';
  const _fIso = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
  const _fDay = n => { n = Math.floor(Number(n)); return n >= 1 && n <= 31 ? n : null; };
  function flowParse(v) {
    let o = v;
    if (typeof v === 'string') { try { o = v ? JSON.parse(v) : null; } catch (_) { o = null; } }
    const out = { fromDay: 26, toDay: 25, months: {} };
    if (o && _fDay(o.fromDay)) out.fromDay = _fDay(o.fromDay);
    if (o && _fDay(o.toDay)) out.toDay = _fDay(o.toDay);
    if (o && o.months && typeof o.months === 'object') {
      Object.keys(o.months).forEach(m => {
        const w = o.months[m];
        if (/^\d{4}-\d{2}$/.test(m) && w && _fIso(w.from) && _fIso(w.to) && w.from <= w.to) out.months[m] = { from: w.from, to: w.to };
      });
    }
    return out;
  }
  const _fOn = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-'
    + String(Math.min(d, new Date(y, m, 0).getDate())).padStart(2, '0');
  function flowWindow(rule, ym) {
    rule = rule || flowParse(null);
    if (rule.months && rule.months[ym]) return rule.months[ym];
    const [y, m] = ym.split('-').map(Number);
    const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
    return { from: _fOn(py, pm, rule.fromDay), to: _fOn(y, m, rule.toDay) };
  }
  let _flowRule = flowParse(null);
  function setFlowRule(r) { _flowRule = flowParse(r); }
  /* A read that fails keeps the rule in hand (the 26th to the 25th). */
  async function loadFlowRule(supa) {
    if (!supa) return _flowRule;
    try {
      const res = await supa.from('nops_maint_config').select('key, txt_value').eq('key', FLOW_KEY);
      const row = res && !res.error && (res.data || [])[0];
      if (row) _flowRule = flowParse(row.txt_value);
    } catch (_) {}
    return _flowRule;
  }

  function plots(o) {
    const ym = o.ym, monthEnd = ym + '-31';
    const win = o.window || flowWindow(_flowRule, ym);
    const rows = Object.values(o.transplanted || {})
      .map(p => ({ plot: p.plot, dates: [...new Set(p.dates.filter(d => d >= win.from && d <= win.to))].sort(),
                   section: sectionOfPlot(p.plot) }))
      .filter(p => p.dates.length && !isReplant(p.plot))
      .map(p => Object.assign(p, runOf(o.palms, p.plot, monthEnd, notBeforeOf(win))));

    (o.overrides || []).filter(x => x.month === ym).forEach(x => {
      if (isReplant(x.plot)) return;       // a -R plot is never on it, by hand or not
      const k = key(x.plot);
      let r = rows.find(y => key(y.plot) === k);
      if (!r) {
        if (x.action !== 'add') return;    // nothing to take out
        const start = x.saringan_date || null, end = x.transplant_date || null;
        r = { plot: String(x.plot).trim(), dates: end ? [end] : [], manual: true,
              section: sectionOf(x.section) || sectionOfPlot(x.plot),
              state: 'manual', start, end,
              days: start && end && P() ? P().diffDays(start, end) : null };
        rows.push(r);
      }
      r.override = x;
      /* An ADD supplies the run, and the run is still held to the target —
         the office: "也要可以add 但是会在底下not eligible部分". So a plot added
         by hand over the target is ON the list, under NOT earning it, saying
         why. Its own two days are the run it is timed on. */
      if (x.action === 'add' && x.saringan_date && x.transplant_date && P()) {
        r.start = x.saringan_date; r.end = x.transplant_date;
        r.days = P().diffDays(r.start, r.end);
        r.state = r.days > _target() ? 'slow' : 'manual';
      }
    });

    rows.forEach(r => {
      r.counts = r.override ? (r.override.action === 'add' && r.state !== 'slow') : r.state === 'ok';
      const c = (o.checks || []).find(x => x.month === ym && key(x.plot) === key(r.plot) && x.checked_at);
      r.check = c || null;
      if (c) {
        // What was agreed is what is paid — see CHECKED above.
        r.live = { start: r.start, end: r.end, days: r.days };
        r.start = c.saringan_date || r.start;
        r.end = c.transplant_date || r.end;
        r.days = c.days != null ? Number(c.days) : r.days;
        if (c.section) r.section = sectionOf(c.section) || r.section;
      }
      r.paid = !!(r.counts && r.check);
    });

    return rows
      .filter(r => !o.section || r.section === o.section)
      .sort((a, b) => String(a.plot).localeCompare(String(b.plot),
                        undefined, { numeric: true, sensitivity: 'base' }));
  }

  /* Who earns a plot: the two who earn every plot, and the Field Conductor
     of the plot's own nursery. Names only — the money is the payroll's. */
  function whoEarns(section) {
    return RULE.everyPlot.map(p => p.name)
      .concat(RULE.ownNursery.filter(p => p.nursery === section).map(p => p.name));
  }

  async function loadOverrides(supa, ym) {
    const res = await supa.from('mjmnpayroll_cull_incentive_overrides')
      .select('id, month, plot, action, section, saringan_date, transplant_date, remark, created_by, created_at')
      .eq('month', ym).then(r => r, e => ({ error: e }));
    if (res && res.error) return { ready: false, rows: [], error: res.error };
    return { ready: true, rows: (res && res.data) || [] };
  }

  async function loadChecks(supa, ym) {
    const res = await supa.from('nops_cull_incentive_checks')
      .select('id, month, plot, section, saringan_date, transplant_date, days, checked_at, checked_by')
      .eq('month', ym).then(r => r, e => ({ error: e }));
    if (res && res.error) return { ready: false, rows: [], error: res.error };
    return { ready: true, rows: (res && res.data) || [] };
  }

  /* ── WHO IS PAID, AND HOW MUCH, IS THE OFFICE'S NOW ──────────────────
     The rule above is the one that was fixed in this file, and it stays as
     the FALLBACK. The live one is two tables the office keys on Settings
     (shared/RUN_ME_cull_monitoring_rule.sql), and `loadRule` brings it in.

     IT FAILS OPEN, and that is the whole shape of it. A database that has
     not had the file run, an RLS refusal, a dropped connection — any of
     them leaves the built-in rule in place and every plot pays exactly what
     it paid before. A claim that went to NOUGHT because a read failed would
     be the worst possible way for this to break, and it is the one the
     plain `|| []` would have given.

     SO EVERY READER HAS TO SAY WHICH RULE IT IS ON. `ruleSource()` answers
     `office` or `built-in`, and a screen pricing work off the built-in list
     while the office believes it has set the rates is the "a gate that is
     missing is said LOUDER" rule, one table along.

     THE ARRAYS ARE FILLED IN PLACE, never reassigned. `NURSERIES` is
     derived from `RULE.ownNursery` and both are exported by reference, so a
     caller that took a reference before the load — which is every caller,
     the module being read at the top of the page — would go on holding the
     built-in list for ever. */
  /* ONE NAME, ONE REGISTER ROW — and this is the ONLY copy of that rule.
     The names on this rule are short ("Florence", "Akbar") and the register
     spells them out ("Florence Anak Jugah", "Akbar Cahaya"), so an exact
     match alone marks five people as strangers to a register that can place
     every one of them. Exact first, then every word of the rule name
     appearing in the register name, and a name claimed by TWO rows resolves
     to NEITHER — picking one moves somebody money that is not theirs.

     The payroll claim's `cullWorker` is what used to carry this and now
     calls it, so the dropdown on Settings offers the row the claim will
     actually pay. Two copies would be a name the office picked and a name
     the claim could not find. */
  const _words = s => String(s == null ? '' : s).toUpperCase()
    .split(/[^A-Z0-9]+/).filter(Boolean);
  function resolveName(name, list, nameOf) {
    const of = nameOf || (x => (x && x.full_name) || x);
    const rows = (list || []).filter(Boolean);
    const exact = rows.filter(w => key(of(w)) === key(name));
    if (exact.length === 1) return { row: exact[0], clash: [] };
    const want = _words(name);
    if (!want.length) return { row: null, clash: [] };
    const hits = rows.filter(w => { const t = _words(of(w)); return want.every(x => t.includes(x)); });
    if (hits.length === 1) return { row: hits[0], clash: [] };
    return { row: null, clash: hits.map(of) };
  }

  /* WHICH REGISTER ROW A PERSON ON THE RULE IS. The office: *"直接跟着我
     setting里面assign的啊 ... 我setting里面assign的是FC FC是哪一个akbar就是
     哪一个"*. So a name alone is never the whole answer:
       1. the register row the rule SAVED (worker_id), where it has one;
       2. the name, through resolveName;
       3. a name two rows both answer to, on the Field Conductor list, is the
          one who IS the Field Conductor of that nursery on the register --
          the person standing in the group the office dragged. Still two
          after that is still nobody: picking one moves somebody money. */
  function resolvePerson(p, list) {
    const rows = (list || []).filter(Boolean);
    if (p && p.workerId != null) {
      const byId = rows.find(w => String(w.id) === String(p.workerId));
      if (byId) return { row: byId, clash: [] };
    }
    const m = resolveName(p && p.name, rows);
    if (m.row || !(m.clash || []).length || !(p && p.nursery)) return m;
    const nk = key(p.nursery);
    const fc = rows.filter(w => m.clash.includes(w.full_name)
      && ['FIELDCONDUCTOR', 'FC'].includes(key(w.role || w.job_title))
      && key(sectionOf(w.section) || w.section) === nk);
    return fc.length === 1 ? { row: fc[0], clash: [] } : m;
  }

  let _ruleSource = 'built-in';
  let _ruleError = null;
  /* What the last load was ABOUT, and every row it saw — the Settings
     card edits history and needs the rows it is editing, not only the
     ones in force. */
  let _ruleMonth = null, _ruleRows = [], _ruleRates = [];
  const ruleSource = () => _ruleSource;
  const ruleError = () => _ruleError;

  function _fillInPlace(arr, rows) { arr.length = 0; rows.forEach(r => arr.push(r)); }

  /* THE RULE IS ASKED FOR A MONTH, because a price changed today must not
     move what last month came to. The office: *"我什么时候改的价钱 是不会
     影响以前的月份的 例如我10月改RM50变40 9月份的还是RM50"*.

       the price   the NEWEST rate row for that kind whose from_month is not
                   after the month being asked about.
       the people  every row whose from_month is not after the month and
                   whose until_month is empty or AFTER it.

     Months are YYYY-MM, which is what both screens already use and what
     lets a plain text comparison answer which came first. */
  function _rateFor(rows, kind, ym) {
    let best = null;
    (rows || []).forEach(r => {
      if (r.kind !== kind || String(r.from_month || '') > ym) return;
      if (!best || String(r.from_month || '') > String(best.from_month || '')) best = r;
    });
    return best ? Number(best.rm) : null;
  }
  function _inMonth(r, ym) {
    return String(r.from_month || '') <= ym
        && (!r.until_month || String(r.until_month) > ym);
  }

  async function loadRule(supa, ym) {
    if (!supa) return { ready: false, source: _ruleSource };
    /* No month is TODAY's, which is what the Settings card is editing and
       what a caller with nothing in particular in mind means. */
    const month = ym || (() => { const d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); })();
    const ask = (t, cols) => supa.from(t).select(cols).then(r => r, e => ({ error: e }));
    const [rate, people] = await Promise.all([
      ask('nops_cull_monitoring_rate', 'id, kind, from_month, rm'),
      ask('nops_cull_monitoring_people',
          'id, kind, nursery, worker_id, worker_name, from_month, until_month')
    ]);
    const bad = (rate && rate.error) || (people && people.error);
    if (bad) {
      _ruleSource = 'built-in'; _ruleError = bad;
      return { ready: false, source: _ruleSource, error: bad };
    }
    const rateRows = (rate && rate.data) || [];
    const allPeople = (people && people.data) || [];
    /* The prices are read whether or not anybody is on the rule this month:
       Piece Rate shows and edits them, so a rule with nobody on it must not
       leave that screen reading yesterday's figure. */
    _ruleRates = rateRows;
    const live = allPeople.filter(r => r && _inMonth(r, month));

    /* A rule with NOBODY on it for this month is not a rule somebody keyed,
       it is a table that has not been filled in — and reading it as "pay
       nobody" is the nought this whole function exists to avoid. */
    if (!live.length) {
      _ruleSource = 'built-in'; _ruleError = null;
      return { ready: true, source: _ruleSource, empty: true, month };
    }
    const admRm = _rateFor(rateRows, 'admin', month);
    const fcRm  = _rateFor(rateRows, 'fc', month);
    /* The target rides in the same table and is handed straight to PALMS,
       which owns it — so the Motion Study and this are one number and
       cannot disagree. */
    const tgt = _rateFor(rateRows, 'target', month);
    if (tgt != null && global.MJMPalms && global.MJMPalms.setTargetDays) {
      global.MJMPalms.setTargetDays(tgt);
    }
    const mk = (r, rm, nursery) => ({ id: r.id, name: r.worker_name, workerId: r.worker_id,
      from: r.from_month, until: r.until_month || null, rm,
      ...(nursery === undefined ? {} : { nursery }) });
    _fillInPlace(RULE.everyPlot, live.filter(r => r.kind === 'admin')
      .map(r => mk(r, admRm == null ? 20 : admRm)));
    _fillInPlace(RULE.ownNursery, live.filter(r => r.kind === 'fc')
      .map(r => mk(r, fcRm == null ? 50 : fcRm, sectionOf(r.nursery) || key(r.nursery))));
    /* Rebuilt because a nursery is only on this list while somebody is paid
       on it, and the office can take the last Field Conductor off one. */
    _fillInPlace(NURSERIES, [...new Set(RULE.ownNursery.map(p => p.nursery))]);
    _ruleSource = 'office'; _ruleError = null;
    _ruleMonth = month; _ruleRows = allPeople; _ruleRates = rateRows;
    return { ready: true, source: _ruleSource, month, rate: { admin: admRm, fc: fcRm } };
  }


  global.MJMCullIncentive = {
    RULE, NURSERIES, key, sectionOf, sectionOfPlot, logDate, isReplant,
    /* PALMS owns it; this is the same number, not a second one. */
    get TARGET_DAYS() { return _target(); },
    indexTransplanted, runOf, notBeforeOf, STALE_DAYS, plots, whoEarns, loadOverrides, loadChecks,
    loadRule, ruleSource, ruleError, resolveName, resolvePerson,
    flowParse, flowWindow, setFlowRule, loadFlowRule, flowRule: () => _flowRule,
    ruleMonth: () => _ruleMonth, ruleRows: () => _ruleRows, ruleRates: () => _ruleRates,
    /* The rate in force for a month, read from the last loadRule. Used by the
       Piece Rate list so it shows the figure the claim prices with. */
    rateOn: (kind, ym) => _rateFor(_ruleRates, kind, ym)
  };
})(typeof window !== 'undefined' ? window : globalThis);
