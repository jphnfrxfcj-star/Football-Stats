import pandas as pd,numpy as np,glob,warnings;warnings.filterwarnings('ignore')
from collections import defaultdict,Counter
d=pd.read_pickle('D.pkl').reset_index(drop=True);e=pd.read_pickle('E.pkl');n=len(d)
lE=np.log(e[['elh','ela']].values);lC=np.log(e[['clh','cla']].values);mv=lC-lE
real=np.isfinite(mv).all(1)&(e['AvgCH'].notna()|e['PSCH'].notna()).values
# xG koppelen
f=pd.concat([pd.read_csv(p) for p in glob.glob('/tmp/xg/*_fixtures.csv')]);f['date']=pd.to_datetime(f.date);f['lg']=f.competition.map({'epl':'E0','la-liga':'SP1','serie-a':'I1','bundesliga':'D1','ligue-1':'F1'})
s=f.score.str.extract(r'(\d+)-(\d+)');f['x'],f['y']=s[0].astype(float),s[1].astype(float);f['fi']=np.arange(len(f))
z=d[d.lg.isin(['E0','SP1','I1','D1','F1'])][['lg','ssn','day','HomeTeam','AwayTeam','FTHG','FTAG']].copy();z['i']=z.index
f['ssn']=f.season.map(lambda y:'%02d%02d'%(y%100,(y+1)%100));vote=Counter()
m=z.merge(f,on=['lg','ssn']);m=m[(abs((m.day-m.date).dt.days)<=1)&(m.x==m.FTHG)&(m.y==m.FTAG)]
for a,b,c,q,l in zip(m.HomeTeam,m.home,m.AwayTeam,m.away,m.lg):vote[l,b,a]+=1;vote[l,q,c]+=1
name={}
for (l,b,a),v in vote.most_common():
    if (l,b) not in name:name[l,b]=a
m['ok']=[name[l,h]==a and name[l,q]==c for l,h,a,q,c in zip(m.lg,m.home,m.HomeTeam,m.away,m.AwayTeam)];m=m[m.ok].drop_duplicates('i')
xg=np.full((n,2),np.nan);xg[m.i.values]=m[['home_xg','away_xg']].values;print('xG gekoppeld',len(m),'van',len(f))
HL=[2,5,15];D=np.full((n,2*len(HL)*2+2*2+3),np.nan);XG=np.full((n,20),np.nan)
S=defaultdict(lambda:[np.zeros((3,2)),np.zeros(3)]);V=defaultdict(lambda:[np.zeros(2),0.]);LL=defaultdict(lambda:[np.zeros(3),0.]);Q=defaultdict(lambda:[np.zeros((2,5)),np.zeros(2)])
T=d[['lg','HomeTeam','AwayTeam','FTHG','FTAG']].values;day=d.day.values;ds=mv[:,0]-mv[:,1];dt=np.exp(lC).sum(1)-np.exp(lE).sum(1)
i=0;dec=np.array([.5**(1/h) for h in HL]);dx=np.array([.5**(1/8),.5**(1/25)])
G=lambda s:np.where(s[1][:,None]>0,s[0]/np.maximum(s[1][:,None],1e-9),np.nan)
while i<n:
    j=i
    while j<n and day[j]==day[i]:j+=1
    for q in range(i,j):
        l,h,a=T[q,:3];v1,v2,L=V[l,h,1],V[l,a,0],LL[l]
        D[q]=np.r_[G(S[l,h]).ravel(),G(S[l,a]).ravel(),v1[0]/v1[1] if v1[1] else [np.nan]*2,v2[0]/v2[1] if v2[1] else [np.nan]*2,L[0]/L[1] if L[1] else [np.nan]*3]
        XG[q]=np.r_[G(Q[l,h]).ravel(),G(Q[l,a]).ravel()]
    for q in range(i,j):
        l,h,a,x,y=T[q]
        if real[q]:
            u=mv[q]
            for t,w,k in((h,u,1),(a,u[::-1],0)):
                s=S[l,t];s[0]=s[0]*dec[:,None]+w;s[1]=s[1]*dec+1
                s=V[l,t,k];s[0]=s[0]*.85+w;s[1]=s[1]*.85+1
            s=LL[l];s[0]=s[0]*.98+np.array([ds[q],dt[q],abs(ds[q])]);s[1]=s[1]*.98+1
        if np.isfinite(xg[q]).all():
            r=[xg[q,0],xg[q,1],x-xg[q,0],y-xg[q,1],xg[q].sum()];r2=[r[1],r[0],r[3],r[2],r[4]]
            for t,w in((h,r),(a,r2)):s=Q[l,t];s[0]=s[0]*dx[:,None]+np.array(w);s[1]=s[1]*dx+1
    i=j
np.savez('X3.npz',D=D,XG=XG);print(D.shape,np.isfinite(XG[:,0]).sum())
