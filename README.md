Atlas Legis

Atlas Legis is a free, independent law-school research platform for prospective students. It turns public ABA disclosures into a map, school profiles, comparisons, rankings, and planning tools—without reputation surveys or paywalled data.

Live at atlaslegis.com

What it includes

* Landing page — A scroll-driven tour in which the same 197 dots move from the map into each tool.
* Interactive map (/map/) — Search, filter by region or numbers, color pins by tier, median LSAT, median GPA or your own standing, read a school in a side panel, and compare up to three.
* School profiles — 197 data-rich pages at /schools/<slug>/, covering admissions ranges, employment outcomes, bar passage, tuition, scholarships, cost of attendance, historical admissions trends, and downloadable reports.
* Rankings — Sortable, filterable views for bar passage, BigLaw placement, federal clerkships, and scholarship data. They use disclosed data rather than reputation surveys.
* Where Do I Stand? — An LSAT/GPA positioning tool.
* Scholarship Estimator — Estimates merit-scholarship ranges from each school’s disclosed 509 grant-distribution data, with net-cost context and confidence indicators.
* Debt Planner — Models borrowing and repayment under the federal rules in force since July 1, 2026, for new and continuing borrowers, in standard, scholarship-loss, and public-interest/PSLF scenarios; it includes school-specific tuition autofill and shareable URLs.
* Guides — Plain-language admissions resources, beginning with application-fee waivers.

Data and methodology

Atlas Legis is built primarily from official, public ABA required disclosures:

* ABA Standard 509 reports: admissions, enrollment, tuition, scholarships, and bar-passage data
* ABA employment summaries: Class of 2025 employment outcomes
* Federal loan rates, fees, limits and repayment plans: U.S. Department of Education notices and regulations, listed on the planner page

Employment percentages are calculated from disclosed raw counts, using total graduates—including graduates of unknown status—as the denominator. The project does not use reputation surveys, subjective composite scores, or third-party estimated employment outcomes.

See the site’s sources and methodology pages for additional detail.

Built with

* Vanilla HTML, CSS, and JavaScript—no framework or bundler. Pages are written out by one Node script with no dependencies
* Static JSON datasets in /data/
* The map is drawn on canvas by the site's own code. When someone zooms in, MapLibre GL (self-hosted, BSD) adds streets from OpenFreeMap, using OpenMapTiles and OpenStreetMap data. Charts are SVG and canvas
* GitHub Pages with the custom domain atlaslegis.com
* Google Analytics
* Instrument Serif and DM Sans (self-hosted, SIL Open Font License)

⸻

Atlas Legis is an independent project, unaffiliated with the ABA, any law school, or U.S. News. Its data is provided for informational purposes only.