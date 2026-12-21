import pandas as pd,numpy as np,glob,sys,warnings;warnings.filterwarnings('ignore')
A=[]
for f in sorted(glob.glob((sys.argv[1] if len(sys.argv)>1 else '.')+'/*-????.csv')):
    try:x=pd.read_csv(f,encoding='utf-8-sig',on_bad_lines='skip')
    except UnicodeDecodeError:x=pd.read_csv(f,encoding='latin1',on_bad_lines='skip')
    A.append(x)
d=pd.concat(A,ignore_index=True);d=d[d.FTHG.notna()]
day=pd.to_datetime(d.Date,dayfirst=True,format='mixed',errors='coerce');d=d[day.dt.dayofweek.isin([4,5,6,0])];w=(day.loc[d.index]-pd.to_timedelta((day.loc[d.index].dt.dayofweek-4)%7,'D')).values
P=lambda b:np.where((v:=d[[b+x for x in 'HDA']].apply(pd.to_numeric,errors='coerce').values)>1.01,v,np.nan) if b+'H' in d else np.full((len(d),3),np.nan)
q=lambda b:(1/P(b))/(1/P(b)).sum(1,keepdims=True)
f,c=q('Avg'),q('AvgC');r=np.sign(d.FTHG-d.FTAG).values;R0=np.random.default_rng(7)
def run(n,bs,th):
    o=np.nanmax(np.stack([P(b) for b in bs]),0);o=np.where(np.isfinite(o),o,np.nan);z=[]
    for k,s in enumerate((1,0,-1)):
        m=(o[:,k]>=2)&(o[:,k]<=3)&(f[:,k]*o[:,k]-1>th)&np.isfinite(c[:,k]);z.append(pd.DataFrame(dict(w=w[m],r=(r[m]==s)*o[m,k]-1,s=o[m,k]*c[m,k]-1)))
    z=pd.concat(z)
    if len(z)<30:print('| %s | >%d%% | %d | – | – | – |'%(n,100*th,len(z)));return
    g=z.groupby('w').r.agg(['sum','size']).values;i=R0.integers(0,len(g),(4000,len(g)));t=g[i].sum(1);ci=np.percentile(t[:,0]/t[:,1],[2.5,97.5])*100
    print('| %s | >%d%% | %d | %+.1f%% | %+.1f tot %+.1f | %+.1f%% |'%(n,100*th,len(z),100*z.r.mean(),*ci,100*z.s.mean()))
print('| Bron (1X2, odds 2–3, vr–ma) | Voordeel t.o.v. gemiddelde | Aantal | Rendement | 95% (weken) | T.o.v. eerlijke slotprijs |\n|---|---|---:|---:|---|---:|')
for th in(0,.02,.03):
    run('Hoogste prijs in de markt',['Max'],th)
    run('Bookmakers met een Belgisch merk (bet365, bwin, Ladbrokes)',['B365','BW','LB'],th)
    run('Alle genoemde gewone bookmakers',['B365','BW','LB','BFD','BMGM','BV','CL','WH','IW','VC'],th)
    run('Betfair Exchange, vóór commissie',['BFE'],th)
