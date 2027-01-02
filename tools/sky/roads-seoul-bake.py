# -*- coding: utf-8 -*-
# 입체 지도의 길 — 여섯 구(roads-six.json) 밖 서울: 구마다 한 장 → data/sky/roads/<구 코드>.json + index.json
#   길 선·등급·이름·제한속도 = 국가교통정보센터(ITS) 전국 표준노드링크(권역 저장소 datamap-data-seoul 의 r/<구>/itsl.json — 여섯 구 파일과 같은 판·같은 링크 ID)
#   차로 수 = 가르고 서울 길 묶음(gargo/pk-seoul/core.json)에서 그 ITS 링크와 짝지어진 줄의 차로. 짝이 없으면 같은 이름·등급 길의 가운데값, 그것도 없으면 1차로로 둔다(그림용 어림 · lg = 1)
#   유형(터널·다리·고가·지하차도) = Overture Maps 길(OpenStreetMap)의 터널·다리 표시를 선이 겹치는 몫으로 옮김
#   마디 = 링크 끝점 좌표(표준노드링크는 같은 마디를 쓰는 링크의 끝점이 같다)
#   py -3.12 -X utf8 tools/sky/roads-seoul-bake.py <datamap-data-seoul 폴더> <Overture segment.parquet>   (nav-seoul.json 이 있는 PC 라면 그 차로·유형이 더 정확하다 — 나중에 바꿀 자리)
#   필요한 것: numpy shapely pyarrow
import json, math, os, sys, glob, collections, statistics, time
import numpy as np, shapely, pyarrow.parquet as pq
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'data', 'sky', 'roads'); W = 3.1; KX, KY = 88800, 111000
def line(v, k=0):
    x, y = v[k], v[k + 1]; o = [(x, y)]
    for i in range(k + 2, len(v), 2): x += v[i]; y += v[i + 1]; o.append((x, y))
    return o
def xy(o): return [(x / 1e5 * KX, y / 1e5 * KY) for x, y in o]
SIX = json.load(open(os.path.join(ROOT, 'data', 'sky', 'roads-six.json'), encoding='utf-8')); HAS = {str(l[0]): l for l in SIX['links']}
def lanes():
    c = json.load(open(os.path.join(ROOT, 'gargo', 'pk-seoul', 'core.json'), encoding='utf-8')); L = collections.defaultdict(list)
    for s in c['segs']:
        for q in (14, 15):
            if s[q] >= 0 and s[11]: L[c['links'][s[q]]].append(s[11])
    return {k: collections.Counter(v).most_common(1)[0][0] for k, v in L.items()}
def flags(fn):   # 터널·다리 선(부분 표시는 그 몫만)
    t = pq.read_table(fn, columns=['road_flags', 'level_rules', 'geometry']).to_pydict(); G, V = [], []
    for r, lv, g in zip(t['road_flags'], t['level_rules'], t['geometry']):
        if not r: continue
        g = shapely.from_wkb(g)
        for x in r:
            k = 'T' if 'is_tunnel' in (x['values'] or []) else 'B' if 'is_bridge' in (x['values'] or []) else None
            if not k: continue
            b = x['between']; p = g if not b else shapely.ops.substring(g, b[0], b[1], normalized=True)
            if p.length > 0: G.append(shapely.transform(p, lambda a: a * [KX, KY])); V.append(k)
    return shapely.STRtree(G), G, V
import shapely.ops
def ground():   # 땅 높이(elv/seoul.json) — 산을 뚫는 터널과 평지 지하차도를 가른다
    g = json.load(open(os.path.join(ROOT, 'data', 'sky', 'elv', 'seoul.json'), encoding='utf-8'))['fine']; d = np.array(g['d'], float).reshape(g['h'], g['w']); d[:, 0] = np.cumsum(d[:, 0]); Z = np.cumsum(d, 1) * .5; b = g['box']
    def z(x, y): return Z[min(g['h'] - 1, max(0, int((b[3] - y / KY) / (b[3] - b[1]) * g['h']))), min(g['w'] - 1, max(0, int((x / KX - b[0]) / (b[2] - b[0]) * g['w'])))]
    return z
RB = 14
def kind(o, F, nm, z):
    tr, G, V = F; L = shapely.LineString(o)
    if L.length < 1: return 0
    hit = {'T': [], 'B': []}
    for j in tr.query(L.buffer(RB), predicate='intersects'):
        c = L.intersection(G[j].buffer(RB))
        if c.length > min(40, L.length * .5): hit[V[j]].append(c)   # 가로질러 지나가는 것은 30m 를 넘지 않는다
    f = {k: (shapely.union_all(v).length / L.length if v else 0) for k, v in hit.items()}
    if f['T'] > .5 or f['T'] > .25 and '터널' in nm or f['T'] * L.length > 250:
        q = [L.interpolate(i / 10, normalized=True) for i in range(11)]; h = [z(p.x, p.y) for p in q]
        return 4 if max(h[i] - (h[0] + (h[-1] - h[0]) * i / 10) for i in range(11)) > 5 or L.length > 500 or '터널' in nm else 2
    if f['B'] > .55: return 3 if '교' in nm else 1
    return 0
def shifts(L):   # roads-bake.py 와 같은 셈: 마주 오는 길과 겹치지 않게 오른쪽으로 미는 거리
    P = [xy(line(l, 8)) for l in L]; G = collections.defaultdict(list)
    for n, o in enumerate(P):
        for i in range(len(o) - 1):
            a, b = o[i], o[i + 1]; m = max(1, int(math.dist(a, b) / 25))
            for c in {(int((a[0] + (b[0] - a[0]) * k / m) // 30), int((a[1] + (b[1] - a[1]) * k / m) // 30)) for k in range(m + 1)}: G[c].append((n, i))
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
    R = []
    for n, o in enumerate(P):
        q = [0]; v = []
        for a, b in zip(o, o[1:]): q.append(q[-1] + math.dist(a, b))
        for f in (0.2, 0.5, 0.8):
            s = q[-1] * f; i = 1
            while i < len(q) - 1 and q[i] < s: i += 1
            a, b = o[i - 1], o[i]; d = math.dist(a, b)
            if d < 0.5: continue
            g = (s - q[i - 1]) / d; D = opp(n, (a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g), (b[0] - a[0]) / d, (b[1] - a[1]) / d)
            if D: v.append(D)
        D = sorted(v)[len(v) // 2] if v else None; R.append(0 if D is None else max(0, min(120, round((L[n][4] * W / 2 - D / 2 + 0.15) * 10))))
    return R
def main():
    LN, F, Z = lanes(), flags(sys.argv[2]), ground(); A = []; seen = set(HAS); src = ''
    for f in sorted(glob.glob(os.path.join(sys.argv[1], 'r', '*', 'itsl.json'))):
        d = json.load(open(f, encoding='utf-8')); src = d['source'].split(' — ')[0]
        for x in d['items']:
            if x[0] in seen or len(x[4]) < 4: continue
            seen.add(x[0]); A.append((d['gu'], x))
    by = collections.defaultdict(list)
    for g, x in A:
        if x[0] in LN: by[(x[2], x[1])].append(LN[x[0]])
    L, GU, lg = [], [], 0; ND = {}; NM = {}
    for g, x in A:
        o = line(x[4]); n = LN.get(x[0]); q = by.get((x[2], x[1]))
        if not n: lg += 1; n = int(statistics.median_low(q)) if x[2] and q and len(q) > 2 else 1
        L.append([int(x[0]), ND.setdefault(o[0], len(ND)), ND.setdefault(o[-1], len(ND)), x[1], max(1, min(8, n)), x[3], NM.setdefault(x[2] or '', len(NM)), kind(xy(o), F, x[2] or '', Z)] + list(x[4])); GU.append(g)
    SH = shifts(L); names = list(NM); print('링크', len(L), '차로 어림', lg, '유형', collections.Counter(l[7] for l in L))
    if '--test' in sys.argv:   # 여섯 구 파일로 견줘 본다
        T = [(l, kind(xy(line(l, 8)), F, SIX['names'][l[6]], Z)) for l in SIX['links'] if l[7] or l[0] % 9 == 0]; print('유형 견주기(참 → 셈)', collections.Counter((l[7], k) for l, k in T)); print('차로 견주기', sum(LN[str(l[0])] == l[4] for l in SIX['links'] if str(l[0]) in LN), '/', sum(str(l[0]) in LN for l in SIX['links'])); return
    SG = json.load(open(os.path.join(ROOT, 'data', 'sigdir', 'index.json'), encoding='utf-8'))['pts']; S6 = json.load(open(os.path.join(ROOT, 'data', 'sky', 'names-six.json'), encoding='utf-8'))['items']
    near = {(int(a / .0008), int(b / .0008)) for _, a, b in S6}; os.makedirs(OUT, exist_ok=True); ix = []
    used = set(); NA = []
    for g in sorted(set(GU)):
        I = [i for i, q in enumerate(GU) if q == g]; nm = sorted({L[i][6] for i in I}); re = {k: j for j, k in enumerate(nm)}; B = [1e9, 1e9, -1e9, -1e9]; rows = []
        for i in I:
            for x, y in line(L[i], 8): B = [min(B[0], x), min(B[1], y), max(B[2], x), max(B[3], y)]
            r = list(L[i]); r[6] = re[r[6]]; rows.append(r)
        cells = {(int(y / 1e5 / .003), int(x / 1e5 / .003)) for i in I for x, y in line(L[i], 8)}
        for k, (la, lo, t) in SG.items():
            if k in used or not t or (int(la / .003), int(lo / .003)) not in cells or any((int(la / .0008) + a, int(lo / .0008) + b) in near for a in (-1, 0, 1) for b in (-1, 0, 1)): continue
            used.add(k); NA.append([t, la, lo])
        box = [round(v / 1e5, 5) for v in B]; p = os.path.join(OUT, g + '.json')
        json.dump({'schema': 'tg-sky-roads/2', 'gu': g, 'source': src + ' · 차로 수 일부와 터널·다리 표시 = OpenStreetMap 기여자(ODbL)', 'names': [names[k] for k in nm], 'links': rows, 'shift': [SH[i] for i in I]}, open(p, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
        ix.append({'gu': g, 'box': box, 'n': len(I), 'bytes': os.path.getsize(p)})
    json.dump({'schema': 'tg-sky-roads-index/1', 'made': time.strftime('%Y-%m-%d'), 'source': src, 'note': '여섯 구 파일(roads-six.json)에 없는 서울 길. 지금 보는 자리에 걸친 구만 받는다. 마디 번호는 이 폴더 안에서만 함께 쓰는 차례. 차로 수를 모르는 링크 %d개는 같은 이름 길의 가운데값이나 1차로로 둔 그림용 어림이다' % lg,
               'fields': 'roads-six.json 과 같다', 'gu': ix}, open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
    json.dump({'schema': 'tg-sky-names/1', 'source': '서울시 교통빅데이터플랫폼(T-Data) 신호 교차로 이름', 'note': '여섯 구(names-six.json) 밖', 'fields': 'items[[이름, 위도, 경도]]', 'items': NA}, open(os.path.join(ROOT, 'data', 'sky', 'names-seoul.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
    print('구', len(ix), 'bytes', sum(i['bytes'] for i in ix), '가장 큰', max(i['bytes'] for i in ix), '교차로 이름', len(used))
if __name__ == '__main__': main()
