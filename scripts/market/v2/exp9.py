from exp import *
a=pd.read_pickle('p0.pkl');b=pd.read_pickle('p1.pkl');m=a.merge(b,on=['i','side'],suffixes=('0','1'));m['v']=(m.y0-m.g1)**2-(m.y0-m.g0)**2
rng=np.random.default_rng(5)
for n,z in(('kies',m[m.ssn0<'2526']),('controle',m[m.ssn0>='2526'])):
    q=z.groupby(wk[z.i]).agg(v=('v','sum'),t=('y0',lambda s:(s**2).sum())).values;s=q[rng.integers(0,len(q),(4000,len(q)))].sum(1);print(n,'extra verklaard %.4f'%(-q[:,0].sum()/q[:,1].sum()),np.percentile(-s[:,0]/s[:,1],[2.5,97.5]).round(4))
print(m.groupby('ssn0').apply(lambda z:pd.Series(dict(oud=np.corrcoef(z.g0,z.y0)[0,1],nieuw=np.corrcoef(z.g1,z.y0)[0,1]))).round(3).to_string())
