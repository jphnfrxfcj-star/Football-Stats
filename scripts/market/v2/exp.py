import pandas as pd,numpy as np,lightgbm as lgb,sys,warnings;warnings.filterwarnings('ignore')
d=pd.read_pickle('D.pkl').reset_index(drop=True);e=pd.read_pickle('E.pkl');F=np.load('F.npy');X2=np.load('X.npy')
KEEP=list(range(78))+list(range(130,143));LG=sorted(d.lg.unique());ss=d.ssn.values;dow=d.day.dt.dayofweek.values
lg=lambda p:np.log(p/(1-p));sig=lambda z:1/(1+np.exp(-z))
SIDES=(('H','HDA'),('D','HDA'),('A','HDA'),('>2.5','OU'),('<2.5','OU'));GR={'HDA':['H','D','A'],'OU':['>2.5','<2.5']}
A=lambda c:e[c].values.astype(float)
one=sum(1/A('Avg'+o) for o in 'HDA');two=1/A('Avg>2.5')+1/A('Avg<2.5')
onehot=np.column_stack([(d.lg==l)*1. for l in LG])
ahm=1/A('AvgAHH')+1/A('AvgAHA')
AH=np.column_stack([A('AHh'),1/A('AvgAHH')/ahm,ahm,np.log(A('MaxAHH')/A('AvgAHH')),np.log(A('MaxAHA')/A('AvgAHA')),np.log(A('B365AHH')/A('AvgAHH')),np.log(A('B365AHA')/A('AvgAHA')),
  A('elh')-A('ela')+A('AHh')])
G={'odds':X2[:,:10],'drift':X2[:,[10,11,12,13,14,15,22,23,24,25]],'pech':X2[:,16:22],'ah':AH}
P0=dict(objective='huber',alpha=.1,learning_rate=.06,num_leaves=15,min_data_in_leaf=200,feature_fraction=.5,bagging_fraction=.7,bagging_freq=1,lambda_l2=20,verbose=-1,num_threads=2,seed=1)
HIT={'H':d.FTHG>d.FTAG,'D':d.FTHG==d.FTAG,'A':d.FTHG<d.FTAG,'>2.5':d.FTHG+d.FTAG>2.5,'<2.5':d.FTHG+d.FTAG<2.5}
wk=(d.day-pd.to_timedelta((dow-4)%7,'D')).values;we=np.isin(dow,[4,5,6,0])
TEST=('2122','2223','2324','2425','2526','2627')
def run(groups=(),params={},trees=150,seeds=(1,),long=False,decay=None,base=True,sides=SIDES):
    R=[]
    for side,gn in sides:
        gr=GR[gn];S=one if gn=='HDA' else two;q=1/A('Avg'+side)/S
        qc=1/A('AvgC'+side)/sum(1/A('AvgC'+o) for o in gr)
        yt=qc.copy()
        if long and gn=='HDA':
            pc=1/A('PSC'+side)/sum(1/A('PSC'+o) for o in gr);yt=np.where(np.isfinite(yt),yt,pc)
        rel=[np.log(A(b+o)/A('Avg'+o)) for b in('B365','BW','Max','BFE') for o in gr]
        X=np.column_stack([lg(q),S]+rel+[1/A('AvgH')/one,1/A('AvgD')/one,1/A('Avg>2.5')/two,dow,onehot]+([F[:,KEEP]] if base else [])+[G[g] for g in groups])
        y=lg(yt)-lg(q);ok=np.isfinite(y)&(abs(y)<1.5)
        ytrue=lg(qc)-lg(q)
        for T in TEST:
            tr=ok&(ss<T);te=np.isfinite(ytrue)&(ss==T)
            w=None
            if decay: w=.5**((d.day[te].min()-d.day[tr]).dt.days.values/365/decay)
            g=np.mean([lgb.train({**P0,**params,'seed':s},lgb.Dataset(X[tr],y[tr],weight=w),trees).predict(X[te]) for s in seeds],0)
            i=np.where(te)[0];R.append(pd.DataFrame(dict(i=i,side=side,ssn=T,g=g,y=ytrue[te],p=sig(lg(q[te])+g),pc=qc[te],q=q[te],hit=HIT[side].values[te]*1.,o=A('B365'+side)[te],mx=A('Max'+side)[te])))
    return pd.concat(R,ignore_index=True)
def picks(r,od='o',th=0,lo=2,hi=3,n=3):
    x=r[we[r.i]&(r[od]>=lo)&(r[od]<=hi)].copy();x['ev']=x.p*x[od]-1;x['wk']=wk[x.i];x=x[x.ev>th].sort_values('ev',ascending=False).drop_duplicates('i')
    if n:x=x.groupby('wk').head(n)
    x['c']=x.pc*x[od]-1;x['u']=x.hit*x[od]-1;return x
def ci(v,w,rng=np.random.default_rng(3)):
    a=pd.Series(np.asarray(v)).groupby(np.asarray(w)).agg(['sum','size']).values;b=a[rng.integers(0,len(a),(3000,len(a)))].sum(1);return np.percentile(b[:,0]/b[:,1],[2.5,97.5])
def rep(name,r):
    dev=r.ssn<'2526';out=[name.ljust(34)]
    for m in(dev,~dev):
        z=r[m];out.append('r %.4f R2 %.4f'%(np.corrcoef(z.g,z.y)[0,1],1-((z.y-z.g)**2).sum()/(z.y**2).sum()))
        x=picks(z);out.append('n%3d slot %+.4f ROI %+.3f'%(len(x),x.c.mean(),x.u.mean()))
    # waarde van de beste 3 per weekend, altijd spelen (minder gevoelig voor drempel)
    x=picks(r,th=-1);out.append('top3 altijd %+.4f'%x.c.mean());print(' | '.join(out),flush=True)
def calibrate(r):
    """Slotkans -> echte kans, per uitkomst geleerd op eerdere seizoenen met slotprijzen."""
    from sklearn.linear_model import LogisticRegression
    out=r.copy();out['pt']=np.nan;out['pct']=np.nan
    for side,gn in SIDES:
        qc=1/A('AvgC'+side)/sum(1/A('AvgC'+o) for o in GR[gn]);y=HIT[side].values*1
        for T in TEST:
            tr=np.isfinite(qc)&(ss<T);m=LogisticRegression(C=1e6).fit(lg(qc[tr])[:,None],y[tr]);k=(r.side==side)&(r.ssn==T)
            out.loc[k,'pt']=m.predict_proba(lg(r.p[k].values)[:,None])[:,1];out.loc[k,'pct']=m.predict_proba(lg(r.pc[k].values)[:,None])[:,1]
    return out
