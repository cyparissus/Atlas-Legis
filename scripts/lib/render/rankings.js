/** rankings.js: the hub and the four ranking pages. Tables are written into the HTML. */
const { layout, esc, icon, crumbs, release, ROOT } = require('./layout.js');
const { terrain } = require('./terrain.js');
const fs = require('fs');
const path = require('path');
const META = JSON.parse(fs.readFileSync(path.join(ROOT, '_src', 'meta.json'), 'utf8'));

const TIER = { t14: 'T14', tier2: 'Tier 2', tier3: 'Tier 3' };
const TIER_N = { t14: 0, tier2: 1, tier3: 2 };
const one = (n, g) => parseFloat(((n / g) * 100).toFixed(1));
const usd = v => (v == null ? null : '$' + Math.round(v).toLocaleString('en-US'));
const signed = (v, k) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(k);

function rowsFor(kind, ctx) {
  const master = Object.values(ctx.json('data/master.json').schools);
  if (kind === 'biglaw' || kind === 'federal-clerkships') {
    return master.filter(s => s.employment && s.employment.graduates > 0).map(s => {
      const e = s.employment, g = e.graduates, bl = e.lawFirms ? (e.lawFirms.s500 || 0) + (e.lawFirms.biglaw || 0) : 0, // 251 or more attorneys
         fc = (e.clerkships && e.clerkships.federal) || 0, ac = (e.clerkships && e.clerkships.total) || 0;
      return { s, usn: s.rank, biglaw: one(bl, g), fedclerk: one(fc, g), biglawClerk: one(bl + fc, g), allClerk: one(ac, g), grads: g };
    });
  }
  if (kind === 'bar-passage') {
    return master.filter(s => s.barPassage && s.barPassage.schoolPassRate != null).map((s, i) => ({ s, usn: i, passRate: s.barPassage.schoolPassRate, stateAvg: s.barPassage.stateAvgPassRate, delta: s.barPassage.passDifference, takers: s.barPassage.firstTimeTakers }));
  }
  const slugOf = require('../aba.js').estimatorSlugs(), by = Object.fromEntries(master.map(s => [s.slug, s]));
  return Object.entries(ctx.json('data/scholarship_data.json').schools).map(([name, d]) => {
    const s = by[slugOf[name]]; if (!s) return null;
    const t = d.grants && d.grants.tiers, a = d.grants && d.grants.amounts;
    return { s, usn: s.rank, fullPct: t ? (t.full || 0) + (t.moreThanFull || 0) : null, anyPct: d.grants ? d.grants.percentReceiving : null, medianGrant: a ? a.p50 : null, tuition: (d.tuition && d.tuition.ftResident) ?? null, byCredit: !!(d.tuition && d.tuition.byCredit), need: !!d.needBased };
  }).filter(Boolean);
}

const PCT1 = v => (v == null ? null : v.toFixed(1) + '%'), PCT2 = v => (v == null ? null : v.toFixed(2) + '%');
const PAGES = {
  'bar-passage': {
    nav: 'Bar passage', main: 'delta', crop: [560, 120, 400, 210], rankNull: 999,
    h1: 'Bar passage against the <em>state average</em>',
    lede: "First-time bar passage rates for ABA-accredited law schools, ranked by how far each school exceeds or falls short of its state benchmark.",
    def: `<b>vs. state average</b> is the school's first-time pass rate minus the average for the same jurisdictions, in percentage points. Class of ${release.barClass}, first-time takers only.`,
    topLabel: 'points against the state average', top: r => signed(r.delta, 2),
    cols: [['passRate', 'Pass rate', PCT2, -999], ['stateAvg', 'State average', PCT2, -999], ['delta', 'vs. state average', v => (v == null ? null : signed(v, 2) + '%'), -999], ['takers', 'Takers', v => (v == null ? null : v.toLocaleString('en-US')), 0]],
    strip: { title: 'Distance from the state average', fmt: v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v), step: 1, tick: 10, zero: 'State average', unit: 'percentage points' },
    stamp: `Class of ${release.barClass}`, filter: ['delta-filter', 'Against average', [['all', 'All schools'], ['above', 'Above average'], ['below', 'Below average']]],
    about: ['The benchmark behind the ranking', `<p>Most ranking sites report raw bar passage percentages, but a 75% pass rate means something very different in a state where the average is 65% than in one where it is 85%. <strong>Atlas Legis shows each school's pass rate relative to its own state's average</strong>, which separates schools whose graduates outperform their peers from schools that benefit from easier state bars.</p>
<p>A school with a <strong>+15% delta</strong> is sending graduates into the bar exam significantly better prepared than their peers. A school at <strong>−12%</strong> is a signal worth investigating before you enroll. This comparison is derived directly from ABA 509 Required Disclosures for the Class of ${release.barClass}, the most recent year available.</p>
<div class="note"><p><strong>About state averages.</strong> State bar passage averages include all first-time takers from all schools, not just ABA-accredited graduates. A school's delta reflects performance relative to that broader pool. Some states have historically higher or lower pass rates, which is why the relative comparison matters more than the raw number alone.</p></div>
<div class="note"><p><strong>Data source.</strong> ABA First-Time Bar Passage Reports, Class of ${release.barClass}. Schools with fewer than 10 first-time takers may show higher variance. Always verify directly with the school.</p></div>`],
  },
  biglaw: {
    nav: 'BigLaw', main: 'biglaw', crop: [740, 100, 260, 137], rankNull: 999,
    h1: 'Best schools for <em>BigLaw</em>',
    lede: `Law schools ranked by the percentage of graduates placed at large firms (251+ attorneys). ABA Class of ${release.employmentClass}.`,
    def: `<b>BigLaw</b> is graduates at firms with 251 or more attorneys divided by all graduates, including those whose status is unknown. Class of ${release.employmentClass}.`,
    topLabel: 'of graduates in BigLaw', top: r => PCT1(r.biglaw),
    cols: [['biglaw', 'BigLaw', PCT1, -1], ['fedclerk', 'Federal clerkship', PCT1, -1], ['biglawClerk', 'BigLaw + clerk', PCT1, -1], ['grads', 'Graduates', v => (v == null ? null : v.toLocaleString('en-US')), 0]],
    strip: { title: 'Share of graduates in BigLaw', fmt: v => v + '%', step: 1, tick: 10, unit: 'percent of graduates' },
    stamp: `Class of ${release.employmentClass}`,
    about: ['What the numbers mean', `<p><strong>BigLaw %</strong> is the percentage of all graduates (not just employed graduates) who secured positions at firms with 251 or more attorneys, the industry threshold for what is typically called "BigLaw." It uses total graduates as the denominator, not just those whose status is known, which produces a more honest figure than most published rankings.</p>
<p><strong>Federal clerkship %</strong> measures graduates placed in federal judicial clerkships: Article III courts, bankruptcy courts, and other federal tribunals. Combined with BigLaw, this metric ("BigLaw + clerk") is often used to gauge elite outcome positioning.</p>
<p>All data comes directly from ABA Employment Summary Reports for the Class of ${release.employmentClass}, the most recent year available.</p>
<div class="note"><p><strong>BigLaw is not the only path.</strong> Schools with lower BigLaw rates may have strong government, clerkship, or public interest pipelines. The map shows the full employment picture, including firm size distribution, for any school. <a href="/map/">Open the map</a></p></div>`],
  },
  'federal-clerkships': {
    nav: 'Federal clerkships', main: 'fedclerk', key: 'federal', crop: [330, 130, 420, 221], rankNull: 999,
    h1: 'Best schools for <em>federal clerkships</em>',
    lede: `Law schools ranked by federal judicial clerkship placement, one of the most competitive outcomes in law. All clerkships are shown alongside. ABA Class of ${release.employmentClass}.`,
    def: `<b>Federal clerkship</b> is graduates clerking in federal courts divided by all graduates. <b>All clerkships</b> adds state, local, tribal and international. Class of ${release.employmentClass}.`,
    topLabel: 'of graduates in federal clerkships', top: r => PCT1(r.fedclerk),
    cols: [['fedclerk', 'Federal clerkship', PCT1, -1, 'federal'], ['allClerk', 'All clerkships', PCT1, -1], ['biglaw', 'BigLaw', PCT1, -1], ['grads', 'Graduates', v => (v == null ? null : v.toLocaleString('en-US')), 0]],
    strip: { title: 'Share of graduates in federal clerkships', fmt: v => v + '%', step: 1, tick: 5, unit: 'percent of graduates' },
    stamp: `Class of ${release.employmentClass}`,
    about: ['One of the most competitive outcomes in law', `<p>A federal judicial clerkship, working directly for a judge in an Article III court, the U.S. Court of Federal Claims, bankruptcy courts, or other federal tribunals, is among the most sought-after early-career positions in law. Clerks gain legal writing experience, judicial insight, and a credential that opens doors throughout legal careers.</p>
<p><strong>Federal clerkship %</strong> is computed as federal clerkship placements divided by total graduates, the same denominator used across all Atlas Legis employment metrics. <strong>All clerkships %</strong> adds state, local, tribal, and international clerkships to the total. The gap between these two figures reflects a school's state-level clerkship pipeline, which can be particularly relevant for students interested in state appellate careers.</p>
<div class="note"><p><strong>Small classes.</strong> Schools with fewer than 50 graduates may show disproportionately high or low clerkship rates due to small sample sizes. A single clerkship in a 30-person class represents over 3%. View individual school profiles for full employment context. <a href="/schools/">Browse all school profiles</a></p></div>`],
  },
  scholarships: {
    nav: 'Scholarships', main: 'fullPct', crop: [0, 130, 360, 189], rankNull: 999,
    h1: 'Most <em>generous</em> law schools',
    lede: 'Law schools ranked by scholarship generosity: the percentage of full-time students who receive grants covering full tuition or more. Median grant amounts and total aid reach are included.',
    def: `<b>Full tuition or more</b> is the share of full-time students whose grants cover at least 100% of tuition. ${release.year} ABA 509 reports, ${release.academicYear} grants. Tuition marked * is calculated from a price per credit, the only price the school reports. <a href="/sources.html#aba-509">How</a>`,
    topLabel: 'receive full tuition or more', top: r => PCT1(r.fullPct),
    cols: [['fullPct', 'Full tuition or more', PCT1, -1], ['anyPct', 'Any aid', PCT1, -1], ['medianGrant', 'Median grant a year', usd, -1], ['tuition', 'Resident tuition', usd, 999999]],
    strip: { title: 'Share of students with full tuition or more', fmt: v => v + '%', step: 2, tick: 20, unit: 'percent of full-time students' },
    stamp: `ABA 509, ${release.year}`, filter: ['need-filter', 'Aid type', [['all', 'All schools'], ['merit', 'Merit-based only'], ['need', 'Need-based only']]],
    about: ['Beyond the median grant', `<p>Most scholarship comparisons stop at the median grant amount, but that figure alone is misleading. A $20,000 median grant from a school where 95% of students receive aid tells a very different story than the same number from a school where only 40% receive anything.</p>
<p><strong>Full tuition or more</strong> measures the share of full-time students receiving grants that cover 100% or more of resident tuition (including stipends). This is the most meaningful measure of scholarship generosity: it tells you how realistic a "full ride" actually is at any given school.</p>
<p>Data is drawn from the ${release.year} ABA 509 Required Disclosures (grants for the ${release.academicYear} academic year, tuition for ${release.tuitionYear}). Schools where aid is exclusively need-based (Harvard, Yale, Stanford) are tagged separately.</p>
<div class="note"><p><strong>Check for conditional scholarships.</strong> Some schools offer generous initial awards with GPA retention requirements. Losing a scholarship mid-enrollment can dramatically change your total cost, so always verify the terms before committing. <a href="/scholarship-estimator/">Try the scholarship estimator</a></p></div>`],
  },
};
const ORDER = ['bar-passage', 'biglaw', 'federal-clerkships', 'scholarships'];

const tabs = cur => `<nav class="subnav" aria-label="Rankings"><div class="wrap subnav-in"><a href="/rankings/"${cur ? '' : ' aria-current="page"'}>All rankings</a>${ORDER.map(k => `<a href="/rankings/${k}/"${k === cur ? ' aria-current="page"' : ''}>${PAGES[k].nav}</a>`).join('')}</div></nav>`;

// Every school as one dot, stacked where values repeat.
function stripPlot(rows, p, w = 1000, small = false) {
  const st = p.strip, vals = rows.filter(r => !r.need && r[p.main] != null).map(r => ({ v: r[p.main], s: r.s })), bins = new Map();
  vals.sort((a, b) => a.v - b.v).forEach(x => { const b = Math.round(x.v / st.step); (bins.get(b) || bins.set(b, []).get(b)).push(x); });
  const lo = Math.min(...bins.keys()), hi = Math.max(...bins.keys()), n = hi - lo + 1, tall = Math.max(...[...bins.values()].map(b => b.length));
  // The largest dot that keeps the tallest pile inside the plot; wide bins hold several columns.
  const cell = w / n, maxH = small ? 150 : 200;
  let r = small ? 4.6 : 6, g, across;
  for (; ; r -= .1) { g = r * 2.3; across = Math.max(1, Math.floor((cell * .92) / g)); if (Math.ceil(tall / across) * g <= maxH || r < 1.6) break; }
  r = Math.min(r, cell * .42);
  const H = Math.ceil(tall / across) * g + r;
  const x = b => (b - lo + .5) * cell, sorted = vals.map(d => d.v), med = sorted.length % 2 ? sorted[sorted.length >> 1] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  const dots = [...bins].map(([b, list]) => list.map((d, i) => `<circle cx="${+(x(b) + ((i % across) - (Math.min(across, list.length) - 1) / 2) * g).toFixed(1)}" cy="${+(H - r - Math.floor(i / across) * g).toFixed(1)}" r="${+r.toFixed(1)}"/>`).join('')).join('');
  const ticks = []; for (let v = Math.ceil((lo * st.step) / st.tick) * st.tick; v <= hi * st.step + 1e-9; v += st.tick) ticks.push(v);
  const px = v => +(((v / st.step - lo + .5) * cell / w) * 100).toFixed(2);
  return { med, html: `<div class="dots"><svg viewBox="0 0 ${w} ${+H.toFixed(0)}" aria-hidden="true">${dots}</svg><div class="dots-x">${ticks.map(v => `<span style="left:${px(v)}%">${st.fmt(v)}</span>`).join('')}</div>${small ? '' : `<span class="dots-m" style="left:${px(st.zero ? 0 : med)}%"><b>${st.zero || `Median ${st.fmt(+med.toFixed(1))}`}</b></span>`}</div>`, n: vals.length };
}

function rankingPage(kind, ctx) {
  const p = PAGES[kind], url = `/rankings/${kind}/`, rows = rowsFor(kind, ctx).map((r, i) => ({ ...r, i }));
  const mainNull = p.cols.find(c => c[0] === p.main)[3];
  const sorted = [...rows].sort((a, b) => (b[p.main] ?? mainNull) - (a[p.main] ?? mainNull));
  const top = sorted.filter(r => !r.need).slice(0, 3), plot = stripPlot(rows, p);
  const max = Math.max(...rows.filter(r => !r.need).map(r => Math.abs(r[p.main] ?? 0)));
  const cell = (r, [k, label, fmt, nul]) => {
    const v = r[k], t = fmt(v), attrs = `data-v="${v ?? nul}" data-l="${esc(label)}"`;
    if (k !== p.main) return `<td class="r" ${attrs}>${t != null && k === 'tuition' && r.byCredit ? t + '<span title="Calculated from the price per credit">*</span>' : t ?? '<span class="flat">Not reported</span>'}</td>`;
    if (r.need) return `<td class="lead" ${attrs}><span class="flat">Need-based</span></td>`;
    if (kind === 'bar-passage') return `<td class="lead" ${attrs}><span class="cellbar div"><span class="track"><i class="${v < 0 ? 'neg' : ''}" style="--v:${+(Math.abs(v) / max).toFixed(3)}"></i></span><b class="${v > .5 ? 'up' : v < -.5 ? 'down' : 'flat'}">${t}</b></span></td>`;
    return `<td class="lead" ${attrs}><span class="cellbar"><span class="track"><i style="--v:${+((v || 0) / max).toFixed(3)}"></i></span><b>${t ?? '–'}</b></span></td>`;
  };
  const tr = (r, n) => `<tr data-i="${r.i}" data-q="${esc((r.s.name + '|' + r.s.city).toLowerCase())}" data-tier="${r.s.tier}"${r.need ? ' data-need="1"' : ''}${kind === 'bar-passage' ? ` data-delta="${r.delta > 0 ? 'above' : r.delta < 0 ? 'below' : ''}"` : ''}>
<td class="pos" data-v="${r.usn ?? 999}">${n + 1}</td><td data-v="${esc(r.s.name)}"><a class="sch" href="/schools/${r.s.slug}/"><span data-vt>${esc(r.s.name)}</span></a><span class="sub">${esc(r.s.city)}</span></td><td class="tier" data-v="${TIER_N[r.s.tier]}">${TIER[r.s.tier]}</td>${p.cols.map(c => cell(r, c)).join('')}</tr>`;
  const th = (col, label, cls = '', first = 'desc', on = false, aria = '') => `<th scope="col" data-col="${col}" data-first="${first}" class="${cls}"${on ? ' aria-sort="descending"' : ''}><button class="sort" type="button"${aria ? ` aria-label="${aria}"` : ''}>${label}</button></th>`;
  const sel = (id, label, opts) => `<label class="ctl"><span class="vh">${label}</span><select class="sel" id="${id}" aria-label="${label}">${opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
  const body = `<header class="field open rank-open">${terrain(p.crop, { k: 1, from: .12, to: .5 })}<div class="wrap">
  ${crumbs([['Home', '/'], ['Rankings', '/rankings/'], [p.nav]])}<h1>${p.h1}</h1><p class="lede">${p.lede}</p></div></header>
${tabs(kind)}
<section class="wrap top3" aria-label="First three schools">${top.map((r, i) => `<a href="/schools/${r.s.slug}/" class="t3"><span class="t3-n">${i + 1}</span><b class="figure">${p.top(r)}</b><span class="t3-s" data-vt>${esc(r.s.name)}</span><span class="fine">${esc(r.s.city)}</span></a>`).join('')}</section>
<section class="wrap spread" aria-labelledby="spread-h"><div class="spread-h"><h2 id="spread-h">${p.strip.title}</h2><p class="fine">Each dot is one school, ${plot.n} in all. Horizontal scale in ${p.strip.unit}.</p></div><div data-rv>${plot.html}</div></section>
<section class="wrap rank-t" aria-labelledby="table-h"><h2 class="vh" id="table-h">Full table</h2>
<p class="def">${p.def}</p>
<div class="tools"><div class="search">${icon('search')}<input class="inp" type="search" id="search-input" placeholder="School name or city" aria-label="Search schools" autocomplete="off" /></div>${sel('tier-filter', 'Tier', [['all', 'All tiers'], ['t14', 'T14'], ['tier2', 'Tier 2 (#15–50)'], ['tier3', 'Tier 3 (#51+)']])}${p.filter ? sel(...p.filter) : ''}<p class="count" role="status"><b id="result-count">${rows.length}</b> schools</p>
<label class="ctl phone-sort"><span class="vh">Sort by</span><select class="sel" id="phone-sort" aria-label="Sort by">${p.cols.map(c => `<option value="${c[4] || c[0]}"${c[0] === p.main ? ' selected' : ''}>Sort: ${c[1]}</option>`).join('')}<option value="name">Sort: School name</option></select></label></div>
<div class="tbl-wrap"><table class="tbl rows" data-sortable data-col="${p.key || p.main}"><caption class="vh">${esc(p.nav)} by law school, ${p.stamp}</caption><thead><tr>${th('rank', '#', 'pos', 'desc', false, 'Sort by U.S. News rank')}${th('name', 'School', '', 'asc')}${th('tier', 'Tier')}${p.cols.map(c => th(c[4] || c[0], c[1], c[0] === p.main ? 'lead' : 'r', c[0] === 'tuition' ? 'asc' : 'desc', c[0] === p.main)).join('')}</tr></thead>
<tbody id="results-body">${sorted.map(tr).join('\n')}</tbody></table></div><p class="empty" id="empty" hidden>No schools match your filters.</p></section>
<section class="sec wrap split"><div class="side"><h2 class="sec-h">${p.about[0]}</h2></div><div class="prose">${p.about[1]}</div></section>
<section class="wrap next" aria-label="Other rankings">${ORDER.filter(k => k !== kind).map(k => `<a class="tile" href="/rankings/${k}/"><span class="big">${PAGES[k].nav}</span>${icon('arrow', 'go')}</a>`).join('')}</section>`;
  const m = META[url];
  return layout({ url, ...m, styles: ['browse'], scripts: ['table'], body, bodyClass: 'p-rank', footNote: 'Data from ABA Required Disclosures. For informational purposes only.' });
}

function hub(ctx) {
  const url = '/rankings/', m = META[url];
  const cards = {
    'bar-passage': ['Bar passage vs. state average', "Every ABA school's first-time bar passage rate ranked against its own state's benchmark. It identifies the schools that outperform their local bar, and those that fall short."],
    biglaw: ['Best schools for BigLaw', 'Schools ranked by percentage of graduates placed at large firms (251+ attorneys), with BigLaw and federal clerkships combined, and total graduate counts.'],
    'federal-clerkships': ['Best schools for federal clerkships', 'Schools ranked by federal judicial clerkship placement rate, with federal broken out separately from state, local, tribal, and international clerkships.'],
    scholarships: ['Most generous law schools', 'Schools ranked by the share of full-time students receiving full tuition or more, a more telling measure of generosity than median grant dollar amounts.'],
  };
  const body = `<header class="field open">${terrain([600, 90, 400, 211], { k: 1, from: .12, to: .55 })}<div class="wrap">${crumbs([['Home', '/'], ['Rankings']])}
  <h1>Rankings built from <em>raw data</em></h1><p class="lede">Ranking tables derived directly from ABA 509 disclosures and Employment Summary Reports, not from U.S. News methodology or aggregated estimates. Every metric is defined, sourced, and sortable.</p></div></header>
${tabs(null)}
<section class="wrap hub">${ORDER.map(k => { const p = PAGES[k], rows = rowsFor(k, ctx), nul = p.cols.find(c => c[0] === p.main)[3], best = [...rows].filter(r => !r.need).sort((a, b) => (b[p.main] ?? nul) - (a[p.main] ?? nul))[0]; return `<article class="hub-r" data-rv><div><h2><a href="/rankings/${k}/">${cards[k][0]}</a></h2><p>${cards[k][1]}</p><p class="fine">First: <a href="/schools/${best.s.slug}/">${esc(best.s.name)}</a>, ${p.top(best)}. ${p.stamp}.</p><a class="btn line" href="/rankings/${k}/" aria-label="View ranking: ${esc(cards[k][0])}">View ranking${icon('arrow', 'go')}</a></div><div class="hub-p"><p class="fine">${p.strip.title}</p>${stripPlot(rows, p, 620, true).html}</div></article>`; }).join('')}</section>
<section class="sec wrap split"><div class="side"><h2 class="sec-h">How these are made</h2></div><dl class="defs">
<div><dt>Directly from ABA disclosures</dt><dd>Every number here originates from ABA 509 Required Disclosure Reports and ABA Employment Summary Reports, the official filings all accredited law schools submit annually. No U.S. News methodology, no scraped aggregations, no synthetic composites.</dd></div>
<div><dt>All 197 ABA-accredited schools</dt><dd>Rankings draw on every ABA-accredited law school in the United States, not a curated subset. A school is absent from a table only when it has not reported that figure. Tier 3 schools receive the same data depth as T14 schools, and filters let you narrow by tier.</dd></div>
<div><dt>Defined, not hidden</dt><dd>Each ranking page explains what is being measured, how percentages are computed, and what the denominator is. Bar passage uses first-time takers. Employment uses total graduates.</dd></div>
<div><dt>Class of ${release.employmentClass} employment, ${release.barClass} bar passage</dt><dd>Employment rankings reflect ABA Class of ${release.employmentClass} outcome data. Bar passage reflects first-time taker results from the Class of ${release.barClass}. Scholarship data comes from the ${release.year} ABA 509 reports.</dd></div>
</dl></section>`;
  return layout({ url, ...m, styles: ['browse'], body, bodyClass: 'p-rank', footNote: 'Data from ABA Required Disclosures. For informational purposes only.' });
}

module.exports = ctx => ({ 'rankings/index.html': hub(ctx), ...Object.fromEntries(ORDER.map(k => [`rankings/${k}/index.html`, rankingPage(k, ctx)])) });
module.exports.rowsFor = rowsFor;
