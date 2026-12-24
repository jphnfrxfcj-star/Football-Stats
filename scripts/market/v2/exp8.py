# helpt de voorspelde slotprijs Over 1,5? echte prijzen uit FootyStats
import numpy as np,pandas as pd
s=open('real15.py').read().split("print('blind'")[0];exec(s)
from sklearn.linear_model import LogisticRegression
r=pd.read_pickle('p1.pkl');o=r[r.side=='>2.5'].set_index('i');D=pd.read_pickle('D.pkl').reset_index(drop=True);y15=((D.FTHG+D.FTAG)>=2).astype(float)
def lam(p):
    lo=np.full(len(p),.3);hi=np.full(len(p),8.)
    for _ in range(50):
        t=(lo+hi)/2;v=1-np.exp(-t)*(1+t+t*t/2);lo=np.where(v<p,t,lo);hi=np.where(v<p,hi,t)
    return lo
o['l_new']=lam(o.p.values);o['l_early']=lam(o.q.values);o['l_close']=lam(o.pc.values)
o['y']=y15.reindex(o.index).values;lg=lambda p:np.log(p/(1-p));f15=lambda t:1-np.exp(-t)*(1+t)
P={}
for c in('l_early','l_new','l_close'):
    out=pd.Series(np.nan,o.index)
    for T in('2223','2324','2425','2526','2627'):
        tr=o.ssn<T;te=o.ssn==T;m=LogisticRegression(C=1e6).fit(lg(f15(o[c][tr].values))[:,None],o.y[tr]);out[te]=m.predict_proba(lg(f15(o[c][te].values))[:,None])[:,1]
    P[c]=out;o['p_'+c]=out
z=o[o.p_l_new.notna()];print('alle duels',len(z),{c:round(((z['p_'+c]-z.y)**2).mean(),5) for c in P})
print('verschil nieuw-vroeg per duel',round((((z.p_l_new-z.y)**2-(z.p_l_early-z.y)**2)).mean(),6),'±',round(1.96*((z.p_l_new-z.y)**2-(z.p_l_early-z.y)**2).std()/len(z)**.5,6))
# D-index -> x (real15 gebruikt index di)
x=x.join(o[['p_l_early','p_l_new','p_l_close']],on='di');x['h']=((x.FTHG+x.FTAG)>=2)*1.;x['o']=x.Odd_Over15_FT;x['r']=x.h*x.o-1;x['wk']=x.day-pd.to_timedelta((x.day.dt.dayofweek-4)%7,'D');rng=np.random.default_rng(4)
z=x[(x.o>=1.15)&(x.o<=1.4)&x.p_l_new.notna()];print('echte prijzen',len(z),'blind',round(z.r.mean(),4))
for c in('p_l_early','p_l_new','p_l_close'):
    for th in(0,.02,.03):
        q=z[z[c]*z.o-1>th]
        if len(q)>30:
            a=q.r.groupby(q.wk).agg(['sum','size']).values;v=a[rng.integers(0,len(a),(3000,len(a)))].sum(1);print(c,'>%.2f'%th,len(q),'raak %.3f voorspeld %.3f ROI %+.3f'%(q.h.mean(),q[c].mean(),q.r.mean()),np.percentile(v[:,0]/v[:,1],[2.5,97.5]).round(3))
