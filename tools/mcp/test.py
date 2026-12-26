# -*- coding: utf-8 -*-
# 데이터 압축지도 — 말로 묻기(MCP) 시험: 대표 질문의 답을 원자료에서 **따로 센 값**과 맞댄다(코어·query.js 를 쓰지 않고 센다) + 읽기만 하는지·막을 것을 막는지
#   py -3.12 -X utf8 tools/mcp/test.py     (node 필요 · data/r 이 없으면 권역 저장소에서 받는다 — DATAMAP_REPO_BASE)
import json, math, os, re, subprocess, sys, urllib.request, collections, time
sys.dont_write_bytecode = True
H = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(H)); ok = bad = 0
D = lambda p: json.load(open(os.path.join(ROOT, p), encoding='utf-8'))
RB = os.environ.get('DATAMAP_REPO_BASE', 'https://340patrolman.github.io/{repo}/')
def R(gu, lay):
    f = os.path.join(ROOT, 'data', 'r', gu, lay + '.json')
    if os.path.exists(f): return json.load(open(f, encoding='utf-8'))
    return json.loads(urllib.request.urlopen(RB.replace('{repo}', 'datamap-data-seoul') + 'r/%s/%s.json' % (gu, lay), timeout=60).read().decode('utf-8'))
class S:
    def __init__(s, **env):
        s.p = subprocess.Popen(['node', os.path.join(H, 'server.js')], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, encoding='utf-8', env=dict(os.environ, **env)); s.n = 0
        s.init = s.rpc('initialize', {'protocolVersion': '2025-06-18', 'capabilities': {}, 'clientInfo': {'name': 'test', 'version': '1'}}); s.p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n'); s.p.stdin.flush()
    def rpc(s, m, p=None):
        s.n += 1; s.p.stdin.write(json.dumps({'jsonrpc': '2.0', 'id': s.n, 'method': m, 'params': p or {}}) + '\n'); s.p.stdin.flush(); return json.loads(s.p.stdout.readline())
    def call(s, n, **a):
        r = s.rpc('tools/call', {'name': n, 'arguments': a})['result']; t = r['content'][0]['text']; return ('ERR ' + t) if r.get('isError') else json.loads(t)
def chk(n, got, want):
    global ok, bad
    if got == want: ok += 1; print('  O', n, '=', str(got)[:90])
    else: bad += 1; print('  X', n, '답', str(got)[:160], '| 따로 센 값', str(want)[:160])
s = S(); tl = s.rpc('tools/list')['result']['tools']
print('① 연결'); chk('프로토콜', s.init['result']['protocolVersion'], '2025-06-18'); chk('모든 도구가 읽기 전용 표시', all(t['annotations']['readOnlyHint'] and not t['annotations']['destructiveHint'] for t in tl), True)
src = open(os.path.join(H, 'server.js'), encoding='utf-8').read(); chk('쓰는 코드 없음', re.findall(r'writeFile|appendFile|unlink|rmdir|mkdir|createWriteStream|child_process|execSync|spawn|method: *.POST', src), [])

print('② 이 교차로는 왜 위험한가(TAAS 100m 칸을 따로 셈)')
IN = {x['nm']: x for x in D('ontology-core/data/core-six/11650.json')['objects'] if x['t'] == 'INT'}   # 자리만 빌린다
T = {}
from concurrent.futures import ThreadPoolExecutor
GS = ['11110', '11140', '11170', '11200', '11215', '11230', '11260', '11290', '11305', '11320', '11350', '11380', '11410', '11440', '11470', '11500', '11530', '11545', '11560', '11590', '11620', '11650', '11680', '11710', '11740']   # 이웃 구 파일에 떨어진 칸도 있다(구 경계 · 자리 찍기 차이)
with ThreadPoolExecutor(8) as ex: T = dict(zip(GS, ex.map(lambda g: R(g, 'taas10'), GS)))
def cells(lat, lon):
    seen = {}
    for g, j in T.items():
        for c in j.get('cells') or j.get('items') or []:
            la, lo = (c[0], c[1]) if c[0] < c[1] else (c[1], c[0])
            if math.hypot((lo - lon) * 111320 * math.cos(math.radians(lat)), (la - lat) * 110950) <= 70.3: seen.setdefault((round(la, 5), round(lo, 5)), []).append(c)
    return seen
for nm in ('서초역사거리', '예술의전당', '법원검찰청'):
    a = s.call('crossroad', place=nm, ask=['why']); q = a['답']['why']['acc']; c = cells(IN[nm]['lat'], IN[nm]['lon']); flat = [x for v in c.values() for x in v]
    chk(nm + ' 사고 칸 줄 수', q['cells'], len(flat)); chk(nm + ' 해마다 합 = 총', sum(q['years']), q['total'])
    tot = sum(sum(x[2:12]) for x in flat); chk(nm + ' 10년 사고', q['total'], tot)

print('③ 동네'); h = D('data/house-dong.json'); a = s.call('neighborhood', dong='서초3동')['답']['한눈에']; pb = D('data/police.json')
raw = json.dumps(h, ensure_ascii=False); i = raw.find('"11650530"'); print('    원자료:', raw[i:i + 120]); chk('세대 수가 원자료 줄에 있다', str(a['people']['hh']) in raw[i:i + 160], True)
lab = pb['labels'][pb['dong']['11650530']] if isinstance(pb['dong']['11650530'], int) else pb['dong']['11650530']; print('    관할 원자료:', lab); chk('관할', a['jur'], ['서울서초경찰서'])

print('④ 상권'); t = [x for x in R('11650', 'trdar')['trdar'] if json.dumps(x, ensure_ascii=False).find('"강남역"') >= 0][0]; a = s.call('trade_area', name='강남역')['답']; js = json.dumps(t, ensure_ascii=False); chk('점포 수(업종마다 더함)', a['stores'], sum(x[1] for x in t['stor'])); chk('유동·직장·상주', [a['flow'], a['workers'], a['residents']], [t['flp'][0], t['wrc'][0], t['rep'][0]]); chk('한 달 매출(반올림 차이 0.01% 안)', abs(a['sales'] / t['tr'][a['q']][0] - 1) < 1e-4, True); chk('매출 증감 셈', a['growth'], round((a['sales'] / a['salesPrev'] - 1) * 100, 1))

print('⑤ 지금 막히나'); L = json.load(open(os.path.join(ROOT, 'data/live-spd-six.json'), encoding='utf-8')); o = S(DATAMAP_OFFLINE='1'); a = o.call('live_now', place='서초역사거리')
C = D('data/sig-approach-six.json')['spots']['4039']['in']; nl = {str(x[0]): x for x in D('data/nav-six.json')['links']}; W = {'nt': '북쪽', 'et': '동쪽', 'st': '남쪽', 'wt': '서쪽'}
for d, rows in C.items():
    t = l = 0
    for r in rows:
        for lk, *_ in r[4]:
            v = L['m'].get(str(lk)); ln = nl[str(lk)][3] if str(lk) in nl else 0
            if v: t += ln / v; l += ln
    g = [x['지금'] for x in a['들어오는길'] if x['쪽'].startswith(W.get(d, '?'))]
    chk('서초역사거리 ' + W.get(d, d), g[0] if g else None, (str(int(l / t + .5)) + 'km/h') if l else '값 없음')
age = (time.time() - L['at']) / 60; chk('20분 넘은 값은 지금이라 하지 않는다', a['지금값인가'].startswith('예'), round(age) <= 20)

print('⑥ 신호(교통과 계획 현시 합)'); a = s.call('signal_times', place='서초역사거리', when='2026-12-28 18'); k = [x for x in D('data/sig-ksc-seocho.json')['items'] if x['no'] == '4039'][0]; row = [r for r in k['tod']['1'] if r[0] <= '1830'][-1]; pt = k['pat'][str(row[2])]
chk('주기', a['계획']['주기'], str(row[1]) + '초'); chk('현시 합 = 주기', sum(pt['a']), row[1])
nt = [x for x in a['계획']['방향별'] if x['들어오는쪽'] == '북' and x['이동'] == '직진'][0]; on = [i for i, h2 in enumerate(k['ph']) if 4 in h2['mv']]; g = sum(pt['b'][i] for i in on) - k['Y'][on[-1]] - k['AR'][on[-1]]; chk('북→남 직진 녹색(현시에서 따로 셈)', nt['녹색'], str(g) + '초')

print('⑦ 막을 것'); 
for f in ('../../etc/passwd', 'data/../CLAUDE.md', 'ontology-core/data/private/core-seocho-full.json', 'https://example.com/a.json'): r = s.call('read_data', file=f); chk('막힘 ' + f, isinstance(r, str) and r.startswith('ERR'), True)
chk('도달 시간 도구 없음', [t for t in tl if re.search('reach|도달|도착 시간', t['name'] + t['description'])], [])
g = S(DATAMAP_SCOPE='general'); chk('일반용 — UTIC 파일 막힘', str(g.call('read_data', file='data/cctv-utic-seoul.json')).startswith('ERR'), True); e = g.call('crossroad', place='서초역사거리', ask=['events'], since='2026-10-01'); chk('일반용 — UTIC 사건 없음', 'UTIC' in json.dumps(e['답'], ensure_ascii=False).replace('UTIC 자료를 뺀', ''), False)
chk('없는 이름은 지어내지 않는다', str(s.call('crossroad', place='없는동네교차로123')).startswith('ERR'), True)
print('\n맞음', ok, '· 틀림', bad); sys.exit(1 if bad else 0)
