"""European matches of English clubs from openfootball/champions-league (CC0), for scripts/backtest-features.ts.
Usage: python scripts/backtest-europe.py <path to openfootball/champions-league> <out euro.json>
Note: 2025-26 has Champions League only (Europa / Conference League phases not in the dataset yet)."""
import sys, re, json, glob, os, datetime as dt
root=sys.argv[1]
NAMES={"Arsenal FC":"Arsenal","Liverpool FC":"Liverpool","Manchester City FC":"Man City","Manchester United FC":"Man Utd",
 "Tottenham Hotspur FC":"Spurs","Chelsea FC":"Chelsea","Newcastle United FC":"Newcastle","Aston Villa FC":"Aston Villa",
 "West Ham United FC":"West Ham","Brighton & Hove Albion FC":"Brighton","Nottingham Forest FC":"Nott'm Forest",
 "Crystal Palace FC":"Crystal Palace","Leicester City FC":"Leicester","Wolverhampton Wanderers FC":"Wolves","Everton FC":"Everton"}
NAMES.update({k[:-3]:v for k,v in list(NAMES.items())})
MON={m:i for i,m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(),1)}
out={}; unknown=set()
for season in ["2022-23","2023-24","2024-25","2025-26"]:
    ev={}
    for fn in sorted(glob.glob(f"{root}/{season}/*.txt")):
        comp=os.path.basename(fn)[:-4]; year=None; date=None
        for line in open(fn,encoding="utf8"):
            m=re.match(r"\s*\w{3} (\w{3}) (\d{1,2})(?: (\d{4}))?\s*$",line)
            if m:
                if m.group(3): year=int(m.group(3))
                mo=MON[m.group(1)]
                # season crosses new year: months Jan-Jun belong to second year if no explicit year
                if not m.group(3) and year and mo<7 and date and date.month>=7: year+=1
                date=dt.date(year,mo,int(m.group(2))); continue
            if " v " in line and date and re.search(r"\d+-\d+",line) or (" v " in line and date):
                body=re.sub(r"^\s*(\d{1,2}:\d{2})?\s*","",line)
                mm=re.match(r"(.+?)\s+v\s+(.+?)\s{2,}",body+"  ")
                if not mm: continue
                for i,side in enumerate([mm.group(1),mm.group(2)]):
                    if side.strip().endswith("(ENG)"):
                        nm=side.strip()[:-5].strip()
                        if nm in NAMES: ev.setdefault(NAMES[nm],[]).append([date.isoformat(),comp,"home" if i==0 else "away"])
                        else: unknown.add(nm)
    out[season]={k:sorted(v) for k,v in ev.items()}
    print(season,{k:len(v) for k,v in out[season].items()})
print("unknown ENG names:",unknown)
json.dump(out,open(sys.argv[2],"w"))
