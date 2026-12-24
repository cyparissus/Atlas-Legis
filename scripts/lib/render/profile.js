/** profile.js: one school profile page, from the model in ../profile-model.js. */
const { layout, esc, attrJson, icon, crumbs, breadcrumbLd, SITE, release } = require('./layout.js');
const { plate } = require('./terrain.js');
const { lineChart } = require('./charts.js');
const YEAR = release.year, PREV = release.prev;

const evt = (name, params) => `data-al-event="${name}" data-al-params='${attrJson(params)}'`;
const pct = v => `${+v.toFixed(2)}%`;
const sign = (v, dec) => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(dec)}`;
const coord = (v, a, b) => `${Math.abs(v).toFixed(2)}° ${v >= 0 ? a : b}`;
const isPlace = s => /^[A-Za-z.\- ]+, [A-Z]{2}$/.test(s || '');

const head = (id, title, note) => `<div class="side card-head"><h2 class="sec-h" id="${id}-h">${title}</h2>${note ? `<p class="fine card-note">${note}</p>` : ''}</div>`;

function metric(m) {
  const arrow = m.dir === 'up' ? '<span aria-hidden="true">↑</span> <span class="vh">Up</span>' : m.dir === 'down' ? '<span aria-hidden="true">↓</span> <span class="vh">Down</span>' : '';
  return `<div class="stat"><dt>${m.label}</dt><dd class="figure">${m.value}${m.sup ? `<sup>${m.sup}</sup>` : ''}</dd><dd class="stat-n"><span class="${m.dir}">${arrow}${esc(m.badge)}</span> ${esc(m.sub)}</dd></div>`;
}

function range(r) {
  const f = v => Number(v).toFixed(r.dec), p = r.prev;
  const ch = p ? (p.change === 0 ? '<span class="flat">median unchanged</span>' : `<span class="${p.change > 0 ? 'up' : 'down'}">median ${sign(p.change, r.dec)}</span>`) : '';
  return `<div class="rng">
  <div class="rng-h"><h3>${r.name}</h3><p class="figure"><span>${f(r.p25)}</span> <b>${f(r.p50)}</b> <span>${f(r.p75)}</span></p></div>
  <div class="rng-t" role="img" aria-label="${r.name}: 25th percentile ${f(r.p25)}, median ${f(r.p50)}, 75th percentile ${f(r.p75)}">
    <i class="band" style="left:${pct(r.band[0])};width:${pct(r.band[1] - r.band[0])}"></i>${p ? `<i class="was" style="left:${pct(p.band[0])};width:${pct(p.band[1] - p.band[0])}"></i><i class="was-m" style="left:${pct(p.mark)}"></i>` : ''}<i class="mark" style="left:${pct(r.mark)}"></i>
  </div>
  <div class="rng-s" aria-hidden="true"><span>${r.scale[0]}</span><span>${r.scale[1]}</span></div>
  ${p ? `<p class="fine rng-p"><b>${PREV}</b> ${f(p.p25)} – ${f(p.p50)} – ${f(p.p75)}, ${ch}</p>` : ''}
</div>`;
}

function trends(t) {
  if (!t) return '';
  const y0 = t.years[0], y1 = t.years[t.n - 1];
  const lsat = lineChart({ title: 'Median LSAT', dec: 0, years: t.years, values: t.lsat, steps: [2, 5, 10], max: 180 });
  const gpa = lineChart({ title: 'Median GPA', dec: 2, years: t.years, values: t.gpa, shape: t.gpaShape, steps: [.1, .2, .5], max: 4.33 });
  const table = `<details class="more"><summary>Every year as a table</summary><div class="more-t"><table class="tbl"><thead><tr><th scope="col">Entering class</th><th scope="col" class="r">Median LSAT</th>${t.gpa ? '<th scope="col" class="r">Median GPA</th>' : ''}</tr></thead><tbody>${t.years.map((y, i) => `<tr><th scope="row">${y}</th><td class="r">${t.lsat[i]}</td>${t.gpa ? `<td class="r">${t.gpa[i].toFixed(2)}</td>` : ''}</tr>`).reverse().join('')}</tbody></table></div></details>`;
  return `<section class="sec wrap card" id="trends" aria-labelledby="trends-h">
  <div class="sec-top card-head"><h2 class="sec-h" id="trends-h">Admissions trends</h2><p class="fine card-note">${y0} – ${y1}. 50th percentile, full-time entering class by year.</p></div>
  <div class="lc-2" data-rv>${lsat}${gpa}</div>
  ${t.current ? '' : `<p class="fine">This school's year-by-year record on Atlas Legis ends in ${y1}. Its ${YEAR} medians are above.</p>`}
  ${table}
</section>`;
}

function bars(e) {
  const rows = e.bars.map((b, i) => ({ ...b, i })).sort((a, b) => b.pct - a.pct || a.i - b.i);
  const max = Math.max(...rows.map(b => b.pct), 1), top = Math.min(100, Math.ceil(max / 10) * 10);
  return `<ul class="bars" role="list" data-rv>${rows.map(b => `<li class="bar-item"><span class="bar-l">${b.label}${b.small ? ` <small>${b.small}</small>` : ''}</span><span class="track"><i style="--v:${+(b.pct / top).toFixed(4)}"></i>${b.subPct ? `<i class="sub" style="--v:${+(b.subPct / top).toFixed(4)}"></i>` : ''}</span><b class="figure">${b.pct}%</b>${b.subPct != null ? `<small class="bar-s">${b.subLabel}: ${b.subPct}%</small>` : ''}</li>`).join('')}</ul>
  <p class="fine">Share of the total graduating class (ABA denominator). The darker part of a bar is a subset already counted in it. Bars are drawn to ${top}%.</p>`;
}

// How the full-time class splits across scholarship sizes. Shared with the map's school panel.
const spread = s => `<div class="stack" role="img" aria-label="${s.rows.map(r => `${r.label}: ${r.n}`).join('; ')}" data-rv>${s.rows.filter(r => r.n > 0).map(r => `<i class="t${r.tone}" style="flex-grow:${r.n}"></i>`).join('')}</div>
    <ul class="key" role="list">${s.rows.map(r => `<li class="bar-item${r.n ? '' : ' zero'}"><i class="t${r.tone}"></i><span>${r.label}</span><b class="figure">${r.n}</b><small class="figure">${r.pct.toFixed(1)}%</small></li>`).join('')}</ul>
    <p class="fine">Share of all ${s.total} full-time J.D. students, ${release.academicYear} academic year (${YEAR} ABA 509 report).</p>`;

function aid(m) {
  const s = m.scholarships;
  const short = esc(m.name);
  return `<section class="sec wrap split card" id="scholarships" aria-labelledby="scholarships-h">
  ${head('scholarships', 'Scholarship distribution', `${s.total} full-time J.D. students`)}
  <div>
    ${spread(s)}
    <!-- AL-SEO:CTA --><div class="acts-row">
      <a class="btn" href="/scholarship-estimator/?school=${m.slug}" ${evt('estimator_cta_click', { cta_location: 'school_scholarships', school: m.slug })}>Estimate your scholarship at ${short}${icon('arrow', 'go')}</a>
      <a class="btn line" href="/debt-planner/?school=${m.slug}" ${evt('debt_planner_cta_click', { cta_location: 'school_scholarships', school: m.slug })}>Plan your debt here</a>
    </div><!-- /AL-SEO:CTA -->
  </div>
</section>`;
}

function barPassage(b) {
  return `<section class="half card" id="bar-passage" aria-labelledby="bar-h">
  <div class="card-head"><h2 class="sec-h" id="bar-h">First-time bar passage</h2><p class="fine card-note">Class of ${release.barClass}</p></div>
  ${barBody(b)}
</section>`;
}
function barBody(b) {
  const below = b.diff < 0;
  return `<p class="huge figure">${b.rate}<sup>%</sup></p>
  <div class="cmp" data-rv>
    <div><span>This school</span><span class="track"><i style="--v:${b.rate / 100}"></i></span><b class="figure">${b.rate}%</b></div>
    <div class="avg"><span>ABA weighted average</span><span class="track"><i style="--v:${b.avg / 100}"></i></span><b class="figure">${b.avg}%</b></div>
  </div>
  ${below ? `<p class="cmp-n"><b class="down figure">${String(b.diff).replace('-', '−')} pts</b> below the ABA weighted average for peer schools in the same jurisdictions.</p>` : ''}
  <p class="fine">Based on ${b.takers} first-time takers${b.small ? ' — a small sample, so this rate can swing sharply year to year' : ''}.</p>`;
}

function rankMove(r) {
  const mv = r.move, spots = n => `${n} spot${n === 1 ? '' : 's'}`;
  const text = mv == null ? '' : mv === 0 ? '<span class="flat">No change</span>' : `<span class="${mv > 0 ? 'up' : 'down'}"><span aria-hidden="true">${mv > 0 ? '↑' : '↓'}</span> ${mv > 0 ? 'Up' : 'Down'} ${spots(Math.abs(mv))}</span>`;
  return mv == null ? '' : `<div class="rk" data-rv><div><i></i><b class="figure">${esc(r.then)}</b><small>${PREV}</small></div><span class="rk-m">${text}</span><div class="now"><i></i><b class="figure">${esc(r.now)}</b><small>${YEAR}</small></div></div>`;
}

function ranking(r) {
  return `<section class="half card" id="rankings" aria-labelledby="rank-h">
  <div class="card-head"><h2 class="sec-h" id="rank-h">U.S. News ranking</h2><p class="fine card-note">${release.usnews}</p></div>
  <p class="huge figure">${esc(r.now)}</p>
  <p class="cap">${release.usnews} overall rank</p>
  ${rankMove(r)}
</section>`;
}

function profile(m, ctx) {
  const url = `/schools/${m.slug}/`, a = m.admissions, e = m.employment;
  const title = `${m.name} — Admissions, Employment & Scholarships | Atlas Legis`;
  const [locality, region] = m.city.split(',').map(x => x.trim());
  const ld = { '@context': 'https://schema.org', '@type': 'CollegeOrUniversity', name: m.dataName, ...(m.name !== m.dataName ? { alternateName: m.name } : {}), ...(m.url ? { url: m.url } : {}),
    address: { '@type': 'PostalAddress', addressLocality: locality, ...(region ? { addressRegion: region } : {}), addressCountry: 'US' },
    ...(m.lat && m.lng ? { geo: { '@type': 'GeoCoordinates', latitude: m.lat, longitude: m.lng } } : {}), mainEntityOfPage: SITE + url };
  const place = isPlace(m.address) ? m.address : m.city, street = m.address && !isPlace(m.address) ? m.address : null;
  const strip = [m.trend && ['trends', 'Trends'], ['admissions', 'Admissions'], e && ['employment', 'Employment'], m.scholarships && ['scholarships', 'Scholarships'], m.bar && ['bar-passage', 'Bar passage'], m.rank && ['rankings', 'Ranking'], ['similar', 'Similar schools']].filter(Boolean);
  const gaps = [];
  if (!e) gaps.push('employment outcomes'); if (!m.bar) gaps.push('first-time bar passage'); if (!m.rank) gaps.push('a U.S. News ranking'); if (!m.trend) gaps.push('a year-by-year admissions record');
  const info = [['1L class size', a.classSize], ['Acceptance rate', a.acceptRate != null ? a.acceptRate + '%' : null], ['Annual tuition', a.tuition, a.tuitionNote], ['Application deadline', a.deadline], ['Application fee', a.fee]];
  const n = m.name.length;

  const body = `<header class="field open school-open" id="overview">
${plate(m.slug, ctx.points[m.slug], ctx.all)}
<div class="wrap">
  ${crumbs([['Home', '/'], ['Schools', '/schools/'], [m.name]])}
  <h1${n > 34 ? ' class="long"' : ''} data-vt-name>${esc(m.name)}</h1>
  <p class="where">${icon('pin')}<span>${esc(place)}</span><span class="deg figure">${coord(m.lat, 'N', 'S')}, ${coord(m.lng, 'E', 'W')}</span>${street ? `<span class="street">${esc(street)}</span>` : ''}</p>
  <div class="acts"><!-- AL-SEO:TOPBTN --><a class="btn" href="/scholarship-estimator/?school=${m.slug}" ${evt('estimator_cta_click', { cta_location: 'school_header', school: m.slug })}>Estimate my scholarship${icon('arrow', 'go')}</a><!-- /AL-SEO:TOPBTN -->
    ${m.report ? `<a class="btn line" href="${m.report}" target="_blank" rel="noopener">ABA 509 report${icon('out')}</a>` : ''}</div>
</div>
</header>
<section class="wrap" aria-label="Key figures"><dl class="stats">${m.metrics.map(metric).join('')}${e ? metric({ label: 'Bar-required jobs (FTLT)', value: String(e.barRequired), sup: '%', dir: 'flat', badge: `Class of ${release.employmentClass}`, sub: `${e.barCount} of ${e.graduates} graduates` }) : ''}</dl></section>
<nav class="subnav" aria-label="On this page"><div class="wrap subnav-in">${strip.map(([id, t]) => `<a href="#${id}">${t}</a>`).join('')}</div></nav>
<section class="wrap says card" aria-labelledby="insights-h"><h2 class="vh" id="insights-h">Insights</h2><div class="says-g${m.insights.length === 1 ? ' one' : ''}">${m.insights.map(i => `<div class="insight" data-rv><h3 class="big">${esc(i.title)}</h3><p>${esc(i.body)}</p><a class="link" href="${i.href}">${i.link}</a></div>`).join('')}</div></section>
${trends(m.trend)}
<section class="sec wrap split card" id="admissions" aria-labelledby="admissions-h">
  ${head('admissions', 'Admissions range', `Class of ${YEAR}, ABA 509. Each bar runs from the 25th to the 75th percentile and the line marks the median.${a.lsat.prev ? ` The thin bar beneath is ${PREV}.` : ''}`)}
  <div>${range(a.lsat)}${range(a.gpa)}
    <dl class="facts">${info.map(([k, v, n]) => `<div><dt>${k}${n ? `<small>${esc(n)}</small>` : ''}</dt><dd class="figure">${v != null ? esc(v) : 'Not reported'}</dd></div>`).join('')}</dl>
  </div>
</section>
${e ? `<section class="sec wrap split card" id="employment" aria-labelledby="employment-h">
  <div class="side card-head"><h2 class="sec-h" id="employment-h">Employment outcomes</h2><p class="fine card-note">Class of ${release.employmentClass}</p>
    <p class="huge figure">${e.barRequired}<sup>%</sup></p><p class="cap">Bar-required jobs (FTLT). The ABA's count of full-time, long-term jobs that require bar admission: ${e.barText}.</p></div>
  <div>${bars(e)}</div>
</section>` : ''}
${m.scholarships ? aid(m) : ''}
${m.bar || m.rank ? `<div class="sec wrap halves">${m.bar ? barPassage(m.bar) : ''}${m.rank ? ranking(m.rank) : ''}</div>` : ''}
${gaps.length ? `<div class="wrap"><p class="note gaps"><strong>Not on record.</strong> Atlas Legis has no ${gaps.length > 1 ? gaps.slice(0, -1).join(', ') + ' or ' + gaps[gaps.length - 1] : gaps[0]} for this school. Missing figures are left out rather than estimated.</p></div>` : ''}
<!-- AL-SEO:SIMILAR -->
<section class="sec wrap card" id="similar" aria-labelledby="similar-h">
  <div class="sec-top card-head"><h2 class="sec-h" id="similar-h">Schools with similar medians</h2><p class="fine card-note">${YEAR} ABA 509</p></div>
  <div class="sims">${m.similar.map(s => `<a class="tile sim" href="/schools/${s.slug}/" ${evt('similar_school_click', { school: m.slug, target: s.slug })} data-rv><span class="sim-n" data-vt>${esc(s.name)}</span><span class="fine">${esc(s.city)}</span><span class="sim-v figure">LSAT ${s.lsat} <i></i> GPA ${s.gpa}</span></a>`).join('')}</div>
  <p class="fine sim-f">Closest median LSAT, then median GPA, to ${esc(m.name)} (LSAT ${a.lsat.p50} · GPA ${a.gpa.p50.toFixed(2)}). Compare every school's ${YEAR} and ${PREV} medians on the <a href="/medians/">${YEAR} Medians page</a>.</p>
</section>
<!-- /AL-SEO:SIMILAR -->
<div class="wrap"><p class="fine data-note">Data sourced from ABA Standard 509 Information Reports and ABA Employment Summary disclosures. Employment percentages use total graduating class as denominator, matching ABA reporting standards. <a href="/methodology.html">View methodology</a>${m.report ? ` or the <a href="${m.report}" target="_blank" rel="noopener">ABA 509 report (PDF)</a>` : ''}.</p></div>`;
  return layout({ url, title, description: m.description, ld: [ld, breadcrumbLd([['Home', '/'], ['Schools', '/schools/'], [m.name, url]])], styles: ['school'], body, bodyClass: 'p-school' });
}

/** A page in schools/ with no ABA data of its own (the JAG School). Stays out of search results. */
function minimal(p) {
  const url = `/schools/${p.slug}/`;
  const body = `<header class="field open school-open" id="overview">${p.art}<div class="wrap">
  ${crumbs([['Home', '/'], ['Schools', '/schools/'], [p.name]])}
  <h1 class="long" data-vt-name>${esc(p.name)}</h1>
  <p class="where">${icon('pin')}<span>${esc(p.place)}</span></p>
  ${p.report ? `<div class="acts"><a class="btn" href="${p.report}" target="_blank" rel="noopener">ABA 509 report${icon('out')}</a></div>` : ''}
</div></header>
<section class="sec wrap split"><div class="side"><h2 class="sec-h">${esc(p.heading)}</h2></div><div class="prose">${p.html}</div></section>`;
  return layout({ url, title: p.title, description: p.description, robots: 'noindex, follow', ld: p.ld, og: p.og, styles: ['school'], body, bodyClass: 'p-school' });
}

module.exports = { profile, minimal, parts: { evt, metric, range, bars, spread, barBody, rankMove, coord } };
