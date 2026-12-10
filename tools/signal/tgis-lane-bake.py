# -*- coding: utf-8 -*-
# 🛣 서초·주변 구 도로 모양(차선·횡단보도·노면 화살표) — 서울시 교통안전시설물 공개 자료 → data/tgis-lane/
#   py -3.12 -I -X utf8 -W ignore tools/signal/tgis-lane-bake.py
#   재료(저장소 밖) = 07_API키/tgis_open/ — 서울 열린데이터광장(이용허락범위 제한 없음 · 출처 표시)
#     차선 A058_L(OA-15537) · 횡단보도 A004_A(OA-15554) · 방향표시 A055_P(OA-15536) · 좌표 EPSG:5186 · EUC-KR
#   GU 목록의 구(서초 650 · 강남 680 · 동작 590 · 관악 620 · 송파 710 · 용산 170 · 영등포 560 — 넓힐 때는 GU 에 한 줄)에서 화면에 보이는 것(VIEW_CDE 002) · 지상·고가(EVE_CDE 001·002). 시설 상태(STAT: 양호·파손·도색·노후)는 모두 그려진 길이라 싣고, CAE_YMD 는 「교체일」이라 거르지 않는다.
#   500m 칸마다 한 파일(크게 확대했을 때만 받는다). 좌표 = 지도 세계좌표(m · x 동, z 남)를 칸 원점에서 0.1m 정수 · 선은 차이값.
#   2026-12-05 소유자 「데이터지도의 도로 모양도 T-GIS 를 참고해 주면 좋겠어」
import sys, os, site, json, math, collections, datetime
sys.path.append(site.getusersitepackages())
import shapefile
from pyproj import Transformer

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def find_raw():
    d = os.path.dirname(ROOT)
    for _ in range(3):
        p = os.path.join(d, '07_API키', 'tgis_open')
        if os.path.isdir(p): return p
        d = os.path.dirname(d)
    raise SystemExit('원자료 폴더(07_API키/tgis_open)를 못 찾음')


RAW = find_raw()
OUT = os.path.join(ROOT, 'data', 'tgis-lane')
LON0, LAT0, KX, KY = 127.01, 37.49, 88800.0, 111000.0
CELL = 500.0
GU = {'650': '서초', '680': '강남', '590': '동작', '620': '관악', '710': '송파', '170': '용산', '560': '영등포'}
tr = Transformer.from_crs('EPSG:5186', 'EPSG:4326', always_xy=True)
# 차선 종류 → 지도 갈래
LANE = {'001': 'm', '002': 'v', '003': 'l', '004': 's', '005': 'b', '006': 'l', '007': 'e', '008': 'n', '009': 'p', '010': 'q', '012': 'g', '014': 'x', '017': 'b'}
# 금지 표지(안전표지 A064_P · OA-15540 · MRK_NUM = 도로교통법 시행규칙 별표6 규제표지 번호) — 이름에 「금지」가 든 것만 · 서초구 안만(이 자료에는 구 칸이 없어 구 경계로 가른다)
#   2026-12-05 소유자 「서초구 관내 금지 표시판은 표시를 해줘 · 확대를 했을 때만」 · 번호·이름은 별표6(2026-12-03 시행본 첨부 hwp)과 대조
BAN = ('201', '202', '203', '204', '205', '205-2', '206', '206-2', '207', '210', '211', '212', '213', '214', '216', '217', '218', '219', '230', '231')
BAN_GU = '서초구'
ARROW = {'005': 'L', '006': 'R', '007': 'S', '008': 'SL', '009': 'SR', '010': 'U', '011': 'LU'}
# 현장 고침(소유자가 현장에서 본 것만 · 공개 자료가 그 뒤 바뀐 길) — 점 둘레 r m 안의 화살표 갈래를 바꾸거나(arrow) 금지 표지를 뺀다(drop_sign)
#   2026-12-05 소유자 「서초역 반포대로 도심방향 1차로 좌회전이 생겼음」 — 남쪽 접근로(북행) 정지선 앞 1차로 직진 → 좌회전 · 그 앞 좌회전금지(214) 표지 뺌
#   교통과 현시도 4039 서초역사거리(2026.01.28)에 이미 「반포대로 좌회전(남북 동시)」 현시가 있다 — 화살표 자료(2021)·표지 자료(2024)가 그 전 것
#   좌회전 전용으로 그렸다(직좌 겸용이면 'SL' 로)
FIELD = [
    # 2026-12-10 소유자 「유턴구간을 없애고 좌회전을 추가 · 좌회전을 막고 있는 황색안전지대도 지우고」 — 좌회전 차로 = 중앙선 옆 옛 유턴 차로(12-05 에는 옆 차로에 그렸었다)
    {'what': 'arrow', 'lat': 37.491534, 'lon': 127.0078124, 'r': 2.0, 'to': 'L', 'why': '서초역 반포대로 북행 1차로 정지선 앞 유턴 → 좌회전(소유자 현장 2026-12-10)'},
    {'what': 'arrow', 'lat': 37.4911584, 'lon': 127.0079939, 'r': 2.0, 'to': 'L', 'why': '같은 차로 뒤쪽 유턴 → 좌회전(소유자 현장 2026-12-10)'},
    {'what': 'drop_zone', 'lat': 37.491611, 'lon': 127.0077707, 'r': 3.0, 'why': '좌회전 차로 머리의 황색 안전지대 없앰(소유자 현장 2026-12-10)'},
    {'what': 'drop_line', 'k': 'u', 'lat': 37.4915048, 'lon': 127.0078036, 'r': 3.0, 'why': '유턴구역선 없앰(소유자 현장 2026-12-10)'},
    {'what': 'add_line', 'k': 'm', 'lat': 37.4916204, 'lon': 127.0077481, 'to_ll': [37.4914068, 127.0078506], 'why': '유턴구역선 자리 = 중앙선(안쪽 줄)'},
    {'what': 'add_line', 'k': 'm', 'lat': 37.4916214, 'lon': 127.0077512, 'to_ll': [37.4914078, 127.0078537], 'why': '유턴구역선 자리 = 중앙선(바깥 줄)'},
    {'what': 'add_line', 'k': 's', 'lat': 37.4916214, 'lon': 127.0077512, 'to_ll': [37.4916299, 127.0077821], 'why': '좌회전 차로 정지선'},
    {'what': 'add_line', 'k': 'n', 'lat': 37.4915808, 'lon': 127.0078045, 'to_ll': [37.4916307, 127.0077815], 'why': '좌회전 차로 옆 차로선을 정지선까지'},
    {'what': 'drop_sign', 'lat': 37.4917402, 'lon': 127.0077824, 'r': 2.0, 'no': '214', 'why': '같은 자리 좌회전금지 표지 — 좌회전 신설로 뺌(소유자 현장 2026-12-05)'},
]


def field_hit(f, x, z):
    fx, fz = (f['lon'] - LON0) * KX, -(f['lat'] - LAT0) * KY
    return math.hypot(x - fx, z - fz) <= f['r']


def world(pts):
    xs, ys = zip(*pts)
    lo, la = tr.transform(xs, ys)
    return [((o - LON0) * KX, -(a - LAT0) * KY) for o, a in zip(lo, la)]


def keep(d):
    return str(d.get('GU_CDE')) in GU and d.get('VIEW_CDE') == '002' and d.get('EVE_CDE') in ('001', '002')


def read(rel):
    r = shapefile.Reader(os.path.join(RAW, rel), encoding='cp949')
    names = [f[0] for f in r.fields[1:]]
    for i, rec in enumerate(r.iterRecords()):
        d = dict(zip(names, rec))
        if keep(d): yield d, r.shape(i)


def simplify(P, tol=0.15):
    if len(P) < 3: return P
    a, b = P[0], P[-1]; L = math.dist(a, b); best, bi = 0, 0
    for i in range(1, len(P) - 1):
        p = P[i]
        d = math.dist(p, a) if L == 0 else abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L
        if d > best: best, bi = d, i
    if best <= tol: return [a, b]
    return simplify(P[:bi + 1], tol)[:-1] + simplify(P[bi:], tol)


def cell_of(x, z): return (int(math.floor(x / CELL)), int(math.floor(z / CELL)))


def enc(P, ox, oz):
    out, px, pz = [], 0, 0
    for k, (x, z) in enumerate(P):
        qx, qz = round((x - ox) * 10), round((z - oz) * 10)
        out += [qx - px, qz - pz]; px, pz = qx, qz
    return out


def new_road_cells():
    # v2.348.0 새 도로 층(data/tgis-road-seocho.json — T-GIS 화면에서 읽은 새 길)이 그리는 자리는 여기서 빼 두 번 그리지 않는다
    f = os.path.join(ROOT, 'data', 'tgis-road-seocho.json'); H = collections.defaultdict(list)
    if not os.path.exists(f): return H
    d = json.load(open(f, encoding='utf-8'))
    for l in d.get('lanes', []):
        a = l[1]; P = [((a[i] - LON0) * KX, -(a[i + 1] - LAT0) * KY) for i in range(0, len(a), 2)]
        for p, q in zip(P, P[1:]):
            n = max(1, int(math.dist(p, q) // 5))
            for i in range(n + 1):
                x, z = p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n; H[(int(x // 20), int(z // 20))].append((x, z))
    return H


NEW = new_road_cells()


def on_new(P):
    def near(p):
        i, j = int(p[0] // 20), int(p[1] // 20)
        return any(math.dist(p, q) < 8 for di in (-1, 0, 1) for dj in (-1, 0, 1) for q in NEW.get((i + di, j + dj), []))
    return bool(NEW) and all(near(p) for p in P)


def ban_area():
    d = json.load(open(os.path.join(ROOT, 'data', 'base', 'sgg.json'), encoding='utf-8'))
    g = [x for x in d['sgg'] if x.get('sido') == '서울특별시' and x.get('name') == BAN_GU]
    assert len(g) == 1, BAN_GU
    return g[0]['rings']


def inside(rings, lo, la):
    n = 0
    for R in rings:
        for (x1, y1), (x2, y2) in zip(R, R[1:] + R[:1]):
            if (y1 > la) != (y2 > la) and lo < x1 + (la - y1) * (x2 - x1) / (y2 - y1): n += 1
    return n % 2 == 1


def main():
    cells = collections.defaultdict(lambda: collections.defaultdict(list))
    n = collections.Counter(); newest = {'lane': '', 'cross': '', 'arrow': '', 'zone': '', 'text': '', 'sign': ''}
    def stamp(k, d):
        for y in (str(d.get('ESB_YMD') or '')[:8], str(d.get('CAE_YMD') or '')[:8]):
            if y.isdigit() and '19000000' < y <= datetime.date.today().strftime('%Y%m%d') and y > newest[k]: newest[k] = y
    for d, s in read(os.path.join('A058_L', 'A058_L')):
        k = LANE.get(str(d.get('A058_KND_C')))
        if not k or not s.points: continue
        stamp('lane', d)
        parts = list(s.parts) + [len(s.points)]
        for a, b in zip(parts, parts[1:]):
            if b - a < 2: continue
            P = simplify(world(s.points[a:b]))
            if on_new(P): n['dup_new'] += 1; continue
            m = P[len(P) // 2] if len(P) > 2 else ((P[0][0] + P[-1][0]) / 2, (P[0][1] + P[-1][1]) / 2)
            c = cell_of(*m); cells[c][k].append(enc(P, c[0] * CELL, c[1] * CELL)); n[k] += 1
    for d, s in read(os.path.join('A004_A_횡단보도', 'A004_A')):
        if not s.points: continue
        stamp('cross', d)
        parts = list(s.parts) + [len(s.points)]
        P = simplify(world(s.points[parts[0]:parts[1]]), 0.3)
        if len(P) < 3: continue
        c = cell_of(sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P))
        cells[c]['c'].append(enc(P, c[0] * CELL, c[1] * CELL)); n['c'] += 1
    for d, s in read(os.path.join('A005', 'A005_A')):
        k = {'001': 'z', '002': 'w'}.get(str(d.get('A005_KND_C')))
        if not k or not s.points: continue
        stamp('zone', d)
        parts = list(s.parts) + [len(s.points)]
        P = simplify(world(s.points[parts[0]:parts[1]]), 0.3)
        if len(P) < 3: continue
        c = cell_of(sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P))
        cells[c][k].append(enc(P, c[0] * CELL, c[1] * CELL)); n[k] += 1
    for d, s in read(os.path.join('A055', 'A055_P')):
        k = ARROW.get(str(d.get('A055_KND_C')))
        if not k or not s.points: continue
        stamp('arrow', d)
        x, z = world(s.points[:1])[0]
        for f in FIELD:
            if f['what'] == 'arrow' and field_hit(f, x, z): k = f['to']; n['field_arrow'] += 1
        # DRN = 수학 각(동 0°·반시계) → 지도(z 남쪽 +)에서의 진행 방향 각(도)
        c = cell_of(x, z); cells[c]['a'].append([round((x - c[0] * CELL) * 10), round((z - c[1] * CELL) * 10), int(round(float(d.get('DRN') or 0))) % 360, k]); n['a'] += 1
    # 노면 문자(A054_P · OA-15535) — 「30」「천천히」「어린이」「보호구역」「일방통행」… 한 점에 한 낱말 · DRN 은 화살표와 같은 수학 각
    for d, s in read(os.path.join('A054_P', 'A054_P')):
        t = str(d.get('CTT') or '').strip()
        if str(d.get('A054_KND_C')) != '001' or not t or len(t) > 10 or not s.points: continue
        stamp('text', d)
        x, z = world(s.points[:1])[0]
        c = cell_of(x, z); cells[c]['t'].append([round((x - c[0] * CELL) * 10), round((z - c[1] * CELL) * 10), int(round(float(d.get('DRN') or 0))) % 360, t]); n['t'] += 1
    # 금지 표지 — [x, z, 번호] · 같은 자리(1m 안)·같은 번호는 한 번만(앞뒤 두 면 등)
    rings = ban_area(); seen = set()
    r9 = shapefile.Reader(os.path.join(RAW, 'A040', 'x', 'A064_P'), encoding='cp949')
    nm9 = [f[0] for f in r9.fields[1:]]
    for i, rec in enumerate(r9.iterRecords()):
        d = dict(zip(nm9, rec)); k = str(d.get('MRK_NUM') or '').strip()
        if k not in BAN or d.get('VIEW_CDE') != '002': continue
        sh = r9.shape(i)
        if not sh.points: continue
        lo, la = tr.transform(*sh.points[0])
        if not inside(rings, lo, la): continue
        x, z = (lo - LON0) * KX, -(la - LAT0) * KY
        if any(f['what'] == 'drop_sign' and f['no'] == k and field_hit(f, x, z) for f in FIELD): n['field_sign'] += 1; continue
        key = (round(x), round(z), k)
        if key in seen: n['r_dup'] += 1; continue
        seen.add(key); stamp('sign', d)
        c = cell_of(x, z); cells[c]['r'].append([round((x - c[0] * CELL) * 10), round((z - c[1] * CELL) * 10), k]); n['r'] += 1
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith('.json'): os.remove(os.path.join(OUT, f))
    idx = {}
    for c, kinds in cells.items():
        name = '%d_%d' % c
        s = json.dumps({'o': [c[0] * CELL, c[1] * CELL], 'k': {k: v for k, v in kinds.items()}}, separators=(',', ':'))
        open(os.path.join(OUT, name + '.json'), 'w', encoding='utf-8', newline='\n').write(s)
        idx[name] = len(s)
    meta = {'schema': 'tg-tgis-lane/1', 'made': datetime.date.today().isoformat(), 'cell': CELL, 'unit': 0.1,
            'fields': {'cells': '칸 이름 → 파일 크기', '칸 파일 o': '칸 원점(지도 세계좌표 m)', '칸 파일 k': 'm 중앙선 · v 가변 · l 차선 · e 길가장자리 · s 정지선 · b 버스전용 · n 진로변경제한 = 선 [dx,dz,…](0.1m 차이값) · p 주차금지선 · q 주정차금지선 · g 주행유도선 · x 정차금지지대 선 · c 횡단보도 테두리 · z 노란 안전지대 · w 흰 안전지대 테두리 · a 화살표 [x,z,방향각(동 0°·반시계),S/L/R/SL/SR/U/LU] · t 노면 문자 [x,z,방향각,글] · r 금지 표지(서초구만) [x,z,도로교통법 시행규칙 별표6 규제표지 번호 — 205-2 = 205의2]'},
            'note': '크게 확대했을 때만 칸 단위로 받아 그린다. 공개 자료의 기록 시점은 newest 칸 — 그 뒤 바뀐 길은 다를 수 있다. 새 도로(tgis-road-seocho)와 겹치는 선은 뺐다.',
            'source': '서울특별시 교통안전시설물(서울 열린데이터광장 · 차선 OA-15537 · 횡단보도 OA-15554 · 방향표시 OA-15536 · 안전지대 OA-15533 공공누리 1유형 · 노면 문자 OA-15535 · 안전표지 OA-15540) · ' + '·'.join(GU.values()) + ' 구',
            'area': '·'.join(GU.values()),
            'newest': newest, 'counts': dict(n), 'field': [{'what': f['what'], 'lat': f['lat'], 'lon': f['lon'], 'why': f['why']} for f in FIELD], 'cells': idx}
    open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8', newline='\n').write(json.dumps(meta, ensure_ascii=False, separators=(',', ':')))
    print('cells', len(idx), 'bytes', sum(idx.values()), 'max', max(idx.values()), dict(n), 'newest', newest)


main()
