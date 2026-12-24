/**
 * terrain.js: contour artwork, drawn from the density of the schools themselves.
 * _src/geo/us.json holds the national terrain and state outlines in one 1000x620 plane.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, '_src', 'geo', f), 'utf8'));
const US = read('us.json');
let fine = null;
const fineStates = () => (fine = fine || read('states-fine.json'));

const bbox = r => r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]);
const hits = (r, [x, y, w, h]) => { const b = bbox(r); return b[2] > x && b[0] < x + w && b[3] > y && b[1] < y + h; };
const f = (v, k) => String(+v.toFixed(k));
const d = (rings, k = 1, close = true) => rings.map(r => 'M' + r.map(([x, y]) => `${f(x, k)} ${f(y, k)}`).join('L') + (close ? 'Z' : '')).join('');

// Contours of the national terrain inside a crop [x, y, w, h].
function terrain(crop, { align = 'xMaxYMid', from = .1, to = .42, k = 0 } = {}) {
  const n = US.terrain.length;
  const paths = US.terrain.map((c, i) => { const rs = c.rings.filter(r => hits(r, crop)); return rs.length ? `<path d="${d(rs, k)}" stroke-opacity="${f(from + ((to - from) * i) / (n - 1), 2)}"/>` : ''; }).join('');
  return `<svg class="terrain" viewBox="${crop.join(' ')}" preserveAspectRatio="${align} slice" aria-hidden="true">${paths}</svg>`;
}

// ── contours of an arbitrary field (marching squares, joined into polylines) ─
function isolines(F, nx, ny, level) {
  const segs = new Map(); const at = (i, j) => F[j * nx + i];
  const lerp = (a, b) => (level - a) / (b - a);
  const add = (p, q) => { const a = p.join(), b = q.join(); if (a === b) return; (segs.get(a) || segs.set(a, []).get(a)).push(q); (segs.get(b) || segs.set(b, []).get(b)).push(p); };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), e = at(i, j + 1);
    const code = (a > level) | ((b > level) << 1) | ((c > level) << 2) | ((e > level) << 3);
    if (code === 0 || code === 15) continue;
    const r = v => Math.round(v * 1000) / 1000;
    const T = () => [r(i + lerp(a, b)), j], R = () => [i + 1, r(j + lerp(b, c))], B = () => [r(i + lerp(e, c)), j + 1], L = () => [i, r(j + lerp(a, e))];
    ({ 1: [[L, T]], 2: [[T, R]], 3: [[L, R]], 4: [[R, B]], 5: [[L, T], [R, B]], 6: [[T, B]], 7: [[L, B]], 8: [[B, L]], 9: [[B, T]], 10: [[T, R], [B, L]], 11: [[B, R]], 12: [[R, L]], 13: [[R, T]], 14: [[T, L]] })[code].forEach(([p, q]) => add(p(), q()));
  }
  const lines = [], K = s => s.split(',').map(Number);
  const take = (a, q) => { const l = segs.get(a); const i = l.findIndex(p => p.join() === q); l.splice(i, 1); if (!l.length) segs.delete(a); };
  const walk = start => { const line = [K(start)]; let cur = start; while (segs.has(cur)) { const q = segs.get(cur)[0].join(); take(cur, q); take(q, cur); line.push(K(q)); cur = q; } return line; };
  for (const k of [...segs.keys()]) if (segs.has(k) && segs.get(k).length === 1) lines.push(walk(k));
  while (segs.size) lines.push(walk(segs.keys().next().value));
  return lines.filter(l => l.length > 5);
}
function thin(line, e) {
  if (line.length < 4) return line;
  const s = (a, b) => { let m = 0, k = 0; const [x1, y1] = line[a], [x2, y2] = line[b], L = Math.hypot(x2 - x1, y2 - y1); for (let i = a + 1; i < b; i++) { const v = L < 1e-6 ? Math.hypot(line[i][0] - x1, line[i][1] - y1) : Math.abs((x2 - x1) * (y1 - line[i][1]) - (x1 - line[i][0]) * (y2 - y1)) / L; if (v > m) { m = v; k = i; } } return m > e ? [...s(a, k).slice(0, -1), ...s(k, b)] : [line[a], line[b]]; };
  const h = line.length >> 1; return [...s(0, h).slice(0, -1), ...s(h, line.length - 1)];
}

function rng(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/**
 * A school's own plate: real terrain and state outline centered on the school,
 * over faint relief seeded by its slug. The same school always gives the same plate.
 */
function plate(slug, pt, points) {
  // Zoom to the neighborhood: tight in the Northeast, wide on the plains.
  const near = points.filter(p => p.slug !== slug).map(p => Math.hypot(p.x - pt.x, p.y - pt.y)).sort((a, b) => a - b);
  const w = Math.max(96, Math.min(230, near[5] * 6)), h = w * 0.5, R = rng(slug);
  // Sit the school right of center so the name has the left side.
  const crop = [pt.x - w * .72, pt.y - h * .5, w, h].map(v => +v.toFixed(1));
  const nx = 73, ny = 37, F = new Float64Array(nx * ny), waves = [];
  for (let i = 0; i < 9; i++) { const a = R() * Math.PI * 2, q = 1.4 + R() * 4.2; waves.push([Math.cos(a) * q, Math.sin(a) * q * .5, R() * 6.283, 1 / (1 + q * .55)]); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let v = 0; const u = i / (nx - 1) * 6.283, t = j / (ny - 1) * 6.283; for (const [a, b, ph, m] of waves) v += Math.sin(a * u + b * t + ph) * m; F[j * nx + i] = v; }
  const sx = w / (nx - 1), sy = h / (ny - 1);
  const relief = [-1.6, -1.05, -.5, .05, .6, 1.15, 1.7].map(l => isolines(F, nx, ny, l).map(q => thin(q, .16).map(([x, y]) => [crop[0] + x * sx, crop[1] + y * sy]))).flat();
  const wide = [crop[0] - w, crop[1] - h, w * 3, h * 3];
  const st = fineStates(), own = (st[pt.st] || []).filter(r => hits(r, wide));
  const others = Object.entries(st).filter(([k]) => k !== pt.st).flatMap(([, rs]) => rs.filter(r => hits(r, crop)));
  const n = US.terrain.length;
  const real = US.terrain.map((c, i) => { const rs = c.rings.filter(r => hits(r, crop)); return rs.length ? `<path d="${d(rs, 1)}" stroke-opacity="${f(.3 + .4 * i / (n - 1), 2)}"/>` : ''; }).join('');
  const dots = points.filter(p => p.slug !== slug && p.x > crop[0] && p.x < crop[0] + w && p.y > crop[1] - h && p.y < crop[1] + h * 2);
  const u = w / 1000;
  return `<svg class="terrain plate" viewBox="${crop.join(' ')}" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
<path d="${d(relief, 1, false)}" stroke-opacity=".2"/>
<path d="${d(others, 1)}" stroke-opacity=".2" stroke-dasharray="2 4"/>
<path d="${d(own, 1)}" fill="#8ee2b7" fill-opacity=".07" stroke="#d1ece0" stroke-opacity=".62" stroke-width="1.2"/>
${real}
<g stroke="none" fill="#d1ece0" fill-opacity=".5">${dots.map(p => `<circle cx="${p.x}" cy="${p.y}" r="${f(3.4 * u, 2)}"/>`).join('')}</g>
<g class="here" transform="translate(${pt.x} ${pt.y})"><circle r="${f(26 * u, 2)}" stroke="#eef7f1" stroke-opacity=".5"/><circle r="${f(13 * u, 2)}" stroke="#eef7f1" stroke-opacity=".9"/><circle r="${f(6 * u, 2)}" fill="#eef7f1" stroke="none"/></g>
</svg>`;
}

module.exports = { terrain, plate, US, d, isolines, thin };
