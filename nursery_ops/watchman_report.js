/* Monthly Night Watchman Record: the Mata Malam report, moved off the phone.

   The office: "把Mata Malam的report整个搬去 Nursery Operation Management,
   Nursery Work & Schedule, Monthly Night Watchman Record". The report was a
   screen of the Mata Malam app (generateReport / dailyWork in MataMalam
   app.js). It is here now and the app no longer carries it.

   ONE ROW PER NIGHT for the nursery picked at the top of the page, in the
   month picked there. The rules are the app own, copied, so the two never
   say different things about one night:
   - the night is the SHIFT day (it runs past midnight, so a check-in at 3am
     belongs to the day before);
   - a check-in TIME is done when EVERY pin of the location was checked in at
     it (a record naming no pin answers every pin, logCoversPoint);
   - a night is Completed when every time is done, In Progress while a time
     is still open, Not Completed once the last window has closed short;
   - the times, the pins and the window are what System Setting > Mata Malam
     holds NOW, so a time added today is asked of last week too;
   - a night before the first check-in anybody ever made is not a missed
     night, so the list starts there.

   Read-only. It reads mata_malam_settings and mata_malam_logs as the signed
   in staff account (shared/RUN_ME_mata_malam_report_in_office.sql lets staff
   read the logs) and writes nothing. */
(function () {
  const DEFAULT_SLOTS = ['18:00', '21:00', '00:00', '03:00', '06:00'];
  const DEFAULT_TIMING = { opensBeforeMinutes: 15, windowMinutes: 60 };
  const MIN = 60 * 1000;
  let firstLogDate = null;   // the first night anything was recorded, any location
  let drawSeq = 0;
  // The tab open on the record: Pending (nights the Field Conductor has not
  // verified yet) or Approved (nights he has), the same split as the Monthly
  // Maintenance Record. Approved first: that is the record.
  let section = 'approved';
  // The filter row: a day picked, and words searched (guards, day, state, verifier).
  let wmDay = '', wmQ = '';
  // FC verification started here (MM_VERIFY_FROM in the FC Portal
  // src/components/verify/watchman.js, change one, change the other). A night
  // before it had no FC step to wait for, so it reads as approved.
  const VERIFY_FROM = '2026-12-01';
  const T = {
    en: {
      title: 'Monthly Night Watchman Record', print: 'Print', search: 'Search', searchPh: 'Search guard, night or verifier...', fDate: 'Date',
      date: 'Date', times: 'Check-in Times', done: 'Done', day: 'Night', guards: 'Guards',
      ok: 'Completed', no: 'Not Completed', wait: 'In Progress', rain: 'Could not patrol', video: 'Video',
      byGuard: 'By guard', guard: 'Guard', nights: 'Days worked',
      all: 'All', pending: 'Pending', approved: 'Approved', rejected: 'Rejected', rejectedBy: 'Rejected', verified: 'Verified', autoOk: 'Auto · every time done',
      noneTab: 'Nothing here this month.',
      time: 'Time', place: 'Location', fcRemark: 'FC Remark', patrols: 'Patrols done', of: '{d} of {n}', name: 'Name', noneAct: 'No verified nights this month.', addGuard: 'Add guard', job: 'Night Watchman',
      complete: 'nights complete', none: 'No nights to report.',
      off: 'Mata Malam does not patrol {n}. It is switched off on System Setting > Mata Malam.',
      loading: 'Loading…',
      refused: 'The night watchman records could not be read. Run shared/RUN_ME_mata_malam_report_in_office.sql in Supabase.',
      failed: 'The night watchman records could not be read just now. Try again in a moment.'
    },
    bm: {
      title: 'Rekod Jaga Malam Bulanan', print: 'Cetak', search: 'Cari', searchPh: 'Cari pengawal, malam atau pengesah...', fDate: 'Tarikh',
      date: 'Tarikh', times: 'Masa Daftar Masuk', done: 'Selesai', day: 'Malam', guards: 'Pengawal',
      ok: 'Lengkap', no: 'Tidak Lengkap', wait: 'Sedang Berjalan', rain: 'Tidak boleh ronda', video: 'Video',
      byGuard: 'Ikut pengawal', guard: 'Pengawal', nights: 'Hari bekerja',
      all: 'Semua', pending: 'Menunggu', approved: 'Diluluskan', rejected: 'Ditolak', rejectedBy: 'Ditolak', verified: 'Disahkan', autoOk: 'Auto · semua masa siap',
      noneTab: 'Tiada apa-apa di sini bulan ini.',
      time: 'Masa', place: 'Lokasi', fcRemark: 'Catatan FC', patrols: 'Rondaan dibuat', of: '{d} daripada {n}', name: 'Nama', noneAct: 'Tiada malam yang disahkan bulan ini.', addGuard: 'Tambah pengawal', job: 'Jaga Malam',
      complete: 'malam lengkap', none: 'Tiada malam untuk dilaporkan.',
      off: 'Mata Malam tidak meronda {n}. Ia dimatikan di System Setting > Mata Malam.',
      loading: 'Memuatkan…',
      refused: 'Rekod jaga malam tidak dapat dibaca. Jalankan shared/RUN_ME_mata_malam_report_in_office.sql di Supabase.',
      failed: 'Rekod jaga malam tidak dapat dibaca sekarang. Cuba lagi sebentar lagi.'
    }
  };
  const L = (k, vars) => {
    const lang = (typeof currentLang !== 'undefined' && currentLang === 'bm') ? 'bm' : 'en';
    let s = T[lang][k] || T.en[k] || k;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, x) => (vars[x] == null ? m : String(vars[x])));
    return s;
  };
  const escH = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const code = name => String(name || '').replace(/\s+/g, '').toUpperCase();
  const isMain = c => /^(BNN|UNN)\d*$/.test(c);

  /* ---- the app own rules (MataMalam app.js), copied ---- */
  function shiftDate(now) {
    const d = new Date(now.getTime() - 12 * 60 * MIN);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  const offsetOf = (h, m) => (h < 12 ? h + 24 : h) * 60 + m;
  function slotLabel(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const h12 = h % 12 === 0 ? 12 : h % 12;
    const suf = h < 12 ? 'am' : 'pm';
    return m === 0 ? `${h12}${suf}` : `${h12}:${String(m).padStart(2, '0')}${suf}`;
  }
  function parseLabel(label) {
    const mt = /^(\d{1,2})(?::(\d{2}))?(am|pm)$/.exec(label || '');
    if (!mt) return NaN;
    return offsetOf((Number(mt[1]) % 12) + (mt[3] === 'pm' ? 12 : 0), Number(mt[2] || 0));
  }
  const isSlotList = v => Array.isArray(v) && v.length > 0 && v.every(s => /^\d{2}:\d{2}$/.test(s));
  function sortSlots(list) {
    const off = s => { const [h, m] = s.split(':').map(Number); return offsetOf(h, m); };
    return [...list].sort((a, b) => off(a) - off(b));
  }
  function clock(label) {
    const off = parseLabel(label);
    if (Number.isNaN(off)) return label;
    return `${String(Math.floor(off / 60) % 24).padStart(2, '0')}:${String(off % 60).padStart(2, '0')}`;
  }
  function windowOf(date, label, timing) {
    const [y, mo, d] = date.split('-').map(Number);
    const at = new Date(y, mo - 1, d, 0, parseLabel(label)).getTime();
    const opens = at - timing.opensBeforeMinutes * MIN;
    return opens + timing.windowMinutes * MIN;
  }
  const covers = (log, point) => !log.point || !point || log.point === point;
  function addDays(date, n) {
    const [y, m, d] = date.split('-').map(Number);
    const t = new Date(y, m - 1, d + n);
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  }

  /* What System Setting > Mata Malam says about one location */
  function planFor(settings, loc) {
    const s = (settings && settings.locations && settings.locations[loc]) || {};
    const active = typeof s.active === 'boolean' ? s.active : isMain(loc);
    const slots = isSlotList(s.slots) ? sortSlots(s.slots) : [...DEFAULT_SLOTS];
    const tm = settings && settings.timing;
    const timing = tm && Number.isFinite(tm.opensBeforeMinutes) && Number.isFinite(tm.windowMinutes)
      ? { opensBeforeMinutes: tm.opensBeforeMinutes, windowMinutes: tm.windowMinutes } : { ...DEFAULT_TIMING };
    const points = [];
    const pins = settings && settings.pins;
    if (Array.isArray(pins)) {
      pins.forEach(p => {
        const name = String((p && p.name) || '').trim();
        if (p && code(p.location) === loc && name && !points.includes(name)) points.push(name);
      });
    } else if (pins && typeof pins === 'object' && pins[loc]) points.push(`${loc} pin`);
    return { active, times: slots.map(slotLabel), timing, points: points.length ? points : [''] };
  }

  /* One location on one night */
  function night(date, loc, plan, logs, now) {
    const mine = logs.filter(l => l.shift_date === date && code(l.location) === loc && l.status !== 'missed');
    const guards = new Set();
    const times = plan.times.map(time => {
      const at = mine.filter(l => l.slot === time);
      // Can't patrol (flood, heavy rain): ONE record for the whole time, with a reason and a video.
      // It answers the time, so the night is not Not Completed over it, but it reads as what it is.
      const np = at.find(l => l.status === 'no_patrol');
      const done = !!np || plan.points.every(pt => at.some(l => covers(l, pt)));
      at.forEach(l => { if (l.worker_name) guards.add(l.worker_name); });
      const closes = windowOf(date, time, plan.timing);
      return { time, done, state: np ? 'rain' : (done ? 'ok' : (now < closes ? 'wait' : 'no')),
        reason: np ? (np.reason || '') : '', video: np ? (np.video_url || '') : '' };
    });
    const done = times.filter(t => t.done).length;
    const state = !times.length ? null : (done === times.length ? (times.some(t => t.state === 'rain') ? 'rain' : 'ok') : (times.some(t => t.state === 'wait') ? 'wait' : 'no'));
    return { date, times, done, state, guards: [...guards] };
  }

  /* One line per guard: how many nights they worked at this location this
     month. UNN 2 is guarded in turns, so the night table alone cannot say who
     did how many days. A night is counted once, whatever was done on it. */
  function byGuard(logs, loc, from, to, only) {
    const map = new Map();
    logs.forEach(l => {
      if (code(l.location) !== loc || l.status === 'missed') return;
      if (l.shift_date < from || l.shift_date > to) return;
      if (only && !only.has(l.shift_date)) return;
      const who = String(l.worker_name || '').trim() || '-';
      if (!map.has(who)) map.set(who, new Set());
      map.get(who).add(l.shift_date);
    });
    return [...map.entries()]
      .map(([name, nights]) => ({ name, days: nights.size }))
      .sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
  }

  /* 2026-12-04 reads 04 Dec 2026, as the Work Records dates do. */
  function dayText(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return iso || '';
    return `${m[3]} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m[2] - 1]} ${m[1]}`;
  }

  function guardTableHtml(list) {
    if (!list.length) return '';
    return `<div class="wm-guard">
      <div class="wm-sub2">${escH(L('byGuard'))}</div>
      <div class="wm-card"><div class="tbl-wrap"><table class="rec-table wm-table wm-guard-table">
        <thead><tr><th>${escH(L('guard'))}</th><th class="wm-c">${escH(L('nights'))}</th></tr></thead>
        <tbody>${list.map(g => `<tr><td class="wm-gname">${escH(g.name)}</td><td class="wm-c"><b>${g.days}</b></td></tr>`).join('')}</tbody>
      </table></div></div>
    </div>`;
  }

  function refusedRead(err) {
    const m = String((err && (err.message || err.code)) || '');
    return /permission|policy|row-level|42501/i.test(m);
  }

  /* ONE READ of a location's month, used by the report and by the Worker
     Activity sheet, so the two cannot disagree about which nights there are
     or which of them the FC has verified. Newest night first. */
  async function loadMonth(loc, from, to) {
    let settings = {}, logs = [];
    const checks = new Map();
    try {
      // reason and video_url come with RUN_ME_mata_malam_no_patrol.sql; a database without them
      // still gives the report, asked again without the two columns
      // PAGED: the database answers at most 1,000 rows a request with no error, so one read
      // of a busy month quietly lost its newest nights (Dec 2026, 1,282 check-ins, read as
      // missed from the 17th). Ordered by id so a page boundary is stable.
      const readLogs = async cols => {
        const out = [];
        for (let page = 0; page < 50; page++) {
          const r = await _supabase.from('mata_malam_logs').select(cols)
            .gte('shift_date', from).lte('shift_date', to)
            .order('id', { ascending: true }).range(page * 1000, page * 1000 + 999);
          if (r.error) return r;
          const rows = r.data || [];
          out.push(...rows);
          if (rows.length < 1000) break;
        }
        return { data: out, error: null };
      };
      const [s, l0, f] = await Promise.all([
        _supabase.from('mata_malam_settings').select('settings').eq('id', 1).maybeSingle(),
        readLogs('location, point, shift_date, slot, status, worker_name, reason, video_url'),
        firstLogDate ? Promise.resolve({ data: [{ shift_date: firstLogDate }] })
          : _supabase.from('mata_malam_logs').select('shift_date').order('shift_date', { ascending: true }).limit(1)
      ]);
      const l = l0.error && /reason|video_url/.test(String(l0.error.message || ''))
        ? await readLogs('location, point, shift_date, slot, status, worker_name') : l0;
      if (l.error) throw l.error;
      settings = (s && s.data && s.data.settings) || {};
      logs = l.data || [];
      if (f && !f.error && f.data && f.data[0]) firstLogDate = f.data[0].shift_date;
      // The FC verifications (shared/RUN_ME_mata_malam_fc_verify.sql). A database
      // without the table reads as nothing verified yet, never as an empty report.
      // status and remark come with RUN_ME_mata_malam_night_reject.sql; without
      // them every answer is an approval, which is all there could have been
      const readChecks = cols => _supabase.from('mata_malam_night_checks').select(cols)
        .gte('shift_date', from).lte('shift_date', to);
      let c = await readChecks('location, shift_date, verified_name, verified_by, verified_at, status, remark');
      if (c.error) c = await readChecks('location, shift_date, verified_name, verified_by, verified_at');
      if (!c.error) (c.data || []).forEach(r => { if (code(r.location) === loc) checks.set(r.shift_date, r); });
    } catch (err) {
      return { err };
    }
    const plan = planFor(settings, loc);
    const now = Date.now();
    const today = shiftDate(new Date(now));
    const rows = [];
    if (plan.active && firstLogDate) {
      const start = firstLogDate > from ? firstLogDate : from;
      for (let d = today < to ? today : to; d >= start; d = addDays(d, -1)) {
        const n = night(d, loc, plan, logs, now);
        if (n.state) rows.push(n);
      }
    }
    rows.forEach(r => {
      r.check = checks.get(r.date) || null;
      r.rejected = !!(r.check && r.check.status === 'rejected');
      // A night with every time done is approved BY ITSELF: the FC Portal
      // raises only a night NOT completed (nightsToVerify in the FC Portal
      // src/components/verify/watchman.js, change one, change the other).
      r.auto = !r.check && (r.state === 'ok' || r.state === 'rain');
      r.approved = !r.rejected && (!!r.check || r.auto || r.date < VERIFY_FROM);
    });
    return { plan, logs, rows };
  }

  async function renderWatchman() {
    const box = document.getElementById('recview-watchman');
    if (!box || !box.classList.contains('active')) return;
    const seq = ++drawSeq;
    const loc = code(typeof getNursery === 'function' ? getNursery() : 'BNN');
    const ym = ((document.getElementById('global-month') || {}).value || '').trim();
    const mm = /^(\d{4})-(\d{2})$/.exec(ym);
    const placeName = (typeof NURSERY_NAMES !== 'undefined' && NURSERY_NAMES[loc]) || loc;
    box.innerHTML = `<div class="wm-wrap"><div class="wm-note">${escH(L('loading'))}</div></div>`;
    if (!mm || typeof _supabase === 'undefined' || !_supabase) return;
    const from = `${mm[1]}-${mm[2]}-01`;
    const to = addDays(addDays(from, 31).slice(0, 8) + '01', -1);

    const got = await loadMonth(loc, from, to);
    if (seq !== drawSeq) return;
    if (got.err) {
      box.innerHTML = `<div class="wm-wrap"><div class="wm-note wm-bad">${escH(refusedRead(got.err) ? L('refused') : L('failed'))}</div></div>`;
      return;
    }
    const { plan, logs, rows } = got;
    const nApp = rows.filter(r => r.approved).length, nRej = rows.filter(r => r.rejected).length;
    const nPend = rows.length - nApp - nRej;
    const partOf = r => (r.approved ? 'approved' : r.rejected ? 'rejected' : 'pending');
    const qL = wmQ.trim().toLowerCase();
    const said = r => [r.date, dayText(r.date), L(r.state), r.guards.join(' '),
      r.check ? (r.check.verified_name || r.check.verified_by || '') : '', r.check ? r.check.remark || '' : ''].join(' ').toLowerCase();
    const shown = rows.filter(r => section === 'all' || partOf(r) === section)
      .filter(r => !wmDay || r.date === wmDay)
      .filter(r => !qL || said(r).includes(qL));
    const over = shown.filter(r => r.state !== 'wait');
    const ok = over.filter(r => r.state === 'ok' || r.state === 'rain').length;
    const appDates = new Set(rows.filter(r => r.approved).map(r => r.date));
    /* The Work Records look: rounded tabs with an icon and a count each. */
    const ICO = {
      all: '<svg class="rt-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></svg>',
      pending: '<span class="rt-dot rt-pend" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg></span>',
      approved: '<span class="rt-dot rt-ok" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 12 4 4 8-8"/></svg></span>',
      rejected: '<span class="rt-dot rt-bad" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M8 8l8 8M16 8l-8 8"/></svg></span>'
    };
    const tab = (k, n) => `<button type="button" class="subtab-btn${section === k ? ' active' : ''}" data-wm-tab="${k}" onclick="wmSection('${k}')">${ICO[k]}<span>${escH(L(k))}</span>${n == null ? '' : ` <span class="rec-part-count wm-n-${k}">${n}</span>`}</button>`;
    const tabs = `<div class="subtabs-bar rec-tabs wm-tabs">${tab('all', rows.length)}${tab('pending', nPend)}${tab('approved', nApp)}${tab('rejected', nRej)}</div>`;
    const SRCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
    const filters = `<div class="toolbar rec-filters wm-filters">
        <label class="rf-box rf-box-date"><span class="rf-lbl">${escH(L('fDate'))}</span>
          <input class="filter-sel" type="date" id="wm-f-date" value="${escH(wmDay)}" onchange="wmFilter()"></label>
        <div class="rf-box rf-box-q">${SRCH.replace('<svg ', '<svg class="rf-q-ico" ')}
          <input class="filter-sel" type="search" id="wm-f-q" value="${escH(wmQ)}" placeholder="${escH(L('searchPh'))}"
                 onkeydown="if(event.key==='Enter')wmFilter()" oninput="if(!this.value)wmFilter()"></div>
        <button type="button" class="btn btn-primary btn-ico rf-go" onclick="wmFilter()" title="${escH(L('search'))}" aria-label="${escH(L('search'))}">${SRCH}</button>
        <span class="rf-gap"></span>
        ${rows.length ? `<button type="button" class="btn btn-ico wm-print" onclick="printWatchman()" title="${escH(L('print'))}" aria-label="${escH(L('print'))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg></button>` : ''}
      </div>`;
    const who = r => {
      if (!r.check) return r.auto && r.date >= VERIFY_FROM ? `<span class="wm-ver wm-auto">${escH(L('autoOk'))}</span>` : '';
      const name = r.check.verified_name || r.check.verified_by || '';
      const day = String(r.check.verified_at || '').slice(0, 10);
      const head = r.rejected ? L('rejectedBy') : L('verified');
      return `<span class="wm-ver${r.rejected ? ' wm-rej' : ''}">${escH(head)}${name ? ` · ${escH(name)}` : ''}${day ? ` · ${escH(day)}` : ''}</span>`
        + (r.check.remark ? `<div class="wm-remark">${escH(r.check.remark)}</div>` : '');
    };

    let body;
    if (!plan.active) body = `<div class="wm-note">${escH(L('off', { n: placeName }))}</div>`;
    else if (!rows.length) body = `<div class="wm-note">${escH(L('none'))}</div>`;
    else if (!shown.length) body = tabs + filters + `<div class="wm-note">${escH(L('noneTab'))}</div>`;
    else {
      body = tabs + filters + `<div class="wm-sum"><strong>${escH(loc)}</strong> ${ok} / ${over.length} ${escH(L('complete'))}</div>
      <div class="wm-card"><div class="tbl-wrap"><table class="rec-table wm-table">
        <thead><tr><th>${escH(L('date'))}</th><th>${escH(L('times'))}</th><th class="wm-c">${escH(L('done'))}</th><th class="wm-c">${escH(L('day'))}</th><th>${escH(L('guards'))}</th><th>${escH(L('verified'))}</th></tr></thead>
        <tbody>${shown.map(r => `<tr class="wm-row-${r.state}">
          <td class="wm-date" data-iso="${escH(r.date)}">${escH(dayText(r.date))}</td>
          <td><span class="wm-times">${r.times.map(t => `<span class="wm-time ${t.state}">${t.state === 'ok' ? '✓' : (t.state === 'no' ? '✕' : (t.state === 'rain' ? '🌧' : '…'))} ${escH(clock(t.time))}${t.state === 'rain' ? ` ${escH(t.reason)}${t.video ? ` <a class="wm-video" href="${escH(t.video)}" target="_blank" rel="noopener">${escH(L('video'))}</a>` : ''}` : ''}</span>`).join('')}</span></td>
          <td class="wm-c">${r.done} / ${r.times.length}</td>
          <td class="wm-c"><span class="wm-day ${r.state}">${escH(L(r.state))}</span></td>
          <td>${escH(r.guards.length ? r.guards.join(', ') : '-')}</td>
          <td class="wm-vcell">${who(r) || (r.approved ? '' : '-')}</td>
        </tr>`).join('')}</tbody>
      </table></div></div>${section === 'pending' ? '' : guardTableHtml(byGuard(logs, loc, from, to, appDates))}`;
    }
    const monthName = typeof getMonth === 'function' ? getMonth() : ym;
    /* The page head carries the title and the nursery and month, the way it
       does for Work Records. The head inside stays for the printed sheet. */
    const smT = document.getElementById('sm-title'), smS = document.getElementById('sm-sub');
    if (smT) smT.textContent = L('title');
    if (smS) smS.textContent = placeName + ' \u2014 ' + monthName;
    box.innerHTML = `<div class="wm-wrap">
      <div class="wm-head"><div><div class="wm-title">${escH(L('title'))}</div>
        <div class="wm-sub">${escH(placeName)} · ${escH(monthName)}</div></div>
      </div>${body}</div>`;
  }


  /* WORKER ACTIVITY, Mata Malam: a tick sheet like Interrow and Manuring
     ("可以tick工人名字 ... 因为unn2他们是轮流值班 ... 三个nursery做成一样版本").
     One row per night the FC has VERIFIED (an unverified night is still on
     Pending in the Monthly Night Watchman Record), a column per guard, and a
     tick where that guard worked that night.

     THE TICKS START AS WHO CHECKED IN, and the office corrects them. A night
     nobody has touched reads the guards off the check-ins and stores nothing;
     the first press on that night writes the whole night (what it showed,
     with the press applied), so a correction never loses the other names.
     Stored like every other sheet: nops_maint_payroll, work_type mata_malam,
     one entry per night keyed by its date. Nothing on it is priced: the
     claim reads only the maintenance work types.

     THE COLUMNS are every guard who checked in at this nursery this month,
     plus any name ticked by hand; Add guard puts anybody else on. */
  let actSeq = 0;
  let actCache = null;          // { key, got }
  const MM_TYPE = 'mata_malam';
  const extraCols = {};         // `${loc}|${ym}` -> names added by hand this session

  function mmStore() {
    const k = payrollKey(getNursery(), getMonth(), MM_TYPE);
    if (!payrollData[k]) payrollData[k] = {};
    return payrollData[k];
  }
  function loggedGuards(got, loc, date) {
    const set = new Set();
    got.logs.forEach(l => {
      if (l.shift_date !== date || code(l.location) !== loc || l.status === 'missed') return;
      const w = String(l.worker_name || '').trim();
      if (w) set.add(w);
    });
    return set;
  }
  function tickedOn(got, loc, date) {
    const st = mmStore()[date];
    if (st) return new Set(Object.keys(st).filter(w => st[w]));
    return loggedGuards(got, loc, date);
  }

  async function renderWatchmanActivity(fresh) {
    const tbl = document.getElementById('payroll-table');
    if (!tbl) return;
    const seq = ++actSeq;
    const loc = code(typeof getNursery === 'function' ? getNursery() : 'BNN');
    const ym = ((document.getElementById('global-month') || {}).value || '').trim();
    const mm = /^(\d{4})-(\d{2})$/.exec(ym);
    const msg = (txt, bad) => `<tbody><tr><td style="padding:2rem;text-align:center;color:${bad ? 'var(--danger,#c0392b)' : 'var(--text-faint)'};font-size:13px;">${escH(txt)}</td></tr></tbody>`;
    if (!mm || typeof _supabase === 'undefined' || !_supabase) { tbl.innerHTML = msg(L('loading')); return; }
    const from = `${mm[1]}-${mm[2]}-01`;
    const to = addDays(addDays(from, 31).slice(0, 8) + '01', -1);
    const key = loc + '|' + from;
    let got = actCache && actCache.key === key && fresh !== true ? actCache.got : null;
    if (!got) {
      tbl.innerHTML = msg(L('loading'));
      got = await loadMonth(loc, from, to);
      if (seq !== actSeq || (typeof _payrollView !== 'undefined' && _payrollView !== MM_TYPE)) return;
      if (got.err) { tbl.innerHTML = msg(refusedRead(got.err) ? L('refused') : L('failed'), true); return; }
      actCache = { key, got };
    }
    const placeName = (typeof NURSERY_NAMES !== 'undefined' && NURSERY_NAMES[loc]) || loc;
    if (!got.plan.active) { tbl.innerHTML = msg(L('off', { n: placeName })); return; }
    const nights = got.rows.filter(r => r.approved).slice().reverse();   // oldest first, like the other sheets
    if (!nights.length) { tbl.innerHTML = msg(L('noneAct')); return; }

    const store = mmStore();
    const names = new Set();
    got.logs.forEach(l => {
      if (code(l.location) !== loc || l.status === 'missed') return;
      const w = String(l.worker_name || '').trim();
      if (w) names.add(w);
    });
    Object.values(store).forEach(st => Object.keys(st || {}).forEach(w => { if (st[w]) names.add(w); }));
    (extraCols[key] || []).forEach(w => names.add(w));
    const wk = [...names].sort((a, b) => a.localeCompare(b));
    const totals = {}; wk.forEach(w => { totals[w] = 0; });
    const q = v => String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

    let h = `<thead>
      <tr><th class="wk-th" colspan="${3 + wk.length}">${escH(L('job'))}</th></tr>
      <tr><th>${escH(L('date'))}</th><th>${escH(L('patrols'))}</th><th>${escH(L('fcRemark'))}</th>
        ${wk.map(w => `<th class="mm-wk">${escH(w)}</th>`).join('')}</tr>
    </thead><tbody>`;
    nights.forEach(r => {
      const on = tickedOn(got, loc, r.date);
      /* Done is the count, as the phone History shows it (4/5), and the third
         column is why the night was approved: the FC remark, or the reason a
         time could not be patrolled. The list of times and pins read long and
         said what the count already says. */
      const full = r.done === r.times.length;
      const why = (r.check && String(r.check.remark || '').trim())
        || [...new Set(r.times.filter(t => t.state === 'rain' && t.reason).map(t => t.reason))].join('; ');
      wk.forEach(w => { if (on.has(w)) totals[w] += 1; });
      h += `<tr>
        <td style="font-weight:600;white-space:nowrap;">${escH(r.date)}</td>
        <td style="white-space:nowrap;font-weight:600;${full ? '' : 'color:var(--danger,#c0392b);'}">${escH(L('of', { d: r.done, n: r.times.length }))}</td>
        <td>${escH(why || '-')}</td>
        ${wk.map(w => `<td class="check-td${on.has(w) ? ' ticked' : ''}" title="${escH(w)}" onclick="mmTick('${q(r.date)}','${q(w)}')"></td>`).join('')}
      </tr>`;
    });
    h += `</tbody><tfoot><tr class="jumlah-tr">
      <td class="th-left" colspan="3">${escH(L('nights'))}</td>
      ${wk.map(w => `<td>${totals[w]}</td>`).join('')}
    </tr></tfoot>`;
    tbl.innerHTML = h;

    const extra = document.getElementById('payroll-extra');
    if (extra) extra.innerHTML = `<div class="mm-add"><input id="mm-add-name" type="text" placeholder="${escH(L('name'))}"
      onkeydown="if(event.key==='Enter')mmAddGuard()"><button type="button" class="btn btn-sm" onclick="mmAddGuard()">+ ${escH(L('addGuard'))}</button></div>`;
  }

  function mmTick(date, worker) {
    if (!actCache) return;
    if (typeof wrAllows === 'function' && !wrAllows(MM_TYPE)) return;
    const loc = code(getNursery());
    const store = mmStore();
    if (!store[date]) {
      store[date] = {};
      loggedGuards(actCache.got, loc, date).forEach(w => { store[date][w] = 1; });
    }
    if (store[date][worker]) delete store[date][worker]; else store[date][worker] = 1;
    renderWatchmanActivity();
    persistPayroll(getNursery(), getMonth(), MM_TYPE);
  }
  function mmAddGuard() {
    const box = document.getElementById('mm-add-name');
    const name = ((box && box.value) || '').trim();
    if (!name || !actCache) return;
    (extraCols[actCache.key] = extraCols[actCache.key] || []).push(name);
    renderWatchmanActivity();
  }

  /* Printed through a hidden frame of its own, so the sheet is the report and
     not the whole page around it, and no popup blocker can eat it */
  function printWatchman() {
    const wrap = document.querySelector('#recview-watchman .wm-wrap');
    if (!wrap) return;
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    doc.open();
    doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escH(L('title'))}</title><style>
      body{font-family:Arial,sans-serif;font-size:11px;color:#1f2a24;margin:16px}
      .wm-print,.wm-tabs,.wm-filters{display:none}.wm-title{font-size:16px;font-weight:700}.wm-sub{color:#555;margin:2px 0 10px}
      .wm-sum{margin:0 0 8px}table{width:100%;border-collapse:collapse}
      th,td{border:1px solid #ccc;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f1f3f2}
      .wm-c{text-align:center}.wm-time{display:inline-block;margin:0 6px 2px 0;white-space:nowrap}
      .wm-time.no,.wm-day.no{color:#b42318}.wm-time.ok,.wm-day.ok{color:#1b6b3a}.wm-time.rain,.wm-day.rain{color:#9a6700}.wm-video{display:none}.wm-sub2{font-weight:700;font-size:13px;margin:16px 0 6px}
    </style></head><body>${wrap.innerHTML}</body></html>`);
    doc.close();
    setTimeout(() => {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (_) {}
      setTimeout(() => frame.remove(), 60000);
    }, 200);
  }

  window.renderWatchman = renderWatchman;
  window.wmSection = k => { section = k; return renderWatchman(); };
  window.wmFilter = () => {
    const d = document.getElementById('wm-f-date'), q = document.getElementById('wm-f-q');
    wmDay = d ? d.value : ''; wmQ = q ? q.value : '';
    return renderWatchman();
  };
  window.printWatchman = printWatchman;
  window.renderWatchmanActivity = renderWatchmanActivity;
  window.mmTick = mmTick;
  window.mmAddGuard = mmAddGuard;
  window.MJMWatchman = { planFor, night, shiftDate, byGuard };
})();
