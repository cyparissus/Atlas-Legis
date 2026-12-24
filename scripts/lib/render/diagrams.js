/** diagrams.js: figures for the methodology pages. Every number is the worked example printed beside it. */
const f = v => +v.toFixed(1);

// A 0–1 score axis. Anchors sit at .25/.50/.75; the marker sits at the score it earns.
function scale({ anchors, value, score, label, money }) {
  const W = 640, x = s => 20 + s * 600, y = 74;
  const a = anchors.map((t, i) => `<line x1="${x(.25 + i * .25)}" x2="${x(.25 + i * .25)}" y1="${y - 13}" y2="${y + 13}" class="dg-t"/><text x="${x(.25 + i * .25)}" y="${y - 24}" class="dg-a">${t}</text><text x="${x(.25 + i * .25)}" y="${y + 34}" class="dg-s">${['25th', '50th', '75th'][i]}, ${['0.25', '0.50', '0.75'][i]}</text>`).join('');
  return `<figure class="dg" data-rv><svg viewBox="0 0 ${W} 150" role="img" aria-label="${label}"><line x1="20" x2="620" y1="${y}" y2="${y}" class="dg-l"/><rect x="${x(.25)}" y="${y - 6}" width="300" height="12" class="dg-b"/>${a}<text x="20" y="${y + 34}" class="dg-s st">0</text><text x="620" y="${y + 34}" class="dg-s en">1.00</text>
<g class="dg-m" style="--from:${f(20 - x(score))}px"><circle cx="${f(x(score))}" cy="${y}" r="9"/></g><text x="${f(Math.min(x(score), 590))}" y="${y - (Math.abs(score % .25) < .02 && score < .99 ? 46 : 24)}" class="dg-v">${value}</text><text x="${f(Math.min(x(score), 590))}" y="${y + 62}" class="dg-v">${money || score.toFixed(3).replace(/(\.\d\d)0$/, '$1')}</text></svg></figure>`;
}
const blend = () => `<figure class="dg" data-rv><svg viewBox="0 0 640 118" role="img" aria-label="0.225 from the LSAT plus 0.400 from the GPA gives a combined score of 0.625."><rect x="20" y="42" width="600" height="26" class="dg-tr"/><g class="dg-g"><rect x="20" y="42" width="135" height="26" class="dg-f1"/><rect x="157" y="42" width="238" height="26" class="dg-f2"/></g><text x="22" y="30" class="dg-a st">LSAT 0.60 × 0.375</text><text x="393" y="30" class="dg-a en">GPA 0.40 × 1.00</text><line x1="395" x2="395" y1="36" y2="82" class="dg-t"/><text x="395" y="102" class="dg-v">0.625</text></svg></figure>`;
const zones = () => `<figure class="dg" data-rv><svg viewBox="0 0 640 112" role="img" aria-label="Below 0.38 is Reach, 0.38 to 0.60 is Competitive, 0.60 and above is Strong. The example, 0.625, is Strong."><rect x="20" y="42" width="226" height="22" class="dg-z1"/><rect x="250" y="42" width="128" height="22" class="dg-z2"/><rect x="382" y="42" width="238" height="22" class="dg-z3"/><text x="22" y="30" class="dg-a st">Reach</text><text x="252" y="30" class="dg-a st">Competitive</text><text x="618" y="30" class="dg-a en">Strong</text><text x="248" y="88" class="dg-s">0.38</text><text x="364" y="88" class="dg-s">0.60</text><g class="dg-m" style="--from:-375px"><circle cx="395" cy="53" r="9"/></g><text x="412" y="90" class="dg-v st">0.625</text></svg></figure>`;
const net = () => { const k = 600 / 40080; return `<figure class="dg" data-rv><svg viewBox="0 0 640 122" role="img" aria-label="An estimated grant of $40,080 is larger than tuition of $36,500, so net cost is $0."><text x="22" y="18" class="dg-a st">Tuition $36,500</text><rect x="20" y="26" width="${f(36500 * k)}" height="22" class="dg-tr"/><text x="22" y="76" class="dg-a st">Estimated grant $40,080</text><g class="dg-g"><rect x="20" y="84" width="600" height="22" class="dg-f1"/></g><line x1="${f(20 + 36500 * k)}" x2="${f(20 + 36500 * k)}" y1="20" y2="112" class="dg-t"/><text x="618" y="18" class="dg-v en">Net cost $0</text></svg></figure>`; };

// Twenty graduates, counted two ways.
function denominator() {
  const dot = (i, drop) => `<circle cx="${14 + i * 30}" cy="16" r="11" class="${i < 14 ? 'on' : i < 18 ? 'no' : drop ? 'gone' : 'un'}" style="--n:${i}"/>`;
  const row = drop => `<svg viewBox="0 0 600 32" aria-hidden="true">${Array.from({ length: 20 }, (_, i) => dot(i, drop)).join('')}</svg>`;
  return `<figure class="dn" data-rv><p class="fine">Illustration: a class of 20 graduates. 14 are employed, 4 are not, and 2 have unknown status.</p>
<div class="dn-r"><div><h3>Known status only</h3>${row(true)}</div><p class="dn-v"><b class="figure">77.8%</b><span>14 ÷ 18. The two unknowns vanish, and the rate rises.</span></p></div>
<div class="dn-r us"><div><h3>Total graduates, as used here</h3>${row(false)}</div><p class="dn-v"><b class="figure">70.0%</b><span>14 ÷ 20. Everyone who graduated is counted.</span></p></div>
<figcaption class="dn-k fine"><span><i class="on"></i>Employed</span><span><i class="no"></i>Not employed</span><span><i class="un"></i>Status unknown</span></figcaption></figure>`;
}

module.exports = {
  denominator, blend, zones, net,
  scoreLsat: () => scale({ anchors: ['161', '165', '167'], value: 'LSAT 163', score: .375, label: 'LSAT 163 sits halfway between the 25th percentile, 161, and the median, 165, and scores 0.375.' }),
  scoreGpa: () => scale({ anchors: ['3.49', '3.74', '3.87'], value: '4.00', score: 1, label: 'GPA 4.00 is above the 75th percentile, 3.87, and scores 1.00.' }),
  scoreGrant: () => scale({ anchors: ['$21,370', '$34,867', '$45,293'], value: '0.625', score: .625, money: '$40,080', label: 'A score of 0.625 sits halfway between the median grant, $34,867, and the 75th percentile grant, $45,293, which gives $40,080.' }),
};
