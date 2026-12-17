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
   - MATURED and AGE: the Monthly Maturity Allocation own figures (the
     Maturity Date and the (N Months) under it), worked out by its own rule,
     written out at build() below. A PN tray matures the month it was sown
     plus three.
   - HEIGHT: the latest audit day of that plot and batch, every sample of
     that day averaged (the Inventory Map rule, _buildInvmapHeights). The
     pre nursery is audited plot by plot with no batch, so a tray takes its
     own latest day.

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

  /* The Monthly Maturity Allocation (operation/operation_stock_sales.js,
     loadMaturity) is the rule for Matured and Age, line for line. Change it
     there, change it here.
       - a month row is a batch and plot a Transplanted log put seedlings into,
         keyed on the two names, dated by its EARLIEST log (logDate), maturing
         nine months on: new Date(first), setMonth(+9);
       - a Plot-R row (a transfer in, on a batch and plot with no month row)
         takes the BATCH earliest month-row maturity, else the day it arrived;
       - breed is the row own transplant breed, else the batch reception;
       - the seed-in date is transaction_date, else created_at, of the batch
         reception rows read in id order, the last one winning;
       - age is days / 30.44 from there to now, whole months. */
  function ageFrom(seedIn, now) {
    if (!seedIn) return null;
    var t = new Date(seedIn);
    if (isNaN(t)) return null;
    var days = Math.max(0, Math.floor(((now || new Date()) - t) / 86400000));
    return Math.floor(days / 30.44);
  }
  function plus9(firstISO) {
    var m = new Date(firstISO);
    if (isNaN(m)) return null;
    m.setMonth(m.getMonth() + 9);
    return m;
  }
  /* A PN tray matures three months after it was sown (the office: "Pre Nursery
     的 Matured就是从Planting算到3个月"). The MONTH plus three, never the day plus
     three months, which overflows on the 30th and 31st: the papan tanda rule
     (_ptMonthPlus in operation_reports.html). */
  function plus3Month(iso) {
    if (!iso) return null;
    var y = +String(iso).slice(0, 4), m = +String(iso).slice(5, 7) - 1 + 3;
    if (!y || isNaN(m)) return null;
    y += Math.floor(m / 12); m = m % 12;
    return y + '-' + String(m + 1).padStart(2, '0');
  }
  /* Breed as the office writes it on the plan: AAR, UPB, IOI. */
  function breedShort(b) {
    var t = String(b || '').toUpperCase();
    if (!t.trim()) return '';
    if (/\bUPB\b/.test(t)) return 'UPB';
    if (/\bIOI\b/.test(t)) return 'IOI';
    if (/\bAAR?\b|HYBRIDA/.test(t)) return 'AAR';
    return String(b).trim();
  }
  function ym(d) { return d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') : null; }
  function groups(list) {
    var g = {};
    (list || []).forEach(function (l) {
      var d = logDate(l);
      var k = key(l.batch_name) + '|' + key(l.plot_name);
      if (!g[k]) g[k] = { batch: key(l.batch_name), first: d, breed: l.breed_name || '' };
      if (d && (!g[k].first || d < g[k].first)) g[k].first = d;
      if (!g[k].breed && l.breed_name) g[k].breed = l.breed_name;
    });
    return g;
  }

  /* build({ plots, balance, transplants, transfers, seeds, heights, trays }, now)
       plots        shared_plots rows (plot_name, nursery_name)
       balance      shared_plot_batch_balance rows (plot_name, batch_name, qty)
       transplants  Transplanted logs, in id order
       transfers    Cull3_Transfer / Return_Transfer logs, in id order
       seeds        Seeds_Received logs, in id order
       heights      audit_height_records rows (plot, batch, sample_1..3, date)
       trays        MJMTrayStock.compute(...).rows
       planted      Planted logs (a PN row carries the day its tray was sown)
       now          a Date (default: now)
     Returns [{ nursery, plot, batch, breed, qty, matured, height, age }]. */
  function build(src, now) {
    var s = src || {};
    if (typeof now === 'string') now = new Date(now + 'T00:00:00');
    var nurOf = {};
    (s.plots || []).forEach(function (p) { if (p.plot_name) nurOf[key(p.plot_name)] = p.nursery_name || ''; });

    var seedIn = {}, seedBreed = {};
    (s.seeds || []).forEach(function (r) {
      var b = key(r.batch_name);
      if (!b) return;
      if (r.breed_name) seedBreed[b] = r.breed_name;
      var d = r.transaction_date || r.created_at;
      if (d) seedIn[b] = d;
    });

    var mat = groups(s.transplants);
    var batchMature = {};
    Object.keys(mat).forEach(function (k) {
      var g = mat[k], m = g.first ? plus9(g.first) : null;
      g.mature = m;
      if (m && (!batchMature[g.batch] || m < batchMature[g.batch])) batchMature[g.batch] = m;
    });
    var pr = groups((s.transfers || []).filter(function (l) { return !mat[key(l.batch_name) + '|' + key(l.plot_name)]; }));
    Object.keys(pr).forEach(function (k) {
      var g = pr[k];
      g.mature = batchMature[g.batch] || (g.first ? new Date(g.first) : null);
    });

    // The day a tray was sown with a batch: its earliest Planted log.
    var sown = {};
    (s.planted || []).forEach(function (l) {
      var d = logDate(l), k = key(l.batch_name) + '|' + key(l.plot_name);
      if (d && (!sown[k] || d < sown[k])) sown[k] = d;
    });
    var H = heights(s.heights);
    var out = [];
    function row(nursery, plot, batch, qty, pre) {
      var b = key(batch), k = b + '|' + key(plot);
      var g = pre ? null : (mat[k] || pr[k] || null);
      var h = H[padPlot(plot) + '|' + b] || (pre ? H[padPlot(plot) + '|'] : null) || null;
      out.push({
        nursery: nursery, plot: plot, batch: batch,
        breed: (g && g.breed) || seedBreed[b] || '',
        qty: qty,
        matured: pre ? plus3Month(sown[k]) : (g && g.mature && !isNaN(g.mature) ? ym(g.mature) : null),
        height: h,
        // PN: from the day the tray was sown (the office: PN的Age从Planting date算).
        age: pre ? ageFrom(sown[k], now) : ageFrom(seedIn[b], now),
        planted: pre ? (sown[k] || null) : null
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
    // Height is by BATCH (the office: 高度是by batch的, 有一个Data就全部都是):
    // a row with no audit of its own takes the latest audit of that batch
    // anywhere, so one measurement answers for every plot and tray it is in.
    var byBatch = {};
    out.forEach(function (r) {
      var b = key(r.batch);
      if (r.height && (!byBatch[b] || String(r.height.date) > String(byBatch[b].date))) byBatch[b] = r.height;
    });
    out.forEach(function (r) { if (!r.height) r.height = byBatch[key(r.batch)] || null; });
    return out;
  }

  global.MJMBirdEye = { build: build, plus3Month: plus3Month, breedShort: breedShort, heights: heights, ageFrom: ageFrom, plus9: plus9, padPlot: padPlot, logDate: logDate, key: key };
})(typeof window !== 'undefined' ? window : globalThis);
