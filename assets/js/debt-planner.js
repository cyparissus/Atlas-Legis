/* Debt Planner page. The math is in debt-core.js; this file is inputs, results, the chart and links. */
const { getCol, calcScenario, RULES } = DebtCore;
// slug → { name, tuition, tuitionNR, city, state, cond?, credit? }, written into the page by the site build.
const tuitionData = JSON.parse(document.getElementById('debt-schools').textContent);

// ─────────────────────────────────────────────────────────────
// STATE & URL HASH
// ─────────────────────────────────────────────────────────────
function getResidency() {
  const el = document.querySelector('input[name="residency"]:checked');
  return el ? el.value : 'in';
}

const $ = id => document.getElementById(id);
const pick = name => document.querySelector(`input[name="${name}"]:checked`).value;
const money = (id, fallback) => { const v = $(id).value.trim(); return v === '' ? fallback : Math.max(0, parseFloat(v) || 0); };

function getInputs() {
  const rate = parseFloat($('privRateInput').value);
  return {
    schoolSlug: $('schoolSelect').value,
    tuition:    money('tuitionInput', 0),
    scholarship:money('scholarshipInput', 0),
    col:        money('colInput', 0),
    pubSalary:  money('pubSalaryInput', 55000),
    privSalary: money('privSalaryInput', 85000),
    residency:  getResidency(),
    status:     pick('status'),
    done:       +pick('done'),
    balance:    money('balanceInput', null),
    dependents: Math.min(10, Math.floor(money('depInput', 0))),
    privateRate: isFinite(rate) && rate >= 0 ? Math.min(30, rate) : null,
    privateYears: Math.min(30, Math.max(1, Math.round(money('privYearsInput', 10)) || 10)),
  };
}

// v: 2 marks links made after the July 2026 loan rules. Older links have no v and carry a loan type (lt), which no longer applies.
function encodeHash(i) {
  try {
    const s = { v:2,sl:i.schoolSlug,t:i.tuition,sc:i.scholarship,cl:i.col,ps:i.pubSalary,pr:i.privSalary,rs:i.residency,st:i.status,dn:i.done,bl:i.balance,dp:i.dependents,xr:i.privateRate,xy:i.privateYears };
    return btoa(encodeURIComponent(JSON.stringify(s)));
  } catch(e) { return ''; }
}

function decodeHash(h) {
  try { return JSON.parse(decodeURIComponent(atob(h))); }
  catch(e) { return null; }
}

function applyState(s) {
  if (!s || typeof s !== 'object') return;
  const set = (id, v) => { if (v != null) $(id).value = v; };
  const radio = (name, v) => { const el = [...document.querySelectorAll(`input[name="${name}"]`)].find(e => e.value === String(v)); if (el) el.checked = true; };
  if (s.sl) $('schoolSelect').value = s.sl;
  set('tuitionInput', s.t); set('scholarshipInput', s.sc); set('colInput', s.cl);
  set('pubSalaryInput', s.ps || null); set('privSalaryInput', s.pr || null);
  radio('residency', s.rs); radio('status', s.st); radio('done', s.dn);
  set('balanceInput', s.bl); set('depInput', s.dp); set('privRateInput', s.xr); set('privYearsInput', s.xy);
  $('oldLink').hidden = s.v >= 2;
}

function syncStatus() {
  const cont = pick('status') === 'continuing';
  document.querySelectorAll('.cont-only').forEach(e => { e.hidden = !cont; });
  document.querySelectorAll('.new-only').forEach(e => { e.hidden = cont; });
  $('status-n').textContent = cont
    ? 'Enrolled in this J.D. on June 30, 2026 with a federal loan already made for it. You can keep using Grad PLUS for the time left in your program, up to three years.'
    : `No federal loan for this J.D. before July 1, 2026. Federal loans stop at ${fmt(RULES.newYear)} a year, and Grad PLUS is not available.`;
}

// ─────────────────────────────────────────────────────────────
// FORMATTING
// ─────────────────────────────────────────────────────────────
function fmt(n) {
  if (n == null || isNaN(n)) return '—';
  return '$' + Math.round(n).toLocaleString();
}
function fmtK(n) {
  if (n == null || isNaN(n)) return '—';
  return '$' + (Math.round(n / 1000)).toLocaleString() + 'k';
}
function fmtPct(n) {
  if (n == null || isNaN(n)) return '—';
  return n.toFixed(1) + '%';
}

// ─────────────────────────────────────────────────────────────
// CHART
// ─────────────────────────────────────────────────────────────
// The drawing is plain SVG, so no library is loaded. Points are { t: years from today, v: dollars }.
let chart = null, chartAt = null;
const chartBox = $('balanceChart');
function updateChart(std, hr, pslf) {
  const sets = [{ key: 's', label: 'Standard', data: std.timeline }];
  if (hr) sets.push({ key: 'h', label: 'High Risk', data: hr.timeline });
  sets.push({ key: 'p', label: 'Public Interest', data: pslf.timeline });
  const long = sets.reduce((a, b) => (b.data.length > a.data.length ? b : a)).data.map(p => p.t);
  chart = { sets, ts: long, left: std.left, first: std.first, end: long[long.length - 1] };
  if (chartAt != null && chartAt >= long.length) chartAt = null;
  $('legend-hr').hidden = !hr;
  $('chart-note').textContent = `${std.first ? 'Starts from today’s balance. ' : ''}School years are shaded. Repayment starts six months after graduation. Federal loans only.`;
  drawChart();
}
const pointName = i => { const t = chart.ts[i]; return i === 0 ? (chart.first ? 'Today' : 'Start') : t < chart.left ? `End of school year ${chart.first + t}` : t === chart.left ? 'At graduation' : i === chart.left + 1 ? 'Repayment begins' : `Repayment year ${i - chart.left - 1}`; };
function drawChart() {
  if (!chart) return;
  const W = chartBox.clientWidth, H = chartBox.clientHeight, L = 58, R = 16, T = 14, B = 30; if (!W) return;
  const { sets, ts, left, end } = chart, top = Math.max(1, ...sets.flatMap(d => d.data.map(p => p.v)));
  const raw = top / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(k => k >= raw), max = Math.ceil(top / step) * step;
  const x = t => L + t / end * (W - L - R), y = v => T + (1 - v / max) * (H - T - B), f = n => n.toFixed(1);
  let g = '';
  for (let v = 0; v <= max + 1e-6; v += step) g += `<line class="cg" x1="${L}" x2="${W - R}" y1="${f(y(v))}" y2="${f(y(v))}"/><text class="ct" x="${L - 10}" y="${f(y(v) + 4)}" text-anchor="end">$${(v / 1000).toLocaleString('en-US')}k</text>`;
  const every = end > 20 ? 5 : W < 520 ? 3 : 2;
  for (let t = 0; t <= end; t += every) g += `<text class="ct" x="${f(x(t))}" y="${H - 8}" text-anchor="middle">${W < 760 ? t : 'Yr ' + t}</text>`;
  g += `<rect class="cs" x="${f(x(0))}" y="${T}" width="${f(x(left) - x(0))}" height="${H - T - B}"/>`;
  sets.forEach(d => { g += `<path class="cl c-${d.key}" d="M${d.data.map(p => f(x(p.t)) + ' ' + f(y(p.v))).join('L')}"/>`; });
  if (chartAt != null) { const t = ts[chartAt]; g += `<line class="cr" x1="${f(x(t))}" x2="${f(x(t))}" y1="${T}" y2="${H - B}"/>`; sets.forEach(d => { if (d.data[chartAt]) g += `<circle class="cd c-${d.key}" cx="${f(x(t))}" cy="${f(y(d.data[chartAt].v))}" r="5"/>`; }); }
  chartBox.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${g}</svg>`;
  const at = chartAt ?? left, val = d => (d.data[at] ? fmt(d.data[at].v) : fmt(0));
  $('chart-read').innerHTML = `<b>${pointName(at)}</b>`;
  sets.forEach(d => { $('cv-' + d.key).textContent = val(d); });
  $('chart-table').innerHTML = `<thead><tr><th scope="col">When</th>${sets.map(d => `<th scope="col" class="r">${d.label}</th>`).join('')}</tr></thead><tbody>${ts.map((_, i) => `<tr><th scope="row">${pointName(i)}</th>${sets.map(d => `<td class="r">${fmt(d.data[i] ? d.data[i].v : 0)}</td>`).join('')}</tr>`).join('')}</tbody>`;
}
function readChart(i) { if (!chart) return; chartAt = i == null ? null : Math.max(0, Math.min(chart.ts.length - 1, i)); drawChart(); }
chartBox.addEventListener('pointermove', e => { if (!chart) return; const r = chartBox.getBoundingClientRect(), t = (e.clientX - r.left - 58) / (r.width - 74) * chart.end; let k = 0; chart.ts.forEach((v, i) => { if (Math.abs(v - t) < Math.abs(chart.ts[k] - t)) k = i; }); readChart(k); });
chartBox.addEventListener('pointerleave', () => readChart(null));
chartBox.addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k && chart) { e.preventDefault(); readChart((chartAt ?? chart.left) + k); } });
chartBox.addEventListener('blur', () => readChart(null));
new ResizeObserver(drawChart).observe(chartBox);

// ─────────────────────────────────────────────────────────────
// RENDER SCENARIO CARD
// ─────────────────────────────────────────────────────────────
function scenarioCard(title, headClass, result, scenario, std) {
  const pub = scenario === 'pslf', hr = scenario === 'highrisk', p = result.private;
  const badge = pub ? 'RAP, then PSLF' : hr ? 'Scholarship lost' : `Tiered Standard Plan, ${result.years} years`;
  let rows = '';
  if (pub) rows += row('Monthly payment (RAP)', fmt(result.monthlyPayment)) + row('Total paid (10 yr)', fmt(result.totalPaid)) + row('Amount forgiven', fmt(result.amountForgiven), result.amountForgiven > 0 ? 'positive' : '') + row('Balance at graduation', fmt(result.gradBal));
  else rows += row('Monthly payment', fmt(result.monthlyPayment)) + row('Repaid over', `${result.years} years`) + row(`Total paid (${result.years} yr)`, fmt(result.totalPaid)) + row('Total interest', fmt(result.totalInterest), result.totalInterest > 0 ? 'negative' : '');
  rows += row('Total borrowed', fmt(result.totalBorrowed));
  if (hr) { const d = result.gradBal - std.gradBal; if (Math.round(d)) rows += row('Extra balance vs. Standard', (d > 0 ? '+' : '') + fmt(d), d > 0 ? 'negative' : 'positive'); }
  if (result.gap > 0) rows += row('Not covered by federal loans', fmt(result.gap), 'negative');
  if (p) rows += row('Private payment (your rate)', `${fmt(p.monthlyPayment)} for ${p.years} yr`) + row('Both payments, monthly', fmt(result.monthlyAll));
  if (!pub && result.dti != null) rows += row(p ? 'Annual payments / salary' : 'Annual payment / salary', fmtPct(result.dti), result.dti > 20 ? 'negative' : 'positive');
  const note = pub ? `Requires 120 qualifying payments at a government or 501(c)(3) employer. Forgiveness is free of federal income tax under current law.${result.gap > 0 ? ' It never covers private loans.' : ''}`
    : hr ? `Assumes the scholarship is lost after ${result.first > 1 ? 'Year 2, so Year 3 is' : 'Year 1, so Years 2 and 3 are'} charged full tuition.${std.gap < result.gap ? ' The federal limit does not rise to match, so most of the difference falls outside it.' : ''}` : '';
  return `<section class="sc-card ${headClass}" aria-label="${title}">
    <h3 class="sc-title">${title}</h3><p class="sc-badge">${badge}</p>
    <div class="sc-hero"><div class="sc-hero-lbl">${pub ? 'What you pay in ten years' : 'Balance at graduation'}</div><div class="sc-hero-val figure">${fmt(pub ? result.effectiveCost : result.gradBal)}</div><div class="sc-hero-sub">${pub ? 'Federal payments before forgiveness' : 'Federal loans, with interest so far'}</div></div>
    <div class="sc-rows">${rows}</div>
    ${note ? `<p class="sc-note">${note}</p>` : ''}
  </section>`;
}

// What federal loans leave uncovered, in the Standard scenario. Continuing students can use Grad PLUS, so they have none.
function gapCard(r, inputs) {
  const box = $('gapCard'); box.hidden = false; box.className = 'gap-card' + (r.gap > 0 ? '' : ' clear');
  if (inputs.status === 'continuing') {
    box.innerHTML = `<p><strong>Federal loans can cover your costs.</strong> The planner uses ${fmt(RULES.continuingYear)} a year in unsubsidized loans and Grad PLUS for the rest. ${r.estimated ? `Your balance today is estimated at <strong>${fmt(r.startBal)}</strong>, using the costs entered here and the rates of ${r.first === 1 ? 'last year' : 'the last two years'}. Enter the real figure if you know it.` : ''}</p>`; return;
  }
  if (!(r.gap > 0)) { box.innerHTML = `<p><strong>Federal loans can cover this plan.</strong> You need ${fmt(r.needs[0])} a year, under the ${fmt(RULES.newYear)} federal limit.</p>`; return; }
  const cover = r.needs[0] - r.gaps[0], share = Math.max(2, Math.min(98, cover / r.needs[0] * 100));
  box.innerHTML = `<p class="gap-n"><span class="figure">${fmt(r.gap)}</span> is not covered by federal loans</p>
    <div class="gap-b" aria-hidden="true"><i style="width:${share.toFixed(1)}%"></i><b></b></div>
    <div class="gap-l"><span>Federal loan, after its fee: <strong>${fmt(cover)}</strong> a year</span><span>Uncovered: <strong>${fmt(r.gaps[0])}</strong> a year</span></div>
    <p class="fine">You need ${fmt(r.needs[0])} a year. A new law student can borrow at most ${fmt(RULES.newYear)}. Savings, a larger scholarship, work or a private loan would have to supply the rest over ${r.left} years. ${r.private ? `At the ${inputs.privateRate}% private rate you entered, it would cost ${fmt(r.private.monthlyPayment)} a month for ${r.private.years} years.` : 'It is left out of every balance below.'}</p>`;
}
function row(lbl, val, cls='') {
  return `<div class="sc-row"><span class="sc-lbl">${lbl}</span><span class="sc-val ${cls}">${val}</span></div>`;
}

// ─────────────────────────────────────────────────────────────
// MAIN UPDATE
// ─────────────────────────────────────────────────────────────
function updateResults() {
  const inputs = getInputs();
  const tuition = inputs.tuition;

  const empty = document.getElementById('emptyState');
  const grid  = document.getElementById('scenarioGrid');
  const chartCard = document.getElementById('chartCard');
  const shareRow  = document.getElementById('shareRow');

  if (!tuition || tuition <= 0) {
    empty.style.display = '';
    grid.style.display  = 'none';
    chartCard.style.display = 'none';
    shareRow.style.display  = 'none';
    $('gapCard').hidden = true;
    return;
  }

  empty.style.display = 'none';
  grid.style.display  = 'grid';
  chartCard.style.display = '';
  shareRow.style.display  = 'flex';

  const showHR = !inputs.schoolSlug || !!(tuitionData[inputs.schoolSlug] || {}).cond;
  grid.className = showHR ? 'scenario-grid' : 'scenario-grid two-col';

  const std = calcScenario(inputs, 'standard'), hr = showHR ? calcScenario(inputs, 'highrisk') : null, pslf = calcScenario(inputs, 'pslf');
  gapCard(std, inputs);
  grid.innerHTML = scenarioCard('Standard', 'sc-head-standard', std, 'standard', std) + (hr ? scenarioCard('High Risk', 'sc-head-highrisk', hr, 'highrisk', std) : '') + scenarioCard('Public Interest', 'sc-head-pslf', pslf, 'pslf', std);
  updateChart(std, hr, pslf);

  // Inputs (tuition, scholarship, salaries) are no longer written to the address bar
  // as you type, so they can't leak into analytics page URLs. "Copy link" still
  // builds a shareable #hash link on demand.
  noteDebtPlan();
}

document.getElementById('copy-link').addEventListener('click', copyLink);

// ── Analytics: one "debt_plan_complete" per visit, after the visitor changes an
// input and results are showing. Sends no amounts.
let debtUserActed = false, debtPlanSent = false, debtPlanTimer = null;
const debtFrom = { school_link: false, shared_link: false };
document.addEventListener('input',  e => { if (e.isTrusted) debtUserActed = true; }, true);
document.addEventListener('change', e => { if (e.isTrusted) debtUserActed = true; }, true);
function noteDebtPlan() {
  if (debtPlanSent || !debtUserActed) return;
  const tuition = parseFloat(document.getElementById('tuitionInput').value) || 0;
  if (tuition <= 0) return;
  clearTimeout(debtPlanTimer);
  debtPlanTimer = setTimeout(() => {
    debtPlanSent = true;
    if (typeof alTrack === 'function') alTrack('debt_plan_complete', {
      has_school: !!document.getElementById('schoolSelect').value,
      from_school_link: debtFrom.school_link,
      from_shared_link: debtFrom.shared_link,
    });
  }, 1500);
}

// ─────────────────────────────────────────────────────────────
// COPY LINK
// ─────────────────────────────────────────────────────────────
function copyLink() {
  const inputs = getInputs();
  const url = location.origin + location.pathname + '#' + encodeHash(inputs);
  if (typeof alTrack === 'function') alTrack('debt_plan_share', { has_school: !!inputs.schoolSlug });
  navigator.clipboard.writeText(url).then(() => {
    const t = document.getElementById('toast');
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 2400);
  });
}

// ─────────────────────────────────────────────────────────────
// INIT
// ─────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const sel = document.getElementById('schoolSelect');

  // Say where the tuition came from when it is not a reported annual figure.
  function noteTuition(d) {
    const flag = document.getElementById('tuitionFlag'), c = d.credit, out = c && c.priceNR && getResidency() === 'out', usd = v => '$' + v.toLocaleString('en-US');
    flag.classList.toggle('visible', !!c || !d.tuition);
    flag.classList.toggle('info', !!c);
    flag.textContent = c ? `Calculated from this school's price per credit: ${usd(out ? c.priceNR : c.price)} × ${c.hours} required credits ÷ 3 years. If the school publishes a yearly figure, enter that instead.`
      : d.tuition ? '' : 'Annual tuition data unavailable for this school. Please enter it manually.';
  }

  // Apply tuition from selected school + current residency
  function applySchoolTuition() {
    const d = tuitionData[sel.value];
    if (!d) return;
    const tInput      = document.getElementById('tuitionInput');
    const resGroup    = document.getElementById('residencyGroup');
    const hasOOS      = d.tuitionNR && d.tuitionNR !== d.tuition;
    resGroup.style.display = hasOOS ? '' : 'none';
    const tuition = hasOOS && getResidency() === 'out' ? d.tuitionNR : d.tuition;
    if (tuition) {
      tInput.value = tuition;
      tInput.classList.remove('warn');
    } else {
      tInput.value = '';
      tInput.classList.add('warn');
    }
    noteTuition(d);
  }

  // School selector → auto-fill tuition + COL
  sel.addEventListener('change', () => {
    const d = tuitionData[sel.value];
    if (!d) {
      document.getElementById('residencyGroup').style.display = 'none';
      return;
    }
    applySchoolTuition();
    document.getElementById('colInput').value = getCol(d.city);
    updateResults();
  });

  // Residency toggle → update tuition field
  document.querySelectorAll('input[name="residency"]').forEach(el => {
    el.addEventListener('change', () => { applySchoolTuition(); updateResults(); });
  });

  // Wire all other inputs
  ['tuitionInput','scholarshipInput','colInput','pubSalaryInput','privSalaryInput','balanceInput','depInput','privRateInput','privYearsInput'].forEach(id => {
    document.getElementById(id).addEventListener('input', updateResults);
  });
  document.querySelectorAll('input[name="status"], input[name="done"]').forEach(el => {
    el.addEventListener('change', () => { syncStatus(); updateResults(); });
  });

  // Load from hash
  const hash = window.location.hash.replace('#','');
  if (hash) {
    const s = decodeHash(hash);
    if (s) {
      debtFrom.shared_link = true;
      applyState(s);
      // Trigger school-select side effects manually
      const slug = s.sl;
      if (slug && tuitionData[slug]) {
        const d = tuitionData[slug];
        const hasOOS = d.tuitionNR && d.tuitionNR !== d.tuition;
        document.getElementById('residencyGroup').style.display = hasOOS ? '' : 'none';
        const shown = getResidency() === 'out' && d.tuitionNR ? d.tuitionNR : d.tuition;
        if (!d.tuition) document.getElementById('tuitionInput').classList.add('warn');
        // A shared link keeps the tuition its sender typed, so the note appears only beside the calculated figure.
        if (!d.tuition || +document.getElementById('tuitionInput').value === shown) noteTuition(d);
      }
    }
  } else {
    // ?school=<slug> from a school profile: preselect it (fills tuition + cost of living).
    const qSlug = new URLSearchParams(location.search).get('school');
    if (qSlug && tuitionData[qSlug]) {
      debtFrom.school_link = true;
      sel.value = qSlug;
      sel.dispatchEvent(new Event('change'));
    }
  }
  syncStatus();
  updateResults();
});
