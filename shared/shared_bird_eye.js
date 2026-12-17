/* ════════════════════════════════════════════════════════════════════════
   BIRD EYE VIEW — what is standing in every plot, and how far along it is

   Nursery Overview → Bird Eye View draws the nursery map and, under it, one
   line per plot and batch: batch, breed, quantity, the month it matures,
   its average height and how many months old it is. The office asked for
   exactly those six (the office: "batch/ breed/ qty/matured month and
   year/ average高度/多少month").

   Every figure is another screen's own answer, read and never re-decided:

   - QTY, main nursery: shared_plot_batch_balance, which IS the Summary
     Report (Main Nursery Movement Report). qty > 0 only.
   - QTY, pre nursery: shared/shared_tray_stock.js, the Tray Status rule.
   - MATURED: the Monthly Maturity Allocation rule, the batch EARLIEST
     transplant into that plot plus nine months (MJMMonthMaturity.monthRows
     and logDate). A -R plot is filled by a transfer, not a transplant, so
     it takes the batch earliest transplant anywhere. A batch still in the
     pre nursery has not been transplanted and has no maturity month yet.
   - HEIGHT: the latest audit day of that plot and batch, every sample of
     that day averaged (the Inventory Map rule, _buildInvmapHeights). The
     pre nursery is audited plot by plot with no batch, so a tray takes its
     own latest day.
   - AGE: whole months from the batch seed-in date (the KEYED
     transaction_date of its newest Seeds_Received row), days / 30.44, the
     way the Batch Record counts it.

   PURE: rows in, rows out. No database, no screen.
   ════════════════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';

  var RE_LOG_DATE = /(?:Cull)?Date:\s*(\d{4}-\d{2}-\d{2})/i;
  function logDate(l) {
    if (l.transaction_date) return String(l.transaction_date).slice(0, 10);
    var m = l.remark ? String(l.remark).match(RE_LOG_DATE) : null;
    if (m) return m[1];
    return l.created_at ? String(l.created_at).slice(0, 10) : null;
  }
  function key(v) { return String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  // Height audits write B01; the plot list writes B1.
  function padPlot(raw) {
    var s = String(raw == null ? '' : raw).trim().toUpperCase();
    var m = s.match(/^([A-Z]+)(\d+)(-R\d*)?$/);
    return m ? m[1] + m[2].padStart(2, '0') + (m[3] || '') : s;
  }
  function isReplant(p) { return /-R\d*$/i.test(String(p || '').trim()); }
  function addMonths(iso, n) {
    var y = +iso.slice(0, 4), mo = +iso.slice(5, 7) - 1 + n;
    y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12;
    return y + '-' + String(mo + 1).padStart(2, '0');
  }
  function ageMonths(seedIn, todayISO) {
    if (!seedIn) return null;
    var d = (new Date(todayISO + 'T00:00:00') - new Date(seedIn + 'T00:00:00')) / 86400000;
    return isFinite(d) && d >= 0 ? Math.floor(d / 30.44) : null;
  }

  function heights(rows) {
    var latest = {}, out = {};
    (rows || []).forEach(function (r) {
      if (!r.plot || !r.date) return;
      var k = padPlot(r.plot) + '|' + key(r.batch);
      var d = String(r.date);
      if (!latest[k] || d > latest[k]) latest[k] = d;
    });
    (rows || []).forEach(function (r) {
      if (!r.plot || !r.date) return;
      var k = padPlot(r.plot) + '|' + key(r.batch);
      if (String(r.date) !== latest[k]) return;
      var h = out[k] || (out[k] = { date: latest[k], sum: 0, n: 0 });
      [r.sample_1, r.sample_2, r.sample_3].forEach(function (v) {
        var x = Number(v);
        if (isFinite(x) && x > 0) { h.sum += x; h.n++; }
      });
    });
    Object.keys(out).forEach(function (k) {
      var h = out[k];
      out[k] = h.n ? { date: h.date, avg: h.sum / h.n, n: h.n } : null;
    });
    return out;
  }

  /* build({ plots, balance, transplants, seeds, heights, trays }, todayISO)
       plots        shared_plots rows (plot_name, nursery_name)
       balance      shared_plot_batch_balance rows (plot_name, batch_name, qty)
       transplants  Transplanted logs (batch_name, plot_name, transaction_date, remark, created_at, breed_name)
       seeds        Seeds_Received logs (batch_name, breed_name, transaction_date, created_at)
       heights      audit_height_records rows (plot, batch, sample_1..3, date)
       trays        MJMTrayStock.compute(...).rows
     Returns [{ nursery, plot, batch, breed, qty, matured, height, age }]. */
  function build(src, todayISO) {
    var s = src || {};
    var nurOf = {};
    (s.plots || []).forEach(function (p) { if (p.plot_name) nurOf[key(p.plot_name)] = p.nursery_name || ''; });

    var seed = {};
    (s.seeds || []).forEach(function (r) {
      var b = key(r.batch_name);
      if (!b) return;
      var cur = seed[b];
      if (!cur || String(r.created_at || '') > String(cur.created_at || '')) seed[b] = r;
    });

    var firstPB = {}, firstB = {}, tBreed = {};
    (s.transplants || []).forEach(function (l) {
      var d = logDate(l), b = key(l.batch_name);
      if (!d || !b) return;
      var pb = key(l.plot_name) + '|' + b;
      if (!firstPB[pb] || d < firstPB[pb]) firstPB[pb] = d;
      if (!firstB[b] || d < firstB[b]) firstB[b] = d;
      if (l.breed_name && !tBreed[b]) tBreed[b] = l.breed_name;
    });

    var H = heights(s.heights);
    var out = [];
    function row(nursery, plot, batch, qty, pre) {
      var b = key(batch), sr = seed[b] || {};
      var seedIn = sr.transaction_date ? String(sr.transaction_date).slice(0, 10)
                 : (sr.created_at ? String(sr.created_at).slice(0, 10) : null);
      var t = pre ? null : (firstPB[key(plot) + '|' + b] || (isReplant(plot) ? firstB[b] : null) || firstB[b] || null);
      var h = H[padPlot(plot) + '|' + b] || (pre ? H[padPlot(plot) + '|'] : null) || null;
      out.push({
        nursery: nursery, plot: plot, batch: batch,
        breed: sr.breed_name || tBreed[b] || '',
        qty: qty,
        matured: t ? addMonths(t, 9) : null,
        height: h,
        age: ageMonths(seedIn, todayISO)
      });
    }
    (s.balance || []).forEach(function (r) {
      var q = Number(r.qty) || 0;
      if (q <= 0 || !r.plot_name || !r.batch_name) return;
      row(nurOf[key(r.plot_name)] || '', r.plot_name, r.batch_name, q, false);
    });
    (s.trays || []).forEach(function (t) {
      (t.batches || []).forEach(function (bq) {
        if ((Number(bq.qty) || 0) > 0) row('PN', t.tray, bq.batch, Number(bq.qty), true);
      });
    });
    return out;
  }

  global.MJMBirdEye = { build: build, heights: heights, ageMonths: ageMonths, addMonths: addMonths, padPlot: padPlot, isReplant: isReplant, logDate: logDate, key: key };
})(typeof window !== 'undefined' ? window : globalThis);
