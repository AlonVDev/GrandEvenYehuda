# Tree diagnosis 2026-12-14 (read-only analysis of the tile data; prints numbers). Run: data/.venv/bin/python data/scripts/diag/<name>.py
import json, collections, numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point
from shapely.strtree import STRtree
D='/home/user/GrandEvenYehuda/data'
idx=json.load(open(D+'/chunks/index.json'))
CAR={"motorway","motorway_link","trunk","trunk_link","primary","primary_link","secondary","secondary_link","tertiary","tertiary_link","unclassified","residential","living_street","service"}
trees=[];roads=[];sw=[]
for e in idx['tiles']:
    T=json.load(open(f"{D}/chunks/{e['file']}"))
    for x,y,r in T.get('trees_v2') or []: trees.append((x,y,r))
    roads+= [r for r in T['roads'] if r['kind'] in CAR]; sw+=T['sidewalks']
tr=np.array(trees); P=shapely.points(tr[:,0],tr[:,1])
geoms=[LineString(r['pts']) for r in roads]; tree=STRtree(geoms)
# nearest road distance relative to half width
q=tree.query_nearest(P,all_matches=False,return_distance=True)
ti,gi=q[0][0],q[0][1]; dist=q[1]
hw=np.array([roads[g]['w']/2 for g in gi]); 
rel=dist/hw
print('n trees',len(tr))
print('centre within road surface (dist<w/2):',(rel<1).sum(), round((rel<1).mean()*100,1),'%')
print('deep in road (dist<0.5*w/2):',(rel<0.5).sum(), round((rel<0.5).mean()*100,1),'%')
print('within 2 m outside the edge:',((rel>=1)&(dist-hw<2)).sum())
c=collections.Counter(roads[g]['kind'] for g,r in zip(gi,rel) if r<1); print('on-road by nearest road kind',c.most_common())
tot=collections.Counter(roads[g]['kind'] for g in gi); print({k:(c[k],tot[k]) for k in c})
nm=collections.Counter(roads[g].get('name','(no name)') for g,r in zip(gi,rel) if r<1); print(nm.most_common(8))
# overhang explanation: is trunk inside road but crown (r) mostly beyond the edge? edge distance
over=(dist-hw)  # negative inside
inside=over<0
print('on-road trees: mean depth into road (m)',round(float(-over[inside].mean()),2),'crown r mean',round(float(tr[inside,2].mean()),2),'fraction where depth<crown radius',round(float((-over[inside]<tr[inside,2]).mean()),2))
# nearest neighbour spacing and radius dist
