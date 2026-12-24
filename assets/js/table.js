/* Sorting, search and filters for the ranking and medians tables. Rows are already in the page. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, arr = function (x) { return Array.prototype.slice.call(x); };

  // ── rankings ───────────────────────────────────────────────────────────────
  var body = $('results-body');
  if (body) {
    var table = body.closest('table'), heads = arr(table.querySelectorAll('th[data-col]')), q = $('search-input'), tier = $('tier-filter'), delta = $('delta-filter'), need = $('need-filter'), phone = $('phone-sort');
    var rows = arr(body.rows).sort(function (a, b) { return a.dataset.i - b.dataset.i; }), col = table.dataset.col, asc = false;
    var at = function () { return heads.findIndex(function (h) { return h.dataset.col === col; }); };
    function match(r) {
      var t = q.value.trim().toLowerCase();
      if (t && !r.dataset.q.split('|').some(function (s) { return s.indexOf(t) !== -1; })) return false;
      if (tier.value !== 'all' && r.dataset.tier !== tier.value) return false;
      if (delta && delta.value !== 'all' && r.dataset.delta !== delta.value) return false;
      if (need && need.value !== 'all' && (need.value === 'need') !== !!r.dataset.need) return false;
      return true;
    }
    function draw(move) {
      var i = at(), text = col === 'name', n = 0;
      var order = rows.slice().sort(function (a, b) {
        var x = a.cells[i].dataset.v, y = b.cells[i].dataset.v;
        return text ? (asc ? x.localeCompare(y) : y.localeCompare(x)) : asc ? x - y : y - x;
      });
      var change = function () { var f = document.createDocumentFragment(); order.forEach(function (r) { r.hidden = !match(r); if (!r.hidden) r.cells[0].textContent = ++n; f.appendChild(r); }); body.appendChild(f); };
      move ? AL.flip(body, change) : change();
      $('result-count').textContent = n; $('empty').hidden = n > 0; table.parentNode.hidden = !n;
    }
    function sortBy(c, keep) {
      if (col === c && !keep) asc = !asc; else { col = c; asc = heads[at()].dataset.first === 'asc'; }
      heads.forEach(function (h) { h.removeAttribute('aria-sort'); }); heads[at()].setAttribute('aria-sort', asc ? 'ascending' : 'descending');
      if (phone && phone.querySelector('[value="' + c + '"]')) phone.value = c;
      draw(true);
    }
    heads.forEach(function (h) { h.querySelector('button').addEventListener('click', function () { sortBy(h.dataset.col); }); });
    if (phone) phone.addEventListener('change', function () { sortBy(phone.value, true); });
    q.addEventListener('input', function () { draw(); });
    [tier, delta, need].forEach(function (s) { if (s) s.addEventListener('change', function () { draw(); }); });
    body.addEventListener('click', function (e) { if (e.target.closest('a') || String(getSelection())) return; var a = e.target.closest('tr').querySelector('a'); if (a) a.click(); });
    // A browser can restore typed filters after a reload or Back.
    addEventListener('pageshow', function () { if (q.value || tier.value !== 'all' || (delta && delta.value !== 'all') || (need && need.value !== 'all')) draw(); });
  }

  // ── medians. Only the query's presence is sent to analytics, never its text. ─
  var tb = document.querySelector('#t-updated tbody');
  if (tb) {
    var mq = $('q-updated'), sel = $('sort-updated'), original = arr(tb.rows), searched = false;
    var num = function (r, k) { var v = r.getAttribute(k); return v === '' ? null : Number(v); };
    var by = function (k, dir) { return function (a, b) { var x = num(a, k), y = num(b, k); if (x === null && y === null) return 0; if (x === null) return 1; if (y === null) return -1; return dir * (x - y) || a.dataset.name.localeCompare(b.dataset.name); }; };
    var modes = { 'lsat-high': by('data-l', -1), 'gpa-high': by('data-g', -1), 'lsat-up': by('data-dl', -1), 'lsat-down': by('data-dl', 1), 'gpa-up': by('data-dg', -1), 'gpa-down': by('data-dg', 1) };
    var apply = function (move) {
      var t = mq.value.trim().toLowerCase(), order = modes[sel.value] ? original.slice().sort(modes[sel.value]) : original, n = 0;
      var change = function () { var f = document.createDocumentFragment(); order.forEach(function (r) { r.hidden = !!t && r.dataset.name.indexOf(t) === -1; if (!r.hidden) n++; f.appendChild(r); }); tb.appendChild(f); };
      move ? AL.flip(tb, change) : change();
      $('count-updated').textContent = n + (n === 1 ? ' school' : ' schools'); $('empty-updated').hidden = n > 0; tb.parentNode.parentNode.hidden = !n;
    };
    mq.addEventListener('input', function () { apply(); if (mq.value.trim() && !searched) { searched = true; alTrack('medians_search', { table: 'updated' }); } });
    sel.addEventListener('change', function () { apply(true); alTrack('medians_sort', { sort: sel.value }); });
    addEventListener('pageshow', function () { if (mq.value || sel.value !== 'recent') apply(); });
    document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('td.school a'); if (a) alTrack('medians_school_click', { school: a.getAttribute('href').split('/')[2] }); });
  }
})();
