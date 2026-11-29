# -*- coding: utf-8 -*-
# 🚦 T-GIS 신호현시도의 「이동류 번호표」(오른쪽 아래 · 위 = 북)와 황색·전적색을 읽는다 → 07_API키/신호앱/tgis_read/mv_grid.json (tgis-sig-bake 가 붙임)
#   py -3.12 -X utf8 tools/signal/tgis-mv-bake.py [--gu 650]      그림은 tgis_read/png_sb/<base>.png(배율 8 · 없으면 건너뛰고 알림)
# 번호표 칸 = 위 번호 · 위 그림 · 아래 번호 · 아래 그림 (칸 차례 = 현시 1…n · 위 줄 = 현시값 윗줄 a · 아래 줄 = 아랫줄 b)
# 두 겹 확인: 번호 글자(tgis-grid 본)와 화살표 모양(1 ┌▼ … 8 ↑)이 같아야 싣는다. 어긋나거나 모르는 칸은 눈으로 확인해 MANUAL 에 적은 것만. 하나라도 남으면 그 장은 싣지 않는다
import sys, os, json, glob, re, importlib.util, collections
import numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
spec = importlib.util.spec_from_file_location('g', os.path.join(HERE, 'tgis-grid.py')); G = importlib.util.module_from_spec(spec); spec.loader.exec_module(G)
import tgis_cells as C
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
ROOT = G.ROOT; KB = G.KB
OUT = os.path.join(KB, 'mv_grid.json')

# 눈으로 확인한 칸 (장, 위0·아래1, 현시 칸 0…) → 그 칸의 차량 이동류(우회전 21·23 은 싣지 않고 표시만) · 2026-11-29 원본 그림 확인
MANUAL = {
    ('tg1010_20241212_90074', 0, 0): [8], ('tg1010_20241212_90074', 0, 1): [7], ('tg1010_20241212_90074', 0, 2): [7],
    ('tg1031_20241210_90023', 0, 2): [7],
    ('tg1035_20261030_95347', 0, 1): [6], ('tg1035_20261030_95347', 0, 3): [6], ('tg1035_20261030_95347', 0, 4): [8],
    ('tg1049_20260618_94365', 1, 0): [4], ('tg1049_20260618_94365', 1, 1): [4],
    ('tg1116_20230608_85777', 0, 1): [5], ('tg1116_20230608_85777', 0, 3): [5], ('tg1116_20230608_85777', 1, 1): [3, 1], ('tg1116_20230608_85777', 1, 3): [3, 1],
    ('tg1129_20251030_92398', 0, 0): [], ('tg1157_20251001_91942', 0, 2): [],
    ('tg3445_20230613_85002', 1, 2): [1], ('tg3445_20230613_85002', 1, 3): [1],
    ('tg4673_20261030_95348', 0, 0): [6], ('tg4673_20261030_95348', 0, 1): [6], ('tg4673_20261030_95348', 1, 4): [],
    ('tg5713_20241209_89983', 0, 0): [2], ('tg5713_20241209_89983', 0, 2): [2],
    ('tg7503_20180313_80381', 1, 0): [2], ('tg7503_20180313_80381', 1, 2): [2],
    ('tg8318_20240108_87591', 0, 0): [6], ('tg8318_20240108_87591', 0, 2): [6],
    ('tg8608_20260224_93506', 0, 0): [8], ('tg8609_20260224_93505', 0, 0): [8],
    ('tg8887_20240108_87590', 0, 0): [6], ('tg8887_20240108_87590', 0, 2): [6],
}
MARK_RT = {'tg1010_20241212_90074', 'tg1129_20251030_92398', 'tg1157_20251001_91942', 'tg3445_20230613_85002'}
MARK_DIAG = {'tg1031_20241210_90023', 'tg1049_20260618_94365', 'tg5713_20241209_89983', 'tg7503_20180313_80381', 'tg8318_20240108_87591', 'tg8608_20260224_93506', 'tg8609_20260224_93505', 'tg8887_20240108_87590'}
SKIP = {'tg3405_20241111_89614': '번호표에 비스듬한 특수 이동류(25)', 'tg8130_20250725_91378': '한 현시 안에서 보행 뒤 차량(빗금 칸)', 'tg8317_20250725_91393': '한 현시 안에서 보행 뒤 차량(빗금 칸)'}


# 번호표를 통째로 눈으로 읽은 장 (두 겹 확인이 안 된 곳) — (두 표 양식?, 위 줄, 아래 줄) · 칸 글자와 화살표가 어긋나면 현시도 그림과 맞는 쪽(2026-11-29: 이수역 위 줄은 번호 글자가 두 칸씩 바뀌어 적혀 있어 화살표를 따름)
MANGRID = {
    'tg1834_20260414_93729': (False, '8 5 8 -', '4 - 4 -'), 'tg1806_20251120_92692': (True, '8 - - -', '4 3 - -'), 'tg600_20250630_91045': (True, '8 7 6 5 -', '4 3 2 1 -'),
    'tg4506_20240625_88552': (True, '6 - 6 8', '2 - 2 4'), 'tg5477_20260224_93501': (True, '8 - 5 5', '4 3 - -'), 'tg487_20250725_91392': (True, '7 8 6 5', '3 4 2 1'),
    'tg1648_20261104_95417': (True, '6 6 5 8 7', '2 2 1 3 4'), 'tg453_20261116_95641': (True, '6 5 8 -', '2 1 4 -'), 'tg1314_20260611_94287': (True, '8 8 7 - 7', '4 4 3 - -'),
    'tg4497_20250922_91834': (False, '8 - 8 -', '4 - 4 -'), 'tg323_20230526_84793': (True, '6 6 6 - 7', '2 2 2 1 3'), 'tg449_20261124_95698': (True, '6 6 5 5 -', '2 2 2 1 3'),
    'tg4578_20260202_93381': (False, '8 7 6 -', '4 3 2 -'), 'tg7260_20231123_86888': (False, '6 7 6 7', '2 - 2 -'), 'tg4663_20260806_94825': (True, '6 6 6 - -', '1 2 2 3 -'),
    'tg1310_20241104_89540': (True, '6 6 6 -', '2 2 2 1'), 'tg7259_20231123_86890': (False, '6 7 6 7', '2 - 2 -'), 'tg1261_20251208_92890': (True, '6 - - - -', '2 1 1 - 3'),
    'tg1243_20250604_90884': (False, '6 5 7 -', '2 - - -'), 'tg8489_20240503_88047': (True, '7 8 - 6 5', '4 3 - 1 2'), 'tg4814_20260618_94368': (True, '6 7 6 3 6', '2 - 2 - 2'),
}


def _p(y, ar):
    f = lambda s: [int(c) for c in s]
    return [f(y), f(y)], [f(ar), f(ar)]


# 눈으로 읽은 황색·전적색(현시 차례 한 자리씩 · 위·아래 줄이 같은 장만) · 2026-11-29 원본 그림 확인
_M = """
tg1025_20241212_90078 33333 10020
tg1035_20261030_95347 313344 200000
tg1047_20260722_94644 33333 10001
tg1051_20260916_95085 3443 1000
tg1055_20261019_95203 3333 1001
tg1064_20140404_46852 3300 0000
tg1065_20261104_95419 3333 0000
tg1067_20261014_95190 3330 0000
tg1068_20260429_93893 3130 1010
tg1080_20260527_94114 33444 11011
tg1081_20260730_94746 3333 2000
tg1098_20261104_95414 44333 11110
tg1106_20261023_95243 3333 1110
tg1133_20260728_94722 44444 22101
tg1139_20261019_95205 33333 01000
tg1151_20261124_95699 3330 1130
tg1155_20260820_94923 3330 1010
tg135_20260430_93931 44444 13010
tg139_20241209_89981 34343 00001
tg1976_20261109_95436 33333 00000
tg292_20261030_95349 313344 210112
tg392_20261117_95638 5344 1111
tg4620_20261012_95177 3333 2020
tg4674_20261027_95280 4330 0000
tg4675_20260429_93897 4314 0112
tg5369_20261012_95176 4330 2100
tg5927_20241211_90055 34343 10010
tg616_20260804_94792 4444 1001
tg6283_20260728_94720 3333 1010
tg629_20261027_95274 3440 1110
tg6318_20261111_95487 3300 0000
tg6370_20251030_92401 33344 01000
tg6765_20260728_94731 4444 1001
tg6940_20240109_90620 3100 1000
tg696_20260513_94026 54444 10120
tg7103_20260728_94744 4444 1001
tg7115_20241211_90053 33333 00000
tg72_20250220_90623 4100 1100
tg7492_20260811_94872 1400 1100
tg7502_20260728_94732 4343 1010
tg8226_20260728_94719 4343 3030
tg8288_20260728_94724 4343 1010
tg8506_20260728_94718 4343 3030
tg8511_20261109_95432 4444 2000
tg8522_20230724_85487 44434 11001
tg8654_20261012_95179 3340 3220
tg8828_20250925_91894 33333 10000
tg8829_20260803_94786 33333 20000
tg8951_20260728_94735 3333 1110
tg9132_20260728_94738 3330 1000
tg9133_20260429_93903 3313 0001
tg9135_20260429_93904 3313 0001
tg9165_20260728_94729 4343 3030
tg9252_20260921_95116 3333 0000
tg451_20260706_94494 31333 22021
tg4673_20261030_95348 13313 10000
tg1712_20261027_95275 3330 2100
tg260_20261006_95166 34344 20001
tg1804_20261116_95634 3300 2000
tg1693_20261116_95625 3330 1100
tg1192_20250903_91654 3333 1050
tg2000_20260728_94740 4444 0000
tg2003_20261106_95422 4444 2101
tg2001_20260812_94883 4444 1101
tg1989_20260810_94836 34433 01110
tg1990_20251121_92735 34433 01000
tg1992_20251121_92728 34433 01010
tg1995_20251121_92726 33334 10100
tg1996_20250616_90941 33333 10010
tg1984_20260727_94704 4444 1001
tg1305_20260810_94856 4433 1201
tg8363_20261109_95426 3333 1000
tg8404_20251120_92687 44443 20000
tg4490_20261029_95305 3333 1110
tg7249_20260824_94938 4300 1000
tg7251_20260824_94939 3300 1000
tg1662_20261109_95424 3300 2200
tg6911_20261028_95290 3300 1000
tg1650_20260724_94646 3333 0000
tg630_20260729_94745 434443 200011
tg1036_20250725_91394 34434 10000
tg1263_20261023_95239 3300 1000
tg1812_20261029_95324 3300 1000
tg1238_20241011_89329 33334 20050
tg1280_20261029_95344 3333 1010
tg1286_20261029_95308 3333 1000
tg1282_20261029_95345 4343 1111
tg1284_20261029_95304 3330 1000
tg1380_20250624_91009 33443 00000
tg5407_20261012_95175 333333 100100
tg5958_20260910_95066 4433 1000
tg1670_20261109_95439 3333 1000
tg1717_20260414_93730 33334 00100
tg1220_20261017_95197 33444 11111
tg1940_20240109_87434 533533 100100
tg155_20261116_95630 4433 1112
tg653_20261116_95629 4554 1211
tg1697_20261116_95632 33344 10001
tg1037_20250725_91373 44444 20000
tg4631_20261109_95441 43333 11101
tg1660_20260910_95056 3333 5050
tg617_20260819_94917 4444 2102
tg1774_20260820_94925 3333 2010
tg628_20261120_95692 3344 0101
tg1771_20261006_95161 4344 0110
tg188_20231122_86866 44444 12111
tg1983_20261111_95489 4444 1010
tg1738_20261116_95627 3300 2000
tg1737_20261123_95695 3300 2000
tg1864_20260901_95039 4333 0000
tg1863_20260901_95040 4455 2002
tg325_20251001_91943 4444 4222
tg974_20260921_95115 4440 1110
tg456_20261104_95415 4344 1011
tg6917_20250616_90934 34333 10000
tg1757_20260316_95149 3444 1001
tg1759_20260716_94635 3300 2000
tg1977_20260811_94871 5544 1001
tg6892_20261029_95307 3333 1010
tg6066_20240715_90621 4100 1000
tg115_20241206_89969 44444 00000
tg6265_20261029_95340 4343 1010
tg391_20251222_93160 3444 1100
tg4810_20251120_92695 33333 10000
tg70_20240619_95186 4343 1000
tg4507_20260910_95065 3300 1000
tg6929_20260812_94882 4340 0010
tg6930_20260812_94886 4444 1111
tg6931_20260812_94884 4340 0010
tg7018_20260914_95076 4330 0010
tg6935_20260812_94877 4434 1001
tg6903_20260715_94628 3330 0000
tg6938_20251121_92725 34333 10100
tg2006_20251208_92895 44433 10111
tg101_20261116_95624 3344 1101
tg4813_20260727_94706 4330 1110
tg1252_20260715_94627 3300 2000
tg8648_20260812_94881 4444 1010
tg8649_20261116_95636 3300 2000
tg4812_20260727_94697 4440 1000
tg8751_20260727_94691 5533 1110
tg8752_20260727_94695 4330 2000
tg4809_20260727_94692 4430 2000
tg8753_20260803_94783 4444 0110
tg8756_20250616_91142 34433 10100
tg8761_20241216_90090 33333 10000
tg8879_20260803_94789 4433 1110
tg8895_20260727_94690 4330 1000
tg6629_20261026_95273 3300 0000
tg1336_20261006_95159 3300 1000
tg7493_20261104_95418 3330 0000
tg6153_20260812_94878 4343 1010
tg9035_20261029_95312 3333 1000
tg9078_20260803_94788 3330 1100
tg9077_20261109_95438 3333 1110
tg9116_20260724_94645 33333 10100
tg9163_20260914_95072 3330 0010
tg8708_20261012_95178 3330 2000
tg9006_20260715_94625 3300 2000
tg1221_20260604_94250 333333 200200
tg582_20260414_93934 54554 21140
tg1997_20251015_92059 44444 10011
tg2030_20261022_95233 3330 0100
tg5714_20261022_95235 3330 0500
tg8405_20261111_95482 44554 10010
tg998_20241210_89999 3333 1001
tg1045_20261022_95232 3330 0100
tg1839_20260824_94932 3454 1010
tg767_20241210_90010 44434 10000
tg1271_20241205_89955 34333 10000
tg1258_20250903_91657 3330 2000
tg1264_20260115_93315 3333 0212
tg1666_20260615_94330 4343 1010
tg1667_20260615_94331 4343 1010
tg489_20261012_95174 3433 1000
tg1982_20260728_94736 55544 01001
tg544_20260601_94188 44554 20010
tg1978_20260921_95114 3334 2220
tg1981_20260913_95070 34435 10101
tg1740_20260407_93708 33354 20102
tg1856_20251121_92723 4340 1000
tg1979_20260727_94696 35544 01111
tg1589_20250801_91495 4333 0200
tg6922_20260820_94924 3300 0000
tg1278_20250922_91830 3333 1111
tg1044_20261022_95234 3330 0310
tg6262_20240725_88794 3333 0001
tg7832_20250722_91340 3300 2000
tg7949_20240604_88412 3300 1000
tg9009_20261104_95416 3433 0010
tg9214_20260424_93870 33434 20020
tg8651_20241205_89961 3300 1000
"""
MANPAR = {ln.split()[0]: _p(ln.split()[1], ln.split()[2]) for ln in _M.split('\n') if ln.strip()}

_R = None


def reader():
    global _R
    if _R is None:
        z = np.load(G.TPL, allow_pickle=False); _R = G.Reader(z['X'], z['Y'], list(zip(z['H'], [str(s) for s in z['HL']])))
    return _R


def solid(d, k):
    if d.shape[0] < k or d.shape[1] < k: return np.zeros_like(d)
    s = np.zeros((d.shape[0] + 1, d.shape[1] + 1), np.int32); s[1:, 1:] = d.astype(np.int32).cumsum(0).cumsum(1)
    w = s[k:, k:] - s[:-k, k:] - s[k:, :-k] + s[:-k, :-k]
    out = np.zeros_like(d); out[k // 2:k // 2 + w.shape[0], k // 2:k // 2 + w.shape[1]] = w >= k * k
    return out


def ink(a):
    d = a < min(170, np.percentile(a, 90) * 0.68)
    d[:, d.mean(axis=0) > 0.97] = False
    d[d.mean(axis=1) > 0.97, :] = False
    xs = np.flatnonzero(d.any(axis=0)); ys = np.flatnonzero(d.any(axis=1))
    return None if len(xs) == 0 else d[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]


def slashed(a):
    """칸을 왼쪽 아래 → 오른쪽 위로 가르는 빗금"""
    d = a < min(190, np.percentile(a, 90) * 0.75)
    h, w = d.shape
    n = 60; hit = 0
    for i in range(4, n - 3):
        x = int(i / n * (w - 1)); y = int((1 - i / n) * (h - 1))
        hit += bool(d[max(0, y - 3):y + 4, max(0, x - 3):x + 4].any())
    return hit >= 0.9 * (n - 7)


def arrow(d):
    """화살표 그림 → 1~8 · '' 빈 칸 · 'multi' 머리 여럿(보행·두 방향) · None 모름"""
    if d is None: return ''
    h, w = d.shape
    heads = [c for c in C.components(solid(d, 5)) if c[4] >= 3]
    if len(heads) >= 2: return 'multi'
    if not heads:
        heads = [c for c in C.components(solid(d, 4)) if c[4] >= 3]
        if len(heads) != 1: return None
    x0, y0, x1, y1, n = heads[0]
    hx = (x0 + x1) / 2 / w; hy = (y0 + y1) / 2 / h
    if max(w, h) < 25: return None
    if h <= 0.4 * w: return 6 if hx < 0.3 else 2 if hx > 0.7 else None
    if w <= 0.4 * h: return 8 if hy < 0.3 else 4 if hy > 0.7 else None
    rows = d.sum(axis=1) / w; cols = d.sum(axis=0) / h
    m = max(3, int(round(h * 0.25))); mw = max(3, int(round(w * 0.25)))
    hl = {'t': rows[:m].max() > 0.6, 'b': rows[-m:].max() > 0.6}
    vl = {'l': cols[:mw].max() > 0.55, 'r': cols[-mw:].max() > 0.55}
    q = ('t' if hy < 0.5 else 'b') + ('l' if hx < 0.5 else 'r')
    no, hh, vv = {'tr': (5, 'b', 'r'), 'br': (7, 'b', 'l'), 'tl': (3, 't', 'r'), 'bl': (1, 't', 'l')}[q]
    if hl[hh] and vl[vv] and not hl['t' if hh == 'b' else 'b'] and not vl['l' if vv == 'r' else 'r']: return no
    return None


def number(a):
    ls = G.cell_lines(a, (0, 0, a.shape[1], a.shape[0]), inset=0)
    if not ls: return ''
    if len(ls) != 1: return None
    s, w = reader().line(ls[0], r'1[78]|[1-8]')
    return int(s) if re.fullmatch(r'1[78]|[1-8]', s) and w < 75 else None


def read_grid(g, L, base, two=False):
    """two = 「일반·시차」 두 표 양식 — 번호표(일반 계획의 것)가 일반 시간계획 표 아래 왼쪽에 있다"""
    xe = L['pat'][1]['val'][0][2]; y0 = L['pat'][0]['no'][0][1]; y1 = L['pat'][0]['no'][-1][3]
    cc = C.components(g > 150)
    where = (lambda c: c[1] > y1 + 5 and c[0] < xe) if two else (lambda c: c[0] > xe + 3 and c[1] > y0 - 120 and c[3] < y0 + (y1 - y0) * 0.85)
    cells = [c[:4] for c in cc if where(c) and 40 < c[2] - c[0] < 420 and 20 < c[3] - c[1] < 330 and c[4] > 0.5 * (c[2] - c[0]) * (c[3] - c[1])]
    rows = []
    for q in sorted(cells, key=lambda q: (q[1], q[0])):
        if rows and abs(q[1] - rows[-1][0][1]) <= 8: rows[-1].append(q)
        else: rows.append([q])
    if len(rows) < 4: return None, '번호표 칸을 못 찾음'
    rows = [sorted(r) for r in rows[:4]]
    n = len(rows[0])
    if not 4 <= n <= 6 or any(len(r) != n for r in rows) or [r[0][3] - r[0][1] < 80 for r in rows] != [True, False, True, False]: return None, '번호표 모양이 다름'
    if any(abs(rows[k][i][0] - rows[0][i][0]) > 8 for k in range(4) for i in range(n)): return None, '번호표 세로줄 어긋남'
    cut = lambda q: g[q[1] + 3:q[3] - 3, q[0] + 3:q[2] - 3]
    out = [[None] * n, [None] * n]
    for ring in (0, 1):
        for i in range(n):
            man = MANUAL.get((base, ring, i))
            pic = cut(rows[ring * 2 + 1][i])
            if slashed(pic): return None, '한 현시 안에서 보행 뒤 차량(빗금 칸)'
            if man is not None: out[ring][i] = list(man); continue
            no = number(cut(rows[ring * 2][i])); ar = arrow(ink(pic))
            if no == '' and ar == '': out[ring][i] = []
            elif no in (17, 18) and ar in ('multi', '', None): out[ring][i] = []
            elif isinstance(no, int) and no == ar: out[ring][i] = [no]
            else: return None, '번호표 %s줄 %d칸 확인 안 됨(글자 %s · 화살표 %s)' % ('위' if ring == 0 else '아래', i + 1, no, ar)
    return {'nc': n, 'g': out}, None


def phase_split(g, L, base):
    """현시도(맨 위 그림)에 빗금으로 나뉜 칸이 있거나 「○초 고정」·「보행 후 표출」 글이 있으면 까닭 — 그런 장은 현시 안에서 차량 녹색이 달라져 방향별 초를 셈하지 않는다"""
    top = min((t['label'][1] if t['label'] else t['cols'][0][0][1] - 120) for t in L['tod'])
    sub = g[:max(0, top - 190)]
    why = []
    for c in C.components(sub > 150):
        x0, y0, x1, y1, n = c
        w, h = x1 - x0, y1 - y0
        if x0 > g.shape[1] * 0.3 and 70 < w < 300 and 60 < h < 600 and 0.3 < n / (w * h) < 0.62: why.append('빗금'); break
    for f in glob.glob(os.path.join(KB, 'raw', '%s.ko.s*.json' % base)):
        j = json.load(open(f, encoding='utf-8')); j = j[0] if isinstance(j, list) else j
        sc9 = j['h'] and j['w'] / g.shape[1]
        t = ''.join(q[0] for q in j['words'] if q[2] / sc9 < top - 190)
        for k in ('고정', '표출', '보행후', '종료후', '편직'):
            if k in t and k not in why: why.append(k)
    return why


# 현시도 비고에 한 현시 안에서 차량 녹색이 늦게 시작한다는 글이 있는데 빗금 검사에 안 걸린 장(독립 검수 2026-11-29)
FORCE_SPLIT = {'tg1261_20251208_92890': '1현시 편직진', 'tg1812_20261029_95324': '보행신호 종료 후 차량 등화'}


def read_main(g, L, two):
    """「주현시」 칸 — 20 으로 적힌 현시가 연동(옵셋) 기준 현시다(실시간 계획줄과 맞대 확인 2026-11-29: 주현시가 1현시가 아닌 곳 240건 중 233건이 이 기준으로 맞고 1현시 기준으로는 1건). 위·아래 줄이 같고 20 이 하나일 때만 그 칸 번호(0…)"""
    top = min((t['label'][1] if t['label'] else t['cols'][0][0][1] - 120) for t in L['tod'])
    cc = C.components(g > 150)
    cells = [q[:4] for q in cc if top - (640 if two else 330) < q[1] and q[3] < top - 5 and 60 < q[2] - q[0] < 320 and 55 < q[3] - q[1] < 150 and q[4] > 0.45 * (q[2] - q[0]) * (q[3] - q[1])]
    rows = []
    for q in sorted(cells, key=lambda q: q[1]):
        for r in rows:
            if abs(q[1] - r[0][1]) <= 8 and abs(q[3] - r[0][3]) <= 8: r.append(q); break
        else: rows.append([q])
    ten = [sorted(r) for r in rows if len(r) == 10 and len(G.cell_lines(g, sorted(r)[6])) == 2]
    if not ten: return None
    r = min(ten, key=lambda r: r[0][1]) if two else max(ten, key=lambda r: r[0][1])
    vals = []
    for ln in G.cell_lines(g, r[0]):
        s, w = reader().line(ln, r'\d\d(:\d\d)+')
        vals.append([int(v) for v in s.split(':')] if re.fullmatch(r'\d\d(:\d\d){1,7}', s) and w < 75 else None)
    if len(vals) != 2 or None in vals or vals[0] != vals[1] or any(v not in (0, 10, 20) for v in vals[0]) or vals[0].count(20) != 1: return None
    return vals[0].index(20)


def actuated(base):
    """참고란·비고에 좌회전 「감응」·「스킵」 운영 글(글자 인식) — 실제 초가 계획과 달라진다"""
    for f in glob.glob(os.path.join(KB, 'raw', '%s.ko.s*.json' % base)):
        j = json.load(open(f, encoding='utf-8')); j = j[0] if isinstance(j, list) else j
        t = ''.join(q[0] for q in j['words']).replace(' ', '')
        t = re.sub(r'(감응|스킵)[^0-9)]{0,14}(해제|정지|삭제|미운영)', '', t)
        if re.search('감응|스킵', t): return True
    return False


def read_par(g, L, base, nc, two=False):
    if base in MANPAR:
        y, ar = MANPAR[base]
        return (y, ar, 'eye') if all(len(v) >= nc for v in y + ar) else (None, None, '황색 칸 수 부족')
    top = min((t['label'][1] if t['label'] else t['cols'][0][0][1] - 120) for t in L['tod'])
    cc = C.components(g > 150)
    cells = [q[:4] for q in cc if top - (640 if two else 330) < q[1] and q[3] < top - 5 and 60 < q[2] - q[0] < 320 and 55 < q[3] - q[1] < 150 and q[4] > 0.45 * (q[2] - q[0]) * (q[3] - q[1])]
    rows = []
    for q in sorted(cells, key=lambda q: q[1]):
        for r in rows:
            if abs(q[1] - r[0][1]) <= 8 and abs(q[3] - r[0][3]) <= 8: r.append(q); break
        else: rows.append([q])
    rows = [sorted(r) for r in rows if len(r) >= 8]
    if not rows: return None, None, '황색 표를 못 찾음'
    if two:
        ten = [r for r in rows if len(r) == 10 and len(G.cell_lines(g, r[6])) == 2]
        if len(ten) != 2: return None, None, '일반·시차 황색 표 두 줄을 못 찾음 %d' % len(ten)
        r = min(ten, key=lambda r: r[0][1])
    else: r = max(rows, key=lambda r: r[0][1])
    if len(r) != 10: return None, None, '황색 표 칸 수 %d' % len(r)
    res = []
    for i, allow in ((6, (0, 3, 4, 5)), (7, (0, 1, 2, 3))):
        vals = []
        for ln in G.cell_lines(g, r[i]):
            s, w = reader().line(ln, r'\d\d(:\d\d)+')
            vals.append([int(v) for v in s.split(':')] if re.fullmatch(r'\d\d(:\d\d){1,7}', s) and w < 75 else None)
        if len(vals) != 2 or None in vals or vals[0] != vals[1] or len(vals[0]) < nc or any(v not in allow for v in vals[0]): return None, None, '황색·전적색 글자 확인 안 됨 %s' % vals
        res.append(vals)
    return res[0], res[1], 'read'


def one(job):
    base, png = job
    if base in SKIP: return base, {'bad': SKIP[base]}
    try:
        g = G.load(png); L, err = G.sheets(g)
        if not L: return base, {'bad': '표 칸을 못 찾음'}
        if base in MANGRID:
            two, r0, r1 = MANGRID[base]; f = lambda s: [[] if c == '-' else [int(c)] for c in s.split()]
            gr, why = {'nc': len(r0.split()), 'g': [f(r0), f(r1)], 'eye': 1}, None
        else: gr, why = read_grid(g, L, base); two = False
        if gr is None and why in ('번호표 모양이 다름', '번호표 칸을 못 찾음', '번호표 세로줄 어긋남'):
            gr2, why2 = read_grid(g, L, base, True)
            if gr2 is not None: gr, why, two = gr2, None, True
            elif '확인 안 됨' in why2 or '빗금' in why2: why = '두 표 양식 ' + why2
        if gr is None: return base, {'bad': why}
        y, ar, how = read_par(g, L, base, gr['nc'], two)
        if y is None: return base, {'bad': how}
        gr.update(y=[v[:gr['nc']] for v in y], ar=[v[:gr['nc']] for v in ar], how=how)
        if two: gr['two'] = 1
        mp = read_main(g, L, two)
        if mp is not None and mp < gr['nc']: gr['mp'] = mp
        if actuated(base): gr['act'] = 1
        sp = phase_split(g, L, base) or ([FORCE_SPLIT[base]] if base in FORCE_SPLIT else [])
        if sp: gr['split'] = sp
        if base in MARK_RT: gr['rt'] = 1
        if base in MARK_DIAG: gr['diag'] = 1
        return base, gr
    except Exception as e:
        return base, {'bad': '읽기 오류 %r' % e}


def main():
    pd = os.path.join(KB, 'png_sb'); jobs = []; miss = []
    for p in glob.glob(os.path.join(os.path.dirname(KB), '교통과_원본', 'tgis_*', '*.pdf')):
        base = os.path.basename(p)[:-4]; png = os.path.join(pd, base + '.png')
        if os.path.exists(png): jobs.append((base, png))
    jobs = sorted(set(jobs))
    with ProcessPoolExecutor(6) as ex: out = dict(ex.map(one, jobs))
    json.dump({'made_by': 'tools/signal/tgis-mv-bake.py', 'sheets': out}, open(OUT, 'w', encoding='utf-8', newline=''), ensure_ascii=False, separators=(',', ':'))
    ok = [b for b, o in out.items() if 'bad' not in o]
    why = collections.Counter(re.sub(r'\(.*|\d+칸|\[.*', '', o['bad']) for o in out.values() if 'bad' in o)
    print('그림 %d장 · 번호표·황색 확인 %d(현시 나뉨 %d) · 못 씀 %d' % (len(out), len(ok), sum('split' in out[b] for b in ok), len(out) - len(ok))); print(why.most_common(12))


if __name__ == '__main__':
    main()
