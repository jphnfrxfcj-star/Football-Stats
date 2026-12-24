from exp import *
import exp
Z=np.load('X3.npz');G['drift2']=Z['D'];G['xg']=Z['XG']
def power(cols):
    q=np.column_stack([1/A(c) for c in cols]);lo=np.full(len(q),.5);hi=np.full(len(q),2.)
    for _ in range(45):
        m=(lo+hi)/2;s=(q**m[:,None]).sum(1);lo=np.where(s>1,m,lo);hi=np.where(s>1,hi,m)
    return np.where(np.isfinite(q).all(1)[:,None],q**((lo+hi)/2)[:,None],np.nan)
E_={};C_={}
for gn,gr in GR.items():
    a,b=power(['Avg'+o for o in gr]),power(['AvgC'+o for o in gr])
    for i,o in enumerate(gr):E_[o],C_[o]=a[:,i],b[:,i]
big=dict(P0,learning_rate=.03,num_leaves=31,min_data_in_leaf=300)
def runp(groups,seeds=(1,),trees=400):
    R=[]
    for side,gn in SIDES:
        gr=GR[gn];S=one if gn=='HDA' else two;q,qc=E_[side],C_[side]
        rel=[np.log(A(b+o)/A('Avg'+o)) for b in('B365','BW','Max','BFE') for o in gr]
        X=np.column_stack([lg(q),S]+rel+[E_['H'],E_['D'],E_['>2.5'],dow,onehot,F[:,KEEP]]+[G[g] for g in groups]);y=lg(qc)-lg(q);ok=np.isfinite(y)
        for T in TEST:
            tr,te=ok&(ss<T),ok&(ss==T);g=np.mean([lgb.train({**big,'seed':s},lgb.Dataset(X[tr],y[tr]),trees).predict(X[te]) for s in seeds],0)
            i=np.where(te)[0];R.append(pd.DataFrame(dict(i=i,side=side,ssn=T,g=g,y=y[te],p=sig(lg(q[te])+g),pc=qc[te],q=q[te],hit=HIT[side].values[te]*1.,o=A('B365'+side)[te],mx=A('Max'+side)[te])))
    return pd.concat(R,ignore_index=True)
if __name__=='__main__':
    r=runp(('odds','drift','pech','drift2'));r.to_pickle('p1.pkl');rep('nieuw, betere margeverdeling',r)
    r=runp(());r.to_pickle('p0.pkl');rep('oude kenmerken, zelfde margeverdeling',r)
