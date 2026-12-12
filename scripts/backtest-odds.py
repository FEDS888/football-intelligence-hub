"""Join football-data.co.uk historical odds to the backtest fixtures (accuracy yardstick only).
Usage: python scripts/backtest-odds.py <bt.json> <out.json> <E0 2023-24.csv> <E0 2024-25.csv> <E0 2025-26.csv>"""
import sys, json, pandas as pd, numpy as np
D=json.load(open(sys.argv[1]))
files=dict(zip(["2023-24","2024-25","2025-26"], sys.argv[3:6]))
alias={"Man United":"Man Utd","Tottenham":"Spurs","Nott'm Forest":"Nott'm Forest","Sheffield United":"Sheffield Utd","Newcastle":"Newcastle","Wolves":"Wolves"}
out={}; miss=0
for s,fn in files.items():
    d=pd.read_csv(fn).copy(); names={t["id"]:t["name"] for t in D[s]["teams"]}
    d["date"]=pd.to_datetime(d.Date,dayfirst=True).dt.strftime("%Y-%m-%d")
    idx={(r.date,alias.get(r.HomeTeam,r.HomeTeam),alias.get(r.AwayTeam,r.AwayTeam)):r for r in d.itertuples()}
    for f in D[s]["fixtures"]:
        k=(f["kickoff"][:10],names[f["home"]],names[f["away"]])
        r=idx.get(k)
        if r is None:
            # kickoff date may differ by a day (UTC)
            for dd in [-1,1]:
                k2=((pd.Timestamp(k[0])+pd.Timedelta(days=dd)).strftime("%Y-%m-%d"),k[1],k[2]); r=idx.get(k2)
                if r is not None: break
        if r is None: miss+=1; continue
        def p(h,dr,a):
            v=np.array([1/h,1/dr,1/a]); return list(v/v.sum()) if np.all(np.isfinite(v)) else None
        out[f"{s}:{f['id']}"]={"open":p(r.PSH,r.PSD,r.PSA),"close":p(r.PSCH,r.PSCD,r.PSCA),"avgOpen":p(r.AvgH,r.AvgD,r.AvgA)}
print("matched",len(out),"missing",miss)
json.dump(out,open(sys.argv[2],"w"))
