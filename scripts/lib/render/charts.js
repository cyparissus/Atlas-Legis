/** charts.js: server-drawn SVG charts. Text is HTML so it stays readable at any width. */
const { esc } = require('./layout.js');
const r = v => String(+v.toFixed(1));

function ticks(lo, hi, steps) {
  const step = steps.find(s => (hi - lo) / s <= 4.01) || steps[steps.length - 1];
  const out = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(4));
  return out;
}

/**
 * o: { title, unit, dec, years, values | shape, steps, max }
 * shape: 0..1 heights for a series whose numbers were never recorded.
 */
function lineChart(o) {
  const W = 1000, H = 300, n = o.years.length, bare = !o.values, vals = o.values || o.shape;
  let lo, hi, ys = [];
  if (bare) { lo = 0; hi = 1; }
  else {
    const mn = Math.min(...vals), mx = Math.max(...vals), pad = Math.max((mx - mn) * .22, o.steps[0] * 1.2);
    lo = mn - pad; hi = Math.min(o.max, mx + pad); ys = ticks(lo, hi, o.steps);
  }
  const y0 = o.years[0], y1 = o.years[n - 1];
  const X = o.years.map(y => +(((y - y0) / (y1 - y0 || 1)) * W).toFixed(1)), Y = vals.map(v => +((1 - (v - lo) / (hi - lo)) * H).toFixed(1));
  const line = X.map((x, i) => `${i ? 'L' : 'M'}${x} ${Y[i]}`).join('');
  const every = Math.max(1, Math.ceil((y1 - y0) / 5)), xs = []; for (let y = y1; y >= y0; y -= every) xs.unshift(y); if (xs[0] - y0 < every * .6) xs[0] = y0; else xs.unshift(y0);
  const pct = (v, m) => `${+((100 * v) / m).toFixed(2)}%`;
  const last = bare ? '' : vals[n - 1].toFixed(o.dec);
  const lcData = bare ? '' : ` tabindex="0" data-lc='${JSON.stringify({ x: X, y: Y, l: vals.map(v => v.toFixed(o.dec)), t: o.years })}'`;
  return `<figure class="lc"${lcData} role="group" aria-label="${esc(o.title)} by year, ${y0} to ${y1}${bare ? '' : `: from ${vals[0].toFixed(o.dec)} to ${last}. Use the arrow keys to read each year.`}">
  <div class="lc-h"><h3>${esc(o.title)}</h3><p class="lc-read" aria-live="polite">${bare ? `Shape only, ${y0} to ${y1}` : `<b>${last}</b> <span>${y1}</span>`}</p></div>
  <div class="lc-p${bare ? ' bare' : ''}">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      ${(bare ? [0, 1] : ys).map(v => `<path class="lc-grid" d="M0 ${r((1 - (v - lo) / (hi - lo)) * H)}H${W}"/>`).join('')}
      <g class="draw"><path class="lc-area" d="${line}L${W} ${H}L0 ${H}Z"/><path class="lc-line" d="${line}"/><path class="lc-pts" d="${X.map((x, i) => `M${x} ${Y[i]}h0`).join('')}"/><path class="lc-last" d="M${X[n - 1]} ${Y[n - 1]}h0"/></g>
      ${bare ? '' : `<line class="lc-rule" x1="${W}" x2="${W}" y1="0" y2="${H}"/><path class="lc-dot" d="M${W} ${Y[n - 1]}h0"/>`}
    </svg>
    ${bare ? '' : ys.map(v => `<span class="lc-y" style="top:${pct((1 - (v - lo) / (hi - lo)) * H, H)}">${v.toFixed(o.dec ? 1 : 0)}</span>`).join('')}
    ${xs.map((y, i) => `<span class="lc-x${i === xs.length - 1 ? ' end' : ''}" style="left:${pct(y - y0, y1 - y0 || 1)}">${y}</span>`).join('')}
  </div><div class="lc-foot"></div>
</figure>`;
}

module.exports = { lineChart };
