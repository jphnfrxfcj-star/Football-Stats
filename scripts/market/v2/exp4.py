from exp import *
import sys
r=pd.read_pickle(sys.argv[1]);r['wd']=we[r.i];r['lg']=d.lg.values[r.i]
b=r[r.wd&r.o.between(2,3)];print('blind 2-3: n',len(b),'ROI %.4f'%(b.hit*b.o-1).mean(),'slot %.4f'%(b.pc*b.o-1).mean(),'uitkomst min slotkans %+.4f'%(b.hit-b.pc).mean())
for lo,hi in((1.2,1.5),(1.5,2),(2,3),(3,5)):
    q=r[r.wd&r.o.between(lo,hi)];print('  kalibratie slot odd %.1f-%.1f: n %d uitkomst-slotkans %+.4f ± %.4f'%(lo,hi,len(q),(q.hit-q.pc).mean(),1.96*(q.hit-q.pc).std()/len(q)**.5))
for nm,od,lo,hi,n in(('bet365 2-3 max3','o',2,3,3),('bet365 2-3 alles','o',2,3,0),('bet365 1,5-4 max3','o',1.5,4,3),('bet365 1,5-4 alles','o',1.5,4,0),('hoogste prijs 2-3 max3','mx',2,3,3)):
    for th in(0,.01,.02):
        x=picks(r,od,th,lo,hi,n)
        if len(x)<40:continue
        w=wk[x.i];print('%-24s >%.0f%% n%5d odd %.2f raak %.3f slot %+.4f [%+.4f %+.4f] ROI %+.3f [%+.3f %+.3f]'%(nm,th*100,len(x),x[od].mean(),x.hit.mean(),x.c.mean(),*ci(x.c,w),x.u.mean(),*ci(x.u,w)))
x=picks(r);print(x.groupby('ssn').agg(n=('c','size'),slot=('c','mean'),roi=('u','mean')).round(3).to_string());print(x.lg.value_counts().to_dict(),x.side.value_counts().to_dict())
six=r[r.lg.isin(['E0','SP1','I1','D1','F1','B1'])];x=picks(six);print('zes app-competities',len(x),'slot %+.4f'%x.c.mean(),ci(x.c,wk[x.i]),'ROI %+.3f'%x.u.mean())
