#!/usr/bin/env node
/**
 * build-medians-page.js: writes medians/index.html, every school's official
 * 2026 ABA 509 LSAT/GPA percentiles beside its 2025 figures.
 *
 * Sources:
 *   - data/master.json                     2026 ABA 509 percentiles and class size
 *   - data/raw/aba509-2025-admissions.json 2025 ABA 509 percentiles (saved by
 *                                          update-aba-2026-data.js before it overwrote them)
 *
 * Usage: node scripts/build-medians-page.js [--dry-run]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'medians', 'index.html');
const DRY_RUN = process.argv.includes('--dry-run');
const RELEASED = '2026-12-16'; // date the ABA published the 2026 509 data

const master = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'master.json'), 'utf8'));
const prev = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'raw', 'aba509-2025-admissions.json'), 'utf8')).schools;

// ── helpers ─────────────────────────────────────────────────────────────────
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function fmtDate(iso) { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS_LONG[m - 1]} ${d}, ${y}`; }
const fmtGpa = v => (v == null ? '—' : Number(v).toFixed(2));
const fmtLsat = v => (v == null ? '—' : String(v));

// Use the 509 PDF the school's own profile links to (a few PDFs carry a newer
// school name than the profile's folder slug); fall back to the slug.
const PDF_ALIASES = {
  'university-of-kentucky-college-of-law': 'university-of-kentucky-j-david-rosenberg-college-of-law',
};
function reportPdf(slug) {
  if (PDF_ALIASES[slug] && fs.existsSync(path.join(ROOT, 'reports', `${PDF_ALIASES[slug]}.pdf`))) return `/reports/${PDF_ALIASES[slug]}.pdf`;
  const page = path.join(ROOT, 'schools', slug, 'index.html');
  if (fs.existsSync(page)) {
    const m = fs.readFileSync(page, 'utf8').match(/\/reports\/([a-z0-9-]+\.pdf)/);
    if (m && fs.existsSync(path.join(ROOT, 'reports', m[1]))) return `/reports/${m[1]}`;
  }
  return fs.existsSync(path.join(ROOT, 'reports', `${slug}.pdf`)) ? `/reports/${slug}.pdf` : null;
}

// ── rows ───────────────────────────────────────────────────────────────────
const rows = Object.values(master.schools)
  .filter(s => s.admissions.lsat.p50 != null && s.admissions.gpa.p50 != null)
  .map(s => {
    const a = s.admissions, o = prev[s.slug] || {};
    const ol = o.lsat && o.lsat.p50, og = o.gpa && o.gpa.p50;
    return {
      slug: s.slug, name: s.name, a,
      prev: { lsat50: ol, gpa50: og },
      dLsat: ol != null ? a.lsat.p50 - ol : null,
      dGpa: og != null ? Math.round((a.gpa.p50 - og) * 100) / 100 : null,
    };
  })
  .sort((x, y) => x.name.localeCompare(y.name));

const tally = key => ({
  up: rows.filter(r => r[key] > 0).length,
  down: rows.filter(r => r[key] < 0).length,
  flat: rows.filter(r => r[key] === 0).length,
});
const tL = tally('dLsat'), tG = tally('dGpa');
const total = rows.length;

function delta(d, prevV, isGpa) {
  if (d == null) return '<span class="d d-na">—</span>';
  const txt = isGpa ? (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d).toFixed(2)
                    : (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d);
  const cls = d > 0 ? 'd-up' : d < 0 ? 'd-down' : 'd-flat';
  const was = isGpa ? fmtGpa(prevV) : fmtLsat(prevV);
  return `<span class="d ${cls}" title="2025 median (ABA 509): ${was}">${txt}</span>`;
}

const tableRows = rows.map(r => {
  const a = r.a, pdf = reportPdf(r.slug);
  return `<tr data-name="${esc(r.name.toLowerCase())}" data-dl="${r.dLsat ?? ''}" data-dg="${r.dGpa ?? ''}" data-l="${a.lsat.p50}" data-g="${a.gpa.p50}">
  <td class="school"><a href="/schools/${r.slug}/">${esc(r.name)}</a></td>
  <td class="num c-lsat" data-label="LSAT 2026"><span class="pct">${fmtLsat(a.lsat.p25)}</span><strong>${fmtLsat(a.lsat.p50)}</strong><span class="pct">${fmtLsat(a.lsat.p75)}</span></td>
  <td class="num c-dl">${delta(r.dLsat, r.prev.lsat50, false)}</td>
  <td class="num c-gpa" data-label="GPA 2026"><span class="pct">${fmtGpa(a.gpa.p25)}</span><strong>${fmtGpa(a.gpa.p50)}</strong><span class="pct">${fmtGpa(a.gpa.p75)}</span></td>
  <td class="num c-dg">${delta(r.dGpa, r.prev.gpa50, true)}</td>
  <td class="date" data-label="1L class">${a.classSize ?? '—'}</td>
  <td class="src">${pdf ? `<a href="${pdf}">ABA 509 (PDF)</a>` : 'ABA 509'}</td>
</tr>`;
}).join('\n');

const description = `Official 2026 ABA 509 LSAT and GPA medians for all ${total} ABA-accredited law schools, with each school's change from 2025.`;

const jsonLd = [{
  '@context': 'https://schema.org',
  '@type': 'Dataset',
  name: '2026 Law School LSAT & GPA Medians (ABA 509)',
  description,
  url: 'https://atlaslegis.com/medians/',
  dateModified: RELEASED,
  creator: { '@type': 'Organization', name: 'Atlas Legis', url: 'https://atlaslegis.com/' },
  isBasedOn: ['https://www.abarequireddisclosures.org'],
  variableMeasured: ['LSAT 25th percentile', 'LSAT median', 'LSAT 75th percentile', 'GPA 25th percentile', 'GPA median', 'GPA 75th percentile', 'First-year class size'],
  isAccessibleForFree: true,
}, {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://atlaslegis.com/' },
    { '@type': 'ListItem', position: 2, name: '2026 Medians', item: 'https://atlaslegis.com/medians/' },
  ],
}];

// ── page ───────────────────────────────────────────────────────────────────
const template = fs.readFileSync(path.join(__dirname, 'templates', 'medians.html'), 'utf8');
const vars = {
  ANALYTICS: require('./lib/analytics-snippet.js').SNIPPET,
  DESCRIPTION: esc(description),
  JSON_LD: JSON.stringify(jsonLd, null, 2).replace(/</g, '\\u003c'),
  RELEASED_LONG: fmtDate(RELEASED),
  TOTAL_N: String(total),
  L_UP: String(tL.up), L_DOWN: String(tL.down), L_FLAT: String(tL.flat),
  G_UP: String(tG.up), G_DOWN: String(tG.down), G_FLAT: String(tG.flat),
  ROWS: tableRows,
};
const out = template.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => {
  if (!(k in vars)) throw new Error(`template variable not set: ${k}`);
  return vars[k];
});

if (DRY_RUN) console.log(`[DRY RUN] ${total} schools; LSAT up ${tL.up} / down ${tL.down}; GPA up ${tG.up} / down ${tG.down}`);
else {
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, out, 'utf8');
  console.log(`Wrote medians/index.html: ${total} schools; LSAT up ${tL.up} / down ${tL.down}; GPA up ${tG.up} / down ${tG.down}`);
}
