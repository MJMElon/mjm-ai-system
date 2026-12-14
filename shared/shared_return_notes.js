/* Return Note: the rules, written once.

   A customer brings seedlings back against ONE delivery order. The office
   keys a Return Note on Customer Order Monitoring, tab Return Note:

     number   RN- plus the original DO number (RN-DO-2FD8C502). One DO,
              one Return Note: a second one is refused, here and by the
              unique index in shared/RUN_ME_return_notes.sql.
     stock    each DO line it names comes back onto THE PLOT AND BATCH IT
              WAS SOLD FROM (a Return_In row on that plot). That is the sale
              being taken back: every report reads Sold as the DO less the
              return, so 2 sold and 1 returned reads Sold 1. The DO itself
              carries the returned quantity too (returned_qty, return_note,
              kept by a trigger, shared/RUN_ME_return_on_the_original_plot.sql).
              Its total_qty is NOT changed, so the AL balance does not move.
     then     the office reviews it, in parts if it likes:
                Culling        a Return_Culled row   (3rd Culled on the reports)
                Plot Reserved  a Return_Transfer row (Transfer to a -R plot)
              and an Operation admin APPROVES each one, which locks it.
              Only an admin may approve, unlock or edit a reviewed row.

   The batch report 3rd Culling reads: transplanted - 2nd culled - sales
   (net of returns) - returns culled - returns moved = 3rd culled.

   WHY THREE NEW TYPES, never Cull3_Transfer for the move to a -R plot: the
   3rd Culling tab replaces EVERY Cull3_Transfer row of a batch on each save
   (safeReplaceLogs), so a return stored as one would be deleted the next
   time anybody saved that tab. Every reader that counts a Cull3_Transfer
   as a move between plots counts a Return_Transfer the same way, and its
   remark is written in the same shape so the same From: [...] parse reads it.

   Notes made before Dec 2026 put the seedlings on a RETURN-<nursery> area;
   the SQL above moved those rows onto their plot. isHold stays for them.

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

  // An Operation admin approves a reviewed row, which locks it. The marker
  // is the one Stock_Calibration already uses: [APPROVED by WHO on DAY].
  const APPROVED_RE = /\s*\[APPROVED by ([^\]]+?) on ([^\]]+)\]/;
  function approvalOf(remark) {
    const m = String(remark || '').match(APPROVED_RE);
    return m ? { by: m[1], on: m[2] } : null;
  }
  function withApproval(remark, by, day) {
    return String(remark || '').replace(APPROVED_RE, '') + ' [APPROVED by ' + (by || 'admin') + ' on ' + day + ']';
  }
  function withoutApproval(remark) {
    return String(remark || '').replace(APPROVED_RE, '');
  }

  /* A Return Note counts on the batch report and the reports ONLY once it
     is APPROVED: it has been reviewed (at least one Return_Culled or
     Return_Transfer row) and every one of those rows carries [APPROVED].
     Until then its rows, Return_In included, move nothing on either.
     The view shared_plot_batch_balance asks the same thing in SQL
     (shared/RUN_ME_return_counts_once_approved.sql). Change one, change
     the other. */
  function approvedRns(logs) {
    const seen = {}, bad = {};
    (logs || []).forEach(l => {
      const t = l.transaction_type;
      if (t !== TYPES.CULLED && t !== TYPES.TRANSFER) return;
      const rn = rnOf(l.remark);
      if (!rn) return;
      seen[rn] = true;
      if (!approvalOf(l.remark)) bad[rn] = true;
    });
    return new Set(Object.keys(seen).filter(rn => !bad[rn]));
  }
  // The rows a report may count: every row that is not a return, and the
  // return rows of an approved note.
  function onlyApproved(logs) {
    const ok = approvedRns(logs);
    return (logs || []).filter(l => !isReturnType(l.transaction_type) || ok.has(rnOf(l.remark)));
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
    inRemark, culledRemark, transferRemark, approvalOf, withApproval, withoutApproval, approvedRns, onlyApproved, statusOf, stageOf, nurseryKey, doKey
  };
})(typeof window !== 'undefined' ? window : globalThis);
