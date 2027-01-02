# -*- coding: utf-8 -*-
# 입체 지도 건물 높이(서울 전체) — 지도 건물 조각(bld6 + sky/bld)의 건물마다 「기록된 높이」를 찾아 조각마다 따로 낸다
#   쓰는 순서: ① 국토교통부 GIS건물통합정보(건축물대장 높이·지상층수 · 공공누리 1유형) ② OpenStreetMap 의 높이 기록(ODbL) — 없으면 싣지 않는다(화면이 층수 × 3m 나 3층 어림을 그대로 쓴다)
#   py -3.12 -X utf8 tools/sky/hgt-bake.py --osm <건물.parquet> [--gis <AL_D010_….shp>] → data/sky/hgt/<조각>.json + index.json
#     --osm = Overture Maps buildings(openstreetmap 줄만 씀 · s3://overturemaps-us-west-2/release/<판>/theme=buildings/type=building · 서울 상자만 떠서 저장소 밖에 둔다)
#     --gis = 브이월드에서 받은 서울 SHP(로그인 필요 · 저장소 밖). 칸 이름은 --h(높이) --f(지상층수) --crs 로 바꾼다. 처음 돌릴 때 찍히는 견본 줄을 꼭 눈으로 볼 것
#   필요한 것: numpy shapely pyarrow pyshp pyproj
import json, os, sys, glob, argparse, collections, time
import numpy as np, shapely
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); B6 = os.path.join(ROOT, 'data', 'maps', 'bld6'); OUT = os.path.join(ROOT, 'data', 'sky', 'hgt')
BOX = (126.752, 37.417, 127.196, 37.713); KX, KY = 88800, 111000
def ok(h, f): return h and 2.2 <= h <= 560 and (not f or f < 1 or 2.2 <= h / f <= 6.5)   # 층수와 너무 어긋난 높이는 버린다

def osm(fn):
    import pyarrow.parquet as pq
    t = pq.read_table(fn).to_pydict(); G, V = [], []
    for s, g, h, f in zip(t['sources'], t['geometry'], t['height'], t['num_floors']):
        if any(x['dataset'] == 'OpenStreetMap' for x in s) and ok(h, f): G.append(shapely.from_wkb(g)); V.append((round(float(h), 1), int(f or 0), 2))
    return G, V

def gis(fn, kh, kf, crs, enc):
    import shapefile; from pyproj import Transformer
    tr = Transformer.from_crs(crs, 'EPSG:4326', always_xy=True)
    r = shapefile.Reader(fn, encoding=enc); names = [f[0] for f in r.fields[1:]]; G, V, n, bad, has = [], [], 0, 0, 0
    if kh not in names or kf not in names: sys.exit('칸 이름이 다르다. 있는 칸: ' + ', '.join(names))
    for sr in r.iterShapeRecords():
        q = sr.shape.points
        if len(q) < 4: continue
        lo, la = tr.transform(*q[0])
        if not (BOX[0] <= lo <= BOX[2] and BOX[1] <= la <= BOX[3]): continue
        if n < 3: print('견본', dict(zip(names, sr.record)))
        n += 1; h, f = float(sr.record[kh] or 0), int(float(sr.record[kf] or 0)); has += h > 0
        if h > 0 and not ok(h, f): bad += 1; h = 0
        if not h and f < 1: continue
        e = sr.shape.parts[1] if len(sr.shape.parts) > 1 else len(q); p = shapely.Polygon(list(zip(*tr.transform(*zip(*q[:e])))))
        G.append(p if p.is_valid else p.buffer(0)); V.append((round(h, 1) if h else 0, f, 1))
    print('GIS건물통합정보 · 상자 안', n, '동 · 높이 칸이 찬 것', has, '(%.1f%%)' % (100 * has / max(1, n)), '· 층수와 어긋나 버린 높이', bad); return G, V

def tiles():   # 칸마다 화면과 같은 차례의 건물 윤곽: bld6 다음에 sky/bld (차례가 어긋나면 남의 높이가 붙는다 — js/sky.js bldLoad 와 짝)
    S = os.path.join(ROOT, 'data', 'sky', 'bld'); K = sorted({os.path.basename(f)[:-5] for f in glob.glob(os.path.join(B6, 'c', '*.json')) + glob.glob(os.path.join(S, '*_*.json'))})
    for k in K:
        a, b = os.path.join(B6, 'c', k + '.json'), os.path.join(S, k + '.json'); o = [(q['p'], q['lv']) for q in json.load(open(a, encoding='utf-8'))['buildings']] if os.path.exists(a) else []
        if os.path.exists(b): o += [((np.cumsum(np.array(q[2:]).reshape(-1, 2), 0) / 2).tolist(), q[0]) for q in json.load(open(b, encoding='utf-8'))['b']]
        yield k, o

def main():
    A = argparse.ArgumentParser(); A.add_argument('--osm'); A.add_argument('--gis'); A.add_argument('--h', default='A16'); A.add_argument('--f', default='A26'); A.add_argument('--crs', default='EPSG:5186'); A.add_argument('--enc', default='cp949'); A.add_argument('--out', default=OUT); a = A.parse_args()
    S = ([gis(a.gis, a.h, a.f, a.crs, a.enc)] if a.gis else []) + ([osm(a.osm)] if a.osm else [])
    if not S: A.error('--osm 이나 --gis 가 있어야 한다')
    T = [(shapely.STRtree(g), g, v) for g, v in S]; os.makedirs(a.out, exist_ok=True); ix, cnt, pair = {}, collections.Counter(), []
    for f in glob.glob(os.path.join(a.out, '*_*.json')): os.remove(f)
    for k, B in tiles():
        out = []
        for i, (bp, lv) in enumerate(B):
            r = [((x - 2438) / KX + 127.0077, 37.4917 - (z - 1743) / KY) for x, z in bp]
            if len(r) < 3 or not (BOX[0] <= r[0][0] <= BOX[2] and BOX[1] <= r[0][1] <= BOX[3]): continue
            p = shapely.Polygon(r); p = p if p.is_valid else p.buffer(0); cnt['건물'] += 1; cnt['층수 있던 것'] += lv > 0; hit = None
            for tr, g, v in T:
                best = (0.5, None)
                for j in tr.query(p, predicate='intersects'):
                    s = p.intersection(g[j]).area / max(p.area, 1e-15)
                    if s > best[0]: best = (s, j)
                if best[1] is not None: hit = v[best[1]]; break
            if not hit: continue
            h, f, s = hit
            if s == 1 and lv and f: pair.append((f, lv))
            out.append([i, h, f if s == 1 else 0, s]); cnt['높이 기록' if h else '층수만'] += 1; cnt['새로 알게 된 건물'] += not lv
        if out:
            json.dump({'schema': 'tg-sky-hgt/1', 'b': out}, open(os.path.join(a.out, k + '.json'), 'w', encoding='utf-8', newline='\n'), separators=(',', ':')); ix[k] = len(out)
    src = (['1 국토교통부 GIS건물통합정보(공공누리 제1유형)'] if a.gis else []) + (['2 OpenStreetMap 기여자(ODbL) 높이 기록'] if a.osm else [])
    json.dump({'schema': 'tg-sky-hgt-index/1', 'made': time.strftime('%Y-%m-%d'), 'source': ' · '.join(src), 'fields': 'tiles {조각 이름(bld6 과 같음): 건물 수} · 조각 파일 b [[그 조각 buildings 의 차례, 높이 m(0 = 모름), 지상층수(0 = 모름), 출처 번호], …]',
               'note': '높이 기록이 있는 건물만 싣는다. 나머지는 지도가 층수 × 3m 로 어림하고, 층수도 없으면 3층으로 어림한다고 화면에 적는다', 'count': dict(cnt), 'tiles': ix}, open(os.path.join(a.out, 'index.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
    print(dict(cnt), '조각', len(ix), 'bytes', sum(os.path.getsize(f) for f in glob.glob(os.path.join(a.out, '*.json'))))
    if pair: d = np.array(pair); print('층수 맞대기(대장 ↔ OSM)', len(d), '같은 것 %.1f%%' % (100 * np.mean(d[:, 0] == d[:, 1])))

if __name__ == '__main__': main()
