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
      write(read().filter(function (x) { return x.group === d.group || usable(find(x)); }));
    }, 400);
  }, false);

  function find(x) {
    var all, i;
    if (x.by === 'id') return document.getElementById(x.val);
    if (x.by === 'onclick') all = document.querySelectorAll('[onclick]');
    else all = document.querySelectorAll('[' + x.by + ']');
    for (i = 0; i < all.length; i++) {
      var v = x.by === 'onclick' ? all[i].getAttribute('onclick') : all[i].getAttribute(x.by);
      if (v === x.val && describe(all[i])) return all[i];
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
