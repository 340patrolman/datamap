# -*- coding: utf-8 -*-
# 🛣 빠진 차선 채우기 — 서울시 T-GIS 도로 면은 있는데 차선이 비어 있는 토막을 찾아, 근거가 맞는 곳만 채운다 → data/lane-fill/
#   python3 tools/signal/lane-fill-bake.py [datamap-tiles 폴더]      (통신 없음 · 서울 25개 구 약 2~3분 · numpy scipy shapely)
#   2026-12-25 형님 「데이터지도에 부분적으로 차로표시가 없는 곳들이 여러 군데 있더라구 · 확대해서 일일이 찾아봐야 해서」 「차로가 없으면 실재하는 차로를 찾아서 넣어줘」
#   원래 자료(data/tgis-lane)는 고치지 않는다. 채운 선은 따로 두고 줄마다 근거를 적는다. 근거가 모자라거나 자료끼리 다른 곳은 채우지 않고 check.json 에 적는다.
#   찾는 법 = 큰길(OSM 등급 1~5 · 골목은 차로 2 이상만)을 5m 마다 가로로 잘라 도로 면·중앙선·교통섬·안전지대·연석(주정차금지선) 사이에 5.8m 넘게 빈 자리(차로 둘 폭)를 찾는다.
#   근거 = ① src 차로 수(국가 표준노드링크 2026-09-14판 · OpenStreetMap)가 빈 폭과 맞음(차로 폭 2.7~3.95m) ② arrow 노면 화살표가 차로마다 있음(T-GIS) ③ near 앞뒤의 그려진 차선이 이어짐
#   시험 = 이미 차선이 다 그려진 토막에서 둘레 100m 의 선을 가리고 맞혀 본다(배우는 길과 재는 길을 나눔) — 근거 묶음마다 맞은 비율이 0.88 을 넘는 것만 쓴다. 결과는 index.json test 칸.
#   tgis-lane·lane-approx·pk-seoul 을 다시 구우면 이것도 다시. 칸 꼴은 lane-approx 와 같다(종류 A 점선).
import os, sys, json, glob, math, time, bisect, pickle, collections, datetime
import numpy as np, shapely
from shapely import STRtree
from scipy.spatial import cKDTree
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
R = ROOT + '/'
TILES = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(ROOT), 'datamap-tiles')
OUTD = os.path.join(ROOT, 'data', 'lane-fill')
LON0,LAT0,KX,KY=127.01,37.49,88800.,111000.
W=lambda lon,lat:((lon-LON0)*KX,(LAT0-lat)*KY)
LL=lambda x,z:(LAT0-z/KY,LON0+x/KX)
def dec(a,o):
    q=np.array(a,float).reshape(-1,2).cumsum(0)/10; return q+np.array(o)
def lanes(dirn,kinds):
    out={k:[] for k in kinds}
    for p in glob.glob(R+dirn+'/*.json'):
        if os.path.basename(p) in ('index.json','check.json'): continue
        c=json.load(open(p))
        for k in kinds:
            for a in c['k'].get(k,[]):
                if len(a)>=4: out[k].append(dec(a,c['o']))
    return out
def surf():
    P=[]
    for p in glob.glob(R+'data/tgis-lane/*.json'):
        if os.path.basename(p) in ('index.json','check.json'): continue
        c=json.load(open(p))
        for rs in c['k'].get('R',[]):
            r=[dec(a,c['o']) for a in rs if len(a)>=6]
            if r: P.append(shapely.Polygon(r[0],[x for x in r[1:]]))
    return P
def gus():
    d=json.load(open(R+'data/base/sgg.json'));G={}
    for g in d['sgg']:
        if g.get('sido')=='서울특별시':
            G[g['name']]=g
    return G
def osm(tiles=True):
    fs=[R+'gargo/pk-seoul/core.json']+(sorted(glob.glob(R+'gargo/pk-seoul/t/*.json')) if tiles else [])
    core=json.load(open(fs[0]));bx,by=core['base'];N={};S=[]
    J=[core]+[json.load(open(f)) for f in fs[1:]]
    for j in J:
        for n in j['nodes']: N[n[0]]=(n[1],n[2])
    for j in J:
        for s in j['segs']:
            a,b=N[s[1]],N[s[2]]
            pts=[a]
            if s[9]>=0:
                g=np.array(j['geo'][s[9]]).reshape(-1,2).cumsum(0)+np.array(a); pts+= [tuple(p) for p in g]
            pts.append(b)
            P=np.array([W((bx+p[0])/1e6,(by+p[1])/1e6) for p in pts])
            S.append(dict(id=s[0],a=s[1],b=s[2],L=s[3],ms=s[4],c=s[5],nm=core['names'][s[6]] if s[6]>=0 else '',way=s[7],d=s[8],n=s[11],flat=None,itsf=core['links'][s[14]] if s[14]>=0 else None,itsr=core['links'][s[15]] if s[15]>=0 else None,P=P,tl=core['tl'][s[16]] if len(s)>16 and s[16]>=0 else None))
    return S,N

def prepare():
    STEP=5.;HW=26.;t0=time.time()
    S,N=osm();G=gus()
    gp={n:shapely.union_all([shapely.make_valid(shapely.Polygon([W(*p) for p in r])) for r in g['rings']]) for n,g in G.items()}
    S=[s for s in S if s['c']<=5 or (s['c']==6 and s['n']>=2)]
    mid=np.array([s['P'][len(s['P'])//2] if len(s['P'])>2 else s['P'].mean(0) for s in S])
    gn=np.array(['']*len(S),dtype=object)
    for n,p in gp.items(): gn[shapely.contains_xy(p,mid[:,0],mid[:,1])]=n
    k=gn!='';S=[s for s,i in zip(S,k) if i];gn=gn[k]
    nb=collections.defaultdict(set);P0={}
    for s in S: nb[s['a']].add(s['b']);nb[s['b']].add(s['a']);P0[s['a']]=s['P'][0];P0[s['b']]=s['P'][-1]
    from scipy.spatial import cKDTree
    JT=cKDTree(np.array([P0[n] for n,v in nb.items() if len(v)>=3]))
    rows=[]
    for i,s in enumerate(S):
        P=s['P'];dd=np.diff(P,axis=0);d=np.hypot(*dd.T);L=d.sum()
        if L<3: continue
        cum=np.r_[0,d.cumsum()];st=np.arange(STEP/2,L,STEP)
        k=np.clip(np.searchsorted(cum,st,side='right')-1,0,len(d)-1);u=dd[k]/np.maximum(d[k],1e-6)[:,None]
        xy=P[k]+u*(st-cum[k])[:,None]
        for q,v,t in zip(xy,u,st): rows.append((i,t,q[0],q[1],v[0],v[1]))
    A=np.array(rows);n=len(A);XY=A[:,2:4];U=A[:,4:6];Rv=np.c_[-U[:,1],U[:,0]]
    jd=JT.query(XY)[0];pts=shapely.points(XY)
    TU=[];BR=[]
    for p in glob.glob(os.path.join(TILES,'t','*.json')):
        j=json.load(open(p))
        for c in 'mpstlr':
            for f in j['roads'].get(c,[]):
                if f[1]&3:
                    q=np.array(f[2:],float).reshape(-1,2).cumsum(0)
                    if len(q)>1:(TU if f[1]&2 else BR).append(shapely.LineString(q))
    def near(gm,r):
        if not gm: return np.zeros(n,bool)
        a,b=STRtree(gm).query(pts,predicate='dwithin',distance=r);m=np.zeros(n,bool);m[np.unique(a)]=1;return m
    tun=near(TU,2.);br=near(BR,2.)
    cs=shapely.linestrings(np.stack([XY-Rv*HW,XY+Rv*HW],1))
    def polys(k):
        out=[]
        for p in glob.glob(R+'data/tgis-lane/*.json'):
            if os.path.basename(p) in ('index.json','check.json'): continue
            c=json.load(open(p))
            for rs in c['k'].get(k,[]):
                if k in 'zw': rs=[rs]
                r=[dec(a,c['o']) for a in rs if len(a)>=6]
                if r: out.append(shapely.make_valid(shapely.Polygon(r[0],r[1:])))
        return np.array(out,dtype=object)
    def ival(PO,gap):
        ia,ib=STRtree(PO).query(cs,predicate='intersects')
        g,gi=shapely.get_parts(shapely.intersection(cs[ia],PO[ib]),return_index=True)
        ty=shapely.get_type_id(g)==1;g,gi=g[ty],gi[ty]
        c=np.stack([shapely.get_coordinates(shapely.get_point(g,0)),shapely.get_coordinates(shapely.get_point(g,-1))],1)
        k=ia[gi];o=((c-XY[k][:,None])*Rv[k][:,None]).sum(2);lo,hi=o.min(1),o.max(1)
        od=np.lexsort((lo,k));k,lo,hi=k[od],lo[od],hi[od];out={}
        for a,b,c_ in zip(k.tolist(),lo.tolist(),hi.tolist()):
            v=out.setdefault(a,[])
            if v and b<=v[-1][1]+gap: v[-1][1]=max(v[-1][1],c_)
            else: v.append([b,c_])
        return out
    IV={'R':ival(polys('R'),.4)}
    for k in 'Izw': IV[k]=ival(polys(k),.2)
    OFF={}
    def cross(dirn,kinds,mincos=.93):
        D=lanes(dirn,kinds)
        for k in kinds:
            seg=np.concatenate([np.stack([q[:-1],q[1:]],1) for q in D[k] if len(q)>1]+[np.zeros((0,2,2))])
            e=seg[:,1]-seg[:,0];l=np.hypot(*e.T);ok=l>.2;seg=seg[ok];e=e[ok]/l[ok][:,None]
            ia,ib=STRtree(shapely.linestrings(seg)).query(cs,predicate='intersects')
            par=np.abs((U[ia]*e[ib]).sum(1))>mincos;ia,ib=ia[par],ib[par]
            w=seg[ib,0]-XY[ia];ex,ez=e[ib].T;rx,rz=Rv[ia].T;lam=(w[:,0]*ez-w[:,1]*ex)/(rx*ez-rz*ex);OFF[k]=(ia,lam)
    cross('data/tgis-lane',list('lemnbuvgqp'));cross('data/lane-approx',['A','E'])
    # arrows with heading
    AR=[]
    for p in glob.glob(R+'data/tgis-lane/*.json'):
        if os.path.basename(p) in ('index.json','check.json'): continue
        c=json.load(open(p))
        for a in c['k'].get('a',[]): AR.append((c['o'][0]+a[0]/10,c['o'][1]+a[1]/10,a[2],a[3]))
    return dict(S=S,gn=gn,A=A,jd=jd,tun=tun,br=br,IV=IV,OFF=OFF,AR=AR)

def load():
    D=prepare();A=D['A'];n=len(A)
    H={}
    for k,(a,l) in D['OFF'].items():
        od=np.lexsort((l,a));a,l=a[od],l[od];H[k]=(np.searchsorted(a,np.arange(n+1)),l)
    D['H']=H;D['n']=n;return D
def at(D,k,i):
    st,l=D['H'][k];return l[st[i]:st[i+1]].tolist()
def merge(v,t=.8):
    v=sorted(v);o=[]
    for x in v:
        if o and x-o[-1][-1]<=t:o[-1].append(x)
        else:o.append([x])
    return [sum(q)/len(q) for q in o]
def section(D,i,flip=False,drop=False,kinds='lnbvAE',arw=(),vb=None):
    """returns list of slots [a,b,right_kind,dividers] in travel frame (left -, right +) of the surface interval holding 0"""
    f=-1 if flip else 1
    iv=D['IV']['R'].get(i)
    if not iv: return None
    s=min(iv,key=lambda v:0 if v[0]<=0<=v[1] else min(abs(v[0]),abs(v[1])))
    if s[0]>3 or s[1]<-3: return None
    A,B=(s if f>0 else (-s[1],-s[0]))
    fl=lambda v:[f*x for x in v]
    bar=[]
    for x in merge(fl(at(D,'m',i)+at(D,'u',i)+at(D,'v',i))): bar.append((x-.15,x+.15,'m'))
    for k in 'Izw':
        for a,b in D['IV'][k].get(i,()):
            if f<0:a,b=-b,-a
            if b-a>=.6: bar.append((a,b,k))
    bb=merge(fl(at(D,'b',i)))
    # two bus-lane lines 5.5-8.5 m apart with nothing between: the centre line runs midway (median bus lanes)
    for p,q in zip(bb,bb[1:]):
        if 5.5<=q-p<=8.5 and not any(a<q and b>p for a,b,k in bar) and not any(p+1<z<q-1 for z in fl(at(D,'l',i)+at(D,'n',i))): bar.append(((p+q)/2-.15,(p+q)/2+.15,'V'))
    if vb is not None and not any(a-1.2<vb<b+1.2 for a,b,k in bar): bar.append((vb-.15,vb+.15,'V'))
    bar=[(a,b,k) for a,b,k in bar if b>A and a<B];bar.sort()
    div=[] if drop else merge(sum((fl(at(D,k,i)) for k in kinds),[]))
    pq=merge(fl(at(D,'p',i)+at(D,'q',i)+at(D,'e',i)))
    slots=[];x=A;lk='S'
    for a,b,k in bar+[(B,B,'S')]:
        if a-x>=2.4:
            l,r,rk,lkk=x,a,k,lk
            q=[z for z in pq if l<=z<=r]
            if q and r-q[-1]<=(16. if rk=='S' else 6.) and q[-1]-l>2.4 and not any(z>q[-1]+1 for z in div if z<r) and not any(q[-1]+1.2<z<r for z in arw): r=q[-1];rk='q'
            if q and q[0]-l<=(1.6 if lkk!='S' else 16.) and r-q[0]>2.4 and not any(z<q[0]-1 for z in div if z>l) and not any(l<z<q[0]-1.2 for z in arw): l=q[0];lkk='q'
            slots.append([l,r,lkk,rk,[z for z in div if l+1.6<z<r-1.2]])
        if b>x:x=b;lk=k
    return dict(b=len(merge(at(D,'b',i))),A=A,B=B,slots=slots,bar=bar)

GR={'its':'src','osm':'src','itsb':'srcb','osmb':'srcb','arrow':'arrow','arrowfull':'arrow','bridge':'near','near':'near','nearw':'near','bridgew':'near','whole':'whole','pair':'arrow'}
WT={'arrowfull':25,'bridgew':10,'bridge':7,'nearw':8,'its':9,'osm':8,'near':5,'arrow':2,'itsb':1,'osmb':1}
def cand(ev):
    ev={k:v for k,v in ev.items() if k!='na'}
    by=collections.defaultdict(list)
    for k,v in ev.items(): by[len(v)].append(k)
    best=None
    for cnt,ks in by.items():
        g={}
        for k in ks: g[GR[k]]=max(g.get(GR[k],0),WT[k])
        s=sum(g.values())
        if cnt and (best is None or s>best[0]): best=(s,cnt,ks,g)
    if not best: return None
    s,cnt,ks,g=best
    conf=[k for c,kk in by.items() if c!=cnt for k in kk if k not in('itsb','osmb')]
    for k in ['bridgew','bridge','arrowfull','nearw','near','its','osm','arrow','itsb','osmb']:
        if k in ks: return ev[k],ks,conf,g
def key(d):
    return tuple(sorted({GR[k]+('*' if k in('arrowfull','bridgew','nearw') else '') for k in d[1]}-{'srcb'})),tuple(sorted({GR[k] for k in d[2]}))
TAB=None
def decide(ev,thr=.88):
    global TAB
    d=cand(ev)
    if not d: return None
    n,a=TAB.get(key(d),(0,0))
    return d[:3] if n>=30 and a>=thr else None
def classify(x):
    i,f,k,x0,x1,lk,rk,known,src,ev=x[:10];w=x1-x0
    d=decide(ev)
    if d: return 'fill',d
    # drawn lines already account for every lane the road data knows: the rest is shoulder, bus bay or kerb space
    if src and max(src.values())==1 and known==0 and w<(10 if rk!='S' else 14): return 'full',None   # 한 차로 연결로
    if src and rk!='d' and known+1>=max(src.values()) and w<8.5+ (6 if rk=='S' else 0) and ev.get('na',0)<2: return 'full',None
    return ('noev' if len(ev)<=1 else 'open'),None

ITS={}
for f in ['nav-express','nav-arterial','nav-six']:
    for l in json.load(open(R+'data/%s.json'%f))['links']: ITS[l[0]]=l[6]
D=load();S=D['S'];AA=D['A'];ii=AA[:,0].astype(int);XY=AA[:,2:4];U=AA[:,4:6];jd=D['jd'];tun=D['tun']
first=np.searchsorted(ii,np.arange(len(S)));last=np.searchsorted(ii,np.arange(len(S)),side='right')
AR=D['AR'];ARX=np.array([(a[0],a[1]) for a in AR]);ART=cKDTree(ARX);ARD=np.array([(math.cos(math.radians(a[2])),-math.sin(math.radians(a[2]))) for a in AR])
def chains():
    out=collections.defaultdict(list)
    fr=lambda s:(s['a'],s['b']) if s['d']!=2 else (s['b'],s['a'])
    for i,s in enumerate(S): out[(fr(s)[0],s['nm'],s['d']==3)].append(i)
    hd=lambda i,end:(lambda P:(P[-1]-P[-2]) if end else (P[1]-P[0]))(S[i]['P'] if S[i]['d']!=2 else S[i]['P'][::-1])
    nx={};pv={}
    for i,s in enumerate(S):
        c=[j for j in out[(fr(s)[1],s['nm'],s['d']==3)] if j!=i and fr(S[j])[1]!=fr(s)[0] and j not in pv]
        v=hd(i,1);best=None
        for j in c:
            w=hd(j,0);q=float(v@w)/(np.hypot(*v)*np.hypot(*w)+1e-9)
            if q>.7 and (best is None or q>best[0]): best=(q,j)
        if best: nx[i]=best[1];pv[best[1]]=i
    seen=set();C=[]
    for i in list(range(len(S))):
        if i in pv or i in seen: continue
        c=[];j=i
        while j is not None and j not in seen: seen.add(j);c.append(j);j=nx.get(j)
        C.append(c)
    for i in range(len(S)):
        if i in seen: continue
        c=[];j=i
        while j is not None and j not in seen: seen.add(j);c.append(j);j=nx.get(j)
        C.append(c)
    return C
def carriage(i,flip,two,drop,vb=None):
    r=section(D,i,flip,drop,arw=[o for ds,o in arrows(i,flip) if abs(ds)<30],vb=vb)
    if not r: return None
    if two:
        bars=[b for b in r['bar'] if b[2] in 'mIzV' and abs((b[0]+b[1])/2)<=7]
        if not bars: return None
        c=min(bars,key=lambda b:abs((b[0]+b[1])/2))
        q=[s for s in r['slots'] if s[0]>=c[1]-1.7 and s[0]<c[1]+3]
        if not q:return None
        return q[0]+[r['b']]
    q=[s for s in r['slots'] if s[0]<=0<=s[1]] or [s for s in r['slots'] if min(abs(s[0]),abs(s[1]))<4]
    if not q: return None
    q=min(q,key=lambda s:abs((s[0]+s[1])/2))
    return q+[r['b']]
def nsrc(i,flip):
    s=S[ii[i]];lk=s['itsr'] if flip else s['itsf']
    o={}
    if lk in ITS and ITS[lk]: o['its']=ITS[lk]
    if s['n'] and s['n']<=6: o['osm']=s['n']
    return o
def arrows(i,flip):
    """arrow offsets near station i in travel frame: list of (ds,off)"""
    f=-1 if flip else 1;u=U[i]*f;r=np.array([-u[1],u[0]]);o=[]
    for k in ART.query_ball_point(XY[i],62):
        d=ARX[k]-XY[i];ds=float(d@u);of=float(d@r)
        if abs(ds)<=60 and abs(of)<=24 and float(ARD[k]@u)>.8: o.append((ds,of))
    return o
MINGAP=5.8
def solve(q,src,arw,before,after,x0,x1,rk,known):
    """predict dividers in free space [x0,x1]; returns (list offsets, evidence set, votes)"""
    w=x1-x0;ev={};NA=[0]
    # neighbour completes: dividers relative to left bound
    def rel(o):
        if o is None: return None
        dist,qa,dv,wd,kd=o;sh=q[0]-qa
        return dist,[d+sh for d in dv if x0+1.6<d+sh<x1-1.2],abs(wd-(q[1]-q[0]))<(.5 if kd!='S' and q[3]!='S' else .3)
    b,a=rel(before),rel(after)
    if b and a and len(b[1])==len(a[1]) and b[1] and max(abs(x-y) for x,y in zip(b[1],a[1]))<2.2:
        t=b[0]/(b[0]+a[0]+1e-6);ev['bridge']=[x+(y-x)*t for x,y in zip(b[1],a[1])]
    near=min([z for z in (b,a) if z and z[1]],key=lambda z:z[0],default=None)
    if near and near[0]<=60: ev['near']=near[1]
    nw=min([z for z in (b,a) if z and z[1] and z[2]],key=lambda z:z[0],default=None)
    if nw: ev['nearw']=nw[1]
    if 'bridge' in ev and (b[2] and a[2] or b[0]+a[0]<=60): ev['bridgew']=ev['bridge']
    # arrows: nearest row having most arrows in the space
    A=[(ds,of) for ds,of in arw if x0+.7<of<x1-.7]
    if A:
        rows=collections.defaultdict(list)
        for ds,of in sorted(A): 
            k=next((r for r in rows if abs(r-ds)<5),ds);rows[k].append(of)
        best=max(rows.items(),key=lambda kv:(len(kv[1])-abs(kv[0])/40))
        c=merge(best[1],1.3)
        if len(c)>=1:
            dv=[(p+r)/2 for p,r in zip(c,c[1:])]
            if all(2.4<=r-p<=4.3 for p,r in zip(c,c[1:])):
                # extend by one lane when room remains on either side
                pre=c[0]-x0;post=x1-c[-1]
                full=[]
                if pre>=4.4 and pre<=5.6+0: full.append(c[0]-1.6)
                full+=dv
                if post>=4.4 and rk!='S' and post<=5.6: full.append(c[-1]+1.6)
                if pre<=5.6 and (post<=5.6 or rk=='S'): 
                    ev['arrow' if not (1.<=pre<=2.7 and 1.<=post<=(2.9 if rk!='S' else 6.5)) else 'arrowfull']=full; NA[0]=len(c)
    ss=dict(src)
    if q[5]:
        for k,N in src.items(): ss[k+'b']=N+1
    for k,N in ss.items():
        m=N-known
        if m<1: continue
        if rk!='S':
            if 2.7<=w/m<=3.95: ev[k]=[x0+w*j/m for j in range(1,m)]
        else:
            if 2.75*m<=w<=3.5*m+4.5:
                lw=min(3.25,w/m);ev[k]=[x0+lw*j for j in range(1,m)]
    ev['na']=NA[0]
    return ev
def work(args):
    c,mode=args;out=[]
    two=S[c[0]]['d']==3
    for back in ([False,True] if two else [False]):
        st=[]
        for g in (c[::-1] if back else c):
            r=range(first[g],last[g]);fl=S[g]['d']==2 or back
            for i in (reversed(r) if fl else r): st.append((i,fl))
        n=len(st)
        if n<3: continue
        Q=[carriage(i,f,two,False) for i,f in st]
        # centre line missing at a station: borrow it from the stations before and after (both within 60 m, agreeing within 3 m)
        cen=[q[0] if q and q[2] in 'mIz' else None for q in Q];vc=[False]*n
        good=[k for k in range(n) if cen[k] is not None]
        for k in range(n):
            p=bisect.bisect_left(good,k)
            pr=[g for g in good[max(0,p-4):p] if k-g<=30];nx_=[g for g in good[p+(p<len(good) and good[p]==k):][:4] if g-k<=30]
            if len(pr)<2 or len(nx_)<2: continue
            a=float(np.median([cen[g] for g in pr]));b=float(np.median([cen[g] for g in nx_]))
            if abs(a-b)>(3 if nx_[0]-pr[-1]<=20 else 1.5): continue
            e=a+(b-a)*(k-pr[-1])/(nx_[0]-pr[-1])
            if cen[k] is None or cen[k]<e-2.6:
                q=carriage(st[k][0],st[k][1],two,False,vb=e)
                if q and q[0]>=e-1.5: Q[k]=q;vc[k]=True
        def iscomp(q,dv):
            p=[q[0]]+dv+[q[1]];sp=[y-x for x,y in zip(p,p[1:])]
            lim=[5.4]*(len(sp)-1)+[7.5 if q[3]=='S' else 5.4]
            return len(sp)>1 and all(x<=l for x,l in zip(sp,lim))
        comp=[bool(q) and iscomp(q,q[4]) for q in Q];DV=[q[4] if q else [] for q in Q];real=list(comp)
        test=mode=='hold';todo=[]
        for k in range(n):
            i,f=st[k];q=Q[k]
            if not q or jd[i]<18 or tun[i]: continue
            if test and (not comp[k] or k%7 or at(D,'A',i) or at(D,'E',i) or vc[k] or q[2]=='V'): continue
            if not test and comp[k]: continue
            todo.append(k)
        excl=10 if test else 0   # hold-out: pretend the 100 m around has no lines
        for rnd in range(1 if test else 3):
            nxt=[];new={}
            for k in todo:
                i,f=st[k];q=Q[k]
                bi=next((j for j in range(k-1,max(-1,k-25),-1) if comp[j] and k-j>excl),None);ai=next((j for j in range(k+1,min(n,k+25)) if comp[j] and j-k>excl),None)
                mk=lambda j:(abs(j-k)*5.,Q[j][0],DV[j],Q[j][1]-Q[j][0],Q[j][3]) if j is not None else None
                src=nsrc(i,f);arw=arrows(i,f)
                dv=[] if test else q[4];p=[q[0]]+dv+[q[1]];sp=list(zip(p,p[1:]));res=[];add=[];allok=True
                for z,(x0,x1) in enumerate(sp):
                    rk=q[3] if z==len(sp)-1 else 'd'
                    if x1-x0<(7.2 if rk=='S' else MINGAP): continue
                    known=sum(1 for y,(a,b) in enumerate(sp) if y!=z and b-a>=2.3)
                    ev=solve(q,src,arw,mk(bi),mk(ai),x0,x1,rk,known)
                    x=(i,f,k,x0,x1,q[2],rk,known,src,ev,q[4] if test else None,c[0],back,vc[k],q[0],q[1],q[4])
                    if test: out.append(x);continue
                    t,d=classify(x);res.append((x,t,d,rnd))
                    if t=='fill': add+=d[0]
                    elif t!='full': allok=False
                if test: continue
                if allok and add: new[k]=sorted(dv+add)
                if allok or rnd==2: out+=res
                else: nxt.append(k);last_=res
            for k,v in new.items(): DV[k]=v;comp[k]=iscomp(Q[k],v)
            todo=nxt
            if not new and rnd<2 and not test:
                # nothing changed: emit what is left as it stands
                pass
    return out


def learn():
    # 가려 놓고 맞히기 — 길 묶음 번호의 홀짝으로 배우는 쪽과 재는 쪽을 나눈다
    global TAB
    H=run('hold');C=collections.defaultdict(lambda:[0,0])
    for x in H:
        if not x[11]%2: continue
        d=cand(x[9])
        if d: C[key(d)][0]+=1;C[key(d)][1]+=len(d[0])==len(x[10])
    TAB={k:(v[0],v[1]/v[0]) for k,v in C.items()}
    T=[x for x in H if not x[11]%2];n=ok=0;er=[]
    for x in T:
        d=decide(x[9])
        if d:
            n+=1
            if len(d[0])==len(x[10]): ok+=1;er.append(np.mean([abs(a-b) for a,b in zip(d[0],x[10])]))
    return {'시험한 자리':len(T),'답을 낸 비율':round(n/len(T),3),'차로 수가 맞은 비율':round(ok/n,3),'차선 자리 어긋남 m(가운데값·90%)':[round(float(v),2) for v in np.percentile(er,[50,90])]}
def pmap(fn,C):
    if hasattr(os,'fork') and (os.cpu_count() or 1)>1:
        from multiprocessing import get_context
        with get_context('fork').Pool(min(4,os.cpu_count())) as p: return [x for o in p.imap(fn,C,50) for x in o]
    return [x for c in C for x in fn(c)]
def run(mode): return pmap(work,[(c,mode) for c in chains()])
def whole_all(idx):
    # 중앙선까지 비어 있는 길 — 양쪽 연석 사이 폭이 두 방향 차로 수의 합과 맞고(차로 폭 2.9~3.7m), 노면 화살표·남아 있는 차선이 그 나눔과 어긋나지 않는 곳만
    fl=np.array([S[i]['d']==2 for i in ii]);one=np.array([S[i]['d']!=3 for i in ii]);UU=U*np.where(fl,-1,1)[:,None]
    nms=np.array([S[i]['nm'] for i in ii],dtype=object);T=cKDTree(XY)
    def fit(i,truth):
        f=bool(fl[i])
        if one[i]:
            js=np.array(T.query_ball_point(XY[i],32));js=js[one[js]&((UU[js]@UU[i])<-.9)]
            if not len(js): return None
            d=XY[js]-XY[i];al=np.abs(d@UU[i]);la=d@np.array([-UU[i][1],UU[i][0]]);k=(al<4)&(la<-3)&(nms[js]==nms[i])
            if not k.any(): return None
            j=int(js[np.where(k)[0][la[k].argmax()]]);B=set(nsrc(j,bool(fl[j])).values())
        else: B=set(nsrc(i,True).values())
        A=set(nsrc(i,f).values())
        if not A or not B: return None
        FW=arrows(i,f);r=section(D,i,f,arw=[o for ds,o in FW if abs(ds)<30])
        if not r: return None
        if truth:
            if len(r['bar'])!=1 or r['bar'][0][2]!='m' or len(r['slots'])!=2: return None
            l,q=r['slots'];cen=(r['bar'][0][0]+r['bar'][0][1])/2;kn=l[4]+q[4]
            for z in (l,q):
                w=[z[0]]+z[4]+[z[1]]
                if max(b-a for a,b in zip(w,w[1:]))>5.2: return None
            x0,x1,ka,kb=l[0],q[1],l[2],q[3];tr=(len(l[4])+1,len(q[4])+1);kn=kn[::3]   # 셋 가운데 하나만 남기고 가린다
        else:
            if r['bar'] or len(r['slots'])!=1: return None
            q=r['slots'][0];x0,x1,ka,kb=q[0],q[1],q[2],q[3];kn=q[4];tr=None
        if ka!='q' or kb!='q': return None
        w=x1-x0;cs={(a,b) for a in A for b in B if 2.9<=w/(a+b)<=3.7}
        if len(cs)!=1: return None
        a,b=cs.pop();n=a+b;g=w/n;c=x0+g*b
        F=[o for ds,o in FW if x0<o<x1];K=[-o for ds,o in arrows(i,not f) if x0<-o<x1]
        if F or K:
            if any(o<=c-.3 for o in F) or any(o>=c+.3 for o in K): return None
            if np.mean([abs(((o-x0)/g)%1-.5)<.28 for o in F+K])<.75: return None
        if any(min(abs(z-(x0+g*j)) for j in range(0,n+1))>=.55 for z in kn): return None
        return f,[x0+g*j for j in range(1,n)],b-1,(tr and (tr==(b,a),abs(c-cen))),(x0,x1)
    T0=[z for z in (fit(i,True) for i in range(0,len(XY),23) if jd[i]>30 and not tun[i]) if z]
    test={'시험한 자리':len(T0),'양쪽 차로 수가 모두 맞은 비율':round(float(np.mean([z[3][0] for z in T0])),3),'중앙선 자리 어긋남 m(가운데값·90%)':[round(float(v),2) for v in np.percentile([z[3][1] for z in T0 if z[3][0]],[50,90])]}
    return {i:z for i,z in ((i,fit(i,False)) for i in idx) if z},test
def pair_mid(i,f):
    # 같은 줄에 나란한 노면 화살표 둘(2.6~4.0m) = 그 사이에 차선 하나. 화살표 줄 앞뒤 12m, 또는 70m 안 두 화살표 줄 사이를 잇는다
    A=[z for z in arrows(i,f)];rows=[]
    for ds,o in sorted(A):
        if rows and ds-rows[-1][0]<4: rows[-1][1].append(o)
        else: rows.append([ds,[o]])
    M=[]
    for ds,v in rows:
        v=merge(v,1.);M+=[(ds,(a+b)/2) for a,b in zip(v,v[1:]) if 2.6<=b-a<=4.]
    if not M: return []
    o=[]
    for p in M:
        for q in M:
            if p[0]<=0<q[0] and q[0]-p[0]<=70 and abs(p[1]-q[1])<=1.2: o.append((min(-p[0],q[0]),p[1]-(q[1]-p[1])*p[0]/(q[0]-p[0])))
    for p in M:
        if abs(p[0])<=12 and not any(abs(p[1]-z[1])<1.3 for z in o): o.append((abs(p[0]),p[1]))
    o.sort();k=[]
    for d,z in o:
        if not any(abs(z-y)<2.2 for y in k): k.append(z)
    return k
def pair_work(c):
    out=[];two=S[c[0]]['d']==3
    for back in ([False,True] if two else [False]):
        k=-1
        for g in (c[::-1] if back else c):
            r=range(first[g],last[g]);fl=S[g]['d']==2 or back
            for i in (reversed(r) if fl else r):
                k+=1
                if jd[i]<18 or tun[i]: continue
                P=pair_mid(i,fl)
                if not P: continue
                q=section(D,i,fl)
                if not q: continue
                s=-1 if fl else 1;dv=[s*z for z in sum((at(D,t,i) for t in 'lnbvmu'),[])]
                for z in P:
                    if not q['A']+1.5<z<q['B']-1.5 or any(b[0]<z+1.3 and b[1]>z-1.3 for b in q['bar']): continue
                    e=min([abs(y-z) for y in dv],default=9.)
                    out.append((i,fl,k,z,e,c[0],back))
    return out
def ptof(i,f,o):
    u=U[i]*(-1 if f else 1);return XY[i]+np.array([-u[1],u[0]])*o
def junctions(need):
    # 35도 넘게 엇갈리는 다른 큰길의 폭 안 = 교차로 안(실제로도 차선이 없다)
    half=np.array([min(22.,max(5.,(s['n'] or 1)*(3.3 if s['d']!=3 else 6.6)/2))+7 for s in S])
    T=cKDTree(XY);inj=np.zeros(len(XY),bool)
    for i,js in zip(need,T.query_ball_point(XY[need],30)):
        js=np.array(js);js=js[ii[js]!=ii[i]]
        if not len(js): continue
        js=js[np.abs((U[js]@U[i]))<.82]
        if not len(js): continue
        d=XY[i]-XY[js];al=np.abs((d*U[js]).sum(1));pe=np.abs(d[:,0]*U[js][:,1]-d[:,1]*U[js][:,0])
        inj[i]=bool(((al<4)&(pe<half[ii[js]])).any())
    return inj
def smooth(v,w=4):
    v=np.asarray(v,float);n=len(v);o=np.zeros(n)
    for j in range(n):
        a,b=max(0,j-w),min(n,j+w+1);h=min(j-a,b-1-j);o[j]=v[j-h:j+h+1].mean() if h else (np.median(v[a:b]) if n>2 else v[j])
    return o
def polyk(k,buf):
    o=[]
    for p in glob.glob(R+'data/tgis-lane/*.json'):
        if p.endswith('index.json'): continue
        c=json.load(open(p))
        for rs in c['k'].get(k,[]):
            q=[dec(a,c['o']) for a in (rs if k in 'RI' else [rs]) if len(a)>=6]
            if q:
                g=shapely.make_valid(shapely.Polygon(q[0],q[1:]));o.append(shapely.buffer(g,buf) if buf else g)
    return np.array(o,dtype=object)
def geometry(X,inj):
    G=collections.defaultdict(dict)
    for x,t,d,rnd in X:
        if t=='fill' and not inj[x[0]]: G[(x[11],x[12])].setdefault(x[2],[]).append((x,d,rnd))
    # 차선 하나씩 앞뒤로 잇는다(옆으로 1.1m 안 · 15m 안) — 토막마다 차로 수가 달라져도 같은 자리의 선은 한 줄로 이어진다
    LN=[]
    for ck,K in G.items():
        act=[]
        for k in sorted(K):
            act=[r for r in act if k-r['k']<=4]
            for x,d,rnd in K[k]:
                i,f=x[0],x[1];u=U[i]*(-1 if f else 1);rt=np.array([-u[1],u[0]])
                for j,o in enumerate(d[0]):
                    p0=ptof(i,f,o);kd='C' if len(d)>3 and d[3]==j else 'A';best=None
                    for r in act:
                        if r['k']<k and r['kd']==kd:
                            dd=abs(float(np.dot(p0-r['p'],rt)))
                            if dd<1.1 and (best is None or dd<best[0]): best=(dd,r)
                    if best: r=best[1]
                    else: r=dict(kd=kd,rows=[]);act.append(r);LN.append(r)
                    r['k']=k;r['p']=p0;r['rows'].append((i,f,o,d))
    RUN,LN=LN,[]
    for r in RUN:
        if len(r['rows'])<4: continue
        ev=collections.Counter(GR[e][:3] for q in r['rows'] for e in set(q[3][1]));cf=collections.Counter(GR[e][:3] for q in r['rows'] for e in set(q[3][2]))
        of=smooth([q[2] for q in r['rows']]);P=[ptof(q[0],q[1],o) for q,o in zip(r['rows'],of)]
        P=[p for a,p in enumerate(P) if a==0 or np.hypot(*(p-P[a-1]))>1.5]
        if len(P)<3: continue
        P=np.array(P);v=P[0]-P[1];v/=np.hypot(*v)+1e-9;w=P[-1]-P[-2];w/=np.hypot(*w)+1e-9
        LN.append((shapely.LineString(np.vstack([P[0]+v*2.5,P,P[-1]+w*2.5])),r,ev,cf,r['kd']))
    # 횡단보도·교통섬·안전지대 위, 이미 있는 선 옆 1.3m 는 긋지 않는다
    cut=np.concatenate([polyk('c',2.5),polyk('I',.4),polyk('z',.2),polyk('w',.2)])
    rl=lanes('data/tgis-lane',list('lnbmuve'));ap=lanes('data/lane-approx',['A','E'])
    real=np.array([shapely.LineString(p) for q in (rl,ap) for k in q for p in q[k]],dtype=object)
    L=np.array([l[0] for l in LN],dtype=object);c=collections.defaultdict(list);e=collections.defaultdict(list)
    for i,j in zip(*STRtree(cut).query(L,predicate='intersects')): c[i].append(cut[j])
    for i,j in zip(*STRtree(real).query(L,predicate='dwithin',distance=1.3)): e[i].append(real[j])
    OUT=[]
    for i,(g,r,ev,cf,kd) in enumerate(LN):
        if i in c: g=shapely.difference(g,shapely.union_all(c[i]))
        if i in e: g=shapely.difference(g,shapely.buffer(shapely.union_all(e[i]),1.3))
        OUT+=[(q,r,ev,cf,kd) for q in shapely.get_parts(g) if q.length>=18]
    # OSM 길 둘이 같은 차로 위를 지나면 긴 선 하나만
    OUT.sort(key=lambda o:-o[0].length);kept=[];cell=collections.defaultdict(list)
    for q,r,ev,cf,kd in OUT:
        n=max(2,int(q.length/5));p=shapely.get_coordinates(shapely.line_interpolate_point(q,np.linspace(0,1,n),normalized=True));hit=0
        for a in p:
            gx,gz=int(a[0]//4),int(a[1]//4)
            hit+=any(np.hypot(*(pp-a))<2.3 for dx in(-1,0,1) for dz in(-1,0,1) for pp,rid in cell.get((gx+dx,gz+dz),()))
        if hit/n>.25: continue
        for a in p: cell[(int(a[0]//4),int(a[1]//4))].append((a,r))
        kept.append((q,r,ev,cf,kd))
    return kept,real
def pieces(q,m=95.):
    # 칸 파일은 첫 점의 칸에 든다 — 길면 잘라 이웃 칸으로 넘긴다(lane-approx 와 같은 까닭)
    c=shapely.get_coordinates(shapely.simplify(q,.12));o=[[c[0]]];L=0.
    for a,b in zip(c,c[1:]):
        d=float(np.hypot(*(b-a)));n=max(1,int(math.ceil(d/m)))
        for t in range(1,n+1):
            p=a+(b-a)*t/n;o[-1].append(p);L+=d/n
            if L>=m: o.append([p]);L=0.
    return [x for x in o if len(x)>1]
def enc(P,o):
    out=[];px=pz=0
    for x,z in P:
        a,b=round((x-o[0])*10),round((z-o[1])*10);out+=[a-px,b-pz];px,pz=a,b
    return out
WHY={'c':'중앙선도 비어 있어 방향을 못 가름','x':'자료끼리 차로 수가 다름','w':'차로 수와 도로 폭이 안 맞음','n':'차로 수 자료가 없음','s':'근거는 있으나 토막이 짧거나 앞뒤가 이어지지 않음'}
def main():
    t0=time.time();test=learn();print('시험',test,round(time.time()-t0),'초')
    X=run('map');print('찾기',round(time.time()-t0),'초')
    inj=junctions(sorted({x[0][0] for x in X if x[1]!='full'}));
    wh,wtest=whole_all(sorted({x[0][0] for x in X if x[1] in('open','noev') and x[0][5] not in 'mIz' and not inj[x[0][0]]}));print('중앙선 빈 길',len(wh),wtest,round(time.time()-t0),'초')
    seen=set();Y=[]
    for x,t,d,rnd in X:
        z=wh.get(x[0])
        if z and t in('open','noev') and (x[12]==False):
            if (x[0],x[11]) in seen: continue
            seen.add((x[0],x[11]));x=list(x);x[1]=z[0];x[3],x[4]=z[4];x=tuple(x);Y.append((x,'fill',(z[1],['whole'],[],z[2]),rnd))
        else: Y.append((x,t,d,rnd))
    X=Y
    PR=pmap(pair_work,chains());E=[z[4] for z in PR if z[4]<1.75];ptest={'시험한 자리':len(E),'어긋남 0.8m 안':round(float(np.mean([e<.8 for e in E])),3),'차선 자리 어긋남 m(가운데값·90%)':[round(float(v),2) for v in np.percentile(E,[50,90])]}
    PR=[z for z in PR if z[4]>=1.75];pj=junctions(sorted({z[0] for z in PR}));print('나란한 화살표',len(PR),ptest,round(time.time()-t0),'초')
    kept,real=geometry(X+[((i,f,k,z-1.6,z+1.6,'','',0,{},{},None,c,b),'fill',([z],['pair'],[]),0) for i,f,k,z,e,c,b in PR if not pj[i]],inj)
    os.makedirs(OUTD,exist_ok=True)
    for f in glob.glob(os.path.join(OUTD,'*.json')): os.remove(f)
    cells=collections.defaultdict(lambda:{'A':[],'C':[],'s':[],'sc':[]});CELL=500.
    for q,r,ev,cf,kd in kept:
        half=len(r['rows'])*.3;code=''.join(c for c,k in (('i','src'),('w','arr'),('b','nea'),('c','who')) if ev.get(k,0)>half)+('x' if sum(cf.values())>half else '')
        for P in pieces(q):
            ci,cj=int(P[0][0]//CELL),int(P[0][1]//CELL);o=(ci*CELL,cj*CELL);c=cells['%d_%d'%(ci,cj)];c[kd].append(enc(P,o));c['s' if kd=='A' else 'sc'].append(code)
    idx={}
    for n,k in sorted(cells.items()):
        ci,cj=map(int,n.split('_'));s=json.dumps({'o':[ci*CELL,cj*CELL],'k':{z:k[z] for z in 'AC' if k[z]},'s':k['s'],'sc':k['sc']},separators=(',',':'));idx[n]=len(s)
        open(os.path.join(OUTD,n+'.json'),'w',encoding='utf-8',newline='\n').write(s)
    # 채워진 자리와 남은 자리 세기(방향별 길이 · 5m 토막 하나를 한 번씩)
    # 다시 재기 — 빈 자리마다 새로 그은 선까지 넣고 아직 차로 둘 폭이 비어 있는지 본다
    gn=D['gn'];st={};a=[(x,t,d) for x,t,d,_ in X if t!='full' and not inj[x[0]]]
    cs=shapely.linestrings(np.array([[ptof(x[0],x[1],x[3]),ptof(x[0],x[1],x[4])] for x,t,d in a]))
    def hits(geoms):
        z=STRtree(geoms).query(cs,predicate='intersects');h=collections.defaultdict(list);pt=shapely.intersection(cs[z[0]],np.array(geoms,dtype=object)[z[1]])
        for n,q in zip(z[0],shapely.get_coordinates(shapely.centroid(pt))): h[n].append(float(np.hypot(*(q-shapely.get_coordinates(cs[n])[0]))))
        return h
    def left(x,v):
        w=x[4]-x[3];q=[0.]+sorted(v)+[w];g=[b-c for c,b in zip(q,q[1:])];g[-1]-=1.7 if x[6]=='S' else 0;return max(g)>=MINGAP
    hk,hr=hits([q[0] for q in kept]),hits(list(real))
    for n,(x,t,d) in enumerate(a):
        k=(x[11],x[12],x[2])
        if not left(x,hr.get(n,[])): continue   # 다른 길 자료로 두 번 본 자리 — 이미 그려져 있다
        if not left(x,hr.get(n,[])+hk.get(n,[])): r=''
        elif t=='fill': r='' if all(any(abs(o-x[3]-h)<1.7 for h in hr.get(n,[])+hk.get(n,[])) for o in d[0]) else 's'   # 찾은 차선은 다 그었고 남은 폭은 길 가장자리
        elif x[5]=='S' or (S[ii[x[0]]]['d']!=3 and x[8] and x[15]-x[14]>4.6*(max(x[8].values())+1)): r='c'
        elif not x[8]: r='n'
        elif t=='open' and len({len(z) for e,z in x[9].items() if e!='na' and GR[e]!='srcb'})>1: r='x'
        else: r='w'
        o=st.get(k)
        if o is None or (r and not o[1]): st[k]=(x,r)
    J=[]
    for p in glob.glob(os.path.join(TILES,'t','*.json')): J+=[(q[0],q[1],q[2]) for q in json.load(open(p)).get('junctions',[])]
    JK=cKDTree(np.array([(q[1],q[2]) for q in J])) if J else None
    def nm(p):
        if not JK: return ''
        v,j=JK.query(p);return J[j][0] if v<250 else ''
    runs=[];cur=None
    for k in sorted(st):
        x,r=st[k]
        if not r: continue
        if cur and cur['k'][:2]==k[:2] and k[2]-cur['k'][2]<=3 and S[ii[x[0]]]['nm']==cur['nm']: cur['k']=k;cur['x'].append((x,r))
        else: cur=dict(k=k,nm=S[ii[x[0]]]['nm'],x=[(x,r)]);runs.append(cur)
    chk=[]
    for q in runs:
        n=len(q['x'])
        if n<6: continue
        x0,x1=q['x'][0][0],q['x'][-1][0];r=collections.Counter(z[1] for z in q['x']).most_common(1)[0][0];p0,p1=ptof(x0[0],x0[1],(x0[3]+x0[4])/2),ptof(x1[0],x1[1],(x1[3]+x1[4])/2)
        N=collections.Counter(max(z[0][8].values()) for z in q['x'] if z[0][8]).most_common(1)
        chk.append([gn[ii[x0[0]]],q['nm'],n*5,r,N[0][0] if N else 0,round(float(np.median([z[0][15]-z[0][14] for z in q['x']])),1),nm(p0),nm(p1),*[round(float(v),5) for v in LL(*p0)],*[round(float(v),5) for v in LL(*p1)]])
    chk.sort(key=lambda c:(c[0]!='서초구',c[0],-c[2]))
    by=collections.defaultdict(lambda:[0,0]);why=collections.Counter();src=collections.Counter()
    for k,(x,r) in st.items(): by[gn[ii[x[0]]]][1 if r else 0]+=5;why[r]+=5 if r else 0
    for q,r,ev,cf,kd in kept: src['+'.join(z for z,k in (('차로 수 자료','src'),('노면 화살표','arr'),('앞뒤 차선','nea'),('도로 전체 폭과 양쪽 차로 수','who')) if ev.get(k,0)>len(r['rows'])*.3)]+=q.length
    meta={'schema':'tg-lane-fill/1','made':datetime.date.today().isoformat(),'cell':CELL,'unit':.1,'kinds':{'A':'채운 차선(점선)','C':'채운 중앙선(실선)'},
     'fields':{'칸 파일 o':'칸 원점(지도 세계좌표 m)','칸 파일 k.A·k.C':'선 [dx,dz,…](0.1m 차이값)','칸 파일 s(A)·sc(C)':'선마다 근거 — i 차로 수 자료(표준노드링크·OSM)와 빈 폭이 맞음 · w 노면 화살표 · b 앞뒤에 그려진 차선이 이어짐 · c 양쪽 연석 사이 폭이 두 방향 차로 수의 합과 맞음 · x 다른 자료 하나가 다른 차로 수를 말함','check.json':'채우지 않은 곳(30m 이상) — rows [구, 길 이름, 길이 m, 까닭 글자, 자료의 차로 수(한 방향 · 0 없음), 그 방향 도로 폭 m, 가까운 교차로(시작), 가까운 교차로(끝), 시작 위도, 시작 경도, 끝 위도, 끝 경도]'},
     'source':'도로 면·화살표·연석·앞뒤 차선 = 서울시 교통안전시설물관리시스템(T-GIS · 2026-12-10 받음 · data/tgis-lane) · 차로 수 = 국가교통정보센터 표준노드링크 2026-09-14판(data/nav-six·nav-arterial·nav-express) 과 © OpenStreetMap contributors(ODbL · 2026-10-14 · gargo/pk-seoul)',
     'note':'원래 자료가 아니다 — 원래 자료에 비어 있는 차선을 근거로 채운 것이다. 현장 측량이 아니며 차로 자리는 0.2m 안팎(넓게는 0.5m) 다를 수 있다. 버스전용·진로변경 제한 같은 선의 종류는 모른다. 근거가 모자란 곳은 채우지 않고 check.json 에 두었다. 서울 25개 구 큰길만(골목·터널 뺌 · 교차로 안은 뺌).',
     'test':test,'test_whole':wtest,'test_pair':ptest,'km':{'빠진 곳(방향별 길이)':round(sum(sum(v) for v in by.values())/1000,1),'채운 곳':round(sum(v[0] for v in by.values())/1000,1),'남은 곳':round(sum(v[1] for v in by.values())/1000,1),'그은 차선 길이':round(sum(q[0].length for q in kept)/1000,1)},
     'by_gu_km':{g:[round(v[0]/1000,1),round(v[1]/1000,1)] for g,v in sorted(by.items())},'by_evidence_km':{k or '섞임':round(v/1000,1) for k,v in src.most_common()},'left_why_km':{WHY[k]:round(v/1000,1) for k,v in why.most_common() if k},'left_runs':len(chk),'cells':idx}
    dump=lambda f,j:open(os.path.join(OUTD,f),'w',encoding='utf-8',newline='\n').write(json.dumps(j,ensure_ascii=False,separators=(',',':')))
    dump('index.json',meta);dump('check.json',{'schema':'tg-lane-check/1','made':meta['made'],'source':meta['source'],'note':'차선이 비어 있지만 근거가 모자라 채우지 않은 곳. 현장을 아는 분이 확인하면 채울 수 있다. 서초구가 먼저, 긴 곳부터.','fields':meta['fields']['check.json'],'why':WHY,'rows':chk})
    print({k:v for k,v in meta.items() if k in('test_whole','test_pair','km','by_gu_km','by_evidence_km','left_why_km','left_runs')});print('칸',len(idx),sum(idx.values())//1024,'KB',round(time.time()-t0),'초')
if __name__=='__main__': main()
