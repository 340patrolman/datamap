#!/usr/bin/env python3
"""레이어 작은 그림 굽기 — 지도를 서초역 둘레로 열고 그 층만 켜서 화면을 찍는다(사용설명서 보면서 배우기·층 사전용).
쓰는 법(PC · data/r 로컬 빌드가 있어야 서울 자료 층이 그려진다):
  pip install playwright && playwright install chromium
  python tools/region/layer-thumbs.py            # 아래 KEYS 전부
  python tools/region/layer-thumbs.py sig jct    # 고른 층만
결과: data/guide-img/<층키>.jpg(480x300 · 지도 화면 그대로 · 값을 지어 넣지 않는다) + data/guide.json 의 thumbs 목록(덧붙이기).
화면에는 로컬 판이 그린 그대로 나온다 — 자료가 없는 층은 빈 지도로 찍히므로 눈으로 보고 빈 것은 지운다(--keep-empty 없으면 거의 같은 그림은 건너뜀)."""
import sys, json, os, threading, http.server, socketserver, functools, hashlib
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'data', 'guide-img')
LAT, LON = 37.4837, 127.0324
KEYS = ['sig', 'jct', 'sz', 'duir', 'evt', 'flt', 'acc', 'cam', 'fatal', 'bus', 'jur', 'pol']

def main():
    from playwright.sync_api import sync_playwright
    keys = [a for a in sys.argv[1:] if not a.startswith('-')] or KEYS
    os.makedirs(OUT, exist_ok=True)
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a, **k):
            pass
    H = functools.partial(Q, directory=ROOT)
    srv = socketserver.TCPServer(('127.0.0.1', 0), H)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    made, seen = [], {}
    with sync_playwright() as p:
        kw = {}
        if os.path.exists('/opt/pw-browsers/chromium'):
            kw['executable_path'] = '/opt/pw-browsers/chromium'
        b = p.chromium.launch(**kw)
        for k in keys:
            c = b.new_context(viewport={'width': 480, 'height': 300}, device_scale_factor=1)
            c.add_init_script("try{localStorage.setItem('tg_map2d_gate','1');localStorage.setItem('tg_map2d_coach1','1')}catch(e){}")
            pg = c.new_page()
            pg.set_default_timeout(25000)
            try:
                pg.goto('http://127.0.0.1:%d/index.html#lat=%s&lon=%s&ly=%s&h=18' % (port, LAT, LON, k), wait_until='commit')
                pg.wait_for_selector('#m2dLayN', timeout=40000)
                pg.wait_for_timeout(4000)
                pg.add_style_tag(content='.row1,#m2dChips,#m2dQuick,#m2dCard,#m2dSheet,#m2dLegB,#m2dHereB,#m2dToolB,#m2dGetB,#m2dFsB,#tgCoach{display:none!important}')
                pg.wait_for_timeout(500)
                png = pg.screenshot(type='jpeg', quality=70, timeout=25000)
            except Exception as e:
                print(k, '실패 — 건너뜀(', str(e)[:60], ')'); c.close(); continue
            c.close()
            hsh = hashlib.md5(png).hexdigest()
            if hsh in seen:
                print(k, '앞의', seen[hsh], '와 같은 그림 — 건너뜀'); continue
            seen[hsh] = k
            open(os.path.join(OUT, k + '.jpg'), 'wb').write(png)
            made.append(k); print(k, len(png), 'B')
        b.close()
    srv.shutdown()
    gp = os.path.join(ROOT, 'data', 'guide.json')
    g = json.load(open(gp, encoding='utf-8'))
    have = set(g.get('thumbs') or [])
    g['thumbs'] = sorted(have | set(made))
    json.dump(g, open(gp, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('thumbs', len(g['thumbs']))

if __name__ == '__main__':
    main()
