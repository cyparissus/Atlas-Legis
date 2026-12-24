/** medians.js: the yearly medians page. All schools are in the HTML. */
const { layout, esc, icon, crumbs, breadcrumbLd, release, SITE } = require('./layout.js');
const { terrain } = require('./terrain.js');
const Y = release.year, P = release.prev;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const long = iso => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
const sgn = (d, k) => (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d).toFixed(k);

module.exports = ctx => {
  const rows = Object.values(ctx.models).map(m => ({ slug: m.slug, name: m.dataName, l: m.admissions.lsat, g: m.admissions.gpa, size: m.admissions.classSize, pdf: m.report,
    dl: m.admissions.lsat.prev ? m.admissions.lsat.prev.change : null, dg: m.admissions.gpa.prev ? m.admissions.gpa.prev.change : null })).sort((a, b) => a.name.localeCompare(b.name));
  const N = rows.length, tally = k => ({ up: rows.filter(r => r[k] > 0).length, down: rows.filter(r => r[k] < 0).length, flat: rows.filter(r => r[k] === 0).length });
  const T = { dl: tally('dl'), dg: tally('dg') }, rel = long(release.released);
  const desc = `Official ${Y} ABA 509 LSAT and GPA medians for all ${N} ABA-accredited law schools, with each school's change from ${P}.`;
  const ld = [[{ '@context': 'https://schema.org', '@type': 'Dataset', name: `${Y} Law School LSAT & GPA Medians (ABA 509)`, description: desc, url: SITE + '/medians/', dateModified: release.released,
    creator: { '@type': 'Organization', name: 'Atlas Legis', url: SITE + '/' }, isBasedOn: ['https://www.abarequireddisclosures.org'],
    variableMeasured: ['LSAT 25th percentile', 'LSAT median', 'LSAT 75th percentile', 'GPA 25th percentile', 'GPA median', 'GPA 75th percentile', 'First-year class size'], isAccessibleForFree: true },
  breadcrumbLd([['Home', '/'], [`${Y} Medians`, '/medians/']])]];
  const split = (t, name) => `<div class="ud" data-rv><h3>${name}</h3><div class="ud-b" role="img" aria-label="${name}: ${t.up} schools up, ${t.flat} unchanged, ${t.down} down"><i class="u" style="flex-grow:${t.up}"></i><i class="f" style="flex-grow:${t.flat}"></i><i class="n" style="flex-grow:${t.down}"></i></div>
  <dl class="ud-k"><div><dt>Up</dt><dd class="figure">${t.up}</dd></div><div><dt>Unchanged</dt><dd class="figure">${t.flat}</dd></div><div><dt>Down</dt><dd class="figure">${t.down}</dd></div></dl></div>`;
  // Largest moves, with every school tied at the cutoff counted rather than dropped silently.
  const movers = (key, m, dir, k, title) => {
    const list = rows.filter(r => r[key] != null && r[key] * dir > 0).sort((a, b) => dir * (b[key] - a[key]) || a.name.localeCompare(b.name));
    const top = list.slice(0, 5), cut = top.length ? top[top.length - 1][key] : 0, tied = list.slice(5).filter(r => r[key] === cut).length;
    return `<div class="mv"><h3>${title}</h3><ol role="list">${top.map(r => `<li><a href="/schools/${r.slug}/"><span>${esc(r.name)}</span><span class="figure mv-v">${r[m].prev.p50.toFixed(k)} <span aria-hidden="true">→</span><span class="vh"> to </span> ${r[m].p50.toFixed(k)}</span><b class="figure ${dir > 0 ? 'up' : 'down'}">${sgn(r[key], k)}</b></a></li>`).join('')}</ol>${tied ? `<p class="fine">${tied} more ${tied === 1 ? 'school' : 'schools'} tied at ${sgn(cut, k)}.</p>` : ''}</div>`;
  };
  const delta = (d, prev, k) => (d == null ? '<span class="flat">New</span>' : `<span class="${d > 0 ? 'up' : d < 0 ? 'down' : 'flat'}" title="${P} median (ABA 509): ${prev.toFixed(k)}">${sgn(d, k)}</span>`);
  const tri = (r, k) => `<span class="pc">${r.p25.toFixed(k)}</span><strong>${r.p50.toFixed(k)}</strong><span class="pc">${r.p75.toFixed(k)}</span>`;
  const tr = (r, i) => `<tr data-i="${i}" data-name="${esc(r.name.toLowerCase())}" data-dl="${r.dl ?? ''}" data-dg="${r.dg ?? ''}" data-l="${r.l.p50}" data-g="${r.g.p50}"><td class="school"><a class="sch" href="/schools/${r.slug}/"><span data-vt>${esc(r.name)}</span></a></td><td class="tri" data-l="LSAT ${Y}">${tri(r.l, 0)}</td><td class="r dl" data-l="Change">${delta(r.dl, r.l.prev && r.l.prev.p50, 0)}</td><td class="tri" data-l="GPA ${Y}">${tri(r.g, 2)}</td><td class="r dg" data-l="Change">${delta(r.dg, r.g.prev && r.g.prev.p50, 2)}</td><td class="r" data-l="1L class">${r.size ?? 'Not reported'}</td><td class="src">${r.pdf ? `<a href="${r.pdf}">ABA 509 (PDF)</a>` : 'ABA 509'}</td></tr>`;

  const body = `<header class="field open">${terrain([540, 60, 460, 243], { k: 1, from: .12, to: .55 })}<div class="wrap">${crumbs([['Home', '/'], [`${Y} medians`]])}
  <h1>The ${Y} medians, <em>officially reported</em></h1><p class="lede">The ABA has released its ${Y} Standard 509 reports. All ${N} ABA-accredited law schools are listed below with their official Fall ${Y} LSAT and GPA percentiles and how their medians moved from ${P}.</p>
  <p class="stamp">Fall ${Y} entering class. ABA 509, released ${rel}.</p></div></header>
<section class="wrap sec" id="overview" aria-labelledby="ov-h"><h2 class="sec-h" id="ov-h">${T.dl.up > N / 2 && T.dg.up > N / 2 ? 'Most medians rose this year' : 'How medians moved'}</h2>
<p class="sec-intro">Each fall, every ABA-accredited law school reports its entering class to the ABA, which publishes the figures in its Standard 509 Information Reports. These are the ${Y} numbers, with each school's change from ${P}.</p>
<div class="uds">${split(T.dl, 'Median LSAT')}${split(T.dg, 'Median GPA')}</div>
<div class="mvs">${movers('dl', 'l', 1, 0, 'Largest LSAT increases')}${movers('dl', 'l', -1, 0, 'Largest LSAT decreases')}${movers('dg', 'g', 1, 2, 'Largest GPA increases')}${movers('dg', 'g', -1, 2, 'Largest GPA decreases')}</div></section>
<section class="wrap" id="updated" aria-labelledby="all-h"><h2 class="sec-h" id="all-h">All schools, ${Y}</h2><p class="sec-intro">Official ABA Standard 509 data for the Fall ${Y} entering class, all students (full- and part-time).</p>
<div class="tools"><div class="search">${icon('search')}<input class="inp" type="search" id="q-updated" placeholder="Search schools" aria-label="Search schools" autocomplete="off" /></div>
<label class="ctl wide"><select class="sel" id="sort-updated" aria-label="Sort schools"><option value="recent">School name (A–Z)</option><option value="lsat-high">Highest LSAT median</option><option value="gpa-high">Highest GPA median</option><option value="lsat-up">Biggest LSAT median increase</option><option value="lsat-down">Biggest LSAT median decrease</option><option value="gpa-up">Biggest GPA median increase</option><option value="gpa-down">Biggest GPA median decrease</option></select></label>
<p class="count" role="status" id="count-updated">${N} schools</p></div>
<div class="tbl-wrap"><table class="tbl med" id="t-updated"><caption class="vh">${Y} LSAT and GPA percentiles for every ABA-accredited law school</caption><thead><tr><th scope="col">School</th><th scope="col" class="r">LSAT ${Y}<span class="sub">25th, median, 75th</span></th><th scope="col" class="r">Change<span class="sub">vs. ${P}</span></th><th scope="col" class="r">GPA ${Y}<span class="sub">25th, median, 75th</span></th><th scope="col" class="r">Change<span class="sub">vs. ${P}</span></th><th scope="col" class="r">1L class</th><th scope="col">Source</th></tr></thead>
<tbody>${rows.map(tr).join('\n')}</tbody></table></div><p class="empty" id="empty-updated" hidden>No school matches that search.</p>
<p class="fine legend"><span class="up">+1</span> median rose from ${P}. <span class="down">−1</span> median fell. <span class="flat">±0</span> unchanged. Hover over a change to see the ${P} median.</p></section>
<section class="sec wrap split" id="sources"><div class="side"><h2 class="sec-h">Sources</h2></div><div class="prose">
<p>The <strong>${Y} figures</strong> are the official ABA Standard 509 percentiles for the Fall ${Y} entering class, released ${rel}. They use the ABA's all-students columns (full- and part-time combined), the same numbers shown on each school's Atlas Legis profile. The 1L class column is the total first-year class.</p>
<p>The <strong>${P} figures</strong>, used for the change columns, are the official ABA Standard 509 percentiles for the Fall ${P} entering class. Each school's 509 report is linked as a PDF. The ABA publishes them at <a href="https://www.abarequireddisclosures.org" target="_blank" rel="noopener">abarequireddisclosures.org</a>.</p>
<div class="note"><p><strong>Before you apply.</strong> Percentiles describe a past entering class, not a cutoff. Always confirm current figures with the school before you apply.</p><p>See <a href="/sources.html">Sources</a> and <a href="/methodology.html">Methodology</a> for more.</p></div></div></section>
<section class="field close">${terrain([0, 60, 460, 243], { k: 1 })}<div class="wrap"><h2>See where your LSAT and GPA <em>land</em></h2><p>Compare your numbers to every school's range, then estimate the merit scholarship each one might offer.</p><div class="acts"><a class="btn big" href="/finder/">School Finder</a><a class="btn big line" href="/scholarship-estimator/">Scholarship Estimator</a></div></div></section>`;
  return layout({ url: '/medians/', title: `${Y} Law School Medians — Official ABA 509 LSAT & GPA | Atlas Legis`, ogTitle: ctx.json('_src/meta.json')['/medians/'].ogTitle.replace(/2026/g, Y), description: desc, ld: [JSON.stringify(ld[0], null, 0).replace(/</g, '\\u003c')], styles: ['browse'], scripts: ['table'], body, bodyClass: 'p-med', footNote: `Figures from ABA Required Disclosures (Standard 509, ${P} and ${Y}).` });
};
