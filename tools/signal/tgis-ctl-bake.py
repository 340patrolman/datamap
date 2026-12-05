# -*- coding: utf-8 -*-
# 🗄 신호 제어기 함 위치 — 서울시 교통신호제어기 공개 자료(OA-15538 · A061_P) → data/tgis-ctl.json
#   py -3.12 -I -X utf8 -W ignore tools/signal/tgis-ctl-bake.py
#   재료(저장소 밖) = 07_API키/tgis_open/A061/x/ — 서울 열린데이터광장(이용허락범위 제한 없음 · 파일일 2021-08-09 · 마지막 기록 2021-07) · 좌표 EPSG:5186 · EUC-KR
#   화면에 보이는 것(VIEW_CDE 002)만. 싣는 것: 자리·종류·현시 형식·교차로 번호·이름·구 — 제조사·지번·관리번호는 싣지 않는다.
#   부호표 = OA-15541 공통코드(A061_KND_CDE · CTR_FRM_CDE)
#   2026-12-05 소유자 「신호기컨트롤박스 위치도 표시해줘」
import os, sys, site, json, datetime
sys.path.append(site.getusersitepackages())
import shapefile
from pyproj import Transformer

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def find_raw():
    d = os.path.dirname(ROOT)
    for _ in range(3):
        p = os.path.join(d, '07_API키', 'tgis_open', 'A061', 'x', 'A061_P')
        if os.path.isfile(p + '.shp'): return p
        d = os.path.dirname(d)
    raise SystemExit('원자료(07_API키/tgis_open/A061/x/A061_P.shp)를 못 찾음')


LON0, LAT0, KX, KY = 127.01, 37.49, 88800.0, 111000.0
KIND = {'001': '전자', '002': '일반', '004': '표준', '005': '연동제어기', '006': '가변제어기', '007': '철거대상', '008': '관리외제어기', '009': '신신호', '010': '임시'}
FORM = {'001': '2현시', '002': '3현시', '003': '4현시', '004': '5현시', '005': '6현시', '006': '7현시', '008': '단순보행', '009': '점멸'}
GU = {'110': '종로', '140': '중', '170': '용산', '200': '성동', '215': '광진', '230': '동대문', '260': '중랑', '290': '성북', '305': '강북', '320': '도봉', '350': '노원', '380': '은평', '410': '서대문', '440': '마포', '470': '양천', '500': '강서', '530': '구로', '545': '금천', '560': '영등포', '590': '동작', '620': '관악', '650': '서초', '680': '강남', '710': '송파', '740': '강동'}
tr = Transformer.from_crs('EPSG:5186', 'EPSG:4326', always_xy=True)

r = shapefile.Reader(find_raw(), encoding='cp949')
names = [f[0] for f in r.fields[1:]]
items, skip, last = [], 0, ''
for i, rec in enumerate(r.iterRecords()):
    d = dict(zip(names, rec))
    s = r.shape(i)
    if d.get('VIEW_CDE') != '002' or not s.points:
        skip += 1; continue
    lo, la = tr.transform(*s.points[0])
    if not (126.7 < lo < 127.3 and 37.4 < la < 37.72):
        skip += 1; continue
    css = d.get('CSS_NUM')
    items.append([round((lo - LON0) * KX, 1), round(-(la - LAT0) * KY, 1), str(d.get('A061_KND_C') or ''), str(d.get('CTR_FRM_CD') or ''),
                  int(css) if str(css).isdigit() else 0, str(d.get('CTR_NAM') or '').strip(), GU.get(str(d.get('GU_CDE') or ''), '')])
    for k in ('CAE_YMD', 'ONLINE_YMD'):
        v = str(d.get(k) or '')
        if v.isdigit() and v > last: last = v
items.sort(key=lambda a: (a[6], a[4], a[0]))
out = {'schema': 'tg-tgis-ctl/1', 'source': '서울특별시 교통신호제어기 정보(서울 열린데이터광장 OA-15538 · 이용허락범위 제한 없음)', 'asof': '2021-08', 'last': last,
       'fields': 'x,z(지도 세계좌표 m),종류코드,현시형식코드,교차로번호,이름,구', 'kinds': KIND, 'forms': FORM, 'n': len(items), 'note': '2021년 8월 공개 파일이라 그 뒤 옮기거나 바꾼 제어기는 다를 수 있다 · 자리는 제어기 함이지 신호등·교차로 가운데가 아니다', 'made': datetime.date.today().isoformat(), 'items': items}
p = os.path.join(ROOT, 'data', 'tgis-ctl.json')
with open(p, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
print('실음', len(items), '뺌', skip, '마지막 기록', last, '구 빈칸', sum(1 for a in items if not a[6]), os.path.getsize(p), 'B')
