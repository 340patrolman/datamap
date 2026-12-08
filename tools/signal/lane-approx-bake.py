# -*- coding: utf-8 -*-
# 🛣 근사 차선 — 서울 고속·도시고속 본선에서 T-GIS 차선(data/tgis-lane)이 없는 구간만 → data/lane-approx/
#   python3 tools/signal/lane-approx-bake.py      (통신 없음 · 몇십 초)
#   재료 = data/nav-express.json(국가교통정보센터 표준노드링크 2026-09-14판 · 등급 1 고속 · 2 도시고속 · 연결로 뺌 · 차로 2 이상)
#        + data/tgis-lane(이미 그려진 실제 차선 — 그 자리는 건너뛴다)
#   셈 = 링크 선을 「그 방향 주행차로 묶음의 가운데」로 보고 차로 수 × 3.5m(설계값)로 차선·가장자리를 긋는다.
#        올림픽대로·경부 덮인 구간에서 실제 차선과 맞대 본 결과(2026-12-08): 링크 선은 주행차로 묶음 가운데 둘레(±3m) — 그래서 「근사」.
#        실제 차선(l·e·m·n·b)이 링크 둘레 ±12m 안에 나란히 있으면 그 5m 토막은 비운다. 비는 토막이 15m 넘게 이어질 때만 긋는다.
#   2026-12-08 소유자 「올림픽대로 경부고속도로 서울구간 차로 표시가 제대로 안 되어 있는데 차로변경 중 사고는 …」
#   칸 꼴은 tgis-lane 과 같다(500m · 원점 o · 0.1m 차이값) · 종류 A = 차선(점선) · E = 가장자리(실선)
import os, json, math, collections, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LON0, LAT0, KX, KY = 127.01, 37.49, 88800, 111000
CELL, LW, STEP, NEAR = 500.0, 3.5, 5.0, 12.0
BOX = (126.76, 37.42, 127.19, 37.71)
OUT = os.path.join(ROOT, 'data', 'lane-approx')
LANE = os.path.join(ROOT, 'data', 'tgis-lane')


def W(lon, lat): return ((lon - LON0) * KX, (LAT0 - lat) * KY)


def line(a):
    x, y = a[0], a[1]; out = [(x, y)]
    for i in range(2, len(a), 2): x += a[i]; y += a[i + 1]; out.append((x, y))
    return [W(p[0] / 1e5, p[1] / 1e5) for p in out]


SEGS = {}


def segs(n):
    if n in SEGS: return SEGS[n]
    p = os.path.join(LANE, n + '.json'); S = []
    if os.path.exists(p):
        c = json.load(open(p, encoding='utf-8')); o = c['o']
        for t in 'lemnb':
            for a in c['k'].get(t, []):
                x = z = 0; P = []
                for i in range(0, len(a), 2): x += a[i]; z += a[i + 1]; P.append((o[0] + x / 10, o[1] + z / 10))
                S += list(zip(P, P[1:]))
    SEGS[n] = S; return S


def cname(x, z): return '%d_%d' % (math.floor(x / CELL), math.floor(z / CELL))


def real_near(px, pz, ux, uz):
    rx, rz = -uz, ux
    for n in {cname(px + dx, pz + dz) for dx in (-NEAR, NEAR) for dz in (-NEAR, NEAR)}:
        for (p, q) in segs(n):
            ex, ez = q[0] - p[0], q[1] - p[1]; L = math.hypot(ex, ez)
            if L < 0.3 or abs(ex * ux + ez * uz) / L < 0.9: continue
            den = rx * ez - rz * ex
            if abs(den) < 1e-9: continue
            wx, wz = p[0] - px, p[1] - pz
            lam = (wx * ez - wz * ex) / den; mu = (wx * rz - wz * rx) / den
            if -0.05 <= mu <= 1.05 and abs(lam) <= NEAR: return True
    return False


def simplify(P, tol=0.15):
    if len(P) < 3: return P
    a, b = P[0], P[-1]; L = math.dist(a, b); best, bi = 0, 0
    for i in range(1, len(P) - 1):
        p = P[i]
        d = math.dist(p, a) if L == 0 else abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L
        if d > best: best, bi = d, i
    if best <= tol: return [a, b]
    return simplify(P[:bi + 1], tol)[:-1] + simplify(P[bi:], tol)


def enc(P, ox, oz):
    out, px, pz = [], 0, 0
    for (x, z) in P:
        qx, qz = round((x - ox) * 10), round((z - oz) * 10)
        out += [qx - px, qz - pz]; px, pz = qx, qz
    return out


def ends(P):
    # 링크 첫·끝 토막 방향(이웃 링크와 이음매를 맞출 때)
    a, b = P[0], P[1]; c, d = P[-2], P[-1]
    u = (b[0] - a[0], b[1] - a[1]); w = (d[0] - c[0], d[1] - c[1])
    nu, nw = math.hypot(*u) or 1, math.hypot(*w) or 1
    return (u[0] / nu, u[1] / nu), (w[0] / nw, w[1] / nw)


def samples(P, d0=None, d1=None):
    # 5m 마다 [점, 진행 방향] — 꺾인 자리는 앞뒤 토막 방향을 섞는다
    out = []
    for a, b in zip(P, P[1:]):
        d = math.dist(a, b)
        if d < 0.5: continue
        ux, uz = (b[0] - a[0]) / d, (b[1] - a[1]) / d; s = 0.0
        while s < d: out.append([a[0] + ux * s, a[1] + uz * s, ux, uz]); s += STEP
    if out: last = out[-1]; out.append([P[-1][0], P[-1][1], last[2], last[3]])
    for i in range(1, len(out) - 1):
        ux, uz = out[i - 1][2] + out[i + 1][2], out[i - 1][3] + out[i + 1][3]; L = math.hypot(ux, uz)
        if L > 0.5: out[i][2], out[i][3] = ux / L, uz / L
    # 이웃 링크와 만나는 끝점은 두 방향을 섞어 이음매에서 선이 어긋나지 않게
    for k, dn in ((0, d0), (-1, d1)):
        if out and dn:
            ux, uz = out[k][2] + dn[0], out[k][3] + dn[1]; L = math.hypot(ux, uz)
            if L > 0.5: out[k][2], out[k][3] = ux / L, uz / L
    return out


def main():
    j = json.load(open(os.path.join(ROOT, 'data', 'nav-express.json'), encoding='utf-8'))
    cells = collections.defaultdict(lambda: collections.defaultdict(list))
    stat = collections.Counter()
    use = []
    for L in j['links']:
        nm, gr, nl, ramp = L[7], L[5], L[6], L[8]
        if gr not in (1, 2) or ramp or not nl or nl < 2: continue
        lon, lat = L[9][0] / 1e5, L[9][1] / 1e5
        if not (BOX[0] < lon < BOX[2] and BOX[1] < lat < BOX[3]): continue
        P = line(L[9])
        if len(P) >= 2: use.append((L, P, ends(P)))
    into, outof = collections.defaultdict(list), collections.defaultdict(list)
    for L, P, e in use: outof[L[1]].append((L, e)); into[L[2]].append((L, e))

    def nb(lst, L, mine, pick):
        # 같은 이름 · 같은 쪽으로 이어지는(방향 차 45° 안) 이웃 하나
        best = None
        for M, e in lst:
            if M is L or M[7] != L[7]: continue
            d = e[pick]; c = d[0] * mine[0] + d[1] * mine[1]
            if c > 0.7 and (best is None or c > best[0]): best = (c, d)
        return best[1] if best else None
    for L, P, e in use:
        nm, nl = L[7], L[6]
        S = samples(P, nb(into[L[1]], L, e[0], 1), nb(outof[L[2]], L, e[1], 0))
        if len(S) < 2: continue
        gap = [not real_near(s[0], s[1], s[2], s[3]) for s in S]
        stat[(nm, 'all')] += len(S); stat[(nm, 'gap')] += sum(gap)
        i = 0
        while i < len(S):
            if not gap[i]: i += 1; continue
            k = i
            while k < len(S) and gap[k]: k += 1
            run = S[i:k]
            if len(run) >= 4:
                for c0 in range(0, len(run) - 1, 20):
                    part = run[c0:c0 + 21]
                    if len(part) < 2: continue
                    for m in range(nl + 1):
                        off = -nl * LW / 2 + m * LW
                        Q = simplify([(p[0] - p[3] * off, p[1] + p[2] * off) for p in part])
                        n = cname(Q[0][0], Q[0][1]); ci, cj = map(int, n.split('_'))
                        cells[n]['E' if m in (0, nl) else 'A'].append(enc(Q, ci * CELL, cj * CELL))
            i = k
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith('.json'): os.remove(os.path.join(OUT, f))
    idx = {}
    for n, kinds in sorted(cells.items()):
        ci, cj = map(int, n.split('_'))
        s = json.dumps({'o': [ci * CELL, cj * CELL], 'k': dict(kinds)}, separators=(',', ':'))
        open(os.path.join(OUT, n + '.json'), 'w', encoding='utf-8', newline='\n').write(s)
        idx[n] = len(s)
    by = {}
    for (nm, k), v in stat.items(): by.setdefault(nm, {})[k] = round(v * STEP / 1000, 1)
    meta = {
        'schema': 'tg-lane-approx/1', 'made': datetime.date.today().isoformat(), 'cell': CELL, 'unit': 0.1,
        'kinds': {'A': '근사 차선(점선)', 'E': '근사 가장자리'},
        'source': '국가교통정보센터 표준노드링크 2026-09-14판(data/nav-express.json — 링크 선·차로 수) · 실제 차선 자리는 data/tgis-lane(서울시 교통안전시설물)에서 확인해 비움',
        'note': '근사 — 링크 선을 주행차로 묶음 가운데로 보고 차로 수 × 3.5m(설계값)로 그었다. 실제 차로 폭·갓길·중앙분리대·차로 수 변화 지점과 다를 수 있다(±3m 안팎). 서울 둘레 상자 안 고속·도시고속 본선(연결로 뺌)에서 실제 차선이 없는 구간만.',
        'km': by, 'cells': idx,
    }
    open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8', newline='\n').write(json.dumps(meta, ensure_ascii=False, separators=(',', ':')))
    for nm in ('올림픽대로', '경부고속도로'):
        print(nm, by.get(nm))
    print('칸', len(idx), '크기', sum(idx.values()) // 1024, 'KB')


if __name__ == '__main__':
    main()
