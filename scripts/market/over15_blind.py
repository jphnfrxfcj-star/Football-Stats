import pandas as pd,numpy as np
d=pd.read_csv('f.csv',low_memory=False)
d['Date']=pd.to_datetime(d.Date,errors='coerce')
print(d.shape,d.Date.min(),d.Date.max(),'leagues',d.League.nunique(),'dup',d.Id_Jogo.duplicated().sum())
d=d.drop_duplicates('Id_Jogo'); d=d[d.Goals_H_FT.notna()&d.Date.notna()]
print(d.groupby(d.Date.dt.year).size().to_dict())
def M(o,u,hit,name):
    x=d[(d[o]>1.01)&(d[u]>1.01)].copy(); m=1/x[o]+1/x[u]-1
    x['m']=m; x['hit']=hit(x).astype(float); x['ov']=x[o]; x=x[(m>-.01)&(m<.2)]
    r=x.hit*x.ov-1
    print(name,'n',len(x),'marge mediaan %.3f'%x.m.median(),'blind ROI %.4f ± %.4f'%(r.mean(),1.96*r.std()/len(r)**.5)); return x
g=lambda x:x.Goals_H_FT+x.Goals_A_FT
a=M('Odd_Over15_FT','Odd_Under15_FT',lambda x:g(x)>=2,'O1.5')
M('Odd_Over25_FT','Odd_Under25_FT',lambda x:g(x)>=3,'O2.5')
M('Odd_BTTS_Yes','Odd_BTTS_No',lambda x:(x.Goals_H_FT>0)&(x.Goals_A_FT>0),'BTTS')
print('\nblind Over 1.5 per oddband')
a['r']=a.hit*a.ov-1
b=pd.cut(a.ov,[1.0,1.1,1.15,1.2,1.25,1.3,1.35,1.4,1.5,1.7,3],right=False)
t=a.groupby(b,observed=True).agg(n=('r','size'),odd=('ov','mean'),raak=('hit','mean'),roi=('r','mean'),sd=('r','std'),marge=('m','median'))
t['be']=1/t.odd; t['ci']=1.96*t.sd/t.n**.5; print(t.round(4).to_string())
z=a[(a.ov>=1.15)&(a.ov<=1.40)]
print('1.15-1.40',len(z),'raak',z.hit.mean(),'ROI',z.r.mean(),'+-',1.96*z.r.std()/len(z)**.5)
print(z.groupby(z.Date.dt.year).r.agg(['size','mean']).round(4).to_string())
top=['ENGLAND 1','SPAIN 1','ITALY 1','GERMANY 1','FRANCE 1','BELGIUM 1']
q=z[z.League.isin(top)];print(sorted(d.League.unique())[:70]);print(q.groupby('League').r.agg(['size','mean','std']).round(4))
