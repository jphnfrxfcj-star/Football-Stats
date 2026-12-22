import pandas as pd,numpy as np,lightgbm as lgb,warnings;warnings.filterwarnings('ignore')
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
d=pd.read_pickle('D.pkl');F=np.load('F.npy');lg=lambda p:np.log(p/(1-p));sig=lambda z:1/(1+np.exp(-z))
s=1/d.AvgH+1/d.AvgD+1/d.AvgA;ph,pdr,pa=[(1/d[c]/s).values for c in('AvgH','AvgD','AvgA')]
q25=((1/d['Avg>2.5'])/(1/d['Avg>2.5']+1/d['Avg<2.5'])).values
mk=np.c_[lg(q25),lg(q25)**2,lg(pdr),abs(ph-pa),(ph-pa)**2]
mk0=mk;tot=(d.FTHG+d.FTAG).values;ss=d.ssn.values;S=sorted(set(ss))
gap=F[:,-13:];ok=np.isfinite(mk).all(1)&(F[:,-5]>=5)&(F[:,-4]>=5)
print('bruikbaar',ok.sum())
mk=np.where(np.isfinite(mk),mk,0)
lc=d.lg.astype('category').cat.codes.values
XF=np.c_[F,lc];XA=np.c_[F,mk,lc]
fill=lambda X,m:np.where(np.isfinite(X),X,m)
def lgbm(X,y,off,seed,obj='binary',lr=.02,n=250,leaf=8,mc=400):
    return lgb.train(dict(objective=obj,learning_rate=lr,num_leaves=leaf,min_data_in_leaf=mc,feature_fraction=.3,bagging_fraction=.7,bagging_freq=1,lambda_l2=50,verbose=-1,num_threads=2,seed=seed),lgb.Dataset(X,y,init_score=off,free_raw_data=False),n)
def run(tr,te,y):
    o={}
    m=LogisticRegression(C=1,max_iter=500).fit(mk[tr],y[tr]);b=m.decision_function(mk);o['markt']=sig(b[te])
    mu=np.nanmean(F[tr],0);Z=fill(F,mu);sc=StandardScaler().fit(Z[tr]);Z=sc.transform(Z)
    o['vorm lineair']=LogisticRegression(C=.0005,max_iter=300).fit(Z[tr],y[tr]).predict_proba(Z[te])[:,1]
    r=y[tr].mean();o['vorm boosting']=np.mean([sig(lg(r)+lgbm(XF[tr],y[tr],np.full(tr.sum(),lg(r)),k).predict(XF[te],raw_score=True)) for k in(1,)],0)
    g=lgbm(XA[tr],y[tr],b[tr],1,n=120).predict(XA[te],raw_score=True);o['markt+boosting']=sig(b[te]+g)
    smk=StandardScaler().fit(mk[tr]);W=np.c_[smk.transform(mk),Z];ll=LogisticRegression(C=.0005,max_iter=300).fit(W[tr],y[tr]).predict_proba(W[te])[:,1]
    o['markt+lineair']=ll;o['ensemble']=sig((lg(o['markt+boosting'])+lg(ll)+b[te])/3);return o
if __name__=='__main__':
    out={}
    for nm,k in(('Over 1,5',2),('Over 2,5',3)):
        y=(tot>=k)*1.;P=[]
        for t in S[6:]:
            tr=ok&(ss<t);te=ok&(ss==t)
            o=pd.DataFrame(run(tr,te,y),index=np.where(te)[0]);o['y']=y[te];P.append(o)
        P=pd.concat(P);out[nm]=P;P.to_pickle('P%d.pkl'%k)
        wk=d.day.iloc[P.index].dt.to_period('W').astype(str).values;R=np.random.default_rng(1);c0=(P.markt-P.y)**2
        for lab,m in(('afstel 16/17-18/19',np.isin(ss[P.index],S[6:9])),('toets 19/20-26/27',~np.isin(ss[P.index],S[6:9]))):
            print('\n',nm,lab,'n',m.sum())
            for c in P.columns[:-1]:
                e=(P[c]-P.y)**2;x=pd.Series((e-c0)[m].values).groupby(wk[m]).agg(['sum','size']).values;i=R.integers(0,len(x),(3000,len(x)));v=x[i].sum(1);v=v[:,0]/v[:,1]
                print('  %-16s Brier %.5f  tov markt %+.5f  95%% %+.5f..%+.5f'%(c,e[m].mean(),(e-c0)[m].mean(),*np.percentile(v,[2.5,97.5])))
