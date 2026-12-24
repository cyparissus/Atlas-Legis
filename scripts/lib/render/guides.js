/**
 * guides.js: the guides hub and every article.
 *
 * To add a guide, create _src/guides/<slug>.html:
 *   <!-- guide {"title": "...", "seoTitle": "...", "description": "...", "summary": "...", "topic": "Applying", "byline": "Atlas Legis Staff", "order": 2} -->
 *   then the article as plain HTML. Use <h2> for sections: with three or more, a contents list appears.
 * The hub, topics, reading time, contents and "next guide" are all made from that file.
 */
const fs = require('fs');
const path = require('path');
const { layout, esc, icon, crumbs, ROOT } = require('./layout.js');
const { terrain } = require('./terrain.js');
const DIR = path.join(ROOT, '_src', 'guides');
const CROPS = [[600, 90, 380, 200], [60, 170, 380, 200], [380, 190, 380, 200], [700, 260, 300, 158], [300, 40, 420, 221]];

function read() {
  return fs.readdirSync(DIR).filter(f => f.endsWith('.html')).map(f => {
    const src = fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n'), m = src.match(/^<!-- guide (\{[\s\S]*?\}) -->\n/);
    if (!m) throw new Error(`_src/guides/${f}: first line must be <!-- guide {...} -->`);
    const g = JSON.parse(m[1]), toc = []; g.slug = f.slice(0, -5);
    g.body = src.slice(m[0].length).replace(/<h2>(.*?)<\/h2>/g, (_, t) => { const id = t.replace(/<[^>]+>/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); toc.push([id, t]); return `<h2 id="${id}">${t}</h2>`; });
    g.toc = toc; g.minutes = Math.max(1, Math.round(g.body.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length / 230));
    return g;
  }).sort((a, b) => (a.order || 99) - (b.order || 99) || a.title.localeCompare(b.title));
}

function article(g, i, all) {
  const next = all.length > 1 ? all[(i + 1) % all.length] : null, url = `/guides/${g.slug}/`;
  const body = `<div class="progress" aria-hidden="true"><i></i></div><article><header class="field open guide-open">${terrain(CROPS[i % CROPS.length], { k: 1, from: .12, to: .55 })}<div class="wrap">${crumbs([['Home', '/'], ['Guides', '/guides/'], [g.topic]])}<h1 class="long">${esc(g.title)}</h1><p class="stamp">By ${esc(g.byline)}. ${g.minutes} minute read.</p></div></header>
<div class="wrap guide-g">${g.toc.length > 2 ? `<nav class="toc" aria-label="In this guide"><h2>In this guide</h2><ol role="list">${g.toc.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ol></nav>` : '<div></div>'}<div class="prose post">${g.body.trim()}</div></div></article>
<section class="wrap after">${next ? `<a class="tile" href="/guides/${next.slug}/"><span class="fine">Next guide</span><span class="big">${esc(next.title)}</span></a>` : ''}<a class="tile" href="/medians/"><span class="fine">Check the numbers</span><span class="big">Every school's LSAT and GPA medians</span></a><a class="tile" href="/guides/"><span class="fine">More</span><span class="big">All guides</span></a></section>`;
  return layout({ url, title: g.seoTitle || `${g.title} — Atlas Legis Guides`, description: g.description, ogTitle: g.ogTitle || g.title, ogDescription: g.ogDescription || g.description, ld: [], styles: ['story'], scripts: ['story'], body, bodyClass: 'p-guide' });
}

function hub(all, meta) {
  const topics = [...new Set(all.map(g => g.topic))], many = all.length > 6;
  const item = (g, i) => `<li data-rv><a class="g-row" href="/guides/${g.slug}/"><span class="g-art">${terrain(CROPS[i % CROPS.length], { k: 1, from: .3, to: .8 })}</span><span class="g-t"><span class="g-q">${esc(g.title)}</span><span class="g-s">${esc(g.summary)}</span><span class="fine">${esc(g.topic)}. ${g.minutes} minute read.</span></span></a></li>`;
  const list = many ? topics.map(t => `<section aria-labelledby="t-${t.toLowerCase()}"><h2 class="g-topic" id="t-${t.toLowerCase()}">${esc(t)}</h2><ul role="list">${all.map((g, i) => (g.topic === t ? item(g, i) : '')).join('')}</ul></section>`).join('') : `<ul role="list">${all.map(item).join('')}</ul>`;
  const asks = [['Where would my numbers put me?', 'School Finder', '/finder/'], ['How much scholarship money could I be offered?', 'Scholarship Estimator', '/scholarship-estimator/'], ['What would my loan payments be?', 'Debt Planner', '/debt-planner/'], ['Which schools beat their state on the bar exam?', 'Bar passage ranking', '/rankings/bar-passage/'], ['Did medians go up this year?', 'Medians', '/medians/']];
  const m = meta['/guides/'];
  const body = `<header class="field open">${terrain([360, 60, 460, 243], { k: 1, from: .12, to: .55 })}<div class="wrap">${crumbs([['Home', '/'], ['Guides']])}<h1>Guides</h1><p class="lede">Answers to the questions law school applicants ask most.</p></div></header>
<div class="wrap g-list${many ? ' many' : ''}">${list}</div>
<section class="wrap sec split asks"><div class="side"><h2 class="sec-h">Questions the data answers</h2></div><ul role="list">${asks.map(([q, t, h]) => `<li><a href="${h}"><span>${q}</span><b>${t}${icon('arrow', 'go')}</b></a></li>`).join('')}</ul></section>`;
  return layout({ url: '/guides/', ...m, styles: ['story'], body, bodyClass: 'p-guides' });
}

module.exports = (ctx, meta) => { const all = read(); return { 'guides/index.html': hub(all, meta), ...Object.fromEntries(all.map((g, i) => [`guides/${g.slug}/index.html`, article(g, i, all)])) }; };
