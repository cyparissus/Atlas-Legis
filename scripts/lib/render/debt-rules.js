/**
 * debt-rules.js: the "rules behind the numbers" section of the Debt Planner.
 * Figures come from RULES in assets/js/debt-core.js and the worked example is
 * calculated by the same code the planner runs. Law and sources read December 24, 2026.
 */
const usd = n => '$' + Math.round(n).toLocaleString('en-US'), pct = (r, d = 2) => (r * 100).toFixed(d) + '%';
const ext = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const cfr = (s, t) => ext(`https://www.ecfr.gov/current/title-34/section-${s}`, t || `34 CFR ${s}`);

module.exports = D => {
  const R = D.RULES, ex = { tuition: 60000, scholarship: 10000, col: 20000, pubSalary: 55000, privSalary: 85000 };
  const a = D.calcScenario(ex, 'standard'), p = D.calcScenario(ex, 'pslf'), cash = R.newYear * (1 - R.feeUnsub);
  return `<section class="wrap rules" aria-labelledby="rules-h">
<div class="sec split"><div class="side"><h2 class="sec-h" id="rules-h">The rules behind the numbers</h2><p class="fine">Checked against the statute, the current regulations and Federal Student Aid notices on ${R.asOf}.</p></div><div>
<table class="tbl rules-t"><caption class="vh">Federal borrowing rules for new and continuing law students</caption><thead><tr><th scope="col"></th><th scope="col">New student</th><th scope="col">Already borrowing</th></tr></thead><tbody>
<tr><th scope="row">Who this is</th><td>Your first federal loan for this J.D. was or will be made on or after July 1, 2026.</td><td>You were enrolled in this J.D. on June 30, 2026 and already had a federal loan for it.</td></tr>
<tr><th scope="row">Unsubsidized loans</th><td>${usd(R.newYear)} a year, ${usd(R.newTotal)} in total</td><td>${usd(R.continuingYear)} a year</td></tr>
<tr><th scope="row">Grad PLUS loans</th><td>None</td><td>Up to the school's cost of attendance, less other aid</td></tr>
<tr><th scope="row">How long that lasts</th><td>The whole degree</td><td>The shorter of three academic years or the time left in your program. Withdrawing ends it.</td></tr>
<tr><th scope="row">${R.year} rate</th><td>${pct(R.unsub)}</td><td>${pct(R.unsub)} unsubsidized, ${pct(R.plus)} Grad PLUS</td></tr>
<tr><th scope="row">Fee taken from each loan</th><td>${pct(R.feeUnsub, 3)}</td><td>${pct(R.feeUnsub, 3)} unsubsidized, ${pct(R.feePlus, 3)} Grad PLUS</td></tr>
</tbody></table>
<p class="fine">Limits are for full-time study and are reduced for part-time students. A separate lifetime limit of ${usd(R.lifetime)} covers a new student's undergraduate and graduate federal loans together, and the planner does not track it.</p>
<div class="prose rules-p">
<h3>Repayment</h3>
<p><strong>Tiered Standard Plan.</strong> Fixed payments. The balance entering repayment sets the length: under $25,000, 10 years; under $50,000, 15; under $100,000, 20; $100,000 or more, 25. The Standard and High Risk scenarios use it.</p>
<p><strong>Repayment Assistance Plan (RAP).</strong> The payment is a share of adjusted gross income, from 1% above $10,000 to 10% above $100,000, less $50 a month for each dependent and never under $${R.rap.min}. Interest the payment does not cover is not charged, and the government adds up to $50 a month toward principal when the payment lowers it by less than that. The Public Interest scenario uses it.</p>
<p><strong>Public Service Loan Forgiveness (PSLF).</strong> The remaining federal balance is forgiven after 120 qualifying payments while working full time for a government or 501(c)(3) employer. The regulation names RAP as a qualifying plan. Tiered Standard payments count only if they are at least as large as a 10-year standard payment. Private loans are never forgiven under PSLF. Since July 1, 2026, an employer the Department finds to have a substantial illegal purpose stops qualifying.</p>
<p>Loans made before July 1, 2026 may still have access to older repayment plans. The planner does not model those, so a continuing student should compare them with their loan servicer.</p>
<h3>One example, worked through</h3>
<p>A new student pays ${usd(ex.tuition)} tuition with a ${usd(ex.scholarship)} scholarship and ${usd(ex.col)} living costs, so needs ${usd(a.needs[0])} a year. A ${usd(R.newYear)} loan pays out ${usd(cash)} after the fee, which leaves <strong>${usd(a.gaps[0])} a year, ${usd(a.gap)} in all, that federal loans do not cover</strong>. Simple interest at ${pct(R.unsub)} brings the balance to ${usd(a.gradBal)} at graduation and ${usd(a.repayBal)} when repayment starts six months later. Over ${a.years} years that is ${usd(a.monthlyPayment)} a month. On RAP with a ${usd(ex.pubSalary)} public interest salary, the payment is 5% of income, ${usd(p.monthlyPayment)} a month, or ${usd(p.totalPaid)} over ten years, and ${usd(p.amountForgiven)} is forgiven.</p>
<h3>Open court cases</h3>
<p>Several lawsuits challenge parts of the Department's rule. On June 24, 2026 a federal court in Washington, D.C. paused part of the rule's definition of a professional degree, and declined to block the loan limits themselves. The statute sets the ${usd(R.newYear)} limit and the definition it relies on lists law, so the planner's figures for law students are not affected. That decision was not final, and later rulings could change the rules.</p>
</div>
<details class="more"><summary>Sources</summary><ul class="src-l">
<li>Borrowing limits and who keeps the earlier ones: ${ext('https://www.law.cornell.edu/uscode/text/20/1087e', '20 U.S.C. 1087e(a)')}, ${cfr('685.200')}, ${cfr('685.203')}</li>
<li>Rates: ${ext('https://fsapartners.ed.gov/knowledge-center/library/electronic-announcements/2026-06-04/interest-rates-federal-direct-loans-first-disbursed-between-july-1-2026-and-june-30-2027', 'Federal Student Aid, June 4, 2026')}</li>
<li>Loan fees: ${ext('https://fsapartners.ed.gov/knowledge-center/library/electronic-announcements/2026-05-13/fy27-sequester-required-changes-title-iv-student-aid-programs', 'Federal Student Aid, May 13, 2026')}</li>
<li>Interest and the six-month grace period: ${cfr('685.202')}, ${cfr('685.207')}</li>
<li>Repayment plans: ${cfr('685.208', '34 CFR 685.208 (Tiered Standard)')}, ${cfr('685.209', '34 CFR 685.209 (RAP)')}</li>
<li>Public Service Loan Forgiveness: ${cfr('685.219')}</li>
<li>The final rule: ${ext('https://www.federalregister.gov/documents/2026/05/01/2026-08556/reimagining-and-improving-student-education-federal-student-loan-program-final-regulations', 'Federal Register, May 1, 2026')}</li>
<li>The June 24, 2026 decision: ${ext('https://www.govinfo.gov/content/pkg/USCOURTS-dcd-1_26-cv-01941/pdf/USCOURTS-dcd-1_26-cv-01941-0.pdf', 'U.S. District Court for the District of Columbia (PDF)')}</li>
</ul></details>
</div></div></section>`;
};
