/* ── shared_page_memory.js ────────────────────────────────────────────────
   Two things every office page does the same way, asked for in one line:

     "for all pages, if refresh it should stay on that page. If highlight do
      not pop out anything ... if highlight just remain highlight, if click
      in only click in."

   1. A REFRESH STAYS ON THE TAB YOU WERE ON.
      Every page here is one HTML file with tabs and sub-tabs drawn inside
      it, so a reload used to land on the first tab every time. This file
      remembers the tab buttons pressed on this page (per browser tab, in
      sessionStorage) and, on a RELOAD only, presses them again in the order
      they were last pressed. Opening the page fresh from a link still lands
      where it always did.

      It replays a PRESS rather than calling a function, so the page's own
      handler does the switching exactly as when a person clicks, with its
      `this` and its active classes. Only tab-like buttons are remembered:
      an element whose onclick starts with one of the page's tab switchers,
      or a button carrying data-tab / data-view / data-sub / role="tab".
      Nothing that saves, opens a dialog or leaves the page is ever pressed
      again.

   2. A DRAG THAT SELECTS TEXT IS NOT A CLICK.
      Many rows open something when clicked. A person dragging across one to
      highlight (and copy) its text fired that click on mouse-up, so the
      record opened over the text they were selecting. A click that ended a
      drag of more than a few pixels AND left text selected is stopped here,
      before any page handler sees it. A plain click opens as before; typing
      boxes, dropdowns and editable text are never touched.

   Loaded on every office page, in the head, with nothing to wait for. It
   depends on nothing and never throws: storage that cannot be read is a
   page that simply does not remember. */
(function () {
  'use strict';
  if (window.__mjmPageMemory) return;
  window.__mjmPageMemory = true;

  /* ── 2. Highlight is not a click ───────────────────────────────────── */
  var down = null;
  window.addEventListener('mousedown', function (e) {
    down = { x: e.clientX, y: e.clientY };
  }, true);
  function isTyping(el) {
    if (!el || !el.closest) return false;
    return !!el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
  }
  window.addEventListener('click', function (e) {
    var d = down; down = null;
    if (!d || e.button !== 0 || isTyping(e.target)) return;
    var moved = Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y);
    if (moved < 5) return;
    var sel = window.getSelection ? window.getSelection() : null;
    if (!sel || sel.isCollapsed || !String(sel).trim()) return;
    e.stopImmediatePropagation();
    e.preventDefault();
  }, true);

  /* ── 1. A refresh stays where you were ─────────────────────────────── */
  var SWITCHERS = /^\s*(switch[A-Za-z]*|select[A-Za-z]*Tab|setView|showView|openSettings|sideGo|setTab|selectTab|goTab|showTab|showSection|switchSection)\s*\(/;
  var KEY = 'mjm_page_memory:' + location.pathname;
  var MAX_AGE_MS = 12 * 60 * 60 * 1000;

  function read() {
    try { var v = JSON.parse(sessionStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; }
    catch (_) { return []; }
  }
  function write(list) {
    try { sessionStorage.setItem(KEY, JSON.stringify(list)); } catch (_) {}
  }

  /* What a press is remembered by, and the GROUP it belongs to: a later
     press in the same group replaces the earlier one (two main tabs are
     one place, not two). */
  function describe(el) {
    if (!el || !el.getAttribute) return null;
    var oc = el.getAttribute('onclick') || '';
    var m = oc.match(SWITCHERS);
    if (m) return { by: 'onclick', val: oc, group: 'fn:' + m[1] };
    var attrs = ['data-tab', 'data-view', 'data-sub'];
    for (var i = 0; i < attrs.length; i++) {
      var a = el.getAttribute(attrs[i]);
      if (a != null && a !== '' && /^(BUTTON|A|LI)$/.test(el.tagName)) {
        if (el.tagName === 'A' && /^(?!#|javascript:)\S/.test(el.getAttribute('href') || '')) return null;
        return { by: attrs[i], val: a, group: 'attr:' + attrs[i] };
      }
    }
    if (el.getAttribute('role') === 'tab' && el.id) return { by: 'id', val: el.id, group: 'role:tab' };
    return null;
  }
  function tabOf(target) {
    var el = target && target.closest ? target : null;
    for (var n = 0; el && n < 4; n++, el = el.parentElement) {
      var d = describe(el);
      if (d) return d;
    }
    return null;
  }
  var replaying = false;
  window.addEventListener('click', function (e) {
    if (replaying || !e.isTrusted) return;
    var d = tabOf(e.target);
    if (!d) return;
    var list = read().filter(function (x) { return x.group !== d.group; });
    list.push({ by: d.by, val: d.val, group: d.group, at: Date.now() });
    write(list.slice(-8));
    /* A press that hides other tabs (a main tab hiding the sub-tabs of the
       one before it) makes those presses history: they are not where the
       person is any more, so they are forgotten. */
    setTimeout(function () {
      write(read().filter(function (x) { return x.popup || x.group === d.group || usable(find(x)); }));
    }, 400);
  }, false);

  /* ── 1b. A window that was OPEN stays open ─────────────────────────────
     "如果Hover已经click了出来，refresh应该要remain。就是remain我看到的page."
     A press that opened a window (a modal, a drawer, a record laid over
     the page) is remembered too, and pressed again after the tabs on a
     reload. What counts as a window is a fixed layer that was not there
     before the press and covers a fair part of the screen, found at three
     points of the viewport, so a toast or a side bar is not one. The
     window closing (the cross, the backdrop, Esc) forgets it. A press
     whose button reads as a write (save, delete, verify ...) is never
     remembered, whatever it opened. */
  var WRITES = /\b(save|delete|del|remove|submit|verify|approve|reject|confirm|publish|lock|unlock|sign|send|upload|check|uncheck|clear|reset|close|cancel|logout|sign ?out|print|download|export)\b|保存|删除|确认/i;
  function windowLayer() {
    var w = window.innerWidth, h = window.innerHeight;
    var pts = [[w * 0.5, h * 0.5], [w * 0.7, h * 0.45], [w * 0.5, h * 0.3]];
    for (var p = 0; p < pts.length; p++) {
      var top = document.elementFromPoint(pts[p][0], pts[p][1]);
      for (var el = top; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        var cs = getComputedStyle(el);
        if (cs.position !== 'fixed') continue;
        var r = el.getBoundingClientRect();
        if (r.width * r.height >= w * h * 0.06) return el;
      }
    }
    return null;
  }
  function pathOf(el) {
    var parts = [];
    for (var n = el; n && n !== document.body && !n.id; n = n.parentElement) {
      var i = 1, s = n;
      while ((s = s.previousElementSibling)) if (s.tagName === n.tagName) i++;
      parts.unshift(n.tagName + ':' + i);
    }
    var a = el;
    while (a && a !== document.body && !a.id) a = a.parentElement;
    return { anchor: a && a.id ? a.id : '', path: parts.join('>') };
  }
  function textOf(el) { return String(el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80); }
  function popupTarget(target) {
    if (!target || !target.closest || isTyping(target)) return null;
    var el = target.closest('[onclick]') || target;
    var btn = target.closest('button, a, [role="button"], [onclick]') || el;
    if (WRITES.test(textOf(btn) + ' ' + (btn.getAttribute('title') || '') + ' ' + (btn.getAttribute('aria-label') || '') + ' ' + (btn.getAttribute('onclick') || ''))) return null;
    if (btn.tagName === 'A' && /^(?!#|javascript:)\S/.test(btn.getAttribute('href') || '')) return null;
    if (el.getAttribute('onclick')) return { by: 'onclick', val: el.getAttribute('onclick'), popup: 1 };
    if (el.id) return { by: 'id', val: el.id, popup: 1 };
    var p = pathOf(el);
    return { by: 'path', val: p.path, anchor: p.anchor, text: textOf(el), popup: 1 };
  }
  function forgetPopups() {
    var list = read(), kept = list.filter(function (x) { return !x.popup; });
    if (kept.length !== list.length) write(kept);
  }
  var before = null;
  window.addEventListener('mousedown', function (e) { if (e.isTrusted) before = windowLayer(); }, true);
  window.addEventListener('click', function (e) {
    if (replaying || !e.isTrusted) return;
    var pre = before; before = null;
    if (tabOf(e.target)) return;
    var cand = popupTarget(e.target);
    setTimeout(function () {
      var post = windowLayer();
      if (!post) { forgetPopups(); return; }
      if (post === pre || !cand) return;
      var list = read().filter(function (x) { return !x.popup || (pre && x.layer); });
      cand.at = Date.now(); cand.group = 'popup:' + cand.at; cand.layer = 1;
      list.push(cand);
      write(list.slice(-10));
    }, 450);
  }, false);
  window.addEventListener('keyup', function (e) {
    if (e.key === 'Escape') setTimeout(function () { if (!windowLayer()) forgetPopups(); }, 300);
  }, true);

  function find(x) {
    var all, i;
    if (x.by === 'path') {
      var root = x.anchor ? document.getElementById(x.anchor) : document.body, el = root;
      if (!root) return null;
      var steps = x.val ? x.val.split('>') : [];
      for (i = 0; el && i < steps.length; i++) {
        var tag = steps[i].split(':')[0], k = +steps[i].split(':')[1], c = el.firstElementChild, hit = null;
        for (; c; c = c.nextElementSibling) if (c.tagName === tag && --k === 0) { hit = c; break; }
        el = hit;
      }
      if (el && textOf(el) === x.text) return el;
      var tagLast = steps.length ? steps[steps.length - 1].split(':')[0] : '*';
      all = root.querySelectorAll(tagLast);
      for (i = 0; i < all.length; i++) if (textOf(all[i]) === x.text && usable(all[i])) return all[i];
      return null;
    }
    if (x.by === 'id') return document.getElementById(x.val);
    if (x.by === 'onclick') all = document.querySelectorAll('[onclick]');
    else all = document.querySelectorAll('[' + x.by + ']');
    for (i = 0; i < all.length; i++) {
      var v = x.by === 'onclick' ? all[i].getAttribute('onclick') : all[i].getAttribute(x.by);
      if (v === x.val && (x.popup ? usable(all[i]) : describe(all[i]))) return all[i];
    }
    return null;
  }
  function usable(el) {
    if (!el || el.disabled) return false;
    if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false;
    return true;
  }

  function isReload() {
    try {
      var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (nav) return nav.type === 'reload';
      return performance.navigation && performance.navigation.type === 1;
    } catch (_) { return false; }
  }

  function replay() {
    var list = read().filter(function (x) { return x.at && Date.now() - x.at < MAX_AGE_MS; })
                     .sort(function (a, b) { return a.at - b.at; });
    if (!list.length) return;
    var i = 0, tries = 0;
    (function step() {
      if (i >= list.length) return;
      var el = find(list[i]);
      if (usable(el)) {
        replaying = true;
        try { el.click(); } catch (_) {}
        replaying = false;
        i++; tries = 0;
        setTimeout(step, 150);
        return;
      }
      /* The page draws some of its tabs after it has read the database,
         so wait for the button; give up on one that never comes and carry
         on with the rest. */
      if (++tries > 60) { i++; tries = 0; }
      setTimeout(step, 150);
    })();
  }

  if (!isReload()) { write([]); return; }
  function start() { setTimeout(replay, 300); }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start);
})();
