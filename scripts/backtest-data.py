"""Export seasons from vaastav/Fantasy-Premier-League for scripts/backtest.ts (fixtures, team xG, per-player starts).

Usage: python scripts/backtest-data.py <path to vaastav/Fantasy-Premier-League/data> <out.json>
Priors for each season come from scripts/build-priors.py run on the season before, exactly as live.
"""
import sys, os, json, subprocess, pandas as pd, numpy as np
root, outPath = sys.argv[1], sys.argv[2]
here = os.path.dirname(os.path.abspath(__file__))
out={}
for s in ["2021-22","2022-23","2023-24","2024-25","2025-26"]:
    f=pd.read_csv(f"{root}/{s}/fixtures.csv"); t=pd.read_csv(f"{root}/{s}/teams.csv")
    g=pd.read_csv(f"{root}/{s}/gws/merged_gw.csv",encoding="latin-1")
    if "defensive_contribution" not in g: g["defensive_contribution"]=0
    if "starts" not in g: g["starts"]=(g.minutes>=60).astype(int)  # 2021-22 has no starts column (history only)
    hasXg = "expected_goals" in g
    if not hasXg: g["expected_goals"]=0.0; g["expected_assists"]=0.0
    names=dict(zip(t.id,t.name)); tid={v:k for k,v in names.items()}
    xg=g.groupby(["fixture","was_home"]).expected_goals.sum().unstack()
    f=f[f.finished==True]
    fx=[dict(id=int(r.id),event=int(r.event),kickoff=r.kickoff_time,home=int(r.team_h),away=int(r.team_a),hs=int(r.team_h_score),**{"as":int(r.team_a_score)},
             xgH=float(xg[True].get(r.id,np.nan)) if hasXg and r.id in xg.index else None, xgA=float(xg[False].get(r.id,np.nan)) if hasXg and r.id in xg.index else None) for r in f.itertuples()]
    pos={"GK":1,"GKP":1,"DEF":2,"MID":3,"FWD":4,"AM":3}
    fh=dict(zip(f.id,f.team_h)); fa=dict(zip(f.id,f.team_a))
    g["teamId"]=[fh.get(x,0) if h else fa.get(x,0) for x,h in zip(g.fixture,g.was_home)]
    rows=g[g.fixture.isin(set(f.id))][["element","fixture","teamId","position","minutes","starts","expected_goals","expected_assists","defensive_contribution","kickoff_time","value"]]
    pr=[[int(r.element),int(r.fixture),int(r.teamId) if r.teamId==r.teamId else 0,pos.get(r.position,3),int(r.minutes),int(r.starts),float(r.expected_goals),float(r.expected_assists),float(r.defensive_contribution),r.kickoff_time,int(r.value)] for r in rows.itertuples()]
    prev={"2021-22":"2020-21","2022-23":"2021-22","2023-24":"2022-23","2024-25":"2023-24","2025-26":"2024-25"}[s]
    src=subprocess.run(["python3",os.path.join(here, "build-priors.py"),root,prev],capture_output=True,text=True).stdout
    out[s]=dict(teams=[dict(id=int(k),name=v) for k,v in names.items()],fixtures=fx,rows=pr,priorSrc=src)
    print(s,len(fx),len(pr),len(src))
json.dump(out,open(outPath,"w"))
