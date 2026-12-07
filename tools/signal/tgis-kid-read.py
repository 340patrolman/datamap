# -*- coding: utf-8 -*-
# 🔗 딸린 신호(연등)의 지점 줄을 현시도 「현시 그림」에서 기계로 읽는다 → 07_API키/신호앱/tgis_read/kid_auto.json (tgis-mv-bake 가 KIDS 뒤에 붙임)
#   2026-12-08 소유자 「서울시내 신호값 특히 연등 딸린 신호들을 잘 처리를 못하는데 … 연등은 모신호와 연등되는데 거기에 맞는 값이 있을텐데」 → 「권고대로 진행」
#   py -3.12 -X utf8 tools/signal/tgis-kid-read.py            읽기(약 6분 · 6 프로세스) → 관문 → kid_auto.json
#   py -3.12 -X utf8 tools/signal/tgis-kid-read.py --check    손 판독(tgis-mv-bake 의 KIDS) 대조만
# 현시 그림 = 위쪽 표의 「1현시 … 6현시」 칸 · 지점 줄은 점선·실선·빗금(위왼쪽 = 위 줄)으로 나뉘고 이름표 「A(main)」「B(sub)」가 빈 열에 있다
# 화살표: 채운 삼각형 머리 + 선 몸통(떨어져 그려진 장·붙어 그려진 장 모두) → 곧은 몸통 = 직진 · ㄱ자 = 들어온 방향 → 머리 방향(반시계 = 좌회전 · 시계 = 우회전 뺌)
# 관문(하나라도 어기면 싣지 않는다 — 틀린 값보다 보라가 낫다):
#   ① 같은 장의 main 줄이 이미 두 겹 확인한 번호표(mv_grid)와 칸마다 같아야 · 「(main)」 글이 붙은 줄이 있으면 그 줄이어야
#   ② 연등 줄에 모르는 덩어리 0 — 짝 없는 머리(놓친 화살표일 수 있음) · 몸통 모양 모름 · 여러 줄에 걸친 칸 · 줄 안 빗금(보행 뒤 차량 — 녹색 시작이 현시와 다름)
#   ③ 어느 줄인지: 두 줄이고 그 부모의 연등이 하나면 main 아닌 줄 · 아니면 위치도 글자 자리와 연등 좌표 방향(40° 안 · 둘째와 30° 넘게 차이 · 이름표 글자가 한 번만)
#   ④ 참고란 글자 인식에 「보행 … 후 차량」이 있는 장(빗금 없이 글로만 적힌 「보행 뒤 차량」) · 부모에 시차(alt·sicha)·쪼갬(cut)이 있으면 · tgis-sig-bake 의 AUTOKPH_SKIP(실측 주기가 부모와 안 맞음 · 부모 번호 의심) 이면 뺀다
# 손 판독 정답(쪼갬 없는 78곳) 대조: 받은 43곳 중 42곳 같음 · 1곳(21613 · 일반제·시차제 네 줄 장)은 손 판독이 시차제 줄과 섞인 것으로 보임(검수 몫) · 쪼갬 정답 41곳은 모두 안 받음
import sys, os, json, math, re, importlib.util, collections
import numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
spec = importlib.util.spec_from_file_location('g', os.path.join(HERE, 'tgis-grid.py')); G = importlib.util.module_from_spec(spec); spec.loader.exec_module(G)
spec = importlib.util.spec_from_file_location('mv', os.path.join(HERE, 'tgis-mv-bake.py')); MV = importlib.util.module_from_spec(spec); spec.loader.exec_module(MV)
import tgis_cells as C
KB = G.KB
ROOT = G.ROOT
OUT = os.path.join(KB, 'kid_auto.json')
PLAN = os.path.join(ROOT, 'data', 'sig-tgis-plan.json')


def top_cells(g, L):
    ytod = min(r[0][1] for t in L['tod'] for r in t['cols'])
    H, W = g.shape
    cc = C.components(g > 150)
    big = [c[:4] for c in cc if c[3] < ytod and c[0] > W * 0.3 and 120 < c[2] - c[0] < 330 and c[3] - c[1] > 250 and c[4] > 0.4 * (c[2] - c[0]) * (c[3] - c[1])]
    big.sort()
    return big


def dotted_rows(g, cells):
    """현시 칸들을 가로지르는 점선의 y — 칸 절반 넘게 같은 y 에 점선"""
    votes = []
    for x0, y0, x1, y1 in cells:
        a = g[y0 + 6:y1 - 6, x0 + 4:x1 - 4]
        d = a < np.percentile(a, 90) * 0.75
        dens = d.mean(axis=1); tr = (np.diff(d.astype(np.int8), axis=1) != 0).sum(axis=1)
        ys = np.flatnonzero((dens > 0.15) & (dens < 0.8) & (tr > (x1 - x0) * 0.25)) + y0 + 6
        grp = []
        for y in ys:
            if grp and y - grp[-1][-1] <= 4: grp[-1].append(int(y))
            else: grp.append([int(y)])
        votes += [int(np.mean(q)) for q in grp]
    votes.sort(); out = []
    for y in votes:
        if out and y - out[-1][-1] <= 4: out[-1].append(y)
        else: out.append([y])
    return [int(np.mean(q)) for q in out if len(q) * 2 > len(cells)]


def comps(d):
    import cv2
    n, lab, st, _ = cv2.connectedComponentsWithStats(d.astype(np.uint8), connectivity=8)
    out = []
    for i in range(1, n):
        x, y, w, h, a = st[i]
        out.append((x, y, x + w, y + h, int(a), (slice(y, y + h), slice(x, x + w)), i, lab))
    return out


DIRS = {(0, 1): 'S', (0, -1): 'N', (1, 0): 'E', (-1, 0): 'W'}
STRAIGHT = {'S': 4, 'N': 8, 'E': 2, 'W': 6}
LEFT = {('S', 'E'): 7, ('W', 'S'): 1, ('N', 'W'): 3, ('E', 'N'): 5}
RIGHT = {('S', 'W'), ('W', 'N'), ('N', 'E'), ('E', 'S')}


def tip(m):
    """채운 삼각형 → 뾰족한 쪽 'N'·'S'·'E'·'W' | None"""
    h, w = m.shape
    rw = m.sum(axis=1).astype(float); cw = m.sum(axis=0).astype(float)
    k = max(2, h // 4); j = max(2, w // 4)
    v = (rw[:k].mean() - rw[-k:].mean()) / max(rw.max(), 1)     # + 이면 위가 넓다 → 아래가 뾰족
    u = (cw[:j].mean() - cw[-j:].mean()) / max(cw.max(), 1)
    if max(abs(v), abs(u)) < 0.45: return None
    if abs(v) > abs(u): return 'S' if v > 0 else 'N'
    return 'E' if u > 0 else 'W'


def diag_near(diags, hx, hy):
    return any(b[0] - 12 <= hx <= b[2] + 12 and b[1] - 12 <= hy <= b[3] + 12 for b in diags)


def read_cell(g, box, side=None):
    """한 칸 → (차량 이동류 집합, 모르는 것 목록, 보행 수, 우회전·유턴 수)"""
    x0, y0, x1, y1 = box
    a = g[y0 + 5:y1 - 5, x0 + 5:x1 - 5]
    d = a < min(170, np.percentile(a, 90) * 0.68)
    if side:
        hh, ww = d.shape; yy, xx = np.mgrid[0:hh, 0:ww]; t = xx / ww + yy / hh - 1
        # 빗금 선만 지운다 — 줄마다 예상 자리 ±9 안의 가는 덩어리(5칸 이하)만(선에 걸친 화살표 머리는 남김)
        for yy0 in range(hh):
            xe = int(round(ww * (1 - yy0 / hh)))
            lo, hi = max(0, xe - 9), min(ww, xe + 10)
            seg = d[yy0, lo:hi]
            if not seg.any(): continue
            idx = np.flatnonzero(seg)
            runs = np.split(idx, np.flatnonzero(np.diff(idx) > 1) + 1)
            for rr in runs:
                if len(rr) <= 5: d[yy0, lo + rr[0]:lo + rr[-1] + 1] = False
        side_of = lambda x, y: 'ul' if x / ww + y / hh < 1 else 'lr'
    import cv2
    u = d.astype(np.uint8)       # 끊긴 선(점선 몸통)을 잇는다 — 9칸 이하 틈만(머리와 몸통 틈은 14칸 넘음)
    u = cv2.morphologyEx(u, cv2.MORPH_CLOSE, np.ones((9, 1), np.uint8)) | cv2.morphologyEx(u, cv2.MORPH_CLOSE, np.ones((1, 9), np.uint8))
    heads = []; shafts = []; diags = []
    for c in comps(u > 0):
        cx0, cy0, cx1, cy1, n, sl, k, lab = c
        w, h = cx1 - cx0, cy1 - cy0
        m = lab[sl] == k
        if 8 <= w <= 32 and 8 <= h <= 32 and n >= 0.4 * w * h:
            t = tip(m)
            if t: heads.append(((cx0, cy0, cx1, cy1), t)); continue
        if max(w, h) >= 30:
            # 몸통 끝에 붙어 그려진 머리(채운 삼각형) — 떼어 머리로
            mm = m & d[sl]
            sol = MV.solid(mm, 4); cut = False
            for b in comps(sol):
                bx0, by0, bx1, by1 = max(0, b[0] - 5), max(0, b[1] - 5), min(w, b[2] + 5), min(h, b[3] + 5)
                reg = mm[by0:by1, bx0:bx1]; ys, xs = np.nonzero(reg)
                hm = reg[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
                if not (7 <= hm.shape[0] <= 34 and 7 <= hm.shape[1] <= 34): continue
                t = tip(hm)
                if not t: continue
                # 뾰족한 끝이 덩어리의 맨 끝이어야(글자 속 굵은 획은 아님) · 뒤로 가는 선이 이어져야
                ex0, ey0 = bx0 + xs.min(), by0 + ys.min(); ex1, ey1 = ex0 + hm.shape[1], ey0 + hm.shape[0]
                if {'N': ey0 > 3, 'S': ey1 < h - 3, 'W': ex0 > 3, 'E': ex1 < w - 3}[t]: continue
                cxm, cym = (ex0 + ex1) // 2, (ey0 + ey1) // 2
                if t in 'NS':
                    yb = ey1 + 4 if t == 'N' else ey0 - 19
                    strip = mm[max(0, yb):max(0, yb + 15), max(0, cxm - 4):cxm + 5]
                    ok = strip.shape[0] >= 12 and all(r.sum() <= 5 for r in strip) and sum(1 <= r.sum() for r in strip) >= 7
                else:
                    xb = ex1 + 4 if t == 'W' else ex0 - 19
                    strip = mm[max(0, cym - 4):cym + 5, max(0, xb):max(0, xb + 15)]
                    ok = strip.shape[1] >= 12 and all(cl.sum() <= 5 for cl in strip.T) and sum(1 <= cl.sum() for cl in strip.T) >= 7
                if not ok: continue
                hx0, hy0 = cx0 + bx0 + xs.min(), cy0 + by0 + ys.min()
                heads.append(((hx0, hy0, hx0 + hm.shape[1], hy0 + hm.shape[0]), t))
                lab[cy0 + by0:cy0 + by1, cx0 + bx0:cx0 + bx1][reg] = 0; cut = True
            if cut:
                m = lab[sl] == k; ys, xs = np.nonzero(m)
                if len(xs) == 0: continue
                c = (cx0 + xs.min(), cy0 + ys.min(), cx0 + xs.max() + 1, cy0 + ys.max() + 1, int(m.sum()), (slice(cy0 + ys.min(), cy0 + ys.max() + 1), slice(cx0 + xs.min(), cx0 + xs.max() + 1)), k, lab)
                cx0, cy0, cx1, cy1, n = c[:5]; w, h = cx1 - cx0, cy1 - cy0
                if max(w, h) < 30: continue
            if min(w, h) <= 8 or n <= 0.35 * w * h: shafts.append(c)
        if w >= 15 and h >= 15:
            ys9, xs9 = np.nonzero(lab[sl] == k)
            if len(xs9) > 20:
                cr = np.corrcoef(xs9, ys9)[0, 1]
                if abs(cr) > 0.93: diags.append((cx0, cy0, cx1, cy1))
    used = {}
    mv = set(); unk = []; ped = 0; rt = 0; axes = set()
    for hc, t in heads:
        hx = (hc[0] + hc[2]) / 2; hy = (hc[1] + hc[3]) / 2
        dx, dy = {'S': (0, 1), 'N': (0, -1), 'E': (1, 0), 'W': (-1, 0)}[t]
        best = None
        for si, sc in enumerate(shafts):
            ys, xs = np.nonzero(sc[7][sc[5]] == sc[6]); xs = xs + sc[0]; ys = ys + sc[1]
            dd = np.hypot(xs - hx, ys - hy); i = int(dd.argmin())
            px, py = xs[i], ys[i]
            # 몸통 끝이 머리 뒤쪽에 있어야
            back = (hx - px) * dx + (hy - py) * dy
            sd = abs((hx - px) * dy - (hy - py) * dx)
            if dd[i] < 40 and back > -3 and sd < 8 and (best is None or dd[i] < best[0]): best = (dd[i], si, px, py, xs, ys)
        if side and side_of(hx, hy) != side: continue
        if best is None:
            if diag_near(diags, hx, hy): ped += 1; continue      # 비스듬한 화살표(보행 대각·비스듬한 길) 머리 — 싣지 않는 것
            unk.append(('머리만', t, int(hx), int(hy))); continue
        used.setdefault(best[1], []).append((t, hx, hy, best))
    for si, L in used.items():
        if len(L) >= 2: ped += 1; axes.add('h' if L[0][0] in 'EW' else 'v'); continue      # 한 몸통에 머리 둘 = 보행(치수선 ◄─►)
        t, hx, hy, best = L[0]
        _, si, px, py, xs, ys = best
        far = np.hypot(xs - px, ys - py); j = int(far.argmax()); fx, fy = xs[j], ys[j]
        sc = shafts[si]; w, h = sc[2] - sc[0], sc[3] - sc[1]
        if min(w, h) <= 8:
            mv.add(('ST', t)); continue
        # ㄱ자: 모서리 = 두 끝이 아닌 bbox 꼭짓점 중 잉크가 있는 곳
        corners = [(sc[0], sc[1]), (sc[2] - 1, sc[1]), (sc[0], sc[3] - 1), (sc[2] - 1, sc[3] - 1)]
        cand = [cc for cc in corners if np.min(np.hypot(xs - cc[0], ys - cc[1])) < 5 and min(np.hypot(cc[0] - px, cc[1] - py), np.hypot(cc[0] - fx, cc[1] - fy)) > 18]
        if len(cand) != 1: unk.append(('몸통 모양', t, int(hx), int(hy))); continue
        cx, cy = cand[0]
        if np.mean((np.abs(xs - cx) <= 5) | (np.abs(ys - cy) <= 5)) < 0.97: unk.append(('ㄱ자 아님', t, int(hx), int(hy))); continue
        vx, vy = cx - fx, cy - fy
        din = ('E' if vx > 0 else 'W') if abs(vx) > abs(vy) else ('S' if vy > 0 else 'N')
        mv.add((din, t))
    # 짝 없는 머리: 같은 축에서 마주 보는 머리가 있으면 보행 치수선(◄ 16m ►) · 아니면 외톨이(놓친 화살표일 수 있음)
    lone = [x for x in unk if x[0] == '머리만']; unk = [x for x in unk if x[0] != '머리만']
    opp = {'N': 'S', 'S': 'N', 'E': 'W', 'W': 'E'}
    for x in lone:
        _, t, hx, hy = x
        ok = any(y is not x and y[1] == opp[t] and ((t in 'EW' and abs(y[3] - hy) <= 6 and (y[2] - hx) * (1 if t == 'W' else -1) > 0) or (t in 'NS' and abs(y[2] - hx) <= 6 and (y[3] - hy) * (1 if t == 'N' else -1) > 0)) and abs(y[2] - hx) + abs(y[3] - hy) < 220 for y in lone)
        if ok: ped += 1; axes.add('h' if t in 'EW' else 'v')
        else: unk.append(('외톨이 머리', t, hx, hy))
    out = set()
    for din, t in mv:
        if din == 'ST': out.add(STRAIGHT[t])
        elif din == t: out.add(STRAIGHT[t])
        elif (din, t) in LEFT: out.add(LEFT[(din, t)])
        elif (din, t) in RIGHT: rt += 1
        else: unk.append(('유턴?', din, t))
    # 차로를 가로지르는 보행과 같은 칸 = 「보행 뒤 차량」일 수 있다(녹색 시작이 현시 시작과 다름) → 확인 필요
    if out and (('h' in axes and out & {4, 8}) or ('v' in axes and out & {2, 6}) or (axes and out & {1, 3, 5, 7})):
        unk.append(('보행과 같은 칸',))
    return out, unk, ped, rt


def grid(g, L):
    """머리글 칸(1현시…) → 열 경계 · 그 아래 그림 칸 덩어리"""
    ytod = min(r[0][1] for t in L['tod'] for r in t['cols'])
    H, W = g.shape
    cc = [c for c in C.components(g > 150) if c[3] < ytod and c[0] > W * 0.3 and c[4] > 0.4 * (c[2] - c[0]) * (c[3] - c[1])]
    hd = [c for c in cc if 22 < c[3] - c[1] < 75 and 150 < c[2] - c[0] < 330]
    rows = collections.defaultdict(list)
    for c in hd: rows[round(c[1] / 12)].append(c)
    best = max(rows.values(), key=lambda r: (len(r), -r[0][1]), default=None)
    if not best or len(best) < 4: return None, None
    best.sort(); hb = max(c[3] for c in best)
    xs = [(c[0], c[2]) for c in best]
    cand = [c[:4] for c in cc if c[1] >= hb - 4 and c[0] >= xs[0][0] - 6 and c[2] <= xs[-1][1] + 6 and c[3] - c[1] > 50 and c[2] - c[0] > 60]
    body = [c for c in cand if c[1] <= hb + 8]
    while True:      # 머리글 바로 밑에서 시작해 위아래로 맞붙은 칸만(아래 「주현시」 표는 떨어져 있다)
        more = [c for c in cand if c not in body and any(abs(c[1] - b[3]) <= 8 and min(c[2], b[2]) - max(c[0], b[0]) > 20 for b in body)]
        if not more: break
        body += more
    return xs, body


def read_sheet(base, nc=None):
    """→ 지점 줄 목록(위 → 아래 · 빗금 칸은 위왼쪽이 먼저) · 줄마다 열(현시) 칸 (mv, unk, ped, rt)"""
    g = G.load(os.path.join(KB, 'png_sb', base + '.png')); L, err = G.sheets(g)
    xs, body = grid(g, L)
    if not xs: return None
    nc = min(nc or len(xs), len(xs))
    span = lambda b: [j for j, (a, z) in enumerate(xs) if min(b[2], z) - max(b[0], a) > 0.5 * (z - a)]
    # 빗금 짝: bbox 가 거의 같은 두 덩어리 → 하나로 · 표시
    regs = []   # (열 목록, y0, y1, box, side)
    seen = set()
    for i, b in enumerate(body):
        if i in seen: continue
        tw = [k for k, c in enumerate(body) if k != i and all(abs(c[t] - b[t]) <= 6 for t in range(4))]
        grp = [b] + [body[k] for k in tw]; bb = (min(c[0] for c in grp), min(c[1] for c in grp), max(c[2] for c in grp), max(c[3] for c in grp))
        seen.update(tw)
        if tw or MV.slashed(g[bb[1] + 4:bb[3] - 4, bb[0] + 4:bb[2] - 4]):
            regs.append((span(bb), bb[1], (bb[1] + bb[3]) // 2, bb, 'ul')); regs.append((span(bb), (bb[1] + bb[3]) // 2, bb[3], bb, 'lr'))
            continue
        ss = dotted_rows(g, [bb])
        sp = span(bb)
        for y0, y1 in zip([bb[1]] + ss, ss + [bb[3]]):
            groups = [[sp[0]]] if sp else []
            for j in sp[1:]:
                xa, xb = xs[j - 1][1] - 3, xs[j][0] + 3
                strip = g[y0 + 6:y1 - 6, xa:xb] < 150
                if strip.size and strip.any(axis=1).mean() > 0.9: groups.append([j])     # 세로 실선 = 따로인 칸
                else: groups[-1].append(j)
            for gr in groups:
                bx0 = max(bb[0], xs[gr[0]][0]); bx1 = min(bb[2], xs[gr[-1]][1])
                regs.append((gr, y0, y1, (bx0, y0, bx1, y1), None))
    # 줄 띠: 현시 열에서 칸 수가 가장 많은 열의 칸 경계
    per = [[r for r in regs if j in r[0]] for j in range(nc)]
    n = max((len(p) for p in per), default=0)
    if n == 0: return None
    ref = next(p for p in per if len(p) == n)
    bands = sorted(((r[1] + r[2]) / 2) for r in ref)
    out = [[None] * len(xs) for _ in range(n)]
    for r in regs:
        cov = [k for k, yc in enumerate(bands) if r[1] - 3 <= yc <= r[2] + 3]
        if r[4]:   # 빗금: 위왼쪽 = 위 줄, 아래오른쪽 = 아래 줄 (두 줄일 때만)
            cov = ([0] if r[4] == 'ul' else [1]) if n == 2 else []
        val = read_cell(g, r[3], r[4]) if cov else None
        if val is not None and not r[4] and len(cov) == 1:
            bx = r[3]
            if MV.slashed(g[bx[1] + 4:bx[3] - 4, bx[0] + 4:bx[2] - 4]):     # 줄 안 빗금 = 보행 뒤 차량(현시 시작과 녹색 시작이 다름)
                val = (val[0], list(val[1]) + [('보행 뒤 차량(빗금)',)], val[2], val[3])
        for j in r[0]:
            if len(cov) == 1: out[cov[0]][j] = val
            elif len(cov) > 1:
                for k in cov: out[k][j] = val if not val[0] and not val[1] else (set(), ['여러 줄에 걸친 칸'], 0, 0)
    for k in range(n):
        for j in range(len(xs)):
            if out[k][j] is None: out[k][j] = (set(), ['칸 없음'] if j < nc else [], 0, 0)
    labs = [None] * n
    for j in range(len(xs)):      # 이름표는 한 열에 모여 있다 — 왼쪽부터 처음 글자가 나오는 열 하나만
        got = [None] * n
        for r in regs:
            if r[4] or r[0] != [j]: continue
            for k, yc in enumerate(bands):
                if not (r[1] - 3 <= yc <= r[2] + 3) or got[k]: continue
                rb = sorted(ref, key=lambda q: q[1])[k]
                got[k] = letter(g, (r[3][0], max(r[1], rb[1]), r[3][2], min(r[2], rb[2])))
        if any(got): labs = got; break
    tags = [x[1] if x else None for x in labs]; labs = [x[0] if x else None for x in labs]
    return out, labs, tags


def letter(g, box):
    """줄 이름표 「A(sub)」의 첫 글자 → 'A'…'E' | None (구멍 수 · 모양)"""
    import cv2
    x0, y0, x1, y1 = box
    a = g[y0 + 5:y1 - 5, x0 + 5:x1 - 5]
    d = (a < min(170, np.percentile(a, 90) * 0.68)).astype(np.uint8)
    cs = [c for c in comps(d > 0) if 14 <= c[3] - c[1] <= 50 and 6 <= c[2] - c[0] <= 45]
    if not cs: return None
    # 「(」 앞 글자: 같은 줄에서 「(」 를 찾는다 — 가장 왼쪽 큰 글자가 지점 글자
    cs.sort(key=lambda c: c[0])
    for ci, c in enumerate(cs):
        m = (c[7][c[5]] == c[6]).astype(np.uint8)
        h, w = m.shape
        if w < 0.45 * h: continue          # 「(」·「I」
        # 바로 오른쪽에 「(」(가늘고 키 큰 글자)가 있어야 이름표 — 참고란 글 「B지점」 등은 아님
        nx = [e for e in cs[ci + 1:] if 0 <= e[0] - c[2] <= 14 and abs((e[1] + e[3]) / 2 - (c[1] + c[3]) / 2) < h * 0.5]
        if not nx or not ((nx[0][2] - nx[0][0]) < 0.45 * (nx[0][3] - nx[0][1]) and nx[0][3] - nx[0][1] >= 0.95 * h): continue
        cnt, hier = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
        holes = sum(1 for i in range(len(cnt)) if hier[0][i][3] >= 0 and cv2.contourArea(cnt[i]) > 6)
        top = m[:max(2, h // 5)].sum(axis=0); left = m[:, :max(2, w // 4)].sum(axis=1)
        bot = m[h - max(2, h // 6):].any(axis=0)
        bot_runs = len(np.flatnonzero(np.diff(np.concatenate([[0], bot.astype(np.int8), [0]])) == 1))
        tag = None     # 「(」 와 「)」 사이 너비 — main(넉 자)·sub(석 자)
        par = [e for e in cs[ci + 1:] if (e[2] - e[0]) < 0.45 * (e[3] - e[1]) and e[3] - e[1] >= 0.95 * h and abs((e[1] + e[3]) / 2 - (c[1] + c[3]) / 2) < h * 0.5]
        if len(par) >= 2:
            wd = (par[1][0] - par[0][2]) / h
            tag = 'main' if wd > 3.0 else 'sub' if wd < 2.85 else None
        if holes == 2 and bot_runs == 1: return ('B', tag)
        if holes == 1:
            if (top > 0).sum() < 0.5 * w and bot_runs == 2: return ('A', tag)
            if (left > 0).mean() > 0.9 and bot_runs == 1 and (top > 0).sum() > 0.6 * w: return ('D', tag)
            return None
        if holes == 0:
            if (left > 0).mean() > 0.6 and m[h // 2, w // 2:].sum() == 0 and bot_runs == 1: return ('C', tag)
            return None
    return None


def site_letters(base):
    """위치도 칸 안의 지점 글자(A·B·C·D) 자리 → {글자: (x, y)} (같은 글자가 둘이면 뺌)"""
    import cv2
    g = G.load(os.path.join(KB, 'png_sb', base + '.png')); L, err = G.sheets(g)
    xs, body = grid(g, L)
    if not xs: return {}
    H, W = g.shape
    hd_top = min(b[1] for b in body) - 60
    cc = [c for c in C.components(g > 150) if c[2] <= xs[0][0] + 8 and c[0] < xs[0][0] - 200 and c[1] < hd_top + 120 and c[3] - c[1] > 300 and c[2] - c[0] > 300]
    if not cc: return {}
    x0, y0, x1, y1 = max(cc, key=lambda c: (c[2] - c[0]) * (c[3] - c[1]))[:4]
    a = g[y0 + 3:y1 - 3, x0 + 3:x1 - 3]
    d = (a < min(170, np.percentile(a, 90) * 0.68)).astype(np.uint8)
    cs = comps(d > 0)
    gl = [c for c in cs if 18 <= c[3] - c[1] <= 40 and 10 <= c[2] - c[0] <= 36]
    found = collections.defaultdict(list)
    for c in gl:
        h = c[3] - c[1]
        # 홀로 선 글자: 좌우 1.2 글자 폭 안에 다른 글자 덩어리가 없어야(한글 낱말 속 획이 아님)
        near = [e for e in cs if e is not c and e[4] > 15 and abs((e[1] + e[3]) / 2 - (c[1] + c[3]) / 2) < h and (0 <= e[0] - c[2] < 1.2 * h or 0 <= c[0] - e[2] < 1.2 * h)]
        if near: continue
        m = (c[7][c[5]] == c[6]).astype(np.uint8); hh, ww = m.shape
        if ww < 0.45 * hh: continue
        cnt, hier = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
        holes = sum(1 for i in range(len(cnt)) if hier[0][i][3] >= 0 and cv2.contourArea(cnt[i]) > 6)
        top = m[:max(2, hh // 5)].sum(axis=0); left = m[:, :max(2, ww // 4)].sum(axis=1)
        bot = m[hh - max(2, hh // 6):].any(axis=0)
        br = len(np.flatnonzero(np.diff(np.concatenate([[0], bot.astype(np.int8), [0]])) == 1))
        L9 = None
        if holes == 2 and br == 1: L9 = 'B'
        elif holes == 1 and (top > 0).sum() < 0.5 * ww and br == 2: L9 = 'A'
        elif holes == 1 and (left > 0).mean() > 0.9 and br == 1 and (top > 0).sum() > 0.6 * ww: L9 = 'D'
        elif holes == 0 and (left > 0).mean() > 0.6 and m[hh // 2, ww // 2:].sum() == 0 and br == 1: L9 = 'C'
        if L9: found[L9].append(((c[0] + c[2]) / 2 + x0, (c[1] + c[3]) / 2 + y0))
    return {k: v[0] for k, v in found.items() if len(v) == 1}


def ang(a, b):
    d = abs(a - b) % 360
    return min(d, 360 - d)


def assign(kids, KID, sites, mainL, par):
    """위치도 글자 자리 ↔ 연등 좌표 방향 → {번호: 글자} (확실한 것만 · 두 연등이 한 글자면 모두 뺌)"""
    if mainL not in sites: return {}
    mx, my = sites[mainL]
    subs = {k: math.degrees(math.atan2(-(v[1] - my), v[0] - mx)) for k, v in sites.items() if k != mainL}
    res = {}
    for k in kids:
        q = KID[k]
        e = (q[4] - par['lon']) * 88400; n = (q[3] - par['lat']) * 111000
        if math.hypot(e, n) < 15: continue
        b = math.degrees(math.atan2(n, e))
        sc = sorted((ang(b, a), L) for L, a in subs.items())
        if not sc or sc[0][0] > 40 or (len(sc) > 1 and sc[1][0] - sc[0][0] < 30): continue
        res[k] = sc[0][1]
    if len(set(res.values())) != len(res): return {}
    return res


BAD = lambda u: [x for x in u if (x[0] if isinstance(x, (list, tuple)) else x) != '머리만']


def job(a):
    base, nc, site = a
    try:
        rows, labs, tags = read_sheet(base, nc)
        r = {'labs': labs, 'tags': tags, 'rows': [[(sorted(m), [x[0] if isinstance(x, tuple) else x for x in u]) for m, u, p, q in row] for row in rows]}
        if site: r['site'] = site_letters(base)
        return base, r
    except Exception as e:
        return base, {'err': repr(e)}


def main_hit(o, v):
    nc = v['nc']; main = [sorted(set(v['g'][0][j]) | set(v['g'][1][j])) for j in range(nc)]
    hit = [i for i, row in enumerate(o['rows']) if [c[0] for c in row[:nc]] == main and not any(BAD(c[1]) for c in row[:nc])]
    tags = o.get('tags') or []
    if hit and 'main' in tags:
        if tags.count('main') != 1 or tags.index('main') not in hit: return None, '「(main)」 줄이 번호표와 다름'
        hit = [tags.index('main')]
    return (hit, '') if hit else (None, 'main 줄이 번호표와 다름')


RAW = os.path.join(KB, 'raw')
PED_CAR = re.compile(r'(보행|횡단|BP\d|녹\d+\+?점\d).{0,25}(후|뒤|이후|다음)\s*(차량|차신호|직진|좌회전|녹색)')


def ped_then_car(base):
    """참고란 글자 인식에 「보행 … 후 차량(신호 표출)」 — 그 장의 어느 지점이 보행 뒤에 차량 녹색(현시 시작보다 늦음) · 독립 검수 2026-12-08(빗금 없이 글로만 적힌 장)"""
    t = ''
    for s9 in ('3', '4'):
        f = os.path.join(RAW, '%s.ko.s%s.json' % (base, s9))
        if not os.path.exists(f): continue
        j = json.load(open(f, encoding='utf-8-sig')); pg = j[0] if isinstance(j, list) else j
        t += ''.join(w[0] for w in sorted(pg['words'], key=lambda w: (w[2] // 30, w[1]))) + '|'
    m = PED_CAR.search(t)
    return m.group(0) if m else ''


def skip_set():
    s = open(os.path.join(HERE, 'tgis-sig-bake.py'), encoding='utf-8').read(); out = set()
    for m in re.finditer(r"AUTOKPH_SKIP (?:\|)?= set\('([^']*)'", s): out |= set(m.group(1).split())
    return out


def run():
    D = json.load(open(PLAN, encoding='utf-8'))
    mg = json.load(open(os.path.join(KB, 'mv_grid.json'), encoding='utf-8'))['sheets']
    items = D['items']; KID = {str(q[0]): q for q in D['kids']}
    HAND = {q[0] for L in MV.KIDS.values() for q in L} - MV.KIDAUTO     # 손 판독만(앞서 기계로 읽어 붙인 것은 다시 읽는다)
    SKIP = skip_set()
    par = {}; pit = {}; st = collections.Counter()
    for q in D['kids']:
        k = str(q[0])
        if k in HAND: continue
        L = sorted(((math.hypot((x['lat'] - q[3]) * 111000, (x['lon'] - q[4]) * 88400), x) for x in items if str(x['no']) == str(q[5])), key=lambda z: z[0])
        if not L or L[0][0] > 1500: st['부모 없음'] += 1; continue
        x = L[0][1]
        B = [b for b in mg if b.startswith('tg%s_%s_' % (x['c'], x.get('filed')))]
        if len(B) != 1: st['부모 장 못 찾음'] += 1; continue
        par[k] = B[0]; pit[k] = x
    bykid = collections.defaultdict(list)
    for k, b in par.items(): bykid[b].append(k)
    jobs = sorted({(b, mg[b]['nc'], True) for b in par.values() if 'bad' not in mg[b] and 'cut' not in mg[b]})
    with ProcessPoolExecutor(6) as ex: R = dict(ex.map(job, jobs, chunksize=4))
    acc = {}
    for k, b in sorted(par.items()):
        v = mg[b]; o = R.get(b); x = pit[k]
        if k in SKIP: st['AUTOKPH_SKIP'] += 1; continue
        if 'bad' in v: st['부모 번호표 없음'] += 1; continue
        if 'cut' in v: st['부모 쪼갬'] += 1; continue
        if x.get('alt') or x.get('sicha'): st['부모 시차'] += 1; continue
        if not o or 'err' in o: st['판독 오류'] += 1; continue
        if len(o['rows']) < 2: st['지점 줄 없음(한 줄)'] += 1; continue
        if ped_then_car(b): st['참고란 「보행 후 차량」'] += 1; continue
        hit, why = main_hit(o, v)
        if hit is None: st[why] += 1; continue
        labs = o['labs']; i = None; how = ''
        if len(o['rows']) == 2 and len(bykid[b]) == 1: i = 1 - hit[0] if len(hit) == 1 else 0; how = '두 줄'
        else:
            mainL = labs[hit[0]] if len(hit) == 1 else None
            if mainL and len([z for z in labs if z]) == len(set(z for z in labs if z)):
                a = assign(bykid[b], KID, o.get('site') or {}, mainL, x)
                if k in a and labs.count(a[k]) == 1: i = labs.index(a[k]); how = '위치도 ' + a[k]
        if i is None: st['어느 줄인지 모름'] += 1; continue
        row = o['rows'][i][:v['nc']]
        if any(BAD(c[1]) for c in row): st['연등 줄에 모르는 것(%s)' % '·'.join(sorted({(u[0] if isinstance(u, list) else u) for c in row for u in BAD(c[1])}))] += 1; continue
        acc[k] = {'base': b, 'p': str(KID[k][5]), 'pt': labs[i] or '?', 'cells': ' '.join(''.join(str(m) for m in sorted(c[0])) or '-' for c in row), 'how': how}
        st['받음 · ' + how.split()[0]] += 1
    for k9, v9 in sorted(st.items(), key=lambda z: -z[1]): print('%5d %s' % (v9, k9))
    json.dump({'made_by': 'tools/signal/tgis-kid-read.py', 'kids': acc}, open(OUT, 'w', encoding='utf-8', newline=''), ensure_ascii=False, indent=0)
    print('받음', len(acc), '→', OUT)


def check():
    """손 판독(KIDS · 쪼갬 없는 줄) 대조"""
    mg = json.load(open(os.path.join(KB, 'mv_grid.json'), encoding='utf-8'))['sheets']
    jobs = sorted({(b, mg[b]['nc'], False) for b, L in MV.KIDS.items() if any(q[0] not in MV.KIDAUTO for q in L) and b in mg and 'bad' not in mg[b] and 'cut' not in mg[b]})
    with ProcessPoolExecutor(6) as ex: R = dict(ex.map(job, jobs, chunksize=4))
    st = collections.Counter(); n_of = collections.Counter(b for b, L in MV.KIDS.items() for q in L if q[0] not in MV.KIDAUTO)
    for b, L in MV.KIDS.items():
        for q in L:
            if q[0] in MV.KIDAUTO: continue
            cut = bool(q[3]) or len(q) > 4
            o = R.get(b)
            if not o or 'err' in o: st['안 받음(판독 없음)'] += 1; continue
            hit, why = main_hit(o, mg[b])
            if hit is None: st['안 받음'] += 1; continue
            labs = o['labs']
            if q[1] in labs and labs.count(q[1]) == 1: i = labs.index(q[1])
            elif len(o['rows']) == 2 and n_of[b] == 1: i = 1 - hit[0] if len(hit) == 1 else 0
            else: st['안 받음'] += 1; continue
            row = o['rows'][i][:mg[b]['nc']]
            if any(BAD(c[1]) for c in row): st['안 받음'] += 1; continue
            got = [sorted(c[0]) for c in row]; want = MV.kcells(q[2], len(got))
            if cut: st['쪼갬 정답인데 받음(!)'] += 1; print('쪼갬', q[0], b, q[2], got); continue
            ok = got == [sorted(c) for c in want]
            st['받음 · 같음' if ok else '받음 · 다름'] += 1
            if not ok: print('다름', q[0], b, q[1], q[2], got)
    print(sorted(st.items()))


if __name__ == '__main__':
    check() if '--check' in sys.argv else run()
