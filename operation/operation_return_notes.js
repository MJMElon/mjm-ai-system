/* Return Note: the list, the + New Return Note window, the Decide window
   (Culling / Plot Reserved) and Delete. The rules are
   shared/shared_return_notes.js.

   TWO PLACES DRAW IT, AND ONLY ONE MAY WRITE. operation_return_note.html
   (Customer Order Monitoring, the tab after AL) carries #rn-host and does
   everything. Seedling Sales Control, Customer Order Monitoring carries
   #cust-view-return and only SHOWS the records: no +, no Decide, no Delete,
   and the three writers refuse in code there too, because a hidden button
   is a paint and not a gate.

   Writes two tables and nothing else: shared_return_notes (the note) and
   shared_inventory_logs (the Return_In / Return_Culled / Return_Transfer
   rows that move the stock). The DO and the AL are only READ.

   Reads _supabase, the page own client (operation_stock_sales.js, or the
   inline script of operation_return_note.html). A top-level const of a
   classic script is shared by every classic script on the page. */
(function () {
  'use strict';
  const RN = () => window.MJMReturnNotes;
  const db = () => (typeof _supabase !== 'undefined' ? _supabase : null);

  const hostEl = () => document.getElementById('rn-host') || document.getElementById('cust-view-return');
  const canEdit = () => !!document.getElementById('rn-host');
  const EDIT_PAGE = 'operation_return_note.html';
  function refuseView() {
    if (canEdit()) return false;
    alert('Return Notes are added and decided on Customer Order Monitoring, Return Note tab.');
    return true;
  }

  let notes = [];
  let ledger = [];
  let plots = [];          // [{plot_name, nursery_name}]
  let loaded = false;
  let tableMissing = false;
  let draftDo = null;      // the DO found in the New window
  let deciding = null;     // the note open in the Decide window

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (Number(n) || 0).toLocaleString('en-MY');
  const today = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const fmtDay = (s) => {
    if (!s) return '-';
    const d = new Date(String(s).slice(0, 10) + 'T00:00:00');
    return isNaN(d) ? s : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  const plotKey = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const isReplant = (p) => /-R\d*$/i.test(String(p || '').trim());

  async function who() {
    try {
      const { data: { user } } = await db().auth.getUser();
      if (!user) return null;
      const { data } = await db().from('shared_profiles').select('full_name,email').eq('id', user.id).maybeSingle();
      return (data && (data.full_name || data.email)) || user.email || null;
    } catch (e) { return null; }
  }

  function nurseryOfPlot(p) {
    const k = plotKey(p);
    const row = plots.find(x => plotKey(x.plot_name) === k);
    return row ? row.nursery_name : '';
  }

  // Icon buttons on a reviewed row. The word rides along as hidden text and
  // as the tooltip, so a screen reader and a hover still say what it does.
  const IC = {
    approve: '<path d="M20 6 9 17l-5-5"/>',
    review: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    unlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
    del: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>'
  };
  const icBtn = (kind, word, onclick) =>
    `<button type="button" class="rn-ic rn-ic-${kind}" title="${word}" aria-label="${word}" onclick="${onclick}">` +
    `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[kind]}</svg>` +
    `<span class="rn-sr">${word}</span></button>`;

  // The nursery of a place: a plot, or an old RETURN-<nursery> area.
  function placeNursery(p) {
    return RN().isHold(p) ? RN().holdNursery(p) : nurseryOfPlot(p);
  }
  const isAdmin = () => (typeof MJMAccess !== 'undefined' && MJMAccess.isAdminOf) ? !!MJMAccess.isAdminOf('operation') : false;

  // Every DO line, plot / batch / qty, the way the DO is stored.
  function doLines(d) {
    const out = [];
    for (let i = 1; i <= 5; i++) {
      const q = Number(d['qty_' + i]) || 0;
      if (!q) continue;
      out.push({ plot: String(d['plot_' + i] || '').trim(), batch: String(d['batch_' + i] || '').trim(), qty: q });
    }
    return out;
  }

  async function load() {
    const c = db();
    if (!c) return;
    const [nRes, lRes, pRes] = await Promise.all([
      c.from('shared_return_notes').select('*').order('created_at', { ascending: false }),
      c.from('shared_inventory_logs').select('id, transaction_type, plot_name, batch_name, quantity_change, remark, transaction_date, created_at')
        .in('transaction_type', RN().ALL_TYPES).order('id', { ascending: true }),
      c.from('shared_plots').select('plot_name, nursery_name')
    ]);
    tableMissing = !!(nRes.error && /shared_return_notes|schema cache|does not exist/i.test(nRes.error.message || ''));
    notes = nRes.data || [];
    ledger = lRes.data || [];
    plots = pRes.data || [];
    loaded = true;
  }

  async function render() {
    const host = hostEl();
    if (!host) return;
    const edit = canEdit();
    if (!loaded) {
      host.innerHTML = '<div class="text-[11px] text-slate-400 py-6 text-center">Loading return notes…</div>';
      await load();
    }
    const search = ((document.getElementById('rn-search') || document.getElementById('cust-search'))?.value || '').toLowerCase().trim();
    const cols = edit ? 8 : 7;
    const match = (n) => !search ||
      [n.rn_number, n.do_number, n.al_number, n.customer_name].some(v => String(v || '').toLowerCase().includes(search));
    const rows = notes.filter(n => match(n) && RN().stageOf(RN().statusOf(n.rn_number, ledger)) !== 'done');

    // List 1: returns still waiting to be reviewed.
    let body;
    if (tableMissing) {
      body = '<tr><td colspan="' + cols + '" class="text-center text-red-600 py-6">The Return Note table is not set up yet. Run <b>shared/RUN_ME_return_notes.sql</b> in the Supabase SQL Editor.</td></tr>';
    } else if (!rows.length) {
      body = '<tr><td colspan="' + cols + '" class="text-center text-slate-400 py-6">' + (search ? 'No return note matches.' : 'Nothing waiting review.') + '</td></tr>';
    } else {
      body = rows.map(n => {
        const st = RN().statusOf(n.rn_number, ledger);
        const ret = st.reduce((a, s) => a + s.returned, 0);
        const left = st.reduce((a, s) => a + s.left, 0);
        const decided = st.some(s => s.culled || s.movedQty);
        const badge = decided ? '<span class="rn-badge rn-part">Partly decided</span>' : '<span class="rn-badge rn-wait">Waiting review</span>';
        return `<tr data-rn="${esc(n.rn_number)}">
          <td class="l rn-mono rn-strong">${esc(n.rn_number)}</td>
          <td class="c">${esc(fmtDay(n.return_date))}</td>
          <td class="l rn-mono">${esc(n.do_number)}</td>
          <td class="l">${esc(n.customer_name || '-')}<div class="t-sub">${esc(n.al_number || '')}${n.case_ref ? ' · case ' + esc(n.case_ref) : ''}</div></td>
          <td class="c">${num(ret)}</td>
          <td class="c">${left ? '<b>' + num(left) + '</b>' : '-'}</td>
          <td class="c">${badge}</td>
          ${edit ? `<td class="r"><div class="rn-acts">
            ${decided ? '<span class="t-sub">Reviewed</span>'
              : icBtn('review', 'Review', `MJMReturnTab.openDecide('${esc(n.rn_number)}')`) +
                icBtn('del', 'Delete', `MJMReturnTab.remove('${esc(n.rn_number)}')`)}
          </div></td>` : ''}</tr>`;
      }).join('');
    }

    // List 2: every reviewed row, Culling or Plot Reserved, one row per move.
    const byRn = {}; notes.forEach(n => { byRn[String(n.rn_number).toUpperCase()] = n; });
    const outs = ledger.filter(l => l.transaction_type === RN().TYPES.CULLED || l.transaction_type === RN().TYPES.TRANSFER)
      .map(l => ({ l, n: byRn[RN().rnOf(l.remark)] }))
      .filter(x => x.n && match(x.n))
      .sort((p, q) => String(q.l.transaction_date || '').localeCompare(String(p.l.transaction_date || '')) || q.l.id - p.l.id);
    // A review is one approval, so its rows sit together, in the order the
    // newest of each review comes.
    { const order = new Map(); outs.forEach(x => { if (!order.has(x.n.rn_number)) order.set(x.n.rn_number, order.size); });
      outs.sort((p, q) => order.get(p.n.rn_number) - order.get(q.n.rn_number)); }
    const admin = edit && isAdmin();
    const shownRn = new Set();
    const outCols = edit ? 8 : 7;
    const outBody = tableMissing ? '' : !outs.length
      ? '<tr><td colspan="' + outCols + '" class="text-center text-slate-400 py-6">' + (search ? 'Nothing matches.' : 'Nothing culled or moved to a reserved plot yet.') + '</td></tr>'
      : outs.map(({ l, n }) => {
        const cull = l.transaction_type === RN().TYPES.CULLED;
        const ap = RN().approvalOf(l.remark);
        const stat = ap
          ? `<span class="rn-badge rn-done" title="Approved by ${esc(ap.by)} on ${esc(ap.on)}">&#128274; Approved</span><div class="t-sub">${esc(ap.by)}</div>`
          : '<span class="rn-badge rn-wait">Not approved</span>';
        // Only an Operation admin acts on a reviewed row: approve (locks it),
        // unlock, edit. Everybody else sees the status and nothing to press.
        // Approve / Unlock once per review, on its first row; Edit and Delete
        // on every row while the review is not approved.
        const firstOfReview = !shownRn.has(n.rn_number); shownRn.add(n.rn_number);
        const acts = !edit ? '' : `<td class="r"><div class="rn-acts">${!admin ? '<span class="t-sub">Admin only</span>' : ap
          ? (firstOfReview ? icBtn('unlock', 'Unlock', `MJMReturnTab.unlockOut(${l.id})`) : '')
          : (firstOfReview ? icBtn('approve', 'Approve', `MJMReturnTab.approveOut(${l.id})`) : '') +
            icBtn('edit', 'Edit', `MJMReturnTab.editOut(${l.id})`) +
            icBtn('del', 'Delete', `MJMReturnTab.deleteOut(${l.id})`)}</div></td>`;
        return `<tr data-rn="${esc(n.rn_number)}" data-out="${l.id}">
          <td class="c">${esc(fmtDay(l.transaction_date))}</td>
          <td class="l rn-mono rn-strong">${esc(n.rn_number)}</td>
          <td class="l">${esc(n.customer_name || '-')}</td>
          <td class="c">${esc(l.batch_name || '-')}</td>
          <td class="c">${cull ? '<span class="rn-badge rn-cull">Culling</span>' : '<span class="rn-badge rn-done">To ' + esc(l.plot_name) + '</span>'}</td>
          <td class="c"><b>${num(Math.abs(Number(l.quantity_change) || 0))}</b></td>
          <td class="c">${stat}</td>${acts}</tr>`;
      }).join('');

    // On the Return Note page the work starts at ONE big button: IN on the
    // left (a customer brought seedlings back) and OUT on the right (the
    // RETURN area is culled or moved to a -R plot). The list under it is the
    // summary, with Review and Delete on each row.
    const waiting = notes.filter(n => RN().statusOf(n.rn_number, ledger).some(s => s.left > 0));
    const inArea = notes.reduce((a, n) => a + RN().statusOf(n.rn_number, ledger).reduce((b, s) => b + s.left, 0), 0);
    const top = edit ? `
      <div class="rn-big" id="rn-big">
        <button type="button" id="rn-new-btn" class="rn-big-half rn-big-in" onclick="MJMReturnTab.openNew()">
          <span class="rn-big-arrow">&#8681;</span><span class="rn-big-word">IN</span>
          <span class="rn-big-sub">Seedlings returned by a customer</span>
        </button>
        <button type="button" id="rn-out-btn" class="rn-big-half rn-big-out" onclick="MJMReturnTab.openOut()">
          <span class="rn-big-arrow">&#8679;</span><span class="rn-big-word">OUT</span>
          <span class="rn-big-sub">${inArea ? num(inArea) + ' waiting review · ' + waiting.length + ' note' + (waiting.length === 1 ? '' : 's') : 'Nothing waiting review'}</span>
        </button>
      </div>`
      : `<div class="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <div class="text-[10px] text-slate-500">Seedlings a customer returned. They go back onto the plot they were sold from, so Sold reads less the return, then are culled or moved to a reserved (-R) plot.</div>
        <a id="rn-edit-link" href="${EDIT_PAGE}" class="rn-btn">Add or decide on Customer Order Monitoring</a>
      </div>`;
    host.innerHTML = top + `
      <div class="rn-list-h">Waiting review</div>
      <div class="rn-table-wrap scroll-x-fade mb-6">
        <table class="cust-table rn-list-table min-w-[900px]" id="rn-table">
          <colgroup>${(edit ? [13, 10, 13, 21, 8, 10, 11, 14] : [16, 12, 16, 26, 10, 10, 10]).map(w => '<col style="width:' + w + '%">').join('')}</colgroup>
          <thead><tr>
            <th class="l">Return Note</th><th class="c">Return date</th><th class="l">DO number</th><th class="l">Customer</th>
            <th class="c">Returned</th><th class="c">Waiting</th><th class="c">Status</th>${edit ? '<th class="r">Action</th>' : ''}
          </tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      <div class="rn-list-h">Plot Reserved / Culling</div>
      <div class="rn-table-wrap scroll-x-fade">
        <table class="cust-table rn-list-table min-w-[800px]" id="rn-out-table">
          <colgroup>${(edit ? [10, 15, 19, 9, 13, 7, 13, 14] : [12, 17, 25, 10, 14, 8, 14]).map(w => '<col style="width:' + w + '%">').join('')}</colgroup>
          <thead><tr>
            <th class="c">Date</th><th class="l">Return Note</th><th class="l">Customer</th><th class="c">Batch</th><th class="c">Went to</th><th class="c">Qty</th><th class="c">Status</th>${edit ? '<th class="r">Action</th>' : ''}
          </tr></thead>
          <tbody>${outBody}</tbody>
        </table>
      </div>`;
  }

  // OUT: pick which Return Note's RETURN area to cull or move. One note
  // waiting goes straight to it.
  function openOut() {
    if (refuseView()) return;
    const waiting = notes.map(n => ({ n, st: RN().statusOf(n.rn_number, ledger) }))
      .filter(x => !x.st.some(s => s.culled || s.movedQty))
      .map(x => ({ n: x.n, left: x.st.reduce((a, s) => a + s.left, 0) }))
      .filter(x => x.left > 0);
    if (!waiting.length) { alert('Nothing is waiting review. Use IN first.'); return; }
    if (waiting.length === 1) { openDecide(waiting[0].n.rn_number); return; }
    modal('rn-out-modal', `
      <div class="flex items-center justify-between mb-3">
        <div class="text-sm font-black text-slate-800 uppercase tracking-widest">OUT: which Return Note?</div>
        <button type="button" class="text-slate-400 text-xl leading-none" onclick="MJMReturnTab.close('rn-out-modal')">&times;</button>
      </div>
      <table class="cust-table"><thead><tr><th class="h-cust">Return Note</th><th class="h-cust">Customer</th><th>Waiting</th><th></th></tr></thead>
      <tbody>${waiting.map(x => `<tr><td style="font-family:'Courier New',monospace">${esc(x.n.rn_number)}</td>
        <td class="text-left">${esc(x.n.customer_name || '-')}</td><td><b>${num(x.left)}</b></td>
        <td><button type="button" class="rn-btn rn-btn-go" onclick="MJMReturnTab.close('rn-out-modal');MJMReturnTab.openDecide('${esc(x.n.rn_number)}')">Choose</button></td></tr>`).join('')}</tbody></table>`);
  }

  // ── New Return Note ─────────────────────────────────────────────────────
  function modal(id, inner) {
    let m = document.getElementById(id);
    if (!m) {
      m = document.createElement('div');
      m.id = id;
      m.className = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4';
      document.body.appendChild(m);
    }
    m.innerHTML = `<div class="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5">${inner}</div>`;
    m.classList.remove('hidden');
    return m;
  }
  function close(id) { const m = document.getElementById(id); if (m) m.remove(); }

  function openNew() {
    if (refuseView()) return;
    if (tableMissing) { alert('Run shared/RUN_ME_return_notes.sql in the Supabase SQL Editor first.'); return; }
    draftDo = null;
    modal('rn-new-modal', `
      <div class="flex items-center justify-between mb-3">
        <div class="text-sm font-black text-slate-800 uppercase tracking-widest">New Return Note</div>
        <button type="button" class="text-slate-400 text-xl leading-none" onclick="MJMReturnTab.close('rn-new-modal')">&times;</button>
      </div>
      <label class="rn-lbl">Original DO number</label>
      <div class="flex gap-2 mb-3">
        <input id="rn-do" type="text" class="rn-in flex-1" placeholder="e.g. DO-2FD8C502" onkeydown="if(event.key==='Enter')MJMReturnTab.findDo()">
        <button type="button" class="rn-btn rn-btn-go" onclick="MJMReturnTab.findDo()">Find</button>
      </div>
      <div id="rn-do-out"></div>`);
    setTimeout(() => document.getElementById('rn-do')?.focus(), 30);
  }

  async function findDo() {
    const out = document.getElementById('rn-do-out');
    const dn = RN().doKey(document.getElementById('rn-do')?.value);
    if (!dn) { out.innerHTML = '<div class="rn-err">Key the DO number.</div>'; return; }
    out.innerHTML = '<div class="text-[11px] text-slate-400">Looking…</div>';
    const { data, error } = await db().from('shared_do_records')
      .select('do_number, al_number, delivery_date, status, remark, total_qty, plot_1, qty_1, batch_1, plot_2, qty_2, batch_2, plot_3, qty_3, batch_3, plot_4, qty_4, batch_4, plot_5, qty_5, batch_5')
      .ilike('do_number', dn).limit(1);
    if (error) { out.innerHTML = `<div class="rn-err">Could not read the DO: ${esc(error.message)}</div>`; return; }
    const d = (data || [])[0];
    if (!d) { out.innerHTML = `<div class="rn-err">No DO ${esc(dn)} found.</div>`; return; }
    if (d.status === 'Cancelled' || String(d.remark || '').includes('[CANCELLED]')) {
      out.innerHTML = `<div class="rn-err">${esc(d.do_number)} is cancelled. Nothing went out on it to return.</div>`; return;
    }
    const existing = notes.find(n => RN().doKey(n.do_number) === RN().doKey(d.do_number));
    if (existing) {
      out.innerHTML = `<div class="rn-err">${esc(d.do_number)} already has Return Note ${esc(existing.rn_number)}. One DO can have only one Return Note.</div>`; return;
    }
    let customer = '';
    if (d.al_number) {
      const { data: al } = await db().from('shared_al_orders').select('customer_name').eq('al_number', d.al_number).maybeSingle();
      customer = (al && al.customer_name) || '';
    }
    if (!customer) customer = String(d.remark || '').split('|')[0].trim();
    const lines = doLines(d);
    if (!lines.length) { out.innerHTML = `<div class="rn-err">${esc(d.do_number)} has no lines with a quantity.</div>`; return; }
    draftDo = { d, customer, lines };
    out.innerHTML = `
      <div class="rounded-xl bg-slate-50 border border-slate-200 p-3 mb-3 text-[11px]">
        <div><b>${esc(d.do_number)}</b> · ${esc(fmtDay(d.delivery_date))} · AL ${esc(d.al_number || '-')}</div>
        <div>${esc(customer || '-')} · ${num(d.total_qty)} seedlings on the DO</div>
        <div class="mt-1 text-slate-500">Return Note number: <b>${esc(RN().rnNumber(d.do_number))}</b></div>
      </div>
      <label class="rn-lbl">How many came back, per DO line</label>
      <table class="cust-table mb-3"><thead><tr><th class="h-cust">Plot</th><th>Batch</th><th>On DO</th><th>Returned</th><th>Back onto</th></tr></thead>
      <tbody>${lines.map((l, i) => `<tr>
        <td class="t-cust">${esc(l.plot)}</td><td>${esc(l.batch)}</td><td>${num(l.qty)}</td>
        <td><input id="rn-q-${i}" type="number" min="0" max="${l.qty}" class="rn-in" style="width:90px" placeholder="0"></td>
        <td class="t-sub">${esc(l.plot)}</td></tr>`).join('')}</tbody></table>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
        <div><label class="rn-lbl">Return date</label><input id="rn-date" type="date" class="rn-in w-full" value="${today()}"></div>
        <div><label class="rn-lbl">Order Issue case (optional)</label><input id="rn-case" type="text" class="rn-in w-full" placeholder="e.g. MSG-DFF001"></div>
      </div>
      <label class="rn-lbl">Reason</label>
      <textarea id="rn-reason" class="rn-in w-full mb-3" rows="2" placeholder="Why the customer returned them"></textarea>
      <label class="rn-lbl">Photos (optional)</label>
      <input id="rn-photos" type="file" accept="image/*" multiple class="text-[11px] mb-3">
      <div id="rn-save-err"></div>
      <div class="flex justify-end gap-2">
        <button type="button" class="rn-btn" onclick="MJMReturnTab.close('rn-new-modal')">Cancel</button>
        <button type="button" id="rn-save" class="rn-btn rn-btn-go" onclick="MJMReturnTab.saveNew()">Save Return Note</button>
      </div>`;
  }

  async function uploadPhotos(rn) {
    const files = Array.from(document.getElementById('rn-photos')?.files || []);
    const urls = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const path = 'return_notes/' + rn + '_' + Date.now() + '_' + i + '.' + ext;
      const { error } = await db().storage.from('documents').upload(path, f, { upsert: false });
      if (error) continue;
      const { data } = db().storage.from('documents').getPublicUrl(path);
      if (data && data.publicUrl) urls.push(data.publicUrl);
    }
    return { urls, failed: files.length - urls.length };
  }

  let saving = false;
  async function saveNew() {
    if (refuseView()) return;
    if (saving || !draftDo) return;
    const err = document.getElementById('rn-save-err');
    const say = (m) => { err.innerHTML = `<div class="rn-err">${esc(m)}</div>`; };
    const lines = draftDo.lines.map((l, i) => ({ ...l, ret: Number(document.getElementById('rn-q-' + i)?.value) || 0 }));
    const bad = lines.find(l => l.ret < 0 || l.ret > l.qty || !Number.isInteger(l.ret));
    if (bad) { say(`${bad.plot} batch ${bad.batch}: returned must be a whole number from 0 to ${num(bad.qty)}.`); return; }
    const keep = lines.filter(l => l.ret > 0);
    if (!keep.length) { say('Key how many came back on at least one line.'); return; }
    const date = document.getElementById('rn-date')?.value || today();
    const reason = (document.getElementById('rn-reason')?.value || '').trim();
    if (!reason) { say('Write why the customer returned them.'); return; }
    const d = draftDo.d;
    const rn = RN().rnNumber(d.do_number);
    saving = true;
    const btn = document.getElementById('rn-save');
    if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
    try {
      const by = await who();
      const photos = await uploadPhotos(rn);
      const noteLines = keep.map(l => ({ plot: l.plot, batch: l.batch, nursery: nurseryOfPlot(l.plot), qty: l.ret }));
      const { error: nErr } = await db().from('shared_return_notes').insert({
        rn_number: rn, do_number: d.do_number, al_number: d.al_number || null,
        customer_name: draftDo.customer || null, return_date: date, reason,
        photo_urls: photos.urls, case_ref: (document.getElementById('rn-case')?.value || '').trim() || null,
        lines: noteLines, total_qty: noteLines.reduce((a, l) => a + l.qty, 0), created_by: by
      });
      if (nErr) {
        say(nErr.code === '23505' ? `${d.do_number} already has a Return Note. One DO can have only one.` : 'Not saved: ' + nErr.message);
        return;
      }
      const rows = noteLines.map(l => ({
        transaction_type: RN().TYPES.IN, plot_name: l.plot, nursery_name: l.nursery || null,
        batch_name: l.batch, quantity_change: l.qty, transaction_date: date,
        remark: RN().inRemark(rn, d.do_number, l.plot, date)
      }));
      const { error: lErr } = await db().from('shared_inventory_logs').insert(rows);
      if (lErr) {
        // No stock moved, so the note must not stand either.
        await db().from('shared_return_notes').delete().eq('rn_number', rn);
        say('Not saved, the stock could not be moved back: ' + lErr.message);
        return;
      }
      close('rn-new-modal');
      loaded = false;
      await render();
      if (photos.failed) alert(`${rn} is saved. ${photos.failed} photo(s) could not be uploaded.`);
    } finally {
      saving = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Save Return Note'; }
    }
  }

  // ── Review: Culling / Plot Reserved ──────────────────────────
  function reservedPlots(nursery, origPlot) {
    const nk = RN().nurseryKey(nursery);
    const list = plots.filter(p => isReplant(p.plot_name) && (!nk || RN().nurseryKey(p.nursery_name) === nk))
      .map(p => String(p.plot_name).trim());
    const parent = plotKey(origPlot) + '-R';
    return list.sort((a, b) => (plotKey(b) === parent) - (plotKey(a) === parent) || a.localeCompare(b, undefined, { numeric: true }));
  }

  function openDecide(rn) {
    if (refuseView()) return;
    const n = notes.find(x => x.rn_number === rn);
    if (!n) return;
    // A note is reviewed ONCE. After that only an admin changes it, row by
    // row, on the Plot Reserved / Culling list.
    if (RN().statusOf(rn, ledger).some(s => s.culled || s.movedQty)) {
      alert(rn + ' has already been reviewed. An Operation admin can edit or delete its rows on the Plot Reserved / Culling list.'); return;
    }
    const st = RN().statusOf(rn, ledger).filter(s => s.left > 0);
    if (!st.length) { alert(rn + ' has nothing left waiting review.'); return; }
    const origOf = (batch) => ((n.lines || []).find(l => String(l.batch).trim() === batch) || {}).plot || '';
    deciding = { n, st };
    modal('rn-decide-modal', `
      <div class="flex items-center justify-between mb-1">
        <div class="text-sm font-black text-slate-800 uppercase tracking-widest">Review ${esc(rn)}</div>
        <button type="button" class="text-slate-400 text-xl leading-none" onclick="MJMReturnTab.close('rn-decide-modal')">&times;</button>
      </div>
      <div class="text-[11px] text-slate-500 mb-3">${esc(n.customer_name || '')} · ${esc(n.do_number)}. You may split a line.</div>
      <table class="cust-table mb-3" id="rn-d-table"><thead><tr><th>Batch</th><th>Waiting</th><th>Culling</th><th>Plot Reserved</th><th class="h-cust rn-pcol" hidden>Reserved plot</th></tr></thead>
      <tbody>${st.map((s, i) => {
        const opts = reservedPlots(placeNursery(s.hold), RN().isHold(s.hold) ? origOf(s.batch) : s.hold);
        return `<tr><td>${esc(s.batch)}<div class="t-sub">${esc(s.hold)}</div></td><td><b>${num(s.left)}</b></td>
          <td><input id="rn-c-${i}" type="number" min="0" max="${s.left}" class="rn-in" style="width:80px" placeholder="0"></td>
          <td><input id="rn-t-${i}" type="number" min="0" max="${s.left}" class="rn-in" style="width:80px" placeholder="0" oninput="MJMReturnTab.showPlotPick()"></td>
          <td class="rn-pcol" id="rn-pc-${i}" hidden>${opts.length ? `<select id="rn-p-${i}" class="rn-in">${opts.map(p => `<option>${esc(p)}</option>`).join('')}</select>`
            : '<span class="t-sub">No -R plot in this nursery. Add one in System Settings.</span>'}</td></tr>`;
      }).join('')}</tbody></table>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
        <div><label class="rn-lbl">Date</label><input id="rn-d-date" type="date" class="rn-in w-full" value="${today()}"></div>
        <div><label class="rn-lbl">Remark (optional)</label><input id="rn-d-note" type="text" class="rn-in w-full"></div>
      </div>
      <div id="rn-d-err"></div>
      <div class="flex justify-end gap-2">
        <button type="button" class="rn-btn" onclick="MJMReturnTab.close('rn-decide-modal')">Cancel</button>
        <button type="button" id="rn-d-save" class="rn-btn rn-btn-go" onclick="MJMReturnTab.saveDecide()">Save</button>
      </div>`);
  }

  // The reserved plot is asked only of a line with a Plot Reserved quantity
  // keyed. With none keyed the column is not drawn at all.
  function showPlotPick() {
    if (!deciding) return;
    const on = deciding.st.map((s, i) => (Number(document.getElementById('rn-t-' + i)?.value) || 0) > 0);
    const any = on.some(Boolean);
    const head = document.querySelector('#rn-d-table th.rn-pcol');
    if (head) head.hidden = !any;
    on.forEach((o, i) => {
      const cell = document.getElementById('rn-pc-' + i);
      if (!cell) return;
      cell.hidden = !any;                          // the column is there or not
      cell.style.visibility = o ? '' : 'hidden';   // a line with none keyed has no pick
    });
  }

  async function saveDecide() {
    if (refuseView()) return;
    if (saving || !deciding) return;
    const err = document.getElementById('rn-d-err');
    const say = (m) => { err.innerHTML = `<div class="rn-err">${esc(m)}</div>`; };
    const date = document.getElementById('rn-d-date')?.value || today();
    const note = (document.getElementById('rn-d-note')?.value || '').trim();
    const rn = deciding.n.rn_number;
    const rows = [];
    for (let i = 0; i < deciding.st.length; i++) {
      const s = deciding.st[i];
      const c = Number(document.getElementById('rn-c-' + i)?.value) || 0;
      const t = Number(document.getElementById('rn-t-' + i)?.value) || 0;
      if (c < 0 || t < 0 || !Number.isInteger(c) || !Number.isInteger(t)) { say(`Batch ${s.batch}: whole numbers only.`); return; }
      if (c + t > s.left) { say(`Batch ${s.batch}: ${num(c + t)} is more than the ${num(s.left)} waiting review.`); return; }
      const nursery = placeNursery(s.hold);
      if (c) rows.push({ transaction_type: RN().TYPES.CULLED, plot_name: s.hold, nursery_name: nursery || null,
        batch_name: s.batch, quantity_change: c, transaction_date: date, remark: RN().culledRemark(rn, date, note) });
      if (t) {
        const to = document.getElementById('rn-p-' + i)?.value;
        if (!to) { say(`Batch ${s.batch}: there is no reserved (-R) plot to move it to.`); return; }
        rows.push({ transaction_type: RN().TYPES.TRANSFER, plot_name: to, nursery_name: nurseryOfPlot(to) || nursery || null,
          batch_name: s.batch, quantity_change: t, transaction_date: date, remark: RN().transferRemark(rn, s.hold, to, t, date, note) });
      }
    }
    if (!rows.length) { say('Key a quantity to cull or to move.'); return; }
    saving = true;
    try {
      const { error } = await db().from('shared_inventory_logs').insert(rows);
      if (error) { say('Not saved: ' + error.message); return; }
      close('rn-decide-modal');
      loaded = false;
      await render();
    } finally { saving = false; }
  }

  // ── A reviewed row: Approve (locks it), Unlock, Edit. Operation admin only,
  // asked again here because a button drawn earlier is still on the screen.
  const outRow = (id) => ledger.find(l => l.id === id &&
    (l.transaction_type === RN().TYPES.CULLED || l.transaction_type === RN().TYPES.TRANSFER));
  function refuseNotAdmin() {
    if (refuseView()) return true;
    if (isAdmin()) return false;
    alert('Only an Operation admin can approve, unlock or edit a reviewed return.');
    return true;
  }
  async function writeRemark(id, remark) {
    const { data, error } = await db().from('shared_inventory_logs').update({ remark }).eq('id', id).select('id');
    if (error || !(data || []).length) { alert('Not saved' + (error ? ': ' + error.message : '.')); return false; }
    loaded = false; await render(); return true;
  }
  // A review is approved ONCE: approving any of its rows approves every row
  // that Return Note review wrote, and Unlock opens them all again.
  const reviewRows = (rn) => ledger.filter(x => RN().rnOf(x.remark) === rn &&
    (x.transaction_type === RN().TYPES.CULLED || x.transaction_type === RN().TYPES.TRANSFER));
  async function writeRemarks(list) {
    for (const [id, remark] of list) {
      const { data, error } = await db().from('shared_inventory_logs').update({ remark }).eq('id', id).select('id');
      if (error || !(data || []).length) { alert('Not saved' + (error ? ': ' + error.message : '.')); break; }
    }
    loaded = false; await render();
  }
  async function approveOut(id) {
    if (refuseNotAdmin()) return;
    const l = outRow(id); if (!l) return;
    const rn = RN().rnOf(l.remark);
    const by = await who(), day = today();
    const todo = reviewRows(rn).filter(x => !RN().approvalOf(x.remark)).map(x => [x.id, RN().withApproval(x.remark, by, day)]);
    if (todo.length) await writeRemarks(todo);
  }
  async function unlockOut(id) {
    if (refuseNotAdmin()) return;
    const l = outRow(id); if (!l) return;
    const rn = RN().rnOf(l.remark);
    if (!confirm(`Unlock the review of ${rn}? Its rows can then be edited, and need approving again.`)) return;
    const todo = reviewRows(rn).filter(x => RN().approvalOf(x.remark)).map(x => [x.id, RN().withoutApproval(x.remark)]);
    if (todo.length) await writeRemarks(todo);
  }

  // Delete a reviewed row: the seedlings go back to waiting review. Admin
  // only, and never an approved row (unlock it first).
  async function deleteOut(id) {
    if (refuseNotAdmin()) return;
    const l = outRow(id); if (!l) return;
    if (RN().approvalOf(l.remark)) { alert('This row is approved. Unlock it first.'); return; }
    const what = l.transaction_type === RN().TYPES.CULLED ? 'Culling' : 'Plot Reserved to ' + l.plot_name;
    if (!confirm(`Delete this ${what} row of ${num(Math.abs(Number(l.quantity_change) || 0))}? The seedlings go back to waiting review.`)) return;
    const { data, error } = await db().from('shared_inventory_logs').delete().eq('id', id).select('id');
    if (error || !(data || []).length) { alert('Not deleted' + (error ? ': ' + error.message : '.')); return; }
    loaded = false; await render();
  }

  let editing = null;
  function editOut(id) {
    if (refuseNotAdmin()) return;
    const l = outRow(id); if (!l) return;
    if (RN().approvalOf(l.remark)) { alert('This row is approved. Unlock it first.'); return; }
    const rn = RN().rnOf(l.remark);
    const cull = l.transaction_type === RN().TYPES.CULLED;
    const from = cull ? l.plot_name : ((String(l.remark || '').match(/From:\s*\[([^\]|]+)\|/) || [])[1] || '');
    const q = Math.abs(Number(l.quantity_change) || 0);
    const line = RN().statusOf(rn, ledger).find(s => String(s.batch) === String(l.batch_name || '').trim() &&
      String(s.hold).toUpperCase() === String(from).toUpperCase());
    const max = q + Math.max(0, line ? line.left : 0);
    const opts = reservedPlots(placeNursery(from), RN().isHold(from) ? '' : from);
    const note = ((String(l.remark || '').match(/Date:\s*\d{4}-\d{2}-\d{2}\.\s*(.*)$/) || [])[1] || '').trim();
    editing = { l, rn, from, max };
    modal('rn-edit-modal', `
      <div class="flex items-center justify-between mb-1">
        <div class="text-sm font-black text-slate-800 uppercase tracking-widest">Edit ${esc(rn)}</div>
        <button type="button" class="text-slate-400 text-xl leading-none" onclick="MJMReturnTab.close('rn-edit-modal')">&times;</button>
      </div>
      <div class="text-[11px] text-slate-500 mb-3">Batch ${esc(l.batch_name)} · from ${esc(from)} · up to ${num(max)}. A quantity of 0 removes this row.</div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
        <div><label class="rn-lbl">Went to</label><select id="rn-e-kind" class="rn-in w-full" onchange="MJMReturnTab.editKind()">
          <option value="cull"${cull ? ' selected' : ''}>Culling</option><option value="move"${cull ? '' : ' selected'}>Plot Reserved</option></select></div>
        <div><label class="rn-lbl">Qty</label><input id="rn-e-qty" type="number" min="0" max="${max}" class="rn-in w-full" value="${q}"></div>
        <div id="rn-e-pwrap"${cull ? ' hidden' : ''}><label class="rn-lbl">Reserved plot</label>${opts.length
          ? `<select id="rn-e-plot" class="rn-in w-full">${opts.map(p => `<option${!cull && plotKey(p) === plotKey(l.plot_name) ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select>`
          : '<div class="t-sub">No -R plot in this nursery.</div>'}</div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
        <div><label class="rn-lbl">Date</label><input id="rn-e-date" type="date" class="rn-in w-full" value="${esc(String(l.transaction_date || today()).slice(0, 10))}"></div>
        <div><label class="rn-lbl">Remark (optional)</label><input id="rn-e-note" type="text" class="rn-in w-full" value="${esc(note)}"></div>
      </div>
      <div id="rn-e-err"></div>
      <div class="flex justify-end gap-2">
        <button type="button" class="rn-btn" onclick="MJMReturnTab.close('rn-edit-modal')">Cancel</button>
        <button type="button" class="rn-btn rn-btn-go" onclick="MJMReturnTab.saveEdit()">Save</button>
      </div>`);
  }
  function editKind() {
    const w = document.getElementById('rn-e-pwrap');
    if (w) w.hidden = document.getElementById('rn-e-kind')?.value !== 'move';
  }
  async function saveEdit() {
    if (refuseNotAdmin() || !editing || saving) return;
    const { l, rn, from, max } = editing;
    const err = document.getElementById('rn-e-err');
    const say = (m) => { err.innerHTML = `<div class="rn-err">${esc(m)}</div>`; };
    const q = Number(document.getElementById('rn-e-qty')?.value);
    if (!Number.isInteger(q) || q < 0) { say('Whole numbers only.'); return; }
    if (q > max) { say(`${num(q)} is more than the ${num(max)} this row can hold.`); return; }
    const date = document.getElementById('rn-e-date')?.value || today();
    const note = (document.getElementById('rn-e-note')?.value || '').trim();
    saving = true;
    try {
      if (q === 0) {
        if (!confirm('A quantity of 0 removes this row. The seedlings go back to waiting review.')) return;
        const { data, error } = await db().from('shared_inventory_logs').delete().eq('id', l.id).select('id');
        if (error || !(data || []).length) { say('Not removed' + (error ? ': ' + error.message : '.')); return; }
      } else {
        const move = document.getElementById('rn-e-kind')?.value === 'move';
        const nursery = placeNursery(from);
        let patch;
        if (move) {
          const to = document.getElementById('rn-e-plot')?.value;
          if (!to) { say('There is no reserved (-R) plot to move it to.'); return; }
          patch = { transaction_type: RN().TYPES.TRANSFER, plot_name: to, nursery_name: nurseryOfPlot(to) || nursery || null,
            quantity_change: q, transaction_date: date, remark: RN().transferRemark(rn, from, to, q, date, note) };
        } else {
          patch = { transaction_type: RN().TYPES.CULLED, plot_name: from, nursery_name: nursery || null,
            quantity_change: q, transaction_date: date, remark: RN().culledRemark(rn, date, note) };
        }
        const { data, error } = await db().from('shared_inventory_logs').update(patch).eq('id', l.id).select('id');
        if (error || !(data || []).length) { say('Not saved' + (error ? ': ' + error.message : '.')); return; }
      }
      close('rn-edit-modal');
      editing = null;
      loaded = false;
      await render();
    } finally { saving = false; }
  }

  async function remove(rn) {
    if (refuseView()) return;
    const st = RN().statusOf(rn, ledger);
    if (st.some(s => s.culled || s.movedQty)) { alert(rn + ' has been culled or moved, so it can no longer be deleted.'); return; }
    if (!confirm(`Delete ${rn}? The seedlings it put back come out of stock again, and the DO reads as sold in full.`)) return;
    const ids = ledger.filter(l => l.transaction_type === RN().TYPES.IN && RN().rnOf(l.remark) === rn.toUpperCase()).map(l => l.id);
    if (ids.length) {
      const { data: gone, error } = await db().from('shared_inventory_logs').delete().in('id', ids).select('id');
      if (error || (gone || []).length !== ids.length) { alert('Not deleted: the stock rows could not be removed. ' + (error ? error.message : '')); return; }
    }
    const { error: nErr } = await db().from('shared_return_notes').delete().eq('rn_number', rn);
    if (nErr) alert('The stock is out again but the note could not be deleted: ' + nErr.message);
    loaded = false;
    await render();
  }

  window.MJMReturnTab = { render, openNew, openOut, findDo, saveNew, openDecide, saveDecide, showPlotPick, approveOut, unlockOut, deleteOut, editOut, editKind, saveEdit, remove, close,
    reload: async () => { loaded = false; await render(); } };
})();
