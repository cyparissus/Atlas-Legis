/* Scholarship Estimator page. The math is in estimator-core.js; this file is inputs, filters and the table. */
const { calcRow } = EstimatorCore;
const DATA_URL    = '/data/scholarship_data.json';
const TUITION_URL = '/data/tuition_data.json';
const SCHOOLS_URL = '/data/law-schools.json';   // U.S. News rank + city/state, keyed by slug

// Regions by state (two-letter codes). Every state with an ABA-accredited school is in exactly one.
const REGIONS = [
  { id: 'new-england',  label: 'New England',              states: ['CT', 'ME', 'MA', 'NH', 'RI', 'VT'] },
  { id: 'mid-atlantic', label: 'Mid-Atlantic',             states: ['NY', 'NJ', 'PA', 'DE', 'MD', 'DC'] },
  { id: 'southeast',    label: 'Southeast',                states: ['VA', 'WV', 'KY', 'TN', 'NC', 'SC', 'GA', 'FL', 'AL', 'MS'] },
  { id: 'midwest',      label: 'Midwest',                  states: ['OH', 'MI', 'IN', 'IL', 'WI', 'MN', 'IA', 'MO', 'KS', 'NE', 'ND', 'SD'] },
  { id: 'southwest',    label: 'Southwest & South Central', states: ['TX', 'OK', 'AR', 'LA', 'NM', 'AZ'] },
  { id: 'mountain',     label: 'Mountain West',            states: ['CO', 'UT', 'NV', 'ID', 'MT', 'WY'] },
  { id: 'pacific',      label: 'Pacific',                  states: ['CA', 'OR', 'WA', 'AK', 'HI'] },
  { id: 'puerto-rico',  label: 'Puerto Rico',              states: ['PR'] },
];
const STATE_REGION = Object.fromEntries(REGIONS.flatMap(r => r.states.map(st => [st, r.id])));

// ── State ────────────────────────────────────────────────────────────────────
let schoolData  = {};
let tuitionData = {};
let sortCol     = 'grant';
let sortAsc     = false;
let currentLsat    = 160;
let currentGpa     = 3.60;
let focusSchool    = null;   // ABA name of the school passed as ?school=<slug>, if any
let focusSlug      = null;
let currentTuition = 'resident';
let regionFilter = '';        // '' or a REGIONS id
let schoolMeta = {};          // slug → { rank, rankLabel, state, region }
let strengthFilter = 'all';   // 'all' | 'strong' | 'competitive' | 'reach' (summary strip)

// ABA name → [profile slug, display name], written into the page by the site build.
const KEYS = JSON.parse(document.getElementById('school-keys').textContent);
const SCHOOL_SLUGS = Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [k, v[0]]));
const SCHOOL_DISPLAY_NAMES = Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [k, v[1]]));

function toSlug(name) {
  return SCHOOL_SLUGS[name] || name
    .toLowerCase()
    .replace(/[',.()\[\]]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// ── Formatting ───────────────────────────────────────────────────────────────
const fmt$ = n => (n == null || isNaN(n)) ? null : '$' + Math.round(n).toLocaleString('en-US');

function strengthBadge(s) {
  if (!s) return '<span class="no-data">—</span>';
  const label = { strong: 'Strong', competitive: 'Competitive', reach: 'Reach' }[s];
  return `<span class="tag tag-${s}">${label}</span>`;
}

function confBadge(c) {
  if (!c) return '<span class="no-data">—</span>';
  const label = { high: 'High', med: 'Medium', low: 'Low' }[c];
  return `<span class="conf conf-${c}"><span>${label}<span class="conf-sfx"> confidence</span></span></span>`;
}

let currentMaxGrant = 0;

// U.S. News 2026: "#7" / "T-7" (tied) / "175–194" (published range) / "NR" (not ranked)
function usnRank(name) {
  const m = schoolMeta[toSlug(name)];
  if (!m || m.rank == null || m.rank >= 9999) return { sort: 1e6, html: '<span class="nr" title="Not ranked by U.S. News">NR</span>', text: 'NR' };
  if (/–/.test(m.rankLabel)) return { sort: m.rank + 0.5, html: `<span class="rng" title="U.S. News ranks these schools as a group">${m.rankLabel}</span>`, text: m.rankLabel };
  const t = (m.tied ? 'T-' : '#') + m.rank;
  return { sort: m.rank, html: t, text: t };
}

function stickerPrice(t) {
  if (!t) return null;
  return currentTuition === 'nonresident'
    ? (t.ftNonResident ?? t.ftResident ?? null)
    : (t.ftResident ?? t.ftNonResident ?? null);
}

// Marks a net cost whose tuition was worked out from a price per credit.
const star = t => (t && t.byCredit ? '<span title="Tuition calculated from the price per credit">*</span>' : '');

// ── Row HTML ──────────────────────────────────────────────────────────────────
function renderRow(r, i) {
  const slug        = toSlug(r.name);
  const profileUrl  = `/schools/${slug}/`;
  const displayName = SCHOOL_DISPLAY_NAMES[r.name] || r.name;
  const dash        = '<span class="no-data">—</span>';

  let grantCell, grant3Cell, netCell, grantClass = 'c-grant';

  if (r.school.needBased) {
    grantCell  = '<span class="need-tag">Need-based · contact school</span>';
    grant3Cell = dash; netCell = dash; grantClass += ' no-after';

  } else if (r.grantAmt === null) {
    grantCell  = '<span class="no-data">Insufficient data</span>';
    grant3Cell = dash; netCell = dash; grantClass += ' no-after';

  } else if (r.grantAmt === 0) {
    grantCell  = '<span class="grant zero">$0</span>';
    grant3Cell = '<span class="zero">$0</span>';
    // Net cost when grant is $0 = full sticker price
    const sticker = stickerPrice(r.tuition);
    netCell = sticker != null ? `<span class="amount">${fmt$(sticker)}${star(r.tuition)}</span>` : dash;

  } else {
    const barPct = currentMaxGrant > 0 && r.grantAmt > 0
      ? Math.round((r.grantAmt / currentMaxGrant) * 100)
      : 0;
    const barHtml = barPct > 0 ? `<div class="grant-bar" aria-hidden="true"><i style="width:${barPct}%"></i></div>` : '';
    grantCell  = `<span class="grant">${fmt$(r.grantAmt)}</span>${barHtml}`;
    grant3Cell = `<span class="amount">${fmt$(r.grantAmt * 3)}</span>`;
    netCell    = r.netCost != null ? `<span class="amount">${fmt$(r.netCost)}${star(r.tuition)}</span>` : dash;
  }

  // Reported counts can exceed full-time enrollment (status changes); show at most 100%.
  const pctRecv = r.school.grants.percentReceiving;
  const pctCell = pctRecv == null ? dash
    : pctRecv > 100
      ? `<span class="amount capped" title="Reported as ${pctRecv}%: the school's count of grant recipients exceeds its full-time enrollment">100%</span>`
      : `<span class="amount">${pctRecv}%</span>`;

  const pdfUrl = `/reports/${slug}.pdf`;

  const rk = usnRank(r.name);
  return `<tr data-row>
    <td class="c-rank">${rk.html}</td>
    <td class="school-cell"><div class="sc"><span><span class="rank-in" title="U.S. News 2026">${rk.text}</span><a class="school-link" href="${profileUrl}"><span data-vt>${displayName}</span></a><a class="pdf-link" href="${pdfUrl}" target="_blank" rel="noopener noreferrer" title="Open the school's ABA 509 report (PDF)">509</a></span></div></td>
    <td class="${grantClass}">${grantCell}</td>
    <td class="c-g3" data-label="3-year total">${grant3Cell}</td>
    <td class="c-net" data-label="Net cost / yr">${netCell}</td>
    <td class="c-pct" data-label="Receiving aid">${pctCell}</td>
    <td class="c-tag c-strength">${strengthBadge(r.strength)}</td>
    <td class="c-tag c-conf">${confBadge(r.conf)}</td>
  </tr>`;
}

// ── Sort key ──────────────────────────────────────────────────────────────────
function sortKey(r, col) {
  switch (col) {
    case 'name':     return r.name.toLowerCase();
    case 'rank':     return usnRank(r.name).sort;
    case 'grant':    return r.school.needBased ? -2 : (r.grantAmt ?? -1);
    case 'grant3':   return r.school.needBased ? -2 : (r.grantAmt != null ? r.grantAmt * 3 : -1);
    case 'net':      return r.netCost ?? 1e9;
    case 'pct':      return r.school.grants.percentReceiving ?? -1;
    case 'strength': return { strong: 3, competitive: 2, reach: 1 }[r.strength] ?? 0;
    case 'conf':     return { high: 3, med: 2, low: 1 }[r.conf] ?? 0;
    default:         return 0;
  }
}

// ── Main render ───────────────────────────────────────────────────────────────
function renderTable() {
  const searchQ   = document.getElementById('school-search').value.toLowerCase().trim();
  const strFilter = strengthFilter;
  const hideNeed  = document.getElementById('hide-need-based').checked;
  syncStatInputs();

  let rows = Object.entries(schoolData).map(([name, school]) =>
    calcRow(name, school, currentLsat, currentGpa, currentTuition, tuitionData[name])
  );
  if (hideNeed) rows = rows.filter(r => !r.school.needBased);
  if (regionFilter) rows = rows.filter(r => (schoolMeta[toSlug(r.name)] || {}).region === regionFilter);
  renderSummary(rows);
  drawFlow(rows);
  renderRegionNote(rows.length);

  if (searchQ)  rows = rows.filter(r => (SCHOOL_DISPLAY_NAMES[r.name] || r.name).toLowerCase().includes(searchQ));
  if (strFilter !== 'all') rows = rows.filter(r => r.strength === strFilter);

  const dir = sortAsc ? 1 : -1;
  rows.sort((a, b) => {
    const av = sortKey(a, sortCol), bv = sortKey(b, sortCol);
    return av < bv ? -dir : av > bv ? dir : 0;
  });

  currentMaxGrant = Math.max(0, ...rows.map(r => r.grantAmt ?? 0));
  document.getElementById('result-count').textContent = rows.length;
  const tbody = document.getElementById('results-body');
  // Pin the selected school to the top, keeping its real rank number.
  const ranked = rows.map((r, i) => ({ r, i }));
  const fi = focusSchool ? ranked.findIndex(x => x.r.name === focusSchool) : -1;
  if (fi > 0) ranked.unshift(ranked.splice(fi, 1)[0]);
  tbody.innerHTML = rows.length
    ? ranked.map(({ r, i }) => {
        const html = renderRow(r, i);
        return r.name === focusSchool
          ? html.replace('<tr ', '<tr class="focus-row" ').replace('</a>', '</a><span class="focus-tag">Selected</span>')
          : html;
      }).join('')
    : '<tr><td colspan="8" class="state-cell">No schools match your filters.<br><button type="button" id="clear-filters">Clear search and filters</button></td></tr>';
  saveStats();
}

// ── Summary strip: counts by strength + the single highest estimate ─────────
function renderSummary(rows) {
  const n = { strong: 0, competitive: 0, reach: 0 };
  rows.forEach(r => {
    if (r.strength) n[r.strength]++;
  });
  Object.keys(n).forEach(k => { document.getElementById('n-' + k).textContent = n[k]; });
  document.querySelectorAll('.sum-cell[data-filter]').forEach(b =>
    b.setAttribute('aria-pressed', String(b.dataset.filter === strengthFilter)));
}

// ── One dot per school, moving between the three counts as the stats change ────
const flow = document.getElementById('flow'), flowDots = {};
let flowRows = [];
function drawFlow(rows) {
  flowRows = rows;
  const W = flow.clientWidth, H = flow.clientHeight, gap = parseFloat(getComputedStyle(flow).getPropertyValue('--gap')) || 24, colW = (W - 2 * gap) / 3;
  let pitch = W > 700 ? 14 : 10; const per = () => Math.max(1, Math.floor(colW / pitch));
  const groups = ['strong', 'competitive', 'reach'].map(k => rows.filter(r => r.strength === k).sort((a, b) => b.combinedScore - a.combinedScore));
  const tall = Math.max(1, ...groups.map(g => g.length)); while (Math.ceil(tall / per()) * pitch > H && pitch > 5) pitch -= .5;
  const seen = new Set(), size = (pitch * .68).toFixed(1) + 'px', first = !flow.childElementCount; flow.style.setProperty('--dot', size);
  groups.forEach((g, c) => g.forEach((r, i) => {
    const d = flowDots[r.name] || (flowDots[r.name] = flow.appendChild(document.createElement('i')));
    seen.add(r.name); d.className = r.strength;
    d.style.transform = `translate(${(c * (colW + gap) + (i % per()) * pitch).toFixed(1)}px, ${(H - pitch - Math.floor(i / per()) * pitch).toFixed(1)}px)`;
  }));
  Object.keys(flowDots).forEach(k => { if (!seen.has(k)) flowDots[k].className = 'off'; });
  if (first) { flow.classList.add('still'); void flow.offsetWidth; flow.classList.remove('still'); }
}
new ResizeObserver(() => { if (flowRows.length) drawFlow(flowRows); }).observe(flow);

function renderRegionNote(count) {
  const el = document.getElementById('region-note');
  const reg = REGIONS.find(r => r.id === regionFilter);
  document.getElementById('region-select').classList.toggle('on', !!reg);
  el.classList.toggle('on', !!reg);
  el.innerHTML = reg
    ? `<strong>${reg.label}</strong> · ${reg.states.join(', ')} · ${count} school${count === 1 ? '' : 's'}<button type="button" id="region-clear">Show all regions</button>`
    : '';
}

// ── Keep the band and the mini bar showing the same numbers ────────────────────
function syncStatInputs() {
  const l = String(currentLsat), g = currentGpa.toFixed(2);
  ['lsat-input', 'mlsat-input'].forEach(id => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = l; });
  ['gpa-input', 'mgpa-input'].forEach(id => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = g; });
}

// ── Remember the last stats on this device only (never sent anywhere) ────────
const STATS_KEY = 'atlas-estimator-stats';
function saveStats() {
  try { localStorage.setItem(STATS_KEY, JSON.stringify({ lsat: currentLsat, gpa: currentGpa, tuition: currentTuition })); } catch (e) {}
}
function restoreStats() {
  try {
    const s = JSON.parse(localStorage.getItem(STATS_KEY) || 'null');
    if (!s) return;
    if (Number.isFinite(s.lsat) && s.lsat >= 120 && s.lsat <= 180) currentLsat = Math.round(s.lsat);
    if (Number.isFinite(s.gpa) && s.gpa >= 2 && s.gpa <= 4.33) currentGpa = Math.round(s.gpa * 100) / 100;
    if (s.tuition === 'resident' || s.tuition === 'nonresident') currentTuition = s.tuition;
  } catch (e) {}
}

function setRegion(v) {
  regionFilter = REGIONS.some(r => r.id === v) ? v : '';
  document.getElementById('region-select').value = regionFilter;
}

function setTuition(v) {
  currentTuition = v;
  document.querySelectorAll('#tuition-type button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tuition === v)));
}

function setSort(col, asc) {
  sortCol = col; sortAsc = asc;
  document.querySelectorAll('thead th[data-col]').forEach(h => {
    const on = h.dataset.col === col;
    if (on) h.setAttribute('aria-sort', asc ? 'ascending' : 'descending'); else h.removeAttribute('aria-sort');
  });
  const sel = document.getElementById('sort-select');
  if (sel && [...sel.options].some(o => o.value === col)) sel.value = col;
}

// ── Stepper wiring ────────────────────────────────────────────────────────────
function wireStepper(inputId, decId, incId, step, decimals, min, max, setter) {
  const input = document.getElementById(inputId);
  const dec   = document.getElementById(decId);
  const inc   = document.getElementById(incId);
  let pressTimer = null;
  let pressInterval = null;

  function clamp(v) { return Math.min(max, Math.max(min, v)); }

  function commit(val) {
    const n = parseFloat(val);
    if (isNaN(n)) return;
    const clamped = clamp(Math.round(n / step) * step);
    const fmt = decimals === 0 ? String(clamped) : clamped.toFixed(decimals);
    input.value = fmt;
    setter(clamped);
    renderTable();
  }

  function step_(delta) {
    const cur = parseFloat(input.value) || 0;
    commit(+(cur + delta).toFixed(decimals + 2));
  }

  function startPress(delta) {
    step_(delta);
    pressTimer = setTimeout(() => {
      pressInterval = setInterval(() => step_(delta), 80);
    }, 400);
  }

  function endPress() {
    clearTimeout(pressTimer);
    clearInterval(pressInterval);
  }

  dec.addEventListener('mousedown',  () => startPress(-step));
  inc.addEventListener('mousedown',  () => startPress(+step));
  dec.addEventListener('touchstart', e => { e.preventDefault(); startPress(-step); }, { passive: false });
  inc.addEventListener('touchstart', e => { e.preventDefault(); startPress(+step); }, { passive: false });
  ['mouseup','mouseleave','touchend','touchcancel'].forEach(evt => {
    dec.addEventListener(evt, endPress);
    inc.addEventListener(evt, endPress);
  });

  input.addEventListener('change', () => commit(input.value));
  input.addEventListener('blur',   () => commit(input.value));
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp')   { e.preventDefault(); step_(+step); }
    if (e.key === 'ArrowDown') { e.preventDefault(); step_(-step); }
  });
}

// ── Sort header wiring ────────────────────────────────────────────────────────
function wireSortHeaders() {
  document.querySelectorAll('thead th[data-col]').forEach(th => {
    const go = () => {
      const col = th.dataset.col;
      setSort(col, sortCol === col ? !sortAsc : th.dataset.defaultDir === 'asc');
      renderTable();
    };
    th.querySelector('button').addEventListener('click', go);
  });
  setSort(sortCol, sortAsc);
  // Card layout (narrow screens) sorts from a menu instead of column headers.
  document.getElementById('sort-select').addEventListener('change', e => {
    const th = document.querySelector(`thead th[data-col="${e.target.value}"]`);
    setSort(e.target.value, th ? th.dataset.defaultDir === 'asc' : false);
    renderTable();
  });
}

// ── Analytics: one "estimator_complete" per visit, 1.5 s after the visitor first
// changes LSAT or GPA. Never sends the scores themselves.
let estimateTimer = null, estimateSent = false;
function noteEstimate() {
  if (estimateSent) return;
  clearTimeout(estimateTimer);
  estimateTimer = setTimeout(() => {
    estimateSent = true;
    if (typeof alTrack === 'function') alTrack('estimator_complete', { from_school_link: !!focusSlug, school: focusSlug || '(none)' });
  }, 1500);
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  restoreStats();
  setTuition(currentTuition);
  syncStatInputs();

  wireStepper('lsat-input', 'lsat-dec', 'lsat-inc',
    1, 0, 120, 180, v => { const n = Math.round(v); if (n !== currentLsat) noteEstimate(); currentLsat = n; });

  wireStepper('gpa-input', 'gpa-dec', 'gpa-inc',
    0.01, 2, 2.00, 4.33, v => { const n = Math.round(v * 100) / 100; if (n !== currentGpa) noteEstimate(); currentGpa = n; });

  // The sticky mini bar edits the same values.
  wireStepper('mlsat-input', 'mlsat-dec', 'mlsat-inc',
    1, 0, 120, 180, v => { const n = Math.round(v); if (n !== currentLsat) noteEstimate(); currentLsat = n; });
  wireStepper('mgpa-input', 'mgpa-dec', 'mgpa-inc',
    0.01, 2, 2.00, 4.33, v => { const n = Math.round(v * 100) / 100; if (n !== currentGpa) noteEstimate(); currentGpa = n; });

  // Show the mini bar once the band's inputs have scrolled out of view.
  const mini = document.getElementById('mini');
  const setMini = on => {
    mini.classList.toggle('on', on);
    document.body.classList.toggle('mini-on', on);
    mini.setAttribute('aria-hidden', String(!on));
    mini.querySelectorAll('button, input').forEach(el => { el.tabIndex = on ? 0 : -1; });
  };
  new IntersectionObserver(([e]) => setMini(!e.isIntersecting && e.boundingClientRect.top < 0))
    .observe(document.querySelector('.inputs'));
  document.getElementById('mini-top').addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: AL.calm() ? 'auto' : 'smooth' });
    document.getElementById('lsat-input').focus({ preventScroll: true });
  });

  // ?school=<slug> from a school profile, the map or the homepage: pin that school.
  const qSlug = new URLSearchParams(location.search).get('school');
  if (qSlug) {
    const aba = Object.keys(SCHOOL_SLUGS).find(k => SCHOOL_SLUGS[k] === qSlug);
    if (aba) {
      focusSchool = aba; focusSlug = qSlug;
      document.getElementById('focus-name').textContent = SCHOOL_DISPLAY_NAMES[aba] || aba;
      document.getElementById('focus-note').classList.add('on');
    }
  }
  document.getElementById('focus-clear').addEventListener('click', () => {
    focusSchool = null; focusSlug = null;
    document.getElementById('focus-note').classList.remove('on');
    history.replaceState(null, '', location.pathname);
    renderTable();
  });

  // The whole row opens the profile, as well as the name.
  document.getElementById('results-body').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-row]');
    if (tr && !e.target.closest('a, button') && !String(getSelection())) tr.querySelector('a.school-link').click();
  });

  // Which school a visitor opens from the results (slug only).
  document.getElementById('results-body').addEventListener('click', e => {
    const link = e.target.closest('a.school-link'), tr = link && link.closest('tr');
    if (!link || typeof alTrack !== 'function') return;
    alTrack('estimator_school_click', { school: link.getAttribute('href').split('/')[2], selected: tr.classList.contains('focus-row') });
  }, true);

  document.getElementById('school-search').addEventListener('input', renderTable);
  document.getElementById('hide-need-based').addEventListener('change', renderTable);
  const regionSel = document.getElementById('region-select');
  REGIONS.forEach(r => regionSel.add(new Option(r.label, r.id)));
  document.getElementById('region-defs').textContent = REGIONS.map(r => `${r.label} (${r.states.join(', ')})`).join('; ');
  regionSel.addEventListener('change', e => {
    setRegion(e.target.value);
    renderTable();
    if (regionFilter && typeof alTrack === 'function') alTrack('estimator_region_filter', { region: regionFilter });
  });
  document.getElementById('region-note').addEventListener('click', e => {
    if (!e.target.closest('#region-clear')) return;
    setRegion('');
    renderTable();
  });
  document.querySelectorAll('#tuition-type button').forEach(b => b.addEventListener('click', () => {
    setTuition(b.dataset.tuition);
    renderTable();
  }));
  // Summary counts filter the list; clicking the active one clears it.
  document.querySelectorAll('.sum-cell[data-filter]').forEach(b => b.addEventListener('click', () => {
    strengthFilter = strengthFilter === b.dataset.filter ? 'all' : b.dataset.filter;
    renderTable();
  }));
  document.getElementById('results-body').addEventListener('click', e => {
    if (!e.target.closest('#clear-filters')) return;
    strengthFilter = 'all';
    setRegion('');
    document.getElementById('school-search').value = '';
    document.getElementById('hide-need-based').checked = false;
    renderTable();
  });

  wireSortHeaders();

  // Load data
  Promise.all([
    fetch(DATA_URL).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status} — could not load ${DATA_URL}`);
      return r.json();
    }),
    fetch(TUITION_URL)
      .then(r => r.ok ? r.json() : { schools: {} })
      .catch(() => ({ schools: {} })),
    fetch(SCHOOLS_URL)
      .then(r => r.ok ? r.json() : [])
      .catch(() => []),
  ])
  .then(([schData, tuData, lsData]) => {
    (Array.isArray(lsData) ? lsData : []).forEach(s => {
      const st = (/,\s*([A-Z]{2})\s*$/.exec(s.city || '') || [])[1] || null;
      schoolMeta[s.slug] = { rank: s.rank, rankLabel: s.rankDisplay || '', tied: !!s.rankTied, state: st, region: STATE_REGION[st] || null };
    });
    schoolData  = schData.schools || {};
    tuitionData = tuData.schools  || {};

    const meta = schData.metadata || {};
    if (meta.yearsIncluded?.length) {
      const yrs  = meta.yearsIncluded;
      const note = document.getElementById('data-year-note');
      note.textContent = `ABA ${yrs.length === 1 ? yrs[0] : yrs[0] + '–' + yrs[yrs.length - 1]}`;
      note.title = 'Years of ABA 509 data included';
      note.style.display = '';
    }
    renderTable();
  })
  .catch(err => {
    document.getElementById('results-body').innerHTML = `
      <tr><td colspan="8" class="state-cell error">
        <strong>Could not load scholarship data.</strong> Please refresh the page.
        <code>${err.message}</code>
      </td></tr>`;
  });
});
