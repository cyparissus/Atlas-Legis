/* The map's rules: admissions standing, filters, regions and pin groups. No page code here,
   so the site build and the tests run exactly what the map runs. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.MapCore = make(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';

// ── Where do I stand ─────────────────────────────────────────────────────────
// Each score earns −1 below the 25th percentile, 0 below the median, 1 below the 75th, 2 at or above it.
const score = (v, [p25, p50, p75]) => (v < p25 ? -1 : v < p50 ? 0 : v < p75 ? 1 : 2);
const BANDS = ['Safety', 'Strong', 'Target', 'Reach', 'High Reach'];

function standing(user, school) {
  const l = score(user.lsat, school.l), g = score(user.gpa, school.g), total = l + g;
  let band = total <= -2 ? 'High Reach' : total === -1 ? 'Reach' : total <= 1 ? 'Target' : total <= 3 ? 'Strong' : 'Safety';
  // An LSAT below the school's 25th percentile is never better than Reach, whatever the GPA.
  if (l < 0 && band !== 'High Reach') band = 'Reach';
  return { band, total, l, g, why: why(l, g) };
}
function why(l, g) {
  if (l === 2 && g === 2) return 'Above both 75th percentiles.';
  if (l === 2 && g >= 1) return 'LSAT above 75th; GPA above median.';
  if (l >= 1 && g === 2) return 'GPA above 75th; LSAT above median.';
  if (l >= 1 && g >= 1) return 'Above both medians.';
  if (l === 2 || g === 2) return 'Above one 75th percentile.';
  if (l >= 1 || g >= 1) return 'Above one median.';
  if (l !== -1 && g !== -1) return 'Both scores in the 25th–50th range.';
  if (l === -1 && g === -1) return 'Below both 25th percentiles.';
  return 'One score below the 25th percentile.';
}

// ── regions: the four of the U.S. Census Bureau, with Puerto Rico on its own ──
const REGIONS = {
  northeast: { name: 'Northeast', states: ['CT', 'ME', 'MA', 'NH', 'RI', 'VT', 'NJ', 'NY', 'PA'], box: [-80.6, 39.4, -66.9, 47.5] },
  midwest: { name: 'Midwest', states: ['IL', 'IN', 'MI', 'OH', 'WI', 'IA', 'KS', 'MN', 'MO', 'NE', 'ND', 'SD'], box: [-104.1, 36, -80.5, 49.4] },
  south: { name: 'South', states: ['DE', 'DC', 'FL', 'GA', 'MD', 'NC', 'SC', 'VA', 'WV', 'AL', 'KY', 'MS', 'TN', 'AR', 'LA', 'OK', 'TX'], box: [-106.7, 24.4, -75, 40] },
  west: { name: 'West', states: ['AZ', 'CO', 'ID', 'MT', 'NV', 'NM', 'UT', 'WY', 'AK', 'CA', 'HI', 'OR', 'WA'], box: [-124.9, 31.2, -102, 49.1] },
  pr: { name: 'Puerto Rico', states: ['PR'], box: [-67.4, 17.75, -65.4, 18.65] },
};
const regionOf = st => Object.keys(REGIONS).find(k => REGIONS[k].states.includes(st)) || null;

// ── filters ──────────────────────────────────────────────────────────────────
// Empty, zero and unreadable entries mean "no limit", as they always have on the map.
const TIERS = ['t14', 'tier2', 'tier3'];
const LIMITS = { rank: [0, 99999], lsat: [0, 999], gpa: [0, 10], tuition: [0, 999999], acc: [0, 100], size: [0, 99999] };
function readFilters(raw) {
  const f = { tiers: raw.tiers && raw.tiers.length ? raw.tiers : TIERS, cond: !!raw.cond, region: raw.region || '' };
  for (const k in LIMITS) f[k] = [parseFloat(raw[k + 'Min']) || LIMITS[k][0], parseFloat(raw[k + 'Max']) || LIMITS[k][1]];
  return f;
}
// Limits that are doing something, counted once each. The region is chosen and shown separately.
const activeCount = f => (f.tiers.length < 3 ? 1 : 0) + (f.cond ? 1 : 0) + Object.keys(LIMITS).filter(k => f[k][0] !== LIMITS[k][0] || f[k][1] !== LIMITS[k][1]).length;
function passes(s, f) {
  const lo = k => f[k][0], hi = k => f[k][1], off = k => hi(k) === LIMITS[k][1];
  const acc = s.acc != null ? s.acc : -1, size = s.size != null ? s.size : -1, rank = s.rank != null ? s.rank : 999, tu = s.tuition || 0;
  return f.tiers.includes(s.tier)
    && s.l[1] >= lo('lsat') && s.l[1] <= hi('lsat') && s.g[1] >= lo('gpa') && s.g[1] <= hi('gpa')
    && (lo('tuition') === 0 || tu >= lo('tuition')) && tu <= hi('tuition')
    && (lo('acc') === 0 || acc >= lo('acc')) && (off('acc') || acc <= hi('acc'))
    && (lo('size') === 0 || size >= lo('size')) && (off('size') || size <= hi('size'))
    && (lo('rank') === 0 || rank >= lo('rank')) && (off('rank') || rank <= hi('rank'))
    && (!f.cond || s.cond) && (!f.region || REGIONS[f.region].states.includes(s.st));
}

// ── pin groups for the two median views ──────────────────────────────────────
const BINS = {
  lsat: [[152, '152 or lower'], [156, '153 to 156'], [161, '157 to 161'], [167, '162 to 167'], [999, '168 or higher']],
  gpa: [[3.4, 'Below 3.40'], [3.6, '3.40 to 3.59'], [3.75, '3.60 to 3.74'], [3.88, '3.75 to 3.87'], [99, '3.88 or higher']],
};
const bin = (mode, v) => (v == null ? -1 : BINS[mode].findIndex(([top]) => (mode === 'lsat' ? v <= top : v < top)));

return { BANDS, standing, REGIONS, regionOf, TIERS, LIMITS, readFilters, activeCount, passes, BINS, bin };
});
