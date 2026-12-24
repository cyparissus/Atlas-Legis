/* Reading progress, and the contents list on guides. */
(function () {
  'use strict';
  var root = document.documentElement, tick = false, links = Array.prototype.slice.call(document.querySelectorAll('.toc a')), heads = links.map(function (a) { return document.getElementById(a.hash.slice(1)); });
  var art = document.querySelector('.post'), bar = document.querySelector('.progress i, .read');
  function run() {
    tick = false; var end = art ? art.getBoundingClientRect().bottom + scrollY - innerHeight * .7 : root.scrollHeight - innerHeight;
    if (bar) bar.style.setProperty('--p', Math.max(0, Math.min(1, scrollY / Math.max(1, end))).toFixed(4));
    var on = -1; heads.forEach(function (h, i) { if (h && h.getBoundingClientRect().top < innerHeight * .4) on = i; });
    links.forEach(function (a, i) { if (i === on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
  }
  addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(run); } }, { passive: true }); addEventListener('resize', run); run();
})();
