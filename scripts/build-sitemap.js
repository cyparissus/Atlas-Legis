#!/usr/bin/env node
/**
 * build-sitemap.js — regenerates sitemap.xml from the HTML pages in the repo.
 *
 * - Includes every indexable page: skips 404.html, pages with a robots noindex
 *   meta tag, and meta-refresh redirect stubs (modeler.html, scholarship-estimator.html).
 * - <loc> is the page's canonical URL when it declares one, else its served path.
 * - <lastmod> is the date of the file's last git commit; files with uncommitted
 *   changes get today's date, since they go live with the next deploy.
 *
 * Run before deploying: node scripts/build-sitemap.js [--dry-run]
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://atlaslegis.com';
const DRY_RUN = process.argv.includes('--dry-run');
const SKIP_DIRS = new Set(['.git', '.claude', 'node_modules', 'reports', 'data', 'scripts', 'workers', 'tmp', '_src', '_docs', 'assets']);

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir)) {
    if (SKIP_DIRS.has(f)) continue;
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (f.endsWith('.html')) out.push(p);
  }
  return out;
}

const git = args => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
const dirty = new Set(git(['status', '--porcelain', '--untracked-files=all']).split('\n')
  .filter(Boolean).map(l => l.slice(3).trim().replace(/^"|"$/g, '').split(' -> ').pop()));
const d = new Date();
const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const entries = [];
for (const file of walk(ROOT)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  if (rel === '404.html') continue;
  const html = fs.readFileSync(file, 'utf8');
  if (/<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html)) continue;
  if (/<meta\s+http-equiv="refresh"/i.test(html)) continue;
  const served = '/' + rel.replace(/(^|\/)index\.html$/, '$1');
  const canonical = (html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i) || [])[1];
  const loc = canonical && canonical.startsWith(SITE) ? canonical : SITE + served;
  let lastmod = today;
  if (!dirty.has(rel)) lastmod = git(['log', '-1', '--format=%cs', '--', rel]).trim() || today;
  entries.push({ loc, lastmod });
}

// Stable order: home, top-level sections, then school profiles alphabetically.
const rank = u => (u === SITE + '/' ? 0 : u.includes('/schools/') && u !== SITE + '/schools/' ? 2 : 1);
entries.sort((a, b) => rank(a.loc) - rank(b.loc) || a.loc.localeCompare(b.loc));
const seen = new Set();
const unique = entries.filter(e => !seen.has(e.loc) && seen.add(e.loc));

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${unique.map(e => `  <url>\n    <loc>${e.loc}</loc>\n    <lastmod>${e.lastmod}</lastmod>\n  </url>`).join('\n')}
</urlset>
`;
if (DRY_RUN) console.log(`[DRY RUN] ${unique.length} URLs`);
else { fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml, 'utf8'); console.log(`Wrote sitemap.xml — ${unique.length} URLs`); }
