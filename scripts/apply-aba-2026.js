#!/usr/bin/env node
/**
 * apply-aba-2026.js: puts the official 2026 ABA 509 figures on every school page
 * (schools/<slug>/index.html), replacing the self-reported Fall 2026 preview.
 *
 * build-school-pages.js cannot round-trip the current page format, so this edits
 * the rendered HTML in place, card by card:
 *
 *   - metric cards     median LSAT / GPA, change vs. the Class of 2025
 *   - Admissions Trends  the yearly series gains 2026 (see lib/trend-decode.js)
 *   - Insights         admissions and scholarship insights from 2026 data
 *   - Admissions Range 2026 percentiles with the 2025 range and change beneath;
 *                      class size, tuition, deadline and fee from the 2026 report
 *   - Scholarship Distribution  2026 full-time grant counts
 *   - removes the preliminary toggle, banner, stylesheet and script
 *
 * Every card is rebuilt from data on each run, so re-running is safe. The trend
 * series is read back out of the page: on the first run it ends in 2025 and gets
 * 2026 appended; afterwards it ends in 2026 and is redrawn as is.
 *
 * Run update-aba-2026-data.js first. Afterwards run patch-school-pages.js (meta
 * description, similar-schools card).
 *
 * Usage: node scripts/apply-aba-2026.js [--dry-run] [--only=slug,slug]
 */
const fs = require('fs');
const path = require('path');
const { niceLsatDomain, niceGpaDomain, pctPos, buildTrendChart, buildMiniChart } = require('./generate-school-pages.js');
const { solve, circles, LSAT, GPA } = require('./lib/trend-decode.js');
const { load, ROOT } = require('./lib/aba-2026.js');

const DRY_RUN = process.argv.includes('--dry-run');
const onlyArg = process.argv.find(a => a.startsWith('--only='));
const ONLY = onlyArg ? onlyArg.split('=')[1].split(',') : null;
const YEAR = 2026, PREV = 2025;

const readJson = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const master = readJson('data/master.json').schools;
const prev = readJson('data/raw/aba509-2025-admissions.json').schools;
const ft2025 = readJson('data/raw/aba509-2025-ft-medians.json').schools;
const { bySlug } = load();

const RENAMES = { 'mississippi-college-school-of-law': ['Mississippi College School of Law', 'Mississippi Christian University School of Law'] };

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const money = v => '$' + Math.round(v).toLocaleString('en-US');
const f2 = v => Number(v).toFixed(2);

const ICON = {
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12l7 7 7-7"/></svg>',
  trending: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>',
  gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="13" rx="1"/><path d="M12 8v13M3 8h18"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
};

const CSS = `<style id="aba-2026-css">
  .range-prev { font-size: .72rem; color: var(--subtle); margin-top: 7px; font-variant-numeric: tabular-nums; }
  .range-prev b { color: var(--muted); font-weight: 600; }
  .range-chg { display: inline-block; font-weight: 600; margin-left: 6px; color: var(--muted); }
  .range-chg.up { color: var(--rank-up); }
  .range-chg.down { color: var(--rank-down); }
</style>
`;

// ── trend series ───────────────────────────────────────────────────────────
// Returns { years, lsat, gpa, notes } with YEAR included, or null if the page has
// no trend charts. The charts plot full-time medians.
function trendSeries(html, slug, d) {
  const lsatSvg = (html.match(/<svg viewBox="0 0 640 220"[\s\S]*?<\/svg>/) || [])[0];
  const gpaSvg = (html.match(/<svg viewBox="0 0 320 140"[\s\S]*?<\/svg>/) || [])[0];
  if (!lsatSvg || !gpaSvg) return null;
  const notes = [];
  const lsatYs = circles(lsatSvg), gpaYs = circles(gpaSvg);
  if (lsatYs.length !== gpaYs.length) throw new Error(`trend charts have ${lsatYs.length}/${gpaYs.length} points`);
  // Years come from the x-axis labels. Unlabelled points are consecutive years
  // counted back from the next label, which also handles a series with a gap
  // (Belmont has no 2012 point).
  const xs = [...lsatSvg.matchAll(/<circle class="pt(?:-ghost)?" cx="([\d.]+)"/g)].map(m => m[1]);
  const lab = new Map([...lsatSvg.matchAll(/<text class="axis-lbl" x="([\d.]+)" y="[\d.]+" text-anchor="middle">(\d{4})<\/text>/g)].map(m => [m[1], +m[2]]));
  const years = xs.map(x => lab.get(x) ?? null);
  for (let i = years.length - 1; i >= 0; i--) if (years[i] == null) years[i] = years[i + 1] - 1;
  if (years.some((y, i) => i && y <= years[i - 1])) throw new Error('trend chart years out of order');
  const last = years[years.length - 1];
  // A few charts stop well short of 2025 (no 2023-24 data was ever drawn); they
  // are left as they are rather than drawn with a gap.
  if (last < PREV) return { stale: last };

  const ft26 = { lsat: d.admissions.lsatFT.p50 ?? d.admissions.lsat.p50, gpa: d.admissions.gpaFT.p50 ?? d.admissions.gpa.p50 };
  const p = prev[slug] || {}, f = ft2025[slug] || {};
  const anchorL = last === YEAR ? ft26.lsat : (f.lsat50FT ?? (p.lsat && p.lsat.p50));
  const anchorG = last === YEAR ? ft26.gpa : (f.gpa50FT ?? (p.gpa && p.gpa.p50));
  const pageGPrev = +((html.match(/vs\. Class of \d{4} \((\d\.\d\d)\)/) || [])[1]) || null;

  const labels = [...lsatSvg.matchAll(/text-anchor="end">(\d+)<\/text>/g)].map(m => +m[1]);
  const L = solve(lsatYs, LSAT, [], [labels[3], labels[0]], true);
  if (L.length !== 1) throw new Error(`LSAT trend chart: ${L.length} readings`);
  const lsat = L[0].vals.slice();

  // GPA: no axis labels, so anchor on the known last value; fall back to fewer
  // anchors and break ties with plausibility and the page's own prior-year GPA.
  let G = [];
  for (const anchors of [[{ i: -1, v: anchorG }], []]) {
    G = solve(gpaYs, GPA, anchors, [0, 5]).filter(s => s.vals.every(v => v >= 1.5 && v <= 4.33));
    if (G.length > 1 && pageGPrev) {
      const dist = s => Math.abs(s.vals[s.vals.length - 2] - pageGPrev);
      G.sort((a, b) => dist(a) - dist(b));
      if (dist(G[0]) < dist(G[1])) G = [G[0]];
    }
    if (G.length === 1) { if (!anchors.length) notes.push('GPA series read without anchor'); break; }
  }
  if (G.length !== 1) throw new Error(`GPA trend chart: ${G.length} readings`);
  const gpa = G[0].vals.slice();

  // The chart's last point must be the official full-time median for that year.
  if (anchorL != null && lsat[lsat.length - 1] !== anchorL) {
    notes.push(`chart ended at LSAT ${lsat[lsat.length - 1]} for ${last}, official FT median is ${anchorL}; corrected`);
    lsat[lsat.length - 1] = anchorL;
  }
  if (anchorG != null && Math.abs(gpa[gpa.length - 1] - anchorG) > 0.001) {
    notes.push(`chart ended at GPA ${gpa[gpa.length - 1]} for ${last}, official FT median is ${anchorG}; corrected`);
    gpa[gpa.length - 1] = anchorG;
  }
  if (last === PREV) { years.push(YEAR); lsat.push(ft26.lsat); gpa.push(ft26.gpa); }
  else if (last !== YEAR) throw new Error(`trend chart ends in ${last}`);
  return { years, lsat, gpa, notes };
}

function trendCard(slug, t) {
  const lsatChart = buildTrendChart(t.years, t.lsat);
  const gpaChart = buildMiniChart(t.gpa);
  const yr0 = t.years[0], yr1 = t.years[t.years.length - 1];
  return `<div class="card">
    <div class="card-head">
      <h2>Admissions Trends</h2>
      <span class="card-note">${yr0} – ${yr1}</span>
    </div>
    <div class="trend-grid">
      <div class="trend-main">
        <div class="trend-title">Median LSAT</div>
        <div class="trend-caption">50th-percentile score, full-time entering class by year</div>
        <div class="chart-wrap">
          <svg viewBox="0 0 ${lsatChart.width} ${lsatChart.height}" width="100%" style="overflow: visible;" role="img" aria-label="Median LSAT from ${yr0} to ${yr1}">
            <defs>
              <linearGradient id="areaGrad-${slug}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#059669" stop-opacity="0.16"/>
                <stop offset="100%" stop-color="#059669" stop-opacity="0"/>
              </linearGradient>
            </defs>
            ${lsatChart.gridlines.map(g => `<line class="gridline" x1="40" y1="${g.y}" x2="${lsatChart.width - 16}" y2="${g.y}"/>`).join('')}
            ${lsatChart.gridlines.map(g => `<text class="axis-lbl" x="34" y="${(parseFloat(g.y) + 3).toFixed(1)}" text-anchor="end">${g.label}</text>`).join('')}
            <path class="area-path" style="fill:url(#areaGrad-${slug})" d="${lsatChart.areaPath}"/>
            <path class="line-path" d="${lsatChart.linePath}"/>
            ${lsatChart.dots.map(p => `<circle class="${p.last ? 'pt' : 'pt-ghost'}" cx="${p.x}" cy="${p.y}" r="${p.last ? 4.5 : 3}"/>`).join('')}
            ${lsatChart.xLabels.map(l => `<text class="axis-lbl" x="${l.x}" y="${lsatChart.height - 12}" text-anchor="middle">${l.yr}</text>`).join('')}
          </svg>
        </div>
      </div>
      <div class="trend-side">
        <div class="trend-title">Median GPA</div>
        <div class="trend-caption">50th-percentile GPA, full-time entering class by year</div>
        <svg viewBox="0 0 ${gpaChart.width} ${gpaChart.height}" width="100%" style="overflow: visible;" role="img" aria-label="Median GPA from ${yr0} to ${yr1}">
          <line class="gridline" x1="14" y1="${gpaChart.gridTop}" x2="${gpaChart.width - 14}" y2="${gpaChart.gridTop}"/>
          <line class="gridline" x1="14" y1="${gpaChart.gridBottom}" x2="${gpaChart.width - 14}" y2="${gpaChart.gridBottom}"/>
          <path class="line-path" d="${gpaChart.linePath}"/>
          ${gpaChart.dots.map(p => `<circle class="${p.last ? 'pt' : 'pt-ghost'}" cx="${p.x}" cy="${p.y}" r="${p.last ? 4 : 2.5}"/>`).join('')}
        </svg>
        <div class="mini-chart-lbl" style="display:flex;justify-content:space-between;font-size:.68rem;color:var(--subtle);margin-top:6px;"><span>${yr0}</span><span>${yr1}</span></div>
      </div>
    </div>
  </div>`;
}

// ── metric cards ───────────────────────────────────────────────────────────
function metricCard(label, cur, old, dec, unit, high) {
  let cls = 'flat', text = 'New data', sub = `Class of ${YEAR}`;
  if (old != null) {
    const dlt = cur - old;
    if (Math.abs(dlt) < Math.pow(10, -dec) / 2) { text = 'No change'; sub = `Same as Class of ${PREV} (${old.toFixed(dec)})`; }
    else { cls = dlt > 0 ? 'up' : 'down'; text = `${Math.abs(dlt).toFixed(dec)}${unit}`; sub = `vs. Class of ${PREV} (${old.toFixed(dec)})`; }
  }
  if (high) sub += ` · ${high}`;
  return `<div class="metric-card">
      <div class="metric-lbl">${label}</div>
      <div class="metric-bottom">
        <div class="metric-val">${cur.toFixed(dec)}</div>
        <div class="metric-delta">
          <span class="delta-badge ${cls}">${cls !== 'flat' ? ICON[cls] : ''}${esc(text)}</span>
          <span class="metric-sub">${esc(sub)}</span>
        </div>
      </div>
    </div>`;
}

// ── admissions range ───────────────────────────────────────────────────────
function rangeRow(name, cur, old, dec, [lo, hi], scaleDec) {
  const s = pctPos(cur.p25, lo, hi), w = pctPos(cur.p75, lo, hi) - s, mk = pctPos(cur.p50, lo, hi);
  const fmt = v => Number(v).toFixed(dec);
  let prevLine = '';
  if (old && old.p50 != null) {
    const dlt = cur.p50 - old.p50;
    const flat = Math.abs(dlt) < Math.pow(10, -dec) / 2;
    const chg = flat ? '<span class="range-chg">median unchanged</span>'
      : `<span class="range-chg ${dlt > 0 ? 'up' : 'down'}">median ${dlt > 0 ? '+' : '−'}${Math.abs(dlt).toFixed(dec)}</span>`;
    prevLine = `\n        <div class="range-prev"><b>${PREV}:</b> ${fmt(old.p25)} – ${fmt(old.p50)} – ${fmt(old.p75)}${chg}</div>`;
  }
  return `      <div class="range-row">
        <div class="range-top"><span class="range-name">${name}</span><span class="range-vals">${fmt(cur.p25)} – <b>${fmt(cur.p50)}</b> – ${fmt(cur.p75)}</span></div>
        <div class="range-track">
          <div class="range-band" style="left:${s.toFixed(1)}%; width:${w.toFixed(1)}%;"></div>
          <div class="range-marker" style="left:${mk.toFixed(1)}%;"></div>
        </div>
        <div class="range-scale"><span>${Number(lo).toFixed(scaleDec)}</span><span>${Number(hi).toFixed(scaleDec)}</span></div>${prevLine}
      </div>`;
}

function tuitionText(s, d) {
  const t = s.financials.tuition;
  const res = t.ftResident > 0 ? t.ftResident : null, nr = t.ftNonResident;
  if (res != null && nr != null && nr !== res) return `${money(res)} in-state / ${money(nr)} out-of-state`;
  if (res != null) return money(res);
  const pc = d.tuition.ftResidentPerCredit, pcn = d.tuition.ftNonResidentPerCredit;
  if (pc > 0 && pcn > 0 && pcn !== pc) return `${money(pc)} / ${money(pcn)} per credit (in-state / out-of-state)`;
  if (pc > 0) return `${money(pc)} per credit`;
  return '—';
}

function admissionsCard(slug, s, d) {
  const a = s.admissions, o = prev[slug] || {};
  const lsatDom = niceLsatDomain(Math.min(a.lsat.p25, o.lsat ? o.lsat.p25 : 999), Math.max(a.lsat.p75, o.lsat ? o.lsat.p75 : 0));
  const gpaDom = niceGpaDomain(Math.min(a.gpa.p25, o.gpa ? o.gpa.p25 : 9), Math.max(a.gpa.p75, o.gpa ? o.gpa.p75 : 0));
  const fee = d.basics.appFee;
  return `<div class="card" id="admissions">
    <div class="card-head">
      <h2>Admissions Range</h2>
      <span class="card-note">Class of ${YEAR} · ABA 509</span>
    </div>
    <div class="card-body">
${rangeRow('LSAT', a.lsat, o.lsat, 0, lsatDom, 0)}
${rangeRow('Undergraduate GPA', a.gpa, o.gpa, 2, gpaDom, 1)}
      <div class="range-info-rows">
        <div class="range-info-item"><div class="range-info-lbl">1L Class Size</div><div class="range-info-val">${a.classSize ?? '—'}</div></div>
        <div class="range-info-item"><div class="range-info-lbl">Annual Tuition</div><div class="range-info-val">${esc(tuitionText(s, d))}</div></div>
        <div class="range-info-item"><div class="range-info-lbl">App. Deadline</div><div class="range-info-val">${esc(d.basics.appDeadline || '—')}</div></div>
        <div class="range-info-item"><div class="range-info-lbl">App. Fee</div><div class="range-info-val">${fee != null ? money(fee) : esc(d.basics.appFeeRaw || '—')}</div></div>
      </div>
    </div>
  </div>`;
}

// ── scholarships ──────────────────────────────────────────────────────────
function scholarshipRows(s) {
  const g = s.financials.grants, total = g.ftStudents || 0;
  if (!total) return null;
  const tc = g.tierCounts || {};
  const none = Math.max(0, total - (g.ftReceiving || 0));
  const rows = [
    ['No scholarship', none, '#cbd5e1'],
    ['Less than ½ tuition', tc.lessThanHalf || 0, 'var(--em-200)'],
    ['Half to full tuition', tc.halfToFull || 0, 'var(--em-400)'],
    ['Full tuition', tc.full || 0, 'var(--em-600)'],
    ['More than full tuition', tc.moreThanFull || 0, 'var(--em-800)'],
  ];
  return { total, receiving: g.ftReceiving || 0, rows };
}

function scholarshipHead(sr) {
  return `<div class="card" id="scholarships">
    <div class="card-head">
      <h2>Scholarship Distribution</h2>
      <span class="card-note">${sr.total} full-time J.D. students</span>
    </div>
    <div class="bar-chart">
      <div class="bar-list">
        ${sr.rows.map(([lbl, n, color]) => `
        <div class="bar-item">
          <div class="bar-item-lbl">${lbl}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, (100 * n) / sr.total).toFixed(1)}%; background:${color};"></div></div>
          <div class="bar-item-val">${n}</div>
        </div>`).join('')}
      </div>
      <p class="bar-legend-note">Bars scale to share of all ${sr.total} full-time J.D. students, ${PREV}–${String(YEAR).slice(2)} academic year (${YEAR} ABA 509 report).</p>`;
}

// ── insights ──────────────────────────────────────────────────────────────
function insightsCard(s, t, sr) {
  const a = s.admissions, o = prev[s.slug] || {};
  const items = [];
  const phrase = (dl, dec, unit) => Math.abs(dl) < Math.pow(10, -dec) / 2 ? 'unchanged' : `${dl > 0 ? 'up' : 'down'} ${Math.abs(dl).toFixed(dec)}${unit}`;
  if (t && o.lsat) {
    const n = t.years.length, yr0 = t.years[0];
    const dl = a.lsat.p50 - o.lsat.p50, dg = a.gpa.p50 - o.gpa.p50;
    const lHigh = t.lsat[n - 1] >= Math.max(...t.lsat.slice(0, -1)) + 0.5;
    const gHigh = t.gpa[n - 1] >= Math.max(...t.gpa.slice(0, -1)) + 0.005;
    let title;
    if (lHigh || gHigh) title = `Admissions medians reach a ${n}-year high`;
    else if (dl > 0 && dg > 0) title = 'Admissions medians climbed this cycle';
    else if (dl < 0 && dg < 0) title = 'Admissions medians eased this cycle';
    else title = `Admissions profile, Class of ${YEAR}`;
    const which = lHigh && gHigh ? 'Both full-time medians are' : lHigh ? 'The full-time median LSAT is' : 'The full-time median GPA is';
    const body = `Median LSAT is ${a.lsat.p50} (${phrase(dl, 0, ' pts')}) and median GPA is ${f2(a.gpa.p50)} (${phrase(dg, 2, '')}) for the Fall ${YEAR} entering class.${(lHigh || gHigh) ? ` ${which} the highest in Atlas Legis's tracked history (${yr0}–${YEAR}).` : ''}`;
    items.push({ icon: 'trending', v: 'a', title, body, href: '#admissions', link: 'View admissions range' });
  } else {
    items.push({ icon: 'trending', v: 'a', title: `Admissions profile, Class of ${YEAR}`,
      body: `Median LSAT is ${a.lsat.p50} and median GPA is ${f2(a.gpa.p50)} for the Fall ${YEAR} entering class (25th–75th: ${a.lsat.p25}–${a.lsat.p75} LSAT, ${f2(a.gpa.p25)}–${f2(a.gpa.p75)} GPA).`,
      href: '#admissions', link: 'View admissions range' });
  }
  if (sr) {
    const pct = Math.round((100 * sr.receiving) / sr.total);
    const largest = sr.rows.slice(1).reduce((x, y) => (y[1] > x[1] ? y : x));
    let title, body;
    if (pct === 0) { title = 'Full tuition is standard here'; body = `None of the school's ${sr.total} full-time J.D. students report a tuition scholarship in the most recent reporting year.`; }
    else {
      title = pct >= 50 ? 'Most students receive a scholarship' : 'A minority of students receive a scholarship';
      body = `${pct}% of the school's ${sr.total} full-time J.D. students hold some level of tuition scholarship — the largest share falls in the ${largest[0].toLowerCase()} tier.`;
    }
    items.push({ icon: 'gift', v: 'b', title, body, href: '#scholarships', link: 'View scholarship breakdown' });
  }
  return `<div class="card">
    <div class="card-head"><h2>Insights</h2></div>
    <div class="insight-grid${items.length === 1 ? ' single' : ''}">
      ${items.map(it => `
      <div class="insight">
        <div class="insight-icon ${it.v}">${ICON[it.icon]}</div>
        <h3>${esc(it.title)}</h3>
        <p>${esc(it.body)}</p>
        <a class="insight-link" href="${it.href}">${it.link} ${ICON.arrow}</a>
      </div>`).join('')}
    </div>
  </div>`;
}

// ── page patch ─────────────────────────────────────────────────────────────
// Index of the start of the next top-level card (two-space indent) after `from`.
function nextBlock(html, from) {
  const re = /\n {2}(?:<div class="(?:card|two-col|page-footer)[" ]|<!-- AL-SEO:SIMILAR)/g;
  re.lastIndex = from;
  const m = re.exec(html);
  if (!m) throw new Error('cannot find the end of a card');
  return m.index;
}

function replaceCard(html, startMarker, markup, label) {
  const s = html.indexOf(startMarker);
  if (s === -1) throw new Error(`no ${label} card`);
  const e = nextBlock(html, s + startMarker.length);
  // Trim trailing whitespace of the old card so spacing stays as it was.
  let end = e;
  while (/\s/.test(html[end - 1])) end--;
  return html.slice(0, s) + markup + html.slice(end);
}

function patch(slug, html) {
  const s = master[slug];
  const { d } = bySlug[slug];
  const notes = [];

  // Remove the preliminary-2026 stylesheet and script.
  html = html.replace(/<style id="prelim-2026-css">[\s\S]*?<\/style>\n?/, '').replace(/<script id="prelim-2026-js">[\s\S]*?<\/script>\n?/, '');
  if (!html.includes('id="aba-2026-css"')) html = html.replace('</head>', CSS + '</head>');

  if (RENAMES[slug]) html = html.split(RENAMES[slug][0]).join(RENAMES[slug][1]);

  // Trend series, read before the chart is replaced.
  let t = trendSeries(html, slug, d);
  if (t && t.stale) { notes.push(`trend chart ends in ${t.stale}; left unchanged`); t = null; }
  if (t) notes.push(...t.notes);
  const o = prev[slug] || {};
  const n = t ? t.years.length : 0;
  const lHigh = t && t.lsat[n - 1] >= Math.max(...t.lsat.slice(0, -1)) + 0.5 ? `${n}-yr high` : null;
  const gHigh = t && t.gpa[n - 1] >= Math.max(...t.gpa.slice(0, -1)) + 0.005 ? `${n}-yr high` : null;

  // Metric cards.
  const metricRe = label => new RegExp(`<div class="metric-card">\\s*<div class="metric-lbl">${label}<\\/div>[\\s\\S]*?<div class="metric-delta">[\\s\\S]*?<\\/div>\\s*<\\/div>\\s*<\\/div>`);
  if (!metricRe('Median LSAT').test(html) || !metricRe('Median GPA').test(html)) throw new Error('metric cards not found');
  html = html.replace(metricRe('Median LSAT'), metricCard('Median LSAT', s.admissions.lsat.p50, o.lsat && o.lsat.p50, 0, ' pts', lHigh));
  html = html.replace(metricRe('Median GPA'), metricCard('Median GPA', s.admissions.gpa.p50, o.gpa && o.gpa.p50, 2, '', gHigh));

  if (t) html = replaceCard(html, '<div class="card">\n    <div class="card-head">\n      <h2>Admissions Trends</h2>', trendCard(slug, t), 'trend');

  const sr = scholarshipRows(s);
  html = replaceCard(html, '<div class="card">\n    <div class="card-head"><h2>Insights</h2></div>', insightsCard(s, t, sr), 'insights');
  html = replaceCard(html, '<div class="card" id="admissions">', admissionsCard(slug, s, d), 'admissions');

  if (sr) {
    const a = html.indexOf('<div class="card" id="scholarships">');
    if (a === -1) throw new Error('no scholarships card');
    const legend = html.indexOf('<p class="bar-legend-note">', a);
    const end = html.indexOf('</p>', legend) + 4;
    if (legend === -1 || legend > nextBlock(html, a + 10)) throw new Error('scholarship card legend not found');
    html = html.slice(0, a) + scholarshipHead(sr) + html.slice(end);
  }

  if (/PRELIM-2026|prelim-banner|adm-tab/.test(html)) throw new Error('preliminary markup left behind');
  return { html, notes };
}

// ── main ──────────────────────────────────────────────────────────────────
const dirs = fs.readdirSync(path.join(ROOT, 'schools'))
  .filter(d => master[d] && bySlug[d])
  .filter(d => !ONLY || ONLY.includes(d));

let changed = 0;
const errors = [], notes = [];
for (const slug of dirs) {
  const file = path.join(ROOT, 'schools', slug, 'index.html');
  if (!fs.existsSync(file)) continue;
  const raw = fs.readFileSync(file, 'utf8');
  const crlf = raw.includes('\r\n');
  const before = crlf ? raw.replace(/\r\n/g, '\n') : raw;
  try {
    const { html, notes: n } = patch(slug, before);
    if (/\bundefined\b|\bNaN\b/.test(html)) throw new Error('output contains undefined/NaN');
    n.forEach(x => notes.push(`${slug}: ${x}`));
    if (html !== before) {
      changed++;
      if (!DRY_RUN) fs.writeFileSync(file, crlf ? html.replace(/\n/g, '\r\n') : html, 'utf8');
    }
  } catch (e) { errors.push(`${slug}: ${e.message}`); }
}
console.log(`${DRY_RUN ? '[DRY RUN] ' : ''}changed ${changed}/${dirs.length} school pages`);
if (notes.length) console.log('NOTES:\n  ' + notes.join('\n  '));
if (errors.length) { console.log(`ERRORS (${errors.length}, left untouched):\n  ` + errors.join('\n  ')); process.exitCode = 1; }
