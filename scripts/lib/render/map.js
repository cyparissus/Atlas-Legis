/**
 * map.js: the interactive map page, and one small file per school in data/panels for its
 * panel and comparison. Pins, filters and search run from the figures written into the page.
 */
const path = require('path');
const { layout, esc, icon, attrJson, release, SITE, ROOT } = require('./layout.js');
const panel = require('./panel.js');
const C = require(path.join(ROOT, 'assets', 'js', 'map-core.js'));

// Names short enough to sit beside a pin. A few need more than trimming to stay clear.
const SHORT = { 'university-of-the-pacific-mcgeorge-school-of-law': 'McGeorge', 'boston-university-school-of-law': 'Boston U.', 'new-york-law-school': 'New York Law School', 'chicago-kent-college-of-law-iit': 'Chicago-Kent', 'loyola-law-school-los-angeles': 'Loyola L.A.', 'american-university-washington-college-of-law': 'American', 'george-mason-antonin-scalia-law-school': 'George Mason', 'washington-university-in-st-louis-school-of-law': 'Washington U.' };
const DROP = /(American University) Washington|(Arizona State) Sandra Day O'Connor|(Barry) Dwayne O\. Andreas|(BYU) J\. Reuben Clark|(Campbell) Norman Adrian Wiggins|(Catholic) of America Columbus|(Faulkner) Thomas Goode Jones|Kenneth F\. Kahn School of Law at (High Point)|(LSU) Paul M\. Hebert|(Mercer) Walter F\. George|(Nova Southeastern) Shepard Broad|(Pace) Elisabeth Haub|(Texas Southern) Thurgood Marshall|(Touro) Jacob D\. Fuchsberg|(U\. Arizona) James E\. Rogers|(U\. New Hampshire) Franklin Pierce|(U\. Utah) S\.J\. Quinney|(UNLV) William S\. Boyd|(Western State) College of Law at Westcliff|(UC) College of the Law (San Francisco)|(South Texas) College of Law Houston/;
const short = (n, slug) => SHORT[slug] || n.replace(/^The /, '').replace(/ (Law School|School of Law|College of Law|Law Center|Law)$/, '').replace(/^University of (?!the District)/, 'U. ').replace(/^University of the District of Columbia.*/, 'UDC').replace(/ University\b/, '').replace(DROP, (...a) => a.slice(1, -2).filter(Boolean).join(' ')).trim();
const evt = (n, p) => `data-al-event="${n}" data-al-params='${attrJson(p)}'`;
const pair = (id, label, min, max, step, ph) => `<fieldset class="f-row"><legend>${label}</legend><input class="inp" type="number" id="f-${id}-min" name="${id}Min" min="${min}" max="${max}" step="${step}" placeholder="${ph[0]}" aria-label="${label}, lowest" inputmode="decimal" /><span aria-hidden="true">to</span><input class="inp" type="number" id="f-${id}-max" name="${id}Max" min="${min}" max="${max}" step="${step}" placeholder="${ph[1]}" aria-label="${label}, highest" inputmode="decimal" /></fieldset>`;

module.exports = ctx => {
  const info = ctx.json('_src/meta.json')['/map/'], rows = ctx.json('data/law-schools.json'), out = {}, N = rows.length;
  const data = rows.map(s => {
    const [city, st] = s.city.split(', '); if (!ctx.models[s.slug]) throw new Error(`map: ${s.slug} is not in data/master.json`); if (!C.regionOf(st)) throw new Error(`map: ${s.slug} has no region for ${st}`);
    const m = ctx.models[s.slug], a = m.admissions, same = a.lsat.p50 === s.lsat50 && a.gpa.p50 === s.gpa50; if (!same) throw new Error(`map: medians differ between data files for ${s.slug}`);
    return [s.slug, s.name, short(s.name, s.slug), city, st, s.lng, s.lat, C.TIERS.indexOf(s.tier), s.rank, s.rankDisplay || '', s.lsat25, s.lsat50, s.lsat75, s.gpa25, s.gpa50, s.gpa75, s.tuition, s.acceptRate, s.classSize, s.condIn !== 'None' || s.condOut !== 'None' ? 1 : 0, m.name === s.name ? 0 : m.name];
  });
  for (const s of rows) { const p = panel(ctx.models[s.slug]); if (/\bundefined\b|\bNaN\b|\[object/.test(p.html)) throw new Error(`panel for ${s.slug} contains undefined or NaN`); out[`data/panels/${s.slug}.json`] = JSON.stringify(p) + '\n'; }

  const by = Object.fromEntries(Object.entries(C.REGIONS).map(([k, r]) => [k, rows.filter(s => r.states.includes(s.city.slice(-2))).length]));
  const tool = (href, t, d, e) => `<li><a href="${href}"${e ? ' ' + e : ''}><b>${t}</b><span>${d}</span></a></li>`;
  const body = `<div class="map" id="map" data-mode="tier">
<h1 class="vh">Map of every ABA-accredited law school</h1>
<div class="m-streets" id="streets" aria-hidden="true"></div>
<canvas class="m-pins" id="pins" tabindex="0" role="application" aria-label="Map of ${N} law schools" aria-describedby="pins-keys"></canvas>
<p class="vh" id="pins-keys">Arrow keys move the map, plus and minus zoom, and Enter opens the school nearest the middle. To reach any school by name, use the search box.</p>
<div class="vh" id="say" role="status" aria-live="polite"></div>

<div class="m-top" id="tools">
  <div class="m-search" role="search">${icon('search')}<input id="q" type="text" role="combobox" aria-label="Search schools, cities and states" aria-autocomplete="list" aria-expanded="false" aria-controls="q-list" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="Search a school, city or state" /><button class="m-x" id="q-clear" type="button" aria-label="Clear search" hidden>${icon('close')}</button>
    <ul class="m-pop m-hits" id="q-list" role="listbox" aria-label="Search results" hidden></ul></div>
  <div class="m-btns">
    <button class="m-pill" id="you-btn" type="button" aria-expanded="false" aria-controls="you">${icon('person')}<span>Where do I stand?</span></button>
    <label class="m-pill m-region">${icon('map')}<span class="vh">Region</span><select id="region" aria-describedby="region-note"><option value="">All regions</option>${Object.entries(C.REGIONS).map(([k, r]) => `<option value="${k}">${r.name} (${by[k]})</option>`).join('')}</select></label>
    <button class="m-pill" id="filter-btn" type="button" aria-expanded="false" aria-controls="filters">${icon('sliders')}<span>Filters</span><b id="filter-n" hidden></b></button>
  </div>
  <div class="m-count" id="count-row"><p id="count" role="status">${N} schools</p><p id="region-note"></p><button class="link" id="reset-all" type="button" hidden>Show all</button></div>
</div>

<form novalidate class="m-card m-pop-card" id="you" aria-labelledby="you-h" hidden>
  <div class="m-card-h"><h2 id="you-h">Where do I stand?</h2><button class="m-x" type="button" data-shut aria-label="Close">${icon('close')}</button></div>
  <p class="fine">Enter both numbers and every pin is marked by how they compare with that school's 25th, 50th and 75th percentiles.</p>
  <div class="you-in"><label>LSAT<input class="inp" id="you-lsat" type="number" min="120" max="180" step="1" placeholder="120–180" inputmode="numeric" aria-describedby="you-err" /></label><label>GPA<input class="inp" id="you-gpa" type="number" min="0" max="4.33" step="0.01" placeholder="0–4.33" inputmode="decimal" aria-describedby="you-err" /></label></div>
  <p class="you-err" id="you-err" role="alert"></p>
  <div class="m-card-f"><button class="btn" type="submit">Show my standing</button><button class="btn line" type="button" id="you-clear">Clear</button></div>
  <p class="fine">Your numbers stay in this page. A comparison with last year's class is a guide, not a prediction.</p>
</form>

<form novalidate class="m-card m-pop-card" id="filters" aria-labelledby="filters-h" hidden>
  <div class="m-card-h"><h2 id="filters-h">Filters</h2><button class="m-x" type="button" data-shut aria-label="Close">${icon('close')}</button></div>
  <fieldset class="f-row f-tiers"><legend>U.S. News tier</legend><div class="chips">${[['t14', 'T14'], ['tier2', 'Ranked 15 to 50'], ['tier3', 'Ranked 51 and below']].map(([k, t]) => `<button class="chip tier-toggle" type="button" data-tier="${k}" aria-pressed="true">${t}</button>`).join('')}</div></fieldset>
  ${pair('rank', 'U.S. News rank', 1, 200, 1, ['1', '194'])}${pair('lsat', 'Median LSAT', 120, 180, 1, ['120', '180'])}${pair('gpa', 'Median GPA', 0, 4.33, .01, ['2.00', '4.33'])}
  ${pair('tuition', 'Tuition a year ($)', 0, 200000, 1000, ['0', '90,000'])}${pair('acc', 'Acceptance rate (%)', 0, 100, 1, ['0', '100'])}${pair('size', '1L class size', 0, 1000, 5, ['0', '700'])}
  <label class="f-check"><input type="checkbox" id="f-cond-scholarship" /><span>Has conditional scholarships</span></label>
  <div class="m-card-f"><button class="btn" type="submit" id="filter-apply">Show ${N} schools</button><button class="btn line" type="button" id="filter-reset">Reset</button></div>
</form>

<section class="m-card m-legend" id="legend" aria-labelledby="legend-h">
  <button class="m-leg-open" id="legend-open" type="button" aria-expanded="false" aria-controls="legend-in"><span id="legend-now">U.S. News tier</span></button>
  <div id="legend-in"><h2 id="legend-h">Mark pins by</h2>
  <div class="seg" role="group" aria-labelledby="legend-h">${[['tier', 'Tier'], ['lsat', 'LSAT'], ['gpa', 'GPA']].map(([k, t], i) => `<button type="button" data-mode="${k}" aria-pressed="${!i}">${t}</button>`).join('')}<button type="button" data-mode="you" aria-pressed="false" hidden>You</button></div>
  <ul class="m-key" id="key" role="list"></ul><p class="fine" id="key-note"></p></div>
</section>

<div class="m-zoom" role="group" aria-label="Map view"><button type="button" id="z-in" aria-label="Zoom in">${icon('plus')}</button><button type="button" id="z-out" aria-label="Zoom out">${icon('minus')}</button><button type="button" id="z-home" aria-label="Show the whole country">${icon('home')}</button><button type="button" id="help-btn" aria-haspopup="dialog" aria-label="How to use the map">${icon('help')}</button></div>
<div class="m-far" id="far"></div>
<p class="m-credit fine" id="credit" hidden><a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p>
<p class="m-note" id="note" role="status" hidden></p>
<div class="m-tip" id="tip" hidden></div>
<div class="m-card m-pick" id="pick" role="dialog" aria-labelledby="pick-h" hidden></div>

<aside class="m-panel" id="panel" aria-labelledby="panel-name" hidden>
  <div class="p-grab" id="grab"><button type="button" id="grab-btn" aria-label="Make the panel taller"><i></i></button></div>
  <div class="p-scroll" id="p-scroll">
    <header class="p-head field"><svg class="terrain p-plate" id="p-plate" preserveAspectRatio="xMidYMid slice" aria-hidden="true"></svg>
      <button class="m-x p-close" id="close-btn" type="button" aria-label="Close this school">${icon('close')}</button>
      <p class="p-where" id="p-where"></p><h2 id="panel-name" tabindex="-1"></h2>
      <p class="p-badge" id="p-badge"></p>
      <div class="acts"><a class="btn" id="p-profile" href="/schools/">Full profile${icon('arrow', 'go')}</a><button class="btn line" id="add-compare-btn" type="button">${icon('compare')}<span>Compare</span></button><a class="btn line" id="p-site" target="_blank" rel="noopener">Website${icon('out')}</a></div>
    </header>
    <div class="p-stand" id="p-stand"></div>
    <div class="p-body" id="p-body"></div>
  </div>
</aside>

<div class="m-tray" id="tray" role="region" aria-label="Schools to compare" hidden><ul id="tray-list" role="list"></ul><button class="btn" id="tray-open-btn" type="button">Compare</button><button class="m-x" id="tray-clear" type="button" aria-label="Clear the comparison">${icon('close')}</button><p id="tray-msg" role="status"></p></div>

<section class="m-card m-promo" id="welcome" aria-labelledby="welcome-h" hidden><button class="m-x" type="button" id="onb-close" aria-label="Dismiss">${icon('close')}</button>
  <h2 id="welcome-h">${N} law schools, one map</h2><p>Select a pin to read a school. Enter your LSAT and GPA to mark every pin by where you stand, or hold up to three schools side by side.</p>
  <div class="m-card-f"><button class="btn" type="button" id="onb-go">Start exploring</button><button class="btn line" type="button" id="onb-more">What's here</button></div></section>
<aside class="m-card m-promo m-docket" id="docket-promo" aria-labelledby="docket-h" hidden><button class="m-x" type="button" id="docket-x" aria-label="Dismiss">${icon('close')}</button>
  <h2 id="docket-h">Know your law schools?</h2><p>Docket is the daily game: name the school from its real ABA figures. A new case every day.</p><a class="btn" href="/docket/" ${evt('docket_promo_click', { cta_location: 'map_popout' })}>Play today's case${icon('arrow', 'go')}</a></aside>

<dialog class="m-dialog m-help" id="help" aria-labelledby="help-h"><div class="d-top"><h2 id="help-h">How the map works</h2><button class="menu-btn" type="button" data-close><i></i><span>Close</span></button></div>
<div class="wrap help-g">
  <div class="prose"><h3>Reading the pins</h3><p>Each pin is one of the ${N} law schools accredited by the American Bar Association. Pins can show the U.S. News tier, the median LSAT or the median GPA of the ${release.year} entering class. Where pins overlap, selecting them lists every school at that spot.</p>
  <h3>Where do I stand?</h3><p>Enter your LSAT and GPA. Each is compared with a school's 25th, 50th and 75th percentiles, and the pin is marked Safety, Strong, Target, Reach or High Reach. An LSAT below a school's 25th percentile is never marked better than Reach. While your standing is showing, it replaces the tier or median marks, so a pin never carries two meanings.</p>
  <h3>Regions</h3><p>The four regions are those of the U.S. Census Bureau. The South includes Delaware, Maryland and Washington, D.C. The West includes Hawaii and Alaska, which has no accredited law school. Puerto Rico is outside the four regions and has its own choice. The School Finder uses the same regions.</p>
  <h3>Compare</h3><p>Add up to three schools and open them side by side. Nothing is scored or ranked for you.</p>
  <h3>Keyboard</h3><p>Every school can be reached from the search box: type a name, or press the down arrow for the full list. With the map itself focused, the arrow keys move it, plus and minus zoom, and Enter opens the school nearest the middle. Escape closes what is open.</p>
  <h3>The figures</h3><p>Admissions, tuition and scholarships come from ${release.year} ABA Standard 509 reports. Employment is the class of ${release.employmentClass} and bar passage the class of ${release.barClass}. Ranks are from the ${release.usnews} U.S. News edition. See <a href="/methodology.html">Methodology</a> and <a href="/sources.html">Sources</a>.</p>
  <h3>The ground</h3><p>Zoomed out, the contour lines are drawn from the schools: the closer together they are, the higher the ground. Borders are from the U.S. Census Bureau. Zoomed in, streets come from OpenFreeMap, using OpenMapTiles and OpenStreetMap data.</p></div>
  <div><h3 class="help-t">More tools</h3><ul class="help-l" role="list">${tool('/scholarship-estimator/', 'Scholarship Estimator', `Merit aid estimates at all ${N} schools from your numbers`)}${tool('/debt-planner/', 'Debt Planner', 'Borrowing and repayment under current federal rules')}${tool('/finder/', 'School Finder', 'Matches weighted by what matters to you')}${tool('/schools/', 'All schools', 'Every profile, A to Y')}${tool('/docket/', 'Docket', 'The daily guess-the-school game')}</ul></div>
</div></dialog>

<dialog class="m-dialog m-compare" id="compare" aria-labelledby="compare-h"><div class="d-top"><h2 id="compare-h">Compare schools</h2><button class="menu-btn" type="button" data-close><i></i><span>Close</span></button></div><div id="compare-in"></div></dialog>
</div>
<noscript><div class="wrap m-nojs"><h2>All ${N} schools</h2><p>The interactive map needs JavaScript. Every school's profile is linked here.</p><ul>${rows.slice().sort((a, b) => a.name.localeCompare(b.name)).map(s => `<li><a href="/schools/${s.slug}/">${esc(s.name)}</a>, ${esc(s.city)}</li>`).join('')}</ul></div></noscript>
<script type="application/json" id="map-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

  out['map/index.html'] = layout({ ...info, url: '/map/', body, app: true, bodyClass: 'p-map', styles: ['school', 'map'], scripts: ['map-core', 'map'],
    headExtra: '\n  <link rel="preload" href="/data/map-geo.json" as="fetch" type="application/json" crossorigin />', ld: info.ld });
  return out;
};
module.exports.short = short;
