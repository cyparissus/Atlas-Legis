/**
 * home.js: the landing page, and data/landing.json, the small file its canvas reads.
 * Every count and example in the copy is worked out here from the same data as the tools.
 */
const path = require('path');
const { layout, esc, icon, release, ROOT } = require('./layout.js');
const { US, d } = require('./terrain.js');
const { lettersOf } = require('./directory.js');
const D = require(path.join(ROOT, 'assets', 'js', 'debt-core.js'));
const E = require(path.join(ROOT, 'assets', 'js', 'estimator-core.js'));

const APPLICANT = { lsat: 165, gpa: 3.7 };                                   // example only, labelled as such
const LOAN = { tuition: 50000, scholarship: 0, col: 20000, pubSalary: 55000, privSalary: 85000 };
const EXAMPLE = 'university-of-iowa-college-of-law';
const CORRIDOR = ['DC', 'MD', 'DE', 'PA', 'NJ', 'NY', 'CT', 'RI', 'MA'];
const usd = v => '$' + Math.round(v).toLocaleString('en-US');

const inside = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const elevation = (x, y) => US.terrain.reduce((n, c, i) => (c.rings.filter(r => inside(r, x, y)).length % 2 ? i + 1 : n), 0);
const short = n => n.replace(/ (Law School|School of Law|College of Law|Law Center|Law)$/, '').replace(/^The /, '');

module.exports = ctx => {
  const m = ctx.json('_src/meta.json')['/'], groups = lettersOf(ctx), est = ctx.json('data/scholarship_data.json').schools, debt = ctx.json('data/debt-schools.json');
  const bySlug = Object.fromEntries(Object.entries(ctx.json('data/school-keys.json')).map(([k, [s]]) => [s, est[k]]));
  const N = ctx.all.length, rows = [];
  groups.forEach(([, xs], g) => xs.forEach(x => {
    const p = ctx.points[x.slug], e = bySlug[x.slug]; if (!e) throw new Error(`landing: ${x.slug} is not in data/scholarship_data.json`);
    rows.push([x.slug, x.dataName, short(x.dataName), p.x, p.y, elevation(p.x, p.y), x.admissions.classSize || 0, e.lsat.p25, e.lsat.p50, e.lsat.p75, e.gpa.p25, e.gpa.p50, e.gpa.p75, (debt[x.slug] || {}).tuition || 0, g, x.admissions.lsat.prev ? x.admissions.lsat.prev.change : null]);
  }));
  const strength = r => E.calcRow('', { lsat: { p25: r[7], p50: r[8], p75: r[9] }, gpa: { p25: r[10], p50: r[11], p75: r[12] }, grants: { amounts: {} }, needBased: true }, APPLICANT.lsat, APPLICANT.gpa, 'resident').strength;
  const by = { strong: 0, competitive: 0, reach: 0 }; rows.forEach(r => by[strength(r)]++);
  const up = rows.filter(r => r[15] > 0).length, down = rows.filter(r => r[15] < 0).length, flat = rows.filter(r => r[15] === 0).length;
  const perCredit = Object.values(debt).filter(x => x.credit).length, corridor = ctx.all.filter(p => CORRIDOR.includes(p.st)).length;
  const loan = D.calcScenario(LOAN, 'standard'), ex = ctx.models[EXAMPLE];
  const data = { example: EXAMPLE, letters: groups.map(g => g[0]), schools: rows };

  // The same outlines serve as the picture without JavaScript and as the canvas's geometry.
  const still = `<svg class="ld-still" viewBox="0 0 1000 620" aria-hidden="true"><g class="st">${Object.values(US.states).map(r => `<path d="${d(r, 0)}"/>`).join('')}</g><g class="tr">${US.terrain.map(c => `<path d="${d(c.rings, 0)}"/>`).join('')}</g><g class="pt">${ctx.all.map(p => `<circle cx="${p.x}" cy="${p.y}" r="4"/>`).join('')}</g></svg>`;
  const scene = (n, id, html, cls = '') => `<section class="sc ${cls}" id="${id}" data-sc="${n}" aria-labelledby="${id}-h"><div class="sc-t">${html}</div></section>`;
  const go = (h, t, c = '') => `<a class="btn big ${c}" href="${h}">${t}</a>`;
  const slider = (id, label, min, max, step, v, txt) => `<div class="sl"><label for="${id}">${label}</label><output for="${id}" id="${id}-v" class="figure">${txt}</output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}" /></div>`;
  const years = ex.trend.years, spark = (() => { const v = ex.trend.lsat, lo = Math.min(...v), hi = Math.max(...v); return v.map((y, i) => `${i ? 'L' : 'M'}${(i / (v.length - 1) * 240).toFixed(1)} ${(44 - (y - lo) / (hi - lo || 1) * 38).toFixed(1)}`).join(''); })();

  const body = `<div class="ld"><div class="ld-stage" id="stage" aria-hidden="true"><canvas></canvas>${still}<p class="ld-tip" hidden></p></div>
<div class="ld-text">
${scene(0, 'top', `<h1 id="top-h">Every law school, <em>on the record.</em></h1>
<div class="hero-b"><p class="lede">Atlas Legis maps admissions, employment, tuition and scholarship data for all ${N} ABA-accredited law schools, taken from the schools' own ABA disclosures. Free, with no account.</p>
<div class="acts">${go('/map/', icon('map') + 'View the map')}${go('/schools/', 'Browse schools', 'line')}</div></div>
<p class="hero-k">Each pin is a school. Its height is the size of its first-year class. Scroll to follow the same ${N} schools through the site.</p>`, 'hero')}
${scene(1, 'map', `<h2 id="map-h">Start with <em>the map</em></h2>
<p>Every accredited school, where it stands. ${corridor} of the ${N} are in the corridor from Washington to Boston. Open a pin for that school's admissions, jobs, tuition and scholarships, or enter your scores and see all ${N} pins colored by how you compare.</p>
<div class="acts">${go('/map/', icon('map') + 'View the map')}</div>`)}
${scene(2, 'estimate', `<h2 id="estimate-h">See where your numbers <em>could land</em></h2>
<p>Here each school is placed by its median LSAT and GPA. Move the example applicant and the estimator sorts them again.</p>
<fieldset class="try"><legend>Example applicant</legend>${slider('ex-l', 'LSAT', 140, 180, 1, APPLICANT.lsat, APPLICANT.lsat)}${slider('ex-g', 'GPA', 2.5, 4.3, .01, APPLICANT.gpa, APPLICANT.gpa.toFixed(2))}
<div role="status"><dl class="try-r"><div class="k1"><dt>Strong</dt><dd class="figure" id="ex-s">${by.strong}</dd></div><div class="k2"><dt>Competitive</dt><dd class="figure" id="ex-c">${by.competitive}</dd></div><div class="k3"><dt>Reach</dt><dd class="figure" id="ex-r">${by.reach}</dd></div></dl></div></fieldset>
<p class="small">The Scholarship Estimator goes further, turning each school's reported grants into an estimate for you. Estimates are projections from past awards, not offers.</p>
<div class="acts">${go('/scholarship-estimator/', 'Open the Scholarship Estimator')}</div>`)}
${scene(3, 'schools', `<h2 id="schools-h">${N} schools, <em>filed A to ${groups[groups.length - 1][0]}</em></h2>
<p>Every school has a profile with the same sections in the same order, so any two can be compared: admissions, employment, bar passage, tuition and scholarships.</p>
<a class="ex-card" href="/schools/${EXAMPLE}/"><span class="ex-n" data-vt>${esc(ex.dataName)}</span><span class="ex-c">${esc(ex.city)}</span>
<svg viewBox="-4 0 248 50" aria-hidden="true"><path d="${spark}"/></svg><span class="ex-y">Median LSAT, full-time, ${years[0]} to ${years[years.length - 1]}</span>
<span class="ex-s"><span><b class="figure">${ex.admissions.lsat.p50}</b>Median LSAT</span><span><b class="figure">${ex.admissions.gpa.p50.toFixed(2)}</b>Median GPA</span><span><b class="figure">${ex.admissions.acceptRate}%</b>Accepted</span></span></a>
<div class="acts">${go('/schools/', 'Browse all schools')}</div>`)}
${scene(4, 'debt', `<h2 id="debt-h">Count the cost <em>before</em> you borrow</h2>
<p>Now they are stacked by a year of full-time tuition, at the resident rate where a school has one. ${perCredit} schools report only a price per credit, so a year there is that price times the credits the degree requires, over three years.</p>
<dl class="loan"><div><dt>Balance at graduation</dt><dd class="figure">${usd(loan.gradBal)}</dd></div><div><dt>Monthly, for ${loan.years} years</dt><dd class="figure">${usd(loan.monthlyPayment)}</dd></div><div><dt>Beyond the federal limit</dt><dd class="figure">${usd(loan.gap)}</dd></div></dl>
<p class="small">Example: a new student with ${usd(LOAN.tuition)} tuition and ${usd(LOAN.col)} living costs a year and no scholarship. Federal loans now stop at ${usd(D.RULES.newYear)} a year, so the rest has to come from somewhere else.</p>
<div class="acts">${go('/debt-planner/', 'Open the Debt Planner')}</div>`)}
${scene(5, 'medians', `<h2 id="medians-h">What changed in <em>${release.year}</em></h2>
<p>Median LSAT rose at ${up} schools this year, held at ${flat} and fell at ${down}. The ${release.year} medians page lists every one. From there, sort by a single outcome or by what matters to you.</p>
<ul class="ways" role="list"><li><a href="/medians/"><b>${release.year} medians${icon('arrow', 'go')}</b><span>LSAT and GPA at every school, against ${release.prev}</span></a></li><li><a href="/rankings/"><b>Rankings${icon('arrow', 'go')}</b><span>BigLaw, federal clerkships, bar passage, scholarships</span></a></li><li><a href="/finder/"><b>School Finder${icon('arrow', 'go')}</b><span>Matches weighted by your own priorities</span></a></li></ul>`)}
${scene(6, 'close', `<h2 id="close-h">No composite scores. <em>Just the record.</em></h2>
<div class="hero-b"><p>Admissions, employment, tuition and scholarship figures come from the disclosures every accredited school must file with the American Bar Association. Atlas Legis does not blend them into a score, and no school pays to appear.</p>
<div class="acts">${go('/map/', icon('map') + 'View the map')}${go('/methodology.html', 'How the numbers work', 'line')}</div></div>`, 'end')}
</div></div>
<section class="wrap sec split" aria-labelledby="all-h"><div class="side"><h2 class="sec-h" id="all-h">Everything in the atlas</h2><p>Law school data for applicants, from the ${release.year} ABA 509 reports and the Class of ${release.employmentClass} employment reports.</p></div>
<ul class="all" role="list">${[
    ['/map/', 'Interactive map', `All ${N} ABA-accredited law schools in the United States and Puerto Rico, with a tool that shows where your LSAT and GPA stand at each.`],
    ['/schools/', 'School profiles', 'LSAT and GPA percentiles, acceptance rate, employment outcomes, bar passage, tuition and scholarships for every school.'],
    ['/rankings/', 'Rankings', 'Schools sorted by BigLaw placement, federal clerkships, first-time bar passage and scholarships.'],
    ['/medians/', `${release.year} medians`, `Official LSAT and GPA medians for the Fall ${release.year} entering class, with the change from ${release.prev}.`],
    ['/finder/', 'School Finder', 'Law schools matched to your scores, your career goals and the cost you can carry.'],
    ['/scholarship-estimator/', 'Scholarship Estimator', 'Estimated merit aid and net cost at each school for your LSAT and GPA.'],
    ['/debt-planner/', 'Debt Planner', 'Borrowing, monthly payments and public service forgiveness under three scenarios.'],
    ['/guides/', 'Guides', 'Plain answers to the questions applicants ask, starting with application fee waivers.'],
    ['/docket/', 'Docket', 'A daily game: name the law school from its numbers.'],
  ].map(([h, t, s]) => `<li data-rv><a href="${h}"><b>${t}</b><span>${s}</span>${icon('arrow', 'go')}</a></li>`).join('')}</ul></section>
<section class="wrap sec split" aria-labelledby="src-h"><div class="side"><h2 class="sec-h" id="src-h">Where it comes from</h2></div><div class="prose">
<p>Admissions, tuition and scholarship figures come from the Standard 509 report each law school files with the American Bar Association every year. Employment outcomes, including BigLaw and federal clerkship rates, come from the ABA employment summary for the Class of ${release.employmentClass}, measured ten months after graduation.</p>
<p>Employment rates use total graduates as the denominator, including graduates whose status is unknown. If a school did not report a value, it is shown as missing and never estimated.</p>
<p><a href="/sources.html">Read the sources</a>, <a href="/methodology.html">the methodology</a>, or <a href="/about.html">why the site exists</a>.</p></div></section>`;
  // Old map links that carried a query or hash on "/" belong to the map now.
  const headExtra = `\n  <link rel="preload" href="/data/landing.json" as="fetch" crossorigin />\n  <script>(function(){try{var p=sessionStorage.getItem('pendingSchool');if(p&&/^\\/school\\//.test(p)){location.replace('/map/');return}}catch(e){}var q=new URLSearchParams(location.search);if(q.has('school')||q.has('lsat')||q.has('gpa')||/^#\\/?school/.test(location.hash))location.replace('/map/'+location.search+location.hash)})();</script>`;
  return {
    'index.html': layout({ ...m, url: '/', styles: ['landing'], scripts: ['estimator-core', 'landing'], body, bodyClass: 'p-home', headExtra }),
    'data/landing.json': JSON.stringify(data) + '\n',
  };
};
