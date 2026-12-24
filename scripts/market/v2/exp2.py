from exp import *
g=('odds','drift','pech')
rep('langere training (Pinnacle 2012+)',run(g,long=True))
rep('recente seizoenen zwaarder (2 j)',run(g,decay=2))
rep('meer bomen, trager',run(g,{'learning_rate':.03,'num_leaves':31,'min_data_in_leaf':300},400))
rep('3 startwaarden',run(g,seeds=(1,2,3)))
rep('zonder vorm (alleen markt+nieuw)',run(g,base=False))
