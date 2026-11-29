# -*- coding: utf-8 -*-
# 🛣 T-GIS 에만 있는 새 도로(차선·횡단보도) → data/tgis-road-seocho.json
#   py -3.12 -X utf8 tools/signal/tgis-road-bake.py
#   재료(저장소 밖) = 07_API키/신호앱/tgis_read/tgis_road_seocho_v2_20261129.json — T-GIS 화면에 보이는 것(VIEW_CDE 002)만 서초구(GU 650)
#   바탕지도(data/base/t · OSM)의 찻길에서 22m 넘게 먼 선을 묶고, 눈으로 「새 도로」임을 확인한 묶음(PICK · 묶음 가운데 자리)만 싣는다
#   옛 도로(철거 구역에 남은 선)·주차장 선은 싣지 않는다. 소유자 결정 2026-11-29 「서초구의 새 도로 전부」
import json, math, collections, os
from pyproj import Transformer
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(os.path.dirname(ROOT), '07_API키', '신호앱', 'tgis_read', 'tgis_road_seocho_v2_20261129.json')
# (위도, 경도, 이름) — 2026-11-29 T-GIS 화면 확인
PICK = [(37.48430, 126.98869, '디에이치 방배 안 길'), (37.48177, 126.98914, '디에이치 방배 남쪽 길'), (37.45512, 127.04878, '원지동 경부고속도로 옆 길'), (37.46223, 127.02837, '우면동 양재천 옆 길')]
tr = Transformer.from_crs('EPSG:5181', 'EPSG:4326', always_xy=True)


def xz(lo, la): return ((lo - 127.01) * 88800, -(la - 37.49) * 111000)


def lines(t, c):
    if t == 'LineString': return [c]
    if t in ('MultiLineString', 'Polygon'): return c
    if t == 'MultiPolygon': return [r for p in c for r in p]
    return []


def main():
    D = json.load(open(SRC, encoding='utf-8'))
    G = collections.defaultdict(list); CELL = 60
    for ix in (-1, 0, 1):
        for iz in (-1, 0):
            f = os.path.join(ROOT, 'data', 'base', 't', '%d_%d.json' % (ix, iz))
            if not os.path.exists(f): continue
            for c, L in json.load(open(f, encoding='utf-8'))['roads'].items():
                if c in ('f', 'c'): continue
                for r in L:
                    x, z = r[2], r[3]; P = [(x, z)]
                    for k in range(4, len(r), 2): x += r[k]; z += r[k + 1]; P.append((x, z))
                    for a, b in zip(P, P[1:]):
                        for i in range(int((min(a[0], b[0]) - 40) // CELL), int((max(a[0], b[0]) + 40) // CELL) + 1):
                            for j in range(int((min(a[1], b[1]) - 40) // CELL), int((max(a[1], b[1]) + 40) // CELL) + 1): G[(i, j)].append((a, b))

    def near(p):
        best = 999
        for a, b in G.get((int(p[0] // CELL), int(p[1] // CELL)), []):
            L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2
            t = 0 if L == 0 else max(0, min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L))
            best = min(best, math.dist(p, (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))))
        return best
    LN = []
    for k, eve, t, c, yr, wk in D['lanes']:
        for L in lines(t, c):
            ll = [tr.transform(*q) for q in L]; P = [xz(*q) for q in ll]; Sm = []
            for a, b in zip(P, P[1:]):
                n = max(1, int(math.dist(a, b) // 8))
                Sm += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
            Sm.append(P[-1])
            d = [near(p) for p in Sm]
            LN.append({'k': k, 'wk': wk, 'yr': yr, 'll': ll, 'S': Sm, 'far': sum(v > 22 for v in d) / len(d), 'off': sum(v > 12 for v in d) / len(d)})
    new = [l for l in LN if l['far'] >= 0.6 and l['wk'] == '001' and not l['yr']]
    H = collections.defaultdict(set)
    for i, l in enumerate(new):
        for p in l['S']: H[(int(p[0] // 30), int(p[1] // 30))].add(i)
    par = list(range(len(new)))

    def fd(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for (i, j), v in H.items():
        nb = set()
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1): nb |= H.get((i + di, j + dj), set())
        for a in v:
            for b in nb:
                if a < b and fd(a) != fd(b) and any(math.dist(p, q) < 30 for p in new[a]['S'][::2] for q in new[b]['S'][::2]): par[fd(b)] = fd(a)
    cl = collections.defaultdict(list)
    for i in range(len(new)): cl[fd(i)].append(i)
    sel = []; got = []
    for la, lo, nm in PICK:
        c = xz(lo, la)
        best = min(cl.values(), key=lambda v: math.dist(c, (sum(p[0] for i in v for p in new[i]['S']) / sum(len(new[i]['S']) for i in v), sum(p[1] for i in v for p in new[i]['S']) / sum(len(new[i]['S']) for i in v))))
        P = [p for i in best for p in new[i]['S']]
        d = math.dist(c, (sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)))
        if d > 150: print('못 찾음', nm, round(d)); continue
        sel += [new[i] for i in best]; got.append(nm)
    cells = collections.defaultdict(list)
    for l in sel:
        for p in l['S']: cells[(int(p[0] // 30), int(p[1] // 30))].append(p)

    def by_sel(p, r=25):
        i, j = int(p[0] // 30), int(p[1] // 30)
        return any(math.dist(p, q) <= r for di in (-1, 0, 1) for dj in (-1, 0, 1) for q in cells.get((i + di, j + dj), []))
    ids = {id(l) for l in sel}
    out = [l for l in LN if id(l) in ids or (l['off'] >= 0.4 and l['wk'] == '001' and not l['yr'] and any(by_sel(p) for p in l['S']))]
    cross = []
    for k, eve, t, c, yr, wk in D['cross']:
        for R in lines(t, c)[:1]:
            ll = [tr.transform(*q) for q in R]; P = [xz(*q) for q in ll]
            m = (sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P))
            if wk == '001' and by_sel(m): cross.append(ll)

    def flat(ll): return [v for lo, la in ll for v in (round(lo, 6), round(la, 6))]
    doc = {'schema': 'tg-tgis-road/1', 'made': '2026-11-29', 'source': '서울시 교통안전시설물관리시스템(T-GIS) 차선·횡단보도 — 서초구 · 화면에 보이는 것(2026-11-29 받음)',
           'note': '바탕지도(OSM)에 없는 새 도로만. 시설 도면이라 실제 통행 가능 여부(개통)는 알 수 없다.', 'fields': 'lanes[[차선 갈래(A058_KND · 001 중앙선 004 정지선), [경도, 위도, …]]] · cross[[경도, 위도, …] 횡단보도 테두리] · names 실은 곳',
           'names': got, 'lanes': [[l['k'], flat(l['ll'])] for l in out], 'cross': [flat(c) for c in cross]}
    p = os.path.join(ROOT, 'data', 'tgis-road-seocho.json')
    json.dump(doc, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('실음', got, '차선', len(out), '횡단보도', len(cross), os.path.getsize(p) // 1024, 'KB')


if __name__ == '__main__':
    main()
