"""
convert-employment-xlsx.py: turns the ABA's yearly Employment Summary workbook into
data/raw/employment-<class>.json, keyed by the ABA's school name.

    python scripts/convert-employment-xlsx.py Employment_Summary_2025.xlsx 2025

Then run: node scripts/update-jobs-data.js

Only the columns the site takes straight from the ABA are kept:
  graduates    Total_GraduatesTotal
  barFTLT      Employed_BarAdmissionRequiredFTLT, full-time, long-term jobs requiring bar admission
  barFundedFTLT  the part of barFTLT paid for by the school or its university
  allFTLT      Total_FTLT, every full-time, long-term job
  seeking      UnEmployedSeekingTotal
"""
import json
import os
import sys

import openpyxl

book, year = sys.argv[1], int(sys.argv[2])
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COLS = {'graduates': 'Total_GraduatesTotal', 'barFTLT': 'Employed_BarAdmissionRequiredFTLT',
        'barFundedFTLT': 'Funded_BarPassgeFullTimeLongTerm', 'allFTLT': 'Total_FTLT', 'seeking': 'UnEmployedSeekingTotal'}

rows = openpyxl.load_workbook(book, read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True)
head = [str(h).strip() if h is not None else '' for h in next(rows)]
missing = [c for c in COLS.values() if c not in head]
if missing:
    raise SystemExit('columns not in the workbook: ' + ', '.join(missing))
at = {k: head.index(c) for k, c in COLS.items()}
name = head.index('SchoolName')

schools = {}
for r in rows:
    if not r[name] or not isinstance(r[at['graduates']], (int, float)):
        continue
    d = {k: int(r[i]) if isinstance(r[i], (int, float)) else None for k, i in at.items()}
    if d['barFTLT'] is None or not d['barFTLT'] <= d['allFTLT'] <= d['graduates']:
        raise SystemExit(f'{r[name]}: counts do not add up: {d}')
    if (d['barFundedFTLT'] or 0) > d['barFTLT']:
        raise SystemExit(f'{r[name]}: more funded jobs than jobs: {d}')
    schools[str(r[name]).strip()] = d

out = os.path.join(ROOT, 'data', 'raw', f'employment-{year}.json')
with open(out, 'w', encoding='utf8', newline='\n') as f:
    json.dump({'classOf': year, 'source': f'ABA Employment Summary, class of {year}', 'schools': schools}, f, ensure_ascii=False, indent=0)
    f.write('\n')
print(f'{len(schools)} schools written to {out}')
