# -*- coding: utf-8 -*-
# 데이터 압축지도 — PowerShell 파일에서 param 이름과 같은 변수에 값을 넣는 곳을 찾는다(대소문자를 가리지 않는다 · 2027-01-02)
#   까닭: sweep-run.ps1 의 -Guard 와 $guard 가 같은 변수라, 지킴이가 없어도 「돌고 있다」로 끝나 PC 를 다시 켜면 수집이 안 떴다.
#   쓰기: python3 tools/check/ps1-names.py   (찾으면 끝 코드 1)
import glob, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def clash(src):
    """param 이름과 같은 변수에 값을 넣는 줄 [(줄 번호, 이름)]"""
    body = re.sub(r'(?m)^\s*#.*$', '', src); m = re.search(r'(?im)^\s*param\s*\(', body)
    if not m: return []
    d, e = 1, m.end()
    while e < len(body) and d: d += {'(': 1, ')': -1}.get(body[e], 0); e += 1
    names = {n.lower() for n in re.findall(r'\$(\w+)', body[m.end():e])} - {'true', 'false', 'null'}
    return [(body.count('\n', 0, x.start()) + 1, x.group(1)) for x in re.finditer(r'\$(\w+)\s*=(?!=)', body) if x.start() >= e and x.group(1).lower() in names]


if __name__ == '__main__':
    ok = clash('param([switch]$Guard)\n$guard = 1') == [(2, 'guard')] and not clash('param([switch]$Guard)\n$gps = 1\nif ($Guard) { }')
    print('통과' if ok else '틀림', '스스로 시험'); bad = not ok; n = 0
    for p in sorted(glob.glob(os.path.join(ROOT, 'tools', '**', '*.ps1'), recursive=True)):
        n += 1
        for ln, nm in clash(open(p, encoding='utf-8-sig').read()):
            bad = True; print('틀림', os.path.relpath(p, ROOT), ln, '줄 · $' + nm, '가 param 이름과 같다')
    print('본 파일', n, '개'); sys.exit(1 if bad else 0)
