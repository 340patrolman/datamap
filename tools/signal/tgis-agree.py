# -*- coding: utf-8 -*-
# 🚦 T-GIS 현시도 두 방식 맞대기 — 글자 인식 2차 판독(tgis-pass2.py)과 칸 읽기(tgis-grid.py read)가 둘 다 검산을 통과하고
#   요일 계획·패턴(주기·연동·현시값 A/B)·머리 글까지 같은 장만 남긴다. 나머지는 bad 에 까닭을 적어 굽기에서 빠지게 한다.
#   py -3.12 -X utf8 tools/signal/tgis-agree.py <2차 판독 폴더> <칸 읽기 폴더> <결과 폴더>
#   2026-12-05 영등포 묶음부터(소유자 「권고대로 진행」 — 두 방식이 일치하는 값만)
import sys, os, json, glob, re, collections

A, G, OUT = sys.argv[1:4]
os.makedirs(OUT, exist_ok=True)


def label(v):
    # 한 판독이 같은 머리 글을 두 벌(「TODPLAN일요일)」·「일요일」)로 적은 것은 하나로 — 한글만 남겨 서로 다른 이름이 둘이면 둘 다 남는다
    return {k: sorted({re.sub(r'[^가-힣]', '', str(y)) for y in (x if isinstance(x, list) else [x])}) for k, x in (v or {}).items()}


def zcut(v):
    v = list(v)
    while len(v) > 1 and v[-1] == 0: v.pop()
    return v


def tod(m):
    return {k: [list(r) for r in v] for k, v in (m.get('tod') or {}).items() if v}


def pat(m):
    return {str(n): [q.get('c'), q.get('off'), zcut(q['a']), zcut(q['b'])] for n, q in (m.get('pat') or {}).items()}


def differ(a, g):
    d = []
    if tod(a) != tod(g): d.append('요일 계획')
    if pat(a) != pat(g): d.append('패턴')
    la, lg = label(a.get('labels')), label(g.get('labels'))
    if any(la.get(k) != lg.get(k) for k in tod(a)): d.append('머리 글')
    return d


n = collections.Counter()
for f in sorted(glob.glob(os.path.join(A, '*.json'))):
    b = os.path.basename(f)
    a = json.load(open(f, encoding='utf-8'))
    if a.get('bad'):
        n['2차 판독 실패'] += 1
    else:
        gf = os.path.join(G, b)
        g = json.load(open(gf, encoding='utf-8')) if os.path.exists(gf) else {'bad': ['없음']}
        if g.get('bad'):
            a['bad'] = ['칸 읽기가 검산을 통과하지 못함 — %s' % g['bad'][0]]; n['칸 읽기 실패'] += 1
        else:
            d = differ(a, g)
            if d: a['bad'] = ['두 방식 불일치 — %s' % ' · '.join(d)]; n['불일치 ' + ' · '.join(d)] += 1
            else: n['일치'] += 1
    json.dump(a, open(os.path.join(OUT, b), 'w', encoding='utf-8'), ensure_ascii=False)
for k, v in n.most_common(): print(v, k)
