# -*- coding: utf-8 -*-
# 신호 수집 「맡은 PC」 지킴이(tools/signal/sweep-guard.py)의 셈만 본다 — 통신·파일·수집기 없이 decide() 한 함수.
#   쓰기: py -3.12 -X utf8 tools/check/guard-check.py   (실패가 있으면 1 로 끝난다)
import os, sys, importlib.util
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sp = importlib.util.spec_from_file_location('g', os.path.join(ROOT, 'tools', 'signal', 'sweep-guard.py')); G = importlib.util.module_from_spec(sp); sp.loader.exec_module(G)
G.ME = 'B'
act = lambda host, since: {'host': host, 'role': 'active', 'since': since, 'ts': 0}
sby = lambda host: {'host': host, 'role': 'standby', 'since': 0, 'ts': 0}
Q = G.GITQUIET
CASES = [
    ('기다림 · 다른 PC 가 맡음 → 기다린다', ('standby', 0, [act('A', 100)], Q + 1, True), 'wait'),
    ('기다림 · 아무도 없고 커밋도 20분 넘게 없음 → 맡는다', ('standby', 0, [], Q + 1, True), 'claim'),
    ('기다림 · 적은 것은 없지만 커밋이 방금 있음(옛 코드 PC 가 돎 · 동기화 끊김) → 기다린다', ('standby', 0, [], 60, True), 'wait'),
    ('기다림 · GitHub 에 못 물어봄(인터넷 없음) → 기다린다', ('standby', 0, [], None, True), 'wait'),
    ('기다림 · 넘겨받을 재료(목록·장부)가 아직 없음 → 기다린다', ('standby', 0, [], Q + 1, False), 'wait'),
    ('기다림 · 다른 PC 도 기다림뿐 → 맡는다', ('standby', 0, [sby('A')], Q + 1, True), 'claim'),
    ('맡음 · 혼자 → 그대로', ('active', 100, [], None, True), 'keep'),
    ('맡음 · 다른 PC 가 켜져 기다림 → 그대로(빼앗기지 않는다)', ('active', 100, [sby('A')], None, True), 'keep'),
    ('맡음 · 다른 PC 가 더 먼저 맡음 → 내려놓는다', ('active', 100, [act('A', 50)], None, True), 'yield'),
    ('맡음 · 다른 PC 가 더 늦게 맡음 → 그대로', ('active', 100, [act('A', 150)], None, True), 'keep'),
    ('맡음 · 같은 때 맡음 · 이름이 앞선 쪽(A)이 남는다 → B 는 내려놓는다', ('active', 100, [act('A', 100)], None, True), 'yield'),
    ('맡음 · 같은 때 맡음 · 내가 이름이 앞섬(B < C) → 그대로', ('active', 100, [act('C', 100)], None, True), 'keep'),
]
bad = 0
for name, a, want in CASES:
    got = G.decide(*a); ok = got == want; bad += not ok
    print(('통과 ' if ok else '실패 ') + name + ('' if ok else ' — 나온 것 ' + got))
# 두 PC 가 같은 때 맡았을 때 꼭 한 곳만 남는가
G.ME = 'A'; a1 = G.decide('active', 100, [act('B', 100)], None, True); G.ME = 'B'; b1 = G.decide('active', 100, [act('A', 100)], None, True)
ok = sorted([a1, b1]) == ['keep', 'yield']; bad += not ok
print(('통과 ' if ok else '실패 ') + '같은 때 맡으면 꼭 한 곳만 남는다 (%s · %s)' % (a1, b1))
# (2027-01-02) 올리기 기록으로 서로 알아보기 — 표시 파일이 안 넘어와도
T = 1000000; rec = lambda host, ago, since: '%d\x1f%s\n\nPC: %s %d\nCo-Authored-By: x\n\x1e\n' % (T - ago, G.SUBJ, G.mark(host), since)
def see(me, txt, hosts=('A', 'B')):
    G.ME = me; r = G.parse_rows(txt); return G.git_age(r, T), G.git_peers(r, hosts, T)
MORE = []
g, p = see('B', rec('A', 300, 50)); MORE += [('A 가 5분 전에 올림 → B 는 기다린다', G.decide('standby', 0, p, g, True), 'wait')]
g, p = see('B', rec('A', 1500, 50)); MORE += [('A 가 25분째 안 올림 → B 가 맡는다', G.decide('standby', 0, p, g, True), 'claim')]
t = rec('A', 60, 50) + rec('B', 200, 900); g, p = see('B', t); MORE += [('A 가 잠들었다 깨어 다시 올림 · B 는 나중에 맡음 → B 가 내려놓는다', G.decide('active', 900, p, None, True), 'yield')]
g, p = see('A', t); MORE += [('그때 A 는 그대로', G.decide('active', 50, p, None, True), 'keep')]
t = rec('A', 60, 100) + rec('B', 90, 100); MORE += [('같은 때 맡아도 꼭 한 곳만(올리기 기록으로)', sorted([G.decide('active', 100, see(m, t)[1], None, True) for m in 'AB']), ['keep', 'yield'])]
g, p = see('A', rec('A', 60, 50)); MORE += [('내가 올린 것은 다른 PC 로 안 본다', p, [])]
g, p = see('B', '%d\x1f%s\n\nCo-Authored-By: x\n\x1e' % (T - 60, G.SUBJ)); MORE += [('표가 없는 옛 커밋 → 때만 보고 기다린다', (p, G.decide('standby', 0, p, g, True)), ([], 'wait'))]
MORE += [('못 물어봄 → 기다린다', G.decide('standby', 0, G.git_peers(None, ()), G.git_age(None), True), 'wait'), ('올리는 글에 PC 이름이 없다', 'DESKTOP' in (setattr(G, 'ME', 'DESKTOP-X') or G.tag(5)) or G.parse_rows('1\x1f' + G.tag(5))[0][2] != 5, False)]
for name, got, want in MORE:
    ok = got == want; bad += not ok; CASES.append(None); print(('통과 ' if ok else '실패 ') + name + ('' if ok else ' — 나온 것 %s' % (got,)))
print('모두 %d줄 · 실패 %d' % (len(CASES) + 1, bad)); sys.exit(1 if bad else 0)
