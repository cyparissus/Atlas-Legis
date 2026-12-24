/* Atlas Legis: what every page shares. No dependencies. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement, $ = function (s, c) { return (c || doc).querySelector(s); }, $$ = function (s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };
  var calm = matchMedia('(prefers-reduced-motion: reduce)');
  var AL = window.AL = { calm: function () { return calm.matches; } };

  // ── wordmark: the letters between A and L fold away on the way down ──────────
  var wm = $('.bar .wm'), mono = false;
  function measure() {
    if (!wm) return;
    var s = $$('span', wm), a = s[0], l = s[6], aR = a.offsetLeft + a.offsetWidth, lTo = aR + 0.5 - l.offsetLeft, lR = l.offsetLeft + l.offsetWidth + lTo;
    s.forEach(function (el, i) { if (i) el.style.setProperty('--to', (i < 6 ? aR - el.offsetLeft - el.offsetWidth * 0.5 : i === 6 ? lTo : lR - el.offsetLeft - el.offsetWidth * 0.5) + 'px'); });
  }
  function setMono(v) { if (v === mono || !wm) return; mono = v; wm.classList.toggle('is-mono', v); }
  measure(); if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(measure);
  var lastY = scrollY, turn = scrollY, dir = 1;
  function onScroll() {
    var y = Math.max(0, scrollY), d = y > lastY ? 1 : y < lastY ? -1 : dir;
    if (d !== dir) { dir = d; turn = lastY; }        // direction changed here
    root.classList.toggle('scrolled', y > 8);
    if (y < 60) setMono(false); else if (dir * (y - turn) > 24) setMono(dir > 0);
    lastY = y;
  }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // ── theme ──────────────────────────────────────────────────────────────────
  var tb = $('#theme-toggle');
  function label() { if (tb) tb.setAttribute('aria-label', root.getAttribute('data-theme') === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'); }
  if (tb) tb.addEventListener('click', function () {
    var t = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', t); try { localStorage.setItem('atlas-theme', t); } catch (e) {} label();
    dispatchEvent(new CustomEvent('al:theme', { detail: t }));
  });
  label();
  // Follow a change made in another tab, or on the map, when a page comes back from the cache.
  function syncTheme() { try { var t = localStorage.getItem('atlas-theme'); if ((t === 'dark' || t === 'light') && t !== root.getAttribute('data-theme')) { root.setAttribute('data-theme', t); label(); dispatchEvent(new CustomEvent('al:theme', { detail: t })); } } catch (e) {} }
  addEventListener('storage', syncTheme); addEventListener('pageshow', function (e) { if (e.persisted) { syncTheme(); shut(true); } });

  // ── index overlay (native dialog: focus trap, Escape and inert come with it) ─
  var dlg = $('#index'), open = $('#menu-open'), close = $('#menu-close');
  function shut(now) {
    if (!dlg || !dlg.open) return;
    if (now || calm.matches) { dlg.classList.remove('closing'); dlg.close(); root.style.overflow = ''; return; }
    dlg.classList.add('closing');
    setTimeout(function () { dlg.classList.remove('closing'); if (dlg.open) dlg.close(); root.style.overflow = ''; }, 370);
  }
  if (dlg && open) {
    open.addEventListener('click', function () { dlg.showModal(); root.style.overflow = 'hidden'; close.focus({ preventScroll: true }); });
    close.addEventListener('click', function () { shut(); });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); shut(); });
    dlg.addEventListener('close', function () { root.style.overflow = ''; open.focus({ preventScroll: true }); });
    // A link to the page you are already on just closes the index.
    dlg.addEventListener('click', function (e) { var a = e.target.closest('a'); if (a && a.pathname === location.pathname && !a.hash) { e.preventDefault(); shut(); } });
  }

  // Remember which school link was used, so its name can travel to the profile.
  doc.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href^="/schools/"]'); window.__alClicked = a && !e.metaKey && !e.ctrlKey ? a : null; }, true);

  // ── reveal on scroll. Content is visible by default: only things still below
  //    the fold when the script runs are ever hidden, and all return on print. ──
  AL.reveal = function (scope) {
    var els = $$('[data-rv]', scope); if (!els.length || calm.matches || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting || x.boundingClientRect.top < 0) { x.target.classList.remove('rv-wait'); io.unobserve(x.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (el) { if (el.getBoundingClientRect().top > innerHeight * .96) { el.classList.add('rv-wait'); void el.offsetWidth; el.classList.add('rv-in'); io.observe(el); } });
  };
  AL.reveal(doc);
  addEventListener('beforeprint', function () { $$('.rv-wait').forEach(function (e) { e.classList.remove('rv-wait'); }); });

  // ── sticky section strip: marks the section being read ──────────────────────
  var strip = $('.subnav');
  if (strip) {
    var links = $$('a[href^="#"]', strip), map = links.map(function (a) { return doc.getElementById(a.hash.slice(1)); }), tick = false, on = null, row = $('.subnav-in', strip) || strip;
    var mark = function () {
      tick = false; var y = innerHeight * .34, best = -1;
      map.forEach(function (el, i) { if (el && el.getBoundingClientRect().top <= y) best = i; });
      if (innerHeight + scrollY >= doc.body.scrollHeight - 4) best = map.length - 1;
      var a = links[best]; if (a === on) return;
      if (on) on.removeAttribute('aria-current'); on = a; if (!a) { row.scrollTo({ left: 0 }); return; }
      a.setAttribute('aria-current', 'location');
      if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: a.offsetLeft - row.clientWidth / 2 + a.offsetWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' });
    };
    addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(mark); } }, { passive: true }); mark();
  }

  // ── line charts: readout follows the pointer or the arrow keys ──────────────
  AL.charts = function (scope) { $$('[data-lc]', scope).forEach(function (fig) {
    var d = JSON.parse(fig.getAttribute('data-lc')), svg = $('svg', fig), out = $('.lc-read', fig), dot = $('.lc-dot', fig), rule = $('.lc-rule', fig), n = d.x.length, cur = n - 1;
    var rest = out ? out.innerHTML : '';
    function show(i) { cur = Math.max(0, Math.min(n - 1, i)); fig.classList.add('is-on'); dot.setAttribute('d', 'M' + d.x[cur] + ' ' + d.y[cur] + 'h0'); rule.setAttribute('x1', d.x[cur]); rule.setAttribute('x2', d.x[cur]); out.innerHTML = '<b>' + d.l[cur] + '</b> <span>' + d.t[cur] + '</span>'; }
    function hide() { fig.classList.remove('is-on'); out.innerHTML = rest; cur = n - 1; }
    svg.addEventListener('pointermove', function (e) { var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, x = (e.clientX - r.left) / r.width * vb.width, b = 0; d.x.forEach(function (v, i) { if (Math.abs(v - x) < Math.abs(d.x[b] - x)) b = i; }); show(b); });
    svg.addEventListener('pointerleave', hide);
    fig.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') { show(cur - 1); e.preventDefault(); } else if (e.key === 'ArrowRight') { show(cur + 1); e.preventDefault(); } else if (e.key === 'Escape') hide(); });
    fig.addEventListener('blur', hide);
  }); };
  AL.charts(doc);

  // ── moving rows after a sort, so one school can be followed (FLIP) ──────────
  AL.flip = function (parent, change) {
    var kids = Array.prototype.slice.call(parent.children);
    if (calm.matches || !parent.animate) return change();
    var vis = function (r) { return r.bottom > -200 && r.top < innerHeight + 200; }, from = new Map();
    kids.forEach(function (k) { if (!k.hidden) { var r = k.getBoundingClientRect(); if (vis(r)) from.set(k, r.top); } });
    change();
    Array.prototype.slice.call(parent.children).forEach(function (k) {
      if (k.hidden) return; var r = k.getBoundingClientRect(); if (!vis(r) && !from.has(k)) return;
      var a = from.has(k) ? from.get(k) : r.top + 60, dy = a - r.top; if (Math.abs(dy) < 1 || !vis(r)) return;
      dy = Math.max(-600, Math.min(600, dy));
      k.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.7,.1,1)' });
    });
  };
})();
