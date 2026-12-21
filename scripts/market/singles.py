import pandas as pd,numpy as np,glob,re
from collections import defaultdict,deque
from scipy.optimize import minimize
A=[]
for f in sorted(glob.glob('*-????.csv')):
    try: x=pd.read_csv(f,encoding='utf-8-sig',on_bad_lines='skip')
    except UnicodeDecodeError: x=pd.read_csv(f,encoding='latin1',on_bad_lines='skip')
    x.columns=[c.replace('ï»¿','') for c in x.columns]; x['lg'],x['ssn']=f[:-4].split('-'); A.append(x)
d=pd.concat(A,ignore_index=True); d['day']=pd.to_datetime(d.Date,dayfirst=True,format='mixed',errors='coerce')
d=d[d.day.notna()&d.FTHG.notna()].sort_values(['day','lg','HomeTeam']).reset_index(drop=True)
print(len(d),d.day.min().date(),d.day.max().date())
print(d.groupby('ssn')[['B365H','AvgH','PSCH','AvgCH','B365>2.5','Avg>2.5','AvgC>2.5','PC>2.5']].count().to_string())
H=defaultdict(lambda:deque(maxlen=20)); F=np.full((len(d),10),np.nan)
for day,ix in d.groupby('day').indices.items():
    s=d.iloc[ix]
    for i,l,h,a in zip(ix,s.lg,s.HomeTeam,s.AwayTeam):
        U,V=H[l,h],H[l,a]
        if len(U)>=10 and len(V)>=10:
            m=lambda R,k,n:np.nanmean([r[k] for r in list(R)[-n:]])
            F[i]=[m(U,0,20),m(U,1,20),m(V,0,20),m(V,1,20),m(U,0,5)-m(U,1,5),m(V,0,5)-m(V,1,5),m(U,2,20),m(U,3,20),m(V,2,20),m(V,3,20)]
    for l,h,a,x,y,p,q in zip(s.lg,s.HomeTeam,s.AwayTeam,s.FTHG,s.FTAG,s.HST,s.AST):
        H[l,h].append((x,y,p,q));H[l,a].append((y,x,q,p))
O3=['H','D','A']; 
def dv(cols): 
    v=1/d[cols].where(d[cols]>1.01).astype(float); return (v.div(v.sum(axis=1,min_count=len(cols)),axis=0)).values
res=np.sign(d.FTHG-d.FTAG).values; tot=(d.FTHG+d.FTAG).values
rows=[]
f3=dv(['Avg'+c for c in O3]);c3=dv(['AvgC'+c for c in O3]);p3=dv(['PSC'+c for c in O3])
f2=dv(['Avg>2.5','Avg<2.5']);c2=dv(['AvgC>2.5','AvgC<2.5']);p2=dv(['PC>2.5','PC<2.5'])
ctx=np.c_[f3[:,0]-f3[:,2],f3[:,1],f2[:,0],F]
def add(mk,win,f,c,p,b,mx,av):
    rows.append(pd.DataFrame(dict(i=np.arange(len(d)),mk=mk,y=win.astype(float),f=f,c=c,pc=p,b=d[b].values,mx=d[mx].values,av=d[av].values,lg=d.lg,ssn=d.ssn,day=d.day)))
for k,(o,w) in enumerate(zip(O3,(1,0,-1))): add(o,res==w,f3[:,k],c3[:,k],p3[:,k],'B365'+o,'Max'+o,'Avg'+o)
add('O25',tot>=3,f2[:,0],c2[:,0],p2[:,0],'B365>2.5','Max>2.5','Avg>2.5'); add('U25',tot<=2,f2[:,1],c2[:,1],p2[:,1],'B365<2.5','Max<2.5','Avg<2.5')
z=pd.concat(rows,ignore_index=True); X=ctx[z.i.values]
g=(z[['f','c','b','mx']].notna().all(axis=1)&np.isfinite(X).all(1)&(z.b>1.01)).values; z=z[g].reset_index(drop=True);X=X[g]
lg=lambda p:np.log(p/(1-p));sig=lambda t:1/(1+np.exp(-t))
def fit(X,off,y,lam=200):
    mu,sd=X.mean(0),X.std(0)+1e-9;Z=np.c_[np.ones(len(X)),off-off.mean(),(X-mu)/sd]; om=off.mean()
    def fn(w):
        p=np.clip(sig(off+Z@w),1e-9,1-1e-9);return -(y*np.log(p)+(1-y)*np.log(1-p)).sum()+lam/2*(w[1:]**2).sum(),Z.T@(p-y)+lam*np.r_[0,w[1:]]
    w=minimize(fn,np.zeros(Z.shape[1]),jac=True,method='L-BFGS-B').x
    return lambda X,off:sig(off+np.c_[np.ones(len(X)),off-om,(X-mu)/sd]@w)
z['p']=np.nan; S=['1920','2021','2122','2223','2324','2425','2526','2627']; o0=lg(z.f.values)
for t in S[2:]:
    for mk in z.mk.unique():
        a=(z.mk==mk).values&z.ssn.isin(S[:S.index(t)]).values;b=(z.mk==mk).values&(z.ssn==t).values
        if b.sum(): z.loc[b,'p']=fit(X[a],o0[a],z.y.values[a])(X[b],o0[b])
T=z[z.p.notna()].copy(); T['clv']=T.b*T.c-1; T['w']=(T.day-pd.to_timedelta((T.day.dt.dayofweek-4)%7,'D')); T['we']=T.day.dt.dayofweek.isin([4,5,6,0])
print('\nBrier test (vrijdagprijs / model / slotprijs)');
for mk,h in T.groupby('mk'): print(mk,len(h),*(round(((h[k]-h.y)**2).mean(),5) for k in('f','p','c')))
R=np.random.default_rng(5)
def show(n,h,price='b'):
    if len(h)<30: print(n,'n',len(h));return
    r=h.y*h[price]-1; clv=h[price]*h.c-1
    G=pd.DataFrame(dict(w=h.w,r=r)).groupby('w').r.agg(['sum','size']).values;i=R.integers(0,len(G),(4000,len(G)));s=G[i].sum(1);c=np.percentile(s[:,0]/s[:,1],[2.5,97.5])
    print('%-46s n=%5d wk=%3d odd %.2f raak %.3f ROI %+.2f%% [%+.1f,%+.1f] | tov slot (eerlijk) %+.2f%% ± %.2f'%(n,len(h),h.w.nunique(),h[price].mean(),h.y.mean(),100*r.mean(),100*c[0],100*c[1],100*clv.mean(),196*clv.std()/len(h)**.5))
B=T[(T.b>=2)&(T.b<=3)&T.we]; five=['E0','SP1','I1','D1','F1']
print('\nBet365-prijs, losse 2-3, vr-ma'); show('alles spelen',B)
for th in(0,.03,.05): show('model voordeel>%.2f'%th,B[B.p*B.b-1>th])
def top(h,key,n=3):
    h=h.sort_values(key,ascending=False).drop_duplicates(['w','i']); return h.groupby('w').head(n)
B=B.assign(ev=B.p*B.b-1,cv=B.f*B.b-1)
show('model top 3 per weekend, >0',top(B[B.ev>0],'ev'))
show('model hoogste kans top 3',top(B,'p'))
show('5 grote: model top 3, >0',top(B[(B.ev>0)&B.lg.isin(five)],'ev'))
for th in(0,.03): show('markt-consensus voordeel>%.2f'%th,B[B.cv>th])
show('consensus top 3, >0',top(B[B.cv>0],'cv'))
h=top(B[B.cv>0],'cv'); print({s:(len(q),round(100*(q.y*q.b-1).mean(),1)) for s,q in h.groupby('ssn')})
M=T[(T.mx>=2)&(T.mx<=3)&T.we]; M=M.assign(cv=M.f*M.mx-1,ev=M.p*M.mx-1)
print('\nBeste prijs in de markt (bovengrens, vergt veel accounts)'); show('alles spelen',M,'mx')
for th in(0,.03,.05): show('consensus voordeel>%.2f'%th,M[M.cv>th],'mx')
h=top(M[M.cv>0],'cv');show('consensus top 3',h,'mx'); print({s:(len(q),round(100*(q.y*q.mx-1).mean(),1)) for s,q in h.groupby('ssn')})
show('model top 3',top(M[M.ev>0],'ev'),'mx')
