/**
 * profile-model.js: everything a school profile shows, derived from the data files.
 *
 * Sources
 *   data/master.json                      admissions, tuition, grants, jobs, bar passage, rank
 *   data/admissions_history.json          prior-year percentiles
 *   data/median_history.json              full-time medians by year (the trend charts)
 *   data/raw/aba509-<year>.json           per-credit tuition, deadline and fee
 *   data/unemployed_seeking.json          graduates unemployed and seeking (ABA employment workbook)
 *   data/profile-overrides.json           the few values where a page is the authority
 *   _src/release.json                     which year is which
 *
 * No HTML in here: scripts/lib/render/profile.js turns the model into a page, and
 * the checks in scripts/check-site.js compare pages against this model.
 */
const fs = require('fs');
const path = require('path');
const aba = require('./aba.js');

const ROOT = path.join(__dirname, '..', '..');
const json = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const jsonIf = (f, d) => (fs.existsSync(path.join(ROOT, f)) ? json(f) : d);

const release = json('_src/release.json');
const YEAR = release.year, PREV = release.prev;

const SMALL_SAMPLE = 10;   // first-time takers below which the bar rate carries a caution

const money = v => '$' + Math.round(v).toLocaleString('en-US');
const f2 = v => Number(v).toFixed(2);
// One decimal, halves to even (6.25 -> 6.2): how the published pages have always rounded.
const share = (n, d) => {
  const x = (1000 * n) / d, r = Math.round(x);
  return (Math.abs(x % 1 - 0.5) < 1e-9 && r % 2 ? r - 1 : r) / 10;
};
const trim = v => String(v);                                      // 1 -> "1", 42.4 -> "42.4"

let cache = null;
function data() {
  if (cache) return cache;
  const master = json('data/master.json').schools;
  cache = {
    master,
    history: json('data/admissions_history.json'),
    medians: json('data/median_history.json'),
    unemployed: json('data/unemployed_seeking.json'),
    raw: aba.load().bySlug,
    overrides: jsonIf('data/profile-overrides.json', {}),
  };
  return cache;
}

// ── scales for the range bars ────────────────────────────────────────────────
function lsatDomain(lo25, hi75) {
  let lo = Math.max(120, Math.floor((lo25 - 8) / 5) * 5);
  let hi = Math.min(180, Math.ceil((hi75 + 8) / 5) * 5);
  if (hi - lo < 15) hi = lo + 15;
  return [lo, hi];
}
function gpaDomain(lo25, hi75) {
  const lo = Math.max(2.0, Math.floor((lo25 - 0.35) * 10) / 10);
  let hi = Math.min(4.0, Math.ceil((hi75 + 0.25) * 10) / 10);
  if (hi - lo < 0.6) hi = Math.min(4.0, lo + 0.6);
  return [lo, hi];
}
const pos = (v, lo, hi) => Math.max(0, Math.min(100, (100 * (v - lo)) / (hi - lo)));

// ── pieces ───────────────────────────────────────────────────────────────────
function change(cur, old, dec) {
  if (old == null) return null;
  const d = cur - old;
  return Math.abs(d) < Math.pow(10, -dec) / 2 ? 0 : +d.toFixed(dec);
}

function metric(label, cur, old, dec, unit, high) {
  const d = change(cur, old, dec);
  let dir = 'flat', badge = 'New data', sub = `Class of ${YEAR}`;
  if (d === 0) { badge = 'No change'; sub = `Same as Class of ${PREV} (${old.toFixed(dec)})`; }
  else if (d != null) { dir = d > 0 ? 'up' : 'down'; badge = `${Math.abs(d).toFixed(dec)}${unit}`.replace(/^1 pts$/, '1 pt'); sub = `vs. Class of ${PREV} (${old.toFixed(dec)})`; }
  if (high) sub += ` · ${high}`;
  return { label, value: cur.toFixed(dec), dir, badge, sub };
}

function range(name, cur, old, dec, [lo, hi], scaleDec) {
  const row = {
    name, dec, p25: cur.p25, p50: cur.p50, p75: cur.p75,
    band: [pos(cur.p25, lo, hi), pos(cur.p75, lo, hi)], mark: pos(cur.p50, lo, hi),
    scale: [Number(lo).toFixed(scaleDec), Number(hi).toFixed(scaleDec)], prev: null,
  };
  if (old && old.p50 != null) {
    row.prev = { p25: old.p25, p50: old.p50, p75: old.p75, change: change(cur.p50, old.p50, dec),
      band: [pos(old.p25, lo, hi), pos(old.p75, lo, hi)], mark: pos(old.p50, lo, hi) };
  }
  return row;
}

function tuitionText(s, d) {
  const t = s.financials.tuition.workedOut || s.financials.tuition;
  const res = t.ftResident > 0 ? t.ftResident : null, nr = t.ftNonResident;
  if (res != null && nr != null && nr !== res) return `${money(res)} in-state / ${money(nr)} out-of-state`;
  if (res != null) return money(res);
  return null;
}
// How the year was worked out, for schools that report only a price per credit.
function tuitionNote(s) {
  const w = s.financials.tuition.workedOut;
  if (!w || w.basis !== 'per credit') return null;
  return `Calculated: ${money(w.perCredit)}${w.perCreditNonResident ? ` in-state or ${money(w.perCreditNonResident)} out-of-state` : ''} per credit × ${w.creditHours} required credits ÷ 3 years. The bill can be lower where a school caps full-time charges.`;
}

function employment(s) {
  const e = s.employment;
  if (!e || !e.graduates) return null;
  const g = e.graduates, L = e.lawFirms, C = e.clerkships, S = e.sectors;
  const bars = [
    { label: 'Any Law Firm', small: 'incl. BigLaw', n: L.total, sub: (L.s500 || 0) + (L.biglaw || 0), subLabel: 'BigLaw, 251+ attorneys' },
    { label: 'Government', n: S.government },
    { label: 'Business & Industry', n: S.business },
    { label: 'JD Advantage', n: S.jdAdvantaged },
    { label: 'Public Interest', n: S.publicInterest },
    { label: 'All Clerkships', small: 'incl. federal', n: C.total, sub: C.federal, subLabel: 'Federal clerkships' },
    { label: 'Unemployed, Seeking', n: data().unemployed[s.slug] },
    { label: 'Education', n: S.education },
  ];
  // The ABA's own count of full-time, long-term jobs requiring bar admission (scripts/update-jobs-data.js). It includes jobs the school funds.
  if (!e.barRequired) throw new Error(`${s.slug}: no bar-admission job count. Run scripts/update-jobs-data.js.`);
  const { ftlt, funded } = e.barRequired;
  return { graduates: g, barRequired: share(ftlt, g), barCount: ftlt, barFunded: funded, barText: `${ftlt} of ${g} graduates${funded ? `, including ${funded} in ${funded === 1 ? 'a job' : 'jobs'} the school funds` : ''}`,
    bars: bars.map(b => ({ ...b, pct: share(b.n || 0, g), subPct: b.sub != null ? share(b.sub, g) : null })), states: e.stateDistribution || [] };
}

function scholarships(s) {
  const g = s.financials.grants, total = g.ftStudents || 0;
  if (!total) return null;
  const tc = g.tierCounts || {};
  const rows = [
    ['No scholarship', Math.max(0, total - (g.ftReceiving || 0))],
    ['Less than ½ tuition', tc.lessThanHalf || 0],
    ['Half to full tuition', tc.halfToFull || 0],
    ['Full tuition', tc.full || 0],
    ['More than full tuition', tc.moreThanFull || 0],
  ].map(([label, n], i) => ({ label, n, tone: i, pct: Math.min(100, (100 * n) / total) }));
  return { total, receiving: g.ftReceiving || 0, rows };
}

function trend(slug) {
  const h = data().medians[slug];
  if (!h) return null;
  const n = h.years.length, last = h.years[n - 1];
  const t = { years: h.years, lsat: h.lsat, gpa: h.gpa, gpaShape: h.gpaShape || null, n, current: last === YEAR };
  // A new high counts only while the series runs to the current year.
  t.lsatHigh = t.current && h.lsat[n - 1] >= Math.max(...h.lsat.slice(0, -1)) + 0.5;
  t.gpaHigh = t.current && !!h.gpa && h.gpa[n - 1] >= Math.max(...h.gpa.slice(0, -1)) + 0.005;
  return t;
}

function insights(s, t, sr, prev) {
  const a = s.admissions, items = [];
  const phrase = (dl, dec, unit) => (Math.abs(dl) < Math.pow(10, -dec) / 2 ? 'unchanged' : `${dl > 0 ? 'up' : 'down'} ${Math.abs(dl).toFixed(dec)}${unit}`.replace(/ 1 pts$/, ' 1 pt'));
  if (t && t.current && prev.lsat) {
    const dl = a.lsat.p50 - prev.lsat.p50, dg = a.gpa.p50 - prev.gpa.p50;
    let title;
    if (t.lsatHigh || t.gpaHigh) title = `Admissions medians reach a ${t.n}-year high`;
    else if (dl > 0 && dg > 0) title = 'Admissions medians climbed this cycle';
    else if (dl < 0 && dg < 0) title = 'Admissions medians eased this cycle';
    else title = `Admissions profile, Class of ${YEAR}`;
    const which = t.lsatHigh && t.gpaHigh ? 'Both full-time medians are' : t.lsatHigh ? 'The full-time median LSAT is' : 'The full-time median GPA is';
    items.push({ kind: 'medians', title, href: '#admissions', link: 'View admissions range',
      body: `Median LSAT is ${a.lsat.p50} (${phrase(dl, 0, ' pts')}) and median GPA is ${f2(a.gpa.p50)} (${phrase(dg, 2, '')}) for the Fall ${YEAR} entering class.${(t.lsatHigh || t.gpaHigh) ? ` ${which} the highest in Atlas Legis's tracked history (${t.years[0]}–${YEAR}).` : ''}` });
  } else {
    items.push({ kind: 'medians', title: `Admissions profile, Class of ${YEAR}`, href: '#admissions', link: 'View admissions range',
      body: `Median LSAT is ${a.lsat.p50} and median GPA is ${f2(a.gpa.p50)} for the Fall ${YEAR} entering class (25th–75th: ${a.lsat.p25}–${a.lsat.p75} LSAT, ${f2(a.gpa.p25)}–${f2(a.gpa.p75)} GPA).` });
  }
  if (sr) {
    const pct = Math.round((100 * sr.receiving) / sr.total);
    const largest = sr.rows.slice(1).reduce((x, y) => (y.n > x.n ? y : x));
    let title, body;
    if (pct === 0) { title = 'Full tuition is standard here'; body = `None of the school's ${sr.total} full-time J.D. students report a tuition scholarship in the most recent reporting year.`; }
    else {
      title = pct >= 50 ? 'Most students receive a scholarship' : 'A minority of students receive a scholarship';
      body = `${pct}% of the school's ${sr.total} full-time J.D. students hold some level of tuition scholarship — the largest share falls in the ${largest.label.toLowerCase()} tier.`;
    }
    items.push({ kind: 'aid', title, body, href: '#scholarships', link: 'View scholarship breakdown' });
  }
  return items;
}

function similar(s) {
  const L = s.admissions.lsat.p50, G = s.admissions.gpa.p50;
  return Object.values(data().master)
    .filter(o => o.slug !== s.slug && o.admissions.lsat.p50 && o.admissions.gpa.p50)
    .map(o => ({ o, dl: Math.abs(o.admissions.lsat.p50 - L), dg: Math.abs(o.admissions.gpa.p50 - G) }))
    .sort((a, b) => a.dl - b.dl || a.dg - b.dg || a.o.name.localeCompare(b.o.name))
    .slice(0, 6).map(({ o }) => ({ slug: o.slug, name: o.name, city: o.city, lsat: o.admissions.lsat.p50, gpa: f2(o.admissions.gpa.p50) }));
}

function description(s, name) {
  const L = s.admissions.lsat.p50, g = f2(s.admissions.gpa.p50), A = s.admissions.acceptRate;
  const acc = A != null ? `, ${A}% acceptance rate` : '';
  const options = [
    `${name} in ${s.city}: median LSAT ${L} and GPA ${g}${acc}. ABA data on admissions, jobs, bar passage and scholarships.`,
    `${name} in ${s.city}: median LSAT ${L}, GPA ${g}${acc}. ABA admissions, jobs and bar passage data.`,
    `${name}: median LSAT ${L}, GPA ${g}${acc}. ABA admissions, jobs and bar passage data.`,
    `${name}: median LSAT ${L}, GPA ${g}. ABA admissions, jobs and bar data.`,
  ];
  return options.find(o => o.length <= 160) || options[options.length - 1].slice(0, 160);
}

function rank(s) {
  const now = s.rankDisplay, then = s.rankDisplay2025;
  if (!now) return null;
  const n = parseInt(String(now).replace(/^#/, ''), 10), p = parseInt(String(then || '').replace(/^#/, ''), 10);
  let move = null;
  if (then && !isNaN(n) && !isNaN(p)) move = p - n;             // positive = rose
  return { now, then: then || null, move, tied: !!s.rankTied };
}

// A few PDFs carry a newer school name than the profile's folder.
const PDF_ALIASES = { 'university-of-kentucky-college-of-law': 'university-of-kentucky-j-david-rosenberg-college-of-law' };
function reportPdf(slug) {
  const f = `${PDF_ALIASES[slug] || slug}.pdf`;
  return fs.existsSync(path.join(ROOT, 'reports', f)) ? `/reports/${f}` : null;
}

function buildModel(slug) {
  const D = data(), s = D.master[slug];
  if (!s) return null;
  const ov = D.overrides[slug] || {};
  const d = D.raw[slug].d, h = (D.history[slug] || {})[PREV];
  const prev = h ? { lsat: { p25: h.lsat25, p50: h.lsat50, p75: h.lsat75 }, gpa: { p25: h.gpa25, p50: h.gpa50, p75: h.gpa75 } } : {};
  const a = s.admissions, t = trend(slug), sr = scholarships(s), emp = employment(s), bp = s.barPassage;
  const lo = (x, y) => Math.min(x, y ?? 1e9), hi = (x, y) => Math.max(x, y ?? 0);
  const high = on => (on ? `${t.n}-yr high` : null);
  const name = ov.name || s.name;
  const metrics = [
    metric('Median LSAT', a.lsat.p50, prev.lsat && prev.lsat.p50, 0, ' pts', t && high(t.lsatHigh)),
    metric('Median GPA', a.gpa.p50, prev.gpa && prev.gpa.p50, 2, '', t && high(t.gpaHigh)),
  ];
  const fee = d.basics.appFee;
  const model = {
    slug, name, dataName: s.name, city: s.city, address: ov.address || null, lat: s.lat, lng: s.lng, url: s.url, tier: s.tier,
    description: description(s, name), metrics, trend: t, insights: insights(s, t, sr, prev),
    admissions: {
      acceptRate: a.acceptRate,
      lsat: range('LSAT', a.lsat, prev.lsat, 0, lsatDomain(lo(a.lsat.p25, prev.lsat && prev.lsat.p25), hi(a.lsat.p75, prev.lsat && prev.lsat.p75)), 0),
      gpa: range('Undergraduate GPA', a.gpa, prev.gpa, 2, gpaDomain(lo(a.gpa.p25, prev.gpa && prev.gpa.p25), hi(a.gpa.p75, prev.gpa && prev.gpa.p75)), 1),
      classSize: a.classSize ?? null, tuition: tuitionText(s, d), tuitionNote: tuitionNote(s),
      deadline: d.basics.appDeadline || null, fee: fee != null ? money(fee) : (d.basics.appFeeRaw || null),
    },
    employment: emp, scholarships: sr,
    bar: bp && bp.schoolPassRate != null ? { rate: bp.schoolPassRate, avg: bp.stateAvgPassRate, diff: bp.passDifference, takers: bp.firstTimeTakers, small: bp.firstTimeTakers < SMALL_SAMPLE } : null,
    rank: rank(s), similar: similar(s),
    report: reportPdf(slug),
  };
  // Sections a school's profile leaves out, listed in data/profile-overrides.json.
  (ov.hide || []).forEach(k => { model[k] = null; });
  return model;
}

/**
 * What the map's panel and comparison show beyond the profile: firm sizes, employer states,
 * grant range, conditional awards. Same source file and same rounding as the profile.
 */
function mapDetail(slug) {
  const s = data().master[slug], a = s.admissions, f = s.financials, e = s.employment, g = e && e.graduates ? e.graduates : 0;
  const t = f.tuition.workedOut || f.tuition, nr = t.ftNonResident != null && t.ftNonResident !== t.ftResident ? t.ftNonResident : null, c = a.conditionalScholarships || {}, given = Number(c.inSection), cut = Number(c.outSection);
  const amt = (f.grants && f.grants.amounts) || {}, out = {
    tuition: t.ftResident > 0 ? t.ftResident : null, tuitionOut: nr, byCredit: t.basis === 'per credit',
    grant: { p25: amt.p25 ?? null, p50: amt.p50 ?? null, p75: amt.p75 ?? null },
    conditional: isFinite(given) ? { given, cut: cut || 0, pct: given ? share(cut || 0, given) : 0 } : null, jobs: null,
  };
  if (g) {
    const L = e.lawFirms, C = e.clerkships, S = e.sectors, firms = L.total || 0, n = v => v || 0;
    const size = (label, k) => ({ label, n: k, pct: firms ? share(k, firms) : 0 });
    out.jobs = { ftlt: { n: e.ftlt, pct: share(e.ftlt, g) }, bigFed: share(n(L.s500) + n(L.biglaw) + n(C.federal), g), firms,
      sizes: [size('Solo practice', n(L.solo)), size('2–25 attorneys', n(L.s10) + n(L.s25)), size('26–250 attorneys', n(L.s50) + n(L.s100) + n(L.s250)), size('251–500 attorneys', n(L.s500)), size('501+ attorneys', n(L.biglaw))],
      states: (e.stateDistribution || []).filter(x => x.n || x.count).map(x => ({ name: x.st || x.state, n: x.n || x.count, pct: share(x.n || x.count, g) })), foreign: n((e.judicial || {}).foreign) };
  }
  return out;
}

module.exports = { mapDetail, buildModel, data, release, YEAR, PREV, ROOT, money, f2, trim, json };
