# -*- coding: utf-8 -*-
"""가르고 「기동대 버스」 길 고르기 자료 굽기 — 높이·폭 제한이 지도(OpenStreetMap)에 적힌 찻길만 모은다.

    py -3.12 -X utf8 tools/gargo-bus-bake.py            # Overpass 에서 받아 gargo/bus-seoul.json 을 쓴다
    py -3.12 -X utf8 tools/gargo-bus-bake.py 받은.json   # 이미 받은 Overpass 응답으로 굽는다

지어낸 값은 없다 — maxheight·maxwidth·width 가 숫자로 적힌 곳만 담는다. 적히지 않은 굴다리·고가 밑은 이 자료에 없다(화면에 그렇게 밝힌다).
바깥으로 나가는 것은 상자 좌표가 든 질의 하나뿐이다(열쇠·개인정보 없음).
"""
import sys, os, json, re, datetime, urllib.request, urllib.parse

BOX = (37.40, 126.76, 37.71, 127.19)   # 서울 25구 둘레
CAR = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service',
       'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'}
RANK = {'motorway': 1, 'motorway_link': 1, 'trunk': 2, 'trunk_link': 2, 'primary': 3, 'primary_link': 3, 'secondary': 4, 'secondary_link': 4, 'tertiary': 5, 'tertiary_link': 5,
        'unclassified': 6, 'residential': 6, 'living_street': 7, 'service': 8}   # 가르고 길 등급(1 고속 … 6 골목 · 7 생활도로 · 8 진입로)에 맞춘 차례
Q = '[out:json][timeout:80];(way["highway"]["maxheight"]({0},{1},{2},{3});way["highway"]["maxwidth"]({0},{1},{2},{3});way["highway"]["width"]({0},{1},{2},{3}););out tags geom;'.format(*BOX)
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'gargo', 'bus-seoul.json')


def num(v):
    m = re.match(r'^\s*(\d+(?:\.\d+)?)\s*(m)?\s*$', str(v or ''))
    return float(m.group(1)) if m else None


def main():
    if len(sys.argv) > 1:
        raw = json.load(open(sys.argv[1], encoding='utf-8'))
    else:
        req = urllib.request.Request('https://overpass-api.de/api/interpreter', data=urllib.parse.urlencode({'data': Q}).encode(), headers={'User-Agent': 'osm-data-fetch/1.0'})
        raw = json.loads(urllib.request.urlopen(req, timeout=120).read().decode('utf-8'))
    low, nar, skip = [], [], 0
    for e in raw.get('elements', []):
        t = e.get('tags') or {}
        if e.get('type') != 'way' or t.get('highway') not in CAR or not e.get('geometry'):
            continue
        pts = []
        for g in e['geometry']:
            pts += [round(g['lon'], 5), round(g['lat'], 5)]
        h = num(t.get('maxheight'))
        if t.get('maxheight') is not None and h is None:
            skip += 1
        if h is not None and 1.5 <= h <= 4.5:      # 4.5m 넘는 것은 어느 버스에도 걸리지 않아 뺀다 · 1.5m 아래·10m 넘는 값은 잘못 적힌 것으로 본다
            low.append([h, pts, RANK[t['highway']], t.get('name') or ''])
        w, src = num(t.get('maxwidth')), 'm'
        if w is None and RANK[t['highway']] >= 6:   # 「길 폭」(width)은 잘못 적힌 곳이 많아 골목 등급에만 쓴다 — 큰길은 「폭 제한」(maxwidth)만
            w, src = num(t.get('width')), 'w'
        if w is not None and 1.0 <= w <= 3.5:
            nar.append([w, pts, RANK[t['highway']], t.get('name') or '', src])
    low.sort(key=lambda r: (r[0], r[1][0], r[1][1]))
    nar.sort(key=lambda r: (r[0], r[1][0], r[1][1]))
    base = str((raw.get('osm3s') or {}).get('timestamp_osm_base', ''))[:10]
    out = {
        'schema': 'tg-gargo-bus/1',
        'made': datetime.date.today().isoformat(),
        'osm_base': base,
        'source': 'OpenStreetMap contributors (ODbL) · Overpass API · 찻길(highway)에 maxheight·maxwidth·width 가 숫자로 적힌 길',
        'note': ['지도에 적힌 곳만 담았다 — 적히지 않은 굴다리·고가 밑·좁은 길은 여기에 없다. 현장 표지를 눈으로 확인한다',
                 'OpenStreetMap 은 누구나 고치는 지도라 값이 현장과 다를 수 있다',
                 '숫자가 아닌 값(default 등) %d건은 뺐다' % skip],
        'fields': 'low[[통과 높이 제한 m, [경도, 위도, 경도, 위도 …], 길 등급(1 고속 … 6 골목 · 7 생활도로 · 8 진입로), 길 이름(없으면 빈 글)]] · narrow[[폭 m, [경도, 위도 …], 길 등급, 길 이름, 출처(m = 폭 제한 maxwidth · w = 길 폭 width — 골목 등급에만)]]',
        'box': list(BOX),
        'low': low,
        'narrow': nar,
    }
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    print('높이 제한 %d줄 · 폭 %d줄 · 숫자 아님 %d · OSM %s → %s' % (len(low), len(nar), skip, base, os.path.normpath(OUT)))


if __name__ == '__main__':
    main()
