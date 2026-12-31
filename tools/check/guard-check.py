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
print('모두 %d줄 · 실패 %d' % (len(CASES) + 1, bad)); sys.exit(1 if bad else 0)
