import csv, json

TARGETS = ["CHN","IND","USA","IDN","BRA"]
START, END = 1960, 2023

raw = {c: {} for c in TARGETS}
names = {}
with open('/root/country-population-time-series.csv') as f:
    for r in csv.DictReader(f):
        code = r['Country Code']
        if code in TARGETS:
            raw[code][int(r['Year'])] = int(r['Value'])
            names[code] = r['Country Name']

out = {}
for code in TARGETS:
    anchors = sorted(raw[code].items())
    years = [y for y, _ in anchors]
    first, last = years[0], years[-1]
    series = []
    for y in range(START, END + 1):
        if y in raw[code]:
            series.append({"y": y, "v": raw[code][y], "k": "obs"})
        elif y < first:
            series.append({"y": y, "v": None, "k": "none"})
        elif y > last:
            series.append({"y": y, "v": raw[code][last], "k": "carry", "src": last})
        else:
            lo = max(a for a in years if a < y)
            hi = min(a for a in years if a > y)
            vlo, vhi = raw[code][lo], raw[code][hi]
            v = vlo + (vhi - vlo) * (y - lo) / (hi - lo)
            series.append({"y": y, "v": round(v), "k": "interp"})
    out[code] = {
        "name": names[code],
        "code": code,
        "firstObs": first,
        "lastObs": last,
        "nObs": len(anchors),
        "obsYears": years,
        "series": series,
    }

with open('data.json', 'w') as f:
    json.dump(out, f, separators=(',', ':'))

# summary
print("code  nObs  first  last   1960        2023        2023kind")
for c in TARGETS:
    d = out[c]
    v60 = d['series'][0]['v']; k60 = d['series'][0]['k']
    v23 = d['series'][-1]['v']; k23 = d['series'][-1]['k']
    print(f"{c}   {d['nObs']:>3}  {d['firstObs']}  {d['lastObs']}  "
          f"{(str(v60) if v60 else 'no data'):>11}({k60:5}) {v23:>11}({k23})")
allv = [p['v'] for d in out.values() for p in d['series'] if p['v']]
print("\nmax value:", max(allv))
import os; print("data.json bytes:", os.path.getsize('data.json'))
