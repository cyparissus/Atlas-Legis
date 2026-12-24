#!/usr/bin/env node
/**
 * update-jobs-data.js: copies the ABA's own counts of full-time, long-term jobs (all of
 * them, and those that require bar admission) into the site's data. Run after convert-employment-xlsx.py.
 *
 *   node scripts/update-jobs-data.js [--dry-run]
 *
 * Writes  data/master.json                employment.barRequired  { ftlt, funded }, employment.ftlt
 *         data/unemployed_seeking.json    graduates unemployed and seeking, by slug
 * The class comes from employmentClass in _src/release.json. Nothing is written if any
 * school's graduate total differs from the one already in master.json.
 */
const fs = require('fs');
const path = require('path');
const { release, estimatorSlugs, RENAMED, ROOT } = require('./lib/aba.js');
const DRY = process.argv.includes('--dry-run'), P = f => path.join(ROOT, f), read = f => JSON.parse(fs.readFileSync(P(f), 'utf8'));

const raw = read(`data/raw/employment-${release.employmentClass}.json`), master = read('data/master.json'), slugs = estimatorSlugs(), seeking = {}, bad = [], moved = [];
for (const [aba, d] of Object.entries(raw.schools)) {
  const slug = slugs[RENAMED[aba] || aba], s = slug && master.schools[slug];
  if (!s) { bad.push(`no school on the site for "${aba}"`); continue; }
  if (!s.employment) { bad.push(`${slug}: in the workbook but has no employment record`); continue; }
  if (s.employment.graduates !== d.graduates) { bad.push(`${slug}: workbook has ${d.graduates} graduates, master.json has ${s.employment.graduates}`); continue; }
  const old = s.employment.barRequired; if (!old || old.ftlt !== d.barFTLT) moved.push(slug);
  s.employment.barRequired = { ftlt: d.barFTLT, funded: d.barFundedFTLT || 0 };
  s.employment.ftlt = d.allFTLT;
  seeking[slug] = d.seeking;
}
Object.values(master.schools).filter(s => s.employment && !(s.slug in seeking)).forEach(s => bad.push(`${s.slug}: has an employment record but is not in the workbook`));
if (bad.length) { console.error('Nothing written:\n  ' + bad.join('\n  ')); process.exit(1); }
const before = read('data/unemployed_seeking.json'), changed = Object.keys(seeking).filter(k => before[k] !== seeking[k]);
console.log(`${DRY ? '[DRY RUN] ' : ''}${Object.keys(seeking).length} schools matched, ${moved.length} bar-admission counts and ${changed.length} seeking counts changed`);
if (!DRY) {
  fs.writeFileSync(P('data/master.json'), JSON.stringify(master), 'utf8');
  if (changed.length) fs.writeFileSync(P('data/unemployed_seeking.json'), JSON.stringify(seeking), 'utf8');
}
