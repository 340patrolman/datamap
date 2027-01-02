# -*- coding: utf-8 -*-
# 실시간 한 장 다시 굽기 + 올리기(소유자 허락 2026-10-04 「권고대로 모두 진행」) — Windows 작업 스케줄러가 정해진 시각에 부른다.
#   data/live-seocho.json 과 data/utic-ims.json(2026-10-10 UTIC 돌발 스냅숏 · tools/utic-bake.py · 이 PC 의 IP 에서만 받아진다) 둘만 커밋한다(작업 중인 다른 파일은 건드리지 않는다). 올리기가 막히면(앞서 간 커밋 등) 이번 판은 건너뛴다.
import os, sys, subprocess, time, importlib.util
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AREA = os.path.join(os.path.dirname(ROOT), '07_API키', 'out', 'seoul_places_121', '서울시 주요 121장소 영역')
LOG = os.path.join(os.path.dirname(ROOT), '07_API키', 'out', 'live-refresh.log')
def log(m):
    with open(LOG, 'a', encoding='utf-8') as f: f.write(time.strftime('%Y-%m-%d %H:%M ') + m + '\n')
def git(*a):
    r = subprocess.run(['git'] + list(a), cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='replace', creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))  # 2026-11-21 pythonw 에서 git 을 부를 때 검은 창이 떠 게임이 끊김 — 창 없이
    return r.returncode, (r.stdout + r.stderr).strip()
def other_pc_leads():
    """(2026-12-31) 두 PC 에 같은 예약을 둔다 — 신호 수집을 다른 PC 가 맡고 있으면(tools/signal/sweep-guard.py 가 10분 안에 「맡음」이라 적었으면) 이 PC 는 쉰다. 적힌 것이 없으면 예전처럼 돈다."""
    import glob, json, socket
    try:   # (같은 날 고침) 이 PC 지킴이가 「기다림」이면 쉰다 — 다른 PC 가 적은 것이 동기화로 늦게 와도 겹쳐 돌지 않게(17:50 에 두 PC 가 같이 돌아 항시컴에 못 올린 커밋이 남았다)
        m = json.load(open(os.path.join(os.path.dirname(ROOT), '07_API키', 'out', 'tdata', 'hb_%s.json' % socket.gethostname()), encoding='utf-8'))
        if m.get('role') == 'standby' and time.time() - m.get('ts', 0) < 1200: return '다른 PC'
    except Exception: pass
    for p in glob.glob(os.path.join(os.path.dirname(ROOT), '07_API키', 'out', 'tdata', 'hb_*.json')):
        try:
            d = json.load(open(p, encoding='utf-8'))
            if d.get('host') != socket.gethostname() and d.get('role') == 'active' and time.time() - d.get('ts', 0) < 1200: return d.get('host')
        except Exception: pass
    return None
_o = other_pc_leads()
if _o: log('다른 PC(%s)가 맡고 있어 쉰다' % _o); sys.exit(0)
try:
    spec = importlib.util.spec_from_file_location('fb', os.path.join(ROOT, 'tools', 'flow-bake.py')); fb = importlib.util.module_from_spec(spec); spec.loader.exec_module(fb)
    fb.bake_live(AREA)
    try:   # UTIC 돌발 — 못 받아도(IP 가 바뀜·점검 등) 실시간 한 장은 그대로 올린다
        sp2 = importlib.util.spec_from_file_location('ub', os.path.join(ROOT, 'tools', 'utic-bake.py')); ub = importlib.util.module_from_spec(sp2); sp2.loader.exec_module(ub); ub.bake()
    except Exception as e: log('UTIC 돌발 못 받음 ' + repr(e)[:160])
    FILES = ['data/live-seocho.json', 'data/utic-ims.json']
    git('add', '--', 'data/utic-ims.json')
    c, o = git('diff', '--quiet', 'HEAD', '--', *FILES)
    if c == 0: log('바뀐 것 없음'); sys.exit(0)
    c, o = git('commit', '-m', 'live: 실시간 도시데이터·UTIC 돌발 다시 받음 ' + time.strftime('%m-%d %H:%M') + '\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>', '--', *FILES)
    if c: log('커밋 실패 ' + o[-200:]); sys.exit(1)
    c, o = git('push', '-q', 'origin', 'main')
    if c:   # (2026-12-31) 다른 PC 가 먼저 올려 거부되면 커밋끼리만 합쳐 올린다(tools/push-merge.py) — 커밋 안 한 파일이 있어도 막히지 않는다
        r = subprocess.run([sys.executable, '-X', 'utf8', os.path.join(ROOT, 'tools', 'push-merge.py')], cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='replace', creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        c, o = r.returncode, (r.stdout + r.stderr).strip()
    log('올림' if c == 0 else '올리기 실패(다음 판에 같이 올라간다) ' + o[-200:])
except Exception as e:
    log('오류 ' + repr(e)[:300]); sys.exit(1)
