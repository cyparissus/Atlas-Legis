#!/usr/bin/env node
/**
 * patch-analytics.js — puts the production-only Google tag into every HTML page.
 *
 * The tag loads gtag.js only on atlaslegis.com / www.atlaslegis.com. On any other
 * host (localhost, previews, file://) gtag() still exists, so page code never
 * breaks, but nothing is sent; alTrack() logs events to the console instead.
 *
 * Pages track events with alTrack(name, params). Never pass user-entered values
 * (LSAT, GPA, dollar amounts, addresses, search text) as params.
 *
 * Idempotent: replaces either the old inline snippet or a previous version of this
 * one (between the AL-ANALYTICS markers). Pages without a Google tag are skipped.
 *
 * Usage: node scripts/patch-analytics.js [--dry-run]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DRY_RUN = process.argv.includes('--dry-run');
const { ID, SNIPPET } = require('./lib/analytics-snippet.js');

const OLD = new RegExp(
  String.raw`(?:<!-- Google tag \(gtag\.js\)[^>]*-->\s*)?` +
  String.raw`<script async src="https://www\.googletagmanager\.com/gtag/js\?id=${ID}"></script>\s*` +
  String.raw`<script>[\s\S]*?gtag\(\s*["']config["']\s*,\s*["']${ID}["']\s*\)\s*;?\s*</script>`
);
const MARKED = /<!-- AL-ANALYTICS-START[\s\S]*?<!-- AL-ANALYTICS-END -->/;

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir)) {
    if (['.git', 'node_modules', 'reports', 'data', '.claude', 'workers', 'tmp', '_src', '_docs', 'assets'].includes(f)) continue;
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (f.endsWith('.html')) out.push(p);
  }
  return out;
}

let changed = 0, already = 0, skipped = [];
for (const file of walk(ROOT)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  if (rel.startsWith('scripts/')) continue; // templates are patched by hand
  const html = fs.readFileSync(file, 'utf8');
  if (html.includes('Written by scripts/build-site.js')) { already++; continue; } // the build adds the tag itself
  let out;
  if (MARKED.test(html)) out = html.replace(MARKED, SNIPPET);
  else if (OLD.test(html)) out = html.replace(OLD, SNIPPET);
  else { if (html.includes('googletagmanager')) skipped.push(rel + ' (unrecognised tag)'); continue; }
  if (out === html) { already++; continue; }
  if (!DRY_RUN) fs.writeFileSync(file, out, 'utf8');
  changed++;
}
console.log(`${DRY_RUN ? '[DRY RUN] ' : ''}patched ${changed}, unchanged ${already}`);
if (skipped.length) console.log('SKIPPED:\n  ' + skipped.join('\n  '));
