# doel: slotkans voorspellen (veel minder ruis dan de uitslag), daarna odds 2-3 spelen
import pandas as pd,numpy as np,lightgbm as lgb,glob,warnings;warnings.filterwarnings('ignore')
d=pd.read_pickle('D.pkl');F=np.load('F.npy')
C=['B365','BW','Max','Avg'];cols=[b+x for b in C+['PS','WH','IW','VC','BFE','LB','1XB'] for x in('H','D','A','>2.5','<2.5')];cols=[{'PS>2.5':'P>2.5','PS<2.5':'P<2.5'}.get(c,c) for c in cols]
A=[]
for f in glob.glob('*-????.csv'):
    if f.split('-')[1][:4]<'1920' : continue
    for enc in('utf-8-sig','latin1'):
        try:x=pd.read_csv(f,encoding=enc,on_bad_lines='skip');break
        except UnicodeDecodeError:pass
    x['lg']=f.split('-')[0];x['day']=pd.to_datetime(x.Date,dayfirst=True,format='mixed',errors='coerce');A.append(x.reindex(columns=['lg','day','HomeTeam','AwayTeam']+[c for c in cols if c[:3]!='Avg']))
o=pd.concat(A).drop_duplicates(['lg','day','HomeTeam','AwayTeam'])
d['i']=np.arange(len(d));d=d.merge(o,on=['lg','day','HomeTeam','AwayTeam'],how='inner');F=F[d.i.values]
for c in cols:d[c]=pd.to_numeric(d[c],errors='coerce')
s=1/d.AvgH+1/d.AvgD+1/d.AvgA;sc=1/d.AvgCH+1/d.AvgCD+1/d.AvgCA;t=1/d['Avg>2.5']+1/d['Avg<2.5'];tc=1/d['AvgC>2.5']+1/d['AvgC<2.5']
lg=lambda p:np.log(p/(1-p));sig=lambda z:1/(1+np.exp(-z));dow=d.day.dt.dayofweek.values
R=[];
for side,own in(('H','AvgH'),('D','AvgD'),('A','AvgA'),('>2.5','Avg>2.5'),('<2.5','Avg<2.5')):
    ou='2.5' in side;S,SC=(t,tc) if ou else (s,sc)
    q=1/d[own]/S;qc=1/d['AvgC'+side]/SC
    hit={'H':d.FTHG>d.FTAG,'D':d.FTHG==d.FTAG,'A':d.FTHG<d.FTAG,'>2.5':d.FTHG+d.FTAG>2.5,'<2.5':d.FTHG+d.FTAG<2.5}[side]
    rel=np.column_stack([np.log(d[c]/d[own]) for c in cols if c.endswith(side) and (ou or '2.5' not in c) and c!=own])
    X=np.c_[lg(q),S,rel,1/d.AvgH/s,1/d.AvgD/s,1/d['Avg>2.5']/t,dow,d.lg.astype('category').cat.codes,F];y=lg(qc)-lg(q)
    ok=(np.isfinite(y)&np.isfinite(lg(q))).values
    for T in('2122','2223','2324','2425','2526','2627'):
        tr=ok&(d.ssn<T).values;te=ok&(d.ssn==T).values
        m=lgb.train(dict(objective='huber',alpha=.1,learning_rate=.03,num_leaves=15,min_data_in_leaf=200,feature_fraction=.4,bagging_fraction=.7,bagging_freq=1,lambda_l2=20,verbose=-1,num_threads=2,seed=1),lgb.Dataset(X[tr],y[tr]),300)
        g=np.mean([m.predict(X[te])]+[lgb.train(dict(objective='huber',alpha=.1,learning_rate=.03,num_leaves=15,min_data_in_leaf=200,feature_fraction=.4,bagging_fraction=.7,bagging_freq=1,lambda_l2=20,verbose=-1,num_threads=2,seed=k),lgb.Dataset(X[tr],y[tr]),300).predict(X[te]) for k in(2,3,4)],0);z=d[te]
        R.append(pd.DataFrame(dict(side=side,ssn=T,day=z.day.values,lg=z.lg.values,g=g,y=y[te].values,p=sig(lg(q[te]).values+g),pc=qc[te].values,q=q[te].values,hit=hit[te].values*1.,avg=z[own].values,b365=z['B365'+side].values,mx=z['Max'+side].values,match=z.i.values)))
r=pd.concat(R);r.to_pickle('close4.pkl')
print(r.groupby('side').apply(lambda x:pd.Series(dict(n=len(x),corr=np.corrcoef(x.g,x.y)[0,1],R2=1-((x.y-x.g)**2).sum()/(x.y**2).sum()))).round(4))
rng=np.random.default_rng(1)
def show(x,od,n):
    if len(x)<30: print('  %-34s n=%d te weinig'%(n,len(x)));return
    u=x.hit*x[od]-1;w=x.day.dt.to_period('W').astype(str);a=u.groupby(w).agg(['sum','size']).values;i=rng.integers(0,len(a),(4000,len(a)));v=a[i].sum(1);v=v[:,0]/v[:,1]
    print('  %-34s n=%d odd %.2f raak %.3f ROI %+.3f (%+.3f..%+.3f) tov slot %+.3f | per seizoen'%(n,len(x),x[od].mean(),x.hit.mean(),u.mean(),*np.percentile(v,[2.5,97.5]),(x.pc*x[od]-1).mean()),u.groupby(x.ssn).mean().round(2).to_dict())
we=r[r.day.dt.dayofweek.isin([4,5,6,0])]
for od in('b365','mx'):
    x=we[(we[od]>=2)&(we[od]<=3)].copy();x['ev']=x.p*x[od]-1;print(od,'blind');show(x,od,'alles')
    for th in(-.02,0,.01,.02,.03,.05):show(x[x.ev>th],od,'EV>%.2f'%th)
    x=x.sort_values('ev',ascending=False).drop_duplicates('match');x['wk']=(x.day-pd.to_timedelta((x.day.dt.dayofweek-4)%7,'D'))
    show(x.groupby('wk').head(3),od,'top 3 per weekend');show(x[x.ev>0].groupby('wk').head(3),od,'top 3 met EV>0')
