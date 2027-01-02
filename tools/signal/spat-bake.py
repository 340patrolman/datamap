# -*- coding: utf-8 -*-
# 🚦 방향별 신호 — 서울 교통빅데이터(T-Data) V2X 신호 잔여시간(v2xSignalPhaseTimingInformation)에서
#    「어느 방향 · 무슨 신호 · 몇 초」를 읽어 data/sigdir-seoul.json 으로 굽는다.
#
#   py -3.12 -X utf8 tools/signal/spat-bake.py fetch 4034 4039 …   교차로 번호(C-ITS itstId)마다 한 번 받아 줄여 둔다
#   py -3.12 -X utf8 tools/signal/spat-bake.py fetch --list 파일     한 줄에 번호 하나
#   py -3.12 -X utf8 tools/signal/spat-bake.py build                 줄여 둔 것 → data/sigdir-seoul.json
#
# ⚠ 이 API 는 같은 키로 5분에 한 번만 불린다(V2X_REPEAT_CALL_LIMIT) · 하루 1,000건 — fetch 는 번호 사이에 305초를 쉰다.
# 키는 ../07_API키/keys.json 의 t_data_seoul 에서만 읽는다(찍지 않는다). 원자료·줄인 것은 저장소 밖 ../07_API키/out/tdata/ 에 둔다.
#
# 읽는 법(자료에 「지금 무슨 색」은 없다 — 그 API 는 따로 신청해야 한다):
#   · 한 이동류의 잔여시간은 1초마다 줄다가 상태가 바뀌면 새 값으로 뛴다 → 뛴 자리 사이가 한 구간.
#   · 차량 신호(직진·좌회전·유턴·버스)는 황색이 3~6초다 → 「황색 바로 앞 구간 = 녹색 · 바로 뒤 = 적색」으로 읽는다(추정이라고 화면에 밝힌다).
#   · 보행 신호는 황색이 없어 이 방법으로 색을 가릴 수 없다 → 구간 길이만 싣고 색은 비워 둔다.
#   · 36000(= 3600초)은 「모름」 · 5초 넘게 끊긴 자리(통신 끊김)에 걸친 구간은 버린다.
import sys, os, json, time, gzip, glob, datetime, statistics, math, urllib.request, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RAW = os.path.join(os.path.dirname(ROOT), '07_API키', 'out', 'tdata')
if HERE not in sys.path: sys.path.insert(0, HERE)
import fzlen as FL   # (2026-12-31) 실시간 한 줄을 여러 번 읽어 신호 길이를 직접 재는 셈(통신 없음)
BASE = 'https://t-data.seoul.go.kr/apig/apiman-gateway/tapi/v2xSignalPhaseTimingInformation/1.0'
BASEP = 'https://t-data.seoul.go.kr/apig/apiman-gateway/tapi/v2xSignalPhaseInformation/1.0'   # 신호 상태(지금 무슨 색) — 잔여시간 API 와 5분 제한이 따로라 둘을 번갈아 받으면 두 배
DIRS = ['nt', 'ne', 'et', 'se', 'st', 'sw', 'wt', 'nw']
MVS = ['St', 'Lt', 'Ut', 'Bs', 'Bc', 'Pd']
GAP = 305
CAP_SAFE = 26 * 30000   # 2026-10-10 16:14 부터 — 27쪽까지는 받아지고 32쪽부터 HTTP 500(앞선 줄 수 기준으로 보인다) → 막히면 이보다 얕게만
DENS0 = 0.998   # 교차로 하나가 1초에 쌓는 줄 수(2026-10-10 13시대 실측 0.997~0.998) — sweep 이 받은 쪽에서 다시 잰다


def key():
    return json.load(open(os.path.join(os.path.dirname(ROOT), '07_API키', 'keys.json'), encoding='utf-8-sig'))['t_data_seoul']


def key2():
    """둘째 열쇠(2026-10-11 소유자가 하나 더 받음 · keys.json 의 t_data_seoul2) — 없으면 None. 값은 찍지 않는다."""
    try:
        v = json.load(open(os.path.join(os.path.dirname(ROOT), '07_API키', 'keys.json'), encoding='utf-8-sig')).get('t_data_seoul2')
        return v if isinstance(v, str) and len(v) > 8 else None
    except Exception:
        return None


def mask(t):
    """기록에 찍기 전에 열쇠 값을 가린다(두 열쇠 모두)."""
    t = t.replace(key(), '***')
    k = key2()
    return t.replace(k, '***') if k else t


# ── 열쇠·API 짝 풀(2026-10-14 소유자 지시 「키-API 짝 풀 구조로」) ─────────────────────────────
#   T-Data 게이트웨이(apiman)는 열쇠를 API 단위로 묶는다 — 404 = 「이 열쇠에 이 API 계약 없음」.
#   2026-10-14 12:36 실측: KEY1 = 역사 API 둘(잔여 TimingInformation · 상태 PhaseInformation) 200 · CurrentInfo 404
#                          KEY2 = 역사 API 둘 404 · CurrentInfo · FusionCurrentInfo 200 → 지금은 두 열쇠가 함께 쓰는 API 가 없다
#   그래서 엔드포인트마다 열쇠 차례를 두고, 짝(열쇠, 엔드포인트)마다 살았나·죽었나·쉬나를 따로 센다.
#   · 404 → 그 짝만 죽음 · 30분마다 3줄짜리로 한 번 다시 본다 · 살아나면 저절로 끼운다(승인이 나면 처리량이 저절로 늘어난다)
#   · 401/403/429 → 그 열쇠를 쉰다(사유를 찍는다) · 429 는 서버가 말한 retryAfterSeconds 만큼
#   · 고르기 = 살아 있는 열쇠 가운데 그 API 에서 가장 오래 쉰 것 · 열쇠마다 5분 제한(GAP) · 호출 사이 = GAP ÷ 살아 있는 열쇠 수
#   · 둘 이상 번갈아 쓰는 동안 429 가 세 번 나면 「5분 제한을 같이 쓴다」로 보고 둘째 이후 열쇠를 여섯 시간 쉰다(아직 확인 안 된 것 · 종전 규칙 그대로)
#   열쇠 값은 keys.json 에서만 읽고 기록에는 KEY1/KEY2 라벨만 남긴다. 상태 = ../07_API키/out/tdata/pool_<엔드포인트>.json · 처리량 = throughput.log(매시)
BASEFH = 'https://t-data.seoul.go.kr/apig/apiman-gateway/tapi/v2xSignalPhaseTimingFusionInformation/1.0'   # (2026-10-14 15:40 두 열쇠 승인) 잔여 초 + 상태 이름 **역사** — 잔여시간 역사와 같은 줄 꼴에 상태 칸이 더 붙음 · 5분 제한이 따로라 셋째 훑기로(api 'f')
BASEF = 'https://t-data.seoul.go.kr/apig/apiman-gateway/tapi/v2xSignalPhaseTimingFusionCurrentInfo/1.0'   # 지금 한 줄(잔여 초 + 방향별 상태 이름) · itstId 또는 sggCd 필수
POOL_ORDER = {'timing': ['KEY1', 'KEY2'], 'phase': ['KEY1', 'KEY2'], 'fhist': ['KEY2', 'KEY1'], 'fusion': ['KEY2', 'KEY1']}
POOL_URL = {'timing': BASE, 'phase': BASEP, 'fhist': BASEFH, 'fusion': BASEF}
POOL_PROBE_Q = {'timing': '&pageNo=1&numOfRows=3', 'phase': '&pageNo=1&numOfRows=3', 'fhist': '&pageNo=1&numOfRows=3', 'fusion': '&pageNo=1&numOfRows=3&itstId=4036'}
RECHECK = 1800
DAYCAP_EP = {}   # 엔드포인트별 상한은 이제 안 쓴다(열쇠마다 합 KEYCAP) — 종전 'fusion': 400   # (2026-10-14 15:40) 두 열쇠가 신호 API 여섯 가지 모두 승인됨 → 역사 API 둘을 두 열쇠가 번갈아 쓴다(열쇠마다 하루 약 290 × 2 = 580).
                              #  T-Data 한도 「1일 1,000회」가 열쇠마다인지 API 마다인지 몰라, 열쇠마다 합이 1,000 을 넘지 않게 Fusion 은 열쇠마다 400(두 열쇠 800) — 종전 KEY2 홀로 970
KEYCAP = 999   # (2026-10-14 소유자 「하루에 키별 999회까지 하자」 · 앞서 960) 열쇠마다 하루(한국 날짜) 모든 API 합 — 세 수집(잔여·상태·Fusion)이 keyday.json 하나로 같이 센다
DAYCAP = 900   # (2026-10-14) 공식 안내 하루 1,000회 — 열쇠마다인지 API 마다인지 몰라 짝(열쇠, API)마다 세고 900 에서 멈춘다


def kd_path():
    return os.path.join(RAW, 'keyday.json')


def kd_today():
    return datetime.datetime.fromtimestamp(time.time() + 9 * 3600, datetime.timezone.utc).strftime('%Y-%m-%d')


def kd_pool(label):
    """짝 기록(pool_<ep>.json 의 dn · 그 짝만 고쳐 쓴다)에서 센 그 열쇠의 오늘 합 — keyday.json 이 지워지거나 0 부터 다시 세어져도 이 값 아래로는 안 내려간다"""
    t, n = kd_today(), 0
    for ep in ('timing', 'phase', 'fhist', 'fusion'):
        try:
            S = json.load(open(os.path.join(RAW, 'pool_%s.json' % ep), encoding='utf-8'))['st'].get(label, {})
            if S.get('dd') == t:
                n += S.get('dn', 0)
        except Exception:
            pass
    return n


def kd_get(label):
    """(2026-10-15 18:23 keyday 가 449 → 46 으로 다시 세어진 것을 봄 — 네 수집이 같은 파일을 고쳐 쓰다 읽기 실패 때 0 부터) 장부와 짝 기록 가운데 큰 쪽"""
    try:
        d = json.load(open(kd_path(), encoding='utf-8'))
        v = d.get(label, 0) if d.get('day') == kd_today() else 0
    except Exception:
        v = 0
    return max(v, kd_pool(label))


def put_json(path, obj):
    """임시 파일에 다 쓰고 디스크까지 내려보낸 뒤 바꿔 끼운다 — PC 가 갑자기 꺼져도 반쯤 쓰인(또는 0 으로 찬) 파일이 남지 않게(2026-12-31 13:17 집 PC keyday.json 이 안 읽혔다)"""
    t = '%s.%d.tmp' % (path, os.getpid())
    with open(t, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False); f.flush(); os.fsync(f.fileno())
    for n in range(5):
        try:
            os.replace(t, path); return
        except OSError:                                       # 윈도우에서 Syncthing·다른 수집이 그 파일을 읽는 중이면 바꿔 끼우기가 거부된다 — 잠깐 뒤 다시(2026-12-31 두 PC 가 이 폴더를 같이 본다)
            if n == 4:
                try: os.remove(t)
                except OSError: pass
                raise
            time.sleep(0.2)


def kd_repair():
    """(2026-12-31) 장부가 깨져 거듭 안 읽히면 옆으로 치우고 새로 만든다 — 그대로 두면 kd_add 가 하루 종일 한 번도 못 적는다.
    오늘 센 수는 짝 기록(kd_pool)과 오늘 받은 원자료(fusion/<날짜>.jsonl.gz 의 줄 수) 가운데 큰 쪽에서 다시 시작한다 — 덜 세서 한도를 넘지 않게"""
    n = {}
    try:
        with gzip.open(os.path.join(RAW, 'fusion', kd_today().replace('-', '') + '.jsonl.gz'), 'rt', encoding='utf-8') as f:
            for ln in f:
                k = json.loads(ln).get('key')
                if k: n[k] = n.get(k, 0) + 1
    except Exception:
        pass                                                  # 끝이 잘렸으면 읽힌 데까지만 센다
    d = {'day': kd_today()}
    for k in ('KEY1', 'KEY2'):
        d[k] = max(n.get(k, 0), kd_pool(k))
    try:
        os.replace(kd_path(), kd_path() + '.bad')
    except Exception:
        pass
    put_json(kd_path(), d); print(datetime.datetime.now().strftime('%Y%m%d_%H%M%S'), '[장부] keyday.json 이 깨져 다시 만들었다 ·', ' · '.join('%s %d' % (k, d[k]) for k in ('KEY1', 'KEY2')), flush=True)


def kd_add(label):
    """열쇠의 오늘 호출 수 +1 — 세 수집이 같은 파일을 쓴다(읽고 고쳐 쓰기 사이가 짧아 겹침은 드물다 · 겹쳐도 하나 덜 셀 뿐)"""
    bad = 0
    for _ in range(6):
        try:
            try:
                with open(kd_path(), encoding='utf-8') as f: d = json.load(f)
                if not isinstance(d, dict): raise ValueError('장부 꼴이 아니다')
            except FileNotFoundError:
                d = {}
            except ValueError:                                # 내용이 깨졌다(JSON·글자) — 세 번 거듭이면 다시 만든다
                bad += 1
                if bad >= 3: kd_repair()
                else: time.sleep(0.2)
                continue
            except Exception:
                time.sleep(0.2); continue                     # 읽다 실패(다른 수집이 바꾸는 중)면 0 부터 세지 말고 다시 읽는다
            if d.get('day') != kd_today():
                d = {'day': kd_today()}
            d[label] = max(d.get(label, 0), kd_pool(label) - 1) + 1   # 짝 기록보다 작아졌으면 바로잡는다
            put_json(kd_path(), d)
            return d[label]
        except Exception:
            time.sleep(0.2)
    return None


# ── 끝난 API(2026-12-31) — T-Data 공지 boardId=104: 역사 API 셋(잔여·상태·잔여+상태)은 2026-11-15 까지 · 실제로는 12-30 밤까지 받아지다 12-31 HTTP 410 ──
#   410 이 두 번 이어지면 그 API 를 「끝남」으로 적고(api_ended.json) 부르지 않는다. 하루에 한 번만 다시 봐서 200 이 오면 저절로 되살린다(코드를 고치지 않아도 된다).
#   끝난 API 가 쓰던 하루 몫은 hist_reserve() 가 저절로 Fusion(실시간 한 줄)으로 넘긴다
ENDED_F = os.path.join(RAW, 'api_ended.json')
ENDED_RETRY = 86400


def ended_load():
    try:
        return json.load(open(ENDED_F, encoding='utf-8'))
    except Exception:
        return {}


def ended_mark(ep, code):
    """응답 하나를 적는다 — 410 이면 센다(둘부터 끝남) · 200 이면 지운다. 그 밖의 응답은 그대로 둔다"""
    if code not in (200, 410):
        return
    d = ended_load(); e = d.get(ep)
    if code == 200:
        if not e: return
        d.pop(ep, None)
    else:
        e = e or {'first': time.time(), 'n': 0}
        e.update(n=e['n'] + 1, last=time.time(), next=time.time() + ENDED_RETRY); d[ep] = e
    try:
        atomic_write(ENDED_F, json.dumps(d, ensure_ascii=False))
    except Exception:
        pass


def is_ended(ep, retry=False):
    """끝난 API 인가 · retry=True 면 하루 한 번 다시 볼 때가 됐을 때 거짓을 준다(부르는 쪽만 쓴다)"""
    e = ended_load().get(ep)
    return bool(e and e.get('n', 0) >= 2 and not (retry and time.time() >= e.get('next', 0)))


def hist_reserve():
    """오늘 남은 시간 동안 역사 훑기(잔여·상태 둘)가 열쇠 하나로 더 부를 어림 — 열쇠마다 API 하나에 5분(GAP)에 한 번 꼴 · 끝난 API(is_ended)는 세지 않는다"""
    live = [ep for ep in ('timing', 'phase', 'fhist') if not is_ended(ep)]
    if not live:
        return 6                                           # 하루 한 번 다시 보는 호출 몫(셋 × 두 번)
    sod = (time.time() + 9 * 3600) % 86400; h0 = int(sod // 3600)
    nk = lambda h: len(live) if (h - 1) % 6 < 2 else (1 if 'timing' in live else 0)             # (2026-10-15) 묶음 셋째~여섯째 시간은 잔여 훑기 하나만 돈다(상태·잔여+상태는 쉼)
    sec = (3600 - sod % 3600) * nk(h0) + sum(3600 * nk(h) for h in range(h0 + 1, 24))
    return int(sec / GAP) + 5                              # 역사 훑기(잔여·상태·잔여+상태)가 오늘 더 부를 어림


def keyval(label):
    return key() if label == 'KEY1' else key2()


class KeyPool:
    def __init__(self, ep, gap=GAP):
        self.ep, self.gap0 = ep, gap
        self.order = [k for k in POOL_ORDER[ep] if keyval(k)]
        self.f = os.path.join(RAW, 'pool_%s.json' % ep)
        self.st = {k: {'state': 'alive' if i == 0 else 'unknown', 'next': 0.0, 'rest': 0.0, 'why': '', 'last': 0.0, 'dd': '', 'dn': 0} for i, k in enumerate(self.order)}   # 첫 열쇠는 살았다고 보고 시작한다(살펴보는 호출도 5분 제한을 먹는다)
        try:
            old = json.load(open(self.f, encoding='utf-8'))
            for k, v in old.get('st', {}).items():
                if k in self.st:
                    self.st[k].update({x: v[x] for x in ('state', 'next', 'rest', 'why', 'last', 'dd', 'dn') if x in v})
        except Exception:
            pass
        self.n429 = 0; self.hr = datetime.datetime.now().strftime('%Y%m%d_%H'); self.cnt = {}

    def save(self):
        try:
            put_json(self.f, {'ep': self.ep, 'at': time.time(), 'st': self.st})
        except Exception:
            pass

    def say(self, *a):
        print(datetime.datetime.now().strftime('%Y%m%d_%H%M%S'), '[풀 %s]' % self.ep, *a, flush=True)

    def today(self):
        return datetime.datetime.fromtimestamp(time.time() + 9 * 3600, datetime.timezone.utc).strftime('%Y-%m-%d')   # 한국 날짜

    def capped(self, k):
        S = self.st[k]
        if S.get('dd') == self.today() and S.get('dn', 0) >= DAYCAP_EP.get(self.ep, DAYCAP):
            return True
        used = kd_get(k)
        if self.ep == 'fusion':
            return used + hist_reserve() >= KEYCAP          # Fusion 은 역사 훑기가 오늘 더 쓸 몫을 남기고 그 나머지만
        return used >= KEYCAP

    def alive(self):
        nw = time.time()
        return [k for k in self.order if self.st[k]['state'] == 'alive' and self.st[k]['rest'] <= nw and not self.capped(k)]

    def gap(self):
        return max(30, self.gap0 // max(1, len(self.alive())))

    def probe(self, k):
        u = POOL_URL[self.ep] + '?apikey=' + keyval(k) + POOL_PROBE_Q[self.ep]
        kd_add(k)                                             # 살펴보는 호출도 하루 한도에 든다
        try:
            r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60); c = r.status; r.read()
        except urllib.error.HTTPError as e:
            c = e.code
        except Exception:
            c = 0
        S = self.st[k]
        if c in (200, 429):
            S.update(state='alive', why=''); S['last'] = time.time()
            self.say('%s 살아 있다(HTTP %d) — 끼운다 · 살아 있는 열쇠 %d개' % (k, c, len(self.alive())))
        elif c == 404:
            S.update(state='dead', next=time.time() + RECHECK, why='404 이 API 계약 없음')
            self.say('%s 아직 안 됨(HTTP 404 · 이 API 계약 없음) — %d분 뒤 다시 본다' % (k, RECHECK // 60))
        else:
            S.update(next=time.time() + RECHECK, why='HTTP %d' % c)
            if S['state'] == 'unknown':
                S['state'] = 'dead'
            self.say('%s 살펴보기 HTTP %d — %d분 뒤 다시 본다' % (k, c, RECHECK // 60))
        self.save()
        return c

    def refresh(self):
        if self.ep != 'fusion' and is_ended(self.ep):
            return                                            # 끝난 API 는 30분마다 살펴보지 않는다
        nw = time.time()
        for k in self.order:
            S = self.st[k]
            if S['state'] in ('dead', 'unknown') and S['next'] <= nw:
                self.probe(k)

    def pick(self):
        """(열쇠 라벨, 기다릴 초) — 살아 있는 열쇠가 없으면 첫 열쇠로 그대로 간다(수집이 끊기지 않게)"""
        al = self.alive()
        if not al:
            k = self.order[0]
            if self.capped(k) and all(self.capped(x) for x in self.order if self.st[x]['state'] == 'alive'):
                nw = time.time(); mid = nw - (nw + 9 * 3600) % 86400 + 86400 + 5   # 다음 날 0시(한국) 5초 뒤
                return k, mid - nw
            return k, max(0.0, max(self.st[k]['last'] + self.gap0, self.st[k]['rest']) - time.time())
        k = min(al, key=lambda x: self.st[x]['last'])
        return k, max(0.0, self.st[k]['last'] + self.gap0 - time.time())

    def mark(self, k):
        S = self.st[k]; S['last'] = time.time(); d = self.today()
        if S.get('dd') != d:
            S['dd'], S['dn'] = d, 0
        S['dn'] = S.get('dn', 0) + 1
        tot = kd_add(k)
        if S['dn'] == DAYCAP_EP.get(self.ep, DAYCAP):
            self.say('%s 오늘 %d번 — 이 짝은 다음 날 0시까지 멈춘다' % (k, S['dn']))
        if tot == KEYCAP:
            self.say('%s 오늘 모든 API 합 %d번 — 이 열쇠는 다음 날 0시까지 멈춘다' % (k, tot))
        self.save()

    def tally(self, k, c):
        h = datetime.datetime.now().strftime('%Y%m%d_%H')
        if h != self.hr:
            self.flush()
            self.hr, self.cnt = h, {}
        b = self.cnt.setdefault(k, {'ok': 0, '404': 0, '429': 0, 'etc': 0})
        b['ok' if c == 200 else ('404' if c == 404 else ('429' if c == 429 else 'etc'))] += 1

    def flush(self):
        if not self.cnt:
            return
        try:
            line = '%s %s ' % (self.hr, self.ep) + ' · '.join('%s 성공 %d(분당 %.3f) 404 %d 429 %d 그밖 %d · 오늘 누적 %d' % (k, v['ok'], v['ok'] / 60.0, v['404'], v['429'], v['etc'], self.st.get(k, {}).get('dn', 0)) for k, v in sorted(self.cnt.items()))
            open(os.path.join(RAW, 'throughput.log'), 'a', encoding='utf-8').write(line + '\n')
        except Exception:
            pass

    def note(self, k, c, body=''):
        """응답을 받은 뒤 — 짝·열쇠 상태를 고친다. 돌려주는 값 = 서버가 말한 기다림(429) 또는 None"""
        self.tally(k, c); ended_mark(self.ep, c)
        S = self.st[k]; multi = len(self.alive()) > 1
        if c == 200:
            S.update(state='alive', why='')
        elif c == 404:
            S.update(state='dead', next=time.time() + RECHECK, why='404 이 API 계약 없음')
            self.say('%s 이 API 에 계약이 없다(HTTP 404) — 이 짝만 쉰다 · %d분 뒤 다시 본다 · 남은 열쇠 %s' % (k, RECHECK // 60, ','.join(self.alive()) or '없음(첫 열쇠로 계속)'))
        elif c in (401, 403):
            S.update(rest=time.time() + RECHECK, why='HTTP %d 인증 거절' % c)
            self.say('%s 인증 거절(HTTP %d) — 이 열쇠를 %d분 쉰다' % (k, c, RECHECK // 60))
        elif c == 429 or (self.ep == 'fusion' and '"22"' in (body or '')[:200]):
            if self.ep == 'fusion' and ('LIMIT' in (body or '').upper() or '"22"' in (body or '')[:200]):
                S['dd'], S['dn'] = self.today(), DAYCAP_EP.get(self.ep, DAYCAP)   # 일일 한도 넘김 — 그날은 멈춘다(다음 날 0시에 다시)
                self.say('%s 일일 한도 넘김 응답 — 그날은 멈춘다' % k); self.save(); return 60
            try:
                w = int(json.loads(body).get('retryAfterSeconds', self.gap0)) + 5
            except Exception:
                w = self.gap0
            S.update(rest=time.time() + w, why='429 5분 제한')
            if multi:
                self.n429 += 1
                if self.n429 >= 3:
                    for x in self.order[1:]:
                        self.st[x].update(rest=time.time() + 6 * 3600, why='번갈아 쓰는 동안 429 세 번 — 5분 제한을 같이 쓰는 것으로 봄')
                    self.n429 = 0
                    self.say('번갈아 쓰는 동안 429 가 세 번 — 열쇠들이 5분 제한을 같이 쓰는 것으로 본다 · 둘째 이후 열쇠를 여섯 시간 쉰다')
            self.save()
            return w
        self.save()
        return None


def call(itst, rows=1500):
    u = BASE + '?apikey=' + key() + '&pageNo=1&numOfRows=%d&itstId=%s' % (rows, itst)
    req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'})
    try:
        r = urllib.request.urlopen(req, timeout=180)
        return r.status, r.read().decode('utf-8', 'ignore'), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8', 'ignore'), dict(e.headers)


def cits():
    """서울 C-ITS 교차로 지도정보(v2xCrossroadMapInformation · 2026-09-10 받은 2,779곳) — 번호 → [위도, 경도, 이름]"""
    out = {}
    f = os.path.join(os.path.dirname(ROOT), '07_API키', '신호앱', 'data', 'cits_cross_2779_20260910.txt')
    if os.path.exists(f):
        for ln in open(f, encoding='utf-8'):
            a = ln.strip().split('|')
            if len(a) >= 4:
                try: out[a[0]] = [round(float(a[2]), 6), round(float(a[3]), 6), a[1]]
                except ValueError: pass
    return out


def scan():
    """정각 직후 한 번 — 그 시각에 값을 보내는 교차로 번호를 모두 센다(교차로마다 몇 줄뿐일 때 3만 줄을 한 번에)."""
    now = datetime.datetime.now()
    tgt = (now + datetime.timedelta(hours=1)).replace(minute=0, second=7, microsecond=0)
    time.sleep(max(0, (tgt - now).total_seconds()))
    u = BASE + '?apikey=' + key() + '&pageNo=1&numOfRows=30000'
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=300); st = r.status; b = r.read().decode('utf-8', 'ignore')
    except urllib.error.HTTPError as e:
        st = e.code; b = e.read().decode('utf-8', 'ignore')
    stamp = datetime.datetime.now().strftime('%Y%m%d_%H%M')
    if st != 200:
        print(stamp, 'scan HTTP', st, b[:200].replace(key(), '***'), flush=True); return []
    J = json.loads(b); ids = {}; comp = {}
    for x in J:
        i = str(x['itstId']); ids[i] = ids.get(i, 0) + 1
        comp.setdefault(i, set()).update(kk[:4] for kk, v in x.items() if kk.endswith('RmdrCs') and v is not None)
    json.dump({'at': stamp, 'rows': len(J), 'ids': ids, 'comp': {i: sorted(v) for i, v in comp.items()}}, open(os.path.join(RAW, 'ids_%s.json' % stamp), 'w', encoding='utf-8'))
    print(stamp, 'scan 줄', len(J), '교차로', len(ids), '(3만 줄에 걸렸으면 더 있다)' if len(J) >= 30000 else '', flush=True)
    return list(ids)


def auto(lat=37.4917, lon=127.0077):
    """다음 정각에 목록을 세고, 서초역에서 가까운 교차로부터 5분에 하나씩 받아 굽는다(끝날 때까지 돈다)."""
    ids = scan()
    C = cits(); done = set(os.path.basename(f).split('_')[0] for f in glob.glob(os.path.join(RAW, 'red', '*.json')))
    dist = lambda i: ((C[i][0] - lat) * 111000) ** 2 + ((C[i][1] - lon) * 88800) ** 2 if i in C else 9e18
    todo = sorted([i for i in ids if i not in done], key=dist)
    print('받을 교차로', len(todo), '가까운 것부터', [(i, C.get(i, [0, 0, '?'])[2], round(dist(i) ** 0.5)) for i in todo[:8]], flush=True)
    time.sleep(GAP)
    for n in range(0, len(todo), 6):
        fetch(todo[n:n + 6]); build(); time.sleep(GAP)


VGAP = 40 * 60      # 검증 = 40분 넘게 띄운 두 번의 닻이 같은 주기로 맞물리는가
FRESH = 75 * 60     # 닻이 이보다 낡으면 다시 받는다
_AC = {}


def anchors(strong=False):
    """교차로마다 닻을 받은 시각들(epoch) — red 파일을 한 번만 읽어 둔다.
    strong=True 면 8분 넘게 받은 창의 닻만(2026-10-11 — 정각 직후 5분 창은 계획이 바뀌는 사이의 값이 섞인다: 서울고교 일 13·14·15시가 모두 4~10분 창이라 주기 197·160·168 · 옵셋 122·83·153)."""
    out = {}
    for f in glob.glob(os.path.join(RAW, 'red', '*.json')):
        if f not in _AC:
            try:
                r = json.load(open(f, encoding='utf-8'))
                w9 = (int(r['to'][:2]) * 60 + int(r['to'][3:5])) - (int(r['from'][:2]) * 60 + int(r['from'][3:5]))
                _AC[f] = (r['id'], r.get('a'), w9 >= 8)
            except Exception:
                _AC[f] = (None, None, False)
        i, a, st9 = _AC[f]
        if i and a and (st9 or not strong):
            out.setdefault(i, []).append(a)
    return out


LITE_KEYS = ('day', 'cl', 'from', 'cyc', 'ci', 'a', 'v', 'x', 'dq', 'src', 'kp')


def lite_rec(r):
    """가르고가 읽는 칸만 남긴 기록(split_write 의 cl/ 칸). mv = [방위, 이동류, 녹색, 황색, 녹색 시작 자리, 닻 차이] 여섯 칸까지."""
    o = {k: r[k] for k in LITE_KEYS if k in r}
    o['mv'] = [m[:6] for m in (r.get('mv') or []) if (len(m) > 2 and m[2] is not None) or (len(m) > 4 and m[4] is not None) or (len(m) > 5 and m[5] is not None)]
    return o


def split_write(doc):
    """지도(폰)가 읽는 꼴 — data/sigdir/index.json(기록 its 를 뺀 나머지 + fl 교차로마다 표시 · cell 칸 크기) + data/sigdir/c/<칸>.json(그 칸 교차로들의 its · pl — pl 은 2026-10-23 부터 칸에도).
    칸 = floor(위도 / 0.03)_floor(경도 / 0.04) (약 3.3 × 3.5km) · 자리 없는 교차로는 'x'. fl 값: 1 = 다시 받아 맞은 기록(v)이 있다 · 2 = 닻(a)이 있다(더한 값).
    한 장짜리 data/sigdir-seoul.json 은 그대로 둔다. 조각은 내용이 바뀐 것만 다시 쓴다."""
    import math
    CELL = [0.03, 0.04]
    d = os.path.join(ROOT, 'data', 'sigdir')
    os.makedirs(os.path.join(d, 'c'), exist_ok=True)
    os.makedirs(os.path.join(d, 'cl'), exist_ok=True)
    its, pts = doc['its'], doc['pts']
    cells, fl = {}, {}
    for k, L in its.items():
        q = pts.get(k)
        key = '%d_%d' % (math.floor(q[0] / CELL[0]), math.floor(q[1] / CELL[1])) if q else 'x'
        cells.setdefault(key, {})[k] = L
        fl[k] = (1 if any(o.get('v') for o in L) else 0) + (2 if any(o.get('a') for o in L) else 0)
    # 2026-10-23 계획표(pl)도 칸으로 — 색인이 2.3MB(대부분 pl)로 커져 지도·가르고가 바뀔 때마다 통째로 다시 받았다. 지금은 칸에 「더하기」만(색인 pl 도 그대로 · 읽는 쪽이 칸 pl 을 먼저 읽게 바뀐 뒤 색인에서 뺀다)
    pls = {}
    for k, L in (doc.get('pl') or {}).items():
        q = pts.get(k)
        key = '%d_%d' % (math.floor(q[0] / CELL[0]), math.floor(q[1] / CELL[1])) if q else 'x'
        pls.setdefault(key, {})[k] = L
    # 2026-11-07 시각대별 주기(tod)도 칸으로 — 색인 1.06MB 가운데 tod 가 0.91MB 였다(폰이 신호 층을 켤 때마다·15분마다 다시 받는다).
    #  tod 는 교차로 카드(기록을 받은 뒤)에서만 쓴다 · 지도 v2.314.1 이 칸 tod 를 먼저 읽는다 · 색인 tod 는 아래 DROP_TOD 때 뺀다
    tds = {}
    for k, L in (doc.get('tod') or {}).items():
        q = pts.get(k)
        key = '%d_%d' % (math.floor(q[0] / CELL[0]), math.floor(q[1] / CELL[1])) if q else 'x'
        tds.setdefault(key, {})[k] = L
    nw = 0
    for key in sorted(set(cells) | set(pls) | set(tds)):
        part = cells.get(key, {})
        t = json.dumps({'schema': 'tg-sigdir-cell/1', 'cell': key, 'its': part, 'pl': pls.get(key, {}), 'tod': tds.get(key, {})}, ensure_ascii=False, separators=(',', ':'))
        fp = os.path.join(d, 'c', key + '.json')
        try:
            old = open(fp, encoding='utf-8').read()
        except Exception:
            old = None
        if old != t:
            atomic_write(fp, t); nw += 1
        # 2026-11-08 가르고용 가벼운 칸 cl/<칸>.json — 가르고(sigAt·mvOf·sigSides·sigActu·recOk·kscApply)가 읽는 칸만. 기록 수는 줄이지 않는다(sigActu 가 기록 수·시각대별 주기로 감응식을 가린다)
        #  남김: day cl from cyc ci a v x dq src kp · mv 는 앞 여섯 칸만, 녹색·시작 자리·닻 차이(2·4·5)가 모두 비면 뺌 · pl 그대로 · tod 뺌
        #  뺌: dow to ped pd fb fix · mv 6·7번째 칸 — 폰 조건 실측(라이브 v0.45.8 서울)에서 첫 길 뒤 칸 파싱 등으로 주 스레드가 약 9초 막혔다
        lt = json.dumps({'schema': 'tg-sigdir-cell-lite/1', 'cell': key, 'its': {no: [lite_rec(r) for r in L] for no, L in part.items()}, 'pl': pls.get(key, {})}, ensure_ascii=False, separators=(',', ':'))
        fl2 = os.path.join(d, 'cl', key + '.json')
        try:
            old = open(fl2, encoding='utf-8').read()
        except Exception:
            old = None
        if old != lt:
            atomic_write(fl2, lt)
    # 2026-10-24 06:00 부터 색인에서 pl 을 뺀다(지도 v2.290.2 · 가르고 v0.36.3 이 칸 pl 을 읽는다 · 폰에 남은 옛 판이 새 판을 받을 하룻밤 여유를 둠 — 게임 세션과 맞춘 때)
    DROP_PL = datetime.datetime.now() >= datetime.datetime(2026, 10, 24, 6, 0)
    DROP_TOD = datetime.datetime.now() >= datetime.datetime(2026, 11, 8, 6, 0)   # 2026-11-08 06:00 부터 색인에서 tod 를 뺀다(폰에 남은 옛 판이 v2.314.1 을 받을 하룻밤 여유)
    idx = {k: v for k, v in doc.items() if k != 'its' and not (DROP_PL and k == 'pl') and not (DROP_TOD and k == 'tod')}
    idx['schema'] = 'tg-sigdir-idx/1'
    idx['cell'] = CELL
    idx['cells'] = {k: len(v) for k, v in sorted(cells.items())}
    idx['fl'] = fl
    idx['cl'] = 1   # 2026-11-08 가르고용 가벼운 칸 data/sigdir/cl/<칸>.json 이 있다(꼴 tg-sigdir-cell-lite/1)
    idx['fields'] = 'fl{교차로 번호: 표시(1 다시 받아 맞은 기록이 있다 + 2 닻이 있다)} · cell[위도 칸, 경도 칸] · cells{칸: 교차로 수} · 기록(its)은 c/<칸>.json 의 its{교차로 번호: [기록…]} · 계획표 pl 도 c/<칸>.json 의 pl{교차로 번호: […]}(2026-10-23 · 색인 pl 은 읽는 쪽이 바뀐 뒤 뺀다) — 칸 = floor(위도/cell[0])_floor(경도/cell[1]) · 자리 없는 교차로는 x · ' + doc.get('fields', '')
    ip = os.path.join(d, 'index.json')
    atomic_write(ip, json.dumps(idx, ensure_ascii=False, separators=(',', ':')))
    print('나눠 쓰기: 색인', os.path.getsize(ip), 'B · 칸', len(cells), '· 바뀐 칸', nw)


def atomic_write(path, text):
    """(2026-11-07) 임시 파일에 다 쓴 뒤 바꿔 끼운다 — sweep 고리와 fusion 고리가 build() 를 동시에 불러 같은 파일을 덮어쓰면
    짧은 쪽 뒤에 긴 쪽 꼬리가 남아(Extra data) 깨진 sigdir-seoul.json 이 두 번 올라갔다(f1dbe7dac · a2bb130fa)."""
    t = '%s.%d.tmp' % (path, os.getpid())
    with open(t, 'w', encoding='utf-8') as f:
        f.write(text)
    os.replace(t, path)


def json_ok(path):
    try:
        json.load(open(path, encoding='utf-8')); return True
    except Exception:
        return False


def pc_tag():
    """자동 갱신 커밋 끝줄 「PC: 표 맡은때」 — 지킴이가 이것으로 어느 PC 가 도는지 안다(sweep-guard.py tag). 못 만들면 빈 글(올리기는 그대로)"""
    try:
        import importlib.util
        sp = importlib.util.spec_from_file_location('sweep_guard', os.path.join(ROOT, 'tools', 'signal', 'sweep-guard.py')); G = importlib.util.module_from_spec(sp); sp.loader.exec_module(G)
        return G.tag() + '\n'
    except Exception:
        return ''


def publish():
    """data/sigdir-seoul.json 과 맞대 본 결과 data/sig-audit.json 만 올린다(다른 파일은 건드리지 않는다) — 열쇠 검사에 걸리면 올리지 않는다."""
    import subprocess
    run = lambda *a: subprocess.run(a, cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='ignore')
    try:
        if not run('git', 'status', '--porcelain', '--', 'data/sigdir-seoul.json', 'data/live-spd-seocho.json', 'data/live-spd-six.json', 'data/live-acc-seoul.json', 'data/live-ims-seoul.json').stdout.strip():
            return
        run(sys.executable, '-X', 'utf8', os.path.join('tools', 'signal', 'sig-audit.py'))   # 맞대 본 결과(data/sig-audit.json)도 같이 다시 만든다
        try:   # (2026-10-25) 지난 고리 막힘 실측(data/onto-loop-hist.json · 엮임 보기 고리 칸) — 한 시간에 한 번 다시 굽는다(2초 · 쌓인 livespd 를 읽기만)
            hp = os.path.join(ROOT, 'data', 'onto-loop-hist.json')
            if not os.path.exists(hp) or time.time() - os.path.getmtime(hp) > 3600: run(sys.executable, '-X', 'utf8', os.path.join('tools', 'onto', 'loop-hist.py'))
        except Exception:
            pass
        # 2026-11-09 한 장 data/sigdir-seoul.json(15.8MB)은 하루 한 번만 올린다 — 15분마다 올려 저장소가 하루 11.9MB 늘었다(전체 24.8MB 중).
        #  웹은 칸(data/sigdir/c·cl·index)을 읽고 한 장은 색인 없을 때 대신 받기뿐(map2d.js) · 도구는 이 PC 파일을 읽는다
        lt9 = run('git', 'log', '-1', '--format=%ct', '--', 'data/sigdir-seoul.json').stdout.strip()
        one9 = ['data/sigdir-seoul.json'] if (not lt9.isdigit() or time.time() - int(lt9) > 20 * 3600) else []
        run('git', 'add', '--', *one9, 'data/sigdir', 'data/sig-audit.json', 'data/live-spd-seocho.json', 'data/live-spd-six.json', 'data/live-acc-seoul.json', 'data/live-ims-seoul.json', 'data/onto-loop-hist.json')            # 열쇠 검사는 올릴 준비가 된 변경만 본다 — 먼저 올릴 준비를 한다
        if run(sys.executable, '-X', 'utf8', os.path.join('tools', 'keycheck.py')).returncode != 0:
            print('열쇠 검사에 걸려 올리지 않았다', flush=True); return
        bad = [f for f in ('data/sigdir-seoul.json', 'data/sigdir/index.json') if not json_ok(os.path.join(ROOT, f))]   # 깨진 JSON 은 올리지 않는다(다음 굽기가 고친다)
        if bad:
            print('깨진 JSON 이라 올리지 않았다', bad, flush=True); return
        run('git', 'pull', '-q', '--ff-only', 'origin', 'main')
        c = run('git', 'commit', '-q', '-m', 'sigdir: 방향별 신호 자동 갱신\n\n' + pc_tag() + 'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>', '--', *one9, 'data/sigdir', 'data/sig-audit.json', 'data/live-spd-seocho.json', 'data/live-spd-six.json', 'data/live-acc-seoul.json', 'data/live-ims-seoul.json', 'data/onto-loop-hist.json')
        p2 = run('git', 'push', '-q', 'origin', 'main')
        if p2.returncode != 0: p2 = run(sys.executable, '-X', 'utf8', os.path.join('tools', 'push-merge.py'))   # (2026-12-31) 다른 PC 가 먼저 올려 거부되면 커밋끼리만 합쳐 올린다 — 커밋 안 한 파일이 있어도 막히지 않는다(12-30 12:25 ~ 12-31 10:16 · 11:04 막힘)
        print(datetime.datetime.now().strftime('%H:%M:%S'), '올림' if c.returncode == 0 and p2.returncode == 0 else '올리기 실패 ' + (p2.stdout or c.stderr or p2.stderr)[:120], flush=True)
    except Exception as e:
        print('올리기 실패', str(e)[:120], flush=True)


def livespd():
    """서초 둘레 지금 통행속도 한 장(data/live-spd-seocho.json) — 굽는 도구(tools/signal/livespd-bake.py · ITS trafficInfo 한 번)를 부른다. 열쇠 없는 기기가 맛보기 30분 동안 방향별 막힘을 보는 바탕(2026-10-11 소유자).
    ITS 월 한도 10,000건 — 10분에 한 번이면 4,320건. 실패해도 수집은 그대로 간다"""
    import subprocess
    try:
        r = subprocess.run([sys.executable, '-X', 'utf8', os.path.join(ROOT, 'tools', 'signal', 'livespd-bake.py')], cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='ignore', timeout=90)
        print(datetime.datetime.now().strftime('%H:%M:%S'), '[소통]', (r.stdout or r.stderr or '').strip()[:140], flush=True)
        try:   # (2026-10-15) 서울 실시간 돌발(공사·통제) 한 장도 같이 — 가르고가 그 링크를 느리게 본다 · 실패해도 소통은 그대로
            r2 = subprocess.run([sys.executable, '-X', 'utf8', os.path.join(ROOT, 'tools', 'signal', 'liveacc-bake.py')], cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='ignore', timeout=60)
            print(datetime.datetime.now().strftime('%H:%M:%S'), '[돌발]', (r2.stdout or r2.stderr or '').strip()[:100], flush=True)
            r3 = subprocess.run([sys.executable, '-X', 'utf8', os.path.join(ROOT, 'tools', 'signal', 'uticims-bake.py')], cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='ignore', timeout=90)
            print(datetime.datetime.now().strftime('%H:%M:%S'), '[UTIC]', (r3.stdout or r3.stderr or '').strip()[:100], flush=True)   # (2026-10-15) 경찰청 UTIC 서울 돌발 — 10분에 한 번(1초 5회 한참 아래)
        except Exception as e2:
            print('[돌발] 실패', type(e2).__name__, flush=True)
        return r.returncode == 0
    except Exception as e:
        print('[소통] 실패', type(e).__name__, flush=True); return False


def pick_todo(tiers, order, need1, need2, need3, ok=lambda i: True):
    """받을 곳 고르기 — ① 묶음 차례로 닻 없는 곳 ② 묶음 차례로 검증할 곳 ③ 그 밖 서울의 닻 없는 곳 ④ 묶음 차례로 낡은 곳(시각대 표 채우기) ⑤ 그 밖 낡은 곳"""
    for f in (need1, need2):
        for T in tiers:
            c = [i for i in T if f(i) and ok(i)]
            if c: return c
    c = [i for i in order if need1(i) and ok(i)]
    if c: return c
    for T in tiers:
        c = [i for i in T if need3(i) and ok(i)]
        if c: return c
    return [i for i in order if need3(i) and ok(i)]


# (2026-10-14 소유자) 수집 단계 — ① 여섯 구 ② 한강 이남 나머지 여섯 구 ③ 서울 전체. 앞 단계가 다 차면 다음 단계를 바구니에 더한다(「한강 이남이 완성되면 서울 전체로」)
PRIO_IDS = ['65', '1552', '21552', '1625', '3992', '3993', '23992', '4916', '23251', '3251']   # (2026-11-12 16:23 형님 사당동우체국앞(동작대로 75 · 데이터 이름 방배경찰서(연등) 23251 · 짝 3251) 동영상 — 남북 직진 녹색 끝 → 황색 3초 → 적색 → 2.5초 뒤 동서 보행 녹색 · 평일(월~목) 16시 칸이 없어 지도는 15시(옵셋 86) 어림으로 셈 · 영상으로 센 16시 옵셋은 약 157~161 → 맨 앞으로) (2026-10-25 12:49 형님 서리풀터널앞 4916 동영상 — 동서 양직진 녹색 12:49:32쯤인데 지도는 12:50:18 · 일 12시대 값 없이 10-18 11시대로 셈 → 맨 앞으로) (내방역 3992·내방역동측 3993·내방역(연등) 23992 — 형님 「내방역도 신호값이 없어」 같은 까닭) (2026-10-24 밤 형님 「지금 시간대는 이수역 신호값이 없나 보구만」 — 이수역 1552·이수역(연등) 21552·이수교차로 1625 토 22·23시 칸 없음 · 그 시각은 역사 API 로 거의 안 잡혀 Fusion 맨 앞 몫으로만 채워진다) (2026-10-24 소유자 「사당역사거리 신호값 시간이 안 맞음 · 지금 좌회전」) 소유자가 짚은 교차로 — 단계와 상관없이 역사 훑기·Fusion 맨 앞(현시 길이가 옛 기록(토 14시 10-17)과 7초까지 달랐다 · 주기 시작은 2초 안)
STAGE_GU = [['서초구'], ['강남구', '동작구', '관악구', '용산구', '송파구'], ['영등포구', '구로구', '금천구', '강서구', '양천구', '강동구']]   # (2026-10-14 소유자 「우선 서초구부터 완성」) 서초 → 나머지 다섯 구 → 한강 이남 → 서울
TIER_NAMES = []   # read_list 가 채운다 — 묶음(## 줄)의 구 이름


def stage_done(keys, its, pl):
    """그 단계가 다 찼나 — 목록에 있는 교차로 가운데 기록 있음 ≥ 95% 이고, 기록 있는 곳의 평일(갈래 0) 07~22시 칸(15칸)이 80% 넘게 찼을 때
    (2026-10-14 게임 세션 제안 「기록 ≥ 95% · 평일 낮 시각대 칸이 대부분」 → 「대부분」= 80% 로 잡음)"""
    if not keys:
        return True
    rec = [k for k in keys if its.get(k)]
    if len(rec) < 0.95 * len(keys):
        return False
    cells = sum(len(set(x[1] for x in pl.get(k, []) if x[0] == 0 and 7 <= x[1] < 22 and not (len(x) > 6 and x[6]))) for k in rec)
    return cells >= 0.8 * 15 * len(rec)


def open_stages(members, its, pl):
    """members = 단계마다 교차로 번호 목록 → 지금 열 단계 수(앞에서부터 다 찬 단계 + 1 · 모두 찼으면 len+1 = 서울 전체)"""
    n = 0
    for ks in members:
        n += 1
        if not stage_done(ks, its, pl):
            return n
    return len(members) + 1


def read_list(path):
    """수집 차례 파일 — 「## 」 줄마다 새 묶음(이름 = ## 뒤 첫 낱말 → TIER_NAMES) · 「#」 줄은 설명"""
    tiers, cur = [], []
    del TIER_NAMES[:]
    for ln in open(path, encoding='utf-8'):
        ln = ln.strip()
        if ln.startswith('## '):
            if cur: tiers.append(cur)
            cur = []
            TIER_NAMES.append(ln[3:].split()[0] if ln[3:].split() else '')
        elif ln and not ln.startswith('#'):
            cur.append(ln)
    if cur: tiers.append(cur)
    return tiers


def sweep(prefer=None, api='t', cap=None):
    """쪽(page)으로 훑기 — 거르지 않고 3만 줄을 받으면 서버 순서로 이어진 교차로 수십 곳의 그 시각 0분부터의 줄이 한 번에 온다.
    (itstId 로 거르면 뒤쪽 교차로는 HTTP 500 이 난다 · 2026-10-10 4031·4034) 서버 순서는 정각 목록(ids_*.json)의 차례이고,
    쪽 번호 = 앞선 교차로 수 × 교차로마다 쌓인 줄 수 ÷ 30000 — 줄 밀도(dens)는 받은 쪽에서 다시 잰다."""
    f = sorted(glob.glob(os.path.join(RAW, 'ids_*.json')))
    order = list(json.load(open(f[-1], encoding='utf-8'))['ids'].keys())
    pos = {k: i for i, k in enumerate(order)}
    raw_t = prefer if prefer and isinstance(prefer[0], list) else [prefer or []]
    names = TIER_NAMES if len(TIER_NAMES) == len(raw_t) else [''] * len(raw_t)
    tn = [(n, [x for x in T if x in pos]) for n, T in zip(names, raw_t)]
    tn = [(n, T) for n, T in tn if T]
    tiers = [T for n, T in tn]; tnames = [n for n, T in tn]   # 묶음(가까운 곳부터) — 앞 묶음이 끝나야 다음 묶음
    stage = {'n': 0, 'at': 0.0, 'basket': [], 'rest': tiers}
    def restage():
        """바구니 다시 정하기(한 시간에 한 번) — 열린 단계의 구 묶음은 한 바구니, 나머지는 묶음 차례"""
        try:
            sd9 = json.load(open(os.path.join(ROOT, 'data', 'sigdir-seoul.json'), encoding='utf-8'))
            its9, pl9 = sd9.get('its', {}), sd9.get('pl', {})
        except Exception:
            its9, pl9 = {}, {}
        mem = [[x for n, T in tn if n in G for x in T] for G in STAGE_GU]
        k = open_stages(mem, its9, pl9)
        gus = [g for G in STAGE_GU[:k] for g in G]
        allopen = k > len(STAGE_GU)
        b = [T for n, T in tn if allopen or n in gus] if any(tnames) else tiers[:6]
        if PRIO_IDS: b = [list(PRIO_IDS)] + [[x for x in T if x not in PRIO_IDS] for T in b]   # 소유자가 짚은 교차로 먼저
        r = [T for n, T in tn if not (allopen or n in gus)] if any(tnames) else tiers[6:]
        if k != stage['n']:
            print(datetime.datetime.now().strftime('%Y%m%d_%H%M%S'), '[단계] %d단계까지 엶 — 바구니 %s' % (k, '서울 전체' if allopen else ' · '.join(gus)), flush=True)
        stage.update(n=k, at=time.time(), basket=b, rest=r)
    pref = [x for T in tiers for x in T]
    tried_f = os.path.join(RAW, 'tried_p.json' if api == 'p' else 'tried.json')
    tried = set(json.load(open(tried_f))) if os.path.exists(tried_f) else set()
    dens, miss, last, stuck, ncall = DENS0, 0, None, {}, 0
    smiss_f = os.path.join(RAW, 'smiss_p.json' if api == 'p' else 'smiss_t.json')
    smiss = json.load(open(smiss_f)) if os.path.exists(smiss_f) else {}
    # 끝자리(pcap) — 그 시각대에 서버가 가진 자료의 끝이 서버 순서로 몇 번째 교차로쯤인가. HTTP 500 = 「그 쪽은 자료의 끝을 넘었다」로 읽는다
    # (2026-10-10 저녁: 190쪽은 되고 229쪽은 500 · 정각 창 23쪽이 500 — 깊이(줄 수)가 아니라 끝자리(살아 있는 교차로 수 × 지난 초)가 문턱이었다).
    pcap, pcat, seen, seen_slot, pok, pok_hr, nfail, avoid, plast = (float(cap) if cap else None), time.time(), {}, None, -1, -1, 0, None, None
    cap_f = os.path.join(RAW, {'p': 'pcap_p.json', 'f': 'pcap_f.json'}.get(api, 'pcap_t.json'))   # (2026-10-15) 훑기마다 따로 — 잔여+상태가 잔여 것을 같이 썼다   # 끝자리는 파일에 남겨 다시 띄워도 잇는다
    for cf in (cap_f, os.path.join(RAW, 'pcap_t.json' if api == 'p' else 'pcap_p.json')):
        if not pcap and os.path.exists(cf):
            try:
                c0 = json.load(open(cf))
                if c0.get('pos') and time.time() - c0['at'] < 1800:
                    pcap, pcat = c0['pos'], min(c0['at'], time.time())
            except Exception:
                pass
    if pcap:
        pok_hr = datetime.datetime.now().hour                 # 끝자리를 이어받았으면 띄우자마자 끝자리 너머를 찔러 보지 않는다(다음 정각에 찌른다)
    # 두 훑기가 같이 쓰는 끝자리 장부(pend.json) — 이 시각대에 받아진 맨 뒤 자리(ok)와 500 이 난 자리들(fails [자리, 때]). 한쪽이 찔러 본 것을 다른 쪽이 또 찌르지 않는다
    end_f, hist_f = os.path.join(RAW, {'p': 'pend_p.json', 'f': 'pend_f.json'}.get(api, 'pend_t.json')), os.path.join(RAW, 'sweep_hist.jsonl')   # 장부는 API 마다 따로(2026-10-11 — 두 API 의 끝자리가 다르다)
    def end_load():
        try:
            e = json.load(open(end_f))
            if isinstance(e.get('oks'), list) and isinstance(e.get('fails'), list):
                return e
        except Exception:
            pass
        return {'oks': [], 'fails': []}
    def end_note(k=None, b=None):
        e = end_load(); nw = time.time()
        if b is not None:
            e['oks'].append([int(b), nw])
        if k is not None:
            e['fails'].append([int(k), nw])
        e['oks'] = [q for q in e['oks'] if nw - q[1] < 3600][-40:]; e['fails'] = [q for q in e['fails'] if nw - q[1] < 3600][-40:]
        try:
            json.dump(e, open(end_f, 'w'))
        except Exception:
            pass
    def hist(**kw):
        try:
            open(hist_f, 'a', encoding='utf-8').write(json.dumps(kw, ensure_ascii=False) + '\n')
        except Exception:
            pass
    # (2026-10-11) 다시 띄울 때의 헛호출 막기 — 호출할 때마다 시각을 lastcall_<api>.txt 에 남기고, 뜰 때 그 시각에서 GAP 이 안 지났으면 남은 만큼 기다린다.
    #  종전엔 뜨자마자 불러서, 멈추기 직전의 호출과 5분 안에 겹쳐 두 훑기가 한 번씩 429(V2X_REPEAT_CALL_LIMIT)를 받았다(19:50 · 19:52)
    stamp_f = os.path.join(RAW, 'lastcall_%s.txt' % api)
    try:
        w9 = GAP + 3 - (time.time() - float(open(stamp_f, encoding='utf-8').read().strip()))
        if 0 < w9 <= GAP + 3:
            print(datetime.datetime.now().strftime('%Y%m%d_%H%M%S'), '직전 호출에서 5분이 안 지났다 — %d초 기다린 뒤 시작' % int(w9), flush=True)
            time.sleep(w9)
    except Exception:
        pass
    # 열쇠 고르기는 풀이 맡는다(KeyPool — 404 짝은 쉬고 30분마다 다시 보고, 살아나면 저절로 번갈아 쓴다)
    P = KeyPool({'p': 'phase', 'f': 'fhist'}.get(api, 'timing'))
    W0 = 300 if api == 'p' else 285   # (2026-10-10 19:04 실측 — 줄 수 = 정각 뒤 초 − 8쯤 · 240초에는 234줄이라 문턱 240 에 못 미쳤다 → 285초)  # 정각 뒤 창 — 이때는 교차로마다 300줄쯤이라 한 쪽에 100곳 가까이 들고, 서울 뒤쪽(서초 1668~ · 강남 ~2248)도 20쪽 안이다
    os.makedirs(os.path.join(RAW, 'red'), exist_ok=True)
    spd_at = 0; idle = False
    while True:
        if api == 't' and time.time() - spd_at >= 600:
            spd_at = time.time()                              # 10분에 한 번 통행속도 한 장 — 신호를 받았든 못 받았든(잔여시간 훑기 쪽에서만)
            if livespd(): publish()
        if is_ended(P.ep, retry=True):
            # (2026-12-31) 끝난 API — 신호는 부르지 않는다. 잔여 훑기(t)는 통행속도·CCTV·올리기를 맡고 있어 그 일만 이어서 한다(위 livespd · publish)
            if not idle:
                idle = True; print(datetime.datetime.now().strftime('%Y%m%d_%H%M%S'), '[끝난 API] %s 는 HTTP 410 — 신호 훑기를 쉰다 · 하루 한 번만 다시 본다%s' % (P.ep, ' · 통행속도와 올리기는 그대로' if api == 't' else ''), flush=True)
            time.sleep(20 if api == 't' else 600); continue
        idle = False
        if time.time() - stage['at'] > 3600:
            restage()
        A = anchors(); AS = anchors(True)
        nowt = time.time()
        now = datetime.datetime.now()
        t = now.minute * 60 + now.second
        slot_of = lambda ts: (cls_of((datetime.datetime.fromtimestamp(ts).weekday() + 1) % 7, datetime.datetime.fromtimestamp(ts).strftime('%Y-%m-%d')), datetime.datetime.fromtimestamp(ts).hour)
        nslot = slot_of(nowt)
        if seen_slot != nslot:
            seen_slot, seen = nslot, {}                       # 시각대가 바뀌면 「이 시각대에 몇 번 받아 봤나」를 다시 센다
        need1 = lambda i: i not in tried and not A.get(i) and seen.get(i, 0) < 3                                   # 닻이 아직 없는 곳
        needS = lambda i: i not in tried and A.get(i) and seen.get(i, 0) < 2 and not any(slot_of(a) == nslot for a in AS.get(i, []))   # 닻은 있는데 지금 요일 갈래·지금 시각대 값이 없는 곳(시각대 표 채우기 · 두 번 받아도 안 되면 이 시각대는 넘긴다)
        def pick(ok=lambda i: True):
            """받을 곳 — ① 앞 두 묶음(서초·강남) 닻 없는 곳 ② 앞 두 묶음의 이 시각대 빈 곳 ③ 나머지 묶음 닻 없는 곳 ④ 그 밖 서울 닻 없는 곳 ⑤ 나머지 묶음 이 시각대 빈 곳 ⑥ 그 밖 서울 이 시각대 빈 곳
            (2026-10-10 소유자 「우선 서초구 전 지역 후 강남구로 · 순서대로」「수집 가능한 모든 신호값을 모아서」)"""
            # (2026-10-14 소유자 「서초 강남 동작 관악 용산 · 송파까지 · 다 받아야지」) 앞 여섯 묶음을 **한 바구니**로 — 종전엔 묶음마다 차례로 봐서
            #  서초·강남의 「이 시각대 빈 곳」(늘 1,300곳 넘게 남음)이 끝나지 않아 뒤 묶음이 한 번도 안 골렸다(송파 152곳 가운데 기록 58 · 송파 자리 2249~ 를 찾던 자리로 고른 적 0).
            #  한 바구니에 넣으면 받을 곳이 가장 몰린 자리(K)를 고르는 규칙이 저절로 여섯 구에 나눈다
            for f in (need1, needS):
                c = [i for T in stage['basket'] for i in T if f(i) and ok(i)]
                if c: return c
            for T in stage['rest']:
                c = [i for i in T if need1(i) and ok(i)]
                if c: return c
            c = [i for i in order if need1(i) and ok(i)]
            if c: return c
            for T in stage['rest']:
                c = [i for i in T if needS(i) and ok(i)]
                if c: return c
            return [i for i in order if needS(i) and ok(i)]
        if t < W0:
            time.sleep(W0 - t + 1); continue      # 정각 뒤 4분 45초부터 — 그 전에는 교차로마다 줄이 모자라 주기를 못 읽는다(240줄 문턱)
        if t > 3600 + W0 - GAP - 5:
            time.sleep(3600 - t + W0 + 1); continue   # 다음 정각 창을 5분 제한으로 놓치지 않게 — 창 바로 앞 호출은 건너뛴다
        if last is None:
            dens = 1.0
        if pok_hr != now.hour:
            pok_hr, pok = now.hour, -1                        # 이 시각대에 실제로 받은 맨 뒤 자리
            plast, pcap, nfail, avoid = (pcap or plast), None, 0, None   # 시각대가 바뀌면 끝자리를 풀고 한 번 찔러 본다(안 되면 앞 시각대 끝자리로 바로 되돌린다)
        if pcap and time.time() - pcat > 1200:
            plast, pcap = pcap, None                          # 끝자리는 20분만 믿는다 — 풀고 한 번 찔러 본다(안 되면 바로 되돌린다)
        E = end_load()
        h0 = time.time() - now.minute * 60 - now.second         # (2026-10-15) 이 시각대 안의 실패만 — 06시(교차로가 적어 자료가 짧다)의 실패가 07시 끝자리를 338 로 눌러 서초(1,668번째 뒤)를 못 불렀다
        fl = sorted(q[0] for q in E['fails'] if time.time() - q[1] < 1500 and q[1] >= h0 and not any(o[0] >= q[0] and o[1] > q[1] for o in E['oks']))   # 25분 안의 500 가운데 「그 뒤에 그 자리 이상을 받은 적이 없는」 것
        if len(fl) >= 2:
            sc = max(50, fl[0] - 30)                          # 유효한 실패가 둘 — 가장 앞 실패 자리 바로 앞을 끝자리로(되는 곳 위주로 · 끝자리는 시각대 안에서도 내려간다)
            if not pcap or sc < pcap:
                pcap, pcat = sc, time.time()
        av = avoid; avoid = None
        okf = lambda i: (not pcap or pos[i] < pcap * 0.97) and (av is None or abs(pos[i] - av) > 60)
        todo = pick(okf) or pick((lambda i: pos[i] < pcap * 0.97) if pcap else (lambda i: True))
        if not todo:
            print(now.strftime('%H:%M:%S'), '지금 받을 곳이 없다' + ('(끝자리 %d 안쪽에는)' % pcap if pcap else '') + ' — 5분 뒤 다시 본다', flush=True); time.sleep(GAP); continue
        if api != 't' and (now.hour - 1) % 6 >= 2 and not set(todo) & set(i for T in stage['basket'] for i in T):
            # (2026-10-15) 6시간 묶음 셋째~여섯째 시간에는 서버 자료 끝이 짧아 바구니(서초) 교차로에 못 닿는다 — 상태·잔여+상태 훑기는 이 창을 쉬고
            #  아낀 하루 몫을 Fusion(교차로 하나씩 · 서초 그 시각대 칸을 메움)이 쓰게 한다. 잔여 훑기(t)는 그대로(통행속도·올리기를 같이 맡는다)
            print(now.strftime('%H:%M:%S'), '바구니에 못 닿는 시각대 — 이 창은 쉰다(Fusion 몫으로)', flush=True); time.sleep(GAP); continue
        ps = sorted(pos[i] for i in todo)
        per = int(30000 / max(dens * t, 1.0))                 # 한 쪽에 드는 교차로 수(정각 창에서는 100곳 안팎)
        if len(ps) > 2 and per >= 20:
            # 받을 곳이 가장 많이 몰린 자리를 고른다(2026-10-10 21:04 — 맨 앞 자리만 골라 같은 쪽을 시간마다 다시 받았다) · 잔여는 앞 절반, 상태는 뒤 절반에서(두 훑기가 같은 쪽을 받지 않게)
            q1, q2 = ps[len(ps) // 3], ps[2 * len(ps) // 3]   # (2026-10-14) 훑기 셋이 셋으로 나눈다 — 잔여 = 앞 1/3 · 잔여+상태 = 가운데 · 상태 = 뒤 1/3(같은 쪽을 겹쳐 받지 않게)
            cand = [q for q in ps if (q >= q2 if api == 'p' else (q1 <= q <= q2 if api == 'f' else q <= q1))] or ps
            K = max(cand, key=lambda q: (sum(1 for z in ps if abs(z - q) <= per * 0.45), q if api == 'p' else -q))
        else:
            K = (max if api == 'p' else min)(ps)   # 신호 상태 훑기는 뒤에서부터(두 훑기가 같은 쪽을 받지 않게)
        off = None
        if last and last['t'] < t and last['a'] <= K <= last['b'] + 1:
            off = last['base'] + sum(n for q, n in last['rows'] if q < K)   # 지난 쪽에서 센 K 앞의 줄 수(정확) — 지금 시각으로 늘린다
            off = off * t / float(last['t'])
        if off is None and last and last['t'] < t and abs(K - last['a']) < 300:
            blk = 30000.0 / max(1, len(last['rows']))   # 지난 쪽 둘레는 그 쪽의 교차로당 줄 수로 가늠(전체 평균 밀도보다 정확 — 쪽 하나 차이로 빗나가던 것)
            off = (last['base'] + (K - last['a']) * blk) * t / float(last['t'])
        if off is None:
            off = K * dens * t
        page = int((off + dens * t / 2) // 30000) + 1   # K 의 줄 가운데가 드는 쪽 — K 가 쪽 끝에 걸려 되풀이되던 것을 막는다
        P.refresh()
        kl, w9 = P.pick()
        if w9 > 0:
            time.sleep(w9 + 1); continue                       # 그 열쇠의 5분이 안 찼다 — 기다렸다가 처음부터 다시 고른다(시각·쪽이 달라졌다)
        kv, kn = keyval(kl), int(kl[-1])
        P.mark(kl)
        u = {'p': BASEP, 'f': BASEFH}.get(api, BASE) + '?apikey=' + kv + '&pageNo=%d&numOfRows=30000' % page
        try:
            try:
                open(stamp_f, 'w', encoding='utf-8').write(str(time.time()))
            except Exception:
                pass
            r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=400); st = r.status; body = r.read().decode('utf-8', 'ignore')
        except urllib.error.HTTPError as e:
            st = e.code; body = e.read().decode('utf-8', 'ignore')
        except Exception as e:
            st = 0; body = str(e)
        stamp = datetime.datetime.now().strftime('%Y%m%d_%H%M%S')
        if st != 200:
            print(stamp, '쪽', page, 'HTTP', st, mask(body[:160]) + ' [%s]' % kl, flush=True)
            hist(at=stamp, api=api, t=t, page=page, K=K, st=st, k=kn)
            srv = P.note(kl, st, body)
            wait = P.gap()
            if st == 500 and page > 1:
                # 끝자리 = 찾던 자리(K) 바로 앞 — 줄 수로 되짚으면(쪽 ÷ 밀도 × 초) 자료가 늦게 쌓일 때 너무 앞으로 잡힌다(22:25 — 1667 까지 받아 놓고 끝자리를 1617 로 봤다). 이 시각대에 실제로 받은 맨 뒤 자리(pok)보다 앞으로는 안 당긴다
                # 한 번 실패로는 끝자리를 당기지 않는다 — 있는 쪽도 가끔 500 이 난다(22:39 에 1514~1527 을 받았는데 22:45 에 같은 둘레가 500). 한 번이면 그 둘레만 다음 한 번 비켜 가고, 잇달아 두 번이면 끝자리로 본다(20분)
                nfail += 1; avoid = K; last = None
                end_note(k=K)
                if plast and K >= plast * 0.97:
                    # 소유자 2026-10-10 밤 「안 되는 곳보다는 되는 곳 위주로」 — 방금 풀어 준 끝자리 너머를 찔러 봤는데 또 안 된다 → 바로 되돌리고 40분은 되는 곳만 받는다(종전엔 20분마다 두 번씩 헛받았다)
                    pcap = max(50, K - max(1, per // 2)); pcat = time.time() + 1200; plast = None   # (2026-10-15) 이번 시각대에 실패한 자리로 — 지난 시각대 끝자리(min plast)로 되돌리면 짧았던 시각대 값이 40분 남았다
                elif nfail >= 2:
                    pcap = max(50, min(pcap or 1e9, K - max(1, per // 2))); pcat = time.time()
                json.dump({'pos': pcap, 'at': pcat}, open(cap_f, 'w'))
            if st == 429 and srv:
                wait = srv if len(P.alive()) <= 1 else min(srv, P.gap())   # 그 열쇠는 서버가 말한 때까지 쉰다(풀이 rest 로 셈) — 다른 열쇠는 제 차례에 그대로
            time.sleep(wait); continue
        J = json.loads(body); by = {}; seq = []
        for x in J:
            i = str(x['itstId'])
            if i not in by: by[i] = []; seq.append(i)
            by[i].append(x)
        idx = [pos[i] for i in seq if i in pos]
        if not idx:
            print(stamp, {'p': '[상태]', 'f': '[잔여+상태]'}.get(api, '[잔여]'), '쪽', page, '줄', len(J), '— 아는 교차로가 없다(밀도', round(dens, 3), ')', flush=True)
            P.note(kl, 200)
            dens *= 0.8; time.sleep(P.gap()); continue
        a, b = min(idx), max(idx)
        pok = max(pok, b); nfail = 0
        end_note(b=b); hist(at=stamp, api=api, t=t, page=page, K=K, st=200, a=a, b=b, n=len(seq), k=kn, np=len(ps), ps0=ps[0], ps1=ps[-1])   # (2026-10-15) 후보 수·범위 — 세 훑기가 같은 자리를 고르는지 보려고
        P.note(kl, 200)
        if plast and b >= plast * 0.97:
            plast = None                                      # 끝자리 너머가 받아졌다 — 옛 끝자리는 잊는다
        if pcap and b >= pcap:
            pcap = None                                       # 끝자리로 본 곳보다 뒤가 받아졌다 — 다시 재게 둔다
        if page > 1 and a > 0:
            dens = (page - 1) * 30000.0 / (a * t)   # 앞선 a 곳이 (쪽-1)×3만 줄을 채웠다
        saved = 0
        for n, i in enumerate(seq):
            edge = n == 0 or n == len(seq) - 1   # 쪽 끝에 걸린 교차로는 줄이 잘렸을 수 있다
            if not edge:
                seen[i] = seen.get(i, 0) + 1
            red = (reduce_phase(i, by[i]) if api == 'p' else reduce_one(i, by[i])) if len(by[i]) >= 240 else None
            if red and red.get('cyc'):
                json.dump(red, open(os.path.join(RAW, 'red', '%s_%s%s.json' % (i, stamp, {'p': 'p', 'f': 'x'}.get(api, ''))), 'w', encoding='utf-8'), ensure_ascii=False); saved += 1
            elif not edge and len(by[i]) >= 420:
                tried.add(i)
            elif not edge and len(by[i]) >= 240:
                smiss[i] = smiss.get(i, 0) + 1                  # 정각 창(짧은 줄)에서 주기를 못 읽은 횟수 — 세 번이면 그만 받는다(안 그러면 그 구가 끝나지 않아 다음 구로 못 넘어간다)
                if smiss[i] >= 3:
                    tried.add(i)   # 7분 넘게 받았는데 주기를 못 읽은 곳(값이 멈춤·점멸) — 다시 받지 않는다 · 줄이 짧은 정각 창에서는 넣지 않는다(19:04 에 100곳 넘게 잘못 들어갔다)
        json.dump(sorted(tried), open(tried_f, 'w')); json.dump(smiss, open(smiss_f, 'w'))
        last = {'t': t, 'a': a, 'b': b, 'base': (page - 1) * 30000, 'rows': [(pos[i], len(by[i])) for i in seq if i in pos]}
        hit = a <= K <= b
        A2 = anchors()
        if hit and order[K] not in tried and not (A2.get(order[K]) and len(A2[order[K]]) > len(A.get(order[K], []))):
            stuck[K] = stuck.get(K, 0) + 1
            if stuck[K] >= 3:
                tried.add(order[K]); json.dump(sorted(tried), open(tried_f, 'w'))   # 두 번 받고도 주기를 못 읽은 곳은 건너뛴다
        miss = 0 if hit else miss + 1
        print(stamp, {'p': '[상태]', 'f': '[잔여+상태]'}.get(api, '[잔여]'), '쪽', page, '줄', len(J), '교차로', len(seq), '자리', a, '~', b, '(찾던 자리', K, '맞음' if hit else '빗나감', ') 구움', saved, '밀도', round(dens, 3), '우선 목록 — 닻 없음', len([i for i in pref if need1(i)]), '· 이 시각대 빈 곳', len([i for i in pref if needS(i)]), ('· 끝자리 %d' % pcap) if pcap else '', flush=True)
        if miss >= 4:
            tried.add(order[K]); miss = 0   # 네 번 빗나가면 그 교차로는 건너뛴다
        if api == 't':
            build()
            ncall += 1
            if ncall % 3 == 0:
                publish()
            if ncall % 12 == 0:
                prune()
        time.sleep(P.gap())


def segments(rows, k, tail=False):
    """한 이동류의 구간 목록 [(시작 시각, 길이, 시작 때 잔여)] — 끊긴 자리·모름 값에 걸친 구간은 뺀다."""
    out, prev_v, prev_t, start, start_v, bad = [], None, None, None, None, False
    for r in rows:
        v = r.get(k)
        t = r['trsmUtcTime'] / 1000.0
        if v is None:
            continue
        v = v / 10.0
        if prev_t is not None and t - prev_t > 5:
            bad = True
        if v >= 3000:
            bad = True
        if prev_v is None or v > prev_v + 1.5:
            if start is not None and not bad:
                out.append((start, t - start, start_v))
            start, start_v = t, v
            bad = v >= 3000
        prev_v, prev_t = v, t
    res = out[1:] if out else []   # 첫 구간은 앞이 잘렸을 수 있다
    if tail and out and start is not None and not bad and start_v < 3000 and prev_t - start <= start_v + 2:
        res.append((start, start_v, start_v))   # 받은 줄 끝에 걸린 마지막 구간 — 시작을 봤으므로 시작 때 잔여가 곧 그 구간 길이(정각 창처럼 줄이 짧을 때 적색을 살린다)
    return res


def full_cycles(sg):
    """(2026-11-14 이수역 21552 원자료) 한 이동류의 구간 목록에서 「황색 — 적색 — 녹색 조각들 — 황색」이 끊김 없이 이어진 온전한 주기들 [(녹색 시작, 녹색, 황색, 적색, 주기, 녹색 조각 수)].
    남은 초는 녹색 도중에 다시 뛸 수 있다(감응·가변 운영 — 이수역 토 07시 동 직진: 녹 [95초(시작 때 124.6) + 42초(33.6)] · 황 4 · 적 47 = 주기 188 · 다음 주기 251 · 235).
    구간 길이 ≈ 시작 때 잔여 거르기(reduce_one)는 이런 조각을 버려 마지막 조각(33~40초)만 녹색으로 읽었다 → 주기 88초(진짜의 절반 아래).
    적색은 한 조각이고 시작 때 잔여대로 끝났을 때(±3.5초)만 — 그래야 그 뒤가 녹색이다(적색이 쪼개진 곳에서 적색 조각을 녹색으로 세지 않게)"""
    isy = lambda i: 0 < i < len(sg) - 1 and 2.5 <= sg[i][1] <= 6.5 and sg[i - 1][1] > 6.5 and sg[i + 1][1] > 6.5
    tie = lambda a, b: abs(sg[a][0] + sg[a][1] - sg[b][0]) < 2
    ys = [i for i in range(len(sg)) if isy(i)]
    out = []
    for a, b in zip(ys, ys[1:]):
        if b - a < 3 or not all(tie(k, k + 1) for k in range(a, b)):
            continue
        r9 = sg[a + 1]
        if abs(r9[1] - r9[2]) > 3.5:
            continue
        P9 = [sg[k] for k in range(a + 2, b)]
        if any(q[1] <= 6.5 for q in P9):
            continue   # 짧은 조각 = 읽히지 않은 황색일 수 있다(3초 황색이 2.5초 아래로 읽힘) — 두 주기를 하나로 더하지 않게
        if len(P9) > 1 and any(abs(q[1] - q[2]) <= 3.5 and abs(q[1] - r9[1]) <= 3 for q in P9):
            continue
        if len(P9) > 1 and not any(q[1] < q[2] - 3.5 for q in P9[:-1]):
            continue   # (독립 검수 2판) 앞 조각이 모두 알린 대로 끝났다 = 감응으로 끊긴 녹색이 아니라 적색이 여러 조각으로 알려진 고정 신호일 수 있다
                       #  (446 남서 직진 황 4 · 50 · 63 · 10 · 63 · 황 4 — 상태 기록은 녹 73 · 적 113 = 앞 63 은 적색 둘째 조각) · 진짜 감응은 앞 조각이 알린 것보다 일찍 끊긴다(21552 124.6→95 · 195.7→160 · 179.5→150)   # 사이 조각 하나가 그 주기 적색과 같은 길이로 알린 대로 끝났다 = 황색을 놓친 다음 주기의 적색 (4036 서 좌회전 [150, 300] 꼴)
        G = sum(q[1] for q in P9)
        out.append((sg[a + 2][0], round(G, 1), sg[b][1], r9[1], round(sg[b][0] - sg[a][0], 1), b - a - 2))
    if out:
        c0 = min(c[4] for c in out)
        out = [c for c in out if c[4] < 1.8 * c0]   # 다른 주기의 거의 두 배 = 황색 하나를 놓친 두 주기
    return out


def var_of(starts, intervals, t0):
    """주기마다 다른가(감응·가변) — [가장 짧은, 가장 긴] 또는 None. 정각 직후 6분 안에 시작한 주기는 빼고(계획이 바뀌는 사이 — 내방역 194·170·170 · 독립 검수 결함 2)
    남은 주기가 둘 이상 · 4초 넘게 다르고 · 마지막 두 주기가 ±1.5초로 같지 않을 때만(끝이 안정되면 고정 계획으로 본다 — 닻 규칙과 같은 기준)"""
    h0 = (t0 + 9 * 3600) % 3600
    C = list(intervals)
    if C and h0 <= 300 and starts and starts[0] < t0 - h0 + 300:
        C = C[1:]   # 정각 직후 5분 안에 시작한 첫 주기만 뺀다(계획이 바뀌는 사이)
    if len(C) < 2:
        return 'un'   # 견줄 주기가 모자라 고정·가변을 못 가린다
    if max(C) - min(C) <= 4 or abs(C[-1] - C[-2]) <= 1.5:
        return None
    return [round(min(C), 1), round(max(C), 1)]


def med(a):
    return round(statistics.median(a), 1) if a else None


PH_G = ('protected-Movement-Allowed', 'permissive-Movement-Allowed')
PH_Y = ('protected-clearance', 'permissive-clearance')
PH_R = ('stop-And-Remain', 'stop-Then-Proceed')


def phase_runs(rows, k, ped):
    """한 이동류의 상태 구간 [(시작 시각, 길이 초, g|y|r|?, 앞뒤가 온전한가)] — 마지막(끝이 잘린) 구간은 넣지 않는다.
    보행(ped)은 protected = 녹색 · permissive = 녹색 점멸(y 자리)로 읽는다."""
    out, cur, start, prev_t, bad = [], None, None, None, False
    for r in rows:
        v = r.get(k)
        if v is None:
            continue
        t = r['trsmUtcTime'] / 1000.0
        if ped:
            c = 'g' if v == 'protected-Movement-Allowed' else 'y' if v in ('permissive-Movement-Allowed',) + PH_Y else 'r' if v in PH_R else '?'
        else:
            c = 'g' if v in PH_G else 'y' if v in PH_Y else 'r' if v in PH_R else '?'
        gap = prev_t is not None and t - prev_t > 5
        if cur is None:
            cur, start, bad = c, t, True          # 첫 구간은 앞이 잘렸다
        elif c != cur or gap:
            out.append((start, (prev_t if gap else t) - start, cur, not bad and not gap))
            cur, start, bad = c, t, gap
        prev_t = t
    return out


def reduce_phase(itst, J):
    """신호 상태 줄 → reduce_one 과 같은 꼴(주기 · 이동류마다 녹·황·적 초 · 녹색 시작 자리 · 닻) + 보행 신호(pd)."""
    rows = [x for x in J if str(x.get('itstId')) == str(itst)]
    rows.sort(key=lambda x: x['trsmUtcTime'])
    if len(rows) < 120:
        return None
    t0, t1 = rows[0]['trsmUtcTime'] / 1000.0, rows[-1]['trsmUtcTime'] / 1000.0
    mv, pd, cyc_all = [], [], []
    for d in DIRS:
        for m in MVS:
            k = d + m + 'sgStatNm'
            if not any(r.get(k) is not None for r in rows):
                continue
            R = phase_runs(rows, k, m == 'Pd')
            G, Y, Rd, gs = [], [], [], []
            for i, (st, du, c, ok) in enumerate(R):
                if not ok or c == '?':
                    continue
                if c == 'g': G.append(du); gs.append(st)
                elif c == 'y': Y.append(du)
                elif c == 'r': Rd.append(du)
            if len(G) < 2 or not Rd or any(c == '?' for _, _, c, _ in R):
                (pd if m == 'Pd' else mv).append({'d': d, 'm': m, 'n': len(G)})      # 색을 못 읽은 이동류(점멸 운영 · 받은 동안 한 바퀴가 안 됨)
                continue
            x = {'d': d, 'm': m, 'g': med(G), 'y': med(Y) if Y else 0.0, 'r': med(Rd), 'n': len(G), 'gs': gs}
            (pd if m == 'Pd' else mv).append(x)
            if m != 'Pd':
                cyc_all.append(x['g'] + x['y'] + x['r'])
    if not cyc_all:
        return None
    cyc = med(cyc_all)
    ok = [x for x in mv if 'g' in x]
    ref = max(ok, key=lambda x: (x['g'], -DIRS.index(x['d'])))
    rs = sorted(ref['gs'])
    for x in ok + [q for q in pd if 'g' in q]:
        offs = []
        for s0 in x['gs']:
            prev = [r for r in rs if r <= s0 + 1]
            if prev and s0 - prev[-1] < cyc + 2:
                offs.append(max(0, s0 - prev[-1]))
        x['o'] = int(round(statistics.median(offs))) % int(round(cyc)) if offs else None
    ncy = round((rs[-1] - rs[0]) / cyc) if len(rs) > 1 else 0
    cx = (rs[-1] - rs[0]) / ncy if ncy >= 2 else cyc
    ci = plan_ci(cyc, int(round(cx)) if abs(cx - round(cx)) <= 0.25 else round(cx, 1))
    # (2026-10-11) 창 앞쪽에 계획이 바뀌는 사이의 늘어난 주기가 섞이면 처음~끝을 주기 수로 나눈 값이 틀어져 닻을 버렸다(이수교차로 일 08:00~08:33 = 가운데값 160초 · 나눈 값 167.3초).
    #  닻은 **끝**에서 이어 세는 것이니 끝의 세 주기가 가운데값 주기와 같으면(±1.5초) 그 주기로 닻을 잡는다
    iv = [rs[i + 1] - rs[i] for i in range(len(rs) - 1)]
    if len(iv) >= 2 and all(abs(q - cyc) <= 1.5 for q in iv[-2:]) and abs(cyc - round(cyc)) <= 0.3:
        ci = plan_ci(cyc, int(round(cyc)))
    for x in mv + pd:
        x.pop('gs', None)
    hh = lambda t: datetime.datetime.fromtimestamp(t).strftime('%H:%M')
    k9 = [i for i, q in enumerate(iv) if 0.6 * cyc <= q <= 1.6 * cyc]
    var = None   # (2026-11-16) 상태 기록의 가변 판정은 끈다 — 반영 첫날 144장 가운데 49장이 같은 시 다른 날 같은 정수 주기 닻이 있는 고정 신호(200 = 180초 열세 번인데 [178, 182] · 1619 07시 170초인데 정각 뒤 오프셋 옮김 218초)였다.
                 #  확인된 감응 꼴은 잔여시간의 「일찍 끊긴 녹색 조각」(full_cycles)뿐이다 · var_of 는 그쪽만 쓴다   # (2026-11-14) 주기가 주기마다 다르다(감응·가변 — 이수역 토 07시 188·251·235초) — 닻을 안 잡는다
    out = {'id': str(itst), 'day': datetime.datetime.fromtimestamp(t0).strftime('%Y-%m-%d'), 'dow': datetime.datetime.fromtimestamp(t0).isoweekday() % 7, 'from': hh(t0), 'to': hh(t1), 'rows': len(rows),
           'cyc': cyc, 'mv': mv, 'ped': [{'d': q['d'], 'seg': [], 'n': q['n']} for q in pd], 'pd': pd, 'a': (round(rs[-1], 1) if abs(ci - cyc) <= 2 and not var else None), 'ci': ci, 'end': round(t1, 1), 'ncy': ncy, 'src': 'p'}
    if var:
        out['var'] = var
    return out


# 방위 바로잡기(소유자 현장 판단) — 원자료 방위 이름이 실제와 다른 교차로 · {교차로 번호: {원자료 방위: 실제 방위}} · build 끝에서 its(mv·ped·pd)·pl 기준 이동류에 같이 적용 · 기록에 fix='dir'
#   4045 법원검찰청(교대역) 2026-10-24 — 모든 기록에서 동·남 직진이 함께, 북·서 직진이 함께 녹색(있을 수 없음 · 10-10 부터 알려진 것) → 남↔서 바꾸면 동서 직진 → 동서 좌회전 → 남북 직진 → 남북 좌회전 네 현시로 맞는다(동↔북 바꿔도 맞아 소유자에게 물음)
#   소유자 「가장 긴 직진(약 47초)은 서초대로(동서 방향)」 → 남↔서
DIRFIX = {'4045': {'st': 'wt', 'wt': 'st'}}


def dirfix_apply(its, pl):
    for no, sw in DIRFIX.items():
        f = lambda d: sw.get(d, d)
        for o in its.get(no, []):
            o['mv'] = [[f(m[0])] + list(m[1:]) for m in o.get('mv', [])]
            for k in ('ped', 'pd'):
                if o.get(k):
                    o[k] = [[f(q[0])] + list(q[1:]) for q in o[k]]
            o.pop('dq', None)
            o['fix'] = 'dir'
        if no in pl:
            pl[no] = [list(r[:5]) + [':'.join([f(r[5].split(':')[0])] + r[5].split(':')[1:])] + list(r[6:]) if len(r) > 5 and isinstance(r[5], str) and ':' in r[5] else r for r in pl[no]]


def dir_bad(mvrows, cyc):
    # 방위 표기 점검 — 네 방향 직진이 다 있을 때, 직각 방향 직진끼리 녹색이 겹치는 초가 마주 보는 방향끼리보다 많으면 True
    # (2026-10-10 교대역 4045: 동·남이 함께, 북·서가 함께 녹색 — 실제로는 있을 수 없다 → 원자료 방위 이름이 틀림)
    S = {m[0]: m for m in mvrows if m[1] == 'St' and m[2] is not None and m[5] is not None}
    if not cyc:
        return False
    c = int(round(cyc))
    def ov(a, b):
        return sum(1 for t in range(c) if ((t - a[5]) % c) < a[2] and ((t - b[5]) % c) < b[2])
    # (2026-10-24) 네 방향이 다 없어도 — 직각 방향 직진 둘이 3초 넘게 함께 녹색이면 방위 의심(교차로 42곳에서 이런 기록 · 대부분 열두 번 중 한두 번)
    if any(ov(S[x], S[y]) > 3 for x in ('nt', 'st') for y in ('et', 'wt') if x in S and y in S):
        return True
    if not all(d in S for d in ('nt', 'et', 'st', 'wt')):
        return False
    opp = ov(S['nt'], S['st']) + ov(S['et'], S['wt'])
    per = ov(S['nt'], S['et']) + ov(S['nt'], S['wt']) + ov(S['st'], S['et']) + ov(S['st'], S['wt'])
    return per > opp


def cyc_key(r):
    """build() 가 기록을 묶는 주기(정수 초) — 다시 잰 주기(ci)가 받은 주기(cyc)의 ±2.5초 안이면 ci, 아니면 받은 주기.
    (2026-10-11) 종전엔 늘 ci 였다: 영등포구청앞(139) 16시 = 받은 주기 100초인데 녹색 시작 간격으로 다시 잰 값이 80초 → 닻은 버리면서(build 앞머리) 묶는 열쇠는 80 으로 남아,
    ① 빈 구간을 80초 주기로 재서 보행 신호(30초)가 들어갈 33초 구간이 13초로 보였고 ② 주기가 다른 기록끼리 한 열쇠로 겹쳐 하나가 사라졌다(같은 곳 04시 70초 · 09시 75초)"""
    ci = r.get('ci')
    if ci and abs(ci - r['cyc']) <= 2.5:
        return int(round(ci))
    return int(round(r['cyc']))


def plan_ci(cyc, ci):
    # 이어 세는 주기 — 계획 주기(녹+황+적 합의 중앙값)가 정수 초에 가깝고 다시 잰 값이 그 ±2.5초 안이면 계획 주기를 쓴다.
    # 2026-10-10 교대역(4045): 계획 170초인데 녹색 시작 간격(주기 2~3개)으로 다시 잰 값이 172 → 주기마다 2초씩 밀려 2시간 뒤 100초 어긋났다(소유자 현장 확인).
    if cyc and abs(cyc - round(cyc)) <= 0.25 and ci and abs(ci - round(cyc)) <= 2.5:
        return int(round(cyc))
    return ci


def reduce_one(itst, J):
    rows = [x for x in J if str(x.get('itstId')) == str(itst)]
    rows.sort(key=lambda x: x['trsmUtcTime'])
    if len(rows) < 120:
        return None
    t0, t1 = rows[0]['trsmUtcTime'] / 1000.0, rows[-1]['trsmUtcTime'] / 1000.0
    mv, ped, cyc_all = [], [], []
    for d in DIRS:
        for m in MVS:
            k = d + m + 'sgRmdrCs'
            if not any(r.get(k) is not None for r in rows):
                continue
            sg = segments(rows, k, tail=True)
            FC = full_cycles(sg) if m != 'Pd' else []
            sg = [s for s in sg if abs(s[1] - s[2]) <= 3.5]   # 구간 길이 ≈ 시작 때 잔여(끊김·튐 거르기)
            if any(c[5] > 1 for c in FC):
                # (2026-11-14) 녹색이 여러 조각으로 읽힌 이동류 — 이어 붙인 온전한 주기로 읽는다 · 주기가 주기마다 4초 넘게 다르면 가변(vx = [가장 짧은, 가장 긴 주기]) → 닻을 안 잡는다(build · 지도·가르고가 초를 세지 않게)
                C9 = [c[4] for c in FC]
                x9 = {'d': d, 'm': m, 'g': med([c[1] for c in FC]), 'y': med([c[2] for c in FC]), 'r': med([c[3] for c in FC]), 'n': len(FC), 'gs': [c[0] for c in FC], 'pc': max(c[5] for c in FC), '_fc': C9}
                v9 = var_of([c[0] for c in FC], C9, t0)
                if v9 == 'un':
                    x9['un'] = 1   # 조각으로 읽힌 녹색인데 견줄 온전한 주기가 하나뿐 — 고정인지 가변인지 모른다 → 닻 없음(이수역 5~7분 창 188초가 닻으로 섰다 · 독립 검수 결함 3)
                elif v9:
                    x9['vx'] = v9
                mv.append(x9)
                cyc_all.append(x9['g'] + x9['y'] + x9['r'])
                continue
            if m == 'Pd':
                ped.append({'d': d, 'seg': [round(s[1]) for s in sg[:12]], 'n': len(sg), '_sg': sg})
                continue
            G, Y, R, gs = [], [], [], []
            for i in range(1, len(sg) - 1):
                if 2.5 <= sg[i][1] <= 6.5 and sg[i - 1][1] > 6.5 and sg[i + 1][1] > 6.5 and abs(sg[i - 1][0] + sg[i - 1][1] - sg[i][0]) < 2 and abs(sg[i][0] + sg[i][1] - sg[i + 1][0]) < 2:
                    G.append(sg[i - 1][1]); Y.append(sg[i][1]); R.append(sg[i + 1][1]); gs.append(sg[i - 1][0])
            if len(G) < (2 if t1 - t0 > 430 else 1):   # 7분 넘게 받았으면 두 번 본 것만 · 정각 창(5분 안팎)은 한 번 본 것도 쓴다(2026-10-10 20:04 — 290줄에 103곳 중 15곳만 구워졌다)
                mv.append({'d': d, 'm': m, 'n': len(G), 'seg': [round(s[1]) for s in sg[:10]], '_sg': sg})   # 색을 못 가린 이동류(점멸 운영 등)
                continue
            g, y, r = med(G), med(Y), med(R)
            mv.append({'d': d, 'm': m, 'g': g, 'y': y, 'r': r, 'n': len(G), 'gs': gs})
            cyc_all.append(g + y + r)
    if not mv and not ped:
        return None
    cyc = med(cyc_all)
    FCC = [c for x in mv if x.get('_fc') and not x.get('vx') and not x.get('un') for c in x['_fc']]
    if len(FCC) >= 2 and max(FCC) - min(FCC) <= 3:
        # (2026-11-14 446 원자료) 이어 붙인 주기가 고르면(고정 계획 · 남서 직진 녹 63+10+63 = 136 · 주기 190 여섯 번) 그것이 주기다 —
        #  한 주기에 두 번 켜지는 이동류(북동 좌회전 녹 19 · 황 4 · 적 14 또는 63)가 섞여 가운데값이 113.5 로 틀어졌다
        cyc = med(FCC)   # 다른 이동류의 녹+황+적은 그대로 둔다 — 446 북동 좌회전은 한 주기(190)에 두 번(90·100초 간격) 켜진다(mvrow 가 「두 번」으로 싣는다)
    # (2026-10-11 소유자 「이수역 … 중간에 붕 뜬다 올레드 … 40초가 넘는다」) 적색 구간이 걸러진 이동류 살리기 —
    #  이수역(1552) 일 14시: 동쪽 직진 구간이 [46, 4, 46, 4 …] · 서쪽 [55, 4, 55, 4 …] = 녹색·황색은 읽혔는데 적색의 잔여시간이 모름 값이라 적색 구간이 통째로 빠져
    #  「긴 구간 — 황색 — 긴 구간」 규칙에 못 들었다(그 59초가 지도에서 올레드처럼 비었다). 다른 이동류로 주기를 알면:
    #  ① 긴 구간 바로 뒤에 황색(2.5~6.5초)이 붙고 ② 그 황색 뒤는 비어 있고(적색이 걸러진 자리 — 뒤가 붙어 있으면 짧은 녹색+황색일 수 있어 안 쓴다)
    #  ③ 그런 쌍이 두 번 이상 · 녹색 길이가 서로 2.5초 안 · 녹색 시작 간격이 주기의 정수배(±2.5초)면 녹색·황색을 그 값으로, 적색 = 주기 − 녹색 − 황색.
    if not cyc:
        # 온전한 「녹 — 황 — 적」 한 벌을 이동류마다 한 번씩만 본 긴 창(600줄에 주기 160초 = 세 주기 남짓인데 앞뒤가 잘림) — 여러 이동류의 한 벌 합이 서로 같으면(±2초 · 셋 이상) 그 값이 주기다
        sums = []
        for x in mv:
            sg = x.get('_sg') or []
            for i in range(1, len(sg) - 1):
                if 2.5 <= sg[i][1] <= 6.5 and sg[i - 1][1] > 6.5 and sg[i + 1][1] > 6.5 and abs(sg[i - 1][0] + sg[i - 1][1] - sg[i][0]) < 2 and abs(sg[i][0] + sg[i][1] - sg[i + 1][0]) < 2:
                    sums.append(sg[i - 1][1] + sg[i][1] + sg[i + 1][1])
        if len(sums) >= 3 and max(sums) - min(sums) <= 2:
            cyc = med(sums)
    if cyc:
        for x in mv:
            sg = x.get('_sg')
            if 'g' in x or not sg:
                continue
            # (같은 날) 둘째 규칙 — 「긴 구간 — 짧은 구간(1.5~6.5초) — 긴 구간」이 붙어 있고 **셋을 더하면 주기**(±2.5초)인 한 벌.
            #  황색이 2초쯤으로 읽히는 곳(3001 = [15, 2, 113] · 주기 130)과, 8분 넘는 창에서 온전한 한 벌을 한 번만 본 곳(1483 = [35, 5, 140] · 주기 180)이 여기서 산다.
            #  주기와 맞는다는 것이 「두 번 봤다」를 대신한다 — 여러 벌이면 녹색 길이가 서로 2.5초 안이어야 한다.
            G, Y, R, gs = [], [], [], []
            for i in range(1, len(sg) - 1):
                if (1.5 <= sg[i][1] <= 6.5 and sg[i - 1][1] > 6.5 and sg[i + 1][1] > 6.5 and abs(sg[i - 1][0] + sg[i - 1][1] - sg[i][0]) < 2
                        and abs(sg[i][0] + sg[i][1] - sg[i + 1][0]) < 2 and abs(sg[i - 1][1] + sg[i][1] + sg[i + 1][1] - cyc) <= 2.5):
                    G.append(sg[i - 1][1]); Y.append(sg[i][1]); R.append(sg[i + 1][1]); gs.append(sg[i - 1][0])
            if G and max(G) - min(G) <= 2.5:
                x.update({'g': med(G), 'y': med(Y), 'r': med(R), 'n': len(G), 'gs': gs, 'rx': 2})
                x.pop('seg', None)
                continue
            G, Y, gs = [], [], []
            for i in range(1, len(sg)):
                if not (2.5 <= sg[i][1] <= 6.5 and sg[i - 1][1] > 6.5 and abs(sg[i - 1][0] + sg[i - 1][1] - sg[i][0]) < 2):
                    continue
                if i + 1 < len(sg) and abs(sg[i][0] + sg[i][1] - sg[i + 1][0]) < 2:
                    continue
                G.append(sg[i - 1][1]); Y.append(sg[i][1]); gs.append(sg[i - 1][0])
            if len(G) < 2 or max(G) - min(G) > 2.5:
                continue
            sp = [gs[i + 1] - gs[i] for i in range(len(gs) - 1)]
            if not all(round(q / cyc) >= 1 and abs(q - round(q / cyc) * cyc) <= 2.5 for q in sp):
                continue
            g, y = med(G), med(Y)
            if cyc - g - y <= 6.5:
                continue
            x.update({'g': g, 'y': y, 'r': round(cyc - g - y, 1), 'n': len(G), 'gs': gs, 'rx': 1})
            x.pop('seg', None)
    ok = [x for x in mv if 'g' in x]
    # 녹색 시작 자리(주기 안) — 녹색이 가장 긴 이동류의 시작을 0 으로
    if ok and cyc:
        ref = max(ok, key=lambda x: (x['g'], -DIRS.index(x['d'])))   # 기준 이동류 = 녹색이 가장 긴 것(살린 이동류도 같은 규칙 — build() 의 기준 이동류 열쇠·지도의 plShift 와 한결같아야 한다)
        rs = sorted(ref['gs'])
        for x in ok:
            offs = []
            for s0 in x['gs']:
                prev = [r for r in rs if r <= s0 + 1]   # 이 녹색 바로 앞의 기준 녹색 시작(주기마다 따로 재서 통신 끊김 뒤 어긋남을 피한다)
                if prev and s0 - prev[-1] < cyc + 2:
                    offs.append(max(0, s0 - prev[-1]))
            if not offs:
                # (2026-10-11) 앞선 기준 녹색을 못 본 이동류(창이 짧아 이 녹색이 기준 녹색보다 먼저 한 번만 보인 것) — 바로 뒤 기준 녹색에서 거꾸로 센다(주기 − 간격). 없으면 지도가 자리를 0 으로 잘못 놓는다
                for s0 in x['gs']:
                    nxt = [r for r in rs if r > s0 + 1]
                    if nxt and nxt[0] - s0 < cyc + 2:
                        offs.append((cyc - (nxt[0] - s0)) % cyc)
            x['o'] = int(round(statistics.median(offs))) % int(round(cyc)) if offs else None
    # (2026-10-11 소유자 「빈자리를 없애야지」) 보행 신호 시간 — 잔여시간 기록에는 색이 없지만, 되풀이되는 구간 가운데 **같은 축 차량 직진의 녹색 안에 드는 것**이 보행 시간이다
    #  (서울 신호 상태 기록 1,036쌍 가운데 818쌍에서 보행 녹색이 같은 축 직진 녹색 안 · 직각 축은 7쌍). 같은 축 직진이 없으면(건널목만 있는 연등) 직각 축 직진의 녹색과 겹치지 않는 구간.
    #  녹색과 점멸을 나눠 읽지는 못한다 → 합(g)과 자리(o)만 · build 가 pd 줄 일곱째 칸 2 로 싣는다
    if ok and cyc:
        c7 = int(round(cyc)); ref7 = max(ok, key=lambda x: (x['g'], -DIRS.index(x['d']))); rs7 = sorted(ref7.get('gs') or [])
        gset = {}
        for x in ok:
            if x['m'] == 'St' and x.get('o') is not None:
                gset.setdefault(DIRS.index(x['d']) % 4, set()).update(t % c7 for t in range(int(x['o']), int(x['o'] + x['g'])))
        need7 = 2 if t1 - t0 > 430 else 1
        for q in ped:
            cl7 = []                                        # [길이 합, 자리들, 수]
            for s0, ln, sv in (q.get('_sg') or []):
                if not (6.5 < ln < 0.75 * cyc):
                    continue
                prev = [r for r in rs7 if r <= s0 + 1]
                nxt = [r for r in rs7 if r > s0 + 1]
                if prev and s0 - prev[-1] < cyc + 2:
                    of7 = (s0 - prev[-1]) % cyc
                elif nxt and nxt[0] - s0 < cyc + 2:
                    of7 = (cyc - (nxt[0] - s0)) % cyc
                else:
                    continue
                for c in cl7:
                    if abs(c[0] / c[2] - ln) <= 2 and min((c[1][0] - of7) % cyc, (of7 - c[1][0]) % cyc) <= 3:
                        c[0] += ln; c[1].append(of7); c[2] += 1; break
                else:
                    cl7.append([ln, [of7], 1])
            ax7 = DIRS.index(q['d']) % 4
            good = []
            for c in cl7:
                if c[2] < need7:
                    continue
                L7, o7 = c[0] / c[2], c[1][0]
                P7 = set(t % c7 for t in range(int(round(o7)), int(round(o7 + L7))))
                fs = len(P7 & gset[ax7]) / float(len(P7)) if gset.get(ax7) and P7 else None
                fp = len(P7 & gset[(ax7 + 2) % 4]) / float(len(P7)) if gset.get((ax7 + 2) % 4) and P7 else None
                if (fs is not None and fs >= 0.8 and (fp is None or fp <= 0.2)) or (fs is None and fp is not None and fp <= 0.1):
                    good.append((round(L7, 1), int(round(o7)) % c7, c[2]))
            if len(good) == 1:
                q['g'], q['o'], q['gn'] = good[0]
    for q in ped:
        q.pop('_sg', None)
    anchor = None
    if ok and cyc:
        # 닻 = 기준 이동류(녹색이 가장 긴 것)의 마지막 녹색이 켜진 실제 시각(epoch 초) — 지도가 이 시각에서 주기로 이어 센다
        # 주기는 기준 녹색 시작들 사이를 주기 수로 나눠 다시 잰다(중앙값보다 정밀) — 정수 초에 가까우면 정수로
        ncy = round((rs[-1] - rs[0]) / cyc) if len(rs) > 1 else 0
        cx = (rs[-1] - rs[0]) / ncy if ncy >= 2 else cyc
        ci = plan_ci(cyc, int(round(cx)) if abs(cx - round(cx)) <= 0.25 else round(cx, 1))
        # (2026-10-11) 창 앞쪽에 계획이 바뀌는 사이의 늘어난 주기가 섞이면 처음~끝을 주기 수로 나눈 값이 틀어져 닻을 버렸다(이수교차로 일 08:00~08:33 = 가운데값 160초 · 나눈 값 167.3초).
        #  닻은 **끝**에서 이어 세는 것이니 끝의 세 주기가 가운데값 주기와 같으면(±1.5초) 그 주기로 닻을 잡는다
        #  (2026-10-11 낮) 셋 → **둘**로 — 정각에 계획이 바뀌며 첫 주기만 길었던 20분 창(내방역 일 13:00~13:20 = 간격 194·170·170 · 가운데값 170)이 간격이 셋뿐이라 여전히 닻을 잃었다. 13시 뒤 813장 가운데 39장이 이렇게 빠졌다
        iv = [rs[i + 1] - rs[i] for i in range(len(rs) - 1)]
        if len(iv) >= 2 and all(abs(q - cyc) <= 1.5 for q in iv[-2:]) and abs(cyc - round(cyc)) <= 0.3:
            ci = plan_ci(cyc, int(round(cyc)))
        vx9 = [x['vx'] for x in mv if x.get('vx')]
        anchor = {'a': (round(rs[-1], 1) if abs(ci - cyc) <= 2 and not vx9 and not any(x.get('un') for x in mv) else None), 'ci': ci, 'end': round(t1, 1), 'ncy': ncy}
        if vx9:
            anchor['var'] = [min(v[0] for v in vx9), max(v[1] for v in vx9)]   # (2026-11-14) 주기가 주기마다 다르다(감응·가변) — 닻 없음 · 지도 카드가 「가변」으로
    for x in mv:
        x.pop('gs', None); x.pop('_sg', None); x.pop('_fc', None)
    hh = lambda t: datetime.datetime.fromtimestamp(t).strftime('%H:%M')
    if anchor:
        return dict({'id': str(itst), 'day': datetime.datetime.fromtimestamp(t0).strftime('%Y-%m-%d'), 'dow': datetime.datetime.fromtimestamp(t0).isoweekday() % 7, 'from': hh(t0), 'to': hh(t1), 'rows': len(rows), 'cyc': cyc, 'mv': mv, 'ped': ped}, **anchor)
    return {'id': str(itst), 'day': datetime.datetime.fromtimestamp(t0).strftime('%Y-%m-%d'), 'dow': datetime.datetime.fromtimestamp(t0).isoweekday() % 7, 'from': hh(t0), 'to': hh(t1), 'rows': len(rows), 'cyc': cyc, 'mv': mv, 'ped': ped}


def fetch(ids):
    os.makedirs(os.path.join(RAW, 'red'), exist_ok=True)
    for n, itst in enumerate(ids):
        if n:
            time.sleep(GAP)
        # 이 API 는 「그 시각의 0분부터」 쌓인 줄을 앞에서부터 준다 — 정각 직후에는 줄이 모자라 주기를 못 읽는다 → 14분까지 기다린다
        mm = datetime.datetime.now().minute
        if mm < 14:
            time.sleep((14 - mm) * 60)
        st, body, h = call(itst)
        stamp = datetime.datetime.now().strftime('%Y%m%d_%H%M%S')
        if st != 200:
            print(stamp, itst, 'HTTP', st, body[:160].replace(key(), '***'), flush=True)
            if st == 429:
                try: time.sleep(max(0, int(json.loads(body).get('retryAfterSeconds', 0))) + 5)
                except Exception: pass
            continue
        try:
            J = json.loads(body)
        except Exception:
            print(stamp, itst, '응답이 JSON 이 아님', body[:120], flush=True); continue
        got = sorted(set(str(x.get('itstId')) for x in J))
        red = reduce_one(itst, J)
        if red is None:
            print(stamp, itst, '줄 수', len(J), '받은 교차로', got[:5], '— 줄일 것이 없다', flush=True)
            continue
        json.dump(red, open(os.path.join(RAW, 'red', '%s_%s.json' % (itst, stamp)), 'w', encoding='utf-8'), ensure_ascii=False)
        with gzip.open(os.path.join(RAW, 'raw_%s_%s.json.gz' % (itst, stamp)), 'wt', encoding='utf-8') as f:
            f.write(body)
        print(stamp, itst, '줄', red['rows'], red['from'], '~', red['to'], '주기', red['cyc'], '차량 이동류', len([x for x in red['mv'] if 'g' in x]), '/', len(red['mv']), '보행', len(red['ped']), '남은 호출', h.get('X-RateLimit-Remaining'), flush=True)


def mvrow(x, cyc):
    """지도에 싣는 한 줄 — 한 주기에 두 번 켜지는 이동류(녹+황+적 ≠ 주기)는 한 막대로 그리면 틀리므로 초를 비우고 끝에 2 를 단다."""
    if x.get('g') is not None and abs(x['g'] + x['y'] + x['r'] - cyc) > 3.5:
        return [x['d'], x['m'], None, None, None, None, x['n'], 2]
    if x.get('fl'):
        return [x['d'], x['m'], x.get('g'), x.get('y'), x.get('r'), x.get('o'), x['n'], 4 if x['fl'] == 2 else 3]   # 3 = 같은 요일 갈래·같은 주기의 다른 기록에서 채운 줄(지도는 「채움」이라 적는다)
    return [x['d'], x['m'], x.get('g'), x.get('y'), x.get('r'), x.get('o'), x['n']]


_HOL = None


def holidays():
    """일요일 계획으로 도는 **특수일** 날짜 집합(data/sig-special.json 의 days — 교통과 현시도의 특수일 표 15종 · tools/signal/sigspecial-bake.py) — 없으면 빈 집합.
    쉬는 날 전부가 아니다: 대체공휴일·선거일·제헌절·노동절은 표에 없어 그 요일 계획으로 본다(소유자 「평일·금·토·일·특수일 해서 조금씩 달라」 · 2026-10-11 다른 세션이 현시도에서 읽음)"""
    global _HOL
    if _HOL is None:
        try:
            _HOL = set(json.load(open(os.path.join(ROOT, 'data', 'sig-special.json'), encoding='utf-8')).get('days', {}).keys())
        except Exception:
            _HOL = set()
    return _HOL


def cls_of(dow, day=None):
    """요일 갈래 — 0 월~목 · 1 금 · 2 토 · 3 일·공휴일(교통과 계획의 TOD 갈래와 같게).
    (2026-10-11 소유자 「신호값이 평일과 휴일이 달라 — 통행량이 다르니까」) day('YYYY-MM-DD')가 특수일 15종이면 요일과 상관없이 3 —
    종전엔 요일만 봐서 평일 공휴일에 받은 기록이 평일 표를 휴일 값으로 덮었고, 지도(sdCls = 공휴일 → 3)는 그날 그 값을 찾지 못했다"""
    if day and day in holidays():
        return 3
    return 2 if dow == 6 else 3 if dow == 0 else 1 if dow == 5 else 0


def prune():
    """red 폴더 정리 — (교차로, 요일 갈래, 시, 받은 길)마다 최신 둘만 남기고 이틀 지난 것은 지운다(하루 1만 개씩 쌓인다)."""
    G = {}
    now = time.time()
    for f in glob.glob(os.path.join(RAW, 'red', '*.json')):
        b = os.path.basename(f)[:-5]
        try:
            i, d, hm = b.split('_')[:3]
            dt = datetime.datetime.strptime(d + hm[:6], '%Y%m%d%H%M%S')
        except Exception:
            continue
        # (2026-12-31) 받은 길을 넷으로 — p 상태 이력 · m 실시간으로 잰 길이 · f 실시간 닻(길이는 빌림) · 나머지 = 잔여 이력. 종전엔 f 와 잔여 이력이 한 묶음이라
        #  이력이 끊기면 하루 천 개씩 오는 닻이 옛 실측 길이를 밀어내 지웠다 → 이제 옛 실측(p·잔여)은 닻이나 새 측정에 밀리지 않는다
        G.setdefault((i, cls_of(dt.isoweekday() % 7, dt.strftime('%Y-%m-%d')), dt.hour, b[-1] if b[-1] in 'pmf' else 't'), []).append((dt, f))
    n = 0
    for L in G.values():
        L.sort()
        for dt, f in L[:-2]:
            if now - dt.timestamp() > 2 * 86400:
                try: os.remove(f); _AC.pop(f, None); n += 1
                except Exception: pass
    return n


def build():
    out = {}
    for f in sorted(glob.glob(os.path.join(RAW, 'red', '*.json'))):
        try:
            r = json.load(open(f, encoding='utf-8'))
        except Exception as e:   # (2026-10-25) PC 가 쓰는 도중 꺼지면 잘린 파일이 남는다(10-24 14:23:56 세 개) — 굽기 전체가 멈추지 않게 red_bad/ 로 옮기고 넘어간다
            try:
                os.makedirs(os.path.join(RAW, 'red_bad'), exist_ok=True); os.replace(f, os.path.join(RAW, 'red_bad', os.path.basename(f)))
            except Exception:
                pass
            print('[굽기] 못 읽은 기록 옮김', os.path.basename(f), str(e)[:60], flush=True)
            continue
        if not r.get('cyc'):
            continue
        out.setdefault(r['id'], []).append(r)
    its, nver, nbad, tod, pl = {}, 0, 0, {}, {}
    for k, v in out.items():
        v.sort(key=lambda r: (r['day'], r['to']))
        for r in v:
            # (2026-10-11) 한 번만 본 이동류의 적색이 주기보다 길게 잡힌 것 — 받은 줄 끝에 걸린 적색은 「시작 때 잔여」를 길이로 쓰는데(segments tail) 그 잔여가 틀린 곳이 있다
            #  (이수역 동쪽 직진 46 + 4 + 170.7 = 220.7 · 주기 200). 녹+황+적이 주기를 넘으면 한 주기에 두 번 켜지는 것일 수 없으니 적색 = 주기 − 녹 − 황 으로 바로잡는다
            for x in r['mv']:
                if x.get('g') is not None and x.get('n') == 1 and x['g'] + x['y'] + x['r'] - r['cyc'] > 3.5 and r['cyc'] - x['g'] - x['y'] > 6.5:
                    x['r'] = round(r['cyc'] - x['g'] - x['y'], 1)
            if r.get('ci'):
                r['ci'] = plan_ci(r['cyc'], r['ci'])
                if abs(r['ci'] - r['cyc']) > 2.5:
                    r['a'] = None   # 다시 잰 주기가 계획 주기와 2.5초 넘게 다르면(계획이 바뀌는 중 등) 이어 세지 않는다 — 길이만 보인다
                elif abs(r['ci'] - round(r['ci'])) > 0.05:
                    r['a'] = None   # 주기가 정수 초로 안 떨어지면(149.5 · 169.6 …) 바뀌는 사이의 값이거나 덜 읽힌 것 — 닻으로 쓰지 않는다(2026-10-11)
        for r in v:
            if r.get('a') and fz_half(r, v):
                r['a'] = None       # (2026-11-14) 반주기 의심(fz_half) — 닻을 지워 시각대 표(pl)·지도·가르고가 이어 세지 않게(길이만 남는다 · 이수역 토 09시 85초 ↔ 상태 기록 185초)
        keep, plan, pinfo = {}, {}, {}
        for r in v:
            ci0 = r.get('ci') or int(round(r['cyc']))
            kk = (cls_of(r['dow'], r['day']), cyc_key(r))
            k9 = keep.get(kk)
            if k9 and k9.get('a') and k9.get('pd') and not r.get('a') and sum(1 for x in k9['mv'] if x.get('g') is not None) >= sum(1 for x in r['mv'] if x.get('g') is not None):
                pass                                            # (2026-10-11) 닻도 보행 색도 있는 기록을, 닻 없는 나중 기록이 덮지 않는다 — 열쇠를 받은 주기로 바로잡자 같은 주기의 기록이 한 열쇠로 모여 닻 16개가 사라졌다
            elif r.get('pd') or not (keep.get(kk) and keep[kk].get('pd')) or r.get('a'):
                if keep.get(kk) and keep[kk].get('pd') and not r.get('pd'):
                    # 보행 신호 색은 신호 상태 API 로 읽은 것을 이어 쓴다(같은 요일 갈래·같은 주기) —
                    # (2026-10-11) 보행 신호의 자리(o)는 **그 기록의 기준 이동류**에서 잰 것이라, 두 기록의 기준이 다르면(이수역: 상태 = 서쪽 직진 · 잔여 = 남쪽 직진) 그대로 옮기면 어긋난다.
                    #  함께 읽힌 이동류로 밀림을 구해 옮기고, 못 맞추면 옮기지 않는다. src 는 그 기록의 것을 그대로 둔다(차량 신호 색은 여전히 잔여시간에서 읽은 것)
                    q9, c8 = keep[kk], int(round(kk[1]))
                    hv = {(x['d'], x['m']): x for x in r['mv'] if x.get('g') is not None and x.get('o') is not None}
                    qv = {(x['d'], x['m']): x for x in q9['mv'] if x.get('g') is not None and x.get('o') is not None}
                    cm = [k2 for k2 in qv if k2 in hv and abs(hv[k2]['g'] - qv[k2]['g']) <= 2]
                    if cm and c8 >= 20:
                        b8 = max(cm, key=lambda k2: qv[k2]['g']); sh8 = (hv[b8]['o'] - qv[b8]['o']) % c8
                        if all(min(((qv[k2]['o'] + sh8) - hv[k2]['o']) % c8, (hv[k2]['o'] - (qv[k2]['o'] + sh8)) % c8) <= 3 for k2 in cm):
                            r = dict(r, pd=[dict(z, o=(int(round((z['o'] + sh8) % c8)) if z.get('o') is not None else None)) for z in q9['pd']])
                if (r.get('fz') or {}).get('cm') and keep.get(kk) and not (keep[kk].get('fz') or {}).get('cm'):
                    pass                                        # (2026-11-12 독립 검수) 두 닻으로 주기를 잰 기록(길이는 어림)이 같은 주기의 실측 기록을 덮지 않는다 — 닻·시각대 표(pl)에만 쓴다
                else:
                    keep[kk] = r                                # (요일 갈래, 주기)마다 나중 것 한 장
            if r.get('var') and r.get('src') != 'f' and time.time() - datetime.datetime.strptime(r['day'], '%Y-%m-%d').timestamp() <= 21 * 86400:
                plan.pop((cls_of(r['dow'], r['day']), int(r['from'][:2])), None)   # (2026-11-14) 가변(감응) 칸 — 앞서 받은 고정 주기 줄을 지운다(나중에 고정으로 받으면 다시 생긴다)
                pinfo.pop((cls_of(r['dow'], r['day']), int(r['from'][:2])), None)
            if r.get('a'):
                hh = datetime.datetime.fromtimestamp(r['a']).hour
                sod = (r['a'] + 9 * 3600) % 86400               # 한국 시각 하루 초
                okm = [x for x in r['mv'] if x.get('g') is not None and not x.get('fl')]     # 채운 칸(me_fill)은 닻의 기준이 아니다
                rf = max(okm, key=lambda x: (x['g'], -DIRS.index(x['d']))) if okm else None      # 닻(a)의 기준 이동류 = 녹색이 가장 긴 이동류(reduce_one·reduce_phase 와 같은 규칙)
                pinfo[(cls_of(r['dow'], r['day']), hh)] = (r['day'], int(r['from'][:2]) * 60 + int(r['from'][3:5]), int(r['to'][:2]) * 60 + int(r['to'][3:5]))
                plan[(cls_of(r['dow'], r['day']), hh)] = [cls_of(r['dow'], r['day']), hh, ci0, int(round(sod % ci0)) % int(round(ci0)) if ci0 == int(ci0) else round(sod % ci0, 1), r['day'][5:], (rf['d'] + ':' + rf['m']) if rf else '']
        # (2026-10-11 소유자 「이수역사거리 비는 초는 북남 양직진이네」) 못 읽은 이동류를 **같은 요일 갈래·같은 주기의 다른 기록**에서 채운다 —
        #  이수역 일 15시: 신호 상태 기록(나중 것 · 보행 신호가 있어 남는다)은 북·남 직진을 못 읽고, 23초 앞서 받은 잔여시간 기록은 남쪽 직진 74초(0초)·동 46·서 55초(88초)를 읽었다.
        #  두 기록에 함께 읽힌 이동류(녹색 길이 ±2초)로 자리를 맞춘다: 밀림 = 남는 기록의 자리 − 주는 기록의 자리(녹색이 가장 긴 공통 이동류) · 다른 공통 이동류가 모두 ±3초 안으로 맞아야 쓴다.
        #  채운 줄은 끝에 3 을 단다(받은 기록 그대로가 아니라 겹쳐 맞춘 값) — 닻·기준 이동류·pl 줄은 건드리지 않는다
        for kk, r in list(keep.items()):
            c9 = int(round(kk[1]))
            if c9 < 20:
                continue
            have = {(x['d'], x['m']): x for x in r['mv']}
            isread = lambda x: x is not None and x.get('g') is not None and x.get('o') is not None and abs(x['g'] + x['y'] + x['r'] - r['cyc']) <= 3.5
            if not any(isread(x) for x in have.values()):
                continue
            add = {}
            # (2026-10-11 소유자 「빈자리를 없애야지 · 이수역처럼 신호값이 불완전하면 곤란해」) 같은 요일 갈래를 먼저 보고, 없으면 **다른 요일 갈래의 같은 주기** 기록도 본다 —
            #  그때는 함께 읽힌 이동류가 둘 이상이고 모두 녹색 ±2초·자리 ±3초로 맞아야 한다(같은 주기라도 요일마다 현시값이 다를 수 있다)
            for q in sorted(sorted(v, key=lambda z: (z['day'], z['to']), reverse=True), key=lambda z: 0 if cls_of(z['dow'], z['day']) == kk[0] else 1):
                if (q['day'], q['from'], q['to'], q.get('src')) == (r['day'], r['from'], r['to'], r.get('src')):
                    continue
                if cyc_key(q) != kk[1]:
                    continue
                xcl = cls_of(q['dow'], q['day']) != kk[0]
                qm = {(x['d'], x['m']): x for x in q['mv'] if x.get('g') is not None and x.get('o') is not None and abs(x['g'] + x['y'] + x['r'] - q['cyc']) <= 3.5}
                com = [k2 for k2 in qm if isread(have.get(k2)) and abs(have[k2]['g'] - qm[k2]['g']) <= 2]
                if not com or (xcl and len(com) < 2):
                    continue
                if xcl and any(isread(have.get(k2)) and abs(have[k2]['g'] - qm[k2]['g']) > 2 for k2 in qm):
                    continue                                   # 다른 요일 갈래 — 함께 읽힌 것 가운데 녹색이 다른 이동류가 하나라도 있으면 다른 계획으로 본다
                b9 = max(com, key=lambda k2: qm[k2]['g'])
                sh = (have[b9]['o'] - qm[b9]['o']) % c9
                cd = lambda a, b: min((a - b) % c9, (b - a) % c9)
                if any(cd((qm[k2]['o'] + sh) % c9, have[k2]['o']) > 3 for k2 in com):
                    continue
                for k2, x in qm.items():
                    if k2[1] in ('St', 'Lt') and not isread(have.get(k2)) and k2 not in add and not (have.get(k2) and have[k2].get('g') is not None):
                        add[k2] = {'d': x['d'], 'm': x['m'], 'g': x['g'], 'y': x['y'], 'r': x['r'], 'o': int(round((x['o'] + sh) % c9)), 'n': x['n'], 'fl': 1}
            if add:
                nm = [x for x in r['mv'] if (x['d'], x['m']) not in add] + list(add.values())
                nm.sort(key=lambda x: (DIRS.index(x['d']), MVS.index(x['m']) if x['m'] in MVS else 9))
                keep[kk] = dict(r, mv=nm)
        # (같은 날) 적색만 읽힌 직진 — 받은 구간이 전부 **마주 보는 직진의 적색 길이**(±2초)와 같으면 그 직진과 같이 켜지는 것으로 보고 같은 초·같은 자리로 채운다(끝에 3).
        #  이수역 북쪽 직진: 구간 [121] 뿐(녹색·황색 구간이 걸러진다) · 남쪽 직진 74 + 5 + 121 = 주기 200 → 소유자 현장 확인 「비는 초는 북남 양직진」과 같다.
        #  구간은 같은 요일 갈래·같은 주기의 기록들에서 모은다(신호 상태 기록에는 구간이 없다). 적색 길이가 같은 것이 근거라 좌회전에는 쓰지 않는다
        OPP9 = {'nt': 'st', 'st': 'nt', 'et': 'wt', 'wt': 'et', 'ne': 'sw', 'sw': 'ne', 'se': 'nw', 'nw': 'se'}
        for kk, r in list(keep.items()):
            cur = {(x['d'], x['m']): x for x in r['mv']}
            same = [q for q in v if (cls_of(q['dow'], q['day']), cyc_key(q)) == kk]
            add = {}
            for d in DIRS:
                x, o = cur.get((d, 'St')), cur.get((OPP9[d], 'St'))
                if (x is not None and x.get('g') is not None) or o is None or o.get('g') is None or o.get('o') is None or abs(o['g'] + o['y'] + o['r'] - r['cyc']) > 3.5:
                    continue
                segs = [t for q in same for z in q['mv'] if z['d'] == d and z['m'] == 'St' and z.get('g') is None for t in (z.get('seg') or [])]
                if segs and all(abs(t - o['r']) <= 2 for t in segs):
                    add[(d, 'St')] = {'d': d, 'm': 'St', 'g': o['g'], 'y': o['y'], 'r': o['r'], 'o': o['o'], 'n': (x or {}).get('n', 0), 'fl': 1}
            if add:
                nm = [x for x in r['mv'] if (x['d'], x['m']) not in add] + list(add.values())
                nm.sort(key=lambda x: (DIRS.index(x['d']), MVS.index(x['m']) if x['m'] in MVS else 9))
                keep[kk] = dict(r, mv=nm)
        # 보행 신호 색이 없는 기록(잔여시간 기록) — **같은 주기**의 다른 기록(요일 갈래가 달라도)에 신호 상태로 읽은 보행 신호가 있으면 자리를 맞춰 옮긴다.
        #  함께 읽힌 차량 이동류가 모두 녹색 ±2초·자리 ±3초로 맞아야 한다(같은 요일 갈래는 하나 이상 · 다른 갈래는 둘 이상). 옮긴 줄은 끝에 1 을 단다(pd 일곱째 칸)
        for kk, r in list(keep.items()):
            c8 = int(round(kk[1]))
            if r.get('pd') or c8 < 20:
                continue
            hv = {(x['d'], x['m']): x for x in r['mv'] if x.get('g') is not None and x.get('o') is not None and not x.get('fl')}
            for q9 in sorted(sorted(v, key=lambda z: (z['day'], z['to']), reverse=True), key=lambda z: 0 if cls_of(z['dow'], z['day']) == kk[0] else 1):
                if not q9.get('pd') or cyc_key(q9) != kk[1]:
                    continue
                qv = {(x['d'], x['m']): x for x in q9['mv'] if x.get('g') is not None and x.get('o') is not None and not x.get('fl')}
                cm = [k2 for k2 in qv if k2 in hv and abs(hv[k2]['g'] - qv[k2]['g']) <= 2]
                if len(cm) < (1 if cls_of(q9['dow'], q9['day']) == kk[0] else 2) or any(k2 in hv and abs(hv[k2]['g'] - qv[k2]['g']) > 2 for k2 in qv):
                    continue
                b8 = max(cm, key=lambda k2: qv[k2]['g']); sh8 = (hv[b8]['o'] - qv[b8]['o']) % c8
                if all(min(((qv[k2]['o'] + sh8) - hv[k2]['o']) % c8, (hv[k2]['o'] - (qv[k2]['o'] + sh8)) % c8) <= 3 for k2 in cm):
                    keep[kk] = dict(r, pd=[dict(z, o=(int(round((z['o'] + sh8) % c8)) if z.get('o') is not None else None), cx=1) for z in q9['pd']])
                    break
        # 그래도 보행 신호 색이 없는 기록 — 잔여시간에서 읽은 보행 시간(녹색+점멸 합 · reduce_one 의 ped g·o)이 있으면 그것으로(끝에 2)
        for kk, r in list(keep.items()):
            if r.get('pd'):
                continue
            pt = [{'d': z['d'], 'g': z['g'], 'y': 0.0, 'r': round(r['cyc'] - z['g'], 1), 'o': z['o'], 'n': z.get('gn', 1), 'cx': 2} for z in (r.get('ped') or []) if z.get('g') is not None and z.get('o') is not None]
            if pt:
                keep[kk] = dict(r, pd=pt)
        # 아직도 보행 신호가 없는 기록(구간 시각을 안 남긴 옛 잔여시간 기록) — 못 읽은 차량 이동류가 없고, 차량 신호가 없는 12초 넘는 구간에
        #  **길이가 맞는**(구간 − 12초 ~ 구간 + 2초) 보행 구간이 되풀이되면 그 보행 신호를 그 구간 가운데에 놓는다(끝에 3 — 길이는 받은 값 · 자리는 어림).
        #  같은 축 차량 직진이 읽힌 보행 신호는 그 직진과 함께 켜지므로(818쌍 대 7쌍) 빈 구간에 넣지 않는다 — 건널목만 있는 연등과 보행 전용 현시에만 맞는다
        for kk, r in list(keep.items()):
            c8 = int(round(kk[1]))
            if r.get('pd') or c8 < 20 or not r.get('ped'):
                continue
            rdv = [x for x in r['mv'] if x.get('g') is not None and x.get('o') is not None]
            if not rdv or any(x['m'] in ('St', 'Lt') and x.get('g') is None for x in r['mv']):
                continue
            cov = [0] * c8
            for x in rdv:
                for t in range(int(round(x['o'])), int(round(x['o'] + x['g'] + x['y']))):
                    cov[t % c8] = 1
            gaps, st8 = [], None
            for t in range(2 * c8):
                if not cov[t % c8] and st8 is None:
                    st8 = t
                if cov[t % c8] and st8 is not None:
                    if st8 < c8 and t - st8 >= 12:
                        gaps.append((st8 % c8, t - st8))
                    st8 = None
            if not gaps:
                continue
            axs = set(DIRS.index(x['d']) % 4 for x in rdv if x['m'] == 'St')
            pt, used = [], set()
            for z in r['ped']:
                sg8 = [v for v in (z.get('seg') or []) if v > 6]
                if not sg8 or (len(axs) > 1 and DIRS.index(z['d']) % 4 in axs):
                    continue                                   # 차량 축이 하나뿐인 곳(건널목만 있는 연등)은 보행 방위가 그 축과 같게 적혀 있어도 넣는다 — 이수교차로(연등): 차 북동·남서 131초 · 보행 「남서」 33초 = 빈 35초
                for g0, gl in gaps:
                    cand = sorted(((sum(1 for v in sg8 if abs(v - L) <= 2), L) for L in set(sg8) if gl - 12 <= L <= gl + 2), reverse=True)
                    if cand and (cand[0][0] >= 2 or len(sg8) <= 3):
                        L = float(cand[0][1])
                        pt.append({'d': z['d'], 'g': L, 'y': 0.0, 'r': round(r['cyc'] - L, 1), 'o': int(round(g0 + max(0.0, gl - L) / 2.0)) % c8, 'n': cand[0][0], 'cx': 3})
                        break
            if pt:
                keep[kk] = dict(r, pd=pt)
        # ── 추정으로 채우기(끝에 4 · 지도는 「추정」이라 적는다) — 위의 채움으로도 남은 것만 ──
        RD = lambda x, cyc: x is not None and x.get('g') is not None and x.get('o') is not None and abs(x['g'] + x['y'] + x['r'] - cyc) <= 3.5
        for kk, r in list(keep.items()):
            c9 = int(round(kk[1]))
            if c9 < 20:
                continue
            cd = lambda a, b: min((a - b) % c9, (b - a) % c9)
            cur = {(x['d'], x['m']): x for x in r['mv']}
            unk = [k2 for k2, x in cur.items() if k2[1] in ('St', 'Lt') and x.get('g') is None]
            if not unk or not any(RD(x, r['cyc']) for x in cur.values()):
                continue
            others = [q for q in v if (q['day'], q['from'], q['to'], q.get('src')) != (r['day'], r['from'], r['to'], r.get('src'))]
            add = {}
            # C. 늘 같이 켜지는 짝 — 다른 기록(받은 그대로 읽힌 것만)에서 이 이동류와 녹색 ±2초·자리 ±3초로 **늘** 같이 켜진 이동류가 이 기록에 읽혀 있으면 그 값으로
            #  (마주 보는 직진 · 직좌 동시 · 버스 신호 — 한 번이라도 어긋난 기록이 있으면 짝으로 보지 않는다 · 이수역 동·서 직진은 주기 200초에서 46·55초로 달라 짝이 아니다)
            for k2 in unk:
                votes = {}
                for q in others:
                    qc = int(round(q['cyc']))
                    qm = {(x['d'], x['m']): x for x in q['mv'] if RD(x, q['cyc']) and not x.get('fl')}
                    if k2 not in qm or qc < 20:
                        continue
                    for k3, y in qm.items():
                        if k3 == k2 or k3[1] not in ('St', 'Lt'):
                            continue
                        if k2[1] == 'St' and k3[1] == 'St' and (DIRS.index(k2[0]) - DIRS.index(k3[0])) % 8 in (2, 6):
                            continue                           # 직각 방향 직진은 함께 켜질 수 없다(을지로4가 — 방위 이름이 섞인 기록에서 서쪽 직진이 북쪽 직진과 「늘 같이」로 잡혔다)
                        same = abs(y['g'] - qm[k2]['g']) <= 2 and min((y['o'] - qm[k2]['o']) % qc, (qm[k2]['o'] - y['o']) % qc) <= 3
                        w = votes.setdefault(k3, [0, 0]); w[0 if same else 1] += 1
                cand = [k3 for k3, w in votes.items() if w[0] >= 1 and w[1] == 0 and RD(cur.get(k3), r['cyc']) and not cur[k3].get('fl')]
                if cand:
                    k3 = max(cand, key=lambda z: (votes[z][0], z[1] == k2[1]))
                    y = cur[k3]
                    add[k2] = {'d': k2[0], 'm': k2[1], 'g': y['g'], 'y': y['y'], 'r': y['r'], 'o': y['o'], 'n': 0, 'fl': 2}
            # B. 빈 자리에 차례로 맞춰 넣기 — 읽힌 녹색·황색이 하나도 없는 12초 넘는 구간이 있고, 못 읽은 이동류가 다른 기록에서 **같은 앞 신호 바로 뒤 ~ 같은 뒤 신호 바로 앞**(±4초)을 채웠으면
            #  그 구간 전체를 그 이동류로(녹색 = 구간 − 그 기록의 황색). 주기가 달라 초를 옮길 수 없을 때 쓴다(이수역 일 07시 주기 180 — 북·남 좌회전 뒤 87초가 비었고, 160초·200초 기록에서 그 자리는 북·남 직진)
            cov = [0] * c9
            for x in list(cur.values()) + list(add.values()):
                if RD(x, r['cyc']) or x.get('fl') == 2:
                    for t in range(int(round(x['o'])), int(round(x['o'] + x['g'] + x['y']))):
                        cov[t % c9] = 1
            gaps, st9 = [], None
            for t in range(2 * c9):
                if not cov[t % c9] and st9 is None:
                    st9 = t
                if cov[t % c9] and st9 is not None:
                    if st9 < c9 and t - st9 >= 12:
                        gaps.append((st9 % c9, t - st9))
                    st9 = None
            rdm = {k2: x for k2, x in cur.items() if RD(x, r['cyc'])}
            for g0, gl in gaps:
                pred = [k2 for k2, x in rdm.items() if cd((x['o'] + x['g'] + x['y']) % c9, g0) <= 4]
                succ = [k2 for k2, x in rdm.items() if cd(x['o'], (g0 + gl) % c9) <= 4]
                if not pred or not succ:
                    continue
                for k2 in unk:
                    if k2 in add:
                        continue
                    yy = None
                    for q in others:
                        qc = int(round(q['cyc']))
                        qm = {(x['d'], x['m']): x for x in q['mv'] if RD(x, q['cyc']) and not x.get('fl')}
                        x = qm.get(k2)
                        qp, qs = [qm[z] for z in pred if z in qm], [qm[z] for z in succ if z in qm]
                        if x is None or not qp or not qs or qc < 20:
                            continue
                        dq = lambda a, b: min((a - b) % qc, (b - a) % qc)
                        if all(dq((z['o'] + z['g'] + z['y']) % qc, x['o']) <= 4 for z in qp) and all(dq((x['o'] + x['g'] + x['y']) % qc, z['o']) <= 4 for z in qs):
                            yy = x['y']; break
                    if yy is not None and gl - yy > 6.5:
                        add[k2] = {'d': k2[0], 'm': k2[1], 'g': float(gl - yy), 'y': yy, 'r': float(c9 - gl), 'o': g0, 'n': 0, 'fl': 2}
            if add:
                nm = [x for x in r['mv'] if (x['d'], x['m']) not in add] + list(add.values())
                nm.sort(key=lambda x: (DIRS.index(x['d']), MVS.index(x['m']) if x['m'] in MVS else 9))
                keep[kk] = dict(r, mv=nm)
        for kk, r in list(keep.items()):
            c9 = int(round(kk[1]))
            if c9 < 20 or not any(x.get('fl') for x in r['mv']):
                continue
            span = lambda x: set(t % c9 for t in range(int(round(x['o'])) + 2, int(round(x['o'] + x['g'])) - 2))
            real = [x for x in r['mv'] if x['m'] == 'St' and x.get('g') is not None and x.get('o') is not None and not x.get('fl')]
            bad = [x for x in r['mv'] if x.get('fl') and x['m'] == 'St' and any((DIRS.index(x['d']) - DIRS.index(y['d'])) % 8 in (2, 6) and len(span(x) & span(y)) > 5 for y in real)]
            if bad:
                keep[kk] = dict(r, mv=[({'d': x['d'], 'm': x['m'], 'n': 0} if any(x is z for z in bad) else x) for x in r['mv']])   # 채운 직진이 받은 그대로의 직각 직진과 겹친다 — 채움을 물린다(못 읽음으로)
        vv = sorted(keep.values(), key=lambda r: (r['day'], r['to']))[-12:]
        # (2026-11-04 소유자 「이수역교차로 신호값이 지금 안 나오는데」) 최근 12장만 남기면 시각대 표(pl)에 있는 (요일 갈래, 주기)의 기록이 밀려 지워져
        #  지도가 그 시각대를 이어 셀 근거를 잃는다 — 이수역 월~목 19·20시 220초(16~21시 같은 계획)가 지워져 17시에 남은 초가 안 나왔다 → 시각대 표에 쓰인 (갈래, 주기)마다 한 장은 남긴다
        pk = {(q[0], q[2]) for q in plan.values()}
        vv += [r for kk, r in keep.items() if r not in vv and any(kk[0] == c9 and abs(kk[1] - cy9) < 1 for c9, cy9 in pk)]
        vv.sort(key=lambda r: (r['day'], r['to']))
        # 약한 줄(일곱째 칸 1) — 정각 뒤 5분 안에 시작해 8분도 안 되는 창에서 받았고, 같은 날 바로 앞 시각대의 주기와 다르다 = 계획이 바뀌는 사이의 헛값일 수 있다(이수역 일 8시 237초 — 앞은 180 · 계획은 190).
        #  그 시각대를 뒤에 다시 받으면(창이 길어지면) 덮어써져 풀린다. 지도·맞대 보기는 약한 줄을 쓰지 않는다
        for (c9, h9), row in plan.items():
            inf, prev, pin = pinfo.get((c9, h9)), plan.get((c9, h9 - 1)), pinfo.get((c9, h9 - 1))
            if inf and prev and pin and pin[0] == inf[0] and abs(prev[2] - row[2]) > 0.6 and inf[1] % 60 <= 5 and 0 <= inf[2] - inf[1] < 8:
                row.append(1)
            elif inf and prev and pin and pin[0] == inf[0] and abs(prev[2] - row[2]) <= 0.6 and inf[1] % 60 <= 5 and 0 <= inf[2] - inf[1] < 8 and row[5] == prev[5] and pin[2] - pin[1] >= 8 \
                    and min((row[3] - prev[3]) % row[2], (prev[3] - row[3]) % row[2]) > 3:
                row.append(1)   # (2026-10-11) 앞 시각대(8분 넘게 받은 것)와 주기·기준 이동류는 같은데 옵셋이 3초 넘게 다른 짧은 창 — 옵셋을 옮기는 사이의 값으로 본다
            elif inf and not (prev and pin and pin[0] == inf[0]) and inf[1] % 60 <= 5 and 0 <= inf[2] - inf[1] < 8:
                # (2026-10-11) 앞 시각대를 못 받았을 때는 **뒤 시각대**와 견준다 — 사당역 일 01시: 정각 직후 5분 창에서 주기 180(00시 계획이 아직 도는 중) · 02시는 160 · 경찰청 계획도 01시 160.
                #  정각 직후의 짧은 창은 앞 시각대의 계획을 보고 있을 수 있다 → 뒤 시각대와 주기가 다르면 약한 줄(지도는 안 쓴다 · 다시 길게 받으면 풀린다)
                nxt, nin = plan.get((c9, h9 + 1)), pinfo.get((c9, h9 + 1))
                if nxt and nin and nin[0] == inf[0] and abs(nxt[2] - row[2]) > 0.6:
                    row.append(1)
        if plan:
            pl[k] = [plan[q] for q in sorted(plan)]
        L = []; rt9 = {'%s %s' % (r['day'], r['from']): r['rt']['n'] for r in v if r.get('rt')}   # 실시간으로 직접 잰 기록(fzlen)
        for r in vv:
            o = {'day': r['day'], 'dow': r['dow'], 'cl': cls_of(r['dow'], r['day']), 'from': r['from'], 'to': r['to'], 'cyc': r['cyc'],
                 'mv': [mvrow(x, r['cyc']) for x in r['mv']],
                 'ped': [[p['d'], p['seg'][:8]] for p in r['ped']]}
            if dir_bad(o['mv'], r['cyc']):
                o['dq'] = 'dir'   # 방위 이름이 실제와 다르다(직각 방향이 함께 녹색) — 지도는 경고를 붙인다
            if r.get('src') == 'p':
                o['src'] = 'p'   # 신호 상태 API 로 읽은 기록(색이 추정이 아니라 상태 값 그대로)
                if r.get('rt'):
                    o['rt'] = r['rt']['n']   # (2026-12-31) 이력이 아니라 실시간 한 줄을 이만큼 읽어 잰 길이(fzlen)
            elif r.get('src') == 'f':
                o['src'] = 'f'   # (2026-10-14) Fusion 지금 한 줄로 잡은 새 닻 — 녹색 길이·자리는 같은 교차로의 다른 기록(fz.base)에서 빌렸다
                if (r.get('fz') or {}).get('base'):
                    o['fb'] = r['fz']['base']   # (2026-10-24) 길이를 빌린 기록 「YYYY-MM-DD HH:MM」 — 지도 카드가 「현시 길이는 ○시 기록에서 빌림」으로 적는다(밤엔 주기가 달라 지금 값처럼 보이면 안 된다)
                    if r['fz']['base'] in rt9: o['rt'] = rt9[r['fz']['base']]   # (2027-01-01) 빌린 길이가 실시간으로 직접 잰 것 — (요일 갈래, 주기)마다 나중 것 한 장만 남아 잰 기록은 몇 분 뒤 닻 기록으로 바뀐다. 표가 사라져 진흥아파트(3054) 첫 값이 15:52 에 들어갔는데도 0건으로 세었다
            if r.get('var'):
                o['var'] = r['var']   # (2026-11-14) 주기가 주기마다 다르다(감응·가변) [가장 짧은, 가장 긴 주기 초] — 닻 없음
            if r.get('pd'):
                o['pd'] = [[q['d'], q.get('g'), q.get('y'), q.get('r'), q.get('o'), q['n']] + ([q['cx']] if q.get('cx') else []) for q in r['pd'] if q.get('g') is not None and abs(q['g'] + q['y'] + q['r'] - r['cyc']) <= 3.5]   # 보행 신호 [방위, 녹색, 점멸, 적색, 녹색 시작, 본 횟수] — 주기와 맞는 것만
            if r.get('a'):
                o['a'] = int(round(r['a'])); o['ci'] = r['ci']
                # 검증 — 같은 주기로 받은 다른 닻(40분 넘게 떨어진 것)과 **자정 기준 옵셋**(하루 초 mod 주기)이 맞는가(±3초).
                # (2026-10-11 고침: 종전엔 두 닻 사이 간격이 주기의 정수배인지를 봤다 — 같은 날에는 같은 셈이지만, 날이 다르면 주기가 하루(86,400초)를 나누지 않는 계획(170·140·130초…)에서
                #  자정마다 다시 맞춰지므로 틀린다. 실측: 다른 날·하루를 안 나누는 주기 154쌍 가운데 간격으로는 3쌍, 옵셋으로는 67쌍이 맞았다)
                # 안 맞음(x)은 **같은 요일 갈래·같은 시(時)** 끼리 견줬을 때만 적는다 — 시각대가 다르면 주기가 같아도 옵셋이 다른 계획일 수 있어(교통과 현시도의 패턴 1·2) 어긋남이 틀림의 증거가 아니다
                best, bad = None, None
                offr = ((r['a'] + 32400) % 86400) % r['ci']; hr_r = datetime.datetime.fromtimestamp(r['a']).hour
                for q in v:
                    if not q.get('a') or abs(q.get('ci', 0) - r['ci']) > 0.3 or abs(q['a'] - r['a']) < VGAP:
                        continue
                    gap = abs(q['a'] - r['a']); offq = ((q['a'] + 32400) % 86400) % r['ci']; res = abs(offq - offr); res = min(res, r['ci'] - res)
                    if res <= 3:
                        if not best or gap > best[0]: best = (gap, res)
                    elif cls_of(q['dow'], q['day']) == cls_of(r['dow'], r['day']) and datetime.datetime.fromtimestamp(q['a']).hour == hr_r and (not bad or gap < bad[0]): bad = (gap, res)
                if best: o['v'] = [int(best[0] // 60), round(best[1], 1)]
                if bad: o['x'] = [int(bad[0] // 60), round(bad[1], 1)]
            L.append(o)
        its[k] = L
        td = {}
        for r in v:   # 시간대별 주기(받은 것만) — [요일 갈래(0 평일 · 1 토 · 2 일), 시, 주기 초]
            td[(1 if r['dow'] == 6 else 2 if r['dow'] == 0 else 0, int(r['from'][:2]))] = int(round(r['cyc']))
        tod[k] = [[a, b, c] for (a, b), c in sorted(td.items())]
        if L and L[-1].get('v'): nver += 1
        if L and L[-1].get('x') and not L[-1].get('v'): nbad += 1
    # 교차로 자리 — 서울 C-ITS 교차로 지도정보(받아 둔 xmap_*.json 이 있으면 그것, 없으면 지도 저장소의 서초 둘레 목록)
    pts = {}
    for k, v in cits().items():
        if k in its:
            pts[k] = v
    try:
        for x in json.load(open(os.path.join(ROOT, 'data', 'pubdata-seocho.json'), encoding='utf-8'))['sigx']['items']:
            if str(x['no']) in its and str(x['no']) not in pts:
                pts[str(x['no'])] = [x['lat'], x['lon'], x['name']]
    except Exception:
        pass
    dirfix_apply(its, pl)
    doc = {'schema': 'tg-sigdir/1',
           'source': '서울특별시 교통빅데이터플랫폼(T-Data) V2X 신호 잔여시간 정보(v2xSignalPhaseTimingInformation) — 교차로 신호제어기가 1초마다 보낸 방위별·이동류별 잔여시간',
           'how': '잔여시간이 새 값으로 뛰는 자리 사이를 한 구간으로 보고, 차량 신호는 3~6초 구간을 황색으로 보아 그 앞을 녹색·뒤를 적색으로 읽었다(추정). 받은 시간대의 실제 운영값이며 다른 시간대·요일은 다르다. 보행 신호는 색을 가릴 수 없어 구간 길이만 싣는다.',
           'mvcols': ['방위(nt 북 · et 동 · st 남 · wt 서 · ne·se·sw·nw)', '이동류(St 직진 · Lt 좌회전 · Ut 유턴 · Bs 버스 · Bc 자전거)', '녹색 초', '황색 초', '적색 초', '녹색 시작(주기 안 · 가장 긴 녹색 = 0)', '본 주기 수'],
           'fields': 'pts{교차로 번호: [위도, 경도, 이름]} · its{교차로 번호: [기록…]} 기록 = {day 받은 날, dow 요일(0 일), from~to 받은 시각, cyc 주기 초, mv[[방위, 이동류, 녹색, 황색, 적색, 녹색 시작(주기 안), 본 횟수(, 2 = 한 주기에 두 번)]], pd[[방위, 보행 녹색, 점멸, 적색, 녹색 시작, 본 횟수]](신호 상태 API 로 받은 기록만), ped[[방위, …]](보행 신호가 있는 쪽), a 기준 이동류 녹색이 켜진 실제 시각(epoch 초), ci 주기(이어 세기용), v[띄운 분, 어긋난 초](두 번 대조 통과), x[…](대조 실패), src p = 신호 상태 API · f = Fusion 지금 한 줄로 시각만 맞춘 닻(fb = 녹색 길이·자리를 빌린 기록 「YYYY-MM-DD HH:MM」), dq dir = 원자료의 방위 이름이 실제와 다름(직각 방향 직진이 함께 녹색 — 초는 쓸 수 있어도 어느 쪽인지는 현장 확인)} · tod{교차로 번호: [[요일 갈래 0 평일·1 토·2 일, 시, 주기 초]]} · pl{교차로 번호: [[요일 갈래(0 월~목 · 1 금 · 2 토 · 3 일), 시, 주기, 자정 기준 옵셋(기준 이동류 녹색이 켜지는 하루 초 mod 주기), 받은 달-날, 그 옵셋의 기준 이동류 「방위:이동류」(기록마다 기준이 다를 수 있다 — 쓸 때 그 기록의 그 이동류 녹색 시작만큼 옮겨 맞춘다), 1 = 약한 줄(정각 직후 짧은 창에서 받았고 앞 시각대와 주기가 다름 — 바뀌는 사이의 값일 수 있어 쓰지 않는다)(있을 때만)]]}(시계로 이어 세는 표 — 기록의 cl·ci 가 같은 것이 그 계획의 방향별 초)',
           'note': '받은 시간대에 실제로 돈 값이다(하루 계획표가 아니다) · 방위 = 그 신호를 받는 차가 들어오는 쪽 · 잔여시간 API 로 읽은 기록의 색은 황색 3~6초 앞뒤로 읽은 추정이고 src p 기록은 상태 값 그대로 · 이어 센 「지금 몇 초」는 a·ci 로 지도가 계산한 추정',
           'made': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'), 'pts': pts, 'its': its, 'tod': tod, 'pl': pl}
    p = os.path.join(ROOT, 'data', 'sigdir-seoul.json')
    atomic_write(p, json.dumps(doc, ensure_ascii=False, separators=(',', ':')))
    try:
        split_write(doc)
    except Exception as e:
        print('나눠 쓰기 실패', str(e)[:120], flush=True)
    print('교차로', len(its), '· 닻', sum(1 for L in its.values() if L[-1].get('a')), '· 검증됨', nver, '· 안 맞음', nbad, '->', p, os.path.getsize(p), 'B')


def fz_pref(recs, cl, hh):
    """같은 (요일 갈래, 시) 칸의 신호 상태(src p) 기록 주기 — 그 기록 안에서 녹+황+적 = 주기(±3.5초)인 이동류가 있고 주기 40~300초인 것만 ·
    둘 이상이면 서로 10% 안으로 맞을 때만(1211 처럼 256·765·441초로 흔들리는 교차로는 기준으로 안 쓴다) · 가운데값(짝수면 가운데 둘 평균) · 없으면 None"""
    P9 = []
    for q in recs:
        try:
            if q.get('src') != 'p' or cls_of(q['dow'], q['day']) != cl or int(q['from'][:2]) != hh:
                continue
            c = float(q['cyc'])
            if 40 <= c <= 300 and any(x.get('g') is not None and abs(x['g'] + (x.get('y') or 0) + (x.get('r') or 0) - c) <= 3.5 for x in q.get('mv') or []):
                P9.append(c)
        except Exception:
            continue
    if not P9 or max(P9) > 1.1 * min(P9):
        return None
    if len(P9) == 1:   # (독립 검수) 한 장뿐이면 그 교차로의 상태 기록이 대체로 멀쩡할 때만 — 1211 은 256·765·441·560초로 망가져 297초 한 장으로 129초를 잡았다
        ok9 = n9 = 0
        for q in recs:
            if q.get('src') != 'p':
                continue
            n9 += 1
            try:
                c9 = float(q['cyc'])
                ok9 += 40 <= c9 <= 300 and any(x.get('g') is not None and abs(x['g'] + (x.get('y') or 0) + (x.get('r') or 0) - c9) <= 3.5 for x in q.get('mv') or [])
            except Exception:
                pass
        if n9 == 0 or ok9 < 0.8 * n9:
            return None
    P9.sort(); m = len(P9) // 2
    return P9[m] if len(P9) % 2 else (P9[m - 1] + P9[m]) / 2


def fz_redok(r, recs, cl, hh):
    """짧게 읽힌 기록은 녹색만 짧고 적색은 상태 기록과 같다(20063 북 직진 녹 14·적 27 ↔ 상태 녹 130·적 27 · 21552 적 46 ↔ 46 · 446 61.8 ↔ 62) —
    같은 칸 상태 기록과 함께 읽힌 이동류가 있으면 그중 하나라도 적색이 ±3초로 맞아야 참(다른 계획인데 주기만 짧은 것을 잡지 않게) · 함께 읽힌 이동류가 없으면 참(주기 비율만으로)"""
    mine = {(x.get('d'), x.get('m')): x.get('r') for x in r.get('mv') or [] if x.get('g') is not None and x.get('r') is not None}
    com = False
    for q in recs:
        try:
            if q.get('src') != 'p' or cls_of(q['dow'], q['day']) != cl or int(q['from'][:2]) != hh:
                continue
            for x in q.get('mv') or []:
                k = (x.get('d'), x.get('m'))
                if k in mine and x.get('g') is not None and x.get('r') is not None:
                    com = True
                    if abs(x['r'] - mine[k]) <= 3:
                        return True
        except Exception:
            continue
    return not com


def fz_half(r, recs, cl=None, hh=None, _deep=False):
    """(2026-11-14) 반주기 의심 — 잔여시간 파서는 여러 현시에 걸친 긴 주도로 녹색을 두 주기로 읽을 때가 있다(남은 초가 현시 경계에서 다시 뛴다):
    이수역 21552 토 07~09시 85~89초 · 같은 날 같은 시 신호 상태 기록 185~225초 · 4993 월 08시 북서 직진 녹 48·주기 71 ↔ 상태 기록 녹 127.5·주기 150.5.
    이런 기록을 빌려 두 닻으로 주기를 재면 진짜의 절반(간격 ÷ 2)이 20% 안으로 통과한다 → 그 기록의 칸(그리고 cl·hh 를 주면 그 칸도)의 상태 기록 주기의 0.4~0.62 배면 참.
    같은 시 상태 기록만 본다(앞뒤 시간은 다른 계획일 수 있다 — 독립 검수) · 두 닻으로 잰 기록(fz.cm)은 의심하지 않는다 · 지운 것이 아니라 빌리지도, 칸을 믿는 근거로 삼지도 않는 것"""
    try:
        if r.get('src') == 'p' or (r.get('fz') or {}).get('cm'):
            return False
        c = float(r.get('ci') or r.get('cyc') or 0)
        if not c:
            return False
        for cl9, hh9 in {(cls_of(r['dow'], r['day']), int(r['from'][:2])), (cl, hh)}:
            if cl9 is None:
                continue
            ref = fz_pref(recs, cl9, hh9)
            if ref and (0.4 <= c / ref <= 0.62 or (0.15 <= c / ref < 0.4 and fz_redok(r, recs, cl9, hh9))):   # 절반쯤은 비율만 · 그보다 짧은 꼴(긴 녹색의 마지막 조각만 읽힘)은 적색까지 맞아야
                return True
        b9 = (r.get('fz') or {}).get('base')
        if r.get('src') == 'f' and b9 and not _deep:   # Fusion 닻은 길이·주기를 빌린 기록(fz.base)이 반주기 의심이면 같이 의심 — 상태 기록이 없는 칸(이수역 토 05시)에서도 빌린 89초가 닻으로 남았다
            for q in recs:
                if q.get('src') != 'f' and q.get('day', '') + ' ' + q.get('from', '') == b9 and abs(float(q.get('ci') or q.get('cyc') or 0) - c) < 1 and fz_half(q, recs, _deep=True):
                    return True
    except Exception:
        return False
    return False


FZ_GREEN = ('protected-Movement-Allowed', 'permissive-Movement-Allowed')
FZ_RED = ('stop-And-Remain', 'stop-Then-Proceed')


def fz_anchor(itst, row):
    """Fusion 한 줄(그 교차로가 보낸 지금 잔여 초 + 상태)에서 새 닻 — 기준 이동류 녹색이 켜진 실제 시각(a).
    같은 교차로의 줄인 기록(red/)에서 이동류마다 녹색 길이 g·자리 o 를 빌려
      녹색이면 녹색 시작 = 보낸 시각 + 남은 초 − g · 적색이면 다음 녹색 시작 = 보낸 시각 + 남은 초 → 닻 = 녹색 시작 − o
    두 이동류 이상이 ±3초 안으로 같은 닻을 가리킬 때만 쓴다(지금 도는 계획이 그 기록의 계획과 같다는 확인). 남은 초 단위 = 0.1초.
    (2026-10-14 4036 확인: 북 직진 녹색 37.1초 · 북 좌회전 적색 44.1초 · 서 좌회전 적색 63.1초 → 셋 다 같은 닻 ±0.1초)"""
    T = (row.get('trsmUtcTime') or 0) / 1000.0
    if not T or time.time() - T > 600:
        return None                                         # 10분 넘게 묵은 줄은 쓰지 않는다(교차로가 그 뒤로 안 보냈다 — 계획이 바뀌었을 수 있다 · 2026-10-14 게임 세션 권고)
    obs = {}
    for d in DIRS:
        for m in MVS:
            st, R = row.get('%s%ssgStatNm' % (d, m)), row.get('%s%ssgRmdrCs' % (d, m))
            if st and R is not None and 0 <= R < 36000:
                obs[(d, m)] = (st, R / 10.0)
    if len(obs) < 2:
        return None
    now = datetime.datetime.fromtimestamp(T + 9 * 3600, datetime.timezone.utc); dow = (now.weekday() + 1) % 7; day = now.strftime('%Y-%m-%d'); cl = cls_of(dow, day)
    cands, RR = [], []
    for f in glob.glob(os.path.join(RAW, 'red', '%s_*.json' % itst)):
        try:
            RR.append(json.load(open(f, encoding='utf-8')))
        except Exception:
            continue
    try:
        L9 = sorted((q for q in RR if q.get('src') != 'f' and cls_of(q['dow'], q['day']) == cl and int(q['from'][:2]) == now.hour), key=lambda q: (q['day'], q['to']))
        if L9 and L9[-1].get('var') and (now.replace(tzinfo=None) - datetime.datetime.strptime(L9[-1]['day'], '%Y-%m-%d')).days <= 21:
            return None                                     # (2026-11-14) 이 칸은 가장 새로 받은 실측이 가변(감응) — 빌린 길이로 초를 세면 틀린다
    except Exception:
        pass
    for r in RR:
        if r.get('var'):
            continue
        ci9 = plan_ci(r['cyc'], r['ci']) if r.get('ci') and r.get('cyc') else None
        if ci9 and abs(ci9 - r['cyc']) <= 2.5 and abs(ci9 - round(ci9)) <= 0.05 and not r.get('dq') and r.get('src') != 'f' and not fz_half(r, RR, cl, now.hour):   # build 가 닻으로 쓰는 기록만(주기가 계획과 맞고 정수 초 · 반주기 의심 — 제 칸 또는 지금 칸의 상태 기록의 절반쯤 — 빼고)
            r = dict(r, ci=ci9)
            h9 = abs(int(r['from'][:2]) - now.hour); h9 = min(h9, 24 - h9)
            same = (cls_of(r['dow'], r['day']) == cl, -h9)   # (2026-11-16) 같은 요일 갈래 → 시각이 가까운 기록 → 새 기록 차례. 전에는 같은 갈래면 시각 거리와 상관없이 새 기록이라 역사 API 가 못 닿는 시각대(11·12시)의 첫 줄이 새벽 03시 160초·저녁 19시 220초 길이를 번갈아 빌렸다(3251·23251 · 진짜 190). 두 닻으로 잰 194번 되감기 맞음 114 → 146 · 역사 기록이 나중에 온 198칸 156 → 166(독립 검수 — 같은 시 기록이 있는 칸은 그대로 맨 위). 두 닻 기록(cm)을 후보로 넣는 안(153)은 검수 결함(어림 길이가 표 없이 실측을 덮음 등)으로 뺐다
            cands.append((same, r['day'] + r['to'], r))
    for _, _, r in sorted(cands, key=lambda z: (z[0], z[1]), reverse=True)[:6]:
        ci = float(r['ci']); S = []
        for x in r['mv']:
            if x.get('g') is None or x.get('o') is None or abs(x['g'] + x['y'] + x['r'] - r['cyc']) > 3.5:
                continue
            o = obs.get((x['d'], x['m']))
            if not o:
                continue
            if o[0] in FZ_GREEN and o[1] <= x['g'] + 0.5:
                S.append(T + o[1] - x['g'] - x['o'])
            elif o[0] in FZ_RED and o[1] <= x['r'] + 0.5:
                S.append(T + o[1] - x['o'])
        if len(S) < 2:
            continue
        rel = [((v - S[0] + ci / 2) % ci) - ci / 2 for v in S]
        if max(rel) - min(rel) > 3.0:
            continue
        a = S[0] + sum(rel) / len(rel)
        a -= math.ceil((a - T) / ci) * ci                   # 보낸 시각 바로 앞의 녹색 시작으로
        hm = now.strftime('%H:%M')
        out = dict(r, day=day, dow=dow, **{'from': hm, 'to': hm}, rows=0, a=round(a, 1), end=round(T, 1), src='f',
                   fz={'t': round(T, 1), 'n': len(S), 'sd': round(max(rel) - min(rel), 1), 'base': r['day'] + ' ' + r['from']})
        out.pop('v', None); out.pop('x', None)
        return out
    return None


def fz_state(row, an):
    """그 닻의 기준 이동류(녹색 시작 자리 o = 0)만으로 본 그 줄의 상태와 닻 — ('g'|'r', 닻) · 모르면 (None, None).
    녹색 = 보낸 시각 + 남은 초 − 빌린 녹색 · 적색 = 보낸 시각 + 남은 초(다음 녹색 시작) − 빌린 주기.
    (fz_anchor 는 여러 이동류를 빌린 주기로 접어 평균을 내는데, 진짜 주기가 다르면 녹색·적색 이동류의 닻이 Δ 만큼 갈라져 평균이 반쯤 치우친다 — 주기를 잴 때는 기준 이동류만 쓴다)"""
    if not an or not row:
        return None, None
    T = (row.get('trsmUtcTime') or 0) / 1000.0; Cb = float(an.get('ci') or an['cyc'])
    G9, R9 = [], []
    for x in an.get('mv', []):
        if x.get('o') != 0 or x.get('g') is None:
            continue
        st, rm = row.get('%s%ssgStatNm' % (x['d'], x['m'])), row.get('%s%ssgRmdrCs' % (x['d'], x['m']))
        if rm is None or not (0 <= rm < 36000):
            continue
        if st in FZ_GREEN:
            G9.append(T + rm / 10.0 - x['g'])
        elif st in FZ_RED:
            R9.append(T + rm / 10.0 - Cb)
    if G9 and not R9:
        return 'g', sum(G9) / len(G9)
    if R9 and not G9:
        return 'r', sum(R9) / len(R9)
    return None, None


FZ_SETTLE = 15   # 정각 뒤 이 분(分)까지는 주기를 재지 않는다 — 계획이 바뀌는 동안은 주기·옵셋이 몇 주기에 걸쳐 옮겨 간다(3251 금 16:03~16:16 녹색 끝 간격 338·435초)


def fz_cycle(an1, b1, an2, b2):
    """(2026-11-12 형님 사당동우체국앞 동영상 — 방배경찰서(연등) 23251 평일 16시) Fusion 닻은 주기·녹색 길이를 다른 시각대 기록에서 빌린다.
    역사 API 가 못 닿는 시각대(6시간 묶음의 넷째~여섯째 시간)는 빌린 주기가 틀리면 계속 틀린다(빌린 211초 · 이웃 교차로 같은 시각 220초).
    같은 교차로를 한 주기쯤 뒤에 다시 읽은 두 닻의 간격으로 주기를 잰다 — 두 줄 모두 같은 상태(녹-녹 · 적-적)일 때만:
      녹색이면 닻 = 보낸 시각 + 남은 초 − 빌린 녹색 길이라 빌린 길이의 오차가 두 닻에 똑같이 들어가 간격에서 지워진다 · 적색이면 다음 녹색 시작 = 보낸 시각 + 남은 초라 오차가 없다.
    주기 C = 간격 ÷ k(빌린 주기에 가장 가까운 정수배 · 빌린 주기와 35% 넘게 다르면 버림) · 정수 초로.
    늘거나 준 몫(Δ = C − 빌린 주기)은 **주 녹색(기준 이동류 · 자리 0)이 가져간다고 본다(어림)** — 23251 기록들(주기 160~233)에서 주기 − 남북 직진 녹색이 46~50초로 거의 같았다:
      자리 0 이동류 = 녹색 +Δ · 그 밖 이동류·보행 = 자리 +Δ · 적색 +Δ · 닻 = 둘째 닻 − Δ(녹색 줄은 진짜 녹색이 Δ 길고 · 적색 줄은 앞 녹색을 빌린 주기만큼 물려 잡았으니 둘 다 Δ 늦다).
    돌려줌: 고친 기록(dict) · 'again'(상태가 달라 다시 읽을 것) · None(못 씀)"""
    (st1, x1), (st2, x2) = b1 or (None, None), b2 or (None, None)
    if not an1 or not an2:
        return None
    if st1 is None or st2 is None:
        return 'again'   # (독립 검수) 황색이거나 기준 이동류끼리 녹·적이 섞인 줄 — 버리지 않고 다시 읽는다
    hr = lambda t: datetime.datetime.fromtimestamp((t or 0) + 9 * 3600, datetime.timezone.utc).hour
    if hr(an1.get('end')) != hr(an2.get('end')):
        return None      # (독립 검수) 정시를 걸친 두 줄 — 서로 다른 계획일 수 있다
    mn = lambda t: datetime.datetime.fromtimestamp((t or 0) + 9 * 3600, datetime.timezone.utc).minute
    if mn(an1.get('end')) < FZ_SETTLE or mn(an2.get('end')) < FZ_SETTLE:
        return None      # (2026-11-13) 정각 뒤 FZ_SETTLE 분은 계획이 바뀌는 사이 — 23251 금 16시: 녹색 끝 16:08:53 → 16:12:09 = 196초로 「쟀지만」 그 줄(3251·1552·21552)은 16:34 뒤 220초로 돌았다
    if st1 != st2 or (an1.get('fz') or {}).get('base') != (an2.get('fz') or {}).get('base') or abs(float(an1.get('ci') or an1['cyc']) - float(an2.get('ci') or an2['cyc'])) > 0.05:
        return 'again'   # 상태가 다르거나 두 닻이 빌린 기록이 다르다(진짜 녹색이 더 길면 녹색 초반 줄은 그 기록으로 닻이 안 잡혀 다른 기록으로 넘어간다) — 다시 읽는다
    Cb = float(an2.get('ci') or an2['cyc']); d = x2 - x1
    k = int(round(d / Cb)) if Cb > 0 else 0
    if k < 1:
        return 'again'
    C = d / k
    if k >= 3 or abs(C - Cb) > 0.4 * Cb / k:
        return 'again'   # (2026-11-13 독립 검수) 간격이 길면 주기 후보(간격 ÷ k·k±1)가 서로 가까워 헷갈린다 — 빌린 220 · 진짜 190 · 간격 760(네 주기)이면 k=3 → 253초가 통과했다.
                         #  후보 사이 폭(빌린 주기 ÷ k)의 0.4 배 안일 때만 받고, 세 주기 넘게 벌어졌으면 간격을 줄여 다시 읽는다(둘째 줄을 첫 줄로 삼아 0.6주기 뒤)
    if abs(C - Cb) > 0.2 * Cb or C < 40:   # (독립 검수) 35% 면 진짜가 25% 넘게 길 때 k 를 3 으로 잘못 잡은 값이 통과한다 — 20%
        return None
    C = int(round(C)); D = C - Cb
    # (독립 검수) 주 녹색이 끝(녹+황)에서 늘어난다고 보므로 그 뒤에 켜지는 것만 자리를 옮긴다 — 주 녹색 도중에 켜지는 이동류·보행(65 보행 o=3 · 3993 동 직진 o=19 등)은 자리 그대로
    bend = max([x['g'] + (x.get('y') or 0) for x in an2['mv'] if x.get('o') == 0 and x.get('g') is not None] or [0])
    mv = []
    for x in an2['mv']:
        x = dict(x)
        if x.get('g') is not None and x.get('o') is not None:
            if x['o'] == 0:
                x['g'] = round(x['g'] + D, 1)
            elif x['o'] >= bend - 0.5:
                x['o'] = round(x['o'] + D, 1); x['r'] = round(x['r'] + D, 1)
            else:
                x['r'] = round(x['r'] + D, 1)
            if x['g'] <= 0 or x['r'] < 0 or x['o'] < 0 or x['o'] >= C:
                return None   # 짧아진 주기에서 음수 자리·적색이 생긴다 — 어림이 안 맞는 꼴이라 쓰지 않는다
        mv.append(x)
    pd = []
    for q in an2.get('pd') or []:
        q = dict(q)
        if q.get('g') is not None and q.get('o') is not None:
            if q['o'] >= bend - 0.5:
                q['o'] = round(q['o'] + D, 1)
            q['r'] = round(q['r'] + D, 1)
            if q['r'] < 0 or q['o'] < 0 or q['o'] >= C:
                return None
        pd.append(q)
    a = x2 - D   # 녹색 줄 = 보낸 시각 + 남은 초 − 빌린 녹색(진짜 녹색이 Δ 길다) · 적색 줄 = 다음 녹색 시작 − 빌린 주기(진짜 주기가 Δ 길다) — 둘 다 Δ 만큼 늦게 잡혀 있다
    fz = dict(an2.get('fz') or {}, cm={'c': C, 'from': Cb, 'gap': round(d, 1), 'k': k, 'st': st2, 't1': an1.get('end'), 't2': an2.get('end')})
    return dict(an2, cyc=float(C), ci=C, mv=mv, pd=pd, a=round(a, 1), fz=fz)


def fz_slot_ok(itst, now=None):
    """(2026-11-13) 그 교차로의 지금 (요일 갈래, 시) 칸을 믿을 수 있나 — 그 칸에서 받은 실측 기록(역사 API · src f 아님 · fz_anchor 가 빌리는 기록과 같은 조건)이 있거나,
    두 닻으로 주기를 잰 기록(fz.cm)이 14일 안에 있으면 참. 거짓이면 맨 앞 교차로(PRIO_IDS)를 그 시(時)에 한 번 따로 읽어 잰다
    (한 바퀴가 일고여덟 시간이라 맨 앞 교차로도 하루 서너 번만 읽혔다 — 형님 사당동우체국앞 평일 16시 칸이 채워질지는 운이었다)"""
    T = now or time.time()
    nk = datetime.datetime.fromtimestamp(T + 9 * 3600, datetime.timezone.utc); day = nk.strftime('%Y-%m-%d'); cl = cls_of((nk.weekday() + 1) % 7, day)
    RR = []
    for f in glob.glob(os.path.join(RAW, 'red', '%s_*.json' % itst)):
        try:
            RR.append(json.load(open(f, encoding='utf-8')))
        except Exception:
            continue
    SL = []
    for r in RR:
        try:
            if cls_of(r['dow'], r['day']) == cl and int(r['from'][:2]) == nk.hour and not fz_half(r, RR):
                SL.append(r)
        except Exception:
            continue
    for r in SL:
        try:
            if r.get('src') != 'f' and r.get('var'):
                if (nk.replace(tzinfo=None) - datetime.datetime.strptime(r['day'], '%Y-%m-%d')).days <= 21:
                    return True
                continue                                    # 21일 넘은 가변 기록은 칸을 믿는 근거도 아니다 — 다시 잰다                                 # (2026-11-14) 가변(감응) 칸 — 두 닻으로 잴 주기가 없다
            if r.get('src') != 'f':
                ci9 = plan_ci(r['cyc'], r['ci']) if r.get('ci') and r.get('cyc') else None
                if ci9 and abs(ci9 - r['cyc']) <= 2.5 and abs(ci9 - round(ci9)) <= 0.05 and not r.get('dq'):
                    if r.get('src') == 'p' or sum(1 for x in r.get('mv') or [] if x.get('g') is not None) >= 3:
                        return True
                    # (2026-11-14) 읽힌 이동류가 둘 이하인 잔여시간 기록(이수역 21552 은 늘 동·서 직진 둘뿐 — 두 이동류가 같은 현시라 서로 확인이 안 된다)은
                    #  다른 날 같은 칸 기록이나 상태·두 닻 기록과 주기가 맞을(±5%) 때만 믿는다 — 토 21시 143초는 10-17 하루치뿐이었고 이웃 사당·방배 줄은 그 시각 180~200초
                    if any(q is not r and not q.get('var') and q.get('day') != r['day'] and abs(float(q.get('ci') or q.get('cyc') or 0) - ci9) <= 0.05 * ci9 and (q.get('src') != 'f' or (q.get('fz') or {}).get('cm')) for q in SL):
                        return True
            elif (r.get('fz') or {}).get('cm'):
                d9 = (nk.replace(tzinfo=None) - datetime.datetime.strptime(r['day'], '%Y-%m-%d')).days
                if 0 <= d9 <= 14:
                    return True
        except Exception:
            continue
    return False


# ── 실시간 한 줄로 신호 길이 직접 재기(2026-12-31 · 셈은 fzlen.py) ─────────────────────────────
#   잰 기록은 늘 ../07_API키/out/tdata/fzlen/ 에 남긴다. 지도에 쓰는 red/ 에는 **집 PC 시험(fzcheck)을 통과한 뒤에만**(fzlen_ok.json) 넣는다 — 틀린 신호값은 사고라, 옛 실측과 95% 넘게 맞는 것을 먼저 본다
ME_DIR = os.path.join(RAW, 'fzlen')
ME_OK = os.path.join(RAW, 'fzlen_ok.json')
ME_MAX = 2          # 한꺼번에 재는 교차로 수
ME_PASS = 95.0      # 시험 통과선(%) — 녹색 ±2초로 맞은 이동류


def me_prior(recs, cl, hh):
    """재려는 칸의 옛 실측에서 주기와 황색을 — 같은 요일 갈래·가까운 시각의 상태 기록(src p) 먼저. (주기 또는 None, {(방위, 이동류): 황색}, 그 기록)"""
    best = None
    for r in recs or []:
        if not r.get('ci') or r.get('var') or r.get('src') == 'f' or abs(float(r['ci']) - r['cyc']) > 2.5:
            continue
        h9 = abs(int(r['from'][:2]) - hh); h9 = min(h9, 24 - h9)
        k = (cls_of(r['dow'], r['day']) == cl, r.get('src') == 'p', -h9, r['day'])
        if best is None or k > best[0]:
            best = (k, r)
    if not best:
        return None, {}, None
    r = best[1]
    get = lambda m: (m['d'], m['m'], m.get('y')) if isinstance(m, dict) else (m[0], m[1], m[3])
    return float(r['ci']), {(d, m): y for d, m, y in map(get, r['mv']) if y is not None}, r


def me_record(itst, sol, rows):
    """잰 결과 → 상태 기록(reduce_phase)과 같은 꼴 · src p(색은 상태 값 그대로) · rt = 실시간으로 잰 표시"""
    T = sorted((x.get('trsmUtcTime') or 0) / 1000.0 for x in rows); C = sol['C']
    kst = lambda t: datetime.datetime.fromtimestamp(t + 9 * 3600, datetime.timezone.utc)
    ref = max(sol['mv'], key=lambda k: (sol['mv'][k]['g'], -DIRS.index(k[0]))); S0 = sol['mv'][ref]['S']
    a = S0 - math.ceil((S0 - T[-1]) / float(C)) * C      # 마지막 줄 바로 앞의 기준 이동류 녹색 시작
    mv = [{'d': d, 'm': m, 'g': v['g'], 'y': v['y'], 'r': v['r'], 'o': int(round((v['S'] - S0) % C)) % C, 'n': v['n']} for (d, m), v in sol['mv'].items()] + [{'d': d, 'm': m, 'n': 0} for d, m in sol['unread']]
    mv.sort(key=lambda x: (DIRS.index(x['d']), MVS.index(x['m'])))
    seen = sorted({d for x in rows for d in DIRS if x.get(d + 'PdsgStatNm')}, key=DIRS.index)
    return {'id': str(itst), 'day': kst(T[0]).strftime('%Y-%m-%d'), 'dow': (kst(T[0]).weekday() + 1) % 7, 'from': kst(T[0]).strftime('%H:%M'), 'to': kst(T[-1]).strftime('%H:%M'), 'rows': len(rows),
            'cyc': float(C), 'mv': mv, 'ped': [{'d': d, 'seg': [], 'n': 0} for d in seen], 'pd': [], 'a': round(a, 1), 'ci': C, 'end': round(T[-1], 1), 'ncy': int((T[-1] - T[0]) // C), 'src': 'p',
            'rt': {'n': sol['n'], 'reps': sol['reps']}}


def me_reds(itst):
    """그 교차로의 실측 기록(red/) — 닻(src f)·감응·방위 이름이 틀린 것은 뺀다"""
    out = []
    for f in glob.glob(os.path.join(RAW, 'red', '%s_*.json' % itst)):
        try:
            q = json.load(open(f, encoding='utf-8'))
        except Exception:
            continue
        if q.get('src') != 'f' and not q.get('var') and q.get('cyc') and not q.get('dq'): out.append(q)
    return out


def me_fill(r, sol, rows):
    """(2027-01-02 소유자 「고친 판 만들기」) 녹색일 때 남은 초를 안 보내는 이동류(sol['mute'] · 이수역 1552 북 직진)를 **옛 실측**에서 채운다 — 채운 칸은 fl 1(지도는 「채움」이라 적는다) · 잰 것이 아니므로 맞는지 보는 셈에는 넣지 않는다.
    못 잰 것이 이것 말고도 있으면 채우지 않는다. 빌릴 기록의 조건 — 하나라도 어긋나면 비워 둔다(그러면 me_accept 가 지도에 안 넣는다):
      ① 주기 ±1초 ② 둘 다 읽은 이동류가 셋 이상이고 녹색이 모두 ±2초 · 자리(녹색 시작)가 모두 ±3초 ③ 이번에 읽은 줄의 그 이동류 색(녹·황·적)과 모두 맞고, 적색일 때 온 「다음 녹색까지」도 ±3초로 맞는 것이 있다"""
    un = {(m['d'], m['m']) for m in r['mv'] if m.get('g') is None}; mu = {tuple(k) for k in sol.get('mute') or []}
    if not un or un - mu: return r
    C = float(r['cyc']); S0 = r['a']; A = {(m['d'], m['m']): m for m in r['mv'] if m.get('g') is not None}; cl, hh = cls_of(r['dow'], r['day']), int(r['from'][:2])
    cd = lambda a, b: min((a - b) % C, (b - a) % C); hd = lambda q: min(abs(int(q['from'][:2]) - hh), 24 - abs(int(q['from'][:2]) - hh)); new = {}
    okm = lambda x, c: x.get('g') is not None and x.get('o') is not None and not x.get('fl') and abs(x['g'] + x['y'] + x['r'] - c) <= 3.5
    def colors_ok(k, o, g, y):
        near = False
        for x in rows:
            c = FL.color(x, k); T = (x.get('trsmUtcTime') or 0) / 1000.0; p = (T - S0 - o) % C
            if not c or not T: continue
            if min(cd(p, 0), cd(p, g), cd(p, g + y)) > 3 and c != ('g' if p < g else 'y' if p < g + y else 'r'): return False
            q = x.get('%s%ssgRmdrCs' % k)
            if c == 'r' and q is not None and FL.FLIP <= q / 10.0 <= FL.FAR: near = near or cd(p + q / 10.0, 0) <= 3
        return near
    for q in sorted(me_reds(r['id']), key=lambda q: (cls_of(q['dow'], q['day']) == cl, -hd(q), q['day'], q['to']), reverse=True):
        if abs(float(q.get('ci') or q['cyc']) - C) > 1: continue
        Q = {(x['d'], x['m']): x for x in q['mv'] if okm(x, q['cyc'])}; com = [k for k in A if k in Q]
        if len(com) < 3 or any(abs(A[k]['g'] - Q[k]['g']) > 2 for k in com): continue
        b = max(com, key=lambda k: A[k]['g']); sh = A[b]['o'] - Q[b]['o']
        if any(cd(Q[k]['o'] + sh, A[k]['o']) > 3 for k in com): continue
        for k in un - set(new):
            x = Q.get(k)
            if x and colors_ok(k, (x['o'] + sh) % C, x['g'], x['y']):
                new[k] = {'d': k[0], 'm': k[1], 'g': x['g'], 'y': x['y'], 'r': round(C - x['g'] - x['y'], 1), 'o': int(round((x['o'] + sh) % C)) % int(C), 'n': x.get('n', 0), 'fl': 1, 'fb': '%s %s' % (q['day'], q['from'])}
        if not un - set(new): break
    return dict(r, mv=[new.get((m['d'], m['m']), m) for m in r['mv']]) if new else r


def me_files(itst):
    """그 교차로를 실시간으로 잰 기록들(fzlen/) — 날짜 차례"""
    out = []
    for f in sorted(glob.glob(os.path.join(ME_DIR, '%s_*m.json' % itst))):
        try:
            out.append(json.load(open(f, encoding='utf-8')))
        except Exception:
            continue
    return out


def me_same(a, b, tol=2.0):
    """두 기록이 같은 신호 시간인가 — 주기 ±1초 · 둘 다 읽은 이동류의 녹색이 모두 ±tol 초(하나 이상) · 옛 기록에서 채운 칸(fl)은 세지 않는다"""
    A, B = ({(m['d'], m['m']): m['g'] for m in r['mv'] if m.get('g') is not None and not m.get('fl')} for r in (a, b)); com = set(A) & set(B)
    return bool(com) and abs(float(a.get('ci') or a['cyc']) - float(b.get('ci') or b['cyc'])) <= 1 and all(abs(A[k] - B[k]) <= tol for k in com)


def me_accept(r):
    """잰 기록을 지도 기록(red)에 넣어도 되나 — (넣나, 까닭). 지금 값보다 나빠지지 않게:
    ① 시험 통과 전이면 안 넣는다 ② 못 읽은 이동류가 있으면 안 넣는다(녹색일 때 남은 초를 안 보내는 이동류는 me_fill 이 옛 실측에서 채운다) ③ 같은 칸(요일 갈래·시)의 실측과 맞거나, 이 교차로에서 전에 실측한 신호 시간과 같으면(이동류 둘 이상) 넣고 — 잰 이동류가 모두 그런 옛 기록 어딘가에서 맞아야 한다,
    ④ 다르면(신호 시간이 바뀌었거나 잘못 쟀거나) 같은 칸을 **따로 한 번 더** 재서 두 번이 서로 맞을 때만 넣는다"""
    if not os.path.exists(ME_OK): return False, '시험 전'
    if any(m.get('g') is None for m in r['mv']): return False, '못 읽은 이동류 있음'
    slot = lambda q: (cls_of(q['dow'], q['day']), int(q['from'][:2])); old, sup = [], set(); A = {(m['d'], m['m']) for m in r['mv'] if not m.get('fl')}
    rd = lambda q: {(m['d'], m['m']) for m in q['mv'] if m.get('g') is not None and not m.get('fl')}
    # (2027-01-02) 맞춰 본 이동류가 **잰 것을 모두** 덮어야 한다 — 이수교차로(1625) 05:20 은 직진 둘이 옛 값과 5초씩 달랐는데, 그 둘을 못 읽은 옛 기록(북동·남만 있음)과 맞는다고 한 번 재고 들어갔다
    for q in me_reds(r['id']):
        if slot(q) == slot(r): old.append(q)
        if me_same(r, q) and len(rd(q) & A) >= 2: sup |= rd(q)
    last = max(old, key=lambda q: (q['day'], q['to'])) if old else None
    if last and me_same(r, last, 3.0) and A <= rd(last) | sup: return True, '옛 실측과 맞음'
    if sup and A <= sup: return True, '이 교차로의 다른 시각 실측과 같은 신호 시간'
    if any(me_same(r, q) for q in me_files(r['id']) if slot(q) == slot(r) and abs(q['end'] - r['end']) > 600 and r['end'] - q['end'] < 21 * 86400): return True, '두 번 재서 맞음'
    return False, '옛 실측과 달라 한 번 더 재야 함' if old else '견줄 실측이 없어 한 번 더 재야 함'


def me_age(recs, cl, hh, d0):
    """이 칸(요일 갈래·시)의 길이를 실제로 잰 기록(src p — 상태 이력이나 실시간으로 잰 것)이 며칠 묵었나 · 없으면 999. 주기만 잰 기록(src f — 길이는 옛 것을 빌림)은 치지 않는다"""
    D = [r['day'] for r in recs or [] if r.get('src') == 'p' and cls_of(r['dow'], r['day']) == cl and int(r['from'][:2]) == hh]
    return (d0 - datetime.datetime.strptime(max(D), '%Y-%m-%d')).days if D else 999


def me_first(ids, md, bad):
    """짚은 곳 가운데 먼저 잴 곳 — 마지막으로 재 본 때(잰 것·못 잰 것 모두)가 가장 오래된 곳 · 같으면 적힌 순서. md = {번호: [(요일 갈래, 시, 잰 때)…]} · bad = {번호: [못 잰 수, 못 잰 때]}"""
    return min(ids, key=lambda i: max([e for _, _, e in md.get(i) or []] + [(bad.get(i) or [0, 0])[1]]))


def me_save(itst, sol, rows):
    """잰 기록을 남긴다. 돌려줌: (지도에 쓰는 기록(red)에도 넣었나, 까닭)"""
    r = me_fill(me_record(itst, sol, rows), sol, rows); os.makedirs(ME_DIR, exist_ok=True); yes, why = me_accept(r)
    nm = '%s_%sm.json' % (itst, datetime.datetime.fromtimestamp(r['end'] + 9 * 3600, datetime.timezone.utc).strftime('%Y%m%d_%H%M%S'))
    atomic_write(os.path.join(ME_DIR, nm), json.dumps(r, ensure_ascii=False))
    if yes: atomic_write(os.path.join(RAW, 'red', nm), json.dumps(r, ensure_ascii=False))
    fl = [m['d'] + m['m'] for m in r['mv'] if m.get('fl')]
    return yes, why + (' · 옛 실측에서 채움 ' + ' '.join(fl) if fl else '')


class Meter:
    """재는 중인 교차로들 — fusion 고리와 fzcheck 가 같이 쓴다. 언제 다시 읽을지(due)만 정하고 부르기는 부르는 쪽이 한다"""
    def __init__(self):
        self.J, self.bad, self.why = {}, {}, {}            # why = 못 잰 까닭(부르는 쪽이 적는다)

    def start(self, i, c0, yb, now, hard=False):
        self.J[i] = {'rows': [], 'n': 0, 'due': now, 'c0': c0, 'yb': yb, 't0': now, 'sol': None, 'hard': hard, 'dup': 0, 'old': 0, 'unk': 0, 'run': 0, 'late': []}

    def due(self, now):
        hr = lambda t: int((t + 9 * 3600) // 3600)
        for i in [i for i, v in self.J.items() if hr(v['t0']) != hr(max(now, v['due'])) or now > v['due'] + 300]:
            self.fail(i, now, '정시를 넘김' if hr(self.J[i]['t0']) != hr(max(now, self.J[i]['due'])) else '차례가 늦음')                             # 정시를 넘기면 다른 계획일 수 있다 · 너무 늦어졌다 — 버린다
        return sorted((i for i, v in self.J.items() if v['due'] <= now), key=lambda i: self.J[i]['due'])

    def next(self):
        return min((v['due'] for v in self.J.values()), default=None)

    def fail(self, i, now, why=''):
        v = self.J.pop(i, None); b = self.bad.get(i) or [0, 0]; self.bad[i] = [b[0] + 1, now]
        if v:   # (2027-01-01) 못 잰 때 기록이 한 줄도 없어 까닭을 알 수 없었다 — 부른 수·새 줄·같은 줄·묵은 줄·본 것을 남긴다
            s = v['sol']; self.why[i] = '%s · 부름 %d · 새 줄 %d · 같은 줄 %d · 묵은 줄 %d · 모름 줄 %d · 늦음 %.1f초 · %d초 동안 · 옛 주기 %s · %s' % (why, v['n'], len(v['rows']), v['dup'], v['old'], v['unk'], statistics.median(v['late'] or [0]), now - v['t0'], v['c0'], '주기 %s · 못 읽은 이동류 %d · 되풀이 %d' % (s['C'], len(s['unread']), s['reps']) if s else '주기를 못 찾음')

    def rested(self, i, now):
        b = self.bad.get(i)
        return not b or now - b[1] > (3600 if b[0] < 3 else 7 * 86400)

    def feed(self, i, row, now):
        """읽은 한 줄(없으면 None)을 넣는다. 돌려줌: 다 쟀으면 (결과, 줄들) · 아니면 None"""
        v = self.J.get(i)
        if not v:
            return None
        v['n'] += 1; T = ((row or {}).get('trsmUtcTime') or 0) / 1000.0; new = False
        if T and abs(now - T) < 120 and not FL.obs(row): v['unk'] += 1; v['run'] += 1   # 줄은 왔는데 남은 초가 모두 「모름」(3600초) — 사당역 65 가 12:20~12:23 여덟 번 내리 그랬다
        elif T and abs(now - T) < 120:
            v['run'] = 0; v['late'].append(now - T); new = not v['rows'] or T - (v['rows'][-1].get('trsmUtcTime') or 0) / 1000.0 > 1
            if new: v['rows'].append(row)
            else: v['dup'] += 1                           # 아까 그 줄이 또 왔다(장비가 아직 새로 안 보냄)
        else: v['old'] += 1
        v['sol'] = FL.solve(v['rows'], v['c0'], v['yb'])
        if v['sol'] and v['sol']['done']:
            self.J.pop(i); self.bad.pop(i, None); return v['sol'], v['rows']
        if len(v['rows']) >= FL.MAXN or v['n'] >= FL.MAXN + 5 or v['run'] >= 4 or (v['n'] >= 3 and not v['rows']):   # 모름이 네 번 이어지면 그만둔다 · 같은 줄·묵은 줄은 셈에 넣지 않는다(다섯 번까지) — 2027-01-01 사당역 65 는 30초마다 일곱 번을 연달아 읽다 끝났다
            s = v['sol']; self.fail(i, now, '남은 초가 모름으로 이어짐' if v['run'] >= 4 else '줄을 다 읽고도 못 가림' if v['rows'] else '새 줄이 안 옴')
            if s and s['reps'] >= FL.REPS:
                self.why.pop(i, None); return s, v['rows']                       # 몇 이동류는 못 읽었지만 주기는 두 번 넘게 확인됐다 — 읽은 것만 쓴다
            return None
        v['due'] = max(FL.next_due(v['rows'], v['c0'], v['sol'], min(20.0, statistics.median(v['late'] or [0]))) or now + 60, now + (FL.MINGAP * 0.6 if new else 60))
        return None


def fz_had():
    """앞 시험(fzlen/check_*.jsonl)에서 이미 잰 교차로 번호"""
    S = set()
    for f in glob.glob(os.path.join(ME_DIR, 'check_*.jsonl')):
        for ln in open(f, encoding='utf-8'):
            try:
                S.add(json.loads(ln)['id'])
            except Exception:
                continue
    return S


def fzcheck(want=30):
    """(집 PC 시험) 실시간으로 잰 신호 길이를 **같은 요일 갈래·같은 시(時)의 옛 상태 기록**과 견준다 — 통과하면 fzlen_ok.json 을 남겨 그때부터 지도 기록에 넣는다.
    부르는 수 = 교차로마다 대여섯 번(30곳이면 200번 안팎) · 열쇠마다 하루 999 안에서만 · 수집기가 도는 동안 같이 돌려도 된다(장부를 같이 쓴다)"""
    P = KeyPool('fusion', gap=30); M = Meter(); its = json.load(open(os.path.join(ROOT, 'data', 'sigdir-seoul.json'), encoding='utf-8'))['its']; done, tried, ncall = [], set(), 0; t0 = time.time()
    os.makedirs(ME_DIR, exist_ok=True); logf = os.path.join(ME_DIR, 'check_%s.jsonl' % datetime.datetime.now().strftime('%Y%m%d_%H%M'))
    had = fz_had()                                         # 앞 시험에서 이미 잰 곳 — 뒤로 미룬다(fzeval 이 앞 시험과 합쳐 가리므로 새 곳을 재야 수가 는다)
    settled = lambda r: r['to'][:2] != r['from'][:2] or int(r['to'][3:5]) >= FZ_SETTLE   # 정각 뒤 FZ_SETTLE 분 안에서만 받은 옛 기록은 계획이 바뀌는 동안의 주기일 수 있다(2026-12-31 4044·3038) — 버리지 않고 뒤로 미룬다
    def refs(now):
        k9 = datetime.datetime.fromtimestamp(now + 9 * 3600, datetime.timezone.utc); cl = cls_of((k9.weekday() + 1) % 7, k9.strftime('%Y-%m-%d')); out = []
        for i, rs in its.items():
            L = [r for r in rs if r.get('src') == 'p' and not r.get('rt') and r.get('ci') and cls_of(r['dow'], r['day']) == cl and int(r['from'][:2]) == k9.hour]
            if L and i not in tried and i not in M.J:
                r = max(L, key=lambda r: (settled(r), r['day'])); out.append((i not in had, settled(r), r['day'], i, r))
        out.sort(key=lambda z: z[:4], reverse=True); return out
    P.refresh()
    while len(done) < want and time.time() - t0 < 4 * 3600 and len(tried) < 4 * want:
        now = time.time(); mm = int(now % 3600 // 60)
        if len(M.J) < 3 and FZ_SETTLE <= mm <= 50:
            R9 = refs(now)
            if R9:
                *_, i, r = R9[0]; tried.add(i); c0, yb, _ = me_prior([r], cls_of(r['dow'], r['day']), int(r['from'][:2])); M.start(i, c0, yb, now); M.J[i]['ref'] = r
        q = M.due(now)
        if not q:
            nx = M.next(); time.sleep(min(20, max(1, (nx or now + 20) - now))); continue
        i = q[0]; ref = M.J[i]['ref']; kl, w = P.pick()
        if P.capped(kl):
            print('오늘 몫을 다 썼다 — 여기까지'); break
        if w > 0: time.sleep(w)
        P.mark(kl); ncall += 1; c, b = fz_get(i, kl); P.note(kl, c, b)
        try:
            row = json.loads(b)[0] if c == 200 else None
        except Exception:
            row = None
        x = M.feed(i, row, time.time())
        if x:
            s, rows = x; rec = me_record(i, s, rows); me_save(i, s, rows)
            old = {(m[0], m[1]): m for m in ref['mv'] if m[2] is not None}; new = {(m['d'], m['m']): m for m in rec['mv'] if m.get('g') is not None}
            D = [round(new[k]['g'] - old[k][2], 1) for k in new if k in old]
            done.append({'id': i, 'ref': ref['day'] + ' ' + ref['from'], 'c_old': ref['ci'], 'c_new': rec['ci'], 'dg': D, 'n': s['n']})
            open(logf, 'a', encoding='utf-8').write(json.dumps(dict(done[-1], rows=rows), ensure_ascii=False) + '\n')
            print(i, '옛', done[-1]['ref'], '주기', ref['ci'], '→', rec['ci'], '녹색 차이', D, '읽은 줄', s['n'], flush=True)
    return fzjudge(done, len(tried), ncall)


def fzjudge(done, tried=None, ncall=None, changed=()):
    """잰 것들로 통과를 가린다. changed = **T-GIS 현시도로 신호 시간이 바뀐 것을 확인한** 교차로 번호 — 옛 실측이 정답이 아니므로 셈에서 뺀다(확인 없이 넣지 않는다)"""
    use = [d for d in done if d['id'] not in changed]; same = [d for d in use if abs(d['c_old'] - d['c_new']) <= 1]; D = [abs(v) for d in same for v in d['dg']]
    ok = 100.0 * sum(v <= 2 for v in D) / len(D) if D else 0.0; passed = len(same) >= 20 and len(D) >= 50 and ok >= ME_PASS
    res = {'at': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'), 'tried': tried, 'measured': len(done), 'tgis_changed': sorted(d['id'] for d in done if d['id'] in changed), 'same_cycle': len(same), 'moves': len(D), 'within2': round(ok, 1), 'median': statistics.median(D) if D else None, 'max': max(D) if D else None, 'calls': ncall, 'pass': passed}
    odd = [d for d in use if abs(d['c_old'] - d['c_new']) > 1 or any(abs(v) > 2 for v in d['dg'])]
    if odd: print('옛 실측과 다른 곳(T-GIS 현시도로 바뀐 것인지 볼 곳):', ' · '.join('%s(옛 %s · 주기 %s→%s · 녹색 차이 %s)' % (d['id'], d['ref'], d['c_old'], d['c_new'], d['dg']) for d in odd))
    print('── 합: 불러 본 교차로 %(tried)s · 잰 것 %(measured)d · T-GIS 로 바뀐 것을 확인해 뺀 곳 ' % res + str(len(res['tgis_changed'])) + ' · 옛 기록과 주기가 같은 것 %(same_cycle)d · 견준 이동류 %(moves)d · 녹색 ±2초 %(within2)s%% · 가운데 차이 %(median)s초 · 가장 큰 차이 %(max)s초 · 부른 횟수 %(calls)s' % res)
    if passed:
        atomic_write(ME_OK, json.dumps(res, ensure_ascii=False)); print('통과 — 이제부터 잰 길이를 지도 기록에 넣는다(fzlen_ok.json · 지우면 다시 멈춘다)')
    else:
        print('통과 못 함(교차로 20 · 이동류 50 · %d%% 이상이어야) — 잰 길이는 따로 두고 지도에는 넣지 않는다' % ME_PASS)
    return res


def fzeval(changed=()):
    """(통신 없음) 지금까지 한 시험 기록(fzlen/check_*.jsonl)을 모아 다시 가린다 — 같은 교차로는 가장 나중 것 하나.
    시험이 시간 끝에 걸려 모자라면 fzcheck 를 이어 돌린 뒤 이것으로 합친다"""
    L = {}
    for f in sorted(glob.glob(os.path.join(ME_DIR, 'check_*.jsonl'))):
        for ln in open(f, encoding='utf-8'):
            try:
                d = json.loads(ln); L[d['id']] = d
            except Exception:
                continue
    return fzjudge(list(L.values()), changed=set(changed))


def fzreplay(old=None):
    """(통신 없음) 셈(fzlen.solve)을 고친 뒤 앞 시험의 실제 줄(check_*.jsonl 의 rows)을 새 셈으로 다시 풀어 옛 실측과 견준다 — 통과선은 시험과 같다. fzlen_ok.json 은 건드리지 않는다.
    못 푼 것이 있거나 통과 못 하면 새 셈으로 수집기를 켜지 않는다.
    old = 견줄 판(sigdir-seoul.json) — 지도에는 (요일 갈래, 주기)마다 나중 것 한 장만 남아 시험 때의 옛 기록이 곧 바뀐다. 2026-12-31 시험은 커밋 7df514558 의 것"""
    its = json.load(open(old or os.path.join(ROOT, 'data', 'sigdir-seoul.json'), encoding='utf-8'))['its']; L = {}; done, no, gone = [], [], []
    for f in sorted(glob.glob(os.path.join(ME_DIR, 'check_*.jsonl'))):
        for ln in open(f, encoding='utf-8'):
            try:
                d = json.loads(ln); L[d['id']] = d
            except Exception:
                continue
    for i, d in L.items():
        ref = next((r for r in its.get(i, []) if r.get('src') == 'p' and not r.get('rt') and '%s %s' % (r['day'], r['from']) == d['ref']), None)
        if not ref: gone.append(i); continue
        c0, yb, _ = me_prior([ref], cls_of(ref['dow'], ref['day']), int(ref['from'][:2])); s = FL.solve(d['rows'], c0, yb)
        if not s: no.append(i); continue
        old = {(m[0], m[1]): m for m in ref['mv'] if m[2] is not None}
        done.append({'id': i, 'ref': d['ref'], 'c_old': ref['ci'], 'c_new': s['C'], 'dg': [round(v['g'] - old[k][2], 1) for k, v in s['mv'].items() if k in old], 'n': s['n']})
    use = [d for d in done if abs(d['c_old'] - d['c_new']) <= 1]; D = [abs(v) for d in use for v in d['dg']]; ok = 100.0 * sum(v <= 2 for v in D) / len(D) if D else 0.0
    for d in done:
        if abs(d['c_old'] - d['c_new']) > 1 or any(abs(v) > 2 for v in d['dg']): print('다른 곳', d)
    print('── 다시 풀기: 시험 줄 %d곳 · 푼 것 %d · 못 푼 것 %s · 견줄 기록이 없어진 것 %s · 주기가 같은 것 %d · 이동류 %d · 녹색 ±2초 %.1f%% → %s' % (len(L), len(done), no, gone, len(use), len(D), ok, '통과' if len(use) >= 20 and len(D) >= 50 and ok >= ME_PASS else '통과 못 함'))


def fz_get(itst, kl):
    u = BASEF + '?apikey=' + keyval(kl) + '&pageNo=1&numOfRows=10&itstId=%s' % itst
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60); return r.status, r.read().decode('utf-8', 'ignore')
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8', 'ignore')
    except Exception as e:
        return 0, str(e)


def fusion(sample=False, ids=None):
    """지금 한 줄(FusionCurrentInfo) 수집 — 교차로(itstId)마다 최신 잔여 초 + 방향별 상태 이름. 원자료는 섞지 않고
    ../07_API키/out/tdata/fusion/<날짜>.jsonl.gz 에 교차로 한 번 = 한 줄({at, id, key, rows}) · sigdir 에는 넣지 않는다.
    ⚠ 2026-10-14 실측: sggCd 는 어느 꼴(11650 · 650 · 1165000000 · 「서초구」)로도 200 에 빈 배열 — 구 단위로는 안 온다 · itstId 하나씩만 온다(여러 번호를 쉼표로 이어도 빈 배열)
       교차로마다 「그 교차로가 마지막으로 보낸 한 줄」이라 오래된 것도 온다(4039 는 50분 전 값) — trsmTm 을 꼭 같이 본다 · 하루 호출 한도는 아직 모른다
    --sample = 4036 한 줄을 받아 CurrentInfo 와 칸을 견준 표를 찍고 멈춘다(2026-10-14 지시 — 보고 뒤 상시 수집)."""
    def fz_step():
        """남은 Fusion 몫(열쇠마다 KEYCAP − 오늘 쓴 수 − 역사 훑기 남길 몫)을 오늘 남은 시간에 고르게 — 두 열쇠면 약 2배로 촘촘"""
        # (2026-10-15) 시각대 무게 — T-Data 역사 자료는 6시간 묶음(01·07·13·19시 시작)의 첫 두 시간에만 서버 순서 뒤쪽(서초 1,668번째~)까지 나오고
        #  셋째 시간부터 끝이 짧아진다(넷째 시간 700~1,300번째에서 끊김 · sweep_hist 10-13~15 실측) → 서초의 그 시각대 칸은 Fusion 만 메운다.
        #  그래서 묶음 셋째~여섯째 시간은 무게 2 · 첫 두 시간은 0.5 로 남은 몫을 나눈다(하루 합 한도는 그대로)
        wt = lambda h: 1.0 if is_ended('timing') and is_ended('phase') else 0.5 if (h - 1) % 6 < 2 else 2.0   # (2026-12-31) 역사 API 가 끝났으면 시각대를 가리지 않고 고르게
        sod = (time.time() + 9 * 3600) % 86400; h0 = int(sod // 3600)
        W = (3600 - sod % 3600) * wt(h0) + sum(3600 * wt(h) for h in range(h0 + 1, 24))
        dn9 = lambda k: P.st[k].get('dn', 0) if P.st[k].get('dd') == P.today() else 0
        room = sum(max(0, min(KEYCAP - kd_get(k) - hist_reserve(), DAYCAP - dn9(k))) for k in P.order if P.st[k]['state'] == 'alive')   # (2026-12-31) 짝마다의 상한(DAYCAP)도 같이 본다
        return max(30.0, W / max(1, room) / wt(h0))
    step = 30.0                                                 # 첫 값 — 풀(P)이 생긴 뒤 부를 때마다 fz_step() 으로 다시 셈
    P = KeyPool('fusion', gap=30); out = os.path.join(RAW, 'fusion'); os.makedirs(out, exist_ok=True)
    get = fz_get
    if sample:
        kl, w = P.pick(); P.mark(kl); c, b = get('4036', kl); P.note(kl, c, b)
        print('itstId 4036 · 열쇠', kl, '· HTTP', c, mask(b[:200]) if c != 200 else '')
        J = json.loads(b) if c == 200 else []
        if not J:
            print('빈 응답 — 멈춘다'); return
        one = J[0]; cf = os.path.join(RAW, 'probe_v2xSignalPhaseTimingCurrentInfo_KEY2.json')
        cur = (json.load(open(cf, encoding='utf-8')) or [{}])[0] if os.path.exists(cf) else {}
        fk, ck = set(one), set(cur)
        print('| | CurrentInfo | Fusion |'); print('|---|---|---|')
        print('| 칸 수 | %d | %d |' % (len(ck), len(fk))); print('| 공통 칸 | %d | %d |' % (len(ck & fk), len(ck & fk)))
        print('| 한쪽에만 | %s | 상태 이름(StatNm) %d칸 |' % (', '.join(sorted(ck - fk)) or '없음', len([x for x in fk - ck if x.endswith('StatNm')])))
        print('상태 이름 값', sorted(set(v for k2, v in one.items() if k2.endswith('StatNm') and v)), '· 보낸 시각', one.get('trsmTm'))
        return
    AXIS = ('반포대로', '서초대로', '강남대로', '남부순환로', '사평대로')   # 먼저 부르는 축(2026-10-14 게임 세션 권고 · 소유자 승인)
    try:
        FS = json.load(open(os.path.join(ROOT, 'data', 'fac-signal.json'), encoding='utf-8'))['spots']
    except Exception:
        FS = {}
    onaxis = lambda k: any(len(x) > 1 and x[1] in AXIS for x in FS.get(k, {}).get('in', []))
    RE = {}   # (2026-11-12) 주기를 재려고 다시 읽을 교차로 {번호: {due, an, st, n}} — fz_cycle
    PH = {}   # (2026-11-13) 맨 앞 교차로를 그 시(時)에 살폈나 {번호: [날짜시, 따로 읽었나]} — fz_slot_ok
    M = Meter(); LC, MD = {}, {}; W8 = {'ord': 0.0, 'day': '', 'm': 0, 'o': 0}; FA = {}   # (2026-12-31) 길이 재기 — 재는 중인 곳 · 다음 보통 호출 때와 오늘 나눠 쓴 수 · 닻이 안 잡힌 곳(빌린 길이가 안 맞음 = 신호 시간이 바뀌었을 수 있다)
    PF = {}   # 그 칸을 따로 읽고도 못 믿게 남은 횟수 {(번호, 요일 갈래, 시): [횟수, 마지막 때]} — 세 번이면 이레 쉰다(닻이 안 잡히거나 주기가 20% 넘게 달라 끝내 못 재는 칸을 매시 부르지 않게)
    while True:
        sd = json.load(open(os.path.join(ROOT, 'data', 'sigdir-seoul.json'), encoding='utf-8'))
        its = sd.get('its', {})
        # 대상 = 여섯 구(2026-10-14 소유자 「서초 강남 동작 관악 용산 · 송파까지」) 신호 교차로 전부(fac-signal · 908곳) — 기록이 없는 곳도 하루 한 번은 불러 「T-Data 에 아예 없는 곳」을 가린다(fusion_none.json)
        nf = os.path.join(RAW, 'fusion_none.json')
        try:
            NONE = json.load(open(nf, encoding='utf-8'))
        except Exception:
            NONE = {}
        tday = P.today(); pl = sd.get('pl', {}); nowk = datetime.datetime.fromtimestamp(time.time() + 9 * 3600, datetime.timezone.utc)
        ck = (cls_of((nowk.weekday() + 1) % 7, nowk.strftime('%Y-%m-%d')), nowk.hour)
        try:
            IDS = set(json.load(open(sorted(glob.glob(os.path.join(RAW, 'ids_*.json')))[-1], encoding='utf-8'))['ids'])   # 단계 판정은 T-Data 역사 목록에 있는 교차로로만(목록 밖은 원래 못 받는다)
        except Exception:
            IDS = set(FS)
        mem = [[k for k, v in FS.items() if v.get('gu') in G and k in IDS] for G in STAGE_GU]
        kst = open_stages(mem, its, pl)
        GU6 = [g for G in STAGE_GU[:kst] for g in G] if kst <= len(STAGE_GU) else sorted(set(v.get('gu') for v in FS.values() if v.get('gu')))   # 열린 단계의 구(다 차면 다음 단계 · 모두 차면 서울 전체)
        L = ids or [k for k, v in FS.items() if v.get('gu') in GU6 and NONE.get(k) != tday]
        haveci = lambda k: any(r.get('ci') for r in its.get(k, []))
        L = sorted(L, key=lambda k: (GU6.index(FS.get(k, {}).get('gu', '')) if FS.get(k, {}).get('gu') in GU6 else 9,
                                     0 if haveci(k) else 1,                                                     # 닻을 잡을 수 있는 곳(주기를 아는 곳) 먼저
                                     0 if not any(x[0] == ck[0] and x[1] == ck[1] for x in pl.get(k, [])) else 1,   # 지금 요일 갈래·시각대 칸이 빈 곳 먼저(96칸 채우기)
                                     0 if onaxis(k) else 1,
                                     max([r.get('a') or 0 for r in its.get(k, [])] or [0])))
        if not ids: L = [k for k in PRIO_IDS if NONE.get(k) != tday] + [k for k in L if k not in PRIO_IDS]   # 소유자가 짚은 교차로 먼저
        nok = nanc = 0
        def me_new(now):
            """새로 잴 교차로 하나 — ① 소유자가 짚은 곳 가운데 지금 칸을 못 믿거나 길이를 잰 지 14일이 넘은 곳 ② 닻이 안 잡힌 곳(빌린 길이가 안 맞는다) ③ 지금 칸의 실측이 가장 오래된 곳"""
            k9 = datetime.datetime.fromtimestamp(now + 9 * 3600, datetime.timezone.utc); cl9 = cls_of((k9.weekday() + 1) % 7, k9.strftime('%Y-%m-%d')); d0 = k9.replace(tzinfo=None)
            def free(i, re9=False):   # re9 = 주기를 재려고 다시 읽을 참이어도 길이를 잰다(길이 재기가 주기도 잰다 · seq 가 그 다시 읽기를 지운다)
                if i in M.J or (i in RE and not re9) or NONE.get(i) == tday or not M.rested(i, now) or now - LC.get(i, 0) < 60 or any(r.get('var') for r in its.get(i, [])): return False   # var = 감응(주기마다 길이가 다름) — 잴 수 없다
                q9 = MD.setdefault(i, [(cls_of(q['dow'], q['day']), int(q['from'][:2]), q['end']) for q in me_files(i)])
                n9 = [e for c, h, e in q9 if (c, h) == (cl9, k9.hour) and now - e < 21 * 86400]
                return not n9 or (len(n9) < 3 and now - max(n9) > 20 * 3600)   # 이 칸을 최근에 쟀으면 쉰다 — 두 번째·세 번째는 다른 날에(옛 실측과 다를 때 확인)
            def hard9():
                # (2027-01-02) 짚은 곳은 **주기만** 잰 칸도 잰다 — fz_slot_ok 는 주기를 14일 안에 쟀으면 믿는데 길이는 10월 것을 빌린 그대로라 이수역 1552 의 차례가 안 왔다(easy9 는 짚은 곳을 건너뛴다)
                #  순서는 **잰 지(못 잰 것도 친다) 가장 오래된 곳부터** — 적힌 순서대로면 시마다 사당역 65 가 먼저 걸려 12:16~22:42 에 여덟 번을 쓰고 이수교차로 1625 는 한 번도 못 쟀다
                F9 = [i for i in PRIO_IDS if free(i, True) and (me_age(its.get(i), cl9, k9.hour, d0) > 14 or not fz_slot_ok(i))]
                if F9: return me_first(F9, MD, M.bad)
                for i in [i for i, v in sorted(FA.items(), key=lambda z: -z[1]) if now - v < 3 * 3600]:
                    if free(i): FA.pop(i, None); return i
            def easy9():
                best = None
                for n9, i in enumerate(L):
                    if i in PRIO_IDS or not free(i): continue   # 짚은 곳은 앞 자리 몫
                    age = me_age(its.get(i), cl9, k9.hour, d0)
                    if age == 999 and not any(r.get('src') == 'p' for r in its.get(i, [])): continue   # 상태 이력이 한 번도 없던 곳은 뒤로(색이 안 오는 곳일 수 있다)
                    w9 = (age, -(M.bad.get(i) or [0])[0], -max([e for _, _, e in MD.get(i) or []] or [0]))   # 묵은 만큼 먼저 · 같으면 덜 실패한 곳, 잰 지 오래된 곳(한 곳만 시마다 되풀이하지 않게)
                    if age > 14 and (best is None or w9 > best[0]): best = (w9, i)
                return best[1] if best else None
            # (2027-01-01) 두 자리를 나눠 쓴다 — 한 자리는 짚은 곳·닻이 안 잡힌 곳(잘 안 재지는 곳이 많다) · 한 자리는 보통 교차로. 앞의 것이 두 자리를 다 차지해 12:15~12:48 에 셋을 재다 모두 못 재고 끝났다
            hard = not any(v.get('hard') for v in M.J.values())
            for h9 in (hard, not hard):
                i = hard9() if h9 else easy9()
                if i: return i, h9
            return None, False
        def mewhy():
            for i in list(M.why): print(datetime.datetime.now().strftime('%Y%m%d_%H%M%S'), '[길이] 못 잼', i, M.why.pop(i), flush=True)
        def hold():
            """보통 호출의 때(W8.ord)가 될 때까지 — 그 사이 때가 된 길이 재기를 먼저 부른다"""
            while True:
                now = time.time(); mm = int(now % 3600 // 60)
                if W8['day'] != P.today(): W8.update(day=P.today(), m=0, o=0)
                if not ids and len(M.J) < ME_MAX and FZ_SETTLE <= mm <= 48 and W8['m'] < (0.67 if os.path.exists(ME_OK) else 0.18) * W8['o'] + 6:   # 길이 재기 몫 — 시험 통과 전 하루 몫의 15% · 뒤 40%. 60% 를 쓰면 닻을 새로 잡는 교차로가 절반으로 준다(흉내 8시간 225 → 119곳)
                    i9, h9 = me_new(now)
                    if i9:
                        c0, yb, _ = me_prior(its.get(i9), cls_of(*(lambda z: ((z.weekday() + 1) % 7, z.strftime('%Y-%m-%d')))(datetime.datetime.fromtimestamp(now + 9 * 3600, datetime.timezone.utc))), int((now + 9 * 3600) % 86400 // 3600)); M.start(i9, c0 if not M.bad.get(i9) else None, yb, now, h9)
                q9 = M.due(now); mewhy()
                if q9:
                    yield q9[0]; continue
                if now >= W8['ord']: return
                time.sleep(max(1.0, min(W8['ord'], M.next() or W8['ord']) - now))
        def seq():
            for k9 in L:
                for d9 in [q for q, v in list(RE.items()) if v['due'] <= time.time()]:
                    v9 = RE.get(d9)
                    if not v9:
                        continue
                    if d9 in M.J:
                        RE.pop(d9, None); continue   # 길이를 재는 중 — 따로 다시 읽지 않는다
                    if v9.get('tries', 0) >= 3 or time.time() > v9['due'] + 3 * float(v9['an'].get('ci') or v9['an']['cyc']):
                        RE.pop(d9, None); continue   # (독립 검수) 다시 읽기가 응답 없음·묵은 줄·예외로 끝나도 항목이 남아 그 교차로만 계속 부르던 것 — 세 번 또는 기한 + 3주기에서 지운다
                    v9['tries'] = v9.get('tries', 0) + 1
                    yield from hold(); yield d9
                nk9 = datetime.datetime.fromtimestamp(time.time() + 9 * 3600, datetime.timezone.utc); hk9 = nk9.strftime('%Y%m%d%H')
                if not ids and nk9.minute >= FZ_SETTLE:   # 정각 뒤 FZ_SETTLE 분은 계획이 바뀌는 사이일 수 있어 재지 않는다(독립 검수 · 11-13 저녁 10 → 15분)
                    ck9 = cls_of((nk9.weekday() + 1) % 7, nk9.strftime('%Y-%m-%d'))
                    for p9 in PRIO_IDS:   # 시(時)마다 한 번 — 지금 칸을 못 믿는 맨 앞 교차로만 따로 읽는다(믿는 칸이면 부르지 않는다 · 한 시간에 많아야 교차로마다 한 번 + 다시 읽기)
                        if (PH.get(p9) or [''])[0] == hk9 or NONE.get(p9) == tday or p9 in M.J or time.time() - LC.get(p9, 0) < 60:
                            continue
                        if p9 in RE:
                            PH[p9] = [hk9, False]; continue   # 한 바퀴 차례에서 이미 읽어 다시 읽기를 걸어 둠 — 이 시(時)는 그것으로 한다(실패해도 같은 시에 또 걸지 않는다)
                        PH[p9] = [hk9, False]
                        f9 = PF.get((p9, ck9, nk9.hour))
                        if fz_slot_ok(p9):
                            PF.pop((p9, ck9, nk9.hour), None); continue
                        if f9 and f9[0] >= 3 and time.time() - f9[1] < 7 * 86400:
                            continue
                        PF[(p9, ck9, nk9.hour)] = [((f9[0] if f9 and f9[0] < 3 else 0) + 1), time.time()]
                        PH[p9][1] = True
                        yield from hold(); yield p9
                        break   # (독립 검수) 한 차례에 한 곳만 — 열 곳을 연달아 읽으면 다시 읽기(1.5주기 뒤)가 서너 주기 뒤로 밀려 주기를 잘못 잰다 · 나머지는 다음 차례에 이어서
                if k9 in PRIO_IDS and (PH.get(k9) or ['', False]) == [hk9, True]:
                    continue   # 방금 따로 읽었다 — 한 바퀴 차례에서 또 부르지 않는다
                yield from hold()
                if k9 not in M.J and (ids or time.time() - LC.get(k9, 0) > 120): yield k9   # 기다리는 사이 길이 재기에 들어간 곳은 건너뛴다
        for itst in seq():
            P.refresh(); kl, w = P.pick()
            if P.capped(kl):
                print(datetime.datetime.now().strftime('%Y%m%d_%H%M%S'), '[fusion] 오늘 몫을 다 씀(열쇠마다 %d · 역사 훑기 몫 남김) — %d분 쉰다' % (KEYCAP, w // 60), flush=True)
                time.sleep(max(w, 600)); break
            if w > 0:
                time.sleep(w)
            P.mark(kl); c, b = get(itst, kl); srv = P.note(kl, c, b); stamp = datetime.datetime.now().strftime('%Y%m%d_%H%M%S'); isme = itst in M.J; LC[itst] = time.time(); W8['m' if isme else 'o'] += 1
            if isme and c != 200: M.feed(itst, None, time.time())
            if c == 200:
                try:
                    J = json.loads(b)
                    if not J or not any(v is not None for x in J for k9, v in x.items() if k9.endswith('RmdrCs')):
                        # 빈 배열 = T-Data 에 한 줄도 없다 · 줄은 오는데 잔여 초가 모두 비었다 = 장비는 메시지를 보내지만 신호 값이 없다
                        #  (2026-10-14 인재개발원 3971·23971·33971 — 몇 분 전 보낸 줄인데 방향별 잔여가 전부 null · 역사 목록에도 없음) — 둘 다 그날은 다시 안 부른다
                        NONE[itst] = tday; json.dump(NONE, open(nf, 'w', encoding='utf-8'))
                        try:
                            WHY = json.load(open(nf.replace('.json', '_why.json'), encoding='utf-8'))
                        except Exception:
                            WHY = {}
                        WHY[itst] = [tday, '응답 없음' if not J else '줄은 오지만 잔여 초가 모두 비어 있음', str(J[0].get('trsmTm')) if J else '']
                        json.dump(WHY, open(nf.replace('.json', '_why.json'), 'w', encoding='utf-8'), ensure_ascii=False)
                    with gzip.open(os.path.join(out, stamp[:8] + '.jsonl.gz'), 'at', encoding='utf-8') as g:
                        g.write(json.dumps({'at': stamp, 'id': itst, 'key': kl, 'rows': J}, ensure_ascii=False) + chr(10))
                    nok += 1
                    if isme:
                        x9 = M.feed(itst, J[0] if J else None, time.time())
                        if x9: MD.pop(itst, None)
                        if x9: print(stamp, '[길이]', itst, '주기', x9[0]['C'], '· 이동류', len(x9[0]['mv']), '· 못 읽음', len(x9[0]['unread']), '· 읽은 줄', x9[0]['n'], '· %s(%s)' % ((lambda q: ('지도 기록에 넣음' if q[0] else '따로 둠', q[1]))(me_save(itst, *x9))), flush=True)
                    an = fz_anchor(itst, J[0]) if J else None
                    if J and not an and not isme and time.time() - (J[0].get('trsmUtcTime') or 0) / 1000.0 < 120 and any(r.get('src') == 'p' for r in its.get(itst, [])): FA[itst] = time.time()
                    st9 = fz_state(J[0], an) if an else (None, None)
                    if an and itst in RE and RE[itst]['due'] <= time.time():
                        # (2026-11-12) 다시 읽은 줄 — 두 닻으로 주기를 잰다(fz_cycle)
                        r9 = RE[itst]; cm9 = fz_cycle(r9['an'], r9['st'], an, st9)
                        if isinstance(cm9, dict):
                            an = cm9; RE.pop(itst, None)
                            print(stamp, '[fusion] 주기 잼', itst, '빌린 %s → %d초 · 간격 %.1f초 ÷ %d · %s' % (cm9['fz']['cm']['from'], cm9['ci'], cm9['fz']['cm']['gap'], cm9['fz']['cm']['k'], '녹-녹' if st9[0] == 'g' else '적-적'), flush=True)
                        elif cm9 == 'again' and r9['n'] < 2:
                            r9.update(due=time.time() + 0.6 * float(an.get('ci') or an['cyc']), n=r9['n'] + 1, an=an, st=st9)
                        else:
                            RE.pop(itst, None)
                    elif an and not isme and itst in PRIO_IDS and itst not in RE and st9[0]:
                        b9 = (an.get('fz') or {}).get('base') or ''
                        nh9 = datetime.datetime.fromtimestamp(an['end'] + 9 * 3600, datetime.timezone.utc)
                        try:
                            bd9 = datetime.datetime.strptime(b9, '%Y-%m-%d %H:%M')
                            same9 = int(b9[11:13]) == nh9.hour and cls_of((bd9.weekday() + 1) % 7, b9[:10]) == cls_of((nh9.weekday() + 1) % 7, nh9.strftime('%Y-%m-%d'))
                        except Exception:
                            same9 = False
                        if not same9 and nh9.minute >= FZ_SETTLE:   # 한 바퀴 차례로 읽은 것도 정각 뒤 FZ_SETTLE 분 안이면 다시 읽기를 걸지 않는다(그 뒤 시(時)별 확인이 맡는다)
                            RE[itst] = {'due': an['end'] + 1.5 * float(an.get('ci') or an['cyc']), 'an': an, 'st': st9, 'n': 0}   # 빌린 기록이 다른 시각대 — 1.5주기 뒤 다시 읽어 잰다
                    if an:
                        json.dump(an, open(os.path.join(RAW, 'red', '%s_%sf.json' % (itst, stamp)), 'w', encoding='utf-8'), ensure_ascii=False); nanc += 1
                except Exception as e:
                    print(stamp, '[fusion] 처리 실패', itst, str(e)[:80], flush=True)
            else:
                print(stamp, '[fusion]', itst, kl, 'HTTP', c, mask(b[:120]), flush=True)
                if srv:
                    time.sleep(srv)
            try:   # 2026-10-19 역사 API 가 서초에 못 닿는 시각대(10~12·16~18·22~00·04~06시)에는 sweep(t)이 500 이라 build 를 안 불러 Fusion 닻이 지도에 안 실렸다(10:35~10:52 made 00:27 그대로) — sigdir 이 12분 넘게 그대로면 여기서 굽고 올린다 · sweep 이 굽는 동안은 파일이 새로워 건너뛴다
                sp9 = os.path.join(ROOT, 'data', 'sigdir-seoul.json')
                if not sample and not ids and time.time() - os.path.getmtime(sp9) > 720:
                    build(); publish()
                    if is_ended('timing') and time.time() - W8.get('prune', 0) > 6 * 3600: W8['prune'] = time.time(); prune()   # 잔여 훑기가 하던 정리 — 그쪽이 쉬므로 여기서
            except Exception as e9:
                print(datetime.datetime.now().strftime('%Y%m%d_%H%M%S'), '[fusion] 굽기·올리기 실패', str(e9)[:80], flush=True)
            if not isme: W8['ord'] = time.time() + fz_step() * min(2.5, 1 + W8['m'] / float(max(1, W8['o'])))   # 길이 재기가 쓴 몫만큼 보통 호출을 띄운다 · 쉬는 것은 hold() 가 한다(그 사이 길이 재기를 끼운다)
        print(datetime.datetime.now().strftime('%Y%m%d_%H%M%S'), '[fusion] 한 바퀴 %d곳(축 %d) · 받음 %d · 새 닻 %d' % (len(L), sum(1 for k in L if onaxis(k)), nok, nanc), flush=True)



def pooltest():
    """풀 단위 시험(통신 없음) — 응답을 흉내 낸다"""
    global key2, is_ended, ended_mark
    is_ended = lambda *a, **k: False; ended_mark = lambda *a, **k: None   # (2026-12-31) 끝난 API 장부는 읽지도 쓰지도 않는다 — 여기서는 열쇠 풀만 본다
    P = KeyPool('timing'); P.st = {k: {'state': 'alive', 'next': 0.0, 'rest': 0.0, 'why': '', 'last': 0.0} for k in P.order}; P.f = os.devnull; ok = True
    if 'KEY2' not in P.order:
        print('둘째 열쇠가 keys.json 에 없어 시험을 건너뛴다'); return
    P.note('KEY2', 404); a = P.alive(); r1 = a == ['KEY1']; ok &= r1; print('① KEY2 404 → 살아 있는 열쇠', a, '맞음' if r1 else '틀림')
    k, w = P.pick(); r2 = k == 'KEY1'; ok &= r2; print('   그다음 고른 열쇠', k, '맞음' if r2 else '틀림')
    P.st['KEY2']['next'] = 0; P.probe = lambda kk: P.st[kk].update(state='alive'); P.refresh(); a = P.alive(); r3 = sorted(a) == ['KEY1', 'KEY2']; ok &= r3; print('② 30분 뒤 재확인 200 → 살아 있는 열쇠', a, '맞음' if r3 else '틀림')
    P.note('KEY1', 429, '{"retryAfterSeconds": 120}'); a = P.alive(); r4 = a == ['KEY2']; ok &= r4; print('③ KEY1 429 → 쉬는 동안 살아 있는 열쇠', a, '맞음' if r4 else '틀림')
    P.st['KEY1']['rest'] = 0; P.st['KEY1']['last'] = time.time(); P.st['KEY2']['last'] = time.time() - 400; k, w = P.pick(); r5 = k == 'KEY2' and w == 0; ok &= r5; print('④ 라운드로빈 — 오래 쉰 열쇠', k, '기다림', round(w), '맞음' if r5 else '틀림')
    print('간격(살아 있는 열쇠 2개)', P.gap(), '초')
    print('모두 맞음' if ok else '틀린 것이 있다')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == 'fetch':
        ids = a[1:]
        if ids and ids[0] == '--list':
            ids = [x.strip() for x in open(ids[1], encoding='utf-8') if x.strip() and not x.startswith('#')]
        fetch(ids)
    elif a and a[0] == 'build':
        build()
    elif a and a[0] == 'auto':
        auto()
    elif a and a[0] == 'sweep':
        pf = read_list(a[2]) if len(a) > 2 and a[1] == '--list' else None
        sweep(pf, a[a.index('--api') + 1] if '--api' in a and a[a.index('--api') + 1] in ('p', 'f') else 't', int(a[a.index('--cap') + 1]) if '--cap' in a else None)
    elif a and a[0] == 'fusion':
        fusion('--sample' in a, [x for x in a[1:] if x.isdigit()] or None)
    elif a and a[0] == 'fzcheck':
        fzcheck(int(a[1]) if len(a) > 1 else 30)
    elif a and a[0] == 'fzeval':
        fzeval([x for x in a[1:] if x.isdigit()])   # 번호 = T-GIS 현시도로 신호 시간이 바뀐 것을 확인한 교차로
    elif a and a[0] == 'fzreplay':
        fzreplay(a[1] if len(a) > 1 else None)
    elif a and a[0] == 'pooltest':
        pooltest()
    elif a and a[0] == 'testp':
        J = json.load(open(a[1], encoding='utf-8'))
        for i in sorted(set(str(x['itstId']) for x in J)):
            print(json.dumps(reduce_phase(i, J), ensure_ascii=False))
    elif a and a[0] == 'test':
        J = json.load(open(a[1], encoding='utf-8'))
        for i in sorted(set(str(x['itstId']) for x in J)):
            print(json.dumps(reduce_one(i, J), ensure_ascii=False))
    else:
        print(__doc__ or 'fetch <번호…> | build')
