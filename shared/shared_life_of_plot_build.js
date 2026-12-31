/* LIFE OF PLOT, THE FIGURES. Pure: rows in, figures out.

   Read by operation/operation_life_of_plot.html and by the Nursery Dashboard
   Site Audit (reporting/nursery_dashboard.html), so the cycles, the Cycle
   percentages and the late / early months are ONE rule on both pages. The
   page that loads this defines NURSERY_LABEL and NURSERY_ORDER. The tests
   lift the block between the two markers. */
    // ── BEGIN build (pure: rows in, figures out — the test lifts this block) ──
    /* The words the grid and the charts print. English is the default (Life of Plot); the Site Audit
       page switches to Bahasa Malaysia with lpSetLang('bm'). Only the printed words change, never a figure. */
    let LP_LANG = 'en';
    const LP_BM = { 'Sales target': 'Sasaran Jualan', 'Transplant target': 'Sasaran Penanaman', 'Actual sales': 'Jualan Sebenar', 'Actual transplanted': 'Penanaman Sebenar',
        'on time': 'tepat', 'early': 'awal', 'late': 'lewat', 'mo': 'bln',
        'Target': 'Sasaran', 'Actual': 'Sebenar', 'Cycle': 'Pusingan', 'Sales cycle': 'Pusingan Jualan', 'Transplant cycle': 'Pusingan penanaman',
        'Cycles that sold out of the plot in ': 'Pusingan Jualan Habis dari Plot ', 'Cycles transplanted into the plot in ': 'Pusingan Penanaman ke Plot ' };
    const LP_MON_BM = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogos', 'Sep', 'Okt', 'Nov', 'Dis'];
    const LP_MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    function lpSetLang(l) { LP_LANG = l === 'bm' ? 'bm' : 'en'; }
    const lpT = t => (LP_LANG === 'bm' && LP_BM[t] != null ? LP_BM[t] : t);
    const lpMonName = i => (LP_LANG === 'bm' ? LP_MON_BM : LP_MON_EN)[i];
    function lpNurKey(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
    function lpPlotKey(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(^|[A-Z])0+(\d)/g, '$1$2'); }
    function lpIsReplant(s) { return /-R/i.test(String(s || '')); }
    function lpNatural(a, b) { return String(a).localeCompare(String(b), 'en', { numeric: true }); }
    /* THE BATCH REPORT OWN READINGS, so this page and the batch report say the
       same day and the same figure (the office: "life of plot 里面的资料请去
       batch report拿").
       Transplant day: Tab 3, the Date: in the remark, else transaction_date,
       else the day it was saved. */
    function lpTransplantDay(r) {
        const m = String(r.remark || '').match(/Date:\s*(\d{4}-\d{2}-\d{2})/);
        if (m) return m[1];
        const td = String(r.transaction_date || '').slice(0, 10);
        return td || String(r.created_at || '').slice(0, 10) || null;
    }
    /* A culling: Tabs 5 and 6 keep ONE saved figure per plot and destination
       (DestType in the remark), the NEWEST; a row with no DestType is an older
       save and counts only where no keyed one exists. Their figures are added
       across destinations, as Tab 5 merges MAIN and D-TONE of one plot.
       Day: the CullDate in the remark. Tab 5 falls back to the day it was
       saved; Tab 6 shows no date, so `day` is null there and `sortDay` (the
       last session, else the save day) is used only to split the cycles. */
    function lpCullFigure(rows, saveDayFallback, nTransplants) {
        const sorted = (rows || []).slice().sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
        const keyed = {}, legacy = [];
        sorted.forEach(r => {
            const rem = String(r.remark || '');
            const dm = rem.match(/DestType:\s*(main|premium|doubletone)/);
            if (dm) keyed[dm[1]] = r; else legacy.push(r);
        });
        let use = Object.keys(keyed).map(k => keyed[k]);
        // Older saves: one per transplant row, oldest first, the way Tabs 5 and 6 hand them out.
        if (!use.length && legacy.length) use = legacy.slice(0, Math.max(1, nTransplants || 0));
        if (!use.length) return { qty: 0, day: null, sortDay: null, rows: 0 };
        const dayOf = r => {
            const rem = String(r.remark || '');
            const m = rem.match(/CullDate:\s*(\d{4}-\d{2}-\d{2})/);
            if (m) return m[1];
            return saveDayFallback ? (String(r.created_at || '').slice(0, 10) || null) : null;
        };
        const sessDay = r => {
            const m = String(r.remark || '').match(/CullSessions:(\S+)/);
            if (!m) return null;
            return lpLatest(m[1].split(';').map(x => (x.match(/^(\d{4}-\d{2}-\d{2})/) || [])[1]));
        };
        const main = keyed.main || use[0];
        const day = dayOf(main) || lpEarliest(use.map(dayOf));
        const num = (re) => use.reduce((a, r) => { const m = String(r.remark || '').match(re); return m ? a + Number(m[1]) : a; }, 0);
        const has = (re) => use.some(r => re.test(String(r.remark || '')));
        return {
            qty: use.reduce((a, r) => a + Math.abs(Number(r.quantity_change) || 0), 0),
            // Tab 5 writes Alive:, Tab 6 writes MapQty: (the drone count of what was culled).
            alive: has(/Alive:\s*\d/) ? num(/Alive:\s*(\d+)/) : null,
            map: has(/MapQty:\s*\d/) ? num(/MapQty:\s*(\d+)/) : null,
            day,
            sortDay: day || lpLatest(use.map(sessDay)) || lpLatest(use.map(r => String(r.created_at || '').slice(0, 10))),
            rows: use.length,
            /* The days a 3rd culling was taken (CullSessions), when it was taken
               in more than one part. Null otherwise, or when they do not add up. */
            sessions: lpSessionsOf(main.remark, use.reduce((a, r) => a + Math.abs(Number(r.quantity_change) || 0), 0)),
            // Why the drone map and the culled qty disagree: Tab 6 own MismatchNote.
            note: use.map(r => { const m = String(r.remark || '').match(/MismatchNote:(\S+)/); if (!m) return ''; try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } })
                     .filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join('\n') || null,
        };
    }
    function lpSessionsOf(remark, total) {
        const m = String(remark || '').match(/CullSessions:\s*(\S+)/);
        if (!m) return null;
        const out = [];
        for (const part of m[1].split(';')) {
            const x = part.match(/^(\d{4}-\d{2}-\d{2})x(\d+)$/);
            if (!x) return null;
            out.push({ day: x[1], qty: Number(x[2]) });
        }
        const sum = out.reduce((a, o) => a + o.qty, 0);
        if (!out.length || sum !== Math.abs(Number(total) || 0)) return null;
        return out.sort((a, b) => a.day.localeCompare(b.day));
    }
    function lpEarliest(days) { return days.filter(Boolean).sort()[0] || null; }
    function lpLatest(days) { return days.filter(Boolean).sort().slice(-1)[0] || null; }
    // An approved calibration against the transplanting report, keyed to the batch it corrects.
    function lpIsApprovedTransplantCal(r) {
        const rem = String(r.remark || '');
        return r.transaction_type === 'Stock_Calibration' && /^Report:\s*Transplanting/i.test(rem) && /APPROVED/i.test(rem);
    }
    /* A plot is filled, grown and 3rd culled, then filled again: each of those
       is a CYCLE, and its capacity is what was transplanted in that cycle, never
       the plot's whole history added up. Batches run in transplant-date order; a
       batch transplanted AFTER the latest 3rd culling of the cycle before it
       starts a new cycle. A batch with no transplant date of its own (a cull
       with nothing transplanted here) stays in the cycle it falls in. */
    /* THE OFFICE MAY SET A PLOT'S CYCLES BY HAND (the office: "我可以自己加cycle
       然后drag来drag去"): `override` is the cycles as lists of batch keys. A batch
       it does not name (one transplanted since) goes into the latest cycle that
       had started by its transplant day. Without one, the rule below decides. */
    /* The day a batch is placed in time by: its transplant day, else (a batch the
       plot never had a transplant row for, one that came by transfer) the first
       thing that happened to it there, its 2nd culling, then its 3rd. A batch with
       no transplant day used to sort LAST, so a cycle made of one read as the
       newest whatever its dates said (the office: "你应该auto区分哪一个才是最新的
       cycle"). */
    function lpBatchDay(b) { return (b && (b.tDate || b.c2Date || b.c3Sort || b.c3Date)) || null; }
    function lpCyclesByHand(batches, override) {
        const groups = override.map(() => []), at = {}, loose = [];
        override.forEach((list, i) => (list || []).forEach(k => { at[String(k)] = i; }));
        (batches || []).forEach(b => { const i = at[lpBatchKey(b.batch)]; if (i != null) groups[i].push(b); else loose.push(b); });
        loose.forEach(b => {
            let best = -1;
            groups.forEach((g, i) => { const st = lpEarliest(g.map(lpBatchDay)); if (st && lpBatchDay(b) && st <= lpBatchDay(b)) best = i; });
            if (best < 0) best = groups.findIndex(g => g.length);
            groups[best < 0 ? 0 : best].push(b);
        });
        const byDay = (x, y) => (lpBatchDay(x) || '9999').localeCompare(lpBatchDay(y) || '9999') || lpNatural(x.batch, y.batch);
        return groups.filter(g => g.length).map(g => g.slice().sort(byDay))
            .sort((x, y) => (lpEarliest(x.map(lpBatchDay)) || '9999').localeCompare(lpEarliest(y.map(lpBatchDay)) || '9999'));
    }
    function lpCycles(batches, override) {
        const cycles = [];
        let cur = null;
        if (override && override.length) lpCyclesByHand(batches, override).forEach(g => cycles.push({ batches: g }));
        else (batches || []).forEach(b => {
            /* A new cycle starts with a batch transplanted after the plot's 3rd
               culling BEGAN: the FIRST real culling of the cycle (one carrying a
               Cull Date or a drone map), not the last. B1: 234 culled 1 Jun 2026,
               252 went in 14 Jun, while 237 and 241 were culled on 2 Aug; asked of
               the last culling, 252 to 268 were read as the same cycle. A Tab 6 row
               saved with neither is not a culling and is not asked; a cycle with
               only such rows falls back to its latest, as before. */
            const real = cur ? cur.batches.filter(x => x.c3Sort && (x.c3Date || x.c3Map != null)).map(x => x.c3Sort) : [];
            const cutC3 = cur ? (real.length ? lpEarliest(real) : lpLatest(cur.batches.map(x => x.c3Sort))) : null;
            if (!cur || (b.tDate && cutC3 && b.tDate > cutC3)) { cur = { batches: [] }; cycles.push(cur); }
            cur.batches.push(b);
        });
        return cycles.map((c, i) => {
            const bs = c.batches;
            /* A cycle is finished when EVERY batch in it has its 3rd culling,
               wherever it sits: two cycles can run at once (a batch moved by
               hand into an older cycle reopens it). */
            const done = bs.some(b => b.c3Sort) && bs.every(b => b.c3Sort || !b.tAdj);
            return {
                n: i + 1, batches: bs, current: i === cycles.length - 1,
                start: lpEarliest(bs.map(b => b.tDate)) || lpEarliest(bs.map(lpBatchDay)),
                end: done ? lpLatest(bs.map(b => b.c3Sort)) : null,
                tQty: bs.reduce((a, b) => a + b.tQty, 0),
                adj: bs.reduce((a, b) => a + b.adj, 0),
                tAdj: bs.reduce((a, b) => a + b.tAdj, 0),
                c2: bs.reduce((a, b) => a + b.c2Qty, 0),
                c3: bs.reduce((a, b) => a + b.c3Qty, 0),
            };
        });
    }
    /* The Transplant Record for one year, laid out the way the office sheet is:
       a row per plot, a column per month, a total per nursery, and the year with
       the one before it on top. Every plot Seedling Stock holds gets its row,
       transplanted into or not. */
    function buildTransplantYear(model, year) {
        const Y = String(year), P = String(Number(year) - 1);
        const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
        const yearTotals = (yy) => months.map(mm => {
            let t = 0;
            model.groups.forEach(g => g.plots.forEach(p => p.batches.forEach(b => { t += b.tByMonth[yy + '-' + mm] || 0; })));
            return t;
        });
        const cum = (xs) => { let a = 0; return xs.map(x => (a += x)); };
        const groups = model.groups.map(g => {
            const plots = g.plots.map(p => {
                const m = months.map(mm => p.batches.reduce((a, b) => a + (b.tByMonth[Y + '-' + mm] || 0), 0));
                // which batches make each month's figure (the hover on the cell)
                const who = months.map(mm => p.batches.filter(b => b.tByMonth[Y + '-' + mm]).map(b => ({ batch: b.batch, qty: b.tByMonth[Y + '-' + mm] })));
                return { plot: p.plot, months: m, who, total: m.reduce((a, x) => a + x, 0) };
            });
            const tot = months.map((_, i) => plots.reduce((a, p) => a + p.months[i], 0));
            return { key: g.key, label: g.label, plots, months: tot, total: tot.reduce((a, x) => a + x, 0) };
        }).filter(gr => gr.key !== 'OTHER' || gr.total);
        const thisY = yearTotals(Y), prevY = yearTotals(P);
        return { year: Y, prev: P, groups, thisY, thisCum: cum(thisY), prevY, prevCum: cum(prevY),
                 total: thisY.reduce((a, x) => a + x, 0), prevTotal: prevY.reduce((a, x) => a + x, 0) };
    }
    /* Sales Cycle and Transplant Cycle, per plot and month of `year`.
       Transplanted is THIS record (tByMonth: the Tab 3 day plus approved
       calibration); collected is the delivery-order lines of that plot by the
       delivery date; capacity is Work Maintenance > Setting. The rule is the
       Nursery Dashboard Site Audit own (buildRotation): collection plan = 90%
       of the transplant 9 months earlier, transplanting plan = the transplant
       10 months earlier, % = collected over capacity, rounded down.
       the_site_audit_dashboard.cjs compares the two. */
    function lpShiftYM(ym, by) {
        const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + by;
        return (y + Math.floor(m / 12)) + '-' + String(((m % 12) + 12) % 12 + 1).padStart(2, '0');
    }
    /* The collection % is CUMULATIVE over the round being sold, read BY BATCH
       (see lpRound). A sale of another round is counted apart (`older`).
       SHARED RULE: saRound on the Nursery Dashboard. */
    const lpBatchKey = v => String(v == null ? '' : v).trim().toUpperCase().replace(/^BATCH\s*:?\s*/, '').split(/[\s(,\[]/)[0].replace(/[^0-9A-Z]/g, '');
    function lpRound(fills, sales, ym) {
        /* BY BATCH, not by a 12-month window (the office: "要用batch来看"). The
           batches a plot holds are grouped into rounds: a batch starts a new round
           when it went in after the round before had begun selling, or six months or
           more after that round first took seedlings. A month reads the round that sold the most
           in it, cumulative over ALL its sales so far however long it took (B11:
           228 + 229, May 2025, still 64% by Aug 2026). Another round sold the same
           month is counted apart (older). */
        const first = o => Object.keys(o || {}).filter(m => (o[m] || 0) > 0).sort()[0] || null;
        const fb = Object.keys(fills || {}).filter(b => first(fills[b])).sort((a, b) => first(fills[a]).localeCompare(first(fills[b])) || a.localeCompare(b));
        const gid = {}; let g = -1, gSale = null, gFirst = null;
        fb.forEach(b => {
            const f = first(fills[b]), s = first((sales || {})[b]);
            if (g < 0 || (gSale && f > gSale) || f >= lpShiftYM(gFirst, 6)) { g++; gSale = null; gFirst = f; }
            gid[b] = g;
            if (s && (!gSale || s < gSale)) gSale = s;
        });
        const now = {};
        Object.keys(sales || {}).forEach(b => { if (gid[b] != null && (sales[b][ym] || 0) > 0) now[gid[b]] = (now[gid[b]] || 0) + sales[b][ym]; });
        const main = Object.keys(now).map(Number).sort((a, b) => now[b] - now[a] || b - a)[0];
        let cum = 0, older = 0, mine = 0; const olderB = [];
        Object.keys(sales || {}).forEach(b => {
            const mineB = main != null && gid[b] === main;
            Object.keys(sales[b]).forEach(m => {
                if (m > ym) return;
                if (mineB) { cum += sales[b][m]; if (m === ym) mine += sales[b][m]; } else if (m === ym) { older += sales[b][m]; if (sales[b][m] && !olderB.includes(b)) olderB.push(b); }
            });
        });
        // Each batch of that round: sold so far and what went into the plot.
        const tot = o => Object.keys(o || {}).reduce((a, m) => a + (Number(o[m]) || 0), 0);
        const sold = b => Object.keys((sales || {})[b] || {}).filter(m => m <= ym).reduce((a, m) => a + (Number(sales[b][m]) || 0), 0);
        const batches = main == null ? [] : fb.filter(b => gid[b] === main).map(b => ({ batch: b, sold: sold(b), total: tot(fills[b]) }));
        return { cum, older, mine, batches, olderB: olderB.sort((x, y) => (parseInt(x, 10) || 0) - (parseInt(y, 10) || 0) || x.localeCompare(y)) };
    }

    /* THE TRANSPLANT TARGET AS THE OFFICE READS IT (the office: a target is
       100%, or a part of a plot split in areas; a 5% is a replanting that needs
       no target). Settings: hide a target under trHideUnder % of capacity, read
       one within trCycleWithin % of 100 as 100, and round the rest to the nearest
       trStep % ("每5%跳一个挡位"). 0 is off and gives the raw %. Only the %
       SHOWN moves; trPlan, the seedlings, is untouched. */
    function lpTrTargetPct(amount, cap, P, rawPct, fixed) {
        if (!(amount > 0)) return { show: false, pct: null };
        if (!(cap > 0)) return { show: true, pct: null };
        // rawPct: the % the cycle rule already gave this month (lpCycleTrPct).
        // fixed: the target a cycle on its own total already settled, full and
        // rounded so the cycle adds to exactly 100 (lpCycleTrPct tgt).
        /* ONE "full" figure (the office agreed): trCycleWithin decides both whether
           a cycle is on its own total and when a month reads as 100%. */
        const raw = rawPct != null ? rawPct : amount / cap * 100, hide = Number(P.trHideUnder) || 0, step = Number(P.trStep) || 0;
        const full = P.trCycleWithin != null && P.trCycleWithin !== '' ? Number(P.trCycleWithin) || 0 : 5;
        if (hide > 0 && raw < hide && !P.trShowSmall) return { show: false, pct: Math.max(1, Math.round(raw)), raw, small: true };
        if (fixed != null) return { show: true, pct: fixed, raw };
        if (full > 0 && raw >= 100 - full) return { show: true, pct: 100, raw };
        if (step > 0) return { show: true, pct: Math.min(100, Math.max(step, Math.round(raw / step) * step)), raw };
        return { show: true, pct: Math.floor(raw), raw };
    }
    /* THE MAXIMUM CAPACITY OF A PLOT, for Cycle only (the office: "work
       maintenance是live capacity，我现在要做的是历史最大容量"). Automatic: the
       most this plot took in one cycle (a cycle transplant after approved
       calibration). A figure keyed on Settings (overrides, by plot key) wins.
       A plot with neither keeps the Work Maintenance capacity it had (fallback),
       so nothing that had a % loses it. Work Maintenance itself is untouched. */
    function lpMaxCapAuto(p) {
        return Math.max(0, ...((p && p.cycles) || []).map(c => Number(c.tAdj) || 0));
    }
    /* A KEYED FIGURE IS OVERTAKEN BY A BIGGER CYCLE AFTER IT (the office: "如果
       未来（after my last update) max capacity 有超过就继续auto replace"). A cycle
       that took seedlings AFTER the day the figure was keyed (at, YYYY-MM-DD)
       and came to more than it replaces it; a bigger cycle from BEFORE that day
       does not, because keying lower than it was the office answering it. A
       figure with no day (keyed before this rule) is overtaken by nothing. */
    function lpMaxCapOf(p, man, at) {
        const auto = lpMaxCapAuto(p);
        if (!(man > 0)) return auto;
        if (!at) return man;
        const after = Math.max(0, ...((p && p.cycles) || [])
            .filter(c => (lpLatest((c.batches || []).map(b => b.tDate)) || '') > at)
            .map(c => Number(c.tAdj) || 0));
        return after > man ? after : man;
    }
    function lpMaxCaps(model, nursery, overrides, fallback, at) {
        const out = Object.assign({}, fallback || {}), ov = overrides || {}, ats = at || {};
        const g = model && model.groups ? model.groups.find(x => x.key === nursery) : null;
        (g ? g.plots : []).forEach(p => {
            const k = lpPlotKey(p.plot), v = lpMaxCapOf(p, Number(ov[k]) || 0, ats[k]);
            if (v > 0) out[k] = v;
        });
        return out;
    }
    /* A CYCLE'S TRANSPLANT ADDS UP TO 100 (the office: "同一个cycle里的transplant加
       起来要等于100", "transplant永远都是用自己的总数（前提是和max capacity差不到
       5%）,和总数差太多就可以代表有两个区域in 1 plot"). Each month of a cycle is a
       share of THAT CYCLE'S OWN TOTAL, rounded so the months add to exactly 100,
       while the total is within trCycleWithin % of the plot maximum capacity.
       Further off, the plot is two areas and the month stays a share of the
       capacity. Answers {ym: pct} and {ym: true} for the months on their own total. */
    function lpCycleTrPct(p, cap, P, ovr) {
        // Small months neither hide nor fold into a neighbour: merging is done by dragging only.
        P = Object.assign({}, P || {}, { trHideUnder: 0, trMergeUnder: 0 });
        const pieceMonth = key => key.slice(0, 7);
        /* A month under trHideUnder % of its cycle is nothing ("这个1%等同于没有"):
           it is not shown, and the months left share the 100 between them. */
        /* col: the SALES target of each month, the same split asked of colPct
           (the office: "jualan 的 target 一个cycle 加起来也是要90%"), so a cycle
           sales targets add to exactly colPct, keyed by the TRANSPLANT month. */
        const pct = {}, own = {}, hid = {}, col = {}, tgt = {}, into = {}, intoS = {};
        if (!(cap > 0)) return { pct: {}, own: {}, hid: {}, col: {}, tgt: {}, into, intoS, pctP: {}, colP: {}, tgtP: {} };
        const colP = P && P.colPct != null && P.colPct !== '' ? Number(P.colPct) || 0 : 90;
        const split = (keys, w, sum) => {
            const tot = keys.reduce((a, k) => a + w[k], 0);
            const exact = keys.map(k => w[k] / tot * sum), base = exact.map(Math.floor);
            let left = sum - base.reduce((a, x) => a + x, 0);
            exact.map((x, i) => ({ i, r: x - base[i] })).sort((a, b) => b.r - a.r || a.i - b.i).forEach(o => { if (left > 0) { base[o.i]++; left--; } });
            const out = {}; keys.forEach((k, i) => { out[k] = base[i]; }); return out;
        };
        const within = P && P.trCycleWithin != null && P.trCycleWithin !== '' ? Number(P.trCycleWithin) || 0 : 5;
        const hide = Number(P && P.trHideUnder) || 0;
        (p.cycles || []).forEach(cy => {
            const amt = {};
            // Each batch's transplant in each month is its own piece (key 'YYYY-MM|batch'): a batch can have its own target.
            (cy.batches || []).forEach(b => Object.keys(b.tByMonth || {}).forEach(ym => { const key = ym + '|' + lpBatchKey(b.batch); amt[key] = (amt[key] || 0) + (Number(b.tByMonth[ym]) || 0); }));
            const yms = Object.keys(amt).filter(ym => amt[ym] > 0).sort();
            const total = yms.reduce((a, ym) => a + amt[ym], 0);
            if (!(total > 0)) return;
            /* A cycle is ALWAYS its own 100: each month is the share of the cycle its
               batches took (the office, over B2: "batch 225 在B2 里面的那个cycle只有它
               一个batch 那就是100% (jualan 90%)"). It was only while the total was
               within trCycleWithin % of the plot maximum capacity, so 225, 2,970
               against a bigger capacity, read 93% and 84%. */
            const isOwn = true, den = total;
            /* Show small months On: they are in the 100 too ("不管怎样就是要等于100"). */
            /* EVERY month is in the 100, small or not; a small month only goes off
               the SCREEN when Show small months is off, and the others keep their own
               share (the office: "Show small months 关着时 还是show 98"). */
            const keep = yms;
            if (!(P && P.trShowSmall)) yms.forEach(ym => { if (hide > 0 && amt[ym] / den * 100 < hide) hid[ym] = true; });
            if (isOwn) {
                const tr = split(keep, amt, 100), cs = split(keep, amt, colP);
                keep.forEach(ym => { pct[ym] = (pct[ym] || 0) + tr[ym]; col[ym] = (col[ym] || 0) + cs[ym]; own[ym] = true; });
                /* THE TARGET, rounded to trStep and STILL adding to exactly 100 (the
                   office: "进档后保证100% … 反正不管怎样就是要等于100"): the step is
                   handed out in whole steps by largest remainder, every month keeps
                   at least one, and what 100 is not a whole number of steps of is
                   added to the largest. Without a step it is the split above. */
                const step = Number(P && P.trStep) || 0;
                if (step > 0 && keep.length * step <= 100) {
                    const units = Math.floor(100 / step), u = split(keep, amt, units);
                    keep.forEach(ym => { if (!u[ym]) { const big = keep.reduce((a, b) => u[b] > u[a] ? b : a, keep[0]); u[big]--; u[ym] = 1; } });
                    const big = keep.reduce((a, b) => u[b] > u[a] ? b : a, keep[0]);
                    keep.forEach(ym => { tgt[ym] = u[ym] * step + (ym === big ? 100 - units * step : 0); });
                } else keep.forEach(ym => { tgt[ym] = tr[ym]; });
                /* A PERCENTAGE KEPT BY HAND (the office: "一个cycle里面始终是100"). A month
                   keyed keeps its figure; the months not keyed share what is left of the
                   cycle, split the way the cycle splits. Transplant adds to 100, sales to
                   colPct. Nothing is changed when the keyed figures cannot be met (the page
                   refuses to save them). The merges below only move a figure, so the sum holds. */
                const ov = ovr || {};
                const fixed = (f, total) => {
                    const kf = keep.filter(ym => ov[ym] && ov[ym][f] != null);
                    if (!kf.length) return null;
                    const sumF = kf.reduce((a, ym) => a + Number(ov[ym][f]), 0);
                    const free = keep.filter(ym => !kf.includes(ym));
                    if (sumF > total || (!free.length && sumF !== total)) return null;
                    const fr = free.length ? split(free, amt, total - sumF) : {};
                    const out = {}; keep.forEach(ym => { out[ym] = kf.includes(ym) ? Number(ov[ym][f]) : fr[ym]; }); return out;
                };
                const fT = fixed('tr', 100), fS = fixed('sales', colP);
                if (fT) keep.forEach(ym => { pct[ym] = fT[ym]; tgt[ym] = fT[ym]; });
                if (fS) keep.forEach(ym => { col[ym] = fS[ym]; });
                /* A SMALL TRANSPLANT NEXT TO A BIG ONE IS ONE TARGET (the office, over
                   B11: 8,972 in Jul, 3,168 in Sep, 135 in Oct -- "如果他们距离在4个月以
                   内 / 如果被分开的数量少于6% 他们在下一次的transplanting target要被合在
                   一起"). A month under trMergeUnder % of its cycle, within
                   trMergeWithin months of a month that is not small itself, has its
                   target folded into the nearest such month (a tie goes to the bigger).
                   Only the TARGET moves; the actual stays in its own month. */
                const mU = P && P.trMergeUnder != null && P.trMergeUnder !== '' ? Number(P.trMergeUnder) || 0 : 6;
                const mW = P && P.trMergeWithin != null && P.trMergeWithin !== '' ? Number(P.trMergeWithin) || 0 : 4;
                const mon = ym => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7));
                const small = ym => mU > 0 && amt[ym] / total * 100 < mU;
                keep.filter(small).forEach(sm => {
                    let best = null;
                    keep.filter(m => m !== sm && !small(m)).forEach(m => {
                        const d = Math.abs(mon(m) - mon(sm));
                        if (d > mW) return;
                        if (!best || d < best.d || (d === best.d && amt[m] > amt[best.m])) best = { m, d };
                    });
                    if (!best) return;
                    into[sm] = best.m;
                    tgt[best.m] = (tgt[best.m] || 0) + (tgt[sm] || 0);
                    delete tgt[sm];
                });
                /* AND THE SALES TARGET THE SAME WAY, for NEIGHBOURING months only (the
                   office: "sales target 也合并 如果小于6%并且是相邻的两个月"):
                   trMergeSalesWithin months, 1 by default. */
                const sW = P && P.trMergeSalesWithin != null && P.trMergeSalesWithin !== '' ? Number(P.trMergeSalesWithin) || 0 : 1;
                keep.filter(small).forEach(sm => {
                    let best = null;
                    keep.filter(m => m !== sm && !small(m)).forEach(m => {
                        const d = Math.abs(mon(m) - mon(sm));
                        if (d > sW) return;
                        if (!best || d < best.d || (d === best.d && amt[m] > amt[best.m])) best = { m, d };
                    });
                    if (!best) return;
                    intoS[sm] = best.m;
                    col[best.m] = (col[best.m] || 0) + (col[sm] || 0);
                    delete col[sm];
                });
            } else keep.forEach(ym => { pct[ym] = (pct[ym] || 0) + Math.floor(amt[ym] / cap * 100); col[ym] = (col[ym] || 0) + Math.floor(amt[ym] / cap * colP); });
        });
        // Piece maps (keyed 'YYYY-MM|batch') are what the grid reads; the month maps add the batches of
        // each month together, so a month still reads as its share of the cycle.
        const mo = key => key.slice(0, 7), addM = (dst, src, fn) => { Object.keys(src).forEach(key => { const m = mo(key); dst[m] = (dst[m] || 0) + fn(src[key]); }); return dst; };
        const pctM = addM({}, pct, v => v), colM = addM({}, col, v => v), tgtM = addM({}, tgt, v => v);
        const ownM = {}; Object.keys(own).forEach(key => { ownM[mo(key)] = true; });
        return { pct: pctM, own: ownM, hid: {}, col: colM, tgt: tgtM, into, intoS, pctP: pct, colP: col, tgtP: tgt };
    }
    function lpRotation(model, nursery, year, sales, caps, todayYM, plan) {
        // plan: the Settings figures (collection: months back and %, transplanting: months back).
        const P = Object.assign({ colMonths: 9, colPct: 90, trMonths: 10 }, plan || {});
        // Small months are no longer hidden and no longer merge themselves into a neighbour: every
        // month shows its own target, and two targets are merged only by dragging them together.
        P.trHideUnder = 0; P.trMergeUnder = 0; P.trShowSmall = true;
        const g = model.groups.find(x => x.key === nursery);
        const S = {}, SB = {};
        (sales || []).forEach(r => {
            const k = lpPlotKey(r.plot), ym = String(r.day || '').slice(0, 7);
            if (!k || ym.length !== 7) return;
            (S[k] = S[k] || {})[ym] = (S[k][ym] || 0) + (Number(r.qty) || 0);
            const pb = ((SB[k] = SB[k] || {})[lpBatchKey(r.batch)] = (SB[k] || {})[lpBatchKey(r.batch)] || {});
            pb[ym] = (pb[ym] || 0) + (Number(r.qty) || 0);
        });
        return (g ? g.plots : []).map(p => {
            const k = lpPlotKey(p.plot), cap = Number((caps || {})[k]) || 0;
            /* A SALE DATED AFTER ITS BATCH WAS 3RD CULLED was sold before it: a batch
               cannot sell once it is culled, so it is a sale keyed late (the CAL-BNN
               catch-up DOs of Aug 2026). It counts in the CULLED month (the office:
               "可以", B2 225: 2,578 keyed in Aug, culled 11 Feb 2026). */
            (p.batches || []).forEach(b => {
                // Only a REAL 3rd culling date moves a sale. c3Sort falls back to the day the row was
                // saved, which is not when the batch was culled: a Dec sale was moved to July that way.
                const cd = String(b.c3Date || '').slice(0, 7), bk = lpBatchKey(b.batch), sb = (SB[k] || {})[bk];
                if (!b.c3Has || cd.length !== 7 || !sb) return;
                Object.keys(sb).filter(m => m > cd).forEach(m => {
                    const q = sb[m]; delete sb[m]; sb[cd] = (sb[cd] || 0) + q;
                    S[k][m] = (S[k][m] || 0) - q; if (!S[k][m]) delete S[k][m];
                    S[k][cd] = (S[k][cd] || 0) + q;
                });
            });
            const tm = {};
            const fills = {};
            p.batches.forEach(b => Object.keys(b.tByMonth).forEach(ym => {
                tm[ym] = (tm[ym] || 0) + b.tByMonth[ym];
                const f = (fills[lpBatchKey(b.batch)] = fills[lpBatchKey(b.batch)] || {});
                f[ym] = (f[ym] || 0) + b.tByMonth[ym];
            }));
            const t = ym => (ym.indexOf('|') >= 0 ? (pieceAmt[ym] || 0) : (tm[ym] || 0)), c = ym => (S[k] && S[k][ym]) || 0;
            const pOvr = ((P.tgtPct || {})[k]) || {};
            const cyPct = lpCycleTrPct(p, cap, P, pOvr);
            const cyAuto = Object.keys(pOvr).length ? lpCycleTrPct(p, cap, P, null) : cyPct;
            // Percentages keyed by hand for ONE batch (plot, transplant month). Only that
            // month's own figures change; no other batch or month is moved (the office: 只改这一批).
            // The months whose transplant makes up the target of month pm: pm itself,
            // and any small month folded into it; none where pm was folded away.
            const tgtMonths = pm => cyPct.into[pm] ? [] : [pm].concat(Object.keys(cyPct.into).filter(m => cyPct.into[m] === pm));
            const colMonthsOf = sm => cyPct.intoS[sm] ? [] : [sm].concat(Object.keys(cyPct.intoS).filter(m => cyPct.intoS[m] === sm));
            /* FAST OR SLOW, by the calendar (the office: "sales要慢9个月但是10个
               月才卖 就是慢了 transplant慢10个月 但是9个月种就是快了"). Per cycle,
               from the month it was first transplanted: its first sale is due
               colMonths later, the next cycle trMonths later. A positive lag is
               late, negative early, nought on time. */
            const mDiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
            const cyc = (p.cycles || []).map(cy => {
                const start = lpEarliest(cy.batches.map(b => b.tDate).filter(Boolean));
                if (!start) return null;
                const s0 = String(start).slice(0, 7);
                let first = null;
                cy.batches.forEach(b => Object.entries((SB[k] || {})[lpBatchKey(b.batch)] || {}).forEach(([m, q]) => {
                    if (q > 0 && m >= s0 && (!first || m < first)) first = m;
                }));
                // The years this cycle sold in, for the printed cycle count.
                const soldY = new Set();
                cy.batches.forEach(b => Object.entries((SB[k] || {})[lpBatchKey(b.batch)] || {}).forEach(([m, q]) => {
                    if (q > 0 && m >= s0) soldY.add(m.slice(0, 4));
                }));
                // Every month this cycle was transplanted in, in order, leaving out a
                // small month that is not shown, for pairing with the cycle before.
                const am = {};
                cy.batches.forEach(b => Object.entries(b.tByMonth || {}).forEach(([m, q]) => { am[m] = (am[m] || 0) + (Number(q) || 0); }));
                const trMonths = Object.keys(am).filter(m => am[m] > 0 && !(cyPct.hid[m] && !P.trShowSmall)).sort();
                return { start: s0, first, soldY, trMonths, bs: cy.batches };
            }).filter(Boolean).sort((a, b) => a.start.localeCompare(b.start));
            const salesLag = {}, trLag = {};
            const tDisp = {}, tEnd = {}, autoT = {}, tgtEdit = [];
            const parts = cyc.map(cy => cy.trMonths.length ? cy.trMonths : [cy.start]);
            const due = [];   // due[i][j] = { s, e } window the j-th part of cycle i was expected in
            cyc.forEach((cy, i) => {
                due[i] = parts[i].map((A, j) => {
                    const prevA = i > 0 ? parts[i - 1][j] : null;
                    if (!prevA) return null;
                    return { s: tDisp[prevA], e: tEnd[prevA], from: prevA };
                });
                parts[i].forEach((A, j) => {
                    const D = due[i][j];
                    if (D) trLag[A] = { lag: A < D.s ? mDiff(D.s, A) : A > D.e ? mDiff(D.e, A) : 0, from: D.from, dueS: D.s, dueE: D.e };
                    // Every target is FIXED: the previous target + trMonths (the office: "永远是fix的 +10 +10").
                    // Lateness never moves it. A target edited by hand (P.tgtMonth, keyed per plot and
                    // transplant month) replaces the chain for that batch, and the later targets follow it.
                    autoT[A] = D ? lpShiftYM(D.s, P.trMonths) : lpShiftYM(A, P.trMonths);
                    const own = ((P.tgtMonth || {})[k] || {})[A];
                    tDisp[A] = tEnd[A] = own || autoT[A];
                });
            });
            // THE PIECES: each batch's transplant in each month is its own piece, with its own target.
            // Two batches landing in the same month show their percentages added together on the grid.
            const ownP = (P.tgtMonth || {})[k] || {};
            const rawPieces = [];
            // A month's own target: the chain when the cycles give one, else the plain + trMonths (as before).
            const monthDest = A => (A in tDisp ? tDisp[A] : lpShiftYM(A, P.trMonths));
            (p.batches || []).forEach(b => {
                const bk = lpBatchKey(b.batch);
                Object.keys(b.tByMonth || {}).forEach(A => {
                    const q = Number(b.tByMonth[A]) || 0;
                    if (!(q > 0)) return;
                    // A target saved before batches had their own (keyed by month only) still applies to every batch of that month.
                    rawPieces.push({ key: A + '|' + bk, A, b: bk, amt: q, cy: null, own: ownP[A + '|' + bk] || ownP[A] || null });
                });
            });
            /* A transplant month can be SPLIT: part of its quantity goes to another month
               (P.tgtSplit[plot][month] = [{to, pct}], pct of that month's own quantity), the
               rest stays where the month sends it. A part is its own piece, key 'A|batch|>i',
               with its own destination and its share of the cycle's percentages. A split
               whose parts add to 100 or more is ignored. */
            const splitsM = ((P.tgtSplit || {})[k]) || {};
            const hasSplit = Object.keys(splitsM).length > 0;
            const piecePct = Object.assign({}, cyPct.pctP), pieceCol = Object.assign({}, cyPct.colP);
            const pieces = [];
            rawPieces.forEach(pc => {
                let parts = (Array.isArray(splitsM[pc.A]) ? splitsM[pc.A] : []).filter(s => s && /^\d{4}-\d{2}$/.test(String(s.to)) && Number(s.pct) > 0);
                if (parts.reduce((a, s) => a + Number(s.pct), 0) >= 100) parts = [];
                if (!parts.length) { pieces.push(pc); return; }
                const pc0 = cyPct.pctP[pc.key], c0 = cyPct.colP[pc.key];
                const amts = parts.map(s => Math.round(pc.amt * Number(s.pct) / 100));
                const keepAmt = pc.amt - amts.reduce((a, x) => a + x, 0);
                const share = q => (pc.amt > 0 ? q / pc.amt : 0);
                pieces.push(Object.assign({}, pc, { amt: keepAmt }));
                if (pc0 != null) piecePct[pc.key] = pc0 * share(keepAmt);
                if (c0 != null) pieceCol[pc.key] = c0 * share(keepAmt);
                parts.forEach((s, i) => {
                    const key = pc.key + '|>' + i;
                    pieces.push({ key, A: pc.A, b: pc.b, amt: amts[i], cy: null, own: String(s.to), part: i });
                    if (pc0 != null) piecePct[key] = pc0 * share(amts[i]);
                    if (c0 != null) pieceCol[key] = c0 * share(amts[i]);
                });
            });
            const pieceDest = {}, pieceAmt = {};
            pieces.forEach(pc => { pieceDest[pc.key] = pc.own || monthDest(pc.A); pieceAmt[pc.key] = pc.amt; });
            pieces.forEach(pc => {
                const po = pOvr[pc.key] || {};
                tgtEdit.push({ a: pc.key, grp: pc.A, cur: pieceDest[pc.key], auto: autoT[pc.A] || lpShiftYM(pc.A, P.trMonths), keyed: !!pc.own, cy: pc.cy,
                    scur: ((P.tgtSales || {})[k] || {})[pc.key] || lpShiftYM(pieceDest[pc.key], -1), sauto: lpShiftYM(autoT[pc.A] || lpShiftYM(pc.A, P.trMonths), -1), skeyed: !!((P.tgtSales || {})[k] || {})[pc.key],
                    tr: piecePct[pc.key] != null ? piecePct[pc.key] : null, trAuto: cyAuto.pctP[pc.key] != null ? cyAuto.pctP[pc.key] : null, trKeyed: po.tr != null,
                    sales: pieceCol[pc.key] != null ? pieceCol[pc.key] : null, salesAuto: cyAuto.colP[pc.key] != null ? cyAuto.colP[pc.key] : null, salesKeyed: po.sales != null,
                    part: pc.part != null ? pc.part : null, batches: [{ batch: pc.b, qty: pc.amt }] });
            });
            const srcOf = {};
            pieces.forEach(pc => { (srcOf[pieceDest[pc.key]] = srcOf[pieceDest[pc.key]] || []).push(pc.key); });
            // A sales target sits one month before its transplant target (the fixed chain).
            // Sales are independent of transplant (the office): a batch's sales month is its own, kept in P.tgtSales;
            // until it is moved it is the month before its transplant target.
            const ownS = (P.tgtSales || {})[k] || {};
            const salesOfSrc = key => ownS[key] || lpShiftYM(pieceDest[key], -1);
            const salesSrc = ym => pieces.filter(pc => salesOfSrc(pc.key) === ym).map(pc => pc.key);
            // EARLY / LATE for sales (the office): the first actual sale of a cycle is compared with the
            // SALES TARGET cell that its first batch sits in (moved or automatic), not with a fixed month.
            cyc.forEach(cy => {
                if (!cy.first) return;
                const bks = new Set(cy.bs.map(b => lpBatchKey(b.batch)));
                const firsts = pieces.filter(pc => bks.has(pc.b) && pc.A === cy.start).map(pc => salesOfSrc(pc.key)).sort();
                if (!firsts.length) return;
                salesLag[cy.first] = { lag: mDiff(firsts[0], cy.first), from: firsts[0] };
            });
            const trLanded = (b, ym) => pieces.filter(pc => pc.b === b && pieceDest[pc.key] === ym).reduce((a, pc) => a + pc.amt, 0);
            const salesLanded = (b, ym) => pieces.filter(pc => pc.b === b && salesOfSrc(pc.key) === ym).reduce((a, pc) => a + pc.amt, 0);
            const srcs = ym => (srcOf[ym] || []).slice().sort();
            const months = [];
            for (let m = 1; m <= 12; m++) {
                const ym = year + '-' + String(m).padStart(2, '0');
                // The hover lists the round by batch (the office), each batch 3rd culled or not.
                const col = c(ym), rd = col > 0 ? lpRound(fills, SB[k], ym) : { cum: 0, older: 0, mine: 0, olderB: [], batches: [] }, cum = rd.cum;
                // From Plots & cycles (the office: "你要去plot and cycle那边拿资料"): each
                // batch transplanted after calibration and its 3rd culling there.
                const pb = {}; (p.batches || []).forEach(b => { pb[lpBatchKey(b.batch)] = b; });
                // A batch of the round counts in this month's sold percentage only once it is part of
                // the sales (it is in this month's sales target, or it has sold something so far). A
                // batch planted later in the round that has not sold yet is left out (the office: 底下算法加入了batch 241 算法不对).
                const srcSet = new Set(Object.keys(fills).filter(b => salesLanded(b, ym) > 0));
                const sellingSet = new Set(Object.keys(SB[k] || {}).filter(b => Object.keys(SB[k][b] || {}).some(m => m <= ym && SB[k][b][m] > 0)));
                // Every batch of this sales-target cell is listed, whatever round it is in (the office:
                // the 90% target holds 228 and 229, so both show). Batches of the round are kept as before.
                // The actual cell of a month is the sales-target group whose batches sold in this month (the
                // office: 2%, sold in May on a target set in February, lists 228 and 229 both). It shows the
                // group's cumulative sales over the group's transplant.
                const tgtOfB = b => { const pc = pieces.find(p => p.b === b); return pc ? salesOfSrc(pc.key) : null; };
                const grpCount = {}; Object.keys(SB[k] || {}).forEach(b => { const q = (SB[k][b] || {})[ym] || 0; const g = q > 0 ? tgtOfB(b) : null; if (g) grpCount[g] = (grpCount[g] || 0) + q; });
                const grpYm = Object.keys(grpCount).sort((x, y) => grpCount[y] - grpCount[x])[0];
                // A batch culled in an EARLIER month is out of every later cell, its own group included.
                const culledBeforeG = b => { const bb = pb[b] || {}; return !!bb.c3Has && !!bb.c3Date && String(bb.c3Date).slice(0, 7) < ym; };
                const grpB = grpYm ? Object.keys(fills).filter(b => tgtOfB(b) === grpYm && !culledBeforeG(b)) : [];
                const sumSold = b => Object.keys((SB[k] || {})[b] || {}).filter(m => m <= ym).reduce((a, m) => a + (Number(SB[k][b][m]) || 0), 0);
                // A batch that is not yet 3rd culled stays in the cells after its own: it is carried into every
                // later cell until its culling (the office: 234 and 237 not culled go down to the next month).
                const isCulledBy = b => { const bb = pb[b] || {}; return !!bb.c3Has && !!bb.c3Date && String(bb.c3Date).slice(0, 7) <= ym; };
                const grpSetB = new Set(grpB);
                // Culled in an EARLIER month stops the carry; a culling in this month still counts in this month.
                const culledBefore = b => { const bb = pb[b] || {}; return !!bb.c3Has && !!bb.c3Date && String(bb.c3Date).slice(0, 7) < ym; };
                const carryB = Object.keys(fills).filter(b => { const g = tgtOfB(b); return g && !grpSetB.has(b) && !culledBefore(b) && sumSold(b) > 0; });
                const listB = grpB.concat(carryB);
                const grpCumV = listB.reduce((a, b) => a + sumSold(b), 0), grpMineV = listB.reduce((a, b) => a + ((((SB[k] || {})[b] || {})[ym]) || 0), 0);
                // The percentage is over the group's SALES TARGET, times the target % of its month (the office:
                // 400 of 530 target = 75%, of the 7% target = 5.25%). Transplant is only the base of the target.
                const grpTgtAmt = grpB.reduce((a, b) => a + salesLanded(b, grpYm) * P.colPct / 100, 0);
                const grpTgtPct = grpYm ? pieces.filter(pc => salesOfSrc(pc.key) === grpYm && cyPct.colP[pc.key] != null).reduce((a, pc) => a + cyPct.colP[pc.key], 0) : 0;
                const srcBatches = listB.map(b => ({ batch: b, sold: sumSold(b), total: Object.values(fills[b] || {}).reduce((a, q) => a + (Number(q) || 0), 0) }));
                const extraBatches = [];
                const colBatches = srcBatches.concat(extraBatches).map(x => { const m = pb[x.batch] || {};
                    /* Culled AS AT THIS MONTH (the office: "那时候sales还没结束哪里来的
                       culled?"): only once the card 3rd culling date has come. */
                    const cd = String(m.c3Date || m.c3Sort || '');
                    // A transfer counts in the month the batch was CULLED, whatever day it
                    // was keyed (the office: "transfer的batch就放在culled的那个月").
                    const xf = cd && cd.slice(0, 7) <= ym ? Object.keys(m.xferByMonth || {}).reduce((a, k) => a + (Number(m.xferByMonth[k]) || 0), 0) : 0;
                    return Object.assign({}, x, { culled: !!m.c3Has && !!cd && cd.slice(0, 7) <= ym, c3: Number(m.c3Qty) || 0, xfer: xf, tAdj: m.tAdj != null ? Number(m.tAdj) || 0 : x.total,
                        /* This month's sales target for this batch: what it put in over the sales-source months, times the sales % (the office: 5,634 transplanted, target 5,071). */
                        /* THIS ROUND'S transplant: what went in over the months this round's sales target comes from (237 reads 475, not its 1,182 over every month). A batch with no such month, sold but not in this target, keeps its whole transplant rather than reading 0. */
                        tr: (() => { const v = salesLanded(x.batch, ym); return v > 0 ? v : (Number(x.total) || 0); })(),
                        target: Math.round((() => { const v = salesLanded(x.batch, ym); return v > 0 ? v : (Number(x.total) || 0); })() * P.colPct / 100), colPct: P.colPct }); });
                /* THE PART OF ITS CYCLE THIS ROUND IS (the office: a plot sold in two parts,
                   targets 53% and 37%, reads 59 and 41 -- "除9x10"). The sales targets of
                   the months the round went in, over colPct: 100 for a cycle sold in one
                   go. The cell and the balance hover are both read as a share of it. */
                const trPlanOf = m => pieces.filter(pc => pieceDest[pc.key] === m).reduce((a, pc) => a + pc.amt, 0);
                const splitTgt = m => { const ps = pieces.filter(pc => pieceDest[pc.key] === m), q = ps.reduce((a, pc) => a + pc.amt, 0); if (!(q > 0)) return lpTrTargetPct(0, cap, P); return lpTrTargetPct(q, cap, P, ps.reduce((a, pc) => a + (Number(piecePct[pc.key]) || 0), 0), null); };
                const trTgtOf = m => hasSplit ? splitTgt(m) : (list => { const r = list.map(pm => lpTrTargetPct(tgtMonths(pm).reduce((a, m2) => a + t(m2), 0), cap, P, cyPct.pctP[pm], cyPct.tgtP[pm])).filter(x => x.pct != null || x.show);
                        if (!list.length) return lpTrTargetPct(0, cap, P);
                        if (r.length <= 1) return r[0] || lpTrTargetPct(0, cap, P);
                        return { show: r.some(x => x.show), pct: r.reduce((a, x) => a + (Number(x.pct) || 0), 0) }; })(srcs(m));
                const colPart = (() => { const bset = new Set((rd.batches || []).map(x => x.batch)); const sum = pieces.filter(pc => bset.has(pc.b)).reduce((a, pc) => a + (Number(pieceCol[pc.key]) || 0), 0);
                    return sum > 0 && P.colPct > 0 ? Math.min(100, sum / P.colPct * 100) : 100; })();
                months.push({ ym, future: !!todayYM && ym > todayYM, col, colCum: grpCumV, colPart, colOlder: rd.older, colOlderB: rd.olderB, colMine: grpMineV, colBatches,
                    // Over what THIS ROUND put in, not the max capacity (the office, over U1 230:
                    // "1,693 ÷ 2,080 = 81%"); a round with no went-in figure keeps the capacity.
                    // The sold percentage is sold over THIS MONTH'S SALES TARGET: the planned quantity the
                    // sales target shows (colPlanB, the office: 103 / 551). With no sales target this
                    // month it falls back to what the round put in.
                    /* Sold % = sold over the transplant qty of the same batches, rounded down (the 225 table: 2,578 of 2,970 = 86%). */ colPct: (() => { const ns = colBatches.reduce((a, b) => a + (Number(b.sold) || 0), 0), nt = colBatches.reduce((a, b) => a + (Number(b.tr) || 0), 0); if (nt > 0 && ns > 0) return Math.floor(ns / nt * 100); return null; })() ?? (cum > 0 ? ((pl => pl > 0 ? Math.floor(cum / pl * 100) : (rt => rt > 0 ? Math.floor(cum / rt * 100) : (cap > 0 ? Math.floor(cum / cap * 100) : null))((rd.batches || []).reduce((a, x) => a + (Number(x.total) || 0), 0)))(Object.keys(fills).reduce((a, b) => a + Math.round(salesLanded(b, ym) * P.colPct / 100), 0))) : null),
                    colPlan: Math.round(salesSrc(ym).reduce((a, m) => a + t(m), 0) * P.colPct / 100),
                    // The batches each target is made of, for the hover (the office:
                    // "target也是一样写法 batch xxx: xxxx").
                    colPlanB: Object.keys(fills).map(b => ({ batch: b, qty: Math.round(salesLanded(b, ym) * P.colPct / 100) })).filter(x => x.qty > 0),
                    trPieces: pieces.filter(pc => pieceDest[pc.key] === ym).map(pc => ({ key: pc.key, batch: pc.b, qty: pc.amt, part: pc.part != null ? pc.part : null, pct: piecePct[pc.key] != null ? piecePct[pc.key] : null })),
                    salesPieces: pieces.filter(pc => salesOfSrc(pc.key) === ym).map(pc => ({ key: pc.key, batch: pc.b, qty: pc.amt, pct: pieceCol[pc.key] != null ? pieceCol[pc.key] : null })),
                    trPlanB: Object.keys(fills).map(b => ({ batch: b, qty: trLanded(b, ym) })).filter(x => x.qty > 0),
                    // The sales target %, the cycle split of colPct (lpCycleTrPct col).
                    colTarget: (() => { /* Every batch whose sales land in this column adds up (the office: 23% + 67% = 90%). */ const pms = pieces.map(pc => pc.key).filter(pm => salesOfSrc(pm) === ym && cyPct.colP[pm] != null); const src = pms.length ? pms : [lpShiftYM(ym, -P.colMonths)], vals = src.filter(sm => cyPct.colP[sm] != null); if (!vals.length) return null; const raw = vals.reduce((a, sm) => a + cyPct.colP[sm], 0), allHid = vals.every(sm => cyPct.hid[sm]); return { pct: allHid ? Math.max(1, Math.round(raw)) : raw, show: !allHid || !!P.trShowSmall }; })(),
                    tr: t(ym), trPlan: trPlanOf(ym),
                    trB: Object.keys(fills).filter(b => (fills[b][ym] || 0) > 0).map(b => ({ batch: b, qty: fills[b][ym] })),
                    // ACTUAL transplanted is the one figure read against the plot maximum
                    // capacity (the office: "跟 max capacity 比的只有actual transplant");
                    // every TARGET is the share of its cycle.
                    trPct: cap > 0 && t(ym) > 0 ? (q => q >= (P.trActualFull != null && P.trActualFull !== '' ? Number(P.trActualFull) || 0 : 92) ? 100 : q)(Math.max(1, Math.round(t(ym) / cap * 100))) : null,  // 92% or more reads 100% (the office: 'actual transplant 92%以上都算满 我们主要是看有没有on time')  // ROUNDED, never floored: 3,168 of 12,275 is 25.8, read 26 (the office: 'B11本来26')
                    trOwn: pieces.some(pc => pc.A === ym), trHide: !!cyPct.hid[ym] && !P.trShowSmall,
                    trTarget: trTgtOf(ym),
                    salesLag: salesLag[ym] || null, trLag: trLag[ym] || null });
            }
            /* CYCLES IN THE YEAR, for the printed version (the office: "种了一次就是1
               卖了一次就是1 两次就是2"): how many cycles were transplanted in the
               year, and how many cycles sold in it. */
            const y = String(year);
            const cycTr = cyc.filter(cy => cy.start.slice(0, 4) === y).length;
            const cycSales = cyc.filter(cy => cy.soldY.has(y)).length;
            return { plot: p.plot, key: k, cap, months, cycTr, cycSales, tgtEdit };
        });
    }
    function lpYears(model) {
        const ys = new Set();
        model.groups.forEach(g => g.plots.forEach(p => p.batches.forEach(b => Object.keys(b.tByMonth).forEach(k => ys.add(k.slice(0, 4))))));
        return [...ys].filter(y => /^\d{4}$/.test(y)).sort();
    }
    function buildPlotHistory(plots, rows) {
        const nurOfPlot = new Map();
        (plots || []).forEach(p => {
            if (lpIsReplant(p.plot_name)) return;
            const n = lpNurKey(p.nursery_name);
            nurOfPlot.set(lpPlotKey(p.plot_name), { name: p.plot_name, nursery: NURSERY_ORDER.includes(n) ? n : 'OTHER' });
        });
        const byPlot = new Map();
        const plotOf = (r) => {
            const k = lpPlotKey(r.plot_name);
            if (!byPlot.has(k)) {
                const known = nurOfPlot.get(k);
                byPlot.set(k, { name: known ? known.name : r.plot_name, nursery: known ? known.nursery : 'OTHER', batches: new Map(), cards: {} });
            }
            return byPlot.get(k);
        };
        const batchOf = (plot, r) => {
            const b = String(r.batch_name || '—');
            if (!plot.batches.has(b)) plot.batches.set(b, { batch: b, tRows: [], adjRows: [], c2Rows: [], c3Rows: [], xfer: {} });
            return plot.batches.get(b);
        };
        /* A 3rd-culling TRANSFER is filed under the plot it went TO (a -R plot);
           the plot it came FROM is in the remark ("From: [B1|main]"). Kept apart
           and laid on the source batch after, so a transfer never makes a batch
           of its own. */
        const xfers = [];
        (rows || []).forEach(r => {
            const t = r.transaction_type;
            if (t === 'Cull3_Transfer') {
                const fm = String(r.remark || '').match(/From:\s*\[([^|\]]+)/);
                if (fm && !lpIsReplant(fm[1])) xfers.push({ plot: lpPlotKey(fm[1]), batch: String(r.batch_name || '—'), qty: Number(r.quantity_change) || 0,
                    ym: String(r.transaction_date || (String(r.remark || '').match(/Date:\s*(\d{4}-\d{2})/) || [])[1] || r.created_at || '').slice(0, 7) });
                return;
            }
            if (lpIsReplant(r.plot_name)) return;
            if (t === 'Transplanted') batchOf(plotOf(r), r).tRows.push(r);
            else if (lpIsApprovedTransplantCal(r)) batchOf(plotOf(r), r).adjRows.push(r);
            else if (t === '2nd_Culling') batchOf(plotOf(r), r).c2Rows.push(r);
            else if (t === '3rd_Culling') batchOf(plotOf(r), r).c3Rows.push(r);
            else if (t === 'Transplant_Card') {
                /* The Tab 3 card: one plot on one day, its drone count in the
                   remark (DroneQty:), newest save wins, as Tab 3 reads it. */
                const rem = String(r.remark || '');
                const dm = rem.match(/Date:\s*(\d{4}-\d{2}-\d{2})/);
                const day = dm ? dm[1] : String(r.transaction_date || '').slice(0, 10);
                if (!day) return;
                const pl = plotOf(r), cur = pl.cards[day];
                const at = String(r.created_at || '');
                if (cur && cur.at > at) return;
                const q = rem.match(/DroneQty:(\d+)/);
                pl.cards[day] = { at, drone: q ? Number(q[1]) : null };
            }
        });
        // Each transfer onto the batch it came out of, if that plot holds it.
        xfers.forEach(x => { const pl = byPlot.get(x.plot), b = pl && pl.batches.get(x.batch); if (b && x.ym) b.xfer[x.ym] = (b.xfer[x.ym] || 0) + x.qty; });
        // A plot in Seedling Stock with nothing recorded still gets a row, so an empty plot shows as empty.
        nurOfPlot.forEach((v, k) => { if (!byPlot.has(k) && v.nursery !== 'OTHER') byPlot.set(k, { name: v.name, nursery: v.nursery, batches: new Map(), cards: {} }); });

        const sum = (xs, f) => xs.reduce((a, r) => a + (Number(f(r)) || 0), 0);
        const out = NURSERY_ORDER.map(key => {
            const list = [...byPlot.values()].filter(p => p.nursery === key).sort((a, b) => lpNatural(a.name, b.name));
            return { key, label: NURSERY_LABEL[key], plots: list.map(p => {
                const batches = [...p.batches.values()].map(b => {
                    const tQty = sum(b.tRows, r => r.quantity_change);
                    const adj = sum(b.adjRows, r => r.quantity_change);
                    const tDate = lpEarliest(b.tRows.map(lpTransplantDay));
                    // Each transplant row lands in the month it was done; an approved
                    // calibration corrects the transplant, so it lands with it.
                    const tByMonth = {};
                    b.tRows.forEach(r => {
                        const ym = String(lpTransplantDay(r) || '').slice(0, 7);
                        if (ym) tByMonth[ym] = (tByMonth[ym] || 0) + (Number(r.quantity_change) || 0);
                    });
                    if (adj && tDate) tByMonth[tDate.slice(0, 7)] = (tByMonth[tDate.slice(0, 7)] || 0) + adj;
                    // Each day this batch went into the plot, the census of that day; an
                    // approved calibration sits on the first day, as the office sheet has it.
                    const tDays = {};
                    b.tRows.forEach(r => {
                        const d = lpTransplantDay(r) || '';
                        const e = tDays[d] || (tDays[d] = { day: d, qty: 0, at: '' });
                        e.qty += Number(r.quantity_change) || 0;
                        if (String(r.created_at || '') > e.at) e.at = String(r.created_at || '');
                    });
                    if (adj && tDays[tDate || '']) tDays[tDate || ''].qty += adj;
                    const c2 = lpCullFigure(b.c2Rows, true, b.tRows.length), c3 = lpCullFigure(b.c3Rows, false, b.tRows.length);
                    return {
                        batch: b.batch,
                        tDate, tByMonth, tDays: Object.values(tDays).sort((x, y) => x.day.localeCompare(y.day)),
                        tQty, adj, tAdj: tQty + adj,
                        c2Date: c2.day, c2Qty: c2.qty, c2Alive: c2.alive, c2Has: c2.rows > 0,
                        c3Date: c3.day, c3Sort: c3.sortDay, c3Qty: c3.qty, c3Map: c3.map, c3Has: c3.rows > 0, c3Note: c3.note, c3Sessions: c3.sessions, xferByMonth: b.xfer || {},
                    };
                }).sort((x, y) => (lpBatchDay(x) || '9999').localeCompare(lpBatchDay(y) || '9999') || lpNatural(x.batch, y.batch));
                return {
                    plot: p.name, nursery: p.nursery, batches, cycles: lpCycles(batches), cards: p.cards || {},
                    tAdj: batches.reduce((a, b) => a + b.tAdj, 0),
                    c2: batches.reduce((a, b) => a + b.c2Qty, 0),
                    c3: batches.reduce((a, b) => a + b.c3Qty, 0),
                };
            }) };
        }).filter(g => g.plots.length || g.key !== 'OTHER');
        return { groups: out };
    }
    /* THE PUSINGAN GRID, drawn the same on Life of Plot and on the Nursery
       Dashboard Site Audit (the office: "site audit dashboard 那边也要同步和这个
       一样"). rows: lpRotation. Each plot is two rows, Target and Actual. */
    function lpRotationGridHtml(rows, opt) {
        const year = opt.year, todayYM = opt.todayYM, set = opt.set || {};
        const fmt = n => Number(n || 0).toLocaleString('en-MY');
        const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        /* The months come off the rows, so several years side by side scroll as
           one strip (Life of Plot); one year is the twelve it always was. The
           year is named over each January when there is more than one. */
        const yms = rows.length ? rows[0].months.map(x => x.ym) : MON.map((m, i) => year + '-' + String(i + 1).padStart(2, '0'));
        const multi = new Set(yms.map(ym => ym.slice(0, 4))).size > 1;
        /* Every item is PLACED (grid-area), so a band can sit behind a plot's two
           rows: every second plot is a lighter purple band behind white cells
           (the office: "背景就原本紫色 下一行 更浅一点的紫色"). The bands go at the
           end, so the cells keep their order for anybody reading them in turn. */
        const ga = (r, c, rs) => ` style="grid-area:${r}/${c}${rs ? '/span ' + rs : ''}"`;
        let bands = '';
        let h = `<div class="lp-rot-stk a" style="grid-area:1/1/span 1/span 2"></div><div class="lp-rot-stk b"${ga(1, 2)}></div>` + yms.map((ym, mi) => {
            const m = lpMonName(+ym.slice(5, 7) - 1);
            return `<div class="lp-rot-mh${ym === todayYM ? ' now' : ''}${multi && ym.endsWith('-01') ? ' jan' : ''}" data-ym="${ym}"${ga(1, 3 + mi)}>${multi && ym.endsWith('-01') ? `<small>${ym.slice(0, 4)}</small>` : multi ? '<small>&nbsp;</small>' : ''}${m}</div>`;
        }).join('');
        /* Each plot is two rows, the office: Target (sales target over transplant
           target) and Actual (sales so far this round over transplanted). */
        let nextRow = 2;
        const RS = rows.map(r => { const at = nextRow; nextRow += 2; return at; });
        rows.forEach((r, ri) => {
            /* Every second plot a shade darker, as the reports do, but only a touch
               (the office: "B1 浅 B2深 但是色差一点点就好"). */
            const z = ri % 2 ? ' dk' : '', R = RS[ri];
            // Spanned by COUNT, never to -1: Life of Plot lays several years in one
            // strip, past the twelve explicit columns, and -1 stops at the twelfth
            // (the office: "浅紫色怎么一半一半的").
            if (z) bands += `<div class="lp-rot-band" style="grid-area:${R}/1/span 2/span ${2 + yms.length}" aria-hidden="true"></div>`;
            /* "我们prefer看percentage": every figure is a % of the plot capacity,
               large, with the number small beside it. Sales actual is this round
               so far; transplant is the month own. No capacity keyed: the number. */
            const pctOf = v => r.cap > 0 ? Math.floor(v / r.cap * 100) : null;
            // "完全只看percentage 把号码全部拿掉": the % alone; the number is in the
            // hover. A plot with no capacity keyed has no % to give, so its number.
            // No icon (the office: "把icon removed"): the colour says sales or
            // transplant, and lpRotLegendHtml says which colour is which.
            const fig = (v, pct) => `<b>${pct != null ? pct + '%' : fmt(v)}</b>`;
            const ymP = v => lpMonName(+v.slice(5, 7) - 1) + ' ' + v.slice(0, 4);
            /* Target editing (the office: 一按铅笔 整排target都unlock 可以随意drag). The pencil
               is left of the label; while this plot is in edit mode its target cells can be
               dragged onto another month, and a click opens the percentages for it. */
            const esc = v => String(v).replace(/"/g, '&quot;');
            const editOn = !!opt.editable && opt.editPlot === r.plot;
            // A month is drawn as draggable when a transplant lands in it OR a sales target was moved into it.
            const tgtHere = new Set((r.tgtEdit || []).flatMap(q => [q.cur, q.scur]));
            const pencil = opt.editable ? `<button type="button" class="lp-tgt-pencil${editOn ? ' on' : ''}" data-tgt-pencil="${esc(r.plot)}" title="${editOn ? 'Done editing targets' : 'Edit targets'}" aria-label="${editOn ? 'Done editing targets' : 'Edit targets'}"><svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75L3 17.25zM20.7 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" fill="currentColor"/></svg></button>` : '';
            const undo = editOn && opt.undoCount > 0 ? `<button type="button" class="lp-tgt-undo" data-tgt-undo title="Undo the last target change" aria-label="Undo the last target change"><svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : '';
            let tg = `<div class="lp-rot-rl lp-rot-stk b lp-rot-top${z}"${ga(R, 2)}>${pencil}${lpT('Target')}${undo}</div>`, ac = `<div class="lp-rot-rl lp-rot-stk b${z}"${ga(R + 1, 2)}>${lpT('Actual')}</div>`;
            r.months.forEach((x, mi) => {
                const fut = x.future ? ' fut' : '';
                /* opt.actualTo (a YYYY-MM): the Actual row stops there and the
                   Target row runs on (the office: "如果我选11月就actual部分就show到
                   11月 但是target可以到12月"). */
                const cut = opt.actualTo && x.ym > opt.actualTo;
                /* The Target hover, the office: the same shape as the Actual one, one
                   line a batch with its quantity under each target. */
                const sPct = r.cap > 0 && x.colPlan > 0 ? (x.colTarget ? x.colTarget.pct : pctOf(x.colPlan)) : null;
                const tPct = r.cap > 0 && x.trPlan > 0 ? (x.trTarget && x.trTarget.pct != null ? x.trTarget.pct : pctOf(x.trPlan)) : null;
                /* Each line carries its OWN hover (the office: "我鼠标放在jualan部分就
                   show jualan的资料"): the sales line the sales, the transplant line the
                   transplant. The cell itself carries one only when no line is drawn. */
                const tipTS = x.colPlan > 0 ? [`Sales target${sPct != null ? ' ' + sPct + '%' : ''}${x.colTarget && !x.colTarget.show ? ' (small month, not shown)' : ''}:`].concat((x.colPlanB || []).map(b => `Batch ${b.batch}: ${fmt(b.qty)}`)).join('&#10;') : '';
                // The transplant target is the total alone (the office: "transplant
                // target: xxxx (total 号码就好)").
                const tipTT = x.trPlan > 0 ? `Transplant target: ${fmt(x.trPlan)}${x.trTarget && !x.trTarget.show ? ' (small month, not shown)' : ''}` : '';
                // A sales target moved into a small month is shown, or it could not be seen or dragged again.
                const salesMoved = (r.tgtEdit || []).some(q => q.scur === x.ym && q.skeyed);
                const tS = x.colPlan > 0 && (!x.colTarget || x.colTarget.show || salesMoved), tT = x.trPlan > 0 && (!x.trTarget || x.trTarget.show);
                const tipT = !tS && !tT ? [tipTS, tipTT].filter(Boolean).join('&#10;') : '';
                const tipT2 = tipT;
                const tLine0 = tT ? `<span class="ln t"${editOn ? '' : ` title="${tipTT}"`}>${fig(x.trPlan, x.trTarget && x.trTarget.pct != null ? x.trTarget.pct : pctOf(x.trPlan), '🌱')}</span>` : '';
                // In edit mode each batch is its own draggable chip (the office: 格子里要把两个批次分开, 我才能拖动各个批次).
                // split the cell into two parts, sales on top and transplant below; otherwise the chips share one part.
                const movable = editOn && (tgtHere.has(x.ym) || tgtHere.has(lpShiftYM(x.ym, 1)));
                const drag = editOn ? ` tgt-edit${movable ? ' tgt-can' : ''}${(tS || tT) ? ' tgt-has' : ''}" data-tgt-drop="1" data-tgt-plot="${esc(r.plot)}" data-tgt-ym="${x.ym}"${movable ? ' draggable="true"' : ''}` : '"';
                tg += `<div class="lp-rot-cc tgt lp-rot-top${fut}${z}${tS && tT ? ' two' : ''}${drag}${ga(R, 3 + mi)}${tipT2 && !editOn ? ` title="${tipT2}"` : ''}>${tS ? `<span class="ln s"${editOn ? '' : ` title="${tipTS}"`}>${fig(x.colPlan, x.colTarget ? x.colTarget.pct : pctOf(x.colPlan), '$')}</span>` : ''}${tLine0}</div>`;
                /* The Actual hover, the office: one line a batch, sold so far over what
                   went in, then the balance, culled or still selling. */
                const bl = x.colBatches || [];
                /* THE ACTUAL HOVER IS A SMALL TABLE (the office laid it out: batch,
                   sold / put in, a total that is the cell own figure, then where the
                   seedlings went). Plain text with &#9; between cells and &#10;
                   between lines, so a caller still reading the title gets words;
                   lpRtipHtml draws it as a table. A "—" line is the rule over the
                   total; {s} {c} {x} are the coloured dots. */
                const tipAS = bl.length ? (() => {
                    const tot = bl.reduce((a, b) => a + b.total, 0), sd = bl.reduce((a, b) => a + b.sold, 0), bal = Math.max(0, tot - sd);
                    const L = ['Batch&#9;Transplant qty&#9;Actual sales&#9;{span}Sold percentage']
                        .concat(bl.map(b => `${b.batch}&#9;${fmt(b.tr)}&#9;${fmt(b.sold)}&#9;`))
                        .concat(['—', `Total&#9;${fmt(bl.reduce((a, b) => a + b.tr, 0))}&#9;${fmt(sd)}&#9;${x.colPct != null ? x.colPct + '%' : ''}`]);
                    if (!bl.every(b => b.culled)) return L.concat(['sales ongoing in following month']).join('&#10;');
                    /* The culled figure and rate are the Plots & cycles card own: its
                       3rd culling over its transplanted this cycle (B11 3,062, 25.26%). */
                    const ta = bl.reduce((a, b) => a + b.tAdj, 0), c3 = bl.reduce((a, b) => a + b.c3, 0);
                    const pc = v => ta > 0 ? (v / ta * 100).toFixed(2) : '0.00';  // a share of what THIS ROUND put in (the office: 17%, not 4% of the part)
                    // What went to a -R plot at the 3rd culling (the office: "transfer也要写").
                    const xf = bl.reduce((a, b) => a + (b.xfer || 0), 0);
                    return L.concat(['', 'Where they went', `{s}Sold&#9;${fmt(sd)}&#9;${pc(sd)}%`, `{c}Culled&#9;${fmt(c3)}&#9;${pc(c3)}%`])
                        .concat(xf > 0 ? [`{x}Transferred to -R&#9;${fmt(xf)}&#9;${pc(xf)}%`] : [])
                        // and a total under them (the office: "最底下加一个 total 100%"), worked out, never written as 100
                        .concat(['—', `Total&#9;${fmt(sd + c3 + xf)}&#9;${pc(sd + c3 + xf)}%`]).join('&#10;');
                })() : '';
                const tipASx = [tipAS].concat(x.colOlder ? [`${fmt(x.colOlder)} of an earlier round (${(x.colOlderB || []).join(', ')}), not counted`] : []).filter(Boolean).join('&#10;');
                // "transplanted: / batch xxx: xxxx": one line a batch that went in.
                const tipAT = x.tr > 0 ? [`Transplanted${x.trHide ? ' (small month, not shown)' : ''}:`].concat((x.trB || []).map(b => `Batch ${b.batch}: ${fmt(b.qty)}`)).join('&#10;') : '';
                // A month that sold only the round before is not drawn (the office:
                // "只需要show plan和cumulative的").
                // ONE colour for sales, never light to dark (the office: "sales我也不要
                // 浅到深 固定一个颜色就好").
                // A month with no batch of its own sales target has no actual figure (the office: B11 Aug has nothing).
                const sl = x.colMine > 0 && (x.colBatches || []).length ? `<span class="ln s s1" title="${tipASx}">${fig(x.colCum, x.colPct, '$')}</span>` : '';
                const tl = x.tr > 0 && !x.trHide ? `<span class="ln t t1" title="${tipAT}">${fig(x.tr, x.trPct != null ? x.trPct : pctOf(x.tr), '🌱')}</span>` : '';
                const tipA = !sl && !tl ? [x.col > 0 ? tipASx : '', tipAT].filter(Boolean).join('&#10;') : '';
                /* Fast or slow against the Settings months, under the figure it is about. */
                const lagTag = (L, what, due) => {
                    if (!L) return '';
                    const n = Math.abs(L.lag), mo = n + ' ' + lpT('mo');
                    const word = L.lag > 0 ? mo + ' ' + lpT('late') : L.lag < 0 ? mo + ' ' + lpT('early') : lpT('on time');
                    if (L.dueS) { const w = L.dueS === L.dueE ? L.dueS : L.dueS + ' to ' + L.dueE;
                        return `<span class="lag ${L.lag > 0 ? 'late' : L.lag < 0 ? 'early' : 'ok'}" title="${what}: target ${w}, ${L.lag > 0 ? n + ' month' + (n > 1 ? 's' : '') + ' late' : L.lag < 0 ? n + ' month' + (n > 1 ? 's' : '') + ' early' : 'on time'}">${word}</span>`; }
                    const tip = `${what}: sales target ${L.from}, ${L.lag > 0 ? n + ' month' + (n > 1 ? 's' : '') + ' later' : L.lag < 0 ? n + ' month' + (n > 1 ? 's' : '') + ' earlier' : 'on time'}`;
                    return `<span class="lag ${L.lag > 0 ? 'late' : L.lag < 0 ? 'early' : 'ok'}" title="${tip}">${word}</span>`;
                };
                // Each tag sits right under the figure it is about.
                const sLag = x.colMine > 0 ? lagTag(x.salesLag, 'First sale of the cycle', set.colMonths || 9) : '';
                const tLag = x.tr > 0 ? lagTag(x.trLag, 'Next cycle transplanted', set.trMonths || 10) : '';
                if (cut) { ac += `<div class="lp-rot-cc act fut${z}"${ga(R + 1, 3 + mi)}></div>`; return; }
                ac += `<div class="lp-rot-cc act${fut}${z}${sl && tl ? ' two' : ''}"${ga(R + 1, 3 + mi)}${tipA ? ` title="${tipA}"` : ''}><span class="slot top">${sl}${sLag ? `<span class="lags">${sLag}</span>` : ''}</span><span class="slot bot">${tl}${tLag ? `<span class="lags">${tLag}</span>` : ''}</span></div>`;
            });
            h += `<div class="lp-rot-plot two lp-rot-stk a${z}" style="grid-area:${R}/1/span 2/span 2"><b>${r.plot}</b></div>` + tg + ac;
        });
        /* NO HOVER on the grid (the office: "hover出现的太慢了", "我不要hover了"):
           a figure that has more to say LIFTS under the mouse so it reads as a
           button, and a CLICK opens what the hover used to say ("鼠标动到它的时候
           稍微立体一点 让人家知道可以按 然后按下去才显现"). The text moves from
           title to data-rtip; opt.hover keeps the old title for a caller that asks. */
        return opt.hover ? h + bands : (h + bands).replace(/ title="([^"]*)"/g, ' data-rtip="$1"');
    }
    const LP_ROT_CSS = `.lp-rot-grid { display:grid; grid-template-columns:64px 56px repeat(12, minmax(66px,1fr)); gap:5px; min-width:1020px; font-variant-numeric:tabular-nums; }
.lp-rot-plot.two { grid-row:span 2; margin-top:10px; align-self:stretch; display:flex; align-items:center; }
.lp-rot-rl { position:relative; align-self:center; font-size:10px; font-weight:800; color:#8a7a68; text-transform:uppercase; letter-spacing:.05em; }
.lp-rot-cc { min-height:44px; border:1px solid #e1cce4; border-radius:8px; background:#fff; display:flex; flex-direction:column; justify-content:center; gap:2px; padding:3px 4px; font-size:11.5px; }
/* Target dashed and Actual solid must read apart at a glance (the office:
   "target and actual 的实线虚线对比不明显", then "虚线粗一点"): 3px dashed. A thick dotted line was tried and taken back ("虚线太粗了"). */
.lp-rot-cc.tgt { border:3px dashed #a8896a; }
.lp-rot-cc.act { border-color:#d3b9d8; }
.lp-rot-cc.fut { background:#eee4ef; border-color:#eee4ef; }
.lp-rot-cc .ln { display:block; text-align:center; border-radius:5px; line-height:1.35; }
/* A Target figure is an OUTLINED figure (the office handed over the look:
   black on an orange outline for sales, white on a green outline for
   transplant). paint-order keeps the stroke behind the letters. */
/* ...and then the office: the Target figure is written EXACTLY as the Actual one,
   the same bar and the same type, with its orange or green at 30%. */
.lp-rot-cc.tgt .ln { font-weight:800; }
.lp-rot-cc.tgt .ln.s { background:rgba(221,160,75,.3); color:#111; }
.lp-rot-cc.tgt .ln.t { background:rgba(148,192,0,.3); color:#111; }
.lp-rot-cc.act .ln { font-weight:800; }
.lp-rot-cc .ln.t1 { background:#94c000; color:#1f2a0e; }
.lp-rot-cc .ln.s1 { background:#DDA04B; color:#3F2A08; }
.lp-rot-legend { display:flex; flex-wrap:wrap; justify-content:flex-end; align-items:center; gap:6px 14px; margin-left:auto; font-size:11px; font-weight:700; color:#6b5a48; }
.lp-rot-legend .it { display:inline-flex; align-items:center; gap:5px; white-space:nowrap; }
.lp-rot-legend .sw { box-sizing:border-box; display:inline-flex; align-items:center; justify-content:center; width:22px; height:14px; border-radius:4px; font-size:9px; font-weight:800; line-height:1; text-align:center; }
.lp-rot-legend .sw.ts { border:2px dashed #a8896a; background:rgba(221,160,75,.3); color:#111; }
.lp-rot-legend .sw.tt { border:2px dashed #a8896a; background:rgba(148,192,0,.3); color:#111; }
.lp-rot-legend .sw.as { background:#DDA04B; color:#3F2A08; }
.lp-rot-legend .sw.at { background:#94c000; color:#1f2a0e; }
/* The % signs line up down a cell (the office: "我要%and%是对齐的"): each
   figure is a right-aligned box as wide as "100%", figures tabular. */
.lp-rot-cc .ln b { display:inline-block; font-size:13px; font-weight:800; font-variant-numeric:tabular-nums; }
.lp-rot-cc.two .ln b { display:inline-block; min-width:4.2ch; text-align:right; }
/* A cell with ONE figure centres it (the office: "如果格子里只有单独的号码 就放中间"). */
.lp-rot-cc .slot:empty { visibility:hidden; }
.lp-rot-cc .ln small { font-size:9px; font-weight:600; margin-left:3px; opacity:.85; }
.lp-rot-cc { min-height:48px; }
/* EVERY CELL IS THE SAME SIZE AND TWO SLOTS (the office: "有些格子大有些小 我要
   standardize", "如果只有transplant 那就在下半部分"): sales always in the top
   half, transplant always in the bottom, each half tall enough for a figure
   and its early/late tag, whether or not anything is in it. */
.lp-rot-cc { height:78px; min-height:78px; justify-content:stretch; gap:3px; padding:4px; }
.lp-rot-cc.tgt { justify-content:center; height:40px; min-height:40px; }
/* Every target cell is tall enough for BOTH figures, so a row stays one height
   (the office: 框框太小). */
.lp-rot-cc.tgt { box-sizing:border-box; height:var(--lp-tgt-h); min-height:var(--lp-tgt-h); gap:4px; }
/* One height for the target cells. */
.lp-rot-grid { --lp-tgt-h:62px; }
.lp-rot-cc .slot { flex:1 1 0; min-height:0; display:flex; flex-direction:column; justify-content:flex-start; gap:2px; }
/* The BAR sits at the top of its half and the tag hangs under it, so every sales
   bar is on one line across the row and every transplant bar on another, tag or
   no tag (the office: alignment). */
.lp-rot-top { margin-top:10px; }
.lp-rot-cc .lags { display:flex; flex-wrap:wrap; justify-content:center; gap:2px; }
.lp-rot-cc .lag { font-size:9.5px; font-weight:800; border-radius:4px; padding:0 4px; line-height:1.5; }
.lp-rot-cc .lag.late { background:#fde4e1; color:#b42318; }
.lp-rot-cc .lag.early { background:#dcf1e3; color:#1f6b3a; }
.lp-rot-cc .lag.ok { background:#eee8f0; color:#6b5a48; }
.lp-rot-mh { text-align:center; font-size:11px; font-weight:800; color:#8a7a68; text-transform:uppercase; letter-spacing:.06em; padding:4px 0; }
.lp-rot-mh.now { color:#a83020; }
.lp-rot-plot { align-self:center; }
.lp-rot-plot b { display:block; font-size:14px; font-weight:900; color:#3d2610; padding-left:10px; }
.lp-rot-mh small { display:block; font-size:10px; color:#a83020; letter-spacing:.04em; }
.lp-rot-grid.scroll { min-width:0; width:max-content; }
.lp-rot-grid.scroll .lp-rot-stk { position:sticky; z-index:3; background:var(--lp-rot-bg, #fff); align-self:stretch; display:flex; align-items:center; }
.lp-rot-grid.scroll .lp-rot-stk.a { left:0; }
/* The sticky labels SPREAD their colour 8px all round, so no gap or margin
   between them lets a scrolled cell show through (the office: "scroll的时候有脏点"). */
/* The plot name is ONE block across both label columns and both rows, the
   band own height, so it covers every gap the scrolled cells pass under. The
   Target and Actual words ride on it, transparent. No shadows: their corners
   were the dots. */
.lp-rot-grid.scroll .lp-rot-plot.lp-rot-stk.a { margin:5px 0 -5px 0; }
.lp-rot-grid.scroll .lp-rot-stk.b { left:69px; z-index:4; background:transparent; }
/* The band starts at the grid edge and the plot name sits inside it (the office:
   "一半一半" was the name hanging on the band edge). */
.lp-rot-band { z-index:0; background:var(--lp-rot-band, #f8f2f9); border-radius:12px; margin:5px -4px -5px 0; pointer-events:none; }
.lp-rot-cc, .lp-rot-rl, .lp-rot-plot, .lp-rot-mh { z-index:1; }
.lp-rot-grid.scroll .lp-rot-stk.a.dk { background:var(--lp-rot-band, #f8f2f9); border-radius:12px 0 0 12px; }
.lp-rot-grid.scroll .lp-rot-stk.b.dk { background:transparent; }
.lp-rot-grid.scroll .lp-rot-mh.jan { border-left:2px solid #c9b8a6; }`;
    /* What each colour means, top right of the grid (the office: "在表格右上角
       加标注 什么颜色代表什么"), drawn the same on both pages. */
    function lpRotLegendHtml() {
        const it = (c, w) => `<span class="it"><span class="sw ${c}">%</span>${w}</span>`;
        return `<div class="lp-rot-legend">${it('ts', lpT('Sales target'))}${it('tt', lpT('Transplant target'))}${it('as', lpT('Actual sales'))}${it('at', lpT('Actual transplanted'))}</div>`;
    }
    /* PUSINGAN PRINTED VERSION: two charts, Sales cycle and Transplant cycle.
       Each plot is one bar: what it sold (or took in) in the year divided by
       its capacity, one capacity being one cycle, so a bar past Cycle 1 is a
       plot that went round more than once that year (the office: "我们要证明给
       老板看 一年 一个plot是可以超过一个cycle的"). */
    function lpCycleChartsHtml(rows, year, lab) {
        /* A bar is a COUNT of cycles, never a fraction (the office: "永远只有cycle
           1 cycle 2 种了一次就是1 卖了一次就是1 两次就是2"): how many cycles
           were transplanted in the year, and how many cycles sold in it. No
           figure column, the bar says it. */
        const kinds = [
            { k: 's', title: lpT('Sales cycle'), sub: lpT('Cycles that sold out of the plot in ') + year, n: r => r.cycSales || 0, word: 'sold in' },
            { k: 't', title: lpT('Transplant cycle'), sub: lpT('Cycles transplanted into the plot in ') + year, n: r => r.cycTr || 0, word: 'transplanted in' },
        ];
        const N = 2;
        const lines = [50, 100];
        return kinds.map(K => {
            const fl = `<div class="lp-cyc-ov">${lines.map(p => `<i class="lp-cyc-fl" style="left:${p}%"></i>`).join('')}</div>`;
            const ticks = [25, 75];
            const bg = `<div class="lp-cyc-bg">${ticks.map(p => `<i class="lp-cyc-tk" style="left:${p}%"></i>`).join('')}</div>`;
            let h = `<div class="lp-cyc-chart ${K.k}"><div class="lp-cyc-ct">${K.title} — ${lab}, ${year}</div><div class="lp-cyc-cs">${K.sub}</div>`
                + `<div class="lp-cyc-g"><div></div><div class="lp-cyc-ax">${lines.map((p, i) => `<span style="left:${p}%">${lpT('Cycle')} ${i + 1}</span>`).join('')}</div>`;
            rows.forEach(r => {
                const n = K.n(r);
                const tip = `${r.plot} · ${n} cycle${n === 1 ? '' : 's'} ${K.word} ${year}`;
                h += `<div class="lp-cyc-p">${r.plot}</div><div class="lp-cyc-tr" title="${tip}" data-n="${n}"><div class="lp-cyc-b" style="width:${Math.min(n, N) / N * 100}%"></div></div>`;
            });
            return h + bg + fl + '</div></div>';
        }).join('');
    }
    /* The charts are drawn on Life of Plot and on the Site Audit alike, so their
       styles ride with the grid styles (LP_CYC_CSS, installed by lpRotEnsureCss). */
    const LP_CYC_CSS = `.lp-cyc-charts { display:grid; grid-template-columns:1fr 1fr; gap:28px; align-items:start; }
.lp-cyc-charts > .lp-cyc-chart { min-width:0; }
@media (max-width: 900px) { .lp-cyc-charts { grid-template-columns:1fr; } }
.lp-cyc-ct { font-size:16px; font-weight:800; color:#1f2933; margin-bottom:2px; }
.lp-cyc-cs { font-size:12px; font-weight:500; color:#6b7280; margin-bottom:10px; }
.lp-cyc-g { position:relative; display:grid; grid-template-columns:52px 1fr; padding-right:28px; align-items:center; row-gap:6px; column-gap:12px; }
.lp-cyc-ax { position:relative; height:16px; }
.lp-cyc-ax span { position:absolute; bottom:2px; transform:translateX(-50%); font-size:11.5px; font-weight:700; color:#374151; white-space:nowrap; }
.lp-cyc-p { font-size:14px; font-weight:700; color:#1f2933; }
.lp-cyc-tr { position:relative; height:16px; }
.lp-cyc-b { position:absolute; left:0; top:0; bottom:0; border-radius:2px; z-index:1; }
.lp-cyc-chart.s .lp-cyc-b { background:#A8701E; }
.lp-cyc-chart.t .lp-cyc-b { background:#2E6B4A; }
.lp-cyc-ov { position:absolute; left:64px; right:28px; top:18px; bottom:0; pointer-events:none; z-index:2; }
.lp-cyc-fl { position:absolute; top:-4px; bottom:0; width:0; border-left:1.5px dashed #374151; }
.lp-cyc-tk { position:absolute; top:0; bottom:0; width:0; border-left:1px solid #e5e7eb; }
.lp-cyc-bg { position:absolute; left:64px; right:28px; top:18px; bottom:0; pointer-events:none; z-index:0; }`;
    function lpRotEnsureCss() {
        if (typeof document === 'undefined' || document.getElementById('lp-rot-css')) return;
        const st = document.createElement('style'); st.id = 'lp-rot-css'; st.textContent = LP_ROT_CSS + LP_RTIP_CSS + LP_CYC_CSS;
        document.head.insertBefore(st, document.head.firstChild);
        lpRotBindTips();
    }
    /* The click card: ONE element, ONE listener on the document, so a grid drawn
       again needs nothing bound. A click on the figure opens it under the figure,
       a click on the same figure or anywhere else (or Esc) closes it. A figure
       inside a cell answers before the cell (the innermost data-rtip wins). */
    const LP_RTIP_CSS = `
.lp-rot-grid [data-rtip] { cursor:pointer; transition:transform .12s ease, box-shadow .12s ease; }
.lp-rot-grid [data-rtip]:hover { transform:translateY(-2px); box-shadow:0 4px 10px rgba(60,30,60,.22), 0 1px 0 rgba(255,255,255,.7) inset; position:relative; z-index:3; }
.lp-rot-grid [data-rtip]:active { transform:translateY(0); box-shadow:0 1px 3px rgba(60,30,60,.25); }
.lp-rot-grid [data-rtip].on { box-shadow:0 0 0 2px #7a4a82; }
#lp-rtip { position:fixed; z-index:9000; max-width:340px; background:#2b2116; color:#fbf5fc; font-size:13.5px; font-weight:600; line-height:1.5; padding:9px 12px; border-radius:10px; white-space:pre-wrap; box-shadow:0 10px 24px rgba(0,0,0,.28); display:none; }
#lp-rtip table { border-collapse:collapse; white-space:nowrap; font-variant-numeric:tabular-nums; }
#lp-rtip td { padding:1px 0 1px 10px; }
#lp-rtip td:first-child { padding-left:0; }
#lp-rtip td.n { text-align:right; }
#lp-rtip tr.hd td { color:#cdb9cf; font-weight:600; font-size:12px; }
#lp-rtip tr.tot td { border-top:1px solid rgba(251,245,252,.45); padding-top:4px; font-weight:800; }
#lp-rtip table.grid td { border:1px solid rgba(251,245,252,.3); padding:3px 9px; }
#lp-rtip table.grid tr.tot td { border-top:2px solid rgba(251,245,252,.6); padding-top:3px; }
#lp-rtip table.grid tr.hd td { text-align:center; }
/* The batch grid is wider than the usual hover; the box grows to hold it rather than
   letting its right-hand column run out of the frame. */
#lp-rtip:has(table.grid) { max-width:none; }
#lp-rtip table.grid td.span { text-align:center; vertical-align:middle; white-space:normal; min-width:98px; line-height:1.25; }
#lp-rtip .gap { height:8px; }
#lp-rtip .h { color:#cdb9cf; font-size:12px; }
#lp-rtip .rd { display:inline-block; width:9px; height:9px; border-radius:50%; margin-right:6px; vertical-align:0; }
#lp-rtip .rd.s { background:#DDA04B; } #lp-rtip .rd.c { background:#a8a29e; } #lp-rtip .rd.x { background:#6fb1e6; }`;
    /* A tip text into HTML: lines holding a tab are table rows (cells split on the
       tab, figures right-aligned), a "—" line puts a rule over the next row, an
       empty line is a gap, anything else a plain line. Every cell is escaped. */
    function lpRtipHtml(t) {
        const e = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const dot = v => v.replace(/^\{([scx])\}/, (m, k) => `<i class="rd ${k}"></i>`);
        let out = '', rows = [], rule = false, head = true, grid = false;
        // The batch table is a GRID (the office: "这里做成格子 对齐"): every cell lined.
        // A heading cell marked {span} is MERGED down over the rows under it until the
        // total row (the office: "85%那个column上三个merge起来 里面写 sold percentage"):
        // those rows' own cell in that column is dropped.
        const flush = () => {
            if (rows.length) {
                const h = rows[0], si = h.th ? h.c.findIndex(v => v.startsWith('{span}')) : -1;
                let n = 0; if (si >= 0) { while (n < rows.length && !rows[n].tot) n++; h.c[si] = h.c[si].slice(6); }
                out += `<table${grid ? ' class="grid"' : ''}>` + rows.map((r, ri) => `<tr class="${r.tot ? 'tot' : ''}${r.th ? ' hd' : ''}">` + r.c.map((v, i) => {
                    if (si >= 0 && i === si && ri > 0 && ri < n) return '';
                    const span = si >= 0 && i === si && ri === 0 && n > 1 ? ` rowspan="${n}"` : '';
                    return `<td class="${i ? 'n' : ''}${span || (si >= 0 && i === si) ? ' span' : ''}"${span}>${dot(e(v)).replace(/\{br\}/g, '<br>')}</td>`;
                }).join('') + '</tr>').join('') + '</table>';
            }
            rows = []; head = true; grid = false;
        };
        String(t || '').split('\n').forEach(ln => {
            if (ln.includes('\t')) {
                const c = ln.split('\t');
                const th = head && /^Batch$/.test(c[0]); if (th) grid = true;
                rows.push({ c, th, tot: rule });
                rule = false; head = false; return;
            }
            if (ln === '—') { rule = true; return; }
            flush();
            out += ln === '' ? '<div class="gap"></div>' : `<div class="${/^Where they went( \(|$)/.test(ln) ? 'h' : ''}">${e(ln)}</div>`;
        });
        flush();
        return out;
    }
    let _lpRtipOn = null;
    function lpRotBindTips() {
        if (typeof document === 'undefined' || document._lpRtipBound) return;
        document._lpRtipBound = true;
        const box = () => { let b = document.getElementById('lp-rtip'); if (!b) { b = document.createElement('div'); b.id = 'lp-rtip'; document.body.appendChild(b); } return b; };
        const close = () => { if (_lpRtipOn) _lpRtipOn.classList.remove('on'); _lpRtipOn = null; const b = document.getElementById('lp-rtip'); if (b) b.style.display = 'none'; };
        document.addEventListener('click', e => {
            const el = e.target && e.target.closest ? e.target.closest('.lp-rot-grid [data-rtip]') : null;
            if (!el || el === _lpRtipOn) { close(); return; }
            close();
            const b = box(); b.innerHTML = lpRtipHtml(el.getAttribute('data-rtip')); b.style.display = 'block';
            const r = el.getBoundingClientRect(), w = b.offsetWidth, ht = b.offsetHeight;
            let x = Math.min(Math.max(8, r.left), innerWidth - w - 8), y = r.bottom + 6;
            if (y + ht > innerHeight - 8) y = Math.max(8, r.top - ht - 6);
            b.style.left = x + 'px'; b.style.top = y + 'px';
            el.classList.add('on'); _lpRtipOn = el;
        });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
        document.addEventListener('scroll', close, true);
    }
    /* A TEST DO is no sale (the office: "detect 到testing的就ignore"): a DO whose
       remark says test ("Testing 123") is left out of Sales Cycle, on Life of
       Plot and the Site Audit alike. The DO itself is not touched. */
    function lpIsTestDO(d) { return /test/i.test(String((d && d.remark) || '')); }
    // ── END build ──
