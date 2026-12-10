# -*- coding: utf-8 -*-
# 데이터 압축지도 — 🏫 잘 안 바뀌는 이름(소유자 2026-12-10 「학교 종교시설 큰 빌딩이름등은 잘 안바뀌니까 · 공원이름 아파트단지」) → data/placenames-seoul.json
#   학교·종교시설·공원·큰 건물 = OpenStreetMap(ODbL · Overpass) 서울 상자 · 받은 원본 ../07_API키/out/placename/overpass.json(있으면 다시 안 받는다 · --fetch 로 새로)
#   백화점·터미널·큰 병원·시장·경기장·박물관(갈래 m)도 OSM · 대학교·백화점·터미널·거래 많은 단지는 크기 1(넓게 볼 때부터)
#   아파트 단지 = 국토교통부 실거래가에 나온 단지 이름·자리(data/r/<구>/home.json · 갈래 0)
#   py -3.12 -X utf8 tools/region/placename-bake.py [--fetch]
import json, os, re, sys, math, time, datetime, urllib.request, urllib.parse, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(os.path.dirname(ROOT), '07_API키', 'out', 'placename'); os.makedirs(RAW, exist_ok=True)
BOX = '37.41,126.76,37.71,127.19'
PARTS = ['nwr["amenity"~"^(school|university|college)$"]["name"]', 'nwr["amenity"="place_of_worship"]["name"]', 'nwr["leisure"="park"]["name"]',
         'way["building"]["name"]["building"!~"^(apartments|house|residential|detached)$"]', 'relation["building"]["name"]', 'nwr["shop"~"^(department_store|mall)$"]["name"]', 'nwr["amenity"~"^(bus_station|hospital|marketplace)$"]["name"]', 'nwr["leisure"="stadium"]["name"]', 'nwr["tourism"~"^(museum|theme_park|zoo)$"]["name"]']


HOSTS = ['https://overpass-api.de/api/interpreter']


def fetch():
    els = []
    for i, part in enumerate(PARTS):
        q = '[out:json][timeout:120];%s(%s);out tags bb;' % (part, BOX)
        if i < 2 or i > 4: q += 'node%s(%s);out body;' % (part[3:], BOX)
        cache = os.path.join(RAW, 'part%d.json' % i)
        if os.path.exists(cache) and '--fetch' not in sys.argv:
            els += json.load(open(cache, encoding='utf-8')); continue
        for tried in range(6):
            try:
                req = urllib.request.Request(HOSTS[0], data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': 'datamap-bake/1'})
                got = json.loads(urllib.request.urlopen(req, timeout=180).read())['elements']
                break
            except (urllib.error.URLError, TimeoutError, ValueError) as e:
                print('다시', i, tried, getattr(e, 'code', ''), flush=True)
                if tried == 5: raise
                time.sleep(45)
        json.dump(got, open(cache, 'w', encoding='utf-8'), ensure_ascii=False)
        print(i, len(got), flush=True)
        els += got
        time.sleep(8)
    json.dump({'elements': els}, open(os.path.join(RAW, 'overpass.json'), 'w', encoding='utf-8'), ensure_ascii=False)


def gu_filter():
    d = json.load(open(os.path.join(ROOT, 'data', 'base', 'sgg.json'), encoding='utf-8'))
    G = [g for g in d['sgg'] if g.get('sido') == '서울특별시']
    sys.path.insert(0, os.path.join(ROOT, 'tools', 'signal'))
    src = open(os.path.join(ROOT, 'tools', 'signal', 'tgis-lane-bake.py'), encoding='utf-8').read().rstrip()
    ns = {'__file__': os.path.join(ROOT, 'tools', 'signal', 'tgis-lane-bake.py'), '__name__': 'x'}
    exec(compile(src[:-len('main()')], 'bake', 'exec'), ns)
    inside = ns['inside']
    return lambda lon, lat: any(inside(g['rings'], lon, lat) for g in G), [g for g in G]


def main():
    fetch()
    J = json.load(open(os.path.join(RAW, 'overpass.json'), encoding='utf-8'))
    in_seoul, _ = gu_filter()
    items, seen = [], {}

    def add(k, name, lat, lon, rank):
        name = re.sub(r'\s+', ' ', name).strip()
        if not (2 <= len(name) <= 24): return
        if not in_seoul(lon, lat): return
        key = (k, name.replace(' ', ''))
        for a, b in seen.get(key, []):
            if math.hypot((a - lat) * 111000, (b - lon) * 88800) < 250: return
        seen.setdefault(key, []).append((lat, lon))
        items.append([k, name, round(lat, 5), round(lon, 5), rank])

    els = J['elements']
    for e in els:
        t = e.get('tags') or {}
        name = t.get('name:ko') or t.get('name') or ''
        if not re.search('[가-힣]', name): continue
        if 'bounds' in e:
            b = e['bounds']; lat, lon = (b['minlat'] + b['maxlat']) / 2, (b['minlon'] + b['maxlon']) / 2
            area = (b['maxlat'] - b['minlat']) * 111000 * (b['maxlon'] - b['minlon']) * 88800
        elif 'lat' in e: lat, lon, area = e['lat'], e['lon'], 0
        else: continue
        am = t.get('amenity')
        shop, tour = t.get('shop'), t.get('tourism')
        if shop in ('department_store', 'mall'):
            add('m', name, lat, lon, 1 if shop == 'department_store' or area > 8000 else 2)
        elif am == 'bus_station':
            if '터미널' in name: add('m', name, lat, lon, 1)
        elif am == 'hospital':
            add('m', name, lat, lon, 1 if area > 10000 else 2)
        elif am == 'marketplace':
            add('m', name, lat, lon, 2)
        elif t.get('leisure') == 'stadium' or tour in ('museum', 'theme_park', 'zoo'):
            add('m', name, lat, lon, 1 if area > 10000 else 2)
        elif am in ('school', 'university', 'college'):
            add('s', name, lat, lon, 1 if am == 'university' or re.search('대학교$', name) else 2)
        elif am == 'place_of_worship':
            add('w', name, lat, lon, 1 if area > 3000 else 2)
        elif t.get('leisure') == 'park':
            add('p', name, lat, lon, 1 if area > 20000 else 2)
        elif t.get('building'):
            if t['building'] in ('apartments', 'house', 'residential', 'detached') or re.fullmatch(r'[\d\-가-하A-Z]{1,5}동', name): continue
            try: lv = int(float(t.get('building:levels') or 0))
            except ValueError: lv = 0
            if lv >= 15 or area >= 5000: add('b', name, lat, lon, 1)
            elif lv >= 10 or area >= 2000: add('b', name, lat, lon, 2)

    apt = 0
    rdir = os.path.join(ROOT, 'data', 'r')
    gus = sorted(g for g in os.listdir(rdir) if g.startswith('11') and os.path.exists(os.path.join(rdir, g, 'home.json')))
    for g in gus:
        H = json.load(open(os.path.join(rdir, g, 'home.json'), encoding='utf-8'))
        for v in (H.get('cx') or {}).values():
            if v[0] != 0 or v[3] is None or not v[1] or re.match(r'^\(?[\d\-]+\)?$', v[1]): continue
            n0 = len(items); big = ((v[8] or [0])[0] or 0) + ((v[9] or [0])[0] or 0) >= 150; add('a', v[1], v[3], v[4], 1 if big else 2); apt += len(items) - n0

    n = {k: sum(1 for x in items if x[0] == k) for k in 'swpbam'}
    doc = {'schema': 'tg-placenames/1', 'made': datetime.date.today().isoformat(),
           'source': '학교·종교시설·공원·큰 건물 = © OpenStreetMap contributors (ODbL · Overpass) · 아파트 단지 = 국토교통부 실거래가(공공데이터포털)의 단지 이름과 브이월드 지번 좌표',
           'note': ['서울만', 'OSM 은 사람들이 그린 지도라 빠진 곳·옛 이름이 있을 수 있다', '아파트는 최근 거래가 있던 단지만(거래가 없던 단지는 빠진다)', '큰 건물 = 10층 이상이거나 바닥 둘레 상자가 2,000㎡ 이상인 이름 있는 건물'],
           'fields': 'items[[갈래(s 학교 · w 종교시설 · p 공원 · b 큰 건물 · a 아파트 · m 백화점·터미널·병원·시장 등), 이름, 위도, 경도, 크기 1 큼 · 2 보통]]',
           'counts': n, 'items': items}
    p = os.path.join(ROOT, 'data', 'placenames-seoul.json')
    json.dump(doc, open(p, 'w', encoding='utf-8', newline=chr(10)), ensure_ascii=False, separators=(',', ':'))
    print(n, '구', len(gus), '바이트', os.path.getsize(p))


main()
