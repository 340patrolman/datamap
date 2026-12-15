# -*- coding: utf-8 -*-
# 가르고 — 유턴이 허용된 자리 → data/gargo-uturn.json
#   소유자 2026-11-28 「(유턴 허용 자리가 아니면 평상시 안내에서 유턴을) 막도록 고치기」 — 길 엔진(gargo.js uBad)이 읽는다.
#   재료 = 국가교통정보센터 전국 표준노드링크 TURNINFO 의 유턴 허용(011) — data/nav-six.json(여섯 구) + data/nav-seoul.json(서울 전체 · 저장소 밖 파일, 없으면 멈춘다).
#   자리마다 「어느 쪽에서 들어와 도는가」(진입 방위)를 같이 싣는다 — 방위 없이 자리만 보면 맞은편·교차 도로의 유턴까지 통과한다(2026-11-28 독립 검수).
#   이 표가 담은 넓이(칸) 밖에서는 엔진이 유턴을 막지 않는다(자료가 없다는 뜻이지 허용이 아니다).
#   nav 파일을 다시 구우면 이 도구도 다시.  py -3.12 -X utf8 tools/gargo/uturn-bake.py
import json, os, math, datetime
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CELL = 0.005
SRC = ('nav-six.json', 'nav-seoul.json')
# 2026-12-15 — 표준노드링크 표에 빠진 유턴 자리를 서울시 T-GIS 노면 표시로 보탠다(소유자 「길찾기 먼저 고치고 병합」)
#   서초역→서초경찰서: 4036 북행 좌·유턴 자리(교통과 현시도 「남→서 좌·유턴 3현시」 · 노면 좌·유턴 화살표 · 유턴구역선)가 ITS 표에 없어 2.2km 를 돌았다.
#   유턴구역선(T-GIS 차선 k 003 · data/tgis-lane 「u」) 한 줄마다, 그 줄 앞 TG_BACK m 안에서 줄 쪽을 보는(TG_DEG 안) 유턴 든 화살표(U·LU)가 있으면
#   그 화살표 방향을 진입 방위로 · 자리는 그 줄 위 화살표에서 가장 가까운 점 + 그 앞 좁은 띠의 길 마디(아래 TG_ALONG). 화살표 없는 유턴구역선은 방향을 몰라 싣지 않는다.
TG_BACK, TG_DEG = 120.0, 35.0
TG_LON0, TG_LAT0, TG_KX, TG_KY = 127.01, 37.49, 88800.0, 111000.0


TG_ALONG, TG_SIDE, TG_COVER = 70.0, 12.0, 40.0
#   길 그래프는 유턴을 교차로 마디에서 꺾는다 — 유턴구역선 자리에서 화살표 쪽 좁은 띠(앞 TG_ALONG m · 옆 TG_SIDE m) 안 마디를 가까운 차례로 싣되,
#   TG_COVER m(엔진의 허용 반경 — 줄 자리만으로 덮임)를 넘는 첫 마디에서 멈춘다(그 너머 다음 교차로까지 허용이 번지지 않게 · 2026-12-15 독립 검수).
#   서초경찰서 4036 북행: 줄에서 26m 중간 마디 · 66m 교차로 마디(여기서 멈춤).
#   화살표 하나는 「앞쪽에서 가장 가까운 유턴구역선 하나」에만 붙는다(120m 안 줄 전부에 붙이면 남의 줄이 반대 방향까지 허용됐다 — 독립 검수 29%).


def ahead_nodes(grid, lon, lat, brg):
    got = []
    gx, gy = int(lon // 0.001), int(lat // 0.001)
    ux, uy = math.sin(math.radians(brg)), math.cos(math.radians(brg))
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for v in grid.get((gx + dx, gy + dy), ()):
                mx, my = metres((lon, lat), v)
                al, sd = mx * ux + my * uy, abs(mx * uy - my * ux)
                if 1 < al <= TG_ALONG and sd <= TG_SIDE:
                    got.append((al, v))
    out = []
    for al, v in sorted(got):
        out.append(v)
        if al > TG_COVER:
            break
    return out


def near_on(P, ax, az):
    best = None
    for (x1, z1), (x2, z2) in zip(P, P[1:] or P):
        vx, vz = x2 - x1, z2 - z1
        t = 0.0 if not (vx or vz) else max(0.0, min(1.0, ((ax - x1) * vx + (az - z1) * vz) / (vx * vx + vz * vz)))
        q = (x1 + t * vx, z1 + t * vz)
        d = math.hypot(q[0] - ax, q[1] - az)
        if best is None or d < best[0]:
            best = (d, q)
    return best


def tgis_uturns(grid):
    d = os.path.join(ROOT, 'data', 'tgis-lane')
    if not os.path.isdir(d):
        return set(), 0
    out, nl = set(), 0
    for fn in os.listdir(d):
        if not fn.endswith('.json') or fn == 'index.json':
            continue
        j = json.load(open(os.path.join(d, fn), encoding='utf-8'))
        o, k = j.get('o'), j.get('k') or {}
        if not o:
            continue
        arrows = [(o[0] + a[0] * 0.1, o[1] + a[1] * 0.1, a[2]) for a in k.get('a', []) if 'U' in str(a[3])]
        lines = []
        for Ln in k.get('u', []):
            x, z = o[0] + Ln[0] * 0.1, o[1] + Ln[1] * 0.1
            P = [(x, z)]
            for i in range(2, len(Ln) - 1, 2):
                x += Ln[i] * 0.1; z += Ln[i + 1] * 0.1
                P.append((x, z))
            lines.append(P)
        nl += len(lines)
        for ax, az, ang in arrows:
            best = None
            for P in lines:
                dist, q = near_on(P, ax, az)
                if dist > TG_BACK:
                    continue
                if dist > 3:
                    to = math.degrees(math.atan2(-(q[1] - az), q[0] - ax))
                    if abs((to - ang + 180) % 360 - 180) > TG_DEG:
                        continue
                if best is None or dist < best[0]:
                    best = (dist, q)
            if not best:
                continue
            q = best[1]
            lon, lat = TG_LON0 + q[0] / TG_KX, TG_LAT0 - q[1] / TG_KY
            brg = int(round(90 - ang)) % 360
            out.add((round(lon, 5), round(lat, 5), brg))
            for v in ahead_nodes(grid, lon, lat, brg):
                out.add((round(v[0], 5), round(v[1], 5), brg))
    return out, nl


BACK = 15.0   # 진입 방위는 마디에서 이만큼(m) 뒤의 점에서 마디를 보고 잰다(끝 토막이 아주 짧으면 방위가 튄다)


def line(g):
    x, y = g[0], g[1]
    out = [(x / 1e5, y / 1e5)]
    for i in range(2, len(g), 2):
        x += g[i]; y += g[i + 1]
        out.append((x / 1e5, y / 1e5))
    return out


def metres(a, b):
    k = math.cos(math.radians((a[1] + b[1]) / 2))
    return (b[0] - a[0]) * 111320 * k, (b[1] - a[1]) * 110950


def approach(pts):
    end = pts[-1]
    for q in reversed(pts[:-1]):
        dx, dy = metres(q, end)
        if math.hypot(dx, dy) >= BACK:
            break
    else:
        q = pts[0]
        dx, dy = metres(q, end)
    if not (dx or dy):
        return None
    return int(round(math.degrees(math.atan2(dx, dy)))) % 360


def main():
    pts, cells, made, count = set(), set(), [], []
    grid = {}
    for name in SRC:
        nav = json.load(open(os.path.join(ROOT, 'data', name), encoding='utf-8'))
        made.append(str(nav.get('made', '')))
        links = {l[0]: l for l in nav['links']}
        n = 0
        for node, st, ed, ty in nav['turns']:
            if ty != '011' or st not in links:
                continue
            l = links[st]
            g = line(l[9])
            if l[2] != node:
                if l[1] != node:
                    continue
                g = g[::-1]
            b = approach(g)
            if b is None:
                continue
            n += 1
            spots = [g[-1]]
            v = nav['nodes'].get(node)
            if v:
                spots.append((v[0], v[1]))
            for s in spots:
                pts.add((round(s[0], 5), round(s[1], 5), b))
        count.append('%s %d' % (name, n))
        cells |= {'%d,%d' % (int(v[0] // CELL), int(v[1] // CELL)) for v in nav['nodes'].values()}
        for v in nav['nodes'].values():
            grid.setdefault((int(v[0] // 0.001), int(v[1] // 0.001)), []).append((v[0], v[1]))
    tg, nl = tgis_uturns(grid)
    tg_new = tg - pts
    pts |= tg
    count.append('T-GIS 유턴구역선 %d줄 → 자리×방위 %d(새로 %d)' % (nl, len(tg), len(tg_new)))
    doc = {'schema': 'tg-gargo-uturn/2', 'made': datetime.date.today().isoformat(),
           'source': '국가교통정보센터(ITS) 전국 표준노드링크(%s) TURNINFO 의 유턴 허용(회전 유형 011) — data/nav-six.json · data/nav-seoul.json' % ' · '.join(sorted(set(made))) + ' ＋ 서울시 교통안전시설물(T-GIS) 유턴구역선과 유턴 든 노면 화살표 — data/tgis-lane',
           'note': ['표에 적힌 유턴 허용 자리만 — 현장에는 있는데 표에 없는 자리가 있을 수 있다', 'T-GIS 노면의 유턴구역선 중 유턴 화살표(U·좌·유턴)가 앞쪽 가장 가까운 줄로 보는 자리도 허용(방향 = 화살표 · 줄 앞 좁은 띠의 마디까지) — 표준노드링크 표에 빠진 자리를 메운다(2026-12-15 서초경찰서 4036 북행)', 'cells 밖은 자료가 없는 곳이라 엔진이 유턴을 막지 않는다', '긴급 출동(코드 0·1·소방)에는 적용하지 않는다'],
           'fields': 'cell 칸 크기(도) · cells[「경도칸,위도칸」 글자] = 이 자료가 담은 넓이 · pts[[경도, 위도, 진입 방위(도 · 북 0 · 동 90)]] = 그 쪽에서 들어올 때 유턴이 허용된 자리',
           'cell': CELL, 'cells': sorted(cells), 'pts': sorted(pts)}
    p = os.path.join(ROOT, 'data', 'gargo-uturn.json')
    json.dump(doc, open(p, 'w', encoding='utf-8', newline=chr(10)), ensure_ascii=False, separators=(',', ':'))
    print('읽은 허용', ' · '.join(count), '· 허용 자리×방위', len(pts), '· 칸', len(cells), '· 바이트', os.path.getsize(p))


if __name__ == '__main__':
    main()
