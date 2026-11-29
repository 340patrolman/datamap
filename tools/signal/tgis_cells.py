# -*- coding: utf-8 -*-
# 🚦 T-GIS 신호현시도 — 표의 칸을 찾는다(TOD PLAN 1~4 · 특수일 TOD · 패턴 표). 글자는 읽지 않는다(tgis-grid.py 가 읽음)
#   그림은 선이 또렷한 출력물 — 흰 곳을 이어진 덩어리로 묶으면 칸 하나가 한 덩어리다(scipy 없이 줄 단위 union-find)
import numpy as np


def components(white):
    """white(bool HxW) 의 4-이웃 덩어리 → [(x0, y0, x1, y1, 넓이)] (x1·y1 은 끝+1)"""
    H, W = white.shape
    parent = []

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    box = []
    prev = []
    d = np.diff(np.concatenate([np.zeros((H, 1), np.int8), white.astype(np.int8), np.zeros((H, 1), np.int8)], axis=1), axis=1)
    for y in range(H):
        s = np.flatnonzero(d[y] == 1); e = np.flatnonzero(d[y] == -1)
        cur = []
        j = 0
        for a, b in zip(s.tolist(), e.tolist()):
            lab = -1
            while j < len(prev) and prev[j][1] <= a: j += 1
            k = j
            while k < len(prev) and prev[k][0] < b:
                r = find(prev[k][2])
                if lab < 0: lab = r
                elif r != lab:
                    parent[r] = lab
                    bx = box[r]; bl = box[lab]
                    bl[0] = min(bl[0], bx[0]); bl[1] = min(bl[1], bx[1]); bl[2] = max(bl[2], bx[2]); bl[3] = max(bl[3], bx[3]); bl[4] += bx[4]
                k += 1
            if lab < 0:
                lab = len(parent); parent.append(lab); box.append([a, y, b, y + 1, b - a])
            else:
                bl = box[lab]
                bl[0] = min(bl[0], a); bl[2] = max(bl[2], b); bl[3] = y + 1; bl[4] += b - a
            cur.append((a, b, lab))
        prev = cur
    return [tuple(box[i]) for i in range(len(parent)) if find(i) == i]


def columns(cells, tol):
    """x 범위가 같은 칸끼리 → 위에서 아래로 붙어 있는 줄묶음 목록"""
    groups = []
    for c in sorted(cells, key=lambda c: (c[0], c[1])):
        for g in groups:
            if abs(g[0][0] - c[0]) <= tol and abs(g[0][2] - c[2]) <= tol: g.append(c); break
        else:
            groups.append([c])
    runs = []
    for g in groups:
        g.sort(key=lambda c: c[1])
        run = [g[0]]
        for c in g[1:]:
            p = run[-1]; h = p[3] - p[1]
            if 0 <= c[1] - p[3] <= max(8, h * 0.35) and abs((c[3] - c[1]) - h) <= max(5, h * 0.25): run.append(c)
            else:
                runs.append(run); run = [c]
        runs.append(run)
    return runs


def layout(gray):
    """gray(uint8 HxW) → {'tod': [표 4개: {'label': 칸|None, 'cols': [시각열, 주기열, 패턴열]}], 'sp': TOD 특수일 열|None, 'pat': [반쪽 2개: {'cyc': [(칸)], 'no': 열, 'off': 열, 'val': 열}]} 또는 None(못 찾음)"""
    H, W = gray.shape
    s = W / 1786.0
    white = gray > 150
    cc = components(white)
    cells = [c[:4] for c in cc if 20 * s <= c[2] - c[0] <= 520 * s and 14 * s <= c[3] - c[1] <= 420 * s and c[4] >= 0.45 * (c[2] - c[0]) * (c[3] - c[1]) and c[0] > 2 and c[1] > 2]
    tol = max(3, int(4 * s))
    runs = columns(cells, tol)
    # TOD · 특수일: 16~17칸 줄묶음
    long_ = sorted([r[-16:] for r in runs if 16 <= len(r) <= 18], key=lambda r: r[0][0])
    if len(long_) < 16: return None, '긴 열 %d' % len(long_)
    top = np.median([r[0][1] for r in long_])
    long_ = [r for r in long_ if abs(r[0][1] - top) < 30 * s]
    blocks = [[long_[0]]]
    for r in long_[1:]:
        if r[0][0] - blocks[-1][-1][0][2] <= 12 * s: blocks[-1].append(r)
        else: blocks.append([r])
    tods = [b for b in blocks if len(b) == 4]
    if len(tods) != 4: return None, 'TOD 표 %d (묶음 %s)' % (len(tods), [len(b) for b in blocks])
    sp = None
    rest = [b for b in blocks if len(b) == 3 and b[0][0][0] > tods[-1][0][0][0]]
    if rest: sp = rest[0][2]
    tod = []
    for b in tods:
        x0, x1 = b[0][0][0], b[3][0][2]
        y0 = b[0][0][1]
        cand = [c for c in cc if abs(c[0] - x0) <= 3 * tol and abs(c[2] - x1) <= 3 * tol and c[3] <= y0 and y0 - c[3] < 120 * s and c[3] - c[1] > 14 * s]
        lab = min(cand, key=lambda c: c[1])[:4] if cand else None
        tod.append({'label': lab, 'cols': [b[1], b[2], b[3]]})
    bottom = max(r[-1][3] for b in tods for r in b)
    # 패턴 표: TOD 아래 8칸 줄묶음(패턴·연동·현시값)
    eight = sorted([r[-8:] for r in runs if 8 <= len(r) <= 9 and r[-1][1] > bottom], key=lambda r: r[0][0])
    if len(eight) < 6: return None, '패턴 열 %d' % len(eight)
    ytop = np.median([r[0][1] for r in eight])
    eight = [r for r in eight if abs(r[0][1] - ytop) < 25 * s]
    trip = []; i = 0
    while i + 2 < len(eight) and len(trip) < 2:
        a, b, c = eight[i], eight[i + 1], eight[i + 2]
        if b[0][0] - a[0][2] <= 12 * s and c[0][0] - b[0][2] <= 12 * s and (c[0][2] - c[0][0]) > 1.4 * (a[0][2] - a[0][0]): trip.append((a, b, c)); i += 3
        else: i += 1
    if len(trip) != 2: return None, '패턴 반쪽 %d (열 %d)' % (len(trip), len(eight))
    pat = []
    for a, b, c in trip:
        x = a[0][0]; y0, y1 = a[0][1], a[-1][3]
        cyc = sorted([q for q in cells if abs(q[2] - x) <= 12 * s and q[1] >= y0 - 12 * s and q[3] <= y1 + 12 * s], key=lambda q: q[1])
        pat.append({'cyc': cyc, 'no': a, 'off': b, 'val': c})
    return {'tod': tod, 'sp': sp, 'pat': pat}, None
