/** survey-edge.js: the 404 page's drawing. The mapped country stops at a survey line, and you are past it. */
const { US } = require('./terrain.js');
// Curves through the midpoints, so the contours stay smooth at this size.
const curve = r => { const n = r.length, f = v => +v.toFixed(1), m = i => { const a = r[i % n], b = r[(i + 1) % n]; return `${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`; }; return 'M' + m(n - 1) + r.map((p, i) => `Q${f(p[0])} ${f(p[1])} ${m(i)}`).join('') + 'Z'; };
module.exports = () => {
  const s = 3.1, tx = -1580, ty = -260, n = US.terrain.length, f = v => +v.toFixed(1);
  const at = t => [1080 - 130 * t, 900 * t], ticks = Array.from({ length: 31 }, (_, i) => { const [x, y] = at(i / 30), l = i % 5 ? 7 : 16; return `M${f(x)} ${f(y)}l${l} ${f(l * .144)}`; }).join('');
  const lines = US.terrain.map((c, i) => `<path d="${c.rings.filter(r => r.some(([x, y]) => x > 780 && y < 380)).map(curve).join('')}" stroke-opacity="${f(.2 + .5 * i / (n - 1))}"/>`).join('');
  return `<svg class="edge" viewBox="0 0 1440 900" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><defs><clipPath id="surveyed"><path d="M1080 0H1440V900H950Z"/></clipPath></defs>
<g clip-path="url(#surveyed)"><path d="M1080 0H1440V900H950Z" fill="#fff" fill-opacity=".04"/><g transform="translate(${tx} ${ty}) scale(${s})" fill="none" stroke="#7be0b0" stroke-width=".42">${lines}</g></g>
<g fill="none" stroke="#d1ece0" stroke-width="1.2"><path d="M1080 0L950 900" stroke-opacity=".7"/><path d="${ticks}" stroke-opacity=".7"/></g>
<g class="here"><circle cx="905" cy="742" r="9" fill="none" stroke="#eef7f1" stroke-width="2" stroke-dasharray="4 4"/><circle cx="905" cy="742" r="2.5" fill="#eef7f1"/><text x="884" y="747" text-anchor="end">You are here, roughly</text></g></svg>`;
};
