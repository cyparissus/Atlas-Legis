/**
 * build-map-geography.mjs: writes data/map-geo.json, the ground the interactive map draws
 * when it is zoomed out: the coast, state borders, state names, and the same terrain idea
 * as _src/geo/us.json (how close the schools are to each other) worked out again for the
 * Web Mercator projection the map uses.
 *
 * Only needed when a school is added or moves. Install its packages outside this folder:
 *   mkdir %TEMP%\atlas-geo && cd %TEMP%\atlas-geo
 *   npm install us-atlas topojson-client topojson-simplify
 *   copy this file there, then:  node build-map-geography.mjs "<path to the Atlas-Legis folder>"
 *
 * Every line is stored as whole numbers: first point, then the step to each next point,
 * in units of 1/2^20 of the world's width.
 */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
import * as topo from 'topojson-client'; import * as simp from 'topojson-simplify';
const R = process.argv[2], require = createRequire(import.meta.url), { isolines, thin } = require(path.join(R, 'scripts/lib/render/terrain.js'));
const us = JSON.parse(fs.readFileSync('node_modules/us-atlas/states-10m.json')), schools = Object.values(JSON.parse(fs.readFileSync(path.join(R, 'data/master.json'))).schools);
const U = 1 << 20, KEEP = .52, mx = l => (l + 180) / 360, my = l => .5 - Math.log(Math.tan(Math.PI / 4 + l * Math.PI / 360)) / (2 * Math.PI);
const T = Object.fromEntries('01AL Alabama,02AK Alaska,04AZ Arizona,05AR Arkansas,06CA California,08CO Colorado,09CT Connecticut,10DE Delaware,11DC D.C.,12FL Florida,13GA Georgia,15HI Hawaii,16ID Idaho,17IL Illinois,18IN Indiana,19IA Iowa,20KS Kansas,21KY Kentucky,22LA Louisiana,23ME Maine,24MD Maryland,25MA Massachusetts,26MI Michigan,27MN Minnesota,28MS Mississippi,29MO Missouri,30MT Montana,31NE Nebraska,32NV Nevada,33NH New Hampshire,34NJ New Jersey,35NM New Mexico,36NY New York,37NC North Carolina,38ND North Dakota,39OH Ohio,40OK Oklahoma,41OR Oregon,42PA Pennsylvania,44RI Rhode Island,45SC South Carolina,46SD South Dakota,47TN Tennessee,48TX Texas,49UT Utah,50VT Vermont,51VA Virginia,53WA Washington,54WV West Virginia,55WI Wisconsin,56WY Wyoming,72PR Puerto Rico'.split(',').map(s => [s.slice(0, 2), [s.slice(2, 4), s.slice(5)]]));

const pre = simp.presimplify(us), t = simp.simplify(pre, simp.quantile(pre, KEEP)), states = t.objects.states;
states.geometries = states.geometries.filter(g => T[g.id]);
const enc = line => { let px = 0, py = 0; const out = []; for (const [x, y] of line) { const a = Math.round(x * U), b = Math.round(y * U); if (out.length && a === px && b === py) continue; out.push(out.length ? a - px : a, out.length ? b - py : b); px = a; py = b; } return out; };
// Alaska's far islands cross the date line; keep them on the same side as the rest of the state.
const P = ([lng, lat]) => [mx(lng > 100 ? lng - 360 : lng), my(lat)];
const area = r => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
const small = 2.2e-9;
const land = topo.merge(t, states.geometries).coordinates.flat().map(r => r.map(P)).filter(r => area(r) > small);
const borders = topo.mesh(t, states, (a, b) => a !== b).coordinates.map(l => l.map(P));

const names = states.geometries.map(g => {
  const f = topo.feature(t, g), rings = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(p => p[0].map(P)), big = rings.reduce((a, b) => (area(b) > area(a) ? b : a));
  let A = 0, x = 0, y = 0; big.forEach((p, i) => { const q = big[(i + 1) % big.length], k = p[0] * q[1] - q[0] * p[1]; A += k; x += (p[0] + q[0]) * k; y += (p[1] + q[1]) * k; });
  const w = Math.max(...big.map(p => p[0])) - Math.min(...big.map(p => p[0])), [st, name] = T[g.id];
  return [st, name, Math.round(x / (3 * A) * U), Math.round(y / (3 * A) * U), Math.round(w * U)];
});

const pts = schools.map(s => [mx(s.lng), my(s.lat), 1 / (40075 * Math.cos(s.lat * Math.PI / 180))]);
const LV = [.18, .35, .6, 1, 1.5, 2.2, 3, 4, 5.3, 6.8, 8.5, 10.5, 13, 16], terrain = LV.map(v => ({ v, l: [] })); let top = 0;
for (const [w, s, e, n, cell] of [[-131, 20, -60, 53, .0004], [-164, 14, -151, 28, .0004], [-73.5, 12, -59.5, 24, .0004]]) {
  const x0 = mx(w), y0 = my(n), nx = Math.ceil((mx(e) - x0) / cell), ny = Math.ceil((my(s) - y0) / cell), F = new Float64Array(nx * ny);
  for (const [x, y, km] of pts) if (x > x0 && x < mx(e) && y > y0 && y < my(s) && !(s === 12 && x < mx(-68)) && !(s === 20 && y > my(23))) for (const [kms, wt] of [[128, 1], [54, .55]]) {
    const sg = kms * km / cell, cx = (x - x0) / cell, cy = (y - y0) / cell, r = Math.ceil(sg * 3.6);
    for (let j = Math.max(0, Math.floor(cy - r)); j < Math.min(ny, cy + r); j++) for (let i = Math.max(0, Math.floor(cx - r)); i < Math.min(nx, cx + r); i++) F[j * nx + i] += wt * Math.exp(-((i + .5 - cx) ** 2 + (j + .5 - cy) ** 2) / (2 * sg * sg));
  }
  top = Math.max(top, F.reduce((a, b) => Math.max(a, b), 0));
  terrain.forEach(c => isolines(F, nx, ny, c.v).forEach(l => { const q = thin(l, .07); if (q.length > 7) c.l.push(q.map(([x, y]) => [x0 + (x + .5) * cell, y0 + (y + .5) * cell])); }));
}
const out = { note: 'Coast and state borders: us-atlas (U.S. Census Bureau, public domain; packaged under ISC). Terrain: density of the schools in data/master.json. Web Mercator, steps in 1/2^20 of the world width.', unit: U, land: land.map(enc), borders: borders.map(enc), names, terrain: terrain.filter(c => c.l.length).map(c => ({ v: c.v, l: c.l.map(enc) })) };
fs.writeFileSync(path.join(R, 'data/map-geo.json'), JSON.stringify(out));
const n = a => a.reduce((s, l) => s + l.length / 2, 0);
console.log('land', land.length, n(out.land), 'borders', n(out.borders), 'terrain', out.terrain.map(c => c.v + ':' + n(c.l)).join(' '), 'peak', top.toFixed(1), 'bytes', fs.statSync(path.join(R, 'data/map-geo.json')).size);
