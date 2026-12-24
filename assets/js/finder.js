/* School Finder page: matching, filters and results. */
// ─── STATE ────────────────────────────────────────────────────────────────────
const state = {
  lsat:        null,    // null until user enters a value
  gpa:         null,
  priorities:  [],
  scholWeight: 'medium',
  region:      '',
  tier:        '',
  sortBy:      'score',
  proximityEnabled: false,
  proximityCoords:  null,   // { lat, lng }
  proximityRadius:  250
};

let allSchools = [];
let MAX_BIGLAW = 100;
let MAX_CLERK  = 40;
let MAX_GOVPI  = 80;

// ─── NEED-BASED SCHOOLS (scholarship estimates suppressed) ────────────────────
const NEED_BASED = new Set(['yale-law-school','harvard-law-school','stanford-law-school']);

// ─── REGION MAP ───────────────────────────────────────────────────────────────
// The map's regions: the four of the U.S. Census Bureau, and Puerto Rico.
const { REGIONS, regionOf } = MapCore;

// ─── PROXIMITY HELPERS ───────────────────────────────────────────────────────
function haversineDistance(lat1, lng1, lat2, lng2) {
  const R = 3958.8, toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function geocodeAddress(address) {
  const url = 'https://nominatim.openstreetmap.org/search?q=' + encodeURIComponent(address) + '&format=json&limit=1&countrycodes=us';
  const resp = await fetch(url, { headers: { 'Accept-Language': 'en-US,en' } });
  if (!resp.ok) throw new Error('geocode ' + resp.status);
  const data = await resp.json();
  if (!data.length) return null;
  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), display: data[0].display_name };
}

// ─── SCHOLARSHIP MATH: the same functions the Scholarship Estimator uses ───────
const { scorePercentile, interpolateGrant } = EstimatorCore;

// ─── CONTINUOUS ADMISSION FIT SCORE (0.0 → 1.0) ─────────────────────────────
// Peaks at the school's 75th percentile + a small buffer above it.
// Decays toward 0.30 floor as the user is over-qualified (1 IQR above p75 = floor).
// Also grades down smoothly below p25 toward 0.05.
// This prevents a 173-scorer from getting the same admission pts at North Dakota
// (LSAT median 151) as at Michigan (LSAT median 168).
function admissionFitScore(value, p25, p50, p75) {
  if (p25 == null || p50 == null || p75 == null) return 0.5;
  if (p25 >= p75) return 0.5;
  const iqr    = p75 - p25;
  const margin = (p75 - p50) * 0.4; // buffer above p75 before decay starts
  if (value < p25) {
    const floor = p25 - iqr;
    if (value <= floor) return 0.05;
    return 0.05 + 0.40 * (value - floor) / iqr;
  }
  if (value <= p50) return 0.45 + 0.30 * (value - p25) / (p50 - p25);
  if (value <= p75) return 0.75 + 0.25 * (value - p50) / (p75 - p50);
  if (value <= p75 + margin) return 1.0;
  const excess = value - (p75 + margin);
  return Math.max(0.30, 1.0 - (excess / iqr) * 0.70);
}

// ─── FIVE-BAND EVALUATION ────────────────────────────────────────────────────
function evaluateApplicant(user, school) {
  const lsat_25 = school.lsat25, lsat_50 = school.lsat50, lsat_75 = school.lsat75;
  const gpa_25  = school.gpa25,  gpa_50  = school.gpa50,  gpa_75  = school.gpa75;
  function score(v, p25, p50, p75) {
    if (v < p25) return -1; if (v < p50) return 0; if (v < p75) return 1; return 2;
  }
  const ls = score(user.lsat, lsat_25, lsat_50, lsat_75);
  const gs = score(user.gpa,  gpa_25,  gpa_50,  gpa_75);
  const ts = ls + gs;
  let band;
  if (ts <= -2) band = 'High Reach'; else if (ts === -1) band = 'Reach';
  else if (ts <= 1) band = 'Target'; else if (ts <= 3) band = 'Strong'; else band = 'Safety';
  if (ls < 0 && (band === 'Target' || band === 'Strong' || band === 'Safety')) band = 'Reach';
  return { band, ls, gs };
}

// ─── DATA NORMALIZATION ───────────────────────────────────────────────────────
function normalizeSchools(schools, empRaw) {
  const n = v => (v == null ? 0 : v);
  return schools.map(s => {
    const emp = empRaw[s.name];
    const G   = emp && emp.g ? emp.g : 0;
    const biglawPct   = G ? (n(emp.lf && emp.lf.big) + n(emp.lf && emp.lf.s500)) / G * 100 : null;
    const fedClerkPct = G ? n(emp.cl && emp.cl.fed) / G * 100 : null;
    const govPiPct    = G ? (n(emp.gov) + n(emp.pi)) / G * 100 : null;
    const totalEmpPct = G ? (n(emp.lf && emp.lf.t) + n(emp.cl && emp.cl.t) + n(emp.gov) + n(emp.pi) + n(emp.biz) + n(emp.edu)) / G * 100 : null;
    const cityParts = s.city ? s.city.split(', ') : [];
    const stateAbbr = cityParts.length >= 2 ? cityParts[cityParts.length - 1] : '';
    return { ...s, biglawPct, fedClerkPct, govPiPct, totalEmpPct, region: regionOf(stateAbbr) };
  });
}

// ─── PER-USER SCHOLARSHIP ESTIMATE ──────────────────────────────────────────
function estimateScholarship(school, lsat, gpa) {
  if (NEED_BASED.has(school.slug)) return null;
  if (!lsat || !gpa) return null;
  const lsatScore = scorePercentile(lsat, school.lsat25, school.lsat50, school.lsat75);
  const gpaScore  = scorePercentile(gpa,  school.gpa25,  school.gpa50,  school.gpa75);
  if (lsatScore == null && gpaScore == null) return null;
  const combined = (lsatScore != null && gpaScore != null) ? 0.6 * lsatScore + 0.4 * gpaScore
                 : (lsatScore != null ? lsatScore : gpaScore);
  const grant = interpolateGrant(combined, school.grantP25, school.grantP50, school.grantP75);
  if (grant == null) return null;
  return Math.round(Math.max(0, grant));
}

// ─── SCORING ─────────────────────────────────────────────────────────────────
function scoreSchool(school) {
  const hasCredentials = state.lsat && state.gpa;

  // ── Admission Fit ──
  let admissionPts = 15, band = 'Target', bandNote = 'No credentials entered', ls = 0, gs = 0;
  if (hasCredentials) {
    const ev = evaluateApplicant({ lsat: state.lsat, gpa: state.gpa }, school);
    band = ev.band; ls = ev.ls; gs = ev.gs;
    const lsatFit = admissionFitScore(state.lsat, school.lsat25, school.lsat50, school.lsat75);
    const gpaFit  = admissionFitScore(state.gpa,  school.gpa25,  school.gpa50,  school.gpa75);
    admissionPts  = (0.6 * lsatFit + 0.4 * gpaFit) * 40;
    const lsatAbove75 = school.lsat75 != null ? Math.max(0, state.lsat - school.lsat75) : 0;
    const lsatNote = lsatAbove75 > 5 ? `${lsatAbove75}pts above 75th` : ls === 2 ? 'above 75th' : ls === 1 ? 'above median' : ls === 0 ? 'between 25th–50th' : 'below 25th';
    const gpaNote  = gs === 2 ? 'above 75th' : gs === 1 ? 'above median' : gs === 0 ? 'between 25th–50th' : 'below 25th';
    bandNote = `LSAT ${lsatNote} · GPA ${gpaNote}`;
  }

  // ── Career Alignment ──
  let careerPts = 0, careerNote = 'No priority selected', careerMaxBase = 35;
  if (state.priorities.length > 0) {
    const scores = [];
    const notes  = [];
    if (state.priorities.includes('biglaw')) {
      scores.push(Math.min((school.biglawPct ?? 0) / MAX_BIGLAW, 1));
      notes.push(`BigLaw ${school.biglawPct != null ? school.biglawPct.toFixed(1) + '%' : '—'}`);
    }
    if (state.priorities.includes('clerkship')) {
      scores.push(Math.min((school.fedClerkPct ?? 0) / MAX_CLERK, 1));
      notes.push(`Fed Clerk ${school.fedClerkPct != null ? school.fedClerkPct.toFixed(1) + '%' : '—'}`);
    }
    if (state.priorities.includes('pi')) {
      scores.push(Math.min((school.govPiPct ?? 0) / MAX_GOVPI, 1));
      notes.push(`Gov/PI ${school.govPiPct != null ? school.govPiPct.toFixed(1) + '%' : '—'}`);
    }
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    careerPts = avg * careerMaxBase;
    careerNote = notes.join(' · ');
  }

  // ── Financial Fit ──
  let financePts = 0, financeNote = '—', estimatedGrant = null, netCost = null;
  let financeMaxBase = 25;
  if (state.scholWeight !== 'off') {
    const personalizedGrant = estimateScholarship(school, state.lsat, state.gpa);
    const isPersonalizedGrant = personalizedGrant != null;
    estimatedGrant = isPersonalizedGrant ? personalizedGrant : (school.grantP50 ?? null);
    const grantPrefix = isPersonalizedGrant ? 'Est.' : 'Med.';
    if (estimatedGrant != null && school.tuition > 0) {
      financePts = Math.min((estimatedGrant / school.tuition) * financeMaxBase, financeMaxBase);
      netCost = Math.max(0, school.tuition - estimatedGrant);
      financeNote = `${grantPrefix} $${estimatedGrant.toLocaleString()} grant · Net $${netCost.toLocaleString()}${school.tuitionByCredit ? ', from a price per credit' : ''}`;
    } else if (estimatedGrant != null) {
      financePts = 0;
      financeNote = `${grantPrefix} $${estimatedGrant.toLocaleString()} grant`;
    }
  } else {
    financeNote = 'Scholarship off';
  }

  // ── Weight rebalancing ──
  let admMax = 40, carMax = 35, finMax = 25;
  if (state.scholWeight === 'high') {
    finMax = 40; carMax = 20; admMax = 40;
    financePts = financePts / financeMaxBase * finMax;
    careerPts  = careerPts  / careerMaxBase  * carMax;
  } else if (state.scholWeight === 'low') {
    finMax = 10; carMax = 50; admMax = 40;
    financePts = financePts / financeMaxBase * finMax;
    careerPts  = careerPts  / careerMaxBase  * carMax;
  } else if (state.scholWeight === 'off') {
    // Aid's 25 points are shared out in proportion, so admission and career keep their 40 to 35 balance.
    finMax = 0; admMax = 100 * 40 / 75; carMax = 100 * 35 / 75;
    admissionPts = admissionPts / 40 * admMax;
    careerPts    = careerPts    / careerMaxBase * carMax;
    financePts   = 0;
  }

  const total = Math.round(Math.min(admissionPts + careerPts + financePts, 100));

  return {
    score: total, band,
    admissionPts: Math.round(admissionPts), admMax: Math.round(admMax), bandNote,
    careerPts:    Math.round(careerPts),    carMax: Math.round(carMax), careerNote,
    financePts:   Math.round(financePts),   finMax, financeNote,
    estimatedGrant, netCost
  };
}

// ─── FILTER + SORT ────────────────────────────────────────────────────────────
function getFilteredSorted() {
  let schools = allSchools.slice();

  if (state.proximityEnabled && state.proximityCoords) {
    const { lat, lng } = state.proximityCoords;
    schools = schools.filter(s => s.lat != null && s.lng != null &&
      haversineDistance(lat, lng, s.lat, s.lng) <= state.proximityRadius);
  } else if (state.region) {
    schools = schools.filter(s => s.region === state.region);
  }

  if (state.tier === 't14')            schools = schools.filter(s => s.tier === 't14');
  else if (state.tier === 't14_tier2') schools = schools.filter(s => s.tier === 't14' || s.tier === 'tier2');
  else if (state.tier === 'tier2only') schools = schools.filter(s => s.tier === 'tier2');
  else if (state.tier === 'tier3')     schools = schools.filter(s => s.tier === 'tier3');

  let scored = schools.map(s => ({ school: s, result: scoreSchool(s), distanceMiles: null }));

  if (state.proximityEnabled && state.proximityCoords) {
    const { lat, lng } = state.proximityCoords;
    scored.forEach(item => {
      const dist = haversineDistance(lat, lng, item.school.lat, item.school.lng);
      item.distanceMiles = Math.round(dist);
      const bonus = dist <= 50 ? 15 : dist <= 150 ? 8 : 3;
      item.result.proximityBonus = bonus;
      item.result.score = Math.min(100, item.result.score + bonus);
    });
  }

  const sortFns = {
    score:     (a, b) => b.result.score - a.result.score,
    grant:     (a, b) => (b.result.estimatedGrant ?? -1) - (a.result.estimatedGrant ?? -1),
    netcost:   (a, b) => (a.result.netCost ?? 999999) - (b.result.netCost ?? 999999),
    biglaw:    (a, b) => (b.school.biglawPct ?? -1) - (a.school.biglawPct ?? -1),
    clerkship: (a, b) => (b.school.fedClerkPct ?? -1) - (a.school.fedClerkPct ?? -1),
    rank:      (a, b) => (a.school.rank ?? 9999) - (b.school.rank ?? 9999),
    accept:    (a, b) => (b.school.acceptRate ?? -1) - (a.school.acceptRate ?? -1)
  };
  scored.sort(sortFns[state.sortBy] || sortFns.score);
  return scored;
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────
function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function pct(v) { return v != null ? v.toFixed(1) + '%' : '—'; }
function money(v) { return v != null && v >= 0 ? '$' + Number(Math.round(v)).toLocaleString() : '—'; }
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// ─── RENDER CHIPS ─────────────────────────────────────────────────────────────
function renderChips() {
  const bar = document.getElementById('chips-bar');
  const chips = [];
  const PL = { biglaw: 'BigLaw', clerkship: 'Fed Clerkship', pi: 'Gov/PI' };
  const TL = { t14:'T14 Only', t14_tier2:'T14 + Tier 2', tier2only:'Tier 2 Only', tier3:'Tier 3 Only' };
  if (state.lsat)                   chips.push({ label:`LSAT: ${state.lsat}`,            key:'lsat' });
  if (state.gpa)                    chips.push({ label:`GPA: ${state.gpa}`,               key:'gpa' });
  state.priorities.forEach(p =>     chips.push({ label:PL[p],                             key:`pri_${p}` }));
  if (state.scholWeight !== 'medium') chips.push({ label:`Scholarship: ${state.scholWeight}`, key:'schol' });
  if (state.proximityEnabled && state.proximityCoords) {
    const raw = document.getElementById('prox-address')?.value?.trim() || 'your location';
    const label = raw.length > 22 ? raw.slice(0, 22) + '…' : raw;
    chips.push({ label: `Within ${state.proximityRadius}mi of ${label}`, key: 'proximity' });
  } else if (state.region) {
    chips.push({ label:`Region: ${REGIONS[state.region].name}`, key:'region' });
  }
  if (state.tier)                   chips.push({ label:`Tier: ${TL[state.tier]}`,         key:'tier' });
  if (!chips.length) { bar.innerHTML = ''; return; }
  bar.innerHTML = chips.map(c =>
    `<span class="filter-chip">${esc(c.label)}<button class="chip-x" data-chip="${esc(c.key)}" aria-label="Remove filter">×</button></span>`
  ).join('');
  bar.querySelectorAll('.chip-x').forEach(btn => {
    btn.addEventListener('click', () => { clearFilter(btn.dataset.chip); recompute(); });
  });
}

function clearFilter(key) {
  if (key === 'lsat')   { state.lsat = null;   const el=document.getElementById('inp-lsat'); if(el) el.value=''; }
  if (key === 'gpa')    { state.gpa  = null;   const el=document.getElementById('inp-gpa');  if(el) el.value=''; }
  if (key === 'schol')  { state.scholWeight='medium'; document.querySelectorAll('.qbtn').forEach(b=>b.classList.toggle('active',b.dataset.val==='medium')); syncWeight(); }
  if (key === 'region') { state.region=''; document.getElementById('inp-region').value=''; }
  if (key === 'tier')   { state.tier='';   document.getElementById('inp-tier').value=''; }
  if (key === 'proximity') {
    state.proximityEnabled = false; state.proximityCoords = null;
    const tog = document.getElementById('prox-toggle'); if (tog) tog.checked = false;
    const inp = document.getElementById('prox-inputs'); if (inp) { inp.classList.remove('visible'); inp.setAttribute('aria-hidden','true'); }
    const reg = document.getElementById('inp-region'); if (reg) { reg.disabled = false; reg.classList.remove('region-disabled'); }
    const st  = document.getElementById('prox-status'); if (st) { st.textContent=''; st.className='prox-status'; }
  }
  if (key.startsWith('pri_')) {
    const p = key.slice(4);
    state.priorities = state.priorities.filter(x => x !== p);
    const c = document.querySelector(`.priority-chip[data-val="${p}"]`); c?.classList.remove('selected'); c?.setAttribute('aria-pressed', 'false');
  }
}

// ─── RENDER RESULTS ───────────────────────────────────────────────────────────
function renderResults(scored) {
  const list  = document.getElementById('cards-list');
  const count = document.getElementById('results-count');
  document.getElementById('need-stats').hidden = !!(state.lsat && state.gpa);
  if (!scored.length) {
    count.textContent = '0 schools';
    list.innerHTML = '<div class="no-results">No schools match these filters.<br>Try broadening your region or tier preference.</div>';
    return;
  }
  count.textContent = `${scored.length} school${scored.length !== 1 ? 's' : ''}`;

  list.innerHTML = scored.map(({ school: s, result: r, distanceMiles }, idx) => {
    const bandKey  = r.band.toLowerCase().replace(' ', '-');
    const scoreCls = r.score >= 70 ? 'score-a' : r.score >= 50 ? 'score-b' : r.score >= 30 ? 'score-c' : 'score-d';
    let tierLabel, tierCls;
    if (s.tier === 't14')        { tierLabel = 'T14';    tierCls = 'tier-t14'; }
    else if (s.tier === 'tier2') { tierLabel = 'Tier 2'; tierCls = 'tier-2'; }
    else                         { tierLabel = 'Tier 3'; tierCls = 'tier-3'; }
    const rankStr  = s.rankDisplay ? ` · ${esc(s.rankDisplay)}` : (s.rank ? ` · #${s.rank}` : '');
    const url      = s.slug ? `/schools/${s.slug}/` : '#';
    const hasPersonalized = r.estimatedGrant != null && !!(state.lsat && state.gpa) && !NEED_BASED.has(s.slug);
    const grantDisplay = r.estimatedGrant != null ? `${hasPersonalized ? 'Est. ' : ''}${money(r.estimatedGrant)}` : (s.grantP50 ? money(s.grantP50) : '—');
    const grantLabel   = hasPersonalized ? 'Est. Grant' : 'Med. Grant';
    const netDisplay   = r.netCost != null ? money(r.netCost) + (s.tuitionByCredit ? '*' : '') : '—';
    const scoreLabel   = state.lsat && state.gpa ? r.score : '—';
    // Why breakdown bar widths
    const admW  = r.admMax > 0 ? Math.round(r.admissionPts / r.admMax * 100) : 0;
    const carW  = r.carMax > 0 ? Math.round(r.careerPts    / r.carMax * 100) : 0;
    const finW  = r.finMax > 0 ? Math.round(r.financePts   / r.finMax * 100) : 0;
    const proxB = r.proximityBonus ?? 0;
    const proxMax = 15;
    const proxW = Math.round(proxB / proxMax * 100);
    const proxNote = distanceMiles != null ? `${distanceMiles} mi away` : '';

    const seg = (pts, k) => pts > 0 ? `<i class="${k}" style="width:${pts}%"></i>` : '';
    const row = (label, w, pts, note) => `<div class="why-row">
          <span class="why-label">${label}</span>
          <div class="why-bar-wrap"><div class="why-bar-fill" style="width:${w}%"></div></div>
          <span class="why-pts">${pts}</span>
          <span class="why-note">${note}</span>
        </div>`;
    return `
<article class="finder-card" id="card-${idx}">
  <div class="card-score ${scoreCls}" aria-label="Match score ${scoreLabel}">
    <span class="card-score-num${scoreLabel === '—' ? ' none' : ''}">${scoreLabel}</span>
    <span class="card-score-label">Match</span>
  </div>
  <div class="card-body">
    <a href="${esc(url)}" class="card-name"><span data-vt>${esc(s.name)}</span></a>
    <div class="card-meta">
      <span class="tier-badge">${tierLabel}${rankStr}</span>
      <span class="band-pill band-${bandKey}">${esc(r.band)}</span>
    </div>
    <div class="card-seg" aria-hidden="true">${seg(r.admissionPts, 'a')}${seg(r.careerPts, 'c')}${seg(r.financePts, 'f')}${seg(proxB, 'p')}</div>
    <div class="card-chips">
      <div class="card-chip"><span class="chip-val">${pct(s.biglawPct)}</span><span class="chip-label">BigLaw</span></div>
      <div class="card-chip"><span class="chip-val">${pct(s.fedClerkPct)}</span><span class="chip-label">Fed Clerk</span></div>
      <div class="card-chip chip-est"><span class="chip-val">${esc(grantDisplay)}</span><span class="chip-label">${grantLabel}</span></div>
      <div class="card-chip"><span class="chip-val">${esc(netDisplay)}</span><span class="chip-label">Net Cost</span></div>
    </div>
    <div class="card-footer">
      <span class="card-stats-sm">Accept: ${s.acceptRate != null ? s.acceptRate + '%' : '—'} &nbsp;·&nbsp; LSAT median: ${s.lsat50 ?? '—'} &nbsp;·&nbsp; GPA median: ${s.gpa50 != null ? s.gpa50.toFixed(2) : '—'}${distanceMiles != null ? ' &nbsp;·&nbsp; ' + distanceMiles + ' mi away' : ''}${r.netCost != null && s.tuitionByCredit ? ' &nbsp;·&nbsp; *Tuition calculated from a price per credit' : ''}</span>
      <a href="${esc(url)}" class="card-link" aria-label="View profile: ${esc(s.name)}">View Profile</a>
    </div>
    <div class="card-why">
      <button class="why-toggle" type="button" data-idx="${idx}" aria-expanded="false" aria-controls="why-${idx}">Why this match?</button>
      <div class="why-breakdown" id="why-${idx}" aria-hidden="true">
        ${row('Admission', admW, `${r.admissionPts}/${r.admMax}`, `${esc(r.band)} · ${esc(r.bandNote)}`)}
        ${row('Career', carW, `${r.careerPts}/${r.carMax}`, esc(r.careerNote))}
        ${row('Financial', finW, `${r.financePts}/${r.finMax}`, esc(r.financeNote))}
        ${proxB > 0 ? row('Location', proxW, `+${proxB}/${proxMax}`, esc(proxNote)) : ''}
      </div>
    </div>
  </div>
</article>`;
  }).join('');

  // Wire "Why?" toggles
  list.querySelectorAll('.why-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const panel = document.getElementById('why-' + btn.dataset.idx);
      const open  = panel.classList.toggle('visible');
      btn.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open);
      panel.setAttribute('aria-hidden', !open);
    });
  });
}

// ─── RECOMPUTE ────────────────────────────────────────────────────────────────
function recompute() {
  const results = getFilteredSorted();
  renderChips();
  renderResults(results);
  noteFinderSearch();
}
const recomputeDebounced = debounce(recompute, 80);

// ─── ANALYTICS ───────────────────────────────────────────────────────────────
// One "finder_search" per visit, once the visitor has entered both LSAT and GPA.
// Sends only which kinds of filters were in use, never the scores or the address.
let finderSent = false, finderTimer = null;
function noteFinderSearch() {
  if (finderSent || !(state.lsat && state.gpa)) return;
  clearTimeout(finderTimer);
  finderTimer = setTimeout(() => {
    finderSent = true;
    if (typeof alTrack === 'function') alTrack('finder_search', {
      used_location: !!state.proximityEnabled,
      used_priorities: state.priorities.length > 0,
      used_region_or_tier: !!(state.region || state.tier),
    });
  }, 1500);
}

function syncWeight() { document.querySelectorAll('.qbtn').forEach(b => b.setAttribute('aria-pressed', String(b.classList.contains('active')))); }

// ─── WIRE INPUTS ─────────────────────────────────────────────────────────────
function wireInputs() {
  // Which result a visitor opens (slug + list position only).
  document.getElementById('cards-list').addEventListener('click', e => {
    const a = e.target.closest('a[href^="/schools/"]');
    if (!a || typeof alTrack !== 'function') return;
    const cards = Array.prototype.slice.call(document.querySelectorAll('#cards-list article'));
    const card = a.closest('article');
    alTrack('finder_school_click', { school: a.getAttribute('href').split('/')[2], position: card ? cards.indexOf(card) + 1 : 0 });
  }, true);

  const lsatEl = document.getElementById('inp-lsat');
  const gpaEl  = document.getElementById('inp-gpa');

  lsatEl.addEventListener('input', () => {
    const v = parseInt(lsatEl.value);
    if (!lsatEl.value) { state.lsat = null; lsatEl.classList.remove('invalid'); }
    else if (!isNaN(v) && v >= 120 && v <= 180) { state.lsat = v; lsatEl.classList.remove('invalid'); }
    else { lsatEl.classList.add('invalid'); return; }
    recomputeDebounced();
  });

  gpaEl.addEventListener('input', () => {
    const v = parseFloat(gpaEl.value);
    if (!gpaEl.value) { state.gpa = null; gpaEl.classList.remove('invalid'); }
    else if (!isNaN(v) && v >= 0 && v <= 4.33) { state.gpa = v; gpaEl.classList.remove('invalid'); }
    else { gpaEl.classList.add('invalid'); return; }
    recomputeDebounced();
  });

  // Priority chips
  document.querySelectorAll('.priority-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const val = chip.dataset.val;
      if (chip.classList.contains('selected')) {
        chip.classList.remove('selected');
        chip.setAttribute('aria-pressed', 'false');
        state.priorities = state.priorities.filter(p => p !== val);
      } else {
        if (state.priorities.length >= 2) {
          const first = state.priorities[0];
          const firstChip = document.querySelector(`.priority-chip[data-val="${first}"]`);
          firstChip?.classList.remove('selected');
          firstChip?.setAttribute('aria-pressed', 'false');
          state.priorities = state.priorities.slice(1);
        }
        chip.classList.add('selected');
        chip.setAttribute('aria-pressed', 'true');
        state.priorities.push(val);
      }
      recompute();
    });
  });

  // Quartet scholarship toggle
  document.querySelectorAll('.qbtn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.qbtn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active'); syncWeight();
      state.scholWeight = btn.dataset.val;
      recompute();
    });
  });

  // Region + Tier
  document.getElementById('inp-region').addEventListener('change', e => { state.region = e.target.value; recompute(); });
  document.getElementById('inp-tier').addEventListener('change',   e => { state.tier   = e.target.value; recompute(); });

  // Proximity search
  const proxToggle  = document.getElementById('prox-toggle');
  const proxInputs  = document.getElementById('prox-inputs');
  const proxAddr    = document.getElementById('prox-address');
  const proxStatus  = document.getElementById('prox-status');
  const proxLocate  = document.getElementById('prox-locate-btn');
  const regionSel   = document.getElementById('inp-region');

  function setProxStatus(msg, cls) { proxStatus.textContent = msg; proxStatus.className = 'prox-status' + (cls ? ' ' + cls : ''); }

  proxToggle.addEventListener('change', () => {
    state.proximityEnabled = proxToggle.checked;
    proxInputs.classList.toggle('visible', proxToggle.checked);
    proxInputs.setAttribute('aria-hidden', String(!proxToggle.checked));
    regionSel.disabled = proxToggle.checked;
    regionSel.classList.toggle('region-disabled', proxToggle.checked);
    if (!proxToggle.checked) { state.proximityCoords = null; setProxStatus('', ''); }
    recompute();
  });

  document.getElementById('prox-radius').addEventListener('change', e => {
    state.proximityRadius = parseInt(e.target.value);
    recompute();
  });

  let geocodeTimer;
  async function doGeocode() {
    const addr = proxAddr.value.trim();
    if (!addr) { state.proximityCoords = null; setProxStatus('', ''); recompute(); return; }
    setProxStatus('Locating…', '');
    try {
      const coords = await geocodeAddress(addr);
      if (!coords) { state.proximityCoords = null; setProxStatus('Address not found. Try a city + state.', 'error'); }
      else {
        state.proximityCoords = coords;
        const short = coords.display.split(',').slice(0, 3).join(',');
        setProxStatus('Found: ' + short, 'success');
      }
      recompute();
    } catch (e) { setProxStatus('Geocoding failed. Check your connection.', 'error'); }
  }
  proxAddr.addEventListener('input', () => { clearTimeout(geocodeTimer); geocodeTimer = setTimeout(doGeocode, 900); });
  proxAddr.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(geocodeTimer); doGeocode(); } });

  proxLocate.addEventListener('click', () => {
    if (!navigator.geolocation) { setProxStatus('Geolocation not supported.', 'error'); return; }
    setProxStatus('Detecting location…', '');
    navigator.geolocation.getCurrentPosition(
      pos => {
        state.proximityCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        proxAddr.value = 'My current location';
        setProxStatus(`Set (${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°)`, 'success');
        recompute();
      },
      () => setProxStatus('Location access denied.', 'error')
    );
  });

  // Sort
  document.getElementById('sort-select').addEventListener('change', e => { state.sortBy = e.target.value; recompute(); });

  // Mobile panel toggle
  const toggleBtn = document.getElementById('mobile-panel-btn');
  const panel     = document.getElementById('finder-panel');
  if (toggleBtn && panel) {
    if (window.innerWidth <= 960) panel.classList.add('collapsed');
    toggleBtn.addEventListener('click', () => {
      const collapsed = panel.classList.toggle('collapsed');
      toggleBtn.textContent = collapsed ? 'Edit Profile & Filters' : 'Hide Filters';
    });
  }

  // How matching works (native dialog: focus trap and Escape come with it)
  const modal = document.getElementById('how-modal');
  document.getElementById('how-btn').addEventListener('click', () => modal.showModal());
  document.getElementById('modal-close-btn').addEventListener('click', () => modal.close());
  modal.addEventListener('click', e => { if (e.target === modal) modal.close(); });
}

// ─── TOOLTIP MANAGER ─────────────────────────────────────────────────────────
const TIP_EL = document.createElement('div');
TIP_EL.className = 'global-tip';
document.body.appendChild(TIP_EL);

function showTip(icon) {
  const text = icon.dataset.tip;
  if (!text) return;
  TIP_EL.textContent = text;
  TIP_EL.style.display = 'block';
  const rect = icon.getBoundingClientRect();
  const scrollY = window.scrollY || document.documentElement.scrollTop;
  const tipW = 224;
  let left = rect.left;
  if (left + tipW > window.innerWidth - 12) left = window.innerWidth - tipW - 12;
  TIP_EL.style.left = Math.max(8, left) + 'px';
  TIP_EL.style.top  = (rect.bottom + scrollY + 7) + 'px';
  TIP_EL.style.setProperty('--arrow-left', Math.max(8, rect.left + 7 - Math.max(8, left)) + 'px');
}
function hideTip() { TIP_EL.style.display = 'none'; }

// ─── INIT ─────────────────────────────────────────────────────────────────────
function initFinder() {
  wireInputs();
  document.querySelectorAll('.info-icon[data-tip]').forEach(icon => {
    icon.addEventListener('mouseenter', () => showTip(icon));
    icon.addEventListener('mouseleave', hideTip);
    icon.addEventListener('focus',      () => showTip(icon));
    icon.addEventListener('blur',       hideTip);
    icon.addEventListener('keydown',    e => { if (e.key === 'Escape') hideTip(); });
  });
  recompute();
}

// ─── DATA LOAD ────────────────────────────────────────────────────────────────
Promise.all([
  fetch('/data/law-schools.json').then(r => { if (!r.ok) throw new Error('law-schools.json ' + r.status); return r.json(); }),
  fetch('/data/employment.json').then(r => { if (!r.ok) throw new Error('employment.json ' + r.status); return r.json(); })
]).then(([schoolsData, empData]) => {
  const raw = Array.isArray(schoolsData) ? schoolsData : (schoolsData.schools || Object.values(schoolsData));
  allSchools = normalizeSchools(raw, empData);
  MAX_BIGLAW = Math.max(1, ...allSchools.map(s => s.biglawPct ?? 0));
  MAX_CLERK  = Math.max(1, ...allSchools.map(s => s.fedClerkPct ?? 0));
  MAX_GOVPI  = Math.max(1, ...allSchools.map(s => s.govPiPct ?? 0));
  initFinder();
}).catch(err => {
  console.error('Finder: data load failed', err);
  document.getElementById('cards-list').innerHTML = '<div class="load-error">Unable to load school data. Please refresh.</div>';
  document.getElementById('results-count').textContent = '';
});
