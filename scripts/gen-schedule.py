# 대한항공·아시아나 편명→구간 자료 만들기
# 사용: git clone --depth 1 https://github.com/vradarserver/standing-data ../standing-data
#       python3 scripts/gen-schedule.py 2026-12-01 ../standing-data
import csv, glob, json, re, sys
base=sys.argv[2] if len(sys.argv)>2 else '../standing-data'
icao={}
for f in glob.glob(base+'/airports/schema-01/*/*.csv'):
    with open(f, encoding='utf-8-sig') as fh:
        for r in csv.DictReader(fh):
            if r['ICAO'] and r['IATA']: icao[r['ICAO']]=r['IATA']
# 앱 공항 목록에 있는 IATA
known=set()
for p in ['./src/airports.js','./src/airports-world.js']:
    for m in re.finditer(r'(?m)^([A-Z]{3})\|', open(p).read()): known.add(m.group(1))
out={}
miss=set(); total=0
for code, f in [('KE','K/KAL-all.csv'),('OZ','A/AAR-all.csv')]:
    rows={}
    with open(f"{base}/routes/schema-01/{f}", encoding='utf-8-sig') as fh:
        for r in csv.DictReader(fh):
            if not r['Number'].isdigit(): continue
            n=int(r['Number'])
            if n<=0 or n>9999: continue
            aps=[icao.get(a) for a in r['AirportCodes'].split('-')]
            if not all(aps) or len(aps)<2: miss.add(r['AirportCodes']); continue
            rows[n]='-'.join(aps)
            for a in aps:
                if a not in known: miss.add(a)
    out[code]=rows; total+=len(rows)
print(total, 'routes; unknown airports:', sorted(x for x in miss if len(x)==3)[:40], len(miss), file=sys.stderr)
# 압축: "번호:ICN-NRT,..." 
lines=[]
for code, rows in out.items():
    lines.append(f"{code}|" + ','.join(f"{n}:{r}" for n,r in sorted(rows.items())))
date=sys.argv[1] if len(sys.argv)>1 else ''
js = "// 대한항공·아시아나 편명 → 구간 (vradarserver/standing-data 노선 자료, CC0)\n// 콜사인 번호 = 편명 번호. 경유편은 ICN-NRT-HNL처럼 이어서. 생성: scripts/gen-schedule.py\n"
js += f"export const SCHEDULE_DATE = '{date}';\n"
js += "export const SCHEDULE_RAW = " + json.dumps('\n'.join(lines)) + ";\n"
open('./src/schedule-data.js','w').write(js)
print(len(js), 'bytes', file=sys.stderr)
