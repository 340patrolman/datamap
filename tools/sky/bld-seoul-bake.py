# -*- coding: utf-8 -*-
# 입체 지도의 건물 — bld6(여섯 구 상자)에 없는 서울 건물만 따로 낸다 → data/sky/bld/<칸>.json + index.json  (칸 이름·좌표 = bld6 과 같다 · 2km)
#   ① OpenStreetMap 건물(ODbL) ② 그 자리에 OSM 건물이 없으면 위성 사진에서 뽑은 건물 윤곽(Qian Shi 외, 동아시아 건물 윤곽 · Zenodo 8174931 · CC BY 4.0) — 층수를 모른다
#     강북구처럼 OSM 건물이 1,400동뿐인 곳은 ②가 없으면 빈 동네로 보인다
#   둘 다 Overture Maps buildings 에 함께 들어 있다(s3://overturemaps-us-west-2/release/<판>/theme=buildings/type=building · 서울 상자만 떠서 저장소 밖에 둔다)
#   빼는 것: 가로·세로 모두 7m 미만(bld6 과 같은 규칙) · 이미 있는 건물과 겹치는 것 · 층수를 모르는데 큰길 한가운데를 덮는 것(over-road.py 와 같은 뜻) · 서울 경계 300m 밖
#   py -3.12 -X utf8 tools/sky/bld-seoul-bake.py <datamap-data-seoul 폴더> <Overture building.parquet>
#   필요한 것: numpy shapely pyarrow
import json, os, sys, glob, collections, time
import numpy as np, shapely, pyarrow.parquet as pq
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); B6 = os.path.join(ROOT, 'data', 'maps', 'bld6', 'c'); OUT = os.path.join(ROOT, 'data', 'sky', 'bld'); CELL = 2000
def XZ(a): return np.column_stack([(a[:, 0] - 127.0077) * 88800 + 2438, 1743 - (a[:, 1] - 37.4917) * 111000])
def seoul(d):
    P = []
    for f in glob.glob(os.path.join(d, 'r', '*', 'dong.json')):
        for q in json.load(open(f, encoding='utf-8'))['dong']:
            for p in q['polys']: P.append(shapely.Polygon(p[0], p[1:]).buffer(0))
    return shapely.transform(shapely.union_all(P), XZ).buffer(300).simplify(20)
def roads(d):
    L = []
    def add(v, k):
        x, y = v[k], v[k + 1]; o = [(x / 1e5, y / 1e5)]
        for i in range(k + 2, len(v), 2): x += v[i]; y += v[i + 1]; o.append((x / 1e5, y / 1e5))
        if len(o) > 1: L.append(shapely.LineString(XZ(np.array(o))))
    for l in json.load(open(os.path.join(ROOT, 'data', 'sky', 'roads-six.json'), encoding='utf-8'))['links']:
        if l[7] not in (2, 4): add(l, 8)
    for f in glob.glob(os.path.join(d, 'r', '*', 'itsl.json')):
        for x in json.load(open(f, encoding='utf-8'))['items']: add(x[4], 0)
    return np.array(L)
def main():
    S = seoul(sys.argv[1]); shapely.prepare(S); R = roads(sys.argv[1]); RT = shapely.STRtree(R); cnt = collections.Counter()
    old, base = [], {}
    for f in glob.glob(os.path.join(B6, '*.json')):
        b = json.load(open(f, encoding='utf-8'))['buildings']; base[os.path.basename(f)[:-5]] = len(b); old += [shapely.Polygon(q['p']) for q in b if len(q['p']) > 2]
    t = pq.read_table(sys.argv[2], columns=['num_floors', 'names', 'sources', 'geometry']).to_pydict(); g = shapely.from_wkb(t['geometry']); g = shapely.transform(g, XZ)
    osm = np.array([any(x['dataset'] == 'OpenStreetMap' for x in s) for s in t['sources']]); ok = shapely.contains(S, shapely.centroid(g)); T = collections.defaultdict(list)
    def parts(i):
        q = g[i]; q = q if q.is_valid else q.buffer(0); return [p for p in (q.geoms if q.geom_type == 'MultiPolygon' else [q]) if p.geom_type == 'Polygon' and not p.is_empty]
    def go(want, have, lab):   # want 차례 · have = 이미 있는 것
        tr = shapely.STRtree(have); new = []
        for i in want:
            for p in parts(i):
                x0, y0, x1, y1 = p.bounds
                if max(x1 - x0, y1 - y0) < 7: cnt[lab + ' 작음'] += 1; continue
                if lab == '위성' and p.area < 30: cnt[lab + ' 작음'] += 1; continue
                h = tr.query(p, predicate='intersects')
                if len(h) and shapely.area(shapely.intersection(p, tr.geometries[h])).sum() > (.3 if lab == 'OSM' else .05) * p.area: cnt[lab + ' 이미 있음'] += 1; continue
                lv = int(t['num_floors'][i] or 0)
                if not lv:
                    r = RT.query(p, predicate='intersects')
                    if len(r) and shapely.length(shapely.intersection(p, R[r])).max() > 10: cnt[lab + ' 길 위'] += 1; continue
                q = shapely.Polygon(p.exterior).simplify(.5 if lab == 'OSM' else 1); new.append(q); c = np.round(np.array(q.exterior.coords)[:-1] * 2).astype(int)
                if len(c) < 3: continue
                m = c.mean(0) / 2; k = '%d_%d' % (m[0] // CELL, m[1] // CELL); d = np.diff(c, axis=0).ravel().tolist(); nm = ((t['names'][i] or {}).get('primary') or '') if lab == 'OSM' else ''
                T[k].append([lv, nm if lab == 'OSM' else 1] + c[0].tolist() + d); cnt[lab] += 1; cnt[lab + ' 층수'] += lv > 0
        return new
    have = [p if p.is_valid else p.buffer(0) for p in old]; n1 = go(np.flatnonzero(ok & osm), have, 'OSM'); go(np.flatnonzero(ok & ~osm), have + [p if p.is_valid else p.buffer(0) for p in n1], '위성')
    os.makedirs(OUT, exist_ok=True)
    for f in glob.glob(os.path.join(OUT, '*.json')): os.remove(f)
    for k, v in T.items(): json.dump({'schema': 'tg-sky-bld/1', 'b': v}, open(os.path.join(OUT, k + '.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
    Z = [os.path.getsize(f) for f in glob.glob(os.path.join(OUT, '*.json'))]
    json.dump({'schema': 'tg-sky-bld-index/1', 'made': time.strftime('%Y-%m-%d'), 'source': 'OpenStreetMap 기여자(ODbL) · Qian Shi 외 동아시아 건물 윤곽(Zenodo 8174931 · CC BY 4.0) · Overture Maps 판에서 뜸', 'cell': CELL,
               'fields': 'tiles{칸(bld6 과 같은 이름): [여기 건물 수, bld6 그 칸의 건물 수]} · 칸 파일 b[[층수(0 모름), 이름 글 또는 1(위성 사진에서 뽑은 윤곽), 첫 점 x, z, 이어지는 차이 …]] — 단위 0.5m · 좌표 식은 bld6 과 같다. 높이 기록(hgt)의 건물 차례 = bld6 수 + 여기 차례',
               'count': dict(cnt), 'tiles': {k: [len(v), base.get(k, 0)] for k, v in sorted(T.items())}}, open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
    print(dict(cnt), '칸', len(T), '합', sum(Z), '가장 큰', max(Z))
if __name__ == '__main__': main()
