# -*- coding: utf-8 -*-
# 신호 길이 재기 셈(tools/signal/fzlen.py)을 **실제로 받은 줄**로 본다 — 통신 없음. 2027-01-01 12:15~12:36 이수역(1552)·내방역(3992), 그날 옛 셈은 둘 다 못 풀었다.
#   버릇 셋: 줄이 3~5초 늦게 온다 · 적색 앞쪽의 남은 초는 21초까지 늦게 부른다 · 색이 남은 초보다 1~2초 먼저 바뀐다
#   쓰기: py -3.12 -X utf8 tools/check/fzlen-check.py   (실패가 있으면 1 로 끝난다)
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'signal'))
import fzlen as F
ST = {'r': F.R[0], 'g': F.G[0], 'p': F.G[1], 'y': F.Y[0]}
# (그날 0시부터 초, 「방위·이동류·색·남은 초」 …)
ROWS = {
    '1552': [
        (44125, 'etLtr148 etStr90 ntLty0 ntStr2 stLty0 stStr2 wtLtr140 wtStr90'),
        (44335, 'etLtr139 etStr80 ntLtr164 ntStg36001 stLtr164 stStg66 wtLtr130 wtStr80'),
        (44413, 'etLtr61 etStr2 ntLtr86 ntStr114 stLtr86 stStr114 wtLtr52 wtStr2'),
        (44474, 'etLtg20 etStr162 ntLtr25 ntStr53 stLtr25 stStr53 wtLtg20 wtStr162'),
        (44534, 'etLtr140 etStr81 ntLtr165 ntStg36001 stLtr165 stStg67 wtLtr131 wtStr81'),
        (44614, 'etLtr60 etStr1 ntLtr85 ntStr113 stLtr85 stStr113 wtLtr51 wtStr1'),
        (44698, 'etLtr176 etStr138 ntLtr1 ntStr29 stLtr1 stStr29 wtLtr167 wtStr138'),
        (44834, 'etLtr40 etStg26 ntLtr64 ntStr92 stLtr64 stStr92 wtLtr30 wtStg36'),
        (44897, 'etLtr0 etStr138 ntLtg2 ntStr30 stLtg2 stStr30 wtLtr0 wtStr138'),
        (45220, 'etLtr54 etStg41 ntLtr79 ntStr107 stLtr79 stStr107 wtLtr45 wtStg50'),
        (45324, 'etLtr149 etStr90 ntLty1 ntStr2 stLty1 stStr2 wtLtr140 wtStr90'),
    ],
    '3992': [
        (44203, 'etLtr50 etStr10 ntLtg5 ntStg5 stLtr70 stStr70 wtLtr50 wtStr10'),
        (44643, 'etLtr89 etStr49 ntLtg44 ntStg44 stLtr109 stStr109 wtLtr89 wtStr49'),
        (44692, 'etLtr41 etStr1 ntLtr109 ntStr109 stLtr61 stStr61 wtLtr41 wtStr1'),
        (44752, 'etLtr141 etStr101 ntLtr49 ntStr49 stLtr1 stStr1 wtLtr141 wtStr101'),
        (44852, 'etLtr41 etStr1 ntLtr109 ntStr109 stLtr61 stStr61 wtLtr41 wtStr1'),
        (44911, 'etLtr1 etStr102 ntLtr50 ntStr50 stLtg2 stStg2 wtLtr1 wtStr102'),
        (45011, 'etLtr42 etStr2 ntLty1 ntSty1 stLtr62 stStr62 wtLtr42 wtStr2'),
        (45220, 'etLtg9 etStr113 ntLtr61 ntStr61 stLtr13 stStr13 wtLtg9 wtStr113'),
        (45331, 'etLtr42 etStr2 ntLty1 ntSty1 stLtr62 stStr62 wtLtr42 wtStr2'),
    ],
}
WANT = {'1552': (200, {'stSt': 74, 'etSt': 46, 'etLt': 20}), '3992': (160, {'ntSt': 47, 'ntLt': 47, 'etLt': 16})}   # 옛 실측(지도에 있던 값)
bad = 0
for i, L in ROWS.items():
    rows = []
    for T, s in L:
        r = {'trsmUtcTime': T * 1000}
        for x in s.split():
            r[x[:4] + 'sgStatNm'] = ST[x[4]]; r[x[:4] + 'sgRmdrCs'] = int(x[5:]) * 10 if x[5:] != '36001' else 36001
        rows.append(r)
    C, want = WANT[i]; s = F.solve(rows, C, {}); mv = {''.join(k): v['g'] for k, v in s['mv'].items()} if s else {}
    ok = bool(s) and s['C'] == C and all(abs(mv.get(k, -99) - g) <= 2 for k, g in want.items()); bad += not ok
    print('통과' if ok else '실패', i, '주기', s and s['C'], mv)
    KEEP = dict(globals().get('KEEP', {}), **{i: (s, rows)})

# ── 녹색일 때 남은 초를 안 보내는 이동류(이수역 북 직진)를 옛 실측에서 채우기(spat-bake me_fill · me_accept) — 임시 폴더에서만, 통신 없음 ──
import importlib.util, json, random, shutil, tempfile, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sp = importlib.util.spec_from_file_location('sb', os.path.join(ROOT, 'tools', 'signal', 'spat-bake.py')); SB = importlib.util.module_from_spec(sp); av, sys.argv = sys.argv, ['x']; sp.loader.exec_module(SB); sys.argv = av
TMP = tempfile.mkdtemp(); SB.RAW = TMP; SB.ME_DIR = os.path.join(TMP, 'fzlen'); SB.ME_OK = os.path.join(TMP, 'ok.json'); open(SB.ME_OK, 'w').write('{}'); RED = os.path.join(TMP, 'red')
def say(ok, what, *a):
    global bad
    bad += not ok; print('통과' if ok else '실패', what, *a)
say(KEEP['1552'][0]['mute'] == [('nt', 'St')] and not KEEP['3992'][0]['mute'], '이수역 실제 줄에서 북 직진만 「녹색일 때 모름」으로 가려냄 · 내방역은 없음', KEEP['1552'][0]['mute'])
# 이수역의 옛 실측(지도에 있던 값) — (주기, {이동류: (시작, 녹, 황)})
OLD = {200: {'ntSt': (0, 74, 5), 'ntLt': (172, 23, 4), 'etSt': (88, 46, 4), 'etLt': (147, 20, 4), 'stSt': (0, 74, 5), 'stLt': (172, 23, 4), 'wtSt': (88, 55, 4), 'wtLt': (138, 29, 4)},
       190: {'ntSt': (0, 68, 5), 'ntLt': (166, 19, 4), 'etSt': (82, 46, 4), 'etLt': (141, 20, 4), 'stSt': (0, 68, 5), 'stLt': (166, 19, 4), 'wtSt': (82, 55, 4), 'wtLt': (132, 29, 4)},
       220: {'ntSt': (0, 84, 5), 'ntLt': (185, 30, 4), 'etSt': (98, 47, 4), 'etLt': (158, 22, 4), 'stSt': (0, 84, 5), 'stLt': (185, 30, 4), 'wtSt': (98, 56, 4), 'wtLt': (149, 31, 4)},
       160: {'ntSt': (0, 67, 5), 'ntLt': (139, 16, 4), 'etSt': (72, 44, 4), 'etLt': (120, 14, 4), 'stSt': (0, 67, 5), 'stLt': (139, 16, 4), 'wtSt': (72, 44, 4), 'wtLt': (120, 14, 4)}}
def old(C, M, day='2026-12-18', fr='15:20', sh=0):
    shutil.rmtree(RED, ignore_errors=True); os.makedirs(RED)
    r = {'id': '1552', 'day': day, 'dow': 5, 'from': fr, 'to': fr[:3] + '40', 'cyc': float(C), 'ci': C, 'src': 'p', 'a': 1e9, 'end': 1e9, 'ped': [], 'pd': [], 'mv': [{'d': k[:2], 'm': k[2:], 'g': g, 'y': y, 'r': C - g - y, 'o': (o + sh) % C, 'n': 5} for k, (o, g, y) in M.items()]}
    json.dump(r, open(os.path.join(RED, '1552_x.json'), 'w'))
def live(C, M, seed, quiet=('ntSt',)):
    """실제 버릇대로 흉내 낸 이수역 줄로 끝까지 잰다 — 북 직진은 녹색일 때 36001"""
    rnd = random.Random(seed); P = {(k[:2], k[2:]): v for k, v in M.items()}; G0 = (1.8e9 // 3600) * 3600 + 1200 + rnd.random() * 600; R = []
    def get(t):
        row = F._row(P, C, t - 200000 * C, rnd, 'real', 0.3); row['trsmUtcTime'] = int(t * 1000)
        for k in quiet:
            if row[k + 'sgStatNm'] in F.G: row[k + 'sgRmdrCs'] = 36001
        R.append(row); return row
    s, n, d = F.measure(get, G0, C, {k: v[2] for k, v in P.items()}, lambda: rnd.uniform(0, 6), 4.0)
    return s, R, n
def want(M, r):
    return max(min(abs(m['g'] - M[m['d'] + m['m']][1]), 99) for m in r['mv'] if m.get('g') is not None)
N = 60      # 넣은 것이 열에 여덟 넘고(못 재면 다음 시에 다시 잰다) · 넣은 값은 하나도 2초 넘게 안 틀려야 한다
for C, M in OLD.items():
    full = got = yes = 0; off = []; calls = []
    for sd in range(N):
        old(C, M, sh=sd % 7); s, R, n = live(C, M, sd); calls.append(n)
        if not s: continue
        full += s['done']; r = SB.me_fill(SB.me_record('1552', s, R), s, R); a = SB.me_accept(r); q = [m for m in r['mv'] if m.get('fl')]
        got += len(q) == 1 and q[0]['d'] + q[0]['m'] == 'ntSt'; yes += a[0]
        if a[0]: off.append(want(M, r)); z = [m for m in r['mv'] if m['d'] == 'st' and m['m'] == 'St'][0]; off.append(min((q[0]['o'] - z['o']) % C, (z['o'] - q[0]['o']) % C))
    say(yes >= 0.8 * N and max(off or [99]) <= 2, '이수역 주기 %d 흉내 %d번: 다 잼 %d · 북 직진만 채움 %d · 지도에 넣음 %d · 가장 큰 어긋남 %.1f초 · 읽은 줄 가운데 %d' % (C, N, full, got, yes, max(off or [99]), sorted(calls)[N // 2]))
# 채우면 안 되는 때 — 넷 다 비워 두고 지도에 안 넣어야 한다
C, M = 200, OLD[200]
def refuse(what, mk, quiet=('ntSt',)):
    n = y = 0
    for sd in range(N):
        mk(); s, R, _ = live(C, M, sd, quiet)
        if not s: continue
        n += 1; y += SB.me_accept(SB.me_fill(SB.me_record('1552', s, R), s, R))[0]
    say(n >= 0.9 * N and y == 0, '%s: %d번 가운데 넣은 것 %d' % (what, n, y))
refuse('옛 실측이 없음', lambda: (shutil.rmtree(RED, ignore_errors=True), os.makedirs(RED)))
refuse('옛 실측의 다른 이동류 길이가 다름(신호 시간이 바뀜)', lambda: old(C, dict(M, stSt=(0, 66, 5), etSt=(80, 54, 4))))
refuse('옛 실측에도 북 직진이 없음', lambda: old(C, {k: v for k, v in M.items() if k != 'ntSt'}))
refuse('옛 북 직진이 지금 보이는 색과 어긋남(켜지는 때가 20초 뒤)', lambda: old(C, dict(M, ntSt=(20, 74, 5))))
# 이수교차로(1625) 2027-01-02 05:20 실제로 잰 값 ↔ 옛 기록(실제 값) — 직진 둘이 5초 다르다. 그 둘을 못 읽은 옛 기록만 맞는다고 넣으면 안 되고, 다른 날 한 번 더 재서 같으면 넣는다
def rec(mv, C=140, day='2026-10-21', fr='02:00', end=1e9, src=None, rt=None):
    r = {'id': '1625', 'day': day, 'dow': 6, 'from': fr, 'to': fr[:3] + '24', 'cyc': float(C), 'ci': C, 'a': end, 'end': end, 'ped': [], 'pd': [], 'mv': [dict({'d': k[:2], 'm': k[2:], 'n': 3}, **({'g': v[0], 'y': 4.0, 'r': C - v[0] - 4.0, 'o': v[1]} if v else {})) for k, v in mv.items()]}
    if src: r['src'] = src
    if rt: r['rt'] = rt
    return r
full = {'neSt': (21, 51), 'neLt': (21, 51), 'seSt': (35, 76), 'seLt': (16, 117), 'stSt': (46, 0), 'stLt': (46, 0), 'nwSt': (35, 76), 'nwLt': (16, 117)}; part = {k: (v if k[:2] in ('ne', 'st') else None) for k, v in full.items()}
now9 = {'neSt': (22.6, 51), 'neLt': (22.6, 51), 'seSt': (29.9, 79), 'seLt': (21.0, 115), 'stSt': (47.0, 0), 'stLt': (47.0, 0), 'nwSt': (29.9, 79), 'nwLt': (21.0, 115)}
def put(*L):
    shutil.rmtree(RED, ignore_errors=True); shutil.rmtree(SB.ME_DIR, ignore_errors=True); os.makedirs(RED); os.makedirs(SB.ME_DIR)
    for n, r in enumerate(L): json.dump(r, open(os.path.join(RED, '1625_%d.json' % n), 'w'))
M9 = rec(now9, day='2027-01-02', fr='05:20', end=2e9, src='p', rt={'n': 6}); put(rec(full), rec(part, day='2026-10-23')); a = SB.me_accept(M9); say(not a[0], '이수교차로: 다른 이동류만 맞는 옛 기록으로는 안 넣음', a)
json.dump(rec(now9, day='2026-12-26', fr='05:25', end=2e9 - 7 * 86400, src='p', rt={'n': 6}), open(os.path.join(SB.ME_DIR, '1625_1m.json'), 'w')); a = SB.me_accept(M9); say(a[0], '이수교차로: 다른 날 한 번 더 재서 같으면 넣음', a)
put(rec(full), rec(part, day='2026-10-23')); a = SB.me_accept(rec({k: (v[0] + 0.4, v[1]) for k, v in full.items()}, day='2027-01-02', fr='05:20', end=2e9, src='p', rt={'n': 6})); say(a[0], '이수교차로: 모든 이동류가 옛 값과 같으면 바로 넣음', a)
# 옛 기록 둘이 나눠 읽은 것(상태 기록에는 남 좌회전이 없다)도 합쳐서 모두 맞으면 넣는다
put(rec({k: v for k, v in full.items() if k != 'stLt'}, src='p'), rec(part, day='2026-10-23')); a = SB.me_accept(rec(full, day='2027-01-02', fr='05:20', end=2e9, src='p', rt={'n': 6})); say(a[0], '이수교차로: 두 옛 기록이 나눠 읽은 것이 모두 맞으면 넣음', a)
# 짚은 곳은 주기만 잰 칸도 길이를 잰다 — 이수역 1552 토 11시: 주기 200 은 11:32 에 쟀지만(src f) 길이는 10-31 것을 빌린 그대로
import datetime
D0 = datetime.datetime(2027, 1, 2, 11, 40); cl = SB.cls_of(6, '2027-01-02'); f9 = {'day': '2027-01-02', 'dow': 6, 'from': '11:32', 'src': 'f'}
a = [SB.me_age(L, cl, 11, D0) for L in ([], [f9], [f9, dict(f9, src='p')], [dict(f9, src='p', day='2026-12-12')], [dict(f9, src='p', **{'from': '12:02'})])]; say(a == [999, 999, 0, 21, 999], '짚은 곳: 주기만 잰 칸은 길이를 안 잰 것으로 봄', a)
L0 = {'65': 300, '1552': 0, '21552': 0}; a = [SB.me_first(['65', '1552', '21552'], L0, b) for b in ({}, {'1552': [1, 0]}, {'1552': [1, 0], '21552': [2, 0], '65': [2, 0]})]; say(a == ['1552', '21552', '1552'], '짚은 곳: 한 번도 안 들어간 곳부터, 못 잰 곳은 뒤로', a)
put(rec(full)); json.dump(M9, open(os.path.join(SB.ME_DIR, SB.me_name(M9)), 'w')); a = [SB.me_last('1625')]; json.dump(M9, open(os.path.join(RED, SB.me_name(M9)), 'w')); a.append(SB.me_last('1625')); say(a == [0, 2e9], '짚은 곳: 따로 둔 것은 들어간 것으로 안 침', a)
shutil.rmtree(TMP, ignore_errors=True)
sys.exit(1 if bad else 0)
