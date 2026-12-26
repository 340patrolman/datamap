#!/usr/bin/env python3
# 큰길을 덮고 있는 「층수 모르는 건물」을 찾는다(대개 지하상가·지하주차장·보행 덮개). 입체 지도에서 세우면 길을 가리므로 세우지 않는다.
# 쓰는 법: python3 tools/sky/over-road.py  →  data/sky/over-road.json
import json,math,os,datetime,collections
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..')
KX,KY=88800,111000
def xz(lon,lat): return (lon-127.0077)*KX+2438,1743-(lat-37.4917)*KY
def inside(p,x,z):
    c=False;j=len(p)-1
    for i in range(len(p)):
        a,b=p[i],p[j]
        if (a[1]>z)!=(b[1]>z) and x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]: c=not c
        j=i
    return c
d=json.load(open(os.path.join(R,'data/sky/roads-six.json')));G=collections.defaultdict(list)
for l in d['links']:
    if l[7] in (2,4): continue          # 지하차도·터널은 건물 아래로 가는 것이 맞다
    x,y=l[8],l[9];o=[xz(x/1e5,y/1e5)]
    for i in range(10,len(l),2): x+=l[i];y+=l[i+1];o.append(xz(x/1e5,y/1e5))
    for a,b in zip(o,o[1:]):
        n=max(1,int(math.dist(a,b)/6))
        for k in range(n): f=k/n;px,pz=a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f;G[(int(px//50),int(pz//50))].append((px,pz))
idx=json.load(open(os.path.join(R,'data/maps/bld6/index.json')))['tiles'];hide={};names=[];tot=0;keep=[]
for k in idx:
    f=os.path.join(R,'data/maps/bld6/c',k+'.json')
    if not os.path.exists(f): continue
    B=[b for b in json.load(open(f))['buildings']];H=[]
    for i,b in enumerate(B):
        p=b.get('p') or []
        if len(p)<3: continue
        xs=[q[0] for q in p];zs=[q[1] for q in p];c=0
        for gx in range(int(min(xs)//50),int(max(xs)//50)+1):
            for gz in range(int(min(zs)//50),int(max(zs)//50)+1):
                for q in G.get((gx,gz),()):
                    if min(xs)<=q[0]<=max(xs) and min(zs)<=q[1]<=max(zs) and inside(p,*q): c+=1
        if c>=2:
            if b.get('lv'): keep.append((c,b.get('n') or '',b['lv']))
            else: H.append(i);names.append((c,b.get('n') or ''))
        elif not b.get('lv') and '지하' in (b.get('n') or '') and any(w in b['n'] for w in ('상가','주차장','쇼핑')): H.append(i);names.append((0,b['n']))
    if H: hide[k]=H;tot+=len(H)
names.sort(reverse=True);keep.sort(reverse=True)
out={'schema':'tg-sky-over/1','source':'data/maps/bld6(© OpenStreetMap 기여자, ODbL) × 표준노드링크 큰길','made':datetime.date.today().isoformat(),
 'note':'층수 기록이 없으면서 큰길 가운데선을 12m 넘게 덮는 건물과, 이름이 지하상가·지하주차장인 건물. 입체 지도에서만 세우지 않는다. 원자료는 고치지 않았다.',
 'fields':'hide{조각: [건물 차례(0부터)…]}','count':tot,'hide':hide}
p=os.path.join(R,'data/sky/over-road.json');json.dump(out,open(p,'w'),ensure_ascii=False,separators=(',',':'))
print('숨김',tot,'파일',os.path.getsize(p));print(names[:15]);print('층수 있어 남긴 것',len(keep),keep[:12])
