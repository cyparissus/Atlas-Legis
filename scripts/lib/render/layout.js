/**
 * layout.js: the frame around every page. Head, top bar, index
 * overlay, footer. One place to change navigation for the whole site.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { SNIPPET } = require('../analytics-snippet.js');

const ROOT = path.join(__dirname, '..', '..', '..');
const SITE = 'https://atlaslegis.com';
const release = JSON.parse(fs.readFileSync(path.join(ROOT, '_src', 'release.json'), 'utf8'));

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attrJson = o => JSON.stringify(o).replace(/&/g, '&amp;').replace(/'/g, '&#39;');

// Content hash on asset URLs, so a new release is never served from an old cache.
const hashes = {};
function asset(p) {
  if (!hashes[p]) hashes[p] = crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 8);
  return `/${p}?v=${hashes[p]}`;
}

const ICONS = {
  arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
  out: '<path d="M7 17 17 7M8 7h9v9"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  map: '<path d="M3 6.5v13l6-2.5 6 2.5 6-2.5v-13l-6 2.5-6-2.5zM9 4v13M15 6.5v13"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  home: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  help: '<path d="M9.2 9.2a2.9 2.9 0 0 1 5.7.7c0 2-2.9 2.3-2.9 4.300M12 17.600v.100"/><circle cx="12" cy="12" r="9"/>',
  sliders: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.600"/><circle cx="8" cy="17" r="2.600"/>',
  person: '<circle cx="12" cy="8" r="3.700"/><path d="M5 20c.6-4 3.4-6 7-6s6.400 2 7 6"/>',
  compare: '<path d="M7 20V9M12 20V4M17 20v-7"/>',
  copy: '<rect x="8.500" y="8.500" width="11" height="11" rx="2"/><path d="M15.500 8.500v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.500z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M2.5 12h2M19.5 12h2M5.3 5.300l1.4 1.400M17.3 17.300l1.4 1.400M5.3 18.700l1.4-1.400M17.3 6.700l1.4-1.4"/>',
  pin: '<path d="M12 21s7-6.2 7-11.500a7 7 0 1 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>',
  doc: '<path d="M14 3H6.500v18h11V6.500zM14 3v3.500h3.500M9.5 12h5M9.5 15.500h5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.700l1-1"/>',
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

// ── navigation ───────────────────────────────────────────────────────────────
const NAV = {
  atlas: ['The atlas', [
    ['/map/', 'Map', 'Every school, plotted'],
    ['/schools/', 'Schools', '197 profiles, A to Y'],
    ['/rankings/', 'Rankings', 'Sorted by outcome'],
    ['/medians/', `${release.year} medians`, 'LSAT and GPA, year over year'],
    ['/guides/', 'Guides', 'Answers for applicants'],
  ]],
  tools: ['The tools', [
    ['/finder/', 'School Finder', 'Match schools to your priorities'],
    ['/scholarship-estimator/', 'Scholarship Estimator', 'Merit aid, school by school'],
    ['/debt-planner/', 'Debt Planner', 'What a degree costs to repay'],
    ['/docket/', 'Docket', 'The daily guess-the-school game'],
  ]],
  record: ['The record', [
    ['/methodology.html', 'Methodology'],
    ['/estimator-methodology.html', 'Estimator methodology'],
    ['/sources.html', 'Sources'],
    ['/about.html', 'About'],
    ['/contact.html', 'Contact'],
  ]],
};
const BAR = [['/schools/', 'Schools'], ['/rankings/', 'Rankings'], ['/medians/', 'Medians'], ['/finder/', 'Finder'], ['/scholarship-estimator/', 'Scholarships'], ['/debt-planner/', 'Debt planner'], ['/guides/', 'Guides']];

// 'page' on the page itself, 'true' on pages beneath it.
const current = (href, url) => (href === url ? ' aria-current="page"' : href !== '/' && href.endsWith('/') && url.startsWith(href) ? ' aria-current="true"' : '');

// Letters are separate so assets/js/al.js can fold "tlas " and "egis" away; the link's label stays whole.
const WM = [...'Atlas Legis'].map((c, i) => `<span aria-hidden="true" class="${i === 0 ? 'keep' : i === 6 ? 'slide' : 'fold'}" style="--i:${i}">${c}</span>`).join('');

function bar(url) {
  return `<header class="bar"><div class="bar-in">
  <a class="wm" href="/" aria-label="Atlas Legis, home">${WM}</a>
  <nav class="bar-nav" aria-label="Main">${BAR.map(([h, t]) => `<a href="${h}"${current(h, url)}>${t}</a>`).join('')}</nav>
  <div class="bar-act">
    <button class="icon-btn theme-btn" type="button" id="theme-toggle" aria-label="Switch between light and dark">${icon('moon', 't-moon')}${icon('sun', 't-sun')}</button>
    <a class="btn" href="/map/"${current('/map/', url)}>${icon('map')}View map</a>
    <button class="menu-btn" type="button" id="menu-open" aria-haspopup="dialog"><i></i><span>Menu</span></button>
  </div>
</div></header>`;
}

function index(url) {
  let n = 0;
  const col = ([title, links], cls = '') => `<div class="${cls}"><h2>${title}</h2><ul role="list">${links.map(([h, t, d]) => `<li style="--n:${n++}"><a href="${h}"${current(h, url)}><b>${t}</b>${d ? `<span>${d}</span>` : ''}</a></li>`).join('')}</ul></div>`;
  return `<dialog class="index" id="index" aria-label="Site index">
  <div class="index-top"><span class="wm" aria-hidden="true">Atlas Legis</span><button class="menu-btn" type="button" id="menu-close"><i></i><span>Close</span></button></div>
  <nav class="wrap index-g" aria-label="Site index">${col(NAV.atlas)}${col(NAV.tools)}${col(NAV.record, 'rec')}</nav>
</dialog>`;
}

function footer(url, note) {
  const col = ([title, links]) => `<div><h2>${title}</h2><ul role="list">${links.map(([h, t]) => `<li><a href="${h}"${current(h, url).replace('"true"', '"false"')}>${t}</a></li>`).join('')}</ul></div>`;
  return `<footer class="foot"><div class="wrap">
  <div class="foot-g">
    <div><div class="foot-wm">Atlas Legis</div><p>Law school data from the schools' own ABA disclosures. Free, independent, and without composite scores.</p></div>
    ${col(NAV.atlas)}${col(NAV.tools)}${col(NAV.record)}
  </div>
  <p class="foot-c">© ${release.copyright} Atlas Legis. ${note || 'Data from ABA Required Disclosures.'}</p>
</div></footer>`;
}

// ── head ─────────────────────────────────────────────────────────────────────
// Runs before first paint: theme (the atlas-theme key, shared with Docket), the js flag,
// and the direction and name-matching for page transitions.
const BOOT = `(function(){var d=document.documentElement,t;try{t=localStorage.getItem('atlas-theme')}catch(e){}if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';d.setAttribute('data-theme',t);d.classList.add('js');
addEventListener('pagereveal',function(e){if(!e.viewTransition)return;try{if(sessionStorage.getItem('al-fly'))e.viewTransition.types.add('fly');var a=navigation.activation;if(a&&a.navigationType==='traverse'&&a.from&&a.from.index>a.entry.index)e.viewTransition.types.add('back');var k=sessionStorage.getItem('al-vt'),h=document.querySelector('[data-vt-name]');sessionStorage.removeItem('al-vt');if(k===location.pathname&&h){h.style.viewTransitionName='school-name';e.viewTransition.finished.finally(function(){h.style.viewTransitionName=''})}}catch(x){}});
addEventListener('pageswap',function(e){if(!e.viewTransition||!e.activation||!e.activation.entry)return;try{if(sessionStorage.getItem('al-fly'))e.viewTransition.types.add('fly');var p=new URL(e.activation.entry.url).pathname;if(!/^\\/schools\\/[^/]+\\/$/.test(p))return;var c=window.__alClicked;if(!c||c.getAttribute('href')!==p)return;(c.querySelector('[data-vt]')||c).style.viewTransitionName='school-name';sessionStorage.setItem('al-vt',p)}catch(x){}});})();`;

/**
 * page: { url, title, description, ogTitle, ogDescription, robots, ld: [obj|string],
 *         styles: [name], scripts: [name], body, bodyClass, footNote, headExtra, meta: {name: content},
 *         app: true for a full-window page: no footer, and safe areas on phones are ours to handle }
 */
function layout(p) {
  const canonical = SITE + p.url;
  const ld = (p.ld || []).map(o => `<script type="application/ld+json">${typeof o === 'string' ? o : JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n  ');
  const og = p.og === false ? '' : `
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Atlas Legis" />
  <meta property="og:title" content="${esc(p.ogTitle || p.title)}" />
  <meta property="og:description" content="${esc(p.ogDescription || p.description)}" />
  <meta property="og:url" content="${canonical}" />${p.ogExtra || ''}
  <meta name="twitter:card" content="${p.tw || 'summary'}" />${Object.entries(p.extra || {}).map(([k, v]) => `\n  <meta name="${k}" content="${esc(v)}" />`).join('')}`;
  return `<!DOCTYPE html>
<!-- Written by scripts/build-site.js. Edit the source in _src/ or scripts/lib/render/, not this file. -->
<html lang="en">
<head>
  ${SNIPPET.trim()}
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0${p.app ? ', viewport-fit=cover' : ''}" />
  <title>${esc(p.title)}</title>
  ${p.description ? `<meta name="description" content="${esc(p.description)}" />` : ''}${p.robots ? `\n  <meta name="robots" content="${p.robots}" />` : ''}${p.noCanonical ? '' : `\n  <link rel="canonical" href="${canonical}" />`}
  <!-- AL-SEO:HEAD -->${og}
  ${ld}
  <!-- /AL-SEO:HEAD -->
  <link rel="shortcut icon" href="/favicon.ico" type="image/x-icon" />
  <meta name="theme-color" content="#f4f7f4" media="(prefers-color-scheme: light)" /><meta name="theme-color" content="#08130e" media="(prefers-color-scheme: dark)" />
  <script>${BOOT}</script>
  <style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>
  <link rel="preload" href="/assets/fonts/instrument-serif.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/assets/fonts/dm-sans.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="${asset('assets/al.css')}" />${(p.styles || []).map(s => `\n  <link rel="stylesheet" href="${asset(`assets/css/${s}.css`)}" />`).join('')}
  <script src="${asset('assets/js/al.js')}" defer></script>${(p.scripts || []).map(s => /^https?:/.test(s) ? `\n  <script src="${s}" defer></script>` : `\n  <script src="${asset(`assets/js/${s}.js`)}" defer></script>`).join('')}${p.headExtra || ''}
  <script type="speculationrules">{"prefetch":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/reports/*"}}]},"eagerness":"moderate"}]}</script>
</head>
<body${p.bodyClass ? ` class="${p.bodyClass}"` : ''}>
<a class="skip" href="#main">Skip to content</a>
${bar(p.url)}
<main id="main" tabindex="-1">
${p.body}
</main>
${p.app ? '' : footer(p.url, p.footNote)}
${index(p.url)}
</body>
</html>
`;
}

const crumbs = (items) => `<nav class="crumbs" aria-label="Breadcrumb">${items.map(([t, h], i) => (h ? `<a href="${h}">${esc(t)}</a><span aria-hidden="true">/</span>` : `<span aria-current="page">${esc(t)}</span>`)).join('')}</nav>`;
const breadcrumbLd = items => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + u })) });

/** A page that has moved. Visitors see it for a moment at most, in the site's own colors. */
const redirect = p => `<!DOCTYPE html>
<!-- Written by scripts/build-site.js. Edit scripts/lib/render/pages.js, not this file. -->
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="refresh" content="0; url=${p.to}" />
  <link rel="canonical" href="${SITE + p.to}" />${p.robots ? `\n  <meta name="robots" content="${p.robots}" />` : ''}
  <title>Redirecting — Atlas Legis</title>
  <script>${BOOT}</script>${p.keepQuery ? `\n  <script>location.replace('${p.to}' + location.search + location.hash);</script>` : ''}
  <link rel="stylesheet" href="${asset('assets/al.css')}" />
</head>
<body>
<main class="wrap moved"><p class="figure">Atlas Legis</p><p>This page has moved. <a class="link" href="${p.to}">Go to ${p.name}</a>.</p></main>
</body>
</html>
`;

module.exports = { layout, redirect, esc, attrJson, icon, crumbs, breadcrumbLd, release, SITE, ROOT, NAV };
