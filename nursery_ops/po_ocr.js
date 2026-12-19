/* Seeds Control: read a seed PO with FREE OCR, in the browser.
 *
 * Nothing leaves the office machine and no key is needed.
 *  - A PDF with text in it (what an accounting system prints) is read with
 *    pdf.js, which is exact.
 *  - A photo, or a PDF page that is only a picture, is read with Tesseract,
 *    which is free and runs here, and is the half that can misread.
 * The two libraries are loaded the first time Upload PO is pressed, so the
 * page itself loads no faster or slower than before.
 *
 * parse() turns the text into the order the form is filled with. It is pure
 * (text in, order out) so the test drives the real one. It writes nothing:
 * the order form opens filled in and only Save stores it. */
(function (g) {
  'use strict';

  const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
  const TESS = {
    script: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
    workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
    corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
    langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int'
  };

  const loaded = {};
  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok;
      s.onerror = () => { delete loaded[src]; no(new Error('Could not load the free OCR reader. Check the internet line and try again.')); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }
  async function pdfjs() {
    await loadScript(PDFJS + 'pdf.min.js');
    const lib = g.pdfjsLib;
    if (!lib) { delete loaded[PDFJS + 'pdf.min.js']; throw new Error('Could not load the free OCR reader. Check the internet line and try again.'); }
    lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
    return lib;
  }
  async function tesseract() {
    await loadScript(TESS.script);
    if (!g.Tesseract) { delete loaded[TESS.script]; throw new Error('Could not load the free OCR reader. Check the internet line and try again.'); }
    return g.Tesseract;
  }

  /* One OCR worker for a whole upload: creating it loads the language data. */
  async function ocr(images, onStep) {
    const T = await tesseract();
    const w = await T.createWorker('eng', 1, { workerPath: TESS.workerPath, corePath: TESS.corePath, langPath: TESS.langPath });
    try {
      const out = [];
      for (let i = 0; i < images.length; i++) {
        if (onStep) onStep('Reading photo ' + (i + 1) + ' of ' + images.length + '…');
        const r = await w.recognize(images[i]);
        out.push((r && r.data && r.data.text) || '');
      }
      return out;
    } finally { try { await w.terminate(); } catch (_) { } }
  }

  /* A PDF page's text, put back into lines: items sharing a baseline are one
     line, left to right, with a wide gap kept as a wide gap (a table cell). */
  function linesOfPage(items) {
    const rows = [];
    items.filter(it => it.str && it.str.trim()).forEach(it => {
      const y = it.transform[5], x = it.transform[4], w = it.width || 0;
      let r = rows.find(r => Math.abs(r.y - y) < 3);
      if (!r) rows.push(r = { y, parts: [] });
      r.parts.push({ x, w, s: it.str });
    });
    rows.sort((a, b) => b.y - a.y);
    return rows.map(r => {
      r.parts.sort((a, b) => a.x - b.x);
      let line = '', end = null;
      r.parts.forEach(p => {
        if (end !== null) line += (p.x - end > 12 ? '   ' : (p.x - end > 1 ? ' ' : ''));
        line += p.s; end = p.x + p.w;
      });
      return line.replace(/\s+$/, '');
    }).join('\n');
  }

  async function pdfPages(file, onStep) {
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const texts = [], pictures = [];
    for (let p = 1; p <= doc.numPages; p++) {
      if (onStep) onStep('Reading ' + file.name + ' page ' + p + ' of ' + doc.numPages + '…');
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const text = linesOfPage(tc.items);
      if (text.replace(/\s/g, '').length >= 30) { texts.push(text); continue; }
      /* a scanned page: draw it and OCR the picture */
      const vp = page.getViewport({ scale: 2.5 });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      pictures.push(c);
      texts.push(null);
    }
    return { texts, pictures };
  }

  /* Every file to text. ocred says whether any of it came off a picture. */
  async function textOf(files, onStep) {
    const parts = [], pics = [];
    for (const f of files) {
      const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      if (isPdf) {
        const r = await pdfPages(f, onStep);
        let k = 0;
        r.texts.forEach(t => { if (t !== null) parts.push(t); else { pics.push(r.pictures[k++]); parts.push(null); } });
      } else { pics.push(f); parts.push(null); }
    }
    const read = pics.length ? await ocr(pics, onStep) : [];
    let k = 0;
    return { text: parts.map(t => t !== null ? t : read[k++]).join('\n'), ocred: pics.length > 0 };
  }

  /* ---------------- parse: text in, order out ---------------- */

  const key = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const pad = n => String(n).padStart(2, '0');
  const yr = y => { y = +y; return y < 100 ? 2000 + y : y; };
  function iso(y, m, d) {
    y = yr(y); m = +m; d = +d;
    if (!(y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1)) return null;
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    if (d > last) return null;
    return y + '-' + pad(m) + '-' + pad(d);
  }
  const lastDay = (y, m) => iso(y, m, new Date(Date.UTC(yr(y), +m, 0)).getUTCDate());
  const monIx = s => MON.indexOf(String(s).slice(0, 3).toUpperCase()) + 1;
  const MONRX = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';

  /* Every date in a line, in order: [{iso, at, end, month}] (month = only a
     month and a year was written, so the date is the last day of it). */
  function datesIn(line) {
    const found = [];
    const take = (rx, fn) => { let m; rx.lastIndex = 0; while ((m = rx.exec(line))) { const d = fn(m); if (d && !found.some(f => m.index < f.end && m.index + m[0].length > f.at)) found.push({ iso: d.iso, month: !!d.month, at: m.index, end: m.index + m[0].length }); } };
    take(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g, m => ({ iso: iso(m[1], m[2], m[3]) }));
    take(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4}|\d{2})\b/g, m => ({ iso: iso(m[3], m[2], m[1]) }));
    take(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s\\-.]*' + MONRX + '\\.?[\\s\\-.,]*(\\d{4}|\\d{2})\\b', 'gi'), m => ({ iso: iso(m[3], monIx(m[2]), m[1]) }));
    take(new RegExp('\\b' + MONRX + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b', 'gi'), m => ({ iso: iso(m[3], monIx(m[1]), m[2]) }));
    take(new RegExp('\\b' + MONRX + "\\.?[\\s\\-'’,/]*(\\d{4}|\\d{2})\\b(?![,.]\\d)", 'gi'), m => ({ iso: lastDay(m[2], monIx(m[1])), month: true }));
    take(/\b(\d{1,2})[\/\-.](20\d{2})\b/g, m => ({ iso: lastDay(m[2], m[1]), month: true }));
    take(/\b(20\d{2})[\/\-.](\d{1,2})\b/g, m => ({ iso: lastDay(m[1], m[2]), month: true }));
    /* a month name with no year: the year is worked out by the caller */
    { const rx = new RegExp('\\b' + MONRX + '\\b\\.?', 'gi'); let m;
      while ((m = rx.exec(line))) if (!found.some(f => m.index < f.end && m.index + m[0].length > f.at)) found.push({ iso: null, month: true, mon: monIx(m[1]), at: m.index, end: m.index + m[0].length }); }
    return found.filter(f => f.iso || f.mon).sort((a, b) => a.at - b.at);
  }

  /* Seed quantities in a line: whole numbers of 500 or more. A number with
     decimals is money, one with a leading 0 is a reference, and one inside a
     date is part of the date. A 4 or 5 digit number with no comma counts only
     on a line that is plainly about seeds, or an address postcode would. */
  const SEEDWORD = /\b(seeds?|qty|quantity|pcs|nos|units?|biji|ea|delivery|deliver)\b/i;
  function qtysIn(line, dates, plain) {
    const out = [], rx = /(?:RM\s*)?\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b|(?:RM\s*)?\b\d+(?:\.\d+)?\s*[kK]\b|(?:RM\s*)?\b\d+(?:\.\d+)?\b/gi;
    let m;
    while ((m = rx.exec(line))) {
      const s = m[0], kilo = /[kK]$/.test(s);
      /* 10,000.00 SEEDS is a quantity: a whole number written with .00 counts
         when a seed word follows it. 3.20 and 32,000.00 stay money. */
      const unitAfter = /^\s*(seeds?|biji|pcs|nos|units?)\b/i.test(line.slice(m.index + s.length, m.index + s.length + 12));
      if (/^RM/i.test(s) || (/\.\d/.test(s) && !kilo && !(/\.0+$/.test(s) && unitAfter))) continue;
      if (dates.some(d => m.index < d.end && m.index + s.length > d.at)) continue;
      if (/^0/.test(s)) continue;
      const after = line.slice(m.index + s.length, m.index + s.length + 3);
      if (/^\s*%/.test(after) || (/^\.\d/.test(after) && !/\.\d/.test(s))) continue;
      const n = kilo ? Math.round(parseFloat(s) * 1000) : Math.round(+s.replace(/,/g, ''));
      if (!(n >= 500 && n <= 5000000)) continue;
      if (n >= 1990 && n <= 2100 && !/,/.test(s)) continue;
      if (!/,/.test(s) && !kilo && !plain && !dates.length && !SEEDWORD.test(line)) continue;
      out.push({ n, at: m.index });
    }
    return out;
  }

  const NOT_A_DELIVERY = /\b(sub\s*-?\s*total|grand\s*total|total|amount\s+due|tel|fax|phone|e-?mail|www|bank|account|a\/c|jalan|lorong|taman|road|postcode|sarawak|sabah|johor|selangor|kuala lumpur|malaysia)\b|@/i;
  const FOC = /\bF\.?\s?O\.?\s?C\b|free\s+of\s+charge|\bfree\b|\bbonus\b|\bcomplimentary\b/i;
  const OUR_NAME = /mega\s*jutamas|\bmjm\b/i;

  function bestHint(text, hints) {
    const T = ' ' + key(text) + ' ', words = new Set(String(text).toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean));
    const STOP = new Set(['SDN', 'BHD', 'BERHAD', 'PLANTATION', 'PLANTATIONS', 'SERVICES', 'SERVICE', 'ENTERPRISE', 'SEEDS', 'SEED', 'HYBRID', 'HYBRIDA', 'THE', 'AND', 'CO', 'COMPANY', 'TRADING', 'UNITED', 'GROUP']);
    let best = null;
    (hints || []).forEach(h => {
      if (!h || OUR_NAME.test(h)) return;
      const k = key(h);
      let score = 0;
      if (k.length >= 4 && T.includes(k)) score = 100 + k.length;
      else {
        const ws = String(h).toUpperCase().split(/[^A-Z0-9]+/).filter(w => w.length >= 2 && !STOP.has(w));
        const hit = ws.filter(w => words.has(w)).length;
        if (hit && ws.length) score = 10 * hit + (hit === ws.length ? 20 : 0) + (ws[0] && words.has(ws[0]) ? 5 : 0);
      }
      if (score > (best ? best.score : 0)) best = { h, score };
    });
    return best ? best.h : '';
  }

  function parse(text, hints) {
    hints = hints || {};
    const raw = String(text || '').replace(/\r/g, '');
    const lines = raw.split('\n').flatMap(l => l.split(/;/)).map(l => l.replace(/[ \t]+$/, '')).filter(l => l.trim());
    const notes = [];

    /* PO number */
    let po = '';
    const poRx = /\b(?:P\s*\.?\s*O\s*\.?|purchase\s+order)\s*(?:no\.?|number|num\.?|#)?\s*[:#.\-]?\s*([A-Z0-9][A-Z0-9\/\-]*\d[A-Z0-9\/\-]*)/i;
    for (let i = 0; i < lines.length && !po; i++) {
      const m = lines[i].match(poRx);
      if (m && !/^(19|20)\d{2}$/.test(m[1])) po = m[1];
      else if (/^\s*(?:P\s*\.?\s*O\s*\.?|purchase\s+order)\s*(?:no\.?|number|#)?\s*[:#]?\s*$/i.test(lines[i]) && lines[i + 1]) {
        const n = lines[i + 1].trim().match(/^([A-Z0-9][A-Z0-9\/\-]*\d[A-Z0-9\/\-]*)/i);
        if (n) po = n[1];
      }
    }
    if (!po) { const m = raw.match(/\b(?:order|doc(?:ument)?|ref(?:erence)?)?\s*no\.?\s*[:#]\s*([A-Z0-9\/\-]*\d{3,}[A-Z0-9\/\-]*)/i); if (m) po = m[1]; }

    /* order date: a line saying Date that is not a delivery date */
    let orderDate = '', orderLine = -1;
    lines.forEach((l, i) => {
      if (orderDate) return;
      if (/\bdate\b/i.test(l) && !/deliver|due|required|expect|arriv|ship|eta|valid/i.test(l)) {
        const d = datesIn(l).find(d => !d.month) || (lines[i + 1] && datesIn(lines[i + 1]).find(d => !d.month));
        if (d) { orderDate = d.iso; orderLine = i; }
      }
    });
    if (!orderDate) {
      for (let i = 0; i < lines.length; i++) { const d = datesIn(lines[i]).find(d => !d.month); if (d && !qtysIn(lines[i], datesIn(lines[i])).length) { orderDate = d.iso; orderLine = i; break; } }
    }

    /* supplier: a name the schedule already uses, else the company line that is not us */
    let supplier = bestHint(raw, hints.suppliers);
    if (!supplier) {
      const l = lines.find(l => /\b(sdn\.?\s*bhd|berhad|enterprise|plantations?)\b/i.test(l) && !OUR_NAME.test(l));
      if (l) supplier = l.replace(/^\s*(to|supplier|vendor|messrs\.?|m\/s)\s*[:.]?\s*/i, '').replace(/\s{2,}.*/, '').trim();
    }

    /* breed: a breed the schedule already uses, else a line naming a hybrid */
    let breed = bestHint(raw, hints.breeds);
    if (!breed) {
      const l = lines.find(l => /\b(hybrida?|d\s*x\s*p|dxp|tenera)\b/i.test(l));
      if (l) { const m = l.match(/([A-Za-z][A-Za-z0-9 ]{0,30}\b(?:hybrida?|d\s*x\s*p|dxp|tenera)\b[A-Za-z0-9 ]{0,12})/i); breed = (m ? m[1] : l).replace(/\s{2,}/g, ' ').trim(); }
    }

    /* deliveries: every month (and year) paired with its seeds.
       - a line with a month and seeds: one delivery, or one per month where
         a line carries several (Jan 2026 30,000  Feb 2026 30,000)
       - months across one line and the seeds under them on the next
       - a month with no year takes the year written above it, else the
         order year (the next year for a month before the order month) */
    const deliveries = [], foc = [], used = new Set();
    let totalOnPo = 0;
    const oy = orderDate ? +orderDate.slice(0, 4) : new Date().getFullYear(), om = orderDate ? +orderDate.slice(5, 7) : 1;
    const dueOf = (d, i) => {
      if (!d) return '';
      if (d.iso) return d.iso;
      for (let k = i; k >= Math.max(0, i - 6); k--) { const y = String(lines[k]).match(/\b(20\d{2})\b/); if (y && !datesIn(lines[k]).some(x => x.iso && !x.month) && (k === i || /deliver|schedule|year|\b20\d{2}\b\s*$/i.test(lines[k]))) return lastDay(+y[1], d.mon); }
      return lastDay(d.mon < om ? oy + 1 : oy, d.mon);
    };
    const pair = (ds, qs, i, inOrder) => {
      const left = qs.slice();
      ds.forEach(d => {
        let k = inOrder ? 0 : left.findIndex(q => q.at > d.at);
        if (k < 0) k = left.length - 1;
        if (k < 0) return;
        deliveries.push({ due_date: dueOf(d, i), qty: left[k].n, remark: '' });
        left.splice(k, 1);
      });
    };
    lines.forEach((l, i) => {
      if (used.has(i)) return;
      const ds = datesIn(l), qs = qtysIn(l, ds);
      if (/\btotal\b/i.test(l) && qs.length && !/sub\s*-?\s*total/i.test(l)) { totalOnPo = Math.max(totalOnPo, qs[0].n); return; }
      if (NOT_A_DELIVERY.test(l)) return;
      const months = ds.filter(d => d.month || d.iso !== orderDate);
      if (!qs.length) {
        if (months.length >= 2 && lines[i + 1]) {
          const nds = datesIn(lines[i + 1]), nqs = qtysIn(lines[i + 1], nds, true);
          if (!nds.length && nqs.length === months.length) { used.add(i + 1); pair(months, nqs, i, true); }
        }
        return;
      }
      if (i === orderLine && !ds.some(d => d.month) && ds.length <= 1 && !/deliver/i.test(l)) return;
      const f = l.search(FOC);
      if (f >= 0 && f <= qs[0].at) { foc.push(qs[0].n); return; }
      if (f > qs[0].at && qs[1] && qs[1].at > f) foc.push(qs[1].n);
      const seeds = f > qs[0].at ? qs.filter(q => q.at < f) : qs;
      if (months.length >= 2 && seeds.length >= 2) { pair(months, seeds, i); return; }
      let due = dueOf(months.find(d => d.month) || months[0], i);
      if (!due && i > 0) { const up = datesIn(lines[i - 1]); const prevQ = qtysIn(lines[i - 1], up); if (!prevQ.length && up.length) due = dueOf(up[up.length - 1], i - 1); }
      deliveries.push({ due_date: due, qty: seeds[0].n, remark: '' });
    });

    /* one item line with the quantity, and the delivery months written apart
       with no seeds on them: the months are kept for the office to split */
    if (!deliveries.length) {
      const l = lines.find(l => /\b(qty|quantity)\b/i.test(l) && qtysIn(l, datesIn(l)).length);
      if (l) deliveries.push({ due_date: '', qty: qtysIn(l, datesIn(l))[0].n, remark: '' });
    }

    /* a delivery with no date of its own takes the date of a Delivery line */
    if (deliveries.length === 1 && !deliveries[0].due_date) {
      const l = lines.find(l => /deliver|due|required|eta/i.test(l) && datesIn(l).length);
      if (l) { const ds = datesIn(l), i = lines.indexOf(l); deliveries[0].due_date = dueOf(ds.find(d => d.iso !== orderDate) || ds[0], i); }
    }

    const sum = deliveries.reduce((a, d) => a + d.qty, 0);
    if (totalOnPo && sum && totalOnPo !== sum && deliveries.length > 1 && deliveries.some(d => d.qty === totalOnPo)) {
      /* the item line carried the whole order beside its schedule: drop it */
      const i = deliveries.findIndex(d => d.qty === totalOnPo && !d.due_date);
      if (i >= 0) deliveries.splice(i, 1);
    }
    const sum2 = deliveries.reduce((a, d) => a + d.qty, 0);
    if (totalOnPo && sum2 && totalOnPo !== sum2) notes.push('PO total ' + totalOnPo.toLocaleString('en-MY') + ', deliveries ' + sum2.toLocaleString('en-MY') + '.');
    if (!po) notes.push('No PO number.');
    if (!orderDate) notes.push('No order date.');

    return {
      po_no: po, order_date: orderDate, supplier, breed,
      deliveries,
      remark: foc.length ? 'FOC not counted: ' + foc.map(n => n.toLocaleString('en-MY')).join(', ') + ' seeds.' : '',
      notes: notes.join(' ')
    };
  }

  async function read(files, hints, onStep) {
    const r = await textOf(files, onStep);
    const order = parse(r.text, hints);
    if (r.ocred) order.notes = ('Read from a photo: check carefully. ' + (order.notes || '')).trim();
    order.text = r.text;
    return order;
  }

  g.MJMPoOcr = { read, parse, textOf, datesIn, qtysIn, linesOfPage };
})(typeof window !== 'undefined' ? window : globalThis);
