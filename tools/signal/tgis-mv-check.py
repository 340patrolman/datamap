# -*- coding: utf-8 -*-
# 🚦 T-GIS 방향 번호표(items[].mv)를 서울시 실측(T-Data · data/sigdir-seoul.json)과 맞대 본다 — 2026-12-07 소유자 「보라색으로 된 부분들 정상적으로 작동되게」
#   지도(js/map2d.js)의 셈을 그대로 옮겼다: tgisSplit · tgisMvRows · tgisMainFirst · tgisOff(주현시 mp 기준 옵셋). 지도 셈을 고치면 여기도 같이.
#   ① 녹색 길이 — 실측 기록(its)의 방위·직진/좌회전마다 계획 녹색과 ±3초
#   ② 주기 시작 — 실측 시각대 표(pl)의 「기준 이동류 녹색이 켜지는 하루 초 mod 주기」 ↔ 계획 옵셋 + 그 이동류 녹색 시작, ±4초
#   같은 번호라도 자리가 300m 넘게 다르면 맞대지 않는다(번호가 겹치는 교차로) · 주기가 다른 줄 · 점멸 창 · 시차·특수TOD 가 있는 곳의 그 줄은 뺀다
#   py -3.12 -X utf8 tools/signal/tgis-mv-check.py [--plan <sig-tgis-plan.json>] [--before <앞 판 파일>] [--out <결과.json>]
#   --before 를 주면 앞 판에 mv 가 없던 곳(새로 붙은 곳)과 있던 곳을 갈라 센다. 결과 json = 교차로마다 [녹색 맞음, 본 수, 시작 맞음, 본 수, 시작 어긋남 가운데값]
import sys, os, json, math, statistics, collections
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TGMV = {1: ('et', 'Lt'), 2: ('wt', 'St'), 3: ('st', 'Lt'), 4: ('nt', 'St'), 5: ('wt', 'Lt'), 6: ('et', 'St'), 7: ('nt', 'Lt'), 8: ('st', 'St')}


def arg(k, d=None):
    return sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d


def split(g, q):
    cut = g.get('cut') or []
    nc = len(g['g'][0]) - sum(2 if isinstance(c[1], list) else 1 for c in cut)
    sp = []
    for v in (q.get('a'), q.get('b')):
        if not v or any(v[nc:]): return None
        s = [(v[k] if k < len(v) else 0) or 0 for k in range(nc)]
        if sum(s) != q['c']: return None
        org = s[:]
        for at, d in reversed(cut):
            w = s[at]
            if isinstance(d, (int, float)):
                if w and w <= d: return None
                pc = [d, w - d] if w else [0, 0]
            elif isinstance(d, list):
                if w and w <= d[0] + d[1]: return None
                pc = [d[0], d[1], w - d[0] - d[1]] if w else [0, 0, 0]
            elif d.get('t') is not None:
                if w and w <= d['t']: return None
                pc = [w - d['t'], d['t']] if w else [0, 0]
            else:
                fr = d['c'] - org[(at + nc - 1) % nc]
                if w and w <= fr: return None
                pc = [0, 0] if not w else [fr, w - fr] if fr > 0 else [0, w]
            s[at:at + 1] = pc
        sp.append(s)
    return sp


def rows(g, q):
    sp = split(g, q)
    if not sp: return None
    out, seen = [], set()
    for r in (0, 1):
        act = [k for k, w in enumerate(sp[r]) if w > 0]; done = set()
        for cell in g['g'][r]:
            for m in cell:
                if m in done or m not in TGMV: continue
                done.add(m)
                fl = [m in g['g'][r][k] for k in act]
                if not any(fl): continue
                if all(fl):
                    o = (TGMV[m][0], TGMV[m][1], q['c'], 0, 0, 0)
                    if o not in seen: seen.add(o); out.append(o)
                    continue
                for j, f in enumerate(fl):
                    if not f or fl[(j - 1) % len(fl)]: continue
                    blk = []; t = j
                    while fl[t % len(act)]: blk.append(act[t % len(act)]); t += 1
                    y = g['y'][r][blk[-1]]; ar = g['ar'][r][blk[0]]
                    G = sum(sp[r][k] for k in blk) - y - ar; st = sum(sp[r][:blk[0]]) + ar
                    if G <= 0: return None
                    o = (TGMV[m][0], TGMV[m][1], G, y, q['c'] - G - y, st)
                    if o not in seen: seen.add(o); out.append(o)
    return sorted(out, key=lambda o: o[5]) or None


def main_first(g, q):
    sp = split(g, q)
    if not sp: return False
    best = None
    for r in (0, 1):
        act = [k for k, w in enumerate(sp[r]) if w > 0]; T = collections.OrderedDict()
        for k in act:
            for m in g['g'][r][k]:
                if m in (2, 4, 6, 8): T[m] = T.get(m, 0) + sp[r][k]
        for m in sorted(T):
            first = m in g['g'][r][act[0]]; last = len(act) > 1 and m in g['g'][r][act[-1]]
            if all(m in g['g'][r][k] for k in act): continue
            if not best or T[m] > best[0]: best = [T[m], first and not last]
            elif T[m] == best[0] and not (first and not last): best[1] = False
    return bool(best and best[1])


def off1(g, q):
    if q.get('off') is None: return None
    if g.get('mp') is None: return q['off'] if main_first(g, q) else None
    sp = split(g, q)
    if not sp or g['mp'] >= len(sp[0]): return None
    return q['off'] - sum(sp[0][:g['mp']])


def plan_row(x, wd, hm):
    def pf(w):
        for p in x['plans']:
            if w in p['wd']: return p
    p = pf(wd); cur = None
    if p:
        for r in p['rows']:
            if r[0] <= hm: cur = r
    if not cur:
        p = pf((wd - 1) % 7)
        if p and p['rows']: cur = p['rows'][-1]
    return cur


def in_blink(x, hm):
    b = x.get('blink')
    if not b: return False
    if b.get('all') or not b.get('wins'): return True
    return any((hm >= w[0] and hm < w[1]) if w[0] <= w[1] else (hm >= w[0] or hm < w[1]) for w in b['wins'])


def cyc_diff(a, b, c):
    d = (a - b) % c
    return d - c if d > c / 2 else d


def main():
    P = json.load(open(arg('--plan', os.path.join(ROOT, 'data', 'sig-tgis-plan.json')), encoding='utf-8'))
    B = arg('--before'); had = None
    if B: had = {(str(x['no']), x['c']) for x in json.load(open(B, encoding='utf-8'))['items'] if x.get('mv')}
    SD = json.load(open(os.path.join(ROOT, 'data', 'sigdir-seoul.json'), encoding='utf-8'))
    res = {}; tot = collections.Counter()
    for x in P['items']:
        g = x.get('mv'); no = str(x['no'])
        if not g: continue
        grp = 'old' if had is None or (no, x['c']) in had else 'new'
        tot[grp + ' 번호표'] += 1
        pt = SD['pts'].get(no)
        if not pt or math.hypot((pt[0] - x['lat']) * 111000, (pt[1] - x['lon']) * 88400) > 300: continue
        tot[grp + ' 실측 있음'] += 1
        skipx = bool(x.get('alt') or x.get('sp'))
        gn = go = sn = so = 0; ds = []; why = collections.Counter()
        for rec in SD['its'].get(no, []):
            if rec.get('dq') or skipx: continue
            hm = rec['from'].replace(':', '')
            if in_blink(x, hm): continue
            r = plan_row(x, rec['dow'], hm); q = r and x['pat'].get(str(r[2]))
            if not q or abs(q['c'] - rec['cyc']) > 1: why['주기 다름'] += 1; continue
            R = rows(g, q)
            if not R: why['계획 줄 못 만듦'] += 1; continue
            for m in rec['mv']:
                if m[0] not in ('nt', 'et', 'st', 'wt') or m[1] not in ('St', 'Lt') or m[2] is None or (len(m) > 7 and m[7] == 2): continue
                c = [o for o in R if o[0] == m[0] and o[1] == m[1]]
                gn += 1
                if not c: why['계획에 없는 이동류 %s:%s' % (m[0], m[1])] += 1; continue
                go += min(abs(o[2] - m[2]) for o in c) <= 3
        for e in SD['pl'].get(no, []):
            if skipx or (len(e) > 6 and e[6] == 1): continue
            wd = {0: 3, 1: 5, 2: 6, 3: 0}.get(e[0]); hm = '%02d30' % e[1]
            if wd is None or in_blink(x, hm): continue
            r = plan_row(x, wd, hm); q = r and x['pat'].get(str(r[2]))
            if not q or abs(q['c'] - e[2]) > 1: continue
            R = rows(g, q); o1 = off1(g, q)
            if not R or o1 is None: why['옵셋 기준 없음' if R else '계획 줄 못 만듦'] += 1; continue
            d0, t0 = e[5].split(':')
            c = [o for o in R if o[0] == d0 and o[1] == t0]
            if not c: why['기준 이동류가 계획에 없음'] += 1; continue
            d = min((cyc_diff(e[3], o1 + o[5], q['c']) for o in c), key=abs)
            sn += 1; so += abs(d) <= 4; ds.append(d)
        res[no + '|' + str(x['c'])] = [go, gn, so, sn, round(statistics.median(ds), 1) if ds else None, grp, x['nm'], 1 if g.get('split') else 0, dict(why)]
        tot[grp + ' 녹색 맞음'] += go; tot[grp + ' 녹색 봄'] += gn; tot[grp + ' 시작 맞음'] += so; tot[grp + ' 시작 봄'] += sn
    for grp in ('old', 'new'):
        if not tot[grp + ' 번호표']: continue
        V = [v for v in res.values() if v[5] == grp]
        gI = [v for v in V if v[1] >= 4]; sI = [v for v in V if v[3] >= 3]
        print('[%s] 번호표 %d곳 · 실측 있는 곳 %d' % ('앞 판부터 있던 곳' if grp == 'old' else '새로 붙은 곳', tot[grp + ' 번호표'], tot[grp + ' 실측 있음']))
        print('   녹색 길이 ±3초: 줄 %d/%d (%.0f%%) · 교차로(4줄 이상 본 %d곳) 중 80%% 넘게 맞음 %d · 절반 못 맞음 %d' % (tot[grp + ' 녹색 맞음'], tot[grp + ' 녹색 봄'], 100 * tot[grp + ' 녹색 맞음'] / max(1, tot[grp + ' 녹색 봄']), len(gI), sum(v[0] / v[1] >= 0.8 for v in gI), sum(v[0] / v[1] < 0.5 for v in gI)))
        print('   주기 시작 ±4초: 줄 %d/%d (%.0f%%) · 교차로(3줄 이상 본 %d곳) 중 80%% 넘게 맞음 %d · 절반 못 맞음 %d' % (tot[grp + ' 시작 맞음'], tot[grp + ' 시작 봄'], 100 * tot[grp + ' 시작 맞음'] / max(1, tot[grp + ' 시작 봄']), len(sI), sum(v[2] / v[3] >= 0.8 for v in sI), sum(v[2] / v[3] < 0.5 for v in sI)))
    out = arg('--out')
    if out: json.dump({'made_by': 'tools/signal/tgis-mv-check.py', 'cols': '녹색 맞음, 본 수, 시작 맞음, 본 수, 시작 어긋남 가운데값(초), old|new, 이름, 현시 안 나뉨, 까닭', 'items': res}, open(out, 'w', encoding='utf-8', newline=''), ensure_ascii=False, indent=0)


if __name__ == '__main__':
    main()
