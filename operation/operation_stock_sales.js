/* A Return Note row (its remark names an RN-) counts only once approved:
   approving stamps every row of the note. See shared/shared_return_notes.js. */
function _retApproved(r) {
    const rm = String((r && r.remark) || '');
    return !/RN:\s*RN-/i.test(rm) || /\[APPROVED by [^\]]+ on [^\]]+\]/.test(rm);
}
    const SUPABASE_URL = 'https://kibqjztozokohqmhqqqf.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_Eqa20kX-1ZsH4BC9xRmSbg_7iFcjPWo';
    const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

    // ── The Nursery Status Dashboard and Available for Sales cards are
    //    GONE, at the office's ask ("Remove Nursery status dashboard &
    //    available for sales") — loadNsd/renderNsdTab/updateGearing and
    //    the gearing slider went with the markup, because a function
    //    nothing calls is the half-removal this codebase has a rule
    //    about. The Capacity Heatmap and the Monthly Maturity Allocation
    //    below them are untouched.

    // ── The To-Do List (Unpaid / Credit) is GONE, at the office's ask
    //    ("Customer order monitoring - to do list, remove it"). Its Upload
    //    Invoice and Mark Paid actions went with it — their only door was a
    //    row of that list — and are not stranded: the Sales Web admin
    //    (MJMNursery-Sales-Web/public/admin-orders.js) issues credit invoices
    //    and marks them paid against the same salesweb_credit_invoices table.

    // ── Monthly Maturity Allocation ──────────────────────────────────────────
    let allMatGroups = [];
    let plotAllocations = {};
    let doUnmatchedLines = [];
    let activeMonthKey = null;
    let activeMonthKeys = [];
    let historyMonthKeys = [];
    // A tab before every month tab, not bucketed by month at all — see
    // loadMaturity()'s prGroups and renderMaturityTable()'s filter.
    const PR_TAB_KEY = '__pr__';

    function monthKey(d) { return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0'); }
    function monthLabel(k) {
        const [y, m] = k.split('-').map(Number);
        return new Date(y, m-1, 1).toLocaleString('en-MY', { month: 'short', year: 'numeric' });
    }

    /* WHEN a ledger row happened: the keyed date, else a date written into
       the remark, else the created_at it was saved with. The batch report
       saves most movement rows with NO transaction_date — the date the user
       keyed sits in the remark ("... Date: 2026-07-22") — so this page used
       to date those rows by their SAVE day: batch 264 went out to U12/U13
       on 22 Jul 2026 and was keyed in mid-September, so both plots matured
       onto the Jun 2027 tab while the Transplanting Report (which reads the
       remark) said Apr 2027, and the office could not find them where every
       other page pointed.

       SHARED RULE. operation_reports.html carries the same resolution as
       _logDate(), and the FC Portal as logDate() in
       src/modules/maintenance/transplantData.js (MJMElon/FC-Portal).
       Change one, change the others. */
    const RE_LOG_DATE = /(?:Cull)?Date:\s*(\d{4}-\d{2}-\d{2})/i;
    function logDate(l) {
        if (l.transaction_date) return String(l.transaction_date).slice(0, 10);
        const m = l.remark ? String(l.remark).match(RE_LOG_DATE) : null;
        if (m) return m[1];
        return l.created_at ? String(l.created_at).slice(0, 10) : null;
    }

    /* Supabase caps a single request at 1000 rows, and the ledger has grown
       past it. The newest Cull3_Transfer rows — the reserve plots the office
       made THIS month — were beyond the cap, so U6-R and U8-R stood on the
       Movement report (which pages, see operation_reports.html's own
       fetchAllRows) and were nowhere on the Plot-R tab here; the same cap
       was quietly shorting the month tabs' transplants and the DO
       deductions. Same helper, same .order('id') on every caller — a page
       walk without a stable order can skip or repeat rows between pages. */
    async function fetchAllRows(buildQuery, pageSize = 1000) {
        const all = [];
        for (let from = 0; ; from += pageSize) {
            const { data, error } = await buildQuery().range(from, from + pageSize - 1);
            if (error) return { data: null, error };
            all.push(...(data || []));
            if (!data || data.length < pageSize) break;
        }
        return { data: all, error: null };
    }

    async function loadMaturity() {
        try {
            const [transRes, prRes, cull3Res, plotsRes, allocRes, doRes, seedsRes, rowVerRes, tabVerRes] = await Promise.all([
                // 'Transplanted' only — Premium Care and D-Tone are holding
                // trays, not plots (same distinction operation_batch_detail.html's
                // own transplanted total and operation_reports.html's
                // transplantedMap already make). Pulling in
                // 'Transplanted_Premium'/'Transplanted_DoubleTone' here turned
                // every batch's Premium Care inflow into its own fake maturity
                // row — plot "PREMIUM CARE", a bogus 9-months-later maturity
                // date, a Plot Status dropdown and a customer-allocation slot
                // for a tray — and double-counted the qty once more when the
                // same seedlings later left the tray for a real plot.
                // remark rides along because the keyed date usually lives
                // there, not in transaction_date — see logDate() above.
                fetchAllRows(() => _supabase.from('shared_inventory_logs')
                    .select('batch_name,plot_name,breed_name,quantity_change,created_at,transaction_date,remark')
                    .eq('transaction_type', 'Transplanted')
                    .order('id', { ascending: true })),
                // P-R (reserve) plots — a Cull3_Transfer log is what actually
                // creates one (Batch Detail Tab 6's P-R Culling "Transferred"
                // figure is this same sum, grouped by the reserve plot it
                // landed in). Fed into the P-R tab below, not the month tabs.
                fetchAllRows(() => _supabase.from('shared_inventory_logs')
                    .select('batch_name,plot_name,breed_name,quantity_change,created_at,transaction_date,remark')
                    // A Return Note moved to a -R plot (Return_Transfer) lands
                    // here too: those seedlings are standing there to be sold.
                    .in('transaction_type', ['Cull3_Transfer', 'Return_Transfer'])
                    .order('id', { ascending: true }))
                    // A Return Note counts only once approved (shared_return_notes.js).
                    .then(r => (r && Array.isArray(r.data) ? Object.assign(r, { data: r.data.filter(_retApproved) }) : r)),
                // What Batch Detail's P-R Culling tab has actually culled off
                // each reserve plot — read, not recomputed: a plot's real
                // remaining balance is what's left standing (a batch report
                // question), not the flat 10%-culling estimate a fresh
                // transplant row uses below. Without this, a plot the batch
                // report already has at nought (fully culled, moved on, or
                // sold) kept showing a stale positive balance here.
                // remark rides along for the MONTH rows' gate below: the
                // drone qty (MapQty:) the batch report keys into the row.
                fetchAllRows(() => _supabase.from('shared_inventory_logs')
                    .select('batch_name,plot_name,quantity_change,remark')
                    .eq('transaction_type', '3rd_Culling')
                    .order('id', { ascending: true })),
                _supabase.from('shared_plots').select('plot_name,nursery_name'),
                _supabase.from('shared_plot_allocations').select('*').then(r => r, e => ({ data: [], error: e })),
                // Issued DOs are the official stock deduction: each carries up to
                // 5 "Nursery Collection Details" lines (plot_N / batch_N / qty_N).
                fetchAllRows(() => _supabase.from('shared_do_records')
                    .select('do_number, total_qty, status, remark, plot_1, qty_1, batch_1, plot_2, qty_2, batch_2, plot_3, qty_3, batch_3, plot_4, qty_4, batch_4, plot_5, qty_5, batch_5')
                    .order('id', { ascending: true }))
                    .then(r => r, e => ({ data: [], error: e })),
                // The batch's own breed, for rows saved without one. A
                // Transplanted row is sometimes saved before the breed was
                // keyed, and keying it later on the batch report (Tab 1's
                // "Breed Variety" = the Seeds_Received row) rewrites no old
                // transplant rows — so batch 260 read "—" here for ever,
                // however many times the batch report was corrected and the
                // page reloaded. Same fallback operation_reports.html uses;
                // its own comment names batch 260/U4. This read failing must
                // not take the table down — the breed column is worth losing,
                // the stock is not.
                fetchAllRows(() => _supabase.from('shared_inventory_logs')
                    .select('batch_name,breed_name,transaction_date,created_at')
                    .eq('transaction_type', 'Seeds_Received')
                    .order('id', { ascending: true }))
                    .then(r => r, e => ({ data: [], error: e })),
                // The two sign-off reads, for the month rows' culled gate —
                // the SAME two routes Life of Seedlings reads: a
                // Row_Verification keyed `cull_3::<rowKey>` in plot_name, or
                // one signature over the whole tab in
                // operation_batch_verifications. Either failing must not
                // take the table down — see the fail-open note at the gate.
                fetchAllRows(() => _supabase.from('shared_inventory_logs')
                    .select('batch_name,plot_name')
                    .eq('transaction_type', 'Row_Verification')
                    .order('id', { ascending: true }))
                    .then(r => r, e => ({ data: null, error: e })),
                _supabase.from('operation_batch_verifications')
                    .select('batch_name,stage')
                    .then(r => r, e => ({ data: null, error: e }))
            ]);

            // Newest reception row wins — a batch is meant to have exactly
            // one and some have many (see the duplicate receptions note in
            // CLAUDE.md). Ordered by id, so the last write stands.
            const batchBreed = {};
            // The batch's seed-in date, for the AGE under each Maturity
            // Date. Anchored on the KEYED transaction_date, the Batch
            // Record's own rule (processBatchLogic), created_at only where
            // nothing was keyed. Newest reception row wins, like the breed.
            const batchSeedIn = {};
            (seedsRes?.data || []).forEach(b => {
                if (b.batch_name && b.breed_name) batchBreed[b.batch_name] = b.breed_name;
                const d = b.transaction_date || b.created_at;
                if (b.batch_name && d) batchSeedIn[b.batch_name] = d;
            });

            const trans = transRes.data || [];
            const plots = plotsRes.data || [];
            // EVERY Cull3_Transfer flows to the Plot-R tab — the office's
            // rule: "If the batch in the plot has transfer data, pls flow
            // the data to my monthly maturity allocation tab named
            // plot-R". It used to be filtered to "-R"-suffixed names only,
            // which dropped the rare transfer that lands back on an
            // ordinary production plot (233's B9 → B4, 230's N2 → N1) off
            // every tab at once. The one case a destination CANNOT be a
            // row of its own is a plot where the SAME batch already has a
            // month row (230's N2 → N1, with 230 standing in N1 already) —
            // two rows on one batch+plot key would share one
            // shared_plot_allocations record and split the DO deductions
            // arbitrarily, so that transfer credits the month row instead
            // (transferredInByKey, read in buildRow).
            const allXfer = prRes.data || [];

            // Culled qty per plot, straight off Batch Detail's own
            // 3rd_Culling records — same batch+plot key as everything else
            // here (see groupRows below).
            const culledByKey = {};
            (cull3Res?.data || []).forEach(r => {
                const k = (r.batch_name||'') + '||' + (r.plot_name||'');
                culledByKey[k] = (culledByKey[k] || 0) + (r.quantity_change || 0);
            });
            // Qty a plot sent on to another plot — the reverse of
            // "Transferred". Batch Detail's Cull3_Transfer remark names
            // the source plot it left: "...From: [<plot>|<destType>] To:...".
            // A plot's OWN inbound rows (grouped below) don't carry this;
            // only an outbound move naming it as the source does. Built
            // over EVERY transfer: a month row's plot is a source too, and
            // what it sent to Plot-R comes off its balance exactly like a
            // sale does — the seedlings are standing on the Plot-R tab
            // now, and counting them in both places sold the same
            // seedlings twice.
            const movedOutByKey = {};
            allXfer.forEach(r => {
                const m = r.remark ? r.remark.match(/From:\s*\[([^|\]]+)\|/) : null;
                if (!m) return;
                const sourcePlot = m[1].trim();
                if (!sourcePlot) return;
                const k = (r.batch_name||'') + '||' + sourcePlot;
                movedOutByKey[k] = (movedOutByKey[k] || 0) + (r.quantity_change || 0);
            });

            const plotNurseryMap = {};
            const prefixNurseryMap = {};
            const looksLikePlotCode = s => typeof s === 'string' && /^[A-Za-z]+\d+$/.test(s.trim());
            plots.forEach(p => {
                if (!p.plot_name || !p.nursery_name) return;
                if (looksLikePlotCode(p.nursery_name)) return;
                plotNurseryMap[p.plot_name] = p.nursery_name;
                const prefix = (p.plot_name.match(/^[A-Za-z]+/) || [])[0];
                if (prefix) prefixNurseryMap[prefix] = p.nursery_name;
            });
            const resolveLocation = plot => {
                if (!plot) return '—';
                if (plotNurseryMap[plot]) return plotNurseryMap[plot];
                const prefix = (plot.match(/^[A-Za-z]+/) || [])[0];
                return prefix && prefixNurseryMap[prefix] ? prefixNurseryMap[prefix] : '—';
            };

            // Groups by the batch+plot key shared_plot_allocations itself is
            // keyed and upserted on ('batch_name,plot_name') — so a P-R row
            // below reuses the exact same Plot Status / DO Deducted /
            // Customer Allocation machinery as a real transplant row with no
            // extra plumbing, as long as it groups the same way. A "-R" plot
            // is never a Transplanted destination (see prGroups below), so
            // the two never collide on the same key.
            const groupRows = (list, tag) => {
                const groups = {};
                list.forEach(l => {
                    const effDate = logDate(l);
                    const k = (l.batch_name||'') + '||' + (l.plot_name||'');
                    if (!groups[k]) groups[k] = {
                        batch: l.batch_name, plot: l.plot_name, breed: l.breed_name,
                        qty: 0, firstDate: effDate
                    };
                    groups[k].qty += (l.quantity_change || 0);
                    if (effDate < groups[k].firstDate) groups[k].firstDate = effDate;
                    if (!groups[k].breed && l.breed_name) groups[k].breed = l.breed_name;
                });
                return Object.entries(groups).map(([k, g]) => {
                    const t = new Date(g.firstDate);
                    // A P-R row is stock that already went through 2nd/3rd
                    // culling — it isn't still growing toward a forecast
                    // maturity date, so unlike a fresh transplant it gets no
                    // +9-months offset. "Maturity Date" for one of these rows
                    // reads as the date it arrived in the reserve plot.
                    const matureDate = tag === 'pr' ? t : (() => { const m = new Date(t); m.setMonth(m.getMonth() + 9); return m; })();
                    // The 10% estimate is for a fresh transplant with no
                    // culling report yet. A P-R row skips it — "After 10%
                    // Culling" carries the qty transferred straight through
                    // unreduced, and everything that actually left the plot
                    // (culled, moved on, or sold) comes off in DO Deducted
                    // below instead, so Plot Balance still nets against the
                    // real qty transferred, not an estimate.
                    const afterCulling = tag === 'pr' ? g.qty : Math.round(g.qty * 0.9);
                    return {
                        key: k,
                        batch: g.batch,
                        plot: g.plot,
                        // The row's own breed first, else the batch's — see
                        // the Seeds_Received read above (batch 260).
                        breed: g.breed || batchBreed[g.batch] || '—',
                        seedIn: batchSeedIn[g.batch] || null,
                        location: resolveLocation(g.plot),
                        qty: g.qty,
                        afterCulling,
                        doDeducted: 0,
                        transplantDate: t,
                        matureDate,
                        isPR: tag === 'pr'
                    };
                });
            };

            // Dated by logDate() — the keyed date (usually inside the
            // remark), with created_at only the fallback for rows saved
            // without any date at all.
            const matRows = groupRows(trans, 'main');
            // The transfers split two ways on the month rows' own keys —
            // see the note at allXfer above.
            const matKeys = new Set(matRows.map(g => g.key));
            const transferredInByKey = {};
            const prTrans = [];
            allXfer.forEach(l => {
                const k = (l.batch_name||'') + '||' + (l.plot_name||'');
                if (matKeys.has(k)) transferredInByKey[k] = (transferredInByKey[k] || 0) + (l.quantity_change || 0);
                else prTrans.push(l);
            });
            const prRows  = groupRows(prTrans, 'pr');
            // A Plot-R row's Maturity Date is the BATCH's — the office's
            // rule: "show the maturity date (based on what batch)". The
            // batch's earliest month-row maturity stands for it (one batch
            // can mature across months; the earliest is when its stock
            // starts being sellable, which is the question this column
            // answers). A batch with no month row at all keeps the
            // transfer-arrival date groupRows gave it — better a real date
            // than a blank.
            const batchMature = {};
            matRows.forEach(g => {
                if (!batchMature[g.batch] || g.matureDate < batchMature[g.batch]) batchMature[g.batch] = g.matureDate;
            });
            prRows.forEach(g => { if (batchMature[g.batch]) g.matureDate = batchMature[g.batch]; });
            allMatGroups  = matRows.concat(prRows);

            applyDoDeductions(allMatGroups, doRes?.data || []);

            // The 3rd culling keyed on the batch report, matched per
            // batch+plot — the office's rule over five messages: a culled
            // plot reads 0 and Culled ("system auto detect and set"), a
            // "partially culled plot keep the reduced balance instead", the
            // match is "based on the plot and batch... If not, you have to
            // keep the balance", 0 appears only once the "batch report 3rd
            // culling being keyed in", and — the gate — "Only got the drone
            // qty in the report and the line being verify, my table only
            // show culled with qty 0". So a 3rd_Culling line counts here
            // only when BOTH hold:
            //   - its remark carries the drone qty the report keys
            //     (MapQty:), and
            //   - the line is signed off — a Row_Verification under
            //     `cull_3::<rowKey>` (rowKey starts with the plot; see
            //     rowsAllSigned in operation_batch_detail.html and
            //     _losVerKey in operation_reports.html, the two readers
            //     this must agree with), or one signature over the whole
            //     tab in operation_batch_verifications.
            // A culling keyed and not yet gated through LEAVES THE BALANCE
            // ALONE — zero never appears from a guess — and buildRow's
            // hover names what it is waiting for (culledPending), because a
            // balance that reads high with nothing saying why is the silent
            // screen this codebase keeps paying for.
            //
            // FAIL OPEN, the Life of Seedlings way: if the Row_Verification
            // read failed (data null, not merely empty), the verification
            // half of the gate is waived rather than every culled plot
            // springing back to a stale positive balance — a check that
            // cannot run must not move the report. The MapQty half reads
            // off the same cull3 rows the figures do, so it has no separate
            // read to fail. Stamped on MONTH rows AND Plot-R rows alike —
            // the office asked the same question of the transfer tab ("If
            // the batch report for that transfer data has been keyed in
            // the drone amount or being verified for the line in the part
            // of 3rd culling, the ... line will become Culled"), so a
            // Plot-R plot's own P-R Culling goes through the same gate and
            // its row reads 0 / CULLED the same way, instead of vanishing
            // into a collapsed History the moment its figures netted out.
            const verOK = !(rowVerRes && rowVerRes.error);
            const cullRowSigned = new Set();
            const cullTabSigned = new Set();
            (rowVerRes?.data || []).forEach(v => {
                const key = String(v.plot_name || '');
                if (!key.startsWith('cull_3::')) return;
                const rest = key.slice('cull_3::'.length);
                const bar  = rest.indexOf('|');
                const head = (bar < 0 ? rest : rest.slice(0, bar)).trim().toUpperCase();
                if (head) cullRowSigned.add((v.batch_name || '') + '::' + head);
            });
            (tabVerRes?.data || []).forEach(v => {
                if (v && v.stage === 'cull_3') cullTabSigned.add(v.batch_name || '');
            });
            const culledCountedByKey = {};
            (cull3Res?.data || []).forEach(r => {
                if (!/MapQty:\s*\d/i.test(r.remark || '')) return;
                const batch = r.batch_name || '';
                const plotU = String(r.plot_name || '').trim().toUpperCase();
                const signed = cullTabSigned.has(batch) || cullRowSigned.has(batch + '::' + plotU);
                if (verOK && !signed) return;
                const k = batch + '||' + (r.plot_name || '');
                culledCountedByKey[k] = (culledCountedByKey[k] || 0) + (r.quantity_change || 0);
            });
            matRows.concat(prRows).forEach(g => {
                g.culledQty     = culledCountedByKey[g.key] || 0;
                g.culledPending = Math.max(0, (culledByKey[g.key] || 0) - g.culledQty);
                // What a 3rd-culling transfer moved OFF this plot (it is
                // standing in its own Plot-R row now) and, rarely, INTO a
                // plot the same batch already stands in (month rows only —
                // transferredInByKey is keyed on their keys, so a Plot-R
                // row reads 0 here, its inflow already being its qty).
                // Ungated, like a DO: a Cull3_Transfer is Tab 6's own
                // deliberate record of seedlings moving, not a count
                // waiting on a drone — the gate above is about the culled
                // figure alone. This is what lets a plot whose 3rd culling
                // IS gated through read Culled even though it also has
                // transfer data: the transferred remainder used to sit on
                // the balance for ever and hold the row above nought.
                g.transferredOut = movedOutByKey[g.key] || 0;
                g.transferredIn  = transferredInByKey[g.key] || 0;
            });

            plotAllocations = {};
            (allocRes?.data || []).forEach(a => {
                const k = (a.batch_name||'') + '||' + (a.plot_name||'');
                plotAllocations[k] = {
                    plot_status: a.plot_status || 'no_status',
                    reserved_for: a.reserved_for || '',
                    reserved_qty: a.reserved_qty || 0,
                    premium: !!a.premium,
                    // The office lock (RUN_ME_maturity_lock_and_waiting_list.sql).
                    // A database without the columns answers undefined, which
                    // is "nobody has locked it" — every row stays as it was.
                    locked: !!a.locked,
                    locked_by: a.locked_by || '',
                    locked_at: a.locked_at || null
                };
            });

            const now = new Date();
            const curKey = monthKey(now);
            // matRows only — a P-R row's matureDate is a transfer date, not a
            // forecast, and doesn't belong bucketed into a month tab.
            const monthsWithData = new Set(matRows.map(g => monthKey(g.matureDate)));

            activeMonthKeys = [...monthsWithData].filter(k => k >= curKey).sort();
            historyMonthKeys = [...monthsWithData].filter(k => k < curKey).sort().reverse();

            if (!activeMonthKeys.includes(curKey)) activeMonthKeys.unshift(curKey);

            activeMonthKey = monthsWithData.has(curKey) ? curKey : (activeMonthKeys[0] || curKey);

            renderMonthTabs();
            renderMaturityTable();
        } catch(e) {
            console.warn('Maturity load error:', e);
            document.getElementById('maturity-rows').innerHTML = `<tr><td colspan="${matColCount()}" class="text-center py-8 text-[10px] text-red-500 font-bold uppercase tracking-widest">Failed to load maturity data</td></tr>`;
        }
    }

    function renderMonthTabs() {
        const now = new Date();
        const curKey = monthKey(now);
        const tabsEl = document.getElementById('month-tabs');
        tabsEl.innerHTML = '';

        // Before every month tab — reserve plots (Batch Detail's P-R
        // Culling), not bucketed by month.
        const prBtn = document.createElement('button');
        prBtn.type = 'button';
        prBtn.className = 'month-tab' + (activeMonthKey === PR_TAB_KEY ? ' active' : '');
        prBtn.innerText = 'Plot-R';
        prBtn.title = 'Every plot a 3rd-culling transfer moved stock into (Batch Detail’s P-R Culling), statuses and balances like a month tab';
        prBtn.onclick = () => { activeMonthKey = PR_TAB_KEY; closeHistoryMenu(); renderMonthTabs(); renderMaturityTable(); renderActiveBanner(); };
        tabsEl.appendChild(prBtn);

        activeMonthKeys.forEach(k => {
            const isCurrent = k === curKey;
            const btn = document.createElement('button');
            btn.className = 'month-tab' + (k === activeMonthKey ? ' active' : '') + (isCurrent ? ' is-current' : '');
            btn.innerText = monthLabel(k) + (isCurrent ? ' · now' : '');
            btn.onclick = () => { activeMonthKey = k; closeHistoryMenu(); renderMonthTabs(); renderMaturityTable(); renderActiveBanner(); };
            tabsEl.appendChild(btn);
        });

        const menu = document.getElementById('history-menu');
        document.getElementById('history-count').innerText = historyMonthKeys.length;
        if (!historyMonthKeys.length) {
            menu.innerHTML = '<div class="text-[10px] text-slate-400 font-bold uppercase tracking-widest text-center py-3">No past records</div>';
        } else {
            menu.innerHTML = historyMonthKeys.map(k => `
                <button onclick="selectHistoryMonth('${k}')" class="w-full text-left text-[11px] font-bold text-slate-700 hover:bg-slate-50 rounded-lg px-3 py-2 flex justify-between items-center ${k === activeMonthKey ? 'bg-amber-50 text-amber-800' : ''}">
                    <span>${monthLabel(k)}</span>
                    <span class="text-[9px] text-slate-400 uppercase tracking-widest">history</span>
                </button>
            `).join('');
        }

        renderActiveBanner();
    }

    function renderActiveBanner() {
        const banner = document.getElementById('active-month-banner');
        if (activeMonthKey === PR_TAB_KEY) {
            banner.classList.remove('hidden');
            banner.innerHTML = `🪴 Viewing <span class="font-black uppercase tracking-widest">Plot-R</span> — every plot a 3rd-culling transfer moved stock into, balance = qty transferred − DO deducted (less its own culls and onward moves), same statuses as a month tab, not bucketed by month`;
        } else if (historyMonthKeys.includes(activeMonthKey)) {
            banner.classList.remove('hidden');
            banner.innerHTML = `🕘 Viewing <span class="font-black uppercase tracking-widest">history</span> — ${monthLabel(activeMonthKey)} (already matured & past)`;
        } else {
            banner.classList.add('hidden');
        }
    }

    function selectHistoryMonth(k) {
        activeMonthKey = k;
        closeHistoryMenu();
        renderMonthTabs();
        renderMaturityTable();
    }

    function toggleHistoryMenu() {
        const menu = document.getElementById('history-menu');
        menu.classList.toggle('hidden');
        if (!menu.classList.contains('hidden')) {
            setTimeout(() => {
                document.addEventListener('click', closeHistoryOnOutside, { once: true });
            }, 0);
        }
    }
    function closeHistoryMenu() {
        document.getElementById('history-menu').classList.add('hidden');
    }
    function closeHistoryOnOutside(e) {
        const menu = document.getElementById('history-menu');
        const btn  = document.getElementById('history-btn');
        if (!menu.contains(e.target) && !btn.contains(e.target)) closeHistoryMenu();
        else document.addEventListener('click', closeHistoryOnOutside, { once: true });
    }

    // ── DO-based stock deduction ─────────────────────────────────────────────
    // Every issued DO's "Nursery Collection Details" lines (plot_N / batch_N /
    // qty_N) are the official record of stock leaving a plot. Names are read
    // forgivingly, same as Batch Detail Tab 6 and the Summary report:
    //   • batch "239." / " 239" → 239 (punctuation & spaces dropped)
    //   • batch "232 (B13)" → 232      (origin-plot suffix dropped)
    //   • plot  "U15 (UPB PREMIER HYBRID)" → U15 (label/breed suffix dropped)
    //   • qty blank on the ONLY filled line → fall back to the DO's total qty
    /* A batch key is the batch NUMBER and stops there. A collection line names
       the plot the seedlings came from in brackets — "232 (B13)" — and keeping
       it made the key "232B13", which matches no row: the quantity was never
       deducted and the line landed in doUnmatchedLines instead.

       SHARED RULE — the same normaliser lives in
       operation/operation_batch_detail.html (Tab 6's Sales). Change one,
       change the other. */
    const _normBatchKey = v => String(v == null ? '' : v).trim().toUpperCase()
                              .replace(/^BATCH\s*:?\s*/, '')   // drop a "Batch: " prefix
                              .split(/[\s(,\[]/)[0].replace(/[^0-9A-Z]/g, '');
    /* …and a plot key carries no punctuation either. A reserved plot is
       "U15-R" in Settings and "U15R" on the delivery note somebody keyed in a
       hurry, and treating those as two places lost the sale off the plot it
       actually left. "U15" is still its own key — the R is the distinction,
       the hyphen is not. Both sides of the match run through this, so they
       cannot disagree about it.

       SHARED RULE — the same normaliser lives in
       operation/operation_batch_detail.html (Tab 6's Sales). Change one,
       change the other. */
    const _normPlotKey  = v => String(v == null ? '' : v).trim().toUpperCase()
                                  .replace(/^PLOT\s*:?\s*/, '')
                                  .split(/[\s(,\[]/)[0].replace(/[^0-9A-Z]/g, '');

    // Mutates each group: g.doDeducted = qty issued via DOs for that batch+plot.
    // DO lines that match no row are collected into doUnmatchedLines so no
    // quantity silently disappears (wrong/missing batch, unknown plot, …).
    function applyDoDeductions(groups, doRecords) {
        doUnmatchedLines = [];

        // Index rows by normalized batch+plot. If two raw names normalize to
        // the same key, deduct into the earliest-maturing row (deterministic).
        const groupByNorm = {};
        groups.forEach(g => {
            const nk = _normBatchKey(g.batch) + '||' + _normPlotKey(g.plot);
            if (!groupByNorm[nk] || g.transplantDate < groupByNorm[nk].transplantDate) groupByNorm[nk] = g;
        });

        (doRecords || []).forEach(d => {
            if (d.status === 'Cancelled' || (d.remark && d.remark.includes('[CANCELLED]'))) return;
            let filled = 0;
            for (let i = 1; i <= 5; i++) if (_normPlotKey(d[`plot_${i}`])) filled++;
            for (let i = 1; i <= 5; i++) {
                const plotKey = _normPlotKey(d[`plot_${i}`]);
                if (!plotKey) continue;
                let qty = Number(d[`qty_${i}`] || 0);
                if (!qty && filled === 1) qty = Number(d.total_qty || 0); // single-line DO
                if (!qty) continue;
                const target = groupByNorm[_normBatchKey(d[`batch_${i}`]) + '||' + plotKey];
                if (target) {
                    target.doDeducted += qty;
                } else {
                    doUnmatchedLines.push({
                        do_number: d.do_number || '—',
                        plot: String(d[`plot_${i}`] || '').trim(),
                        batch: String(d[`batch_${i}`] || '').trim(),
                        qty
                    });
                }
            }
        });
    }

    function renderDoUnmatched() {
        const el = document.getElementById('maturity-unmatched');
        if (!el) return;
        if (!doUnmatchedLines.length) { el.classList.add('hidden'); el.innerHTML = ''; return; }
        const totalQty = doUnmatchedLines.reduce((s, u) => s + u.qty, 0);
        const shown = doUnmatchedLines.slice(0, 5)
            .map(u => `DO ${escapeHtml(u.do_number)} (${escapeHtml(u.plot || '?')} / ${escapeHtml(u.batch || 'no batch')}: ${u.qty.toLocaleString()})`)
            .join(', ');
        const more = doUnmatchedLines.length > 5 ? ` and ${doUnmatchedLines.length - 5} more` : '';
        el.innerHTML = `⚠ ${doUnmatchedLines.length} DO line(s) totalling ${totalQty.toLocaleString()} seedlings don't match any row above — check the plot/batch keyed on the DO: ${shown}${more}`;
        el.classList.remove('hidden');
    }

    // THE KEYS DID NOT MOVE — only what a person reads. The office renamed
    // the four choices ("Pending - Open - Leftover - Closed. if the status
    // is no status will becoming Pending while if the status being
    // selected as finished, meaning it become Closed"), and the stored
    // values in shared_plot_allocations stay no_status/open/sisa/finished,
    // or every status the office ever picked would read as unset — the
    // same rule System Setting follows for its labels.
    const MAT_STATUS_MAP = {
        no_status: { label: 'Pending',  dot: 'bg-slate-400' },
        open:      { label: 'Open',     dot: 'bg-emerald-500' },
        sisa:      { label: 'Leftover', dot: 'bg-amber-500' },
        finished:  { label: 'Closed',   dot: 'bg-slate-500' },
        // Automatic only — never a menu choice. A plot at/under zero
        // balance reads Sold Out no matter what was picked before, and the
        // control locks: there's nothing left to allocate, so there's
        // nothing left to decide.
        sold_out:  { label: 'Sold Out',  dot: 'bg-white' },
        // Automatic too, and it wins over Sold Out: a plot whose keyed 3rd
        // culling covers what was left standing is done — the balance reads
        // 0 and the status is system-set (see buildRow). Never in the menu.
        culled:    { label: 'Culled',    dot: 'bg-white' }
    };

    // One dropdown in place of the status pill + native <select> combo —
    // same button/menu pattern as the History control above the table
    // (#history-btn / #history-menu), not the OS's own <select> list.
    function matStatusControl(key, status, locked) {
        const m = MAT_STATUS_MAP[status] || MAT_STATUS_MAP.no_status;
        if (locked) {
            const title = status === 'culled'
                ? 'A 3rd culling is recorded on this plot — balance reads 0 and the status is set by the system'
                : 'Sold out on the 10% culling estimate — status is automatic. Customers can still be reserved until Qty Transplanted − DO Deducted reaches 0';
            return `
                <span class="inline-flex items-center gap-1.5 text-[9px] font-black text-white ${status === 'sold_out' ? 'bg-slate-400 border-slate-400' : 'bg-red-600 border-red-600'} border rounded-lg px-2 py-1 uppercase tracking-widest" title="${title}">
                    <span class="w-2 h-2 rounded-full ${m.dot} shrink-0"></span>
                    <span>${m.label}</span>
                </span>`;
        }
        const opts = Object.entries(MAT_STATUS_MAP).filter(([value]) => value !== 'sold_out' && value !== 'culled').map(([value, o]) => `
            <button type="button" onclick="selectMatStatus(this,'${value}')" class="w-full text-left text-[11px] font-bold text-slate-700 hover:bg-slate-50 rounded-lg px-3 py-2 flex items-center gap-2 ${value === status ? 'bg-amber-50 text-amber-800' : ''}">
                <span class="w-2 h-2 rounded-full ${o.dot} shrink-0"></span><span>${o.label}</span>
            </button>`).join('');
        return `
            <div class="relative mat-status-wrap" data-allockey="${key}">
                <button type="button" onclick="toggleMatStatusMenu(this)" class="text-[9px] font-black text-slate-600 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 transition-colors flex items-center gap-1.5 shadow-sm uppercase tracking-widest">
                    <span class="w-2 h-2 rounded-full ${m.dot} shrink-0"></span>
                    <span>${m.label}</span>
                    <svg class="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M19 9l-7 7-7-7"/></svg>
                </button>
                <div class="mat-status-menu hidden w-36 bg-white rounded-xl border border-slate-200 shadow-xl z-30 p-1.5">${opts}</div>
            </div>`;
    }

    // Positioned fixed off the button's own rect, not absolute off the row —
    // the table body scrolls horizontally (.scroll-x-fade), and an
    // overflow-x:auto ancestor clips an absolutely-positioned descendant on
    // the y-axis too (setting one overflow axis computes the other to
    // 'auto' as well), which cut the menu off against the row below it.
    function toggleMatStatusMenu(btn) {
        const menu = btn.nextElementSibling;
        const opening = menu.classList.contains('hidden');
        document.querySelectorAll('.mat-status-menu').forEach(m => { if (m !== menu) m.classList.add('hidden'); });
        if (opening) {
            const rect = btn.getBoundingClientRect();
            menu.style.position = 'fixed';
            menu.style.left = rect.left + 'px';
            menu.style.top  = (rect.bottom + 4) + 'px';
        }
        menu.classList.toggle('hidden', !opening);
    }
    window.toggleMatStatusMenu = toggleMatStatusMenu;

    function selectMatStatus(optBtn, value) {
        const wrap = optBtn.closest('.mat-status-wrap');
        wrap.querySelector('.mat-status-menu').classList.add('hidden');
        updateAllocation({ dataset: { allockey: wrap.dataset.allockey, allocfield: 'plot_status' }, value });
    }
    window.selectMatStatus = selectMatStatus;

    document.addEventListener('click', (e) => {
        if (e.target.closest('.mat-status-wrap')) return;
        document.querySelectorAll('.mat-status-menu').forEach(m => m.classList.add('hidden'));
    });

    // Plot-R drops "Qty Transplanted"/"After 10% Culling" for "Qty
    // Transferred" with no estimate column — a transfer-in figure is
    // already real, not a forecast. Toggled by class + a couple of ids
    // rather than re-rendering the thead, so the row template below stays
    // one shape for every tab.
    /* ONE SHAPE FOR EVERY MONTH, AND THE TWO RIGHT-HAND GROUPS IN THE
       OFFICE'S ORDER. The widths are a colgroup on a fixed-layout table, so
       Production and Plot Status keep their width whichever month is open;
       Customers (drag here) has no width and takes what is left. The order
       of Plot Status and Customer Allocation is the office's — they drag
       one group heading onto the other — and it is remembered on this
       machine. Cells are MOVED, never re-rendered, so the row template
       stays one shape and every handler on a cell goes with it. */
    const MAT_GROUP_ORDER_KEY = 'mjm_mat_group_order';
    // PER CENT, not pixels — the office: "Monthly maturity allocation table
    // make it fix on the screen that we no need to drag left and right to
    // see the data". The table is 100% of its card with no minimum width,
    // so on a laptop every column is on screen at once.
    const MAT_COL_W = { prod: [10, 5, 6, 9, 7, 7], plot: [9.5, 7, 7], alloc: [null, 7, 8] };
    function matGroupOrder() {
        try { return localStorage.getItem(MAT_GROUP_ORDER_KEY) === 'alloc' ? 'alloc' : 'plot'; }
        catch (e) { return 'plot'; }
    }
    function applyMatLayout() {
        const table = document.querySelector('.mat-table');
        if (!table) return;
        const allocFirst = matGroupOrder() === 'alloc';
        table.classList.toggle('alloc-first', allocFirst);
        const isPR = table.classList.contains('pr-view');
        let cg = table.querySelector('colgroup.mat-cols');
        if (!cg) { cg = document.createElement('colgroup'); cg.className = 'mat-cols'; table.insertBefore(cg, table.firstChild); }
        // On Plot-R the After 10% Culling column is hidden; its width goes
        // to Breed, so a long breed name is not cut short beside empty room.
        const prod = MAT_COL_W.prod.filter((w, i) => !(isPR && i === 5)).map((w, i) => (isPR && i === 3) ? w + MAT_COL_W.prod[5] : w);
        const seq = allocFirst ? [...prod, ...MAT_COL_W.alloc, ...MAT_COL_W.plot] : [...prod, ...MAT_COL_W.plot, ...MAT_COL_W.alloc];
        cg.innerHTML = seq.map(w => w ? `<col style="width:${w}%">` : '<col>').join('');
        const gr = table.querySelector('thead tr.mat-group-row');
        const gp = gr && gr.querySelector('.mat-group-plot'), ga = gr && gr.querySelector('.mat-group-alloc');
        if (gp && ga) { if (allocFirst) gr.insertBefore(ga, gp); else gr.appendChild(ga); }
        table.querySelectorAll('thead tr:not(.mat-group-row), tbody tr, tfoot tr').forEach(tr => {
            const kids = [...tr.children];
            const p = kids.filter(c => c.classList.contains('col-plot'));
            const a = kids.filter(c => c.classList.contains('col-alloc'));
            if (p.length !== 3 || a.length !== 3) return;
            if (allocFirst) a.forEach(c => tr.insertBefore(c, p[0]));
            else p.forEach(c => tr.insertBefore(c, a[0]));
        });
        wireMatGroupDrag(table);
    }
    function setMatGroupOrder(order) {
        try { localStorage.setItem(MAT_GROUP_ORDER_KEY, order); } catch (e) {}
        applyMatLayout();
    }
    function wireMatGroupDrag(table) {
        table.querySelectorAll('.mat-group-drag').forEach(th => {
            if (th._matDragWired) return;
            th._matDragWired = true;
            th.addEventListener('dragstart', e => {
                e.dataTransfer.setData('text/x-mat-group', th.dataset.matGroup);
                e.dataTransfer.effectAllowed = 'move';
                th.classList.add('mat-group-dragging');
            });
            th.addEventListener('dragend', () => {
                table.querySelectorAll('.mat-group-drag').forEach(x => x.classList.remove('mat-group-dragging', 'mat-group-over'));
            });
            th.addEventListener('dragover', e => {
                if (![...e.dataTransfer.types].includes('text/x-mat-group')) return;
                e.preventDefault();
                th.classList.add('mat-group-over');
            });
            th.addEventListener('dragleave', () => th.classList.remove('mat-group-over'));
            th.addEventListener('drop', e => {
                const from = e.dataTransfer.getData('text/x-mat-group');
                th.classList.remove('mat-group-over');
                if (!from || from === th.dataset.matGroup) return;
                e.preventDefault();
                setMatGroupOrder(matGroupOrder() === 'alloc' ? 'plot' : 'alloc');
            });
        });
    }
    window.setMatGroupOrder = setMatGroupOrder;

    // How many columns a full-width row must span. Plot-R hides After 10%
    // Culling, so it has 11; a colspan of 12 there makes a fixed-layout
    // table grow an EMPTY twelfth column, which squeezed Customers and left
    // a blank band to the right of Plot Balance on the Plot-R tab.
    function matColCount() { return activeMonthKey === PR_TAB_KEY ? 11 : 12; }
    function updateMaturityHeaders() {
        const isPR = activeMonthKey === PR_TAB_KEY;
        const table = document.querySelector('.mat-table');
        if (table) table.classList.toggle('pr-view', isPR);
        // 6 production columns since the Location column came off (the
        // ALL / UNN1 / UNN2 / BNN buttons above the table answer it now),
        // one fewer again on Plot-R where After 10% Culling hides.
        const prodGroupTh = document.getElementById('mat-th-prod-group');
        if (prodGroupTh) prodGroupTh.colSpan = isPR ? 5 : 6;
        applyMatLayout();
        const qtyTh = document.getElementById('mat-th-qty');
        if (qtyTh) qtyTh.textContent = isPR ? 'Qty Transferred' : 'Qty Transplanted';
        // Both header lines are sticky and the second sticks BELOW the
        // first ("Freeze the ... production / plot status / customer
        // allocation that line, so if I scroll down see the below data, I
        // still know their title"). The offset is MEASURED off the real
        // group row rather than typed, so a font or padding change cannot
        // open a gap between the two frozen lines.
        const groupRow = table ? table.querySelector('thead tr.mat-group-row') : null;
        if (table && groupRow && groupRow.offsetHeight) {
            table.style.setProperty('--mat-group-h', groupRow.offsetHeight + 'px');
        }
    }

    // What the flow-back pass released this session — shown in a strip
    // under the table, because an allocation leaving a row with nothing
    // on screen saying so reads as data lost rather than a customer
    // waiting on the floating icon. Keyed by allocation id so a render
    // cannot say the same release twice.
    const _matReleasedNotes = new Map();
    let _matReleaseRetried = false;
    function renderMatReleased() {
        const el = document.getElementById('maturity-released');
        if (!el) return;
        const notes = [...new Set(_matReleasedNotes.values())];
        el.classList.toggle('hidden', !notes.length);
        el.innerHTML = notes.length
            ? '\u21a9 Flowed back to Allocate Orders — the plot balance no longer covers the reservation: ' + notes.map(escapeHtml).join(' \u00b7 ')
            : '';
    }

    // ── Production location filter — ALL / UNN1 / UNN2 / BNN ────────────────
    // The office took the Location COLUMN off and asked for buttons at the
    // top instead: "Remove the Location under Production, create a button
    // at the top there : ALL, UNN1, UNN2, BNN. Always showed ALL as
    // default." ALWAYS opens on ALL — deliberately not remembered across
    // loads. Matched on letters and digits (the house nurseryKey rule), so
    // the "UNN 1" Seedling Stock stores answers the UNN1 button.
    let _matLocFilter = 'ALL';
    const _matLocKey = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    function setMatLocFilter(loc) {
        _matLocFilter = loc;
        document.querySelectorAll('#mat-loc-tabs .mat-loc-btn').forEach(b =>
            b.classList.toggle('active', b.dataset.loc === loc));
        renderMaturityTable();
    }
    window.setMatLocFilter = setMatLocFilter;

    // ONE row's balance arithmetic, read by renderMaturityTable (and its
    // flow-back pass) and by the Stock Analysis Dashboard. r.isPR is the
    // row's own tab: a Plot-R row only ever shows on the Plot-R tab.
    function matRowFigures(r) {
        const collected = r.doDeducted || 0;
        const culledQty = r.culledQty || 0;
        const xferOut   = r.transferredOut || 0;
        const xferIn    = r.transferredIn  || 0;
        const otherDed  = culledQty + xferOut;
        const fullBalance = r.afterCulling + xferIn - collected - otherDed;
        const culled = culledQty > 0 && fullBalance <= 0;
        const rawBalance = r.isPR ? fullBalance : r.afterCulling - collected;
        const plotBalance = culled ? 0 : rawBalance;
        const soldOut = !culled && plotBalance <= 0;
        // SOLD OUT IS NOT CLOSED. Sold Out is the 10%-culling ESTIMATE
        // used up, and seedlings really can still be standing in that
        // 10%, so a sold-out row keeps taking customers against
        // Qty Transplanted - DO Deducted — the office's exact sum — and
        // only closes once that reaches nought (or the plot is Culled).
        const left = r.isPR ? fullBalance : r.qty - collected;
        const closedOut = soldOut && left <= 0;
        // What a customer may be reserved against: the plot balance, or
        // on a sold-out row the seedlings left. ONE figure, read by
        // buildRow (After Deduct Reserve, the drop gate) and by
        // releaseOverReserved (the flow-back budget) alike.
        const room = soldOut ? Math.max(0, left) : plotBalance;
        return { collected, culledQty, xferOut, xferIn, otherDed, rawBalance, fullBalance, culled, plotBalance, soldOut, left, closedOut, room };
    }

    function renderMaturityTable() {
        updateMaturityHeaders();
        const tbody = document.getElementById('maturity-rows');
        const tfoot = document.getElementById('maturity-foot');
        const isPR  = activeMonthKey === PR_TAB_KEY;

        let rows = allMatGroups
            .filter(g => isPR ? g.isPR : (!g.isPR && monthKey(g.matureDate) === activeMonthKey))
            .sort((a, b) => {
                const dateDiff = a.matureDate - b.matureDate;
                if (dateDiff !== 0) return dateDiff;
                const plotDiff = String(a.plot || '').localeCompare(String(b.plot || ''));
                if (plotDiff !== 0) return plotDiff;
                // Same date, same plot — batch ascending, e.g. U17's 242
                // before its 243, rather than whatever order they loaded in.
                return (parseInt(a.batch, 10) || 0) - (parseInt(b.batch, 10) || 0);
            });

        // ── The ROW's balance arithmetic, in ONE place ──────────────────
        // buildRow() prints it and releaseOverReserved() decides by it —
        // two copies of this sum is a chip bouncing off a balance the
        // screen never printed.
        //
        // THE OFFICE'S FORMULA, on a month row, word for word: "Plot balance
        // calculation = After 10% culling qty - DO deducted = Plot balance.
        // If plot balance become negative, the status auto become sold out
        // but customer (drag here) still available, unless the transplanted
        // qty - DO deducted = 0 or the plot status become culled."
        //
        // So on a MONTH row neither a 3rd culling nor a 3rd-culling transfer
        // comes off the Plot Balance any more. Both used to — which is why
        // N12 read -1 (3,337 - 2,898 - the 440 moved to N12-R) where the
        // office's own sum reads 439. They still decide CULLED, which is the
        // other lock in that sentence: a plot whose counted 3rd culling covers
        // what was left standing is done, and that test still asks the full
        // arithmetic (fullBalance). The hover on DO Deducted still names the
        // culling and the transfer, so the figures can be found.
        //
        // PLOT-R IS UNCHANGED. It has no 10% column — After Culling IS the
        // quantity transferred in — and a Plot-R row's whole balance is what
        // has moved on or been culled off it, so the full arithmetic stays.
        // The arithmetic is matRowFigures() at file scope, so the Stock
        // Analysis Dashboard reads the same Plot Balance this table prints.
        const rowFigures = matRowFigures;

        // ── A customer the plot can no longer cover FLOWS BACK to the
        //    Allocate Orders pool ──────────────────────────────────────
        // The office: "If plot balance has not enough for customer (drag
        // here) reservation qty. Pls let the customer flow back to
        // allocate orders button. So that we able to redo the allocation
        // from the floating icon." A culling, a transfer or another
        // customer's DO can take the balance below what was promised
        // AFTER the drop, and the chip then sat red and stuck. Releasing
        // the allocation is ALL "flow back" needs: the drawer lists an
        // order while orderUnallocatedQty() > 0, so the card reappears on
        // the floating icon by itself, and the strip under the table says
        // who flowed back and why.
        // Three guards:
        // - The OLDEST chip keeps its promise first; later drops are the
        //   ones that bounce, and a chip that still fits what is left
        //   stays where it was put.
        // - A chip with a COLLECTION against it never bounces — that
        //   customer is already taking from this plot, and moving them is
        //   the office's decision, not a page load's.
        // - Only a login that may manage allocations releases (the same
        //   'stock'/'manage' every allocation write asks, checked without
        //   the alert); for anybody else the row simply reads red.
        function releaseOverReserved(list) {
            if (typeof MJMAccess !== 'undefined' && MJMAccess.canDoOperation
                && !MJMAccess.canDoOperation('stock', 'manage')) {
                // "May not" off an answer that is merely NOT IN YET is how
                // the pass quietly never ran: the boot renders race the
                // access load, so the admin who opened the page saw no
                // flow-back until something else touched the table. Ask
                // ONCE more when the load lands; a login genuinely without
                // 'manage' answers the same no again and that is the end
                // of it.
                if (!_matReleaseRetried && MJMAccess.load) {
                    _matReleaseRetried = true;
                    // load(_supabase) — called bare it refuses outright,
                    // which is how the first version of this retry silently
                    // never re-rendered. A repeat load inside the profile
                    // cache TTL costs no network.
                    Promise.resolve(MJMAccess.load(_supabase)).then(() => renderMaturityTable(), () => {});
                }
                return;
            }
            const bounced = [];
            list.forEach(r => {
                // A LOCKED ROW KEEPS ITS CUSTOMERS. The office locked it so the
                // reservation stops moving, and a page load bouncing a chip off
                // it would be the reservation moving with nobody acting. It
                // reads red if the balance no longer covers it, which is the
                // thing to see.
                if (matRowIsLocked(r.key)) return;
                const allocs = allocsForBatch(r.key);
                if (!allocs.length) return;
                let budget = rowFigures(r).room;
                allocs.slice()
                    .sort((a, b) => String(a.updated_at || '').localeCompare(String(b.updated_at || '')))
                    .forEach(a => {
                        const live = allocLiveQty(a);
                        // No order to flow back TO — the pool lists ORDERS,
                        // so releasing this chip would lose it, and with no
                        // order its collections cannot be judged either
                        // (the same can happen transiently while the
                        // orders read is still in flight). It stays, with
                        // its × beside it.
                        if (!orderForAlloc(a)) { budget -= live; return; }
                        const hasCollection = (Number(a.allocated_qty) || 0) > live;
                        if (hasCollection || live <= budget) { budget -= live; return; }
                        bounced.push(a);
                    });
            });
            if (!bounced.length) return;
            bounced.forEach(a => {
                _matReleasedNotes.set(String(a.id),
                    `${a.customer_name || '—'} (${allocLiveQty(a).toLocaleString('en-MY')} pcs) off ${a.plot_name || '—'} · batch ${a.batch_name || '—'}`);
                const i = batchAllocations.indexOf(a);
                if (i !== -1) batchAllocations.splice(i, 1);
                if (_allocBcaTableExists && !String(a.id).startsWith('local-')) {
                    _supabase.from('shared_batch_customer_allocations').delete().eq('id', a.id)
                        .then(({ error }) => {
                            if (error) {
                                console.warn('[BCA] flow-back delete failed — restoring:', error.message || error);
                                _matReleasedNotes.delete(String(a.id));
                                batchAllocations.push(a);
                                renderMaturityTable();
                                renderAllocDrawer();
                            }
                        }, () => {});
                }
            });
            // The pool and its badge pick the released orders up again.
            renderAllocDrawer();
        }
        releaseOverReserved(rows);

        // The ALL / UNN1 / UNN2 / BNN buttons cut the LIST — applied after
        // the release pass, so which chips flow back never depends on
        // which button happens to be pressed.
        if (_matLocFilter !== 'ALL') rows = rows.filter(r => _matLocKey(r.location) === _matLocFilter);

        if (!rows.length) {
            const inLoc = _matLocFilter !== 'ALL' ? ` in ${_matLocFilter}` : '';
            const emptyMsg = isPR ? `No transfer (Plot-R) plots${inLoc}` : `No maturity allocations for this month${inLoc}`;
            tbody.innerHTML = `<tr><td colspan="${matColCount()}" class="text-center py-10 text-slate-400"><div class="text-2xl mb-1">🌱</div><div class="text-[10px] font-bold uppercase tracking-widest">${emptyMsg}</div></td></tr>`;
            tfoot.innerHTML = '';
            renderDoUnmatched();
            renderMatReleased();
            renderWaitList();
            return;
        }

        let totQty = 0, totCull = 0, totReserved = 0, totCollected = 0, totOther = 0, totBalance = 0, totAfter = 0, totRowCount = 0;

        // One row's <tr> — identical machinery on every tab, Plot-R
        // included (the office: "Plot-R history data must be same with the
        // normal tab"). history=true only adds a CSS class; the figures,
        // the statuses and the controls are the same either way.
        function buildRow(r, history) {
            const alloc = plotAllocations[r.key] || { plot_status: 'no_status', reserved_for: '', reserved_qty: 0, premium: false };
            const rowAllocs = allocsForBatch(r.key);
            // Reserved Qty counts what is still OWED, not what was dragged —
            // the collected part of an order already sits in DO Deducted.
            const allocSum  = rowAllocs.reduce((s, a) => s + allocLiveQty(a), 0);
            const collected = r.doDeducted || 0;
            // What left the plot WITHOUT a DO: the 3rd culling recorded
            // against this exact batch+plot, GATED (see loadMaturity —
            // drone qty on the row AND the line verified), plus what a
            // 3rd-culling transfer moved on. One rule for month rows and
            // Plot-R rows alike — the office asked the same question of
            // both ("If the batch report for that transfer data has been
            // keyed in the drone amount or being verified ... the line
            // will become Culled"). The match is "based on the plot and
            // batch" — a batch culled on one plot leaves the same batch's
            // other plots alone — and the culled qty DEDUCTS like a DO
            // does: only a culling that takes the balance to nought reads
            // Culled ("partially culled plot keep the reduced balance
            // instead").
            // The arithmetic itself lives in rowFigures() above — shared
            // with the flow-back pass, which has to decide by EXACTLY the
            // figure this row prints.
            // Fully culled: the culling (with whatever sold) took the row to
            // or past nought. Clamped at 0 — the estimate is 90% and a full
            // culling counts the real 100%, so the raw figure can go a few
            // seedlings negative, and a culled plot reading −244 reads as a
            // fault. Status is system-set, shown, and never written back to
            // plotAllocations (same as Sold Out below) — the person's last
            // pick survives if the culling rows are ever corrected. A chip
            // with a collection against it stays visible on a short row (a
            // customer the office has to move), so After Deduct Reserve can
            // still read red negative here; an uncollected chip the balance
            // cannot cover has already flowed back to the pool.
            // transferredOut deducts beside the culling: those seedlings
            // are standing in their own Plot-R row now, and a balance still
            // carrying them counts the same stock twice. transferredIn is
            // the rare reverse and adds.
            const { culledQty, xferOut, xferIn, otherDed, culled, plotBalance, soldOut, left, closedOut, room } = rowFigures(r);
            const afterDeductReserve = room - allocSum;
            // On a sold-out row the figure is the REAL seedlings left less
            // what is reserved — the plot balance has gone under the 10%
            // estimate, so it is not what a reservation is checked against.
            const adrTitle = soldOut && !closedOut
                ? ` title="Sold out on the 10% culling estimate, but ${left.toLocaleString()} seedlings are still standing (${isPR ? 'quantity less what has moved on, been culled or collected' : 'Qty Transplanted − DO Deducted'}) — customers can still be reserved against them"`
                : '';

            // Sold Out overrides whatever was picked — it's never written
            // back to plotAllocations (that stays the person's last real
            // choice, in case the plot's balance later recovers), only
            // shown while plotBalance stays at/under zero. Culled wins over
            // it: both are automatic, and the culling is the reason.
            const status  = culled ? 'culled' : (soldOut ? 'sold_out' : (alloc.plot_status || 'no_status'));
            const doTitle = otherDed > 0
                ? ` title="Sold ${collected.toLocaleString()} · Culled ${culledQty.toLocaleString()}${xferOut > 0 ? ` · ${isPR ? 'Moved on' : 'Transferred out'} ${xferOut.toLocaleString()}` : ''}"`
                : '';
            // A culling keyed but not yet counted (no drone qty on the
            // report row, or the line unsigned) must SAY so — the balance
            // reads high and a figure that cannot explain itself is what
            // sends the office looking for a fault that is not there.
            const culledPending = r.culledPending || 0;
            const balNotes = [];
            if (culled) balNotes.push(`3rd culling recorded on this plot (${culledQty.toLocaleString()} culled${xferOut > 0 ? `, ${xferOut.toLocaleString()} ${isPR ? 'moved on to another plot' : 'transferred to Plot-R'}` : ''}) — fully culled, balance reads 0`);
            // A month row's balance is After 10% Culling − DO Deducted and
            // nothing else (the office's formula — see rowFigures), so these
            // say the figure is NOT in it; a Plot-R row still takes them off.
            else if (culledQty > 0) balNotes.push(isPR
                ? `3rd culling of ${culledQty.toLocaleString()} on this plot is deducted from the balance`
                : `3rd culling of ${culledQty.toLocaleString()} is recorded on this plot — not taken off the Plot Balance, which is After 10% Culling − DO Deducted`);
            if (!culled && xferOut > 0) balNotes.push(isPR
                ? `${xferOut.toLocaleString()} moved on to another plot by a 3rd-culling transfer — deducted here, standing on that plot’s own row`
                : `${xferOut.toLocaleString()} transferred off this plot to Plot-R by a 3rd-culling transfer — not taken off the Plot Balance here; they also stand on the Plot-R tab`);
            if (xferIn > 0) balNotes.push(isPR
                ? `${xferIn.toLocaleString()} transferred ONTO this plot by a 3rd-culling transfer — added to the balance`
                : `${xferIn.toLocaleString()} transferred ONTO this plot by a 3rd-culling transfer — not added to the Plot Balance, which is After 10% Culling − DO Deducted`);
            if (culledPending > 0 && !culled) balNotes.push(`A 3rd culling of ${culledPending.toLocaleString()} is keyed but NOT counted yet — it needs the drone qty on the batch report row and the line verified`);
            const balTitle = balNotes.length ? ` title="${balNotes.join('. ')}"` : '';

            // Finished is a person's judgment that this plot's allocation is
            // done, even while a balance is still sitting on it — a manual
            // status, so only the manual pick blocks the drop and not Sold
            // Out, which already blocks it on the balance alone.
            const matFinished = status === 'finished';
            const locked = matRowIsLocked(r.key);
            // A culled row, or one sold out with nothing left, takes nobody,
            // so it is not offered a lock — unless it already carries one.
            const lockIcon = (locked || !(culled || closedOut)) ? matLockIconHtml(r.key, locked) : '<span class="mat-lock-gap"></span>';

            const reservBody = rowAllocs.length
                ? `<div class="reserv-stack">${rowAllocs.map(a => {
                    const live = allocLiveQty(a);
                    const collected = (Number(a.allocated_qty) || 0) - live;
                    const tip = (a.order_number || '') +
                        (collected > 0 ? ` — ${collected.toLocaleString('en-MY')} collected, already in DO Deducted` : '') +
                        ' — drag chip to move to another row';
                    // A locked row draws its chips with no grip and no ×, and
                    // draggable off: the paint. removeAllocation, the drop and
                    // the drag start each refuse in code as well — the gate.
                    if (locked) return `
                    <div class="reserv-chip" draggable="false" data-alloc-id="${escapeHtml(a.id)}" title="${escapeHtml((a.order_number || '') + ' — locked, unlock the row to move or remove')}">
                        <span class="reserv-chip-grip">🔒</span>
                        <span class="reserv-chip-name">${escapeHtml(a.customer_name || '—')}</span>
                        <span class="reserv-chip-qty">${live.toLocaleString('en-MY')}</span>
                    </div>`;
                    return `
                    <div class="reserv-chip" draggable="true" data-alloc-id="${escapeHtml(a.id)}" title="${escapeHtml(tip)}">
                        <span class="reserv-chip-grip">⋮⋮</span>
                        <span class="reserv-chip-name">${escapeHtml(a.customer_name || '—')}</span>
                        <span class="reserv-chip-qty">${live.toLocaleString('en-MY')}</span>
                        <button class="reserv-chip-x" onclick="event.stopPropagation();removeAllocation('${escapeHtml(a.id)}')" onmousedown="event.stopPropagation()" draggable="false" title="Remove allocation">×</button>
                    </div>`;
                }).join('')}</div>`
                // A Culled or Sold Out plot cannot take a customer, so the
                // 🎯 "Drop card here" target would be an invitation to a
                // refused drop — the office: "Culled plot the 'Drop card
                // here' will become gray zone and we unable to drag the
                // customer to the column." A gray zone naming the lock, in
                // place of a target.
                // Sold Out alone is NOT here — it still takes customers
                // against the seedlings really left; only Sold Out with
                // nothing left (closedOut) locks.
                : (status === 'culled' || closedOut)
                    ? `<div class="reserv-empty reserv-empty-locked" title="This plot is ${status === 'culled' ? 'culled' : 'sold out with nothing left (Qty Transplanted − DO Deducted = 0)'} — it cannot take a customer allocation">${status === 'culled' ? 'Culled' : 'Sold out'} — closed</div>`
                : matFinished
                    ? `<div class="reserv-empty reserv-empty-finished"></div>`
                : locked
                    ? `<div class="reserv-empty reserv-empty-locked" title="Locked — unlock the row to drop a customer on it">Locked</div>`
                    : `<div class="reserv-empty"><span class="reserv-empty-emoji">🎯</span><span>Drop card here</span></div>`;
            const reservHtml = reservBody;

            const html = `
                <tr class="${history ? 'mat-history-row' : ''}${locked ? ' mat-row-locked' : ''}" data-mat-locked="${locked ? '1' : '0'}" data-batch-key="${escapeHtml(r.key)}" data-batch-name="${escapeHtml(r.batch || '')}" data-plot-name="${escapeHtml(r.plot || '')}" data-batch-balance="${afterDeductReserve}" data-mat-status="${status}" data-mat-closed="${(culled || closedOut) ? '1' : '0'}">
                    <td class="col-prod mat-date-cell"><div class="mat-date-wrap">${lockIcon}<div class="mat-date-txt">${r.matureDate.toLocaleDateString('en-MY',{day:'2-digit',month:'short',year:'numeric'})}${seedlingAgeHtml(r.seedIn)}</div></div></td>
                    <td class="col-prod"><span class="font-black text-slate-900">${escapeHtml(r.plot || '—')}</span></td>
                    <td class="col-prod font-mono">${escapeHtml(r.batch || '—')}</td>
                    <td class="col-prod" title="${escapeHtml(r.breed || '')}">${escapeHtml(r.breed || '—')}</td>
                    <td class="col-prod num">${r.qty.toLocaleString()}</td>
                    <td class="col-prod num text-emerald-700 mat-sep-r col-afterc">${r.afterCulling.toLocaleString()}</td>
                    <td class="col-plot">
                        ${matStatusControl(r.key, status, soldOut || culled)}
                    </td>
                    <td class="col-plot num text-blue-700"${doTitle}>${collected.toLocaleString()}</td>
                    <td class="col-plot num font-black mat-sep-r ${(soldOut || culled) ? 'text-red-600' : 'text-slate-800'}"${balTitle}>${plotBalance.toLocaleString()}</td>
                    <td class="col-alloc">${reservHtml}</td>
                    <td class="col-alloc num font-black text-slate-700">${allocSum.toLocaleString()}</td>
                    <td class="col-alloc col-alloc-end num font-black ${afterDeductReserve < 0 ? 'text-red-600' : afterDeductReserve === 0 ? 'text-slate-400' : 'text-emerald-700'}"${adrTitle}>${afterDeductReserve.toLocaleString()}</td>
                </tr>
            `;
            return { html, allocSum, collected, otherDed, plotBalance, status, afterDeductReserve };
        }

        // Every row goes through the ONE buildRow — same gate, same
        // statuses, same figures on every tab. What differs on Plot-R is
        // only WHERE a finished row sits: the office asked for the done
        // ones tucked away again, keyed on the STATUS this time — "Make a
        // line for History data. All sold out or culled status will be
        // flow to the history part. The history part make it expandable
        // and collapse, data from the latest to oldest." So a Plot-R row
        // whose status is the locked CULLED or SOLD OUT goes under a
        // History toggle (collapsed, newest maturity first), and a row
        // still waiting on its gate — a culling with no drone qty or no
        // signature — stays in the live list with its balance standing,
        // exactly like a month row. The earlier shape (split on the raw
        // balance) hid THOSE too, which is what read as "no data".
        let bodyHtml = '';
        if (isPR) {
            const built = rows.map(r => ({ r, b: buildRow(r, false) }));
            const liveRows    = built.filter(x => x.b.status !== 'culled' && x.b.status !== 'sold_out');
            const historyRows = built.filter(x => x.b.status === 'culled' || x.b.status === 'sold_out')
                .sort((a, b) => b.r.matureDate - a.r.matureDate);

            if (!liveRows.length) {
                bodyHtml += `<tr><td colspan="${matColCount()}" class="text-center py-10 text-slate-400"><div class="text-2xl mb-1">🌱</div><div class="text-[10px] font-bold uppercase tracking-widest">No transfer (Plot-R) plots with balance — everything is in History below</div></td></tr>`;
            } else {
                liveRows.forEach(x => {
                    bodyHtml += x.b.html;
                    totQty += x.r.qty; totCull += x.r.afterCulling; totReserved += x.b.allocSum;
                    totCollected += x.b.collected; totOther += x.b.otherDed; totBalance += x.b.plotBalance; totAfter += x.b.afterDeductReserve; totRowCount++;
                });
            }
            if (historyRows.length) {
                bodyHtml += `
                    <tr class="mat-history-toggle" onclick="toggleMatHistory()">
                        <td colspan="${matColCount()}">🕘 History — ${historyRows.length} transfer plot${historyRows.length === 1 ? '' : 's'} already Sold Out or Culled <span id="mat-history-caret">▸ show</span></td>
                    </tr>`;
                // Rebuilt WITH the history class — the figures and statuses
                // are identical, only the row hides until the toggle opens.
                bodyHtml += historyRows.map(x => buildRow(x.r, true).html).join('');
            }
        } else {
            /* OPEN AND PENDING ON TOP, SOLD OUT AND CULLED AT THE FOOT.
               The office: "只要是sold out的/culled的可以直接在最下面，上面就是
               open/pending的". The status is buildRow's own answer, so a row
               sits where its status pill says it is. Closed (finished) is
               the office calling a row done, so it sits with them. Within
               each half the order is the date / plot / batch sort above —
               the split is stable, it moves nothing else. Every row is
               still counted in the totals: only WHERE it sits moved. */
            const built = rows.map(r => ({ r, b: buildRow(r, false) }));
            const isDone = st => MAT_DONE_STATUSES.includes(st);
            const live = built.filter(x => !isDone(x.b.status));
            const done = built.filter(x => isDone(x.b.status));
            const add = (x, html) => {
                bodyHtml += html;
                totQty += x.r.qty; totCull += x.r.afterCulling; totReserved += x.b.allocSum;
                totCollected += x.b.collected; totOther += x.b.otherDed; totBalance += x.b.plotBalance; totAfter += x.b.afterDeductReserve; totRowCount++;
            };
            live.forEach(x => add(x, x.b.html));
            if (done.length) {
                bodyHtml += `<tr class="mat-done-divider"><td colspan="${matColCount()}">Sold out · Culled · Closed — ${done.length} row${done.length === 1 ? '' : 's'}</td></tr>`;
                done.forEach(x => add(x, x.b.html.replace('<tr class="', '<tr class="mat-done-row ')));
            }
        }

        tbody.innerHTML = bodyHtml;

        tbody.querySelectorAll('tr[data-batch-key]').forEach(tr => {
            tr.addEventListener('dragover',  onRowDragOver);
            tr.addEventListener('dragleave', onRowDragLeave);
            tr.addEventListener('drop',      onRowDrop);
        });
        tbody.querySelectorAll('.reserv-chip[draggable="true"]').forEach(el => {
            el.addEventListener('dragstart', onChipDragStart);
            el.addEventListener('dragend',   onChipDragEnd);
        });

        // Totals are the LIVE rows on Plot-R (History is Sold Out and
        // Culled — reference, not stock still to place) and every row on a
        // month tab.
        // Plot Balance totals the SHOWN per-row figures, never a re-derive
        // from the other columns — a Culled row's balance is forced to 0,
        // and a foot that disagreed with the column above it would be the
        // one shape of wrong nobody can spot.
        // The SHOWN per-row After Deduct Reserve, summed — on a sold-out row
        // it reads off the seedlings really left, not the plot balance, so
        // Plot Balance − Reserved would disagree with the column above it.
        const totAfterDeduct = totAfter;
        tfoot.innerHTML = `
            <tr class="bg-slate-50 font-black">
                <td colspan="4" class="text-right text-[10px] uppercase tracking-widest text-slate-500 py-2 px-2">Totals (${totRowCount} rows)</td>
                <td class="num text-slate-900">${totQty.toLocaleString()}</td>
                <td class="num text-emerald-700 mat-sep-r col-afterc">${totCull.toLocaleString()}</td>
                <td class="col-plot"></td>
                <td class="col-plot num text-blue-700">${totCollected.toLocaleString()}</td>
                <td class="col-plot num text-slate-800 mat-sep-r">${totBalance.toLocaleString()}</td>
                <td class="col-alloc"></td>
                <td class="col-alloc num text-slate-900">${totReserved.toLocaleString()}</td>
                <td class="col-alloc col-alloc-end num ${totAfterDeduct < 0 ? 'text-red-600' : 'text-emerald-700'}">${totAfterDeduct.toLocaleString()}</td>
            </tr>`;

        renderDoUnmatched();
        renderMatReleased();
        applyMatLayout();
        renderWaitList();
    }

    // Expand/collapse Plot-R's History section. Toggles the rows directly
    // (no re-render) so drag state and open status menus on the live rows
    // above are undisturbed.
    function toggleMatHistory() {
        const rows = document.querySelectorAll('#maturity-rows .mat-history-row');
        if (!rows.length) return;
        const opening = !rows[0].classList.contains('mat-history-open');
        rows.forEach(tr => tr.classList.toggle('mat-history-open', opening));
        const caret = document.getElementById('mat-history-caret');
        if (caret) caret.textContent = opening ? '▾ hide' : '▸ show';
    }
    window.toggleMatHistory = toggleMatHistory;

    async function updateAllocation(el) {
        if (typeof MJMAccess !== 'undefined' && !MJMAccess.requireOperationAction('stock', 'manage')) return;
        const key = el.dataset.allockey;
        const field = el.dataset.allocfield;
        let value = el.type === 'checkbox' ? el.checked : el.value;
        if (field === 'reserved_qty') value = parseInt(value) || 0;

        const [batch, plot] = key.split('||');
        if (!plotAllocations[key]) plotAllocations[key] = { plot_status: 'open', reserved_for: '', reserved_qty: 0, premium: false };
        plotAllocations[key][field] = value;

        try {
            const payload = {
                batch_name: batch,
                plot_name: plot,
                plot_status: plotAllocations[key].plot_status,
                reserved_for: plotAllocations[key].reserved_for,
                reserved_qty: plotAllocations[key].reserved_qty,
                premium: plotAllocations[key].premium,
                updated_at: new Date().toISOString()
            };
            const { error } = await _supabase.from('shared_plot_allocations').upsert(payload, { onConflict: 'batch_name,plot_name' });
            if (error) throw error;
            renderMaturityTable();
        } catch(e) {
            console.warn('[Allocation] save failed (table may not exist yet):', e?.message || e);
            renderMaturityTable();
        }
    }

    /* ══════════════════════════════════════════════════════════════════
       THE OFFICE LOCK ON A MATURITY ROW
       The office: "我需要有一个section是手动的，比如可以lock那个batch，然后
       customer reservation就不能随便换（除非unlock）". A locked row keeps the
       customers on it: no chip leaves it, no × removes one, no card or chip
       lands on it, and the page-load flow-back leaves it alone. It is
       stored on the row's own shared_plot_allocations record (locked,
       locked_by, locked_at — RUN_ME_maturity_lock_and_waiting_list.sql),
       beside the status the office already picks there.

       THE PAINT IS NOT THE GATE. The chips lose their grip and their ×,
       and four functions refuse in code as well — the drop
       (matRowLocked), the drag start, moveAllocationToBatch and
       removeAllocation — because a missing button stops neither a call
       nor a stale screen.
       ══════════════════════════════════════════════════════════════════ */
    const MAT_DONE_STATUSES = ['sold_out', 'culled', 'finished'];
    function matRowIsLocked(key) {
        const a = plotAllocations && plotAllocations[key];
        return !!(a && a.locked);
    }
    function _matWho(v) {
        if (!v) return '';
        return (typeof MJMPeople !== 'undefined' && MJMPeople.name) ? MJMPeople.name(v) : String(v).split('@')[0];
    }
    function _matDay(v) {
        if (!v) return '';
        const d = new Date(v);
        return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    // The lock is a Material Design icon BEFORE the Maturity Date — the
    // office: "Lock function make it become an material design icon stay
    // before the maturity date, if being locked, the line will turn to
    // different colour". Who locked it and when is the icon's hover.
    const MD_LOCK      = 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z';
    const MD_LOCK_OPEN = 'M12 17c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm6-9h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6h1.9c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm0 12H6V10h12v10z';
    function matLockIconHtml(key, locked) {
        const a = plotAllocations[key] || {};
        const who = locked ? [_matWho(a.locked_by), _matDay(a.locked_at)].filter(Boolean).join(' · ') : '';
        const tip = locked
            ? 'Locked' + (who ? ' by ' + who : '') + ' — this plot cannot be given to anybody else. Press to unlock.'
            : 'Lock this row so its customer reservation cannot be changed';
        return `<button type="button" class="mat-lock-btn${locked ? ' is-locked' : ''}" data-lock-key="${escapeHtml(key)}"
                    onclick="toggleMatLock(this.dataset.lockKey)" title="${escapeHtml(tip)}" aria-label="${locked ? 'Unlock' : 'Lock'}" aria-pressed="${locked ? 'true' : 'false'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${locked ? MD_LOCK : MD_LOCK_OPEN}"/></svg></button>`;
    }
    function _denyLockedAlloc(a) {
        if (!a) return false;
        if (!matRowIsLocked((a.batch_name || '') + '||' + (a.plot_name || ''))) return false;
        alert('This row is locked — unlock it before moving or removing ' + (a.customer_name || 'this customer') + '.');
        return true;
    }
    let _matLockColumnMissing = false;
    async function toggleMatLock(key) {
        if (typeof MJMAccess !== 'undefined' && !MJMAccess.requireOperationAction('stock', 'manage')) return;
        if (_matLockColumnMissing) {
            alert('The lock is not set up in the database yet — run shared/RUN_ME_maturity_lock_and_waiting_list.sql in the Supabase SQL Editor first.');
            return;
        }
        const [batch, plot] = String(key).split('||');
        const was = plotAllocations[key] ? { ...plotAllocations[key] } : null;
        const locking = !(was && was.locked);
        if (!locking && !confirm(`Unlock ${plot} · batch ${batch}? Its customers can then be moved or removed.`)) return;
        const me = (typeof MJMAccess !== 'undefined' && MJMAccess.user && MJMAccess.user()) || null;
        const now = new Date().toISOString();
        const next = { plot_status: 'no_status', reserved_for: '', reserved_qty: 0, premium: false, ...(was || {}) };
        next.locked    = locking;
        next.locked_by = locking ? ((me && me.email) || '') : '';
        next.locked_at = locking ? now : null;
        plotAllocations[key] = next;
        renderMaturityTable();
        try {
            const { error } = await _supabase.from('shared_plot_allocations').upsert({
                batch_name: batch, plot_name: plot,
                plot_status: next.plot_status || 'no_status',
                locked: next.locked, locked_by: next.locked_by || null, locked_at: next.locked_at,
                updated_at: now
            }, { onConflict: 'batch_name,plot_name' });
            if (error) throw error;
        } catch (e) {
            const msg = String((e && (e.message || e.details)) || e);
            if (/locked/i.test(msg) && /column|schema/i.test(msg)) _matLockColumnMissing = true;
            if (was) plotAllocations[key] = was; else delete plotAllocations[key];
            renderMaturityTable();
            alert(_matLockColumnMissing
                ? 'The lock is not set up in the database yet — run shared/RUN_ME_maturity_lock_and_waiting_list.sql in the Supabase SQL Editor first.'
                : 'The lock was not saved: ' + msg);
        }
    }
    window.toggleMatLock = toggleMatLock;

    /* ══════════════════════════════════════════════════════════════════
       WAITING LIST & PO
       The office: "我也需要有一个可以 key in record的地方，一个waiting list，
       或者是一个可以key PO的地方。这样就知道什么在pending着". Demand with no AL
       yet. One row per request in shared_stock_waiting_list: the day, the
       customer, the PO, the breed and quantity wanted, the month it is
       wanted in, a remark, and a status — Waiting, Allocated (an AL or a
       reservation now covers it) or Cancelled. It writes nothing anywhere
       else: it is a list somebody works down, and the reservation itself
       is still made on the allocation table above it.

       THE WANTED MONTH IS WHAT TIES IT TO THE TABLE. The strip under the
       heading totals what is waiting per month, and the month open on the
       allocation table is lit there and on its rows, so the demand for
       Feb 2027 is in front of whoever is allocating Feb 2027.

       A missing table is SAID, never an empty list: a list that reads
       "nothing waiting" because the table is not there yet is the one
       answer that would send somebody to tell a customer nothing is
       pending.
       ══════════════════════════════════════════════════════════════════ */
    const WAIT_TABLE = 'shared_stock_waiting_list';
    let waitRows = [];
    let _waitStatus = 'waiting';
    let _waitEditId = null;
    let _waitMissing = false;
    // Four, in the office's order: "Waiting, Contacted, Confirmed, Cancelled".
    // A row saved as Allocated before this reads as Confirmed (the SQL moves it).
    const WAIT_STATUSES = [['waiting', 'Waiting'], ['contacted', 'Contacted'], ['confirmed', 'Confirmed'], ['cancelled', 'Cancelled']];
    const _waitSt = r => { const s = r.status || 'waiting'; return s === 'allocated' ? 'confirmed' : s; };

    function _waitMonthLabel(ym) {
        if (!ym) return 'No month';
        const [y, m] = String(ym).split('-').map(Number);
        if (!y || !m) return String(ym);
        return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
    }
    async function loadWaitList() {
        try {
            const { data, error } = await _supabase.from(WAIT_TABLE).select('*');
            if (error) throw error;
            waitRows = data || [];
            _waitMissing = false;
        } catch (e) {
            console.warn('[Waiting list] not loaded:', (e && e.message) || e);
            waitRows = [];
            _waitMissing = true;
        }
        renderWaitList();
    }
    function setWaitStatusFilter(st) {
        _waitStatus = st;
        document.querySelectorAll('#wait-status-tabs .mat-loc-btn').forEach(b =>
            b.classList.toggle('active', b.dataset.wst === st));
        renderWaitList();
    }
    function _waitSorted(list) {
        // Wanted month first (no month last), then first come first served.
        return list.slice().sort((a, b) => {
            const am = a.wanted_month || '9999-99', bm = b.wanted_month || '9999-99';
            if (am !== bm) return am < bm ? -1 : 1;
            const ad = String(a.entry_date || a.created_at || ''), bd = String(b.entry_date || b.created_at || '');
            if (ad !== bd) return ad < bd ? -1 : 1;
            return String(a.id).localeCompare(String(b.id));
        });
    }
    function renderWaitList() {
        const tbody = document.getElementById('wait-rows');
        if (!tbody) return;
        const tfoot  = document.getElementById('wait-foot');
        const banner = document.getElementById('wait-banner');
        const strip  = document.getElementById('wait-month-strip');
        const addBtn = document.getElementById('wait-add-btn');
        const fmt = n => (Number(n) || 0).toLocaleString('en-MY');
        const openMonth = (typeof activeMonthKey === 'string' && /^\d{4}-\d{2}$/.test(activeMonthKey)) ? activeMonthKey : '';

        if (banner) {
            banner.classList.toggle('hidden', !_waitMissing);
            banner.textContent = _waitMissing
                ? 'The waiting list is not set up in the database yet — run shared/RUN_ME_maturity_lock_and_waiting_list.sql in the Supabase SQL Editor, then reload.'
                : '';
        }
        if (addBtn) addBtn.disabled = _waitMissing;

        const counts = { waiting: 0, contacted: 0, confirmed: 0, cancelled: 0 };
        waitRows.forEach(r => { const k = _waitSt(r); if (k in counts) counts[k]++; });
        Object.keys(counts).forEach(k => { const el = document.getElementById('wait-n-' + k); if (el) el.textContent = counts[k]; });

        // What is still OPEN (anything but Cancelled), per wanted month —
        // whatever tab is open, because that is the demand the allocation
        // table is being worked against.
        const byMonth = {};
        waitRows.filter(r => _waitSt(r) !== 'cancelled').forEach(r => {
            const k = r.wanted_month || '';
            (byMonth[k] = byMonth[k] || { n: 0, qty: 0 });
            byMonth[k].n++; byMonth[k].qty += Number(r.qty) || 0;
        });
        const months = Object.keys(byMonth).sort((a, b) => (a || '9999') < (b || '9999') ? -1 : 1);
        if (strip) {
            strip.classList.toggle('hidden', !months.length);
            strip.innerHTML = months.map(k =>
                `<span class="wait-month-chip${k && k === openMonth ? ' is-active' : ''}" data-wait-month="${escapeHtml(k)}">${escapeHtml(_waitMonthLabel(k))} · ${byMonth[k].n} open · ${fmt(byMonth[k].qty)}</span>`).join('');
        }

        if (_waitMissing) {
            tbody.innerHTML = '<tr><td colspan="9" class="wait-empty">Not set up yet — see the note above.</td></tr>';
            if (tfoot) tfoot.innerHTML = '';
            return;
        }
        const list = _waitSorted(waitRows.filter(r => _waitStatus === 'all' || _waitSt(r) === _waitStatus));
        if (!list.length) {
            const word = _waitStatus === 'all' ? 'No records yet' : `Nothing ${(WAIT_STATUSES.find(x => x[0] === _waitStatus) || ['', _waitStatus])[1].toLowerCase()}`;
            tbody.innerHTML = `<tr><td colspan="9" class="wait-empty">${word}.</td></tr>`;
            if (tfoot) tfoot.innerHTML = '';
            return;
        }
        tbody.innerHTML = list.map(r => {
            const st = _waitSt(r);
            const opts = WAIT_STATUSES.map(([v, l]) => `<option value="${v}"${v === st ? ' selected' : ''}>${l}</option>`).join('');
            const hot = r.wanted_month && r.wanted_month === openMonth;
            return `<tr data-wait-id="${escapeHtml(r.id)}"${hot ? ' class="wait-this-month"' : ''}>
                <td>${escapeHtml(_matDay(r.entry_date) || '—')}</td>
                <td><b>${escapeHtml(r.customer_name || '—')}</b></td>
                <td>${escapeHtml(r.po_number || '—')}</td>
                <td>${escapeHtml(r.breed || 'Any')}</td>
                <td class="num">${fmt(r.qty)}</td>
                <td>${escapeHtml(r.wanted_month ? _waitMonthLabel(r.wanted_month) : '—')}</td>
                <td title="${escapeHtml(r.remark || '')}">${escapeHtml(r.remark || '')}</td>
                <td><select class="wait-status st-${st}" onchange="setWaitStatus(this.closest('tr').dataset.waitId, this.value)">${opts}</select></td>
                <td style="white-space:nowrap;text-align:right">
                    <button type="button" class="wait-ico" title="Edit" aria-label="Edit" onclick="openWaitForm(this.closest('tr').dataset.waitId)">✎</button>
                    <button type="button" class="wait-ico del" title="Delete" aria-label="Delete" onclick="deleteWaitEntry(this.closest('tr').dataset.waitId)">✕</button>
                </td>
            </tr>`;
        }).join('');
        const tot = list.reduce((s, r) => s + (Number(r.qty) || 0), 0);
        if (tfoot) tfoot.innerHTML = `<tr><td colspan="4">${list.length} record${list.length === 1 ? '' : 's'}</td><td class="num">${fmt(tot)}</td><td colspan="4"></td></tr>`;
    }

    function _waitBreeds() {
        const set = new Set();
        (allMatGroups || []).forEach(g => { if (g.breed) set.add(g.breed); });
        return [...set].sort();
    }
    function openWaitForm(id) {
        if (_waitMissing) { renderWaitList(); return; }
        const form = document.getElementById('wait-form');
        if (!form) return;
        const r = id ? waitRows.find(x => String(x.id) === String(id)) : null;
        _waitEditId = r ? r.id : null;
        const today = new Date();
        const iso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
        const set = (k, v) => { const el = document.getElementById(k); if (el) el.value = v == null ? '' : v; };
        set('wf-date', r ? (r.entry_date || '') : iso);
        set('wf-customer', r ? r.customer_name : '');
        set('wf-po', r ? r.po_number : '');
        set('wf-breed', r ? r.breed : '');
        set('wf-qty', r ? r.qty : '');
        set('wf-month', r ? (r.wanted_month || '') : ((typeof activeMonthKey === 'string' && /^\d{4}-\d{2}$/.test(activeMonthKey)) ? activeMonthKey : ''));
        set('wf-remark', r ? r.remark : '');
        const dl = document.getElementById('wf-breed-list');
        if (dl) dl.innerHTML = _waitBreeds().map(b => `<option value="${escapeHtml(b)}"></option>`).join('');
        const msg = document.getElementById('wf-msg'); if (msg) msg.textContent = '';
        const save = document.getElementById('wf-save'); if (save) save.textContent = r ? 'Save changes' : 'Save';
        form.classList.remove('hidden');
        const c = document.getElementById('wf-customer'); if (c) c.focus();
    }
    function closeWaitForm() {
        const form = document.getElementById('wait-form');
        if (form) form.classList.add('hidden');
        _waitEditId = null;
    }
    async function saveWaitEntry() {
        if (typeof MJMAccess !== 'undefined' && !MJMAccess.requireOperationAction('stock', 'manage')) return;
        const val = k => { const el = document.getElementById(k); return el ? String(el.value || '').trim() : ''; };
        const msg = document.getElementById('wf-msg');
        const say = t => { if (msg) msg.textContent = t; };
        const customer = val('wf-customer');
        const qty = parseInt(val('wf-qty'), 10);
        if (!customer) return say('Key the customer name.');
        if (!Number.isFinite(qty) || qty <= 0) return say('Key a quantity above nought.');
        const me = (typeof MJMAccess !== 'undefined' && MJMAccess.user && MJMAccess.user()) || null;
        const now = new Date().toISOString();
        const row = {
            entry_date: val('wf-date') || null,
            customer_name: customer,
            po_number: val('wf-po') || null,
            breed: val('wf-breed') || null,
            qty,
            wanted_month: val('wf-month') || null,
            remark: val('wf-remark') || null,
            updated_by: (me && me.email) || null,
            updated_at: now
        };
        const btn = document.getElementById('wf-save');
        if (btn) btn.disabled = true;
        try {
            if (_waitEditId != null) {
                const { error } = await _supabase.from(WAIT_TABLE).update(row).eq('id', _waitEditId);
                if (error) throw error;
                const i = waitRows.findIndex(x => String(x.id) === String(_waitEditId));
                if (i !== -1) waitRows[i] = { ...waitRows[i], ...row };
            } else {
                const ins = { ...row, status: 'waiting', created_by: (me && me.email) || null };
                const { data, error } = await _supabase.from(WAIT_TABLE).insert(ins).select().single();
                if (error) throw error;
                waitRows.push(data || { id: 'local-' + Date.now(), ...ins, created_at: now });
                if (_waitStatus !== 'waiting' && _waitStatus !== 'all') setWaitStatusFilter('waiting');
            }
            closeWaitForm();
            renderWaitList();
        } catch (e) {
            say('Not saved: ' + ((e && e.message) || e));
        } finally {
            if (btn) btn.disabled = false;
        }
    }
    async function setWaitStatus(id, st) {
        if (typeof MJMAccess !== 'undefined' && !MJMAccess.requireOperationAction('stock', 'manage')) { renderWaitList(); return; }
        const i = waitRows.findIndex(x => String(x.id) === String(id));
        if (i === -1) return;
        const was = waitRows[i];
        const me = (typeof MJMAccess !== 'undefined' && MJMAccess.user && MJMAccess.user()) || null;
        const patch = { status: st, updated_by: (me && me.email) || null, updated_at: new Date().toISOString() };
        waitRows[i] = { ...was, ...patch };
        renderWaitList();
        const { error } = await _supabase.from(WAIT_TABLE).update(patch).eq('id', id);
        if (error) {
            waitRows[i] = was;
            renderWaitList();
            const m = String(error.message || error);
            alert(/check constraint|status_check|23514/i.test(m + ' ' + (error.code || ''))
                ? 'Status not saved — the database still has the old three statuses. Run shared/RUN_ME_waiting_list_four_statuses.sql in the Supabase SQL Editor first.'
                : 'Status not saved: ' + m);
        }
    }
    async function deleteWaitEntry(id) {
        if (typeof MJMAccess !== 'undefined' && !MJMAccess.requireOperationAction('stock', 'manage')) return;
        const r = waitRows.find(x => String(x.id) === String(id));
        if (!r) return;
        if (!confirm(`Delete ${r.customer_name || 'this record'} · ${(Number(r.qty) || 0).toLocaleString('en-MY')}? A record that is no longer needed can be set to Cancelled instead, which keeps it.`)) return;
        const { error } = await _supabase.from(WAIT_TABLE).delete().eq('id', id);
        if (error) { alert('Not deleted: ' + (error.message || error)); return; }
        waitRows = waitRows.filter(x => String(x.id) !== String(id));
        renderWaitList();
    }
    window.setWaitStatusFilter = setWaitStatusFilter;
    window.openWaitForm   = openWaitForm;
    window.closeWaitForm  = closeWaitForm;
    window.saveWaitEntry  = saveWaitEntry;
    window.setWaitStatus  = setWaitStatus;
    window.deleteWaitEntry = deleteWaitEntry;

    /* ══════════════════════════════════════════════════════════════════
       THE ALLOCATE ORDERS BUTTON MOVES. The office: "allocate Order是可以
       移来移去的" — it sat over the right-hand end of the table. A press
       that moved it more than a few pixels is a move, not a click, so it
       does not open the drawer. Where it was left is kept on this machine,
       and it is clamped back inside the window on every resize so it can
       never be parked somewhere nobody can reach.
       ══════════════════════════════════════════════════════════════════ */
    const ALLOC_FAB_POS_KEY = 'mjm_alloc_fab_pos';
    function _placeAllocFab(fab, x, y) {
        const w = fab.offsetWidth || 200, h = fab.offsetHeight || 48;
        const nx = Math.max(6, Math.min(window.innerWidth  - w - 6, x));
        const ny = Math.max(6, Math.min(window.innerHeight - h - 6, y));
        fab.style.left = nx + 'px'; fab.style.top = ny + 'px';
        fab.style.right = 'auto'; fab.style.bottom = 'auto';
        return { x: nx, y: ny };
    }
    function setupAllocFabDrag() {
        const fab = document.getElementById('alloc-fab');
        if (!fab || fab._dragWired) return;
        fab._dragWired = true;
        // The click is ours, so a drag can swallow it.
        fab.removeAttribute('onclick');
        fab.addEventListener('click', (e) => {
            if (fab._moved) { fab._moved = false; e.preventDefault(); return; }
            toggleAllocDrawer();
        });
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(ALLOC_FAB_POS_KEY) || 'null'); } catch (_) {}
        const restore = () => {
            if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) && fab.offsetWidth) _placeAllocFab(fab, saved.x, saved.y);
        };
        restore();
        // It is display:none until the Stock tab opens, so it has no size to
        // clamp with yet — place it again the first time it is shown.
        new MutationObserver(restore).observe(fab, { attributes: true, attributeFilter: ['class'] });
        let start = null;
        fab.addEventListener('pointerdown', (e) => {
            if (e.button !== undefined && e.button !== 0) return;
            const r = fab.getBoundingClientRect();
            start = { px: e.clientX, py: e.clientY, x: r.left, y: r.top, moved: false, id: e.pointerId };
        });
        window.addEventListener('pointermove', (e) => {
            if (!start || e.pointerId !== start.id) return;
            const dx = e.clientX - start.px, dy = e.clientY - start.py;
            if (!start.moved && Math.hypot(dx, dy) < 6) return;
            if (!start.moved) { start.moved = true; fab.classList.add('fab-dragging'); }
            _placeAllocFab(fab, start.x + dx, start.y + dy);
        });
        const end = (e) => {
            if (!start || (e && e.pointerId !== start.id)) return;
            if (start.moved) {
                fab._moved = true;
                fab.classList.remove('fab-dragging');
                const r = fab.getBoundingClientRect();
                saved = { x: r.left, y: r.top };
                try { localStorage.setItem(ALLOC_FAB_POS_KEY, JSON.stringify(saved)); } catch (_) {}
            }
            start = null;
        };
        window.addEventListener('pointerup', end);
        window.addEventListener('pointercancel', end);
        window.addEventListener('resize', () => {
            if (fab.style.left) { const r = fab.getBoundingClientRect(); _placeAllocFab(fab, r.left, r.top); }
        });
    }
    document.addEventListener('DOMContentLoaded', setupAllocFabDrag);

    // The age of a batch's seedlings as at TODAY, off its seed-in date,
    // in whole months the way the Batch Record counts them (days / 30.44).
    // Small and muted under the Maturity Date; nothing where the batch
    // has no seed-in row, rather than a guess.
    function seedlingAgeMonths(seedIn, now) {
        if (!seedIn) return null;
        const t = new Date(seedIn);
        if (isNaN(t)) return null;
        const days = Math.max(0, Math.floor(((now || new Date()) - t) / 86400000));
        return Math.floor(days / 30.44);
    }
    function seedlingAgeHtml(seedIn) {
        const m = seedlingAgeMonths(seedIn);
        if (m == null) return '';
        return `<div class="mat-age" title="Seedling age today, from the batch seed-in date">(${m} ${m === 1 ? 'Month' : 'Months'})</div>`;
    }

    function escapeHtml(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }

    // ONE normaliser for a human-keyed order reference — AL rows and one of
    // the duplicate salesweb keyings carry a leading "#" that is formatting,
    // not identity. Shared by the AL join, the order dedupe and the
    // spent-allocation test, so the three cannot drift.
    const _normOrderKey = v => String(v || '').trim().toUpperCase().replace(/[^0-9A-Z]/g, '');

    let allCustomerOrders = [];
    // All ALs from shared_al_orders. Held at module scope so the Allocate FAB
    // can detect "orphan" ALs (ALs with balance > 0 that have no matching
    // salesweb_customer_orders row, and therefore never appear in either
    // Active or Past tabs).
    let allAls = [];
    // Scheduled collection qty per booking_date (YYYY-MM-DD), summed across
    // every active order. Populated by loadCustomerOrders() so the Order
    // Monitoring dashboard can show week-level totals without re-querying.
    let allBookingsByDate = {};
    // Delivery-order rows for the Collected-by-month chart. Each entry is
    // { delivery_date, total_qty, status } — non-cancelled only.
    let allDoRecords = [];

    async function loadCustomerOrders() {
        try {
            const monthStartStr = (() => {
                const d = new Date(); d.setDate(1);
                return d.toISOString().slice(0,10);
            })();

            const [ordRes, _itemsRes, _collRes, _bookRes, _alRes, _doRes] = await Promise.all([
                _supabase.from('salesweb_customer_orders')
                    .select('id,order_number,customer_name,billing_name,total,status,created_at,payment_terms,collected_qty,collected_at')
                    .order('created_at', { ascending: true }),
                _supabase.from('salesweb_order_items').select('order_id,quantity,unit_price,subtotal'),
                _supabase.from('salesweb_order_collections').select('order_id,collected_qty,collected_at')
                    .then(r => r, e => ({ data: null, error: e })),
                _supabase.from('shared_collection_bookings')
                    .select('order_number,booking_date,collection_qty,status')
                    .gte('booking_date', monthStartStr)
                    .not('status', 'in', '("cancelled")')
                    .then(r => r, e => ({ data: null, error: e })),
                // ── AL (Allocation Letter) is the source of truth for ordered
                //    qty and balance to collect. Customer Order Management
                //    overrides its own numbers with the AL's values so that
                //    any AL amendment flows through here automatically.
                _supabase.from('shared_al_orders')
                    .select('al_number,order_number,order_date,customer_name,quantity_ordered,balance_quantity,status,remark,created_at')
                    .then(r => r, e => ({ data: null, error: e })),
                // ── DO records drive the Collected-qty-by-month chart.
                //    A DO row IS a collection: the customer signed for the
                //    listed qty on that delivery_date. Cancelled DOs are
                //    excluded so they don't inflate the bar.
                _supabase.from('shared_do_records')
                    .select('do_number,al_number,delivery_date,total_qty,status,remark')
                    .then(r => r, e => ({ data: null, error: e }))
            ]);

            const orders = ordRes.data || [];
            const items  = _itemsRes.data || [];
            const collections = _collRes?.data;
            const bookings    = _bookRes?.data || [];
            const alRows      = _alRes?.data || [];
            allAls = alRows;
            allDoRecords = (_doRes?.data || []).filter(d => {
                const s = String(d.status || '').toLowerCase();
                return s !== 'cancelled';
            });

            // Live DO sum per AL — the same figure the AL List
            // (operation_booking.html / operation_ba.html) computes for its
            // own "Cumul. Collect" / "Balance" columns: a straight sum of
            // shared_do_records.total_qty grouped by al_number, over the
            // rows already filtered non-cancelled at line 1029-1032, minus
            // calibration DOs (CAL-…, see _isCalibrationDo — a stock
            // calibration is not a customer collection and must not count
            // toward it, same exclusion the dashboard cards above already
            // apply to monthCollected).
            //
            // This is what the AL override below now reads instead of the
            // STORED shared_al_orders.balance_quantity column. That column
            // is maintained by incrementing/decrementing it on each DO
            // create/delete over in operation_delivery.html — a value kept
            // in step by hand, one DO at a time, rather than derived. The
            // AL List never trusts it either, for the same reason: any
            // missed update on any one of an AL's DOs leaves this page
            // reporting a balance that disagrees with the DOs themselves,
            // which are the actual evidence of what was delivered. Summing
            // them fresh on every load is what keeps this page unable to
            // drift out of step with the AL List, rather than merely
            // usually agreeing with it.
            const doQtyByAlNumber = {};
            allDoRecords.forEach(d => {
                if (!d.al_number || _isCalibrationDo(d)) return;
                doQtyByAlNumber[d.al_number] = (doQtyByAlNumber[d.al_number] || 0) + (Number(d.total_qty) || 0);
            });

            // Index ALs by the customer order number they're linked to.
            // Punctuation-stripped on both sides of the match below — AL
            // order_numbers are commonly keyed in with a leading "#"
            // ("#4EB8U6") that the salesweb order itself never carries, so
            // an exact-match lookup silently missed the AL entirely: no AL
            // number shown on the row, and the order fell back to
            // salesweb's own (unset) collected qty instead of the DOs
            // actually issued against it — reading fully outstanding when
            // the AL List already had it at zero. Same normaliser shape as
            // _normBatchKey/_normPlotKey below, for the same reason: a
            // human-keyed reference carries formatting that isn't part of
            // the identity.
            //
            // If a single order_number happens to map to multiple ALs (e.g.
            // partial replacements), prefer the row with the highest
            // balance_quantity so the totals stay consistent for the user.
            const normOrderKey = _normOrderKey;
            const alByOrderNumber = {};
            alRows.forEach(a => {
                if (!a.order_number) return;
                const k = normOrderKey(a.order_number);
                if (!k) return;
                const cur = alByOrderNumber[k];
                if (!cur || (Number(a.balance_quantity)||0) > (Number(cur.balance_quantity)||0)) {
                    alByOrderNumber[k] = a;
                }
            });

            const itemsByOrder = {};
            items.forEach(it => {
                if (!itemsByOrder[it.order_id]) itemsByOrder[it.order_id] = { qty: 0, amt: 0 };
                itemsByOrder[it.order_id].qty += (it.quantity || 0);
                itemsByOrder[it.order_id].amt += (it.subtotal || 0);
            });

            const collByOrder = {};
            if (collections && collections.length) {
                collections.forEach(c => {
                    if (!c.collected_at) return;
                    const k = monthKey(new Date(c.collected_at));
                    if (!collByOrder[c.order_id]) collByOrder[c.order_id] = {};
                    collByOrder[c.order_id][k] = (collByOrder[c.order_id][k] || 0) + (c.collected_qty || 0);
                });
            }
            if (!collections || !collections.length) {
                orders.forEach(o => {
                    if (o.collected_qty && o.collected_at) {
                        const k = monthKey(new Date(o.collected_at));
                        collByOrder[o.id] = { [k]: o.collected_qty };
                    }
                });
            }

            const bookByOrderNumber = {};
            const bookByOrderNumberByDay = {};
            bookings.forEach(b => {
                if (!b.order_number || !b.booking_date) return;
                const monthK = b.booking_date.slice(0, 7);
                const dayK   = b.booking_date.slice(0, 10);
                const qty    = Number(b.collection_qty || 0);
                if (!bookByOrderNumber[b.order_number]) bookByOrderNumber[b.order_number] = {};
                bookByOrderNumber[b.order_number][monthK] = (bookByOrderNumber[b.order_number][monthK] || 0) + qty;
                if (!bookByOrderNumberByDay[b.order_number]) bookByOrderNumberByDay[b.order_number] = {};
                bookByOrderNumberByDay[b.order_number][dayK] = (bookByOrderNumberByDay[b.order_number][dayK] || 0) + qty;
            });

            allCustomerOrders = orders.map(o => {
                const it = itemsByOrder[o.id] || { qty: 0, amt: 0 };
                const colByMonth = collByOrder[o.id] || {};
                const bookByMonth = bookByOrderNumber[o.order_number] || {};
                const monthCollected = Object.values(colByMonth).reduce((s, v) => s + v, 0);

                // ── AL override (source-of-truth reconciliation) ──
                // When a matching AL row exists, prefer its quantity_ordered
                // and balance_quantity over what the salesweb tables imply.
                // This keeps Customer Order Management in lock-step with the
                // AL Manager — any AL amendment is reflected on next reload.
                const al = alByOrderNumber[normOrderKey(o.order_number)];
                let totalQty       = it.qty;
                let totalCollected = monthCollected;
                let balance        = totalQty - totalCollected;
                // An AL is treated as cancelled if its status column is
                // "Cancelled" OR the remark carries a "[CANCELLED]" prefix
                // (the pattern the AL Manager writes when a user cancels
                // an AL without changing the status column directly).
                const alCancelled  = !!al && (
                    al.status === 'Cancelled' ||
                    /\[CANCELLED\]/i.test(String(al.remark || ''))
                );
                // A closed AL is a second, separate terminal state — the
                // office decided this order's business is done, whatever
                // the remaining balance said, rather than that it never
                // happened. Same two-route detection as Cancelled, same
                // "[CLOSED]" tag Close AL writes in operation_booking.html.
                const alClosed = !alCancelled && !!al && (
                    al.status === 'Closed' ||
                    /\[CLOSED\]/i.test(String(al.remark || ''))
                );
                if (al) {
                    const alQty = Number(al.quantity_ordered);
                    if (!isNaN(alQty)) totalQty = alQty;
                    // doQtyByAlNumber, not al.balance_quantity — see the
                    // comment where that map is built. Same formula the AL
                    // List uses (al.quantity_ordered - cumulative DO qty),
                    // unclamped, so a genuine over-delivery reads the same
                    // negative balance on both screens instead of this one
                    // quietly floor-clamping to zero and disagreeing again.
                    const doQty    = doQtyByAlNumber[al.al_number] || 0;
                    totalCollected = doQty;
                    balance        = totalQty - doQty;
                }
                // Cancelling the AL kills the order for fulfillment
                // purposes — zero the balance so it stops inflating the
                // "pending to collect" totals in Customer Order Management.
                if (alCancelled) {
                    balance = 0;
                    totalCollected = 0;
                } else if (alClosed) {
                    // Closed only zeroes what's left to collect — the
                    // collection HISTORY (totalCollected) is real and
                    // stays, unlike Cancelled where the order never
                    // happened at all. Balance at 0 is what pulls a
                    // closed order out of "pending to collect", the
                    // weekly booking chart and the Outstanding filter,
                    // the same way Cancelled already does.
                    balance = 0;
                }

                let derivedStatus = o.status;
                if (alCancelled) {
                    derivedStatus = 'Cancelled';
                } else if (alClosed) {
                    derivedStatus = 'Closed';
                } else if (o.status !== 'Cancelled' && o.status !== 'Pending Payment') {
                    if      (totalCollected === 0)         derivedStatus = 'Paid · Pending Pickup';
                    else if (totalCollected >= totalQty)   derivedStatus = 'Completed';
                    else                                   derivedStatus = 'Partial · ' + Math.round((totalCollected/totalQty)*100) + '%';
                }
                return {
                    id: o.id,
                    orderNumber: o.order_number,
                    alNumber: al ? al.al_number : null,
                    customer: o.billing_name || o.customer_name,
                    orderDate: o.created_at ? new Date(o.created_at) : null,
                    totalQty,
                    totalAmount: o.total ?? it.amt,
                    rawStatus: o.status,
                    derivedStatus,
                    alCancelled,
                    alClosed,
                    paymentMethod: o.payment_terms || 'cash',
                    collectionsByMonth: colByMonth,
                    bookingsByMonth: bookByMonth,
                    bookingsByDay: bookByOrderNumberByDay[o.order_number] || {},
                    totalCollected,
                    balance
                };
            });

            // ── One real order, one row ──────────────────────────────────
            // Six orders sit in salesweb_customer_orders TWICE — once keyed
            // with a leading "#" and once without — and every reader then
            // counted the order twice: the Customer Orders drawer showed two
            // identical draggable 6DS520 cards of 2,580 pcs each, and the
            // Collection tab's Balance total carried 5,160 for one 2,580
            // order. Same rule as the batch list and the Seeds In form: one
            // order per normalised number, the NEWEST row wins, and the
            // survivor says so on its card (dupRows) rather than hiding it.
            // allIds keeps every duplicate's row id so an allocation written
            // against EITHER row still counts against the one order —
            // allocsForOrder reads it.
            {
                const byNorm = {};
                allCustomerOrders.forEach(o => {
                    const k = normOrderKey(o.orderNumber) || ('id:' + o.id);
                    (byNorm[k] = byNorm[k] || []).push(o);
                });
                allCustomerOrders = Object.values(byNorm).map(group => {
                    group.sort((a, b) =>
                        ((b.orderDate instanceof Date ? b.orderDate.getTime() : 0) -
                         (a.orderDate instanceof Date ? a.orderDate.getTime() : 0)));
                    const keep = group[0];
                    keep.dupRows = group.length;
                    keep.allIds  = group.map(g => g.id);
                    return keep;
                });
            }

            // Weekly Collection — only a booking belonging to an
            // order that still has balance left to collect counts, same
            // rule the Booking tab and the month "pending pickup" card
            // below apply. Built after allCustomerOrders so each day's
            // booked qty can be checked against its order's balance.
            // (And after the dedupe above, or a duplicated order's booked
            // qty would be summed twice — bookByOrderNumberByDay is keyed
            // on the order number both rows share.)
            allBookingsByDate = {};
            allCustomerOrders.forEach(o => {
                if ((Number(o.balance) || 0) <= 0) return;
                const days = bookByOrderNumberByDay[o.orderNumber];
                if (!days) return;
                Object.entries(days).forEach(([dayK, qty]) => {
                    allBookingsByDate[dayK] = (allBookingsByDate[dayK] || 0) + qty;
                });
            });

            renderActiveCustView();
            renderMonitoringDashboard();
            // renderPaymentStatusSummary removed — Customer Payment Status block deleted from UI.
        } catch(e) {
            console.warn('[Cust] load failed:', e);
            document.getElementById('cust-tbody').innerHTML = `<tr><td colspan="20" class="text-center py-8 text-[10px] text-red-500 font-bold uppercase tracking-widest">Failed to load customer orders</td></tr>`;
        }
    }

    // ── Order Monitoring Dashboard ───────────────────────────────────────────
    // Six stat cards + a 6-week scheduled trend strip. Driven entirely by
    // already-loaded data: allCustomerOrders (for month-level aggregates)
    // and allBookingsByDate (for week-level slicing).
    function _monStartOfWeek(d) {
        // ISO week — Monday as the first day.
        const x = new Date(d); x.setHours(0, 0, 0, 0);
        const day = x.getDay();              // 0 = Sun .. 6 = Sat
        const offset = (day === 0) ? -6 : (1 - day);
        x.setDate(x.getDate() + offset);
        return x;
    }
    function _monAddDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
    function _monDateKey(d)    { return d.toISOString().slice(0, 10); }
    function _monFmt(n)        { return (Number(n) || 0).toLocaleString(); }
    // A calibration DO is any shared_do_records row whose do_number starts
    // with the `CAL-` prefix — the convention used for bulk stock
    // corrections that are not real customer collections (e.g. BNN/UNN1
    // sales calibrations). The chart shows them in their own Calibration
    // bar so they never inflate the Collection figure, and the current-
    // month Collection card excludes them for the same reason.
    function _isCalibrationDo(d) {
        return /^CAL-/i.test(String((d && d.do_number) || ''));
    }
    // AL numbers whose order is cancelled (status, or a "[CANCELLED]"
    // remark — the pattern the auto-cancel-on-salesweb-cancel path writes).
    // A DO still on file against one of these isn't a real collection any
    // more than the order is, so anything reading allDoRecords for a
    // "collected this month" figure excludes them the same way Customer
    // Order Management's own row filters do — otherwise a cancelled
    // order's DO quietly keeps a dashboard total above what the order
    // list itself shows for the same month.
    function _cancelledAlSet() {
        const set = new Set();
        (allAls || []).forEach(a => {
            if (a.status === 'Cancelled' || /\[CANCELLED\]/i.test(String(a.remark || ''))) {
                if (a.al_number) set.add(a.al_number);
            }
        });
        return set;
    }

    function renderMonitoringDashboard() {
        const cardsEl = document.getElementById('mon-dash-cards');
        if (!cardsEl) return;

        const now = new Date();
        const monthKeyNow = now.toISOString().slice(0, 7);
        const todayKey    = _monDateKey(now);

        const asof = document.getElementById('mon-dash-asof');
        if (asof) asof.textContent = now.toLocaleString('en-MY', { month: 'long', year: 'numeric' });

        // Week boundaries — Mon..Sun (inclusive)
        const weekStart    = _monStartOfWeek(now);
        const weekEnd      = _monAddDays(weekStart, 6);
        const weekStartKey = _monDateKey(weekStart);
        const weekEndKey   = _monDateKey(weekEnd);

        // Per-order aggregates
        let monthSched = 0, monthCollected = 0, pendingPickup = 0;
        let pendingCollection = 0;

        (allCustomerOrders || []).forEach(o => {
            const paysFirst   = (o.paymentMethod || 'cash') !== 'credit';
            const isUnpaid = o.rawStatus === 'Pending Payment' || o.derivedStatus === 'Pending Payment';

            if (paysFirst && isUnpaid) return;
            if (o.rawStatus === 'Cancelled') return;

            // A booking only counts as "pending pickup" while its order
            // still has a balance left to collect — same rule Weekly
            // Collection and the Booking tab apply.
            if ((Number(o.balance) || 0) > 0) {
                pendingCollection += Number(o.balance) || 0;
                Object.entries(o.bookingsByDay || {}).forEach(([dayK, qty]) => {
                    if (dayK < todayKey) return;
                    const q = Number(qty || 0);
                    // Pending Pickup: today onward, no month boundary — a
                    // booking due next month is just as pending as one due
                    // this week. monthSched stays month-bound; it only
                    // feeds the Collection card's "% of month activity"
                    // below, a different question than what's still due.
                    pendingPickup += q;
                    if (dayK.slice(0, 7) === monthKeyNow) monthSched += q;
                });
            }
        });

        // `monthCollected` now sources from the same DO records the
        // Order & Collection chart uses — sum of total_qty on every
        // non-cancelled DO delivered in the current month. Keeps the
        // card in lock-step with the chart's current-month bar.
        //
        // Excludes calibration DOs (`CAL-…`) so a bulk stock calibration
        // never inflates the month's real collection figure, and DOs still
        // on file against a cancelled AL — same rule as the chart and as
        // Customer Order Management's own row filters — so a cancelled
        // order's DO doesn't inflate this card either.
        const cancelledAlSetForMonth = _cancelledAlSet();
        monthCollected = (allDoRecords || []).reduce((s, d) => {
            if (!d.delivery_date) return s;
            if (_isCalibrationDo(d)) return s;
            if (cancelledAlSetForMonth.has(d.al_number)) return s;
            return String(d.delivery_date).slice(0, 7) === monthKeyNow
                ? s + Number(d.total_qty || 0)
                : s;
        }, 0);

        // Week-level scheduled — slice the date-keyed map
        let weekSched = 0;
        Object.entries(allBookingsByDate || {}).forEach(([k, qty]) => {
            if (k >= weekStartKey && k <= weekEndKey) weekSched += Number(qty || 0);
        });

        const monthAttainment = (monthSched + monthCollected) > 0
            ? Math.round((monthCollected / (monthSched + monthCollected)) * 100)
            : (monthCollected > 0 ? 100 : 0);

        const dayMon  = (d) => d.toLocaleDateString('en-MY', { day: '2-digit', month: 'short' });
        // "Now"-anchored month label — e.g. "June 2026". Used in both the
        // "<Month> Scheduled" and "<Month> Collection" card labels so the
        // dashboard always names the live month it's reporting on.
        const monthLbl = now.toLocaleString('en-MY', { month: 'long', year: 'numeric' });
        const cards = [
            { label: 'Weekly Collection',          value: weekSched,         accent: 'blue',    sub: `${dayMon(weekStart)} – ${dayMon(weekEnd)}` },
            { label: 'Pending Pickup',              value: pendingPickup,     accent: 'indigo',  sub: 'Bookings from today onwards' },
            { label: `${monthLbl} Collection`,      value: monthCollected,    accent: 'emerald', sub: monthCollected ? `${monthAttainment}% of month activity` : 'No pickups recorded yet' },
            { label: 'Pending Collection',          value: pendingCollection, accent: 'amber',   sub: 'Balance across active orders' }
        ];
        const accents = {
            blue:    { bg: 'bg-blue-50',    text: 'text-blue-700',    label: 'text-blue-500'    },
            indigo:  { bg: 'bg-indigo-50',  text: 'text-indigo-700',  label: 'text-indigo-500'  },
            emerald: { bg: 'bg-emerald-50', text: 'text-emerald-700', label: 'text-emerald-600' },
            amber:   { bg: 'bg-amber-50',   text: 'text-amber-700',   label: 'text-amber-600'   }
        };
        cardsEl.innerHTML = cards.map(c => {
            const a = accents[c.accent];
            return `
              <div class="${a.bg} rounded-xl border border-slate-200 p-3">
                <div class="text-[9px] font-black ${a.label} uppercase tracking-widest leading-tight">${c.label}</div>
                <div class="text-2xl font-black ${a.text} leading-none mt-1">${_monFmt(c.value)}</div>
                <div class="text-[9px] font-bold text-slate-400 mt-1 leading-tight">${c.sub}</div>
              </div>`;
        }).join('');

        // Monthly Order vs Collection trend — 6 months at a time,
        // toggle 1st half (Jan–Jun) / 2nd half (Jul–Dec) of the current year.
        // Defaults to whichever half contains "now" so the chart opens on the
        // active period.
        renderMonthDashChart();
    }

    // ── Order vs Collection vs Calibration chart — full 12-month view of
    // the live year. Ordered qty buckets by the AL's order_date month;
    // Collected qty buckets by shared_do_records.delivery_date month for
    // every non-cancelled DO whose number does NOT start with `CAL-`;
    // Calibration qty buckets those `CAL-…` DOs (bulk stock corrections
    // that should not read as customer collections). The visible bar for
    // "now" is highlighted.
    //
    // Calibration is rendered per-month only when that month has any
    // calibration data — months without still show two bars (Order +
    // Collection) so a stock calibration in one month does not add a
    // zero-height column to every other month. The legend chip and the
    // header total's "· Calibrated N" segment appear only when the year
    // has calibration data at all.
    function renderMonthDashChart() {
        const bars     = document.getElementById('mon-dash-month-bars');
        const yearLbl  = document.getElementById('mon-dash-year');
        const totLabel = document.getElementById('mon-dash-year-total');
        const calLeg   = document.getElementById('mon-dash-cal-legend');
        if (!bars) return;

        const now  = new Date();
        const year = now.getFullYear();

        // "Order" qty buckets by the AL's order_date month — i.e. the
        // Approval Letter tab on Customer Order Monitoring. Falls back
        // to created_at when order_date isn't populated. (Previously this
        // pulled from allCustomerOrders, which is the salesweb-orders
        // table — not the same population as the AL list the user sees.)
        const orderByMonth       = {};
        const collectionByMonth  = {};
        const calibrationByMonth = {};
        (allAls || []).forEach(a => {
            const ds = a.order_date || a.created_at;
            if (!ds) return;
            const k = String(ds).slice(0, 7);
            orderByMonth[k] = (orderByMonth[k] || 0) + Number(a.quantity_ordered || 0);
        });
        const cancelledAlSet = _cancelledAlSet();
        (allDoRecords || []).forEach(d => {
            if (!d.delivery_date) return;
            const k   = String(d.delivery_date).slice(0, 7);
            const qty = Number(d.total_qty || 0);
            if (_isCalibrationDo(d)) {
                calibrationByMonth[k] = (calibrationByMonth[k] || 0) + qty;
            } else if (!cancelledAlSet.has(d.al_number)) {
                collectionByMonth[k] = (collectionByMonth[k] || 0) + qty;
            }
        });

        const months = [];
        for (let m = 0; m < 12; m++) {
            const k = `${year}-${String(m + 1).padStart(2, '0')}`;
            months.push({
                key: k,
                idx: m,
                label: new Date(year, m, 1).toLocaleString('en-MY', { month: 'short' }),
                order:       Number(orderByMonth[k]       || 0),
                collection:  Number(collectionByMonth[k]  || 0),
                calibration: Number(calibrationByMonth[k] || 0)
            });
        }
        const maxQ     = Math.max(1, ...months.flatMap(m => [m.order, m.collection, m.calibration]));
        const nowMonth = now.getMonth();

        bars.innerHTML = months.map(m => {
            const hasCal    = m.calibration > 0;
            const isCurrent = m.idx === nowMonth && year === now.getFullYear();
            const labelCls  = isCurrent ? 'text-blue-700 font-black' : 'text-slate-500 font-bold';
            // 3 columns when the month has calibration, 2 otherwise, so
            // an inactive month still reads the same as before this change.
            const colCls    = hasCal ? 'w-1/3' : 'w-1/2';
            const ho = Math.max(2, Math.round((m.order       / maxQ) * 80));
            const hc = Math.max(2, Math.round((m.collection  / maxQ) * 80));
            const hk = Math.max(2, Math.round((m.calibration / maxQ) * 80));
            const orderCol = `
                  <div class="flex flex-col items-center justify-end gap-0.5 ${colCls}">
                    <div class="text-[8px] font-black text-blue-700 leading-none">${m.order ? _monFmt(m.order) : '·'}</div>
                    <div class="w-full rounded-t-md bg-blue-500 hover:bg-blue-600 cursor-pointer transition-colors" style="height:${ho}px" title="${m.label} ${year} — Order: ${_monFmt(m.order)} qty (click for details)" data-month-key="${m.key}" data-bar-type="order"></div>
                  </div>`;
            const collCol = `
                  <div class="flex flex-col items-center justify-end gap-0.5 ${colCls}">
                    <div class="text-[8px] font-black text-emerald-700 leading-none">${m.collection ? _monFmt(m.collection) : '·'}</div>
                    <div class="w-full rounded-t-md bg-emerald-500 hover:bg-emerald-600 cursor-pointer transition-colors" style="height:${hc}px" title="${m.label} ${year} — Collection: ${_monFmt(m.collection)} qty (click for details)" data-month-key="${m.key}" data-bar-type="collection"></div>
                  </div>`;
            const calCol = hasCal ? `
                  <div class="flex flex-col items-center justify-end gap-0.5 ${colCls}">
                    <div class="text-[8px] font-black text-violet-700 leading-none">${_monFmt(m.calibration)}</div>
                    <div class="w-full rounded-t-md bg-violet-500 hover:bg-violet-600 cursor-pointer transition-colors" style="height:${hk}px" title="${m.label} ${year} — Calibration: ${_monFmt(m.calibration)} qty (click for details)" data-month-key="${m.key}" data-bar-type="calibration"></div>
                  </div>` : '';
            return `
              <div class="flex flex-col items-stretch gap-1 h-full">
                <div class="flex items-end justify-center gap-0.5 flex-1">
                  ${orderCol}${collCol}${calCol}
                </div>
                <div class="text-[10px] ${labelCls} leading-tight text-center">${m.label}</div>
              </div>`;
        }).join('');

        const totOrder = months.reduce((s, m) => s + m.order,       0);
        const totColl  = months.reduce((s, m) => s + m.collection,  0);
        const totCal   = months.reduce((s, m) => s + m.calibration, 0);
        if (yearLbl)  yearLbl.textContent  = String(year);
        if (totLabel) {
            // "· Calibrated N" only when there is calibration data this year,
            // matching the per-month rule so the totals line stays clean.
            let text = `Order ${_monFmt(totOrder)} · Collected ${_monFmt(totColl)}`;
            if (totCal > 0) text += ` · Calibrated ${_monFmt(totCal)}`;
            totLabel.textContent = text;
        }
        if (calLeg) calLeg.style.display = totCal > 0 ? '' : 'none';

        // Wire bar clicks once. Delegation handles every month/type pair.
        if (!bars._wiredDrill) {
            bars.addEventListener('click', e => {
                const t = e.target.closest('[data-bar-type]');
                if (!t) return;
                openMonDashDrill(t.dataset.monthKey, t.dataset.barType);
            });
            bars._wiredDrill = true;
        }
    }

    // ── Click-through drilldown ─────────────────────────────────────
    // Show the actual rows behind a single bar:
    //   • order      → every customer order created in that month
    //   • collection → every non-cancelled DO delivered in that month
    function openMonDashDrill(monthKey, barType) {
        if (!monthKey || !barType) return;
        const modal     = document.getElementById('mon-dash-drill-modal');
        const eyebrow   = document.getElementById('mon-dash-drill-eyebrow');
        const titleEl   = document.getElementById('mon-dash-drill-title');
        const subEl     = document.getElementById('mon-dash-drill-sub');
        const body      = document.getElementById('mon-dash-drill-body');
        if (!modal || !body) return;

        const [yStr, mStr] = monthKey.split('-');
        const monthLabel = new Date(Number(yStr), Number(mStr) - 1, 1)
            .toLocaleString('en-MY', { month: 'long', year: 'numeric' });

        let rows = [];
        let columns = [];
        let total = 0;
        // Each entry in `rows` is an aligned array of <td> cells; `columns`
        // is the matching list of headers. Renderer just zips them.
        if (barType === 'order') {
            eyebrow.textContent = '📦 Order qty · click-through';
            titleEl.textContent = `${monthLabel} · Approval Letters`;
            columns = ['Order date', 'AL #', 'Customer', 'Qty'];
            (allAls || []).forEach(a => {
                const ds = a.order_date || a.created_at;
                if (!ds) return;
                if (String(ds).slice(0, 7) !== monthKey) return;
                const qty = Number(a.quantity_ordered || 0);
                total += qty;
                rows.push({
                    sort: String(ds).slice(0, 10),
                    cells: [
                        `<td class="py-2 pr-3 font-bold text-slate-600">${String(ds).slice(0, 10)}</td>`,
                        `<td class="py-2 pr-3 font-black text-blue-700">${a.al_number || '—'}</td>`,
                        `<td class="py-2 pr-3 truncate" style="max-width:280px">${a.customer_name || '—'}</td>`,
                        `<td class="py-2 pr-3 font-black text-emerald-700">${_monFmt(qty)}</td>`
                    ]
                });
            });
        } else if (barType === 'calibration') {
            // Same shape as the Collection drilldown, but filtered to the
            // `CAL-…` DOs that the chart split off into its own bar.
            eyebrow.textContent = '⚙️ Calibration qty · click-through';
            titleEl.textContent = `${monthLabel} · Calibration DOs`;
            columns = ['Delivery date', 'DO #', 'Note', 'Qty'];
            (allDoRecords || []).forEach(d => {
                if (!d.delivery_date) return;
                if (!_isCalibrationDo(d)) return;
                if (String(d.delivery_date).slice(0, 7) !== monthKey) return;
                const qty = Number(d.total_qty || 0);
                total += qty;
                rows.push({
                    sort: String(d.delivery_date).slice(0, 10),
                    cells: [
                        `<td class="py-2 pr-3 font-bold text-slate-600">${String(d.delivery_date).slice(0, 10)}</td>`,
                        `<td class="py-2 pr-3 font-black text-violet-700">${d.do_number || '—'}</td>`,
                        `<td class="py-2 pr-3 truncate" style="max-width:320px">${d.remark || ''}</td>`,
                        `<td class="py-2 pr-3 font-black text-violet-700">${_monFmt(qty)}</td>`
                    ]
                });
            });
        } else {
            eyebrow.textContent = '🚚 Collection qty · click-through';
            titleEl.textContent = `${monthLabel} · Delivery Orders`;
            columns = ['Delivery date', 'AL #', 'DO #', 'Customer', 'Qty'];
            (allDoRecords || []).forEach(d => {
                if (!d.delivery_date) return;
                // Skip calibration DOs — they show under their own bar and
                // must not double-count here.
                if (_isCalibrationDo(d)) return;
                if (String(d.delivery_date).slice(0, 7) !== monthKey) return;
                const qty = Number(d.total_qty || 0);
                total += qty;
                rows.push({
                    sort: String(d.delivery_date).slice(0, 10),
                    cells: [
                        `<td class="py-2 pr-3 font-bold text-slate-600">${String(d.delivery_date).slice(0, 10)}</td>`,
                        `<td class="py-2 pr-3 text-[10px] text-slate-500">${d.al_number || ''}</td>`,
                        `<td class="py-2 pr-3 font-black text-blue-700">${d.do_number || '—'}</td>`,
                        `<td class="py-2 pr-3 truncate" style="max-width:240px">${d.remark || ''}</td>`,
                        `<td class="py-2 pr-3 font-black text-emerald-700">${_monFmt(qty)}</td>`
                    ]
                });
            });
        }
        rows.sort((a, b) => (b.sort || '').localeCompare(a.sort || ''));

        subEl.textContent = `${rows.length} row${rows.length === 1 ? '' : 's'} · ${_monFmt(total)} qty total`;

        if (!rows.length) {
            body.innerHTML = '<div class="text-[12px] text-slate-500 font-bold text-center py-10">No rows for this month.</div>';
        } else {
            body.innerHTML = `
              <div class="overflow-x-auto">
                <table class="w-full text-[11px]">
                  <thead><tr class="text-left text-slate-500 font-black uppercase tracking-widest text-[9px] border-b border-slate-200">
                    ${columns.map(c => `<th class="py-2 pr-3">${c}</th>`).join('')}
                  </tr></thead>
                  <tbody class="text-slate-700">
                    ${rows.map(r => `<tr class="border-b border-slate-100 hover:bg-slate-50">${r.cells.join('')}</tr>`).join('')}
                  </tbody>
                </table>
              </div>`;
        }
        modal.classList.add('open');
    }

    function closeMonDashDrill() {
        const modal = document.getElementById('mon-dash-drill-modal');
        if (modal) modal.classList.remove('open');
    }
    window.openMonDashDrill  = openMonDashDrill;
    window.closeMonDashDrill = closeMonDashDrill;

    function customerActiveMonths() {
        const now = new Date();
        const startKey = monthKey(now);
        const present = new Set([startKey]);

        // Booking tab is forward-looking only — current month plus any
        // future month with a booking. Past collection history moved to
        // its own Collection tab (renderCollectionGrid()), which isn't
        // bounded to "now onward" the way this one deliberately is.
        (allCustomerOrders || []).forEach(r => {
            Object.entries(r.bookingsByMonth || {}).forEach(([k, v]) => {
                if (v && k >= startKey) present.add(k);
            });
        });

        return Array.from(present).sort().map(k => {
            const [y, m] = k.split('-').map(Number);
            const d = new Date(y, m - 1, 1);
            return { key: k, label: d.toLocaleString('en-MY', { month: 'short', year: 'numeric' }), date: d };
        });
    }

    function pillFor(derived, paymentMethod) {
        if (!derived) return ['pill-pending', '—'];
        if (derived === 'Cancelled') return ['pill-cancelled', 'Cancelled'];
        if (derived === 'Closed') return ['pill-closed', 'Closed'];

        // Credit-terms orders carry a "Credit" label regardless of pay status,
        // with the collection stage appended when partial / completed.
        if ((paymentMethod || 'cash') === 'credit') {
            if (derived === 'Completed')             return ['pill-completed', 'Credit · Completed'];
            if (derived === 'Pending Payment')       return ['pill-partial',   'Credit'];
            if (derived === 'Paid · Pending Pickup') return ['pill-paid',      'Credit'];
            if (derived.startsWith('Partial'))       return ['pill-partial',   'Credit · ' + derived.replace(/^Partial\s*·\s*/, '')];
            return ['pill-paid', 'Credit'];
        }

        if (derived === 'Pending Payment')         return ['pill-pending',   'Unpaid'];
        if (derived === 'Completed')               return ['pill-completed', 'Completed'];
        if (derived === 'Paid · Pending Pickup')   return ['pill-paid',      'Paid'];
        if (derived.startsWith('Partial'))         return ['pill-partial',   derived];
        return ['pill-paid', derived];
    }

    // Pagination state for the customer grid. Page resets to 1 whenever
    // the search input or filter dropdown changes (handled below). Shared
    // between the Booking and Collection tabs — they page through the same
    // list of orders, just showing different columns for each.
    const CUST_PAGE_SIZE = 10;
    let _custPage = 1;
    let _custSearchLast = '';
    let _custFilterLast = '';
    let _custMainTab = 'booking';

    // Collection tab's month columns only ever grow — every month with an
    // actual collection stays forever, unlike Booking's current-month-
    // onward window. Collapsed to the most recent few by default; the
    // toggle button (#coll-months-toggle) switches this and re-renders.
    // Total Collected/Balance are unaffected either way, since those sum
    // every month regardless of which are shown — see renderCollectionGrid().
    const COLL_MONTHS_DEFAULT = 6;
    let _collMonthsExpanded = false;
    function toggleCollMonths() {
        _collMonthsExpanded = !_collMonthsExpanded;
        renderCollectionGrid();
    }
    window.toggleCollMonths = toggleCollMonths;

    // Order-status filter — a custom dropdown (see .cf-* in the HTML) in
    // place of the state a native <select> would otherwise hold.
    let _custFilter = 'all';
    const CUST_FILTER_LABELS = { all: 'All Orders', outstanding: 'Outstanding Balance', cancelled: 'Cancelled Orders', closed: 'Closed Orders', completed: 'Completed Orders' };

    function toggleCustFilterMenu(e) {
        e && e.stopPropagation();
        const menu = document.getElementById('cust-filter-menu');
        const btn  = document.getElementById('cust-filter-btn');
        const opening = menu.classList.contains('hidden');
        menu.classList.toggle('hidden', !opening);
        btn.classList.toggle('open', opening);
    }
    window.toggleCustFilterMenu = toggleCustFilterMenu;

    function selectCustFilter(value) {
        _custFilter = value;
        document.getElementById('cust-filter-label').textContent = CUST_FILTER_LABELS[value] || 'All Orders';
        document.querySelectorAll('#cust-filter-menu .cf-opt').forEach(el => el.classList.toggle('active', el.dataset.value === value));
        document.getElementById('cust-filter-menu').classList.add('hidden');
        document.getElementById('cust-filter-btn').classList.remove('open');
        renderActiveCustView();
    }
    window.selectCustFilter = selectCustFilter;

    document.addEventListener('click', (e) => {
        const wrap = document.getElementById('cust-filter-wrap');
        if (wrap && !wrap.contains(e.target)) {
            document.getElementById('cust-filter-menu')?.classList.add('hidden');
            document.getElementById('cust-filter-btn')?.classList.remove('open');
        }
    });

    function selectCustMainTab(tab) {
        _custMainTab = (tab === 'collection' || tab === 'return') ? tab : 'booking';
        document.querySelectorAll('#cust-main-tabs .ph-tab').forEach(b => b.classList.toggle('active', b.dataset.mainTab === _custMainTab));
        document.getElementById('cust-view-booking').classList.toggle('hidden', _custMainTab !== 'booking');
        document.getElementById('cust-view-collection').classList.toggle('hidden', _custMainTab !== 'collection');
        const rv = document.getElementById('cust-view-return');
        if (rv) rv.classList.toggle('hidden', _custMainTab !== 'return');
        renderActiveCustView();
    }
    window.selectCustMainTab = selectCustMainTab;

    function renderActiveCustView() {
        if (_custMainTab === 'collection') renderCollectionGrid();
        else if (_custMainTab === 'return') { if (window.MJMReturnTab) window.MJMReturnTab.render(); }
        else renderCustomerGrid();
    }
    window.renderActiveCustView = renderActiveCustView;

    function renderCustomerGrid() {
        const thead  = document.getElementById('cust-thead');
        const tbody  = document.getElementById('cust-tbody');
        const tfoot  = document.getElementById('cust-tfoot');
        const search = (document.getElementById('cust-search')?.value || '').toLowerCase().trim();
        const filter = _custFilter;

        // Reset to page 1 if the user changed the search or filter (so
        // they don't land on an empty page 5 of a fresh result set).
        if (search !== _custSearchLast || filter !== _custFilterLast) {
            _custPage = 1;
            _custSearchLast = search;
            _custFilterLast = filter;
        }

        const months = customerActiveMonths();
        const nowKey = monthKey(new Date());

        thead.innerHTML = `
            <tr>
                <th class="h-cust" style="width:38px;">#</th>
                <th class="h-cust" style="min-width:200px;">Customer</th>
                <th>Order Month</th>
                <th>Status</th>
                <th class="h-tot">Balance</th>
                ${months.map(m => `<th class="h-mo${m.key===nowKey?' is-now':''}">${m.label.replace(' ','<br>')}</th>`).join('')}
            </tr>`;

        let allRows = allCustomerOrders.filter(r => {
            // Visibility rule (per product spec):
            //   • Cash or Prepaid + Unpaid → HIDE (customer hasn't paid yet)
            //   • Cash or Prepaid + Paid (any collection state) → SHOW
            //   • Credit payment (any state) → SHOW (treated like an invoice flow)
            //   Prepaid only holds its stock longer on Sales Web; here it is cash.
            const paysFirst    = (r.paymentMethod || 'cash') !== 'credit';
            const isUnpaid  = r.rawStatus === 'Pending Payment' || r.derivedStatus === 'Pending Payment';
            if (paysFirst && isUnpaid) return false;

            if (search && !(r.orderNumber || '').toLowerCase().includes(search)
                       && !(r.customer     || '').toLowerCase().includes(search)
                       && !(r.alNumber     || '').toLowerCase().includes(search)) return false;
            // A cancelled AL kills the order the same as a raw
            // `rawStatus === 'Cancelled'` row — both read as "cancelled".
            // All Orders excludes them too; Cancelled Orders is the only
            // place they're visible. A closed AL is the same shape, one
            // state over: nothing left to do against it, excluded from
            // All/Outstanding/Completed, visible only under Closed Orders.
            const isCancelled = r.rawStatus === 'Cancelled' || r.alCancelled;
            const isClosed = !isCancelled && (r.rawStatus === 'Closed' || r.alClosed);
            if (filter === 'cancelled')   return isCancelled;
            if (filter === 'closed')      return isClosed;
            if (isCancelled || isClosed) return false;
            // A typed search is a request for ONE specific order, not "show
            // me this bucket" — so a row that matched it is shown whatever
            // Outstanding/Completed/All happens to be set to. Without this,
            // typing a completed customer's name while Outstanding Balance
            // was still selected from an earlier look-up read as "not
            // found", when the order was only ever hidden by the filter.
            if (search) return true;
            if (filter === 'all')         return true;
            if (filter === 'outstanding') return r.balance > 0;
            if (filter === 'completed')   return r.totalCollected >= r.totalQty && r.totalQty > 0;
            return true;
        });

        // Latest → oldest by orderDate so the newest row is at the top.
        // Rows with a missing orderDate sink to the bottom.
        allRows.sort((a, b) => {
            const ta = a.orderDate instanceof Date ? a.orderDate.getTime() : 0;
            const tb = b.orderDate instanceof Date ? b.orderDate.getTime() : 0;
            return tb - ta;
        });

        const colsTotal = 5 + months.length;

        if (!allRows.length) {
            tbody.innerHTML = `<tr><td colspan="${colsTotal}" class="text-center py-10 text-slate-400"><div class="text-2xl mb-1">📋</div><div class="text-[10px] font-bold uppercase tracking-widest">No customer orders match the filter</div></td></tr>`;
            tfoot.innerHTML = '';
            return;
        }

        // Slice to the current page (10 rows). The "#" column shows the
        // global row index so rows on page 3 still read 21, 22, 23 etc.
        const totalRows  = allRows.length;
        const totalPages = Math.max(1, Math.ceil(totalRows / CUST_PAGE_SIZE));
        if (_custPage > totalPages) _custPage = totalPages;
        if (_custPage < 1)          _custPage = 1;
        const startIdx = (_custPage - 1) * CUST_PAGE_SIZE;
        const endIdx   = Math.min(startIdx + CUST_PAGE_SIZE, totalRows);
        const rows     = allRows.slice(startIdx, endIdx);

        // Totals reflect the full filtered dataset (every page), not just
        // the visible 10 rows — otherwise the footer line would shrink
        // every time the user paged.
        let totBalance = 0;
        const colBookTotals = months.map(() => 0);
        allRows.forEach(r => {
            totBalance += r.balance;
            // A booking only means anything while there's still a balance
            // left to collect against — an order already settled (balance
            // <= 0) has nothing outstanding, so its booked figure shouldn't
            // still be showing as if it were.
            if (r.balance > 0) {
                months.forEach((m, i) => {
                    colBookTotals[i] += (r.bookingsByMonth[m.key] || 0);
                });
            }
        });

        tbody.innerHTML = rows.map((r, pageIdx) => {
            const idx = startIdx + pageIdx;
            const orderMonth = r.orderDate ? r.orderDate.toLocaleString('en-MY',{month:'short',year:'numeric'}) : '—';
            const [pillCls, pillTxt] = pillFor(r.derivedStatus, r.paymentMethod);
            // Row-level terminal marker: any strike-through / muted styling
            // applies to Cancelled rows (raw or AL-cancelled) and Closed
            // rows (raw or AL-closed) alike — both mean nothing is still
            // outstanding against this order, just for different reasons.
            // Closed is never struck through: the order DID happen, it is
            // only finished, where Cancelled means it never did.
            const rowCancelled = r.rawStatus === 'Cancelled' || r.alCancelled;
            const rowClosed = !rowCancelled && (r.rawStatus === 'Closed' || r.alClosed);
            const rowStyle = rowCancelled ? 'style="background:#fef2f2"' : rowClosed ? 'style="background:#f8fafc"' : '';
            const doneMark = rowCancelled ? 'style="text-decoration:line-through;color:#a83020"' : rowClosed ? 'style="color:#64748b"' : '';
            const cellsHtml = months.map(m => {
                const booked = r.balance > 0 ? (r.bookingsByMonth[m.key] || 0) : 0;
                const cls = ['t-mo', booked ? 'has-booked' : '', m.key === nowKey ? 'is-now' : ''].filter(Boolean).join(' ');
                const inner = booked ? booked.toLocaleString() : '';
                return `<td class="${cls}">${inner}</td>`;
            }).join('');
            return `
                <tr ${rowStyle}>
                    <td class="t-cust">${idx + 1}</td>
                    <td class="t-cust"><span class="cust-plain" ${doneMark}>${escapeHtml(r.customer || '—')}</span><div class="t-sub" ${doneMark}>${escapeHtml(r.orderNumber || '')}${r.alNumber ? ' · <span style="color:#1d4ed8;font-weight:900;">AL ' + escapeHtml(r.alNumber) + '</span>' : ''}</div></td>
                    <td ${doneMark}>${orderMonth}</td>
                    <td><span class="pill-status ${pillCls}">${escapeHtml(pillTxt)}</span></td>
                    <td class="t-tot${r.balance < 0 ? ' text-red-600' : r.balance === 0 ? ' text-emerald-700' : ''}" ${doneMark}>${r.balance.toLocaleString()}</td>
                    ${cellsHtml}
                </tr>`;
        }).join('');

        const monthFootCells = months.map((m, i) => colBookTotals[i]
            ? `<td class="t-tot">${colBookTotals[i].toLocaleString()}</td>`
            : `<td class="t-tot">—</td>`
        ).join('');

        // Build a compact page-number row: «  1  2  3 … 215  »
        const pages = (() => {
            const out = new Set([1, totalPages, _custPage]);
            for (let d = 1; d <= 2; d++) {
                if (_custPage - d > 1)            out.add(_custPage - d);
                if (_custPage + d < totalPages)   out.add(_custPage + d);
            }
            return Array.from(out).sort((a, b) => a - b);
        })();
        const pageBtns = pages.map((p, i) => {
            const gap = i > 0 && pages[i] - pages[i - 1] > 1
                ? `<span class="px-1 text-slate-400">…</span>` : '';
            const active = p === _custPage
                ? 'bg-blue-600 text-white'
                : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200';
            return `${gap}<button type="button" class="px-2.5 py-1 rounded text-[10px] font-black ${active}" onclick="goCustPage(${p})">${p}</button>`;
        }).join('');
        const prevDisabled = _custPage <= 1            ? 'opacity-40 cursor-not-allowed' : 'hover:bg-slate-100';
        const nextDisabled = _custPage >= totalPages   ? 'opacity-40 cursor-not-allowed' : 'hover:bg-slate-100';

        tfoot.innerHTML = `
            <tr class="bg-slate-50 font-black">
                <td colspan="4" class="text-right text-[10px] uppercase tracking-widest text-slate-500" style="padding:8px;">Totals (${totalRows} orders)</td>
                <td class="t-tot">${totBalance.toLocaleString()}</td>
                ${monthFootCells}
            </tr>
            <tr>
                <td colspan="${colsTotal}" class="bg-white" style="padding:10px 12px;">
                    <div class="flex items-center justify-between gap-3 flex-wrap text-[10px] font-bold text-slate-600">
                        <div>Showing <span class="font-black text-slate-800">${startIdx + 1}</span> to <span class="font-black text-slate-800">${endIdx}</span> of <span class="font-black text-slate-800">${totalRows.toLocaleString()}</span> entries</div>
                        <div class="flex items-center gap-1">
                            <button type="button" class="px-2.5 py-1 rounded bg-white text-slate-700 border border-slate-200 text-[10px] font-black ${prevDisabled}" onclick="goCustPage(${Math.max(1, _custPage - 1)})">‹ Prev</button>
                            ${pageBtns}
                            <button type="button" class="px-2.5 py-1 rounded bg-white text-slate-700 border border-slate-200 text-[10px] font-black ${nextDisabled}" onclick="goCustPage(${Math.min(totalPages, _custPage + 1)})">Next ›</button>
                        </div>
                    </div>
                </td>
            </tr>`;
    }

    // DO lines grouped by al_number, then by the month they were delivered
    // in — built fresh off allDoRecords (already fetched, no new query) on
    // every render, the same cancelled/CAL- exclusions the rest of this
    // file already applies to a DO-based total.
    function _doByAlAndMonth() {
        const map = {};
        (allDoRecords || []).forEach(d => {
            if (!d.al_number || !d.delivery_date) return;
            if (_isCalibrationDo(d)) return;
            if (!map[d.al_number]) map[d.al_number] = {};
            const k = String(d.delivery_date).slice(0, 7);
            map[d.al_number][k] = (map[d.al_number][k] || 0) + (Number(d.total_qty) || 0);
        });
        return map;
    }

    // ── Collection tab: same list of orders as Booking, DO-based month
    // columns instead of booked ones, and every month covered (not just
    // current-month-onward) since this is the history view. ──
    function renderCollectionGrid() {
        const thead  = document.getElementById('coll-thead');
        const tbody  = document.getElementById('coll-tbody');
        const tfoot  = document.getElementById('coll-tfoot');
        const search = (document.getElementById('cust-search')?.value || '').toLowerCase().trim();
        const filter = _custFilter;

        if (search !== _custSearchLast || filter !== _custFilterLast) {
            _custPage = 1;
            _custSearchLast = search;
            _custFilterLast = filter;
        }

        const doByAl = _doByAlAndMonth();
        const fmtRM  = n => 'RM ' + (Number(n) || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

        // Same visibility/search/sort rule as the Booking tab — same list
        // of orders, just a different breakdown of each. A typed search
        // overrides Outstanding/Completed/All (see the Booking tab's copy
        // of this filter for why) so a completed order is still found here
        // whatever the dropdown happens to be set to.
        let allRows = allCustomerOrders.filter(r => {
            const paysFirst    = (r.paymentMethod || 'cash') !== 'credit';
            const isUnpaid  = r.rawStatus === 'Pending Payment' || r.derivedStatus === 'Pending Payment';
            if (paysFirst && isUnpaid) return false;
            if (search && !(r.orderNumber || '').toLowerCase().includes(search)
                       && !(r.customer     || '').toLowerCase().includes(search)
                       && !(r.alNumber     || '').toLowerCase().includes(search)) return false;
            const isCancelled = r.rawStatus === 'Cancelled' || r.alCancelled;
            const isClosed = !isCancelled && (r.rawStatus === 'Closed' || r.alClosed);
            if (filter === 'cancelled')   return isCancelled;
            if (filter === 'closed')      return isClosed;
            if (isCancelled || isClosed) return false;
            if (search) return true;
            if (filter === 'all')         return true;
            if (filter === 'outstanding') return r.balance > 0;
            if (filter === 'completed')   return r.totalCollected >= r.totalQty && r.totalQty > 0;
            return true;
        });
        allRows.sort((a, b) => {
            const ta = a.orderDate instanceof Date ? a.orderDate.getTime() : 0;
            const tb = b.orderDate instanceof Date ? b.orderDate.getTime() : 0;
            return tb - ta;
        });

        // Months come from the DO history of exactly these rows, not the
        // whole table — a filtered-out order's collection months don't
        // widen the table for everyone else.
        const monthSet = new Set();
        allRows.forEach(r => { Object.keys(doByAl[r.alNumber] || {}).forEach(k => monthSet.add(k)); });
        const months = Array.from(monthSet).sort().map(k => {
            const [y, m] = k.split('-').map(Number);
            return { key: k, label: new Date(y, m - 1, 1).toLocaleString('en-MY', { month: 'short', year: 'numeric' }) };
        });
        const nowKey = monthKey(new Date());

        // Collapsed by default to the most recent COLL_MONTHS_DEFAULT — see
        // toggleCollMonths(). Months are sorted ascending above, so the
        // recent ones are the tail end of the array.
        const canCollapse = months.length > COLL_MONTHS_DEFAULT;
        const visibleMonths = (_collMonthsExpanded || !canCollapse) ? months : months.slice(-COLL_MONTHS_DEFAULT);
        const toggleBtn = document.getElementById('coll-months-toggle');
        if (toggleBtn) {
            toggleBtn.classList.toggle('hidden', !canCollapse);
            toggleBtn.textContent = _collMonthsExpanded
                ? `← Show last ${COLL_MONTHS_DEFAULT} months only`
                : `Show all ${months.length} months →`;
        }

        thead.innerHTML = `
            <tr>
                <th class="h-cust" style="width:38px;">#</th>
                <th class="h-cust" style="min-width:200px;">Customer</th>
                <th>Order Month</th>
                <th>Status</th>
                <th>Ordered Qty</th>
                ${visibleMonths.map(m => `<th class="h-mo${m.key===nowKey?' is-now':''}">${m.label.replace(' ','<br>')}</th>`).join('')}
                <th class="h-tot">Total<br>Collected</th>
                <th class="h-tot">Balance</th>
                <th class="h-tot">Order Total</th>
            </tr>`;

        const colsTotal = 5 + visibleMonths.length + 3;
        if (!allRows.length) {
            tbody.innerHTML = `<tr><td colspan="${colsTotal}" class="text-center py-10 text-slate-400"><div class="text-2xl mb-1">📥</div><div class="text-[10px] font-bold uppercase tracking-widest">No customer orders match the filter</div></td></tr>`;
            tfoot.innerHTML = '';
            return;
        }

        const totalRows  = allRows.length;
        const totalPages = Math.max(1, Math.ceil(totalRows / CUST_PAGE_SIZE));
        if (_custPage > totalPages) _custPage = totalPages;
        if (_custPage < 1)          _custPage = 1;
        const startIdx = (_custPage - 1) * CUST_PAGE_SIZE;
        const endIdx   = Math.min(startIdx + CUST_PAGE_SIZE, totalRows);
        const rows     = allRows.slice(startIdx, endIdx);

        // Keyed by month key rather than a visibleMonths-sized array — the
        // footer needs to show only the visible months' totals while
        // totDoAll (Total Collected) still has to sum every month, shown
        // or not, so this is computed once over the FULL months list and
        // looked up by key wherever a subset is actually rendered.
        let totQty = 0, totDoAll = 0, totBalance = 0, totAmt = 0;
        const colTotals = new Map(months.map(m => [m.key, 0]));
        allRows.forEach(r => {
            totQty += r.totalQty; totBalance += r.balance; totAmt += (r.totalAmount || 0);
            const byMonth = doByAl[r.alNumber] || {};
            months.forEach(m => {
                const q = byMonth[m.key] || 0;
                colTotals.set(m.key, colTotals.get(m.key) + q);
                totDoAll += q;
            });
        });

        tbody.innerHTML = rows.map((r, pageIdx) => {
            const idx = startIdx + pageIdx;
            const orderMonth = r.orderDate ? r.orderDate.toLocaleString('en-MY',{month:'short',year:'numeric'}) : '—';
            const [pillCls, pillTxt] = pillFor(r.derivedStatus, r.paymentMethod);
            const rowCancelled = r.rawStatus === 'Cancelled' || r.alCancelled;
            const rowClosed = !rowCancelled && (r.rawStatus === 'Closed' || r.alClosed);
            const rowStyle = rowCancelled ? 'style="background:#fef2f2"' : rowClosed ? 'style="background:#f8fafc"' : '';
            const doneMark = rowCancelled ? 'style="text-decoration:line-through;color:#a83020"' : rowClosed ? 'style="color:#64748b"' : '';
            const byMonth = doByAl[r.alNumber] || {};
            // Total Collected for this row sums every month it ever had a
            // DO in, same as totDoAll above — a hidden older month must
            // not drop out of this figure just because its column isn't
            // on screen right now.
            const rowTotal = Object.values(byMonth).reduce((a, b) => a + b, 0);
            const cellsHtml = visibleMonths.map(m => {
                const qty = byMonth[m.key] || 0;
                const cls = ['t-mo', qty ? 'has-qty' : '', m.key === nowKey ? 'is-now' : ''].filter(Boolean).join(' ');
                const inner = qty
                    ? `<span class="cust-link" onclick="openCollectionDrilldown('${escapeHtml(r.customer||'').replace(/'/g,"\\'")}','${escapeHtml(r.orderNumber||'').replace(/'/g,"\\'")}','${m.key}')" title="Delivery Date / DO Number for ${m.label}">${qty.toLocaleString()}</span>`
                    : '';
                return `<td class="${cls}">${inner}</td>`;
            }).join('');
            return `
                <tr ${rowStyle}>
                    <td class="t-cust">${idx + 1}</td>
                    <td class="t-cust"><span class="cust-link" ${doneMark} data-pickup data-cust="${escapeHtml(r.customer || '')}" data-order="${escapeHtml(r.orderNumber || '')}">${escapeHtml(r.customer || '—')}</span><div class="t-sub" ${doneMark}>${escapeHtml(r.orderNumber || '')}${r.alNumber ? ' · <span style="color:#1d4ed8;font-weight:900;">AL ' + escapeHtml(r.alNumber) + '</span>' : ''}</div></td>
                    <td ${doneMark}>${orderMonth}</td>
                    <td><span class="pill-status ${pillCls}">${escapeHtml(pillTxt)}</span></td>
                    <td class="font-black" ${doneMark}>${r.totalQty.toLocaleString()}</td>
                    ${cellsHtml}
                    <td class="t-tot" ${doneMark}>${rowTotal.toLocaleString()}</td>
                    <td class="t-tot${r.balance < 0 ? ' text-red-600' : r.balance === 0 ? ' text-emerald-700' : ''}" ${doneMark}>${r.balance.toLocaleString()}</td>
                    <td class="t-tot" ${doneMark}>${fmtRM(r.totalAmount)}</td>
                </tr>`;
        }).join('');

        const monthFootCells = visibleMonths.map(m => `<td class="t-tot">${colTotals.get(m.key) ? colTotals.get(m.key).toLocaleString() : '—'}</td>`).join('');

        const pages = (() => {
            const out = new Set([1, totalPages, _custPage]);
            for (let d = 1; d <= 2; d++) {
                if (_custPage - d > 1)          out.add(_custPage - d);
                if (_custPage + d < totalPages) out.add(_custPage + d);
            }
            return Array.from(out).sort((a, b) => a - b);
        })();
        const pageBtns = pages.map((p, i) => {
            const gap = i > 0 && pages[i] - pages[i - 1] > 1 ? `<span class="px-1 text-slate-400">…</span>` : '';
            const active = p === _custPage
                ? 'bg-blue-600 text-white'
                : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200';
            return `${gap}<button type="button" class="px-2.5 py-1 rounded text-[10px] font-black ${active}" onclick="goCustPage(${p})">${p}</button>`;
        }).join('');
        const prevDisabled = _custPage <= 1          ? 'opacity-40 cursor-not-allowed' : 'hover:bg-slate-100';
        const nextDisabled = _custPage >= totalPages ? 'opacity-40 cursor-not-allowed' : 'hover:bg-slate-100';

        tfoot.innerHTML = `
            <tr class="bg-slate-50 font-black">
                <td colspan="4" class="text-right text-[10px] uppercase tracking-widest text-slate-500" style="padding:8px;">Totals (${totalRows} orders)</td>
                <td class="t-tot">${totQty.toLocaleString()}</td>
                ${monthFootCells}
                <td class="t-tot">${totDoAll.toLocaleString()}</td>
                <td class="t-tot">${totBalance.toLocaleString()}</td>
                <td class="t-tot">${fmtRM(totAmt)}</td>
            </tr>
            <tr>
                <td colspan="${colsTotal}" class="bg-white" style="padding:10px 12px;">
                    <div class="flex items-center justify-between gap-3 flex-wrap text-[10px] font-bold text-slate-600">
                        <div>Showing <span class="font-black text-slate-800">${startIdx + 1}</span> to <span class="font-black text-slate-800">${endIdx}</span> of <span class="font-black text-slate-800">${totalRows.toLocaleString()}</span> entries</div>
                        <div class="flex items-center gap-1">
                            <button type="button" class="px-2.5 py-1 rounded bg-white text-slate-700 border border-slate-200 text-[10px] font-black ${prevDisabled}" onclick="goCustPage(${Math.max(1, _custPage - 1)})">‹ Prev</button>
                            ${pageBtns}
                            <button type="button" class="px-2.5 py-1 rounded bg-white text-slate-700 border border-slate-200 text-[10px] font-black ${nextDisabled}" onclick="goCustPage(${Math.min(totalPages, _custPage + 1)})">Next ›</button>
                        </div>
                    </div>
                </td>
            </tr>`;
    }

    function goCustPage(p) {
        const n = Number(p);
        if (!Number.isFinite(n)) return;
        _custPage = Math.max(1, Math.floor(n));
        renderActiveCustView();
    }
    window.goCustPage = goCustPage;

    let schedWeekStart = getSchedMonday(new Date());

    function getSchedMonday(d) {
        const dt = new Date(d);
        const dow = dt.getDay();
        const diff = dt.getDate() - dow + (dow === 0 ? -6 : 1);
        dt.setDate(diff); dt.setHours(0,0,0,0);
        return dt;
    }
    function fmtSchedDate(d) {
        return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    }
    function isSchedToday(d) {
        const t = new Date();
        return d.getFullYear()===t.getFullYear() && d.getMonth()===t.getMonth() && d.getDate()===t.getDate();
    }
    function changeSchedWeek(dir) {
        schedWeekStart.setDate(schedWeekStart.getDate() + dir * 7);
        loadScheduledCollection();
    }
    function goSchedToday() {
        schedWeekStart = getSchedMonday(new Date());
        loadScheduledCollection();
    }

    async function loadScheduledCollection() {
        const start = schedWeekStart;
        const end = new Date(start); end.setDate(end.getDate() + 5);
        const startStr = fmtSchedDate(start);
        const endStr = fmtSchedDate(end);

        const lbl = document.getElementById('sched-week-label');
        const fmtShort = d => d.toLocaleDateString('en-MY', { day:'2-digit', month:'short' });
        lbl.innerText = `${fmtShort(start)} — ${fmtShort(end)} ${start.getFullYear()}`;

        const { data, error } = await _supabase
            .from('shared_collection_bookings')
            .select('booking_date,start_time,customer_name,collection_qty,nursery_name,status')
            .gte('booking_date', startStr)
            .lte('booking_date', endStr)
            .neq('status', 'cancelled')
            .order('booking_date', { ascending: true })
            .order('start_time', { ascending: true });

        if (error) {
            console.warn('Scheduled collection load error:', error);
            document.getElementById('sched-week-grid').innerHTML =
                `<div class="text-center py-4 text-[10px] text-red-500 font-bold uppercase tracking-widest col-span-full">Load failed</div>`;
            return;
        }
        renderScheduledCollection(data || []);
    }

    function renderScheduledCollection(rows) {
        const grid = document.getElementById('sched-week-grid');
        const days = ['Mon','Tue','Wed','Thu','Fri','Sat'];
        let html = '';

        for (let i = 0; i < 6; i++) {
            const d = new Date(schedWeekStart);
            d.setDate(d.getDate() + i);
            const ds = fmtSchedDate(d);
            const dayRows = rows.filter(r => (r.booking_date || '').slice(0,10) === ds);
            const isTodayCls = isSchedToday(d);

            const headerCls = isTodayCls
                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                : 'bg-slate-100 text-slate-600 border-slate-200';
            const cardBorderCls = isTodayCls ? 'border-emerald-300' : 'border-slate-200';

            const dateLabel = d.toLocaleDateString('en-MY', { day:'2-digit', month:'short' });
            const totalQty = dayRows.reduce((s,r) => s + (r.collection_qty || 0), 0);

            html += `<div class="rounded-xl border ${cardBorderCls} bg-white overflow-hidden flex flex-col">`;
            html += `<div class="px-2.5 py-2 border-b ${cardBorderCls} ${headerCls} flex items-center justify-between gap-1">
                       <span class="text-[10px] font-black uppercase tracking-widest">${days[i]} ${dateLabel}</span>
                       ${dayRows.length ? `<span class="text-[9px] font-black bg-white/70 rounded-full px-1.5 py-0.5">${dayRows.length}</span>` : ''}
                     </div>`;
            html += `<div class="flex-1 p-2 space-y-1.5 min-h-[60px]">`;

            if (dayRows.length === 0) {
                html += `<div class="text-[9px] text-slate-300 font-bold uppercase tracking-widest text-center py-3">— No booking —</div>`;
            } else {
                dayRows.forEach(r => {
                    const time = (r.start_time || '').slice(0,5);
                    const nursery = (r.nursery_name || 'PENDING').toUpperCase();
                    const nurseryCls = nursery.startsWith('BNN')
                        ? 'bg-blue-100 text-blue-700 border-blue-200'
                        : nursery.startsWith('UNN')
                        ? 'bg-indigo-100 text-indigo-700 border-indigo-200'
                        : 'bg-amber-100 text-amber-700 border-amber-200';
                    const cust = (r.customer_name || '—');
                    const qty = (r.collection_qty || 0).toLocaleString();
                    html += `<div class="rounded-md border border-slate-100 bg-slate-50/60 p-1.5 text-[10px] leading-tight">
                                <div class="flex items-center justify-between gap-1 mb-0.5">
                                    <span class="font-black text-blue-700">${time}</span>
                                    <span class="text-[8px] font-black ${nurseryCls} border rounded px-1 py-0.5 uppercase tracking-widest">${nursery}</span>
                                </div>
                                <div class="font-bold text-slate-700 truncate" title="${cust}">${cust}</div>
                                <div class="font-black text-emerald-700">${qty} <span class="text-[8px] font-bold text-slate-400 uppercase tracking-widest">pcs</span></div>
                             </div>`;
                });
                if (totalQty > 0) {
                    html += `<div class="text-[9px] font-black text-slate-500 uppercase tracking-widest text-right pt-1 border-t border-slate-100 mt-1">Total: <span class="text-emerald-700">${totalQty.toLocaleString()}</span></div>`;
                }
            }

            html += `</div></div>`;
        }
        grid.innerHTML = html;
    }

    let _ssmStockLoaded = false;
    let _ssmMapLoaded   = false;

    function switchSsmTab(tab) {
        const customerPane = document.getElementById('ssm-pane-customer');
        const stockPane    = document.getElementById('ssm-pane-stock');
        const mapPane      = document.getElementById('ssm-pane-map');
        const customerBtn  = document.getElementById('ssm-tab-customer');
        const stockBtn     = document.getElementById('ssm-tab-stock');
        const mapBtn       = document.getElementById('ssm-tab-map');
        const fab          = document.getElementById('alloc-fab');
        const drawer       = document.getElementById('alloc-drawer');

        // Hide all panes + clear tab actives, then activate selected.
        customerPane.classList.add('hidden');
        stockPane.classList.add('hidden');
        if (mapPane) mapPane.classList.add('hidden');
        customerBtn.classList.remove('active');
        stockBtn.classList.remove('active');
        if (mapBtn) mapBtn.classList.remove('active');
        if (fab) fab.classList.add('hidden-fab');
        if (drawer) drawer.classList.remove('open');

        if (tab === 'stock') {
            stockPane.classList.remove('hidden');
            stockBtn.classList.add('active');
            if (fab) fab.classList.remove('hidden-fab');
            if (!_ssmStockLoaded) { _ssmStockLoaded = true; loadCapacityHeatmap(); }
        } else if (tab === 'map') {
            if (mapPane) mapPane.classList.remove('hidden');
            if (mapBtn) mapBtn.classList.add('active');
            if (!_ssmMapLoaded) {
                _ssmMapLoaded = true;
                // The analysis reads the maturity rows, the orders and the
                // map's heights, so it draws once all three are in.
                const mapReady = loadInventoryMap();
                Promise.all([mapReady, _saMatReady, _saCustReady]).then(renderStockAnalysis);
            }
        } else {
            customerPane.classList.remove('hidden');
            customerBtn.classList.add('active');
        }
    }

    async function loadAgingReport() {
        const tbody = document.getElementById('aging-rows');
        const meta  = document.getElementById('aging-meta');
        try {
            const todayStr = new Date().toISOString().slice(0,10);
            const { data, error } = await _supabase
                .from('shared_collection_bookings')
                .select('id,customer_name,order_number,al_number,booking_date,start_time,collection_qty,status,nursery_name,plot_name')
                .lt('booking_date', todayStr)
                .not('status', 'in', '("completed","cancelled")')
                .order('booking_date', { ascending: true });
            if (error) throw error;
            renderAgingReport(data || []);
        } catch (e) {
            console.warn('Aging report load error:', e);
            tbody.innerHTML = `<tr><td colspan="7" class="text-center py-6 text-[10px] text-slate-400 font-bold uppercase tracking-widest">Unable to load aging report</td></tr>`;
            meta.textContent = '';
        }
    }

    function renderAgingReport(rows) {
        const tbody = document.getElementById('aging-rows');
        const meta  = document.getElementById('aging-meta');
        if (!rows.length) {
            tbody.innerHTML = `<tr><td colspan="7" class="text-center py-8 text-emerald-700"><div class="text-2xl mb-1">✅</div><div class="text-[10px] font-black uppercase tracking-widest">No overdue collections — well done!</div></td></tr>`;
            meta.textContent = '0 overdue';
            return;
        }
        const today = new Date(); today.setHours(0,0,0,0);
        let totalOverdue = 0, totalQty = 0;

        tbody.innerHTML = rows.map(r => {
            const bd = r.booking_date ? new Date(r.booking_date + 'T00:00:00') : null;
            const days = bd ? Math.max(0, Math.floor((today - bd) / 86400000)) : 0;
            totalOverdue += 1; totalQty += (r.collection_qty || 0);
            const pillCls = days <= 7 ? 'warn' : days <= 14 ? 'bad' : 'severe';
            const dateLabel = bd
                ? bd.toLocaleDateString('en-MY', { day:'2-digit', month:'short', year:'numeric' }) + (r.start_time ? ' · ' + (r.start_time||'').substring(0,5) : '')
                : '—';
            const statusLabel = (r.status || 'booked').replace(/_/g,' ');
            return `
                <tr>
                    <td><span class="cust-link" data-pickup data-cust="${escapeHtml(r.customer_name || '')}" data-order="${escapeHtml(r.order_number || '')}">${escapeHtml(r.customer_name || '—')}</span></td>
                    <td class="font-mono text-[10px]">${escapeHtml(r.order_number || r.al_number || '—')}</td>
                    <td>${dateLabel}</td>
                    <td class="num"><span class="aging-pill ${pillCls}">${days}d</span></td>
                    <td class="num">${(r.collection_qty || 0).toLocaleString()}</td>
                    <td><span class="pill-status pill-pending">${escapeHtml(statusLabel)}</span></td>
                    <td><a href="operation_collection_booking.html" class="text-[10px] font-black text-blue-700 uppercase tracking-widest hover:underline" style="text-decoration:none;">Open booking →</a></td>
                </tr>`;
        }).join('');

        meta.textContent = totalOverdue + ' overdue · ' + totalQty.toLocaleString() + ' seedlings pending';
    }

    // DO lines for the currently-open pickup-history customer, grouped by
    // month — set once per openPickupHistory() call, read by
    // showPickupMonthDoLines() when a month card in the Collection tab is
    // clicked. Module-level because those are two separate calls (a click
    // happens well after the fetch that built this).
    let _phDoByMonth = {};

    function selectPickupTab(tab) {
        document.querySelectorAll('#pickup-tabs .ph-tab').forEach(b => b.classList.toggle('active', b.dataset.phTab === tab));
        document.getElementById('pickup-tab-booking').classList.toggle('hidden', tab !== 'booking');
        document.getElementById('pickup-tab-collection').classList.toggle('hidden', tab !== 'collection');
    }
    window.selectPickupTab = selectPickupTab;

    // opts.tab / opts.month let a Collection-tab month cell jump straight to
    // that month's DO lines instead of always reopening on Booking — see
    // openCollectionDrilldown().
    async function openPickupHistory(customerName, orderNumber, opts) {
        opts = opts || {};
        const modal = document.getElementById('pickup-modal');
        const title = document.getElementById('pickup-modal-title');
        const sub   = document.getElementById('pickup-modal-sub');
        const wrap  = document.getElementById('pickup-table-wrap');

        title.textContent = customerName || '—';
        sub.textContent   = orderNumber ? 'Order: ' + orderNumber : '';
        document.getElementById('pickup-month-detail').innerHTML = '';
        _phDoByMonth = {};
        // Reopens on Booking by default, not wherever the last customer's
        // view was left — unless the caller (a Collection-tab cell) asked
        // to land straight on Collection.
        selectPickupTab(opts.tab === 'collection' ? 'collection' : 'booking');
        wrap.innerHTML    = `<div class="text-center py-8 text-[10px] text-slate-400 font-bold uppercase tracking-widest animate-pulse">Loading history…</div>`;
        modal.classList.add('open');

        try {
            // Scoped to this one order, not every order this customer name
            // happens to have — two different orders sharing a customer
            // name (e.g. "Lunai Wan" placing two separate orders) must not
            // merge their AL numbers, and therefore their DO lines, into
            // one modal. customer_name is only the fallback for the rare
            // row with no order_number at all.
            const filters = [];
            if (orderNumber)       filters.push('order_number.eq.' + orderNumber);
            else if (customerName) filters.push('customer_name.eq.' + customerName);
            const orFilter = filters.join(',');

            const [bookingsRes, alRes] = await Promise.all([
                _supabase.from('shared_collection_bookings').select('*').or(orFilter).order('booking_date', { ascending: false }),
                // AL number is the only link from a sales-web order to its
                // DO lines — shared_do_records has no order_number of its own.
                _supabase.from('shared_al_orders').select('al_number,order_number,customer_name').or(orFilter)
            ]);

            const bookings = bookingsRes.data || [];

            // ── Collection tab: DO lines built from shared_do_records — a
            // DO is what "Delivery Date / DO Number / Qty" means, so it's
            // the same table the drilldown below expands into. ──
            const alNumbers = [...new Set((alRes.data || []).map(a => a.al_number).filter(Boolean))];
            let doRecords = [];
            if (alNumbers.length) {
                const { data } = await _supabase.from('shared_do_records')
                    .select('do_number,al_number,delivery_date,total_qty,status,remark')
                    .in('al_number', alNumbers);
                doRecords = (data || []).filter(d => {
                    if (!d.delivery_date) return false;
                    if (d.status === 'Cancelled' || (d.remark && d.remark.includes('[CANCELLED]'))) return false;
                    if (_isCalibrationDo(d)) return false; // a stock correction, not a customer collection
                    return true;
                });
            }
            _phDoByMonth = {};
            doRecords.forEach(d => {
                const k = String(d.delivery_date).slice(0, 7);
                (_phDoByMonth[k] = _phDoByMonth[k] || []).push(d);
            });
            // Jumped here from a Collection-tab cell for a specific month —
            // show just that month's DO lines. Opened plainly (click
            // customer name, no month in mind) — show the full history in
            // one flat table; the page's own Collection tab is now where
            // you pick a month, so there's no need for this modal to make
            // you pick one again on the way to seeing it.
            if (opts.month && _phDoByMonth[opts.month]) {
                showPickupMonthDoLines(opts.month);
            } else {
                renderDoLinesTable(doRecords);
            }

            // ── Booking tab: bookings only — collection now lives in its own tab ──
            const events = bookings.map(b => ({
                date: b.booking_date,
                detail: 'Booked ' + (b.start_time||'').substring(0,5) + ' · ' + (b.collection_qty || 0) + ' pcs',
                ref:   b.al_number || b.order_number || '',
                place: [b.nursery_name, b.plot_name].filter(Boolean).join(' / ') || '—',
                status: b.status || 'booked',
            })).sort((a,b)=> (b.date || '').localeCompare(a.date || ''));

            if (!events.length) {
                wrap.innerHTML = `<div class="text-center py-8 text-[10px] text-slate-400 font-bold uppercase tracking-widest">No bookings found for this customer</div>`;
                return;
            }

            wrap.innerHTML = `
                <table class="ph-table">
                    <thead>
                        <tr>
                            <th>Date</th><th>Detail</th><th>Ref</th><th>Nursery / Plot</th><th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${events.map(e => `
                            <tr>
                                <td>${e.date || '—'}</td>
                                <td>${escapeHtml(e.detail)}</td>
                                <td class="font-mono text-[11px]">${escapeHtml(e.ref || '')}</td>
                                <td>${escapeHtml(e.place || '—')}</td>
                                <td><span class="pill-status pill-paid">${escapeHtml((e.status||'').replace(/_/g,' '))}</span></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>`;
        } catch (e) {
            console.warn('Pickup history error:', e);
            wrap.innerHTML = `<div class="text-center py-8 text-[10px] text-red-500 font-bold uppercase tracking-widest">Unable to load history</div>`;
        }
    }

    // Delivery Date / DO Number / Qty, for whatever set of DO lines it's
    // handed — one month's worth (showPickupMonthDoLines) or the customer's
    // whole history (openPickupHistory's plain "click customer name" path).
    function renderDoLinesTable(rows) {
        const detail = document.getElementById('pickup-month-detail');
        if (!rows.length) {
            detail.innerHTML = `<div class="text-center py-8 text-[10px] text-slate-400 font-bold uppercase tracking-widest">No DO-recorded collections for this customer</div>`;
            return;
        }
        const sorted = rows.slice().sort((a, b) => String(a.delivery_date).localeCompare(String(b.delivery_date)));
        const total = sorted.reduce((s, d) => s + (Number(d.total_qty) || 0), 0);
        detail.innerHTML = `
            <table class="ph-table">
                <thead><tr><th>Delivery Date</th><th>DO Number</th><th class="text-right">Qty</th></tr></thead>
                <tbody>
                    ${sorted.map(d => `
                        <tr>
                            <td>${String(d.delivery_date).slice(0, 10)}</td>
                            <td class="font-mono text-[11px]">${escapeHtml(d.do_number || '—')}</td>
                            <td class="text-right font-black">${(Number(d.total_qty) || 0).toLocaleString()}</td>
                        </tr>`).join('')}
                </tbody>
                <tfoot><tr class="font-black">
                    <td colspan="2" class="text-right text-[10px] uppercase tracking-widest text-slate-500">Total</td>
                    <td class="text-right">${total.toLocaleString()}</td>
                </tr></tfoot>
            </table>`;
    }

    function showPickupMonthDoLines(key) {
        renderDoLinesTable(_phDoByMonth[key] || []);
    }
    window.showPickupMonthDoLines = showPickupMonthDoLines;

    // A Collection-tab month cell's click target — opens the same pickup
    // history modal, landing straight on the Collection tab with that
    // month's DO lines already showing.
    function openCollectionDrilldown(customerName, orderNumber, monthKeyStr) {
        openPickupHistory(customerName, orderNumber, { tab: 'collection', month: monthKeyStr });
    }
    window.openCollectionDrilldown = openCollectionDrilldown;

    function closePickupHistory() {
        document.getElementById('pickup-modal').classList.remove('open');
    }

    document.getElementById('pickup-modal').addEventListener('click', e => {
        if (e.target.id === 'pickup-modal') closePickupHistory();
    });

    document.addEventListener('click', e => {
        const el = e.target.closest('[data-pickup]');
        if (!el) return;
        openPickupHistory(el.dataset.cust || '', el.dataset.order || '');
    });

    async function loadCapacityHeatmap() {
        const area = document.getElementById('heatmap-area');
        try {
            const months = [];
            const start = new Date(); start.setDate(1); start.setHours(0,0,0,0);
            for (let i = 0; i < 6; i++) {
                const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
                const next = new Date(start.getFullYear(), start.getMonth() + i + 1, 1);
                months.push({
                    key:   d.toISOString().slice(0,7),
                    label: d.toLocaleString('en-MY', { month:'short', year:'2-digit' }),
                    start: d.toISOString(),
                    end:   next.toISOString(),
                    endDate: next.toISOString().slice(0,10),
                });
            }

            const earliestStart = months[0].start;
            const latestEnd     = months[months.length-1].end;

            const [transRes, plotsRes, bookingsRes] = await Promise.all([
                _supabase.from('shared_inventory_logs')
                    .select('batch_name,plot_name,quantity_change,created_at,transaction_date,remark')
                    .in('transaction_type', ['Transplanted','Transplanted_Premium','Transplanted_DoubleTone']),
                _supabase.from('shared_plots').select('plot_name,nursery_name'),
                _supabase.from('shared_collection_bookings')
                    .select('booking_date,collection_qty,nursery_name,status')
                    .gte('booking_date', earliestStart.slice(0,10))
                    .lt('booking_date',  latestEnd.slice(0,10))
                    .neq('status', 'cancelled'),
            ]);

            const transLogs = transRes.data    || [];
            const plots     = plotsRes.data    || [];
            const bookings  = bookingsRes.data || [];

            const plotToNursery = {};
            plots.forEach(p => { if (p.plot_name) plotToNursery[p.plot_name] = p.nursery_name || 'Unassigned'; });

            const nurserySet = new Set(plots.map(p => p.nursery_name).filter(Boolean));
            bookings.forEach(b => { if (b.nursery_name) nurserySet.add(b.nursery_name); });
            const nurseries = Array.from(nurserySet).sort().slice(0, 6);
            if (!nurseries.length) {
                area.innerHTML = `<div class="text-center py-6 text-[10px] text-slate-400 font-bold uppercase tracking-widest">No nursery data yet</div>`;
                return;
            }

            const groupKey = (b, p) => (b||'') + '||' + (p||'');
            const groups = {};
            transLogs.forEach(l => {
                // logDate(), not created_at — a row keyed late is dated by
                // the work, not by the save (see loadMaturity, batch 264).
                const d = logDate(l);
                const k = groupKey(l.batch_name, l.plot_name);
                if (!groups[k]) groups[k] = { qty: 0, firstDate: d, plot: l.plot_name };
                groups[k].qty += (l.quantity_change || 0);
                if (d < groups[k].firstDate) groups[k].firstDate = d;
            });

            const matured = {};
            Object.values(groups).forEach(g => {
                const tDate = new Date(g.firstDate);
                const matureDate = new Date(tDate); matureDate.setMonth(matureDate.getMonth() + 9);
                const mKey = matureDate.toISOString().slice(0,7);
                const nursery  = plotToNursery[g.plot] || 'Unassigned';
                if (!nurseries.includes(nursery)) return;
                const k = mKey + '|' + nursery;
                matured[k] = (matured[k] || 0) + Math.round(g.qty * 0.9);
            });

            const pending = {};
            bookings.forEach(b => {
                if (!b.booking_date) return;
                const mKey = b.booking_date.slice(0,7);
                const nursery  = b.nursery_name || 'Unassigned';
                if (!nurseries.includes(nursery)) return;
                const k = mKey + '|' + nursery;
                pending[k] = (pending[k] || 0) + (b.collection_qty || 0);
            });

            const cols = '120px ' + months.map(()=> 'minmax(80px,1fr)').join(' ');
            let html = `<div class="heat-grid" style="grid-template-columns:${cols};">`;
            html += `<div class="heat-cell h-label">Nursery</div>`;
            months.forEach(m => { html += `<div class="heat-cell h-month-label">${m.label}</div>`; });

            nurseries.forEach(n => {
                html += `<div class="heat-cell h-label">${escapeHtml(n)}</div>`;
                months.forEach(m => {
                    const k = m.key + '|' + n;
                    const mat = matured[k] || 0;
                    const pen = pending[k] || 0;
                    if (!mat && !pen) {
                        html += `<div class="heat-cell heat-na" title="No matured stock or bookings"><span class="h-pct">—</span><span class="h-meta">no data</span></div>`;
                        return;
                    }
                    const pct = mat > 0 ? Math.round((pen / mat) * 100) : (pen > 0 ? 999 : 0);
                    let bucket = 'heat-0';
                    if (pct > 100)      bucket = 'heat-5';
                    else if (pct >= 80) bucket = 'heat-4';
                    else if (pct >= 60) bucket = 'heat-3';
                    else if (pct >= 40) bucket = 'heat-2';
                    else if (pct >= 20) bucket = 'heat-1';
                    const pctLabel = pct > 100 ? 'OVER' : pct + '%';
                    html += `<div class="heat-cell ${bucket}" title="Matured ${mat.toLocaleString()} · Pending ${pen.toLocaleString()}"><span class="h-pct">${pctLabel}</span><span class="h-meta">${pen.toLocaleString()} / ${mat.toLocaleString()}</span></div>`;
                });
            });

            html += `<div class="heat-cell h-label" style="background:#f1f5f9;font-weight:900;color:#0f172a;">📦 Total Matured</div>`;
            months.forEach(m => {
                let totMat = 0, totPen = 0;
                nurseries.forEach(n => {
                    const k = m.key + '|' + n;
                    totMat += matured[k] || 0;
                    totPen += pending[k] || 0;
                });
                if (!totMat && !totPen) {
                    html += `<div class="heat-cell heat-na" style="background:#f8fafc;border-top:2px solid #cbd5e1;"><span class="h-pct">—</span><span class="h-meta">no data</span></div>`;
                    return;
                }
                html += `<div class="heat-cell" style="background:#0f172a;color:white;border-top:2px solid #cbd5e1;justify-content:center;align-items:center;display:flex;flex-direction:column;" title="Month total matured ${totMat.toLocaleString()} · Pending ${totPen.toLocaleString()}">
                    <span class="h-pct" style="color:#bae6fd;font-size:13px;">${totMat.toLocaleString()}</span>
                    <span class="h-meta" style="color:#94a3b8;">matured · pending ${totPen.toLocaleString()}</span>
                </div>`;
            });

            html += `</div>`;
            area.innerHTML = html;
        } catch (e) {
            console.warn('Heatmap error:', e);
            area.innerHTML = `<div class="text-center py-6 text-[10px] text-red-500 font-bold uppercase tracking-widest">Unable to load capacity heatmap</div>`;
        }
    }

    let batchAllocations = [];
    let _allocTab = 'active';
    let _allocBcaTableExists = true;
    let _draggingOrder = null;

    async function loadBatchAllocations() {
        try {
            const { data, error } = await _supabase
                .from('shared_batch_customer_allocations')
                .select('*');
            if (error) throw error;
            batchAllocations = data || [];
            _allocBcaTableExists = true;
        } catch (e) {
            console.warn('[BCA] table missing or read failed — drag-drop will not persist:', e?.message || e);
            batchAllocations = [];
            _allocBcaTableExists = false;
        }
    }

    // Which customer order an allocation belongs to. Matched on order_id
    // first — through allIds, so a row written against EITHER keying of a
    // duplicated order still finds it — then on the normalised order
    // number, for a row with no id on it.
    function orderForAlloc(a) {
        if (!a) return null;
        if (a.order_id) {
            const hit = allCustomerOrders.find(o => (o.allIds || [o.id]).includes(a.order_id));
            if (hit) return hit;
        }
        const k = _normOrderKey(a.order_number);
        if (!k) return null;
        return allCustomerOrders.find(o => _normOrderKey(o.orderNumber) === k) || null;
    }

    // An allocation is SPENT once its order has nothing left to collect —
    // balance at nought, whether collected, cancelled or closed (the last
    // two are zeroed at load). The office's rule in their own words: "my
    // order balance has become 0, it disappear both from this list or
    // Monthly Maturity Allocation table." It is HIDDEN, never deleted:
    // cancel the DO and the balance comes back, and the reservation stands
    // again by itself. An allocation no order can explain is NOT spent —
    // a reservation nothing explains is the thing somebody has to see,
    // with its × beside it.
    function allocIsSpent(a) {
        const o = orderForAlloc(a);
        return !!o && (Number(o.balance) || 0) <= 0;
    }

    // What a chip still RESERVES: the stored quantity, capped at what the
    // customer is still owed. "Remove the customer from the card column
    // as they will flow to DO deducted column" — a collection lands in DO
    // Deducted, so the part collected must leave the reservation or the
    // same seedlings are taken off the row twice. A partial collection
    // shrinks the chip to the remainder; a full one takes the card off
    // entirely (allocIsSpent). Nothing is written: cancel the DO and the
    // balance comes back, and the chip grows back to its stored figure by
    // itself. An allocation no order can explain keeps its stored
    // quantity — nothing can judge it, and it has its × beside it.
    function allocLiveQty(a) {
        const stored = Number(a && a.allocated_qty) || 0;
        const o = orderForAlloc(a);
        if (!o) return stored;
        return Math.min(stored, Math.max(0, Number(o.balance) || 0));
    }

    function allocsForBatch(batchKey) {
        const [b, p] = batchKey.split('||');
        return batchAllocations.filter(a =>
            a.batch_name === b && a.plot_name === p && !allocIsSpent(a));
    }

    // Takes the order OBJECT where the caller has one — a deduplicated
    // order carries allIds (every salesweb row id the one real order was
    // keyed under), and an allocation dropped against EITHER row id has to
    // count against it. A bare id still works for a caller with nothing
    // else in hand.
    function allocsForOrder(order) {
        if (!order) return [];
        const ids = (typeof order === 'object') ? (order.allIds || [order.id]) : [order];
        return batchAllocations.filter(a => ids.includes(a.order_id));
    }

    function orderUnallocatedQty(o) {
        const allocated = allocsForOrder(o).reduce((s, a) => s + (a.allocated_qty || 0), 0);
        return Math.max(0, (o.totalQty || 0) - (o.totalCollected || 0) - allocated);
    }

    function isPastMonthOrder(o) {
        if (!o.orderDate) return false;
        const now = new Date();
        const firstOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        return o.orderDate < firstOfThisMonth;
    }

    function isAllocatableStatus(o) {
        // MIRRORS THE COLLECTION TAB'S OWN ROW FILTER, because the office
        // reconciles the drawer against that list: any order it shows with
        // a balance has to be on one of the drawer's tabs. The old rule
        // excluded every 'Pending Payment' row, which silently kept two
        // CREDIT-terms orders — 66,589 pcs between them — off the drawer
        // while the Collection tab showed them with their balances. Credit
        // is the invoice flow: the order is real and allocatable before
        // the payment lands. Cash or prepaid + unpaid stays hidden, same as there.
        const paysFirst   = (o.paymentMethod || 'cash') !== 'credit';
        const isUnpaid = o.rawStatus === 'Pending Payment' || o.derivedStatus === 'Pending Payment';
        if (paysFirst && isUnpaid) return false;
        if (o.rawStatus === 'Cancelled' || o.alCancelled) return false;
        if (o.rawStatus === 'Closed'    || o.alClosed)    return false;
        return true;
    }

    let _allocSearch = '';

    function toggleAllocDrawer() {
        const drawer = document.getElementById('alloc-drawer');
        drawer.classList.toggle('open');
        if (drawer.classList.contains('open')) renderAllocDrawer();
    }

    function switchAllocTab(tab) {
        _allocTab = tab;
        document.getElementById('alloc-tab-active').classList.toggle('active', tab === 'active');
        document.getElementById('alloc-tab-past').classList.toggle('active', tab === 'past');
        renderAllocDrawer();
    }

    function setAllocSearch(value) {
        _allocSearch = (value || '').toLowerCase().trim();
        const clear = document.getElementById('alloc-search-clear');
        if (clear) clear.classList.toggle('hidden', !_allocSearch);
        renderAllocDrawer();
    }

    function clearAllocSearch() {
        const input = document.getElementById('alloc-search');
        if (input) input.value = '';
        setAllocSearch('');
    }

    function matchesAllocSearch(o) {
        if (!_allocSearch) return true;
        const c = (o.customer || '').toLowerCase();
        const n = (o.orderNumber || '').toString().toLowerCase();
        return c.includes(_allocSearch) || n.includes(_allocSearch);
    }

    function renderAllocDrawer() {
        const body = document.getElementById('alloc-drawer-body');
        if (!allCustomerOrders.length) {
            body.innerHTML = `<div class="alloc-drawer-empty">No customer orders yet</div>`;
            updateAllocCounts(0, 0);
            return;
        }

        // THE DRAWER IS A TO-DO LIST: a card is on it only while something
        // is still UNALLOCATED. The office asked in as many words — "It
        // should be disappear when I allocated" — so a fully allocated
        // order leaves the list the moment the drop lands (the ✓ card of
        // an earlier version is gone), and comes back by itself if its
        // allocation is removed. An order whose BALANCE reaches nought
        // (collected, cancelled, closed) is out the same way, because
        // remaining can never exceed the balance.
        const eligible = allCustomerOrders.filter(isAllocatableStatus);
        const active = eligible.filter(o => !isPastMonthOrder(o) && orderUnallocatedQty(o) > 0);
        const past   = eligible.filter(o =>  isPastMonthOrder(o) && orderUnallocatedQty(o) > 0);

        // Each tab totals the figure its own cards show: Active cards show
        // what is still to allocate, Past Due cards show what is
        // uncollected — different questions, and each tab's total has to
        // agree with the cards under it.
        const activeQty = active.reduce((s, o) => s + orderUnallocatedQty(o), 0);
        const pastQty   = past.reduce((s, o) => s + (o.balance || 0), 0);
        updateAllocCounts(active.length, past.length, activeQty, pastQty);

        const baseList = _allocTab === 'active' ? active : past;
        const showList = baseList.filter(matchesAllocSearch);

        if (!showList.length) {
            let msg;
            if (_allocSearch && baseList.length) {
                msg = `🔎 No orders match "${_allocSearch}"`;
            } else {
                msg = _allocTab === 'active'
                    ? '✅ All current orders are fully allocated'
                    : '✅ Every past-month order is allocated or collected';
            }
            body.innerHTML = `<div class="alloc-drawer-empty">${msg}</div>`;
            return;
        }

        body.innerHTML = showList.map(o => orderCardHtml(o, _allocTab)).join('');

        // Both tabs: a past-due order still waiting to be allocated drags
        // onto a matured-stock row exactly like a current one. The selector
        // already scopes this to the cards orderCardHtml marked draggable.
        body.querySelectorAll('.order-card[draggable="true"]').forEach(el => {
            el.addEventListener('dragstart', onCardDragStart);
            el.addEventListener('dragend',   onCardDragEnd);
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        const input = document.getElementById('alloc-search');
        const clear = document.getElementById('alloc-search-clear');
        if (input) input.addEventListener('input', (e) => setAllocSearch(e.target.value));
        if (clear) clear.addEventListener('click', clearAllocSearch);
        setupAllocDrawerDrag();
    });

    function setupAllocDrawerDrag() {
        const drawer = document.getElementById('alloc-drawer');
        if (!drawer) return;
        const handle = drawer.querySelector('.alloc-drawer-head');
        if (!handle) return;

        try {
            const saved = JSON.parse(localStorage.getItem('mjm_alloc_drawer_pos') || 'null');
            if (saved) {
                if (Number.isFinite(saved.width) && Number.isFinite(saved.height)) {
                    drawer.style.width  = saved.width  + 'px';
                    drawer.style.height = saved.height + 'px';
                }
                if (Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
                    applyDrawerPos(saved.left, saved.top);
                }
            }
        } catch (e) { }

        const resizeHandle = drawer.querySelector('#alloc-resize-handle');
        if (resizeHandle) {
            let resizing = false, rsX = 0, rsY = 0, rsW = 0, rsH = 0, rsPid = null;
            resizeHandle.addEventListener('pointerdown', (e) => {
                resizing = true; rsPid = e.pointerId;
                try { resizeHandle.setPointerCapture(rsPid); } catch (err) { }
                const rect = drawer.getBoundingClientRect();
                rsX = e.clientX; rsY = e.clientY; rsW = rect.width; rsH = rect.height;
                e.preventDefault(); e.stopPropagation();
            });
            resizeHandle.addEventListener('pointermove', (e) => {
                if (!resizing) return;
                const minW = 300, minH = 280;
                const maxW = window.innerWidth  - drawer.getBoundingClientRect().left - 8;
                const maxH = window.innerHeight - drawer.getBoundingClientRect().top  - 8;
                const newW = Math.max(minW, Math.min(maxW, rsW + (e.clientX - rsX)));
                const newH = Math.max(minH, Math.min(maxH, rsH + (e.clientY - rsY)));
                drawer.style.width  = newW + 'px';
                drawer.style.height = newH + 'px';
            });
            const endResize = () => {
                if (!resizing) return;
                resizing = false;
                try { resizeHandle.releasePointerCapture(rsPid); } catch (err) { }
                const rect = drawer.getBoundingClientRect();
                try {
                    const prev = JSON.parse(localStorage.getItem('mjm_alloc_drawer_pos') || '{}');
                    localStorage.setItem('mjm_alloc_drawer_pos',
                        JSON.stringify({ ...prev, left: rect.left, top: rect.top, width: rect.width, height: rect.height }));
                } catch (e) { }
            };
            resizeHandle.addEventListener('pointerup',     endResize);
            resizeHandle.addEventListener('pointercancel', endResize);
        }

        function applyDrawerPos(left, top) {
            const rect = drawer.getBoundingClientRect();
            const w = rect.width  || 380;
            const h = rect.height || 400;
            const maxLeft = Math.max(0, window.innerWidth  - w - 4);
            const maxTop  = Math.max(0, window.innerHeight - h - 4);
            const clampedLeft = Math.min(Math.max(0, left), maxLeft);
            const clampedTop  = Math.min(Math.max(0, top),  maxTop);
            drawer.style.left  = clampedLeft + 'px';
            drawer.style.top   = clampedTop  + 'px';
            drawer.style.right = 'auto';
        }

        let dragging = false, startX = 0, startY = 0, origLeft = 0, origTop = 0, pid = null;

        handle.addEventListener('pointerdown', (e) => {
            if (e.target.closest('button, input, select, textarea, a')) return;
            dragging = true;
            pid = e.pointerId;
            try { handle.setPointerCapture(pid); } catch (err) { }
            const rect = drawer.getBoundingClientRect();
            startX = e.clientX; startY = e.clientY;
            origLeft = rect.left; origTop = rect.top;
            drawer.style.left  = origLeft + 'px';
            drawer.style.top   = origTop  + 'px';
            drawer.style.right = 'auto';
            e.preventDefault();
        });

        handle.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            applyDrawerPos(origLeft + (e.clientX - startX), origTop + (e.clientY - startY));
        });

        function endDrag() {
            if (!dragging) return;
            dragging = false;
            try { handle.releasePointerCapture(pid); } catch (err) { }
            const rect = drawer.getBoundingClientRect();
            try {
                const prev = JSON.parse(localStorage.getItem('mjm_alloc_drawer_pos') || '{}');
                localStorage.setItem('mjm_alloc_drawer_pos',
                    JSON.stringify({ ...prev, left: rect.left, top: rect.top, width: rect.width, height: rect.height }));
            } catch (e) { }
        }
        handle.addEventListener('pointerup',     endDrag);
        handle.addEventListener('pointercancel', endDrag);

        window.addEventListener('resize', () => {
            if (!drawer.classList.contains('open')) return;
            const rect = drawer.getBoundingClientRect();
            applyDrawerPos(rect.left, rect.top);
        });
    }

    function updateAllocCounts(active, past, activeQty, pastQty) {
        document.getElementById('alloc-count-active').textContent = active;
        document.getElementById('alloc-count-past').textContent   = past;
        const qa = document.getElementById('alloc-qty-active');
        const qp = document.getElementById('alloc-qty-past');
        if (qa) qa.textContent = (activeQty || 0).toLocaleString('en-MY') + ' pcs';
        if (qp) qp.textContent = (pastQty   || 0).toLocaleString('en-MY') + ' pcs';
        const fab   = document.getElementById('alloc-fab');
        const badge = document.getElementById('alloc-fab-badge');

        // Orphan ALs: ALs with balance > 0 whose order_number doesn't match
        // any customer order. They never appear in Active or Past tabs because
        // the drawer only lists rows that exist in salesweb_customer_orders.
        const customerOrderNumbers = new Set(
            (allCustomerOrders || [])
                .filter(o => o.rawStatus !== 'Cancelled')
                .map(o => (o.orderNumber || '').toString())
        );
        const orphan = (allAls || []).filter(a => {
            if (!a) return false;
            if (a.status === 'Cancelled') return false;
            if ((Number(a.balance_quantity) || 0) <= 0) return false;
            const num = (a.order_number || '').toString();
            return !customerOrderNumbers.has(num);
        }).length;

        // Show the combined outstanding-work count so the FAB lines up with
        // the AL list's "balance > 0" total. Tooltip exposes the split.
        const total = active + past + orphan;
        badge.textContent = total;
        if (fab) {
            const parts = [`${active} current`, `${past} past due`];
            if (orphan) parts.push(`${orphan} AL${orphan === 1 ? '' : 's'} without a linked customer order`);
            fab.title = `${total} order${total === 1 ? '' : 's'} need allocation work · ${parts.join(' · ')}`;
        }
    }

    function orderCardHtml(o, tab) {
        const remaining   = orderUnallocatedQty(o);
        const allocated   = allocsForOrder(o).reduce((s, a) => s + (a.allocated_qty || 0), 0);
        const total       = o.totalQty || 0;
        const collected   = o.totalCollected || 0;
        const pctAlloc    = total ? Math.min(100, ((allocated + collected) / total) * 100) : 0;
        const dateLabel   = o.orderDate ? o.orderDate.toLocaleDateString('en-MY', { day:'2-digit', month:'short' }) : '—';
        // A past-due order drags for allocation exactly like a current one —
        // the office asked for that in as many words. Every card the drawer
        // draws has something unallocated (renderAllocDrawer filters the
        // rest off: "It should be disappear when I allocated"), so every
        // card drags; the remaining > 0 guard stays as the seatbelt.
        const dragAttrs   = (remaining > 0)
            ? `draggable="true" data-order-id="${escapeHtml(o.id || '')}"`
            : '';
        const cls  = (tab === 'past') ? 'order-card past-due' : 'order-card';
        const grip = (remaining > 0) ? '<span class="order-card-grip">⋮⋮</span>' : '';

        let qtyDisplay, qtySubLabel;
        if (tab === 'past') {
            qtyDisplay = (o.balance || 0).toLocaleString();
            qtySubLabel = 'pcs uncollected · ordered ' + dateLabel;
        } else {
            qtyDisplay = remaining.toLocaleString();
            qtySubLabel = 'pcs to allocate · of ' + total.toLocaleString();
        }

        // The big figure on a past card is what is UNCOLLECTED (o.balance);
        // a drop allocates what is UNALLOCATED (remaining), which is smaller
        // once some of it already sits on a batch — so the remark names the
        // figure the drag will actually move.
        const remarkHtml = (tab === 'past')
            ? `<div class="order-card-remark">⏳ Not yet collected — drag onto a matured-stock row to allocate ${remaining.toLocaleString('en-MY')} pcs</div>`
            : '';

        // A duplicated keying is counted ONCE and said, never hidden —
        // the same rule as the Seed Received cell's "⚠ 2 reception rows":
        // a figure that silently drops a row is how the row stays there
        // for ever. 6DS520 is the live case, keyed once as #6DS520 too.
        const dupNote = (o.dupRows || 1) > 1
            ? `<div class="order-card-dup">⚠ Keyed ${o.dupRows} times in Customer Orders — counted once</div>`
            : '';
        // Cash + unpaid never reaches the drawer, so a Pending Payment
        // card here is the credit (invoice) flow — worth saying, because
        // the office is allocating stock ahead of the payment landing.
        const payNote = (o.rawStatus === 'Pending Payment' || o.derivedStatus === 'Pending Payment')
            ? `<div class="order-card-dup">💳 Payment pending — credit terms</div>`
            : '';

        return `
            <div class="${cls}" ${dragAttrs}>
                ${grip}
                <div class="order-card-name">${escapeHtml(o.customer || '—')}</div>
                <div class="order-card-meta">${escapeHtml(o.orderNumber || '')} · ${dateLabel}</div>
                <div class="order-card-qty-row">
                    <span class="order-card-qty-big">${qtyDisplay}</span>
                    <span class="order-card-qty-sub">${qtySubLabel}</span>
                </div>
                <div class="order-card-progress"><div class="order-card-progress-bar${pctAlloc >= 100 ? ' full' : ''}" style="width:${pctAlloc}%;"></div></div>
                ${remarkHtml}
                ${dupNote}
                ${payNote}
            </div>`;
    }

    let _draggingAlloc = null;

    // Statuses that refuse a drop. Closed (finished) is the office's own
    // judgment; Culled and Sold Out are the automatic locks — the office:
    // "Culled plot the 'Drop card here' will become gray zone and we
    // unable to drag the customer to the column." The balance alone
    // already refuses most of these; the status is the explicit gate, so
    // the rule does not hang off an arithmetic coincidence.
    const MAT_DROP_LOCKED = ['finished', 'culled'];
    // Sold Out is NOT a lock by itself any more — see rowFigures(). The
    // row says whether it is closed (culled, or sold out with nothing
    // really left) in data-mat-closed, and that is asked beside the status.
    const matRowLocked = tr => MAT_DROP_LOCKED.includes(tr.dataset.matStatus) || tr.dataset.matClosed === '1'
        || tr.dataset.matLocked === '1';

    function onCardDragStart(e) {
        const orderId = e.currentTarget.dataset.orderId;
        const order = allCustomerOrders.find(o => o.id === orderId);
        if (!order) return;
        _draggingOrder = {
            orderId,
            customer:    order.customer || '',
            orderNumber: order.orderNumber || '',
            remaining:   orderUnallocatedQty(order),
        };
        e.currentTarget.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'copy';
        try { e.dataTransfer.setData('text/plain', orderId); } catch(_) {}

        document.querySelectorAll('#maturity-rows tr[data-batch-key]').forEach(tr => {
            const balance = parseInt(tr.dataset.batchBalance || '0', 10);
            if (balance > 0 && !matRowLocked(tr)) tr.classList.add('drop-target');
            else             tr.classList.add('drop-disabled');
        });
    }

    function onCardDragEnd(e) {
        e.currentTarget.classList.remove('dragging');
        _draggingOrder = null;
        document.querySelectorAll('#maturity-rows tr').forEach(tr => {
            tr.classList.remove('drop-target', 'drop-hover', 'drop-disabled');
        });
    }

    function onChipDragStart(e) {
        if (e.target && e.target.closest && e.target.closest('.reserv-chip-x')) {
            e.preventDefault();
            return;
        }
        const allocId = e.currentTarget.dataset.allocId;
        const alloc = batchAllocations.find(a => a.id === allocId);
        if (!alloc) return;
        if (matRowIsLocked((alloc.batch_name || '') + '||' + (alloc.plot_name || ''))) { e.preventDefault(); return; }
        _draggingAlloc = {
            id: allocId,
            // The LIVE quantity, not the stored one — moving a chip moves
            // what is still owed, and the write lands at that figure.
            qty: allocLiveQty(alloc),
            sourceBatch: alloc.batch_name || '',
            sourcePlot:  alloc.plot_name  || '',
            customer:    alloc.customer_name || '',
        };
        e.currentTarget.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', 'alloc:' + allocId); } catch(_) {}

        document.querySelectorAll('#maturity-rows tr[data-batch-key]').forEach(tr => {
            const isSource = tr.dataset.batchName === _draggingAlloc.sourceBatch
                          && tr.dataset.plotName  === _draggingAlloc.sourcePlot;
            if (isSource) return;
            const balance = parseInt(tr.dataset.batchBalance || '0', 10);
            if (balance > 0 && !matRowLocked(tr)) tr.classList.add('drop-target');
            else             tr.classList.add('drop-disabled');
        });
    }

    function onChipDragEnd(e) {
        e.currentTarget.classList.remove('dragging');
        _draggingAlloc = null;
        document.querySelectorAll('#maturity-rows tr').forEach(tr => {
            tr.classList.remove('drop-target', 'drop-hover', 'drop-disabled');
        });
    }

    function onRowDragOver(e) {
        if (!_draggingOrder && !_draggingAlloc) return;
        const tr = e.currentTarget;
        if (_draggingAlloc) {
            const isSource = tr.dataset.batchName === _draggingAlloc.sourceBatch
                          && tr.dataset.plotName  === _draggingAlloc.sourcePlot;
            if (isSource) return;
        }
        const balance = parseInt(tr.dataset.batchBalance || '0', 10);
        if (balance <= 0 || matRowLocked(tr)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = _draggingAlloc ? 'move' : 'copy';
        tr.classList.add('drop-hover');
    }
    function onRowDragLeave(e) { e.currentTarget.classList.remove('drop-hover'); }

    async function onRowDrop(e) {
        if (!_draggingOrder && !_draggingAlloc) return;
        e.preventDefault();
        const tr = e.currentTarget;
        tr.classList.remove('drop-hover');
        const balance   = parseInt(tr.dataset.batchBalance || '0', 10);
        const batchName = tr.dataset.batchName || '';
        const plotName  = tr.dataset.plotName  || '';
        // Finished is a person's judgment, separate from the balance check
        // above it — a plot can be marked done with stock still sitting on
        // it, and that stock is not open to a new drop.
        if (balance <= 0 || matRowLocked(tr)) return;

        if (_draggingAlloc) {
            const isSource = batchName === _draggingAlloc.sourceBatch && plotName === _draggingAlloc.sourcePlot;
            if (isSource) return;
            const newQty = Math.min(balance, _draggingAlloc.qty);
            if (newQty <= 0) return;
            if (matRowIsLocked(batchName + '||' + plotName)) return;
            await moveAllocationToBatch(_draggingAlloc.id, batchName, plotName, newQty);
            return;
        }

        const { orderId, customer, orderNumber, remaining } = _draggingOrder;
        const allocQty = Math.min(balance, remaining);
        if (allocQty <= 0) return;

        await allocateOrderToBatch({
            orderId, customer, orderNumber,
            batchName, plotName, qty: allocQty,
        });
    }

    async function moveAllocationToBatch(allocId, batchName, plotName, qty) {
        if (typeof MJMAccess !== 'undefined' && !MJMAccess.requireOperationAction('stock', 'manage')) return;
        const idx = batchAllocations.findIndex(a => a.id === allocId);
        if (idx === -1) return;
        const orig = batchAllocations[idx];
        if (_denyLockedAlloc(orig)) return;
        const updated = { ...orig, batch_name: batchName, plot_name: plotName, allocated_qty: qty, updated_at: new Date().toISOString() };
        batchAllocations[idx] = updated;

        if (_allocBcaTableExists && !String(allocId).startsWith('local-')) {
            try {
                const { error } = await _supabase
                    .from('shared_batch_customer_allocations')
                    .update({ batch_name: batchName, plot_name: plotName, allocated_qty: qty, updated_at: updated.updated_at })
                    .eq('id', allocId);
                if (error) throw error;
            } catch (err) {
                console.warn('[BCA] move failed — restoring local state:', err?.message || err);
                batchAllocations[idx] = orig;
            }
        }
        renderMaturityTable();
        renderAllocDrawer();
    }

    async function allocateOrderToBatch({ orderId, customer, orderNumber, batchName, plotName, qty }) {
        if (typeof MJMAccess !== 'undefined' && !MJMAccess.requireOperationAction('stock', 'manage')) return;
        if (matRowIsLocked(batchName + '||' + plotName)) { alert('This row is locked — unlock it before reserving a customer on it.'); return; }
        const payload = {
            batch_name:    batchName,
            plot_name:     plotName,
            order_id:      orderId || null,
            order_number:  orderNumber || null,
            customer_name: customer || '—',
            allocated_qty: qty,
            updated_at:    new Date().toISOString(),
        };

        let saved = null;
        if (_allocBcaTableExists) {
            try {
                const { data, error } = await _supabase
                    .from('shared_batch_customer_allocations')
                    .insert(payload)
                    .select()
                    .single();
                if (error) throw error;
                saved = data;
            } catch (e) {
                console.warn('[BCA] insert failed (table may not exist):', e?.message || e);
                _allocBcaTableExists = false;
            }
        }
        if (!saved) saved = { id: 'local-' + Date.now() + '-' + Math.random().toString(16).slice(2), ...payload };
        batchAllocations.push(saved);

        renderMaturityTable();
        renderAllocDrawer();
    }

    async function removeAllocation(allocId) {
        if (typeof MJMAccess !== 'undefined' && !MJMAccess.requireOperationAction('stock', 'manage')) return;
        const idx = batchAllocations.findIndex(a => a.id === allocId);
        if (idx === -1) return;
        if (_denyLockedAlloc(batchAllocations[idx])) return;
        const removed = batchAllocations[idx];
        batchAllocations.splice(idx, 1);

        if (_allocBcaTableExists && !String(allocId).startsWith('local-')) {
            try {
                const { error } = await _supabase
                    .from('shared_batch_customer_allocations')
                    .delete()
                    .eq('id', allocId);
                if (error) throw error;
            } catch (e) {
                console.warn('[BCA] delete failed — restoring local state:', e?.message || e);
                batchAllocations.splice(idx, 0, removed);
            }
        }
        renderMaturityTable();
        renderAllocDrawer();
    }

    window.removeAllocation = removeAllocation;

    // ── INVENTORY MAP TAB ────────────────────────────────────────────────────
    // Map shows collection % per plot (color-coded). Sidebar holds the full
    // breakdown: By Batch (default) or By Breed (click a breed to filter map).
    //   Full qty       = Σ Transplanted-type quantity_change per (batch, plot)
    //   Collected qty  = Σ collection_qty from shared_collection_bookings where
    //                    status='completed', matched by plot_name + batch_name
    //                    (or just plot_name when the booking has no batch_name)
    //   Balance        = max(0, Full − Collected)
    //   Collection %   = Collected / Full
    const _invmap = {
        nurseries: [],
        plots: [],
        plotBatches: {},      // plot -> [{batch, breed, full, collected, balance}]
        hiddenComplete: {},   // plot -> how many batches are finished with it
        heights: {},          // canonical plot|batch -> {avg, date, samples:[cm], n}
        breedToPlots: {},     // breed -> Set of plot_names
        breedTotals: {},      // breed -> {full, collected, balance, batches: Set, plots: Set}
        active: 'all',        // 'all' or nursery name
        selectedBreed: null,
        batchSearch: '',       // lowercase substring to match batch numbers
        minHeight: null        // cm; a batch shows only if its LATEST height is at or above it
    };

    /* ONE PLOT, HOWEVER THE TWO SYSTEMS SPELL IT.

       The height audit's plot list is zero-padded — B01…B14, P01, N20 — and
       the transplant ledger's is not: the map calls the same plot B1. Joining
       on the string matches nothing at all for every plot numbered under ten.

       SHARED RULE — this is _canonicalPlot in audit/audit_height_script.js.
       Change one, change the other. */
    function _invHeightPlotKey(raw) {
        const s = String(raw == null ? '' : raw).trim().toUpperCase();
        const m = s.match(/^([A-Z]+)(\d+)(-R)?$/);
        if (!m) return s;
        return m[1] + m[2].padStart(2, '0') + (m[3] || '');
    }
    function _invHeightKey(plot, batch) {
        return _invHeightPlotKey(plot) + '|' + String(batch == null ? '' : batch).trim().toUpperCase();
    }

    /* THE LATEST HEIGHT OF EVERY BATCH, PLOT BY PLOT.

       A height audit measures a few seedlings at a time — audit_height_records
       holds up to three per row — so one batch measured on one day is usually
       several rows. The batch's height is the average of every seedling
       measured on its LATEST day: four seedlings on one batch and five on the
       one beside it are each averaged over their own count, not pooled.

       An earlier day's rows are left out rather than averaged in. "How tall is
       it" is a question about now, and a batch measured in June and again in
       September is 63cm, not the mean of 40 and 63.

       A declined audit ("No Audit Required") writes no samples at all, so it
       falls out here without needing to be recognised. */
    function _buildInvmapHeights(rows) {
        const latest = {};                       // key -> ISO date string
        (rows || []).forEach(r => {
            if (!r.plot || !r.batch) return;     // a per-plot audit names no batch
            const d = String(r.date || '');
            if (!d) return;
            const k = _invHeightKey(r.plot, r.batch);
            if (!latest[k] || d > latest[k]) latest[k] = d;
        });
        const out = {};
        (rows || []).forEach(r => {
            if (!r.plot || !r.batch) return;
            const k = _invHeightKey(r.plot, r.batch);
            if (!latest[k] || String(r.date || '') !== latest[k]) return;
            const cur = out[k] || (out[k] = { date: latest[k], samples: [], avg: null, n: 0 });
            [r.sample_1, r.sample_2, r.sample_3].forEach(v => {
                const n = Number(v);
                if (Number.isFinite(n) && n > 0) cur.samples.push(n);
            });
        });
        Object.values(out).forEach(h => {
            h.n = h.samples.length;
            h.samples.sort((a, b) => a - b);
            h.avg = h.n ? h.samples.reduce((s, v) => s + v, 0) / h.n : null;
        });
        return out;
    }

    /* A BATCH THAT IS FINISHED WITH THIS PLOT.

       The Inventory Map is about what is still standing and still to come
       out. A batch whose 3rd Culling is done on a plot is finished there, and
       leaving it on the list put 8,514 over a plot with 5,302 in it.

       Done means what the batch report's 3rd Culling tab means by Done, read
       off the same record it writes:

         · HQ has keyed the DRONE MAP QUANTITY — `MapQty: N` in the remark.
           That is the count HQ signs the plot off on.
         · or there was NOTHING TO CULL — the record's quantity_change is 0,
           which is how a plot with nothing standing in it is recorded.

       SHARED RULE — this is the mapDone / soldOutRow pair in
       operation/operation_batch_detail.html's calcT6. Change one, change the
       other.

       EVERY record for the pair has to be done, not any: a plot can carry a
       MAIN row and a D-TONE row for one batch, and half a plot signed off is
       not a plot to take off the map. */
    function _invmapCull3Done(log) {
        // ONLY AN EVIDENCED 3RD CULLING (a drone map, `MapQty:`) takes a batch
        // off a plot -- the Summary Report's own rule. A row keyed with no map
        // is a row being filled in: N1 / 255 (Culled 0) and N2 / 253 (Culled
        // 4,952, no map) both read "No batch" over seedlings the report shows
        // standing. This is now only the FALLBACK, used when the report view
        // below cannot be read.
        if (!log) return false;
        return /MapQty:\s*\d+/.test(String(log.remark || ''));
    }
    function _buildInvmapCompleted(rows) {
        const byKey = {};
        (rows || []).forEach(r => {
            if (!r.plot_name || !r.batch_name) return;
            const k = String(r.plot_name).trim().toUpperCase() + '|' + String(r.batch_name).trim().toUpperCase();
            (byKey[k] || (byKey[k] = [])).push(r);
        });
        const done = {};
        Object.entries(byKey).forEach(([k, logs]) => {
            if (logs.length && logs.every(_invmapCull3Done)) done[k] = true;
        });
        return done;
    }

    async function loadInventoryMap() {
        const tabBar = document.getElementById('invmap-nursery-tabs');
        try {
            const [nursRes, plotsRes, transRes, bookRes, heightRes, cull3Res, seedsRes, balRes] = await Promise.all([
                _supabase.from('operation_nurseries').select('*').order('name'),
                _supabase.from('shared_plots').select('*'),
                _supabase.from('shared_inventory_logs')
                    .select('batch_name,plot_name,breed_name,quantity_change,remark')
                    .in('transaction_type', ['Transplanted','Cull3_Transfer','Return_Transfer'])
                    .then(r => (r && Array.isArray(r.data) ? Object.assign(r, { data: r.data.filter(_retApproved) }) : r)),
                _supabase.from('shared_collection_bookings')
                    .select('plot_name,nursery_name,batch_name,collection_qty,status')
                    .eq('status', 'completed'),
                // Seedling Height Audit. Its own failure must not take the map
                // down — a plot's stock is worth showing with no heights beside
                // it, and the tile says "not measured" either way.
                _supabase.from('audit_height_records')
                    .select('plot,batch,sample_1,sample_2,sample_3,date'),
                // 3rd Culling, to know which batches are finished with which
                // plot. This one failing must FAIL OPEN — showing a finished
                // batch is untidy, hiding a live one is stock nobody can find.
                _supabase.from('shared_inventory_logs')
                    .select('batch_name,plot_name,quantity_change,remark')
                    .eq('transaction_type', '3rd_Culling'),
                // The batch's own breed for transplant rows saved without
                // one — same fallback loadMaturity carries (batch 260), and
                // it keeps a breedless batch out of the "—" bucket on the
                // By Breed sidebar. Failing is fine: the tile just reads —.
                _supabase.from('shared_inventory_logs')
                    .select('batch_name,breed_name')
                    .eq('transaction_type', 'Seeds_Received')
                    .then(r => r, e => ({ data: [] })),
                // THE SUMMARY REPORT (Main Nursery Movement Report) per plot
                // and batch. What stands in a plot is ITS answer, so the map
                // cannot say "No batch" over a plot the report has seedlings
                // in. Failing here falls back to the ledger rule below.
                _supabase.from('shared_plot_batch_balance')
                    .select('plot_name,batch_name,qty')
                    .limit(5000)
                    .then(r => r, e => ({ error: e }))
            ]);
            const batchBreedMap = {};
            ((seedsRes && seedsRes.data) || []).forEach(b => {
                if (b.batch_name && b.breed_name) batchBreedMap[b.batch_name] = b.breed_name;
            });

            // PN, BNN, UNN 1, UNN 2 — in that order — and no UNE: the office
            // "Rearrange the tab PN, BNN, UNN1, UNN2. Remove UNE." Matched on
            // letters and digits, so "UNN 1" and "UNN1" are one nursery.
            _invmap.nurseries = invmapNurseryTabs(nursRes.data || []);
            _invmap.plots     = plotsRes.data || [];
            _invmap.heights   = _buildInvmapHeights(heightRes && heightRes.data);
            if (heightRes && heightRes.error) console.warn('[invmap] heights not loaded:', heightRes.error);
            const completed = (cull3Res && cull3Res.error)
                ? (console.warn('[invmap] 3rd Culling not loaded — showing every batch:', cull3Res.error), {})
                : _buildInvmapCompleted(cull3Res && cull3Res.data);

            // Aggregate full qty + breed per (plot, batch).
            const fullByPlotBatch = {};
            const breedByPlotBatch = {};
            // What stands in a field plot: transplants in, and 3rd-culling
            // transfers in (a -R plot is filled by nothing else). The holding
            // trays (Premium Care, Double-Tone) are pre-nursery and are not
            // field plots, so they are not on this map.
            (transRes.data || []).forEach(l => {
                if (!l.plot_name || !l.batch_name) return;
                if (invmapIsHoldingTray(l.plot_name)) return;
                const key = l.plot_name + '|' + l.batch_name;
                fullByPlotBatch[key] = (fullByPlotBatch[key] || 0) + (l.quantity_change || 0);
                if (l.breed_name && !breedByPlotBatch[key]) breedByPlotBatch[key] = l.breed_name;
            });

            const collectedByPlotBatch = {};
            const collectedByPlot      = {};
            (bookRes.data || []).forEach(b => {
                if (!b.plot_name) return;
                const qty = Number(b.collection_qty) || 0;
                if (b.batch_name) {
                    collectedByPlotBatch[b.plot_name + '|' + b.batch_name] = (collectedByPlotBatch[b.plot_name + '|' + b.batch_name] || 0) + qty;
                } else {
                    collectedByPlot[b.plot_name] = (collectedByPlot[b.plot_name] || 0) + qty;
                }
            });

            const plotBatches = {};
            /* …and the ones left out, counted per plot. A figure that quietly
               drops is a figure somebody chases; the modal says how many
               finished batches are not on the list. */
            const hiddenComplete = {};
            const report = invmapReportStanding(balRes);
            const nk = invmapKey;
            const fullByKey = {}, keyName = {};
            Object.keys(fullByPlotBatch).forEach(key => {
                const [plot, batch] = key.split('|');
                const k = nk(plot) + '|' + nk(batch);
                fullByKey[k] = (fullByKey[k] || 0) + fullByPlotBatch[key];
                if (!keyName[k]) keyName[k] = key;
            });
            const pushRow = (plot, batch, key, standing) => {
                if (!plotBatches[plot]) plotBatches[plot] = [];
                plotBatches[plot].push({
                    batch,
                    breed: breedByPlotBatch[key] || batchBreedMap[batch] || '—',
                    full: fullByPlotBatch[key] || 0,
                    collected: collectedByPlotBatch[key] || 0,
                    balance: 0,
                    standing
                });
            };
            if (report) {
                // The report decides WHICH batches stand and how many.
                Object.entries(report).forEach(([k, r]) => {
                    if (invmapIsHoldingTray(r.plot)) return;
                    const key = keyName[k] || (r.plot + '|' + r.batch);
                    const [plot, batch] = key.split('|');
                    pushRow(plot, batch, key, r.qty);
                    const last = plotBatches[plot][plotBatches[plot].length - 1];
                    if (!last.full) last.full = fullByKey[k] || r.qty;
                });
                Object.keys(fullByKey).forEach(k => {
                    if (report[k]) return;
                    const plot = keyName[k].split('|')[0];
                    hiddenComplete[plot] = (hiddenComplete[plot] || 0) + 1;
                });
            } else {
                Object.keys(fullByPlotBatch).forEach(key => {
                    const [plot, batch] = key.split('|');
                    if (completed[String(plot).trim().toUpperCase() + '|' + String(batch).trim().toUpperCase()]) {
                        hiddenComplete[plot] = (hiddenComplete[plot] || 0) + 1;
                        return;
                    }
                    pushRow(plot, batch, key, null);
                });
            }
            // Distribute plot-level (no-batch) collected proportionally.
            Object.entries(plotBatches).forEach(([plot, list]) => {
                const remaining = collectedByPlot[plot] || 0;
                if (remaining > 0 && list.length) {
                    const totalAvail = list.reduce((s, b) => s + Math.max(0, b.full - b.collected), 0);
                    if (totalAvail > 0) {
                        list.forEach(b => {
                            const avail = Math.max(0, b.full - b.collected);
                            b.collected += Math.round(remaining * (avail / totalAvail));
                        });
                    }
                }
                // The report's figure where there is one; otherwise what the
                // ledger rule leaves after the collections.
                list.forEach(b => { b.balance = b.standing != null ? b.standing : Math.max(0, b.full - b.collected); });
                list.sort((a, b) => b.balance - a.balance);
            });
            _invmap.plotBatches = plotBatches;
            _invmap.hiddenComplete = hiddenComplete;

            // Build breed indexes for the By Breed sidebar.
            const breedToPlots = {};
            const breedTotals  = {};
            Object.entries(plotBatches).forEach(([plot, list]) => {
                list.forEach(b => {
                    if (!breedToPlots[b.breed]) breedToPlots[b.breed] = new Set();
                    breedToPlots[b.breed].add(plot);
                    if (!breedTotals[b.breed]) breedTotals[b.breed] = { full:0, collected:0, balance:0, batches:new Set(), plots:new Set() };
                    breedTotals[b.breed].full      += b.full;
                    breedTotals[b.breed].collected += b.collected;
                    breedTotals[b.breed].balance   += b.balance;
                    breedTotals[b.breed].batches.add(b.batch);
                    breedTotals[b.breed].plots.add(plot);
                });
            });
            _invmap.breedToPlots = breedToPlots;
            _invmap.breedTotals  = breedTotals;

            // Render nursery sub-tabs (All Maps + per-nursery).
            tabBar.innerHTML = '';
            if (!_invmap.nurseries.length) {
                tabBar.innerHTML = '<span class="text-[10px] font-bold text-slate-400 p-3">No nurseries configured</span>';
                return;
            }
            const mkTab = (key, label) => {
                const btn = document.createElement('button');
                btn.className = 'invmap-tab-btn';
                btn.id = 'invmap-tab-' + key.replace(/\s+/g, '-');
                btn.innerText = label;
                btn.onclick = () => switchInvmapNursery(key);
                tabBar.appendChild(btn);
            };
            mkTab('all', '🗂️ All Maps (Stacked)');
            _invmap.nurseries.forEach(n => mkTab(n.name, '🏠 ' + n.name));

            switchInvmapNursery('all');
        } catch (e) {
            console.error('[InventoryMap] load failed:', e);
            tabBar.innerHTML = '<span class="text-[10px] font-bold text-rose-500 p-3">Failed to load: ' + (e.message || e) + '</span>';
        }
    }

    function switchInvmapNursery(key) {
        _invmap.active = key;
        document.querySelectorAll('.invmap-tab-btn').forEach(b => b.classList.remove('active'));
        const btn = document.getElementById('invmap-tab-' + key.replace(/\s+/g, '-'));
        if (btn) btn.classList.add('active');
        renderInvmapStack();
        renderInvmapSidebar();
    }

    function activeNurseryList() {
        return _invmap.active === 'all'
            ? _invmap.nurseries
            : _invmap.nurseries.filter(n => n.name === _invmap.active);
    }

    function renderInvmapStack() {
        const stack = document.getElementById('invmap-stack');
        if (!stack) return;
        const list = activeNurseryList();
        if (!list.length) {
            stack.innerHTML = '<div class="text-center py-12 text-slate-400 text-[10px] font-bold uppercase tracking-widest">No nursery selected.</div>';
            return;
        }
        const isStacked = _invmap.active === 'all';
        stack.innerHTML = list.map(n => {
            const slug = n.name.replace(/\s+/g, '-');
            const has = !!n.map_image_url;
            const heightCss = isStacked ? 'height:42vh; min-height:340px;' : 'height:65vh; min-height:520px;';
            const innerImgMax = isStacked ? 'calc(42vh - 24px)' : 'calc(65vh - 24px)';
            return `
            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div class="flex items-center justify-between px-4 py-2 border-b border-slate-100 bg-slate-50">
                    <div class="text-[11px] font-black text-slate-700 uppercase tracking-widest">🏠 ${n.name}</div>
                    <div class="text-[9px] font-bold text-slate-400" id="invmap-stat-${slug}">—</div>
                </div>
                <div class="relative w-full bg-slate-100" style="${heightCss}">
                    ${has ? `
                        <div class="invmap-viewport" id="invmap-viewport-${slug}">
                            <div class="invmap-stage" id="invmap-stage-${slug}">
                                <div class="relative inline-block" id="invmap-canvas-${slug}">
                                    <img src="${n.map_image_url}" alt="Map for ${n.name}" style="max-height:${innerImgMax}; width:auto; object-fit:contain; display:block; user-select:none; -webkit-user-drag:none;">
                                    <svg id="invmap-svg-${slug}" viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute; inset:0; width:100%; height:100%;"></svg>
                                    <div id="invmap-labels-${slug}" style="position:absolute; inset:0; width:100%; height:100%; pointer-events:none;"></div>
                                </div>
                            </div>
                            <div class="invmap-zoom-controls">
                                <button class="invmap-zoom-btn" title="Zoom in" onclick="invmapZoom('${slug}', 0.25)">＋</button>
                                <div class="invmap-zoom-level" id="invmap-zoom-lvl-${slug}">100%</div>
                                <button class="invmap-zoom-btn" title="Zoom out" onclick="invmapZoom('${slug}', -0.25)">－</button>
                                <button class="invmap-zoom-btn" title="Reset zoom" onclick="invmapResetZoom('${slug}')">↺</button>
                            </div>
                        </div>
                    ` : `
                        <div class="flex flex-col items-center justify-center text-slate-400 gap-2 py-8 h-full">
                            <span class="font-bold uppercase tracking-widest text-[10px]">No map uploaded for this nursery</span>
                        </div>
                    `}
                </div>
            </div>`;
        }).join('');

        // Draw plots + wire up zoom/pan handlers for each rendered map.
        list.forEach(n => {
            if (!n.map_image_url) return;
            renderInvmapPlotsForNursery(n.name);
            const slug = n.name.replace(/\s+/g, '-');
            wireInvmapZoom(slug);
            applyInvmapTransform(slug);
        });
        updateInvmapTotals();
    }

    // Per-nursery zoom state (slug -> {zoom, panX, panY}).
    _invmap.zoomState = _invmap.zoomState || {};
    function getZoomState(slug) {
        if (!_invmap.zoomState[slug]) _invmap.zoomState[slug] = { zoom: 1, panX: 0, panY: 0 };
        return _invmap.zoomState[slug];
    }
    function applyInvmapTransform(slug) {
        const z = getZoomState(slug);
        const stage = document.getElementById('invmap-stage-' + slug);
        if (!stage) return;
        stage.style.transform = `translate(${z.panX}px, ${z.panY}px) scale(${z.zoom})`;
        // Inverse-scale all labels so their pixel size stays constant while
        // the polygon centroids spread apart at higher zoom.
        const labels = document.getElementById('invmap-labels-' + slug);
        if (labels) labels.style.setProperty('--inv-zoom', z.zoom);
        const lvl = document.getElementById('invmap-zoom-lvl-' + slug);
        if (lvl) lvl.innerText = Math.round(z.zoom * 100) + '%';
    }
    function invmapZoom(slug, delta) {
        const z = getZoomState(slug);
        z.zoom = Math.max(0.5, Math.min(5, z.zoom + delta));
        // Snap pan back to 0 when fully zoomed out.
        if (z.zoom <= 1.01) { z.panX = 0; z.panY = 0; }
        applyInvmapTransform(slug);
    }
    function invmapResetZoom(slug) {
        _invmap.zoomState[slug] = { zoom: 1, panX: 0, panY: 0 };
        applyInvmapTransform(slug);
    }
    function wireInvmapZoom(slug) {
        const viewport = document.getElementById('invmap-viewport-' + slug);
        const stage    = document.getElementById('invmap-stage-' + slug);
        if (!viewport || !stage || viewport._wired) return;
        viewport._wired = true;

        // Mouse wheel zoom (centered on cursor).
        viewport.addEventListener('wheel', (e) => {
            e.preventDefault();
            const z = getZoomState(slug);
            const oldZoom = z.zoom;
            const delta = e.deltaY < 0 ? 0.15 : -0.15;
            z.zoom = Math.max(0.5, Math.min(5, z.zoom + delta));
            // Adjust pan so the point under the cursor stays put.
            const rect = viewport.getBoundingClientRect();
            const cx = e.clientX - rect.left - rect.width / 2;
            const cy = e.clientY - rect.top  - rect.height / 2;
            const k = z.zoom / oldZoom;
            z.panX = (z.panX - cx) * k + cx;
            z.panY = (z.panY - cy) * k + cy;
            if (z.zoom <= 1.01) { z.panX = 0; z.panY = 0; }
            applyInvmapTransform(slug);
        }, { passive: false });

        // Drag to pan.
        let dragging = false, lastX = 0, lastY = 0;
        const onDown = (e) => {
            if (e.target.closest('.invmap-zoom-controls')) return;
            dragging = true;
            stage.classList.add('is-dragging');
            const pt = e.touches ? e.touches[0] : e;
            lastX = pt.clientX; lastY = pt.clientY;
            e.preventDefault();
        };
        const onMove = (e) => {
            if (!dragging) return;
            const pt = e.touches ? e.touches[0] : e;
            const dx = pt.clientX - lastX, dy = pt.clientY - lastY;
            lastX = pt.clientX; lastY = pt.clientY;
            const z = getZoomState(slug);
            z.panX += dx; z.panY += dy;
            applyInvmapTransform(slug);
        };
        const onUp = () => { if (dragging) { dragging = false; stage.classList.remove('is-dragging'); } };

        viewport.addEventListener('mousedown', onDown);
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup',   onUp);
        viewport.addEventListener('touchstart', onDown, { passive: false });
        window.addEventListener('touchmove',  onMove,  { passive: false });
        window.addEventListener('touchend',   onUp);
    }

    function plotMatchesBreed(plotName) {
        if (!_invmap.selectedBreed) return true;
        return (_invmap.breedToPlots[_invmap.selectedBreed] || new Set()).has(plotName);
    }

    function plotMatchesBatchSearch(plotName) {
        const q = (_invmap.batchSearch || '').trim().toLowerCase();
        if (!q) return true;
        const list = _invmap.plotBatches[plotName] || [];
        return list.some(b => String(b.batch).toLowerCase().includes(q));
    }

    /* THE HEIGHT FILTER. A batch passes when its LATEST height audit —
       the mean of the seedlings measured on its last audit day, the
       figure the plot window already shows — is at or above the figure
       picked. A batch nobody has measured is NOT above anything, so a
       filter leaves it out: showing it would answer "is this 150 cm" with
       a plot nobody knows the height of. With no filter set, nothing is
       asked of the heights at all. */
    function invmapBatchHeight(plot, batch) {
        const h = _invmap.heights[_invHeightKey(plot, batch)];
        return (h && h.avg != null) ? h : null;
    }
    function batchPassesHeight(plot, batch) {
        if (_invmap.minHeight == null) return true;
        const h = invmapBatchHeight(plot, batch);
        return !!h && h.avg >= _invmap.minHeight;
    }
    function plotMatchesHeight(plotName) {
        if (_invmap.minHeight == null) return true;
        return (_invmap.plotBatches[plotName] || []).some(b => batchPassesHeight(plotName, b.batch));
    }
    function _hFmt(v) { return (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, ''); }
    function setInvmapMinHeight(v) {
        const n = (v == null || v === '') ? null : Number(v);
        _invmap.minHeight = (Number.isFinite(n) && n > 0) ? n : null;
        const input = document.getElementById('invmap-height-input');
        if (input && document.activeElement !== input) input.value = _invmap.minHeight == null ? '' : _invmap.minHeight;
        document.querySelectorAll('.invmap-hchip').forEach(b =>
            b.classList.toggle('active', _invmap.minHeight != null && Number(b.dataset.hmin) === _invmap.minHeight));
        const clr = document.getElementById('invmap-height-clear');
        if (clr) clr.classList.toggle('hidden', _invmap.minHeight == null);
        renderInvmapStack();
        renderInvmapSidebar();
    }
    let _invmapHeightTimer = null;
    function onInvmapHeightInput(v) {
        if (_invmapHeightTimer) clearTimeout(_invmapHeightTimer);
        _invmapHeightTimer = setTimeout(() => setInvmapMinHeight(v), 250);
    }
    window.setInvmapMinHeight = setInvmapMinHeight;
    window.onInvmapHeightInput = onInvmapHeightInput;

    function batchMatchesSearch(batch) {
        const q = (_invmap.batchSearch || '').trim().toLowerCase();
        if (!q) return true;
        return String(batch).toLowerCase().includes(q);
    }

    const INVMAP_NURSERY_ORDER = ['PN', 'BNN', 'UNN1', 'UNN2'];
    // The -R plots of a parent: N5 -> N5-R, N5-R2. A -R plot has no
    // boundary drawn of its own, so its seedlings are shown on the parent.
    function invmapReplantsOf(plot) {
        const k = String(plot || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!k || /R\d*$/.test(k) && String(plot).indexOf('-') >= 0) return [];
        return Object.keys(_invmap.plotBatches || {}).filter(n => {
            const nk = String(n).toUpperCase().replace(/[^A-Z0-9]/g, '');
            return String(n).indexOf('-') >= 0 && nk.indexOf(k + 'R') === 0 && /^\d*$/.test(nk.slice(k.length + 1));
        }).sort();
    }
    /* Plot / batch key: letters and digits, upper case -- the rule every
       crossing between two readers uses here. */
    function invmapKey(v) { return String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
    /* What the Summary Report says stands, per plot and batch, or NULL when
       the view could not be read (so the caller falls back). Only a figure
       above nought stands. */
    function invmapReportStanding(res) {
        if (!res || res.error || !Array.isArray(res.data) || !res.data.length) return null;
        const out = {};
        res.data.forEach(r => {
            if (!r || !r.plot_name || !r.batch_name) return;
            const q = Number(r.qty) || 0;
            if (q <= 0) return;
            const k = invmapKey(r.plot_name) + '|' + invmapKey(r.batch_name);
            if (out[k]) out[k].qty += q;
            else out[k] = { plot: r.plot_name, batch: r.batch_name, qty: q };
        });
        return out;
    }
    function invmapIsHoldingTray(plot) {
        const k = String(plot || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return k.indexOf('PREMIUM') >= 0 || k.indexOf('DOUBLETONE') >= 0 || k.indexOf('DTONE') >= 0;
    }
    // Plot order: nursery tab order, then the plot letters, then its number,
    // then any -R suffix — B2 before B10, N5 before N5-R.
    function invmapPlotCmp(a, b, plotToNursery) {
        const order = (INVMAP_NURSERY_ORDER || []);
        const nk = n => { const k = String(n || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); const i = order.indexOf(k); return i < 0 ? 99 : i; };
        const d = nk(plotToNursery && plotToNursery[a]) - nk(plotToNursery && plotToNursery[b]);
        if (d) return d;
        const sp = x => { const m = String(x).toUpperCase().match(/^([A-Z]*)\s*0*(\d*)(.*)$/) || []; return [m[1] || '', m[2] ? Number(m[2]) : 0, m[3] || '']; };
        const A = sp(a), B = sp(b);
        if (A[0] !== B[0]) return A[0] < B[0] ? -1 : 1;
        if (A[1] !== B[1]) return A[1] - B[1];
        return A[2] < B[2] ? -1 : (A[2] > B[2] ? 1 : 0);
    }
    function invmapNurseryTabs(list) {
        const nk = v => String(v || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
        return (list || [])
            .filter(n => INVMAP_NURSERY_ORDER.includes(nk(n.name)))
            .sort((x, y) => INVMAP_NURSERY_ORDER.indexOf(nk(x.name)) - INVMAP_NURSERY_ORDER.indexOf(nk(y.name)));
    }
    // A height on the MAP: "<100 cm" under a metre, the figure from there.
    function invmapMapHeight(cm) {
        if (cm == null || !isFinite(cm)) return '';
        return cm < 100 ? '&lt;100 cm' : _hFmt(cm) + ' cm';
    }
    function renderInvmapPlotsForNursery(nurseryName) {
        const slug   = nurseryName.replace(/\s+/g, '-');
        const svg    = document.getElementById('invmap-svg-' + slug);
        const labels = document.getElementById('invmap-labels-' + slug);
        const statEl = document.getElementById('invmap-stat-' + slug);
        if (!svg || !labels) return;
        svg.innerHTML = '';
        labels.innerHTML = '';

        let nurseryFull = 0, nurseryColl = 0;
        const lorries = [];
        const plots = _invmap.plots.filter(p => p.nursery_name === nurseryName);

        plots.forEach(p => {
            if (!p.map_top || !p.map_top.startsWith('[')) return;
            let pts;
            try { pts = JSON.parse(p.map_top); } catch (e) { return; }
            const ptsStr = pts.map(pt => pt.x + ',' + pt.y).join(' ');

            // Restrict to selected breed + batch search if active.
            let batches = _invmap.plotBatches[p.plot_name] || [];
            const matchesBreed  = plotMatchesBreed(p.plot_name);
            const matchesSearch = plotMatchesBatchSearch(p.plot_name);
            const matchesHeight = plotMatchesHeight(p.plot_name);
            const matches = matchesBreed && matchesSearch && matchesHeight;
            if (_invmap.selectedBreed) batches = batches.filter(b => b.breed === _invmap.selectedBreed);
            if (_invmap.batchSearch)   batches = batches.filter(b => batchMatchesSearch(b.batch));
            if (_invmap.minHeight != null) batches = batches.filter(b => batchPassesHeight(p.plot_name, b.batch));

            const totalFull = batches.reduce((s, b) => s + b.full, 0);
            const totalColl = batches.reduce((s, b) => s + b.collected, 0);
            const totalBal  = batches.reduce((s, b) => s + b.balance, 0);
            const pct = totalFull > 0 ? Math.round((totalColl / totalFull) * 100) : 0;
            const remainingPct = 100 - pct;

            nurseryFull += totalFull;
            nurseryColl += totalColl;

            // Color by remaining %. Dim if not matching breed filter.
            let fill = 'rgba(148, 163, 184, .25)', stroke = '#94a3b8';
            if (totalFull > 0) {
                if      (remainingPct >= 80) { fill = 'rgba(74, 222, 128, .40)'; stroke = '#22c55e'; }
                else if (remainingPct >= 20) { fill = 'rgba(251, 191, 36, .40)';  stroke = '#f59e0b'; }
                else                         { fill = 'rgba(244, 114, 128, .40)'; stroke = '#ef4444'; }
            }
            if (!matches) {
                fill   = 'rgba(203, 213, 225, .15)';
                stroke = '#cbd5e1';
            }

            const safePlot = p.plot_name.replace(/'/g, "\\'");
            svg.innerHTML += `<polygon points="${ptsStr}" fill="${fill}" stroke="${stroke}" stroke-width=".4" class="invmap-plot-shape" onclick="openInvmapModal('${safePlot}')"/>`;

            const cx = pts.reduce((s, pt) => s + pt.x, 0) / pts.length;
            const cy = pts.reduce((s, pt) => s + pt.y, 0) / pts.length;

            // Label: the plot name and its height. No collection percentage —
            // the office: "no need to show how many % collected".
            const emptyLabel = totalFull > 0 ? '' : `<div class="invmap-batch-line empty">No batch</div>`;
            const dimStyle = !matches ? 'opacity:.35' : '';
            // The plot's height on the map: the TALLEST batch in scope, by its
            // latest audit. Tallest rather than the mean because the question
            // the office asks of the map is "where is there something this
            // tall", and a plot holding one 150 cm batch beside a 60 cm one
            // has seedlings that tall in it. Under 100 cm it reads "<100 cm"
            // — the office: "if under 100cm, in the map just show <100cm".
            const hs = batches.map(b => invmapBatchHeight(p.plot_name, b.batch)).filter(Boolean);
            const tall = hs.length ? hs.reduce((m, h) => h.avg > m.avg ? h : m) : null;
            const hLabel = tall
                ? `<div class="invmap-batch-line invmap-batch-h" title="Latest height audit ${_invFmtDate(tall.date)} · ${_hFmt(tall.avg)} cm">↕ ${invmapMapHeight(tall.avg)}</div>`
                : '';
            const rLabel = invmapReplantsOf(p.plot_name).map(rp => {
                let rb = _invmap.plotBatches[rp] || [];
                if (_invmap.selectedBreed) rb = rb.filter(b => b.breed === _invmap.selectedBreed);
                if (_invmap.batchSearch)   rb = rb.filter(b => batchMatchesSearch(b.batch));
                if (_invmap.minHeight != null) rb = rb.filter(b => batchPassesHeight(rp, b.batch));
                const bal = rb.reduce((t, b) => t + b.balance, 0);
                return rb.length ? `<div class="invmap-batch-line" title="${escapeHtml(rp)} has no boundary of its own, so it is shown on ${escapeHtml(p.plot_name)}">+ ${escapeHtml(rp)} · ${bal.toLocaleString('en-MY')}</div>` : '';
            }).join('');
            labels.innerHTML += `
                <div class="invmap-label" style="left:${cx}%; top:${cy}%; ${dimStyle}">
                    <div class="invmap-plot-tag">${p.plot_name}</div>
                    ${emptyLabel}
                    ${hLabel}
                    ${rLabel}
                </div>`;
            // A COLLECTION PLOT gets a lorry driving in to it and back out,
            // over and over — the office: "for collection plot, create a
            // moving lorry to go to that plot to do the collection repeatly".
            // A collection plot is one being collected from: something has
            // already gone out on a DO and there is still balance to take.
            if (matches && totalColl > 0 && totalBal > 0) lorries.push({ cx, cy, plot: p.plot_name, bal: totalBal });
        });
        // The lorries enter from the foot of the map and stagger their start
        // so a nursery with several collection plots is not one lock-step.
        lorries.forEach((l, i) => {
            const sx = l.cx < 50 ? -4 : 104, sy = 104;
            labels.innerHTML += `
                <div class="invmap-lorry${l.cx < 50 ? ' from-left' : ' from-right'}" title="Collecting at ${escapeHtml(l.plot)} · ${l.bal.toLocaleString('en-MY')} left"
                     style="--sx:${sx}%;--sy:${sy}%;--ex:${l.cx}%;--ey:${l.cy}%;left:${l.cx}%;top:${l.cy}%;animation-delay:${-(i * 1.7) % 8}s">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg>
                </div>`;
        });
        if (statEl) {
            statEl.innerText = nurseryFull > 0 ? ('Balance ' + Math.max(0, nurseryFull - nurseryColl).toLocaleString('en-MY') + ' of ' + nurseryFull.toLocaleString('en-MY')) : 'No batch data';
        }
    }

    function visiblePlotBatchPairs() {
        // Return [{plot, batch, breed, full, collected, balance}] for the active
        // nursery scope, optionally filtered by selected breed.
        const nurseryNames = _invmap.active === 'all'
            ? new Set(_invmap.plots.map(p => p.nursery_name))
            : new Set([_invmap.active]);
        const plotToNursery = {};
        _invmap.plots.forEach(p => { plotToNursery[p.plot_name] = p.nursery_name; });

        const out = [];
        Object.entries(_invmap.plotBatches).forEach(([plot, list]) => {
            const nursery = plotToNursery[plot];
            if (nursery && !nurseryNames.has(nursery)) return;
            list.forEach(b => {
                if (_invmap.selectedBreed && b.breed !== _invmap.selectedBreed) return;
                if (!batchMatchesSearch(b.batch)) return;
                if (!batchPassesHeight(plot, b.batch)) return;
                out.push({ plot, nursery, ...b });
            });
        });
        return out;
    }

    function updateInvmapTotals() {
        const pairs = visiblePlotBatchPairs();
        const tot = pairs.reduce((s, p) => ({ full:s.full+p.full, collected:s.collected+p.collected, balance:s.balance+p.balance }), { full:0, collected:0, balance:0 });
        const fmt = n => Number(n||0).toLocaleString();
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
        set('invmap-tot-full', fmt(tot.full));
        set('invmap-tot-coll', fmt(tot.collected));
        set('invmap-tot-bal',  fmt(tot.balance));
    }

    function renderInvmapSidebar() {
        const body       = document.getElementById('invmap-side-body');
        const chipsEl    = document.getElementById('invmap-breed-chips');
        const clearBtn   = document.getElementById('invmap-breed-clear');
        if (!body || !chipsEl) return;

        // Toggle "clear" link visibility based on whether a breed is selected.
        if (clearBtn) clearBtn.classList.toggle('hidden', !_invmap.selectedBreed);

        updateInvmapTotals();
        const fmt = n => Number(n||0).toLocaleString();

        // Render breed chips (sorted by balance desc).
        const breeds = Object.entries(_invmap.breedTotals)
            .map(([breed, t]) => ({ breed, ...t }))
            .sort((a, b) => b.balance - a.balance);
        if (!breeds.length) {
            chipsEl.innerHTML = '<span class="text-[10px] text-slate-400">No breed data yet</span>';
        } else {
            chipsEl.innerHTML = breeds.map(b => {
                const active = _invmap.selectedBreed === b.breed;
                const safe   = b.breed.replace(/'/g, "\\'");
                return `<button class="invmap-breed-chip ${active ? 'active' : ''}" onclick="selectInvmapBreed('${safe}')" title="Bal ${fmt(b.balance)} · Coll ${fmt(b.collected)} · Full ${fmt(b.full)} · ${b.plots.size} plot${b.plots.size===1?'':'s'}">${b.breed}<span class="invmap-breed-chip-count">${fmt(b.balance)}</span></button>`;
            }).join('');
        }

        // Render the by-plot batch breakdown (filtered when a breed is active).
        const pairs = visiblePlotBatchPairs();
        const hNote = document.getElementById('invmap-height-note');
        if (hNote) {
            const on = _invmap.minHeight != null;
            hNote.classList.toggle('hidden', !on);
            if (on) {
                const plots = new Set(pairs.map(p => p.plot));
                hNote.textContent = pairs.length
                    ? `${pairs.length} batch${pairs.length === 1 ? '' : 'es'} in ${plots.size} plot${plots.size === 1 ? '' : 's'} at ${_hFmt(_invmap.minHeight)} cm or taller, by the latest height audit. Batches never measured are left out.`
                    : `No batch is ${_hFmt(_invmap.minHeight)} cm or taller by its latest height audit.`;
            }
        }
        if (!pairs.length) {
            body.innerHTML = '<div class="text-center py-8 text-slate-400 text-[10px] font-bold uppercase tracking-widest">No batch data for this scope.</div>';
            return;
        }
        const byPlot = {};
        pairs.forEach(r => { (byPlot[r.plot] = byPlot[r.plot] || []).push(r); });
        const p2n = {};
        _invmap.plots.forEach(p => { p2n[p.plot_name] = p.nursery_name; });
        body.innerHTML = Object.entries(byPlot).sort((x, y) => invmapPlotCmp(x[0], y[0], p2n)).map(([plot, list]) => {
            const totFull = list.reduce((s,b)=>s+b.full,0);
            const totColl = list.reduce((s,b)=>s+b.collected,0);
            const totBal  = list.reduce((s,b)=>s+b.balance,0);
            const pct = totFull > 0 ? Math.round((totColl/totFull)*100) : 0;
            const rowsHtml = list.map(b => {
                const h = invmapBatchHeight(plot, b.batch);
                const hCell = h
                    ? `<td class="py-1.5 invmap-h-cell" title="Latest height audit">${_hFmt(h.avg)} cm<span class="invmap-h-date">${_invFmtDate(h.date)}</span></td>`
                    : `<td class="py-1.5 invmap-h-cell" style="color:#cbd5e1" title="Not measured">—</td>`;
                return `
                <tr class="border-t border-slate-100">
                    <td class="py-1.5 text-[11px] font-black text-slate-800">#${b.batch}</td>
                    <td class="py-1.5 text-[10px] text-slate-500">${b.breed}</td>
                    ${hCell}
                    <td class="py-1.5 text-[11px] text-right tabular-nums text-slate-700">${fmt(b.full)}</td>
                    <td class="py-1.5 text-[11px] text-right tabular-nums text-blue-700">${fmt(b.collected)}</td>
                    <td class="py-1.5 text-[11px] text-right tabular-nums font-black ${b.balance>0?'text-emerald-700':'text-slate-400'}">${fmt(b.balance)}</td>
                </tr>`;
            }).join('');
            return `
            <div class="bg-white border border-slate-200 rounded-xl p-3 mb-3">
                <div class="flex items-center justify-between gap-2 mb-2">
                    <div class="font-black text-slate-800 text-[12px] uppercase tracking-wider">${plot}</div>
                    <div class="text-[9px] font-black text-slate-500"><span class="text-blue-700">${pct}%</span> collected · bal ${fmt(totBal)}/${fmt(totFull)}</div>
                </div>
                <table class="w-full">
                    <thead><tr>
                        <th class="text-left text-[8px] font-black text-slate-400 uppercase tracking-widest">Batch</th>
                        <th class="text-left text-[8px] font-black text-slate-400 uppercase tracking-widest">Breed</th>
                        <th class="text-right text-[8px] font-black text-amber-500 uppercase tracking-widest">Height</th>
                        <th class="text-right text-[8px] font-black text-slate-400 uppercase tracking-widest">Full</th>
                        <th class="text-right text-[8px] font-black text-blue-400 uppercase tracking-widest">Coll</th>
                        <th class="text-right text-[8px] font-black text-emerald-500 uppercase tracking-widest">Bal</th>
                    </tr></thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>`;
        }).join('');
    }

    function selectInvmapBreed(breed) {
        // Toggle off if clicking the same breed.
        _invmap.selectedBreed = (_invmap.selectedBreed === breed) ? null : breed;
        renderInvmapStack();
        renderInvmapSidebar();
    }

    function clearInvmapBreed() {
        _invmap.selectedBreed = null;
        renderInvmapStack();
        renderInvmapSidebar();
    }

    // Debounced batch search — keeps typing responsive.
    let _invmapSearchTimer = null;
    function onInvmapBatchSearch(v) {
        _invmap.batchSearch = (v || '').trim();
        const clr = document.getElementById('invmap-batch-search-clear');
        if (clr) clr.classList.toggle('hidden', !_invmap.batchSearch);
        if (_invmapSearchTimer) clearTimeout(_invmapSearchTimer);
        _invmapSearchTimer = setTimeout(() => {
            renderInvmapStack();
            renderInvmapSidebar();
        }, 120);
    }
    function clearInvmapBatchSearch() {
        const input = document.getElementById('invmap-batch-search');
        if (input) input.value = '';
        _invmap.batchSearch = '';
        const clr = document.getElementById('invmap-batch-search-clear');
        if (clr) clr.classList.add('hidden');
        renderInvmapStack();
        renderInvmapSidebar();
    }

    function openInvmapModal(plotName) {
        const modal = document.getElementById('invmap-modal');
        const titleEl = document.getElementById('invmap-modal-plot');
        const body = document.getElementById('invmap-modal-body');
        const fmt = n => Number(n||0).toLocaleString();
        titleEl.innerText = plotName;
        let batches = _invmap.plotBatches[plotName] || [];
        if (_invmap.selectedBreed) batches = batches.filter(b => b.breed === _invmap.selectedBreed);
        if (_invmap.minHeight != null) batches = batches.filter(b => batchPassesHeight(plotName, b.batch));
        /* Batches this plot is finished with are off the list — see
           _buildInvmapCompleted. Nothing is said about them: the modal is a
           list of what is still standing, and a line about what is not is
           noise on a screen read all day. _invmap.hiddenComplete still holds
           the count if anything ever wants it. */
        const fmtR = n => Number(n||0).toLocaleString('en-MY');
        const rSection = invmapReplantsOf(plotName).map(rp => {
            let rb = _invmap.plotBatches[rp] || [];
            if (_invmap.selectedBreed) rb = rb.filter(b => b.breed === _invmap.selectedBreed);
            if (_invmap.minHeight != null) rb = rb.filter(b => batchPassesHeight(rp, b.batch));
            if (!rb.length) return '';
            const tb = rb.reduce((t, b) => t + b.balance, 0);
            return `<div class="invmap-r-section mt-4">
                <div class="flex items-baseline justify-between mb-1">
                    <div class="text-[10px] font-black text-violet-600 uppercase tracking-widest">${escapeHtml(rp)}</div>
                    <div class="text-[10px] font-black text-slate-500">Balance ${fmtR(tb)}</div>
                </div>
                <table class="w-full text-left"><thead><tr class="border-b border-slate-200">
                    <th class="py-1.5 text-[9px] font-bold text-slate-400 uppercase tracking-widest">Batch</th>
                    <th class="py-1.5 text-[9px] font-bold text-slate-400 uppercase tracking-widest">Breed</th>
                    <th class="py-1.5 text-[9px] font-bold text-slate-400 uppercase tracking-widest text-right">Full</th>
                    <th class="py-1.5 text-[9px] font-bold text-slate-400 uppercase tracking-widest text-right">Collected</th>
                    <th class="py-1.5 text-[9px] font-bold text-slate-400 uppercase tracking-widest text-right">Balance</th>
                </tr></thead><tbody>${rb.map(b => `<tr class="border-b border-slate-50">
                    <td class="py-1.5 text-sm font-black text-slate-800">#${b.batch}</td>
                    <td class="py-1.5 text-[11px] text-slate-500">${b.breed}</td>
                    <td class="py-1.5 text-sm text-right tabular-nums">${fmtR(b.full)}</td>
                    <td class="py-1.5 text-sm text-right tabular-nums text-blue-700">${fmtR(b.collected)}</td>
                    <td class="py-1.5 text-sm text-right tabular-nums font-black ${b.balance > 0 ? 'text-emerald-700' : 'text-slate-400'}">${fmtR(b.balance)}</td>
                </tr>`).join('')}</tbody></table></div>`;
        }).join('');
        if (!batches.length) {
            body.innerHTML = '<div class="text-center py-8 text-slate-400 text-xs font-bold uppercase tracking-widest">No batches in scope for this plot.</div>' + rSection;
        } else {
            const totFull = batches.reduce((s,b)=>s+b.full,0);
            const totColl = batches.reduce((s,b)=>s+b.collected,0);
            const totBal  = batches.reduce((s,b)=>s+b.balance,0);

            /* HOW TALL IS WHAT IS STANDING HERE.

               One reading per batch — its own seedlings averaged over its own
               count — and the tile is the mean of those, so a batch of 1,365
               does not drown out the one of 67 beside it. The question the
               tile answers is "how tall is this plot", and every batch in it
               is one answer.

               Counted over the batches that HAVE a reading; the ones that do
               not are listed underneath saying so, which is the only honest
               way to show a plot that is half measured. */
            const withH = batches.map(b => ({ b, h: _invmap.heights[_invHeightKey(plotName, b.batch)] || null }));
            const measured = withH.filter(x => x.h && x.h.avg != null);
            const plotAvg = measured.length
                ? measured.reduce((s, x) => s + x.h.avg, 0) / measured.length : null;
            const hFmt = v => (Math.round(v * 10) / 10).toFixed(1);

            body.innerHTML = `
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
                    <div class="bg-slate-50 rounded-lg p-3 text-center"><div class="text-[9px] font-bold text-slate-400 uppercase">Full</div><div class="text-xl font-black text-slate-800">${fmt(totFull)}</div></div>
                    <div class="bg-blue-50 rounded-lg p-3 text-center"><div class="text-[9px] font-bold text-blue-400 uppercase">Collected</div><div class="text-xl font-black text-blue-700">${fmt(totColl)}</div></div>
                    <div class="bg-emerald-50 rounded-lg p-3 text-center"><div class="text-[9px] font-bold text-emerald-500 uppercase">Balance</div><div class="text-xl font-black text-emerald-700">${fmt(totBal)}</div></div>
                    <button type="button" id="invmap-height-tile" onclick="toggleInvmapHeight()"
                        title="Press for every batch's latest height and the day it was measured"
                        class="bg-amber-50 rounded-lg p-3 text-center border border-amber-200 hover:bg-amber-100 hover:border-amber-400 transition-colors cursor-pointer">
                        <div class="text-[9px] font-bold text-amber-500 uppercase">Height</div>
                        <div class="text-xl font-black text-amber-700 leading-tight">${plotAvg == null ? '—' : hFmt(plotAvg) + '<span class="text-xs"> cm</span>'}</div>
                        <div class="text-[8px] font-bold text-amber-500 uppercase tracking-widest leading-none mt-0.5">${measured.length} / ${batches.length} measured</div>
                    </button>
                </div>
                <div id="invmap-modal-stock">
                    <table class="w-full text-left">
                        <thead><tr class="border-b border-slate-200">
                            <th class="py-2 text-[9px] font-bold text-slate-400 uppercase tracking-widest">Batch</th>
                            <th class="py-2 text-[9px] font-bold text-slate-400 uppercase tracking-widest">Breed</th>
                            <th class="py-2 text-[9px] font-bold text-slate-400 uppercase tracking-widest text-right">Full</th>
                            <th class="py-2 text-[9px] font-bold text-slate-400 uppercase tracking-widest text-right">Collected</th>
                            <th class="py-2 text-[9px] font-bold text-slate-400 uppercase tracking-widest text-right">Balance</th>
                        </tr></thead>
                        <tbody>${batches.map(b => `
                            <tr class="border-b border-slate-50">
                                <td class="py-2 text-sm font-black text-slate-800">#${b.batch}</td>
                                <td class="py-2 text-[11px] text-slate-500">${b.breed}</td>
                                <td class="py-2 text-sm text-right tabular-nums">${fmt(b.full)}</td>
                                <td class="py-2 text-sm text-right tabular-nums text-blue-700">${fmt(b.collected)}</td>
                                <td class="py-2 text-sm text-right tabular-nums font-black ${b.balance > 0 ? 'text-emerald-700' : 'text-slate-400'}">${fmt(b.balance)}</td>
                            </tr>`).join('')}
                        </tbody>
                    </table>
                    ${rSection}
                </div>
                <div id="invmap-modal-height" class="hidden">
                    <div class="flex items-baseline justify-between mb-2">
                        <div class="text-[9px] font-bold text-amber-500 uppercase tracking-widest">Seedling Height — latest audit per batch</div>
                        <button type="button" onclick="toggleInvmapHeight()"
                            class="text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-slate-700 bg-transparent border-0 p-0 cursor-pointer">← Stock</button>
                    </div>
                    <table class="w-full text-left">
                        <thead><tr class="border-b border-slate-200">
                            <th class="py-2 text-[9px] font-bold text-slate-400 uppercase tracking-widest">Batch</th>
                            <th class="py-2 text-[9px] font-bold text-slate-400 uppercase tracking-widest">Breed</th>
                            <th class="py-2 text-[9px] font-bold text-slate-400 uppercase tracking-widest text-right">Measured</th>
                            <th class="py-2 text-[9px] font-bold text-slate-400 uppercase tracking-widest text-right">Seedlings</th>
                            <th class="py-2 text-[9px] font-bold text-slate-400 uppercase tracking-widest text-right">Avg height</th>
                        </tr></thead>
                        <tbody>${withH.map(({ b, h }, i) => (h && h.avg != null) ? `
                            <tr class="border-b border-slate-50 invmap-h-row">
                                <td class="py-2 text-sm font-black text-slate-800">#${b.batch}</td>
                                <td class="py-2 text-[11px] text-slate-500">${b.breed}</td>
                                <td class="py-2 text-[11px] text-right tabular-nums text-slate-500">${_invFmtDate(h.date)}</td>
                                <td class="py-2 text-[11px] text-right tabular-nums text-slate-500">${h.n}</td>
                                <td class="py-2 text-right">
                                    <button type="button" onclick="toggleInvmapSamples(${i})"
                                        title="Press to see each seedling"
                                        class="text-sm font-black text-amber-700 tabular-nums bg-transparent border-0 p-0 cursor-pointer hover:underline">${hFmt(h.avg)} cm</button>
                                </td>
                            </tr>
                            <tr id="invmap-h-samples-${i}" class="hidden"><td colspan="5" class="pb-2">
                                <div class="bg-amber-50 rounded-lg px-3 py-2 flex flex-wrap gap-x-4 gap-y-1">
                                    ${h.samples.map((v, n) => `<span class="text-[11px] font-bold text-amber-700 tabular-nums">Seedling ${n + 1} · ${hFmt(v)} cm</span>`).join('')}
                                </div>
                            </td></tr>` : `
                            <tr class="border-b border-slate-50 invmap-h-row">
                                <td class="py-2 text-sm font-black text-slate-400">#${b.batch}</td>
                                <td class="py-2 text-[11px] text-slate-400">${b.breed}</td>
                                <td class="py-2 text-[11px] text-right text-slate-300">—</td>
                                <td class="py-2 text-[11px] text-right text-slate-300">—</td>
                                <td class="py-2 text-[10px] text-right font-bold text-slate-400 uppercase tracking-widest">Not measured</td>
                            </tr>`).join('')}
                        </tbody>
                    </table>
                </div>`;
        }
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    /* 19 Sep 2026 — the same shape of date the rest of the office reads. */
    function _invFmtDate(v) {
        if (!v) return '—';
        const d = new Date(v);
        if (isNaN(d.getTime())) return String(v);
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    /* The tile swaps the list underneath it between stock and height. Two
       lists rather than one wide table: the modal is read on a phone, and
       eight columns across 500px is a table nobody can read either half of. */
    function toggleInvmapHeight() {
        const stock  = document.getElementById('invmap-modal-stock');
        const height = document.getElementById('invmap-modal-height');
        const tile   = document.getElementById('invmap-height-tile');
        if (!stock || !height) return;
        const showHeight = height.classList.contains('hidden');
        height.classList.toggle('hidden', !showHeight);
        stock.classList.toggle('hidden', showHeight);
        if (tile) {
            tile.classList.toggle('bg-amber-100', showHeight);
            tile.classList.toggle('bg-amber-50', !showHeight);
            tile.classList.toggle('border-amber-400', showHeight);
            tile.classList.toggle('border-amber-200', !showHeight);
        }
    }

    /* Pressing an average opens the seedlings it was worked out from — the
       same answer a Sales figure gives for its delivery notes. */
    function toggleInvmapSamples(i) {
        const row = document.getElementById(`invmap-h-samples-${i}`);
        if (row) row.classList.toggle('hidden');
    }

    function closeInvmapModal() {
        const modal = document.getElementById('invmap-modal');
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }

    window.switchInvmapNursery = switchInvmapNursery;
    window.selectInvmapBreed   = selectInvmapBreed;
    window.clearInvmapBreed    = clearInvmapBreed;
    // ══════════════════════════════════════════════════════════════════
    // ── Stock Analysis Dashboard (Inventory Map pane, section 1) ──────
    // ══════════════════════════════════════════════════════════════════
    //
    // Three questions, every figure READ off what this page already loads
    // rather than worked out a second way:
    //
    //   1. ACTUAL ORDER — what is still owed to customers. The Pending
    //      Collection card's own rule (AL qty − DO qty, cash-unpaid and
    //      cancelled left out), so the two figures cannot disagree.
    //   2. AVAILABLE STOCK — the Plot Balance of every Monthly Maturity
    //      row (matRowFigures, the table's own arithmetic) that is
    //      matured by the end of this month, OR whose latest height audit
    //      averages 1.5 m or more. A row is counted once: matured wins.
    //      Culled, Sold Out and Closed rows hold nothing to sell.
    //   3. FORECAST — how much will actually go out this month and next.
    //      An order with a balance does not all come at once, so each
    //      order is projected on its OWN customer's pace: the bookings
    //      collected through collect.mjmnursery.com over the last 90 days,
    //      per month. Bookings already made for a month count as a floor.
    //      An order is never projected past its balance.
    const SA_PACE_DAYS   = 90;    // how far back a customer's pace is read
    // Settled when the page's own two loads finish, however early the map
    // tab is opened — a tab opened before the session answers waits rather
    // than drawing an analysis of nothing.
    let _saMatDone, _saCustDone;
    const _saMatReady  = new Promise(r => { _saMatDone  = r; });
    const _saCustReady = new Promise(r => { _saCustDone = r; });
    let _saData = null;           // the last figures drawn — the windows read it
    let _saPaceRows = null;       // bookings over the pace window, read once

    const _saFmt = n => (Number(n) || 0).toLocaleString('en-MY');
    const _saMonthLbl = d => d.toLocaleString('en-MY', { month: 'long', year: 'numeric' });
    const _saDayKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

    async function _saLoadPace() {
        if (_saPaceRows) return _saPaceRows;
        const since = new Date(); since.setDate(since.getDate() - SA_PACE_DAYS);
        const res = await fetchAllRows(() => _supabase.from('shared_collection_bookings')
            .select('id,order_number,customer_name,booking_date,collection_qty,status')
            .gte('booking_date', _saDayKey(since))
            .neq('status', 'cancelled')
            .order('id', { ascending: true }))
            .then(r => r, e => ({ data: null, error: e }));
        if (res && res.error) console.warn('[StockAnalysis] bookings for pace not loaded:', res.error);
        _saPaceRows = (res && res.data) || [];
        return _saPaceRows;
    }

    // The orders still owed, by the Pending Collection card's own rule.
    function _saOpenOrders() {
        return (allCustomerOrders || []).filter(o => {
            const paysFirst   = (o.paymentMethod || 'cash') !== 'credit';
            const isUnpaid = o.rawStatus === 'Pending Payment' || o.derivedStatus === 'Pending Payment';
            if (paysFirst && isUnpaid) return false;
            if (o.rawStatus === 'Cancelled') return false;
            return (Number(o.balance) || 0) > 0;
        });
    }

    // ── Orders the office has taken out of the analysis ──────────────
    // An order still owed is not always coming — an overdue customer the
    // office has stopped expecting. Unticking it on the Actual Order window
    // takes it out of Actual Order, the gap and the forecast, for everybody:
    // it is stored in operation_stock_analysis_excluded, keyed on the
    // normalised order number (the key Customer Order Management matches
    // on), so a "#" keyed on one side cannot split one order in two.
    // Ticking it again deletes the row. Nothing about the order itself is
    // touched. A table that cannot be read leaves every order counted and
    // says so — an analysis must not quietly drop orders over a failed read.
    let _saExcl = null;            // Map key -> row, once read
    let _saExclErr = null;         // why it could not be read or written
    async function _saLoadExcluded() {
        if (_saExcl) return _saExcl;
        _saExcl = new Map();
        try {
            const { data, error } = await _supabase.from('operation_stock_analysis_excluded')
                .select('order_key,order_number,customer_name,excluded_by,excluded_at');
            if (error) throw error;
            (data || []).forEach(r => { if (r.order_key) _saExcl.set(r.order_key, r); });
            _saExclErr = null;
        } catch (e) {
            console.warn('[StockAnalysis] excluded orders not read:', e);
            _saExclErr = 'The list of unticked orders could not be read, so every order is counted. Run shared/RUN_ME_stock_analysis_excluded.sql.';
        }
        return _saExcl;
    }
    const _saOrderKey = o => _normOrderKey(o.orderNumber) || ('id:' + o.id);
    const _saIsCounted = o => !(_saExcl && _saExcl.has(_saOrderKey(o)));

    // The classification is shared/shared_stock_analysis.js, the rule the
    // boss's AI agent reads too (supabase/functions/mjm-mcp). This page
    // hands it the rows it has already built.
    function _saStockRows(now) {
        const rows = (allMatGroups || []).map(r => Object.assign({}, r, {
            figures: matRowFigures(r),
            status: (plotAllocations[r.key] || {}).plot_status || 'no_status'
        }));
        const c = MJMStockAnalysis.classify(rows, { now, heights: (_invmap && _invmap.heights) || {} });
        return { avail: c.avail, nextMature: c.nextMature, upcoming: c.upcoming };
    }

    // THREE MONTHS — the office: "Collection forecast show 3 months time.
    // Example if now nov 2026, must show nov 2026, dec 2026 & jan 2027".
    // Month 0 is the rest of this month; months 1 and 2 are whole months.
    function _saForecast(now, orders, paceRows) {
        const todayKey  = _saDayKey(now);
        const N = (MJMStockAnalysis.FORECAST_MONTHS || 3);
        const keys = Array.from({ length: N }, (_, i) => monthKey(new Date(now.getFullYear(), now.getMonth() + i, 1)));
        const thisMonth = keys[0];
        const dim  = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const left = (dim - now.getDate() + 1) / dim;   // share of this month still to come

        // Pace: what each order actually collected (bookings dated before
        // today) over the window, per 30 days. Keyed on the normalised
        // order number, the same key Customer Order Management matches on.
        const done = {};
        (paceRows || []).forEach(b => {
            const d = String(b.booking_date || '').slice(0, 10);
            if (!d || d >= todayKey) return;
            const k = _normOrderKey(b.order_number);
            if (!k) return;
            done[k] = (done[k] || 0) + (Number(b.collection_qty) || 0);
        });

        const est = keys.map(() => 0);
        let noPace = 0;
        const rows = orders.map(o => {
            const bal = Number(o.balance) || 0;
            const pace = Math.round((done[_normOrderKey(o.orderNumber)] || 0) * 30 / SA_PACE_DAYS);
            const booked = keys.map(() => 0);
            Object.entries(o.bookingsByDay || {}).forEach(([d, q]) => {
                const k = keys.indexOf(d.slice(0, 7));
                if (k < 0 || (k === 0 && d < todayKey)) return;
                booked[k] += Number(q) || 0;
            });
            let owed = bal;
            const months = keys.map((k, i) => {
                const want = Math.max(booked[i], i === 0 ? Math.round(pace * left) : pace);
                const m = Math.max(0, Math.min(owed, want));
                owed -= m;
                est[i] += m;
                return m;
            });
            if (!pace && !booked.some(Boolean)) noPace++;
            return { customer: o.customer, orderNumber: o.orderNumber, alNumber: o.alNumber,
                     balance: bal, pace, booked, months,
                     bookedRest: booked[0], bookedNext: booked[1] || 0, rest: months[0], next: months[1] || 0 };
        }).sort((a, b) => b.months.reduce((s, v) => s + v, 0) - a.months.reduce((s, v) => s + v, 0) || b.balance - a.balance);
        const estRest = est[0], estNext = est[1] || 0;

        // Already out this month — the month Collection card's own figure:
        // non-cancelled DOs delivered this month, calibration DOs and DOs on
        // a cancelled AL left out.
        const cancelled = _cancelledAlSet();
        const outSoFar = (allDoRecords || []).reduce((s, d) => {
            if (!d.delivery_date || _isCalibrationDo(d) || cancelled.has(d.al_number)) return s;
            return String(d.delivery_date).slice(0, 7) === thisMonth ? s + (Number(d.total_qty) || 0) : s;
        }, 0);

        return { rows, keys, est, estRest, estNext, outSoFar, noPace };
    }

    async function renderStockAnalysis() {
        const body = document.getElementById('invmap-analysis-body');
        if (!body) return;
        try {
            const [paceRows] = await Promise.all([_saLoadPace(), _saLoadExcluded()]);
            const now = new Date();
            const nextD = new Date(now.getFullYear(), now.getMonth() + 1, 1);
            const openOrders = _saOpenOrders();
            const orders = openOrders.filter(_saIsCounted);
            const nExcl = openOrders.length - orders.length;
            const actual = orders.reduce((s, o) => s + (Number(o.balance) || 0), 0);
            const { avail, nextMature, upcoming } = _saStockRows(now);
            const matured = avail.filter(r => r.why === 'matured').reduce((s, r) => s + r.balance, 0);
            const tall    = avail.filter(r => r.why === 'tall').reduce((s, r) => s + r.balance, 0);
            const available = matured + tall;
            const gap = available - actual;
            const fc = _saForecast(now, orders, paceRows);
            // Month by month: what is on hand, plus what turns 10 months in
            // that month, less what is expected to go out.
            const ups = upcoming || [];
            const fcMonths = [];
            let carry = available;
            fc.keys.forEach((k, i) => {
                const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
                const newQty = (ups[i] && ups[i].qty) || 0;
                const stock = (i === 0 ? available : Math.max(0, carry)) + newQty;
                const after = stock - fc.est[i];
                fcMonths.push({ d, key: k, carried: i === 0 ? available : Math.max(0, carry), newQty, stock, est: fc.est[i], after });
                carry = after;
            });
            _saData = { now, nextD, avail, nextMature, upcoming: ups, matured, tall, available, fc, fcMonths, openOrders };

            const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + _saFmt(Math.abs(n));
            const verdict = n => n >= 0
                ? '<span class="sa-ok">Enough</span>'
                : '<span class="sa-short">Short</span>';
            const card = (cls, label, value, sub, attrs) => `
                <${attrs ? 'button type="button"' : 'div'} class="sa-card ${cls}" ${attrs || ''}>
                    <div class="sa-label">${label}</div>
                    <div class="sa-value">${value}</div>
                    <div class="sa-sub">${sub}</div>
                </${attrs ? 'button' : 'div'}>`;
            const fRow = (label, value, cls) => `<div class="sa-frow ${cls || ''}"><span>${label}</span><span>${value}</span></div>`;
            const fcCol = (title, est, estSub, stock, stockSub, after) => `
                <div class="sa-fcol">
                    <div class="sa-ftitle">${title}</div>
                    ${fRow('Estimated collection', _saFmt(est))}
                    <div class="sa-fnote">${estSub}</div>
                    ${fRow('Stock available', _saFmt(stock))}
                    <div class="sa-fnote">${stockSub}</div>
                    ${fRow('Balance after', signed(after) + ' ' + verdict(after), after < 0 ? 'neg' : 'pos')}
                </div>`;

            body.innerHTML = `
                <div class="sa-cards">
                    ${card('sa-order', 'Actual Order', _saFmt(actual), `Balance to deliver · ${orders.length} order${orders.length === 1 ? '' : 's'}${nExcl ? ` · ${nExcl} unticked` : ''} · tap for details`, 'onclick="openStockAnalysisWindow(\'orders\')" title="Show the orders behind this figure"')}
                    ${card('sa-stock', 'Available Stock', _saFmt(available), `10 months & above ${_saFmt(matured)} + 1.5 m & above ${_saFmt(tall)} · tap for details`, 'onclick="openStockAnalysisWindow(\'stock\')" title="Show the plots behind this figure"')}
                    ${card(gap < 0 ? 'sa-gap-neg' : 'sa-gap-pos', 'Available − Actual Order', signed(gap), gap < 0 ? 'Not enough stock for every order' : 'Enough stock for every order')}
                </div>
                <div class="sa-forecast">
                    <div class="sa-fhead">
                        <span>Collection forecast</span>
                        <button type="button" class="sa-link" onclick="openStockAnalysisWindow('forecast')">By customer ›</button>
                    </div>
                    <div class="sa-fcols sa-fcols-3">
                        ${fcMonths.map((m, i) => {
                            const mon = m.d.toLocaleString('en-MY', { month: 'short' });
                            return fcCol(_saMonthLbl(m.d),
                                i === 0 ? fc.outSoFar + m.est : m.est,
                                i === 0 ? `${_saFmt(fc.outSoFar)} already collected + ${_saFmt(m.est)} expected for the rest of the month`
                                        : 'From each customer’s collection pace and bookings',
                                m.stock,
                                i === 0 ? `Available now ${_saFmt(available)} + turning 10 months later in ${mon} ${_saFmt(m.newQty)}`
                                        : `Left from ${new Date(m.d.getFullYear(), m.d.getMonth() - 1, 1).toLocaleString('en-MY', { month: 'short' })} ${_saFmt(m.carried)} + turning 10 months in ${mon} ${_saFmt(m.newQty)}`,
                                m.after);
                        }).join('')}
                    </div>
                    ${fc.noPace ? `<div class="sa-fnote sa-foot">${fc.noPace} order${fc.noPace === 1 ? ' has' : 's have'} no collection in the last ${SA_PACE_DAYS} days and no booking, so ${fc.noPace === 1 ? 'it is' : 'they are'} not in the estimate.</div>` : ''}
                </div>`;
        } catch (e) {
            console.error('[StockAnalysis] failed:', e);
            body.innerHTML = `<div class="text-center py-6 text-[11px] font-bold text-rose-500">Could not build the analysis: ${escapeHtml(e.message || String(e))}</div>`;
        }
    }

    function renderStockAnalysisOrders() {
        const d = _saData;
        const tbody = document.getElementById('sa-order-rows');
        if (!d || !tbody) return;
        const q = String((document.getElementById('sa-order-search') || {}).value || '').trim().toLowerCase();
        const all = (d.openOrders || []).slice().sort((a, b) =>
            String(a.customer || '').localeCompare(String(b.customer || '')) ||
            String(a.orderNumber || '').localeCompare(String(b.orderNumber || '')));
        const shown = q ? all.filter(o => String(o.customer || '').toLowerCase().includes(q)) : all;
        tbody.innerHTML = shown.length ? shown.map(o => {
            const k = _saOrderKey(o);
            const on = _saIsCounted(o);
            return `<tr class="${on ? '' : 'sa-off'}">
                <td class="c"><input type="checkbox" class="sa-tick" ${on ? 'checked' : ''} data-key="${escapeHtml(k)}"
                    onchange="toggleStockAnalysisOrder(this.dataset.key, this.checked)" aria-label="Count ${escapeHtml(o.customer || '')} ${escapeHtml(o.orderNumber || '')}"></td>
                <td class="b">${escapeHtml(o.customer || '—')}</td>
                <td>${escapeHtml(o.orderNumber || '—')}</td>
                <td class="r b">${_saFmt(o.balance)}</td></tr>`;
        }).join('') : `<tr><td colspan="4" class="sa-empty">${q ? 'No customer matching “' + escapeHtml(q) + '”' : 'No open orders'}</td></tr>`;
        const counted = all.filter(_saIsCounted);
        const foot = document.getElementById('sa-order-foot');
        if (foot) foot.innerHTML = `<tr><td colspan="3">Counted · ${counted.length} of ${all.length} orders</td>
            <td class="r">${_saFmt(counted.reduce((s, o) => s + (Number(o.balance) || 0), 0))}</td></tr>`;
        const note = document.getElementById('sa-order-note');
        if (note) {
            note.textContent = _saExclErr || '';
            note.style.display = _saExclErr ? '' : 'none';
        }
    }

    async function toggleStockAnalysisOrder(key, counted) {
        const d = _saData;
        if (!d || !_saExcl || !key) return;
        const o = (d.openOrders || []).find(x => _saOrderKey(x) === key);
        try {
            if (counted) {
                const { error } = await _supabase.from('operation_stock_analysis_excluded').delete().eq('order_key', key);
                if (error) throw error;
                _saExcl.delete(key);
            } else {
                let who = null;
                try { const { data } = await _supabase.auth.getSession(); who = data?.session?.user?.email || null; } catch (e) {}
                const row = { order_key: key, order_number: o ? o.orderNumber : null,
                              customer_name: o ? o.customer : null, excluded_by: who, excluded_at: new Date().toISOString() };
                const { error } = await _supabase.from('operation_stock_analysis_excluded').upsert(row, { onConflict: 'order_key' });
                if (error) throw error;
                _saExcl.set(key, row);
            }
            _saExclErr = null;
        } catch (e) {
            console.error('[StockAnalysis] could not save the tick:', e);
            _saExclErr = 'Not saved — ' + (e.message || e) + '. Run shared/RUN_ME_stock_analysis_excluded.sql if it has not been run.';
        }
        // The tick on screen always shows what is stored, saved or not.
        renderStockAnalysisOrders();
        renderStockAnalysis();
    }

    function openStockAnalysisWindow(which) {
        const d = _saData;
        if (!d) return;
        const title = document.getElementById('sa-modal-title');
        const sub   = document.getElementById('sa-modal-sub');
        const body  = document.getElementById('sa-modal-body');
        const dt = v => v instanceof Date && !isNaN(v) ? v.toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
        const hcm = v => v == null ? '—' : (Math.round(v * 10) / 10).toLocaleString('en-MY') + ' cm';
        if (which === 'orders') {
            title.textContent = 'Actual Order';
            sub.textContent = 'Untick an order to leave it out of the analysis';
            body.innerHTML = `
                <input type="search" id="sa-order-search" class="sa-search" placeholder="Search customer name" oninput="renderStockAnalysisOrders()" autocomplete="off">
                <div id="sa-order-note" class="sa-note"></div>
                <div class="sa-twrap"><table class="sa-table">
                    <thead><tr><th class="c">Count</th><th>Customer</th><th>Order No.</th><th class="r">Quantity</th></tr></thead>
                    <tbody id="sa-order-rows"></tbody>
                    <tfoot id="sa-order-foot"></tfoot>
                </table></div>`;
            renderStockAnalysisOrders();
        } else if (which === 'stock') {
            title.textContent = 'Available Stock';
            sub.textContent = _saFmt(d.available) + ' seedlings · as at ' + dt(d.now);
            const age = r => r.age == null ? '—' : r.age + (r.age === 1 ? ' month' : ' months');
            const table = (rows) => rows.length ? `
                <div class="sa-twrap"><table class="sa-table">
                    <thead><tr><th>Plot</th><th>Batch</th><th>Breed</th><th>Nursery</th><th class="r">Age</th><th class="r">Height</th><th class="r">Balance</th></tr></thead>
                    <tbody>${rows.map(r => `<tr>
                        <td class="b">${escapeHtml(r.plot)}</td><td>${escapeHtml(r.batch)}</td><td>${escapeHtml(r.breed || '—')}</td>
                        <td>${escapeHtml(r.location || '—')}</td><td class="r">${age(r)}</td>
                        <td class="r">${hcm(r.height)}${r.heightDate ? `<div class="sa-hdate">${dt(new Date(r.heightDate))}</div>` : ''}</td><td class="r b">${_saFmt(r.balance)}</td></tr>`).join('')}</tbody>
                    <tfoot><tr><td colspan="6">Total</td><td class="r">${_saFmt(rows.reduce((s, r) => s + r.balance, 0))}</td></tr></tfoot>
                </table></div>` : '<div class="sa-empty">None</div>';
            const m = d.avail.filter(r => r.why === 'matured'), t = d.avail.filter(r => r.why === 'tall');
            body.innerHTML = `
                <div class="sa-mhead">10 months &amp; above <span>${_saFmt(d.matured)}</span></div>
                ${table(m)}
                <div class="sa-mhead">1.5 m &amp; above, under 10 months <span>${_saFmt(d.tall)}</span></div>
                ${table(t)}
                <div class="sa-fnote">Age is from the batch seed-in date, as at today. Balance is the Plot Balance on Stock Allocation (after 10% culling, less DOs). Height is the latest Seedling Height audit of that plot and batch. Culled, Sold Out and Closed plots are left out.</div>`;
        } else {
            const fc = d.fc;
            title.textContent = 'Collection forecast by customer';
            sub.textContent = `Pace = bookings collected in the last ${SA_PACE_DAYS} days, per month`;
            const mons = (d.fcMonths || []).map(m => m.d.toLocaleString('en-MY', { month: 'short' }));
            body.innerHTML = fc.rows.length ? `
                <div class="sa-twrap"><table class="sa-table">
                    <thead><tr><th>Customer</th><th>Order</th><th class="r">Balance</th><th class="r">Pace / month</th>${mons.map((n, i) => `<th class="r">Booked ${i === 0 ? 'rest of ' : ''}${n}</th><th class="r">Est. ${i === 0 ? 'rest of ' : ''}${n}</th>`).join('')}</tr></thead>
                    <tbody>${fc.rows.map(r => `<tr>
                        <td class="b">${escapeHtml(r.customer || '—')}</td><td>${escapeHtml(r.alNumber || r.orderNumber || '—')}</td>
                        <td class="r">${_saFmt(r.balance)}</td><td class="r">${_saFmt(r.pace)}</td>
                        ${r.months.map((v, i) => `<td class="r">${_saFmt(r.booked[i])}</td><td class="r b">${_saFmt(v)}</td>`).join('')}</tr>`).join('')}</tbody>
                    <tfoot><tr><td colspan="2">Total</td><td class="r">${_saFmt(fc.rows.reduce((s, r) => s + r.balance, 0))}</td><td></td>${fc.est.map(v => `<td></td><td class="r">${_saFmt(v)}</td>`).join('')}</tr></tfoot>
                </table></div>
                <div class="sa-fnote">Rest of this month = the larger of what is booked from today and the customer’s pace for the days left. Each later month = the larger of what is booked and the pace. Never more than the order balance, taken month by month.</div>`
                : '<div class="sa-empty">No open orders</div>';
        }
        const m = document.getElementById('sa-modal');
        m.classList.remove('hidden'); m.classList.add('flex');
    }
    function closeStockAnalysisWindow() {
        const m = document.getElementById('sa-modal');
        m.classList.add('hidden'); m.classList.remove('flex');
    }
    window.openStockAnalysisWindow  = openStockAnalysisWindow;
    window.closeStockAnalysisWindow = closeStockAnalysisWindow;
    window.renderStockAnalysisOrders = renderStockAnalysisOrders;
    window.toggleStockAnalysisOrder  = toggleStockAnalysisOrder;

    window.openInvmapModal     = openInvmapModal;
    window.toggleInvmapHeight  = toggleInvmapHeight;
    window.toggleInvmapSamples = toggleInvmapSamples;
    window.closeInvmapModal    = closeInvmapModal;
    window.invmapZoom          = invmapZoom;
    window.invmapResetZoom     = invmapResetZoom;
    window.onInvmapBatchSearch = onInvmapBatchSearch;
    window.clearInvmapBatchSearch = clearInvmapBatchSearch;

    _supabase.auth.getSession().then(({ data: { session } }) => {
        if (!session) { window.location.href = 'operation_dashboard.html'; return; }
        loadMaturity().then(_saMatDone, _saMatDone);
        // The maturity table hides SPENT allocations (allocIsSpent reads the
        // order balances), and the three loads race — redraw it once the
        // orders are in, or a spent chip drawn by the earlier render stands
        // until something else touches the table.
        loadCustomerOrders().then(() => { renderMaturityTable(); renderAllocDrawer(); }).then(_saCustDone, _saCustDone);
        loadScheduledCollection();
        // loadAgingReport removed — Aging Report block deleted from UI.
        loadBatchAllocations().then(() => { renderMaturityTable(); renderAllocDrawer(); });
        loadWaitList();
        if (typeof MJMPeople !== 'undefined') MJMPeople.load(_supabase).then(() => renderMaturityTable(), () => {});
    });
