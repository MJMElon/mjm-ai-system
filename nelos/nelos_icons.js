/* NELOS icons — ONE set, drawn the same way on every NELOS page.

   The office asked for every icon in NELOS "in illustrated form" and the
   palette kept. So each icon is two layers in ONE colour: a soft filled
   shape (the colour at a fifth of its strength) under a line drawing of
   the same thing. The colour is currentColor, so a button that is green
   (Solve) or red (Delete) draws its icon green or red with no second copy
   of the icon, and the magenta/plum of the module comes from the page.

   Use: NelosIcons.svg('view', 16) for a string, or put
   <span data-nli="gear"></span> in the markup and call NelosIcons.paint()
   (it runs by itself once the page has loaded). The words stay on the
   button's title and aria-label: an icon is never the only name a button
   has. */
(function (global) {
  'use strict';
  var T = ' fill="currentColor" fill-opacity=".18" stroke="none"';
  var P = {
    view:  '<circle cx="10.5" cy="10.5" r="6.5"' + T + '/><circle cx="10.5" cy="10.5" r="6.5"/>' +
           '<path d="M8 8.6a3.2 3.2 0 0 1 2.5-1.3"/><path d="M15.4 15.4L20.5 20.5"/>',
    edit:  '<path d="M4 20l1-4.2L15.6 5.2a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19 4 20z"' + T + '/>' +
           '<path d="M4 20l1-4.2L15.6 5.2a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19 4 20z"/>' +
           '<path d="M13.8 7l3.2 3.2"/><path d="M12 20h8"/>',
    solve: '<circle cx="12" cy="12" r="8.5"' + T + '/><circle cx="12" cy="12" r="8.5"/>' +
           '<path d="M8.2 12.3l2.6 2.6 5-5.4"/>',
    close: '<path d="M12 3l7 2.8v5.4c0 4.3-3 7.6-7 9.3-4-1.7-7-5-7-9.3V5.8z"' + T + '/>' +
           '<path d="M12 3l7 2.8v5.4c0 4.3-3 7.6-7 9.3-4-1.7-7-5-7-9.3V5.8z"/>' +
           '<path d="M7.6 12.2l2 2 3.6-3.8"/><path d="M11.4 14.2l.6.6 3.8-4.2"/>',
    del:   '<path d="M6.5 7.5h11l-.9 11.3a1.8 1.8 0 0 1-1.8 1.7H9.2a1.8 1.8 0 0 1-1.8-1.7z"' + T + '/>' +
           '<path d="M6.5 7.5h11l-.9 11.3a1.8 1.8 0 0 1-1.8 1.7H9.2a1.8 1.8 0 0 1-1.8-1.7z"/>' +
           '<path d="M4.5 7.5h15"/><path d="M9.5 7.5V5.2c0-.7.5-1.2 1.2-1.2h2.6c.7 0 1.2.5 1.2 1.2v2.3"/>' +
           '<path d="M10.3 11v5.5M13.7 11v5.5"/>',
    gear:  '<path d="M12 2.8l1.7 1.9 2.5-.5.8 2.4 2.4.8-.5 2.5 1.9 1.7-1.9 1.7.5 2.5-2.4.8-.8 2.4-2.5-.5L12 21.2l-1.7-1.9-2.5.5-.8-2.4-2.4-.8.5-2.5L3.2 12l1.9-1.7-.5-2.5 2.4-.8.8-2.4 2.5.5z"' + T + '/>' +
           '<path d="M12 2.8l1.7 1.9 2.5-.5.8 2.4 2.4.8-.5 2.5 1.9 1.7-1.9 1.7.5 2.5-2.4.8-.8 2.4-2.5-.5L12 21.2l-1.7-1.9-2.5.5-.8-2.4-2.4-.8.5-2.5L3.2 12l1.9-1.7-.5-2.5 2.4-.8.8-2.4 2.5.5z"/>' +
           '<circle cx="12" cy="12" r="3.2"/>',
    lock:  '<rect x="5" y="10.5" width="14" height="10" rx="2.4"' + T + '/>' +
           '<rect x="5" y="10.5" width="14" height="10" rx="2.4"/>' +
           '<path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/><path d="M12 14.4v2.4"/>',
    doc:   '<path d="M6.5 3.5h7.5l4.5 4.5v11.2c0 .7-.6 1.3-1.3 1.3H6.5c-.7 0-1.3-.6-1.3-1.3V4.8c0-.7.6-1.3 1.3-1.3z"' + T + '/>' +
           '<path d="M6.5 3.5h7.5l4.5 4.5v11.2c0 .7-.6 1.3-1.3 1.3H6.5c-.7 0-1.3-.6-1.3-1.3V4.8c0-.7.6-1.3 1.3-1.3z"/>' +
           '<path d="M14 3.5V8h4.5"/><path d="M8.5 12.5h7M8.5 16h5"/>',
    pin:   '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"' + T + '/>' +
           '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/>' +
           '<circle cx="12" cy="10" r="2.4"/>',
    back:  '<path d="M14.5 6.5L9 12l5.5 5.5"/>',
    reopen:'<circle cx="12" cy="12" r="8.5"' + T + '/>' +
           '<path d="M7.2 9.2A5.6 5.6 0 1 1 6.6 13.6"/><path d="M6.8 5.6v3.8h3.8"/>',
    open:  '<rect x="4" y="6" width="14" height="14" rx="2.4"' + T + '/>' +
           '<rect x="4" y="6" width="14" height="14" rx="2.4"/><path d="M13 4h7v7"/><path d="M20 4l-8.5 8.5"/>',
    folder:'<path d="M3.5 7.2c0-1 .8-1.7 1.7-1.7h4.4l2 2.2h7.2c1 0 1.7.8 1.7 1.7v8.4c0 1-.8 1.7-1.7 1.7H5.2c-1 0-1.7-.8-1.7-1.7z"' + T + '/>' +
           '<path d="M3.5 7.2c0-1 .8-1.7 1.7-1.7h4.4l2 2.2h7.2c1 0 1.7.8 1.7 1.7v8.4c0 1-.8 1.7-1.7 1.7H5.2c-1 0-1.7-.8-1.7-1.7z"/>' +
           '<path d="M3.5 10.5h17"/>',
    warn:  '<path d="M12 4l8.5 15H3.5z"' + T + '/><path d="M12 4l8.5 15H3.5z"/>' +
           '<path d="M12 10v4"/><path d="M12 16.8v.2"/>',
    box:   '<path d="M4 8l8-4 8 4v8.5l-8 4-8-4z"' + T + '/><path d="M4 8l8-4 8 4v8.5l-8 4-8-4z"/>' +
           '<path d="M4 8l8 4 8-4M12 12v8.5"/>',
    play:  '<circle cx="12" cy="12" r="8.5"' + T + '/><circle cx="12" cy="12" r="8.5"/>' +
           '<path d="M10.2 8.8v6.4l5-3.2z"/>',
    sprout:'<path d="M12 21v-8"/><path d="M12 13c0-4-3-6.5-7.5-6.5 0 4.2 3 6.5 7.5 6.5z"' + T + '/>' +
           '<path d="M12 13c0-4-3-6.5-7.5-6.5 0 4.2 3 6.5 7.5 6.5z"/>' +
           '<path d="M12 11c0-3.6 2.6-6 6.8-6 0 3.8-2.7 6-6.8 6z"' + T + '/><path d="M12 11c0-3.6 2.6-6 6.8-6 0 3.8-2.7 6-6.8 6z"/>' +
           '<path d="M7 21h10"/>',
    leaf:  '<path d="M5 19c0-8.5 5.5-14 15-14 0 9.5-5.5 15-14 15"' + T + '/>' +
           '<path d="M5 19c0-8.5 5.5-14 15-14 0 9.5-5.5 15-14 15"/><path d="M4 20l9-9"/>',
    phone: '<rect x="6.5" y="2.8" width="11" height="18.4" rx="2.4"' + T + '/>' +
           '<rect x="6.5" y="2.8" width="11" height="18.4" rx="2.4"/><path d="M10.5 5.8h3"/><path d="M11.4 18h1.2"/>',
    clip:  '<rect x="5" y="4.5" width="14" height="16.5" rx="2.2"' + T + '/>' +
           '<rect x="5" y="4.5" width="14" height="16.5" rx="2.2"/>' +
           '<rect x="9" y="3" width="6" height="3.4" rx="1"/><path d="M8.5 11h7M8.5 14.5h7M8.5 18h4"/>',
    tag:   '<path d="M3.5 12.2V4.8c0-.7.6-1.3 1.3-1.3h7.4l8.3 8.3a1.6 1.6 0 0 1 0 2.3l-6.1 6.1a1.6 1.6 0 0 1-2.3 0z"' + T + '/>' +
           '<path d="M3.5 12.2V4.8c0-.7.6-1.3 1.3-1.3h7.4l8.3 8.3a1.6 1.6 0 0 1 0 2.3l-6.1 6.1a1.6 1.6 0 0 1-2.3 0z"/>' +
           '<circle cx="8" cy="8" r="1.6"/>',
    x:     '<circle cx="12" cy="12" r="8.5"' + T + '/><path d="M9 9l6 6M15 9l-6 6"/>'
  };

  function svg(name, size) {
    var body = P[name];
    if (!body) return '';
    var s = size || 18;
    return '<svg class="nli nli-' + name + '" viewBox="0 0 24 24" width="' + s + '" height="' + s + '"' +
      ' fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"' +
      ' stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  function paint(root) {
    var els = (root || document).querySelectorAll('[data-nli]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.getAttribute('data-nli-done') === '1') continue;
      var html = svg(el.getAttribute('data-nli'), +el.getAttribute('data-nli-size') || 0);
      if (!html) continue;
      el.innerHTML = html;
      el.setAttribute('data-nli-done', '1');
    }
  }

  /* The ribbon's Portal pill KEEPS ITS WORDS. It was redrawn as a round
     icon for a day and the office asked for "Back to Portal" back; only
     each NELOS page's own way back is the round icon. */

  /* The one round back button, used for the ribbon pill and for each
     page's own way back (class nl-back-btn). */
  var CSS =
    '.nl-back-btn{display:inline-flex !important;align-items:center;justify-content:center;' +
    'width:38px;height:38px;padding:0 !important;border-radius:999px;border:1.5px solid #f2cfe7;' +
    'background:#fff;color:#913673;text-decoration:none;box-shadow:0 3px 10px rgba(188,73,150,.10);' +
    'transition:background .15s,transform .15s;flex-shrink:0;cursor:pointer;}' +
    '.nl-back-btn:hover{background:#f8e2f1;transform:translateX(-1px);}' +
    '.nl-back-btn svg{stroke-width:2.4;}' +
    'svg.nli{display:inline-block;vertical-align:middle;flex-shrink:0;}';
  function addCss() {
    if (document.getElementById('nli-css')) return;
    var st = document.createElement('style');
    st.id = 'nli-css';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }
  addCss();

  function boot() { paint(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* Which drawing each NELOS system wears. The module row keeps its own
     emoji in the database; the screen draws this set instead so every icon
     in NELOS is one style. A system not listed falls back to a box. */
  var MODULE = { operation: 'sprout', nursery_ops: 'leaf', scan: 'phone',
                 mobile: 'folder', audit: 'clip', seal: 'tag' };
  function moduleSvg(key, size) { return svg(MODULE[key] || 'box', size); }

  global.NelosIcons = { svg: svg, paint: paint, moduleSvg: moduleSvg, names: Object.keys(P) };
})(window);
