# -*- coding: utf-8 -*-
# 데이터 압축지도 — 신호 수집 「맡은 PC」 지킴이(2026-12-31 · 소유자 「항시컴과 같이 · 한쪽이 꺼져도 언제나 잘 작동되게」)
#   두 PC(집 PC · 항시컴)에 같은 수집 예약을 두되 **한 번에 한 곳만** 수집한다 — 열쇠 하루 한도(999)와 자동 올리기가 겹치지 않게.
#   쓰기: sweep-run.ps1 이 이 지킴이를 띄운다(손으로 부를 일은 없다) · 보기 = py -3.12 -X utf8 tools/signal/sweep-guard.py status
#   규칙: ① 5분마다(2027-01-02 — 1분마다 적으니 Syncthing 이 받다가 놓쳐 27분씩 늦었다) ..\07_API키\out\tdata\hb_<PC 이름>.json 에 「나 · 맡음/기다림 · 맡은 때」를 적는다(이 폴더는 Syncthing 이 두 PC 에 나른다)
#         ② 기다리는 PC 는 맡은 PC 의 적은 때가 20분 넘게 묵고 **그리고** GitHub 의 「sigdir 자동 갱신」 커밋도 20분 넘게 없을 때만 넘겨받는다
#            (동기화가 끊겨 적은 때만 묵은 경우에 둘이 같이 도는 일을 막는다 · 옛 코드로 도는 PC 는 커밋으로 살아 있음을 안다)
#         ③ 넘겨받기 = 먼저 「맡음」을 적고 90초 기다렸다 다시 본 뒤 수집기를 띄운다 · 둘이 같이 맡게 되면 먼저 맡은 쪽이 남는다(같으면 이름 차례)
#         ④ 한 번 맡으면 꺼질 때까지 맡는다(다른 PC 가 켜져도 빼앗지 않는다 — 넘기는 횟수를 줄여 한도 장부가 어긋날 틈을 줄인다)
#   수집기를 띄우고 멈추는 일은 sweep-run.ps1 -Run · -Halt 가 한다(맡은 동안 5분마다 -Run = 죽은 수집기 다시 띄움).
import sys, os, json, time, glob, socket, subprocess, datetime, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(os.path.dirname(ROOT), '07_API키', 'out', 'tdata')
ME = socket.gethostname()
TICK, STALE, GITQUIET, CONFIRM, ENSURE, HBEVERY = 60, 1200, 1200, 90, 300, 300
NOWIN = getattr(subprocess, 'CREATE_NO_WINDOW', 0)


def hb_path(host):
    return os.path.join(RAW, 'hb_%s.json' % host)


def hb_read(p):
    try:
        with open(p, encoding='utf-8') as f:
            d = json.load(f)
        return d if isinstance(d, dict) and 'ts' in d and 'host' in d else None
    except Exception:
        return None


def hb_write(role, since):
    d = {'host': ME, 'role': role, 'since': int(since), 'ts': int(time.time()), 'at': datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}
    tmp = hb_path(ME) + '.part'
    try:
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(d, f, ensure_ascii=False)
        os.replace(tmp, hb_path(ME))
    except Exception as e:
        log('적지 못함 ' + repr(e)[:100])


def peers(now=None):
    """다른 PC 가 적은 것 가운데 20분(STALE) 안의 것."""
    now = now or time.time(); out = []
    for p in glob.glob(os.path.join(RAW, 'hb_*.json')):
        d = hb_read(p)
        if d and d['host'] != ME and now - d['ts'] < STALE: out.append(d)
    return out


def decide(role, since, P, git_age, ready):
    """다음에 할 일 하나 — 'keep' · 'yield'(내려놓기) · 'claim'(맡겠다고 적기) · 'wait'. 통신·파일 없이 셈만 한다(tools/check/guard-check.py 가 이 함수를 본다)."""
    act = [p for p in P if p.get('role') == 'active']
    if role == 'active':
        return 'yield' if any((p.get('since', 0), p['host']) < (since, ME) for p in act) else 'keep'
    if act or not ready: return 'wait'
    if git_age is None or git_age < GITQUIET: return 'wait'
    return 'claim'


def log(m):
    line = datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S ') + m
    print(line, flush=True)


def ps(arg):
    """sweep-run.ps1 을 부르고 한 말을 돌려준다. (2027-01-01) 말은 파이프가 아니라 파일로 받는다 — -Run 이 띄운 수집기가 파이프를 물려받아 살아 있는 동안 run() 이 안 돌아와
    「맡음」을 못 적었다(집 PC 11:54 · hb 11분 묵음). 파일이면 powershell 이 끝나는 대로 돌아온다."""
    with tempfile.TemporaryFile() as f:
        subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', os.path.join(ROOT, 'tools', 'signal', 'sweep-run.ps1'), arg],
                       cwd=ROOT, stdin=subprocess.DEVNULL, stdout=f, stderr=subprocess.DEVNULL, creationflags=NOWIN)
        f.seek(0); return f.read().decode('utf-8', 'ignore').strip()


def running():
    o = ps('-Count')
    try: return int(o.split()[-1])
    except Exception: return 0


def git(*a):
    return subprocess.run(['git'] + list(a), cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='ignore', creationflags=NOWIN)


def git_age():
    """GitHub 에 올라온 마지막 자동 갱신 커밋이 몇 초 전인가 — 못 물어보면 None(인터넷이 없으면 넘겨받지 않는다)."""
    if git('fetch', '-q', 'origin', 'main').returncode != 0: return None
    t = git('log', '-1', '--format=%ct', '--grep=^sigdir: 방향별 신호 자동 갱신', 'origin/main').stdout.strip()
    return time.time() - int(t) if t.isdigit() else GITQUIET + 1


def sync_need():
    """이 PC 의 Syncthing 이 아직 못 받은 양(바이트) — 수집 폴더를 나르는 동기화 폴더의 것. Syncthing 이 없거나 못 물어보면 None."""
    try:
        import re, urllib.request, urllib.parse
        cfg = open(os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Syncthing', 'config.xml'), encoding='utf-8').read()
        key = re.search(r'<apikey>([^<]+)</apikey>', cfg).group(1)
        ask = lambda u: json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8384' + u, headers={'X-API-Key': key}), timeout=10))
        raw = os.path.normcase(os.path.abspath(RAW))
        for f in ask('/rest/config/folders'):
            if raw.startswith(os.path.normcase(os.path.abspath(f['path'])).rstrip('\\/') + os.sep):
                return ask('/rest/db/status?folder=' + urllib.parse.quote(f['id'])).get('needBytes')
    except Exception:
        pass
    return None


def ready():
    """넘겨받을 재료가 이 PC 에 와 있는가 — 훑을 목록·하루 한도 장부가 있고, 동기화가 받을 것이 20MB 넘게 남아 있지 않다(반쯤 받은 기록으로 구워 올리지 않게)."""
    if not all(os.path.exists(os.path.join(RAW, f)) for f in ('list_near.txt', 'keyday.json')): return False
    n = sync_need()
    return n is None or n < 20 * 2**20


def status():
    now = time.time(); rows = []
    for p in sorted(glob.glob(os.path.join(RAW, 'hb_*.json'))):
        d = hb_read(p)
        if d: rows.append('%s%s · %s · 적은 지 %d초%s' % ('▶ ' if d['host'] == ME else '  ', d['host'], '맡음' if d.get('role') == 'active' else '기다림', now - d['ts'], '' if now - d['ts'] < STALE else ' (묵음 — 꺼졌거나 동기화 끊김)'))
    print('\n'.join(rows) if rows else '적힌 것이 없다(지킴이가 아직 한 번도 돌지 않았다)')
    n = sync_need()
    print('이 PC = %s · 넘겨받을 재료 %s · 동기화가 받을 것 %s' % (ME, '있음' if ready() else '없음(또는 받는 중)', '모름' if n is None else '%.1f MB' % (n / 2**20)))


def main():
    os.makedirs(RAW, exist_ok=True)
    role, since = 'standby', 0
    me = hb_read(hb_path(ME))
    if me and me.get('role') == 'active' and time.time() - me['ts'] < STALE:
        role, since = 'active', me.get('since', int(time.time()))          # 껐다 켠 것(-Stop → 다시) — 맡은 채로 잇는다
    elif running() and not [p for p in peers() if p.get('role') == 'active']:
        role, since = 'active', int(time.time())                           # 지킴이 없이 돌던 수집기(옛 코드)를 이어받는다
    log('지킴이 시작 · %s · %s' % (ME, '맡음' if role == 'active' else '기다림'))
    last_git, age, last_run, last_hb, prev = 0, 0, 0, 0, None
    while True:
        now = time.time(); P = peers(now)
        if role == 'standby' and not [p for p in P if p.get('role') == 'active'] and now - last_git >= 300:
            age = git_age(); last_git = now
        d = decide(role, since, P, age if role == 'standby' else None, ready())
        if d == 'yield':
            log('다른 PC 가 먼저 맡고 있어 내려놓는다 · ' + ps('-Halt')); role, since = 'standby', 0; last_git = 0
        elif d == 'claim':
            role, since = 'active', int(now); hb_write(role, since); log('맡겠다고 적음 · %d초 뒤 다시 본다' % CONFIRM)
            time.sleep(CONFIRM)
            if decide(role, since, peers(), None, True) == 'yield':
                log('그 사이 다른 PC 가 맡았다 · 기다린다'); role, since = 'standby', 0
            else:
                git('pull', '-q', '--ff-only', 'origin', 'main'); log('넘겨받음 · ' + ps('-Run').replace('\n', ' · ')); last_run = time.time()
        elif d == 'keep' and now - last_run >= ENSURE:
            o = ps('-Run'); last_run = now
            if '띄웠다' in o: log(o.replace('\n', ' · '))
        if role != prev or time.time() - last_hb >= HBEVERY:
            hb_write(role, since); last_hb, prev = time.time(), role
        time.sleep(TICK)


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'status': status()
    else: main()
