"""Kenmerken per duel uit uitsluitend eerdere speeldagen. Gebruik: features.py <map met csv> <uitvoermap>."""
import pandas as pd,numpy as np,glob,pickle,sys,warnings;warnings.filterwarnings('ignore')
from collections import defaultdict
A=[]
for f in sorted(glob.glob(sys.argv[1]+'/*-????.csv')):
    x=None
    for enc in('utf-8-sig','latin1'):
        try:x=pd.read_csv(f,encoding=enc,on_bad_lines='skip');break
        except UnicodeDecodeError:pass
    x.columns=[c.replace('ï»¿','') for c in x.columns];x['lg'],x['ssn']=f.split('/')[-1][:-4].split('-')
    for a,b in(('AvgH','BbAvH'),('AvgD','BbAvD'),('AvgA','BbAvA'),('Avg>2.5','BbAv>2.5'),('Avg<2.5','BbAv<2.5'),('AHh','BbAHh')):
        if a not in x: x[a]=x[b] if b in x else np.nan
    A.append(x.reindex(columns=['lg','ssn','Date','HomeTeam','AwayTeam','FTHG','FTAG','HTHG','HTAG','HS','AS','HST','AST','HC','AC','AvgH','AvgD','AvgA','Avg>2.5','Avg<2.5','AHh','AvgC>2.5','AvgC<2.5','AvgCH','AvgCD','AvgCA']))
d=pd.concat(A,ignore_index=True)
for c in d.columns[5:]: d[c]=pd.to_numeric(d[c],errors='coerce')
dm=pd.to_datetime(d.Date,dayfirst=True,format='mixed',errors='coerce');d['day']=dm
d=d[d.day.notna()&d.FTHG.notna()&d.HomeTeam.notna()].drop_duplicates(['lg','day','HomeTeam','AwayTeam']).sort_values(['day','lg','HomeTeam']).reset_index(drop=True)
n=len(d);cols=['g','sh','st','co','o15','o25','btts','cs','fts']
HL=[4,12,40];new=lambda:dict(v=np.zeros((len(HL),2*4+5)),w=np.zeros((len(HL),1)),last=None,k=0)
S=defaultdict(new);V=defaultdict(new);LG=defaultdict(lambda:[0.,0.,0.,0.]);att=defaultdict(float);dfn=defaultdict(float)
F=[];names=None
def get(s): return np.where(s['w']>0,s['v']/np.maximum(s['w'],1e-9),np.nan)
def vec(gf,ga,sf,sa,tf,ta,cf,ca): 
    v=np.array([gf,ga,sf,sa,tf,ta,cf,ca,gf+ga>=2,gf+ga>=3,(gf>0)&(ga>0),ga==0,gf==0],float);return v
def upd(s,v,day):
    m=np.isfinite(v)
    for i,h in enumerate(HL):
        a=.5**(1/h);old=get(s)[i] if s['w'][i]>0 else v
        v2=np.where(m,v,np.where(np.isfinite(old),old,0));s['v'][i]=s['v'][i]*a+v2;s['w'][i]=s['w'][i]*a+1
    s['last']=day;s['k']+=1
arr=d[['lg','ssn','HomeTeam','AwayTeam','day','FTHG','FTAG','HS','AS','HST','AST','HC','AC']].values
i=0;CUT=pd.Timestamp('2026-07-01')
while i<n:
    if arr[i][4]>=CUT and (i==0 or arr[i-1][4]<CUT):
        pickle.dump(dict(S=dict(S),LG=dict(LG),att=dict(att),dfn=dict(dfn)),open(sys.argv[2]+'/state.pkl','wb'))
    j=i
    while j<n and arr[j][4]==arr[i][4]: j+=1
    for r in arr[i:j]:
        l,s,h,a,day=r[:5];sh,sa,vh,va=S[l,h],S[l,a],V[l,h,'h'],V[l,a,'a'];L=LG[l]
        base=(L[0]/L[3],L[1]/L[3],L[2]/L[3]) if L[3]>30 else (1.45,1.15,.75)
        eh=np.exp(np.log(base[0])+att[l,h]-dfn[l,a]);ea=np.exp(np.log(base[1])+att[l,a]-dfn[l,h]);t=eh+ea
        rest=lambda q:min((day-q['last']).days,30) if q['last'] is not None else 30
        F.append(np.r_[get(sh).ravel(),get(sa).ravel(),get(vh)[1:].ravel(),get(va)[1:].ravel(),eh,ea,t,abs(eh-ea),1-np.exp(-t)*(1+t),base,min(sh['k'],99),min(sa['k'],99),rest(sh),rest(sa),day.month])
    for r in arr[i:j]:
        l,s,h,a,day,x,y,hs,as_,ht,at,hc,ac=r;L=LG[l]
        base=(L[0]/L[3],L[1]/L[3]) if L[3]>30 else (1.45,1.15)
        eh=np.exp(np.log(base[0])+att[l,h]-dfn[l,a]);ea=np.exp(np.log(base[1])+att[l,a]-dfn[l,h]);k=.035
        att[l,h]+=k*(x-eh);dfn[l,a]-=k*(x-eh);att[l,a]+=k*(y-ea);dfn[l,h]-=k*(y-ea)
        v,w=vec(x,y,hs,as_,ht,at,hc,ac),vec(y,x,as_,hs,at,ht,ac,hc)
        upd(S[l,h],v,day);upd(S[l,a],w,day);upd(V[l,h,'h'],v,day);upd(V[l,a,'a'],w,day)
        LG[l]=[L[0]*.998+x,L[1]*.998+y,L[2]*.998+(x+y>=2),L[3]*.998+1]
    i=j
F=np.array(F,float);np.save(sys.argv[2]+'/F.npy',F);d.to_pickle(sys.argv[2]+'/D.pkl');print(d.shape,F.shape,d.groupby('ssn').size().to_dict());print(d[['AvgH','Avg>2.5','HST','AHh']].notna().groupby(d.ssn).mean().round(2).to_string())
