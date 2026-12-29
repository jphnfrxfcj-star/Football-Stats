"""Do a new manager or missing players help Over 1.5 predictions on top of Pro?
Usage: python temporary_effects.py ROWS.json EXTRA.json ARCHIVE_DIR TRANSFERMARKT_DIR
See docs/m3/extra-leagues.md for the sources."""
import sys
ROWS,EXTRA,ARCHIVE,TM=sys.argv[1:5]
import json,pandas as pd,numpy as np,collections as c
from scipy.optimize import minimize
R=pd.DataFrame(json.load(open(ROWS))['samples']); M=json.load(open(EXTRA))['model']
z=M['intercept']+sum(co*(R[s['key']]-s['mean'])/s['sd'] for s,co in zip(M['scales'],M['coefficients'])); R['z']=z
comp={'GB1':'E0','ES1':'SP1','IT1':'I1','L1':'D1','FR1':'F1','BE1':'B1','NL1':'N1','PO1':'P1'}
G=pd.read_csv(TM+'/games.csv.gz',low_memory=False); G=G[G.date>='2015-07-01'].copy()
L=G[G.competition_id.isin(comp)].copy(); L['division']=L.competition_id.map(comp)
# clubnamen koppelen: zelfde datum + uitslag binnen competitie, meeste stemmen
import csv,io,os
rows=[]
for d in set(comp.values()):
  for y in range(16,26):
    s=f'{y}{y+1}'; t=open(f'{ARCHIVE}/{d}-{s}.csv',encoding='latin-1').read().replace('ï»¿','').lstrip('\ufeff')
    for r in csv.DictReader(io.StringIO(t)):
      if r.get('FTHG'):
        a,b,e=r['Date'].split('/'); rows.append((d,f"{e if len(e)==4 else '20'+e}-{b.zfill(2)}-{a.zfill(2)}",r['HomeTeam'],r['AwayTeam'],int(r['FTHG']),int(r['FTAG'])))
F=pd.DataFrame(rows,columns='division date home away hg ag'.split())
J=F.merge(L,left_on=['division','date','hg','ag'],right_on=['division','date','home_club_goals','away_club_goals'])
V=pd.concat([J[['division','home','home_club_id']].set_axis(['d','t','id'],axis=1),J[['division','away','away_club_id']].set_axis(['d','t','id'],axis=1)])
mp=V.groupby(['d','t']).id.agg(lambda x:x.value_counts().index[0]); print('clubs',len(mp),'uniek',mp.groupby(level=0).nunique().sum())
R['hid']=[mp.get((d,t)) for d,t in zip(R.division,R.home)]; R['aid']=[mp.get((d,t)) for d,t in zip(R.division,R.away)]
L['k']=list(zip(L.home_club_id,L.away_club_id,L.date)); gid=dict(zip(L.k,L.game_id))
R['gid']=[gid.get((h,a,d)) for h,a,d in zip(R.hid,R.aid,R.date)]
print('gekoppeld',R.gid.notna().mean(),R.groupby('division').gid.apply(lambda x:x.notna().mean()).round(3).to_dict())
# trainer: aantal eerdere wedstrijden (alle competities) onder huidige trainer
A=pd.concat([G[['game_id','date','home_club_id','home_club_manager_name']].set_axis(['g','date','club','m'],axis=1),G[['game_id','date','away_club_id','away_club_manager_name']].set_axis(['g','date','club','m'],axis=1)]).dropna().sort_values(['date','g'])
ten={};cur={}
for g,d,cl,m in A.itertuples(index=False):
  p=cur.get(cl); 
  n,mid=(p[1]+1,p[2]) if p and p[0]==m else (0,bool(p) and d[5:7] not in('07','08') and p[1]>0)
  cur[cl]=(m,n,mid); ten[g,cl]=(n,mid)
for side in 'ha':
  R[side+'n']=[ten.get((g,i),(np.nan,False))[0] for g,i in zip(R.gid,R[side+'id'])]; R[side+'mid']=[ten.get((g,i),(0,False))[1] for g,i in zip(R.gid,R[side+'id'])]
# opstellingen: regulars laatste 10 duels van de club, goals+assists laatste 20
ln=pd.read_csv(TM+'/game_lineups.csv.gz',usecols=['date','game_id','player_id','club_id','type','position'],low_memory=False); ln=ln[ln.date>='2015-07-01']
ap=pd.read_csv(TM+'/appearances.csv.gz',usecols=['game_id','player_id','player_club_id','goals','assists']); ga={(g,p):x+y for g,p,x,y in zip(ap.game_id,ap.player_id,ap.goals,ap.assists)}
xi=c.defaultdict(dict); squad=c.defaultdict(set)
for d,g,p,cl,t,pos in ln.itertuples(index=False):
  squad[g,cl].add(p)
  if t=='starting_lineup': xi[g,cl][p]=pos
de={'Goalkeeper','Centre-Back','Left-Back','Right-Back'}
dt=dict(zip(G.game_id,G.date)); per=c.defaultdict(list)
for (g,cl),v in xi.items():
  if len(v)==11 and g in dt: per[cl].append((dt[g],g))
out={}
for cl,l in per.items():
  l.sort()
  for i in range(10,len(l)):
    g=l[i][1]; prev=[q for _,q in l[max(0,i-20):i]]; st=c.Counter(p for q in prev[-10:] for p in xi[q,cl]); pr=c.Counter()
    for q in prev:
      for p in squad[q,cl]: pr[p]+=ga.get((q,p),0)
    tot=sum(pr.values()); now=xi[g,cl]
    P={}
    for q in prev[-10:]: P.update(xi[q,cl])
    out[g,cl]=(sum(v for p,v in pr.items() if p not in now)/tot if tot else np.nan, sum(st[p] for p in st if P[p] in de and p not in now)/50, sum(v for p,v in pr.items() if p not in squad[g,cl])/tot if tot else np.nan)
for side in 'ha':
  o=[out.get((g,i),(np.nan,)*3) for g,i in zip(R.gid,R[side+'id'])]
  for j,k in enumerate(('att','def','weg')): R[side+k]=[x[j] for x in o]
sig=lambda x:1/(1+np.exp(-x)); R['p']=sig(R.z)
def test(cols,name,D):
  tr=D[D.season<'2324'];te=D[D.season>='2324']; X=lambda q:(q[cols]-tr[cols].mean())/tr[cols].std().replace(0,1)
  A_,y=X(tr).values.astype(float),tr.y.values
  f=lambda b:-(y*np.log(sig(tr.z+b[0]+A_@b[1:]))+(1-y)*np.log(1-sig(tr.z+b[0]+A_@b[1:]))).sum()+25*(b[1:]**2).sum()
  b=minimize(f,np.zeros(len(cols)+1)).x; q=sig(te.z+b[0]+X(te).values.astype(float)@b[1:]); q0=sig(te.z)
  d=((q-te.y)**2-(q0-te.y)**2).values; w=pd.to_datetime(te.date).dt.to_period('W').astype(str).values; rng=np.random.default_rng(42)
  gs=pd.DataFrame(dict(w=w,d=d)).groupby('w').d.agg(['sum','count']).values; ii=rng.integers(0,len(gs),(2000,len(gs))); bs=np.quantile(gs[ii,0].sum(1)/gs[ii,1].sum(1),[.025,.975])
  print(f'{name}: train {len(tr)} test {len(te)} Pro {((q0-te.y)**2).mean():.5f} -> {((q-te.y)**2).mean():.5f} verschil {d.mean():+.5f} [{bs[0]:+.5f},{bs[1]:+.5f}] b',dict(zip(cols,b[1:].round(3))))
Dm=R.dropna(subset=['hn','an']).copy()
for k,(lo,hi) in dict(n5=(0,5),n10=(5,10)).items(): Dm[k]=sum(((Dm[s+'n']>=lo)&(Dm[s+'n']<hi)).astype(int) for s in 'ha')
Dm['mid5']=sum(((Dm[s+'n']<5)&Dm[s+'mid']).astype(int) for s in 'ha')
print('\nTRAINER'); 
for nm,q in (('geen nieuwe',Dm.n5==0),('nieuwe trainer, eerste 5',Dm.n5>0),('wissel tijdens seizoen, eerste 5',Dm.mid5>0),('duel 6-10',Dm.n10>0)):
  x=Dm[q]; print(nm,len(x),'Over1,5',round(x.y.mean(),4),'Pro',round(x.p.mean(),4),'+-',round(1.96*(x.y.var()/len(x))**.5,4))
test(['n5','n10','mid5'],'trainer',Dm)
Dl=R.dropna(subset=['hatt','aatt','hdef','adef','hweg','aweg']).copy(); Dl['att']=Dl.hatt+Dl.aatt; Dl['dfn']=Dl.hdef+Dl['adef']; Dl['weg']=Dl.hweg+Dl.aweg
print('\nSPELERS'); 
for k in ('att','dfn','weg'):
  Dl['q']=pd.qcut(Dl[k],4,labels=False,duplicates='drop'); print(k,[(int(i),len(x),round(x[k].mean(),2),'over',round(x.y.mean(),3),'Pro',round(x.p.mean(),3)) for i,x in Dl.groupby('q')])
test(['att','dfn'],'basiself (bekend 1u voor aftrap)',Dl); test(['weg'],'niet in selectie',Dl); test(['hatt','aatt','hdef','adef','hweg','aweg'],'alles per ploeg',Dl)
Da=Dl[Dl.att>=1.0]; print('minstens helft vd goals+assists weg gemiddeld per ploeg',len(Da),round(Da.y.mean(),3),round(Da.p.mean(),3))
