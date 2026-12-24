#!/usr/bin/env node
/**
 * build-site.js: writes every page except Docket. No dependencies.
 *
 *   node scripts/build-site.js                everything
 *   node scripts/build-site.js --only=schools one group: schools, directory, rankings,
 *                                             medians, home, pages, map
 *   node scripts/build-site.js --dry-run      report what would change, write nothing
 *
 * Content lives in _src/pages (text) and data/ (figures); templates live in
 * scripts/lib/render. Docket is the one page not built here.
 */
const fs = require('fs');
const path = require('path');
const { buildModel, data, ROOT, json } = require('./lib/profile-model.js');
const { US } = require('./lib/render/terrain.js');

const DRY = process.argv.includes('--dry-run');
const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const want = g => !only.length || only.includes(g);
const stats = {};

function write(rel, html, group) {
  const file = path.join(ROOT, rel), s = (stats[group] = stats[group] || { same: 0, changed: 0, list: [] });
  html = html.replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n');
  if (rel.endsWith('.html') && /\bundefined\b|\bNaN\b|\[object Object\]/.test(html.replace(/<script[\s\S]*?<\/script>/g, ''))) throw new Error(`${rel}: output contains undefined, NaN or [object Object]`);
  const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (old !== null && old.replace(/\r\n/g, '\n') === html) { s.same++; return; }
  s.changed++; s.list.push(rel);
  if (DRY) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Keep the line endings the file already has (git may check out CRLF on Windows).
  fs.writeFileSync(file, old && old.includes('\r\n') ? html.replace(/\n/g, '\r\n') : html, 'utf8');
}

// Where each school sits in the 1000x620 map plane.
const points = json('_src/geo/points.json');
const all = Object.entries(points).map(([slug, p]) => ({ slug, ...p }));
const slugs = Object.keys(data().master);
const missing = slugs.filter(s => !points[s]);
if (missing.length) { console.error('No map position for: ' + missing.join(', ') + '\nRe-run scripts/geography/build-geography.mjs.'); process.exit(1); }
const models = Object.fromEntries(slugs.map(s => [s, buildModel(s)]));
const ctx = { points, all, models, US, json, ROOT };

const groups = {
  schools: () => { const { profile, minimal } = require('./lib/render/profile.js'); slugs.forEach(s => write(`schools/${s}/index.html`, profile(models[s], ctx), 'schools')); require('./lib/render/minimal-schools.js')(ctx).forEach(p => write(`schools/${p.slug}/index.html`, minimal(p), 'schools')); },
  directory: () => write('schools/index.html', require('./lib/render/directory.js')(ctx), 'directory'),
  rankings: () => Object.entries(require('./lib/render/rankings.js')(ctx)).forEach(([f, h]) => write(f, h, 'rankings')),
  medians: () => write('medians/index.html', require('./lib/render/medians.js')(ctx), 'medians'),
  home: () => Object.entries(require('./lib/render/home.js')(ctx)).forEach(([f, h]) => write(f, h, 'home')),
  map: () => Object.entries(require('./lib/render/map.js')(ctx)).forEach(([f, h]) => write(f, h, 'map')),
  pages: () => Object.entries(require('./lib/render/pages.js')(ctx)).forEach(([f, h]) => write(f, h, 'pages')),
};
for (const [g, run] of Object.entries(groups)) if (want(g)) run();
for (const [g, s] of Object.entries(stats)) console.log(`${DRY ? '[DRY RUN] ' : ''}${g}: ${s.changed} ${DRY ? 'would change' : 'written'}, ${s.same} unchanged${s.changed && s.changed < 6 ? ' (' + s.list.join(', ') + ')' : ''}`);
