/** Pages under schools/ that have no figures in the data files. */
const { terrain } = require('./terrain.js');
const { breadcrumbLd } = require('./layout.js');
module.exports = () => {
  const slug = 'the-judge-advocate-generals-school-us-army', name = "The Judge Advocate General's School, US Army";
  return [{
    slug, name, place: 'Charlottesville, VA', report: `/reports/${slug}.pdf`, og: false,
    title: `${name} — Admissions, Employment & Scholarships | Atlas Legis`,
    description: `${name}, is in Charlottesville, VA. Atlas Legis links to its ABA 509 report; the filing has no first-year admissions figures.`,
    ld: [breadcrumbLd([['Home', '/'], ['Schools', '/schools/'], [name, `/schools/${slug}/`]])],
    art: terrain([700, 190, 230, 120], { k: 1 }),
    heading: 'No figures to show',
    html: `<p class="big">There are no first-year LSAT, GPA, tuition or employment figures on record for this school.</p>
<p>The profile pages on Atlas Legis are built from the figures law schools report to the ABA. This school's record holds no first-year class, so there is no range, trend or outcome to draw. The report it filed is linked above.</p>
<p><a href="/schools/">Browse the 197 schools with full profiles</a></p>`,
  }];
};
