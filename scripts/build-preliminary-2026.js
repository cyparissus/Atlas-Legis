#!/usr/bin/env node
/**
 * build-preliminary-2026.js — converts the Spivey Consulting 2026 vs. 2025 tracker
 * CSV into data/preliminary_2026.json, keyed by Atlas Legis school slug.
 *
 * Only schools that report ALL SIX percentiles (LSAT 25/50/75 and GPA 25/50/75)
 * for 2026 are included. These are self-reported figures, not ABA 509 data.
 * Schools missing from the tracker can be added by hand, with a source URL, in
 * data/raw/preliminary-2026-manual.json.
 *
 * Usage:
 *   node scripts/build-preliminary-2026.js [--dry-run]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CSV_PATH = path.join(ROOT, 'data', 'raw', 'spivey-2026-tracker.csv');
const SCHOOLS_PATH = path.join(ROOT, 'data', 'law-schools.json');
const OUT_PATH = path.join(ROOT, 'data', 'preliminary_2026.json');
const MANUAL_PATH = path.join(ROOT, 'data', 'raw', 'preliminary-2026-manual.json');
const DRY_RUN = process.argv.includes('--dry-run');

// Column indices in the tracker's header row (row index 1 of the file).
const COL = {
  name: 0,
  lsat25: 1, lsat50: 2, lsat75: 3,
  gpa25: 11, gpa50: 12, gpa75: 13,
};

// ── CSV parsing ─────────────────────────────────────────────────────────────

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field); field = '';
    } else if (c === '\n') {
      row.push(field); field = '';
      rows.push(row); row = [];
    } else if (c !== '\r') {
      field += c;
    }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// ── name matching ───────────────────────────────────────────────────────────

// Spivey names schools by parent university; Atlas Legis names them by law school.
// Anything the token matcher cannot resolve on its own is pinned here.
const ALIASES = {
  'University of California-Los Angeles': 'ucla-school-of-law',
  'University of California-Berkeley': 'uc-berkeley-school-of-law',
  'University of California-Irvine': 'uc-irvine-school-of-law',
  'University of California-Davis': 'uc-davis-school-of-law',
  'University of California-San Francisco': 'uc-college-of-the-law-san-francisco',
  'Yeshiva University (Cardozo)': 'cardozo-school-of-law',
  'Brigham Young University': 'byu-j-reuben-clark-law-school',
  'University of St. Thomas (Minnesota)': 'university-of-st-thomas-school-of-law',
  'Loyola Marymount University-Los Angeles': 'loyola-law-school-los-angeles',
  'University of Nevada-Las Vegas': 'unlv-william-s-boyd-school-of-law',
  'University of the Pacific': 'university-of-the-pacific-mcgeorge-school-of-law',
  'William & Mary': 'william-mary-law-school',
  'Texas A&M University': 'texas-a-m-university-school-of-law',
  'Boston University': 'boston-university-school-of-law',
  'Boston College': 'boston-college-law-school',
  'University of Florida': 'university-of-florida-levin-college-of-law',
  'American University': 'american-university-washington-college-of-law',
  'University of Southern California': 'usc-gould-school-of-law',
  // These three shared a token majority with the wrong school and matched it
  // outright — NYU and CUNY both landed on New York Law School, SMU on
  // Southern University Law Center. Pin them before they report and overwrite.
  'New York University': 'nyu-school-of-law',
  'City University of New York': 'cuny-school-of-law',
  'Southern Methodist University': 'smu-dedman-school-of-law',
  // The rest tie against a same-state sibling and fall through unmatched.
  'University of Pennsylvania': 'penn-carey-law',
  'Indiana University-Bloomington': 'indiana-university-maurer-school-of-law',
  'Indiana University-Indianapolis': 'indiana-university-mckinney-school-of-law',
  'University of Arizona': 'university-of-arizona-james-e-rogers-college-of-law',
  'Louisiana State University': 'lsu-paul-m-hebert-law-center',
  'University of Mississippi': 'university-of-mississippi-school-of-law',
  'Mississippi College': 'mississippi-college-school-of-law',
  'University of Arkansas-Little Rock': 'ua-little-rock-bowen-school-of-law',
  'St. Thomas University (Florida)': 'st-thomas-university-school-of-law',
  // Names as of the 2026-12-15 tracker, which renamed many rows (abbreviations
  // in parentheses, commas in place of hyphens). Pinned to the slugs the old
  // names resolved to, so no school silently drops out or swaps.
  'New York University (NYU)': 'nyu-school-of-law',
  'University of Virginia (UVA)': 'university-of-virginia-school-of-law',
  'Washington University in Saint Louis (WashU)': 'washington-university-in-st-louis-school-of-law',
  'University of California, Berkeley': 'uc-berkeley-school-of-law',
  'University of California, Los Angeles (UCLA)': 'ucla-school-of-law',
  'University of California, Irvine': 'uc-irvine-school-of-law',
  'University of California, Davis': 'uc-davis-school-of-law',
  'University of California, San Francisco (UC Law SF)': 'uc-college-of-the-law-san-francisco',
  'University of Southern California (USC)': 'usc-gould-school-of-law',
  'Southern Methodist University (SMU)': 'smu-dedman-school-of-law',
  'Washington & Lee University': 'washington-and-lee-university-school-of-law',
  'Indiana University Bloomington': 'indiana-university-maurer-school-of-law',
  'Indiana University Indianapolis': 'indiana-university-mckinney-school-of-law',
  'Chicago-Kent': 'chicago-kent-college-of-law-iit',
  'Loyola University Chicago': 'loyola-university-chicago-school-of-law',
  'University of Connecticut (UConn)': 'university-of-connecticut-school-of-law',
  'University of St. Thomas (Minneapolis)': 'university-of-st-thomas-school-of-law',
  'Louisiana State University (LSU)': 'lsu-paul-m-hebert-law-center',
  'Penn State Dickinson': 'penn-state-dickinson-law',
  'High Point University': 'kenneth-f-kahn-school-of-law-at-high-point-university',
  'University of Arkansas, Fayetteville': 'university-of-arkansas-school-of-law',
  'University of Arkansas, Little Rock': 'ua-little-rock-bowen-school-of-law',
  'City University of New York (CUNY)': 'cuny-school-of-law',
  'South Texas College of Law': 'south-texas-college-of-law-houston',
  'University of North Texas at Dallas': 'university-of-north-texas-dallas-college-of-law',
  'Jacksonville University': 'jacksonville-university-school-of-law',
  'Loyola University New Orleans': 'loyola-university-new-orleans-college-of-law',
  'New England Law Boston': 'new-england-law-boston',
  'University of Illinois Chicago': 'university-of-illinois-chicago-school-of-law',
  'Touro University': 'touro-university-jacob-d-fuchsberg-law-center',
  'St. Thomas University (Miami)': 'st-thomas-university-school-of-law',
  'University of Massachusetts Dartmouth': 'university-of-massachusetts-school-of-law',
  'Lincoln Memorial University': 'lincoln-memorial-university-duncan-school-of-law',
  'Mississippi Christian University (formerly Mississippi College)': 'mississippi-college-school-of-law',
  'University of the District of Columbia (UDC)': 'university-of-the-district-of-columbia-david-a-clarke-school-of-law',
};

const STOPWORDS = new Set([
  'university', 'school', 'law', 'college', 'of', 'the', 'at', 'and',
  'center', 'institute',
]);

function tokens(name) {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(t => t && !STOPWORDS.has(t));
}

function score(csvName, school) {
  const a = new Set(tokens(csvName));
  const b = new Set(tokens(school.name));
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  // Jaccard-ish, biased toward covering the CSV name's tokens: the law school's
  // own name usually carries extra donor/benefactor tokens the tracker omits.
  return shared / a.size + shared / b.size / 2;
}

function matchSchool(csvName, schools) {
  const alias = ALIASES[csvName];
  if (alias) {
    const hit = schools.find(s => s.slug === alias);
    if (!hit) throw new Error(`alias slug not found in law-schools.json: ${alias}`);
    return { school: hit, how: 'alias' };
  }
  const ranked = schools
    .map(s => ({ s, score: score(csvName, s) }))
    .sort((x, y) => y.score - x.score);
  const best = ranked[0], next = ranked[1];
  // Require a full token cover of the CSV name and a clear gap to the runner-up.
  if (best.score >= 1.0 && best.score - next.score >= 0.15) {
    return { school: best.s, how: 'tokens' };
  }
  return { school: null, best: best, next: next };
}

// ── main ────────────────────────────────────────────────────────────────────

const rows = parseCsv(fs.readFileSync(CSV_PATH, 'utf8')).slice(2);
const schools = JSON.parse(fs.readFileSync(SCHOOLS_PATH, 'utf8'));

const out = {};
const skippedIncomplete = [];
const unmatched = [];
let seen = 0;

for (const r of rows) {
  const name = (r[COL.name] || '').trim();
  if (!name) continue;
  seen++;

  const raw = {
    lsat25: (r[COL.lsat25] || '').trim(),
    lsat50: (r[COL.lsat50] || '').trim(),
    lsat75: (r[COL.lsat75] || '').trim(),
    gpa25: (r[COL.gpa25] || '').trim(),
    gpa50: (r[COL.gpa50] || '').trim(),
    gpa75: (r[COL.gpa75] || '').trim(),
  };

  // Gate: every one of the six percentiles must be present.
  if (Object.values(raw).some(v => v === '')) {
    if (Object.values(raw).some(v => v !== '')) skippedIncomplete.push(name);
    continue;
  }

  const { school, best } = matchSchool(name, schools);
  if (!school) {
    unmatched.push(`${name} (closest: ${best.s.name}, score ${best.score.toFixed(2)})`);
    continue;
  }

  // Two tracker rows resolving to one slug means a bad match, not a real
  // duplicate — fail loudly rather than let the later row overwrite the earlier.
  if (out[school.slug]) {
    throw new Error(
      `slug collision on ${school.slug}: "${out[school.slug].trackerName}" and "${name}" ` +
      `both matched ${school.name}. Add an ALIASES entry for the wrong one.`
    );
  }

  out[school.slug] = {
    name: school.name,
    trackerName: name,
    lsat25: Number(raw.lsat25),
    lsat50: Number(raw.lsat50),
    lsat75: Number(raw.lsat75),
    gpa25: Number(raw.gpa25),
    gpa50: Number(raw.gpa50),
    gpa75: Number(raw.gpa75),
  };
}

// ── manual entries ──────────────────────────────────────────────────────────
// Schools that published a full 2026 profile on their own site before Spivey
// added it to the tracker. The tracker wins when it has all six percentiles.
const manualOverlap = [];
if (fs.existsSync(MANUAL_PATH)) {
  const manual = JSON.parse(fs.readFileSync(MANUAL_PATH, 'utf8')).schools || {};
  for (const [slug, m] of Object.entries(manual)) {
    const school = schools.find(s => s.slug === slug);
    if (!school) throw new Error(`manual entry slug not found in law-schools.json: ${slug}`);
    const keys = ['lsat25', 'lsat50', 'lsat75', 'gpa25', 'gpa50', 'gpa75'];
    if (keys.some(k => typeof m[k] !== 'number')) {
      throw new Error(`manual entry ${slug} is missing one of the six percentiles`);
    }
    if (!m.source) throw new Error(`manual entry ${slug} needs a source URL`);
    if (out[slug]) { manualOverlap.push(slug); continue; }
    out[slug] = { name: school.name, source: m.source };
    keys.forEach(k => { out[slug][k] = m[k]; });
  }
}

const payload = {
  label: 'Fall 2026 (self-reported)',
  official: false,
  source: 'Spivey Consulting Group, 2026 vs. 2025 Law School Medians and Class Size Tracker; entries with their own "source" URL were taken from the school\'s website',
  disclaimer: 'Self-reported by the schools and not yet verified against ABA 509 disclosures.',
  generated: new Date().toLocaleDateString('en-CA'), // local YYYY-MM-DD, not UTC,
  schools: out,
};

const sorted = {};
Object.keys(out).sort().forEach(k => { sorted[k] = out[k]; });
payload.schools = sorted;

if (!DRY_RUN) {
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
}

console.log(`${DRY_RUN ? '[DRY RUN] ' : ''}Read ${seen} tracker rows.`);
console.log(`Included ${Object.keys(sorted).length} schools with all six 2026 percentiles.`);
console.log(`Skipped ${skippedIncomplete.length} with partial 2026 data.`);
const manualUsed = Object.values(sorted).filter(s => s.source).length;
if (manualUsed) console.log(`(${manualUsed} of the included schools come from data/raw/preliminary-2026-manual.json.)`);
if (manualOverlap.length) {
  console.log(`\nNOTICE: the tracker now has full data for these manual entries; the tracker was used. Remove them from the manual file:`);
  manualOverlap.forEach(s => console.log(' - ' + s));
}
if (unmatched.length) {
  console.log(`\nUNMATCHED (${unmatched.length}) — needs an ALIASES entry:`);
  unmatched.forEach(u => console.log(' - ' + u));
}
