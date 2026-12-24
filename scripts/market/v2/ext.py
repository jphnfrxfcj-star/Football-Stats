# Uitbreiding: marktimpliciete doelpunten, sterkte op slotodds, handicap, eerdere koersbeweging
import pandas as pd,numpy as np,glob,warnings;warnings.filterwarnings('ignore')
from collections import defaultdict
from math import factorial
d=pd.read_pickle('/tmp/fd/D.pkl').reset_index(drop=True)
O=['H','D','A','>2.5','<2.5','AHH','AHA']
want=[b+o for b in('B365','BW','Max','BFE','Avg','AvgC','B365C','MaxC') for o in O]+['PSH','PSD','PSA','PSCH','PSCD','PSCA','P>2.5','P<2.5','PC>2.5','PC<2.5','PAHH','PAHA','PCAHH','PCAHA','AHh','AHCh','BbAvAHH','BbAvAHA','BbAHh','BbAvH','BbAvD','BbAvA','BbAv>2.5','BbAv<2.5','BbMxH','BbMxD','BbMxA','BbMx>2.5','BbMx<2.5']
A=[]
for f in sorted(glob.glob('/tmp/fd/*-????.csv')):
    for enc in('utf-8-sig','latin1'):
        try:x=pd.read_csv(f,encoding=enc,on_bad_lines='skip');break
        except UnicodeDecodeError:pass
    x.columns=[c.replace('ï»¿','') for c in x.columns]
    x['lg']=f.split('/')[-1].split('-')[0];x['day']=pd.to_datetime(x.Date,dayfirst=True,format='mixed',errors='coerce');A.append(x.reindex(columns=['lg','day','HomeTeam','AwayTeam']+want))
o=pd.concat(A).drop_duplicates(['lg','day','HomeTeam','AwayTeam'])
for c in want:o[c]=pd.to_numeric(o[c],errors='coerce').where(lambda v:(v>1)|(c in('AHh','AHCh','BbAHh')))
k=['lg','day','HomeTeam','AwayTeam'];e=d[k].merge(o,on=k,how='left');assert len(e)==len(d)
for a,b in(('H','BbAvH'),('D','BbAvD'),('A','BbAvA'),('>2.5','BbAv>2.5'),('<2.5','BbAv<2.5'),('AHH','BbAvAHH'),('AHA','BbAvAHA')):e['Avg'+a]=e['Avg'+a].fillna(e[b])
for a,b in(('H','BbMxH'),('D','BbMxD'),('A','BbMxA'),('>2.5','BbMx>2.5'),('<2.5','BbMx<2.5')):e['Max'+a]=e['Max'+a].fillna(e[b])
e['AHh']=e.AHh.fillna(e.BbAHh)
def fair(a):
    s=sum(1/x for x in a);return [1/x/s for x in a]
# lambda's uit 1X2 + O/U via Newton op Poisson
K=np.arange(13);fac=np.array([factorial(i) for i in K],float)
def probs(lh,la):
    ph=np.exp(-lh[:,None])*lh[:,None]**K/fac;pa=np.exp(-la[:,None])*la[:,None]**K/fac
    ca=np.cumsum(pa,1);ch=np.cumsum(ph,1)
    H=(ph[:,1:]*ca[:,:-1]).sum(1);Aw=(pa[:,1:]*ch[:,:-1]).sum(1);t=lh+la;U=np.exp(-t)*(1+t+t*t/2)
    return H-Aw,1-U
def lam(sup,over):
    n=len(sup);t=np.full(n,2.6);s=np.zeros(n);ok=np.isfinite(sup)&np.isfinite(over);S=np.where(ok,sup,0);Ov=np.where(ok,over,.5)
    for _ in range(25):
        lh=np.clip((t+s)/2,.05,8);la=np.clip((t-s)/2,.05,8);f,g=probs(lh,la);h=1e-4
        f1,g1=probs(np.clip((t+h+s)/2,.05,8),np.clip((t+h-s)/2,.05,8));f2,g2=probs(np.clip((t+s+h)/2,.05,8),np.clip((t-s-h)/2,.05,8))
        a,b,c,dd=(f1-f)/h,(f2-f)/h,(g1-g)/h,(g2-g)/h;D=a*dd-b*c;D=np.where(abs(D)<1e-6,1e-6,D);x,y=S-f,Ov-g
        t=np.clip(t+np.clip((dd*x-b*y)/D,-.5,.5),.8,7);s=np.clip(s+np.clip((a*y-c*x)/D,-.5,.5),-5,5)
    lh=np.where(ok,np.clip((t+s)/2,.05,8),np.nan);la=np.where(ok,np.clip((t-s)/2,.05,8),np.nan);return lh,la
g=lambda p,o:e[p+o].values
fo=lambda p,q='':fair([g(p,'H'),g(p,'D'),g(p,'A')]);
eh,ed_,ea=fo('Avg');eo=fair([g('Avg','>2.5'),g('Avg','<2.5')])[0]
c1=fo('AvgC');c2=fair([e.PSCH.values,e.PSCD.values,e.PSCA.values]);co=fair([g('AvgC','>2.5'),g('AvgC','<2.5')])[0]
pick=lambda *v:pd.concat([pd.Series(x) for x in v],axis=1).bfill(axis=1).iloc[:,0].values
sc=pick(c1[0]-c1[2],c2[0]-c2[2],eh-ea);oc=pick(co,eo)
eL=lam(eh-ea,eo);cL=lam(sc,oc);e['elh'],e['ela']=eL;e['clh'],e['cla']=cL
print('lambda dekking vroeg/slot',np.isfinite(eL[0]).mean().round(3),np.isfinite(cL[0]).mean().round(3))
n=len(d);X=np.full((n,26),np.nan)
att=defaultdict(float);dfn=defaultdict(float);cnt=defaultdict(int);base=defaultdict(lambda:[np.log(1.45),np.log(1.15)])
drift=defaultdict(lambda:[0.,0.,0.]);luck=defaultdict(lambda:[0.,0.,0.]);last=defaultdict(lambda:(np.nan,np.nan))
T=d[['lg','HomeTeam','AwayTeam','FTHG','FTAG']].values;day=d.day.values;lE=np.log(np.c_[eL]).T;lC=np.log(np.c_[cL]).T
lE=np.c_[np.log(eL[0]),np.log(eL[1])];lC=np.c_[np.log(cL[0]),np.log(cL[1])]
KR=.12;KB=.01;i=0
while i<n:
    j=i
    while j<n and day[j]==day[i]:j+=1
    for q in range(i,j):
        l,h,a=T[q,:3];b=base[l];H,Aw=(l,h),(l,a)
        rh=b[0]+att[H]-dfn[Aw];ra=b[1]+att[Aw]-dfn[H]
        dh,da,uh,ua=drift[H],drift[Aw],luck[H],luck[Aw]
        X[q]=[rh,ra,np.exp(rh)+np.exp(ra),np.exp(rh)-np.exp(ra),lE[q,0]-rh,lE[q,1]-ra,lE[q,0],lE[q,1],min(cnt[H],40),min(cnt[Aw],40),*dh,*da,*uh,*ua,*last[H],*last[Aw]]
    for q in range(i,j):
        l,h,a,x,y=T[q];H,Aw=(l,h),(l,a);b=base[l];c=lC[q]
        if np.isfinite(c).all():
            rh=b[0]+att[H]-dfn[Aw];ra=b[1]+att[Aw]-dfn[H];kh=KR if cnt[H]>10 else .3;ka=KR if cnt[Aw]>10 else .3
            e1,e2=c[0]-rh,c[1]-ra
            att[H]+=kh/2*e1;dfn[Aw]-=ka/2*e1;att[Aw]+=ka/2*e2;dfn[H]-=kh/2*e2;b[0]+=KB*e1;b[1]+=KB*e2;cnt[H]+=1;cnt[Aw]+=1
            ex,ey=np.exp(c)
            for t_,u,v in((H,x-ex,y-ey),(Aw,y-ey,x-ex)):
                o_=luck[t_];luck[t_]=[o_[0]*.8+.2*u,o_[1]*.8+.2*v,o_[2]*.95+.05*(u-v)]
            if np.isfinite(lE[q]).all():
                m1,m2=c-lE[q]
                for t_,u,v in((H,m1,m2),(Aw,m2,m1)):
                    o_=drift[t_];drift[t_]=[o_[0]*.8+.2*u,o_[1]*.8+.2*v,o_[2]*.95+.05*(u-v)];last[t_]=(u,v)
    i=j
np.save('/tmp/fd/X.npy',X);e.to_pickle('/tmp/fd/E.pkl')
print('klaar',X.shape,e[['AHh','AvgAHH','AvgCAHH','AHCh','PSCH','PC>2.5']].notna().groupby(d.ssn).mean().round(2).to_string())
