# -*- coding: utf-8 -*-
"""homegap-bake.py — 🏠 구마다 「같은 단지·같은 면적끼리 실거래 변화」와 「실거래 ÷ 공시가격」 한 장 (v2.460.0 · 2026-12-31)

소유자 「구별로 얼마나 변했는지 · 호가 대신 공시가격과 실거래의 벌어짐을 잰 값으로 칠하자」.
지도 js/gap.js 가 단지마다 화면에서 같은 셈을 한다 — **셈법을 고치면 두 곳을 같이**(검사 tools/check/gap-check.js 가 서초 값을 맞대 본다).

입력(통신 없음): 권역 저장소 r/<구>/deals.json(국토교통부 실거래가 · 매매 24개월) · r/<구>/hp.json(국토교통부 공동주택 공시가격)
    py -3.12 -X utf8 tools/region/homegap-bake.py [--src <r 폴더>…]
    기본 = data/r(집 PC 권역 빌드 출력)과 ../datamap-data-*/r 중 구가 더 많이 든 쪽 · 구가 지금 파일의 80% 미만이면 덮지 않는다(--force)
출력: data/home-gap.json (tg-home-gap/1)

셈법
  기간 변화  마지막 달부터 W 개월(3·6·12)과 그 앞 W 개월. 단지 × 전용면적(반올림 ㎡)마다 두 기간에 모두 매매가 있으면
            (최근 기간 가운데값 ÷ 앞 기간 가운데값 − 1). 구 값 = 그 쌍들의 가운데값. 아파트만. 해제 거래 뺌.
  공시 대비  단지 × 전용면적마다 최근 12개월의 가장 최근 매매가 ÷ 같은 필지·같은 면적(±1㎡) 공시가격 가운데값.
            단지 값 = 면적들의 가운데값 · 구 값 = 단지 값들의 가운데값. 아파트만.
  단지 ↔ 공시가격 잇기 = 법정동 코드 + 지번(PNU) 먼저 · 없으면 같은 법정동 안 이름이 하나로 맞을 때만.
구 값은 쌍·단지가 MIN_N 미만이면 null(몇 건이 값을 정한다).
"""
import glob
import json
import os
import re
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WINS = [3, 6, 12]
MIN_N = 5
GAP_MONTHS = 12
AREA_TOL = 1.0


def ym_i(ym):
    return (ym // 100) * 12 + ym % 100 - 1


def med(a):
    a = sorted(a)
    n = len(a)
    if not n:
        return None
    return a[(n - 1) // 2] if n % 2 else (a[n // 2 - 1] + a[n // 2]) / 2.0


def hp_norm(s):
    return re.sub(r'아파트|apt|APT|\s|\(.*?\)|[·.,\-]', '', str(s or '')).lower()


def pnu_of(code10, jibun):
    j = str(jibun or '').strip()
    san = '2' if j.startswith('산') else '1'
    j = j.lstrip('산').strip()
    m = re.match(r'^(\d+)(?:-(\d+))?$', j)
    if not m:
        return None
    return code10 + san + m.group(1).zfill(4) + (m.group(2) or '0').zfill(4)


def hp_rows(hp, umd, c):
    """단지 c 의 공시가격 줄 [[전용㎡, 호수, 최저, 가운데, 최고], …] · 못 이으면 None"""
    if not hp:
        return None
    tail = str(umd or '').replace(' ', '')
    codes = [k for k, b in hp['bjd'].items() if str(b[0]).replace(' ', '').endswith(tail)] if tail else []
    for code in codes:
        p = pnu_of(code, c[3])
        if p and p in hp['pnu']:
            return hp['pnu'][p][2]
    nm = hp_norm(c[1])
    if not nm or not codes:
        return None
    hit = []
    for p, e in hp['pnu'].items():
        if p[:10] not in codes:
            continue
        en = hp_norm(e[0])
        if en and en == nm:
            hit.append(e)
    if not hit:
        return None
    rows = []
    for e in hit:
        rows += e[2]
    return sorted(rows, key=lambda r: r[0])


def hp_mid(rows, area):
    best = None
    for r in rows:
        d = abs(r[0] - area)
        if d <= AREA_TOL and (best is None or d < best[0]):
            best = (d, r[3])
    return best[1] if best else None


def calc(deals, hp):
    """한 구 → {'last', 'chg': {W: [쌍 수, 가운데 변화 %]}, 'gap': [단지 수, 가운데 배수], 'cx': {단지 번호: {...}}}"""
    D = [d for d in deals['d'] if not d[4]]
    if not D:
        return None
    last = max(ym_i(d[1]) for d in D)
    by = {}
    for d in D:
        by.setdefault(d[0], []).append(d)
    out = {'last': last, 'chg': {}, 'gap': None, 'cx': {}}
    pairs = {w: [] for w in WINS}
    gaps = []
    for ci, rows in by.items():
        c = deals['c'][ci]
        one = {'chg': {}, 'gap': None}
        ar = {}
        for d in rows:
            ar.setdefault(int(d[2] / 100.0 + 0.5), []).append(d)
        for w in WINS:
            rs = []
            for a, ds in ar.items():
                rec = [d[3] for d in ds if last - w < ym_i(d[1]) <= last]
                prv = [d[3] for d in ds if last - 2 * w < ym_i(d[1]) <= last - w]
                if rec and prv:
                    rs.append(med(rec) / med(prv) - 1)
            if rs:
                one['chg'][w] = [len(rs), med(rs)]
                if c[0] == 0:
                    pairs[w] += rs
        hr = hp_rows(hp, deals['umds'][c[2]], c)
        if hr:
            gs = []
            for a, ds in ar.items():
                rec = sorted([d for d in ds if last - GAP_MONTHS < ym_i(d[1]) <= last], key=lambda d: (-d[1], -d[3]))
                if not rec:
                    continue
                m = hp_mid(hr, rec[0][2] / 100.0)
                if m:
                    gs.append(rec[0][3] / m)
            if gs:
                one['gap'] = [len(gs), med(gs)]
                if c[0] == 0:
                    gaps.append(med(gs))
        if one['chg'] or one['gap']:
            out['cx'][str(c[4])] = one
    for w in WINS:
        n = len(pairs[w])
        out['chg'][w] = [n, round(med(pairs[w]) * 100, 1) if n >= MIN_N else None]
    out['gap'] = [len(gaps), round(med(gaps), 2) if len(gaps) >= MIN_N else None]
    return out


def find_srcs(a):
    if '--src' in a:
        return [x for x in a[a.index('--src') + 1:] if not x.startswith('--')]
    d = [os.path.join(ROOT, 'data', 'r')]
    reg = sorted(glob.glob(os.path.join(os.path.dirname(ROOT), 'datamap-data-*', 'r')))
    cnt = lambda ss: sum(len(glob.glob(os.path.join(s, '*', 'deals.json'))) for s in ss)
    return d if cnt(d) >= cnt(reg) else reg   # 구가 더 많이 든 쪽(미리보기용으로 몇 구만 이어 붙인 data/r 에 속지 않게)


def main():
    srcs = find_srcs(sys.argv[1:])
    names = {}
    try:
        for g in json.load(open(os.path.join(ROOT, 'data', 'r', 'index.json'), encoding='utf-8'))['gus']:
            names[g['gu']] = g['name']
    except Exception:
        pass
    gus = {}
    hp_year = set()
    src_d = set()
    for s in srcs:
        for f in sorted(glob.glob(os.path.join(s, '*', 'deals.json'))):
            gu = os.path.basename(os.path.dirname(f))
            deals = json.load(open(f, encoding='utf-8'))
            try:
                hp = json.load(open(os.path.join(os.path.dirname(f), 'hp.json'), encoding='utf-8'))
                hp_year.add(hp.get('year'))
            except Exception:
                hp = None
            m = re.search(r'(\d{6})~(\d{6})', deals.get('source', ''))
            if m:
                src_d.add(m.group(0))
            r = calc(deals, hp)
            if not r:
                continue
            lm = r['last']
            if gu not in names:
                try:
                    names[gu] = json.load(open(os.path.join(os.path.dirname(f), 'profile.json'), encoding='utf-8')).get('name')
                except Exception:
                    pass
            gus[gu] = [names.get(gu) or gu, (lm // 12) * 100 + lm % 12 + 1] + [v for w in WINS for v in r['chg'][w]] + r['gap']
    out = {
        'schema': 'tg-home-gap/1',
        'source': '국토교통부 실거래가(공공데이터포털 · 아파트 매매 ' + ','.join(sorted(src_d)) + ' · r/<구>/deals.json) · 국토교통부 「주택 공시가격 정보」 공동주택(' + ','.join(str(y) for y in sorted(y for y in hp_year if y)) + '년 1월 1일 공시 · r/<구>/hp.json)',
        'fields': 'gus = {시군구 5자리: [이름, 마지막 계약 연월, 3개월 쌍 수, 3개월 변화 %, 6개월 쌍 수, 6개월 변화 %, 12개월 쌍 수, 12개월 변화 %, 공시 대비 단지 수, 실거래 ÷ 공시가격 배수]}',
        'note': '아파트만 · 해제 거래 뺌 · 변화 = 같은 단지·같은 전용면적(반올림 ㎡)끼리 「마지막 달부터 W 개월 가운데값 ÷ 그 앞 W 개월 가운데값 − 1」 쌍들의 가운데값(층·동·수리 여부는 받지 않아 섞여 있다) · 공시 대비 = 최근 12개월 가장 최근 매매가 ÷ 같은 필지·면적(±1㎡) 공시가격 가운데값의 단지별 가운데값 → 구 가운데값 · 쌍·단지가 ' + str(MIN_N) + ' 미만이면 null · 공시가격은 1월 1일 기준 산정값이라 그 뒤 시세 변화가 배수에 섞인다 · 높고 낮음이 사고팔기의 좋고 나쁨을 뜻하지 않는다(잰 값)',
        'params': {'wins': WINS, 'min_n': MIN_N, 'gap_months': GAP_MONTHS, 'area_tol': AREA_TOL},
        'made': time.strftime('%Y-%m-%d'),
        'gus': gus,
    }
    dst = os.path.join(ROOT, 'data', 'home-gap.json')
    try:
        old = len(json.load(open(dst, encoding='utf-8'))['gus'])
    except Exception:
        old = 0
    if len(gus) < old * 0.8 and '--force' not in sys.argv:
        raise SystemExit('구 %d < 지금 파일 %d 의 80%% — 읽은 폴더에 구가 덜 들어 있다. 덮지 않는다(일부만 구우려면 --force)' % (len(gus), old))
    with open(dst, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print('구', len(gus), '·', os.path.getsize(dst), 'B ·', dst)
    for k in ('11650', '11680', '11710'):
        if k in gus:
            print(k, gus[k])
    print('6개월 값 있는 구', sum(1 for g in gus.values() if g[5] is not None), '· 공시 대비 있는 구', sum(1 for g in gus.values() if g[9] is not None))


if __name__ == '__main__':
    main()
