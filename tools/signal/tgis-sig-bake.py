# -*- coding: utf-8 -*-
# 데이터 압축지도 — 🚦 서울 T-GIS 신호현시도(표준신호제어기DB 출력물) 판독 → data/sig-tgis-plan.json (tg-sig-tgis/2 · ksc-bake.py 의 TG 가 쓰는 sig-tgis-seocho.json 5곳 판과는 다른 파일)
#   소유자 2026-11-28 「지도에 평문 · 서초·방배 관할 전부(신설부터) · 서울 모두 진행」
#   싣는 것 = 요일 계획(그 장의 머리 글 그대로)·패턴(주기·연동·현시값 A/B)·출력물 날짜뿐. 현시도 그림·방향(어느 현시가 어느 쪽)은 읽지 않았고 싣지 않는다. PDF 원본도 올리지 않는다.
#   받아들이는 값 = ① 2차 판독(tgis-pass2.py · ko·en 네 벌에서 두 번 이상 같은 값 · 검산 통과) 이 통과한 장
#                  ② 손 판독 두 번(A_·B_)이 요일 계획·패턴·머리 글까지 같은 장(같은 파일일 때만)
#   그 밖의 장은 싣지 않고 07_API키/신호앱/tgis_read/_실패목록.tsv 에 남긴다
#   py -3.12 -X utf8 tools/signal/tgis-sig-bake.py [--manual <A_B_ 폴더>…]
import json, os, glob, re, sys, datetime, math

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KB = os.path.join(os.path.dirname(ROOT), '07_API키', '신호앱')
# 받은 묶음(구역)마다 원본 폴더 · 2차 판독 폴더를 한 줄씩 늘린다
BATCH = [('tgis_20261128', 'p2_t1128'), ('tgis_20261128_djgn', 'p2_djgn'), ('tgis_20261128_gangnam', 'p2_gn'), ('tgis_20261129', 'p2_t1129r'), ('tgis_20261205_ydp', 'p2_ydp_ok20261205'), ('tgis_20261205_mp', 'p2_mp_ok20261205'), ('tgis_20261205_jg', 'p2_jg_ok20261205'), ('tgis_20261205_jn', 'p2_jn_ok20261205')] + [('tgis_20261205_g%s' % g, 'p2_g%s_ok20261205' % g) for g in ('200', '210', '300', '320', '290', '230', '410', '350', '260', '380', '470', '500')]
P2 = [os.path.join(KB, 'tgis_read', b[1]) for b in BATCH]
ORIG = [os.path.join(KB, '교통과_원본', b[0]) for b in BATCH]
OUT = os.path.join(ROOT, 'data', 'sig-tgis-plan.json')
FAIL = os.path.join(KB, 'tgis_read', '_실패목록.tsv')
KSC = os.path.join(ROOT, 'data', 'sig-ksc-seocho.json')
# 같은 날짜에 파일이 둘일 때 소유자·이름으로 정한 것 {T-GIS 코드: 쓸 seq} — 1026 서초경찰서 「-1」 시차제 판(소유자 2026-11-27) · 1969 식유촌마을 「(수정)」
PICK = {1026: 94922, 1969: 91635}


def norm_label(t):
    t = re.sub(r'[^가-힣~∼\-]', '', str(t)).replace('∼', '~').replace('-', '~')
    return t


def label_days(t):
    """머리 글 → (요일 0 일~6 토 목록, 특수일·공휴일 몫인가). 모르면 None"""
    t = norm_label(t)
    if t in ('월~목요일', '월~목'): return [1, 2, 3, 4], False
    if t in ('평일',): return [1, 2, 3, 4, 5], False
    if t in ('월요일',): return [1], False
    if t in ('화~금요일', '화~금'): return [2, 3, 4, 5], False
    if t in ('화~목요일', '화~목'): return [2, 3, 4], False
    if t in ('금요일',): return [5], False
    if t in ('토요일',): return [6], False
    if t in ('일요일',): return [0], False
    if t in ('일요일공휴일', '일공휴일', '일,공휴일', '휴일'): return [0], True
    if t in ('공휴일',): return [0], True
    if t in ('특수일',): return [], True
    if t in ('토공휴일', '토요일공휴일'): return [6], True
    return None


def wins_in(t):
    out = []
    for m in re.finditer(r'(\d{1,2}):(\d{2})\s*[~∼～\-]\s*(?:익일)?\s*(\d{1,2}):(\d{2})', t):
        if int(m.group(1)) < 25 and int(m.group(3)) < 25:
            w = ['%02d%s' % (int(m.group(1)), m.group(2)), '%02d%s' % (int(m.group(3)), m.group(4))]
            if w not in out: out.append(w)
    return out


def plans_of(labels, tod, special):
    """네 칸 머리 글 → 계획 목록. 요일 일곱이 한 번씩만 덮여야 한다"""
    got = []
    for k in '1234':
        rows = tod.get(k) or []
        if not rows: continue
        lb = None; dd = None
        for c in labels.get(k, []):
            d = label_days(c)
            if d is not None: lb, dd = norm_label(c), d; break
        if dd is None: return None, '머리 글 모름 TOD%s %s' % (k, labels.get(k))
        got.append({'k': int(k), 'label': lb, 'wd': list(dd[0]), 'hol': dd[1], 'rows': rows})
    if not got: return None, '계획 없음'
    for p in got:
        if p['label'] == '평일':
            others = set(w for q in got if q is not p for w in q['wd'])
            p['wd'] = [w for w in p['wd'] if w not in others]
    # 일요일 칸이 없는 장(평일·화~금·토·특수일) — 토요일과 특수일 계획이 똑같을 때만 일요일을 특수일 계획에 넣는다(어느 쪽이어도 값이 같다)
    if sorted(w for p in got for w in p['wd']) == [1, 2, 3, 4, 5, 6]:
        sp0 = [p for p in got if p['label'] == '특수일']; sa = [p for p in got if p['wd'] == [6]]
        if sp0 and sa and sp0[0]['rows'] == sa[0]['rows']: sp0[0]['wd'] = [0]
    cover = sorted(w for p in got for w in p['wd'])
    if cover != list(range(7)): return None, '요일이 한 번씩 안 덮임 %s' % [(p['label'], p['wd']) for p in got]
    if not any(p['hol'] for p in got):
        if not special: return None, '특수일 표 못 읽음'
        top = sorted(special.items(), key=lambda x: -x[1])
        if top[0][1] < 20: return None, '특수일 번호가 적게 읽힘 %s' % special
        hit = [p for p in got if p['k'] == int(top[0][0])]
        if not hit: return None, '특수일 TOD%s 가 계획에 없음' % top[0][0]
        hit[0]['hol'] = True
    return got, None


def mm_resolve(it, meas, pol):
    """출력물 안에서 계획 주기 ≠ 패턴 주기인 줄 — 서울시 T-Data 실측(그 요일 갈래·시간대 · ±1초)과 경찰청 계획이 패턴 주기 쪽만 가리키면 그 값. 기준: 실측이 패턴 쪽 2번 이상이고 계획 쪽 0번 · 또는 실측이 없고 경찰청이 패턴 쪽만. 실측이 두 값 어느 것도 아니면(다른 주기) 풀지 않는다"""
    out = {}
    for key in it.get('mm') or []:
        hm, tc, pat = key.split('/'); tc, pat = int(tc), int(pat); pc = (it['pat'].get(str(pat)) or {}).get('c')
        if not pc: continue
        span = []
        for p in it['plans']:
            R9 = p['rows']
            for i, r in enumerate(R9):
                if r[0] == hm and r[1] == tc and r[2] == pat:
                    end = R9[i + 1][0] if i + 1 < len(R9) else '2400'
                    for w in p['wd']: span.append((w, int(hm[:2]), int(end[:2]) if end[2:] == '00' else int(end[:2]) + 1))
        obs = []; po = []
        for w, h0, h1 in span:
            k = 1 if w == 6 else 2 if w == 0 else 0
            obs += [m[2] for m in meas if m[0] == k and h0 <= m[1] < h1]
            if pol:
                dw = str(w + 1); pl = pol['plans'].get(pol['dow'].get(dw, dw)) or pol['plans'].get(dw) or []
                cur = [r for r in pl if int(r[0][:2]) <= h0]
                if cur: po.append(cur[-1][1])
        hit = sum(abs(v - pc) <= 1 for v in obs); anti = sum(abs(v - tc) <= 1 for v in obs); other = len(obs) - hit - anti
        pp = bool(po) and all(abs(v - pc) <= 1 for v in po)
        if hit >= 2 and not anti and hit >= other: out[key] = [pc, '서울시 T-Data 실측 %d번' % hit + (' · 경찰청 계획도 같음' if pp else '')]
        elif not obs and pp: out[key] = [pc, '경찰청 신호계획이 같음(실측 없음)']
    return out


def nb_resolve(it, near):
    """계획 주기 ≠ 패턴 주기인 줄마다 — 그 요일·시각에 이웃(자기 출력물이 안 어긋나는 곳)이 패턴 주기를 쓰는 곳이 4곳 이상이고 계획 주기를 쓰는 곳이 0곳이면 패턴 주기. 한 줄이라도 못 채우면 그 줄은 풀지 않는다"""
    def cyc(x, wd, hm):
        for p in x['plans']:
            if wd in p['wd']:
                R = [r for r in p['rows'] if r[0] <= hm] or p['rows'][-1:]
                return (x['pat'].get(str(R[-1][2])) or {}).get('c')
    out = {}; nm = '·'.join(x['nm'] for x in near[:4])
    for key in it.get('mm') or []:
        hm, tc, pat = key.split('/'); tc, pat = int(tc), int(pat); pc = (it['pat'].get(str(pat)) or {}).get('c')
        wds = [w for p in it['plans'] for w in p['wd'] if [hm, tc, pat] in [list(r) for r in p['rows']]]
        good = bool(pc) and bool(wds)
        for w in wds:
            v = [cyc(x, w, hm) for x in near if not x.get('mm')]
            if sum(a == pc for a in v) < 4 or any(a == tc for a in v): good = False
        if good: out[key] = [pc, '이웃 연동 교차로(%s 등)가 같은 시각에 같은 주기' % nm]
    return out


def all_red(c, filed):
    """그 현시도 글자 인식에 「전방향 적색점멸」이 있으면 점멸 색은 적색(2024.01 일괄 기재)"""
    for f in glob.glob(os.path.join(KB, 'tgis_read', 'raw', 'tg%d_%s_*.ko.s*.json' % (c, filed))):
        j = json.load(open(f, encoding='utf-8')); j = j[0] if isinstance(j, list) else j
        if re.search('전방향.{0,4}적색', ''.join(w[0] for w in j['words'])): return True
    return False


# 참고란의 「특수TOD」 표 — 그 시간대에는 계획 줄이 아니라 이 값(원본 그림을 눈으로 읽음 · 2026-11-29 · 줄 그어 지운 표는 뺌). 파일 이름에 묶음 → 새 현시도를 받으면 다시 본다
# (요일 0 일 … 6 토, 시작, 끝, 주기, 위 줄, 아래 줄(None = 같음), 옵셋, [그 날짜 MMDD 에만])
# 대한도시가스(tg2083): 참고란 「심야 특수TOD 100초」 대신 **소유자 현장 판단**(2026-11-29 「75주기에 패턴7인데 연동 65로 하면 될것 같은데」) — 23:00~05:00 은 패턴 7. 서울시 실측(심야 120~129초 · 보행자 작동 신호)은 어느 값과도 맞지 않는다
OWNER = {'tg2083_20251208_92888': '소유자 현장 판단(2026-11-29) — 참고란의 심야 특수 100초 표 대신 패턴 7. 서울시 실측은 심야 120~129초(보행자 작동 신호)'}
WK = [1, 2, 3, 4, 5]
ALL = [0, 1, 2, 3, 4, 5, 6]
SPECIAL = {
    'tg1988_20251121_92736': [(WK, '0730', '0800', 170, [50, 35, 49, 36], None, 16)],
    'tg488_20241210_90022': [(WK, '1600', '1900', 180, [54, 33, 49, 44], None, 35)],
    'tg2083_20251208_92888': [(ALL, '2300', '0500', 75, [24, 41, 10], None, 65)],
    'tg655_20260917_95095': [(ALL, '0600', '1800', 200, [67, 60, 56, 17], [18, 109, 56, 17], 17, '0606')],
    'tg1734_20251014_92037': [(ALL, '0000', '0500', 130, [42, 27, 43, 18], None, 100)],
    'tg68_20251208_92896': [(WK, '0800', '1030', 160, [50, 24, 59, 27], [50, 24, 52, 34], 64)],
    'tg990_20241210_90012': [(WK, '1600', '1900', 180, [122, 23, 35], None, 3)],
    'tg1102_20241210_90026': [(WK, '1600', '1900', 180, [140, 40], None, 107)],
    'tg8829_20260803_94786': [(WK, '0700', '0900', 170, [31, 35, 40, 25, 39], None, 135)],
    'tg8828_20250925_91894': [(WK, '0700', '0900', 170, [43, 26, 44, 21, 36], None, 47)],
    'tg1138_20250514_90626': [(WK, '0730', '0930', 170, [70, 45, 55], None, 56)],
    'tg1139_20261019_95205': [(WK, '0730', '0930', 170, [85, 16, 30, 24, 15], None, 56)],
    'tg1143_20240806_88814': [(WK, '0800', '0900', 160, [105, 30, 25], [90, 45, 25], 139), (WK, '1100', '1200', 160, [96, 42, 22], None, 30), (WK, '1800', '1900', 160, [95, 43, 22], None, 109)],
    'tg1148_20230728_85535': [(WK, '1120', '1200', 160, [100, 20, 40], None, 142), (WK, '1600', '1700', 160, [100, 25, 35], None, 142), (WK, '1800', '1900', 160, [100, 20, 40], None, 136)],
    'tg6039_20241210_90019': [(WK, '1600', '1900', 180, [63, 27, 63, 27], None, 146)],
    'tg1037_20250725_91373': [(WK, '0700', '0830', 230, [74, 64, 35, 37, 20], None, 80)],
    'tg617_20260819_94917': [(WK, '1630', '1800', 170, [73, 21, 42, 34], [58, 36, 42, 34], 17)],
    'tg456_20261104_95415': [([2, 3, 4, 5], '0900', '1030', 210, [113, 21, 38, 38], [74, 60, 38, 38], 100)],
    'tg449_20261124_95698': [(WK, '0800', '0900', 210, [85, 33, 9, 20, 63], None, 80), (WK, '1730', '1830', 210, [83, 33, 8, 24, 62], None, 59)],
    # 2026-12-05 「운영자개입제어·특수TOD」 표 — 영등포 5장 + 앞서 실었던 용산·송파 9장에서 빠져 있었다(원본 그림 눈 확인)
    'tg1902_20251215_93028': [(WK, '1600', '1900', 170, [79, 47, 44], None, 1)],
    'tg1903_20241111_89600': [(ALL, '2300', '0500', 160, [75, 57, 28], None, 136)],
    'tg2565_20221121_83301': [(ALL, '0000', '0500', 100, [60, 40], None, 95)],
    'tg8653_20240523_88272': [(ALL, '0000', '0500', 130, [59, 33, 38], None, 107)],
    'tg2619_20231025_86366': [(WK, '1800', '2000', 160, [40, 79, 41], None, 80)],
    'tg281_20240925_89083': [(WK, '0530', '0630', 150, [64, 25, 61], None, 25)],
    'tg2203_20260402_93670': [(WK, '0900', '1130', 200, [90, 24, 18, 68], None, 10)],
    'tg2630_20261105_95371': [(WK, '1700', '1900', 180, [58, 63, 25, 34], None, 20)],
    'tg2646_20230604_84851': [(WK, '0700', '1000', 140, [37, 28, 46, 29], None, 10)],
    'tg2653_20260805_94816': [(WK, '0100', '0500', 110, [45, 27, 25, 13], None, 28), ([0, 6, 7], '0100', '0500', 110, [45, 27, 25, 13], None, 100)],
    'tg2695_20230828_85776': [(WK, '0530', '0630', 150, [30, 42, 35, 17, 26], None, 104), (WK, '0900', '1100', 170, [25, 67, 35, 17, 26], None, 42)],
    'tg4839_20260202_94055': [(WK, '0600', '0930', 240, [56, 64, 56, 64], None, 62), (WK, '1630', '2030', 240, [49, 71, 49, 71], None, 39)],
    'tg5419_20260202_94052': [(WK, '0600', '0930', 120, [60, 20, 40], None, 45), (WK, '1630', '2030', 120, [52, 18, 50], None, 86)],
    'tg8475_20260202_94053': [(WK, '0600', '0930', 120, [40, 80], None, 15), (WK, '1630', '2030', 120, [50, 70], None, 61)],
}
for _k, _v in SPECIAL.items():
    for _w in _v: assert sum(_w[4]) == _w[3] and sum(_w[5] or _w[4]) == _w[3], (_k, _w)
# 방향 번호표를 붙이지 않는 곳 — 서울시 실측(T-Data)과 크게 어긋남(2026-11-29 대조 · 까닭 확인 전) · 500 은 좌회전 건너뛰기 운영 표기
# 참고란이 감응 해제·정지·미운영인 곳(원본 확인 · 독립 검수 2026-11-29) — 감응 경고를 붙이지 않는다
ACTOFF = {'682', '676', '2767', '2961', '2966', '3333', '2653'}
MVSKIP = {'4667', '3793', '3303', '1123', '1277', '241', '680', '500', '2232', '1', '1031', '1928', '2070'}


def zcut(v):
    v = list(v)
    while len(v) > 1 and v[-1] == 0: v.pop()
    return v


# 최신 출력물에 요일 이름 글자가 빠진 장 — TOD 표가 똑같은 옛 판에서 확인한 이름(원본 두 장 눈 확인 2026-11-29)
FIXLABEL = {'tg2056_20150527_51063': ({'1': '평일', '2': '금요일', '3': '토요일', '4': '일요일'}, '요일 이름은 2012-02-28 판(TOD 표가 같음)에서 확인 — 2015-05-27 출력물에는 이름 글자가 빠져 있음')}


def manual_pairs(dirs):
    out = {}
    for d in dirs:
        for f in glob.glob(os.path.join(d, 'A_*.json')):
            g = os.path.join(d, 'B_' + os.path.basename(f)[2:])
            if not os.path.exists(g): continue
            a = json.load(open(f, encoding='utf-8')); b = json.load(open(g, encoding='utf-8'))
            if a.get('file') != b.get('file'): continue
            if a['tod'] != b['tod'] or a['pat'] != b['pat'] or a.get('todLabel') != b.get('todLabel'): continue
            sa = a.get('patSicha') or a.get('pat_sicha'); sb = b.get('patSicha') or b.get('pat_sicha')
            if sa or sb:
                # 「일반」·「시차」 두 표인 장 — 시차 표와 적용 시간대까지 적은 셋째 판독(C_)이 두 판독과 같을 때만
                cf = [json.load(open(c, encoding='utf-8')) for c in glob.glob(os.path.join(KB, 'tgis_read', 'hand_*', 'C_*.json'))]
                nz = lambda P: {n: [zcut(q['a']), zcut(q['b']), q.get('off')] for n, q in (P or {}).items()}
                hit = [c for c in cf if c['file'] == a['file'] and c['tod'] == a['tod'] and nz(c['pat']) == nz(a['pat']) and nz(c['alt']['pat']) == nz(sa) == nz(sb)]
                if not hit: continue
                a = dict(a, alt=hit[0]['alt'])
            k9 = re.sub(r'\.pdf$', '', a['file'])
            if k9 in FIXLABEL and not any((a.get('todLabel') or {}).values()): a = dict(a, todLabel=dict(FIXLABEL[k9][0]), lblfix=FIXLABEL[k9][1])
            out[a['file']] = a
    return out


def tdata_match(it, meas):
    """T-Data 실측(sigdir-seoul tod = [요일 갈래 0 평일·1 토·2 일, 시, 주기]) 과 계획 주기(그 시 30분 · 첫 계획 전이면 전날 마지막)가 ±1초인 줄의 몫 — (맞은 수, 본 수)"""
    def plan(wd):
        for p in it['plans']:
            if wd in p['wd']: return p
    ok = n = 0
    for kind, h, cyc in (r[:3] for r in meas):
        wd = {0: 3, 1: 6, 2: 0}.get(kind)
        if wd is None: continue
        p = plan(wd); hm = '%02d30' % h
        rows = [r for r in p['rows'] if r[0] <= hm]
        if rows: v = rows[-1][1]
        else:
            q = plan((wd - 1) % 7); v = q['rows'][-1][1]
        n += 1; ok += abs(v - cyc) <= 1
    return ok, n


def notes(base):
    """출력물 글(한글 판독)에서 운영 조건 — blink 시간제 점멸(그 시간에는 계획값이 틀린다 → 싣지 않는다) · sicha 시차 운영 표기 · ped 보행자 작동 신호기"""
    out = {'blink': None, 'sicha': 0, 'ped': 0, 'read': 0, 'ovr': 0}
    for s in ('3', '4'):
        f = os.path.join(KB, 'tgis_read', 'raw', '%s.ko.s%s.json' % (base, s))
        if not os.path.exists(f): continue
        j = json.load(open(f, encoding='utf-8-sig')); pg = j[0] if isinstance(j, list) else j
        t = ''.join(w[0] for w in sorted(pg['words'], key=lambda w: (w[2] // 30, w[1]))) + '|' + ''.join(w[0] for w in pg['words'])
        out['read'] = 1
        if any(not re.match(r'.{0,6}(해제|삭제)', t[m.end():m.end() + 12]) for m in re.finditer(r'개입제어|특수T[O0]D|강제TOD', t)): out['ovr'] = 1
        for m in re.finditer(r'점멸(신호)?(운영|제어|시간대)', t):
            tail = t[m.end():m.end() + 30]
            if re.match(r'.{0,12}(해제|삭제)', tail): continue
            ex = t[max(0, m.start() - 8):m.end() + 22].split('|')[0]
            cur = out['blink'] or {'wins': [], 'all': 0, 'txt': ex}
            for w in re.finditer(r'(\d{1,2}):(\d{2})[~∼\-～](?:익일)?(\d{1,2}):(\d{2})', t[m.end():m.end() + 24]):
                h1, h2 = int(w.group(1)), int(w.group(3))
                if h1 < 25 and h2 < 25:
                    win = ['%02d%s' % (h1, w.group(2)), '%02d%s' % (h2, w.group(4))]
                    if win not in cur['wins']: cur['wins'].append(win); cur['txt'] = ex
            if re.search(r'전일|항시|점멸(신호)?(운영|제어)중', ex): cur['all'] = 1
            out['blink'] = cur
        t2 = re.sub(r'시차(제)?(신호)?(운영)?(삭제|해제)', '', t)
        if re.search(r'(?<!현)시차', t2): out['sicha'] = 1
        if '보행자작동' in t: out['ped'] = 1
    return out


# 손 판독과 글자 인식이 어긋난 칸을 원본 그림으로 가린 것(손 판독이 맞음 — 글자 인식이 한 줄 밀림) {파일: 연동(옵셋)을 가린 패턴}
# 현시도를 직접 보고 정한 까닭(값을 싣지 않는 곳)
# 글자 인식이 참고란을 못 읽은 점멸 운영(원본 그림으로 확인 · 가르고 세션 11-28)
FIXBLINK = {1062: {'wins': [], 'all': 1, 'txt': '한남IC 현시도(2010-12) 「24시간 점멸운영」 — 두 판독 확인'}, 292: {'wins': [['0000', '0500']], 'all': 0, 'txt': '참고란 「점멸 시간대(00:00~05:00) 변경, 북측 A연등지점」 — 본 교차로인지 연등 지점만인지 글로 갈리지 않아 그 시간 값을 숨김(원본 그림 확인)'}, 1151: {'wins': [['0000', '0500']], 'all': 0, 'txt': '시간제 점멸운영(00:00~05:00) — 원본 그림 확인'}, 6318: {'wins': [['0000', '0500']], 'all': 0, 'txt': '시간제 점멸운영(00:00~05:00) — 원본 그림 확인'}}
# 2026-12-05 점멸인데 계획값이 나오던 곳 · 글자 인식이 놓친 시간제 점멸(모두 원본 그림 눈 확인) — wins [] = 시간 규칙을 담지 못해 늘 숨김
def _fx(wins, txt, red=0, alw=0):
    return dict({'wins': wins, 'all': alw, 'txt': txt + ' — 원본 그림 확인', 'read': 1}, **dict(({'red': 1} if red else {}), **({'ok': 1} if alw else {})))


FIXBLINK.update({c: _fx([], '현시도 칸 「항시점멸」', alw=1) for c in (8566, 8760, 8761, 8762, 6292, 1779)})
FIXBLINK.update({6262: _fx([], '참고란 「항시점멸」과 시차제 계획이 같은 장에 있어 서로 어긋남 — 확인 전이라 값을 숨김'), 1909: _fx([], '본 교차로(A) 지점은 「황색 점멸」(B·C 지점은 계획대로)', alw=1),
    8552: _fx([], '「등교시간대 08:00~09:00 정상운영 · 그 외 시간대 항시점멸」'), 9173: _fx([], '「평일 08:00~09:00 정상 운영 · 그 외 시간대 적색점멸」', red=1),
    3387: _fx([['0000', '0500']], '참고란 「00:00~05:00 시간제 점멸」'), 1750: _fx([['0100', '0500']], '참고란 「시간제점멸(01:00~05:00)」'), 1755: _fx([['0100', '0500']], '참고란 「심야 황색 점멸 01:00~05:00」'),
    8288: _fx([['2000', '0700']], '참고란 「시간제 점멸(20:00~익일07:00) · 전방향 적색점멸」', red=1), 8650: _fx([['2200', '0600']], '참고란 「심야시간대(22:00~06:00) 점멸운영」')})
# 특수 표 글이 잡히지만 원본에서 「해제·삭제」인 장
NOOVR = {392, 552, 6929, 6931}
BLINKOK = json.load(open(os.path.join(KB, 'tgis_read', 'blink_ok.json'), encoding='utf-8')) if os.path.exists(os.path.join(KB, 'tgis_read', 'blink_ok.json')) else {}
KIDBL = {}
# 딸린 신호 자리 확인(원본 위치도 + T-GIS 좌표) — 참고란이 가리키는 연등 지점이 이 자리
SITEKID = {7004: {'wins': [['0000', '0500']], 'all': 0, 'read': 1, 'txt': '참고란 「시간제 점멸운영(00:00~05:00) 남측 연등지점」 — 원본 확인(이 자리가 남측 연등)'}, 1164: {'wins': [], 'all': 1, 'ok': 1, 'read': 1, 'txt': '참고란 「북측 연등 A지점 전일점멸 운영」 — 원본 확인(이 자리가 북측 연등)'}}
# 밤 점멸 — 참고란 글과 위치도(원본 확인 2026-11-29)로 어느 자리가 점멸인지 정한 곳. 부모: None = 이 자리는 점멸 아님
def _fw(a, b, t, red=0):
    return dict({'wins': [[a, b]], 'all': 0, 'read': 1, 'txt': t + ' — 원본 확인'}, **({'red': 1} if red else {}))
_ALL = '참고란 「시간제 점멸운영(00:00~05:00) 본교차로·연등 포함」'
SITEPAR = {1177: _fw('0000', '0500', _ALL), 1182: _fw('0000', '0500', _ALL + ' · 전방향 적색점멸(2024.01)', 1), 4683: _fw('0000', '0500', '참고란 「메인 및 서측연등」 · 전방향 적색점멸(2024.01)', 1), 1126: _fw('0000', '0500', '참고란 「메인 및 연등」 · 전방향 적색점멸(2024.01)', 1), 1160: _fw('0000', '0500', _ALL), 7055: _fw('0000', '0500', _ALL + ' · 전방향 적색점멸(2024.01)', 1), 1188: _fw('0000', '0500', '참고란 「시간제 점멸운영(00:00~05:00)」(횡단보도 한 곳)'), 7264: _fw('2200', '0600', '참고란 「시간제 점멸운영(22:00~익일06:00) A지점만」 — 이 자리가 A(주 교차로)'), 1031: None, 292: None}
SITEKID.update({4693: _fw('0000', '0500', _ALL), 1184: _fw('0000', '0500', _ALL + ' · 전방향 적색점멸(2024.01)', 1), 6716: _fw('0000', '0500', _ALL), 5711: _fw('0000', '0500', _ALL + ' · 전방향 적색점멸(2024.01)', 1),
    4682: _fw('0000', '0500', '참고란 「메인 및 서측연등」(이 자리가 서측) · 전방향 적색점멸(2024.01)', 1), 4680: _fw('0000', '0500', '참고란 「메인 및 연등」 · 전방향 적색점멸(2024.01)', 1), 4692: _fw('0000', '0500', '참고란 「메인(B), 연등(A,C) 포함」'), 6369: _fw('0000', '0500', '참고란 「메인(B), 연등(A,C) 포함」'),
    7579: _fw('0000', '0500', '참고란 「메인(B) 및 연등(A,C) 포함」'), 8518: {'wins': [], 'all': 1, 'ok': 1, 'read': 1, 'txt': '참고란 「북측 연등지점 항시점멸 운영(2025.09)」 — 원본 확인(이 자리가 북측)'},
    4031: _fw('0100', '0500', '참고란 「시간제 점멸운영(01:00~05:00) 동측 연등교차로」 — 이 자리가 동측'), 6720: _fw('0100', '0500', '참고란 「남측 연등지점 시간제 점멸운영(01:00~05:00)」(이 자리가 남측) · 전방향 적색점멸(2024.01)', 1),
    7463: _fw('0000', '0500', '참고란 「점멸 00:00~05:00 북측 A연등지점」·「전방향 적색점멸(2024.01)」 — 이 자리가 북측', 1), 6372: _fw('0000', '0500', '참고란 「B지점(서측) 시간제 점멸 00:00~05:00 전방향 적색점멸」 — 이 자리가 서측 B', 1),
    4992: {'none': 1}, 7416: {'none': 1}})
# 둔치주차장(1909) 연등 — 위치도 서→동 C·B·A(본). 서측 C(6724)만 심야 점멸, B(7221)는 점멸 아님
SITEKID.update({6724: _fw('0100', '0500', '참고란 「심야 시간제 점멸(01:00~05:00) 서측(C) 연등만」'), 7221: {'none': 1}})
# 2026-12-05 「시간·범위 확인 안 됨」으로 남아 있던 점멸 표기를 원본 그림(참고란·6현시 칸)으로 읽은 것 — 취소선 줄은 없는 것으로 본다
def _fa(t, red=0):
    return dict({'wins': [], 'all': 1, 'ok': 1, 'read': 1, 'txt': t + ' — 원본 확인'}, **({'red': 1} if red else {}))
_RED = ' · 「점멸운영시 전방향 적색점멸(2024.01)」'
_P1205 = {7258: _fw('0000', '0500', '참고란 「점멸 00:00~05:00」' + _RED, 1), 3458: _fw('2000', '0700', '참고란 「20:00~07:00 메인 점멸운영」' + _RED, 1), 6260: _fw('0100', '0500', '참고란 「시간제 점멸 평일·주말 01:00~05:00 로 변경(2016.08)」'),
    7438: _fw('0000', '0500', '참고란 「심야점멸 운영(00:00~05:00) 주방향 남-북 황색」'), 7439: _fw('0000', '0500', '참고란 「심야점멸 운영(00:00~05:00)」'), 8489: _fw('0000', '0500', '참고란 「00:00~05:00 심야 점멸신호운영」' + _RED, 1),
    8207: _fw('0000', '0400', '참고란 「심야 시간 점멸운영(00:00~04:00)」' + _RED, 1), 8787: _fw('0000', '0500', '참고란 「심야 시간 점멸운영(00:00~05:00)」'), 2042: _fw('0000', '0500', '참고란 「점멸 시간대 변경(→ 00~05시)」'),
    2805: _fw('0000', '0500', '참고란 「점멸운영(00시-05시)」'), 7949: _fw('0000', '0400', '참고란 「시간제 점멸운영(00:00~04:00)」'), 5188: _fw('2300', '0700', '참고란 「23:00~07:00 황색 점멸운영」'),
    8012: _fw('2100', '0700', '참고란 「정상신호운영(07:00~21:00) 그 외 시간대 점멸운영」' + _RED, 1), 8472: _fw('0900', '0800', '참고란 「08:00~09:00 정상운영 그 외 시간대 점멸운영」'),
    4774: _fw('0900', '0800', '6현시 칸 「등교시간대 08:00~09:00 정상운영 · 그 외 시간대 점멸(보행자작동)」' + _RED, 1), 8706: _fw('0900', '0800', '6현시 칸 「등교시간대 08:00~09:00 정상운영 · 그 외 시간대 점멸(보행자작동)」' + _RED, 1),
    7411: _fa('참고란 「항시점멸 운영중(2016.12)」'), 7522: _fa('참고란 「항시점멸 운영 · 주방향 남북 황색(부방향 적색)」'), 7441: _fa('참고란 「main 및 동측 연등지점 항시점멸 운영(2018.05)」'), 7841: _fa('참고란 「메인지점 항시점멸 운영(2023.05)」'),
    1661: _fa('참고란 「항시 점멸 운영」' + _RED, 1), 5248: _fa('참고란 「항시 점멸 운영 · 주방향 서→동 황색(부방향 적색)」'), 6129: _fa('참고란 「전일제 점멸운영」'), 6630: _fa('참고란 「항시 점멸운영」'), 5492: _fa('참고란 「전일 점멸운영중」'),
    5258: _fa('참고란 「항시점멸운영 · 주방향 동서 황색」'), 5432: _fa('참고란 「전일 점멸운영」'), 8585: _fa('6현시 칸 「상시 점멸신호운영」'), 7580: _fa('6현시 칸 「항시점멸운영」'), 9090: _fa('6현시 칸 「상시점멸운영」'),
    # 점멸이 아닌 것으로 읽은 자리 — 해제·취소선·다른 지점
    2177: None, 2168: None, 6276: None, 6268: None, 1789: None, 5919: None, 1254: None, 2002: None}
assert not set(_P1205) & set(SITEPAR)
SITEPAR.update(_P1205)
_K1205 = {7442: _fa('참고란 「서측 연등지점 항시점멸(2017.06) · main 및 동측 항시점멸(2018.05)」'), 7443: _fa('참고란 「서측 연등지점 항시점멸(2017.06) · main 및 동측 항시점멸(2018.05)」'), 7581: _fa('6현시 칸 「B지점 항시점멸운영」(이 자리가 동측 B)'), 8122: {'none': 1},
    7114: {'wins': [], 'all': 1, 'read': 1, 'q': 1, 'txt': '참고란은 「20:00~07:00 메인 점멸」만 적음 — 이 연등 지점의 점멸 여부 확인 안 됨'},
    9092: {'wins': [], 'all': 1, 'read': 1, 'q': 1, 'txt': '참고란 「연등 C 전일 보행자작동 신호기(2025.07 현재 점멸운영 중)」 — 이 자리가 C 인지 확인 안 됨'}}
assert not set(_K1205) & set(SITEKID)
SITEKID.update(_K1205)
# 2026-12-05 동작 연등 검수에서 찾은 빠진 점멸(원본 확인)
assert 1660 not in SITEPAR and not {1659, 6375} & set(SITEKID)
SITEPAR[1660] = _fw('0000', '0500', _ALL + _RED, 1)
SITEKID.update({1659: _fw('0000', '0500', _ALL + _RED, 1), 6375: _fw('0000', '0500', '참고란 「연등지점 시간제 점멸 운영(00:00~05:00)」(「메인 및」은 취소선)' + _RED, 1)})
# 2026-12-05 글자 인식이 「점멸」을 깨뜨려 읽어 빠졌던 곳 — 점멸 표시 없는 1,123장의 참고란을 키워 다시 읽고(tgis-blink-scan.py) 원본 그림으로 확인. 취소선·「해제」 줄은 없는 것으로 본다
def _t(h, red=0):
    return '참고란 「%s」' % h + (_RED if red else '')
_P1205B = {c: _fw(a, b, _t(h, r), r) for c, a, b, h, r in (
    (8226, '2200', '0600', '시간제 점멸운영(22:00~익일06:00)', 1), (8506, '2200', '0600', '시간제 점멸운영(22:00~익일06:00)', 1), (9165, '2200', '0600', '시간제 점멸운영(22:00~익일06:00)', 1),
    (6911, '0100', '0500', '시간제 점멸운영(01:00~05:00)', 1), (5958, '0000', '0500', '시간제 점멸운영(00:00~05:00)', 1), (1670, '0000', '0500', '시간제 점멸운영(00:00~05:00)', 1),
    (7492, '0000', '0500', '점멸 시간대(00:00~05:00) 변경', 1), (1155, '0000', '0500', '시간제 점멸운영(00:00~05:00)', 0), (6283, '0000', '0500', '시간제 점멸운영(00:00~05:00)', 0),
    (6922, '0000', '0500', '시간제 점멸운영(00:00~05:00)', 0), (1650, '0000', '0400', '시간제 점멸운영(00:00~04:00) 본교차로', 0),
    (5407, '0000', '0500', '메인 및 연등지점 시간제 점멸운영(00:00~05:00) · 메인 주방향 남북 황색', 0), (4663, '0000', '0400', '메인 및 연등지점 시간제 점멸운영(00:00~04:00) · 주방향 동서 황색', 0))}
_P1205B[1098] = _fa('참고란 「교통정체 증가로 항시 점멸(2021.11)」' + _RED, 1)
_P1205B[6629] = _fa('참고란 「상시점멸운영」(날짜 없는 「주방향 동서 황색」 줄보다 2024.01 적색 점멸 줄을 따름)' + _RED, 1)
assert not set(_P1205B) & set(SITEPAR)
SITEPAR.update(_P1205B)
_K1205B = {6989: _fw('0000', '0400', '참고란 「시간제 점멸운영(00:00~04:00) 북측 연등지점」 — 이 자리가 북측'),
    1651: _fw('0000', '0400', '동작구종합행정타운 현시도 「시간제 점멸운영(00:00~04:00) 남측 연등지점」'),
    2008: {'wins': [], 'all': 1, 'read': 1, 'q': 1, 'txt': '현시도에 이 연등(B)이 「항시 점멸운영 중」과 「20:00~익일07:00 점멸」(참고란 2020.03 · 현시 칸) 두 가지로 적힘 — 확인 안 됨'}}
assert not set(_K1205B) & set(SITEKID)
SITEKID.update(_K1205B)
# T-GIS 연동 부모 코드가 새 현시도보다 옛것인 연등 — 원본으로 확인한 부모로 바꾼다. 1651: 상도지구대(1650) 「남측 연등 B지점 분리(2025.05)」 · 동작구종합행정타운(9116) 「남측 80m 연등지점」
PARFIX = {1651: 9116}
# 2026-12-05 마포·중구·종로 새로 실은 곳 — 점멸 표기가 잡힌 곳과 점검 도구가 낸 곳의 참고란을 원본 그림으로 확인
def _w5(a, b, h, red=0):
    return _fw(a, b, '참고란 「%s」' % h + (' · 적색점멸 기재' if red else ''), red)
_P1205C = {c: _w5(a, b, h, r) for c, a, b, h, r in (
    (7222, '0100', '0400', '시간제 점멸신호 운영(01:00~04:00) · 주방향(동-서) 황색, 부방향 적색', 0), (6695, '0000', '0500', '시간제 점멸 운영(00:00~05:00), 그 밖은 항시그린', 0),
    (5443, '0000', '0500', '시간제 점멸운영(00:00~05:00)(적색점멸)', 1), (5019, '0000', '0500', '시간제 점멸운영(00:00~05:00)(적색점멸)', 1),
    (7090, '0000', '0500', '시간제 점멸운영(00:00~05:00)(2020.03)', 0), (2493, '0000', '0500', '시간제 점멸운영(00:00~05:00) - 메인, 연등', 0),
    (6172, '2200', '0500', '시간제 점멸 운영(22:00~05:00)', 0), (6424, '0100', '0400', '시간제 점멸신호 운영(01:00~04:00), 메인 및 연등 포함 적색 점멸', 1),
    (954, '0000', '0500', '시간제 점멸운영(00:00~05:00)(2019.07)', 0), (3196, '0100', '0400', '시간제 점멸운영(01:00~04:00) · 주방향 남-북 황색', 0),
    (8790, '2300', '0500', '시간제 점멸운영(23:00~05:00)', 0), (961, '0000', '0500', '시간제 점멸운영(00:00~05:00)(2020.03)', 0),
    (6147, '2000', '0700', '시간제 점멸운영(20:00~07:00)(2020.03)(전방향 적색점멸)', 1), (7788, '2000', '0700', '전 요일 20:00~07:00 점멸 · 주방향(남-북) 황색', 0),
    (7923, '0100', '0500', '시간제 점멸운영(01:00~05:00)', 0), (7925, '0100', '0500', '시간제 점멸운영(01:00~05:00)', 0), (7924, '0100', '0500', '시간제 점멸 운영(01:00~05:00)(2018.10)', 0),
    (8127, '0100', '0500', '시간제 점멸 운영(01:00~05:00)(2019.04) · 주도로 남-북 황색', 0), (911, '0000', '0500', '시간제 점멸운영(00:00~05:00)(20.03) · 주방향 남-북 황색(부방향 적색)', 0),
    (1947, '0100', '0400', '시간제 점멸운영(01:00~04:00)(2017.11) · 주방향 동-서 황색', 0), (8622, '2000', '0600', '시간제 점멸운영(20:00~06:00)', 0))}
_P1205C[724] = _fa('참고란 「항시점멸운영(22.11)」')
_P1205C[6963] = _fa('참고란 「항시점멸」(소방관서 긴급신호)')
_P1205C[5657] = _fa('참고란 「항시점멸 · 전방향 적색점멸」', 1)
_P1205C[6168] = _fa('참고란 「항시 점멸(황색)」')
_P1205C[7540] = {'wins': [['1000', '2200']], 'all': 0, 'read': 1, 'q': 1, 'txt': '참고란 「청계천 차 없는 거리 운영 시 점멸 — 토·일 14:00~22:00 · 공휴일 10:00~22:00」 — 요일을 가르지 못해 모든 날 10~22시 값을 숨김'}
_P1205C[6147] = {'wins': [], 'all': 1, 'read': 1, 'q': 1, 'red': 1, 'txt': '참고란 「시간제 점멸운영(20:00~07:00)(전방향 적색점멸)」 아래 지워지지 않은 빨간 줄 「임시 수동점멸(20.04.16. 시설재정비 필요, 종로서요청)」 — 지금도 유효한지 확인 안 됨'}
_P1205C.update({5277: None, 802: None, 3095: None})   # 시간제 점멸 「해제」(2014.04 · 2015.04 · 2017.07) — 옛 시간대를 점멸로 읽었던 곳
assert not set(_P1205C) & set(SITEPAR)
SITEPAR.update(_P1205C)
_K1205C = {6517: _w5('0100', '0400', '시간제 점멸신호 운영(01:00~04:00), 메인 및 연등 포함 적색 점멸', 1)}
_K1205C.update({c: {'wins': [], 'all': 1, 'read': 1, 'q': 1, 'txt': '본 교차로 참고란 「항시점멸운영(22.11)」 — 동측 30m 연등(B·C)까지인지 글에 없어 확인 안 됨'} for c in (6953, 7609)})
assert not set(_K1205C) & set(SITEKID)
SITEKID.update(_K1205C)
# 2026-12-05 참고란에 점멸 「해제」가 적혔는데 시간대만 읽어 점멸로 숨기던 곳(원본 그림 확인) — 딸린 신호도 그 글을 따르지 않는다
REL1205 = (1647, 1292, 1297, 1290, 3941, 6279, 4781, 181, 1278, 1753, 1362, 1646)
assert not set(REL1205) & set(SITEPAR)
SITEPAR.update({c: None for c in REL1205})
# T-GIS 부모 코드가 옛것 — 압구정역(155) 현시도 「동측 연등 분리(2020.10)」: 압구정현대아파트(1695)는 딸린 신호로 싣지 않는다
# 같은 까닭 — 난곡중(1361·6992): 미성초교(1362) 「서측 연등 2개 지점 분리(2023.08)」 · 장지공영차고지입구(8953): 특수전사령부앞(6279) 「남측 연등분리(2021.10)」(좌표로 맞춤)
UNLINK = {1695, 1361, 6992, 8953}
assert 2827 not in SITEPAR
SITEPAR[2827] = _fw('2100', '0700', '참고란 「시간제점멸 운영(21:00~07:00)(황색점멸)」')
# 2026-12-05 성동·광진·강북·도봉 — 점멸 줄 원본 그림 확인(글자 인식이 시간대를 못 읽었거나 지점 하나의 점멸을 교차로 전체로 읽은 곳)
_P1205D = {
    4898: _fw('2200', '0700', '참고란 「시간제 점멸운영(22:00~07:00)(적색점멸)」', 1),
    7405: _fw('0000', '0400', '참고란 「시간제 점멸운영(00-04시)」'),
    4888: _fw('2000', '0700', '참고란 「시간제 점멸운영(20~07시) — 주방향 적색점멸」', 1),
    4859: _fw('0000', '0500', '참고란 「시간제 점멸운영(00:00~05:00)(적색점멸), A,B지점」 · 「(00:00~07:00) B지점 삭제(2026.05.)」', 1),
    6161: _fw('2000', '0700', '참고란 「시간제 점멸운영(2020.03) (07:00~20:00 정상운영, 그 외 황색 점멸운영)」'),
    8684: _fa('참고란 「항시점멸 · 보행자작동신호기 운영」'),
    8894: _fa('참고란 「항시 점멸 · 보행자 작동신호기 운영」'),
    985: None,   # 「ⓐ지점 항시 점멸」 — 지점 하나(차량보조등)의 점멸이지 교차로 전체가 아님
}
assert not set(_P1205D) & set(SITEPAR)
SITEPAR.update(_P1205D)
# 2026-12-05 성북·동대문·서대문·노원 — 점멸 줄 원본 그림 확인
_P1205E = {
    6444: _fw('0000', '0500', '참고란 「00:00~05:00 점멸운영」(24시간 보행자작동신호기)'),
    3402: _fw('0000', '0500', '참고란 「시간제 점멸 운영(00~05)(2014.3) · 주방향 남-북 황색점멸, 부방향 적색점멸」'),
    6446: _fw('0000', '0500', '참고란 「00:00~05:00 점멸운영 … 적색점멸」(「05:00~00:00 주기운영방식 해제」는 지운 줄)', 1),
    3364: _fw('0000', '0500', '참고란 「시간제 점멸운영시간 변경(00:00~05:00)(2014.3) 본교차로 및 연등포함 적색점멸」', 1),
    5705: _fw('0100', '0500', '참고란 「A지점 시간제 점멸 운영(01~05)(적색점멸), B지점 정상운영(2024.07)」', 1),
    3985: _fa('참고란 「상시 점멸 운영」'),
    4084: _fa('참고란 「항시 점멸 · 주방향 남-북간 황색점멸(부방향 적색점멸)」'),
    3562: {'wins': [], 'all': 1, 'read': 1, 'q': 1, 'red': 1, 'txt': '참고란 「시간제 점멸운영 연등포함(00:00~04:00)(전방향 적색점멸)」 · 「A지점 삼선5구역 주택재개발 정비사업 관련 A지점(00:00~24:00)(전방향 적색점멸)」 — 지금도 종일 점멸인지 확인 안 됨'},
    4369: None,   # 「시간제 점멸운영(01:00~05:00), B지점」 — 연등 한 지점만
    274: None,    # 「동측 연등지점 시간제 점멸운영」 — 연등 한 지점만
    6033: None,   # 「시간제 점멸운영(00:00~05:00), B지점만」 — 연등 한 지점만
}
assert not set(_P1205E) & set(SITEPAR)
SITEPAR.update(_P1205E)
# 2026-12-05 중랑·은평·양천·강서 — 점멸 줄 원본 그림 확인
_P1205F = {
    7244: _fw('0000', '0400', '참고란 「A, B지점 시간제 점멸 운영(00~04시) · 주방향 남-북 황색점멸, 부방향(동-서) 적색점멸」'),
    6880: _fw('0100', '0500', '참고란 「시간제 점멸 운영(01~05시) · 주방향 남북간 황색점멸(부방향 적색점멸)」'),
    6047: _fa('참고란 「전일점멸 및 보행자작동신호기 설치[즉시 방식]」'),
    6062: _fw('0000', '0500', '참고란 「시간제 점멸 운영(00~05시) · 주방향 동서간 황색 점멸(부방향 적색점멸)」'),
    2888: None,   # 「연등 B지점 시간제 점멸 운영(17:00~19:00)」 — 연등 한 지점만
    3816: None,   # 「시간제 점멸운영(1:00~05:00) 메인, 북연등 해제(2014.03 경찰서 요청)」
    3257: None,   # 「동측 및 서측 연등 A, C지점 시간제 점멸운영(00:00~05:00)」 — 연등 지점만
    3117: None,   # 「시간제 점멸운영 해제(2020.03)」
    5645: _fw('0100', '0500', '참고란 「시간제 점멸 운영(01~05시) · 점멸운영시 전방향 적색점멸(2024.01)」', 1),
    2898: _fw('0000', '0500', '참고란 「A, B지점 시간제 점멸 운영(00~05시) · 점멸운영시 전방향 적색점멸(2024.01.)」', 1),
    5349: _fw('0000', '0400', '참고란 「시간제 점멸 운영(00~04시)」'),
    5654: _fw('0000', '0500', '참고란 「시간제 점멸 운영(00~05시) · 주방향 동서간 황색 점멸(부방향 적색점멸)」'),
    5831: _fw('0000', '0500', '참고란 「시간제 점멸 운영(00~05시) · 주방향 동서간 황색 점멸(부방향 적색점멸)」'),
    6247: _fw('2200', '0730', '참고란 「시간제 신호운영(07:30~22:00) 이외 시간 점멸 운영」'),
    8809: _fw('0000', '0500', '참고란 「심야시간 점멸운영(00:00~05:00) · 점멸운영시 전방향 적색점멸(2024.01.)」', 1),
    8019: {'wins': [], 'all': 1, 'read': 1, 'q': 1, 'red': 1, 'txt': '참고란 「시간제 점멸운영 — 일반신호: 평일 07시~20시 · 점멸신호: 일반신호 이외 시간(전방향 적색점멸)」 — 평일 낮만 신호이고 주말은 종일 점멸로 읽히나 요일을 가르지 못해 종일 숨김'},
    3255: _fw('0000', '0500', '참고란 「시간제 점멸 운영(00~05) · 주방향(북-남) 적색점멸, 부방향(동-서) 적색점멸」', 1),
    3264: _fw('0000', '0400', '참고란 「시간제 점멸운영(00~04) · 주방향 남-북 황색점멸, 부방향 동-서 적색점멸」 · 00~04시 보행자작동'),
    3845: None,   # 「시간제 점멸운영 해제(2018.06)」
    3013: _fw('0000', '0400', '참고란 「시간제점멸 00:00~04:00 · 주방향 남북간 황색점멸(부방향 적색점멸)」'),
    6954: _fa('참고란 「항시 점멸」'),
    2933: _fw('0000', '0500', '참고란 「시간제 점멸운영(00:00~05:00)」 · 「점멸운영시 전방향 적색점멸(2024.01)」(별도 검수에서 찾음)', 1),
}
assert not set(_P1205F) & set(SITEPAR)
SITEPAR.update(_P1205F)
# 옛 현시도만 있는 연등 — 같은 시설의 새 현시도가 부모 번호로 있어 옛 계획을 싣지 않고 딸린 신호로 둔다(6557 2013년 판 「전일제 적색 점멸」 ← 6558 2023년 판 「전일제 녹색 · 보행자 작동」 · 원본 확인 2026-12-05)
OLDKID = {6557}
# 최신 현시도 참고란 「제어기 철거」 — 신호가 아니므로 지도에 싣지 않는다(원본 확인)
REMOVED = {6944: '2025.07 제어기 철거'}
# 긴급차 출동 신호 — 평상시에는 주기 신호가 아니다(출동 때만 적색) · 계획값을 주기 신호처럼 띄우면 실제와 다르다(2026-12-05 별도 검수)
EMERG = {5748: '긴급차 출동 신호(신월119안전센터) — 현시도 참고란 「평상시에는 항시 직진, 긴급신호시에만 적색 운영」 · 평소 주기 신호가 아니라 계획값을 싣지 않음'}
# 출력물의 TOD 주기 칸이 옛 값인 곳 — 이웃 연동 교차로가 모든 줄에서 패턴표 주기와 같을 때만 그 값(아래 nb_resolve 가 구울 때마다 다시 확인)
NBFIX = {1100: [6941, 994, 1099, 1032, 4677], 1172: [696, 1133, 6913, 8273, 1169, 8968, 4699, 6318], 7926: [696, 6318, 4699, 1169, 1948, 1777, 8273, 1132], 4701: [5925, 9016, 8968, 72, 325, 8273, 1133, 1157], 4703: [9016, 5925, 72, 4704, 8968, 8273, 1133, 1169]}   # 서리풀터널앞·대법원·서초3동우체국·올바로병원·고덕빌딩(T-GIS 코드)
FIXWHY = {5748: EMERG[5748], 4605: '현장 확인(2026-11-29 소유자): 신호등이 작동하는 곳 — T-GIS 에는 경보등으로 올라 있고 현시도 파일이 없어 주기를 알 수 없음. 교통과 확인 필요', 5147: '보행 신호 · 최신 현시도(2010-04-28) 참고란에 「항시 점멸 운영」 — 주기 없음'}
SEEN = {'tg390_20250902_91643': {'11', '14'}}   # 방배역 2026-11-28 그림 확인


def single_reads(done):
    """손 판독 한 번(C_)— 검산(현시 합 = 주기 · 계획 주기 = 패턴 주기)과 글자 인식이 두 번 이상 같게 읽은 칸이 하나도 어긋나지 않을 때만"""
    out = {}
    for cf in glob.glob(os.path.join(KB, 'tgis_read', 'hand_*', 'C_*.json')):
        c = json.load(open(cf, encoding='utf-8')); f = c['file']
        if f in done or c.get('alt') or c.get('sichaje') not in (None, '', [], {}, False): continue
        P = c.get('pat') or {}
        if not P or any(not (sum(q['a']) == sum(q['b']) == q['c']) for q in P.values()): continue
        if any(str(r[2]) not in P or P[str(r[2])]['c'] != r[1] for L in c['tod'].values() for r in L): continue
        bad = 0; seen = 0
        for d in P2:
            jf = os.path.join(d, f + '.json')
            if not os.path.exists(jf): continue
            m = json.load(open(jf, encoding='utf-8'))
            for k, L in (m.get('tod') or {}).items():
                for r in L: seen += 1; bad += r not in c['tod'].get(k, [])
            for n, q in (m.get('pat') or {}).items():
                if n not in P: bad += 1; continue
                seen += 1; bad += zcut(q['a']) != zcut(P[n]['a']) or zcut(q['b']) != zcut(P[n]['b']) or (q.get('off') is not None and q['off'] != P[n]['off'] and n not in SEEN.get(f, ()))
        if bad == 0 and seen >= 8: out[f] = dict(c, checked=seen)
        else: print('손 한 번 판독 보류', f, '어긋남', bad, '맞대 본 칸', seen)
    return out


def main():
    global OUT
    if '--out' in sys.argv: i = sys.argv.index('--out'); OUT = os.path.abspath(sys.argv[i + 1]); del sys.argv[i:i + 2]
    man = []
    if '--manual' in sys.argv: man = sys.argv[sys.argv.index('--manual') + 1:]
    T = json.load(open(os.path.join(ROOT, 'data', 'tgis-seoul.json'), encoding='utf-8'))
    # 손에 있는 A008 파일 뒤에 새로 생긴 교차로(T-GIS 지도 WFS 에서 받음 · 07_API키/신호앱/tgis_read/tgis_new_*.json)
    have0 = {int(r[0]) for r in T['items']}
    for jf in sorted(glob.glob(os.path.join(KB, 'tgis_read', 'tgis_new_*.json'))):
        T['items'] += [r[:8] for r in json.load(open(jf, encoding='utf-8'))['items'] if int(r[0]) not in have0]
    tg = {int(r[0]): r for r in T['items']}
    # T-GIS 지도에서 지금 받은 이름·자리가 앞선다(소유자 2026-11-28 「t-gis 기준으로」 · 옛 파일에는 바뀌기 전 이름이 남아 있음)
    live = [f for f in glob.glob(os.path.join(KB, 'tgis_read', 'raw_wfs_*live*.json')) + glob.glob(os.path.join(KB, 'tgis_read', 'raw_wfs_5gu_*.json'))]
    if live:
        from pyproj import Transformer
        tr9 = Transformer.from_crs('EPSG:5181', 'EPSG:4326', always_xy=True); n9 = 0
        for jf in sorted(live, key=lambda f: f.rsplit('_', 1)[1]):
            for q in json.load(open(jf, encoding='utf-8'))['items']:
                r = tg.get(int(q[0]))
                if not r or not (q[1] or '').strip(): continue
                lo9, la9 = tr9.transform(q[7], q[8]); nm9 = q[1].strip()
                if r[1] != nm9 or abs(r[2] - la9) > 0.0002 or abs(r[3] - lo9) > 0.00025: n9 += 1; r[1] = nm9; r[2] = round(la9, 6); r[3] = round(lo9, 6)
        print('T-GIS 지금 이름·자리로 바꾼 곳', n9)
    ksc = {str(x['no']): str(x.get('day') or '').replace('-', '') for x in json.load(open(KSC, encoding='utf-8'))['items']}
    M = manual_pairs(man)
    S1 = single_reads(set(M))
    for f, c in S1.items(): M[f] = dict(c, one=1)
    SD = json.load(open(os.path.join(ROOT, 'data', 'sigdir-seoul.json'), encoding='utf-8'))
    POL = {str(s9['no']): s9 for s9 in json.load(open(os.path.join(ROOT, 'data', 'signal-tod-seoul.json'), encoding='utf-8'))['spots']}
    files = {}
    for p in [p for d9 in ORIG for p in glob.glob(os.path.join(d9, '*.pdf'))]:
        m = re.match(r'tg(\d+)_(\d{8})_(\d+)\.pdf$', os.path.basename(p))
        if not m: continue
        c, d, seq = int(m.group(1)), m.group(2), int(m.group(3))
        files.setdefault(c, []).append((d, seq, os.path.splitext(os.path.basename(p))[0]))
    items = []; fail = []; how = {'auto': 0, 'hand': 0, 'check': 0}; skip5 = 0
    for c, L in sorted(files.items()):
        if c in OLDKID: continue
        L.sort()
        row = tg.get(c)
        if not row: fail.append([c, '', L[-1][2], 'T-GIS 교차로 목록에 없음']); continue
        cits = row[6]; nm = row[1]
        cand = []
        for d, seq, base in L:
            src = None; why = ''
            h = [M[base]] if base in M else [v for k, v in M.items() if k.startswith('tg_') and re.sub(r'^tg_0*(\d+)_.*', r'\1', k) == str(cits) and d in k]
            if h:
                a = h[0]
                src = {'no': a['no'], 'day': a.get('day'), 'tod': a['tod'], 'pat': a['pat'], 'labels': {k: [v] for k, v in a['todLabel'].items()}, 'special': {'4': 30}, 'how': 'check' if a.get('one') else 'hand', 'alt': a.get('alt'), 'sichaHand': a.get('sichaHand'), 'lblfix': a.get('lblfix')}
            else:
                for pd in P2:
                    jf = os.path.join(pd, base + '.json')
                    if os.path.exists(jf):
                        m = json.load(open(jf, encoding='utf-8'))
                        if m['bad']: why = ' ; '.join(m['bad'][:3])
                        else: src = dict(m, how='auto')
                        break
                else:
                    why = '2차 판독 없음'
            if src is None: cand.append((None, d, seq, base, why)); continue
            pl, err = plans_of(src['labels'], src['tod'], src.get('special'))
            if err: cand.append((None, d, seq, base, err)); continue
            no = str(src.get('no') or '')
            # 출력물 번호 ≠ 지도 번호여도 그 T-GIS 자리의 최신 현시도이므로 싣는다(번호는 지도 것) — 소유자 11-28
            key = str(cits or no)
            if not key or key == '0': key = 'T%d' % c
            used = set(r[2] for p in pl for r in p['rows'])
            nt = notes(base)
            if not nt['read']: cand.append((None, d, seq, base, '참고 글을 읽지 못함')); continue
            if nt['ovr'] and base not in SPECIAL and c not in NOOVR: cand.append((None, d, seq, base, '참고란에 시간대 특수 표(운영자개입·특수TOD)가 있는데 아직 옮기지 않음')); continue
            mm = [(r[0], r[1], r[2]) for p in pl for r in p['rows'] if str(r[2]) not in src['pat'] or src['pat'][str(r[2])]['c'] != r[1]]
            if mm and src['how'] != 'hand': cand.append((None, d, seq, base, '출력물의 요일 계획 주기 ≠ 패턴 주기 %s' % (mm[:2],))); continue
            hol = [p for p in pl if p['hol']]
            if len(hol) > 1 and any(p['rows'] != hol[0]['rows'] for p in hol):
                sp9 = sorted((src.get('special') or {}).items(), key=lambda x: -x[1])
                win = [p for p in hol if sp9 and p['k'] == int(sp9[0][0]) and sp9[0][1] >= 20]
                if not win: cand.append((None, d, seq, base, '특수일 계획이 둘이고 특수일 표로 못 가림')); continue
                for p in hol: p['hol'] = p is win[0]
            pat = {n: {'c': q['c'], 'off': q['off'], 'a': zcut(q['a']), 'b': zcut(q['b'])} for n, q in src['pat'].items() if int(n) in used}
            it0 = {'no': key, 'c': c, 'nm': nm, 'lat': row[2], 'lon': row[3], 'filed': d, 'day': src.get('day'), 'plans': pl, 'pat': pat, 'how': src['how']}
            if src.get('alt'): it0['alt'] = {'name': src['alt']['name'], 'win': src['alt']['win'], 'pat': {n: {'c': q['c'], 'off': q['off'], 'a': zcut(q['a']), 'b': zcut(q['b'])} for n, q in src['alt']['pat'].items() if int(n) in used}}
            if (nt['sicha'] or src.get('sichaHand')) and not src.get('alt'): it0['sicha'] = 1
            if nt['ped']: it0['ped'] = 1
            if src.get('lblfix'): it0['lblfix'] = src['lblfix']
            if nt['blink']: it0['blink'] = nt['blink']
            if c in FIXBLINK: it0['blink'] = dict(FIXBLINK[c])
            # 참고란 글(글자 인식 · 판독 인용)을 모아 연등·지점 점멸과 적색 점멸을 본다
            bk = BLINKOK.get(str(c)); raw9 = ((it0.get('blink') or {}).get('txt') or '') + ' ' + ((bk or {}).get('quote') or '')
            site9 = bool(re.search('연등|지점|[동서남북]측', raw9))
            if bk:   # 참고란을 두 판독(A·B)이 같게 읽은 것이 글자 인식보다 앞선다
                if bk['kind'] == 'none': it0.pop('blink', None)
                else:
                    q9 = bk['quote'] or ''; w9 = bk['wins'] or ([] if '철거' in q9 else wins_in(q9))
                    it0['blink'] = {'wins': w9, 'all': 0 if w9 else 1, 'txt': q9, 'read': 1}
                    if bk['kind'] == 'always': it0['blink'].update({'all': 1, 'ok': 1})
                    if bk['kind'] == 'unsure': it0['blink']['q'] = 1
            if it0.get('blink'):
                b9 = it0['blink']
                if not b9.get('read') or (site9 and not b9.get('ok') and re.search('연등|지점만|[동서남북]측', b9.get('txt') or '') and '메인' not in (b9.get('txt') or '')): b9['q'] = 1
                n9 = raw9.replace(' ', '')
                if '전방향' in n9 and '적색점멸' in n9: b9['red'] = 1
            # 부모의 점멸 판정이 「없음」·시간창이어도 연등·지점 점멸 글이 있으면 딸린 신호는 따로 「확인」(그 시간에 값 숨김)
            if site9 and '예비' not in raw9:
                w8 = [] if re.search('항시|전일|상시', raw9) else wins_in(raw9)
                KIDBL[c] = {'wins': w8, 'all': 0 if w8 else 1, 'txt': raw9.strip()[:120] + ' (연등·지점 점멸 표기 — 이 자리 해당 여부 확인 필요)', 'q': 1}
            if c in REL1205: KIDBL.pop(c, None)
            if c in SITEPAR:
                if SITEPAR[c]: it0['blink'] = dict(SITEPAR[c])
                else: it0.pop('blink', None)
            if mm: it0['mm'] = sorted({'%s/%d/%d' % r for r in mm})
            it0['_base'] = base
            cand.append((it0, d, seq, base, ''))
        top = max(x[1] for x in cand)
        newest = [x for x in cand if x[1] == top]
        if c in PICK: newest = [x for x in newest if x[2] == PICK[c]] or newest
        # 같은 날 파일이 여럿이면 마지막에 올린 것(번호가 가장 큰 것)이 자료 — 소유자 2026-11-28 「맨 마지막 것이 자료」
        newest.sort(key=lambda x: x[2]); last = newest[-1]
        if not last[0]: fail.append([c, cits, last[3], last[4] or '같은 날 마지막 파일을 읽지 못함']); continue
        it = last[0]
        meas = (SD.get('tod') or {}).get(it['no']) or []
        ok, n = tdata_match(it, meas)
        # 소유자 2026-11-28 「맨 마지막 것이 자료 · 겁먹지 말고」 — 실측과 달라도 최신 현시도를 싣는다(td 는 카드 참고로만)
        it['td'] = [ok, n]
        if it.get('mm'):
            fx = mm_resolve(it, meas, POL.get(it['no']))
            if fx: it['mmfix'] = fx
        if it['no'] in ksc and it['filed'] <= ksc[it['no']]: skip5 += 1; continue
        if it['no'] in ksc: it['newer'] = 1
        if it['c'] in EMERG: fail.append([it['c'], it['no'], it['nm'], EMERG[it['c']]]); continue
        how[it['how']] += 1; items.append(it)
    for x in items:
        if x['c'] in NBFIX:
            near = [y for y in items if y['c'] in NBFIX[x['c']]]
            fx = nb_resolve(x, near)
            if fx: x['mmfix'] = dict(fx, **(x.get('mmfix') or {}))
            print('이웃 확인', x['nm'], '%d/%d 줄' % (len(fx), len(x.get('mm') or [])))
    # 계획 주기 ≠ 패턴 주기에서 다른 근거가 없는 줄 — 소유자 2026-11-29 「맨 마지막 값(패턴표)이 현재 값」(서울 전체 · FK-SIG-PATVAL)
    nown = 0
    for x in items:
        for key in x.get('mm') or []:
            if key in (x.get('mmfix') or {}): continue
            pc = (x['pat'].get(key.split('/')[2]) or {}).get('c')
            if pc: x.setdefault('mmfix', {})[key] = [pc, '패턴표 값이 지금 값(소유자 현장 기준 2026-11-29)']; nown += 1
    print('패턴표 값으로 본 줄(소유자 기준)', nown)
    items = [x for x in items if x['c'] not in REMOVED]
    nos = [x['no'] for x in items]
    dup = set(n for n in nos if nos.count(n) > 1)
    # 같은 출력물 번호가 둘이면 한 제어기 — 연등 아닌 쪽 · 그다음 최신 현시도 하나만 남기고 나머지 자리는 딸린 신호로(소유자 11-28 「맨 마지막 것이 자료」)
    keep = {}; dropto = {}
    for n in dup:
        L = sorted([x for x in items if x['no'] == n], key=lambda x: ('연등' not in tg[x['c']][1], x['filed']))
        keep[n] = L[-1]['c']
        for x in L[:-1]: fail.append([x['c'], x['no'], x['nm'], '같은 번호의 최신 현시도(%s)를 씀' % L[-1]['filed']]); dropto[x['c']] = L[-1]['c']
    items = sorted([x for x in items if x['no'] not in dup or keep[x['no']] == x['c']], key=lambda x: int(x['no']) if x['no'].isdigit() else 10 ** 7 + x['c'])
    # 딸린 신호(연등) — T-GIS 연동 부모 코드가 실린 교차로인 것. 부모의 요일 계획·주기만 보인다(현시값은 부모 것이라 싣지 않는다)
    byc = {x['c']: x for x in items}
    kids = []; kid0 = 0
    SD0 = json.load(open(os.path.join(ROOT, 'data', 'sigdir-seoul.json'), encoding='utf-8'))
    SG0 = json.load(open(os.path.join(ROOT, 'data', 'signal-tod-seoul.json'), encoding='utf-8'))['spots']
    oth = [(SD0['pts'][k][0], SD0['pts'][k][1], str(k)) for k in SD0['pts'] if SD0['its'].get(k)] + [(float(x['lat']), float(x['lon']), str(x['no'])) for x in SG0]
    def same_sig(la, lo, pno):
        # 50m 안 다른 자료의 신호가 부모 자신이거나 그 연등의 T-Data 번호(앞자리 하나 + 부모 번호 · 예 21552 = 1552)일 때만 같은 신호로 본다
        pn = str(pno)
        for a, b, n in oth:
            if ((a - la) * 111000) ** 2 + ((b - lo) * 88400) ** 2 > 2500: continue
            if n == pn or (n.isdigit() and pn.isdigit() and len(n) == 5 and n[0] in '23456789' and int(n) % 10000 == int(pn)): return True
        return False
    # T-GIS 에 부모 고리가 빈 연등 — 이름에서 「(연등)n」을 뗀 이름이 같은 실린 교차로가 400m 안에 하나뿐이면 그 부모로 본다(2026-11-28 · 서원초교(연등) 등)
    bynm = {}
    for x in byc.values(): bynm.setdefault(re.sub(r'\s', '', tg[x['c']][1] if x['c'] in tg else x['nm']), []).append(x)
    def par_by_name(nm, la, lo):
        m = re.match(r'^(.+?)\(연등\)\d*$', re.sub(r'\s', '', nm))
        if not m: return None
        L = [x for x in bynm.get(m.group(1), []) if ((x['lat'] - la) * 111000) ** 2 + ((x['lon'] - lo) * 88400) ** 2 <= 160000]
        return L[0]['c'] if len(L) == 1 else None
    for r in T['items']:
        c, nm, la, lo, par, cits = r[0], r[1], r[2], r[3], r[4], r[6]
        if c in dropto: par = dropto[c]   # 같은 출력물 번호 — 남긴 쪽 계획으로 도는 자리
        elif (not par or par == c or par not in tg) and '연등' in nm and c not in byc: par = par_by_name(nm, la, lo) or par
        if c in PARFIX: assert PARFIX[c] in byc; par = PARFIX[c]
        if c in UNLINK: par = 0
        if par and par != c and par in byc and c not in byc and (not cits or str(cits) not in nos) and '경보' not in nm:
            # 교차로 번호가 빈 연등(T-GIS 코드로) — 다른 자료의 신호가 50m 안에 있으면 같은 신호로 보고 겹쳐 그리지 않는다
            if not cits: kid0 += 1
            kb = SITEKID.get(c) or KIDBL.get(byc[par]['c'])
            kids.append([str(cits) if cits else 'T%d' % c, c, nm, la, lo, byc[par]['no']] + ([kb] if kb else []))
    red9 = set()
    for x in items:
        if all_red(x['c'], x['filed']):
            red9.add(x['no'])
            if x.get('blink'): x['blink'] = dict(x['blink'], red=1)
    for k in kids:
        if k[5] in red9 and len(k) > 6 and not k[6].get('none'): k[6] = dict(k[6], red=1)
    print('전방향 적색점멸 기재', len(red9))
    # 값이 없는 신호 교차로(받은 구역: 서초·방배서 관할 + 동작·관악구) — 지도에 회색 점과 까닭
    SG = json.load(open(os.path.join(ROOT, 'data', 'signal-tod-seoul.json'), encoding='utf-8'))['spots']
    have = [(x['lat'], x['lon']) for x in items] + [(k[3], k[4]) for k in kids] + [(float(x['lat']), float(x['lon'])) for x in SG] + [(float(x['lat']), float(x['lon'])) for x in json.load(open(KSC, encoding='utf-8'))['items']] + [(SD['pts'][k][0], SD['pts'][k][1]) for k in SD['pts'] if SD['its'].get(k)]
    havec = {x['c'] for x in items} | {k[1] for k in kids}
    haven = set(SD['its']) | {str(x['no']) for x in SG} | set(ksc) | {x['no'] for x in items}
    why_f = {str(r[0]): r[3] for r in fail}
    miss = []
    haveW = [(x['lat'], x['lon']) for x in items] + [(k[3], k[4]) for k in kids if k[1] not in dropto] + [(float(x['lat']), float(x['lon'])) for x in SG] + [(float(x['lat']), float(x['lon'])) for x in json.load(open(KSC, encoding='utf-8'))['items']] + [(SD['pts'][k][0], SD['pts'][k][1]) for k in SD['pts'] if SD['its'].get(k)]   # 경보등은 같은 번호로 옮겨 온 옛 자리에 가려지지 않게
    inv = {}
    for jf in glob.glob(os.path.join(KB, '교통과_원본', 'tgis_*', 'tgis_inventory_*.json')):
        for k, L in json.load(open(jf, encoding='utf-8'))['items'].items():
            if L: inv[int(k)] = len(L)
    for r in T['items']:
        c, nm, la, lo, par, pe, cits, gu = r[:8]
        if not (pe in (340, 380) or gu in (590, 620, 650, 680, 170, 710, 560, 11590, 11620, 11650, 11680, 11170, 11710, 11560)): continue
        kk = str(tg[par][6]) if par and par != c and par in tg and str(tg[par][6]) in ksc and c not in havec and str(cits) not in SD['its'] else ''
        if kk:
            miss.append([str(cits or ''), c, nm, la, lo, '딸린 신호(연등) — 「%s」(교통과 현시도 · 번호 %s) 계획으로 돕니다' % (tg[par][1], kk), kk]); continue
        if c in havec or (cits and str(cits) in haven) or any(abs(a - la) < 0.0004 and abs(b - lo) < 0.0005 and ((a - la) * 111000) ** 2 + ((b - lo) * 88400) ** 2 <= 900 for a, b in (haveW if '경보' in nm else have)): continue
        if c in REMOVED: continue
        w = why_f.get(str(c), '')
        if c in FIXWHY: why = FIXWHY[c]
        elif c in UNLINK: why = 'T-GIS 에는 딸린 신호로 올라 있으나 옛 부모 현시도에 「분리」로 적힘 — 이 자리의 현시도 없음'
        elif c in files: why = '현시도는 받았으나 값을 확정하지 못함(판독 대기)' if '실측' not in w else '현시도와 실측 주기가 크게 달라 싣지 않음'
        elif inv.get(c): why = 'T-GIS 에 옛 현시도만 있어 싣지 않음 — 교통과 확인 필요'
        elif '경보' in nm: why = '경보(점멸) 신호 — 신호 계획표가 없는 곳'
        elif False: why = '딸린 신호(연등) — 「%s」(교통과 현시도 · 번호 %s) 계획으로 돕니다. 그 교차로 카드를 보십시오' % (tg[par][1], tg[par][6])
        elif par and par != c: why = '딸린 신호(연등) — 부모 교차로의 계획을 아직 싣지 못함'
        else: why = 'T-GIS 에 현시도 파일이 없음 — 교통과 확인 필요'
        miss.append([str(cits or ''), c, nm, la, lo, why])
    # 이동류 번호표(tgis-mv-bake.py · 두 겹 확인) · 특수TOD 표(SPECIAL)
    MVF = os.path.join(KB, 'tgis_read', 'mv_grid.json')
    MVG = json.load(open(MVF, encoding='utf-8'))['sheets'] if os.path.exists(MVF) else {}
    nmv = nsp = ns9 = na9 = nalt = 0; nmis = []; KM9 = {}; KH9 = {}
    ALTF = os.path.join(KB, 'tgis_read', 'sicha_alt_20261129.json')   # 「시차 시간계획」 표 + 시차 시간대(눈 확인 · 실측 대조)
    SA = json.load(open(ALTF, encoding='utf-8'))['sheets'] if os.path.exists(ALTF) else {}
    for x in items:
        b9 = x.pop('_base', None)
        if b9 in SA and not x.get('alt') and SA[b9]['no'] == x['no']:
            x['alt'] = {k: SA[b9][k] for k in ('name', 'win', 'pat', 'why') if k in SA[b9]}; x.pop('sicha', None); na9 += 1
        if b9 in SPECIAL:
            x['sp'] = [{'wd': w[0], 'from': w[1], 'to': w[2], 'c': w[3], 'a': w[4], 'b': w[5] or w[4], 'off': w[6], **({'md': w[7]} if len(w) > 7 else {}), **({'why': OWNER[b9]} if b9 in OWNER else {})} for w in SPECIAL[b9]]; ns9 += 1
        g = MVG.get(b9)
        if not g or 'bad' in g or x['no'] in MVSKIP: continue
        # 번호표가 이 계획(일반)의 것인지 — 이동류가 적힌 현시 칸은 어느 패턴에선가 시간이 있어야 하고, 시간이 있는 현시는 칸 안이어야 한다(두 표 양식의 시차용 번호표를 거름)
        nc9 = len(g['g'][0]); used9 = {k for q in x['pat'].values() for s9 in (q['a'], q['b']) for k, v in enumerate(s9) if v}
        cols9 = [bool(g['g'][0][k] or g['g'][1][k]) for k in range(nc9)]
        for j9, (k, _) in sorted(enumerate(g.get('cut') or []), reverse=True): e9 = k + j9; cols9[e9:e9 + 2] = [cols9[e9] or cols9[e9 + 1]]   # 쪼갠 칸은 되붙여 현시값과 맞댄다
        moved9 = {k for k, v in enumerate(cols9) if v}; nc9 = len(cols9)
        if moved9 - used9 or any(k >= nc9 for k in used9): nmis.append(x['no']); continue
        x['mv'] = {k: g[k] for k in ('g', 'y', 'ar')}
        if g.get('mp') is not None: x['mv']['mp'] = g['mp']
        for k in ('rt', 'diag', 'act', 'ap'):
            if g.get(k) and not (k == 'act' and x['no'] in ACTOFF): x['mv'][k] = 1
        if g.get('split'): x['mv']['split'] = 1; nsp += 1
        if g.get('cut'): x['mv']['cut'] = g['cut']
        for k9, v9 in (g.get('kids') or {}).items():
            KM9[k9] = dict(v9, p=x['no'])
        for k9, v9 in (g.get('kph') or {}).items():
            KH9[k9] = dict(v9, p=x['no'])
        A9 = g.get('alt')
        if A9:
            if not x.get('alt') and A9.get('win'):
                x['alt'] = {'name': A9['name'], 'win': A9['win'], 'pat': {n: {'c': q['c'], 'off': q['off'], 'a': q['a'], 'b': q['b']} for n, q in x['pat'].items()}, 'why': A9.get('why') or '현시도 그림의 「시차」 방향 — 현시값은 일반과 같고 그 시간대에는 방향이 다르다'}; x.pop('sicha', None)
            if x.get('alt'):
                ca9 = [bool(A9['g'][0][k] or A9['g'][1][k]) for k in range(len(A9['g'][0]))]
                for j9, (k, _) in sorted(enumerate(A9.get('cut') or []), reverse=True): e9 = k + j9; ca9[e9:e9 + 2] = [ca9[e9] or ca9[e9 + 1]]
                ua = {k for q in x['alt']['pat'].values() for s9 in (q['a'], q['b']) for k, v in enumerate(s9) if v}
                if any(k >= len(ca9) for k in ua) or {k for k, v in enumerate(ca9) if v} - ua: nmis.append(x['no'] + '시차')
                else:
                    x['alt'] = dict(x['alt'], mv={k: A9[k] for k in ('g', 'y', 'ar', 'mp', 'cut') if k in A9}); nalt += 1
                    for k in ('rt', 'diag', 'act', 'ap'):
                        if x['mv'].get(k): x['alt']['mv'][k] = 1
        nmv += 1
    print('이동류 번호표 붙임', nmv, '(현시 안에서 나뉨', nsp, ') · 특수TOD', ns9, '/', len(SPECIAL), '· 번호표가 계획과 안 맞음', len(nmis), nmis[:30], '· 시차 시간표 붙임', na9, '/', len(SA), '· 시차 번호표', nalt)
    # 원본 그림 확인(2026-12-05 검수) — 참고란에 보행자 작동 신호기 「철거」가 적힌 곳(「철거 예정」은 그대로 둠) · 현시 그림(남·북)과 번호표(북 빠짐)가 어긋난 장은 방향 번호표를 싣지 않는다
    for x in items:
        if x['c'] in (683, 926, 4902, 5277, 5437, 6307, 1832, 1830, 1997, 5395, 1137, 1646, 6074, 5915, 4185, 834, 740, 741, 243): x.pop('ped', None)
        if x['c'] == 8572: x.pop('mv', None); x.pop('mmfix', None)
    # 반포대교남단(연등)1(24032) — 2012년의 옛 현시도가 따로 남아 있어 교차로로 실렸으나 지금은 4032 현시도의 B·C 지점 → 딸린 신호로
    for x in [x for x in items if str(x['no']) == '24032']:
        kids.append([x['no'], x['c'], x['nm'], x['lat'], x['lon'], '4032'])
    items[:] = [x for x in items if str(x['no']) != '24032']
    # 딸린 신호의 부모 번호 바로잡기(2026-11-30) — 24822 수협은행양재(연등)은 4822 의 B지점(번호 뒤 네 자리·이름) · T4998 선암IC(연등)2 는 선암IC 에서 57m(493 장에는 그 지점이 없음)
    PFIX = {'24822': '4822', 'T4998': '78'}
    for q in kids:
        if str(q[0]) in PFIX: q[5] = PFIX[str(q[0])]
    # 부모 번호가 4km 밖인 항목은 딸린 신호로 싣지 않는다
    for q in [q for q in kids if str(q[0]) == 'T1189']:
        miss.append(['', q[1], q[2], q[3], q[4], '현시도를 찾지 못함 — T-GIS 목록의 부모 번호(%s)가 4km 밖이라 확인 필요' % q[5]])
    kids = [q for q in kids if str(q[0]) != 'T1189']
    PHM = {'259': {'tx': ['램프(북→남서) 녹색', '보행 5m(버튼을 누른 때)', '램프(북→남서) 녹색'], 'note': '보행자 작동 신호기(주기식) — 버튼을 누르지 않으면 보행 현시에도 램프가 녹색일 수 있습니다. 비스듬한 램프라 방향별 초는 세지 않습니다.'}}
    WHYM = {'500': '좌회전 감응·건너뛰기 운영이라 서울시 실시간이 계획보다 최대 14초 일찍 바뀝니다 — 남은 초를 세지 않습니다. (1현시 남→서 좌회전 · 2현시 동→서 직진·좌회전 · 3현시 동서 직진)',
            '4682': '전일 보행자 작동 신호기 — 버튼을 누른 때만 차량 녹색 16초 → 황색 3 → 적색 3 → 보행이 들어오고 평소에는 차량(북서→남동 램프) 녹색이 이어져, 남은 초를 셀 수 없습니다.'}
    for x in items:
        if x['no'] in PHM and 'mv' not in x: x['ph'] = PHM[x['no']]
        if x['no'] in WHYM: x['nowhy'] = WHYM[x['no']]
    BY9 = {x['no']: x for x in items}; kidmv = {}; kbad = []
    for k9, v9 in KM9.items():
        kk = [q for q in kids if str(q[0]) == k9]; x = BY9[v9['p']]
        n9 = lambda g: len(g['g'][0]) - sum(2 if isinstance(c[1], list) else 1 for c in g.get('cut') or [])
        used9 = lambda P: {i for q in P.values() for s9 in (q['a'], q['b']) for i, v in enumerate(s9) if v}
        if not kk or str(kk[0][5]) != v9['p'] or any(i >= n9(v9) for i in used9(x['pat'])): kbad.append(k9); continue
        A9 = v9.get('alt')
        if A9 and any(i >= n9(A9) for i in used9(x['alt']['pat'] if x.get('alt') and 'win' not in A9 else x['pat'])): kbad.append(k9 + '시차'); continue
        kidmv[k9] = v9
    kidph = {}
    for k9, v9 in KH9.items():
        kk = [q for q in kids if str(q[0]) == k9]; x = BY9[v9['p']]
        n1 = max(i + 1 for q in x['pat'].values() for s9 in (q['a'], q['b']) for i, v in enumerate(s9) if v)
        if not kk or str(kk[0][5]) != v9['p'] or k9 in kidmv or len(v9['tx']) < n1: kbad.append(k9 + '글'); continue
        kidph[k9] = v9
    print('딸린 신호 번호표', len(kidmv), '· 현시 글', len(kidph), '· 못 붙임', kbad)
    # 옛 연등 지우기(2026-11-30 소유자 「신호기가 겹쳐 있는데」) — 연등을 떼어 제어기를 새로 세우면 T-GIS 목록에 옛 연등 항목이 남아 겹쳐 보인다(참고란 「효령아파트 연등 분리, 교차로 신설」).
    # 부모가 아닌 다른 계획 교차로 25m 안에 있고 부모 현시도에 지점 줄도 없는 딸린 신호는 싣지 않는다 → dups 에 남김
    AN9 = [(str(x['no']), x['lat'], x['lon']) for x in items] + [(str(x['no']), x['lat'], x['lon']) for x in json.load(open(os.path.join(ROOT, 'data', 'sig-ksc-seocho.json'), encoding='utf-8'))['items']]
    dups = []; keep9 = []
    for q in kids:
        near9 = sorted((math.hypot((q[3] - la) * 111000, (q[4] - lo) * 88000), no) for no, la, lo in AN9 if no not in (str(q[0]), str(q[5])) and abs(q[3] - la) < 0.0004 and abs(q[4] - lo) < 0.0004)
        if near9 and near9[0][0] < 25 and str(q[0]) not in kidmv and str(q[0]) not in kidph: dups.append([q[0], q[2], near9[0][1]])
        else: keep9.append(q)
    kids = keep9
    print('겹친 옛 연등 뺌', len(dups), dups)
    doc = {'schema': 'tg-sig-tgis/2', 'made': datetime.date.today().isoformat(),
           'source': '서울시 교통안전시설물관리시스템(T-GIS) 교차로별 신호현시도 — 표준신호제어기데이터베이스 출력물 판독(서초·강남·동작·관악·용산·송파구와 둘레)',
           'note': '계획값이다 — 감응·수동 운영 중에는 실제와 다를 수 있다. 어느 현시가 어느 방향인지는 items[].mv(이동류 번호표)가 있는 곳만 읽었다. 옵셋만으로 「몇 초 남음」·연동 속도를 계산하지 않는다. filed = T-GIS 에 올라온 파일 날짜 · day = 출력물에 적힌 날짜(못 읽으면 null). how auto = 글자 인식 네 벌에서 두 번 이상 같은 값 · hand = 따로 두 번 손 판독이 같은 값.',
           'fields': 'items[].sp[참고란 특수TOD(why 가 있으면 참고란 표가 아니라 그 글의 근거) — md(MMDD)가 있으면 그 날짜에만 · 그 요일(wd 0 일 … 6 토 · 7 = 특수일에는 요일과 상관없이)·시각(from~to · from > to 면 자정을 넘김)에는 계획 줄 대신 c 주기·a/b 현시값·off 옵셋 · 평일 창은 공휴일 제외] · items[].mv{g[위 줄 현시 칸마다 이동류 번호, 아래 줄] 1 동→남 좌·2 서→동 직·3 남→서 좌·4 북→남 직·5 서→북 좌·6 동→서 직·7 북→동 좌·8 남→북 직(위 = 북 · 위 줄 = pat.a · 아래 줄 = pat.b), y[황색 위·아래 줄], ar[전적색], mp 주현시(연동 기준 현시 · 0 = 1현시 — 옵셋은 이 현시가 시작하는 때), split 1 = 현시 안에서 보행·고정으로 나뉨(방향별 녹색 초를 셈하지 않음), cut[[원래 현시 칸(0…), 앞 토막 초]] = 원본에 적힌 초로 그 현시를 둘로 쪼갠 곳 — g·y·ar 칸 수가 현시 수보다 그만큼 많고 pat 의 그 현시값은 [앞 토막 초, 나머지] 로 나눠 읽는다(mp 는 쪼갠 뒤 칸 번호), rt 우회전 칸 있음(뺌), diag 비스듬한 길, act 감응·스킵 운영 글 있음(실제 초가 다를 수 있음), ap 앞막힘 검지기·예방제어 글 있음(밀리면 일찍 적색)} · items[{newer 1 = 교통과 5곳 자료(sig-ksc-seocho)보다 새 파일, no 교차로 번호, c T-GIS 교차로 코드, nm, lat, lon, filed YYYYMMDD, day YYYY-MM-DD|null, plans[{k TOD 번호, label 출력물 머리 글, wd[0 일 … 6 토], hol 공휴일·특수일도 이 계획, rows[[시작 HHMM, 주기, 패턴]]}], pat{패턴: {c 주기, off 연동(옵셋), a[A링 현시별 초], b[B링]}}, how, ph{tx[현시마다 켜지는 것], note} = 방향 번호표 없이 현시 순서만 세는 본 교차로, nowhy 남은 초를 세지 않는 까닭(글), alt{name, win{TOD 번호:[HHMM 부터, 까지]}, pat, mv{g, y, ar, mp, cut?} = 시차 시간대의 번호표(있는 곳만)} 그 시간대에는 pat 대신 alt.pat, sicha 1 = 출력물에 「시차」 운영 표기가 있고 그 값은 읽지 않음, ped 1 = 보행자 작동 신호기 표기 · blink{wins[[HHMM,HHMM]…], all 1=전일·항시, txt 글자 인식 조각} = 점멸 운영 표기(그 시간대에는 계획값을 보이지 않는다 · 시간을 모르거나 전일이면 늘 보이지 않는다) · miss[[번호|'', T-GIS 코드, 이름, 위도, 경도, 까닭, (있으면) 부모 교통과 번호]] = 받은 구역에서 값이 없는 신호 교차로 · 부모 교통과 번호가 있으면 지도는 신호등으로 그린다, td[T-Data 실측 주기와 ±1초 맞은 줄, 맞대 본 줄 — 0,0 이면 맞대 보지 못함]}] · 실측 10줄 넘게 보고 절반도 못 맞으면 싣지 않는다(80% 미만은 카드에 경고 · 소유자 2026-11-28 「현시도 날짜대로」) · how check = 손 판독 한 번 + 검산 + 글자 인식과 어긋남 0 · mm[] = 출력물 안에서 계획 주기 ≠ 패턴 주기인 줄(두 번 손 판독이 같은 장만 · 카드에 경고) · kids[[교차로 번호, T-GIS 코드, 이름, 위도, 경도, 부모 교차로 번호]] = 딸린 신호(연등) — 부모의 계획·주기로 돈다 · kidph{딸린 번호: {pt 지점, tx[부모 현시마다 켜지는 것(글)], note, p 부모 번호}} = 방향별 초를 확정하지 못한 지점 — 부모 현시 길이·1현시 시작으로 「지금 몇 현시」만 센다 · kidmv 의 cut 길이는 초 | [앞, 가운데] | {t 뒤 토막 초} | {c 앞 현시부터 이어지는 총 초}, alt{…, win?} = 시차 때의 번호표 · dups[[딸린 번호, 이름, 대신하는 교차로 번호]] = 떼어 새로 세운 교차로와 겹쳐 kids 에서 뺀 옛 연등 · kidmv{딸린 번호: {g, y, ar, cut?, pt 지점, p 부모 번호, note? 카드에 보이는 말, noc? 1 = 상시 녹색이라 초를 세지 않음}} = 부모 현시도의 그 지점 줄에서 읽은 번호표(있는 곳만 · g 두 링은 같은 칸 · 현시값은 부모 pat) · 7번째 칸이 있으면 이 자리의 점멸 표기(부모 것 대신)',
           'items': items, 'kids': kids, 'kidmv': kidmv, 'kidph': kidph, 'dups': dups, 'miss': miss}
    json.dump(doc, open(OUT, 'w', encoding='utf-8', newline=''), ensure_ascii=False, separators=(',', ':'))
    with open(FAIL, 'w', encoding='utf-8') as f:
        f.write('T-GIS코드\t교차로번호\t파일\t까닭\n')
        for r in fail: f.write('\t'.join(str(v) for v in r) + '\n')
    print('딸린 신호', len(kids), '(번호 없는 연등', kid0, ')', '· 값 없음 표시', len(miss), {m[5][:12]: sum(1 for x in miss if x[5] == m[5]) for m in miss})
    print('실음 %d (자동 %d · 손 %d) · 교통과 5곳 따로 %d · 실패 %d · %d KB' % (len(items), how['auto'], how['hand'] + how['check'], skip5, len(fail), os.path.getsize(OUT) // 1024))


if __name__ == '__main__':
    main()
