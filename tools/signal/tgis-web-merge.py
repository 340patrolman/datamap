# -*- coding: utf-8 -*-
# 🛣 T-GIS 화면에서 읽은 구 하나의 도로 모양을 data/tgis-lane 에 갈아 끼운다
#   py -3.12 -X utf8 tools/signal/tgis-web-merge.py 서초구[,강남구…] ../07_API키/tgis_web/*.json
#   구 경계 가까운 것은 이웃 구 파일에 들어 있을 수 있어, 받은 파일을 모두 주고 구는 대표점으로 가른다.
#   tgis-lane-bake.py(공개 파일 2021)를 다시 구우면 이것도 다시 돌린다.
#   원자료 = 서울시 교통안전시설물관리시스템(T-GIS) 화면의 층(소유자 로그인 · 2026-12-10 「t-gis 기준으로」) · 저장소 밖에 둔다
#   그 구 안(대표점 기준)의 선·횡단보도·안전지대·화살표·노면 글자를 T-GIS 것으로 바꾸고, 도로 면(R)·교통섬(I)·과속방지턱(H)을 더한다.
#   금지 표지(r)는 그대로 둔다. 구 밖은 손대지 않는다.
#   ⚠ 원자료에는 지금 시설(VIEW_CDE 002)과 지난 기록(001)이 섞여 온다 — 002 만 쓴다(공개 파일 굽기와 같은 규칙).
#   T-GIS 에서 아무것도 안 온 100m 칸은 옛 선을 남긴다(수집에서 빠진 곳이 비지 않게).
#   끝나면 tools/signal/lane-approx-bake.py 를 다시 돌린다(실제 선이 생긴 곳의 근사 차선이 빠진다).
import os, sys, json, math, datetime, collections, importlib.util
from pyproj import Transformer

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('bake', os.path.join(HERE, 'tgis-lane-bake.py'))
src = open(spec.origin, encoding='utf-8').read()
assert src.rstrip().endswith('main()')
B = {'__file__': spec.origin, '__name__': 'bake'}
exec(compile(src.rstrip()[:-len('main()')], spec.origin, 'exec'), B)
ROOT, LON0, LAT0, KX, KY, CELL = B['ROOT'], B['LON0'], B['LAT0'], B['KX'], B['KY'], B['CELL']
LANE, ARROW, FIELD, simplify, enc, field_hit, inside = B['LANE'], B['ARROW'], B['FIELD'], B['simplify'], B['enc'], B['field_hit'], B['inside']
OUT = os.path.join(ROOT, 'data', 'tgis-lane')
tr = Transformer.from_crs('EPSG:5181', 'EPSG:4326', always_xy=True)
LINEK = ('m', 'v', 'l', 'e', 's', 'b', 'n', 'p', 'q', 'g', 'x') + ('u',)
AREAK = ('R', 'I', 'H')
REPLACE = LINEK + ('c', 'z', 'w', 'a', 't') + AREAK


def world(pts):
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    lo, la = tr.transform(xs, ys)
    return [((o - LON0) * KX, -(a - LAT0) * KY) for o, a in zip(lo, la)]


def gu_rings(name):
    d = json.load(open(os.path.join(ROOT, 'data', 'base', 'sgg.json'), encoding='utf-8'))
    g = [x for x in d['sgg'] if x.get('sido') == '서울특별시' and x.get('name') == name]
    assert len(g) == 1, name
    return g[0]['rings']


def paths(f):
    # GeoJSON 꼴 좌표 → 선(또는 고리) 목록
    g, t = f['g'], f['t']
    if t == 'LineString': return [g]
    if t in ('MultiLineString', 'Polygon'): return g
    if t == 'MultiPolygon': return [r for p in g for r in p]
    return []


def polys(f):
    return [f['g']] if f['t'] == 'Polygon' else f['g'] if f['t'] == 'MultiPolygon' else []


def cell_of(x, z): return (int(math.floor(x / CELL)), int(math.floor(z / CELL)))


def decode(a, o):
    x = z = 0; P = []
    for i in range(0, len(a), 2): x += a[i]; z += a[i + 1]; P.append((o[0] + x / 10, o[1] + z / 10))
    return P


def field_cell(cell, i, j):
    # 소유자 현장 고침 가운데 선·안전지대(화살표는 위에서 · 표지는 공개 파일 굽기에서)
    o, K = cell['o'], cell['k']

    def at(lat, lon): return ((lon - LON0) * KX, -(lat - LAT0) * KY)

    for q in FIELD:
        if q['what'] in ('drop_zone', 'drop_line'):
            k = 'z' if q['what'] == 'drop_zone' else q['k']
            if k not in K: continue
            keep = []
            for a in K[k]:
                P = decode(a, o)
                if k == 'z': P = P[:-1] if len(P) > 3 else P; x, z = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
                else: x, z = (P[0][0] + P[-1][0]) / 2, (P[0][1] + P[-1][1]) / 2
                if not field_hit(q, x, z): keep.append(a)
            if keep: K[k] = keep
            else: del K[k]
        elif q['what'] == 'add_line':
            A, Z = at(q['lat'], q['lon']), at(*q['to_ll'])
            if cell_of((A[0] + Z[0]) / 2, (A[1] + Z[1]) / 2) != (i, j): continue
            e = enc([A, Z], o[0], o[1])
            if e not in K.get(q['k'], []): K[q['k']] = K.get(q['k'], []) + [e]


def load(paths_):
    D = collections.defaultdict(dict); got = ''
    for p in paths_:
        raw = json.load(open(p, encoding='utf-8'))
        got = max(got, raw.get('got') or '')
        for lid, L in raw['data'].items():
            for f in L:
                if f.get('v') in (None, '002'): D[lid][json.dumps(f['g'])] = f
    return {k: list(v.values()) for k, v in D.items()}, got or datetime.date.today().isoformat()


def main(D, got, gu):
    rings = gu_rings(gu)
    idx0 = json.load(open(os.path.join(OUT, 'index.json'), encoding='utf-8'))
    done = [gu_rings(g) for g in set(idx0.get('web', {})) | {gu}]

    def in_done(x, z): return any(inside(r, LON0 + x / KX, LAT0 - z / KY) for r in done)

    def in_gu(x, z): return inside(rings, LON0 + x / KX, LAT0 - z / KY)

    new = collections.defaultdict(lambda: collections.defaultdict(list))
    n = collections.Counter()

    def add_line(k, P):
        if len(P) < 2: return
        m = P[len(P) // 2] if len(P) > 2 else ((P[0][0] + P[-1][0]) / 2, (P[0][1] + P[-1][1]) / 2)
        if not in_gu(*m): return
        c = cell_of(*m); new[c][k].append(enc(P, c[0] * CELL, c[1] * CELL)); n[k] += 1

    for f in D['A058_L']:
        k = 'u' if str(f.get('k')) == '003' else LANE.get(str(f.get('k')))
        if not k or f.get('e') == '003': continue
        for p in paths(f): add_line(k, simplify(world(p)))

    def add_ring(k, f):
        for poly in polys(f):
            P = simplify(world(poly[0]), 0.3)
            if len(P) < 3: continue
            x, z = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
            if not in_gu(x, z): continue
            c = cell_of(x, z); new[c][k].append(enc(P, c[0] * CELL, c[1] * CELL)); n[k] += 1

    for f in D['A004_A']:
        if f.get('e') != '003': add_ring('c', f)
    for f in D['A005_A']:
        k = {'001': 'z', '002': 'w'}.get(str(f.get('k')))
        if k and f.get('e') != '003': add_ring(k, f)

    # 면(도로·교통섬·과속방지턱) — 한 면이 여러 칸에 걸치면 걸친 칸마다 싣는다(그래야 화면 끝에서 안 빠진다)
    for lid, k in (('A001_A', 'R'), ('C080_A', 'I'), ('A067_A', 'H')):
        for f in D[lid]:
            if f.get('e') == '003': continue
            for poly in polys(f):
                Rs = [simplify(world(r), 0.25) for r in poly]
                Rs = [r for r in Rs if len(r) >= 3]
                if not Rs: continue
                xs, zs = [p[0] for p in Rs[0]], [p[1] for p in Rs[0]]
                if not any(in_gu(x, z) for x, z in Rs[0][::max(1, len(Rs[0]) // 12)]): continue
                a, b = cell_of(min(xs), min(zs)), cell_of(max(xs), max(zs))
                for i in range(a[0], b[0] + 1):
                    for j in range(a[1], b[1] + 1):
                        new[(i, j)][k].append([enc(r, i * CELL, j * CELL) for r in Rs])
                n[k] += 1

    placed = set()
    for f in D['A055_P']:
        k = ARROW.get(str(f.get('k')))
        if not k or f.get('e') == '003' or f.get('d') is None: continue
        x, z = world([f['g']])[0]
        if not in_gu(x, z): continue
        for q in FIELD:
            if q['what'] == 'arrow' and field_hit(q, x, z): k = q['to']; n['field_arrow'] += 1; placed.add(q['why'])
        c = cell_of(x, z); new[c]['a'].append([round((x - c[0] * CELL) * 10), round((z - c[1] * CELL) * 10), int(round(float(f['d']))) % 360, k]); n['a'] += 1
    # 현장 고침 화살표가 T-GIS 에 그 자리에 없으면 소유자가 본 대로 하나 넣는다(방향은 같은 차로 화살표의 111°)
    for q in FIELD:
        if q['what'] != 'arrow' or q['why'] in placed: continue
        x, z = (q['lon'] - LON0) * KX, -(q['lat'] - LAT0) * KY
        if not in_gu(x, z): continue
        c = cell_of(x, z); new[c]['a'].append([round((x - c[0] * CELL) * 10), round((z - c[1] * CELL) * 10), 110, q['to']]); n['a'] += 1; n['field_arrow'] += 1
    # T-GIS 에서 선·면이 온 100m 칸
    covered = set()
    for f in D['A058_L']:
        for p in paths(f):
            P = world(p)
            for a, b in zip(P, P[1:]):
                m = max(1, int(math.dist(a, b) // 40) + 1)
                for i in range(m + 1): covered.add((int((a[0] + (b[0] - a[0]) * i / m) // 100), int((a[1] + (b[1] - a[1]) * i / m) // 100)))
    for f in D['A001_A']:
        for poly in polys(f):
            for x, z in world(poly[0]): covered.add((int(x // 100), int(z // 100)))
    for f in D['A054_P']:
        t = str(f.get('c') or '').strip()
        if not t or len(t) > 10 or f.get('e') == '003' or f.get('d') is None: continue
        x, z = world([f['g']])[0]
        if not in_gu(x, z): continue
        c = cell_of(x, z); new[c]['t'].append([round((x - c[0] * CELL) * 10), round((z - c[1] * CELL) * 10), int(round(float(f['d']))) % 360, t]); n['t'] += 1

    idx_path = os.path.join(OUT, 'index.json')
    meta = json.load(open(idx_path, encoding='utf-8'))
    names = set(meta['cells']) | {'%d_%d' % c for c in new}
    dropped = collections.Counter()
    for name in sorted(names):
        i, j = map(int, name.split('_'))
        p = os.path.join(OUT, name + '.json')
        cell = json.load(open(p, encoding='utf-8')) if os.path.exists(p) else {'o': [i * CELL, j * CELL], 'k': {}}
        o, K = cell['o'], cell['k']
        fresh = new.get((i, j), {})
        corners = [in_gu(o[0] + dx, o[1] + dz) for dx in (0, CELL / 2, CELL) for dz in (0, CELL / 2, CELL)]
        if not fresh and not any(corners): continue
        for k in REPLACE:
            if k not in K: continue
            keep = []
            for a in K[k]:
                if k in ('a', 't'): x, z = o[0] + a[0] / 10, o[1] + a[1] / 10
                else:
                    P = decode(a[0] if k in AREAK else a, o); x, z = P[len(P) // 2]
                if in_gu(x, z) and (k in AREAK or (int(x // 100), int(z // 100)) in covered): dropped[k] += 1
                else: keep.append(a)
            if keep: K[k] = keep
            else: del K[k]
        for k, v in fresh.items(): K[k] = K.get(k, []) + [a for a in v if k not in AREAK or a not in K.get(k, [])]
        field_cell(cell, i, j)
        # 칸 전체가 T-GIS 로 바꾼 구들 안이면 「도로 면이 있으니 선에 두께를 주어 면을 흉내 내지 말라」
        if K.get('R') and all(in_done(o[0] + dx, o[1] + dz) for dx in (0, CELL / 2, CELL) for dz in (0, CELL / 2, CELL)): cell['full'] = 1
        s = json.dumps(cell, separators=(',', ':'))
        open(p, 'w', encoding='utf-8', newline='\n').write(s)
        meta['cells'][name] = len(s)

    web = meta.get('web', {})
    web[gu] = {'got': got, 'counts': dict(n)}
    meta['web'] = web
    meta['field'] = [{'what': f['what'], 'lat': f['lat'], 'lon': f['lon'], 'why': f['why']} for f in FIELD]
    meta['made'] = datetime.date.today().isoformat()
    meta['fields']['칸 파일 k 면'] = 'R 도로 면 · I 교통섬 · H 과속방지턱 = [[바깥 고리],[구멍]…] · full 1 = 칸 전체가 T-GIS 면을 가진 구 안'
    base = meta['source'].split(' ＋ ')[0]
    meta['source'] = base + ' ＋ ' + '·'.join(web) + ' = 서울시 교통안전시설물관리시스템(T-GIS) 화면(' + got + ' 받음 · 도로 면·교통섬 포함)'
    open(idx_path, 'w', encoding='utf-8', newline='\n').write(json.dumps(meta, ensure_ascii=False, separators=(',', ':')))
    print(gu, '넣음', dict(n)); print('뺌', dict(dropped))
    print('크기', sum(meta['cells'].values()) // 1024, 'KB')


if __name__ == '__main__':
    D, got = load(sys.argv[2:])
    for g in sys.argv[1].split(','): main(D, got, g)
