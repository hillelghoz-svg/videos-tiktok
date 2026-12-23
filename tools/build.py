import pyarrow.parquet as pq,json,heapq,math,os,collections
from shapely import from_wkb,box,simplify
from shapely.geometry import mapping,shape,Point
from shapely.ops import unary_union,substring
B=box(7.255,43.665,7.45,43.765); out='../public/data'; os.makedirs(out,exist_ok=True)
rd=lambda n:pq.read_table(n+'.parquet').to_pylist()
def r(o):
    if isinstance(o,(list,tuple)): return [r(x) for x in o]
    return round(o,5) if isinstance(o,float) else o
def feat(g,**p): m=mapping(g);return {'type':'Feature','properties':p,'geometry':{'type':m['type'],'coordinates':r(m['coordinates'])}}
seg=[s for s in rd('segment') if s['subtype']=='road']
print(collections.Counter(s['class'] for s in seg).most_common())
rank={'motorway':3,'trunk':3,'primary':2,'secondary':2,'tertiary':1,'residential':0,'unclassified':0,'living_street':0}
F=[];groups=collections.defaultdict(list)
for s in seg:
    k=rank.get(s['class'])
    if k is None: continue
    g=from_wkb(s['geometry']).intersection(B)
    for x in getattr(g,'geoms',[g]):
        if x.geom_type=='LineString' and x.length>0: groups[k].append(simplify(x,.00002))
from shapely.geometry import MultiLineString
for k,v in groups.items():
    for i in range(0,len(v),400): F.append(feat(MultiLineString(v[i:i+400]),k='road',r=k))
W=rd('water');print(collections.Counter((w['subtype'],w['class']) for w in W).most_common(8))
sea=[from_wkb(w['geometry']) for w in W if w['subtype'] in('ocean','sea') or w['class'] in('ocean','sea','bay')]
sea=[g.buffer(0).intersection(B) for g in sea if g.geom_type.endswith('Polygon')]
u=simplify(unary_union(sea),.00004);print('sea area',u.area/B.area)
F.append(feat(u,k='sea'))
gr=[from_wkb(w['geometry']).buffer(0).intersection(B) for w in rd('land')if w['subtype']in('forest','shrub')and w['geometry']]+[from_wkb(w['geometry']).buffer(0).intersection(B) for w in rd('land_use') if w['subtype'] in('park','protected')and w['class']in('park','nature_reserve','garden')]
g=simplify(unary_union([x for x in gr if x.area>2e-7]).buffer(.0001).buffer(-.0001).difference(u),.00008);F.append(feat(g,k='green'))
P=[]
for d in rd('division'):
    p=from_wkb(d['geometry'])
    if d['subtype'] in('locality','country','neighborhood','macrohood') and d['names'] and B.contains(p):P.append([d['names']['primary'],round(p.x,5),round(p.y,5),d['subtype'],d['population']])
print(P)
json.dump({'type':'FeatureCollection','features':F},open(out+'/zone.json','w'),separators=(',',':'))
json.dump(P,open('places.json','w'),ensure_ascii=False)
# routing
K=math.cos(math.radians(43.7));cost={'motorway':9,'trunk':1.2,'primary':1,'secondary':1,'tertiary':1.5,'residential':3,'unclassified':2.5,'living_street':5}
G=collections.defaultdict(list);pos={}
for s in seg:
    if s['class'] not in cost: continue
    l=from_wkb(s['geometry']);c=sorted(s['connectors'],key=lambda c:c['at'])
    for a,b in zip(c,c[1:]):
        if b['at']<=a['at']:continue
        q=list(substring(l,a['at'],b['at'],normalized=True).coords)
        d=sum(math.hypot((x2-x1)*K,y2-y1)*111320 for (x1,y1,*_),(x2,y2,*_) in zip(q,q[1:]))
        A,Z=a['connector_id'],b['connector_id'];pos[A]=q[0];pos[Z]=q[-1];w=d*cost[s['class']]
        G[A].append((Z,w,q,d));G[Z].append((A,w,q[::-1],d))
near=lambda x,y:min(pos,key=lambda k:(pos[k][0]-x)**2*K*K+(pos[k][1]-y)**2)
def go(a,b):
    D={a:0};prev={};h=[(0,a)]
    while h:
        d,n=heapq.heappop(h)
        if n==b:break
        if d>D[n]:continue
        for m,w,q,_ in G[n]:
            if d+w<D.get(m,1e18):D[m]=d+w;prev[m]=(n,q);heapq.heappush(h,(d+w,m))
    o=[];n=b
    while n!=a:n,q=prev[n];o=q+o
    return o
stops=[(7.2846,43.6990),(7.3115,43.7040),(7.3330,43.7075),(7.3625,43.7225),(7.4215,43.7345)]
ids=[near(*s) for s in stops];path=[]
for a,b in zip(ids,ids[1:]):path+=go(a,b)
o=[path[0]]
for p in path: # retire les allers-retours aux points de passage
    if len(o)>1 and o[-2]==p:o.pop()
    elif p!=o[-1]:o.append(p)
L=sum(math.hypot((b[0]-a[0])*K,b[1]-a[1])*111320 for a,b in zip(o,o[1:]));print('route m',L,len(o))
json.dump([[round(x,5),round(y,5)] for x,y,*_ in o],open(out+'/route.json','w'),separators=(',',':'))
json.dump({'type':'Feature','properties':{},'geometry':{'type':'LineString','coordinates':json.load(open(out+'/route.json'))}},open(out+'/line.json','w'),separators=(',',':'))
