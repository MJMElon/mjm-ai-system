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
  function breedFits(order, rec) {
    const x = key(order.breed), y = key(rec.breed);
    return !x || !y || x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0;
  }

  /* How far a reception may land from its delivery date and still be that
     delivery. Suppliers run late by weeks, so a month and a half each way. */
  const MATCH_DAYS = 45;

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
    const firstOrder = (orders || []).reduce((m, o) => {
      const ds = [o.order_date].concat(live.filter(d => d.order_id === o.id).map(d => d.due_date)).filter(Boolean).map(d => String(d).slice(0, 10));
      ds.forEach(d => { const back = new Date(Date.parse(d + 'T00:00:00Z') - MATCH_DAYS * 86400000).toISOString().slice(0, 10); if (!m || back < m) m = back; });
      return m;
    }, '');
    (recs || []).forEach(r => {
      if (Object.prototype.hasOwnProperty.call(L, r.batch)) {
        const id = L[r.batch];
        if (id != null && got[id]) { got[id].push(Object.assign({ byHand: true }, r)); of[r.batch] = id; }
        else of[r.batch] = null;
      }
    });
    (recs || []).forEach(r => {
      if (Object.prototype.hasOwnProperty.call(of, r.batch)) return;
      if (!firstOrder || r.date < firstOrder) return;
      let best = null, bestGap = Infinity;
      live.forEach(d => {
        const o = ord[d.order_id];
        if (!sameSupplier(o.supplier, r.supplier) || !breedFits(o, r)) return;
        if (fill(d.id) >= (Number(d.qty) || 0)) return;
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
  const DEFAULTS = { pnMonths: 3, damagePct: 3, cullPct: 10, bufferPct: 5, roundTo: 100 };
  function settingsOf(v) {
    const s = Object.assign({}, DEFAULTS);
    Object.keys(DEFAULTS).forEach(k => { const n = Number(v && v[k]); if (v && v[k] !== '' && v[k] != null && isFinite(n) && n >= 0) s[k] = n; });
    s.pnMonths = Math.round(s.pnMonths);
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

  global.MJMSeedPlan = { key, ymOf, shiftYM, supplierOf, receptions, sameSupplier, match, MATCH_DAYS,
    deliveryState, orderState, DEFAULTS, settingsOf, seedsFor, monthRows };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.MJMSeedPlan;
})(typeof window !== 'undefined' ? window : globalThis);
