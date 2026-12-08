# -*- coding: utf-8 -*-
"""사고조사 도우미(sago.html) 검사 — 커밋 전에 돌린다. 하나라도 틀리면 끝 코드 1.

    py -3.12 -X utf8 tools/check/sago.py

보는 것
  ① 신호 = 약도와 같은 셈(js/sigplan.js) — 서초역사거리 교통과 현시도 토 16:30 = 자료의 TOD·패턴 그대로 · 5m 안을 고른다
  ② 밝기 = 일출·일몰 근사식이 Open-Meteo 일출·일몰(2026-09-10 · 2026-12-08 · 37.5, 127.0)과 3분 안
  ③ 시뮬 = 물리 식(50km/h · μ0.75 · 1초 → 27.0m · 80km/h 40m 앞 충돌 → 약 55km/h · 흔적 20m → 61km/h)
  ④ 도로 = 서초역사거리 들어오는 길 넷 · 제한속도 칸 · TAAS 10년 칸
  ⑤ 열 때 바깥 통신 0(날씨는 단추를 눌러야) · CSP connect-src 바깥은 Open-Meteo 하나 · 화면 오류 0 · 「소유자」 낱말 안 실림
"""
import sys, os, time, json, threading, functools, re, http.server

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
from cdp import Chrome


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
    s.handle_error = lambda *a: None
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


fails = []


def check(name, ok, more=''):
    print(('  ok  ' if ok else '  실패 ') + name + (' — ' + str(more) if more else ''))
    if not ok:
        fails.append(name)


html = open(os.path.join(ROOT, 'sago.html'), encoding='utf-8').read()
csp = re.search(r'connect-src ([^;]+);', html).group(1).split()
check('CSP connect-src = self + Open-Meteo 하나', csp == ["'self'", 'https://api.open-meteo.com'], csp)

srv = serve()
BASE = 'http://127.0.0.1:%d/sago.html' % srv.server_address[1]
c = Chrome(width=375, height=812)
try:
    c.cmd('Page.addScriptToEvaluateOnNewDocument', source="window.__ERR=[];addEventListener('error',function(e){__ERR.push(e.message+' @'+e.lineno)});addEventListener('unhandledrejection',function(e){__ERR.push('rej '+e.reason)});try{localStorage.setItem('tg_sago_guide','1')}catch(e){}")
    c.phone(375, 812)
    q = c.ev
    c.go(BASE + '#lat=37.4918&lon=127.0076&when=2026-12-05T16:30', wait=4)
    for _ in range(20):
        if q("!!(tgSago.result().sig && tgSago.result().road)"):
            break
        time.sleep(0.5)

    # ① 신호
    R = q('tgSago.result()')
    ksc = {str(x['no']): x for x in json.load(open(os.path.join(ROOT, 'data', 'sig-ksc-seocho.json'), encoding='utf-8'))['items']}
    x = [v for v in ksc.values() if v['nm'] == '서초역사거리'][0]
    row = [z for z in x['tod']['3'] if z[0] <= '1630'][-1]
    p = x['pat'][str(row[2])]
    exp = [str(a) if a == b else '%s·%s' % (a, b) for a, b in zip(p['a'], p['b']) if a or b]
    got = [z['sec'] for z in (R.get('sig') or {}).get('list', [])]
    check('서초역사거리 토 16:30 = 교통과 현시도 그대로', R['sig']['nm'] == '서초역사거리' and got == exp, got)
    same = q("(function(){var a=TGPlan.sites().filter(function(s){return s.ksc&&s.x.nm==='서초역사거리'})[0];return JSON.stringify(TGPlan.at(a,'2026-12-05T16:30').list)===JSON.stringify(tgSago.result().sig.list)})()")
    check('사고조사 신호 = 약도와 같은 셈(TGPlan.at)', same is True, same)
    words = json.dumps(R['sig'], ensure_ascii=False)
    check('「소유자」 낱말이 안 실린다', '소유자' not in words)

    # ② 밝기
    def mm(t):
        return int(t[:2]) * 60 + int(t[3:])
    for d, rise, sset in (('2026,9,10', '06:09', '18:48'), ('2026,12,8', '07:33', '17:13')):
        v = q('tgSago.sun(%s,37.5,127.0,90.833)' % d)
        ok = abs(v[0] - mm(rise)) <= 3 and abs(v[1] - mm(sset)) <= 3
        check('일출·일몰 %s ≈ Open-Meteo %s·%s' % (d, rise, sset), ok, [round(v[0]), round(v[1])])
    check('16:30(12-05) = 주간', R['sun']['k'] == '주간', R['sun'])

    # ③ 시뮬
    def setv(i, v):
        q("(function(){var e=document.getElementById('%s');e.value='%s';e.dispatchEvent(new Event('input'))})()" % (i, v))
    setv('sMu', '0.75'); setv('sT', '1'); setv('sD', ''); setv('sV', '50')
    s = q('tgSago.sim()')
    check('50km/h · μ0.75 · 1초 → 반응 13.9 · 제동 13.1 · 정지 27.0m', abs(s['re'] - 13.89) < 0.05 and abs(s['br'] - 13.12) < 0.05 and abs(s['tot'] - 27.0) < 0.05, [round(s['re'], 2), round(s['br'], 2), round(s['tot'], 2)])
    setv('sV', '80'); setv('sD', '40')
    s = q('tgSago.sim()')
    check('80km/h · 40m 앞 충돌 → 약 55km/h', s['hit'] is not None and abs(s['hit'] - 54.8) < 0.5, s['hit'])
    setv('sD', '10')
    s = q('tgSago.sim()')
    check('반응 거리 안 충돌 → 처음 속도 그대로', s['hit'] == 80, s['hit'])
    setv('sK', '20')
    k = q("document.getElementById('skOut').textContent")
    check('흔적 20m · μ0.75 → 61.7 내림 61km/h 이상(최저값이라 내림)', '약 61km/h' in k, k[:40])

    # ④ 도로
    rd = R.get('road') or {}
    cr = rd.get('cross') or {}
    check('도로 = 서초역사거리 들어오는 길 넷 · 제한속도', cr.get('nm') == '서초역사거리' and len(cr.get('legs', [])) == 4 and all(l.get('lim') for l in cr['legs']), cr.get('legs'))
    check('TAAS 10년 칸이 붙는다', bool(rd.get('brief')) and rd['brief']['n'] > 0, rd.get('brief'))

    # ⑥ 사고 계산(js/sago-calc.js) — 손셈과 판결 값
    F = lambda e: q('JSON.stringify(tgSagoCalc.' + e + ')')
    w = json.loads(F("widmark({ml:360,abv:17,a:0.9,w:59,r:0.52})"))
    check('위드마크 = 대법원 2020도6417 원심 셈 0.141%(360ml·17%·0.9·59kg·0.52)', abs(w['c0'] - 0.1417) < 0.0005, w['c0'])
    b = json.loads(F("back({m:0.05,t:2})"))
    check('역추산 0.05% + 2시간 → 0.066~0.110%', abs(b['lo'] - 0.066) < 1e-9 and abs(b['hi'] - 0.11) < 1e-9, b)
    y = json.loads(F("yaw({c:30,m:1.5,f:0.7,e:0})"))
    check('요마크 현 30·종거 1.5 → R 75.75 · μ0.7 → 82.1km/h', abs(y['R'] - 75.75) < 1e-6 and abs(y['v'] - 82.06) < 0.05, y)
    k = json.loads(F("skid({seg:[{d:10,f:0.75},{d:10,f:0.75}],n:1})"))
    check('스키드 두 칸 합 = 한 칸 20m → 61.7km/h', abs(k['v'] - 61.73) < 0.05, k)
    fl = json.loads(F("fall({d:10,h:1,th:0})"))
    check('추락 10m·1m·0° → 79.7km/h', abs(fl['v'] - 79.69) < 0.05, fl)
    mo = json.loads(F("mom2({m1:1500,a1:0,m2:1500,a2:90,v3:30,p3:45,v4:30,p4:45})"))
    check('직각 충돌 뒤 함께 45° 30km/h → 두 차 42.4km/h', abs(mo['v1'] - 42.43) < 0.05 and abs(mo['v2'] - 42.43) < 0.05, mo)
    m1 = json.loads(F("mom1({m1:1000,m2:2000,v2:0,v3:20,v4:40})"))
    check('추돌(한 줄) 1000kg → 정지 2000kg · 뒤 20·40 → 100km/h', abs(m1['v1'] - 100) < 1e-6, m1)
    se = json.loads(F("searle({s:20,mu:0.7})"))
    check('보행자 20m · μ0.7 → 최저 48.9km/h', abs(se['v'] - 48.85) < 0.05, se)
    tabs = q("document.querySelectorAll('#calcTabs button').length")
    check('계산 탭 8개', tabs == 8, tabs)

    # ⑤ 통신·오류
    ext = q("performance.getEntriesByType('resource').map(function(e){return e.name}).filter(function(u){return u.indexOf(location.origin)!==0})")
    check('열 때 바깥 통신 0(날씨는 누를 때만)', ext == [], ext)
    err = q('JSON.stringify(window.__ERR)')
    check('화면 오류 0', err == '[]', err)
    sm = q('tgSago.summary()')
    check('한 장 글 — 일시·신호·출처', '2026-12-05 16:30' in sm and '서초역사거리' in sm and '출처' in sm, sm[:80])
finally:
    c.close()
    srv.shutdown()

print('사고조사 검사: ' + ('통과' if not fails else '실패 %d' % len(fails)))
sys.exit(1 if fails else 0)
