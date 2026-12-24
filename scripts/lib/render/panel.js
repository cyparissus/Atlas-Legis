/**
 * panel.js: one school as the map shows it. The side panel is built from the same model and
 * the same chart parts as the school's profile, so the two cannot disagree. Written to
 * data/panels/<slug>.json as { html, cmp }: the panel body, and the figures the comparison
 * lines up, each as [number, text] with null where a school has not reported one.
 */
const { esc, icon, release } = require('./layout.js');
const { lineChart } = require('./charts.js');
const { parts } = require('./profile.js');
const { mapDetail, money } = require('../profile-model.js');
const { evt, metric, range, bars, spread, barBody, rankMove } = parts;
const YEAR = release.year, NR = 'Not reported';

const facts = rows => `<dl class="facts">${rows.filter(Boolean).map(([k, v, n]) => `<div><dt>${k}${n ? `<small>${n}</small>` : ''}</dt><dd class="figure">${v != null ? esc(v) : NR}</dd></div>`).join('')}</dl>`;
const sec = (id, title, note, body) => `<section class="p-sec" id="p-${id}" aria-labelledby="p-${id}-h"><div class="p-sec-h"><h3 id="p-${id}-h" tabindex="-1">${title}</h3>${note ? `<p class="fine">${note}</p>` : ''}</div>${body}</section>`;

// Grants run from the 25th to the 75th percentile on a scale that starts at zero.
function grantRange(g) {
  if (g.p50 == null) return '';
  const top = Math.max(20000, Math.ceil(g.p75 / 10000) * 10000), at = v => `${+(100 * v / top).toFixed(2)}%`;
  return `<div class="rng"><div class="rng-h"><h4>Annual grant, full-time</h4><p class="figure"><span>${money(g.p25)}</span> <b>${money(g.p50)}</b> <span>${money(g.p75)}</span></p></div>
  <div class="rng-t" role="img" aria-label="Annual grant: 25th percentile ${money(g.p25)}, median ${money(g.p50)}, 75th percentile ${money(g.p75)}"><i class="band" style="left:${at(g.p25)};width:${at(g.p75 - g.p25)}"></i><i class="mark" style="left:${at(g.p50)}"></i></div>
  <div class="rng-s" aria-hidden="true"><span>$0</span><span>${money(top)}</span></div></div>`;
}

const bar = (label, pct, text, top) => `<li class="bar-item"><span class="bar-l">${label}</span><span class="track"><i style="--v:${+(pct / top).toFixed(4)}"></i></span><b class="figure">${text}</b></li>`;
function sizes(j) {
  const top = Math.max(10, Math.ceil(Math.max(...j.sizes.map(s => s.pct)) / 10) * 10);
  return `<h4 class="p-h4">Law firm jobs by firm size</h4><ul class="bars tight" role="list" data-rv>${j.sizes.map(s => bar(s.label, s.pct, s.pct + '%', top)).join('')}</ul><p class="fine">Share of the ${j.firms} graduates at law firms. Bars are drawn to ${top}%.</p>`;
}
function places(j, g) {
  if (!j.states.length) return '';
  const top = Math.max(...j.states.map(s => s.pct), 1), rows = [...j.states.map(s => bar(esc(s.name), s.pct, String(s.n), top)), j.foreign ? bar('Outside the U.S.', 100 * j.foreign / g, String(j.foreign), top) : ''];
  return `<h4 class="p-h4">Where graduates work</h4><ul class="bars tight" role="list" data-rv>${rows.join('')}</ul><p class="fine">Graduates in the three states that employ the most${j.foreign ? ', and abroad' : ''}.</p>`;
}

// The range bars mark a visitor's own score; the map fills it in from these.
const you = (html, key, r) => html.replace('<div class="rng">', `<div class="rng" data-you="${key}" data-lo="${r.scale[0]}" data-hi="${r.scale[1]}">`).replace(/<(\/?)h3>/g, '<$1h4>');

module.exports = function panel(m, regionOf) {
  const a = m.admissions, e = m.employment, d = mapDetail(m.slug), j = d.jobs, s = m.scholarships, t = m.trend, C = `Class of ${release.employmentClass}`;
  const awarded = s ? +(100 * s.receiving / s.total).toFixed(1) : null, full = s ? +(100 * (s.rows[3].n + s.rows[4].n) / s.total).toFixed(1) : null, cond = d.conditional;
  const condText = !cond ? 'None reported' : cond.given === 0 ? 'No students held one' : `${cond.pct}% (${cond.cut} of ${cond.given})`;
  const lsat = t && lineChart({ title: 'Median LSAT', dec: 0, years: t.years, values: t.lsat, steps: [2, 5, 10], max: 180 }), gpa = t && lineChart({ title: 'Median GPA', dec: 2, years: t.years, values: t.gpa, shape: t.gpaShape, steps: [.1, .2, .5], max: 4.33 });
  const jumps = [['admissions', 'Admissions'], ['cost', 'Cost and aid'], e && ['jobs', 'Jobs'], m.bar && ['bar', 'Bar passage'], m.rank && ['rank', 'Ranking']].filter(Boolean);

  const html = `<dl class="stats">${m.metrics.map(metric).join('')}${e ? metric({ label: 'Bar-required jobs', value: String(e.barRequired), sup: '%', dir: 'flat', badge: C, sub: `${e.barCount} of ${e.graduates}` }) : ''}</dl>
<nav class="p-jump" aria-label="Sections of this panel">${jumps.map(([id, n]) => `<a href="#p-${id}">${n}</a>`).join('')}</nav>
${sec('admissions', 'Admissions', `Class of ${YEAR}, ABA 509. Each bar runs from the 25th to the 75th percentile and the line marks the median.`, `${you(range(a.lsat), 'lsat', a.lsat)}${you(range(a.gpa), 'gpa', a.gpa)}
${facts([['Acceptance rate', a.acceptRate != null ? a.acceptRate + '%' : null], ['1L class size', a.classSize], ['Application deadline', a.deadline], ['Application fee', a.fee]])}
${t ? `<div class="lc-2">${(lsat + (gpa || '')).replace(/<(\/?)h3>/g, '<$1h4>')}</div>${t.current ? '' : `<p class="fine">This record ends in ${t.years[t.n - 1]}. The ${YEAR} medians are above.</p>`}` : ''}`)}
${sec('cost', 'Cost and aid', `${release.tuitionYear} tuition. Grants are what full-time students received, before any change after the first year.`, `${facts([['Full-time tuition', a.tuition, a.tuitionNote || (d.tuitionOut ? '' : 'Per year')], ['Median grant', d.grant.p50 != null ? money(d.grant.p50) : null], ['Conditional scholarships reduced', condText, 'Lost or cut for falling below a set GPA']])}
${grantRange(d.grant)}${s ? `<h4 class="p-h4">Scholarship distribution</h4>${spread(s)}` : ''}
<div class="acts-row"><a class="btn" id="s-estimate" href="/scholarship-estimator/?school=${m.slug}" ${evt('estimator_cta_click', { cta_location: 'map_panel', school: m.slug })}>Estimate your scholarship here${icon('arrow', 'go')}</a><a class="btn line" href="/debt-planner/?school=${m.slug}" ${evt('debt_planner_cta_click', { cta_location: 'map_panel', school: m.slug })}>Plan your debt here</a></div>`)}
${e ? sec('jobs', 'Employment outcomes', C, `<p class="huge figure">${e.barRequired}<sup>%</sup></p><p class="cap">Bar-required jobs (FTLT). The ABA's count of full-time, long-term jobs that require bar admission: ${e.barText}.</p>
${facts([['Employed full-time, long-term', `${j.ftlt.pct}%`, `${j.ftlt.n} of ${e.graduates} graduates, in any kind of job. The ABA's count.`]])}
<h4 class="p-h4">Where graduates went</h4>${bars(e)}${j.firms ? sizes(j) : ''}${places(j, e.graduates)}`) : sec('jobs', 'Employment outcomes', '', '<p class="note">No employment report yet. The ABA has not published graduate outcomes for this school.</p>')}
${m.bar ? sec('bar', 'First-time bar passage', `Class of ${release.barClass}`, barBody(m.bar)) : ''}
${m.rank ? sec('rank', 'U.S. News ranking', `${release.usnews} overall rank`, `<p class="huge figure">${esc(m.rank.now)}</p>${rankMove(m.rank)}`) : ''}
<p class="fine p-src">Data from the school's ABA Standard 509 report and ABA Employment Summary. Employment shares use the whole graduating class.${m.report ? ` <a href="${m.report}" target="_blank" rel="noopener">ABA 509 report (PDF)</a>.` : ''} <a href="/methodology.html">Methodology</a>.</p>`;

  const P = v => (v == null ? null : [v, v + '%']), N = v => (v == null ? null : [v, String(v)]), M = (v, star) => (v == null ? null : [v, money(v) + (star ? '*' : '')]), b = i => (e ? P(e.bars[i].pct) : null), sub = i => (e ? P(e.bars[i].subPct) : null);
  const cmp = {
    lsat: [a.lsat.p25, a.lsat.p50, a.lsat.p75], gpa: [a.gpa.p25, a.gpa.p50, a.gpa.p75], accept: P(a.acceptRate), size: N(a.classSize), rank: m.rank ? [null, m.rank.now] : null,
    tuition: M(d.tuition, d.byCredit), tuitionOut: M(d.tuitionOut, d.byCredit), grant: d.grant.p50 != null ? [d.grant.p25, d.grant.p50, d.grant.p75] : null, awarded: P(awarded), full: P(full), cond: cond && cond.given ? [cond.pct, condText] : [null, condText],
    grads: e ? N(e.graduates) : null, barReq: e ? P(e.barRequired) : null, ftlt: j ? P(j.ftlt.pct) : null, big: sub(0), fed: sub(5), bigFed: j ? P(j.bigFed) : null, firms: b(0), clerk: b(5), gov: b(1), pi: b(4), biz: b(2), jda: b(3), edu: b(7), seek: b(6),
    barRate: m.bar ? P(m.bar.rate) : null, barAvg: m.bar ? P(m.bar.avg) : null, barDiff: m.bar ? [m.bar.diff, `${m.bar.diff > 0 ? '+' : ''}${String(m.bar.diff).replace('-', '−')} pts`] : null, takers: m.bar ? N(m.bar.takers) : null,
  };
  return { url: m.url || null, html: html.replace(/\n\s*/g, '\n').replace(/<!--[\s\S]*?-->/g, ''), cmp };
};
