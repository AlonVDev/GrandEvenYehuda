# Tree diagnosis 2026-12-14 (read-only analysis of the tile data; prints numbers). Run: data/.venv/bin/python data/scripts/diag/<name>.py
import json, glob, collections, numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point
from shapely.strtree import STRtree
from shapely.ops import unary_union
D='/home/user/GrandEvenYehuda/data'
idx=json.load(open(D+'/chunks/index.json'))
CAR={"motorway","motorway_link","trunk","trunk_link","primary","primary_link","secondary","secondary_link","tertiary","tertiary_link","unclassified","residential","living_street","service"}
trees=[];roads=[];sw=[];bld=[];complete=0;tiles_in=0;tiles_data=0
for e in idx['tiles']:
    T=json.load(open(f"{D}/chunks/{e['file']}"))
    t2=T.get('trees_v2') or []
    for x,y,r in t2: trees.append((x,y,r,0,e['ix'],e['iy'],bool(T.get('trees_complete'))))
    for x,y,r in T.get('ring_trees_v2') or []: trees.append((x,y,r,1,e['ix'],e['iy'],bool(T.get('trees_complete'))))
    if e['in_town']: tiles_in+=1; complete+=bool(T.get('trees_complete')); tiles_data+=bool(t2)
    for r in T['roads']: roads.append(r)
    for r in T['sidewalks']: sw.append(r)
    for b in T['buildings']: bld.append(Polygon(b['ring']))
print('tiles in play area',tiles_in,'with trees_complete',complete,'with any data trees',tiles_data)
print('trees total',len(trees),'in',sum(1 for t in trees if t[3]==0),'ring',sum(1 for t in trees if t[3]==1))
tr=np.array([(t[0],t[1],t[2]) for t in trees])
print('radius pct',np.percentile(tr[:,2],[5,25,50,75,95,99]).round(2),'clamped at 1.0',(tr[:,2]<=1.001).mean().round(3),'at 7.0',(tr[:,2]>=6.99).mean().round(3))
carr=[(LineString(r['pts']).buffer(r['w']/2)) for r in roads if r['kind'] in CAR]
swr=[(LineString(r['pts']).buffer(r['w']/2)) for r in sw]
foot=[(LineString(r['pts']).buffer(r['w']/2)) for r in roads if r['kind'] not in CAR]
def frac_inside(polys, pts):
    tree=STRtree(polys); n=0
    for x,y in pts:
        p=Point(x,y)
        for i in tree.query(p):
            if polys[i].contains(p): n+=1; break
    return n
pts=tr[:,:2]
inn=np.array([t[3]==0 for t in trees])
for nm,pl in (('car road surface',carr),('sidewalk',swr),('footway/track/path',foot),('building footprint',bld)):
    k=frac_inside(pl,pts[inn]); print(nm,k,round(k/inn.sum()*100,1),'%')
# canopy-radius circle overlapping road surface (tree crown covers the road centreline)
ru=unary_union(carr)
sel=np.where(inn)[0]
cnt=0
for i in sel:
    x,y,r=tr[i]
    if Point(x,y).distance(ru)<=0.0 : cnt+=1
# shift test
def road_hits(dx,dy,polys,pts):
    tree=STRtree(polys); n=0
    for x,y in pts:
        p=Point(x+dx,y+dy)
        for i in tree.query(p):
            if polys[i].contains(p): n+=1;break
    return n
import random
random.seed(1)
sub=pts[inn][np.random.RandomState(1).choice(inn.sum(),6000,replace=False)]
res={}
for dx in range(-12,13,3):
    for dy in range(-12,13,3):
        res[(dx,dy)]=(road_hits(dx,dy,carr,sub),road_hits(dx,dy,bld,sub))
print('shift (dx,dy): carroad_hits, building_hits (of 6000)')
for k in sorted(res,key=lambda k:res[k][0]+res[k][1])[:8]: print(k,res[k])
print('at (0,0)',res[(0,0)])
json.dump({str(k):v for k,v in res.items()},open('/tmp/claude-0/s/628374549565/scratchpad/shift.json','w'))
print('--- fine scan on road surfaces (car roads), 12000 trees')
sub=pts[inn][np.random.RandomState(2).choice(inn.sum(),12000,replace=False)]
tree=STRtree(carr)
import itertools
def hits(dx,dy):
    n=0
    P=shapely.points(sub[:,0]+dx,sub[:,1]+dy)
    q=tree.query(P,predicate='within')
    return len(set(q[0]))
fine={}
for dx in range(-8,9,1):
    for dy in range(-8,9,1): fine[(dx,dy)]=hits(dx,dy)
b=sorted(fine,key=fine.get)[:6]
print('lowest',[(k,fine[k]) for k in b],'at 0,0',fine[(0,0)],'max',max(fine.values()))
# axis-flip test: swap/negate? compare 0,0 vs mirrored versions
print('--- crown overlap with buildings')
S=pts[inn]; R=tr[inn][:,2]
ang=np.linspace(0,2*np.pi,8,endpoint=False)
sx=np.concatenate([S[:,0:1]]+[S[:,0:1]+0.7*R[:,None]*np.cos(a) for a in ang],axis=1)
sy=np.concatenate([S[:,1:2]]+[S[:,1:2]+0.7*R[:,None]*np.sin(a) for a in ang],axis=1)
sel=np.random.RandomState(3).choice(len(S),9000,replace=False)
sx,sy=sx[sel],sy[sel]
bt=STRtree(bld); rt=STRtree(carr+swr)
def ov(tree,dx,dy):
    P=shapely.points((sx+dx).ravel(),(sy+dy).ravel()); q=tree.query(P,predicate='within'); return len(set(q[0]))
tot=sx.size
bres={};rres={}
for dx in range(-8,9,1):
    for dy in range(-8,9,1):
        bres[(dx,dy)]=ov(bt,dx,dy); rres[(dx,dy)]=ov(rt,dx,dy)
for nm,res in (('buildings',bres),('roads+sidewalks',rres)):
    b=sorted(res,key=res.get)[:5]; print(nm,'lowest',[(k,res[k]) for k in b],'at 0,0',res[(0,0)],'median over shifts',int(np.median(list(res.values()))),'of',tot)
json.dump({'b':{str(k):v for k,v in bres.items()},'r':{str(k):v for k,v in rres.items()}},open('/tmp/claude-0/s/628374549565/scratchpad/shift2.json','w'))
