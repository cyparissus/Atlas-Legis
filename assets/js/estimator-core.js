/* Scholarship Estimator math. Shared by the estimator, the landing page and the site build.
   Method: /estimator-methodology.html. Change a number here and it changes everywhere. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.EstimatorCore = make(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
/**
 * Where does `value` sit in the distribution defined by p25/p50/p75?
 * Returns 0–1 (extrapolates linearly outside the given range).
 */
function scorePercentile(value, p25, p50, p75) {
  if (p25 == null || p50 == null || p75 == null) return null;
  if (p25 === p75) return 0.5;

  if (value <= p25) {
    const step = p50 - p25;
    if (step <= 0) return 0;
    return Math.max(0, 0.25 - 0.25 * (p25 - value) / step);
  }
  if (value <= p50) return 0.25 + 0.25 * (value - p25) / (p50 - p25);
  if (value <= p75) return 0.50 + 0.25 * (value - p50) / (p75 - p50);

  const step = p75 - p50;
  if (step <= 0) return 1;
  return Math.min(1, 0.75 + 0.25 * (value - p75) / step);
}

/**
 * Interpolate an estimated grant from score (0–1) and grant percentile anchors.
 * score 0.25 → p25grant | 0.50 → p50grant | 0.75 → p75grant
 */
function interpolateGrant(score, p25g, p50g, p75g) {
  const hasP25 = p25g != null, hasP50 = p50g != null, hasP75 = p75g != null;
  if (!hasP25 && !hasP50 && !hasP75) return null;

  const lo  = hasP25 ? p25g : (hasP50 ? Math.max(0, p50g * 0.5) : p75g * 0.3);
  const mid = hasP50 ? p50g : ((hasP25 && hasP75) ? (p25g + p75g) / 2 : (hasP25 ? p25g * 1.6 : p75g * 0.65));
  const hi  = hasP75 ? p75g : (hasP50 ? p50g * 1.55 : lo * 2.2);

  if (score <= 0)    return 0;
  if (score <= 0.25) return Math.max(0, lo * (score / 0.25));
  if (score <= 0.50) return lo  + (mid - lo)  * (score - 0.25) / 0.25;
  if (score <= 0.75) return mid + (hi  - mid) * (score - 0.50) / 0.25;

  const step = hi - mid;
  return Math.min(hi * 1.5, hi + step * (score - 0.75) / 0.25);
}

// ── Per-school calculation ────────────────────────────────────────────────────
function calcRow(name, school, lsat, gpa, residency, fallbackTuition) {
  const l = school.lsat, g = school.gpa, gr = school.grants;

  const lsatScore = scorePercentile(lsat, l.p25, l.p50, l.p75);
  const gpaScore  = scorePercentile(gpa,  g.p25, g.p50, g.p75);

  let combinedScore = null;
  if      (lsatScore != null && gpaScore != null) combinedScore = 0.6 * lsatScore + 0.4 * gpaScore;
  else if (lsatScore != null)                     combinedScore = lsatScore;
  else if (gpaScore  != null)                     combinedScore = gpaScore;

  // Grant estimate
  let grantAmt = null;
  if (combinedScore != null && !school.needBased) {
    const a = gr.amounts;
    grantAmt = interpolateGrant(combinedScore, a.p25, a.p50, a.p75);
    if (gr.percentReceiving != null && gr.percentReceiving < 15 && combinedScore < 0.60) grantAmt = 0;
    if (grantAmt != null) grantAmt = Math.round(grantAmt);
  }

  // Applicant strength
  let strength = null;
  if (combinedScore != null) {
    if      (combinedScore >= 0.60) strength = 'strong';
    else if (combinedScore >= 0.38) strength = 'competitive';
    else                            strength = 'reach';
  }

  // Confidence
  let conf = null;
  if (combinedScore != null && l.p25 != null && l.p75 != null && g.p25 != null && g.p75 != null) {
    const lsatIn  = lsat >= l.p25 && lsat <= l.p75;
    const gpaIn   = gpa  >= g.p25 && gpa  <= g.p75;
    const lsatNear = lsat >= (l.p25 - 5)   && lsat <= (l.p75 + 5);
    const gpaNear  = gpa  >= (g.p25 - 0.2) && gpa  <= (g.p75 + 0.2);
    if (lsatIn && gpaIn)        conf = 'high';
    else if (lsatNear && gpaNear) conf = 'med';
    else                          conf = 'low';
  }

  // Net cost — tuition is embedded in scholarship_data.json; tuition_data.json is a fallback
  const tuition = school.tuition || fallbackTuition || null;
  let netCost = null;
  if (grantAmt != null && grantAmt > 0 && tuition) {
    const tuitionAmt = residency === 'nonresident'
      ? (tuition.ftNonResident ?? tuition.ftResident ?? null)
      : (tuition.ftResident ?? tuition.ftNonResident ?? null);
    if (tuitionAmt != null) netCost = Math.max(0, tuitionAmt - grantAmt);
  }

  return { name, school, combinedScore, grantAmt, strength, conf, tuition, netCost };
}

return { scorePercentile, interpolateGrant, calcRow };
});
