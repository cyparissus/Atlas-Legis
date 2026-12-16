"""
convert-aba509-xlsx.py: turns the ABA's yearly 509 spreadsheet downloads into a
single JSON file, data/raw/aba509-<year>.json, keyed by the ABA's school name.

The ABA publishes four workbooks per year (First Year Class, Grants and
Scholarships, Tuitions and Fees, The Basics). Give the folder that holds them:

    python scripts/convert-aba509-xlsx.py "C:/path/to/New ABA Spreadsheets" 2026

Values are normalised: "$1,234" -> 1234, "N/A" / "*" / "" -> null, numbers kept as
numbers. Only the fields the site uses are kept, plus the raw strings for
deadlines and fees.
"""
import json
import os
import re
import sys

import openpyxl

folder, year = sys.argv[1], int(sys.argv[2])
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'raw', f'aba509-{year}.json')


def find(prefix):
    for f in os.listdir(folder):
        if f.lower().startswith(prefix.lower()) and f.endswith('.xlsx'):
            return os.path.join(folder, f)
    raise SystemExit(f'no workbook starting with {prefix!r} in {folder}')


def rows(prefix):
    ws = openpyxl.load_workbook(find(prefix), read_only=True, data_only=True).worksheets[0]
    it = ws.iter_rows(values_only=True)
    head = [str(h).strip() if h is not None else '' for h in next(it)]
    out = {}
    for r in it:
        rec = dict(zip(head, r))
        name, yr = rec.get('SchoolName'), rec.get('SchoolYear')
        # Footnote rows have a long sentence in SchoolName and no year.
        if not name or yr is None:
            continue
        out[str(name).strip()] = rec
    return out


def num(v):
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return v
    s = str(v).strip().replace('$', '').replace(',', '').replace('%', '').rstrip('`')
    if s in ('', 'N/A', '*', '-', 'NA'):
        return None
    try:
        f = float(s)
    except ValueError:
        return None
    return int(f) if f.is_integer() else f


def txt(v):
    if v is None:
        return None
    s = str(v).strip().rstrip('`').strip()
    return s or None


fy = rows('First_Year_Class')
gr = rows('Grants_and_Scholarships')
tu = rows('Tuitions_and_Fees')
ba = rows('The_Basics')

schools = {}
for name in sorted(set(fy) | set(gr) | set(tu) | set(ba)):
    f, g, t, b = fy.get(name, {}), gr.get(name, {}), tu.get(name, {}), ba.get(name, {})
    fee_raw = txt(b.get('AppFee'))
    schools[name] = {
        'present': {'firstYear': bool(f), 'grants': bool(g), 'tuition': bool(t), 'basics': bool(b)},
        'admissions': {
            'applications': num(f.get('Applications')),
            'offers': num(f.get('Offers')),
            'acceptRate': num(f.get('AcceptanceRate')),
            'enrollees': num(f.get('Enrollees')),
            'otherEnrollees': num(f.get('OtherFirstYearEnrollees')),
            'classSize': num(f.get('TotalEnrollees')),
            'ftClass': num(f.get('FTEnrollees')),
            'ptClass': num(f.get('PTEnrollees')),
            'lsat': {'p25': num(f.get('All25thPercentileLSAT')), 'p50': num(f.get('All50thPercentileLSAT')), 'p75': num(f.get('All75thPercentileLSAT'))},
            'gpa': {'p25': num(f.get('All25thPercentileUGPA')), 'p50': num(f.get('All50thPercentileUGPA')), 'p75': num(f.get('All75thPercentileUGPA'))},
            'lsatFT': {'p25': num(f.get('FT25thPercentileLSAT')), 'p50': num(f.get('FT50thPercentileLSAT')), 'p75': num(f.get('FT75thPercentileLSAT'))},
            'gpaFT': {'p25': num(f.get('FT25thPercentileUGPA')), 'p50': num(f.get('FT50thPercentileUGPA')), 'p75': num(f.get('FT75thPercentileUGPA'))},
        },
        'grants': {
            'ftStudents': num(g.get('Total Number # of Students FT #')),
            'ftReceiving': num(g.get('Total Number # of Recieving Grants FT #')),
            'ftPercentReceiving': num(g.get('Total Percentage # of Recieving Grants FT %')),
            'tiersCount': {
                'lessThanHalf': num(g.get('Less than half tuition FT Number #')),
                'halfToFull': num(g.get('Half to full tuition FT Number #')),
                'full': num(g.get('Full tuition FT Number #')),
                'moreThanFull': num(g.get('More than full tuition FT Number #')),
            },
            'tiersPct': {
                'lessThanHalf': num(g.get('Less than half tuition FT Percentage %')),
                'halfToFull': num(g.get('Half to full tuition FT Percentage %')),
                'full': num(g.get('Full tuition FT Percentage %')),
                'moreThanFull': num(g.get('More than full tuition FT Percentage %')),
            },
            'amountsFT': {'p25': num(g.get('FT 25th percentile grant amount')), 'p50': num(g.get('FT 50th percentile grant amount')), 'p75': num(g.get('FT 75th percentile grant amount'))},
            'amountsPT': {'p25': num(g.get('PT 25th percentile grant amount')), 'p50': num(g.get('PT 50th percentile grant amount')), 'p75': num(g.get('PT 75th percentile grant amount'))},
        },
        'tuition': {
            'ftResident': num(t.get('FT_Resident_Annual')),
            'ftNonResident': num(t.get('FT_NonResident_Annual')),
            'ptResident': num(t.get('PT_Resident_Annual')),
            'ptNonResident': num(t.get('PT_NonResident_Annual')),
            'ftResidentPerCredit': num(t.get('FT_Resident_Credit')),
            'ftNonResidentPerCredit': num(t.get('FT_NonResident_Credit')),
            'ftResidentFees': num(t.get('FTRS_AnnualFees')),
            'ftNonResidentFees': num(t.get('FTNRS_AnnualFees')),
            'livingOffCampus': num(t.get('Living_Off_Campus')),
            'livingOnCampus': num(t.get('Living_On_Campus')),
            'livingAtHome': num(t.get('Living_At_Home')),
        },
        'conditional': {
            'offers': txt(t.get('OfferCondtlScholarships')),
            'entering': num(t.get('EnteringScholarships_25_26')),
            'reduced': num(t.get('ReducedScholarships_25_26')),
            'entering2425': num(t.get('EnteringScholarships_24_25')),
            'reduced2425': num(t.get('ReducedScholarships_24_25')),
        },
        'basics': {
            'type': txt(b.get('SchoolType')),
            'appDeadline': txt(b.get('AppDeadline')),
            'appFeeRaw': fee_raw,
            'appFee': 0 if fee_raw and re.search(r'no fee', fee_raw, re.I) else num(fee_raw),
            'finAidDeadline': txt(b.get('FinancialAidDeadline')),
            'term': txt(b.get('Term')),
            'beginningMonth': txt(b.get('BeginningMonth')),
            'confersMonth': txt(b.get('ConfersMonth')),
            'creditHours': num(b.get('RequiredCreditHours')),
        },
    }

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w', encoding='utf-8') as fh:
    json.dump({'year': year, 'source': 'ABA Standard 509 Information Reports, ' + str(year) + ' spreadsheet downloads', 'schools': schools}, fh, indent=1, ensure_ascii=False)
print(f'wrote {len(schools)} schools to {OUT}')
missing = {k: [n for n, s in schools.items() if not s['present'][k]] for k in ('firstYear', 'grants', 'tuition', 'basics')}
for k, v in missing.items():
    if v:
        print(f'  missing from {k}: {v}')
