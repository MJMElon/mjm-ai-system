/* Return Note: the rules, written once.

   A customer brings seedlings back against ONE delivery order. The office
   keys a Return Note on Seedling Sales Control, Customer Order Monitoring,
   tab Return Note:

     number   RN- plus the original DO number (RN-DO-2FD8C502). One DO,
              one Return Note: a second one is refused, here and by the
              unique index in shared/RUN_ME_return_notes.sql.
     stock    each DO line it names goes back into stock at once, onto the
              RETURN holding area of that line's nursery (RETURN-BNN,
              RETURN-UNN1 ...), under the same batch. Counted, on no plot.
     then     from the holding area, in parts if the office likes:
                Proceed Culling   a Return_Culled row   (3rd Culling on the batch report)
                To Plot Reserved  a Return_Transfer row (Transfer on the batch report)

   The DO, the AL balance and every sales figure are NOT touched: that was
   the office's own answer ("Keep sales as is").

   WHY THREE NEW TYPES, never Cull3_Transfer for the move to a -R plot: the
   3rd Culling tab replaces EVERY Cull3_Transfer row of a batch on each save
   (safeReplaceLogs), so a return stored as one would be deleted the next
   time anybody saved that tab. Every reader that counts a Cull3_Transfer
   as a move between plots counts a Return_Transfer the same way, and its
   remark is written in the same shape so the same From: [...] parse reads it.

   Loaded bare by the pages that need it; depends on nothing. */
(function (global) {
  'use strict';

  const TYPES = { IN: 'Return_In', CULLED: 'Return_Culled', TRANSFER: 'Return_Transfer' };
  const ALL_TYPES = [TYPES.IN, TYPES.CULLED, TYPES.TRANSFER];
  const HOLD_PREFIX = 'RETURN-';

  // Letters and digits, upper-cased: the nurseryKey rule everywhere here.
  const nurseryKey = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const doKey = (s) => String(s || '').toUpperCase().replace(/\s+/g, '');

  function rnNumber(doNumber) {
    const d = doKey(doNumber);
    return d ? 'RN-' + d : '';
  }
  function holdPlace(nursery) {
    const k = nurseryKey(nursery);
    return k ? HOLD_PREFIX + k : HOLD_PREFIX + 'UNASSIGNED';
  }
  function isHold(plot) {
    return String(plot || '').trim().toUpperCase().indexOf(HOLD_PREFIX) === 0;
  }
  // RETURN-UNN1 -> UNN1, so a report can file the holding area under a nursery.
  function holdNursery(plot) {
    return isHold(plot) ? String(plot).trim().toUpperCase().slice(HOLD_PREFIX.length) : '';
  }
  // Which Return Note a ledger row belongs to, off its remark.
  function rnOf(remark) {
    const m = String(remark || '').match(/RN:\s*(RN-[A-Z0-9-]+)/i);
    return m ? m[1].toUpperCase() : '';
  }
  const isReturnType = (t) => ALL_TYPES.indexOf(t) >= 0;
  // A move between plots: a 3rd-culling transfer or a return to a -R plot.
  const isPlotTransfer = (t) => t === 'Cull3_Transfer' || t === TYPES.TRANSFER;

  function inRemark(rn, doNumber, fromPlot, date) {
    return 'Return. RN: ' + rn + '. DO: ' + doKey(doNumber) + '. Taken from: ' + (fromPlot || '-') +
      '. Date: ' + date + '.';
  }
  function culledRemark(rn, date, note) {
    return 'Return culled. RN: ' + rn + '. Date: ' + date + '.' + (note ? ' ' + note : '');
  }
  function transferRemark(rn, hold, to, qty, date, note) {
    return 'Return transfer. RN: ' + rn + '. From: [' + hold + '|return] To: [' + to + '] Qty: ' + qty +
      '. Date: ' + date + '.' + (note ? ' ' + note : '');
  }

  /* Where a note's seedlings are now, per batch line, off the ledger rows
     that carry its RN number. A line is { batch, hold, returned, culled,
     moved:[{to, qty, date}], left }. Nothing here reads the note's own
     lines for the figures: the ledger is what moved the stock, so the
     ledger is what says where it went. */
  function statusOf(rn, logs) {
    const key = String(rn || '').toUpperCase();
    const by = {};
    (logs || []).forEach(l => {
      if (!isReturnType(l.transaction_type) || rnOf(l.remark) !== key) return;
      const q = Math.abs(Number(l.quantity_change) || 0);
      const date = (String(l.remark || '').match(/Date:\s*(\d{4}-\d{2}-\d{2})/) || [])[1] ||
        String(l.transaction_date || l.created_at || '').slice(0, 10);
      let hold = l.plot_name;
      if (l.transaction_type === TYPES.TRANSFER) {
        const f = String(l.remark || '').match(/From:\s*\[([^\]|]+)\|/);
        hold = f ? f[1] : '';
      }
      const k = String(l.batch_name || '').trim() + '|' + String(hold || '').trim().toUpperCase();
      const s = by[k] || (by[k] = { batch: String(l.batch_name || '').trim(), hold: String(hold || '').trim(),
        returned: 0, culled: 0, moved: [], left: 0 });
      if (l.transaction_type === TYPES.IN) s.returned += q;
      else if (l.transaction_type === TYPES.CULLED) s.culled += q;
      else s.moved.push({ to: String(l.plot_name || '').trim(), qty: q, date });
    });
    return Object.values(by).map(s => {
      const moved = s.moved.reduce((a, m) => a + m.qty, 0);
      s.movedQty = moved;
      s.left = s.returned - s.culled - moved;
      return s;
    });
  }

  // One word for the list: Returned / Partly decided / Done.
  function stageOf(lines) {
    const ret = lines.reduce((a, s) => a + s.returned, 0);
    const left = lines.reduce((a, s) => a + s.left, 0);
    if (!ret) return 'none';
    if (left <= 0) return 'done';
    return left < ret ? 'part' : 'returned';
  }

  global.MJMReturnNotes = {
    TYPES, ALL_TYPES, HOLD_PREFIX,
    rnNumber, holdPlace, isHold, holdNursery, rnOf, isReturnType, isPlotTransfer,
    inRemark, culledRemark, transferRemark, statusOf, stageOf, nurseryKey, doKey
  };
})(typeof window !== 'undefined' ? window : globalThis);
