/**
 * trend-decode.js: recovers the yearly median LSAT and GPA series from the
 * "Admissions Trends" SVGs already rendered into a school page.
 *
 * The series were never stored anywhere else, so to add a year the values are
 * read back out of the chart. Both charts were drawn by chartGeometry() in
 * generate-school-pages.js, whose domain is a deterministic function of the data:
 * we try every candidate domain (multiples of the chart's nice step), decode the
 * points with it, and keep the one that (a) reproduces itself when chartGeometry
 * is run on the decoded values and (b) puts the known anchor values (the last
 * year, and the prior year from the metric cards) where they belong.
 */
const { buildTrendChart, buildMiniChart } = require('../generate-school-pages.js');

const LSAT = { padT: 16, padB: 28, height: 220, step: 2, decimals: 0 };
const GPA = { padT: 12, padB: 22, height: 140, step: 0.1, decimals: 2 };

function domainFor(values, step) {
  const dataMin = Math.min(...values), dataMax = Math.max(...values);
  const span = Math.max(dataMax - dataMin, step * 2);
  const pad = Math.max(span * 0.25, step);
  let lo = Math.floor((dataMin - pad) / step) * step;
  let hi = Math.ceil((dataMax + pad) / step) * step;
  if (hi === lo) hi = lo + step * 4;
  return [lo, hi];
}

function decodeWith(ys, lo, hi, g) {
  const plotH = g.height - g.padT - g.padB;
  const f = Math.pow(10, g.decimals);
  return ys.map(y => Math.round((lo + ((g.padT + plotH - y) / plotH) * (hi - lo)) * f) / f);
}

// anchors: [{ i, v }] known values at index i (negative = from the end).
function solve(ys, g, anchors, range, exact) {
  const found = [];
  const [minV, maxV] = range;
  const nSteps = Math.round((maxV - minV) / g.step);
  for (let a = 0; a <= nSteps; a++) {
    for (let b = a + 1; b <= nSteps; b++) {
      const lo = +(minV + a * g.step).toFixed(4), hi = +(minV + b * g.step).toFixed(4);
      if (exact && (lo !== minV || hi !== maxV)) continue;
      const vals = decodeWith(ys, lo, hi, g);
      const [dlo, dhi] = domainFor(vals, g.step).map(v => +v.toFixed(4));
      if (Math.abs(dlo - lo) > 1e-6 || Math.abs(dhi - hi) > 1e-6) continue;
      const tol = g.decimals ? 0.0051 : 0.5;
      if (!anchors.every(({ i, v }) => v == null || Math.abs(vals[i < 0 ? vals.length + i : i] - v) < tol)) continue;
      // Re-rendering the decoded values must land on the same pixels (to the 0.1px the SVG keeps).
      const plotH = g.height - g.padT - g.padB;
      const back = vals.map(v => +(g.padT + ((hi - v) / (hi - lo)) * plotH).toFixed(1));
      if (back.some((y, i) => Math.abs(y - ys[i]) > 0.101)) continue;
      found.push({ lo, hi, vals });
    }
  }
  // Distinct value series only; several domains can decode to the same numbers.
  const uniq = [];
  for (const f of found) if (!uniq.some(u => u.vals.join() === f.vals.join())) uniq.push(f);
  return uniq;
}

function circles(svg) {
  return [...svg.matchAll(/<circle class="pt(?:-ghost)?" cx="([\d.]+)" cy="([\d.]+)"/g)].map(m => +m[2]);
}

/**
 * Returns { years, lsat, gpa } or throws with a reason.
 * anchors: { lsatLast, gpaLast, lsatPrev, gpaPrev } known values.
 */
function decode(html, anchors) {
  const lsatSvg = (html.match(/<svg viewBox="0 0 640 220"[\s\S]*?<\/svg>/) || [])[0];
  const gpaSvg = (html.match(/<svg viewBox="0 0 320 140"[\s\S]*?<\/svg>/) || [])[0];
  if (!lsatSvg || !gpaSvg) throw new Error('no trend charts');
  const years = [...lsatSvg.matchAll(/text-anchor="middle">(\d{4})<\/text>/g)].map(m => +m[1]);
  const lsatYs = circles(lsatSvg), gpaYs = circles(gpaSvg);
  if (lsatYs.length !== gpaYs.length) throw new Error(`chart lengths differ ${lsatYs.length}/${gpaYs.length}`);
  const first = years[0], last = years[years.length - 1];
  if (last - first + 1 !== lsatYs.length) throw new Error(`years ${first}-${last} but ${lsatYs.length} points`);

  // The LSAT chart prints its top and bottom gridline labels, which are the domain itself.
  const labels = [...lsatSvg.matchAll(/text-anchor="end">(\d+)<\/text>/g)].map(m => +m[1]);
  const lsatSol = solve(lsatYs, LSAT, anchors.lsat || [], [labels[3], labels[0]], true);
  const gpaSol = solve(gpaYs, GPA, anchors.gpa || [], [2.0, 4.5]);
  if (lsatSol.length !== 1) throw new Error(`LSAT chart: ${lsatSol.length} solutions`);
  if (gpaSol.length !== 1) throw new Error(`GPA chart: ${gpaSol.length} solutions`);

  // Round-trip: re-rendering the decoded values must give the same point positions.
  const yrs = years.length ? Array.from({ length: lsatYs.length }, (_, i) => first + i) : [];
  const rt = buildTrendChart(yrs, lsatSol[0].vals).dots.map(d => +d.y);
  const rtg = buildMiniChart(gpaSol[0].vals).dots.map(d => +d.y);
  if (rt.some((y, i) => Math.abs(y - lsatYs[i]) > 0.051)) throw new Error('LSAT round-trip mismatch');
  if (rtg.some((y, i) => Math.abs(y - gpaYs[i]) > 0.051)) throw new Error('GPA round-trip mismatch');
  return { years: yrs, lsat: lsatSol[0].vals, gpa: gpaSol[0].vals };
}

module.exports = { decode, solve, circles, LSAT, GPA };
