# -*- coding: utf-8 -*-
# 데이터 압축지도 — 🛰 입체 지도(sky.html)의 길: data/nav-six.json(여섯 구 길 묶음 · 표준노드링크)에서 그리는 데 쓰는 칸만 뗀다 → data/sky/roads-six.json
#   py -3.12 -X utf8 tools/sky/roads-bake.py     (nav-six 를 다시 구우면 이것도 다시 · 1초)
import json, math, os, collections
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); N = json.load(open(os.path.join(ROOT, 'data', 'nav-six.json'), encoding='utf-8'))
ND = {}; NM = {}; names = []; L = []
def nd(k): return ND.setdefault(k, len(ND))
def nm(t):
    if t not in NM: NM[t] = len(names); names.append(t)
    return NM[t]
for x in N['links']:
    L.append([int(x[0]), nd(x[1]), nd(x[2]), x[5], x[6] or 1, x[4], nm(x[7] or ''), int(x[12] or 0)] + list(x[9]))
# 마주 오는 길과 겹치지 않게: 링크 선은 방향마다 한 줄이라 차로 수만큼 폭을 주면 가운데서 겹친다. 마주 보는 같은 이름 길까지의 거리 D 를 재어, 왼쪽 가장자리가 두 선의 한가운데보다 넘어가면 그만큼 오른쪽으로 민다
W = 3.1; P = []; G = collections.defaultdict(list)
for l in L:
    x, y = l[8], l[9]; o = [(x / 1e5 * 88800, y / 1e5 * 111000)]
    for i in range(10, len(l), 2): x += l[i]; y += l[i + 1]; o.append((x / 1e5 * 88800, y / 1e5 * 111000))
    P.append(o)
for n, o in enumerate(P):
    for i in range(len(o) - 1):
        a, b = o[i], o[i + 1]; m = max(1, int(math.dist(a, b) / 25)); s = set()
        for k in range(m + 1): s.add((int((a[0] + (b[0] - a[0]) * k / m) // 30), int((a[1] + (b[1] - a[1]) * k / m) // 30)))
        for c in s: G[c].append((n, i))
def opp(n, X, dx, dy):
    best = None
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for q, k in G.get((int(X[0] // 30) + i, int(X[1] // 30) + j), ()):
                if q == n or L[q][6] != L[n][6]: continue
                c, e = P[q][k], P[q][k + 1]; t = math.dist(c, e)
                if t < 1: continue
                ex, ey = (e[0] - c[0]) / t, (e[1] - c[1]) / t
                if dx * ex + dy * ey > -0.93: continue
                f = (X[0] - c[0]) * ex + (X[1] - c[1]) * ey
                if f < -2 or f > t + 2: continue
                h = (c[0] + ex * f - X[0], c[1] + ey * f - X[1]); D = math.hypot(*h)
                if D < 40 and dx * h[1] - dy * h[0] > 0 and (best is None or D < best): best = D
    return best
SH = []
for n, o in enumerate(P):
    q = [0]
    for a, b in zip(o, o[1:]): q.append(q[-1] + math.dist(a, b))
    v = []
    for f in (0.2, 0.5, 0.8):
        s = q[-1] * f; i = 1
        while i < len(q) - 1 and q[i] < s: i += 1
        a, b = o[i - 1], o[i]; d = math.dist(a, b)
        if d < 0.5: continue
        g = (s - q[i - 1]) / d; D = opp(n, (a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g), (b[0] - a[0]) / d, (b[1] - a[1]) / d)
        if D: v.append(D)
    D = sorted(v)[len(v) // 2] if v else None; SH.append(0 if D is None else max(0, min(120, round((L[n][4] * W / 2 - D / 2 + 0.15) * 10))))
d = {'schema': 'tg-sky-roads/1', 'made': N['made'], 'source': N['source'].split(' · 신호')[0], 'note': 'data/nav-six.json 에서 그리는 칸만 뗀 것(값은 그대로) · ' + N['area'],
     'fields': 'names 길 이름 · links[[링크 ID, 시작 마디, 끝 마디, 도로 등급 1~7, 차로, 제한속도, 이름 차례, 도로 유형(0 일반 · 1 고가 · 2 지하차도 · 3 교량 · 4 터널), 선 = 경도·위도×1e5 첫 점 + 차이…]] — 마디 번호는 이 파일 안에서만 쓰는 차례 · shift[링크 차례대로 오른쪽으로 미는 거리(0.1m) — 차로 3.1m 폭으로 그릴 때 마주 오는 길과 겹치지 않게 하는 그림용 값]', 'shift': SH, 'names': names, 'links': L}
os.makedirs(os.path.join(ROOT, 'data', 'sky'), exist_ok=True); p = os.path.join(ROOT, 'data', 'sky', 'roads-six.json')
json.dump(d, open(p, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':')); print(len(L), '링크', os.path.getsize(p), '밀린 링크', sum(1 for s in SH if s))

# 이름표(교차로 이름만) — 일반용 기기는 엮임 자료(ontology-core)를 받지 않으므로 따로 뗀다. 이름은 T-GIS 교차로 이름 그대로
I = json.load(open(os.path.join(ROOT, 'ontology-core', 'data', 'core-six', 'index.json'), encoding='utf-8')); n = [[x[1], x[2], x[3]] for x in I['items'] if x[0].startswith('INT-') and x[2]]
p = os.path.join(ROOT, 'data', 'sky', 'names-six.json'); json.dump({'schema': 'tg-sky-names/1', 'made': I.get('made', N['made']), 'source': '서울시 교통안전시설물 교차로 이름(T-GIS)', 'note': 'ontology-core/data/core-six/index.json 에서 교차로 이름과 자리만 뗀 것', 'fields': 'items[[이름, 위도, 경도]]', 'items': n}, open(p, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':')); print(len(n), '이름', os.path.getsize(p))
