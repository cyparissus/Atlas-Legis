#!/usr/bin/env node
/**
 * update-aba-2026-data.js: writes the official 2026 ABA 509 figures into the
 * site's data files. Employment and bar passage are untouched (not in the 2026
 * release yet).
 *
 *   data/master.json            admissions, tuition, grants, conditional scholarships
 *   data/law-schools.json       the flat copy the map, finder and estimator read
 *   data/scholarship_data.json  the estimator's per-school inputs (2026 only)
 *   data/tuition_data.json      the estimator's tuition fallback
 *   data/admissions_history.json  2025 -> 2026 percentiles (Docket's trend clue)
 *   debt-planner/index.html     its embedded tuition table
 *
 * Before overwriting, the 2025 admissions figures are saved to
 * data/raw/aba509-2025-admissions.json, which the page patcher and the medians
 * page use for the year-over-year comparison. Re-running is safe: the snapshot is
 * only written if it does not exist yet.
 *
 * Usage: node scripts/update-aba-2026-data.js [--dry-run]
 * Run convert-aba509-xlsx.py first.
 */
const fs = require('fs');
const path = require('path');
const { load, ROOT } = require('./lib/aba-2026.js');

const DRY = process.argv.includes('--dry-run');
const P = (...a) => path.join(ROOT, ...a);
const readJson = f => JSON.parse(fs.readFileSync(P(f), 'utf8'));
// Keep each file's own indentation and line endings so diffs stay readable.
const styleOf = f => {
  if (!fs.existsSync(P(f))) return { indent: 1, crlf: false };
  const raw = fs.readFileSync(P(f), 'utf8');
  return { indent: ((raw.match(/^[{\[]\r?\n( +)/) || [, ''])[1] || '').length, crlf: raw.includes('\r\n') };
};
const writeJson = (f, obj) => {
  const { indent, crlf } = styleOf(f);
  let out = JSON.stringify(obj, null, indent || undefined) + (indent ? '\n' : '');
  if (crlf) out = out.replace(/\n/g, '\r\n');
  if (!DRY) fs.writeFileSync(P(f), out, 'utf8');
};

const NEW_NAMES = {
  // slug -> display name, for schools renamed in 2026
  'mississippi-college-school-of-law': 'Mississippi Christian University School of Law',
};

const { bySlug, problems } = load();
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

const master = readJson('data/master.json');
const lawSchools = readJson('data/law-schools.json');
const schol = readJson('data/scholarship_data.json');
const tuitionData = readJson('data/tuition_data.json');
const notes = [];

// ── 2025 snapshot ────────────────────────────────────────────────────────────
const SNAP = 'data/raw/aba509-2025-admissions.json';
if (!fs.existsSync(P(SNAP))) {
  const snap = {};
  for (const [slug, s] of Object.entries(master.schools)) {
    const a = s.admissions;
    snap[slug] = { lsat: a.lsat, gpa: a.gpa, acceptRate: a.acceptRate, classSize: a.classSize, tuition: s.financials.tuition.ftResident };
  }
  writeJson(SNAP, { year: 2025, note: 'ABA 509 admissions figures the site showed before the 2026 update', schools: snap });
  console.log('saved 2025 snapshot to ' + SNAP);
}

// ── helpers ──────────────────────────────────────────────────────────────────
const pos = v => (v != null && v > 0 ? v : null);

// The ABA sheet reports % receiving grants; two schools have impossible values
// (Ohio Northern 300%: 219 FT students receiving grants but 73 FT students;
// Creighton 101%). Where more students receive grants than are enrolled, use the
// larger count as the denominator and recompute the tier shares from the counts.
function fixGrants(slug, g) {
  const p = g.ftPercentReceiving;
  if (p == null || p <= 100) return { students: g.ftStudents, pct: p, tiers: tierPct(g.tiersPct) };
  const den = Math.max(g.ftStudents || 0, g.ftReceiving || 0);
  const tc = g.tiersCount, r = v => (v == null ? null : Math.round((100 * v) / den));
  notes.push(`${slug}: ABA sheet says ${g.ftReceiving} of ${g.ftStudents} FT students receive grants (${p}%); using ${den} as the FT total`);
  return {
    students: den,
    pct: Math.round((100 * g.ftReceiving) / den),
    tiers: { lessThanHalf: r(tc.lessThanHalf), halfToFull: r(tc.halfToFull), full: r(tc.full), moreThanFull: r(tc.moreThanFull) },
  };
}

// A few schools' grant percentiles are reversed in the ABA sheet (25th above the
// 75th). Percentiles are ordered by definition, so put them back in order.
function orderedAmounts(slug, a) {
  const v = [a.p25, a.p50, a.p75];
  if (v.some(x => x == null) || (v[0] <= v[1] && v[1] <= v[2])) return { ...a };
  const [p25, p50, p75] = v.slice().sort((x, y) => x - y);
  notes.push(`${slug}: grant percentiles out of order in the ABA sheet (${v.join(' / ')}); sorted`);
  return { p25, p50, p75 };
}

function conditional(c) {
  if (c.offers === 'Y') return { inSection: c.entering ?? 0, outSection: c.reduced ?? 0 };
  return { inSection: 'None', outSection: 'None' };
}

const tierPct = t => ({ lessThanHalf: t.lessThanHalf, halfToFull: t.halfToFull, full: t.full, moreThanFull: t.moreThanFull });

// ── master.json ──────────────────────────────────────────────────────────────
for (const [slug, { d }] of Object.entries(bySlug)) {
  const s = master.schools[slug];
  const a = d.admissions, g = d.grants, t = d.tuition;
  if (NEW_NAMES[slug]) s.name = NEW_NAMES[slug];
  Object.assign(s.admissions, {
    acceptRate: a.acceptRate,
    classSize: a.classSize,
    lsat: { ...a.lsat },
    gpa: { ...a.gpa },
    conditionalScholarships: conditional(d.conditional),
  });
  s.financials.tuition = {
    // master.json has always stored a missing annual tuition as 0 (Docket and
    // the map both treat 0 as missing); keep that convention.
    ftResident: pos(t.ftResident) ?? 0,
    ftNonResident: pos(t.ftNonResident),
    ptResident: pos(t.ptResident),
    ptNonResident: pos(t.ptNonResident),
    ftResidentPerCredit: pos(t.ftResidentPerCredit),
  };
  const needBased = (schol.schools[bySlug[slug].siteKey] || {}).needBased ?? false;
  const fg = fixGrants(slug, g);
  s.financials.grants = {
    percentReceiving: fg.pct,
    needBased,
    tiers: fg.tiers,
    amounts: orderedAmounts(slug, g.amountsFT),
    amountsAlt: null,
    ftStudents: fg.students,
    ftReceiving: g.ftReceiving,
    tierCounts: { ...g.tiersCount },
  };
  s.application = {
    deadline: d.basics.appDeadline,
    fee: d.basics.appFee,
    feeText: d.basics.appFeeRaw,
  };
  if (t.ftResident == null) notes.push(`${slug}: no annual full-time tuition in the 2026 sheet${t.ftResidentPerCredit ? ` (per credit $${t.ftResidentPerCredit})` : ''}`);
  else if (t.ftResident === 0) notes.push(`${slug}: annual full-time tuition reported as $0${t.ftResidentPerCredit ? ` (per credit $${t.ftResidentPerCredit})` : ''}`);
}
master.meta.generatedAt = new Date().toISOString().slice(0, 10);
master.meta.abaYear = 2026;
master.meta.sources = ['ABA Standard 509 Information Reports (2026)', 'ABA Employment Summary (Class of 2025)', 'law-schools.json', 'employment.json'];
writeJson('data/master.json', master);

// ── law-schools.json ─────────────────────────────────────────────────────────
for (const row of lawSchools) {
  const s = master.schools[row.slug];
  if (!s || !bySlug[row.slug]) { notes.push(`law-schools.json: ${row.slug} not updated`); continue; }
  const a = s.admissions, f = s.financials;
  if (NEW_NAMES[row.slug]) row.name = NEW_NAMES[row.slug];
  Object.assign(row, {
    lsat25: a.lsat.p25, lsat50: a.lsat.p50, lsat75: a.lsat.p75,
    gpa25: a.gpa.p25, gpa50: a.gpa.p50, gpa75: a.gpa.p75,
    tuition: f.tuition.ftResident || 0,
    acceptRate: a.acceptRate, classSize: a.classSize,
    condIn: a.conditionalScholarships.inSection, condOut: a.conditionalScholarships.outSection,
    grantP25: f.grants.amounts.p25, grantP50: f.grants.amounts.p50, grantP75: f.grants.amounts.p75,
    tuitionNonRes: f.tuition.ftNonResident != null && f.tuition.ftNonResident !== f.tuition.ftResident ? f.tuition.ftNonResident : null,
  });
}
writeJson('data/law-schools.json', lawSchools);

// ── scholarship_data.json ────────────────────────────────────────────────────
for (const [slug, { siteKey, d }] of Object.entries(bySlug)) {
  const s = master.schools[slug];
  const prev = schol.schools[siteKey] || {};
  schol.schools[siteKey] = {
    lsat: { ...d.admissions.lsat },
    gpa: { ...d.admissions.gpa },
    grants: {
      percentReceiving: s.financials.grants.percentReceiving,
      tiers: { ...s.financials.grants.tiers },
      amounts: { ...s.financials.grants.amounts },
    },
    needBased: prev.needBased ?? false,
    tuition: {
      ftResident: pos(d.tuition.ftResident),
      ftNonResident: pos(d.tuition.ftNonResident),
      ptResident: pos(d.tuition.ptResident),
      ptNonResident: pos(d.tuition.ptNonResident),
    },
  };
}
schol.metadata = {
  generatedAt: master.meta.generatedAt,
  yearsIncluded: [2026],
  schoolCount: Object.keys(schol.schools).length,
  hasTuitionData: true,
  source: 'ABA Standard 509 Information Reports, 2026 release (single year). LSAT/GPA from the All-students columns; grants and tuition from the Full-Time columns.',
};
writeJson('data/scholarship_data.json', schol);

// ── tuition_data.json ────────────────────────────────────────────────────────
const norm = n => n.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9 ]+/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim();
const tdKeys = new Set(Object.keys(tuitionData.schools));
for (const [slug, { siteKey }] of Object.entries(bySlug)) {
  const k = norm(siteKey);
  if (!tdKeys.has(k)) notes.push(`tuition_data.json: adding key "${k}"`);
  tuitionData.schools[k] = { ...schol.schools[siteKey].tuition };
}
writeJson('data/tuition_data.json', tuitionData);

// ── admissions_history.json ──────────────────────────────────────────────────
// Docket reads the first and last entry for its "median LSAT change" clue.
const snap = readJson(SNAP).schools;
const hist = {};
for (const slug of Object.keys(master.schools)) {
  const o = snap[slug], a = master.schools[slug].admissions;
  const row = (l, g) => ({ lsat75: l.p75, lsat50: l.p50, lsat25: l.p25, gpa75: g.p75, gpa50: g.p50, gpa25: g.p25 });
  hist[slug] = {};
  if (o && o.lsat && o.lsat.p50) hist[slug]['2025'] = row(o.lsat, o.gpa);
  hist[slug]['2026'] = row(a.lsat, a.gpa);
}
writeJson('data/admissions_history.json', hist);

// ── debt-planner embedded tuition ────────────────────────────────────────────
{
  const f = P('debt-planner', 'index.html');
  let html = fs.readFileSync(f, 'utf8');
  let n = 0;
  html = html.replace(/\['([a-z0-9-]+)',('(?:[^'\\]|\\.)*'|"[^"]*"),(null|\d+),'((?:[^'\\]|\\.)*)','([A-Z]{2})'(?:,(\d+))?\]/g, (m, slug, name, tu, city, st) => {
    const s = master.schools[slug];
    if (!s) return m;
    n++;
    const t = s.financials.tuition;
    const res = pos(t.ftResident);
    const nr = t.ftNonResident != null && res != null && t.ftNonResident !== res ? `,${t.ftNonResident}` : '';
    const nm = NEW_NAMES[slug] ? "'Mississippi Christian University'" : name;
    return `['${slug}',${nm},${res ?? 'null'},'${city}','${st}'${nr}]`;
  });
  console.log(`debt planner: ${n} rows updated`);
  if (!DRY) fs.writeFileSync(f, html, 'utf8');
}

console.log(`${DRY ? '[DRY RUN] ' : ''}updated ${Object.keys(bySlug).length} schools`);
if (notes.length) console.log('NOTES:\n  ' + notes.join('\n  '));
