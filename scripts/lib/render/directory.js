/** directory.js: /schools/, every profile by letter, with a map that answers the search. */
const { layout, esc, icon, crumbs } = require('./layout.js');
const { US, d } = require('./terrain.js');

// What people type that is in neither the name nor the city.
const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };

const dotMap = ctx => `<svg class="dir-map" viewBox="0 0 1000 620" aria-hidden="true"><path class="st" d="${Object.values(US.states).map(r => d(r, 0)).join('')}"/><g>${ctx.all.map(p => `<circle cx="${p.x}" cy="${p.y}" r="4" data-s="${p.slug}"/>`).join('')}</g></svg>`;

// [[letter, [model, ...]], ...]: the directory's filing order, also used by the landing page.
const lettersOf = ctx => {
  const letters = ctx.json('_src/directory-letters.json');
  const groups = letters.map(([L, slugs]) => [L, slugs.map(s => ctx.models[s]).filter(Boolean)]);
  // A school added to the data but not yet filed here goes under its data name.
  const filed = new Set(letters.flatMap(x => x[1]));
  Object.values(ctx.models).filter(x => !filed.has(x.slug)).forEach(x => { const L = x.dataName.replace(/^(The )?University (of|at) (the )?/, '')[0].toUpperCase(); let g = groups.find(y => y[0] === L); if (!g) { g = [L, []]; groups.push(g); groups.sort((a, b) => a[0].localeCompare(b[0])); } g[1].push(x); });
  return groups;
};

module.exports = ctx => {
  const m = ctx.json('_src/meta.json')['/schools/'];
  const groups = lettersOf(ctx);
  const N = groups.reduce((a, g) => a + g[1].length, 0);
  const map = dotMap(ctx);
  const alias = ctx.json('_src/school-aliases.json');
  const row = x => `<li class="school-card" data-s="${x.slug}" data-k="${esc([STATES[ctx.points[x.slug].st] || '', ...(alias[x.slug] || [])].join('|').toLowerCase())}"><a href="/schools/${x.slug}/"><span class="sc-name" data-vt>${esc(x.dataName)}</span><span class="sc-city">${esc(x.city)}</span><span class="sc-v figure">${x.admissions.lsat.p50} <i></i> ${x.admissions.gpa.p50.toFixed(2)}</span></a></li>`;
  const body = `<header class="field open dir-open">${map}<div class="wrap">${crumbs([['Home', '/'], ['Schools']])}
  <h1>All law schools</h1><p class="lede">${N} ABA-accredited law schools, with admissions, employment and scholarship data for each.</p>
  <div class="dir-s" role="search"><div class="search">${icon('search')}<input class="inp" type="search" id="school-search" placeholder="Search by school, city or state" aria-label="Search law schools" autocomplete="off" spellcheck="false" /></div><p id="dir-count" role="status" aria-live="polite">${N} schools</p></div></div></header>
<nav class="subnav letters" aria-label="Jump to letter"><div class="wrap subnav-in">${groups.map(([L]) => `<a href="#letter-${L}">${L}</a>`).join('')}</div></nav>
<div class="wrap dir" id="school-list"><p class="dir-k fine"><span>Median LSAT <i></i> median GPA, ${ctx.json('_src/release.json').year}</span></p>${groups.map(([L, xs]) => `<section class="letter-group" id="letter-${L}" aria-labelledby="h-${L}"><h2 id="h-${L}">${L}</h2><ul role="list">${xs.map(row).join('')}</ul></section>`).join('\n')}
<p class="empty" id="no-results" hidden>No schools match your search.</p></div>`;
  return layout({ url: '/schools/', ...m, styles: ['browse'], scripts: ['directory'], body, bodyClass: 'p-dir' });
};
Object.assign(module.exports, { dotMap, lettersOf });
