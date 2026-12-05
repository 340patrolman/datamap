# -*- coding: utf-8 -*-
# 데이터 압축지도 — 🚦 점멸 표시가 빠진 현시도 찾기. 점멸 표시가 없는 부모 교차로의 참고란을 잘라 키워 다시 글자 인식하고,
#   「점멸」(깨져 읽힌 꼴 포함)이 있는 장의 목록을 낸다. 판정은 하지 않는다 — 취소선·해제는 원본 그림으로 본다.
#   새 구역을 구울 때마다 돌린다(2026-12-05 처음 돌려 빠진 곳 18자리를 찾음).
#   py -3.12 -X utf8 tools/signal/tgis-blink-scan.py <일할 폴더> [앞 판 sig-tgis-plan.json — 그 뒤에 새로 실은 곳만]     (그림·결과는 일할 폴더에만 — 공개 저장소에 두지 않는다)
import json, glob, os, re, sys, subprocess
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
K = os.path.join(os.path.dirname(ROOT), '07_API키', '신호앱', 'tgis_read')
PS = os.path.join(ROOT, 'tools', 'signal', 'tgis-ocr.ps1')
GM = r'[검겸경점침][별열멸멷검쟁긜긍렬]'


def crop(x, out):
    L = sorted(p for p in glob.glob(os.path.join(K, 'png_sb', 'tg%d_%s_*.png' % (x['c'], x['filed']))) if re.search(r'_[0-9]+[.]png$', p))
    if not L: return False
    base = os.path.basename(L[-1])[:-4]
    im = Image.open(L[-1]).convert('L'); W, H = im.size; box = None
    for f in glob.glob(os.path.join(K, 'raw', base + '.ko.s*.json')):
        j = json.load(open(f, encoding='utf-8')); j = j[0] if isinstance(j, list) else j
        sc = j['w'] / W
        hit = [q for q in j['words'] if q[0].startswith('참고') or q[0].startswith('(참고')]
        if hit:
            q = max(hit, key=lambda z: z[2]); box = (q[1] / sc, q[2] / sc); break
    if box:
        x0, y0 = max(0, box[0] - W * 0.02), max(0, box[1] - H * 0.01)
        cr = im.crop((int(x0), int(y0), int(min(W, x0 + W * 0.50)), int(min(H, y0 + H * 0.19))))
    else:
        cr = im.crop((int(W * 0.40), int(H * 0.64), W, H))
    cr.resize((1600, max(1, int(cr.height * 1600 / cr.width))), Image.LANCZOS).save(out)
    return True


def main(work, since=None):
    work = os.path.abspath(work); cr = os.path.join(work, 'crops'); os.makedirs(cr, exist_ok=True)
    d = json.load(open(os.path.join(ROOT, 'data', 'sig-tgis-plan.json'), encoding='utf-8'))
    I = {x['c']: x for x in d['items']}
    old = {x['c'] for x in json.load(open(since, encoding='utf-8'))['items']} if since else set()
    todo = []
    for x in d['items']:
        if x.get('blink') or x['c'] in old: continue
        p = os.path.join(cr, 'tg%d.png' % x['c'])
        if os.path.exists(p) or crop(x, p): todo.append(x['c'])
    words = {}
    for i in range(0, len(todo), 40):
        part = todo[i:i + 40]
        out = os.path.join(work, 'ocr_%d_%d.json' % (part[0], len(part)))
        if not os.path.exists(out):
            img = '|'.join(os.path.join(cr, 'tg%d.png' % c) for c in part)
            subprocess.run(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PS, '-Img', img, '-Out', out], check=True, capture_output=True)
        for p in json.load(open(out, encoding='utf-8')):
            words[int(re.search(r'tg(\d+)\.png', p['src']).group(1))] = p['words']
    hits = []
    for c, w in words.items():
        t = ''.join(str(q[0]) for q in w if isinstance(q, list) and q).replace(' ', '')
        for m in re.finditer(GM, t):
            if '보행' in t[max(0, m.start() - 4):m.start()]: continue
            tail = t[m.end():m.end() + 24]
            if not re.search(r'^.{0,12}\d{2}[:;.]?\d{2}|^.{0,1}[시신]?[문운뮨][영엉형]|^.{0,3}시간[대때제]|^[^0-9]{0,3}$', tail[:16]) and not t[m.start():m.end()].startswith('점멸'): continue
            if re.search(r'해[제재체]|삭제|철거', tail): continue
            hits.append([c, I[c]['no'], I[c]['nm'], t[max(0, m.start() - 24):m.end() + 36]])
            break
    json.dump(hits, open(os.path.join(work, 'hits.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print('읽은 장 %d · 점멸 낱말이 남은 장 %d → %s' % (len(words), len(hits), os.path.join(work, 'hits.json')))


if __name__ == '__main__':
    assert len(sys.argv) > 1, '일할 폴더를 적어 주십시오'
    main(*sys.argv[1:3])
