from exp import *
from exp6 import power,E_,C_
r=pd.read_pickle('p1.pkl');r0=pd.read_pickle('p0.pkl')
for z in(r,r0):z['lg']=d.lg.values[z.i]
def line(n,x,od):
    w=wk[x.i];print('%-40s n%5d odd %.2f raak %.3f slot %+.4f [%+.4f %+.4f] ROI %+.3f [%+.3f %+.3f]'%(n,len(x),x[od].mean(),x.hit.mean(),x.c.mean(),*ci(x.c,w),x.u.mean(),*ci(x.u,w)))
b=r[we[r.i]]
for lo,hi in((1.2,1.5),(1.5,2),(2,3),(3,5)):
    q=b[b.o.between(lo,hi)];print('ijking power odd %.1f-%.1f %+.4f ± %.4f'%(lo,hi,(q.hit-q.pc).mean(),1.96*(q.hit-q.pc).std()/len(q)**.5))
print('\nbet365, oud tegen nieuw')
for a,h,n in((2,3,3),(2,3,0),(1.5,4,0)):
    for nm,z in(('oud',r0),('nieuw',r)):line('%s %.1f-%.1f %s'%(nm,a,h,'max3' if n else 'alles'),picks(z,'o',0,a,h,n),'o')
m=pd.Series(1/A('B365H')+1/A('B365D')+1/A('B365A')-1);print('\nmarge bet365 1X2 25/26+',(m[ss>='2526'].groupby(d.lg[ss>='2526']).median()*100).round(1).to_dict())
# prijs met Unibet-marge rond de vroege marktkans (simulatie)
M={'E0':.033,'SP1':.033,'B1':.035,'I1':.057,'D1':.056,'F1':.056,'E1':.073,'E2':.066,'N1':.072}
Q=np.column_stack([E_['H'],E_['D'],E_['A']]);mar=d.lg.map(M).values.astype(float);lo=np.full(len(Q),.3);hi=np.full(len(Q),1.)
for _ in range(45):
    k=(lo+hi)/2;s=(Q**k[:,None]).sum(1);lo=np.where(s>1+mar,k,lo);hi=np.where(s>1+mar,hi,k)
U=1/Q**((lo+hi)/2)[:,None]
for z in(r,r0):
    z['un']=np.nan
    for j,s in enumerate('HDA'):k=z.side==s;z.loc[k,'un']=U[z.i[k],j]
print('\nSimulatie: marktgemiddelde met Unibet-marge, alleen 1X2')
for L,nm in((['E0','SP1','B1'],'PL+LaLiga+Belgie 3,3%'),(['I1','D1','F1'],'I/D/F 5,6%')):
    for a,h in((2,3),(1.5,4)):
        for v,z in(('oud',r0),('nieuw',r)):
            q=z[z.lg.isin(L)&z.un.notna()]
            for th in(0,.01):
                x=picks(q,'un',th,a,h,0)
                if len(x)>30:line('%s %s %.1f-%.1f >%.0f%%'%(nm,v,a,h,th*100),x,'un')
q=r[r.lg.isin(['E0','SP1','B1'])&r.un.notna()&we[r.i]&r.un.between(1.5,4)];print('blind',len(q),(q.hit*q.un-1).mean(),(q.pc*q.un-1).mean())
x=picks(r[r.lg.isin(['E0','SP1','B1'])&r.un.notna()],'un',0,1.5,4,0);print(x.groupby('ssn').agg(n=('c','size'),slot=('c','mean'),roi=('u','mean')).round(3).to_string());print(x.groupby('lg').agg(n=('c','size'),slot=('c','mean'),roi=('u','mean')).round(3).to_string())
