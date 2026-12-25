# -*- coding: utf-8 -*-
# 🛣 근사 차선 — 서울 고속·도시고속 본선에서 T-GIS 차선(data/tgis-lane)이 없는 구간만 → data/lane-approx/
#   python3 tools/signal/lane-approx-bake.py      (통신 없음 · 몇십 초)
#   재료 = data/nav-express.json(국가교통정보센터 표준노드링크 2026-09-14판 · 등급 1 고속 · 2 도시고속 · 연결로 뺌 · 차로 2 이상)
#        + data/tgis-lane(이미 그려진 실제 차선 — 그 자리는 건너뛴다)
#   셈 = 링크 선을 「그 방향 주행차로 묶음의 가운데」로 보고 차로 수 × 3.5m(설계값)로 차선·가장자리를 긋는다.
#        올림픽대로·경부 덮인 구간에서 실제 차선과 맞대 본 결과(2026-12-08): 링크 선은 주행차로 묶음 가운데 둘레(±3m) — 그래서 「근사」.
#        실제 선(l·e·m·n·b)이 차로 폭 + 2.5m 안에 차로 수만큼 나란히 있으면 그 5m 토막은 비운다(가장자리 선만 있는 곳은 긋는다 · 2026-12-08 반포IC 경부).
#        실제 가장자리 둘이 차로 수 × 3.1~3.9m 로 보이면 그 사이를 나눈다 · 같은 방향 링크가 겹치는 나들목은 한 번만(차로 많은 링크 먼저) · 20m 이하 끊김은 메운다 · 토막 끝은 3m 늘려 이음매를 덮는다.
#   2026-12-08 소유자 「올림픽대로 경부고속도로 서울구간 차로 표시가 제대로 안 되어 있는데 차로변경 중 사고는 …」
#   2026-12-10 서초구 일반도로도 더함(아래 seocho — data/nav-seocho.json)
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
        for t in 'lemnbu':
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


def cross(px, pz, ux, uz, rad):
    # 옆으로 쏜 선에 걸리는 나란한 실제 선의 옆 거리(오른쪽 +) — 0.8m 안은 한 선
    rx, rz = -uz, ux; out = []
    for n in {cname(px + dx, pz + dz) for dx in (-rad, rad) for dz in (-rad, rad)}:
        for (p, q) in segs(n):
            ex, ez = q[0] - p[0], q[1] - p[1]; L = math.hypot(ex, ez)
            if L < 0.3 or abs(ex * ux + ez * uz) / L < 0.9: continue
            den = rx * ez - rz * ex
            if abs(den) < 1e-9: continue
            wx, wz = p[0] - px, p[1] - pz
            lam = (wx * ez - wz * ex) / den; mu = (wx * rz - wz * rx) / den
            if -0.05 <= mu <= 1.05 and abs(lam) <= rad: out.append(lam)
    out.sort(); ded = []
    for v in out:
        if not ded or v - ded[-1] > 0.8: ded.append(v)
    return ded


def judge(s, nl):
    # None = 실제 차선이 차로 수만큼 있다(긋지 않음) · ('c',) = 가운데 기준 · ('a', 왼쪽, 오른쪽) = 실제 가장자리 둘 사이를 차로 수로 나눔
    half = nl * LW / 2
    offs = cross(s[0], s[1], s[2], s[3], half + 6)
    if len([v for v in offs if abs(v) <= half + 2.5]) >= nl: return None
    best = None
    for i, a in enumerate(offs):
        for b in offs[i + 1:]:
            w, mid = b - a, (a + b) / 2
            if nl * 3.1 <= w <= nl * 3.9 and abs(mid) <= 4.5 and (best is None or abs(mid) < abs(best[0])): best = (mid, a, b)
    return ('a', best[1], best[2]) if best else ('c',)


ISL = {}


def on_island(x, z):
    # 교통섬(I)·안전지대(z·w) 위인가 — 서초 일반도로 근사선이 서울성모병원사거리 교통섬을 가로지르던 것(2026-12-25)
    n = cname(x, z)
    if n not in ISL:
        G = []
        for n2 in [cname(x + dx, z + dz) for dx in (-CELL, 0, CELL) for dz in (-CELL, 0, CELL)]:
            p = os.path.join(LANE, n2 + '.json')
            if not os.path.exists(p): continue
            c = json.load(open(p, encoding='utf-8')); o = c['o']
            for r in [rs[0] for rs in c['k'].get('I', []) if rs] + c['k'].get('z', []) + c['k'].get('w', []):
                X = Z = 0; P = []
                for i in range(0, len(r), 2): X += r[i]; Z += r[i + 1]; P.append((o[0] + X / 10, o[1] + Z / 10))
                G.append((min(q[0] for q in P), max(q[0] for q in P), min(q[1] for q in P), max(q[1] for q in P), P))
        ISL[n] = G
    for x0, x1, z0, z1, P in ISL[n]:
        if not (x0 <= x <= x1 and z0 <= z <= z1): continue
        k = False
        for a, b in zip(P, P[1:] + P[:1]):
            if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]: k = not k
        if k: return True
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


# 서초구 일반도로(2026-12-10 소유자 「서초구 도로를 확대해서 차로 표시가 제대로 안 된 부분을 찾아 … 차로 도로처럼」)
#   재료 = data/nav-seocho.json · 서초구에 걸친 링크 가운데 차로 2 이상 · 고속·도시고속(위에서 함) · 연결로 · 지하차도(002) · 터널(004) 뺌
#   실제 선이 그 방향 차로 묶음 안에 하나도 없는 곳만 · 교차로(이웃 노드 셋 이상) 15m 안은 비움(실제로도 차선이 없다) · 30m 이상 이어질 때만
JCT, MINRUN = 15.0, 7


def seocho(cells, drawn, dup):
    j = json.load(open(os.path.join(ROOT, 'data', 'nav-seocho.json'), encoding='utf-8'))
    N, links = j['nodes'], j['links']
    nbr = collections.defaultdict(set)
    pair = collections.defaultdict(list)
    for L in links:
        nbr[L[1]].add(L[2]); nbr[L[2]].add(L[1]); pair[(L[1], L[2])].append(L)
    J = collections.defaultdict(list)
    for n, v in nbr.items():
        if len(v) >= 3:
            x, z = W(N[n][0], N[n][1]); J[(int(x // 50), int(z // 50))].append((x, z))

    def at_junction(x, z):
        gx, gz = int(x // 50), int(z // 50)
        return any(math.hypot(a - x, b - z) < JCT for dx in (-1, 0, 1) for dz in (-1, 0, 1) for a, b in J.get((gx + dx, gz + dz), ()))
    km = collections.Counter()
    use = [L for L in links if L[5] not in (1, 2) and not L[8] and L[6] >= 2 and L[12] not in ('002', '004') and (N[L[1]][4] or N[L[2]][4])]
    use.sort(key=lambda L: (-L[6], L[0]))
    for L in use:
        nl = L[6]; half = nl * LW / 2
        P = line(L[9])
        if len(P) < 2: continue
        S = samples(P)
        if len(S) < 2: continue
        # 반대 방향 링크가 같은 선(또는 아주 가까운 선)이면 그 선은 도로 가운데 — 진행 방향 오른쪽으로 비켜 긋는다
        back = [q for M in pair.get((L[2], L[1]), []) for q in samples(line(M[9]))]
        if back:
            out = []
            for s in S:
                d = min(math.hypot(q[0] - s[0], q[1] - s[1]) for q in back)
                sh = max(0.0, half - d / 2)
                out.append([s[0] - s[3] * sh, s[1] + s[2] * sh, s[2], s[3]])
            S = out
        gap = [not dup(s) and not at_junction(s[0], s[1]) and not [v for v in cross(s[0], s[1], s[2], s[3], half + 2.5)] for s in S]
        for s, g in zip(S, gap):
            if g: drawn[(int(s[0] // 10), int(s[1] // 10))].append(s)
        i = 0
        while i < len(S):
            if not gap[i]: i += 1; continue
            k = i
            while k < len(S) and gap[k]: k += 1
            run = S[i:k]
            if len(run) >= MINRUN:
                km[L[7] or '(이름 없는 길)'] += len(run) * STEP / 1000
                for m in range(nl + 1):
                    off = -half + m * LW
                    pts = [(p[0] - p[3] * off, p[1] + p[2] * off) for p in run]
                    segs9, cur9 = [], []
                    for q in pts:
                        if on_island(q[0], q[1]):
                            if cur9: segs9.append(cur9)
                            cur9 = []
                        else: cur9.append(q)
                    if cur9: segs9.append(cur9)
                    for pts9 in segs9:
                        if len(segs9) > 1 and len(pts9) < 4: continue
                        for c0 in range(0, len(pts9) - 1, 20):
                            part = pts9[c0:c0 + 21]
                            if len(part) < 2: continue
                            Q = simplify(part)
                            n = cname(Q[0][0], Q[0][1]); ci, cj = map(int, n.split('_'))
                            cells[n]['E' if m in (0, nl) else 'A'].append(enc(Q, ci * CELL, cj * CELL))
            i = k
    return km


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
    # 나들목 둘레처럼 같은 방향 링크가 겹쳐 지나는 곳은 한 번만(차로 많은 링크 먼저) — 이미 그은 같은 방향 점이 3.5m 안이면 건너뜀
    drawn = collections.defaultdict(list)

    def dup(s):
        gx, gz = int(s[0] // 10), int(s[1] // 10)
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for q in drawn[(gx + dx, gz + dz)]:
                    if q[2] * s[2] + q[3] * s[3] > 0.9 and math.hypot(q[0] - s[0], q[1] - s[1]) < 3.5: return True
        return False
    use.sort(key=lambda u: (-u[0][6], u[0][0]))
    for L, P, e in use:
        nm, nl = L[7], L[6]
        S = samples(P, nb(into[L[1]], L, e[0], 1), nb(outof[L[2]], L, e[1], 0))
        if len(S) < 2: continue
        dp = [dup(s) for s in S]
        jd = [None if dp[t] else judge(s, nl) for t, s in enumerate(S)]
        # 판정이 5m 마다 오가며 생기는 구멍 메우기 — 빈 토막 사이에 낀 20m 이하 「있음」(겹침 아닌 것)은 빈 것으로 · 가장자리 붙임이 20m 안 되면 가운데 기준으로
        t = 0
        while t < len(S):
            if jd[t] is not None: t += 1; continue
            u = t
            while u < len(S) and jd[u] is None: u += 1
            if 0 < t and u < len(S) and u - t <= 4 and not any(dp[t:u]):
                for v in range(t, u): jd[v] = ('c',)
            t = u
        t = 0
        while t < len(S):
            if not (jd[t] and jd[t][0] == 'a'): t += 1; continue
            u = t
            while u < len(S) and jd[u] and jd[u][0] == 'a': u += 1
            if u - t < 4:
                for v in range(t, u): jd[v] = ('c',)
            t = u
        for s in S: drawn[(int(s[0] // 10), int(s[1] // 10))].append(s)
        gap = [x is not None for x in jd]
        stat[(nm, 'all')] += len(S); stat[(nm, 'gap')] += sum(gap); stat[(nm, 'anchor')] += sum(1 for x in jd if x and x[0] == 'a')
        i = 0
        while i < len(S):
            if not gap[i]: i += 1; continue
            k = i
            while k < len(S) and gap[k]: k += 1
            run, rj = S[i:k], jd[i:k]
            if len(run) >= 4:
                # 실제 가장자리에 붙인 토막은 앞뒤 둘씩 가운데값으로 다듬는다
                ed = []
                for t in range(len(run)):
                    if rj[t][0] != 'a': ed.append(None); continue
                    w = [rj[u] for u in range(max(0, t - 2), min(len(run), t + 3)) if rj[u][0] == 'a']
                    ed.append((sorted(x[1] for x in w)[len(w) // 2], sorted(x[2] for x in w)[len(w) // 2]))

                def off(t, m):
                    if ed[t] is None: return -nl * LW / 2 + m * LW
                    if m in (0, nl): return None
                    a, b = ed[t]; return a + m * (b - a) / nl
                for m in range(nl + 1):
                    cur = []

                    def flush():
                        for c0 in range(0, len(cur) - 1, 20):
                            part = cur[c0:c0 + 21]
                            if len(part) < 2: continue
                            Q = simplify(part)
                            n = cname(Q[0][0], Q[0][1]); ci, cj = map(int, n.split('_'))
                            cells[n]['E' if m in (0, nl) else 'A'].append(enc(Q, ci * CELL, cj * CELL))
                    for t, p in enumerate(run):
                        o = off(t, m)
                        if o is None:
                            flush(); cur = []; continue
                        if t == 0: cur.append((p[0] - p[3] * o - p[2] * 3, p[1] + p[2] * o - p[3] * 3))
                        cur.append((p[0] - p[3] * o, p[1] + p[2] * o))
                        if t == len(run) - 1: cur.append((p[0] - p[3] * o + p[2] * 3, p[1] + p[2] * o + p[3] * 3))
                    flush()
            i = k
    general = seocho(cells, drawn, dup)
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
        'note': '근사 — 실제 차선이 그 링크의 차로 수보다 적게 보이는 곳(가장자리 선만 있는 곳 포함)에만 긋는다. 실제 가장자리 둘(폭이 차로 수 × 3.1~3.9m)이 보이면 그 사이를 차로 수로 똑같이 나누고(A만), 아니면 링크 선을 주행차로 묶음 가운데로 보고 차로 수 × 3.5m(설계값)로 그었다. 실제 차로 폭·갓길·중앙분리대·차로 수 변화 지점과 다를 수 있다(±3m 안팎). 서울 둘레 상자 안 고속·도시고속 본선(연결로 뺌)에서 실제 차선이 없는 구간만. 서초구는 일반도로(차로 2 이상 · 연결로·지하차도·터널 뺌)도 실제 선이 하나도 없는 30m 이상 구간에 같은 방식으로 긋는다(교차로 15m 안은 비움).',
        'seocho_general_km': round(sum(general.values()), 1),
        'km': by, 'cells': idx,
    }
    open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8', newline='\n').write(json.dumps(meta, ensure_ascii=False, separators=(',', ':')))
    for nm in ('올림픽대로', '경부고속도로'):
        print(nm, by.get(nm))
    print('서초 일반도로', round(sum(general.values()), 1), 'km', [(a, round(b, 2)) for a, b in general.most_common(8)])
    print('칸', len(idx), '크기', sum(idx.values()) // 1024, 'KB')


if __name__ == '__main__':
    main()
