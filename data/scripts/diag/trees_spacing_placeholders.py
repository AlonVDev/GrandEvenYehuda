# Tree diagnosis 2026-12-14 (read-only analysis of the tile data; prints numbers). Run: data/.venv/bin/python data/scripts/diag/<name>.py
import json, collections, numpy as np
D='/home/user/GrandEvenYehuda/data'
idx=json.load(open(D+'/chunks/index.json'))
nn=[];dens=[];radii=[]
cmp=collections.Counter(); ph=0
TD={'forest':1/60,'park':1/220,'cemetery':1/200,'playground':1/300,'nature':1/350,'scrub':1/400,'residential':1/450,'grass':1/600,'education':1/500,'religious':1/400}
from shapely.geometry import Polygon
placeholder_tries=0
for e in idx['tiles']:
    T=json.load(open(f"{D}/chunks/{e['file']}"))
    t=np.array([(x,y) for x,y,r in T.get('trees_v2') or []])
    if len(t)>1:
        d=np.sqrt(((t[:,None]-t[None])**2).sum(2)); np.fill_diagonal(d,1e9); nn+=list(d.min(1))
    if e['in_town']:
        cmp['tiles_in']+=1
        if T.get('trees_complete'): cmp['complete']+=1
        else:
            cmp['placeholder_tiles']+=1; cmp['data_trees_in_placeholder_tiles']+=len(t)
            tries=sum(min(round(Polygon(a['ring']).area*TD.get(a['kind'],0)*1.3),1800) for a in T['areas'] if a['kind'] in TD)
            placeholder_tries+=min(tries,1800)
    else:
        cmp['ring_tiles']+=1
        tries=sum(min(round(Polygon(a['ring']).area*TD.get(a['kind'],0)*1.3),1800) for a in T['areas'] if a['kind'] in TD); placeholder_tries+=min(tries,1800)
        cmp['data_trees_ring_tiles']+=len(T.get('ring_trees') or [])
nn=np.array(nn)
print(cmp,'placeholder tries (upper bound of placeholders, before road/building blocking)',placeholder_tries)
print('nearest-neighbour distance pct 5/25/50/75/95',np.percentile(nn,[5,25,50,75,95]).round(1),'share under 3 m',round((nn<3).mean(),3),'share 5-8 m',round(((nn>=5)&(nn<8)).mean(),3))
