#!/usr/bin/env node
/**
 * check-site.js: checks every page in the folder. Changes nothing. Run after build-site.js.
 *   - every internal link, asset and #anchor points at something that exists
 *   - one h1, a title, a description and a canonical that matches the address
 *   - structured data parses; no duplicate ids; no emojis; no "undefined" or "NaN" in the text
 *   - each profile shows the medians, class size and tuition that are in the data
 *   - each school has a pin and a map panel, and every figure in the panel is the one on its profile
 *   - nothing asks for theme.css or theme.js, which are gone
 * Exit code 1 if anything is wrong.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..'), SITE = 'https://atlaslegis.com', bad = [];
const SKIP = new Set(['.git', '.claude', 'node_modules', 'reports', 'data', 'scripts', 'workers', 'tmp', '_src', '_docs', 'assets']);
const walk = (d, o = []) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (SKIP.has(f.name)) continue; const p = path.join(d, f.name); if (f.isDirectory()) walk(p, o); else if (f.name.endsWith('.html')) o.push(p); } return o; };
const files = walk(ROOT), html = {}, ids = {};
const url = f => '/' + path.relative(ROOT, f).replace(/\\/g, '/').replace(/(^|\/)index\.html$/, '$1');
for (const f of files) { const s = fs.readFileSync(f, 'utf8'), u = url(f); html[u] = s; ids[u] = [...s.replace(/<script[\s\S]*?<\/script>/g, '').matchAll(/\sid="([^"]+)"/g)].map(m => m[1]); }
const target = p => { p = decodeURIComponent(p); if (p.endsWith('/')) return html[p] !== undefined ? p : null; if (html[p + '/'] !== undefined) return p + '/'; return html[p.replace(/index\.html$/, '')] !== undefined ? p.replace(/index\.html$/, '') : fs.existsSync(path.join(ROOT, p)) ? p : null; };
let links = 0;
for (const [u, s] of Object.entries(html)) {
  const say = m => bad.push(`${u}: ${m}`), text = s.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' '), ours = s.includes('Written by scripts/build-site.js'), stub = /http-equiv="refresh"/i.test(s);
  for (const m of text.replace(/<!--[\s\S]*?-->/g, '').matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    let h = m[1].replace(/&amp;/g, '&').replace(SITE, ''); if (/^(https?:|mailto:|tel:|data:|javascript:|\/\/)/.test(h) || h.includes('${')) continue; links++;
    const q = new URL(h || '/', SITE + u), p = h.startsWith('#') ? u : target(q.pathname); if (!p) { say(`broken link ${h}`); continue; }
    if (q.hash.length > 1 && ids[p] && !ids[p].includes(decodeURIComponent(q.hash.slice(1)))) say(`no such section ${h}`);
  }
  if (/["'(]\/?theme\.(css|js)/.test(s)) say('asks for theme.css or theme.js, which are gone');
  if (!ours || stub) continue;
  const h1 = (text.match(/<h1[\s>]/g) || []).length; if (h1 !== 1) say(`${h1} h1 headings`);
  if (!/<title>[^<]{8,}<\/title>/.test(s)) say('no title'); const no = /name="robots" content="noindex/.test(s); if (!no && !/<meta name="description" content="[^"]{40,}/.test(s)) say('no description');
  const c = (s.match(/rel="canonical" href="([^"]+)"/) || [])[1]; if (!no && c !== SITE + u) say(`canonical is ${c}`);
  for (const m of s.matchAll(/<script type="application\/(?:ld\+json|json)"[^>]*>([\s\S]*?)<\/script>/g)) try { JSON.parse(m[1]); } catch (e) { say('structured data does not parse'); }
  const dup = ids[u].filter((x, i, a) => a.indexOf(x) !== i); if (dup.length) say(`duplicate id ${[...new Set(dup)].join(', ')}`);
  const t = text.replace(/<[^>]+>/g, ' '); if (/\b(undefined|NaN|null)\b|\[object/.test(t)) say('undefined, NaN or null in the text');
  const e = s.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u); if (e) say(`emoji or symbol ${e[0]}`);
}
const { buildModel, mapDetail, data } = require('./lib/profile-model.js');
for (const slug of Object.keys(data().master)) {
  const u = `/schools/${slug}/`, s = html[u], m = data().master[slug]; if (!s) { bad.push(`${u}: missing`); continue; }
  const t = s.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' '), a = m.admissions, need = [buildModel(slug).name, String(a.lsat.p50), a.gpa.p50.toFixed(2), String(a.classSize)];
  const year = (m.financials.tuition.workedOut || m.financials.tuition).ftResident; if (year) need.push('$' + year.toLocaleString('en-US')); else bad.push(`${u}: no annual tuition in the data`);
  if ((m.financials.tuition.workedOut || {}).basis === 'per credit') need.push('Calculated: $');
  need.forEach(v => { if (!t.includes(v)) bad.push(`${u}: does not show ${v}`); });
}
// The map: pins from the page, panels from data/panels, both against the data and the profile.
const pins = Object.fromEntries(JSON.parse(html['/map/'].match(/id="map-data">([\s\S]*?)<\/script>/)[1]).map(p => [p[0], p])), dir = path.join(ROOT, 'data', 'panels'); let shared = 0;
const listed = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'law-schools.json'), 'utf8')).map(s => s.slug);
for (const f of fs.readdirSync(dir)) if (!listed.includes(f.replace('.json', ''))) bad.push(`data/panels/${f}: no such school on the map`);
for (const slug of listed) {
  const f = path.join(dir, slug + '.json'), say = m => bad.push(`map, ${slug}: ${m}`), page = html[`/schools/${slug}/`], a = data().master[slug].admissions; if (!pins[slug]) { say('no pin'); continue; } if (!fs.existsSync(f)) { say('no panel'); continue; }
  if ([a.lsat.p25, a.lsat.p50, a.lsat.p75, a.gpa.p25, a.gpa.p50, a.gpa.p75].join() !== pins[slug].slice(10, 16).join()) say('pin percentiles differ from the data');
  const h = JSON.parse(fs.readFileSync(f, 'utf8')).html;
  // Figures only the map shows: grants, conditional awards, and all full-time, long-term employment. These are checked against the data.
  const d = mapDetail(slug), usd = v => '$' + v.toLocaleString('en-US'), c = d.conditional, only = new Set([d.grant && usd(d.grant.p50), d.grant && [d.grant.p25, d.grant.p50, d.grant.p75].map(usd).join(' '), !c ? 'None reported' : c.given === 0 ? 'No students held one' : `${c.pct}% (${c.cut} of ${c.given})`, d.jobs && `${d.jobs.ftlt.pct}%`]);
  for (const m of h.matchAll(/<dd class="figure">[\s\S]*?<\/dd>|<p class="figure"><span>[\s\S]*?<\/p>|<p class="huge[\s\S]*?<\/p>/g)) { shared++; const t = m[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); if (!page.includes(m[0]) && !only.has(t)) say(`panel shows ${m[0].replace(/<[^>]+>/g, ' ').trim()}, neither the profile nor the data does`); }
  for (const m of h.matchAll(/\shref="(\/[^"]*)"/g)) { links++; if (!target(new URL(m[1].replace(/&amp;/g, '&'), SITE).pathname)) say(`broken link ${m[1]}`); }
}
console.log(`${files.length} pages, ${shared} panel figures and ${links} internal links checked. ${bad.length ? bad.length + ' problems:' : 'No problems.'}`);
bad.slice(0, 60).forEach(b => console.log('  ' + b)); process.exit(bad.length ? 1 : 0);
