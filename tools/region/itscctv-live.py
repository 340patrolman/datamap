# -*- coding: utf-8 -*-
# 데이터 압축지도 v2.454.0 — 📹 살아 있는 CCTV 목록 한 장: 국가교통정보센터 cctvInfo(국도 its + 고속도로 ex · HLS) 2건 → data/sigdir/live-cctv.json (tg-live-cctv/1)
#   왜: 영상 주소는 받은 뒤 2시간쯤이면 끝난다. 구마다 구워 둔 itscctv.json(9일 전)의 주소는 2026-12-26 에 서울 11대가 모두 401 이었다. 한 시간에 한 번 새로 받아 두면 키 없는 기기에서도 열린다.
#   켜고 끄기: data/sky/parts.json 의 cctvlist.on — false(처음 상태)면 아무것도 받지 않고 끝난다. 수집기가 10분마다 새로 읽는 tools/signal/uticims-bake.py 끝에서 부르지만 이 칸이 꺼져 있으면 달라지는 것이 없다.
#   월 호출: 한 시간에 2건 × 730 = 1,460건(운영키 월 10,000건 가운데 · 소통이 4,320건을 쓴다). 개발키(월 100건)로는 켜지 않는다.
#   영상은 받지도 저장하지도 않는다(주소만). 사람·차를 알아보는 일은 하지 않는다.
#   py -3.12 -X utf8 tools/region/itscctv-live.py            켜져 있고 파일이 55분 넘었으면 받는다
#   py -3.12 -X utf8 tools/region/itscctv-live.py now        꺼져 있어도 지금 한 번(시험 · 2건)
#   py -3.12 -X utf8 tools/region/itscctv-live.py age        받은 목록의 주소가 아직 사는지 5대만 두드려 본다(ITS 호출 0건) → 수명 재기
import datetime, json, os, sys, time, urllib.error, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); KB = os.path.join(os.path.dirname(ROOT), '07_API키'); P = os.path.join(ROOT, 'data', 'sigdir', 'live-cctv.json')   # 신호 수집기가 늘 올리는 폴더라 여기에 둔다
BOX = (126.76, 37.41, 127.20, 37.71)   # 서울과 둘레 — 전국 1,801대를 다 넣으면 한 시간마다 0.4MB 라 저장소가 분다
LIFE = 5400                             # 이 시간(초)이 지난 목록은 화면이 쓰지 않는다 — 인증표 2시간에서 넉넉히 뺀 값

def key():
    k = json.load(open(os.path.join(KB, 'keys.json'), encoding='utf-8-sig'))['its']; return (k if isinstance(k, str) else next(iter(k.values()))).strip()

def pick(js, typ, box=BOX):
    o = []
    for x in ((js.get('response') or {}).get('data') or []):
        try: lon, lat = float(x['coordx']), float(x['coordy'])
        except (KeyError, TypeError, ValueError): continue
        u = x.get('cctvurl') or ''
        if u.startswith('https://') and box[0] <= lon <= box[2] and box[1] <= lat <= box[3]: o.append([(x.get('cctvname') or '').strip(), round(lon, 5), round(lat, 5), u, typ])
    return o

def make(items, now):
    return {'schema': 'tg-live-cctv/1', 'at': int(now), 'made': datetime.datetime.fromtimestamp(now, datetime.timezone(datetime.timedelta(hours=9))).strftime('%Y-%m-%d %H:%M'), 'life': LIFE,
            'source': '국가교통정보센터(ITS) CCTV 정보 OpenAPI(국도 · 고속도로) · 영상 = 각 도로관리기관', 'fields': 'items[[이름, 경도, 위도, 영상 주소(HLS · 두 시간쯤 산다), its 국도 / ex 고속도로]]',
            'note': '서울과 둘레만. at 에서 life 초가 지나면 쓰지 않는다. 영상은 저장하지 않는다', 'items': items}

def fetch():
    k = key(); out = []
    for typ in ('its', 'ex'):
        u = 'https://openapi.its.go.kr:9443/cctvInfo?apiKey=%s&type=%s&cctvType=4&minX=%s&maxX=%s&minY=%s&maxY=%s&getType=json' % (k, typ, BOX[0], BOX[2], BOX[1], BOX[3])
        try: b = urllib.request.urlopen(u, timeout=60).read().decode('utf-8')
        except Exception as e: raise SystemExit('CCTV 목록을 못 받았다(%s) — %s' % (typ, type(e).__name__))   # 주소에 키가 있어 오류 글을 그대로 찍지 않는다
        if k[:8] in b: raise SystemExit('응답에 키가 들어 있어 쓰지 않는다')
        out += pick(json.loads(b), typ)
    if not out: raise SystemExit('빈 응답 — 파일을 바꾸지 않는다')
    t = P + '.tmp'; json.dump(make(out, time.time()), open(t, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':')); os.replace(t, P); print('CCTV', len(out), '대', os.path.getsize(P), '바이트')

def age():
    j = json.load(open(P, encoding='utf-8')); m = (time.time() - j['at']) / 60; ok = 0; L = j['items'][::max(1, len(j['items']) // 5)][:5]
    for x in L:
        try: ok += urllib.request.urlopen(x[3], timeout=15).status == 200
        except urllib.error.HTTPError as e: print('  ', x[0], e.code)
        except Exception as e: print('  ', x[0], type(e).__name__)
    print('받은 지 %.0f분 · %d대 가운데 %d대 열림' % (m, len(L), ok))

if __name__ == '__main__':
    a = sys.argv[1:]
    if a == ['age']: age()
    elif a == ['now']: fetch()
    else:
        on = ((json.load(open(os.path.join(ROOT, 'data', 'sky', 'parts.json'), encoding='utf-8')).get('parts') or {}).get('cctvlist') or {}).get('on') is True
        if not on: print('CCTV 목록 받기는 꺼져 있다(data/sky/parts.json cctvlist)')
        elif os.path.exists(P) and time.time() - os.path.getmtime(P) < 3300: print('CCTV 목록이 아직 새것')
        else: fetch()
