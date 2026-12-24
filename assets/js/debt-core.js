/* Debt Planner math and lookups. Shared by the planner, the landing page and the site build. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.DebtCore = make(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
// COL defaults by city (annual, excluding tuition)
const colDefaults = {
  'New York':28000,'Brooklyn':27000,'Queens':26000,'Hempstead':24000,'White Plains':23000,'Central Islip':22000,'Ithaca':19000,
  'Los Angeles':25000,'Malibu':24000,'Orange':23000,'San Diego':23000,'Santa Clara':26000,'San Francisco':28000,'Berkeley':27000,'Davis':20000,'Irvine':23000,'Sacramento':20000,'Stanford':26000,
  'Chicago':22000,'DeKalb':16000,'Carbondale':14000,
  'Washington':25000,'Arlington':24000,
  'Boston':25000,'Newton':24000,'Cambridge':25000,'North Dartmouth':20000,
  'Philadelphia':22000,'Villanova':22000,'Carlisle':17000,
  'Pittsburgh':19000,'Harrisburg':18000,
  'Atlanta':21000,'Athens':17000,'Macon':16000,
  'Miami':23000,'Coral Gables':23000,'Miami Gardens':22000,'Davie':21000,'Gulfport':19000,'Naples':20000,'Orlando':20000,'Tallahassee':17000,'Jacksonville':17000,'Gainesville':17000,
  'Houston':20000,'Dallas':20000,'Austin':21000,'Fort Worth':19000,'San Antonio':17000,'Waco':15000,'Lubbock':14000,
  'Seattle':25000,'Spokane':19000,'Tacoma':21000,
  'Denver':22000,'Boulder':22000,
  'Nashville':21000,'Memphis':16000,'Knoxville':16000,
  'Minneapolis':21000,'St. Paul':20000,
  'St. Louis':18000,'Kansas City':18000,'Columbia':16000,
  'New Orleans':20000,'Baton Rouge':17000,
  'Baltimore':21000,
  'Newark':22000,
  'Phoenix':19000,'Tucson':17000,
  'Portland':23000,'Eugene':19000,'Salem':18000,'South Royalton':15000,
  'Detroit':18000,'Lansing':16000,'East Lansing':17000,'Ann Arbor':20000,
  'Cleveland':17000,'Columbus':18000,'Cincinnati':18000,'Akron':16000,'Dayton':16000,'Toledo':15000,'Ada':13000,
  'Indianapolis':18000,'Bloomington':16000,
  'Milwaukee':19000,
  'Charlotte':20000,'Durham':19000,'Chapel Hill':19000,'Raleigh':19000,'Greensboro':17000,'High Point':17000,'Winston-Salem':17000,
  'Columbia':17000,'Charleston':19000,
  'Charlottesville':18000,'Richmond':18000,'Williamsburg':17000,'Lexington':16000,'Arlington':24000,'Virginia Beach':18000,'Lynchburg':15000,
  'Salt Lake City':20000,'Provo':16000,
  'Las Vegas':19000,
  'Honolulu':29000,
  'Omaha':17000,'Lincoln':15000,'Fayetteville':15000,'Little Rock':16000,'Grand Forks':13000,'Vermillion':12000,'Laramie':13000,'Moscow':13000,'Missoula':17000,
  'Iowa City':16000,'Des Moines':17000,
  'Lawrence':15000,'Topeka':14000,'Oklahoma City':16000,'Norman':15000,'Tulsa':16000,
  'Concord':20000,'Hartford':20000,'Hamden':21000,'New Haven':21000,'Springfield':17000,'Bristol':19000,
  'Syracuse':17000,'Buffalo':17000,
  'Wilmington':19000,'Morgantown':15000,'Albuquerque':17000,'Oxford':15000,'Jackson':16000,
  'San Juan':15000,'Ponce':12000,'Madison':19000,'Tuscaloosa':15000,'Birmingham':17000,'Montgomery':15000,'Grundy':12000,'Morgantown':15000,'Harrisburg':18000,
};
function getCol(city) { return colDefaults[city] || 18000; }

// ── Federal rules ────────────────────────────────────────────────────────────
// Every number here comes from the source named beside it. Change it here and the planner,
// the landing page and the rules table on the planner page all follow.
const RULES = {
  asOf: 'December 24, 2026', year: '2026–27',
  // Rates for loans first disbursed July 1, 2026 to June 30, 2027 (Federal Student Aid, June 4, 2026).
  unsub: 0.0807, plus: 0.0907,
  // Rates for the two award years before that, newest first. Used only to estimate a continuing student's balance.
  earlier: [{ unsub: 0.0794, plus: 0.0894 }, { unsub: 0.0808, plus: 0.0908 }],
  // Fees taken out of each payment to the school, October 1, 2026 to September 30, 2027 (Federal Student Aid, May 13, 2026).
  feeUnsub: 0.01057, feePlus: 0.04228,
  // New borrowers in a professional program: 20 U.S.C. 1087e(a)(4). Continuing students: 1087e(a)(8), the earlier limit plus Grad PLUS.
  newYear: 50000, newTotal: 200000, continuingYear: 20500, lifetime: 257500,
  // Tiered Standard Plan, 34 CFR 685.208(c): balance entering repayment below → years.
  tiers: [[25000, 10], [50000, 15], [100000, 20], [Infinity, 25]], tieredMin: 50,
  // Repayment Assistance Plan, 34 CFR 685.209.
  rap: { flat: 120, min: 10, perDependent: 50, match: 50, months: 360 },
  pslfMonths: 120, graceYears: 0.5,
};
const UNSUB = RULES.unsub, PLUS = RULES.plus;

/** Borrow enough, after the fee, to have `cash` in hand. Returns the loan amount, never above `cap`. */
const withFee = (cash, fee, cap = Infinity) => Math.min(cash / (1 - fee), cap);

/** Level monthly payment that clears P in n months. */
function levelPayment(P, annualRate, n) {
  const r = annualRate / 12;
  return r === 0 ? P / n : P * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);
}
const tieredYears = balance => RULES.tiers.find(([below]) => balance < below)[1];

/** RAP base payment for a year's income: $120 up to $10,000, then 1% to 10% of all of it, one point per $10,000. */
function rapAnnual(agi) {
  if (agi <= 10000) return RULES.rap.flat;
  return agi * Math.min(10, Math.ceil(agi / 10000) - 1) / 100;
}
const rapMonthly = (agi, dependents = 0) => Math.max(RULES.rap.min, rapAnnual(agi) / 12 - RULES.rap.perDependent * dependents);

/** Each loan: principal p, rate r, school year y it is paid out (0 is the coming year; earlier years are negative). */
function borrow(inputs, scenario) {
  const { tuition, scholarship, col, status = 'new', done = 1, balance = null } = inputs;
  const cont = status === 'continuing', left = cont ? 3 - done : 3, first = 3 - left;
  // The High Risk scenario loses the scholarship after Year 1, or after the year a continuing student has just finished.
  const need = yr => Math.max(0, tuition - (scenario === 'highrisk' && yr >= Math.max(1, first) ? 0 : scholarship)) + col;
  const loans = [], gaps = [], needs = [];
  const legacy = (cash, rates, y) => {
    const u = withFee(cash, RULES.feeUnsub, RULES.continuingYear), rest = Math.max(0, cash - u * (1 - RULES.feeUnsub));
    if (u > 0) loans.push({ p: u, r: rates.unsub, y });
    if (rest > 0.005) loans.push({ p: withFee(rest, RULES.feePlus), r: rates.plus, y });
  };
  let estimated = false;
  if (cont) {
    if (balance != null) {
      const u = Math.min(balance, RULES.continuingYear * done), k = RULES.earlier.slice(0, done), avg = f => k.reduce((a, b) => a + b[f], 0) / k.length;
      if (u > 0) loans.push({ p: u, r: avg('unsub'), y: 0, had: true }); if (balance > u) loans.push({ p: balance - u, r: avg('plus'), y: 0, had: true });
    } else {
      estimated = true;
      for (let b = done; b >= 1; b--) legacy(Math.max(0, tuition - scholarship) + col, RULES.earlier[b - 1], -b);
      loans.forEach(l => { l.had = true; });
    }
  }
  let used = 0;
  for (let y = 0; y < left; y++) {
    const cash = need(first + y); needs.push(cash);
    if (cont) { legacy(cash, RULES, y); gaps.push(0); continue; }
    const p = withFee(cash, RULES.feeUnsub, Math.min(RULES.newYear, RULES.newTotal - used)); used += p;
    if (p > 0) loans.push({ p, r: RULES.unsub, y });
    const short = cash - p * (1 - RULES.feeUnsub); gaps.push(short > 0.5 ? short : 0);
  }
  return { loans, gaps, needs, left, first, estimated };
}

/** Balance at time t: principal paid out so far plus simple interest. Nothing compounds before repayment starts. */
const balanceAt = (loans, t) => loans.reduce((a, l) => a + (l.y < t || l.had ? l.p * (1 + l.r * (t - l.y)) : 0), 0);

/** Tiered Standard Plan: every loan paid off at its own rate over the years its balance calls for. */
function tiered(groups, total) {
  const years = tieredYears(total), n = years * 12, raw = groups.map(g => levelPayment(g.b, g.r, n)), sum = raw.reduce((a, b) => a + b, 0);
  const lift = sum > 0 && sum < RULES.tieredMin ? RULES.tieredMin / sum : 1;
  const bal = groups.map(g => g.b), points = []; let paid = 0;
  for (let m = 1; m <= n; m++) {
    groups.forEach((g, i) => { const due = bal[i] * (1 + g.r / 12), pay = Math.min(due, raw[i] * lift); bal[i] = due - pay; paid += pay; });
    if (m % 12 === 0) { const left = bal.reduce((a, b) => a + b, 0); points.push(left < 0.5 ? 0 : left); }
  }
  return { monthlyPayment: total > 0 ? sum * lift : 0, years, totalPaid: paid, amountForgiven: 0, points };
}

/** RAP for 120 months at one employer type, then Public Service Loan Forgiveness of what is left. */
function publicService(groups, total, salary, dependents) {
  const pay = rapMonthly(salary, dependents), rate = total > 0 ? groups.reduce((a, g) => a + g.b * g.r, 0) / total : 0, points = [];
  let bal = total, paid = 0, waived = 0, matched = 0, forgiven = 0;
  for (let m = 1; m <= RULES.pslfMonths; m++) {
    const interest = bal * rate / 12, p = Math.min(pay, bal + interest), toPrincipal = Math.max(0, p - interest);
    waived += Math.max(0, interest - p);                                        // interest the payment does not reach is not charged
    const extra = toPrincipal < RULES.rap.match ? Math.max(0, Math.min(RULES.rap.match, p) - toPrincipal) : 0; // principal match
    const cut = Math.min(bal, toPrincipal + extra); matched += Math.max(0, cut - toPrincipal);
    bal -= cut; paid += p;
    if (m % 12 === 0) { if (m === RULES.pslfMonths) { forgiven = bal < 0.5 ? 0 : bal; bal = 0; } points.push(bal < 0.5 ? 0 : bal); }
  }
  return { monthlyPayment: total > 0 ? pay : 0, years: 10, totalPaid: paid, amountForgiven: forgiven, waived, matched, effectiveCost: paid, points };
}

/**
 * inputs: tuition, scholarship, col, pubSalary, privSalary, status 'new' | 'continuing', done (years finished, 1 or 2),
 *         balance (federal balance today, or null to estimate it), dependents, privateRate (a percent, or null), privateYears
 * scenario: 'standard' | 'highrisk' | 'pslf'
 */
function calcScenario(inputs, scenario) {
  const { loans, gaps, needs, left, first, estimated } = borrow(inputs, scenario), start = left + RULES.graceYears;
  const byRate = {}; loans.forEach(l => { byRate[l.r] = (byRate[l.r] || 0) + l.p * (1 + l.r * (start - l.y)); });
  const groups = Object.entries(byRate).map(([r, b]) => ({ r: +r, b })), repayBal = groups.reduce((a, g) => a + g.b, 0);
  const repay = scenario === 'pslf' ? publicService(groups, repayBal, inputs.pubSalary, inputs.dependents || 0) : tiered(groups, repayBal);
  const school = Array.from({ length: left + 1 }, (_, t) => ({ t, v: balanceAt(loans, t) }));
  const timeline = [...school, { t: start, v: repayBal }, ...repay.points.map((v, i) => ({ t: start + i + 1, v }))].map(x => ({ t: x.t, v: Math.round(x.v) }));
  const totalBorrowed = loans.reduce((a, l) => a + l.p, 0), gap = gaps.reduce((a, b) => a + b, 0), had = loans.filter(l => l.had).reduce((a, l) => a + l.p, 0);
  let priv = null;
  if (gap > 0 && inputs.privateRate != null) {
    const r = inputs.privateRate / 100, years = inputs.privateYears || 10, bal = gaps.reduce((a, g, y) => a + g * (1 + r * (start - y)), 0), m = levelPayment(bal, r, years * 12);
    priv = { balance: bal, monthlyPayment: m, years, totalPaid: m * years * 12 };
  }
  const monthlyAll = repay.monthlyPayment + (priv ? priv.monthlyPayment : 0), salary = scenario === 'pslf' ? inputs.pubSalary : inputs.privSalary;
  return { ...repay, timeline, needs, gaps, gap, left, first, estimated, startBal: balanceAt(loans, 0), had, gradBal: balanceAt(loans, left), repayBal, totalBorrowed,
    totalInterest: Math.max(0, repay.totalPaid - totalBorrowed), private: priv, monthlyAll, dti: salary > 0 ? monthlyAll * 12 / salary * 100 : null };
}

return { getCol, RULES, UNSUB, PLUS, levelPayment, tieredYears, rapAnnual, rapMonthly, balanceAt, calcScenario };
});
