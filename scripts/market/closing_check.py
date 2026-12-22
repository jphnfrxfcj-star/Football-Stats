import pandas as pd,numpy as np
r=pd.read_pickle('close4.pkl');rng=np.random.default_rng(2)
we=r[r.day.dt.dayofweek.isin([4,5,6,0])]
for od in('b365','mx'):
  x=we[(we[od]>=2)&(we[od]<=3)].copy();x['ev']=x.p*x[od]-1;x['c']=x.pc*x[od]-1;x['naief']=x.q*x[od]-1
  x=x[x.c.notna()];x['wk']=x.day-pd.to_timedelta((x.day.dt.dayofweek-4)%7,'D')
  for rank in('ev','naief'):
    z=x.sort_values(rank,ascending=False).drop_duplicates('match')
    for n,s in(('top3/weekend',z.groupby('wk').head(3)),('top1/weekend',z.groupby('wk').head(1)),('voordeel>0 max3',z[z[rank]>0].groupby('wk').head(3))):
      a=s.groupby('wk').agg(c=('c','sum'),n=('c','size')).values;i=rng.integers(0,len(a),(4000,len(a)));v=a[i].sum(1);v=v[:,0]/v[:,1]
      print(od,rank,n,len(s),'weekends',s.wk.nunique(),'/',x.wk.nunique(),'slotwaarde %+.4f (%+.4f..%+.4f)'%(s.c.mean(),*np.percentile(v,[2.5,97.5])),'ROI %+.3f'%((s.hit*s[od]-1).mean()),'voorspeld %+.3f'%s[rank].mean(),'per seizoen',s.groupby('ssn').c.mean().round(3).to_dict())
