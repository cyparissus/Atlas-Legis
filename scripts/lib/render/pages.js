/**
 * pages.js: turns each file in _src/pages into a page.
 *
 * A source file is plain HTML with one settings line at the top:
 *   <!-- page {"url": "/about.html", "styles": ["story"], "crumbs": [["Home", "/"], ["About"]]} -->
 * Titles, descriptions and structured data live in _src/meta.json, by URL.
 * Placeholders: {{icon name}}  {{terrain x y w h}}  {{crumbs}}  {{year}} and the other names in vars below.
 */
const fs = require('fs');
const path = require('path');
const { layout, redirect, esc, icon, crumbs, release, ROOT } = require('./layout.js');
const { terrain } = require('./terrain.js');
const { dotMap } = require('./directory.js');
const SRC = path.join(ROOT, '_src', 'pages');

function list(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? list(path.join(dir, e.name)) : e.name.endsWith('.html') ? [path.join(dir, e.name)] : [])); }

// GitHub Pages serves 404.html for /school/<slug>. The map opens that school, so go there before this page is drawn.
const RESCUE = `\n  <script>if(location.pathname.indexOf('/school/')===0){document.documentElement.style.visibility='hidden';try{sessionStorage.setItem('pendingSchool',location.pathname)}catch(e){}location.replace('/map/'+(function(){try{return sessionStorage.getItem('pendingSchool')?'':'?school='+encodeURIComponent(location.pathname.split('/')[2])}catch(e){return '?school='+encodeURIComponent(location.pathname.split('/')[2])}})())}</script>`;

module.exports = ctx => {
  const meta = ctx.json('_src/meta.json'), safe = o => JSON.stringify(o).replace(/</g, '\\u003c');
  const debt = ctx.json('data/debt-schools.json'), D = require(path.join(ROOT, 'assets', 'js', 'debt-core.js'));
  const pct = r => (r * 100).toFixed(2) + '%', master = Object.values(ctx.json('data/master.json').schools);
  const vars = {
    year: release.year, prev: release.prev, academicYear: release.academicYear, tuitionYear: release.tuitionYear, employmentClass: release.employmentClass, barClass: release.barClass, schools: ctx.all.length, usnews: release.usnews,
    perCredit: Object.values(debt).filter(d => d.credit).length, employmentSchools: master.filter(s => s.employment).length, noEmployment: master.filter(s => !s.employment).length, t14: master.filter(s => s.tier === 't14').length,
    unsubRate: pct(D.UNSUB), plusRate: pct(D.PLUS), rulesAsOf: D.RULES.asOf, rateYear: D.RULES.year, debtRules: () => require('./debt-rules.js')(D),
    schoolKeys: () => `<script type="application/json" id="school-keys">${safe(ctx.json('data/school-keys.json'))}</script>`,
    debtSchools: () => `<script type="application/json" id="debt-schools">${safe(debt)}</script>`,
    debtOptions: () => Object.entries(debt).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([s, d]) => `<option value="${s}">${esc(d.name)}</option>`).join(''),
    ...require('./diagrams.js'),
    map: () => dotMap(ctx),
    surveyEdge: () => require('./survey-edge.js')(),
  };
  const out = {};
  for (const file of list(SRC)) {
    const rel = path.relative(SRC, file).replace(/\\/g, '/'), src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    const m = src.match(/^<!-- page (\{[\s\S]*?\}) -->\n/); if (!m) throw new Error(`_src/pages/${rel}: first line must be <!-- page {...} -->`);
    const page = JSON.parse(m[1]), info = meta[page.url]; if (!info) throw new Error(`_src/meta.json has no entry for ${page.url}`);
    const body = src.slice(m[0].length).replace(/\{\{(\w+)([^}]*)\}\}/g, (all, name, rest) => {
      const a = rest.trim().split(/\s+/).filter(Boolean);
      if (name === 'icon') return icon(a[0], a[1] || '');
      if (name === 'terrain') return terrain(a.slice(0, 4).map(Number), { k: 1, from: .12, to: .55, align: a[4] || 'xMaxYMid' });
      if (name === 'crumbs') return crumbs(page.crumbs);
      if (!(name in vars)) throw new Error(`_src/pages/${rel}: unknown placeholder {{${name}}}`);
      return typeof vars[name] === 'function' ? vars[name]() : vars[name];
    });
    out[page.url.endsWith('/') ? page.url.slice(1) + 'index.html' : page.url.slice(1)] = layout({ ...info, ...page, ld: info.ld, body, headExtra: page.url === '/404.html' ? RESCUE : '' });
  }
  out['modeler.html'] = redirect({ to: '/debt-planner/', name: 'the Debt Planner' });
  out['scholarship-estimator.html'] = redirect({ to: '/scholarship-estimator/', name: 'the Scholarship Estimator', robots: 'noindex, follow', keepQuery: true });
  return { ...out, ...require('./guides.js')(ctx, meta) };
};
