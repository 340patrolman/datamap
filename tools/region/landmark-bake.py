# -*- coding: utf-8 -*-
# 데이터 압축지도 — ⚖ 법원·공소청·국가 주요기관 자리(소유자 2026-12-10 「대법원 공소청등 중요 건물들을 표현을 해줘야」) → data/landmarks.json
#   자리 = 브이월드 장소 검색(키 keys.json vworld) — 이름이 맞고 주소에 그 구 이름이 든 것만. 못 찾으면 싣지 않는다.
#   검색에 건물 이름이 없는 곳(「@주소」)은 도로명주소를 브이월드 주소 변환으로 좌표로 바꾼다.
#   공소청 이름 = 「공소청법」(2026-10-02 시행) 제2·3조 ＋ 「공소청의 위치와 각급 공소청 및 지청의 명칭 및 위치에 관한 규정」 별표(2026-09-29 개정).
#     검색 자료에는 아직 옛 이름(검찰청)만 있을 수 있어 옛 이름으로 자리를 찾고 새 이름을 붙인다.
#   py -3.12 -X utf8 tools/region/landmark-bake.py
import json, os, math, datetime, urllib.request, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# (갈래, 지금 이름, 지도 이름표, [검색어 = 제목이 이것과 같아야 함], 주소에 들어야 할 구, 옛 이름)
WANT = [
    ('court', '대법원', '대법원', ['대법원'], '서초구', ''),
    ('court', '서울고등법원', '서울고법', ['서울고등법원'], '서초구', ''),
    ('court', '서울중앙지방법원', '중앙지법', ['서울중앙지방법원'], '서초구', ''),
    ('court', '서울회생법원', '회생법원', ['서울회생법원', '서울법원종합청사,3별관,4별관,서울회생법원'], '서초구', ''),
    ('court', '서울가정법원', '가정법원', ['서울가정법원'], '서초구', ''),
    ('court', '서울행정법원', '행정법원', ['서울행정법원', '서울가정행정법원청사'], '서초구', ''),
    ('court', '서울동부지방법원', '동부지법', ['서울동부지방법원'], '송파구', ''),
    ('court', '서울남부지방법원', '남부지법', ['서울남부지방법원'], '양천구', ''),
    ('court', '서울북부지방법원', '북부지법', ['서울북부지방법원'], '도봉구', ''),
    ('court', '서울서부지방법원', '서부지법', ['서울서부지방법원'], '마포구', ''),
    ('court', '헌법재판소', '헌법재판소', ['헌법재판소'], '종로구', ''),
    ('pros', '공소청', '공소청', ['공소청', '대검찰청'], '서초구', '대검찰청'),
    ('pros', '서울광역공소청', '서울광역공소청', ['서울광역공소청', '서울고등검찰청'], '서초구', '서울고등검찰청'),
    ('pros', '서울중앙지방공소청', '중앙지방공소청', ['서울중앙지방공소청', '서울중앙지방검찰청'], '서초구', '서울중앙지방검찰청'),
    ('pros', '서울동부지방공소청', '동부지방공소청', ['서울동부지방공소청', '서울동부지방검찰청'], '송파구', '서울동부지방검찰청'),
    ('pros', '서울남부지방공소청', '남부지방공소청', ['서울남부지방공소청', '서울남부지방검찰청'], '양천구', '서울남부지방검찰청'),
    ('pros', '서울북부지방공소청', '북부지방공소청', ['서울북부지방공소청', '서울북부지방검찰청'], '도봉구', '서울북부지방검찰청'),
    ('pros', '서울서부지방공소청', '서부지방공소청', ['서울서부지방공소청', '서울서부지방검찰청'], '마포구', '서울서부지방검찰청'),
    ('state', '국회', '국회', ['국회의사당', '대한민국국회', '국회'], '영등포구', ''),
    ('state', '청와대', '청와대', ['@서울특별시 종로구 청와대로 1'], '종로구', ''),
    ('state', '정부서울청사', '정부서울청사', ['@서울특별시 종로구 세종대로 209'], '종로구', ''),
    ('state', '감사원', '감사원', ['감사원'], '종로구', ''),
    ('state', '국방부', '국방부', ['@서울특별시 용산구 이태원로 22'], '용산구', ''),
    ('state', '경찰청', '경찰청', ['경찰청'], '서대문구', ''),
    ('state', '서울특별시경찰청', '서울경찰청', ['서울특별시경찰청', '서울경찰청'], '종로구', ''),
]


def search(q, K, kind):
    u = 'https://api.vworld.kr/req/search?service=search&request=search&version=2.0&crs=EPSG:4326&size=30&page=1&type=place&format=json&errorformat=json&query=%s&key=%s&domain=https://340patrolman.github.io' % (urllib.parse.quote(q), K)
    j = json.loads(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0', 'Referer': 'https://340patrolman.github.io/'}), timeout=40).read().decode('utf-8', 'replace'), strict=False)['response']
    if j.get('status') == 'ERROR': raise SystemExit('브이월드 오류')
    return (j.get('result') or {}).get('items', [])


def geocode(addr, K):
    u = 'https://api.vworld.kr/req/address?service=address&request=getcoord&version=2.0&crs=epsg:4326&type=road&format=json&errorformat=json&address=%s&key=%s&domain=https://340patrolman.github.io' % (urllib.parse.quote(addr), K)
    j = json.loads(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0', 'Referer': 'https://340patrolman.github.io/'}), timeout=40).read().decode('utf-8', 'replace'), strict=False)['response']
    if j.get('status') != 'OK': return None
    return j['result']['point']


def main():
    K = json.load(open(os.path.join(os.path.dirname(ROOT), '07_API키', 'keys.json'), encoding='utf-8-sig'))['vworld']
    found, miss = [], []
    for kind, name, short, titles, gu, old in WANT:
        pick = None
        for t in titles:
            if t.startswith('@'):
                pt = geocode(t[1:], K)
                if pt: pick = ({'point': pt}, t[1:], t, '주소 변환')
                break
            for q in (t, gu + ' ' + t):
                for it in search(q, K, kind):
                    title = (it.get('title') or '').replace(' ', '')
                    ad = it.get('address') or {}
                    addr = ad.get('road') or ad.get('parcel') or ''
                    if title == t and gu in addr and '서울' in addr:
                        pick = (it, addr, t, it.get('category') or '')
                        break
                if pick: break
            if pick: break
        if not pick: miss.append(name); continue
        it, addr, t, cat = pick
        addr = addr.replace('서초구 서초동 반포대로 157-0', '서초구 반포대로 157')
        found.append({'k': kind, 'n': name, 's': short, 'old': old, 'addr': addr, 'lat': round(float(it['point']['y']), 6), 'lon': round(float(it['point']['x']), 6), 'cat': cat, 'q': t})

    # 한 건물(60m 안 · 같은 갈래)에 있는 기관은 한 자리로
    groups = []
    for f in found:
        for g in groups:
            a = g[0]
            if a['k'] == f['k'] and (a['addr'].replace('서울특별시', '서울') == f['addr'].replace('서울특별시', '서울') or math.hypot((a['lat'] - f['lat']) * 111000, (a['lon'] - f['lon']) * 88800) < 60):
                g.append(f); break
        else:
            groups.append([f])
    items = [{'k': g[0]['k'], 's': '·'.join(x['s'] for x in g), 'names': [[x['n'], x['old']] for x in g], 'addr': g[0]['addr'], 'lat': g[0]['lat'], 'lon': g[0]['lon']} for g in groups]
    doc = {'schema': 'tg-landmarks/1', 'made': datetime.date.today().isoformat(),
           'source': '자리 = 브이월드 장소 검색(국토교통부 공간정보 오픈플랫폼) · 공소청 이름 = 「공소청법」(2026-10-02 시행)과 「공소청의 위치와 각급 공소청 및 지청의 명칭 및 위치에 관한 규정」 별표',
           'note': ['서울의 법원·공소청·국가 주요기관만 골라 실었다', '공소청 자리는 옛 검찰청 청사 이름으로 찾은 것이다 — 청사를 옮겼거나 나눠 쓰면 다를 수 있다'],
           'fields': 'items[{k: court 법원 · pros 공소청 · state 국가기관, s: 지도 이름표, names: [[지금 이름, 옛 이름 또는 빈 글]], addr: 주소, lat, lon}]',
           'miss': miss, 'items': items}
    json.dump(doc, open(os.path.join(ROOT, 'data', 'landmarks.json'), 'w', encoding='utf-8', newline=chr(10)), ensure_ascii=False, separators=(',', ':'))
    for f in found: print(f['n'], '|', f['q'], '|', f['addr'], '|', f['cat'], '|', f['lat'], f['lon'])
    print('찾은', len(found), '자리', len(items), '못 찾은', miss)


main()
