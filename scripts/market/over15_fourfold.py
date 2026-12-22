# langjarig getraind Over 1,5-model tegen echte Over 1,5-prijzen + viervouden 2-2,5
import pandas as pd,numpy as np,itertools
P=pd.read_pickle('P2.pkl');d=pd.read_pickle('D.pkl');d=d.join(P.drop(columns='y'),how='inner')
f=pd.read_csv('/tmp/fs/f.csv',low_memory=False).drop_duplicates('Id_Jogo');f['Date']=pd.to_datetime(f.Date,errors='coerce')
M={'ENGLAND 1':'E0','ENGLAND 2':'E1','ENGLAND 3':'E2','ENGLAND 4':'E3','SCOTLAND 1':'SC0','GERMANY 1':'D1','GERMANY 2':'D2','SPAIN 1':'SP1','SPAIN 2':'SP2','ITALY 1':'I1','ITALY 2':'I2','FRANCE 1':'F1','FRANCE 2':'F2','NETHERLANDS 1':'N1','BELGIUM 1':'B1','PORTUGAL 1':'P1','GREECE 1':'G1'}
f['lg']=f.League.map(M);f=f[f.lg.notna()&f.Goals_H_FT.notna()&(f.Odd_Over15_FT>1.01)&(f.Odd_Under15_FT>1.01)&(f.Odd_H_FT>1.01)];m=1/f.Odd_Over15_FT+1/f.Odd_Under15_FT-1;f=f[(m>-.01)&(m<.2)].reset_index(drop=True);f['fi']=f.index
d['di']=d.index;L=[]
for k in(-1,0,1):
    g=f.copy();g['day']=(g.Date.dt.normalize()+pd.Timedelta(days=k)).astype(d.day.dtype);x=g.merge(d,on=['lg','day'],suffixes=('_f',''))
    x=x[(x.Goals_H_FT==x.FTHG)&(x.Goals_A_FT==x.FTAG)];x['dist']=abs(np.log(x.Odd_H_FT/x.AvgH))+abs(np.log(x.Odd_A_FT/x.AvgA))+.05*abs(k);L.append(x)
x=pd.concat(L).sort_values('dist');x=x[x.dist<.6];x=x.drop_duplicates('fi').drop_duplicates('di').sort_values('day')
print('gekoppeld',len(x),'van',len(f),x.day.min().date(),x.day.max().date())
x['o']=x.Odd_Over15_FT;x['h']=((x.FTHG+x.FTAG)>=2)*1.;x['prijs']=1/x.o/(1/x.o+1/x.Odd_Under15_FT);x['r']=x.h*x.o-1
x['wk']=x.day-pd.to_timedelta((x.day.dt.dayofweek-4)%7,'D');rng=np.random.default_rng(4)
def ci(u,w):
    a=u.groupby(w).agg(['sum','size']).values;i=rng.integers(0,len(a),(4000,len(a)));v=a[i].sum(1);return np.percentile(v[:,0]/v[:,1],[2.5,97.5]).round(3)
print('blind',x.r.mean().round(4),ci(x.r,x.wk),'raak',x.h.mean())
K=['prijs','markt','vorm lineair','vorm boosting','markt+boosting','markt+lineair','ensemble']
for c in K: print(' Brier',c,round(((x[c]-x.h)**2).mean(),5))
z=x[(x.o>=1.15)&(x.o<=1.40)]
for c in K[1:]:
    for th in(0,.02,.04):
        q=z[z[c]*z.o-1>th]
        if len(q)>40:print(' ',c,'voordeel>%.2f'%th,'n',len(q),'odd %.3f voorspeld %.3f raak %.3f ROI %+.3f'%(q.o.mean(),q[c].mean(),q.h.mean(),q.r.mean()),ci(q.r,q.wk))
print('\nviervoud per weekend (vr-ma), totale odd 2-2,5, legs 1,15-1,40')
w=z[z.day.dt.dayofweek.isin([4,5,6,0])]
for c in K:
    for how in('kans','voordeel'):
        out=[]
        for k,g in w.groupby('wk'):
            s=g[c]*g.o if how=='voordeel' else g[c]
            g=g.assign(s=np.log(s)).nlargest(12,'s')
            best=None
            for cc in itertools.combinations(range(len(g)),4):
                q=g.o.values[list(cc)].prod()
                if 2<=q<=2.5:
                    v=g.s.values[list(cc)].sum()
                    if best is None or v>best[0]:best=(v,q,g.h.values[list(cc)].prod(),g[c].values[list(cc)].prod(),k,g.h.values[list(cc)].sum())
            if best:out.append(best)
        O=pd.DataFrame(out,columns=['v','o','h','p','wk','l']);u=O.h*O.o-1
        b=u.values[rng.integers(0,len(u),(4000,len(u)))].mean(1)
        print('  %-15s op %-8s n=%d odd %.2f voorspeld %.3f raak %.3f legs %.3f ROI %+.3f (%+.3f..%+.3f)'%(c,how,len(O),O.o.mean(),O.p.mean(),O.h.mean(),O.l.sum()/4/len(O),u.mean(),*np.percentile(b,[2.5,97.5])))
