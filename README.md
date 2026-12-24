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

Repository layout

/
├── index.html                    # Landing page (built)
├── map/                          # Interactive map (built)
├── schools/, rankings/, medians/, guides/, finder/,
│   scholarship-estimator/, debt-planner/, about.html,
│   methodology.html, estimator-methodology.html, sources.html,
│   contact.html, 404.html, export.html, modeler.html,
│   scholarship-estimator.html   # Built pages
├── docket/                       # Edited by hand; keeps its own design
├── _src/                         # What built pages are made from
│   ├── pages/                    #   text of the tools and story pages
│   ├── guides/                   #   one file per guide
│   ├── meta.json                 #   titles, descriptions, structured data, by address
│   ├── release.json              #   which year is which
│   └── geo/                      #   state outlines, school positions, terrain
├── assets/                       # al.css, page styles, scripts, fonts
├── data/                         # Source-derived JSON datasets
│   └── panels/                   #   one file per school for the map (built)
├── reports/                      # Downloadable school reports
├── scripts/                      # build-site.js, checks, and data scripts
│   └── lib/render/               #   page templates (profile.js is the school template)
└── sitemap.xml                   # Search-engine discovery

Changing a page

Never edit a built page directly; the next build would undo it. Change its source, then:

* node scripts/build-site.js — writes every built page (about two seconds). --only=schools, directory, rankings, medians, home, map or pages builds one group; --dry-run lists what would change
* node scripts/check-site.js — checks links, headings, structured data, and every profile against the data
* node scripts/build-sitemap.js — regenerates sitemap.xml; run last, before deploying

To preview, serve the folder with any local web server (for example: npx serve) and open the address it prints. Opening the files directly will not work, because addresses start with /.

To add a guide, copy _src/guides/application-fee-waivers.html to a new file named after the address you want, edit its first line and text, and build. The guides page updates itself.

To change the top bar, menu or footer, edit scripts/lib/render/layout.js. Colors, type and motion are set at the top of assets/al.css.

Yearly ABA 509 update (run in order; safe to re-run)

* Edit _src/release.json: year, prev, academicYear, tuitionYear, released. Change employmentClass, barClass and usnews only when that data changes
* python scripts/convert-aba509-xlsx.py "<folder with the ABA's four 509 spreadsheets>" <year> — writes data/raw/aba509-<year>.json
* node scripts/update-aba-data.js — saves last year's figures, then updates everything in data/. Read the notes it prints
* Update the years in _src/meta.json (titles and descriptions)
* node scripts/build-site.js, then check-site.js, then build-sitemap.js

Yearly ABA employment update

* Edit employmentClass in _src/release.json
* python scripts/convert-employment-xlsx.py "<the ABA's Employment Summary spreadsheet>" <class year> — writes data/raw/employment-<year>.json
* node scripts/update-jobs-data.js --dry-run, then without --dry-run — puts the ABA's counts of full-time, long-term jobs and bar-required jobs into data/master.json. It stops if a school or a graduate total does not match
* node scripts/build-site.js, then check-site.js, then build-sitemap.js

Federal loan rules (each July 1, or when a court changes them)

* Edit RULES at the top of assets/js/debt-core.js, including asOf, then build. The planner, its explanation and the landing example all read from it. Sources and wording are in scripts/lib/render/debt-rules.js

If a school is added or moves, also run scripts/geography/build-geography.mjs and scripts/geography/build-map-geography.mjs (instructions are at the top of each file) and add the school to data/school-keys.json, data/debt-schools.json and _src/directory-letters.json.

Rankings update: update-2026-rankings.js, then patch-master-rankings.js, then build-site.js.

⸻

Atlas Legis is an independent project, unaffiliated with the ABA, any law school, or U.S. News. Its data is provided for informational purposes only.