#!/usr/bin/env node
/**
 * patch-school-pages.js — SEO and cross-linking for schools/<slug>/index.html.
 *
 * build-school-pages.js can no longer round-trip the current page format, so this
 * edits the rendered pages in place. Everything it adds sits between AL-SEO
 * markers and is removed and re-added on each run, so it is safe to re-run.
 *
 *   - canonical/breadcrumb URL = the page's own folder (fixes renamed slugs)
 *   - meta description ≤ 160 chars, built from master.json (the 2025 ABA 509 values
 *     the page itself shows; the script stops if they disagree with the page)
 *   - Open Graph / Twitter tags and CollegeOrUniversity structured data
 *   - internal links root-relative (local testing no longer jumps to production)
 *   - Scholarship Estimator button in the header, estimator + debt planner links in
 *     the Scholarship Distribution card, carrying the school via ?school=<slug>
 *   - "Similar 2025 medians" card: the 6 schools nearest by median LSAT, then GPA
 *   - pages with no admissions data (e.g. the JAG School) get noindex instead
 *
 * Usage: node scripts/patch-school-pages.js [--dry-run] [--only=slug,slug]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://atlaslegis.com';
const DRY_RUN = process.argv.includes('--dry-run');
const onlyArg = process.argv.find(a => a.startsWith('--only='));
const ONLY = onlyArg ? onlyArg.split('=')[1].split(',') : null;

const master = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'master.json'), 'utf8'));
const bySlug = {};
Object.values(master.schools).forEach(s => { bySlug[s.slug] = s; });

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attrJson = o => JSON.stringify(o).replace(/'/g, '&#39;');

function block(name, html) { return `<!-- AL-SEO:${name} -->${html}<!-- /AL-SEO:${name} -->`; }
function stripBlocks(html) {
  return html
    .replace(/\n?[ \t]*<!-- AL-SEO:([A-Z-]+) -->[\s\S]*?<!-- \/AL-SEO:\1 -->/g, '')
    .replace(/\/\* AL-SEO-CSS \*\/[\s\S]*?\/\* \/AL-SEO-CSS \*\/\n?/g, '');
}

function description(s, name) {
  const L = s.admissions.lsat.p50, G = s.admissions.gpa.p50, A = s.admissions.acceptRate;
  const g = Number(G).toFixed(2);
  const acc = A != null ? `, ${A}% acceptance rate` : '';
  const options = [
    `${name} in ${s.city}: median LSAT ${L} and GPA ${g}${acc}. ABA data on admissions, jobs, bar passage and scholarships.`,
    `${name} in ${s.city}: median LSAT ${L}, GPA ${g}${acc}. ABA admissions, jobs and bar passage data.`,
    `${name}: median LSAT ${L}, GPA ${g}${acc}. ABA admissions, jobs and bar passage data.`,
    `${name}: median LSAT ${L}, GPA ${g}. ABA admissions, jobs and bar data.`,
  ];
  return options.find(o => o.length <= 160) || options[options.length - 1].slice(0, 160);
}

function similar(s) {
  const L = s.admissions.lsat.p50, G = s.admissions.gpa.p50;
  return Object.values(master.schools)
    .filter(o => o.slug !== s.slug && o.admissions.lsat.p50 && o.admissions.gpa.p50)
    .filter(o => fs.existsSync(path.join(ROOT, 'schools', o.slug, 'index.html')))
    .map(o => ({ o, dl: Math.abs(o.admissions.lsat.p50 - L), dg: Math.abs(o.admissions.gpa.p50 - G) }))
    .sort((a, b) => a.dl - b.dl || a.dg - b.dg || a.o.name.localeCompare(b.o.name))
    .slice(0, 6).map(x => x.o);
}

const CSS = `/* AL-SEO-CSS */
  .topbar-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  .al-est-btn { display: flex; align-items: center; gap: 6px; background: var(--em-600); color: #fff; border-radius: 100px; padding: 8px 14px; font-size: .82rem; font-weight: 600; transition: background .14s; }
  .al-est-btn:hover { background: var(--em-700); }
  .al-est-btn svg { width: 13px; height: 13px; }
  .al-cta-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--border-2); }
  .al-cta { display: inline-flex; align-items: center; gap: 6px; font-size: .8rem; font-weight: 600; padding: 7px 13px; border-radius: var(--r-sm); border: 1px solid var(--border); color: var(--ink-3); background: var(--surface); transition: border-color .14s, color .14s, background .14s; }
  .al-cta svg, .al-est-btn svg { width: 13px; height: 13px; flex-shrink: 0; }
  .al-cta:hover { border-color: var(--em-500); color: var(--em-700); }
  .al-cta.primary { background: var(--em-50); border-color: var(--em-200); color: var(--em-800); }
  .al-cta.primary:hover { background: var(--em-100); border-color: var(--em-400); }
  .al-sim-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1px; background: var(--border-2); border-top: 1px solid var(--border-2); }
  .al-sim { display: block; background: var(--surface); padding: 14px 18px; transition: background .12s; }
  .al-sim:hover { background: var(--em-50); }
  .al-sim-name { font-size: .86rem; font-weight: 600; color: var(--ink); line-height: 1.3; }
  .al-sim-meta { font-size: .74rem; color: var(--muted); margin-top: 4px; font-variant-numeric: tabular-nums; }
  .al-sim-foot { padding: 12px 18px; font-size: .74rem; color: var(--subtle); border-top: 1px solid var(--border-2); }
  .al-sim-foot a { color: var(--em-700); font-weight: 600; }
  @media (max-width: 900px) { .topbar-actions .al-est-btn { display: flex; } }
  @media (max-width: 720px) { .al-sim-grid { grid-template-columns: 1fr 1fr; } }
  @media (max-width: 460px) { .al-sim-grid { grid-template-columns: 1fr; } }
/* /AL-SEO-CSS */
`;

const ICON_ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

function patch(slug, html) {
  const s = bySlug[slug];
  const canonical = `${SITE}/schools/${slug}/`;
  let out = stripBlocks(html);

  // Root-relative internal links (anchors only; canonical and JSON-LD stay absolute).
  out = out.replace(/(<a\b[^>]*?\bhref=")https:\/\/atlaslegis\.com\//g, '$1/');

  // Canonical must be this page's own URL; fix stale ones (renamed schools) everywhere they appear.
  const cur = (out.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
  if (cur && cur !== canonical) out = out.split(cur).join(canonical);

  if (!s || !s.admissions.lsat.p50 || !s.admissions.gpa.p50) {
    out = out.replace(/(<meta name="viewport"[^>]*>)/, `$1\n  ${block('ROBOTS', '<meta name="robots" content="noindex, follow" />')}`);
    return { out, note: 'noindex (no admissions data)' };
  }

  const h1 = ((out.match(/<h1>([^<]+)<\/h1>/) || [])[1] || '').trim();
  const display = h1 ? h1.replace(/&amp;/g, '&') : s.name;

  // Guard: the description must state what the page itself shows.
  const pageL = (out.match(/Median LSAT<\/div>\s*<div class="metric-bottom">\s*<div class="metric-val">(\d+)/) || [])[1];
  const pageG = (out.match(/Median GPA<\/div>\s*<div class="metric-bottom">\s*<div class="metric-val">([\d.]+)/) || [])[1];
  // On a mismatch the page keeps its existing description, and the conflict is reported.
  let warn = null;
  if (pageL && +pageL !== s.admissions.lsat.p50) warn = `median LSAT on page ${pageL} != master.json ${s.admissions.lsat.p50}`;
  if (pageG && Math.abs(+pageG - s.admissions.gpa.p50) > 0.005) warn = `median GPA on page ${pageG} != master.json ${s.admissions.gpa.p50}`;

  let desc;
  if (warn) {
    desc = ((out.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  } else {
    desc = description(s, display);
    out = out.replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${esc(desc)}" />`);
  }
  const title = (out.match(/<title>([^<]*)<\/title>/) || [])[1] || s.name;

  const [locality, region] = String(s.city || '').split(',').map(x => x.trim());
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollegeOrUniversity',
    name: s.name,
    ...(display !== s.name ? { alternateName: display } : {}),
    ...(s.url ? { url: s.url } : {}),
    address: { '@type': 'PostalAddress', addressLocality: locality, ...(region ? { addressRegion: region } : {}), addressCountry: 'US' },
    ...(s.lat && s.lng ? { geo: { '@type': 'GeoCoordinates', latitude: s.lat, longitude: s.lng } } : {}),
    mainEntityOfPage: canonical,
  };
  const head = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Atlas Legis" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${esc(desc)}" />`,
    `<meta property="og:url" content="${canonical}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  ].join('\n  ');
  out = out.replace(/(<link rel="canonical" href="[^"]+"\s*\/?>)/, `$1\n  ${block('HEAD', '\n  ' + head + '\n  ')}`);

  out = out.replace('</style>', CSS + '</style>');

  const est = `/scholarship-estimator/?school=${slug}`;
  const debt = `/debt-planner/?school=${slug}`;
  const shortName = display;
  out = out.replace('<div class="topbar-actions">', `<div class="topbar-actions">\n      ${block('TOPBTN',
    `<a class="al-est-btn" href="${est}" data-al-event="estimator_cta_click" data-al-params='${attrJson({ cta_location: 'school_header', school: slug })}'>Estimate my scholarship${ICON_ARROW}</a>`)}`);

  // Links at the foot of the Scholarship Distribution card.
  const card = out.indexOf('<div class="card" id="scholarships">');
  if (card !== -1) {
    const note = out.indexOf('<p class="bar-legend-note">', card);
    const nextCard = out.indexOf('<div class="card"', card + 10);
    if (note !== -1 && (nextCard === -1 || note < nextCard)) {
      const end = out.indexOf('</p>', note) + 4;
      const row = block('CTA', `\n      <div class="al-cta-row">
        <a class="al-cta primary" href="${est}" data-al-event="estimator_cta_click" data-al-params='${attrJson({ cta_location: 'school_scholarships', school: slug })}'>Estimate your scholarship at ${esc(shortName)}${ICON_ARROW}</a>
        <a class="al-cta" href="${debt}" data-al-event="debt_planner_cta_click" data-al-params='${attrJson({ cta_location: 'school_scholarships', school: slug })}'>Plan your debt here${ICON_ARROW}</a>
      </div>`);
      out = out.slice(0, end) + row + out.slice(end);
    }
  }

  // Similar medians card, before the page footer.
  const sims = similar(s);
  const simHtml = block('SIMILAR', `
  <div class="card" id="similar">
    <div class="card-head">
      <h2>Schools with Similar Medians</h2>
      <span class="card-note">2025 ABA 509</span>
    </div>
    <div class="al-sim-grid">
${sims.map(o => `      <a class="al-sim" href="/schools/${o.slug}/" data-al-event="similar_school_click" data-al-params='${attrJson({ school: slug, target: o.slug })}'><div class="al-sim-name">${esc(o.name)}</div><div class="al-sim-meta">LSAT ${o.admissions.lsat.p50} · GPA ${Number(o.admissions.gpa.p50).toFixed(2)} · ${esc(o.city)}</div></a>`).join('\n')}
    </div>
    <div class="al-sim-foot">Closest median LSAT, then median GPA, to ${esc(display)} (LSAT ${s.admissions.lsat.p50} · GPA ${Number(s.admissions.gpa.p50).toFixed(2)}). See which schools have posted 2026 numbers on the <a href="/medians/">2026 Medians tracker</a>.</div>
  </div>
`);
  const foot = out.indexOf('\n  <div class="page-footer">');
  if (foot !== -1) out = out.slice(0, foot) + '\n  ' + simHtml + out.slice(foot);

  return { out, note: warn ? 'DATA MISMATCH, description left as is: ' + warn : desc.length + ' chars' };
}

const dirs = fs.readdirSync(path.join(ROOT, 'schools'))
  .filter(d => fs.statSync(path.join(ROOT, 'schools', d)).isDirectory())
  .filter(d => !ONLY || ONLY.includes(d));

let changed = 0; const errors = [], notes = [];
for (const slug of dirs) {
  const file = path.join(ROOT, 'schools', slug, 'index.html');
  if (!fs.existsSync(file)) continue;
  const raw = fs.readFileSync(file, 'utf8');
  // Pages check out with CRLF on Windows (core.autocrlf). The strip patterns
  // expect LF, and against CRLF they left a blank line behind on every run, so
  // work in LF and write the file back in its own convention.
  const crlf = raw.includes('\r\n');
  const html = crlf ? raw.replace(/\r\n/g, '\n') : raw;
  try {
    const { out, note } = patch(slug, html);
    if (/noindex|MISMATCH/.test(note)) notes.push(`${slug}: ${note}`);
    if (out !== html) { changed++; if (!DRY_RUN) fs.writeFileSync(file, crlf ? out.replace(/\n/g, '\r\n') : out, 'utf8'); }
  } catch (e) { errors.push(`${slug}: ${e.message}`); }
}
console.log(`${DRY_RUN ? '[DRY RUN] ' : ''}changed ${changed}/${dirs.length}`);
if (notes.length) console.log('NOTES:\n  ' + notes.join('\n  '));
if (errors.length) { console.log('ERRORS (left untouched):\n  ' + errors.join('\n  ')); process.exitCode = 1; }
