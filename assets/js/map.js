/* The interactive map. One canvas draws the ground, the state lines and every pin; a street
   layer (MapLibre, loaded only when someone zooms in) sits beneath it and follows the same
   camera. Rules for standing, filters and regions are in map-core.js. No drawing happens
   while nothing is moving. */
(function () {
'use strict';
const $ = (s, c) => (c || document).querySelector(s), $$ = (s, c) => [...(c || document).querySelectorAll(s)];
const C = window.MapCore, root = document.documentElement, stage = $('#map'); if (!stage || !C) return;
const cv = $('#pins'), g = cv.getContext('2d'), track = (n, p) => { if (typeof alTrack === 'function') alTrack(n, p); };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, phoneQ = matchMedia('(max-width: 760px)'), phone = () => phoneQ.matches;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }, out = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3), step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const store = (box, k, v) => { try { return v === undefined ? box.getItem(k) : box.setItem(k, v); } catch (e) { return null; } };
const say = t => { $('#say').textContent = t; }, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ── schools ──────────────────────────────────────────────────────────────────
const mx = l => (l + 180) / 360, my = l => .5 - Math.log(Math.tan(Math.PI / 4 + l * Math.PI / 360)) / (2 * Math.PI), lngOf = x => x * 360 - 180, latOf = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
const S = JSON.parse($('#map-data').textContent).map(a => ({ slug: a[0], name: a[1], short: a[2], city: a[3], st: a[4], x: mx(a[5]), y: my(a[6]), tier: C.TIERS[a[7]], rank: a[8], rankText: a[9], l: a.slice(10, 13), g: a.slice(13, 16), tuition: a[16], acc: a[17], size: a[18], cond: !!a[19], long: a[20] || a[1], on: true, you: null }));
S.sort((a, b) => a.y - b.y); const BY = Object.fromEntries(S.map(s => [s.slug, s])), N = S.length;
const ranked = s => s.rank != null && s.rank < 9000 && !!s.rankText;
const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };

// ── palettes. The street layer uses the same ground colors, so the change is quiet ──
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const PALS = {
  light: { water: '#d3e3db', land: '#f5f8f4', wood: '#e2eee4', built: '#ecf1ec', road: '#ffffff', case: '#cddbd1', main: '#bcd0c3', build: '#dfe8e0', line: '#1a7a50', tint: '#1a7a50', name: '#4d6156', ink: '#0e2018', halo: '#f9fbf8', field: '#0f5132',
    ramp: ['#cfe7d9', '#8fcbad', '#4aa67b', '#187149', '#0a3a25'], edge: '#0f4a30', none: '#7b8d83', t14: '#0b3d27', tier2: '#1f8f5e', tier3: '#2f6b4d', you: { Safety: '#0f5132', Strong: '#22915f', Target: '#9a6f0c', Reach: '#bb5021', 'High Reach': '#8c3a14' } },
  dark: { water: '#040b08', land: '#0d2018', wood: '#11281e', built: '#12271d', road: '#24483a', case: '#0a1812', main: '#376652', build: '#173126', line: '#5fd3a0', tint: '#48c48b', name: '#93ad9f', ink: '#e9f3ed', halo: '#0a1a12', field: '#0d4029',
    ramp: ['#33694f', '#2f8c65', '#48bb87', '#93e4bb', '#ecfaf2'], edge: '#7fcaa6', none: '#7d9488', t14: '#f0faf4', tier2: '#48c48b', tier3: '#8fbfa7', you: { Safety: '#9debc3', Strong: '#3fb883', Target: '#e8c062', Reach: '#f2996f', 'High Reach': '#f2996f' } },
};
let P = null; const theme = () => (root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
const paint = () => { P = PALS[theme()]; for (const k in P) if (typeof P[k] === 'string') P['_' + k] = hex(P[k]); };
paint();

// ── how a pin looks in each view: shape and size carry the meaning as well as color ──
const SHAPE = { Safety: 'circle', Strong: 'square', Target: 'diamond', Reach: 'tri', 'High Reach': 'tri' };
let mode = 'tier', user = null;
function look(s) {
  if (mode === 'you' && s.you) return { kind: SHAPE[s.you.band], c: P.you[s.you.band], r: s.you.band === 'Safety' || s.you.band === 'Strong' ? 1 : 1.12, hollow: s.you.band === 'High Reach' };
  if (mode === 'lsat' || mode === 'gpa') { const b = C.bin(mode, (mode === 'lsat' ? s.l : s.g)[1]); return b < 0 ? { kind: 'circle', c: P.none, r: .8, hollow: true } : { kind: 'circle', c: P.ramp[b], r: .82 + b * .12, edge: true }; }
  if (!ranked(s)) return { kind: 'square', c: P.none, r: .78, hollow: true };
  return s.tier === 't14' ? { kind: 'circle', c: P.t14, r: 1.02, ring: true } : s.tier === 'tier2' ? { kind: 'circle', c: P.tier2, r: 1 } : { kind: 'circle', c: P.tier3, r: .84, hollow: true };
}
function shape(c, kind, x, y, r) {
  c.beginPath();
  if (kind === 'circle') c.arc(x, y, r, 0, 6.2832);
  else if (kind === 'square') { const a = r * .88; c.rect(x - a, y - a, a * 2, a * 2); }
  else if (kind === 'diamond') { const a = r * 1.22; c.moveTo(x, y - a); c.lineTo(x + a, y); c.lineTo(x, y + a); c.lineTo(x - a, y); c.closePath(); }
  else { const a = r * 1.25; c.moveTo(x, y - a); c.lineTo(x + a * .98, y + a * .74); c.lineTo(x - a * .98, y + a * .74); c.closePath(); }
}
function pin(c, k, x, y, r, col, a) {
  if (a <= 0 || r <= .2) return; c.globalAlpha = a;
  shape(c, k.kind, x, y, r + 1.6); c.fillStyle = P.halo; c.fill();                         // clear edge between neighbors
  shape(c, k.kind, x, y, r);
  if (k.hollow) { c.fillStyle = P.halo; c.fill(); c.lineWidth = 1.9; c.strokeStyle = rgba(col, 1); c.stroke(); }
  else { c.fillStyle = rgba(col, 1); c.fill(); if (k.edge) { c.lineWidth = 1; c.strokeStyle = rgba(P._edge, .75); c.stroke(); } }
  if (k.ring) { shape(c, k.kind, x, y, r + 3); c.lineWidth = 1.5; c.strokeStyle = rgba(col, 1); c.stroke(); }
  c.globalAlpha = 1;
}
const swatch = k => { const n = document.createElement('canvas'), d = Math.min(3, devicePixelRatio || 1), z = 22; n.width = n.height = z * d; n.className = 'sw'; n.setAttribute('aria-hidden', 'true'); const c = n.getContext('2d'); c.scale(d, d); pin(c, k, z / 2, z / 2, 5.6 * k.r, hex(k.c), 1); return n; };

// ── camera, in world units: 0 to 1 across the globe ───────────────────────────
let W = 0, H = 0, dpr = 1, cam = { x: mx(-95.8), y: my(38), z: 3.4 }, minZ = 2; const maxZ = 16.5;
const k = (z = cam.z) => 512 * Math.pow(2, z), sx = x => (x - cam.x) * k() + W / 2, sy = y => (y - cam.y) * k() + H / 2, wx = X => (X - W / 2) / k() + cam.x, wy = Y => (Y - H / 2) / k() + cam.y;
const HOME = [-124.9, 24.4, -66.8, 49.4], box = b => ({ x0: mx(b[0]), x1: mx(b[2]), y0: my(b[3]), y1: my(b[1]) });
function keep(c) { c.z = clamp(c.z, minZ, maxZ); c.x = clamp(c.x, mx(-178), mx(-58)); c.y = clamp(c.y, my(72), my(12)); return c; }
/** The part of the map nothing covers. */
function free() {
  const t = $('#tools').getBoundingClientRect(), s = stage.getBoundingClientRect(), f = { l: 16, r: W - 16, t: t.bottom - s.top + 10, b: H - 24 };
  if (sel) { if (phone()) f.b = Math.max(f.t + 90, H - (sheet.now === 'full' ? sheet.size('half') : sheet.size(sheet.now)) - 10); else f.r = W - $('#panel').offsetWidth - 28; }
  return f;
}
function fitted(b, o = {}) {
  const f = o.free || free(), pad = o.pad ?? 26, fw = Math.max(80, f.r - f.l - 2 * pad), fh = Math.max(80, f.b - f.t - 2 * pad), z = Math.min(o.max ?? 11, Math.log2(Math.min(fw / Math.max(1e-7, b.x1 - b.x0), fh / Math.max(1e-7, b.y1 - b.y0)) / 512));
  return centered((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, Math.max(minZ, z), f);
}
/** The whole country, set far enough right that the key does not sit on Southern California. */
function homeView() { const f = free(); if (!phone() && !sel && W > 900 && H > 560) f.l = W < 1250 ? 190 : W < 1700 ? 140 : 16; if (phone() && H > 620) f.b = H - 300; return fitted(box(HOME), { pad: phone() ? 4 : 18, free: f }); }
const centered = (x, y, z, f = free()) => ({ x: x - ((f.l + f.r) / 2 - W / 2) / k(z), y: y - ((f.t + f.b) / 2 - H / 2) / k(z), z });
const around = list => { const e = 1e-4; return { x0: Math.min(...list.map(s => s.x)) - e, x1: Math.max(...list.map(s => s.x)) + e, y0: Math.min(...list.map(s => s.y)) - e, y1: Math.max(...list.map(s => s.y)) + e }; };

let anim = null, glide = null, wheel = null;
function stop() { anim = glide = wheel = null; }
/** Move the camera along the path that feels shortest: out, across, in. */
function fly(to, ms) {
  stop(); intro = null; keep(to); if (calm() || !W) { cam = to; return wake(); }
  const a = { ...cam }, w0 = W / k(a.z), w1 = W / k(to.z), dx = to.x - a.x, dy = to.y - a.y, d = Math.hypot(dx, dy), rho = 1.35; let len, at;
  if (d < 1e-9 || d / w0 < .02) { const s = Math.log(w1 / w0); len = Math.abs(s) / rho; at = t => ({ x: mix(a.x, to.x, t), y: mix(a.y, to.y, t), z: mix(a.z, to.z, t) }); }
  else {
    const r2 = rho * rho, b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d * d) / (2 * w0 * r2 * d), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d * d) / (2 * w1 * r2 * d), r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1); len = (r1 - r0) / rho;
    at = t => { const s = t * len, c = Math.cosh(r0), u = w0 / (r2 * d) * (c * Math.tanh(rho * s + r0) - Math.sinh(r0)); return { x: a.x + u * dx, y: a.y + u * dy, z: Math.log2(W * Math.cosh(rho * s + r0) / (512 * w0 * c)) }; };
  }
  anim = { at, to, t0: performance.now(), ms: ms || clamp(Math.abs(len) * 520, 380, 1500) }; wake();
}
function zoomAt(z, X, Y) { z = clamp(z, minZ, maxZ); const x = wx(X), y = wy(Y); cam.z = z; cam.x = x - (X - W / 2) / k(); cam.y = y - (Y - H / 2) / k(); keep(cam); }
function zoomBy(d) { const f = free(), X = (f.l + f.r) / 2, Y = (f.t + f.b) / 2, z = clamp((anim ? anim.to.z : cam.z) + d, minZ, maxZ), c = { ...cam }, x = wx(X), y = wy(Y); c.z = z; c.x = x - (X - W / 2) / k(z); c.y = y - (Y - H / 2) / k(z); fly(c, 320); }

// ── the ground: coast, states, and contours drawn from the schools themselves ──
let geo = null, geoAt = 0, statesSet = false;
fetch('/data/map-geo.json').then(r => { if (!r.ok) throw r.status; return r.json(); }).then(d => {
  const line = (p, a, smooth, close) => {
    const q = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; q.push([x, y]); }
    if (!smooth) { q.forEach((v, i) => (i ? p.lineTo(v[0], v[1]) : p.moveTo(v[0], v[1]))); if (close) p.closePath(); return; }
    if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop();
    const n = q.length, m = i => [(q[i % n][0] + q[(i + 1) % n][0]) / 2, (q[i % n][1] + q[(i + 1) % n][1]) / 2], s = m(n - 1); p.moveTo(s[0], s[1]);
    for (let i = 0; i < n; i++) { const e = m(i); p.quadraticCurveTo(q[i][0], q[i][1], e[0], e[1]); } p.closePath();
  };
  const land = new Path2D(), borders = new Path2D(); d.land.forEach(a => line(land, a, false, true)); d.borders.forEach(a => line(borders, a));
  geo = { u: d.unit, land, borders, names: d.names, terrain: d.terrain.map(c => { const p = new Path2D(); c.l.forEach(a => line(p, a, true)); return p; }) }; geoAt = performance.now(); if (sel) plate(sel); wake();
}).catch(() => note('The state outlines could not be loaded. The pins still work.'));

function ground(now, a) {
  g.globalAlpha = a; g.fillStyle = P.water; g.fillRect(0, 0, W, H); if (!geo) { g.globalAlpha = 1; return; }
  const f = calm() ? 1 : out((now - geoAt) / 700), s = k() / geo.u, px = 1 / s, L = geo.terrain.length; if (f < 1) wake();
  g.save(); g.transform(s, 0, 0, s, W / 2 - cam.x * k(), H / 2 - cam.y * k()); g.lineJoin = g.lineCap = 'round';
  g.fillStyle = P.land; g.fill(geo.land);
  const lit = theme() === 'light';
  geo.terrain.forEach((p, i) => { const e = f * clamp(1.6 - i / L * .6 - (1 - f) * 2, 0, 1); if (e <= 0) return; g.globalAlpha = a * e * (lit ? .035 : .042); g.fillStyle = P.tint; g.fill(p, 'evenodd'); });
  geo.terrain.forEach((p, i) => { g.globalAlpha = a * f * (i % 3 === 2 ? .5 : .24) * (lit ? 1 : .8); g.strokeStyle = P.line; g.lineWidth = px * (i % 3 === 2 ? 1.15 : .8); g.stroke(p); });
  g.globalAlpha = a * (lit ? .42 : .36); g.strokeStyle = P.line; g.lineWidth = px * .9; g.stroke(geo.borders);
  g.globalAlpha = a * (lit ? .75 : .6); g.lineWidth = px * 1.25; g.stroke(geo.land); g.restore();
  // state names, only where the state is wide enough to hold one
  const na = a * f * step(2.9, 3.5, cam.z) * (1 - step(7.4, 8.4, cam.z)); if (na > .02) {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = P.name; g.strokeStyle = P.land; g.lineWidth = 3;
    for (const n of geo.names) { const [st, name, x, y, w] = n, off = n.off || (n.off = [0, 0, 0, 0, 1]); if (n.hide && off[4] < .02) continue; const X = sx(x / geo.u), Y = sy(y / geo.u), wide = w * s; if (X < -60 || X > W + 60 || Y < -20 || Y > H + 20 || wide < 26 || st === 'DC') continue; const full = wide > 128; g.font = `500 ${full ? clamp(wide / 13, 11.5, 17) : 11}px "DM Sans", sans-serif`; g.globalAlpha = na * .78; const t = full ? name : st; g.globalAlpha *= off[4]; g.strokeText(t, X + off[0], Y + off[1]); g.fillText(t, X + off[0], Y + off[1]); }
  }
  g.globalAlpha = 1;
}

// ── the street layer ─────────────────────────────────────────────────────────
let ml = null, mlState = 'idle', mlOk = false; const NEAR = 7.7, FULL = 9.1;
const streetsAt = z => (mlOk ? step(NEAR, FULL, z) : 0);
function streetStyle() {
  const c = P, src = { source: 'omt' }, W_ = (a, b, x, y) => ['interpolate', ['exponential', 1.5], ['zoom'], a, b, x, y], cls = (...v) => ['match', ['get', 'class'], v, true, false], name = ['coalesce', ['get', 'name:en'], ['get', 'name']];
  const road = (id, f, color, w, min) => ({ id, type: 'line', ...src, 'source-layer': 'transportation', minzoom: min, filter: f, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': w } });
  const text = (id, layer, f, size, o = {}) => ({ id, type: 'symbol', ...src, 'source-layer': layer, minzoom: o.min || 0, filter: f, layout: { 'text-field': name, 'text-font': [o.font || 'Noto Sans Regular'], 'text-size': size, 'text-max-width': 8, ...(o.line ? { 'symbol-placement': 'line' } : {}) }, paint: { 'text-color': o.color || c.name, 'text-halo-color': c.halo, 'text-halo-width': 1.4 } });
  return { version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: { schools: { type: 'geojson', data: { type: 'FeatureCollection', features: S.map(s => ({ type: 'Feature', properties: { n: s.short }, geometry: { type: 'Point', coordinates: [lngOf(s.x), latOf(s.y)] } })) } }, omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } }, layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': c.land } },
    { id: 'built', type: 'fill', ...src, 'source-layer': 'landuse', filter: cls('residential', 'commercial', 'industrial', 'suburb', 'neighbourhood'), paint: { 'fill-color': c.built } },
    { id: 'wood', type: 'fill', ...src, 'source-layer': 'landcover', filter: cls('wood', 'grass'), paint: { 'fill-color': c.wood, 'fill-opacity': .8 } },
    { id: 'park', type: 'fill', ...src, 'source-layer': 'park', paint: { 'fill-color': c.wood, 'fill-opacity': .8 } },
    { id: 'campus', type: 'fill', ...src, 'source-layer': 'landuse', minzoom: 11, filter: cls('university', 'college', 'school'), paint: { 'fill-color': c.tint, 'fill-opacity': .09 } },
    { id: 'water', type: 'fill', ...src, 'source-layer': 'water', filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': c.water } },
    { id: 'river', type: 'line', ...src, 'source-layer': 'waterway', paint: { 'line-color': c.water, 'line-width': W_(8, .6, 16, 6) } },
    { id: 'building', type: 'fill', ...src, 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': c.build, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] } },
    road('minor', cls('minor', 'service', 'track'), c.road, W_(12, .5, 17, 9), 12),
    road('rail', cls('rail', 'transit'), c.case, W_(10, .5, 17, 2), 11),
    road('major-c', cls('primary', 'secondary', 'tertiary', 'trunk'), c.case, W_(9, 1, 17, 18), 9),
    road('major', cls('primary', 'secondary', 'tertiary', 'trunk'), c.road, W_(9, .4, 17, 15), 9),
    road('motor-c', cls('motorway'), c.case, W_(6, 1.2, 17, 24), 6),
    road('motor', cls('motorway'), c.main, W_(6, .6, 17, 19), 6),
    { id: 'state', type: 'line', ...src, 'source-layer': 'boundary', filter: ['all', ['<=', ['coalesce', ['get', 'admin_level'], 99], 4], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.line, 'line-opacity': .5, 'line-width': 1 } },
    text('roads', 'transportation_name', cls('primary', 'secondary', 'tertiary', 'trunk', 'minor'), 11, { min: 13.5, line: true }),
    text('waters', 'water_name', ['==', ['geometry-type'], 'Point'], 12, { font: 'Noto Sans Italic', min: 8 }),
    text('hood', 'place', cls('suburb', 'neighbourhood', 'quarter'), 11.5, { min: 12 }),
    text('town', 'place', cls('town', 'village'), ['interpolate', ['linear'], ['zoom'], 8, 11, 14, 15], { min: 9 }),
    text('city', 'place', cls('city'), ['interpolate', ['linear'], ['zoom'], 7, 13, 12, 21], { font: 'Noto Sans Bold', color: c.ink }),
    // Unseen, but placed first: keeps town and street names from running under the pins and their names.
    { id: 'hold-pin', type: 'symbol', source: 'schools', layout: { 'text-field': 'OO', 'text-font': ['Noto Sans Bold'], 'text-size': 20, 'text-allow-overlap': true }, paint: { 'text-opacity': 0 } },
    { id: 'hold-name', type: 'symbol', source: 'schools', layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-anchor': 'left', 'text-offset': [.9, 0], 'text-max-width': 40, 'text-allow-overlap': true }, paint: { 'text-opacity': 0 } } ] };
}
function streets() {
  if (mlState !== 'idle') return; mlState = 'loading';
  const s = document.createElement('script'); s.src = '/assets/js/vendor/maplibre-gl.js'; s.async = true;
  const fail = () => { if (mlOk) return; mlState = 'failed'; note('Streets are not available right now, so the map stays on its outline.'); wake(); };
  s.onerror = fail;
  s.onload = () => {
    try { ml = new maplibregl.Map({ container: 'streets', style: streetStyle(), interactive: false, attributionControl: false, trackResize: false, fadeDuration: calm() ? 0 : 180, center: [lngOf(cam.x), latOf(cam.y)], zoom: cam.z, maxPitch: 0, renderWorldCopies: false, pixelRatio: Math.min(devicePixelRatio || 1, 2) }); }
    catch (e) { return fail(); }
    // Ready means a real tile has arrived. The terrain stays until then, and for good if none does.
    ml.on('sourcedata', e => { if (!mlOk && e.sourceId === 'omt' && e.tile) ml.once('idle', () => { if (mlOk) return; mlOk = true; mlState = 'ready'; streetsFrom = performance.now(); wake(); }); });
    ml.on('error', e => { if (!mlOk && e && e.error && !/abort/i.test(e.error.message || '')) fail(); });
    setTimeout(() => { if (!mlOk) fail(); }, 15000);
  };
  document.head.appendChild(s);
}
let streetsFrom = 0, mlShown = null;
function follow(a) {
  if (cam.z > NEAR - .9) streets(); if (!ml || mlState === 'failed' && !mlOk) return;
  const on = cam.z > NEAR - .9, box_ = $('#streets'); if (on !== mlShown) { mlShown = on; box_.style.visibility = on ? 'visible' : 'hidden'; }
  if (on) { ml.jumpTo({ center: [lngOf(cam.x), latOf(cam.y)], zoom: cam.z }); if (mlOk && a > 0) ml.redraw(); }
  $('#credit').hidden = !(a > .02);
}

// ── labels beside pins, placed where they fit ─────────────────────────────────
let labels = [], labelAt = 0, taken = [];
const value = s => (mode === 'lsat' ? String(s.l[1]) : mode === 'gpa' ? s.g[1].toFixed(2) : '');
const SPOTS = [[0, 0], [0, -14], [0, 14], [-22, 0], [22, 0], [0, -26], [0, 26], [-34, -14], [34, -14], [-34, 14], [34, 14], [-48, 0], [48, 0], [0, -40], [0, 40]];
function placeStates(first) {
  if (!geo || cam.z > 8.4) return; const s = k() / geo.u, r = base() + 3, pts = S.filter(q => q.on && q.X > -20 && q.X < W + 20);
  for (const n of geo.names) {
    const [st, name, x, y, w] = n, wide = w * s; if (wide < 26) continue; const full = wide > 128, hw = (full ? name.length * clamp(wide / 13, 11.5, 17) * .29 : 10), X = sx(x / geo.u), Y = sy(y / geo.u);
    const free_ = ([a, b]) => !pts.some(q => Math.abs(q.X - X - a) < hw + r && Math.abs(q.Y - Y - b) < 8 + r) && !taken.some(o => X + a + hw > o[0] && X + a - hw < o[2] && Y + b + 8 > o[1] && Y + b - 8 < o[3]), reach = Math.max(14, wide * .26), old = n.spot && free_(n.spot) ? n.spot : null, spot = old || SPOTS.find(p => Math.abs(p[0]) <= reach && Math.abs(p[1]) <= reach && free_(p)); n.hide = !spot; if (spot) n.spot = spot; if (!n.off || first) n.off = [...(spot || [0, 0]), 0, 0, spot ? 1 : 0];
  }
}
function easeStates(e) { if (!geo) return false; let busy = false; for (const n of geo.names) { if (!n.off) continue; const o = n.off, p = n.spot || [0, 0], a = n.hide ? 0 : 1; o[0] = mix(o[0], p[0], e); o[1] = mix(o[1], p[1], e); o[4] = mix(o[4], a, e); if (Math.abs(o[0] - p[0]) + Math.abs(o[1] - p[1]) > .4 || Math.abs(o[4] - a) > .02) busy = true; } return busy; }
function placeLabels() {
  const names = cam.z > 5.3, vals = mode === 'lsat' || mode === 'gpa', boxes = [], next = []; taken = boxes; if (!names && !vals && !sel && !tray.length) { labels.forEach(l => { l.to = 0; }); return; }
  const pts = S.filter(s => s.on || s === sel).map(s => ({ s, X: sx(s.x), Y: sy(s.y) })).filter(p => p.X > -80 && p.X < W + 80 && p.Y > -20 && p.Y < H + 20), r = base() + 4;
  g.font = '600 12.5px "DM Sans", sans-serif';
  const order = pts.slice().sort((a, b) => (b.s === sel) - (a.s === sel) || (b.s === hover) - (a.s === hover) || (a.s.rank || 9999) - (b.s.rank || 9999));
  for (const p of order) {
    const v = value(p.s), text = p.s === sel || names ? p.s.short + (v ? ' ' + v : '') : v; if (!text) continue; const w = g.measureText(text).width, h = 16;
    const spots = [[p.X + r + 4, p.Y - h / 2, 0], [p.X - r - 4 - w, p.Y - h / 2, 1], [p.X - w / 2, p.Y - r - h - 2, 2], [p.X - w / 2, p.Y + r + 2, 3]], old = labels.find(l => l.s === p.s && l.to); if (old) spots.sort((a, b) => (b[2] === old.side) - (a[2] === old.side));
    const spot = spots.find(([x, y]) => (p.s === sel || !boxes.some(o => x < o[2] && x + w > o[0] && y < o[3] && y + h > o[1])) && (p.s === sel || !pts.some(q => q !== p && q.X > x - r && q.X < x + w + r && q.Y > y - r + 3 && q.Y < y + h + r - 3))); if (!spot) continue;
    boxes.push([spot[0] - 6, spot[1] - 2, spot[0] + w + 6, spot[1] + h + 2]); next.push({ s: p.s, text, side: spot[2], w });
  }
  const seen = new Set(); next.forEach(n => { const l = labels.find(q => q.s === n.s && q.side === n.side && q.text === n.text); if (l) { l.to = 1; seen.add(l); } else { const m = { ...n, a: calm() ? 1 : 0, to: 1 }; labels.push(m); seen.add(m); } });
  labels.forEach(l => { if (!seen.has(l)) l.to = 0; });
}
function drawLabels(dt) {
  g.font = '600 12.5px "DM Sans", sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round'; let busy = false;
  labels = labels.filter(l => l.a > .01 || l.to);
  for (const l of labels) {
    l.a = calm() ? l.to : l.a + (l.to - l.a) * (1 - Math.exp(-dt * 12)); if (Math.abs(l.to - l.a) > .02) busy = true; else l.a = l.to;
    const r = base() + (l.s === sel ? 8 : 4), X = sx(l.s.x), Y = sy(l.s.y), x = l.side === 0 ? X + r + 4 : l.side === 1 ? X - r - 4 - l.w : X - l.w / 2, y = l.side < 2 ? Y : l.side === 2 ? Y - r - 9 : Y + r + 10;
    g.globalAlpha = l.a * l.s.a; g.strokeStyle = P.halo; g.lineWidth = 4; g.strokeText(l.text, x, y); g.fillStyle = P.ink; g.fillText(l.text, x, y);
  }
  g.globalAlpha = 1; return busy;
}

// ── drawing ──────────────────────────────────────────────────────────────────
const base = () => mix(phone() ? 3.5 : 4.7, 8, step(phone() ? 2.2 : 3.2, 9, cam.z));
let raf = 0, last = 0, sel = null, hover = null, tray = [], intro = null, pulse = 0, focusAim = false;
function wake() { if (!raf) raf = requestAnimationFrame(frame); }
function frame(now) {
  raf = 0; if (!W) return; const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; let busy = false;
  if (anim) { const t = clamp((now - anim.t0) / anim.ms, 0, 1); cam = t >= 1 ? { ...anim.to } : keep(anim.at(ease(t))); if (t >= 1) anim = null; busy = true; }
  if (wheel) { const z = mix(cam.z, wheel.z, 1 - Math.exp(-dt * 17)); zoomAt(Math.abs(wheel.z - z) < .002 ? wheel.z : z, wheel.X, wheel.Y); if (cam.z === wheel.z || cam.z === minZ || cam.z === maxZ) wheel = null; busy = true; }
  if (glide) { const f = Math.exp(-dt * 4.2); cam.x -= glide.x * dt / k(); cam.y -= glide.y * dt / k(); keep(cam); glide.x *= f; glide.y *= f; if (Math.hypot(glide.x, glide.y) < 12) glide = null; busy = true; }
  let a = streetsAt(cam.z); if (mlOk && streetsFrom && now - streetsFrom < 450) { a *= (now - streetsFrom) / 450; busy = true; }
  follow(a);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); if (a < 1) ground(now, 1 - a);
  let fl = 1; if (intro) { fl = clamp((now - intro.t0) / intro.ms, 0, 1); if (intro.from) { g.globalAlpha = 1 - out(fl * 1.25); g.fillStyle = P.field; g.fillRect(0, 0, W, H); g.globalAlpha = 1; } busy = true; }
  if (now - labelAt > 140 || !busy) { placeLabels(); placeStates(!statesSet && geo && !intro && (statesSet = true)); labelAt = now; }
  if (cam.z < 8.4 && easeStates(calm() ? 1 : 1 - Math.exp(-dt * 9))) busy = true;
  const r0 = base(), e = calm() ? 1 : 1 - Math.exp(-dt * 13), list = sel ? [...S.filter(s => s !== sel), sel] : S;
  for (const s of list) {
    const want = s.want, A = s.on || s === sel ? 1 : 0; s.a = calm() ? A : mix(s.a, A, e); if (Math.abs(A - s.a) < .01) s.a = A; else busy = true;
    for (let i = 0; i < 3; i++) s.c[i] = mix(s.c[i], want.rgb[i], e); if (Math.abs(s.c[0] - want.rgb[0]) + Math.abs(s.c[1] - want.rgb[1]) + Math.abs(s.c[2] - want.rgb[2]) > 1.5) busy = true; else s.c = want.rgb.slice();
    s.flip = calm() ? 1 : Math.min(1, s.flip + dt * 3.4); if (s.flip < 1) busy = true; if (s.flip >= .5) s.look = want;
    s.r = calm() ? want.r : mix(s.r, want.r, e); if (Math.abs(s.r - want.r) > .01) busy = true;
    const big = s === sel ? 1.55 : s === hover ? 1.28 : 1; s.big = calm() ? big : mix(s.big, big, e); if (Math.abs(s.big - big) > .01) busy = true;
    let X = sx(s.x), Y = sy(s.y), r = r0 * s.r * s.big * (1 - .45 * Math.sin(Math.PI * s.flip)), al = s.a, col = s.c;
    if (intro) {
      if (intro.from) { const p = intro.from[s.slug], t = ease((fl * intro.ms / 1000 - s.lag * .22) / .78); if (p) { X = mix(p[0], X, t); Y = mix(p[1], Y, t) - Math.sin(t * Math.PI) * 26; } else al *= t; col = [0, 1, 2].map(i => mix([142, 226, 183][i], s.c[i], t)); }
      else { const t = out((fl * intro.ms / 1000 - s.lag * .3) / .35); r *= t; al *= t; }
    }
    s.X = X; s.Y = Y; if (X < -40 || X > W + 40 || Y < -40 || Y > H + 40) continue;
    if (al < .03) continue;
    const n = tray.indexOf(s); if (s === sel) { const p = calm() ? 1 : out((now - pulse) / 900); g.beginPath(); g.arc(X, Y, r + 6 + (1 - p) * 26, 0, 6.2832); g.fillStyle = rgba(P._tint, .16 + .1 * (1 - p)); g.fill(); g.lineWidth = 2; g.strokeStyle = rgba(P._ink, .85); g.beginPath(); g.arc(X, Y, r + 6, 0, 6.2832); g.stroke(); if (p < 1) busy = true; }
    pin(g, s.look, X, Y, r, col, al);
    if (n >= 0) { const by = Y - r - 13; g.beginPath(); g.arc(X, by, 8.5, 0, 6.2832); g.fillStyle = P.ink; g.fill(); g.fillStyle = P.halo; g.font = '700 11px "DM Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ABC'[n], X, by + .5); }
  }
  if (fl >= 1) { intro = null; if (drawLabels(dt)) busy = true; }
  if (focusAim) { const f = free(), X = (f.l + f.r) / 2, Y = (f.t + f.b) / 2; g.strokeStyle = rgba(P._ink, .7); g.lineWidth = 1.5; g.beginPath(); g.moveTo(X - 11, Y); g.lineTo(X + 11, Y); g.moveTo(X, Y - 11); g.lineTo(X, Y + 11); g.stroke(); }
  if (hover) tipAt(); far(); if (busy) wake();
}
S.forEach((s, i) => { s.a = 1; s.flip = 1; s.big = 1; s.lag = (s.x - mx(-125)) / (mx(-66) - mx(-125)); });
function restyle(instant) { S.forEach(s => { const w = look(s); w.rgb = hex(w.c); const same = s.look && s.look.kind === w.kind && !!s.look.hollow === !!w.hollow && !!s.look.ring === !!w.ring; s.want = w; if (instant || !s.look) { s.look = w; s.c = w.rgb.slice(); s.r = w.r; s.flip = 1; } else if (!same) s.flip = calm() ? 1 : 0; else s.look = w; }); wake(); }

function size() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h || (w === W && h === H && dpr === Math.min(devicePixelRatio || 1, 2))) return;
  const first = !W; W = w; H = h; dpr = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); minZ = 0; const home = homeView(); minZ = Math.max(1.2, home.z - .35); atHome = atHome || first;
  if (atHome && !sel && !anim) cam = keep(home); if (ml) ml.resize(); wake();
}
let atHome = true;
new ResizeObserver(size).observe(stage);

// ── pointer, touch, wheel and keys ───────────────────────────────────────────
const ptr = new Map(); let drag = null, tap = null;
const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function nearest(X, Y, reach) { let b = null, d = reach; for (const s of S) { if (!(s.on || s === sel)) continue; const q = Math.hypot(s.X - X, s.Y - Y); if (q < d) { d = q; b = s; } } return b; }
cv.addEventListener('pointerdown', e => {
  if (e.button > 0) return; if (intro) intro.t0 = -1e6; const p = local(e); stop(); cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, p); shutPops(); shutPick();
  if (ptr.size === 1) drag = { p, last: p, t: performance.now(), v: [0, 0], moved: false, touch: e.pointerType !== 'mouse' };
  else if (ptr.size === 2) { const [a, b] = [...ptr.values()]; drag = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], moved: true }; }
  const s = nearest(p[0], p[1], 26); if (s) fetchPanel(s.slug); wake();
});
cv.addEventListener('pointermove', e => {
  const p = local(e); if (!ptr.has(e.pointerId)) { if (e.pointerType === 'mouse') setHover(nearest(p[0], p[1], 15)); return; }
  ptr.set(e.pointerId, p); if (!drag) return;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!drag.pinch) return; cam.x -= (m[0] - drag.mid[0]) / k(); cam.y -= (m[1] - drag.mid[1]) / k(); zoomAt(cam.z + Math.log2(d / drag.pinch), m[0], m[1]); drag.pinch = d; drag.mid = m; atHome = false; return wake(); }
  if (!drag.p) return; if (!drag.moved && Math.hypot(p[0] - drag.p[0], p[1] - drag.p[1]) < (drag.touch ? 9 : 4)) return;
  if (!drag.moved) { drag.moved = true; drag.last = p; setHover(null); cv.classList.add('grabbing'); atHome = false; }
  const now = performance.now(), dt = Math.max(1, now - drag.t) / 1000, dx = p[0] - drag.last[0], dy = p[1] - drag.last[1]; cam.x -= dx / k(); cam.y -= dy / k(); keep(cam); drag.v = [mix(drag.v[0], dx / dt, .35), mix(drag.v[1], dy / dt, .35)]; drag.last = p; drag.t = now; wake();
});
function lift(e) {
  if (!ptr.delete(e.pointerId)) return; const d = drag; cv.classList.remove('grabbing');
  if (ptr.size === 1) { const p = [...ptr.values()][0]; drag = { p, last: p, t: performance.now(), v: [0, 0], moved: true, touch: true }; return; } drag = null; if (!d || e.type === 'pointercancel') return;
  if (d.moved) { if (d.v && !calm() && performance.now() - d.t < 60 && Math.hypot(...d.v) > 90) { glide = { x: clamp(d.v[0], -2600, 2600), y: clamp(d.v[1], -2600, 2600) }; wake(); } return; }
  const [X, Y] = d.p, now = performance.now(), s = nearest(X, Y, d.touch ? 26 : 15);
  if (!s) { if (tap && now - tap.t < 330 && Math.hypot(tap.X - X, tap.Y - Y) < 28) { tap = null; atHome = false; const c = { ...cam }, z = clamp(cam.z + 1.2, minZ, maxZ), x = wx(X), y = wy(Y); c.z = z; c.x = x - (X - W / 2) / k(z); c.y = y - (Y - H / 2) / k(z); return fly(c, 340); } tap = { t: now, X, Y }; return; }
  const close = S.filter(q => q !== s && q.on && Math.hypot(q.X - s.X, q.Y - s.Y) < (d.touch ? 17 : 7.5));
  if (close.length) choose([s, ...close]); else open(s, { via: 'pin' });
}
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('pointerleave', () => setHover(null));
cv.addEventListener('wheel', e => {
  e.preventDefault(); if (intro) intro = null; const [X, Y] = local(e), d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY, z = clamp((wheel ? wheel.z : cam.z) - clamp(d, -240, 240) * (e.ctrlKey ? .012 : .0032), minZ, maxZ); anim = glide = null; atHome = false; shutPick(); setHover(null);
  if (calm()) { zoomAt(z, X, Y); wheel = null; } else wheel = { z, X, Y }; wake();
}, { passive: false });
cv.addEventListener('keydown', e => {
  const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (m) { e.preventDefault(); atHome = false; focusAim = true; const from = anim ? anim.to : cam; fly({ x: from.x + m[0] * 110 / k(), y: from.y + m[1] * 110 / k(), z: from.z }, 220); clearTimeout(aimSay); aimSay = setTimeout(() => { const s = aimed(); say(s ? `Nearest the middle: ${s.name}, ${s.city}, ${s.st}. Press Enter to open.` : 'No school is near the middle.'); }, 380); }
  else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1); } else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBy(-1); }
  else if (e.key === 'Enter') { const s = aimed(); if (s) open(s, { via: 'key' }); }
});
let aimSay = 0; const aimed = () => { const f = free(); return nearest((f.l + f.r) / 2, (f.t + f.b) / 2, 140); };
cv.addEventListener('focus', () => { if (cv.matches(':focus-visible')) { focusAim = true; wake(); } }); cv.addEventListener('blur', () => { focusAim = false; wake(); });
$('#z-in').onclick = () => { atHome = false; zoomBy(1); }; $('#z-out').onclick = () => { atHome = false; zoomBy(-1); }; $('#z-home').onclick = () => { fly(filters.region ? fitted(box(C.REGIONS[filters.region].box), { pad: 14 }) : homeView()); atHome = !filters.region; };

// ── tooltip, and the chooser for pins on top of each other ────────────────────
const tip = $('#tip'); let tipSize = [0, 0], pre = 0;
function setHover(s) {
  if (s === hover) return; hover = s; cv.classList.toggle('over', !!s); tip.hidden = !s; clearTimeout(pre);
  if (s) { pre = setTimeout(() => fetchPanel(s.slug), 90); const more = S.filter(q => q !== s && q.on && Math.hypot(q.X - s.X, q.Y - s.Y) < 7.5).length; tip.innerHTML = `<b>${esc(s.name)}</b><span>Median LSAT ${s.l[1]}, GPA ${s.g[1].toFixed(2)}</span>${s.you ? `<span>${s.you.band}. ${s.you.why}</span>` : ''}${more ? `<span class="more">${more} more here. Select to choose.</span>` : ''}`; tipSize = [tip.offsetWidth, tip.offsetHeight]; }
  wake();
}
function tipAt() { const r = base() + 12, up = hover.Y - tipSize[1] - r > 8; tip.style.transform = `translate(${clamp(hover.X - tipSize[0] / 2, 8, Math.max(8, W - tipSize[0] - 8)) | 0}px,${(up ? hover.Y - tipSize[1] - r : hover.Y + r) | 0}px)`; }
const pick = $('#pick'); let pickFrom = null;
function choose(list) {
  list.sort((a, b) => a.name.localeCompare(b.name)); setHover(null); pickFrom = document.activeElement; const X = list.reduce((a, s) => a + s.X, 0) / list.length, Y = list.reduce((a, s) => a + s.Y, 0) / list.length;
  pick.innerHTML = `<div class="m-card-h"><h2 id="pick-h">${list.length} schools here</h2><button class="m-x" type="button" aria-label="Close"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><ul role="list"></ul><button class="link" type="button">Zoom in here</button>`;
  const ul = $('ul', pick); list.forEach(s => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.append(swatch(s.want)); const t = document.createElement('span'); t.innerHTML = `<b>${esc(s.name)}</b><small>${esc(s.city)}, ${s.st}. LSAT ${s.l[1]}, GPA ${s.g[1].toFixed(2)}</small>`; b.append(t); b.onclick = () => { shutPick(); open(s, { via: 'pin' }); }; b.onpointerenter = () => fetchPanel(s.slug); li.append(b); ul.append(li); });
  $('.m-x', pick).onclick = () => { shutPick(); cv.focus({ preventScroll: true }); }; $('.link', pick).onclick = () => { shutPick(); atHome = false; const c = fitted(around(list), { max: 15, pad: 90 }); c.z = Math.max(c.z, cam.z + 1); fly(centered((around(list).x0 + around(list).x1) / 2, (around(list).y0 + around(list).y1) / 2, Math.min(c.z, 15))); };
  pick.hidden = false; if (!phone()) { const w = pick.offsetWidth, h = pick.offsetHeight, f = free(); pick.style.left = clamp(X + 18 + w > f.r ? X - w - 18 : X + 18, 8, W - w - 8) + 'px'; pick.style.top = clamp(Y - h / 2, 8, H - h - 8) + 'px'; } else pick.style.left = pick.style.top = ''; $('ul button', pick).focus({ preventScroll: true }); say(`${list.length} schools at this spot`);
}
function shutPick() { if (!pick.hidden) pick.hidden = true; }

// ── places outside the frame ──────────────────────────────────────────────────
const FAR = [['Hawaii', 'HI', [-160.4, 18.8, -154.7, 22.3]], ['Puerto Rico', 'PR', C.REGIONS.pr.box]]; let farKey = null;
function far() {
  if (anim || intro) return; const show = FAR.filter(([, st]) => cam.z < 7 && S.some(s => s.st === st && s.on) && !S.some(s => s.st === st && s.X > 0 && s.X < W && s.Y > 0 && s.Y < H)), away = !S.some(s => s.on && s.st !== 'HI' && s.st !== 'PR' && s.X > 0 && s.X < W && s.Y > 0 && s.Y < H) && filters.region !== 'pr' && S.some(s => s.on && s.st !== 'HI' && s.st !== 'PR'), key = show.map(f => f[1] + S.filter(s => s.st === f[1] && s.on).length).join() + away; if (key === farKey) return; farKey = key;
  const el = $('#far'); el.textContent = ''; const add = (t, f) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'm-chip'; b.textContent = t; b.onclick = f; el.append(b); };
  if (away) add('Back to the mainland', () => { fly(homeView()); atHome = true; }); show.forEach(([n, st, b]) => add(`${n}, ${S.filter(s => s.st === st && s.on).length} school${S.filter(s => s.st === st && s.on).length === 1 ? '' : 's'}`, () => { atHome = false; fly(fitted(box(b), { max: 8 })); })); [...el.children].forEach((b, i) => { if (!(away && i === 0)) b.setAttribute('aria-label', `Go to ${b.textContent} on the map`); });
}

// ── what pins show, and its key ───────────────────────────────────────────────
const KEYNAME = { tier: 'U.S. News tier', lsat: 'Median LSAT', gpa: 'Median GPA', you: 'Where you stand' };
function setMode(m, quiet) { mode = m; stage.dataset.mode = m; $$('#legend .seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m)); restyle(); key(); if (!quiet) say(`Pins now show ${KEYNAME[m]}.`); }
function key() {
  const ul = $('#key'), shown = S.filter(s => s.on), rows = [], fake = o => o; ul.textContent = ''; $('#legend-now').textContent = KEYNAME[mode];
  const L = (o, t, n) => rows.push([o, t, n]);
  if (mode === 'tier') { const f = (t, r) => look({ tier: t, rank: r, rankText: 'x' }), c = t => shown.filter(s => s.tier === t && ranked(s)).length; L(f('t14', 1), 'T14', c('t14')); L(f('tier2', 20), 'Ranked 15 to 50', c('tier2')); L(f('tier3', 90), 'Ranked 51 and below', c('tier3')); const u = shown.filter(s => !ranked(s)).length; if (u) L(look({ tier: 'tier3' }), 'Not ranked', u); }
  else if (mode === 'you') C.BANDS.forEach(b => L(look({ you: { band: b } }), b, shown.filter(s => s.you.band === b).length));
  else { C.BINS[mode].forEach(([, t], i) => L({ kind: 'circle', c: P.ramp[i], r: .82 + i * .12, edge: true }, t, shown.filter(s => C.bin(mode, (mode === 'lsat' ? s.l : s.g)[1]) === i).length)); rows.reverse(); const u = shown.filter(s => (mode === 'lsat' ? s.l : s.g)[1] == null).length; if (u) L({ kind: 'circle', c: P.none, r: .8, hollow: true }, 'Not reported', u); }
  rows.forEach(([o, t, n]) => { const li = document.createElement('li'); li.append(swatch(o)); li.insertAdjacentHTML('beforeend', `<span>${t}</span><b>${n}</b>`); ul.append(li); });
  $('#key-note').textContent = mode === 'you' ? `LSAT ${user.lsat}, GPA ${user.gpa.toFixed(2)}, against each school's percentiles.` : mode === 'tier' ? 'A tie can put more than 14 schools in the T14.' : 'Darker and larger is higher.'.replace('Darker', theme() === 'dark' ? 'Brighter' : 'Darker');
}
$$('#legend .seg button').forEach(b => { b.onclick = () => setMode(b.dataset.mode); });
$('#legend-open').onclick = () => { const o = $('#legend').classList.toggle('is-open'); $('#legend-open').setAttribute('aria-expanded', o); };

// ── popovers ─────────────────────────────────────────────────────────────────
const POPS = [['you-btn', 'you'], ['filter-btn', 'filters']];
function shutPops(focus) { POPS.forEach(([b, p]) => { if (!$('#' + p).hidden) { $('#' + p).hidden = true; $('#' + b).setAttribute('aria-expanded', 'false'); if (focus) $('#' + b).focus(); } }); }
function pop(b, p, first) { const was = $('#' + p).hidden; shutPops(); hits(false); if (!was) return; promos(false); const el = $('#' + p); el.hidden = false; $('#' + b).setAttribute('aria-expanded', 'true'); if (!phone()) { const r = $('#' + b).getBoundingClientRect(), s = stage.getBoundingClientRect(); el.style.left = clamp(r.left - s.left, 8, W - el.offsetWidth - 8) + 'px'; el.style.top = r.bottom - s.top + 8 + 'px'; el.style.maxHeight = H - (r.bottom - s.top) - 20 + 'px'; } else el.removeAttribute('style'); $(first).focus({ preventScroll: true }); }
$('#you-btn').onclick = () => pop('you-btn', 'you', '#you-lsat'); $('#filter-btn').onclick = () => pop('filter-btn', 'filters', '.tier-toggle'); $$('[data-shut]').forEach(b => { b.onclick = () => shutPops(true); });

// ── standing ─────────────────────────────────────────────────────────────────
$('#you').addEventListener('submit', e => {
  e.preventDefault(); const L = $('#you-lsat'), G = $('#you-gpa'), l = parseInt(L.value, 10), p = parseFloat(G.value), okL = l >= 120 && l <= 180, okG = p >= 0 && p <= 4.33;
  L.classList.toggle('invalid', !okL); G.classList.toggle('invalid', !okG); L.setAttribute('aria-invalid', !okL); G.setAttribute('aria-invalid', !okG);
  $('#you-err').textContent = okL && okG ? '' : !okL && !okG ? 'Enter an LSAT from 120 to 180 and a GPA from 0 to 4.33.' : !okL ? 'Enter an LSAT from 120 to 180.' : 'Enter a GPA from 0 to 4.33.'; if (!okL || !okG) { (okL ? G : L).focus(); return; }
  stand({ lsat: l, gpa: p }); shutPops(true);
});
function stand(u) {
  user = u; S.forEach(s => { s.you = u ? C.standing(u, s) : null; }); const b = $('#legend .seg [data-mode=you]'); b.hidden = !u; $('#you-btn').classList.toggle('on', !!u); $('#you-btn span').textContent = u ? `LSAT ${u.lsat}, GPA ${u.gpa.toFixed(2)}` : 'Where do I stand?';
  setMode(u ? 'you' : mode === 'you' ? 'tier' : mode, true); if (sel) standBlock(); if (u) say(C.BANDS.map(n => `${S.filter(s => s.on && s.you.band === n).length} ${n}`).join(', '));
}
$('#you-clear').onclick = () => { ['you-lsat', 'you-gpa'].forEach(i => { $('#' + i).value = ''; $('#' + i).classList.remove('invalid'); $('#' + i).removeAttribute('aria-invalid'); }); $('#you-err').textContent = ''; stand(null); say('Standing cleared.'); };

// ── filters and regions ──────────────────────────────────────────────────────
const form = $('#filters'); let filters = C.readFilters({});
const rawFilters = () => ({ ...Object.fromEntries($$('.f-row .inp', form).map(i => [i.name, i.value])), tiers: $$('.tier-toggle', form).filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.tier), cond: $('#f-cond-scholarship').checked, region: $('#region').value });
function apply() {
  filters = C.readFilters(rawFilters()); let n = 0; S.forEach(s => { s.on = C.passes(s, filters); if (s.on) n++; }); if (hover && !hover.on) setHover(null); shutPick();
  const c = C.activeCount(filters), all = n === N, r = C.REGIONS[filters.region]; $('#filter-n').hidden = !c; $('#filter-n').textContent = c; $('#filter-btn').classList.toggle('on', !!c); $('.m-region').classList.toggle('on', !!r); $('#count').textContent = all && !c && !r ? `${N} schools` : `${n} of ${N} schools`; $('#reset-all').hidden = !c && !r; $('#filter-apply').textContent = n ? `Show ${n} school${n === 1 ? '' : 's'}` : 'No schools match';
  $('#region-note').textContent = r ? (filters.region === 'pr' ? 'Outside the four Census regions' : 'Census Bureau region') : ''; key(); farKey = null; wake();
}
form.addEventListener('input', apply); form.addEventListener('submit', e => { e.preventDefault(); apply(); shutPops(true); });
$$('.tier-toggle', form).forEach(b => { b.onclick = () => { const on = $$('.tier-toggle', form).filter(x => x.getAttribute('aria-pressed') === 'true'); if (on.length === 1 && on[0] === b) return say('At least one tier stays on.'); b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); apply(); }; });
function clearFilters() { $$('.f-row .inp', form).forEach(i => { i.value = ''; }); $$('.tier-toggle', form).forEach(b => b.setAttribute('aria-pressed', 'true')); $('#f-cond-scholarship').checked = false; }
$('#filter-reset').onclick = () => { clearFilters(); apply(); };
$('#region').addEventListener('change', () => { apply(); shutPops(); const r = C.REGIONS[filters.region]; if (r) { atHome = false; fly(fitted(box(r.box), { pad: 14 })); } else { atHome = true; fly(homeView()); } });
$('#reset-all').onclick = () => { const r = $('#region').value; clearFilters(); $('#region').value = ''; apply(); if (r) { atHome = true; fly(homeView()); } $('#q').focus({ preventScroll: true }); };

// ── search: also the keyboard route to every school ───────────────────────────
const q = $('#q'), ql = $('#q-list'); let opts = [], act = -1; const AZ = S.slice().sort((a, b) => a.name.localeCompare(b.name)), low = s => s.toLowerCase();
function find(t) {
  t = low(t.trim()); if (!t) return []; const res = [], st = Object.keys(STATES).find(a => low(a) === t || low(STATES[a]) === t) || (t === 'dc' || t === 'washington dc' || t === 'washington, dc' ? 'DC' : null);
  if (st) { const l = S.filter(s => s.st === st); res.push({ t: STATES[st], d: l.length ? `${l.length} school${l.length === 1 ? '' : 's'} in ${STATES[st]}` : 'No accredited law school', list: l, state: st }); }
  const cities = {}; S.forEach(s => { const c = `${s.city}, ${s.st}`; if (low(c).startsWith(t) || low(s.city) === t) (cities[c] = cities[c] || []).push(s); }); Object.keys(cities).slice(0, 3).forEach(c => res.push({ t: c, d: `${cities[c].length} school${cities[c].length === 1 ? '' : 's'}`, list: cities[c], city: c }));
  const hit = AZ.filter(s => low(s.name).includes(t) || low(s.long).includes(t) || low(`${s.city}, ${s.st}`).includes(t) || s.st === st); hit.sort((a, b) => low(b.name).startsWith(t) - low(a.name).startsWith(t) || low(b.name).includes(t) - low(a.name).includes(t)); const schools = (st ? hit : hit.slice(0, 12)).map(s => ({ s })), byName = !st && schools.length && low(schools[0].s.name).replace(/^the /, '').startsWith(t); return byName ? schools.concat(res) : res.concat(schools);
}
function hits(show, list) {
  if (!show) { ql.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); act = -1; return; }
  opts = list; act = -1; ql.textContent = ''; ql.scrollTop = 0; q.setAttribute('aria-expanded', 'true'); ql.hidden = false; if (!list.length) { ql.innerHTML = '<li class="none" role="option" aria-disabled="true" aria-selected="false">No school, city or state matches.</li>'; return; }
  list.forEach((o, i) => { const li = document.createElement('li'); li.id = 'q-' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false'); if (o.s) { li.append(swatch(o.s.want)); li.insertAdjacentHTML('beforeend', `<span><b>${esc(o.s.name)}</b><small>${esc(o.s.city)}, ${o.s.st}${o.s.on ? '' : '. Hidden by your filters'}</small></span><em>${o.s.l[1]}</em>`); } else li.insertAdjacentHTML('beforeend', `<i class="place"></i><span><b>${esc(o.t)}</b><small>${o.d}</small></span>`); li.onpointerdown = e => e.preventDefault(); li.onclick = () => go(o); li.onpointerenter = () => { if (o.s) fetchPanel(o.s.slug); }; ql.append(li); });
}
function mark(i) { const l = ql.children; if (l[act]) l[act].setAttribute('aria-selected', 'false'); act = (i + opts.length) % opts.length; const el = l[act]; el.setAttribute('aria-selected', 'true'); el.scrollIntoView({ block: 'nearest' }); q.setAttribute('aria-activedescendant', el.id); if (opts[act].s) fetchPanel(opts[act].s.slug); }
function go(o) { hits(false); atHome = false; if (o.s) { q.value = o.s.name; $('#q-clear').hidden = false; q.blur(); return open(o.s, { via: 'search' }); } q.value = o.t; $('#q-clear').hidden = false; if (o.list.length) { if (phone()) q.blur(); fly(fitted(around(o.list), { max: o.list.length === 1 ? 10 : 11, pad: 60 })); say(o.d); } }
q.addEventListener('input', () => { $('#q-clear').hidden = !q.value; shutPops(); q.value.trim() ? hits(true, find(q.value)) : hits(false); });
q.addEventListener('focus', () => { shutPops(); q.select(); if (q.value.trim()) hits(true, find(q.value)); }); q.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== q) hits(false); }, 120));
q.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (ql.hidden) hits(true, q.value.trim() ? find(q.value) : AZ.map(s => ({ s }))); if (opts.length) mark(e.key === 'ArrowDown' ? act + 1 : act < 0 ? opts.length - 1 : act - 1); }
  else if (e.key === 'Enter') { e.preventDefault(); if (!q.value.trim() && act < 0) return; const o = act >= 0 ? opts[act] : find(q.value)[0]; if (o) go(o); }
  else if (e.key === 'Escape') { if (!ql.hidden) { hits(false); e.stopPropagation(); } else if (q.value) { q.value = ''; $('#q-clear').hidden = true; e.stopPropagation(); } }
});
$('#q-clear').onclick = () => { q.value = ''; $('#q-clear').hidden = true; hits(false); q.focus(); };

// ── school panel ─────────────────────────────────────────────────────────────
const panel = $('#panel'), bodyEl = $('#p-body'), scroller = $('#p-scroll'), cache = {}; let from = null, token = 0;
function fetchPanel(slug) {
  if (!cache[slug]) { cache[slug] = fetch(`/data/panels/${slug}.json`).then(r => { if (!r.ok) throw r.status; return r.json(); }); cache[slug].catch(() => { delete cache[slug]; }); }
  return cache[slug];
}
const sheet = {
  now: 'half', y: null, size: n => (n === 'peek' ? Math.min(236, H * .42) : n === 'half' ? Math.round(H * .56) : H - 8),
  set(n, still) { this.now = n; panel.dataset.snap = n; panel.classList.toggle('dragging', !!still); panel.style.setProperty('--sheet', this.size(n) + 'px'); const b = $('#grab-btn'); b.setAttribute('aria-label', n === 'full' ? 'Make the panel shorter' : 'Make the panel taller'); if (n !== 'full') scroller.scrollTop = 0; },
};
/** Bring the pin into the open part of the map, moving no more than needed. */
function reveal(s, z) { const f = free(), m = phone() ? 34 : 60; if (z) return fly(centered(s.x, s.y, z, f)); const X = sx(s.x), Y = sy(s.y); if (X > f.l + m && X < f.r - m && Y > f.t + m / 2 && Y < f.b - m) return; const tx = clamp(X, f.l + Math.min(m * 2, (f.r - f.l) / 2), f.r - Math.min(m * 2, (f.r - f.l) / 2)), ty = clamp(Y, f.t + Math.min(m, (f.b - f.t) / 2), f.b - Math.min(m * 1.4, (f.b - f.t) / 2)); atHome = false; fly({ x: cam.x + (X - tx) / k(), y: cam.y + (Y - ty) / k(), z: cam.z }, 460); }
const setCanonical = h => { const l = $('link[rel=canonical]'); if (l) l.href = h; };
function open(s, o = {}) {
  const swap = !!sel, same = sel === s; if (!swap) from = o.via === 'search' ? q : o.via === 'key' ? cv : null; sel = s; pulse = performance.now(); shutPops(); shutPick(); setHover(null); promos(false);
  if (o.push !== false && !same) history.pushState({ school: s.slug }, '', '/school/' + s.slug); setCanonical(`https://atlaslegis.com/schools/${s.slug}/`);
  $('#panel-name').textContent = s.long; $('#panel-name').classList.toggle('long', s.long.length > 34); $('#p-where').textContent = `${s.city}, ${s.st}`; $('#p-badge').innerHTML = `<b>${ranked(s) ? esc(s.rankText) : 'Not ranked'}</b> ${ranked(s) ? `U.S. News rank${s.tier === 't14' ? ', T14' : ''}` : 'by U.S. News'}`; $('#p-profile').href = `/schools/${s.slug}/`; plate(s); addBtn(); standBlock();
  if (panel.hidden) { panel.hidden = false; if (phone()) sheet.set('half', true); void panel.offsetWidth; panel.classList.remove('dragging'); panel.classList.add('is-open'); } if (phone() && !same) sheet.set(sheet.now === 'full' ? 'half' : sheet.now); stage.classList.add('has-panel'); if (!same) scroller.scrollTop = 0;
  const t = ++token; bodyEl.classList.add('wait'); $('#p-site').hidden = true;
  fetchPanel(s.slug).then(d => { if (t !== token) return; bodyEl.innerHTML = d.html; bodyEl.classList.remove('wait'); if (!calm()) bodyEl.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2,.7,.1,1)' }); $('#p-site').hidden = !d.url; if (d.url) $('#p-site').href = d.url; if (window.AL && AL.charts) AL.charts(bodyEl); standBlock(); })
    .catch(() => { if (t !== token) return; bodyEl.classList.remove('wait'); bodyEl.innerHTML = `<p class="note">The figures could not be loaded. They are all on the <a href="/schools/${s.slug}/">full profile</a>.</p>`; });
  if (o.via === 'search') reveal(s, Math.max(cam.z, 9.6)); else reveal(s, o.z); if (o.via === 'search' || o.via === 'key') $('#panel-name').focus({ preventScroll: true }); say(`${s.name} opened.`); wake();
}
function close(o = {}) {
  if (!sel) return; sel = null; token++; panel.classList.remove('is-open'); stage.classList.remove('has-panel'); const done = () => { if (!sel) { panel.hidden = true; bodyEl.textContent = ''; } }; calm() ? done() : setTimeout(done, 380); setCanonical('https://atlaslegis.com/map/');
  if (o.push !== false) history.pushState({}, '', '/map/'); const f = from; from = null; if (panel.contains(document.activeElement)) (f || cv).focus({ preventScroll: true }); wake();
}
$('#close-btn').onclick = () => close();
bodyEl.addEventListener('click', e => { const a = e.target.closest('.p-jump a'); if (!a) return; e.preventDefault(); const t = $(a.getAttribute('href')); if (phone()) sheet.set('full'); const h = $('h3', t); scroller.scrollTo({ top: t.offsetTop - $('.p-jump').offsetHeight - 6, behavior: calm() ? 'auto' : 'smooth' }); h.focus({ preventScroll: true }); });
// Contours around the school, from the same ground the map draws.
function plate(s) { const v = $('#p-plate'); v.textContent = ''; if (!geo) return; const n = document.createElement('canvas'), w = 520, h = 260, z = Math.pow(2, 5.1) * 512; n.width = w; n.height = h; const c = n.getContext('2d'), q_ = z / geo.u; c.setTransform(q_, 0, 0, q_, w * .74 - s.x * z, h * .5 - s.y * z); c.strokeStyle = '#7be0b0'; geo.terrain.forEach((p, i) => { c.globalAlpha = .16 + .3 * i / geo.terrain.length; c.lineWidth = 1.2 / q_; c.stroke(p); }); c.globalAlpha = .4; c.strokeStyle = '#d1ece0'; c.stroke(geo.borders); c.stroke(geo.land); v.setAttribute('viewBox', `0 0 ${w} ${h}`); const im = document.createElementNS('http://www.w3.org/2000/svg', 'image'); im.setAttribute('width', w); im.setAttribute('height', h); im.setAttribute('href', n.toDataURL()); v.append(im); }
function standBlock() {
  const el = $('#p-stand'), s = sel; if (!s) return; el.textContent = ''; $$('.you-mark', bodyEl).forEach(m => m.remove());
  if (!s.you) { const b = document.createElement('button'); b.type = 'button'; b.className = 'link'; b.textContent = 'See where your LSAT and GPA stand here'; b.onclick = () => { if (phone()) sheet.set('peek'); pop('you-btn', 'you', '#you-lsat'); }; el.append(b); return; }
  const w = { kind: SHAPE[s.you.band], c: P.you[s.you.band], r: 1.15, hollow: s.you.band === 'High Reach' }; el.append(swatch(w)); el.insertAdjacentHTML('beforeend', `<p><b>${s.you.band}</b> ${s.you.why}</p>`);
  $$('[data-you]', bodyEl).forEach(r => { const v = user[r.dataset.you], lo = +r.dataset.lo, hi = +r.dataset.hi, t = $('.rng-t', r), i = document.createElement('i'), p = clamp((v - lo) / (hi - lo) * 100, 0, 100); i.className = 'you-mark' + (p > 80 ? ' end' : p < 20 ? ' start' : ''); i.style.left = p + '%'; i.innerHTML = `<span>You ${r.dataset.you === 'gpa' ? v.toFixed(2) : v}${v < lo || v > hi ? ', off this scale' : ''}</span>`; t.append(i); });
}

// ── the sheet on phones: three heights, dragged by its top or by its content ───
{ let d = null; const grab = $('#grab'), head = $('.p-head'), full = () => sheet.now === 'full';
  const start = y => { d = { y, h: sheet.size(sheet.now), t: performance.now(), v: 0, last: y, moved: false }; }, move = y => { const n = performance.now(); d.v = mix(d.v, (y - d.last) / Math.max(1, n - d.t), .5); d.last = y; d.t = n; if (Math.abs(y - d.y) > 6) d.moved = true; if (d.moved) { panel.classList.add('dragging'); panel.style.setProperty('--sheet', clamp(d.h - (y - d.y), 0, sheet.size('full')) + 'px'); } };
  const end = () => { if (!d) return; const m = d; d = null; panel.classList.remove('dragging'); if (!m.moved) return; const h = clamp(m.h - (m.last - m.y) - m.v * 170, 0, H), names = ['peek', 'half', 'full']; if (h < sheet.size('peek') * .55) return close(); sheet.set(names.reduce((a, b) => (Math.abs(sheet.size(b) - h) < Math.abs(sheet.size(a) - h) ? b : a))); if (sel && !full()) reveal(sel); };
  panel.addEventListener('touchstart', e => { if (!phone() || e.touches.length > 1) return; const top = grab.contains(e.target); if (top || !full() || scroller.scrollTop <= 0) { start(e.touches[0].clientY); d.top = top; } }, { passive: true });
  panel.addEventListener('touchmove', e => { if (!d) return; const y = e.touches[0].clientY; if (full() && !d.top && !d.moved && y <= d.y) { d = null; return; } if (e.cancelable) e.preventDefault(); move(y); }, { passive: false });
  panel.addEventListener('touchend', end); panel.addEventListener('touchcancel', end);
  $('#grab-btn').onclick = () => sheet.set(full() ? 'half' : 'full'); phoneQ.addEventListener('change', () => { if (sel) phone() ? sheet.set('half') : panel.style.removeProperty('--sheet'); }); }

// ── compare ──────────────────────────────────────────────────────────────────
const MAX = 3, cmp = $('#compare');
function addBtn() { const b = $('#add-compare-btn'), on = tray.includes(sel); b.setAttribute('aria-pressed', on); $('span', b).textContent = on ? 'In comparison' : 'Compare'; }
function add(s) { if (!s) return false; if (tray.includes(s)) return true; if (tray.length >= MAX) { $('#tray-msg').textContent = 'Maximum of 3 schools. Remove one to add another.'; $('#tray').classList.add('full'); setTimeout(() => { $('#tray').classList.remove('full'); $('#tray-msg').textContent = ''; }, 3200); return false; } tray.push(s); fetchPanel(s.slug); track('compare_add', { school: s.slug, count: tray.length }); trayDraw(); say(`${s.name} added to the comparison. ${tray.length} of 3.`); return true; }
function drop(s) { tray = tray.filter(x => x !== s); trayDraw(); say(`${s.name} removed from the comparison.`); if (cmp.open) drawCompare(); }
function trayDraw() {
  const t = $('#tray'), ul = $('#tray-list'); t.hidden = !tray.length; stage.classList.toggle('has-tray', !!tray.length); ul.textContent = ''; $('#tray-msg').textContent = '';
  tray.forEach((s, i) => { const li = document.createElement('li'); li.innerHTML = `<i>${'ABC'[i]}</i><span>${esc(s.short)}</span><button class="m-x" type="button" aria-label="Remove ${esc(s.name)}"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`; $('button', li).onclick = () => drop(s); ul.append(li); }); $('#tray-open-btn').textContent = tray.length > 1 ? `Compare ${tray.length}` : 'Compare'; if (sel) addBtn(); wake();
}
$('#add-compare-btn').onclick = () => { if (tray.includes(sel)) drop(sel); else add(sel); }; $('#tray-clear').onclick = () => { tray = []; trayDraw(); say('Comparison cleared.'); (sel ? $('#add-compare-btn') : cv).focus({ preventScroll: true }); };
$('#tray-open-btn').onclick = () => { track('compare_open', { count: tray.length }); shutPops(); shutPick(); history.pushState({ ...(history.state || {}), cmp: 1 }, ''); show(cmp); drawCompare(); };

const usd = v => '$' + Math.round(v).toLocaleString('en-US');
const ROWS = [
  ['Admissions', [['lsat', 'LSAT', 'range', v => String(v), ' points'], ['gpa', 'Undergraduate GPA', 'range', v => v.toFixed(2), ''], ['accept', 'Acceptance rate', 'pct'], ['size', '1L class size', 'num', ' students'], ['rank', 'U.S. News rank', 'text']]],
  ['Scholarships and cost', [['tuition', 'Full-time tuition', 'usd'], ['tuitionOut', 'Non-resident tuition', 'usd', '', 'No separate rate'], ['grant', 'Annual grant, 25th to 75th percentile', 'range', usd, ''], ['awarded', 'Students with a scholarship', 'pct'], ['full', 'Full tuition or more', 'pct'], ['cond', 'Conditional scholarships reduced', 'pct']]],
  ['Employment', [['barReq', 'Bar-required jobs (FTLT)', 'pct'], ['ftlt', 'Employed full-time, long-term', 'pct'], ['big', 'BigLaw, 251+ attorneys', 'pct'], ['fed', 'Federal clerkships', 'pct'], ['bigFed', 'BigLaw and federal clerkships together', 'pct'], ['firms', 'Any law firm', 'pct'], ['clerk', 'All clerkships', 'pct'], ['gov', 'Government', 'pct'], ['pi', 'Public interest', 'pct'], ['biz', 'Business and industry', 'pct'], ['jda', 'JD advantage', 'pct'], ['edu', 'Education', 'pct'], ['seek', 'Unemployed, seeking', 'pct'], ['grads', 'Graduates in the class', 'num', ' graduates']]],
  ['Bar passage', [['barRate', 'First-time bar passage', 'pct'], ['barAvg', 'ABA average, same jurisdictions', 'pct'], ['barDiff', 'Difference from that average', 'text'], ['takers', 'First-time takers', 'num', ' takers']]],
];
function drawCompare() {
  const el = $('#compare-in'), list = tray.slice(), keepTop = el.scrollTop; if (!list.length) { el.innerHTML = '<div class="wrap c-empty"><h3>Nothing to compare yet</h3><p>Add up to three schools.</p><div class="c-add"></div></div>'; return adder($('.c-add', el)); }
  Promise.all(list.map(s => fetchPanel(s.slug))).then(D => {
    if (list.join() !== tray.join() && list.some((s, i) => s !== tray[i])) return; const V = D.map(d => d.cmp), cols = list.length, NR = '<span class="nr">Not reported</span>';
    const gap = (nums, unit, f) => { const n = nums.filter(v => v != null); if (n.length < 2) return ''; const d = Math.max(...n) - Math.min(...n); return d === 0 ? 'No difference' : `${f(d)}${unit} apart`; };
    const row = ([key_, label, type, x, y]) => {
      const vals = V.map(v => v[key_]); let cells, diff = '';
      if (type === 'range') {
        const all = vals.filter(Boolean).flat(), lo0 = Math.min(...all), hi0 = Math.max(...all), pad = (hi0 - lo0) * .08 || 1, lo = key_ === 'grant' ? 0 : lo0 - pad, hi = hi0 + (key_ === 'grant' ? pad * .5 : pad), at = v => (100 * (v - lo) / (hi - lo)).toFixed(2); diff = gap(vals.map(v => v && v[1]), y, key_ === 'gpa' ? v => v.toFixed(2) : x); if (diff && diff !== 'No difference') diff = 'Medians ' + diff;
        cells = vals.map(v => (v ? `<b class="figure">${x(v[1])}</b><span class="c-rng" role="img" aria-label="25th percentile ${x(v[0])}, 75th percentile ${x(v[2])}"><i style="left:${at(v[0])}%;width:${(at(v[2]) - at(v[0])).toFixed(2)}%"></i><u style="left:${at(v[1])}%"></u></span><small>${x(v[0])} to ${x(v[2])}</small>` : NR));
      } else {
        const nums = vals.map(v => (v ? v[0] : null)), top = Math.max(1e-9, ...nums.filter(v => v != null)), bars = type !== 'text'; if (bars) diff = type === 'usd' ? gap(nums, '', usd) : gap(nums, type === 'pct' ? ' points' : x || '', v => String(+v.toFixed(2)));
        cells = vals.map(v => (v ? `<b class="figure">${esc(v[1])}</b>${bars && v[0] != null ? `<span class="track"><i style="--v:${(v[0] / top).toFixed(4)}"></i></span>` : ''}` : type === 'usd' && y ? `<span class="nr">${y}</span>` : NR));
      }
      return `<tr class="t-${type}"><th scope="row">${label}${diff ? `<small>${diff}</small>` : ''}</th>${cells.map((c, i) => `<td data-k="${'ABC'[i]}" data-n="${esc(list[i].short)}">${c}</td>`).join('')}</tr>`;
    };
    el.innerHTML = `<div class="wrap c-wrap" style="--cols:${cols}"><table class="c-table"><caption class="vh">Comparison of ${cols} schools</caption><thead><tr><td class="c-corner"></td>${list.map((s, i) => `<th scope="col"><i>${'ABC'[i]}</i><a href="/schools/${s.slug}/">${esc(s.name)}</a><small>${esc(s.city)}, ${s.st}</small><button class="link" type="button" data-drop="${s.slug}">Remove<span class="vh"> ${esc(s.name)}</span></button></th>`).join('')}</tr></thead>${ROWS.map(([h, r]) => `<tbody><tr class="c-h"><th colspan="${cols + 1}" scope="colgroup"><h3>${h}</h3></th></tr>${r.map(row).join('')}</tbody>`).join('')}</table>${cols < MAX ? '<div class="c-add"></div>' : '<p class="fine c-max">Three schools is the most that can be read side by side. Remove one to add another.</p>'}<p class="fine">${V.some(v => v.tuition && /\*$/.test(v.tuition[1])) ? '* Calculated from a price per credit, times the credits the degree requires, over three years. ' : ''}Bars in a row share one scale, set by the largest figure in it. Nothing here is combined into a score. Missing figures are ones the school or the ABA has not published.</p></div>`;
    $$('[data-drop]', el).forEach(b => { b.onclick = () => { drop(BY[b.dataset.drop]); $('#compare [data-close]').focus(); }; }); const a = $('.c-add', el); if (a) adder(a); el.scrollTop = keepTop;
  }).catch(() => { el.innerHTML = '<div class="wrap c-empty"><h3>The figures could not be loaded</h3><p>Check your connection, then close this view and open it again.</p></div>'; });
}
function adder(el) { el.innerHTML = `<label for="c-sel">Add a school</label><select class="sel" id="c-sel"><option value="">Choose a school</option>${AZ.filter(s => !tray.includes(s)).map(s => `<option value="${s.slug}">${esc(s.name)}</option>`).join('')}</select>`; $('select', el).onchange = e => { if (e.target.value && add(BY[e.target.value])) { drawCompare(); $('#compare [data-close]').focus(); } }; }

// ── full-window dialogs: native, so focus and Escape are handled ──────────────
function show(d) { d.showModal(); const c = $('[data-close]', d); c.focus({ preventScroll: true }); }
function hide(d) { if (!d.open || d.classList.contains('closing')) return; if (calm()) return d.close(); d.classList.add('closing'); setTimeout(() => { d.classList.remove('closing'); d.close(); }, 370); }
const askShut = d => { if (d === cmp && history.state && history.state.cmp) history.back(); else hide(d); };
$$('.m-dialog').forEach(d => { $('[data-close]', d).onclick = () => askShut(d); d.addEventListener('cancel', e => { e.preventDefault(); askShut(d); }); });
$('#help-btn').onclick = () => { promos(false); show($('#help')); };

// ── welcome, then Docket: one card at a time, never over an open school ────────
const welcome = $('#welcome'), docket = $('#docket-promo'), SEEN = 'atlas-onboarding-seen', SHOWN = 'atlas-docket-promo-shown'; let docketT = 0, gone = 0;
function promos(on) { if (on) return; if (!welcome.hidden) greet(false); clearTimeout(docketT); clearTimeout(gone); docket.hidden = true; }
function greet(on) { if (!on) store(localStorage, SEEN, '1'); welcome.hidden = !on; if (!on) later(); }
function later() { if (store(sessionStorage, SHOWN)) return; clearTimeout(docketT); docketT = setTimeout(() => { if (sel || !welcome.hidden || document.querySelector('dialog[open]') || POPS.some(([, p]) => !$('#' + p).hidden) || !ql.hidden) return; docket.hidden = false; store(sessionStorage, SHOWN, '1'); gone = setTimeout(() => { docket.hidden = true; }, 20000); }, 1500); }
$('#onb-close').onclick = $('#onb-go').onclick = () => { greet(false); cv.focus({ preventScroll: true }); }; $('#onb-more').onclick = () => { greet(false); clearTimeout(docketT); show($('#help')); };
$('#docket-x').onclick = () => { docket.hidden = true; clearTimeout(gone); track('docket_promo_dismiss', {}); };

let noteT = 0; function note(t) { const n = $('#note'); n.textContent = t; n.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { n.hidden = true; }, 6000); }

document.addEventListener('keydown', e => { if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return; if (!pick.hidden) { shutPick(); cv.focus({ preventScroll: true }); } else if (POPS.some(([, p]) => !$('#' + p).hidden)) shutPops(true); else if (!docket.hidden) $('#docket-x').click(); else if (!welcome.hidden) $('#onb-close').click(); else if (sel) close(); });

// ── address bar: /school/<slug>, back and forward ─────────────────────────────
const slugIn = p => { const m = p.match(/^\/school\/([^/]+)/); return m && BY[decodeURIComponent(m[1])] ? decodeURIComponent(m[1]) : null; };
addEventListener('popstate', e => { const st = e.state || {}; if (cmp.open && !st.cmp) hide(cmp); else if (st.cmp && !cmp.open && tray.length) { show(cmp); drawCompare(); } const s = BY[st.school || slugIn(location.pathname)]; if (s) { if (s !== sel) open(s, { push: false }); } else close({ push: false }); });

addEventListener('al:theme', () => { paint(); restyle(true); key(); if (ml && mlOk) ml.setStyle(streetStyle()); else if (ml) ml.setStyle(streetStyle()); if (sel) standBlock(); wake(); });
addEventListener('pageshow', e => { if (e.persisted) { last = performance.now(); raf = 0; intro = null; wake(); } });

// ── start ────────────────────────────────────────────────────────────────────
restyle(true); size(); apply();
let fromLanding = null; try { const f = JSON.parse(sessionStorage.getItem('al-fly')); setTimeout(() => sessionStorage.removeItem('al-fly'), 900); if (f && Date.now() - f.at < 9000 && f.w === innerWidth) fromLanding = f.pts; } catch (e) {}
let first = slugIn(location.pathname); const pending = store(sessionStorage, 'pendingSchool');
if (pending) { try { sessionStorage.removeItem('pendingSchool'); } catch (e) {} const s = slugIn(pending); if (s && !first) { first = s; history.replaceState({ school: s }, '', pending); } }
const query = new URLSearchParams(location.search); if (!first && BY[query.get('school')]) { first = query.get('school'); history.replaceState({ school: first }, '', '/school/' + first); }
if (history.state && history.state.cmp) history.replaceState({ ...history.state, cmp: undefined }, '');
if (!calm() && !first) { const r = stage.getBoundingClientRect(); intro = fromLanding ? { from: Object.fromEntries(Object.entries(fromLanding).map(([s, p]) => [s, [p[0] - r.left, p[1] - r.top]])), ms: 1000 } : { ms: 650 }; intro.t0 = performance.now(); }
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { labels = []; wake(); });
if (first) open(BY[first], { push: false, z: 9.6 });
if (!store(localStorage, SEEN)) { if (!first) setTimeout(() => { if (!sel) greet(true); }, intro && intro.from ? 1300 : 800); } else later();
document.fonts && document.fonts.load && Promise.all([document.fonts.load('600 12px "DM Sans"')]).then(wake, () => {});

// For automated checks. Reads state, changes nothing.
window.AtlasMap = { state: () => ({ cam: { ...cam }, mode, user, sel: sel && sel.slug, tray: tray.map(s => s.slug), moving: !!(anim || glide || wheel || intro), streets: mlState, on: S.filter(s => s.on).length, W, H }), at: slug => { const s = BY[slug]; return s && [s.X, s.Y]; }, shown: () => S.filter(s => s.on).map(s => s.slug), bands: () => Object.fromEntries(S.map(s => [s.slug, s.you && s.you.band])) };
})();
