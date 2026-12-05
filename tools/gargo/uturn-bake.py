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
    doc = {'schema': 'tg-gargo-uturn/2', 'made': datetime.date.today().isoformat(),
           'source': '국가교통정보센터(ITS) 전국 표준노드링크(%s) TURNINFO 의 유턴 허용(회전 유형 011) — data/nav-six.json · data/nav-seoul.json' % ' · '.join(sorted(set(made))),
           'note': ['표에 적힌 유턴 허용 자리만 — 현장에는 있는데 표에 없는 자리가 있을 수 있다', 'cells 밖은 자료가 없는 곳이라 엔진이 유턴을 막지 않는다', '긴급 출동(코드 0·1·소방)에는 적용하지 않는다'],
           'fields': 'cell 칸 크기(도) · cells[「경도칸,위도칸」 글자] = 이 자료가 담은 넓이 · pts[[경도, 위도, 진입 방위(도 · 북 0 · 동 90)]] = 그 쪽에서 들어올 때 유턴이 허용된 자리',
           'cell': CELL, 'cells': sorted(cells), 'pts': sorted(pts)}
    p = os.path.join(ROOT, 'data', 'gargo-uturn.json')
    json.dump(doc, open(p, 'w', encoding='utf-8', newline=chr(10)), ensure_ascii=False, separators=(',', ':'))
    print('읽은 허용', ' · '.join(count), '· 허용 자리×방위', len(pts), '· 칸', len(cells), '· 바이트', os.path.getsize(p))


if __name__ == '__main__':
    main()
