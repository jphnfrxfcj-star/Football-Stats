from exp import *
import exp
Z=np.load('X3.npz');G['drift2']=Z['D'];G['xg']=Z['XG']
big={'learning_rate':.03,'num_leaves':31,'min_data_in_leaf':300};g=('odds','drift','pech')
B5=set(np.where(d.lg.isin(['E0','SP1','I1','D1','F1']))[0]);A6=set(np.where(d.lg.isin(['E0','SP1','I1','D1','F1','B1']))[0])
def sub(n,r,S):
    z=r[r.i.isin(S)&(r.ssn!='2627')];a=z[z.ssn<'2526'];b=z[z.ssn=='2526'];x=picks(z);print('    ',n,'r %.4f / %.4f'%(np.corrcoef(a.g,a.y)[0,1],np.corrcoef(b.g,b.y)[0,1]),'n%d slot %+.4f'%(len(x),x.c.mean() if len(x) else 0))
r0=run(g,big,400);r0.to_pickle('r0.pkl');sub('grote 5 zonder xG',r0,B5)
r=run(g+('drift2',),big,400);rep('+ koersbeweging uitgebreid',r);r.to_pickle('r1.pkl');sub('grote 5',r,B5)
r=run(g+('drift2','xg'),big,400);rep('+ xG',r);r.to_pickle('r2.pkl');sub('grote 5 met xG',r,B5)
