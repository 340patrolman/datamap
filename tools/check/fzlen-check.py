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
sys.exit(1 if bad else 0)
