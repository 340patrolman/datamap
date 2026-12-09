# -*- coding: utf-8 -*-
"""사고 약도(yakdo.html) 검사 — 커밋 전에 돌린다. 하나라도 틀리면 끝 코드 1.

    py -3.12 -X utf8 tools/check/yakdo.py

보는 것
  ① 신호 계획값이 지도(js/map2d.js 의 tgis*)와 같은 값 — 모든 교차로 × 닷새(평일·토·일·월·성탄절) × 30분마다
     지도가 값을 안 보이는 때에는 약도도 안 낸다 · 보이는 때에는 주기 안의 현시 초와 방향이 같다
  ② 교통과 현시도 5곳 = 자료의 TOD·패턴 그대로 · 시차제 시간대에는 주의가 붙는다 · 「소유자」 말은 약도에 안 실린다
  ③ 차·보행자를 놓으면 노면 화살표·횡단보도 결에 맞는다 · 자료 밖은 틀 도로(우측통행) · 다시 열어도 남는다 · 화면 오류 0
  ④ 자동 맞춤을 끄면 놓은 자리·방향 그대로 · 고른 차에 차로와 각도 · ⟳ 3° · 글도 돌리고 「가로로」로 되돌린다
  ⑤ 자동 맞춤을 켜도 자리는 누른 그대로(방향만) · 누른 채 끌면 끈 쪽이 앞
  ⑥ 최초 접촉 부위 — 누른 자리가 가장 가까운 면에 붙고 · 차를 돌려도 따라가고 · 출력 범례에 실린다
  ⑧ 실무 약도 꼴(2026-12-09 사고조사계 범례·약도 사진) — 차 몸 안 「#1」·불상 · 설명 상자(끌어온 선) · 건물·장소 이름표 · ○○방면
  ⑨ 최초 보고 — 보고 글(일시·장소·관련·최초 접촉·피해·조치) · 전화·주민번호·차 번호 뒷자리 가림 · 폰 한 장 그림
  ⑩ 요도(yodo.html) — 행진로 길 따라(거리·주파 시간·지나는 교차로) · 경찰버스 줄(대수·차로 단면) · 배치 · 라바콘 · 집회 구역 넓이 · A4 · 보고·공유 단추 없음
  ⑦ 근사 차선 — 올림픽대로 T-GIS 빈 구간·자료 밖(강동)에 보라 선 · 자료 밖이어도 틀 도로로 바꾸지 않는다
"""
import sys, os, time, json, math, threading, functools, re, http.server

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


def map_funcs():
    L = open(os.path.join(ROOT, 'js', 'map2d.js'), encoding='utf-8').read().split('\n')

    def grab(name):
        for i, ln in enumerate(L):
            if ln.startswith('  function %s(' % name):
                out = [ln]
                j = i + 1
                while j < len(L) and not re.match(r'^  (function |var |/\*|// )', L[j]):
                    out.append(L[j]); j += 1
                return '\n'.join(out)
        raise SystemExit('지도에서 함수를 못 찾았다: ' + name)
    tgmv = next(ln for ln in L if ln.startswith('  var TGMV = '))
    return tgmv + '\n' + '\n'.join(grab(n) for n in ('tgisPlanFor', 'tgisNow', 'tgisFix', 'tgisSplit', 'tgisSp', 'tgisInAlt'))


DIFF = r"""(async function () {
  var plan = await (await fetch('data/sig-tgis-plan.json')).json(), days = (await (await fetch('data/sig-special.json')).json()).days;
  var ymd = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  function sgspDay(d) { return !!days[ymd(d)]; }
  /*SRC*/
  var M = { TGMV: TGMV, now: tgisNow, fix: tgisFix, split: tgisSplit, sp: tgisSp, inAlt: tgisInAlt };
  /* 지도 카드가 그 시각에 보이는 값(없으면 null) — tgisHtml 의 차례 그대로 */
  function mapSays(x, dt, t) {
    var N = M.fix(x, M.now(x, dt, t)).N; if (!N) return null;
    var b = x.blink; if (b) { var W = b.wins || []; if (b.all || !W.length || W.some(function (w) { return w[0] <= w[1] ? t >= w[0] && t < w[1] : t >= w[0] || t < w[1]; })) return null; }
    var S = M.sp(x, dt, t); if (S) return { c: S.c, q: S, mv: x.mv };
    var P = x.pat[String(N.row[2])]; if (P && P.c !== N.row[1]) return null;
    var w = M.inAlt(x, N, t), al = !!(w && x.alt.pat[String(N.row[2])]), q = al ? x.alt.pat[String(N.row[2])] : P;
    if (!q || q.c !== N.row[1]) return null;
    return { c: N.row[1], q: q, mv: al ? x.alt.mv || null : x.mv };
  }
  function want(m) {
    var sp = m.mv ? M.split(m.mv, m.q) : null, out = [], sec = function (a, b) { return a === b ? String(a) : a + '·' + b; };
    if (sp) sp[0].forEach(function (a, k) { var b = sp[1][k]; if (!a && !b) return; var mm = {}; [0, 1].forEach(function (r) { if (sp[r][k]) m.mv.g[r][k].forEach(function (v) { if (M.TGMV[v]) mm[v] = 1; }); }); out.push(sec(a, b) + ':' + Object.keys(mm).sort().join('')); });
    else (m.q.a || []).forEach(function (a, k) { var b = (m.q.b || [])[k] || 0; if (a || b) out.push(sec(a, b) + ':'); });
    return out.join(',');
  }
  var DAYS = ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-25'], ksc = (await (await fetch('data/sig-ksc-seocho.json')).json()).items.map(function (x) { return String(x.no); });
  var n = 0, shown = 0, bad = [];
  var items = plan.items.filter(function (x) { return ksc.indexOf(String(x.no)) < 0; });
  for (var d = 0; d < DAYS.length; d++) {
    for (var h = 0; h < 48; h++) {
      var t = ('0' + (h >> 1)).slice(-2) + (h % 2 ? '30' : '00'), when = DAYS[d] + 'T' + t.slice(0, 2) + ':' + t.slice(2), dt = new Date(DAYS[d] + 'T00:00:00');
      var got = await window.tgYakdo.plans(items.map(function (x) { return 't' + x.c; }), when);
      for (var i = 0; i < items.length; i++) {
        var m = mapSays(items[i], dt, t), y = got[i]; n++;
        var a = m ? want(m) : null, b = y.why ? null : y.list.map(function (p) { return p.sec + ':' + p.mv.slice().sort().join(''); }).join(',');
        if (a != null) shown++;
        if (a !== b && bad.length < 8) bad.push([items[i].no, items[i].nm, when, a, b, y.why || '']);
      }
    }
  }
  return { n: n, shown: shown, sites: items.length, bad: bad };
})()"""

fails = []


def check(name, ok, more=''):
    print(('  ok  ' if ok else '  실패 ') + name + (' — ' + str(more) if more else ''))
    if not ok:
        fails.append(name)


srv = serve()
BASE = 'http://127.0.0.1:%d/yakdo.html' % srv.server_address[1]
c = Chrome(width=375, height=812)
try:
    c.cmd('Page.addScriptToEvaluateOnNewDocument', source="window.__ERR=[];addEventListener('error',function(e){__ERR.push(e.message+' @'+e.lineno)});addEventListener('unhandledrejection',function(e){__ERR.push('rej '+e.reason)});")
    c.phone(375, 812)
    q = c.ev

    def press(sel):
        assert q("(function(){var e=document.querySelector(%s);if(!e)return 0;e.click();return 1})()" % json.dumps(sel)) == 1, '단추가 없다 ' + sel
        time.sleep(0.15)

    def tap(wx, wz):
        r = q("(function(){var r=document.getElementById('cv').getBoundingClientRect();return [r.left,r.top]})()")
        s = q('tgYakdo.screen([%f,%f])' % (wx, wz))
        for k in ('mousePressed', 'mouseReleased'):
            c.cmd('Input.dispatchMouseEvent', type=k, x=r[0] + s[0], y=r[1] + s[1], button='left', clickCount=1)
        time.sleep(0.25)

    c.go(BASE + '#lat=37.49187&lon=127.00757', wait=3)

    # ① 지도와 같은 값
    r = q(DIFF.replace('/*SRC*/', map_funcs()))
    if isinstance(r, str):
        raise SystemExit('맞대기 실패: ' + r[:600])
    check('T-GIS 계획값 = 지도 (%d교차로 · %d번 · 값 있는 때 %d)' % (r['sites'], r['n'], r['shown']), not r['bad'] and r['shown'] > r['n'] * 0.5, r['bad'])

    # ② 교통과 현시도
    ksc = json.load(open(os.path.join(ROOT, 'data', 'sig-ksc-seocho.json'), encoding='utf-8'))['items']
    for x in ksc:
        got = q("tgYakdo.plan(%s,'2026-12-04T16:30')" % json.dumps(str(x['no'])))
        row = [z for z in x['tod']['2'] if z[0] <= '1630'][-1]
        p = x['pat'][str(row[2])]
        exp = [str(a) if a == b else '%s·%s' % (a, b) for a, b in zip(p['a'], p['b']) if a or b]
        tw = [w for w in x.get('tw', []) if '2' in w['tod'] and w['from'] <= '1630' < w['to']]
        words = ' '.join(got.get('warn', [])) + got.get('line', '')
        check('교통과 %s %s 금 16:30' % (x['no'], x['nm']), [z['sec'] for z in got.get('list', [])] == exp and (not tw or '시차제 시간대' in words) and '소유자' not in words, [z['sec'] for z in got.get('list', [])])

    # ③ 놓기
    arr = q("(function(){var B=tgYakdo.base(),V=tgYakdo.view(),o=[];B.arrows.forEach(function(a){var s=tgYakdo.screen(a);if(s[0]>40&&s[0]<290&&s[1]>90&&s[1]<V.h-90&&a[3]==='S'&&!o.some(function(p){return Math.hypot(p[3]-s[0],p[4]-s[1])<60}))o.push([a[0],a[1],a[2],s[0],s[1]])});return o})()")
    check('서초역 앞 직진 노면 화살표가 화면에 있다', len(arr) >= 2, len(arr))
    for k, a in zip(('car', 'bus', 'moto'), arr):
        press('#nCar'); press('[data-veh="%s"]' % k)
        th = a[2] * math.pi / 180
        tap(a[0] - math.cos(th) * 4, a[1] + math.sin(th) * 4)
        o = q('tgYakdo.doc().objs')[-1]
        diff = abs((o['a'] - math.atan2(-math.sin(th), math.cos(th)) + math.pi) % (2 * math.pi) - math.pi) * 180 / math.pi
        check('%s 방향 = 노면 화살표' % k, o['k'] == k and diff < 15, '%.1f도' % diff)
    cw = q("(function(){var B=tgYakdo.base(),V=tgYakdo.view(),o=[];B.cw.forEach(function(b){var m=[(b[0][0]+b[1][0])/2,(b[0][1]+b[1][1])/2],s=tgYakdo.screen(m);if(s[0]>60&&s[0]<280&&s[1]>120&&s[1]<V.h-120)o.push([m[0],m[1],Math.atan2(b[1][1]-b[0][1],b[1][0]-b[0][0])])});return o})()")
    press('#nCar'); press('[data-veh="ped"]'); tap(cw[0][0], cw[0][1])
    d = (q('tgYakdo.doc().objs')[-1]['a'] - cw[0][2]) % math.pi
    check('보행자 = 횡단보도 결', min(d, math.pi - d) * 180 / math.pi < 3)
    # ④ 현장 표현 자유롭게(2026-12-08 소유자 「차량·사람 방향은 차로대로 항상 같을 수 없다 — 적당히 회전」)
    press('#nCar'); press('[data-veh="car"]'); press('[data-a="asnap"]')
    wx, wz = arr[0][0] + 1.3, arr[0][1] - 0.7
    tap(wx, wz)
    o = q('tgYakdo.doc().objs')[-1]; vr = q('tgYakdo.view().rot')
    check('자동 맞춤 끔 — 놓은 자리·방향 그대로', o['k'] == 'car' and math.hypot(o['x'] - wx, o['z'] - wz) < 0.05 and abs(o['a'] - (-math.pi / 2 - vr)) < 1e-6, [o['x'] - wx, o['z'] - wz, o['a']])
    bar = q("document.getElementById('selbar').innerText")
    check('고른 차에 각도 글', ('차로와' in bar or '북쪽 기준' in bar) and '⟳ 3°' in bar, bar[:80])
    a0 = o['a']; press('[data-a="cw3"]'); a1 = q('tgYakdo.doc().objs')[-1]['a']
    check('⟳ 3° = 3도', abs((a1 - a0) * 180 / math.pi - 3) < 1e-6, (a1 - a0) * 180 / math.pi)
    q("localStorage.removeItem('tg_yakdo_snap')")
    # ⑤ 놓을 때 자리는 늘 그대로(차로 걸침·인도) · 누른 채 끌면 끈 쪽이 앞(2026-12-08 소유자 「회전과 위치를 놓을 때 자유롭게」)
    press('#nCar'); press('[data-veh="car"]')
    tap(wx, wz)
    o = q('tgYakdo.doc().objs')[-1]
    th = arr[0][2] * math.pi / 180; dfa = abs((o['a'] - math.atan2(-math.sin(th), math.cos(th)) + math.pi) % (2 * math.pi) - math.pi) * 180 / math.pi
    check('자동 맞춤 켬 — 방향만 맞추고 자리는 누른 그대로', math.hypot(o['x'] - wx, o['z'] - wz) < 0.05 and dfa < 15, [round(o['x'] - wx, 3), round(o['z'] - wz, 3), round(dfa, 1)])
    press('#nCar'); press('[data-veh="moto"]')
    rr = q("(function(){var r=document.getElementById('cv').getBoundingClientRect();return [r.left,r.top]})()")
    A = q('tgYakdo.screen([%f,%f])' % (wx - 3, wz + 3)); B = [A[0] + 60, A[1] - 60]
    c.cmd('Input.dispatchMouseEvent', type='mousePressed', x=rr[0] + A[0], y=rr[1] + A[1], button='left', clickCount=1)
    for k9 in range(1, 7):
        c.cmd('Input.dispatchMouseEvent', type='mouseMoved', x=rr[0] + A[0] + 10 * k9, y=rr[1] + A[1] - 10 * k9, button='left', buttons=1)
    c.cmd('Input.dispatchMouseEvent', type='mouseReleased', x=rr[0] + B[0], y=rr[1] + B[1], button='left', clickCount=1); time.sleep(0.3)
    o = q('tgYakdo.doc().objs')[-1]; Bw = q('tgYakdo.view()'); 
    tip = q('(function(){var o=tgYakdo.doc().objs.slice(-1)[0];return tgYakdo.screen([o.x+Math.cos(o.a)*3,o.z+Math.sin(o.a)*3])})()')
    ang = math.degrees(math.atan2(tip[1] - A[1], tip[0] - A[0]))
    check('누른 채 끌기 — 누른 자리에 놓고 끈 쪽(화면 오른쪽 위 −45°)이 앞', o['k'] == 'moto' and math.hypot(o['x'] - (wx - 3), o['z'] - (wz + 3)) < 0.05 and abs(ang + 45) < 3, [round(o['x'] - (wx - 3), 3), round(o['z'] - (wz + 3), 3), round(ang, 1)])
    q("(function(){var D=tgYakdo.doc();D.objs.push({id:D.nid++,t:'text',x:%f,z:%f,memo:'시험 글'});return D.objs.length})()" % (wx + 6, wz))
    tap(wx + 6, wz)
    bar = q("document.getElementById('selbar').innerText")
    press('[data-a="cw"]'); t1 = q('tgYakdo.doc().objs')[-1]
    check('글도 돌린다(⟳ 15°)', t1.get('t') == 'text' and abs(t1.get('a', 99) - (-vr + 15 * math.pi / 180)) < 1e-6 and '⟲ 15°' in bar, t1.get('a'))
    press('[data-a="flat"]'); t2 = q('tgYakdo.doc().objs')[-1]
    check('↺ 가로로 = 각도 지움(옛 약도처럼 화면에 똑바로)', t2.get('t') == 'text' and 'a' not in t2, t2.get('a'))
    # ⑥ 최초 접촉 부위(2026-12-08 소유자 「차로 변경 중 사고는 걸쳐 있는 부분 최초 접촉면을 잘 표현」)
    press('#nCar'); press('[data-veh="car"]'); tap(wx + 12, wz)
    o = q('tgYakdo.doc().objs')[-1]; tap(o['x'], o['z'])
    press('[data-a="hit"]')
    ca, sa = math.cos(o['a']), math.sin(o['a'])
    tap(o['x'] + ca * 1.6 + sa * 1.4, o['z'] + sa * 1.6 - ca * 1.4)
    h = q('tgYakdo.doc().objs')[-1].get('hit')
    bar = q("document.getElementById('selbar').innerText")
    check('누른 자리 → 왼쪽 옆면(차 몸체 기준 · 앞 +1.6m)', h and abs(h['x'] - 1.6) < 0.1 and abs(h['y'] + 0.925) < 0.01 and '왼쪽 옆면 앞쪽' in bar, [h, bar[:80]])
    press('[data-a="cw"]'); h2 = q('tgYakdo.doc().objs')[-1].get('hit')
    check('차를 돌려도 접촉 부위는 차에 붙어 있다', h2 == h, h2)
    leg = q('tgYakdo.legend()')
    check('출력 범례에 「최초 접촉」', any('최초 접촉 — 왼쪽 옆면 앞쪽' in x for x in leg), leg)
    press('[data-a="unhit"]')
    check('✕ 접촉 지움', 'hit' not in q('tgYakdo.doc().objs')[-1])
    # ⑧ 실무 약도 꼴
    press('#nCar'); press('[data-veh="car"]'); tap(wx + 20, wz)
    tap(*[q('tgYakdo.doc().objs')[-1][k] for k in ('x', 'z')]); press('[data-a="unk"]')
    vv = q('tgYakdo.doc().objs')[-1]
    check('❓ 불상 — 범례에 「불상」', vv.get('unk') == 1 and any(x.startswith('불상(#') for x in q('tgYakdo.legend()')), q('tgYakdo.legend()')[-3:])
    press('#nMark'); press('[data-mk="note"]'); tap(wx + 20, wz); tap(wx + 26, wz - 8)
    q("(function(){var e=document.getElementById('inMemo');e.value='#1 차량이 신호대기 중인 #2 차량을 추돌하는 가상의 상황';document.getElementById('okMemo').click();return 1})()")
    nt = q('tgYakdo.doc().objs')[-1]
    check('🗨 설명 상자 — 두 점(가리키는 곳 · 상자) + 글', nt['t'] == 'note' and len(nt['pts']) == 2 and '가상의 상황' in nt['memo'], nt)
    press('#nMark'); press('[data-mk="place"]'); tap(wx - 15, wz + 10)
    q("(function(){var e=document.getElementById('inMemo');e.value='○○아파트 / ○○구 ○○로 1';document.getElementById('okMemo').click();return 1})()")
    press('#nMark'); press('[data-mk="dir"]'); tap(wx, wz + 25)
    q("(function(){var e=document.getElementById('inMemo');e.value='과천방면';document.getElementById('okMemo').click();return 1})()")
    dd = q('tgYakdo.doc().objs')[-1]
    bar = q("document.getElementById('selbar').innerText")
    check('🏢 이름표 · ⬇ 방면(돌림 단추 있음)', dd['t'] == 'dir' and dd['memo'] == '과천방면' and dd.get('a') is not None and '⟳ 15°' in bar and q('tgYakdo.doc().objs')[-2]['t'] == 'place', [dd, bar[:40]])
    press('#bInfo')
    q("(function(){var e=document.getElementById('iW');e.value='2026-12-04T16:30';e.dispatchEvent(new Event('input'))})()")
    press('#sheet [data-x]'); press('#nPhase'); press('[data-pa="plan"]'); time.sleep(2); press('[data-pn]'); time.sleep(0.4)
    F = q('tgYakdo.doc().phase')
    check('화면에서 불러온 현시 · 출처 · 어느 현시인지는 안 고른다', len(F['list']) > 0 and F['at'] == -1 and F['ref']['src'], F['ref']['title'])
    size = q('(function(){var c=tgYakdo.sheet();return [c.width,c.height]})()')
    check('A4 그림', size == [1654, 2339], size)
    # ⑨ 최초 보고
    press('#bRep')
    q("(function(){var e=document.getElementById('rH');e.value='경상 1 (연락 010-1234-5678 · 12가3456)';e.dispatchEvent(new Event('input'))})()")
    rt = q("document.getElementById('rT').value")
    check('📤 보고 글 — 일시·관련·최초 접촉·피해·조치', '[교통사고 최초 보고]' in rt and '2026. 12. 4.(금) 16:30경' in rt and '○ 관련 : #' in rt and '불상(#' in rt and '○ 피해 : 경상 1' in rt and '○ 조치 : 확인 중' in rt, rt)
    check('📤 보고 글 — 전화·차 번호 뒷자리 가림', '5678' not in rt and '3456' not in rt and '010-****-****' in rt and '12가****' in rt, rt)
    rs = q('(function(){var c=tgYakdo.reportImg();return [c.width,c.height]})()')
    check('📤 보고 그림 — 폰 폭 1080', rs[0] == 1080 and 1200 < rs[1] < 2600, rs)
    press('#sheet [data-x]')
    n = len(q('tgYakdo.doc().objs'))
    c.go(BASE + '#lat=37.49187&lon=127.00757', wait=2.5)
    check('다시 열어도 남는다', len(q('tgYakdo.doc().objs')) == n and q('tgYakdo.doc().phase.ref.warn.length') > 0)
    c.go('about:blank', wait=0.3)
    c.go(BASE + '#lat=37.39430&lon=127.11120', wait=2.5)
    check('다른 자리에서 열면 먼저 묻는다', '이어서' in q("document.getElementById('sheet').textContent"))
    press('#oNew'); time.sleep(2)
    check('자료 밖 = 틀 도로', q('tgYakdo.doc().base.mode') == 'tpl')
    press('#nCar'); press('[data-veh="truck2"]'); tap(-1.9, 25)
    o = q('tgYakdo.doc().objs')[-1]
    check('틀 도로 남북 — 서쪽 차로는 남쪽으로', abs(o['a'] - math.pi / 2) < 0.1, o['a'])
    press('#nCar'); press('[data-veh="excav"]'); tap(20, -1.8)
    o = q('tgYakdo.doc().objs')[-1]
    check('틀 도로 동서 — 북쪽 차로는 서쪽으로', abs(abs(o['a']) - math.pi) < 0.1, o['a'])
    # ⑦ 근사 차선(data/lane-approx)
    for nm, ll in (('올림픽대로 반포 둘레(T-GIS 빈 곳)', '#lat=37.5197&lon=127.0117'), ('올림픽대로 강동(T-GIS 자료 밖)', '#lat=37.56708&lon=127.13946')):
        c.go('about:blank', wait=0.3); c.go(BASE + ll, wait=2.5)
        if '이어서' in q("document.getElementById('sheet').textContent"): press('#oNew')
        time.sleep(2.5)
        nA = q('(function(){var B=tgYakdo.base();return B.lines.A.length+B.lines.E.length})()')
        check('근사 차선 — ' + nm, q('tgYakdo.doc().base.mode') == 'tgis' and nA > 0 and any('근사 차선' in x for x in q('tgYakdo.legend()')), [q('tgYakdo.doc().base.mode'), nA])
    # ⑩ 요도
    YB = BASE.replace('yakdo.html', 'yodo.html')
    c.go('about:blank', wait=0.3); c.go(YB + '#lat=37.4918&lon=127.0076', wait=2.5)
    if '이어서' in q("document.getElementById('sheet').textContent"): press('#oNew'); time.sleep(1.5)
    check('🗺 요도 — 보고·사고 분석 단추 없음 · 바탕 T-GIS', q("!document.getElementById('bRep')&&!document.getElementById('toSago')") and q('tgYakdo.doc().base.mode') == 'tgis')
    W = lambda la, lo: ((lo - 127.0076) * 88800, -(la - 37.4918) * 111000)

    def view(s9, w):
        q("(function(){var V=tgYakdo.view();V.s=%f;V.cx=%f;V.cz=%f;dispatchEvent(new Event('resize'))})()" % (s9, w[0], w[1])); time.sleep(2)
    q('tgYakdo.yodo.nav()'); time.sleep(3)
    view(0.3, W(37.4952, 127.0109))
    press('#nRoute'); press('[data-yr="march"]'); time.sleep(0.4)
    for la, lo in ((37.4918, 127.0076), (37.4934, 127.0142), (37.4985, 127.0126)): tap(*W(la, lo)); time.sleep(0.4)
    press('[data-a="done"]'); time.sleep(0.6)
    rid = q("tgYakdo.doc().objs.filter(function(o){return o.t==='route'})[0].id")
    sm, rows = q('tgYakdo.yodo.sum(%s)' % json.dumps(rid)), q('tgYakdo.yodo.rows(%s).map(function(r){return r.nm})' % json.dumps(rid))
    check('🗺 행진로 길 따라 — 거리·주파 시간(3km/h 설정값)', re.search(r'총 [12]\.\d+km · \d+분\(3km/h\)', sm or '') is not None and len(q("tgYakdo.doc().objs.filter(function(o){return o.t==='route'})[0].pts")) > 6, sm)
    check('🗺 행진로 지나는 교차로', rows[0] == '출발' and rows[-1] == '도착' and any('법원' in x for x in rows), rows)
    press('#sheet [data-x]')
    view(2.2, W(37.4905, 127.0085))
    press('#nBar'); press('[data-ybus="1"]'); time.sleep(0.5)
    tap(*W(37.4910, 127.0081)); tap(*W(37.4898, 127.0084)); time.sleep(0.8)
    bid = q("tgYakdo.doc().objs.filter(function(o){return o.t==='busrow'})[0].id")
    bt, sec = q('tgYakdo.yodo.bus(%s)' % json.dumps(bid)), q('tgYakdo.yodo.sec(%s)' % json.dumps(bid))
    check('🚌 경찰버스 줄 — 대수(12m + 1m 설정값) · 차로 단면 · 남는 차로', '경찰버스 10대' in bt and sec and 3 <= sec['n'] <= 6 and '차로 남음' in bt, bt)
    press('#nUnit'); press('[data-yu="co"]'); time.sleep(0.4); tap(*W(37.4907, 127.0089))
    press('#nBar'); press('[data-yb="cone"]'); time.sleep(0.5); tap(*W(37.4911, 127.0079)); tap(*W(37.4899, 127.0081)); press('[data-a="done"]')
    press('#nBar'); press('[data-ya="rally"]'); time.sleep(0.5)
    for la, lo in ((37.4916, 127.0089), (37.4916, 127.0093), (37.4911, 127.0093), (37.4911, 127.0089)): tap(*W(la, lo))
    press('[data-a="done"]'); time.sleep(0.4)
    ts = q("tgYakdo.doc().objs.map(function(o){return o.t+':'+(o.k||'')})")
    lg = q('tgYakdo.legend()')
    check('🗺 배치 · 라바콘 · 집회 구역', 'unit:co' in ts and 'bar:cone' in ts and 'area:rally' in ts, ts)
    check('🗺 범례 — 라바콘 개수 · 구역 넓이', any('라바콘' in x for x in lg) and any('㎡' in x for x in lg), lg)
    size = q('(function(){var c=tgYakdo.sheet();return [c.width,c.height]})()')
    check('🗺 요도 A4 그림', size == [1654, 2339], size)
    err = q('JSON.stringify(window.__ERR)')
    check('화면 오류 0', err == '[]', err)
finally:
    c.close()
    srv.shutdown()

print('사고 약도 검사: ' + ('통과' if not fails else '실패 %d' % len(fails)))
sys.exit(1 if fails else 0)
