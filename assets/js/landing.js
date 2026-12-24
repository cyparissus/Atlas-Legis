/* Landing page: one canvas, 197 dots. The same school is the same dot in every scene.
   Scenes: 0 pins on a tilted map, 1 the Northeast from above, 2 LSAT by GPA, 3 letters,
   4 tuition, 5 median LSAT up/unchanged/down, 6 back to the map.
   Scrolling is native; the scroll position only chooses how far between two scenes to draw. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); }, stage = $('#stage'); if (!stage) return;
  var cv = $('#stage canvas'), g = cv.getContext('2d'), tip = $('.ld-tip'), still = $('.ld-still'), secs = Array.prototype.slice.call(document.querySelectorAll('.sc')), calmQ = matchMedia('(prefers-reduced-motion: reduce)');
  var calm = function () { return calmQ.matches; }, clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; }, mix = function (a, b, t) { return a + (b - a) * t; };
  var io = function (t) { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }, out = function (t) { return 1 - Math.pow(1 - clamp(t, 0, 1), 4); };
  var MINT = [142, 226, 183], PALE = [238, 247, 241], AMBER = [240, 207, 122], RUST = [240, 150, 110], GREY = [132, 166, 149];
  var S = null, n = 0, W = 0, H = 0, phone = false, F = null, L = {}, marks = [], q = 0, rq = 0, t0 = 0, T = 99, dirty = true, seen = true, raf = 0, last = 0, P = [], hot = -1, LET = [], EX = 0, serif = "'Instrument Serif', Georgia, serif", sans = "'DM Sans', system-ui, sans-serif";

  // ── geometry comes from the still map in the page ───────────────────────────
  var rings = function (d) { return d.split('M').filter(Boolean).map(function (r) { return r.replace('Z', '').split('L').map(function (p) { return p.split(' ').map(Number); }); }); };
  var states = Array.prototype.map.call(still.querySelectorAll('.st path'), function (p) { var r = rings(p.getAttribute('d')), a = r.reduce(function (x, y) { return y.length > x.length ? y : x; }); return { r: r, u: a.reduce(function (s, v) { return s + v[0]; }, 0) / a.length / 1000 }; });
  var relief = Array.prototype.map.call(still.querySelectorAll('.tr path'), function (p) { return rings(p.getAttribute('d')); });

  // ── camera over the 1000 x 620 map plane ────────────────────────────────────
  function cams() {
    var z = phone ? W * 1.02 / 1000 : Math.min(W * .9 / 1000, H * 1.75 / 1000);
    return [
      { x: 500, y: 318, z: z, a: phone ? .72 : 1.0, sx: W * .5, sy: phone ? H * .56 : H * .705 },
      phone ? { x: 853, y: 214, z: H / 175, a: 0, sx: W * .5, sy: H * .5 } : { x: 846, y: 218, z: H / 235, a: 0, sx: W * .70, sy: H * .5 },
      { x: 500, y: 318, z: z, a: phone ? .72 : 1.0, sx: W * .5, sy: phone ? H * .56 : H * .705 }];
  }
  var C;
  function camAt(v) {
    if (v >= 5) return C[2]; if (v >= 1) return C[1];
    var t = io(v), a = C[0], b = C[1], k = io(v * .9 + .1 * v);
    return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: a.z * Math.pow(b.z / a.z, t), a: mix(a.a, b.a, io(v * 1.25)), sx: mix(a.sx, b.sx, t), sy: mix(a.sy, b.sy, t) };
  }
  var cs, sn, cam, far, ox = 0, oy = 0;
  function aim(c) { cam = c; cs = Math.cos(c.a); sn = Math.sin(c.a); far = Math.max(W, H) * 1.5; }
  function pr(x, y, h) { var X = (x - cam.x) * cam.z, Y = (y - cam.y) * cam.z, Z = h * cam.z, k = far / (far - Y * sn - Z * cs); ox = cam.sx + X * k; oy = cam.sy + (Y * cs - Z * sn) * k; }

  // ── where each dot goes in the chart scenes ─────────────────────────────────
  function plan() {
    var r = phone ? clamp(W / 118, 2.6, 5) : clamp(W / 270, 4, 6.4); L = { r: r, letters: LET, ex: EX };
    // 2: scatter
    var lx = S.map(function (s) { return s.l50; }), gx = S.map(function (s) { return s.g50; }), a = Math.min.apply(0, lx) - 2, b = Math.max.apply(0, lx) + 2, lo = Math.floor((Math.min.apply(0, gx) - .04) * 10) / 10, hi = 4.02, used = {};
    L.sx = function (v) { return F.x + (v - a) / (b - a) * F.w; }; L.sy = function (v) { return F.y + F.h - (v - lo) / (hi - lo) * F.h; }; L.dom = [a, b, lo, hi];
    L[2] = S.map(function (s) { var k = s.l50 + '|' + s.g50, m = used[k] = (used[k] || 0) + 1, o = (m >> 1) * (m % 2 ? -1 : 1); return [L.sx(s.l50) + o * r * 1.5, L.sy(s.g50), r]; });
    // 3: letters
    var cols = L.letters.length, cw = F.w / cols, cnt = L.letters.map(function () { return 0; }), most = 0; S.forEach(function (s) { cnt[s.g]++; }); most = Math.max.apply(0, cnt); var st = Math.min(cw * .92, F.h / most), k = {};
    L[3] = S.map(function (s) { var i = k[s.g] = (k[s.g] === undefined ? 0 : k[s.g] + 1); return [F.x + (s.g + .5) * cw, F.y + F.h - (i + .5) * st, Math.min(st * .38, r * 1.15)]; }); L.cw = cw;
    // 4: tuition, $10,000 bins
    var top = Math.floor(Math.max.apply(0, S.map(function (s) { return s.tu; })) / 1e4) + 1, slots = top, bw = F.w / slots, bins = {}, per = 2; S.forEach(function (s, i) { var b = Math.floor(s.tu / 1e4); (bins[b] = bins[b] || []).push(i); });
    var deep = Math.max.apply(0, Object.keys(bins).map(function (b) { return Math.ceil(bins[b].length / per); })), sz = Math.min(bw * .9 / per, F.h / deep); L[4] = [];
    Object.keys(bins).forEach(function (b) { bins[b].sort(function (x, y) { return S[x].tu - S[y].tu; }).forEach(function (i, j) { var x0 = F.x + +b * bw + bw / 2; L[4][i] = [x0 + (j % per - (per - 1) / 2) * sz, F.y + F.h - (Math.floor(j / per) + .5) * sz, Math.min(sz * .38, r * 1.5)]; }); }); L.bw = bw; L.top = top;
    // 5: up, unchanged, down
    var set = [[], [], []]; S.forEach(function (s, i) { if (s.d !== null) set[s.d > 0 ? 0 : s.d < 0 ? 2 : 1].push(i); }); var wide = phone ? 9 : 8, gap = F.w * .07, bk = (F.w - 2 * gap) / 3, tall = Math.ceil(Math.max(set[0].length, set[1].length, set[2].length) / wide), u = Math.min(bk / wide, F.h * .84 / tall); L[5] = []; L.set = set; L.bk = bk; L.gap = gap; L.u = u;
    S.forEach(function (s, i) { L[5][i] = [F.x + F.w / 2, F.y + F.h, 0]; });
    set.forEach(function (ids, c) { ids.sort(function (x, y) { return Math.abs(S[y].d) - Math.abs(S[x].d); }).forEach(function (i, j) { L[5][i] = [F.x + c * (bk + gap) + (j % wide + .5) * u, F.y + F.h - (Math.floor(j / wide) + .5) * u, u * .38]; }); });
    // names on the Northeast, placed where they fit
    aim(C[1]); marks = []; var boxes = [], left = phone ? 6 : W * .47; g.font = '500 ' + (phone ? 11 : 13) + 'px ' + sans;
    var pts = S.map(function (s) { pr(s.x, s.y, 0); return [ox, oy]; }), clear = function (B) { return B[0] > left && B[2] < W - 10 && B[1] > 14 && B[3] < H - 14 && !boxes.some(function (o) { return B[0] < o[2] && B[2] > o[0] && B[1] < o[3] && B[3] > o[1]; }) && !pts.some(function (p) { return p[0] > B[0] - 4 && p[0] < B[2] + 4 && p[1] > B[1] - 3 && p[1] < B[3] + 3; }); };
    S.map(function (s, i) { return i; }).sort(function (x, y) { return S[y].size - S[x].size; }).forEach(function (i) {
      var p = pts[i], w = g.measureText(S[i].short).width, h = phone ? 13 : 16; if (p[0] < left || p[0] > W || p[1] < 0 || p[1] > H) return;
      [[p[0] + 10, 'left'], [p[0] - 10 - w, 'right']].some(function (o) { var B = [o[0], p[1] - h / 2, o[0] + w, p[1] + h / 2]; if (!clear(B)) return false; boxes.push([B[0] - 14, B[1] - 4, B[2] + 14, B[3] + 4]); marks.push([i, o[0], p[1]]); return true; });
    });
  }

  function size() {
    var w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; W = w; H = h; phone = innerWidth <= 900;
    var dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4e6 / (w * h))); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); g.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0);
    F = phone ? { x: 34, y: 26, w: W - 54, h: H - 66 } : { x: W * .47, y: H * .13, w: W * .53 - Math.max(40, W * .05), h: H * .70 };
    C = cams(); if (S) plan(); sync(true); dirty = true; wake();
  }

  // ── scroll position to scene position ───────────────────────────────────────
  function sync(jump) {
    var y = scrollY, tops = secs.map(function (s) { return s.getBoundingClientRect().top + y; }), v = secs.length - 1, i, a, b, vh = innerHeight;
    for (i = 0; i < secs.length - 1; i++) {
      if (phone) { a = tops[i + 1] - vh * .98; b = tops[i + 1] - vh * .62; }
      else { a = tops[i + 1] - vh * (i === 5 ? 1.2 : .92); b = tops[i + 1] - vh * (i === 5 ? .5 : .12); }
      if (i === 0) a = Math.max(0, a);
      if (y < b) { v = i + clamp((y - a) / (b - a), 0, 1); break; }
    }
    q = calm() ? Math.round(v) : v; if (jump || calm()) rq = q; wake();
  }

  // ── drawing ─────────────────────────────────────────────────────────────────
  var rgba = function (c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')'; };
  function trace(r, h) { for (var i = 0; i < r.length; i++) { pr(r[i][0], r[i][1], h); if (i) g.lineTo(ox, oy); else g.moveTo(ox, oy); } g.closePath(); }
  function map(a, up) {
    var i, whole = T > 2.4; g.lineJoin = 'round';
    var sheet = function (z, alpha, fill) {
      if (whole) { g.beginPath(); states.forEach(function (s) { s.r.forEach(function (r) { trace(r, z); }); }); if (fill) { g.fillStyle = rgba(MINT, fill * a); g.fill(); } g.strokeStyle = rgba(MINT, alpha * a); g.stroke(); return; }
      states.forEach(function (s) { var t = out((T - .1 - s.u * .55) / 1.0); if (t <= 0) return; g.beginPath(); s.r.forEach(function (r) { trace(r, z + (1 - t) * 190); }); if (fill) { g.fillStyle = rgba(MINT, fill * a * t); g.fill(); } g.strokeStyle = rgba(MINT, alpha * a * t); g.stroke(); });
    };
    g.lineWidth = 1; if (up > .02) sheet(-9 * up, .13, 0); sheet(0, .36, .055);
    var t = io((T - .7) / 1.3); if (t > 0) for (i = 0; i < relief.length; i++) { g.beginPath(); relief[i].forEach(function (r) { trace(r, (i + 1) * 7 * up * t); }); g.strokeStyle = rgba([123, 224, 176], (.10 + .30 * i / relief.length) * a * t); g.stroke(); }
  }
  function text(s, x, y, font, color, align) { g.font = font; g.fillStyle = color; g.textAlign = align || 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); }
  function axes(v) {
    var w = function (s) { return clamp(1 - Math.abs(v - s) * 3, 0, 1); }, cap = '500 ' + (phone ? 11 : 13) + 'px ' + sans, dim = function (a) { return rgba([181, 211, 195], a); }, a, i, x, y;
    if ((a = w(1)) > 0) { marks.forEach(function (m) { text(S[m[0]].short, m[1], m[2], cap, rgba(PALE, .92 * a), 'left'); }); }
    if ((a = w(2)) > 0) {
      var d = L.dom; g.lineWidth = 1; g.strokeStyle = dim(.2 * a); g.beginPath();
      for (i = Math.ceil(d[0] / 5) * 5; i <= d[1]; i += 5) { x = L.sx(i); g.moveTo(x, F.y); g.lineTo(x, F.y + F.h); if (!phone || i % 10 === 0) text(i, x, F.y + F.h + 16, cap, dim(a)); }
      for (i = Math.ceil(d[2] * 5) / 5; i <= 4.001; i += .2) { y = L.sy(i); g.moveTo(F.x, y); g.lineTo(F.x + F.w, y); text(i.toFixed(1), F.x - 8, y, cap, dim(a), 'right'); } g.stroke();
      text('Median LSAT', F.x + F.w, F.y + F.h + (phone ? 30 : 38), cap, dim(a), 'right'); text('Median GPA', F.x, F.y - 14, cap, dim(a), 'left');
    }
    if ((a = w(3)) > 0) L.letters.forEach(function (c, i) { text(c, F.x + (i + .5) * L.cw, F.y + F.h + 18, '400 ' + (phone ? 13 : 20) + 'px ' + serif, rgba(PALE, a)); });
    if ((a = w(4)) > 0) {
      g.strokeStyle = dim(.5 * a); g.lineWidth = 1; g.beginPath(); g.moveTo(F.x, F.y + F.h + 4); g.lineTo(F.x + L.top * L.bw, F.y + F.h + 4); g.stroke();
      for (i = 0; i <= L.top; i++) if (!phone || i % 2 === 0) text(i ? '$' + i * 10 + 'k' : '$0', F.x + i * L.bw, F.y + F.h + 20, cap, dim(a));
    }
    if ((a = w(5)) > 0) ['Up', 'Unchanged', 'Down'].forEach(function (s, c) { var x = F.x + c * (L.bk + L.gap), k = L.set[c].length, y = F.y + F.h - Math.ceil(k / (phone ? 9 : 8)) * L.u; text(k, x, y - (phone ? 16 : 32), '400 ' + (phone ? 30 : 60) + 'px ' + serif, rgba(PALE, a), 'left'); text(s, x, F.y + F.h + 18, '600 ' + (phone ? 12 : 15) + 'px ' + sans, rgba(PALE, a), 'left'); });
  }
  function hue(s, i) { if (s === 2) return [MINT, AMBER, RUST][S[i].k]; if (s === 3 && i !== L.ex) return MINT; if (s === 4 && !S[i].tu) return GREY; if (s === 5) return S[i].d > 0 ? MINT : S[i].d < 0 ? RUST : GREY; return s === 3 ? PALE : MINT; }
  function draw(v) {
    var a = Math.min(Math.floor(v), 5), t = v - a, i, s; if (v >= 6) { a = 5; t = 1; }
    var ground = v <= 1 ? 1 : v < 2 ? 1 - io(t * 1.8) : v > 5 ? io((t - .35) / .65) : 0, up = v < 1 ? 1 - io(v * 1.15) : v > 5 ? io((t - .2) / .8) : 0;
    g.clearRect(0, 0, W, H); aim(camAt(v)); g.lineCap = 'round';
    if (ground > 0) map(ground, up); axes(v);
    // positions
    for (i = 0; i < n; i++) {
      s = S[i]; var fall = out((T - 1.0 - s.x / 1000 * .75) / .9), h = (s.e * 7 + 6 + s.size * .16) * up, mr = phone ? mix(3.4, 2.1, up) : mix(5.4, 3.6, up), x, y, r, al = 1, c = hue(a, i), base = null;
      var mx, my; if (ground > 0 || v < 2 || a === 5) { pr(s.x, s.y, s.e * 7 * up); base = [ox, oy]; pr(s.x, s.y, h + (1 - fall) * 330); mx = ox; my = oy; }
      if (v <= 1) { x = mx; y = my; r = mr; al = clamp(fall * 3, 0, 1); }
      else {
        var A = a === 1 ? [mx, my, mr] : L[a][i], B = a === 5 ? [mx, my, mr] : L[a + 1][i], e = io((t * 1.5 - s.u * .5)), c2 = hue(a + 1, i), arc = Math.sin(e * Math.PI) * -H * .05;
        x = mix(A[0], B[0], e); y = mix(A[1], B[1], e) + arc; r = mix(A[2], B[2], e); c = [mix(c[0], c2[0], e), mix(c[1], c2[1], e), mix(c[2], c2[2], e)];
      }
      P[i] = [x, y, r];
      if (base && up > .02 && (v <= 1 || t > .6)) { var sa = up * (v <= 1 ? fall : io((t - .6) / .4)); g.strokeStyle = rgba(c, .5 * sa); g.lineWidth = phone ? 1 : 1.5; g.beginPath(); g.moveTo(base[0], base[1]); g.lineTo(x, y); g.stroke(); }
      if (al > 0 && r > 0) { g.fillStyle = rgba(c, al * (v > 1.6 && v < 2.4 ? .82 : .95)); g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
    }
    // keep the reading column quiet on wide screens
    if (!phone) { var sh = v < 1 ? io((v - .3) / .5) : v > 5 ? 1 - io((v - 5.55) / .45) : 1; if (sh > 0) { var gr = g.createLinearGradient(0, 0, W * .47, 0); gr.addColorStop(0, 'rgba(14,64,42,' + .93 * sh + ')'); gr.addColorStop(.72, 'rgba(14,64,42,' + .86 * sh + ')'); gr.addColorStop(1, 'rgba(14,64,42,0)'); g.fillStyle = gr; g.fillRect(0, 0, W * .47, H); } }
    // the example applicant
    var w2 = clamp(1 - Math.abs(v - 2) * 3, 0, 1); if (w2 > 0) { var X = clamp(L.sx(ex.l), F.x, F.x + F.w), Y = clamp(L.sy(ex.g), F.y, F.y + F.h), lab = 'Example ' + ex.l + ', ' + ex.g.toFixed(2); g.strokeStyle = rgba(PALE, .85 * w2); g.lineWidth = 1.2; g.setLineDash([4, 5]); g.beginPath(); g.moveTo(X, F.y); g.lineTo(X, F.y + F.h); g.moveTo(F.x, Y); g.lineTo(F.x + F.w, Y); g.stroke(); g.setLineDash([]); g.lineWidth = 2; g.beginPath(); g.arc(X, Y, 11, 0, 6.2832); g.stroke(); var f = '600 ' + (phone ? 12 : 14) + 'px ' + sans; g.font = f; var tw = g.measureText(lab).width, right = X + 26 + tw < F.x + F.w, lx = right ? X + 16 : X - 26 - tw, ly = Y - 26 < F.y ? Y + 24 : Y - 24; g.fillStyle = rgba(PALE, w2); g.beginPath(); if (g.roundRect) g.roundRect(lx, ly - 12, tw + 14, 24, 6); else g.rect(lx, ly - 12, tw + 14, 24); g.fill(); text(lab, lx + 7, ly + 1, f, rgba([14, 32, 24], w2), 'left'); }
    var w3 = clamp(1 - Math.abs(v - 3) * 3, 0, 1); if (w3 > 0) ring(L.ex, w3, S[L.ex].short);
    if (hot >= 0) ring(hot, 1);
  }
  function ring(i, a, label) { var p = P[i]; if (!p) return; g.strokeStyle = rgba(PALE, a); g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], p[2] + 5, 0, 6.2832); g.stroke(); if (label && !phone) { g.font = '600 13px ' + sans; var w = g.measureText(label).width; g.beginPath(); g.moveTo(p[0], p[1] - p[2] - 5); var top = F.y + F.h * .16; g.lineWidth = 1; g.lineTo(p[0], top + 12); g.stroke(); text(label, clamp(p[0], F.x + w / 2, F.x + F.w - w / 2), top, '600 13px ' + sans, rgba(PALE, a)); } }

  function frame(now) {
    raf = 0; if (!S || !seen) return; var dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    if (T < 99) { T = (now - t0) / 1000; if (T > 3) T = 99; }
    rq += (q - rq) * (1 - Math.exp(-dt * 10)); if (Math.abs(q - rq) < .0008) rq = q;
    draw(rq); dirty = false; if (T < 99 || rq !== q) wake();
  }
  function wake() { if (!raf && S && seen) raf = requestAnimationFrame(frame); }

  // ── the example applicant, sorted by the estimator's own rule ───────────────
  var ex = { l: 165, g: 3.7 }, il = $('#ex-l'), ig = $('#ex-g');
  function grade() {
    ex.l = +il.value; ex.g = +ig.value; $('#ex-l-v').textContent = ex.l; $('#ex-g-v').textContent = ex.g.toFixed(2); if (!S) return;
    var c = [0, 0, 0]; S.forEach(function (s) { s.k = ['strong', 'competitive', 'reach'].indexOf(EstimatorCore.calcRow('', s.est, ex.l, ex.g, 'resident').strength); c[s.k]++; });
    $('#ex-s').textContent = c[0]; $('#ex-c').textContent = c[1]; $('#ex-r').textContent = c[2]; dirty = true; wake();
  }
  il.addEventListener('input', grade); ig.addEventListener('input', grade);

  // ── a mouse can read any dot and open its profile ───────────────────────────
  function near(e) { if (!S || Math.abs(rq - Math.round(rq)) > .04 || T < 99) return -1; var b = stage.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, m = 14, r = -1; P.forEach(function (p, i) { var d = Math.hypot(p[0] - x, p[1] - y); if (d < m) { m = d; r = i; } }); return r; }
  function say(i) { var s = S[i]; return rq < 1.5 || rq > 5.5 ? 'First-year class: ' + (s.size || 'not reported') : rq < 3.5 ? 'Median LSAT ' + s.l50 + ', GPA ' + s.g50.toFixed(2) : rq < 4.5 ? '$' + s.tu.toLocaleString('en-US') + ' a year' : s.d === null ? '' : 'Median LSAT ' + (s.d > 0 ? 'up ' + s.d : s.d < 0 ? 'down ' + -s.d : 'unchanged') + ', now ' + s.l50; }
  function point(i) { if (i === hot) return; hot = i; stage.style.cursor = i < 0 ? '' : 'pointer'; tip.hidden = i < 0; if (i >= 0) { tip.textContent = ''; var b = document.createElement('b'); b.textContent = S[i].name; tip.appendChild(b); tip.appendChild(document.createTextNode(say(i))); var p = P[i], w = tip.offsetWidth, h = tip.offsetHeight; tip.style.transform = 'translate(' + clamp(p[0] - w / 2, 8, W - w - 8) + 'px,' + (p[1] - h - 16 < 6 ? p[1] + 18 : p[1] - h - 16) + 'px)'; } dirty = true; wake(); }
  stage.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') point(near(e)); }); stage.addEventListener('pointerleave', function () { point(-1); });
  stage.addEventListener('click', function (e) { var i = near(e); if (i < 0) return point(-1); if (matchMedia('(hover: hover)').matches) location.href = '/schools/' + S[i].slug + '/'; else point(i); });

  // Opening the map hands it these dots, so each one flies from here to its place there.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href="/map/"]'); if (!a || !S || calm() || !seen || T < 99 || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    var b = stage.getBoundingClientRect(), pts = {}; S.forEach(function (s, i) { if (P[i]) pts[s.slug] = [Math.round(P[i][0] + b.left), Math.round(P[i][1] + b.top)]; });
    try { sessionStorage.setItem('al-fly', JSON.stringify({ at: Date.now(), w: innerWidth, pts: pts })); } catch (x) {}
  });

  addEventListener('scroll', function () { if (hot >= 0) point(-1); sync(); }, { passive: true });
  new ResizeObserver(size).observe(stage); if (calmQ.addEventListener) calmQ.addEventListener('change', function () { sync(true); });
  new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; last = performance.now(); wake(); }).observe(stage);

  fetch('/data/landing.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
    S = d.schools.map(function (a) { return { slug: a[0], name: a[1], short: a[2], x: a[3], y: a[4], e: a[5], size: a[6], l50: a[8], g50: a[11], tu: a[13], g: a[14], d: a[15], u: a[3] / 1000, k: 0, est: { lsat: { p25: a[7], p50: a[8], p75: a[9] }, gpa: { p25: a[10], p50: a[11], p75: a[12] }, grants: { amounts: {} }, needBased: true } }; });
    S.sort(function (a, b) { return a.y - b.y; }); n = S.length; var home = S.findIndex(function (s) { return s.slug === d.example; });
    LET = d.letters; EX = home;
    grade(); size(); T = calm() || scrollY > innerHeight * .5 ? 99 : 0; t0 = performance.now(); last = t0; wake();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { plan(); wake(); });
  }).catch(function () { stage.classList.add('ld-fail'); });
})();
