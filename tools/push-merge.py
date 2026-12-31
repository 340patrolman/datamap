# -*- coding: utf-8 -*-
"""자동 올리기가 거부됐을 때(다른 PC 가 먼저 올렸을 때) 쓴다 — 원격과 합친 커밋을 만들어 올린다. 작업 폴더·색인·내 가지는 건드리지 않는다.
2026-12-31: v2.460.1 의 `git pull --no-rebase` 는 원격이 바꾼 파일(data/ai.json 들)을 이 PC 가 커밋 안 한 채 들고 있으면 git 이 거부해 또 막혔다(11:04 · 11:15).
여기서는 `git merge-tree --write-tree`(git 2.38+)로 커밋끼리만 합치므로 커밋 안 한 파일이 있어도 되고, 그 파일은 그대로 남는다.
같은 자리를 서로 다르게 고쳐 못 합치면 올리지 않고 1 로 끝난다. 강제 올리기는 하지 않는다. 내 가지는 다음 `pull --ff-only` 가 될 때 따라온다.
쓰는 곳: tools/signal/spat-bake.py publish · tools/live-refresh.py"""
import os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def git(*a):
    return subprocess.run(('git',) + a, cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='replace', creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))


def main():
    why = ''
    for _ in range(3):   # 합치는 사이 또 누가 올리면 다시
        f = git('fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main')
        if f.returncode: print('받기 실패', f.stderr.strip()[:100]); return 1
        head, far = git('rev-parse', 'refs/heads/main').stdout.strip(), git('rev-parse', 'refs/remotes/origin/main').stdout.strip()
        if not head or not far: print('가지를 못 읽음'); return 1
        if git('merge-base', '--is-ancestor', head, far).returncode == 0: return 0      # 이미 다 올라가 있다
        new = head
        if git('merge-base', '--is-ancestor', far, head).returncode:
            t = git('merge-tree', '--write-tree', '--name-only', head, far)
            if t.returncode: print('자료가 겹쳐 못 합침', ' '.join((t.stdout or t.stderr).split('\n')[1:4])[:100]); return 1
            m = git('commit-tree', t.stdout.split('\n')[0].strip(), '-p', head, '-p', far, '-m', '자동 올리기: 다른 PC 가 먼저 올린 것과 합침')
            new = m.stdout.strip()
            if m.returncode or not new: print('합친 커밋을 못 만듦', m.stderr.strip()[:100]); return 1
        p = git('push', '-q', 'origin', new + ':refs/heads/main')
        if p.returncode == 0: return 0
        why = p.stderr.strip()[:100]
    print('올리기 거부', why); return 1


if __name__ == '__main__':
    sys.exit(main())
