/* Seeds Control: the rules behind Seed Order Planning and the Seed Delivery
   Schedule. Pure: rows in, rows out. No database and no screen, so the test
   drives this file and not a copy of it.

   THREE THINGS ARE KEYED BY THE OFFICE and everything else is read:
     - an ORDER (PO no, supplier, breed, order day) and its DELIVERIES (due day
       and quantity each) -- nops_seed_orders / nops_seed_deliveries;
     - a PLANNED figure for a month, where the suggestion is not the answer --
       nops_seed_plan_months;
     - a HAND LINK of a received batch to a delivery, where the automatic match
       is wrong -- nops_seed_delivery_links.
   What ARRIVED is the batch report Tab 1 (Seeds_Received). It is never keyed
   here a second time.

   Quantities are SEEDS PAID FOR (the DO quantity, FOC not counted), because an
   order is placed in those. A reception with no DO_Qty in its remark counts
   its whole quantity. */
(function (global) {
  'use strict';

  const key = s => String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const pad = n => String(n).padStart(2, '0');
  const ymOf = d => String(d || '').slice(0, 7);
  const shiftYM = (ym, by) => {
    const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + by;
    const d = new Date(Date.UTC(y, m, 1));
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1);
  };
  const dayNo = d => Math.round(Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') / 86400000);

  /* The supplier as Tab 1 writes it into the remark: "Supplier: X. MPOB: ...".
     A supplier name ends in "Bhd." so the remark reads "Bhd.. MPOB" -- the cut
     is at the next labelled field, never at the first full stop. */
  function supplierOf(remark) {
    const r = String(remark || ''), i = r.indexOf('Supplier: ');
    if (i < 0) return '';
    const rest = r.slice(i + 10);
    let end = rest.length;
    ['. MPOB:', '. D/O:', '. DO_Qty:', '. Incl.', '. Brought'].forEach(t => { const j = rest.indexOf(t); if (j >= 0 && j < end) end = j; });
    return rest.slice(0, end).trim();
  }
  function numAfter(remark, label) {
    const r = String(remark || ''), i = r.indexOf(label);
    if (i < 0) return null;
    const s = r.slice(i + label.length).trim();
    let n = '';
    for (const c of s) { if ((c >= '0' && c <= '9') || c === ',') n += c; else break; }
    const v = Number(n.split(',').join(''));
    return n && isFinite(v) ? v : null;
  }
  function textAfter(remark, label) {
    const r = String(remark || ''), i = r.indexOf(label);
    if (i < 0) return '';
    const s = r.slice(i + label.length).trim();
    const j = s.indexOf('. ');
    return (j >= 0 ? s.slice(0, j) : s).replace(/\.$/, '').trim();
  }

  /* One reception per batch: the NEWEST Seeds_Received row, the rule the Seeds
     In form, the batch list and Life of Seedlings all follow. */
  function receptions(rows) {
    const by = {};
    (rows || []).forEach(r => {
      if (r.transaction_type && r.transaction_type !== 'Seeds_Received') return;
      const b = String(r.batch_name || '').trim();
      if (!b) return;
      if (!by[b] || (Number(r.id) || 0) > (Number(by[b].id) || 0)) by[b] = r;
    });
    return Object.keys(by).map(b => {
      const r = by[b];
      const got = Math.abs(Number(r.quantity_change) || 0);
      const doQty = numAfter(r.remark, 'DO_Qty:');
      return {
        batch: b, id: r.id,
        date: String(r.transaction_date || r.created_at || '').slice(0, 10),
        received: got, qty: doQty != null && doQty > 0 ? doQty : got,
        supplier: supplierOf(r.remark), breed: String(r.breed_name || '').trim(),
        doNo: textAfter(r.remark, 'D/O:'),
      };
    }).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (Number(a.batch) || 0) - (Number(b.batch) || 0));
  }

  /* Two supplier spellings are one supplier when one holds the other on letters
     and digits: "AAR" is not "Applied Agricultural Resources" and is not
     matched, but "Applied Agricultural Resources Sdn Bhd" and the remark own
     "Applied Agricultural Resources Sdn. Bhd." are. */
  function sameSupplier(a, b) {
    const x = key(a), y = key(b);
    if (!x || !y) return false;
    return x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0;
  }
  /* The three seed families the planning sheet counts by: AAR, IOI and UP.
     Read off the breed first and the supplier where the breed says nothing. */
  const BREEDS = ['AAR', 'IOI', 'UP'];
  function breedGroup(breed, supplier) {
    const one = s => {
      const k = key(s);
      if (!k) return '';
      if (k.indexOf('IOI') >= 0) return 'IOI';
      if (k.indexOf('UPB') >= 0 || k.indexOf('UNITEDPLANT') >= 0 || k === 'UP' || k.indexOf('UPPREMIER') >= 0 || k.indexOf('UPHYBRID') >= 0) return 'UP';
      if (k.indexOf('AAR') >= 0 || k.indexOf('AAHYBRID') >= 0 || k.indexOf('APPLIEDAGRI') >= 0 || k.indexOf('KIMIAUTAMA') >= 0 || k === 'AA') return 'AAR';
      return '';
    };
    return one(breed) || one(supplier) || 'OTHER';
  }
  function breedFits(order, rec) {
    const x = key(order.breed), y = key(rec.breed);
    if (!x || !y || x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0) return true;
    const a = breedGroup(order.breed), b = breedGroup(rec.breed, rec.supplier);
    return a !== 'OTHER' && a === b;
  }

  /* How far a reception may land from its delivery date and still be that
     delivery. Suppliers run late by weeks, so a month and a half each way. */
  const MATCH_DAYS = 45;
  /* The link starts in 2026: a Seeds In batch before LINK_FROM is history
     and is never matched, linked or listed. A 2026 order delivered in the
     last days of 2025 (Pamol, due 29 Dec 2025) still takes its batch, so the
     start is the earlier of LINK_FROM and the first delivery due on a live
     order from LINK_FROM_ORDERS on. */
  const LINK_FROM = '2026-01-01';
  function linkFrom(orders, deliveries) {
    const ord = {};
    (orders || []).forEach(o => { ord[o.id] = o; });
    let from = LINK_FROM;
    (deliveries || []).forEach(d => {
      const o = ord[d.order_id], due = String(d.due_date || '').slice(0, 10);
      if (o && !o.cancelled_at && due && due < from && due.slice(0, 4) >= String(+LINK_FROM.slice(0, 4) - 1) && due.slice(5, 7) === '12') from = due;
    });
    return from;
  }

  /* Which batch arrived against which delivery.
     A HAND LINK decides first: a batch linked to a delivery is that delivery,
     and a batch linked to NOTHING (delivery_id null) is on no order at all.
     Every other batch is matched by the rule: same supplier, the breed where
     both name one, within MATCH_DAYS of the due day, onto a delivery still
     short, the nearest due day winning. A cancelled order takes nothing.
     A batch received before the first order anybody keyed is not asked: it is
     history from before this page, and would otherwise fill the first order. */
  function match(orders, deliveries, recs, links) {
    const ord = {};
    (orders || []).forEach(o => { ord[o.id] = o; });
    const live = (deliveries || []).filter(d => ord[d.order_id] && !ord[d.order_id].cancelled_at);
    const got = {};      // delivery id -> [rec]
    const of = {};       // batch -> delivery id (or null)
    live.forEach(d => { got[d.id] = []; });
    const L = {};
    (links || []).forEach(l => { L[String(l.batch_name)] = l.delivery_id == null ? null : l.delivery_id; });
    const fill = id => (got[id] || []).reduce((a, r) => a + r.qty, 0);
    const from = linkFrom(orders, deliveries);
    /* A HAND LINK to a delivery counts whatever the date: somebody decided it
       (Pamol 251 arrived 29 Dec 2025 against the January 2026 PO line). The
       rule and a link to nothing only ever look at batches from the start. */
    const all = recs || [];
    recs = all.filter(r => String(r.date || '') >= from);
    all.forEach(r => {
      if (String(r.date || '') < from && L[r.batch] != null && got[L[r.batch]]) { got[L[r.batch]].push(Object.assign({ byHand: true }, r)); of[r.batch] = L[r.batch]; }
    });
    (recs || []).forEach(r => {
      if (Object.prototype.hasOwnProperty.call(L, r.batch)) {
        const id = L[r.batch];
        if (id != null && got[id]) { got[id].push(Object.assign({ byHand: true }, r)); of[r.batch] = id; }
        else of[r.batch] = null;
      }
    });
    (recs || []).forEach(r => {
      if (Object.prototype.hasOwnProperty.call(of, r.batch)) return;
      let best = null, bestGap = Infinity;
      live.forEach(d => {
        const o = ord[d.order_id];
        /* The delivery sheet names an AGENT (Kimia Utama for AAR seeds) where
           Tab 1 names the grower, so a breed both sides name the same is
           enough on its own. */
        const sup = sameSupplier(o.supplier, r.supplier) || (breedGroup(o.breed) !== 'OTHER' && breedGroup(o.breed) === breedGroup(r.breed, r.supplier));
        if (!sup || !breedFits(o, r)) return;
        if (fill(d.id) >= (Number(d.qty) || 0)) return;
        /* A line the supplier said it will NOT send (remark "Not supplied ...")
           waits for nothing, so a later batch is not pulled onto it. A hand
           link can still put one there. */
        if (/^\s*not supplied/i.test(String(d.remark || ''))) return;
        const gap = Math.abs(dayNo(r.date) - dayNo(d.due_date));
        if (gap > MATCH_DAYS) return;
        if (gap < bestGap || (gap === bestGap && String(d.due_date) < String(best.due_date))) { best = d; bestGap = gap; }
      });
      if (best) { got[best.id].push(Object.assign({ byHand: false }, r)); of[r.batch] = best.id; }
    });
    return { byDelivery: got, ofBatch: of };
  }

  /* A delivery state: Received once what arrived covers it, Partial while some
     has, Late once its day has gone with nothing, else Scheduled. */
  function deliveryState(d, recs, today) {
    const qty = Number(d.qty) || 0, have = (recs || []).reduce((a, r) => a + r.qty, 0);
    if (qty > 0 && have >= qty) return 'received';
    if (have > 0) return 'partial';
    if (String(d.due_date) < String(today)) return 'late';
    return 'scheduled';
  }
  function orderState(o, ds, M, today) {
    if (o.cancelled_at) return 'cancelled';
    const st = ds.map(d => deliveryState(d, M.byDelivery[d.id], today));
    if (!st.length) return 'scheduled';
    if (st.every(s => s === 'received')) return 'received';
    if (st.some(s => s === 'late')) return 'late';
    if (st.some(s => s === 'received' || s === 'partial')) return 'partial';
    return 'scheduled';
  }

  /* The planning settings, and what one seedling to transplant costs in seeds.
     pnMonths: how long a batch stands in the Pre Nursery, so seeds go in that
     many months BEFORE the transplant they are for. damagePct is Seed Damage on
     Tab 2, cullPct the 1st culling, bufferPct what the office adds on top. */
  const DEFAULTS = { pnMonths: 3, damagePct: 3, cullPct: 10, bufferPct: 5, roundTo: 100, matureMonths: 9, mnCullPct: 10, ipMonths: 3 };
  function settingsOf(v) {
    const s = Object.assign({}, DEFAULTS);
    Object.keys(DEFAULTS).forEach(k => { const n = Number(v && v[k]); if (v && v[k] !== '' && v[k] != null && isFinite(n) && n >= 0) s[k] = n; });
    s.pnMonths = Math.round(s.pnMonths); s.matureMonths = Math.round(s.matureMonths); s.ipMonths = Math.round(s.ipMonths) || 3;
    return s;
  }
  function seedsFor(seedlings, S) {
    const s = settingsOf(S), keep = (1 - s.damagePct / 100) * (1 - s.cullPct / 100);
    if (!(seedlings > 0) || !(keep > 0)) return 0;
    const raw = seedlings / keep * (1 + s.bufferPct / 100);
    const r = s.roundTo > 0 ? s.roundTo : 1;
    return Math.ceil(raw / r) * r;
  }

  /* The month table, one row per SEED-IN month of the year.
     target: { 'YYYY-MM' (transplant month) -> { qty, plots:[{nursery, plot, qty}] } }
     plan:   nops_seed_plan_months rows ({ ym, qty })
     The suggestion for seed-in month M is the transplant target of month
     M + pnMonths turned into seeds. A planned figure keyed for M wins over it. */
  function monthRows(year, target, plan, orders, deliveries, recs, S) {
    const s = settingsOf(S);
    const ord = {};
    (orders || []).forEach(o => { ord[o.id] = o; });
    const P = {};
    (plan || []).forEach(p => { if (p && p.ym) P[p.ym] = p; });
    return Array.from({ length: 12 }, (_, i) => {
      const ym = year + '-' + pad(i + 1), tym = shiftYM(ym, s.pnMonths);
      const t = (target || {})[tym] || { qty: 0, plots: [] };
      const suggested = seedsFor(t.qty, s);
      const keyed = P[ym] && P[ym].qty != null && P[ym].qty !== '' ? Number(P[ym].qty) : null;
      const planned = keyed != null ? keyed : suggested;
      const dl = (deliveries || []).filter(d => ord[d.order_id] && !ord[d.order_id].cancelled_at && ymOf(d.due_date) === ym);
      const ordered = dl.reduce((a, d) => a + (Number(d.qty) || 0), 0);
      const rc = (recs || []).filter(r => ymOf(r.date) === ym);
      const received = rc.reduce((a, r) => a + r.qty, 0);
      return { ym, transplantYM: tym, seedlings: t.qty, plots: t.plots || [], suggested, keyed, planned,
        plannedBy: P[ym] ? P[ym].updated_by || '' : '', ordered, received,
        toOrder: Math.max(0, planned - ordered), deliveries: dl, recs: rc };
    });
  }

  /* ── The IMPORT PERMIT ───────────────────────────────────────────────
     A delivery cannot leave the supplier without an IP, and an IP is good for
     ipMonths (3) from the day it was applied. The month is added by the
     calendar and a day the next month has not got is its last day, so
     30 Nov + 3 is 28 Feb and never 2 March. */
  function addMonths(day, n) {
    const d = String(day || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '';
    const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1 + n, dd = +d.slice(8, 10);
    const first = new Date(Date.UTC(y, m, 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return first.getUTCFullYear() + '-' + pad(first.getUTCMonth() + 1) + '-' + pad(Math.min(dd, last));
  }
  /* none: not applied. valid: applied and good past the due day.
     short: applied but it runs out BEFORE the delivery is due.
     expired: run out and the delivery has not all arrived.
     done: the delivery arrived, so the permit has done its job. */
  function ipState(d, recs, today, ipMonths) {
    const months = ipMonths > 0 ? ipMonths : 3;
    const applied = d && d.ip_applied_on ? String(d.ip_applied_on).slice(0, 10) : '';
    const have = (recs || []).reduce((a, r) => a + r.qty, 0), qty = Number(d && d.qty) || 0;
    if (!applied) return { state: qty > 0 && have >= qty ? 'done' : 'none', applied: '', expires: '' };
    const expires = addMonths(applied, months);
    if (qty > 0 && have >= qty) return { state: 'done', applied, expires };
    if (expires < String(today)) return { state: 'expired', applied, expires };
    if (d.due_date && expires < String(d.due_date).slice(0, 10)) return { state: 'short', applied, expires };
    return { state: 'valid', applied, expires };
  }

  /* ── The DELIVERY SCHEDULE, as the office sheet lays it out ─────────
     One block per order of the year: a cell per month for what is ORDERED
     (deliveries due that month) and what was RECEIVED (the batches matched to
     it, in the month they arrived). The foot is the monthly totals, and
     allSeedsIn is every Seeds In of the month whether on an order or not. */
  function scheduleYear(year, orders, deliveries, M, recs) {
    const Y = String(year), months = Array.from({ length: 12 }, (_, i) => Y + '-' + pad(i + 1));
    const blank = () => Object.fromEntries(months.map(m => [m, 0]));
    const out = [], ordered = blank(), received = blank(), allIn = blank();
    (orders || []).forEach(o => {
      if (o.cancelled_at) return;
      const ds = (deliveries || []).filter(d => d.order_id === o.id).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)));
      const ord = blank(), got = blank(), dl = {}, rc = {};
      let any = false, total = 0, have = 0;
      ds.forEach(d => {
        const q = Number(d.qty) || 0, r = (M && M.byDelivery && M.byDelivery[d.id]) || [];
        total += q; have += r.reduce((a, x) => a + x.qty, 0);
        const ym = ymOf(d.due_date);
        if (ord[ym] == null) return;
        ord[ym] += q; (dl[ym] = dl[ym] || []).push(d); any = true;
        /* What arrived belongs to the YEAR of its delivery: in the month it
           arrived, or, where that month is in another year (Pamol Jan 2026,
           batch 251 arrived 29 Dec 2025), in the month the delivery was due.
           Otherwise it is on no year's sheet and the cell reads empty. */
        r.forEach(x => {
          const at = ymOf(x.date), m = got[at] != null ? at : ym;
          got[m] += x.qty; (rc[m] = rc[m] || []).push(m === at ? x : Object.assign({}, x, { otherYear: true }));
        });
      });
      if (!any) return;
      months.forEach(m => { ordered[m] += ord[m]; received[m] += got[m]; });
      out.push({ o, ds, ordered: ord, received: got, dels: dl, recs: rc, total, have,
        pct: total > 0 ? Math.round(have / total * 1000) / 10 : 0, outstanding: Math.max(0, total - have) });
    });
    (recs || []).forEach(r => { const m = ymOf(r.date); if (allIn[m] != null) allIn[m] += r.qty; });
    out.sort((a, b) => String((a.ds[0] || {}).due_date || a.o.order_date || '').localeCompare(String((b.ds[0] || {}).due_date || b.o.order_date || '')));
    const sum = o => months.reduce((a, m) => a + o[m], 0);
    return { months, orders: out, ordered, received, allSeedsIn: allIn,
      totalOrdered: sum(ordered), totalReceived: sum(received), totalSeedsIn: sum(allIn) };
  }

  /* Orders of ONE supplier and ONE breed are one group on the schedule:
     No, Supplier, Breed, Total and % delivered are written once for the
     group, and each PO keeps its own rows after that. The breed is matched
     on its FAMILY (breedGroup), so AA Hybrida 1S and AAR HYBRIDA 1S on two
     Kimia POs are one group, and every spelling used is listed. A breed of
     no known family is matched on its letters and digits. The groups
     keep the order the first of each came in (earliest delivery first). */
  function scheduleGroups(rows) {
    const k = v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const by = new Map(), out = [];
    (rows || []).forEach(x => {
      const fam = breedGroup(x.o.breed, '');
      const key = k(x.o.supplier) + '|' + (fam !== 'OTHER' ? fam : k(x.o.breed));
      let g = by.get(key);
      if (!g) { g = { key, supplier: x.o.supplier, breed: x.o.breed, breeds: [], rows: [], total: 0, have: 0, ordered: 0, received: 0 }; by.set(key, g); out.push(g); }
      if (x.o.breed && !g.breeds.some(b => k(b) === k(x.o.breed))) g.breeds.push(x.o.breed);
      g.rows.push(x); g.total += x.total; g.have += x.have;
      g.ordered += Object.values(x.ordered).reduce((a, n) => a + n, 0);
      g.received += Object.values(x.received).reduce((a, n) => a + n, 0);
    });
    out.forEach(g => { g.pct = g.total > 0 ? Math.round(g.have / g.total * 1000) / 10 : 0; });
    return out;
  }
  // Breed first: the supplier groups gathered under their breed family, so one
  // breed bought from two suppliers is one block. Blocks keep the order of
  // their earliest group, suppliers inside keep theirs.
  function scheduleBreeds(rows) {
    const k = v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const by = new Map(), out = [];
    scheduleGroups(rows).forEach(g => {
      const fam = breedGroup(g.breed, '');
      const key = fam !== 'OTHER' ? fam : k(g.breed);
      let b = by.get(key);
      if (!b) { b = { key, fam, breeds: [], groups: [], rows: 0 }; by.set(key, b); out.push(b); }
      g.breeds.forEach(x => { if (!b.breeds.some(y => k(y) === k(x))) b.breeds.push(x); });
      b.groups.push(g); b.rows += g.rows.length;
    });
    return out;
  }

  /* ── The PLANNING GRID, as the office Seeds Order Planning sheet ────
     Columns are months. Everything the system already knows is worked out;
     what only the office knows is KEYED (manual: { rowKey: { ym: n } }) and a
     keyed cell always wins over the figure worked out under it.

     in = {
       year, thisYM, settings,
       transplanted: { ym: seedlings }   actual, off the batch report (Tab 3)
       target:       { ym: seedlings }   Life of Plot transplant target
       salesPlan:    { ym: seedlings }   Life of Plot sales target
       sold:         { ym: seedlings }   delivery orders, actual
       orders, deliveries, recs, planRows, manual }

     Main nursery: a seedling is MATURED matureMonths (9) after it was
     transplanted, so the matured row reads the transplant of 9 months before:
     the actual where that month has gone, the target where it has not.

     Pre nursery: seeds count by age. 1 month is what went in this month,
     2 months what went in last month, 3 months and over what went in before
     that and is still standing. What went in is the ACTUAL Seeds In for a
     month that has come, else what is scheduled on an order, else the planned
     (proposed) figure. A seed becomes a seedling at (1 - damage)(1 - cull),
     the same rate the proposal is worked out with, so the two round trip.
     Remaining = matured seedlings less what is transplanted, carried on. */
  const GRID_ROWS = ['alloc', 'sales', 'trans', 'vacant'];
  function planGrid(I) {
    const s = settingsOf(I.settings);
    const Y = String(I.year), now = I.thisYM || '';
    const months = Array.from({ length: 12 }, (_, i) => Y + '-' + pad(i + 1));
    const man = I.manual || {};
    const keyedOf = (row, ym) => { const v = man[row] && man[row][ym]; return v === '' || v == null || !isFinite(Number(v)) ? null : Number(v); };
    const live = {}; (I.orders || []).forEach(o => { if (!o.cancelled_at) live[o.id] = o; });
    const sched = {};
    (I.deliveries || []).forEach(d => {
      const o = live[d.order_id]; if (!o) return;
      const ym = ymOf(d.due_date), g = breedGroup(o.breed, o.supplier);
      const e = (sched[ym] = sched[ym] || { AAR: 0, IOI: 0, UP: 0, OTHER: 0, total: 0 });
      e[g] += Number(d.qty) || 0; e.total += Number(d.qty) || 0;
    });
    const actualIn = {};
    (I.recs || []).forEach(r => { const m = ymOf(r.date); actualIn[m] = (actualIn[m] || 0) + r.qty; });
    const P = {}; (I.planRows || []).forEach(p => { if (p && p.ym) P[p.ym] = p; });
    const proposeOf = ym => {
      const t = Number((I.target || {})[shiftYM(ym, s.pnMonths)]) || 0;
      const sug = seedsFor(t, s), k = P[ym] && P[ym].qty != null && P[ym].qty !== '' ? Number(P[ym].qty) : null;
      return { suggested: sug, keyed: k, value: k != null ? k : sug, by: P[ym] ? P[ym].updated_by || '' : '' };
    };
    const seedIn = ym => {
      if (ym <= now) return { qty: actualIn[ym] || 0, from: 'actual' };
      const sc = (sched[ym] || {}).total || 0;
      if (sc > 0) return { qty: sc, from: 'scheduled' };
      return { qty: proposeOf(ym).value, from: 'planned' };
    };
    const live1 = (1 - s.damagePct / 100) * (1 - s.cullPct / 100);
    const transOf = ym => {
      const k = keyedOf('trans', ym);
      if (k != null) return { value: k, keyed: true };
      const v = ym <= now ? Number((I.transplanted || {})[ym]) || 0 : Number((I.target || {})[ym]) || 0;
      return { value: v, keyed: false, from: ym <= now ? 'actual' : 'target' };
    };
    // The carry of seedlings over 3 months old starts well before the year,
    // so January already holds what was left from the year before.
    let carry = 0;
    const start = shiftYM(months[0], -12);
    for (let m = start; m < months[0]; m = shiftYM(m, 1)) {
      const mat = Math.round(seedIn(shiftYM(m, -2)).qty * live1) + carry;
      carry = Math.max(0, mat - transOf(m).value);
    }
    const cols = months.map(ym => {
      const tym = shiftYM(ym, -s.matureMonths);
      const full = tym <= now ? Number((I.transplanted || {})[tym]) || 0 : Number((I.target || {})[tym]) || 0;
      const avail = Math.round(full * (1 - s.mnCullPct / 100));
      const sc = sched[ym] || { AAR: 0, IOI: 0, UP: 0, OTHER: 0, total: 0 };
      const m1 = seedIn(ym), m2 = seedIn(shiftYM(ym, -1)), m3 = seedIn(shiftYM(ym, -2));
      const carried = carry;
      const matured = Math.round(m3.qty * live1) + carried;
      const tr = transOf(ym);
      const salesK = keyedOf('sales', ym);
      const sales = salesK != null ? salesK : ym <= now ? Number((I.sold || {})[ym]) || 0 : Number((I.salesPlan || {})[ym]) || 0;
      const remaining = matured - tr.value;
      carry = Math.max(0, remaining);
      return {
        ym, past: ym < now, now: ym === now, transplantedOn: tym,
        full, fullFrom: tym <= now ? 'actual' : 'target', avail,
        alloc: keyedOf('alloc', ym),
        propose: proposeOf(ym),
        sched: sc, actualIn: actualIn[ym] || 0,
        m1, m2, m3, pnTotal: m1.qty + m2.qty + m3.qty, carried, matured,
        trans: tr, sales: { value: sales, keyed: salesK != null, from: salesK != null ? 'keyed' : ym <= now ? 'actual' : 'target' },
        vacant: keyedOf('vacant', ym), remaining,
      };
    });
    return { months, cols, settings: s };
  }
  /* Seeds bought and seedlings sold by year, and last year in against this
     year sold, as the foot of the planning sheet. */
  function yearly(recs, sold, years) {
    const inY = {}, soldY = {};
    (recs || []).forEach(r => { const y = String(r.date).slice(0, 4); inY[y] = (inY[y] || 0) + r.qty; });
    Object.keys(sold || {}).forEach(ym => { const y = ym.slice(0, 4); soldY[y] = (soldY[y] || 0) + (Number(sold[ym]) || 0); });
    return (years || []).map(y => {
      const last = inY[String(+y - 1)] || 0, s = soldY[String(y)] || 0;
      return { year: String(y), seedsIn: inY[String(y)] || 0, sold: s, ratio: last > 0 ? Math.round(s / last * 1000) / 10 : null };
    });
  }

  global.MJMSeedPlan = { key, ymOf, shiftYM, supplierOf, receptions, sameSupplier, match, MATCH_DAYS, LINK_FROM, linkFrom,
    deliveryState, orderState, DEFAULTS, settingsOf, seedsFor, monthRows,
    BREEDS, breedGroup, addMonths, ipState, scheduleYear, scheduleGroups, scheduleBreeds, GRID_ROWS, planGrid, yearly };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.MJMSeedPlan;
})(typeof window !== 'undefined' ? window : globalThis);
