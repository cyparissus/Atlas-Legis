/**
 * aba-2026.js: loads data/raw/aba509-2026.json (made by convert-aba509-xlsx.py)
 * and joins it to the site's schools.
 *
 * The site keys scholarship_data.json by the ABA school name and everything else
 * by slug. The ABA renamed two schools in 2026; RENAMED maps the new ABA name to
 * the key the site already uses, so slugs and URLs do not change.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const RAW = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'raw', 'aba509-2026.json'), 'utf8'));

const RENAMED = {
  'High Point University': 'Kenneth F. Kahn School of Law at High Point University',
  'Mississippi Christian University': 'Mississippi College',
};

// ABA name -> slug, as the scholarship estimator links them.
function estimatorSlugs() {
  const html = fs.readFileSync(path.join(ROOT, 'scholarship-estimator', 'index.html'), 'utf8');
  const m = html.match(/const SCHOOL_SLUGS = (\{[\s\S]*?\n\});/);
  if (!m) throw new Error('SCHOOL_SLUGS not found in scholarship-estimator/index.html');
  return Function('return ' + m[1])();
}

function load() {
  const SLUGS = estimatorSlugs();
  const master = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'master.json'), 'utf8'));
  const bySlug = {};   // slug -> { abaName, siteKey, d }
  const problems = [];
  for (const [abaName, d] of Object.entries(RAW.schools)) {
    const siteKey = RENAMED[abaName] || abaName;
    const slug = SLUGS[siteKey];
    if (!slug) { problems.push(`no slug for ABA name "${abaName}"`); continue; }
    if (!master.schools[slug]) { problems.push(`slug ${slug} (${abaName}) not in master.json`); continue; }
    if (bySlug[slug]) { problems.push(`two ABA names map to ${slug}`); continue; }
    bySlug[slug] = { abaName, siteKey, d };
  }
  for (const slug of Object.keys(master.schools)) if (!bySlug[slug]) problems.push(`master school ${slug} has no 2026 ABA row`);
  return { year: RAW.year, bySlug, problems, RENAMED };
}

module.exports = { load, RENAMED, ROOT };
