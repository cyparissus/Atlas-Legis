#!/usr/bin/env node
/**
 * build-medians-page.js — writes medians/index.html: every school's self-reported
 * Fall 2026 LSAT/GPA percentiles next to its official 2025 ABA 509 figures, then
 * the schools that have not published 2026 numbers yet (2025 ABA 509 only).
 *
 * Nothing on the page is estimated. Sources:
 *   - data/preliminary_2026.json  (Spivey tracker + school websites; see build-preliminary-2026.js)
 *   - data/raw/spivey-2026-tracker.csv  (per-school "Notes/Sources" column)
 *   - data/raw/preliminary-2026-manual.json  (school-website entries, with URL)
 *   - data/master.json  (2025 ABA 509 percentiles)
 *   - git history of data/preliminary_2026.json  (the date each school's figures
 *     first appeared on Atlas Legis, or last changed)
 *
 * Re-run after every preliminary data update:
 *   node scripts/build-preliminary-2026.js && node scripts/build-medians-page.js
 *
 * Usage: node scripts/build-medians-page.js [--dry-run]
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PRELIM_REL = 'data/preliminary_2026.json';
const OUT_PATH = path.join(ROOT, 'medians', 'index.html');
const DRY_RUN = process.argv.includes('--dry-run');
const SPIVEY_URL = 'https://www.spiveyconsulting.com';

const prelim = JSON.parse(fs.readFileSync(path.join(ROOT, PRELIM_REL), 'utf8'));
const master = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'master.json'), 'utf8'));
const manual = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'raw', 'preliminary-2026-manual.json'), 'utf8'));
const csvText = fs.readFileSync(path.join(ROOT, 'data', 'raw', 'spivey-2026-tracker.csv'), 'utf8');

// ── helpers ─────────────────────────────────────────────────────────────────
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function fmtDate(iso, long) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${(long ? MONTHS_LONG : MONTHS)[m - 1]} ${d}, ${y}`;
}
const fmtGpa = v => (v == null ? '—' : Number(v).toFixed(2));
const fmtLsat = v => (v == null ? '—' : String(v));
const sig = s => ['lsat25', 'lsat50', 'lsat75', 'gpa25', 'gpa50', 'gpa75'].map(k => s[k]).join('|');

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); field = ''; rows.push(row); row = []; }
    else if (c !== '\r') field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// ── per-school "added / revised" dates from git history ────────────────────
function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}
const commits = git(['log', '--reverse', '--format=%H %ad', '--date=short', '--', PRELIM_REL])
  .trim().split('\n').filter(Boolean).map(l => { const [hash, date] = l.split(' '); return { hash, date }; });

const history = {}; // slug -> { first, changed, sig }
function record(schools, date) {
  for (const [slug, s] of Object.entries(schools)) {
    const h = history[slug];
    const now = sig(s);
    if (!h) history[slug] = { first: date, changed: date, sig: now };
    else if (h.sig !== now) { h.changed = date; h.sig = now; }
  }
}
for (const c of commits) {
  record(JSON.parse(git(['show', `${c.hash}:${PRELIM_REL}`])).schools, c.date);
}
// Uncommitted edits to the data file count from the file's own "generated" date.
record(prelim.schools, prelim.generated);
// School-website entries carry their own "added" date; prefer it when earlier.
for (const [slug, m] of Object.entries(manual.schools || {})) {
  if (m.added && history[slug] && m.added < history[slug].first) history[slug].first = m.added;
}

// ── tracker source notes ───────────────────────────────────────────────────
const csv = parseCsv(csvText);
const trackerNotes = {};
for (const r of csv.slice(2)) {
  if (!r[0]) continue;
  trackerNotes[r[0].trim()] = (r[r.length - 1] || '').trim();
}

// ── assemble rows ──────────────────────────────────────────────────────────
const masterBySlug = {};
Object.values(master.schools).forEach(s => { masterBySlug[s.slug] = s; });

const reported = [];
for (const [slug, p] of Object.entries(prelim.schools)) {
  const m = masterBySlug[slug];
  if (!m) { console.warn(`skip ${slug}: not in master.json`); continue; }
  const a = m.admissions;
  const h = history[slug];
  let source;
  if (p.source) {
    source = { kind: 'school', url: p.source };
  } else {
    const note = trackerNotes[p.trackerName] || '';
    source = /^https?:\/\//.test(note)
      ? { kind: 'spivey', url: note }
      : { kind: 'spivey', note };
  }
  reported.push({
    slug, name: m.name, p,
    prev: { lsat50: a.lsat.p50, gpa50: a.gpa.p50 },
    dLsat: p.lsat50 != null && a.lsat.p50 != null ? p.lsat50 - a.lsat.p50 : null,
    dGpa: p.gpa50 != null && a.gpa.p50 != null ? Math.round((p.gpa50 - a.gpa.p50) * 100) / 100 : null,
    date: h.changed, revised: h.changed !== h.first, source,
  });
}
reported.sort((x, y) => (y.date.localeCompare(x.date)) || x.name.localeCompare(y.name));

const pending = Object.values(master.schools)
  .filter(s => !prelim.schools[s.slug])
  .map(s => ({ slug: s.slug, name: s.name, a: s.admissions }))
  .sort((x, y) => x.name.localeCompare(y.name));

// Use the 509 PDF the school's own profile links to (a few PDFs carry a newer
// school name than the profile's folder slug); fall back to the slug.
// Renamed schools whose 509 PDF uses the new name and whose profile has no PDF link.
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

// ── summary figures (counts only, straight from the rows) ──────────────────
const tally = key => ({
  up: reported.filter(r => r[key] > 0).length,
  down: reported.filter(r => r[key] < 0).length,
  flat: reported.filter(r => r[key] === 0).length,
});
const tL = tally('dLsat'), tG = tally('dGpa');
const total = Object.keys(master.schools).length;
const latest = reported.length ? reported[0].date : prelim.generated;
const latestBatch = reported.filter(r => r.date === latest).length;

// ── HTML fragments ─────────────────────────────────────────────────────────
function delta(d, prev, isGpa) {
  if (d == null) return '<span class="d d-na">—</span>';
  const txt = isGpa ? (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d).toFixed(2)
                    : (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d);
  const cls = d > 0 ? 'd-up' : d < 0 ? 'd-down' : 'd-flat';
  const was = isGpa ? fmtGpa(prev) : fmtLsat(prev);
  return `<span class="d ${cls}" title="2025 median (ABA 509): ${was}">${txt}</span>`;
}

function sourceCell(src) {
  if (src.kind === 'school') {
    return `<a href="${esc(src.url)}" target="_blank" rel="noopener nofollow">School website</a>`;
  }
  if (src.url) {
    return `<a href="${esc(src.url)}" target="_blank" rel="noopener nofollow">school</a>`;
  }
  return 'Reported by school';
}

const reportedRows = [];
let lastDate = null;
for (const r of reported) {
  if (r.date !== lastDate) {
    const n = reported.filter(x => x.date === r.date).length;
    reportedRows.push(`<tr class="grp" data-grp><th colspan="7" scope="rowgroup"><span>Added ${fmtDate(r.date, true)}</span><span class="grp-n">${n} school${n === 1 ? '' : 's'}</span></th></tr>`);
    lastDate = r.date;
  }
  const p = r.p;
  reportedRows.push(`<tr data-name="${esc(r.name.toLowerCase())}" data-date="${r.date}" data-dl="${r.dLsat ?? ''}" data-dg="${r.dGpa ?? ''}">
  <td class="school"><a href="/schools/${r.slug}/">${esc(r.name)}</a></td>
  <td class="num c-lsat" data-label="LSAT 2026"><span class="pct">${fmtLsat(p.lsat25)}</span><strong>${fmtLsat(p.lsat50)}</strong><span class="pct">${fmtLsat(p.lsat75)}</span></td>
  <td class="num c-dl">${delta(r.dLsat, r.prev.lsat50, false)}</td>
  <td class="num c-gpa" data-label="GPA 2026"><span class="pct">${fmtGpa(p.gpa25)}</span><strong>${fmtGpa(p.gpa50)}</strong><span class="pct">${fmtGpa(p.gpa75)}</span></td>
  <td class="num c-dg">${delta(r.dGpa, r.prev.gpa50, true)}</td>
  <td class="date" data-label="Added"><time datetime="${r.date}">${fmtDate(r.date)}</time>${r.revised ? ' <span class="rev" title="Figures revised since first added">rev.</span>' : ''}</td>
  <td class="src">${sourceCell(r.source)}</td>
</tr>`);
}

const pendingRows = pending.map(s => {
  const a = s.a, pdf = reportPdf(s.slug);
  return `<tr data-name="${esc(s.name.toLowerCase())}">
  <td class="school"><a href="/schools/${s.slug}/">${esc(s.name)}</a></td>
  <td class="num c-lsat" data-label="LSAT 2025"><span class="pct">${fmtLsat(a.lsat.p25)}</span><strong>${fmtLsat(a.lsat.p50)}</strong><span class="pct">${fmtLsat(a.lsat.p75)}</span></td>
  <td class="num c-gpa" data-label="GPA 2025"><span class="pct">${fmtGpa(a.gpa.p25)}</span><strong>${fmtGpa(a.gpa.p50)}</strong><span class="pct">${fmtGpa(a.gpa.p75)}</span></td>
  <td class="src">${pdf ? `<a href="${pdf}">ABA 509 (PDF)</a>` : 'ABA 509'}</td>
</tr>`;
}).join('\n');

const description = pending.length
  ? `Fall 2026 law school LSAT and GPA medians as schools post them: ${reported.length} of ${total} so far, each compared with 2025 ABA 509 data and linked to its source.`
  : `Fall 2026 law school LSAT and GPA medians for all ${total} ABA-accredited law schools, each compared with 2025 ABA 509 data and linked to its source.`;

const jsonLd = [{
  '@context': 'https://schema.org',
  '@type': 'Dataset',
  name: '2026 Law School LSAT & GPA Medians Tracker',
  description,
  url: 'https://atlaslegis.com/medians/',
  dateModified: latest > prelim.generated ? latest : prelim.generated,
  creator: { '@type': 'Organization', name: 'Atlas Legis', url: 'https://atlaslegis.com/' },
  isBasedOn: [SPIVEY_URL, 'https://www.abarequireddisclosures.org'],
  variableMeasured: ['LSAT 25th percentile', 'LSAT median', 'LSAT 75th percentile', 'GPA 25th percentile', 'GPA median', 'GPA 75th percentile'],
  isAccessibleForFree: true,
}, {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://atlaslegis.com/' },
    { '@type': 'ListItem', position: 2, name: '2026 Medians Tracker', item: 'https://atlaslegis.com/medians/' },
  ],
}];

// ── page ───────────────────────────────────────────────────────────────────
const template = fs.readFileSync(path.join(__dirname, 'templates', 'medians.html'), 'utf8');
const vars = {
  ANALYTICS: require('./lib/analytics-snippet.js').SNIPPET,
  DESCRIPTION: esc(description),
  JSON_LD: JSON.stringify(jsonLd, null, 2).replace(/</g, '\\u003c'),
  LATEST_LONG: fmtDate(latest, true),
  GENERATED_LONG: fmtDate(prelim.generated, true),
  REPORTED_N: String(reported.length),
  PENDING_N: String(pending.length),
  REPORTED_PHRASE: pending.length ? `${reported.length} of ${total}` : `All ${total}`,
  SOURCES_IDX: pending.length ? '03' : '02',
  TOTAL_N: String(total),
  LATEST_BATCH: String(latestBatch),
  L_UP: String(tL.up), L_DOWN: String(tL.down), L_FLAT: String(tL.flat),
  G_UP: String(tG.up), G_DOWN: String(tG.down), G_FLAT: String(tG.flat),
  REPORTED_ROWS: reportedRows.join('\n'),
  PENDING_ROWS: pendingRows,
  FIRST_DATE_LONG: commits.length ? fmtDate(commits[0].date, true) : fmtDate(prelim.generated, true),
};
// Once every school has reported, drop the empty "Still on 2025 figures" section.
const gated = template.replace(/([ \t]*)<!-- IF:PENDING -->([\s\S]*?)<!-- \/IF:PENDING -->(\r?\n)?/g,
  (m, indent, body, eol) => (pending.length ? indent + body + (eol || '') : ''));
const out = gated.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => {
  if (!(k in vars)) throw new Error(`template variable not set: ${k}`);
  return vars[k];
});

if (DRY_RUN) {
  console.log(`[DRY RUN] ${reported.length} reported, ${pending.length} pending, latest ${latest}`);
} else {
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, out, 'utf8');
  console.log(`Wrote medians/index.html — ${reported.length} reported, ${pending.length} pending, latest ${latest}`);
}
