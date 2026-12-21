import pandas as pd,numpy as np
from collections import defaultdict,deque
from scipy.optimize import minimize
d=pd.read_csv('f.csv',low_memory=False); d['Date']=pd.to_datetime(d.Date,errors='coerce')
d=d[d.Goals_H_FT.notna()&d.Date.notna()].sort_values(['Date','Id_Jogo']).reset_index(drop=True); d['day']=d.Date.dt.normalize()
# eigen vorm: alleen eerdere dagen
H=defaultdict(lambda:deque(maxlen=20)); L=defaultdict(lambda:deque(maxlen=300)); F=np.full((len(d),8),np.nan)
for day,ix in d.groupby('day',sort=True).indices.items():
    s=d.iloc[ix]
    for i,l,h,a in zip(ix,s.League,s.Home,s.Away):
        A,B=H[l,h],H[l,a]
        if len(A)>=8 and len(B)>=8 and len(L[l])>=60:
            A5,B5=list(A)[-10:],list(B)[-10:]
            f=lambda R,k:np.nanmean([r[k] for r in R])
            F[i]=[f(A,0),f(A,1),f(B,0),f(B,1),f(A5,2)+f(B5,2),f(A,3)+f(B,3),f(A,4)+f(B,4),np.mean(L[l])]
    for l,h,a,x,y,sh,sa in zip(s.League,s.Home,s.Away,s.Goals_H_FT,s.Goals_A_FT,s.ShotsOnTarget_H,s.ShotsOnTarget_A):
        o=float(x+y>=2); sh=sh if sh>=0 else np.nan; sa=sa if sa>=0 else np.nan
        H[l,h].append((x,y,o,sh,sa)); H[l,a].append((y,x,o,sa,sh)); L[l].append(o)
lg=lambda p:np.log(p/(1-p))
def dv(a,b): q=1/a/(1/a+1/b); return q
ok=np.ones(len(d),bool)
for c in ['Odd_Over15_FT','Odd_Under15_FT','Odd_Over25_FT','Odd_Under25_FT','Odd_BTTS_Yes','Odd_BTTS_No','Odd_H_FT','Odd_D_FT','Odd_A_FT']: ok&=(d[c]>1.01).values
m=1/d.Odd_Over15_FT+1/d.Odd_Under15_FT-1; ok&=((m>-.01)&(m<.2)).values&np.isfinite(F).all(1)
e=d[ok].copy(); F=F[ok]; q=lg(dv(e.Odd_Over15_FT,e.Odd_Under15_FT)).values
s=1/e.Odd_H_FT+1/e.Odd_D_FT+1/e.Odd_A_FT; ph,pd_,pa=1/e.Odd_H_FT/s,1/e.Odd_D_FT/s,1/e.Odd_A_FT/s
mk=np.c_[q,lg(dv(e.Odd_Over25_FT,e.Odd_Under25_FT)),lg(dv(e.Odd_BTTS_Yes,e.Odd_BTTS_No)),lg(pd_),abs(ph-pa)]
y=(e.Goals_H_FT+e.Goals_A_FT>=2).values.astype(float); o=e.Odd_Over15_FT.values; day=e.day.values
sig=lambda z:1/(1+np.exp(-z)); br=lambda p,y:((p-y)**2).mean()
def fit(X,off,y,lam=100):
    mu,sd=X.mean(0),X.std(0)+1e-9; Z=np.c_[np.ones(len(X)),(X-mu)/sd]
    def f(w):
        p=sig(off+Z@w); return -(y*np.log(p)+(1-y)*np.log(1-p)).sum()+lam/2*(w[1:]**2).sum(), Z.T@(p-y)+lam*np.r_[0,w[1:]]
    w=minimize(f,np.zeros(Z.shape[1]),jac=True,method='L-BFGS-B').x
    return lambda X,off:sig(off+np.c_[np.ones(len(X)),(X-mu)/sd]@w)
cut=pd.to_datetime(['2024-07-01','2025-01-01','2025-07-01','2026-01-01','2026-04-01']).values
P={k:np.full(len(y),np.nan) for k in['vorm','markt+andere markten','markt+alles']}
base=lg(F[:,7])
for a,b in zip(cut[:-1],cut[1:]):
    tr,te=day<a,(day>=a)&(day<b)
    P['vorm'][te]=fit(F,base,y*1) (F[te],base[te]) if False else fit(F[tr],base[tr],y[tr])(F[te],base[te])
    P['markt+andere markten'][te]=fit(mk[tr],q[tr],y[tr])(mk[te],q[te])
    X=np.c_[mk,F]; P['markt+alles'][te]=fit(X[tr],q[tr],y[tr])(X[te],q[te])
T=day>=cut[0]; print('bruikbaar',len(y),'train t/m eerste cut',(~T).sum(),'test',T.sum(),'raak',y[T].mean())
print('Brier marktprijs',round(br(sig(q)[T],y[T]),5))
wk=pd.Series(day).dt.to_period('W').astype(str).values; r=y*o-1; R=np.random.default_rng(3)
def ci(mask):
    g=pd.DataFrame({'w':wk[mask],'r':r[mask]}).groupby('w').r.agg(['sum','size']).values
    i=R.integers(0,len(g),(4000,len(g))); s=g[i].sum(1); v=s[:,0]/s[:,1]; return np.percentile(v,[2.5,97.5]).round(3)
print('alles spelen test',round(r[T].mean(),4))
for k,p in P.items():
    dlt=(p-y)**2-(sig(q)-y)**2; g=pd.Series(dlt[T]).groupby(wk[T]).agg(['sum','size']).values; i=R.integers(0,len(g),(4000,len(g)));s=g[i].sum(1);v=s[:,0]/s[:,1]
    print('\n',k,'Brier',round(br(p[T],y[T]),5),'verschil met markt 95%',np.percentile(v,[2.5,97.5]).round(5))
    for th in(0,.03,.05):
        for nm,bd in(('alle odds',(1.1,9)),('1.15-1.40',(1.15,1.4001))):
            mm=T&(p*o-1>th)&(o>=bd[0])&(o<=bd[1])
            if mm.sum()>20: print('  voordeel >%.2f %s n=%d voorspeld %.3f raak %.3f gem odd %.3f ROI %.4f'%(th,nm,mm.sum(),p[mm].mean(),y[mm].mean(),o[mm].mean(),r[mm].mean()),ci(mm))
# hoogste kans per weekend: dubbels met odd 2-4 (vr-ma), grote vijf
e['p1'],e['p2'],e['y']=P['vorm'],P['markt+alles'],y
top=['ENGLAND 1','SPAIN 1','ITALY 1','GERMANY 1','FRANCE 1']
for nm,LG in(('grote 5',top),('alle 50',None)):
  for pk in('p1','p2'):
    out=[]
    z=e[T&(e.day.dt.dayofweek.isin([4,5,6,0]))&(e.Odd_Over15_FT>=1.1)]
    if LG: z=z[z.League.isin(LG)]
    for w,g in z.groupby((z.day-pd.to_timedelta((z.day.dt.dayofweek-4)%7,'D'))):
        a=g[[pk,'Odd_Over15_FT','y','League']].values; used=set()
        for _ in range(2):
            best=None
            I=[i for i in range(len(a)) if i not in used]
            if len(I)<2: break
            pp=a[I,0].astype(float);oo=a[I,1].astype(float);lgz=a[I,3]
            PP=np.outer(pp,pp);OO=np.outer(oo,oo);mask=(OO>=2)&(OO<=4)&(lgz[:,None]!=lgz[None,:]);PP=np.where(mask,PP,-1)
            j=PP.argmax();i1,i2=divmod(j,len(I))
            if PP.flat[j]<0: break
            used|={I[i1],I[i2]}; out.append((OO[i1,i2],a[I[i1],2]*a[I[i2],2],PP.flat[j],w))
    O=pd.DataFrame(out,columns=['o','h','p','w']); rr=O.h.astype(float)*O.o-1
    print(nm,'model' if pk=='p1' else 'markt+alles','dubbels',len(O),'odd %.2f voorspeld %.3f raak %.3f ROI %.4f ±%.3f'%(O.o.mean(),O.p.mean(),O.h.astype(float).mean(),rr.mean(),1.96*rr.std()/len(rr)**.5))
