# -*- coding: utf-8 -*-
"""실시간 한 줄(Fusion CurrentInfo)을 한 교차로에서 여러 번 읽어 **신호 길이를 직접 잰다** — 통신은 하지 않는 셈만(2026-12-31).
까닭: 1초마다의 이력을 주던 역사 API 셋이 끝났다(T-Data 공지 boardId=104 · 2026-12-31 부터 HTTP 410). 실시간 API 는 「지금 색 + 그 색이 끝날 때까지 남은 초」 한 줄뿐이라,
종전 닻(fz_anchor)은 녹색 길이를 옛 기록에서 빌렸다 → 신호 시간이 바뀐 교차로는 끝내 못 고친다.

재는 법: 한 줄에서 이동류마다 바뀌는 시각 하나가 나온다 — 녹색이면 녹색이 끝나는 때(E) · 적색이면 다음 녹색이 켜지는 때(S) · 황색이면 황색이 끝나는 때.
  그래서 「곧 켜질 이동류가 켜진 바로 뒤」에 다시 읽으면(next_due) 대여섯 번에 모든 이동류의 S·E 가 모이고, 같은 일이 한 주기 뒤에 되풀이되는 것으로 주기(C)를 안다.
믿는 조건(solve) — 하나라도 어긋나면 그 이동류(또는 전체)를 버린다. 틀린 값보다 빈 값이 낫다:
  · 주기 = 40~300초 정수 가운데 되풀이된 일(E·S)이 모두 ±TOL 로 맞고 읽은 색과도 모두 맞는 것. 서로 1초 넘게 떨어진 후보가 둘이면 못 잰 것으로 한다
  · 이동류 = 녹색·적색을 다 봤고, S~E 사이만 녹색이라는 셈이 읽은 색과 모두 맞는다
  · 끝(E)은 확인되어야 한다 — 남은 초는 녹색 도중에 다시 뛸 수 있다(여러 현시에 걸친 녹색). E 뒤 CONF 초 안에 녹색이 아닌 것을 봤거나, 다른 이동류가 그 자리(+황색)에서 켜진다. S 도 같은 꼴
시험: python tools/signal/fzlen.py sim   (저장소에 있는 옛 상태 기록의 실제 신호 시간으로 한 줄을 흉내 내어 되맞히는지)"""
import sys, os, json, glob, random, statistics, collections

DIRS = ['nt', 'ne', 'et', 'se', 'st', 'sw', 'wt', 'nw']
MVS = ['St', 'Lt', 'Ut', 'Bs', 'Bc']
G = ('protected-Movement-Allowed', 'permissive-Movement-Allowed')
Y = ('protected-clearance', 'permissive-clearance')
R = ('stop-And-Remain', 'stop-Then-Proceed')
TOL = 2.0        # 같은 일이 되풀이된 때의 어긋남 한도(초)
CONF = 15        # 끝·시작을 확인하는 줄이 이 초 안에 있어야 한다
REPS = 2         # 같은 일이 주기를 건너 되풀이된 것을 이만큼 봐야 고정 신호로 믿는다(감응 신호를 고정으로 잘못 재지 않게)
MAXN = 11        # 한 교차로를 이만큼 읽고도 못 재면 그만둔다
MINGAP = 45      # 같은 교차로를 다시 부르기까지 적어도(초)
FLIP = 2.5       # 녹색인데 남은 초가 이보다 짧으면 못 믿는다 — 실제로는 막 켜진 녹색인데 남은 초는 아직 앞 적색의 것이 온다(2027-01-01 1552 · 3992)
FAR = 45         # 적색의 남은 초가 이보다 길면 「어림」으로 본다 — 앞 현시가 일찍 끝나면 다음 녹색이 21초까지 당겨졌다(같은 날 1552 동서 직진)
LAG = 3          # 바뀌는 때에서 이만큼 뒤에 읽는다


def obs(row):
    """한 줄 → (보낸 시각, {(방위, 이동류): (색, 남은 초)}) · 못 쓰는 줄이면 None"""
    T = (row.get('trsmUtcTime') or 0) / 1000.0
    o = {}
    for d in DIRS:
        for m in MVS:
            s, q = row.get('%s%ssgStatNm' % (d, m)), row.get('%s%ssgRmdrCs' % (d, m))
            c = 'g' if s in G else 'y' if s in Y else 'r' if s in R else None
            if c and q is not None and 0 <= q < 3000:
                o[(d, m)] = (c, q / 10.0)
    return (T, o) if T and o else None


def color(row, k):
    """그 줄에서 그 이동류의 색만 — 남은 초가 「모름」(3600초)이어도 색은 온다"""
    s = row.get('%s%ssgStatNm' % k)
    return 'g' if s in G else 'y' if s in Y else 'r' if s in R else None


def mute(rows):
    """녹색일 때 남은 초를 늘 「모름」으로 보내는 이동류 — 녹색을 두 번 넘게 봤는데 남은 초가 온 적이 한 번도 없다(이수역 1552 북 직진). 적색일 때는 남은 초가 오므로 켜지는 때는 알지만 꺼지는 때는 끝내 못 잰다"""
    out = set()
    for d in DIRS:
        for m in MVS:
            q = [r.get('%s%ssgRmdrCs' % (d, m)) for r in rows if color(r, (d, m)) == 'g']
            q = [v for v in q if v is None or v >= 10 * FLIP]          # 막 켜진 녹색에 앞 적색의 남은 초(2초 안쪽)가 오는 것은 세지 않는다
            if len(q) >= 2 and all(v is not None and v >= 36000 for v in q): out.add((d, m))
    return out


def _cd(a, b, C):
    x = (a - b) % C
    return min(x, C - x)


def _ends(L):
    """한 이동류의 줄들 [(보낸 시각, 색, 바뀌는 때)] → 적색이 끝나는 때들(믿는 것 · 먼 어림 · 바로 앞이라 헷갈리는 것), 녹색이 끝나는 때들. 뒤에 온 줄이 뒤집은 것은 버린다"""
    Rs, Rf, Rn, Gs = [], [], [], []
    for n, (T, c, e) in enumerate(L):
        if c == 'y': continue
        nx = L[n + 1] if n + 1 < len(L) else None; told = nx and nx[0] < e - 1
        if told and (nx[1] != c or abs(nx[2] - e) > TOL): continue        # 그 때가 되기 앞서 다른 말을 했다
        if c == 'g': Gs.append(e)
        elif e - T < FLIP: Rn.append(e)                                   # 막 꺼진 황색의 남은 초가 「적색 1초」로 오기도 한다
        else: (Rs if e - T <= FAR or told and nx[2] - nx[0] <= FAR else Rf).append(e)      # 먼 어림 둘이 서로 같은 것은 확인이 아니다 — 둘 다 21초 늦게 부를 수 있다(이수역 주기 220초 동쪽 직진)
    return Rs, Rf, Rn, Gs


def _clusters(v, C):
    """바뀐 때들을 주기로 접어 ±TOL 로 모은 가운데값들"""
    out = []
    for t in sorted(v):
        for g in out:
            if _cd(t, g[0], C) <= TOL:
                g.append(g[0] + ((t - g[0] + C / 2.0) % C) - C / 2.0); break
        else:
            out.append([t])
    return [statistics.median(g) for g in out]


def _fit(O, C, yb):
    """주기 C 로 볼 때 이동류마다의 (S, E, 황색) — 색과 어긋나는 것은 뺀다. 돌려줌: (맞은 이동류, 어긋난 이동류 수, 되풀이 어긋남들)"""
    ks = sorted({k for _, o in O for k in o}); fit, bad, res, laps = {}, 0, [], set()
    for k in ks:
        L = [(T, o[k][0], T + o[k][1]) for T, o in O if k in o and not (o[k][0] == 'g' and o[k][1] < FLIP)]
        if len({c for _, c, _ in L} & {'g', 'r'}) < 2:
            continue
        Rs, Rf, Rn, Gs = _ends(L)
        Ss, Es, Ys = _clusters(Rs or Rf + Rn, C), _clusters(Gs, C), [e for _, c, e in L if c == 'y']
        ok = []
        for S in Ss:
            for E in Es:
                g = (E - S) % C
                y = statistics.median([(q - E) % C for q in Ys]) if Ys and all((q - E) % C <= 7 for q in Ys) else yb.get(k)
                y9 = y if y is not None else 4.0
                if g < 4 or g + y9 > C - 4:
                    continue
                good = True
                for T, c, _ in L:
                    p = (T - S) % C
                    in_g, in_y = p < g, g <= p < g + y9
                    edge = min(_cd(T, S, C), _cd(T, E, C), _cd(T, E + y9, C)) <= TOL + 0.5
                    if not edge and c != ('g' if in_g else 'y' if in_y else 'r'):
                        good = False; break
                if good:
                    ok.append((S, E, g, y))
        if len(ok) == 1:
            fit[k] = ok[0]
            for v, z in ((Rs + [e for e in Rn if _cd(e, ok[0][0], C) <= TOL] + [e for e in Rf if not TOL < (e - ok[0][0]) % C <= 40], ok[0][0]), (Gs, ok[0][1])):   # 먼 어림은 늦게 부른 것(40초까지)만 봐주고, 일찍 부른 것은 어긋남으로 친다(감응 거르기)
                if len(v) > 1 and max(v) - min(v) > 0.6 * C:
                    res += [_cd(t, z, C) for t in v]; laps |= {int(round((t - O[0][0]) // C)) for t in v}
        else:
            bad += 1
    return fit, bad, res, max(0, len(laps) - 1)


def solve(rows, c0=None, yb=None):
    """줄들 → {'C', 'mv': {(방위, 이동류): {S, E, g, y, r, n}}, 'n', 'unread'} 또는 None. c0 = 옛 기록의 주기(있으면 후보를 ±30% 로 좁힌다) · yb = 옛 기록의 황색"""
    O = sorted((q for q in (obs(r) for r in rows) if q), key=lambda z: z[0]); O = [q for i, q in enumerate(O) if i == 0 or q[0] - O[i - 1][0] > 1]
    yb = yb or {}
    if len(O) < 4:
        return None
    lo, hi = (max(40, int(0.7 * c0)), min(300, int(1.3 * c0) + 1)) if c0 else (40, 300)
    span = O[-1][0] - O[0][0]; cand = []
    for C in range(lo, hi + 1):
        if span < 0.9 * C:
            break
        fit, bad, res, laps = _fit(O, float(C), yb)
        if len(fit) >= 2 and len(res) >= 2 and max(res) <= TOL:
            cand.append((len(fit) - bad, -sum(res) / len(res), C, fit, bad, laps))
    if not cand:
        return None
    top = max(c[0] for c in cand); near = [c for c in cand if c[0] >= top - 1]
    best = max(near, key=lambda c: (c[0], c[1]))
    if max(c[2] for c in near) - min(c[2] for c in near) > 4:
        return None                                   # 멀리 떨어진 주기 후보가 비슷하게 맞는다 — 더 읽어야 가린다
    C, fit = float(best[2]), best[3]; ks = sorted({k for _, o in O for k in o}); mv, un, need = {}, [k for k in ks if k not in fit], {}
    ends = lambda k: fit[k][1] + (fit[k][3] if fit[k][3] is not None else 4.0)
    for k, (S, E, g, y) in fit.items():
        L = [(T, o[k][0]) for T, o in O if k in o]
        okE = any(c != 'g' and (T - E + TOL) % C <= CONF + TOL for T, c in L) or any(z != k and _cd(fit[z][0], ends(k), C) <= 3 for z in fit)
        okS = any(c == 'g' and (T - S + TOL) % C <= CONF + TOL for T, c in L) or any(z != k and _cd(ends(z), S, C) <= 3 for z in fit)
        # 녹색이 S 앞에 이미 켜져 있었거나 E 뒤에 이어졌을 틈 — 틈이 다 가려져야 쓴다
        if not (okE and okS):
            un.append(k); need[k] = S if okE else None; continue      # 켜진 바로 뒤를 못 본 것 — next_due 가 그때로 맞춰 읽는다
        if y is None:
            t9 = [(fit[z][0] - E) % C for z in fit if z != k and 2 <= (fit[z][0] - E) % C <= 7]
            y = min(t9) if t9 else 4.0
        mv[k] = {'S': S, 'E': E, 'g': round(g, 1), 'y': round(y, 1), 'r': round(C - g - y, 1), 'n': len(L)}
    if len(mv) < 2:
        return None
    mu = mute(rows) & set(un)                         # 더 읽어도 못 재는 이동류 — 이것만 남았으면 다 잰 것으로 친다(값은 비워 두고, 채울지는 부르는 쪽이 정한다)
    return {'C': int(C), 'mv': mv, 'n': len(O), 'unread': un, 'need': {k: t for k, t in need.items() if t is not None}, 'mute': sorted(mu), 'span': span, 'reps': best[5], 'done': not set(un) - mu and best[5] >= REPS}


def next_due(rows, c0=None, sol=None, late=0.0):
    """다음에 읽을 때(epoch) — 아직 녹색을 못 본 이동류가 켜진 바로 뒤 · 적색을 못 본 이동류가 꺼진 바로 뒤 · 다 봤으면 한 주기가 되도록. 지금(마지막 줄)에서 MINGAP 뒤부터.
    late = 줄이 오기까지 늦는 초(받은 때 − 보낸 때). 실제로 3~5초 늦는다 — 2027-01-01 내방역 3992 는 녹색이 켜지고 3초 뒤에 읽었는데 그 줄은 켜지기 0.8초 전 것이어서 아홉 번을 읽고도 녹색을 못 봤다"""
    O = sorted((q for q in (obs(r) for r in rows) if q), key=lambda z: z[0])
    if not O:
        return None
    C = float((sol or {}).get('C') or c0 or 150); T1 = O[-1][0]; lo = T1 + MINGAP; W = []; lag = LAG + late
    ks = {k for _, o in O for k in o}
    mu = mute(rows)
    for k in ks:
        L = [(T, o[k][0], T + o[k][1]) for T, o in O if k in o]; cs = {c for _, c, _ in L}
        t = None
        if k in mu: continue                          # 녹색일 때 남은 초를 늘 「모름」으로 보내는 이동류(1552 북 직진) — 더 좇지 않는다
        if 'g' not in cs and 'r' in cs:
            t = [e for _, c, e in L if c == 'r'][-1] + lag
        elif 'r' not in cs and 'g' in cs:
            t = [e for _, c, e in L if c == 'g'][-1] + 6 + lag
        elif sol and k in sol.get('need', {}):
            t = sol['need'][k] + lag
        elif sol and k in sol.get('unread', []):
            E9 = [e for _, c, e in L if c == 'g']; t = (E9[-1] + 6 + lag) if E9 else None
        if t is not None:
            while t < lo:
                t += C
            W.append(t)
    if W:
        return min(W)
    if sol and sol['reps'] < REPS and sol['span'] >= 0.9 * C:
        t = T1 + C * 0.71
        while t < lo: t += C * 0.37
        return t                                     # 길이는 다 나왔다 — 한 주기 더 가서도 같은지 본다(감응 거르기)
    t = O[0][0] + C * 1.03                           # 다 봤다 — 첫 줄의 한 주기 뒤(같은 일이 되풀이되는 것을 봐야 주기를 안다)
    while t < lo:
        t += C * 0.37                                # 그래도 못 풀면 고르게 흩뜨려 읽는다
    return t


# ── 흉내 시험 ───────────────────────────────────────────
def _plans(root):
    out = []
    for f in sorted(glob.glob(os.path.join(root, 'data', 'sigdir', 'c', '*.json'))):
        for i, rs in json.load(open(f, encoding='utf-8')).get('its', {}).items():
            for r in rs:
                ci = r.get('ci')
                if r.get('src') != 'p' or not ci or not r.get('a') or abs(ci - round(ci)) > 0.05:
                    continue
                M = {(m[0], m[1]): (m[5], m[2], m[3]) for m in r['mv'] if m[1] in MVS and len(m) == 7 and None not in m[:6] and abs(m[2] + m[3] + m[4] - r['cyc']) <= 1.5}
                if len(M) >= 2 and len(M) == sum(1 for m in r['mv'] if m[1] in MVS):
                    out.append((i, int(round(ci)), M, r['day'], r['from']))
    return out


def _row(M, C, t, rnd, mode, jit):
    """t 에 보낸 한 줄 흉내 — 방위 셋 가운데 하나꼴로 빠지지 않게 단순하게. mode 'split' = 긴 녹색이 현시 경계에서 남은 초가 다시 뛴다"""
    row = {'trsmUtcTime': int(t * 1000)}
    for n, ((d, m), (o, g, y)) in enumerate(sorted(M.items())):
        p = (t - o) % C
        if p < g:
            q = g - p
            if mode == 'split' and n == 0 and g > 40 and p < g * 0.55:
                q = g * 0.55 - p                     # 첫 현시까지만 남은 초를 알린다
            s = G[0]
        elif p < g + y:
            q, s = g + y - p, Y[0]
        else:
            q, s = C - p, R[0]
            if mode == 'real' and n % 2 and q > 90: q += 21                      # 적색 앞쪽에서는 다음 녹색을 21초 늦게 알린다
            if mode == 'real' and q < 1.9: s = G[0]                              # 색이 남은 초보다 먼저 바뀐다
        q = max(0.0, q + rnd.gauss(0, jit))
        row['%s%ssgStatNm' % (d, m)] = s; row['%s%ssgRmdrCs' % (d, m)] = int(round(q * 10))
    return row


def measure(get, now, c0=None, yb=None, lag=lambda: 0, late=0.0):
    """한 교차로를 끝까지 재는 고리(시험용 · 수집기는 같은 next_due·solve 를 제 차례에 맞춰 부른다). 돌려줌: (결과, 부른 횟수, 걸린 초)"""
    rows, t, t0 = [], now, now
    while len(rows) < MAXN:
        rows.append(get(t - late)); s = solve(rows, c0, yb)
        if s and s['done']:
            return s, len(rows), t - t0
        t = max(next_due(rows, c0, s, late), t + MINGAP) + lag()
    s = solve(rows, c0, yb)
    return (s if s and s['reps'] >= REPS else None), len(rows), t - t0


def sim(root, n=1500, seed=7):
    P = _plans(root); rnd = random.Random(seed); print('옛 상태 기록에서 신호 시간이 모두 읽힌 것', len(P), '장 ·', len({p[0] for p in P}), '교차로')
    P = rnd.sample(P, min(n, len(P)))
    for name, mode, jit, prior, drift in (('그대로', '', 0.3, 'same', 0), ('주기를 모름', '', 0.3, None, 0), ('계획이 바뀜(옛 주기가 12% 다름)', '', 0.3, 'off', 0), ('남은 초가 녹색 도중에 다시 뜀', 'split', 0.3, 'same', 0), ('실제 버릇(앞쪽 어림 21초 · 색이 먼저)', 'real', 0.3, 'same', 0), ('주기마다 길이가 다름(감응 ±8초)', '', 0.3, 'same', 8)):
        E, ncall, dur, full, none, cbad, nmv, got = [], [], [], 0, 0, 0, 0, 0
        for i, C, M, day, fr in P:
            base = 1.8e9 + rnd.random() * 3600; c0 = C if prior == 'same' else (round(C * rnd.choice((0.88, 1.12))) if prior == 'off' else None)
            MM = M
            if drift:                                  # 한 주기마다 첫 이동류 길이가 바뀐다 — 고정 신호로 잘못 재면 안 된다
                cyc = {}
                def get(t, M=M, C=C):
                    k = int((t - base) // C); d = cyc.setdefault(k, rnd.uniform(-drift, drift)); k0 = sorted(M)[0]
                    return _row({z: ((v[0], max(5, v[1] + d), v[2]) if z == k0 else ((v[0] + d) % C, v[1], v[2])) for z, v in M.items()}, C, t, rnd, mode, jit)
            else:
                def get(t, M=M, C=C): return _row(M, C, t, rnd, mode, jit)
            s, k, d = measure(get, base + 5000, c0, {z: v[2] for z, v in M.items()}, lambda: rnd.uniform(0, 6), 4.0)
            ncall.append(k); nmv += len(M)
            if not s:
                none += 1; continue
            dur.append(d); full += not s['unread']; cbad += abs(s['C'] - C) > 1; got += len(s['mv'])
            for z, v in s['mv'].items():
                E.append(max(abs(v['g'] - M[z][1]), 0))
        ok = sum(e <= 2 for e in E)
        print('%-28s 잰 교차로 %4d/%d · 모두 읽음 %4d · 이동류 %5d/%d · 녹색 ±2초 %.1f%% · 가운데 오차 %.1f초 · 주기 틀림 %d · 부른 횟수 가운데 %d(많아야 %d) · 걸린 시간 가운데 %d초' % (
            name, len(P) - none, len(P), full, got, nmv, 100.0 * ok / max(1, len(E)), statistics.median(E) if E else 0, cbad, statistics.median(ncall), max(ncall), statistics.median(dur) if dur else 0), flush=True)


if __name__ == '__main__':
    if sys.argv[1:2] == ['sim']:
        sim(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), int(sys.argv[2]) if len(sys.argv) > 2 else 1500)
    else:
        print(__doc__)
