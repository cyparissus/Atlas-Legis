/* School directory: search answers in the list and on the map at the same time. */
(function () {
  'use strict';
  var q = document.getElementById('school-search'), count = document.getElementById('dir-count'), none = document.getElementById('no-results'), map = document.querySelector('.dir-map');
  var arr = function (x) { return Array.prototype.slice.call(x); }, dots = {};
  arr(map.querySelectorAll('circle')).forEach(function (c) { dots[c.dataset.s] = c; });
  var plain = function (s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
  var cards = arr(document.querySelectorAll('.school-card')).map(function (el) { return { el: el, name: plain(el.querySelector('.sc-name').textContent), city: plain(el.querySelector('.sc-city').textContent), more: el.dataset.k || '' }; });
  var groups = arr(document.querySelectorAll('.letter-group')), letters = arr(document.querySelectorAll('.letters a'));
  function run() {
    var t = plain(q.value.trim()), n = 0;
    cards.forEach(function (c) {
      var hit = !t || c.name.indexOf(t) !== -1 || c.city.indexOf(t) !== -1 || c.more.split('|').some(function (k) { return k.indexOf(t) === 0; }) || (t.indexOf(' ') > 0 && t.split(/\s+/).every(function (w) { return (c.name + ' ' + c.city + ' ' + c.more).indexOf(w) !== -1; }));
      c.el.hidden = !hit; if (hit) n++;
      var d = dots[c.el.dataset.s]; if (d) d.classList.toggle('hit', !!t && hit);
    });
    map.classList.toggle('find', !!t);
    groups.forEach(function (g, i) { g.hidden = !g.querySelector('.school-card:not([hidden])'); if (letters[i]) letters[i].hidden = g.hidden; });
    count.textContent = n + (n === 1 ? ' school' : ' schools'); none.hidden = n > 0;
  }
  q.addEventListener('input', run);
  q.addEventListener('keydown', function (e) { if (e.key !== 'Enter') return; var s = cards.filter(function (c) { return !c.el.hidden; }); if (s.length === 1) s[0].el.querySelector('a').click(); });
  addEventListener('pageshow', function () { if (q.value) run(); });
})();
