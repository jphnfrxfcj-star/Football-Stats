from exp import *
import time;t0=time.time()
rep('basis (live versie)',run())
print('sec',time.time()-t0)
for g in(('odds',),('drift',),('pech',),('ah',),('odds','drift','pech'),('odds','drift','pech','ah')):rep('+ '+'+'.join(g),run(g))
