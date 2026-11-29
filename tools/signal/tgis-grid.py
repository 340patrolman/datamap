# -*- coding: utf-8 -*-
# 🚦 T-GIS 신호현시도 칸 읽기 — 표의 칸(tgis_cells)을 찾고 글자를 「두 번 읽어 확인한 장」에서 배운 본으로 맞춰 읽는다(글자 인식 서비스·토큰 안 씀)
#   py -3.12 -X utf8 tools/signal/tgis-grid.py train                       확인된 판독(ab_*_ok · A_*.json)에서 본 만들기
#   py -3.12 -X utf8 tools/signal/tgis-grid.py test  [n]                    확인된 판독 중 일부를 빼고 배워 그것을 읽어 맞힘률(칸·장)
#   py -3.12 -X utf8 tools/signal/tgis-grid.py read <png 폴더> <목록 tsv(pdf\tbase\tpng)> <결과 폴더>
# 검산: 패턴마다 현시 합 = 주기(A·B 링) · TOD 줄의 주기 = 그 패턴 주기. 하나라도 안 맞으면 bad 에 적고 자동으로 싣지 않는다
import sys, os, json, glob, re, random
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tgis_cells as C

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KB = os.path.join(os.path.dirname(ROOT), '07_API키', '신호앱', 'tgis_read')
TPL = os.path.join(KB, 'grid_templates.npz')
W0 = 2382         # 그림 가로(배율 4) — 낮추면 가는 글꼴의 글자가 붙거나 갈라짐
FH, FW = 20, 14
LW = 190
TH = 190          # 글자로 보는 밝기의 위 한계(가는 글꼴의 0 이 둘로 갈라지지 않게)
TR = 0.68         # 칸 바탕 밝기의 이 비율보다 어두우면 글자
MG, AW, SW, SD = 0.75, 0.3, 0.8, 0.58   # 갈라진 글자 합치기·붙은 글자 가르기
RULE = 37         # 이보다 긴 가로 줄은 글자가 아님(밑줄)


def load(png):
    im = Image.open(png).convert('L')
    if abs(im.size[0] - W0) > 4: im = im.resize((W0, round(im.size[1] * W0 / im.size[0])), Image.LANCZOS)
    return np.array(im)


def cell_lines(g, box, inset=3, th=None):
    x0, y0, x1, y1 = box
    a = g[y0 + inset:y1 - inset, x0 + inset:x1 - inset]
    if a.size == 0: return []
    th = th or min(TH, int(np.percentile(a, 80)) * TR)      # 바탕이 회색인 칸(바뀐 값 표시)도 글자만
    d = a < th
    for y in np.flatnonzero(d.sum(axis=1) > RULE):          # 밑줄·가로선(글자 획보다 긴 가로 줄)
        e = np.diff(np.concatenate([[0], d[y].astype(np.int8), [0]]))
        for p, q in zip(np.flatnonzero(e == 1), np.flatnonzero(e == -1)):
            if q - p > RULE: d[y, p:q] = False
    d[:, d.mean(axis=0) > 0.92] = False
    rows = d.any(axis=1)
    out = []; i = 0; n = len(rows)
    while i < n:
        if rows[i]:
            j = i
            while j < n and rows[j]: j += 1
            if j - i >= 12: out.append(d[i:j])
            i = j
        else: i += 1
    return out


def glyphs(line):
    h = line.shape[0]
    cols = line.any(axis=0)
    segs = []; i = 0; n = len(cols)
    while i < n:
        if cols[i]:
            j = i
            while j < n and cols[j]: j += 1
            segs.append((i, j)); i = j
        else: i += 1
    def arc(a, b):      # 가늘고 위아래로 이어진 획(둘로 갈라진 0 의 한쪽) — 「:」 점은 아님
        r = line[:, a:b].any(axis=1); ys = np.flatnonzero(r)
        return b - a <= AW * h and len(ys) >= 0.55 * h and ys[-1] - ys[0] + 1 - len(ys) <= 2
    i = 0
    while i + 1 < len(segs):
        (a, b), (c, d) = segs[i], segs[i + 1]
        if d - a <= MG * h and arc(a, b) and arc(c, d): segs[i:i + 2] = [(a, d)]
        i += 1
    dens = line.sum(axis=0)
    out = []
    for a, b in segs:
        w = b - a
        k = 1
        if w > SW * h: k = max(2, int(round(w / (SD * h))))
        cut = [a]
        for q in range(1, k):                      # 붙은 글자는 고르게 나눈 자리 둘레에서 가장 옅은 세로줄에서 자름
            m = a + w * q // k; lo, hi = max(cut[-1] + 3, m - 3), min(b - 3, m + 4)
            cut.append(lo + int(dens[lo:hi].argmin()) if hi > lo else m)
        cut.append(b)
        for s, e in zip(cut, cut[1:]):
            if line[:, s:e].any(): out.append(feat(line[:, s:e]))
    return out


def feat(sub):
    """글자 한 조각 → 본과 맞대는 벡터(줄 높이에 맞춘 모양 + 가로 비)"""
    h = sub.shape[0]
    xs = np.flatnonzero(sub.any(axis=0)); sub = sub[:, xs[0]:xs[-1] + 1]
    cw = max(sub.shape[1], int(round(h * 0.62)))
    can = np.zeros((h, cw), np.uint8); off = (cw - sub.shape[1]) // 2; can[:, off:off + sub.shape[1]] = sub * 255
    f = np.asarray(Image.fromarray(can).resize((FW, FH), Image.BILINEAR), np.uint8)
    return np.concatenate([f.ravel(), [min(255, int(sub.shape[1] / h * 255))] * 6]).astype(np.uint8)


def label_img(g, box):
    x0, y0, x1, y1 = box
    a = g[y0 + 3:y1 - 3, x0 + 3:x1 - 3]
    d = (a < min(150, int(np.percentile(a, 80)) * TR)).astype(np.uint8)
    xs = np.flatnonzero(d.any(axis=0)); ys = np.flatnonzero(d.any(axis=1))
    if len(xs) == 0: return None
    d = d[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]
    w = max(1, round(d.shape[1] * 28 / d.shape[0]))
    r = np.asarray(Image.fromarray(d * 255).resize((w, 28), Image.BILINEAR), np.float32) / 255
    can = np.zeros((28, LW), np.float32)
    n = min(w, LW - 4); can[:, LW - 4 - n:LW - 4] = r[:, w - n:]
    return can.ravel()


def sheets(g):
    L, err = C.layout(g)
    return L, err


def truth_list():
    seen = {}
    for d in sorted(glob.glob(os.path.join(KB, 'ab_*_ok'))):
        for f in glob.glob(os.path.join(d, 'A_*.json')):
            a = json.load(open(f, encoding='utf-8'))
            png = os.path.join(KB, 'png_sb', a['file'] + '.png')
            if os.path.exists(png): seen[a['file']] = (png, a)
    return seen


def zfill_vals(v, n):
    v = list(v) + [0] * (n - len(v))
    return ':'.join('%02d' % x for x in v)


def collect(png, a):
    """(글자 벡터, 글자) 목록 · 머리 글 목록"""
    g = load(png); L, err = sheets(g)
    X = []; Y = []; H = []
    if not L: return X, Y, H, False
    def add(box, text, line=None):
        ls = cell_lines(g, box)
        if line is None:
            if len(ls) != 1: return
            gl = glyphs(ls[0])
        else:
            if len(ls) != 2: return
            gl = glyphs(ls[line])
        if len(gl) != len(text): return
        for v, ch in zip(gl, text): X.append(v); Y.append(ch)
    for k, t in enumerate(L['tod']):
        lab = (a.get('todLabel') or {}).get(str(k + 1))
        if t['label'] and lab is not None:
            li = label_img(g, t['label'])
            if li is not None: H.append((li, lab))
        rows = a['tod'].get(str(k + 1)) or []
        for i in range(min(16, len(rows))):
            hm, cyc, pat = rows[i]
            add(t['cols'][0][i], hm[:2] + ':' + hm[2:]); add(t['cols'][1][i], str(cyc)); add(t['cols'][2][i], str(pat))
    if L['sp'] and str(a.get('special')) == '4':
        for c in L['sp'][:15]: add(c, '4')
    P = a['pat']
    for h, half in enumerate(L['pat']):
        for i in range(8):
            n = str(h * 8 + i + 1)
            if n not in P: continue
            q = P[n]
            add(half['no'][i], n)
            if q.get('off') is not None: add(half['off'][i], str(q['off']))
            ls = cell_lines(g, half['val'][i])
            if len(ls) == 2:
                for li, key in ((0, 'a'), (1, 'b')):
                    gl = glyphs(ls[li])
                    for m in range(len(q[key]), 9):
                        t = zfill_vals(q[key], m)
                        if len(t) == len(gl):
                            for v, ch in zip(gl, t): X.append(v); Y.append(ch)
                            break
            yc = (half['val'][i][1] + half['val'][i][3]) / 2
            for c in half['cyc']:
                if c[1] <= yc <= c[3] and c[3] - c[1] >= 20:
                    add(c, str(q['c'])); break
    return X, Y, H, True


def build(files, truth):
    X = []; Y = []; H = []; ok = 0
    for f in files:
        x, y, h, good = collect(*truth[f]); ok += good
        X += x; Y += y; H += h
    X = np.array(X, np.uint8); Y = np.array(Y)
    # 겹치는 본 줄이기: 4단계로 거칠게 같은 것은 하나만
    key = {}
    for i in range(len(X)): key.setdefault((Y[i], (X[i] >> 6).tobytes()), i)
    idx = sorted(key.values())
    # 글자마다 많이 모인 것은 고르게 솎기
    by = {}
    for i in idx: by.setdefault(Y[i], []).append(i)
    keep = []
    for ch, L9 in by.items():
        random.seed(1); random.shuffle(L9); keep += L9[:1500]
    return X[keep], Y[keep], H, ok


class Reader:
    def __init__(self, X, Y, H):
        self.X = X.astype(np.float32); self.Y = Y; self.n = (self.X ** 2).sum(axis=1)
        self.H = np.array([h[0] for h in H], np.float32); self.HL = [h[1] for h in H]; self.memo = {}

    def near(self, gl):
        """[(글자, 거리)] — 같은 모양은 한 번만 셈"""
        keys = [g.tobytes() for g in gl]
        new = {k: g for k, g in zip(keys, gl) if k not in self.memo}
        if new:
            Q = np.array(list(new.values()), np.float32)
            d = (Q ** 2).sum(axis=1)[:, None] + self.n[None, :] - 2 * Q @ self.X.T
            for k, row in zip(new, d):
                i = int(row.argmin()); other = row[self.Y != self.Y[i]]; a9 = float(np.sqrt(max(row[i], 0) / self.X.shape[1]))
                self.memo[k] = (str(self.Y[i]), a9, float(np.sqrt(max(other.min(), 0) / self.X.shape[1])) - a9 if len(other) else 99.0)
        return [self.memo[k] for k in keys]

    def chars(self, gl):
        if not gl: return '', 0.0
        r = self.near(gl)
        self.margin = min(x[2] for x in r)
        return ''.join(x[0] for x in r), max(x[1] for x in r)

    def line(self, ln, fmt):
        """한 줄 읽기 — 먼저 틈으로 가른 대로, 모양이 안 맞으면 자를 자리를 여럿 두고 가장 잘 맞는 가르기를 찾음"""
        s, w = self.chars(glyphs(ln)); m = getattr(self, 'margin', 0) if s else 0
        if w <= GOOD and re.fullmatch(fmt, s): self.margin = m; return s, w
        s2, w2 = self.cutpath(ln)
        if re.fullmatch(fmt, s2) and (w2 < w or not re.fullmatch(fmt, s)): return s2, w2
        self.margin = m
        return s, w

    def cutpath(self, ln):
        h, W = ln.shape
        dens = ln.sum(axis=0); ink = dens > 0
        cuts = {0, W}
        for x in range(1, W):
            if ink[x] != ink[x - 1]: cuts.add(x)
            elif ink[x] and x + 1 < W and dens[x] <= 0.5 * h and dens[x] <= dens[x - 1] and dens[x] <= dens[x + 1]: cuts.add(x)
        cuts = sorted(cuts)
        edges = []; fs = []
        for i, a in enumerate(cuts):
            for j in range(i + 1, len(cuts)):
                b = cuts[j]
                if not ink[a:b].any(): edges.append((i, j, 0, None)); continue
                xs = np.flatnonzero(ink[a:b]); tw = xs[-1] - xs[0] + 1
                if tw > 0.85 * h: break
                if tw < 2: continue
                edges.append((i, j, tw, len(fs))); fs.append(feat(ln[:, a:b]))
        r = self.near(fs) if fs else []
        INF = 1e18; best = [INF] * len(cuts); back = [None] * len(cuts); best[0] = 0.0
        for i, j, tw, k in sorted(edges, key=lambda e: (e[1], e[0])):
            if best[i] >= INF: continue
            c = best[i] + (0 if k is None else r[k][1] ** 2 * tw)
            if c < best[j]: best[j] = c; back[j] = (i, k)
        j = len(cuts) - 1; out = []; worst = 0.0; low = 99.0
        if best[j] >= INF: return '', 999.0
        while j:
            i, k = back[j]
            if k is not None: out.append(r[k][0]); worst = max(worst, r[k][1]); low = min(low, r[k][2])
            j = i
        self.margin = low
        return ''.join(out[::-1]), worst

    def label(self, li):
        """오른쪽 끝(닫는 괄호)에 맞춘 그림 — 가로로 조금씩 밀어 가장 가까운 본. 다른 낱말 본과의 차이가 작으면 모름"""
        Q = li.reshape(28, LW)
        d = np.min([((self.H - np.roll(Q, k, axis=1).ravel()) ** 2).sum(axis=1) for k in range(-4, 5)], axis=0)
        i = int(d.argmin()); lb = self.HL[i]
        other = [d[j] for j in range(len(d)) if self.HL[j] != lb]
        gap = float(np.sqrt(min(other) / d.size) - np.sqrt(d[i] / d.size)) if other else 1.0
        dist = float(np.sqrt(d[i] / li.size))
        return lb, dist, float(np.sqrt(min(other) / li.size)) - dist if other else 1.0


GOOD = 45.0       # 이만큼 가까우면 틈으로 가른 대로 믿음
VAL = r'\d{2,3}(:\d{2,3})+'
LIM = 62.0        # 글자 거리 한계(0~255 눈금 RMS) — 넘으면 모르는 글자
LLIM = 0.24       # 머리 글 거리 한계
LGAP = 0.015      # 다음 낱말 본보다 이만큼은 가까워야 함


def read_sheet(R, png, base):
    g = load(png); L, err = sheets(g)
    out = {'tod': {k: [] for k in '1234'}, 'pat': {}, 'bad': [], 'file': base + '.pdf', 'day': None, 'no': None, 'labels': {}, 'special': {}, 'by': 'grid'}
    m = re.match(r'tg\d+_(\d{4})(\d{2})(\d{2})_', base)
    if m: out['day'] = '-'.join(m.groups())
    if not L: out['bad'].append('칸 못 찾음 ' + str(err)); return out
    worst = [0.0]
    def txt(box, line=None, fmt=r'\d+'):
        ls = cell_lines(g, box)
        if not ls: return ''
        if line is None:
            if len(ls) != 1: return None
            s, w = R.line(ls[0], fmt)
        else:
            if len(ls) != 2: return None
            s, w = R.line(ls[line], fmt)
        worst[0] = max(worst[0], w)
        return s
    P = {}; wrongno = []
    for h, half in enumerate(L['pat']):
        for i in range(8):
            n = h * 8 + i + 1
            no = txt(half['no'][i]); off = txt(half['off'][i]); a = txt(half['val'][i], 0, VAL); b = txt(half['val'][i], 1, VAL)
            if not a or not b: continue
            if no != str(n): wrongno.append('%d=%s' % (n, no))
            try: av = [int(v) for v in a.split(':')]; bv = [int(v) for v in b.split(':')]
            except ValueError: out['bad'].append('패턴 %d 현시값 %s/%s' % (n, a, b)); continue
            yc = (half['val'][i][1] + half['val'][i][3]) / 2; cyc = None
            for c in half['cyc']:
                if c[1] <= yc <= c[3] and c[3] - c[1] >= 20:
                    s = txt(c); cyc = int(s) if s and s.isdigit() else None; break
            while len(av) > 1 and av[-1] == 0: av.pop()
            while len(bv) > 1 and bv[-1] == 0: bv.pop()
            if cyc is None or not (sum(av) == sum(bv) == cyc): out['bad'].append('패턴 %d 합 %s/%s ≠ 주기 %s' % (n, sum(av), sum(bv), cyc)); continue
            P[str(n)] = {'c': cyc, 'off': int(off) if off and off.isdigit() else None, 'a': av, 'b': bv}
    out['pat'] = P
    if len(wrongno) > 2: out['bad'].append('패턴 번호 칸 어긋남 %s' % wrongno[:4])
    for k, t in enumerate(L['tod']):
        K = str(k + 1)
        if t['label']:
            li = label_img(g, t['label'])
            if li is not None:
                lb, dist, gap = R.label(li)
                if dist <= LLIM and gap >= LGAP: out['labels'][K] = [lb]
                else: out['bad'].append('TOD%s 머리 글 모름(%s %.2f 차이 %.3f)' % (K, lb, dist, gap))
        done = False
        for i in range(16):
            hm = txt(t['cols'][0][i], fmt=r'\d\d:\d\d'); cy = txt(t['cols'][1][i]); pt = txt(t['cols'][2][i])
            if hm == '' and cy == '' and pt == '': done = True; continue
            if done: out['bad'].append('TOD%s 빈 줄 뒤에 값' % K); break
            m = re.match(r'^(\d\d):(\d\d)$', hm or '')
            if not (m and cy and cy.isdigit() and pt and pt.isdigit()) or int(m.group(1)) > 24 or int(m.group(2)) > 59:
                out['bad'].append('TOD%s 줄 %d 「%s %s %s」' % (K, i + 1, hm, cy, pt)); continue
            row = [m.group(1) + m.group(2), int(cy), int(pt)]
            if out['tod'][K] and row[0] <= out['tod'][K][-1][0]: out['bad'].append('TOD%s 시각 차례' % K)
            q = P.get(pt)
            if not q or q['c'] != int(cy): out['bad'].append('TOD%s %s 주기 %s ≠ 패턴 %s' % (K, row[0], cy, pt))
            out['tod'][K].append(row)
    sp = {}
    if L['sp']:
        for c in L['sp'][:15]:
            s = txt(c)
            if s and s.isdigit(): sp[s] = sp.get(s, 0) + 1
    out['special'] = {k: v * 2 for k, v in sp.items()}
    if not any(out['tod'].values()): out['bad'].append('TOD 없음')
    for K in '1234':
        if out['tod'][K] and K not in out['labels']: out['bad'].append('TOD%s 머리 글 없음' % K)
    if worst[0] > LIM: out['bad'].append('흐린 글자(%.0f)' % worst[0])
    out['worst'] = round(worst[0], 1)
    return out


def main():
    cmd = sys.argv[1]
    if cmd in ('train', 'test'):
        T = truth_list(); files = sorted(T)
        print('확인된 장', len(files))
        if cmd == 'train':
            X, Y, H, ok = build(files, T)
            np.savez_compressed(TPL, X=X, Y=Y, H=np.array([h[0] for h in H], np.float32), HL=np.array([h[1] for h in H]))
            print('본', len(X), '머리 글', len(H), '칸 찾은 장', ok); return
        random.seed(7); sh = files[:]; random.shuffle(sh); n = int(sys.argv[2]) if len(sys.argv) > 2 else 60
        hold, rest = sh[:n], sh[n:]
        X, Y, H, ok = build(rest, T); R = Reader(X, Y, H)
        good = clean = wrong = 0; why = {}
        for f in hold:
            png, a = T[f]; o = read_sheet(R, png, f)
            if o['bad']:
                key = re.sub(r'[\d「」.:/ ]+', '', o['bad'][0])[:14]; why[key] = why.get(key, 0) + 1; continue
            clean += 1
            diff = []
            for k in '1234':
                if o['tod'][k] != (a['tod'].get(k) or []): diff.append('TOD' + k)
                lb = (a.get('todLabel') or {}).get(k)
                if o['tod'][k] and o['labels'].get(k, [None])[0] != lb: diff.append('라벨%s %s≠%s' % (k, o['labels'].get(k), lb))
            used = {str(r[2]) for L9 in o['tod'].values() for r in L9}
            for pn in used:
                q = a['pat'].get(pn); r = o['pat'].get(pn)
                if not q or not r or q['c'] != r['c'] or q['a'] != r['a'] or q['b'] != r['b'] or (q.get('off') is not None and q['off'] != r['off']): diff.append('P' + pn)
            if diff: wrong += 1; print('  다름', f, diff[:6])
            else: good += 1
        print('남긴 %d장 중 검산 통과 %d (정답과 같음 %d · 다름 %d) · 검산 걸림 %d' % (len(hold), clean, good, wrong, len(hold) - clean)); print(why)
        return
    if cmd == 'read':
        pngdir, lst, outdir = sys.argv[2], sys.argv[3], sys.argv[4]
        z = np.load(TPL, allow_pickle=False); R = Reader(z['X'], z['Y'], list(zip(z['H'], [str(s) for s in z['HL']])))
        os.makedirs(outdir, exist_ok=True)
        ok = tot = 0
        for line in open(lst, encoding='utf-8'):
            p = line.rstrip('\n').split('\t')
            if len(p) < 3 or not os.path.exists(p[2]): continue
            base = os.path.basename(p[0])[:-4]; tot += 1
            try: o = read_sheet(R, p[2], base)
            except Exception as e: o = {'bad': ['읽기 오류 %s' % e], 'tod': {}, 'pat': {}, 'file': base + '.pdf'}
            json.dump(o, open(os.path.join(outdir, base + '.json'), 'w', encoding='utf-8'), ensure_ascii=False)
            if not o['bad']: ok += 1
        print('검산 통과 %d / %d' % (ok, tot))


if __name__ == '__main__':
    main()
